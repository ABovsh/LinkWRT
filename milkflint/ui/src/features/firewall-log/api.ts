import { z } from 'zod';
import { type Change, bool, getConfig, str } from '@/lib/api/uci';
import { ADDON } from '@/lib/product';
import { call, exec } from '@/lib/ubus';

export interface FirewallLogSettings {
  /** MilkUI's own log, on an OpenWrt without the log program of the images. */
  own?: boolean;
  enabled: boolean;
  mode: 'verdict' | 'probe';
  ipv6: boolean;
  other: boolean;
  /** Download the country database by itself, about once a month. */
  geoAuto: boolean;
}

const statusSchema = z.object({
  installed: z.boolean(),
  own: z.boolean().default(false),
  rules: z.boolean(),
  zone_found: z.boolean(),
  port_count: z.number(),
  geoip: z.boolean(),
  geo_reason: z.string(),
  geo_stale: z.boolean(),
  update_state: z.string(),
  update_message: z.string(),
  has_key: z.boolean(),
  zones: z.boolean(),
});

export type FirewallLogStatus = z.output<typeof statusSchema>;

const rowSchema = z.object({
  time: z.string(),
  verdict: z.enum(['blocked', 'allowed', 'other', 'probe']),
  source: z.string(),
  destination: z.string(),
  port: z.number(),
  protocol: z.string(),
  country: z.string(),
  country_code: z.string(),
});

export type FirewallLogRow = z.output<typeof rowSchema>;

const eventsSchema = z.object({
  total: z.number(),
  rows: z.array(rowSchema),
  geoip: z.boolean(),
});

export interface EventQuery {
  verdict: 'all' | 'blocked' | 'allowed' | 'other' | 'probe';
  protocol: 'all' | 'tcp' | 'udp' | 'icmp';
  search: string;
}

export async function loadLogSettings(addon = ADDON): Promise<FirewallLogSettings | null> {
  const [own, watch, milkflint] = await Promise.all([
    addon ? loadLogStatus().then((s) => s.own) : false,
    getConfig('infra-port-watch').catch((): never[] => []),
    getConfig('milkflint').catch((): never[] => []),
  ]);
  if (own) {
    const log = milkflint.find((x) => x['.name'] === 'firewalllog');
    const geo = milkflint.find((x) => x['.name'] === 'geoip');
    return {
      own: true,
      enabled: bool(log, 'enabled'),
      mode: 'verdict',
      ipv6: bool(log, 'ipv6', true),
      other: bool(log, 'log_other_ports'),
      geoAuto: bool(geo, 'auto'),
    };
  }
  const s = watch.find((x) => x['.name'] === 'main');
  if (s === undefined) return null;
  const mode = str(s, 'mode');
  return {
    enabled: bool(s, 'enabled'),
    mode: mode === 'probe' ? 'probe' : 'verdict',
    ipv6: bool(s, 'ipv6', true),
    other: bool(s, 'log_other_ports'),
    geoAuto: bool(
      milkflint.find((x) => x['.name'] === 'geoip'),
      'auto',
      true,
    ),
  };
}

export function loadLogStatus(): Promise<FirewallLogStatus> {
  return call('milkflint.firewalllog', 'status', {}, statusSchema);
}

export function loadLogEvents(query: EventQuery): Promise<z.output<typeof eventsSchema>> {
  return call('milkflint.firewalllog', 'events', { ...query, limit: 50 }, eventsSchema);
}

const REFUSED: Record<string, string> = {
  zone: 'The firewall has no zone with the internet connection, so there is nothing to log.',
  rules: 'The firewall did not accept the log rules, so they were taken out again. Its other rules are as they were.',
  write: 'The router could not write the log rules. Is its storage full?',
};

export async function syncLog(): Promise<void> {
  const { error } = await call(
    'milkflint.firewalllog',
    'sync',
    {},
    z.object({ enabled: z.boolean(), error: z.string().default('') }),
  );
  if (error !== '') throw new Error(REFUSED[error] ?? 'The firewall did not reload with the log rules.');
}

export function updateGeo(): Promise<void> {
  return exec('milkflint.firewalllog', 'geoip');
}

/** Save a MaxMind license key on the router, or clear it when `key` is empty. The key is not returned. */
export function setMaxMindKey(key: string): Promise<boolean> {
  return call('milkflint.firewalllog', 'set_key', { key }, z.object({ ok: z.boolean(), error: z.string().optional() })).then(
    (result) => result.ok,
  );
}

export function toChanges(f: FirewallLogSettings): Change[] {
  if (f.own === true)
    return [
      {
        op: 'set',
        config: 'milkflint',
        section: 'firewalllog',
        values: { enabled: f.enabled ? '1' : '0', ipv6: f.ipv6 ? '1' : '0', log_other_ports: f.other ? '1' : '0' },
      },
    ];
  return [
    {
      op: 'set',
      config: 'infra-port-watch',
      section: 'main',
      values: {
        enabled: f.enabled ? '1' : '0',
        mode: f.mode,
        ipv6: f.ipv6 ? '1' : '0',
        log_other_ports: f.other ? '1' : '0',
      },
    },
    { op: 'set', config: 'milkflint', section: 'geoip', values: { auto: f.geoAuto ? '1' : '0' } },
  ];
}
