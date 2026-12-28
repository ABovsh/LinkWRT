// MediaTek's own Wi-Fi driver, as in GL.iNet's firmware. Names, passwords and channels are on Networks &
// radios. The driver reads what is here only when the router starts, so a save asks for a restart.
import { type ReactElement, useCallback, useState } from 'react';
import { CardHeading } from '@/components/card-heading';
import { explain } from '@/components/explain';
import { PageHeader } from '@/components/layout/page-header';
import { FormSkeleton, LoadError } from '@/components/page-states';
import { SaveArea } from '@/components/save-area';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useLoad } from '@/hooks/use-load';
import { reboot } from '@/lib/api/system';
import { href } from '@/lib/router';
import { errorMessage } from '@/lib/utils';
import { BandTable, type BandRow, type CellControl } from '../wifi-driver/band-table';
import { changed, getMtkWifi, type Key, type MtkBand, type MtkStatus, setMtkWifi, type Values, waits } from './api';
import { feature } from './feature';

type Form = MtkBand & { radio: string };

const SWITCHES: { key: Key; label: string; hint: string; keys: string[] }[] = [
  {
    key: 'ofdma',
    label: 'OFDMA',
    hint: 'Serves several Wi-Fi 6 devices in one turn, which helps with many devices at once. Turn it off when a Wi-Fi 6 device keeps losing the connection.',
    keys: ['MuOfdmaDlEnable', 'MuOfdmaUlEnable'],
  },
  {
    key: 'mu_mimo',
    label: 'MU-MIMO',
    hint: 'Sends to several devices at the same time over different antennas. It helps when they are close to the router and in different directions.',
    keys: ['MuMimoDlEnable', 'MuMimoUlEnable'],
  },
  {
    key: 'beamforming',
    label: 'Beamforming',
    hint: 'Aims the signal at each device, for more speed at a distance.',
    keys: ['ETxBfEnCond'],
  },
  {
    key: 'twt',
    label: 'Target Wake Time',
    hint: 'Lets a Wi-Fi 6 device agree on when it wakes up, and sleep in between to save its battery. Turn it off when a smart device drops off the Wi-Fi.',
    keys: ['TWTSupport'],
  },
  {
    key: 'spatial_reuse',
    label: 'Spatial reuse',
    hint: 'Sends while a neighbor’s Wi-Fi is on the air, when that one is weak enough. It can help in a block of flats.',
    keys: ['SREnable'],
  },
];

const CHOICES: { key: Key; label: string; hint: string; keys: string[]; values: number[]; text: (v: number) => string }[] = [
  {
    key: 'dtim',
    label: 'Sleeping devices wake every',
    hint: 'How often a sleeping device has to listen for messages to all devices. More saves its battery, but finding a printer or a TV takes longer.',
    keys: ['DtimPeriod'],
    values: [1, 2, 3, 5],
    text: (v) => (v === 1 ? '1 beacon' : `${String(v)} beacons`),
  },
  {
    key: 'beacon',
    label: 'Beacon every',
    hint: 'How often the Wi-Fi announces itself. Leave it at 100 ms unless you know why: devices can lose the network with other values.',
    keys: ['BeaconPeriod'],
    values: [50, 100, 200, 300],
    text: (v) => `${String(v)} ms`,
  },
  {
    key: 'rts',
    label: 'Ask before sending (RTS)',
    hint: 'A device far away can talk through another one that it does not hear. Asking first prevents that and costs a little speed.',
    keys: ['RTSThreshold'],
    values: [2347, 2000, 1000, 500],
    text: (v) => (v === 2347 ? 'No' : `Over ${String(v)} bytes`),
  },
];

const withSaved = (values: readonly number[], saved: number): number[] =>
  values.includes(saved) ? [...values] : [...values, saved].sort((a, b) => a - b);

function RestartCard(): ReactElement {
  const [state, setState] = useState<'ready' | 'asking' | 'restarting'>('ready');
  const [failed, setFailed] = useState<string>();
  return (
    <Card role="status">
      <CardHeading title="Saved. Restart to use it" />
      <CardContent className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">
          {state === 'restarting'
            ? 'The router restarts. It is back in one to two minutes.'
            : 'The Wi-Fi driver reads these settings only when the router starts. A restart takes one to two minutes, without internet.'}
        </p>
        {state !== 'restarting' && (
          <Button
            variant={state === 'asking' ? 'destructive' : 'default'}
            onClick={() => {
              if (state === 'ready') {
                setState('asking');
                return;
              }
              setState('restarting');
              reboot().catch((err: unknown) => {
                setFailed(errorMessage(err));
                setState('ready');
              });
            }}
          >
            {state === 'asking' ? 'Yes, restart now' : 'Restart the router'}
          </Button>
        )}
        {failed !== undefined && <p className="text-sm text-destructive">{failed}</p>}
      </CardContent>
    </Card>
  );
}

export function MtkWifiPage(): ReactElement {
  const { data: loaded, error, reload } = useLoad(getMtkWifi);
  const [answer, setAnswer] = useState<MtkStatus>();
  const [edits, setEdits] = useState<Record<string, Values>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  const data = answer ?? loaded;
  const forms: Form[] = (data?.bands ?? []).map((b) => ({ ...b, radio: b.band, values: { ...b.values, ...edits[b.band] } }));
  const saved = new Map((data?.bands ?? []).map((b) => [b.band, b.values]));
  const dirty = forms.filter((f) => Object.keys(changed(f.values, saved.get(f.band) ?? {})).length > 0);
  const standard = forms.every((f) => Object.keys(changed(f.standard, f.values)).length === 0);

  const set = useCallback((band: string, key: Key, value: number) => {
    setEdits((e) => ({ ...e, [band]: { ...e[band], [key]: value } }));
  }, []);

  const save = async (): Promise<void> => {
    setBusy(true);
    setFailed(undefined);
    try {
      for (const f of dirty) setAnswer(await setMtkWifi(f.band, changed(f.values, saved.get(f.band) ?? {})));
      setEdits({});
    } catch (err) {
      setFailed(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const file = (keys: string[]): string[] => keys.map((k) => `/etc/wireless/mediatek: ${k}`);
  const rows: BandRow<Form>[] = [
    ...SWITCHES.map((s): BandRow<Form> => ({
      key: s.key,
      label: s.label,
      ...explain(s.hint, file(s.keys)),
      cell: (f, control: CellControl) =>
        f.values[s.key] === undefined ? undefined : (
          <Switch
            {...control}
            checked={f.values[s.key] !== 0}
            disabled={busy}
            onCheckedChange={(on) => {
              set(f.band, s.key, on ? 1 : 0);
            }}
          />
        ),
    })),
    ...CHOICES.map((c): BandRow<Form> => ({
      key: c.key,
      label: c.label,
      ...explain(c.hint, file(c.keys)),
      cell: (f, control: CellControl) => {
        const value = f.values[c.key];
        return value === undefined ? undefined : (
          <Select
            value={String(value)}
            disabled={busy}
            onValueChange={(v) => {
              set(f.band, c.key, Number(v));
            }}
          >
            <SelectTrigger {...control}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {withSaved(c.values, saved.get(f.band)?.[c.key] ?? value).map((v) => (
                <SelectItem key={v} value={String(v)}>
                  {c.text(v)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      },
    })),
  ];

  return (
    <>
      <PageHeader
        title={feature.title}
        description={feature.description}
        status={
          <>
            Network names, passwords and channels are on{' '}
            <a href={href('wifi')} className="font-medium link">
              Networks &amp; radios
            </a>
            .
          </>
        }
      />
      {error !== undefined && data === undefined ? (
        <LoadError error={error} retry={reload} />
      ) : data === undefined ? (
        <FormSkeleton />
      ) : (
        <div className="flex flex-col gap-4">
          {waits(data.bands) && <RestartCard />}
          <Card>
            <CardHeading title="How the air is shared" description="For all networks of a band." />
            <CardContent className="flex flex-col gap-4">
              {forms.length === 0 ? (
                <p className="text-sm text-muted-foreground">MilkFlint does not find the settings of this driver.</p>
              ) : (
                <BandTable topic="mtk" forms={forms} rows={rows} />
              )}
              {!standard && (
                <Button
                  size="sm"
                  variant="outline"
                  className="self-start"
                  disabled={busy}
                  onClick={() => {
                    setEdits(Object.fromEntries(forms.map((f) => [f.band, f.standard])));
                  }}
                >
                  Back to the standard values
                </Button>
              )}
              {failed !== undefined && <p className="text-sm text-destructive">{failed}</p>}
            </CardContent>
          </Card>
        </div>
      )}
      <SaveArea
        visible={dirty.length > 0}
        busy={busy}
        invalid={false}
        warnings={[]}
        confirm={undefined}
        onSave={() => {
          void save();
        }}
        onRevert={() => {
          setEdits({});
        }}
      />
    </>
  );
}
