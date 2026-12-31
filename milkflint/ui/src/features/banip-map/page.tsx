// Security → banIP Map: who is blocked right now, and the last 24 hours again in half a minute. The router keeps the drops (banip-monitor), each with its country.
import { PauseIcon, PlayIcon, RadarIcon, RotateCcwIcon } from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { FormSkeleton, LoadError } from '@/components/page-states';
import { PageHeader } from '@/components/layout/page-header';
import { PopOut } from '@/components/pop-out';
import { Answer, AnswerCell, Figure } from '@/components/page-kit';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useLoad } from '@/hooks/use-load';
import { usePoll } from '@/hooks/use-poll';
import { href } from '@/lib/router';
import { formatNumber } from '@/lib/format';
import { LOCALE } from '@/lib/locale';
import { cn, errorMessage } from '@/lib/utils';
import { Top } from '../banip/activity';
import {
  type BanipConfig,
  type BanipStatus,
  getConfig,
  getStatus,
  type LiveHit,
  saveOptions,
  search,
  type Search,
} from '../banip/api';
import { BanMap } from './ban-map';
import { LookupResult } from '../banip/lookup';
import { daySeries, portLabel, serviceOf, setName } from '../banip/model';
import { countryName, highest, Sky } from './sky';
import { useBans } from './use-bans';

const SLOTS = 288;
const DAY = 86_400;
/** The replay of 24 hours, in seconds. */
const REPLAY = 30;

const clock = (t: number, seconds = true): string =>
  new Date(t * 1000).toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
    hourCycle: 'h23',
  });

function Address({
  hit,
  conntrack,
  onChanged,
  onClose,
}: {
  hit: LiveHit;
  conntrack: boolean;
  onChanged: () => void;
  onClose: () => void;
}): ReactElement {
  const [found, setFound] = useState<Search>();
  const [failed, setFailed] = useState<string>();
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let gone = false;
    search(hit.ip).then(
      (r) => {
        if (!gone) setFound(r);
      },
      (err: unknown) => {
        if (!gone) setFailed(errorMessage(err));
      },
    );
    return () => {
      gone = true;
    };
  }, [hit.ip, turn]);
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-mono">{hit.ip}</DialogTitle>
          <DialogDescription>
            {countryName(hit.cc)}
            {hit.org !== '' && ` · ${hit.org}`}
            {hit.dir === 'out' ? ' · a device wanted to go there: ' : ' · tried '}
            {serviceOf(hit)}
          </DialogDescription>
        </DialogHeader>
        {failed !== undefined && <p className="text-sm text-destructive">{failed}</p>}
        {found === undefined && failed === undefined && <p className="text-sm text-muted-foreground">Looking in the lists…</p>}
        {found !== undefined && (
          <LookupResult
            result={found}
            conntrack={conntrack}
            onChanged={onChanged}
            redo={() => {
              setTurn((n) => n + 1);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Day({
  values,
  at,
  onPick,
  end,
}: {
  values: readonly number[];
  /** 0 to 1 in a replay */
  at: number | undefined;
  onPick: (at: number) => void;
  end: number;
}): ReactElement {
  const max = Math.max(1, ...values);
  const now = at === undefined ? undefined : end - DAY + at * DAY;
  return (
    <div className="border-t px-4 pt-3 pb-3 sm:px-5">
      <div className="relative h-14">
        <svg viewBox={`0 0 ${String(values.length)} 100`} preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
          {values.map((v, i) => (
            <rect
              key={i}
              x={i}
              y={100 - (v / max) * 96}
              width={0.8}
              height={(v / max) * 96}
              className={cn('fill-destructive', at !== undefined && i > at * values.length && 'opacity-30')}
            />
          ))}
        </svg>
        {at !== undefined && (
          <span className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${String(at * 100)}%` }} aria-hidden="true" />
        )}
        <input
          type="range"
          min={0}
          max={values.length}
          value={at === undefined ? values.length : Math.round(at * values.length)}
          onChange={(e) => {
            onPick(e.target.valueAsNumber / values.length);
          }}
          aria-label="A moment in the last 24 hours"
          aria-valuetext={now === undefined ? 'Now' : clock(now, false)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground tabular">
        <span>24 hours ago</span>
        <span>{now === undefined ? 'Click to look at a moment' : clock(now, false)}</span>
        <span>Now</span>
      </div>
    </div>
  );
}

function LiveMap({ c, s, onSaved }: { c: BanipConfig; s: BanipStatus; onSaved: () => void }): ReactElement {
  const on = s.enabled === true;
  const [paused, setPaused] = useState(false);
  const [at, setAt] = useState<number>();
  const [selected, setSelected] = useState<string>();
  const [open, setOpen] = useState<LiveHit>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  const replay = at !== undefined;
  const bans = useBans(on && !paused && !replay);
  const [past] = useState(() => new Sky());
  const [pastFeed, setPastFeed] = useState<readonly LiveHit[]>([]);
  const atRef = useRef(0);

  const end = s.drops?.end ?? s.now ?? 0;
  const { moments } = bans;
  useEffect(() => {
    if (!replay || paused) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const from = atRef.current;
      const to = from + Math.min(0.5, (now - last) / 1000) / REPLAY;
      last = now;
      const time = (p: number): number => end - DAY + p * DAY;
      const hits = moments.filter((h) => h.t >= time(from) && h.t < time(to));
      for (const h of hits) past.launch(h);
      if (hits.length > 0) setPastFeed((f) => [...hits.reverse(), ...f].slice(0, 40));
      atRef.current = to;
      setAt(to >= 1 ? undefined : to);
    }, 100);
    return () => {
      window.clearInterval(timer);
    };
  }, [replay, paused, moments, past, end]);

  const goTo = (p: number | undefined): void => {
    past.clear();
    setPastFeed([]);
    atRef.current = p ?? 0;
    setAt(p !== undefined && p < 1 ? p : undefined);
    setPaused(false);
  };

  const drops = s.drops;
  const values = useMemo(() => daySeries(drops?.source === 'log' ? drops.logged : (drops?.counted ?? []), SLOTS), [drops]);
  const countries = highest(bans.countries, 10);
  const ports = highest(bans.ports, 10);
  const sets = highest(bans.sets, 10);
  const feed = (replay ? pastFeed : bans.feed).filter((h) => selected === undefined || h.cc === selected);
  const inbound = s.logging?.inbound ?? c.options?.['ban_loginbound'] === '1';

  const list = (): void => {
    setBusy(true);
    setFailed(undefined);
    saveOptions({ ban_loginbound: '1' })
      .then(onSaved, (err: unknown) => {
        setFailed(errorMessage(err));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  if (!on)
    return (
      <Card className="items-center gap-2 px-5 py-12 text-center">
        <RadarIcon className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="font-medium">The map starts when banIP is on</p>
        <p className="max-w-md text-sm text-muted-foreground">Then you see here who knocks on your door, and gets nothing.</p>
        <Button asChild className="mt-2">
          <a href={href('banip')}>Open banIP</a>
        </Button>
      </Card>
    );

  return (
    <div className="flex flex-col gap-4">
      <Answer columns={4} label="Blocked by banIP">
        <AnswerCell title="Blocked, last 24 hours" value={<Figure>{formatNumber(drops?.day ?? 0)}</Figure>}>
          {drops?.source === 'log' ? 'From the log' : 'Counted by the firewall'}
        </AnswerCell>
        <AnswerCell
          title="Right now"
          value={<Figure>{bans.rate === undefined ? '–' : `${formatNumber(bans.rate.perMinute)} / min`}</Figure>}
        >
          {bans.rate === undefined
            ? 'Counting…'
            : bans.rate.all
              ? 'Every one is on the map'
              : inbound
                ? 'The map shows a part of them'
                : 'The map does not show them yet'}
        </AnswerCell>
        <AnswerCell
          title="Top country"
          value={<Figure>{countries[0] === undefined ? '–' : countryName(countries[0].key)}</Figure>}
        >
          {countries[0] === undefined ? 'Nothing yet' : `${formatNumber(countries[0].count)} on the map`}
        </AnswerCell>
        <AnswerCell title="Most wanted" value={<Figure>{ports[0] === undefined ? '–' : portLabel(ports[0].key)}</Figure>}>
          {ports[0] === undefined ? 'Nothing yet' : `${formatNumber(ports[0].count)} tries`}
        </AnswerCell>
      </Answer>

      {!inbound && (
        <Card className="flex-row flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0 flex-1 basis-72">
            <p className="font-medium">Show the attacks from the internet</p>
            <p className="text-sm text-muted-foreground">
              banIP blocks and counts them, but does not list them yet. The map needs that list. banIP starts again for it, which
              takes a moment.
            </p>
            {failed !== undefined && <p className="text-sm text-destructive">{failed}</p>}
          </div>
          <Button disabled={busy} onClick={list}>
            {busy ? 'Turning it on…' : 'Show them'}
          </Button>
        </Card>
      )}

      <Card className="gap-0 overflow-hidden py-0">
        <div className="grid lg:grid-cols-[1fr_20rem]">
          <PopOut label="map" className="h-85 sm:h-110 lg:h-150">
            <BanMap
              homeCc={bans.home}
              sky={replay ? past : bans.sky}
              countries={bans.countries}
              paused={paused}
              selected={selected}
              onSelect={setSelected}
            />
            <p className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-2 rounded-full border bg-popover/90 px-2.5 py-1 text-xs font-medium">
              <span
                className={cn(
                  'size-2 rounded-full',
                  paused
                    ? 'bg-muted-foreground'
                    : replay
                      ? 'bg-warning'
                      : 'animate-pulse bg-destructive motion-reduce:animate-none',
                )}
                aria-hidden="true"
              />
              {paused ? 'Paused' : replay ? 'Replay' : 'Live'}
            </p>
            <div className="absolute top-3 right-3 flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPaused(!paused);
                }}
              >
                {paused ? <PlayIcon /> : <PauseIcon />} {paused ? 'Go on' : 'Pause'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!replay && moments.length === 0}
                onClick={() => {
                  goTo(replay ? undefined : 0);
                }}
              >
                <RotateCcwIcon /> {replay ? 'Back to live' : 'Replay 24 hours'}
              </Button>
            </div>
            <p className="pointer-events-none absolute bottom-3 left-3 hidden text-xs text-muted-foreground sm:block">
              Scroll to zoom · Drag to move · Click a country to filter
            </p>
          </PopOut>
          <section aria-label="Just blocked" className="flex min-h-0 flex-col border-t lg:h-150 lg:border-t-0 lg:border-l">
            <div className="flex min-h-11 items-center justify-between gap-2 border-b px-4">
              <h2 className="truncate text-sm font-medium">
                {selected === undefined ? (replay ? 'Blocked then' : 'Just blocked') : countryName(selected)}
              </h2>
              {selected !== undefined && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSelected(undefined);
                  }}
                >
                  Show all
                </Button>
              )}
            </div>
            {feed.length === 0 ? (
              <p className="m-auto px-5 py-8 text-center text-sm text-muted-foreground">
                {bans.error !== undefined && !bans.ready
                  ? 'The router did not answer.'
                  : bans.ready
                    ? 'All quiet. The next one shows up here.'
                    : 'Reading the last day…'}
              </p>
            ) : (
              <ol className="max-h-80 min-h-0 flex-1 overflow-y-auto lg:max-h-none">
                {feed.map((h, i) => (
                  <li key={`${String(h.t)}/${h.ip}/${h.dport}/${String(feed.length - i)}`} className="border-b last:border-b-0">
                    <button
                      type="button"
                      className="grid w-full cursor-pointer grid-cols-[2.25rem_1fr_auto] items-baseline gap-x-2 px-4 py-2 text-left text-sm hover:bg-accent"
                      onClick={() => {
                        setOpen(h);
                      }}
                    >
                      <span className="font-mono text-xs text-muted-foreground">{h.cc === '' ? '··' : h.cc}</span>
                      <span className="truncate">
                        {h.dir === 'out' ? 'Stopped' : 'Tried'} <span className="font-medium">{serviceOf(h)}</span>
                      </span>
                      <time className="text-xs text-muted-foreground tabular">{clock(h.t)}</time>
                      <span className="col-start-2 truncate font-mono text-xs text-muted-foreground">{h.ip}</span>
                      <span className="text-xs text-muted-foreground">{setName(h.set)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
        <Day values={values} at={at} end={end} onPick={goTo} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="px-5">
          <Top title="Countries" rows={countries} label={countryName} />
        </Card>
        <Card className="px-5">
          <Top title="What they tried" rows={ports} label={portLabel} />
        </Card>
        <Card className="px-5">
          <Top title="Caught by" rows={sets} label={setName} />
        </Card>
        <Card className="px-5 lg:col-span-2">
          <Top title="Their networks" rows={highest(bans.networks, 10)} />
        </Card>
        <Card className="px-5">
          <Top title="Most stubborn addresses" rows={highest(bans.addresses, 10)} mono />
        </Card>
      </div>
      <p className="max-w-3xl text-xs text-muted-foreground">
        A place is where the address is registered, not always where the attacker sits. In a big attack the router lists only some
        of the blocks: the map shows those, and the counter shows them all.
      </p>
      {open !== undefined && (
        <Address
          hit={open}
          conntrack={c.tools?.conntrack === true}
          onChanged={onSaved}
          onClose={() => {
            setOpen(undefined);
          }}
        />
      )}
    </div>
  );
}

export function BanipMapPage(): ReactElement {
  const status = usePoll(getStatus, 5000);
  const config = useLoad(getConfig);
  const s = status.data;
  const c = config.data;
  const reload = (): void => {
    config.reload();
    status.refresh();
  };
  const err = status.error ?? config.error;
  return (
    <>
      <PageHeader
        title="banIP Map"
        description="Who knocks on your door right now, and gets nothing."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <a href={href('firewall-log')}>Firewall Log</a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={href('banip')}>banIP settings</a>
            </Button>
          </>
        }
      />
      {s !== undefined && c !== undefined ? (
        <LiveMap c={c} s={s} onSaved={reload} />
      ) : err !== undefined && !status.loading && !config.loading ? (
        <LoadError error={err} retry={reload} />
      ) : (
        <FormSkeleton />
      )}
    </>
  );
}
