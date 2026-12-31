// Network → Local DNS: your own names at home. A name leads to a device or an address, and a zone
// holds the names of a domain of yours. Every device gets these answers, with and without AdGuard
// Home. The model says how they are kept.
import {
  ArrowRightIcon,
  BookMarkedIcon,
  CheckIcon,
  HouseIcon,
  LoaderCircleIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { type ReactElement, type SyntheticEvent, useState } from 'react';
import { ApplyStatus } from '@/components/apply-status';
import { CardHeading } from '@/components/card-heading';
import { explain } from '@/components/explain';
import { Field } from '@/components/field';
import { PageHeader } from '@/components/layout/page-header';
import { Note } from '@/components/note';
import { Answer, AnswerCell, Figure, GoLink } from '@/components/page-kit';
import { FormSkeleton, LoadError } from '@/components/page-states';
import { SaveBar } from '@/components/save-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useApply } from '@/hooks/use-apply';
import { useLoad } from '@/hooks/use-load';
import { getHostHints } from '@/lib/api/network';
import { getConfig, list } from '@/lib/api/uci';
import { formatNumber } from '@/lib/format';
import { href } from '@/lib/router';
import { cn, errorMessage } from '@/lib/utils';
import { forgetAnswers, type Lookup, lookup } from './api';
import {
  fullName,
  type Host,
  isDomain,
  isName,
  isValid,
  type LocalDnsData,
  type LocalDnsForm,
  read,
  shortName,
  type Target,
  targets,
  toChanges,
  unguarded,
  validate,
  whoAnswers,
  type Zone,
  type ZoneMode,
  zoneIdea,
  zoneOf,
} from './model';

const OTHER = 'other';
let nextKey = 0;
const newKey = (): string => `new-${String(nextKey++)}`;

async function load(): Promise<{ data: LocalDnsData; devices: Target[] }> {
  const [dhcp, milkflint, network, hints] = await Promise.all([
    getConfig('dhcp'),
    getConfig('milkflint'),
    getConfig('network'),
    getHostHints().catch(() => ({})),
  ]);
  const lan = list(
    network.find((s) => s['.name'] === 'lan'),
    'ipaddr',
  )[0]?.split('/')[0];
  return { data: read(dhcp, milkflint), devices: targets(hints, dhcp, lan) };
}

const MODES: Record<ZoneMode, string> = {
  public: 'Other names go to the internet',
  home: 'Exists only at home',
};

function ModeSelect({
  value,
  onChange,
  label,
}: {
  value: ZoneMode;
  onChange: (m: ZoneMode) => void;
  label: string;
}): ReactElement {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        onChange(v === 'home' ? 'home' : 'public');
      }}
    >
      <SelectTrigger aria-label={label} className="w-full sm:w-72">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="public">{MODES.public}</SelectItem>
        <SelectItem value="home">{MODES.home}</SelectItem>
      </SelectContent>
    </Select>
  );
}

/** One address with its names. */
function HostRow({
  host,
  zone,
  taken,
  devices,
  reserving,
  error,
  onChange,
  onReserve,
  onRemove,
}: {
  host: Host;
  zone: string | undefined;
  /** all names there are, so that none is there twice */
  taken: readonly string[];
  devices: readonly Target[];
  reserving: boolean;
  error: string | undefined;
  onChange: (h: Host) => void;
  onReserve: () => void;
  onRemove: () => void;
}): ReactElement {
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string>();
  const known = devices.find((d) => d.ip === host.ip);
  const [other, setOther] = useState(host.ip !== '' && known === undefined);
  const names = host.names.filter((n) => (zone === undefined ? true : n === zone || n.endsWith(`.${zone}`)));
  const which = names[0] ?? 'new host';

  const add = (): void => {
    if (typed.trim() === '') return;
    const more = typed.split(/[\s,]+/).flatMap((t) => (t === '' ? [] : [fullName(t, zone)]));
    const wrong = more.find((n) => !isName(n));
    const twice = more.find((n) => taken.includes(n));
    if (wrong !== undefined)
      setProblem(wrong.includes('*') ? 'A * for all names is not possible yet.' : 'Letters, digits and hyphens.');
    else if (twice !== undefined) setProblem(`${twice} is there already.`);
    else {
      onChange({ ...host, names: [...host.names, ...new Set(more)] });
      setTyped('');
      setProblem(undefined);
    }
  };

  return (
    <li className="flex flex-col gap-1 border-t py-3 first:border-t-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,19rem)_auto]">
        <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-1.5 md:col-span-1">
          {names.map((n) => (
            <span
              key={n}
              className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted/50 py-1 pr-1 pl-2 font-mono text-sm"
            >
              <span className="truncate">
                {zone === undefined ? n : n === zone ? zone : shortName(n, zone)}
                {zone !== undefined && n !== zone && <span className="text-muted-foreground">.{zone}</span>}
              </span>
              <button
                type="button"
                aria-label={`Remove the name ${n}`}
                className="rounded cursor-pointer p-0.5 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  onChange({ ...host, names: host.names.filter((x) => x !== n) });
                }}
              >
                <XIcon className="size-3.5" />
              </button>
            </span>
          ))}
          <Input
            aria-label={`Add a name, ${which}`}
            placeholder={names.length === 0 ? (zone === undefined ? 'nas' : 'docker') : 'one more name'}
            className="h-8 w-36 font-mono"
            value={typed}
            aria-invalid={problem !== undefined}
            spellCheck={false}
            autoCapitalize="none"
            onChange={(e) => {
              setTyped(e.target.value);
              setProblem(undefined);
            }}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ',') return;
              e.preventDefault();
              add();
            }}
          />
        </div>
        <ArrowRightIcon className="mt-2 hidden size-4 text-muted-foreground md:block" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-2">
          <Select
            value={other ? OTHER : host.ip}
            onValueChange={(v) => {
              setOther(v === OTHER);
              onChange({ ...host, ip: v === OTHER ? '' : v });
            }}
          >
            <SelectTrigger aria-label={`Leads to, ${which}`}>
              <SelectValue placeholder="Choose a device" />
            </SelectTrigger>
            <SelectContent>
              {devices.map((d) => (
                <SelectItem key={d.ip} value={d.ip}>
                  {d.name} · {d.ip}
                </SelectItem>
              ))}
              <SelectItem value={OTHER}>Another address…</SelectItem>
            </SelectContent>
          </Select>
          {other && (
            <Input
              aria-label={`Address, ${which}`}
              placeholder="192.168.1.20"
              className="font-mono"
              value={host.ip}
              spellCheck={false}
              onChange={(e) => {
                onChange({ ...host, ip: e.target.value.trim() });
              }}
            />
          )}
          {known?.mac !== undefined &&
            (known.reserved || reserving ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <CheckIcon className="size-3.5 text-success" aria-hidden="true" />
                {known.reserved ? 'Always has this address' : 'Will always have this address'}
              </span>
            ) : (
              <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                Its address can change.
                <button type="button" className="cursor-pointer font-medium link" onClick={onReserve}>
                  Reserve it
                </button>
              </span>
            ))}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-foreground"
          aria-label={`Remove ${which}`}
          onClick={onRemove}
        >
          <Trash2Icon />
        </Button>
      </div>
      {(problem ?? error) !== undefined && <p className="text-xs font-medium text-destructive">{problem ?? error}</p>}
    </li>
  );
}

function TestName({ form, dirty }: { form: LocalDnsForm; dirty: boolean }): ReactElement {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Lookup>();
  const [failed, setFailed] = useState<string>();
  const run = (e: SyntheticEvent): void => {
    e.preventDefault();
    const asked = name.trim().toLowerCase().replace(/\.$/, '');
    if (!isName(asked)) {
      setFailed('Type a name, such as docker.example.net.');
      return;
    }
    setBusy(true);
    setFailed(undefined);
    lookup(asked)
      .then(setResult, (err: unknown) => {
        setFailed(errorMessage(err));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const asked = result?.name ?? '';
  const who = whoAnswers(asked, form);
  const blocked = result?.rule !== undefined && result.rule !== null;
  const got = result?.device;
  const addresses = [...(got?.v4 ?? []), ...(got?.v6 ?? [])];
  const steps = [
    { title: 'Device asks', text: 'the router', on: true },
    ...(result?.adguard === true ? [{ title: 'Block lists', text: blocked ? 'blocked here' : 'not blocked', on: true }] : []),
    {
      title: 'Your names',
      text: blocked
        ? 'not asked'
        : who === 'you'
          ? 'found'
          : who === 'nobody'
            ? 'not in your zone'
            : who === 'devices'
              ? 'your devices'
              : 'not listed',
      on: !blocked,
    },
    { title: 'Internet', text: !blocked && who === 'internet' ? 'answers' : 'not asked', on: !blocked && who === 'internet' },
  ];
  return (
    <Card>
      <CardHeading
        icon={SearchIcon}
        title="Test a name"
        description="See who answers, and with what. As a device at home gets it."
      />
      <CardContent className="flex flex-col gap-3">
        <form className="flex flex-wrap gap-2" onSubmit={run}>
          <Input
            aria-label="Name to test"
            placeholder="docker.example.net"
            className="min-w-0 flex-1 basis-56 font-mono sm:max-w-md"
            spellCheck={false}
            autoCapitalize="none"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
          <Button type="submit" variant="outline" disabled={busy}>
            {busy ? <LoaderCircleIcon className="animate-spin" /> : <SearchIcon />} Test
          </Button>
        </form>
        {dirty && <p className="text-xs text-muted-foreground">The test uses the saved names. Save first to test a new one.</p>}
        {failed !== undefined && <p className="text-sm font-medium text-destructive">{failed}</p>}
        <div aria-live="polite">
          {result?.ok === true && (
            <div className="flex flex-col gap-3">
              <ol className="grid gap-2 sm:auto-cols-fr sm:grid-flow-col">
                {steps.map((s, i) => (
                  <li
                    key={s.title}
                    className={cn('rounded-lg border px-3 py-2 text-sm', s.on ? 'border-primary/50 bg-primary/5' : 'opacity-60')}
                  >
                    <span className="block font-medium">
                      {i + 1} · {s.title}
                    </span>
                    <span className="text-xs text-muted-foreground">{s.text}</span>
                  </li>
                ))}
              </ol>
              <p className="text-sm">
                {got === undefined || got === null ? (
                  'The router did not answer in time.'
                ) : blocked ? (
                  <>
                    <strong>Blocked</strong> by AdGuard Home: <code className="font-mono break-all">{result.rule}</code>
                  </>
                ) : addresses.length > 0 ? (
                  <>
                    <strong className="break-all">{asked}</strong> goes to{' '}
                    <strong className="font-mono break-all">{addresses.join(', ')}</strong>.
                  </>
                ) : got.found ? (
                  'The name is there, but it has no address.'
                ) : (
                  <>
                    <strong>No such name.</strong>{' '}
                    {who === 'nobody' && 'It is not in your zone, and that zone exists only at home. The internet is not asked.'}
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function LocalDnsPage(): ReactElement {
  const { data: loaded, error, loading, reload } = useLoad(load);
  const [edit, setEdit] = useState<LocalDnsForm>();
  const { state, apply } = useApply(() => {
    setEdit(undefined);
    reload();
  });
  const [zoneName, setZoneName] = useState('');
  const [zoneMode, setZoneMode] = useState<ZoneMode>('public');
  const [zoneError, setZoneError] = useState<string>();
  const data = loaded?.data;
  const form = edit ?? data?.form;

  const header = (
    <PageHeader title="Local DNS" description="Your own names at home. Every device on your network gets these answers." />
  );
  if (data === undefined || form === undefined || loaded === undefined)
    return (
      <>
        {header}
        {error !== undefined && !loading ? <LoadError error={error} retry={reload} /> : <FormSkeleton />}
      </>
    );

  const { devices } = loaded;
  const problems = validate(form);
  const changes = edit === undefined ? [] : toChanges(form, data, devices);
  const update = (f: (x: LocalDnsForm) => LocalDnsForm): void => {
    setEdit(f(form));
  };
  const save = (f: LocalDnsForm): void => {
    void apply(toChanges(f, data, devices), {
      after: async () => {
        // an old answer in AdGuard Home goes by itself too, only later
        await forgetAnswers().catch(() => undefined);
      },
    });
  };
  const all = form.hosts.flatMap((h) => h.names);
  const open = unguarded(data);
  const idea = zoneIdea(form);

  const addZone = (name: string, mode: ZoneMode): void => {
    const clean = name.trim().toLowerCase().replace(/\.$/, '');
    if (!clean.includes('.') || !isDomain(clean)) {
      setZoneError('Type a whole domain, such as example.net.');
      return;
    }
    if (form.zones.some((z) => z.name === clean)) {
      setZoneError('You have that zone already.');
      return;
    }
    const zone: Zone = { key: newKey(), section: undefined, name: clean, mode };
    update((f) => ({ ...f, zones: [...f.zones, zone] }));
    setZoneName('');
    setZoneError(undefined);
  };

  // the hosts of a zone: a new one without a name belongs where it was added
  const inZone = (zone: Zone | undefined): Host[] =>
    form.hosts.filter((h) =>
      h.names.length === 0
        ? h.key.startsWith(`${zone?.key ?? 'none'}/`)
        : h.names.some((n) => zoneOf(n, form.zones)?.key === zone?.key),
    );
  const rows = (zone: Zone | undefined): ReactElement => {
    const hosts = inZone(zone);
    return (
      <>
        {hosts.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">
            {zone === undefined ? 'None yet. For example: nas, for your storage.' : 'No names yet.'}
          </p>
        ) : (
          <ul className="flex flex-col">
            {hosts.map((h) => {
              // an address can have names in more zones: each card edits only its own
              const mine = h.names.filter((n) => zoneOf(n, form.zones)?.key === zone?.key);
              const rest = h.names.filter((n) => !mine.includes(n));
              return (
                <HostRow
                  key={h.key}
                  host={{ ...h, names: mine }}
                  zone={zone?.name}
                  taken={all}
                  devices={devices}
                  reserving={form.reserve.includes(h.ip)}
                  error={problems.hosts[h.key]}
                  onChange={(next) => {
                    update((f) => ({
                      ...f,
                      hosts: f.hosts.flatMap((x) => {
                        if (x.key !== h.key) return [x];
                        if (rest.length === 0) return [next];
                        // another address for these names only
                        if (next.ip !== h.ip)
                          return [
                            { ...x, names: rest },
                            { ...next, key: `${zone?.key ?? 'none'}/${newKey()}` },
                          ];
                        return [{ ...next, names: [...rest, ...next.names] }];
                      }),
                    }));
                  }}
                  onReserve={() => {
                    update((f) => ({ ...f, reserve: [...f.reserve, h.ip] }));
                  }}
                  onRemove={() => {
                    update((f) => ({
                      ...f,
                      hosts: f.hosts.flatMap((x) => (x.key !== h.key ? [x] : rest.length === 0 ? [] : [{ ...x, names: rest }])),
                    }));
                  }}
                />
              );
            })}
          </ul>
        )}
        <div>
          <Button
            variant="outline"
            size="sm"
            aria-label={zone === undefined ? 'Add a name' : `Add a host to ${zone.name}`}
            onClick={() => {
              update((f) => ({ ...f, hosts: [...f.hosts, { key: `${zone?.key ?? 'none'}/${newKey()}`, ip: '', names: [] }] }));
            }}
          >
            <PlusIcon /> {zone === undefined ? 'Add a name' : 'Add host'}
          </Button>
        </div>
      </>
    );
  };

  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        <ApplyStatus state={state} />
        <Answer columns={3} label="Local DNS now">
          <AnswerCell title="Your names" value={<Figure>{formatNumber(data.form.hosts.flatMap((h) => h.names).length)}</Figure>}>
            {data.form.zones.length === 0
              ? 'Answered at home'
              : `Answered at home, with ${String(data.form.zones.length)} ${data.form.zones.length === 1 ? 'zone' : 'zones'}`}
          </AnswerCell>
          <AnswerCell title="Local domain" value={<Figure>{data.form.domain}</Figure>}>
            Your devices, as name.{data.form.domain}
          </AnswerCell>
          <AnswerCell title="Who answers" value={<Figure>This router</Figure>} action={<GoLink href={href('dns')}>DNS</GoLink>}>
            With and without AdGuard Home
          </AnswerCell>
        </Answer>

        {open.length > 0 && edit === undefined && (
          <Note tone="warning" icon={<TriangleAlertIcon />} title="The internet can still answer for some of your names">
            <p>
              {open.slice(0, 3).join(', ')}
              {open.length > 3 && ` and ${String(open.length - 3)} more`} can exist on the internet too. For IPv6, a device can
              then get that address and not yours.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              disabled={state.phase === 'applying'}
              onClick={() => {
                save(data.form);
              }}
            >
              Use only my answer
            </Button>
          </Note>
        )}
        {idea !== undefined && idea.names.length > 1 && (
          <Note tone="info" icon={<BookMarkedIcon />} title={`${String(idea.names.length)} of your names are in ${idea.zone}`}>
            <p>Make it a zone, and you have them together. They work the same.</p>
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                addZone(idea.zone, 'public');
              }}
            >
              Make a zone of them
            </Button>
          </Note>
        )}

        <TestName form={data.form} dirty={changes.length > 0} />

        {form.zones.map((z) => (
          <Card key={z.key} role="region" aria-label={`Zone ${z.name}`}>
            <CardHeading
              title={z.name}
              status={
                z.mode === 'home'
                  ? 'A name that is not here does not exist.'
                  : 'Your names first. The internet answers for the others.'
              }
              action={
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <Badge variant={z.mode === 'home' ? 'success' : 'outline'} className="hidden lg:inline-flex">
                    {z.mode === 'home' ? 'Only at home' : 'Split DNS'}
                  </Badge>
                  <ModeSelect
                    label={`Names that are not listed in ${z.name}`}
                    value={z.mode}
                    onChange={(mode) => {
                      update((f) => ({ ...f, zones: f.zones.map((x) => (x.key === z.key ? { ...x, mode } : x)) }));
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove the zone ${z.name}`}
                    title="Removes the zone and its names"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      update((f) => ({
                        ...f,
                        zones: f.zones.filter((x) => x.key !== z.key),
                        hosts: f.hosts.flatMap((h) => {
                          const names = h.names.filter((n) => zoneOf(n, f.zones)?.key !== z.key);
                          return names.length === 0 ? [] : [{ ...h, names }];
                        }),
                      }));
                    }}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              }
            />
            <CardContent className="flex flex-col gap-2">
              {problems.zones[z.key] !== undefined && <p className="text-sm text-destructive">{problems.zones[z.key]}</p>}
              {rows(z)}
            </CardContent>
          </Card>
        ))}

        <Card>
          <CardHeading
            title="Add a zone"
            description="A domain with your own names under it, such as example.net. It can be one that you also have on the internet."
          />
          <CardContent>
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addZone(zoneName, zoneMode);
              }}
            >
              <div className="flex flex-wrap gap-2">
                <Input
                  aria-label="Domain of the new zone"
                  placeholder="example.net"
                  className="min-w-0 flex-1 basis-48 font-mono sm:max-w-xs"
                  value={zoneName}
                  aria-invalid={zoneError !== undefined}
                  spellCheck={false}
                  autoCapitalize="none"
                  onChange={(e) => {
                    setZoneName(e.target.value);
                    setZoneError(undefined);
                  }}
                />
                <ModeSelect label="Names that are not listed" value={zoneMode} onChange={setZoneMode} />
                <Button type="submit" variant="outline">
                  <PlusIcon /> Add zone
                </Button>
              </div>
              {zoneError !== undefined && <p className="text-xs font-medium text-destructive">{zoneError}</p>}
              <p className="text-xs text-muted-foreground">
                {zoneMode === 'home'
                  ? 'The internet is never asked for this domain. A name that you do not list does not exist.'
                  : 'A name that you do not list still works as before, such as your website.'}
              </p>
            </form>
          </CardContent>
        </Card>

        <Card role="region" aria-label="Names without a zone">
          <CardHeading
            title="Names without a zone"
            description={`A short name, such as nas, also works as nas.${form.domain}.`}
          />
          <CardContent className="flex flex-col gap-2">{rows(undefined)}</CardContent>
        </Card>

        <Card>
          <CardHeading icon={HouseIcon} title="Your devices" />
          <CardContent>
            <Field
              id="local-domain"
              label="Local domain"
              {...explain(
                `Your devices are reachable as name.${form.domain}. Keep the one you have if it works. It can have dots: home.arpa is the one set aside for homes. A device uses a new one after it connects again.`,
                ['dhcp.@dnsmasq[0].domain', 'dhcp.@dnsmasq[0].local'],
              )}
              error={problems.domain}
            >
              <Input
                id="local-domain"
                className="font-mono"
                value={form.domain}
                aria-invalid={problems.domain !== undefined}
                spellCheck={false}
                autoCapitalize="none"
                onChange={(e) => {
                  const domain = e.target.value.trim();
                  update((f) => ({ ...f, domain }));
                }}
              />
            </Field>
          </CardContent>
        </Card>
      </div>
      <SaveBar
        canTry
        visible={edit !== undefined && (changes.length > 0 || !isValid(problems))}
        busy={state.phase === 'applying'}
        invalid={!isValid(problems)}
        onSave={() => {
          save(form);
        }}
        onRevert={() => {
          setEdit(undefined);
        }}
      />
    </>
  );
}
