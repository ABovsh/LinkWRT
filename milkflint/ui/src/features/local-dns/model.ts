// Local DNS: your own names, and the zones they are in. The router's own DNS (dnsmasq) answers them,
// so they work with and without AdGuard Home. A name is a `domain` section of dhcp, one for each
// name, as it always was. A zone only says what happens to the names that are not listed.
//
// A name that is public too needs one line more: without it dnsmasq gives our IPv4 address and asks
// the internet for the IPv6 one and the HTTPS record, and a browser goes there. The lines are in
// dnsmasq's `server` list, and milkflint.localdns.lines remembers which of them are ours.
import { type HostHint, hintName, ipToInt } from '@/lib/api/network';
import { isLocalName } from '../firewall/model';
import { type Change, list, type Section, str } from '@/lib/api/uci';

/** 'public': the other names in it are the ones of the internet. 'home': it exists only here. */
export type ZoneMode = 'public' | 'home';

export interface Zone {
  key: string;
  section: string | undefined;
  name: string;
  mode: ZoneMode;
}

/** One address, and all the names that lead to it. */
export interface Host {
  key: string;
  ip: string;
  /** whole names: "docker.example.net", or "nas" */
  names: readonly string[];
}

/** A device with an address, to choose from. */
export interface Target {
  ip: string;
  name: string;
  /** undefined for this router */
  mac: string | undefined;
  /** the router always gives it this address */
  reserved: boolean;
  /** its host section in dhcp, which can hold only a name */
  section: string | undefined;
}

export interface LocalDnsForm {
  domain: string;
  /** addresses to reserve with the save */
  reserve: readonly string[];
  zones: readonly Zone[];
  hosts: readonly Host[];
}

export interface LocalDnsData {
  form: LocalDnsForm;
  dnsmasq: string | undefined;
  /** the domain sections as they are: a name can have more than one */
  records: readonly { section: string; names: readonly string[]; ip: string }[];
  servers: readonly string[];
  lines: readonly string[];
  hasOwnSection: boolean;
}

const LABEL = '[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?';
const NAME = new RegExp(`^(?=.{1,253}$)${LABEL}(\\.${LABEL})*$`);
const DOMAIN = /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;

export const isAddress = (ip: string): boolean =>
  ipToInt(ip) !== undefined || (/^[0-9a-f:]+(:\d+\.\d+\.\d+\.\d+)?$/i.test(ip) && ip.split(':').length > 2 && ip.length <= 45);
export const isName = (name: string): boolean => NAME.test(name);
export const isDomain = (name: string): boolean => DOMAIN.test(name);
const inside = (name: string, zone: string): boolean => name === zone || name.endsWith(`.${zone}`);

/** The zone of a name: the smallest one that has it. */
export function zoneOf<T extends { name: string }>(name: string, zones: readonly T[]): T | undefined {
  return zones.filter((z) => inside(name, z.name)).sort((a, b) => b.name.length - a.name.length)[0];
}

/** "docker.example.net" in example.net → "docker"; the zone itself → "@". */
export const shortName = (name: string, zone: string): string => (name === zone ? '@' : name.slice(0, -zone.length - 1));

/** What a person types in a zone: "docker", "docker.example.net", or "@". */
export function fullName(typed: string, zone: string | undefined): string {
  const name = typed.trim().toLowerCase().replace(/\.$/, '');
  if (zone === undefined || name === '') return name;
  if (name === '@') return zone;
  return inside(name, zone) ? name : `${name}.${zone}`;
}

export function read(dhcp: readonly Section[], milkflint: readonly Section[]): LocalDnsData {
  const dnsmasq = dhcp.find((s) => s['.type'] === 'dnsmasq');
  const own = milkflint.find((s) => s['.name'] === 'localdns');
  const records = dhcp
    .filter((s) => s['.type'] === 'domain')
    .map((s) => ({ section: s['.name'], names: list(s, 'name').map((n) => n.toLowerCase()), ip: str(s, 'ip') ?? '' }));
  const hosts: { key: string; ip: string; names: string[] }[] = [];
  for (const r of records) {
    const there = r.ip === '' ? undefined : hosts.find((h) => h.ip === r.ip);
    if (there === undefined) hosts.push({ key: r.section, ip: r.ip, names: [...new Set(r.names)] });
    else there.names.push(...r.names.filter((n) => !there.names.includes(n)));
  }
  return {
    form: {
      domain: str(dnsmasq, 'domain') ?? 'lan',
      reserve: [],
      zones: milkflint
        .filter((s) => s['.type'] === 'dnszone')
        .map((s) => ({
          key: s['.name'],
          section: s['.name'],
          name: str(s, 'name') ?? '',
          mode: str(s, 'mode') === 'home' ? 'home' : 'public',
        })),
      hosts,
    },
    dnsmasq: dnsmasq?.['.name'],
    records,
    servers: list(dnsmasq, 'server'),
    lines: list(own, 'lines'),
    hasOwnSection: own !== undefined,
  };
}

/** What the names can lead to: this router, and every device with an address, by name. */
export function targets(
  hints: Readonly<Record<string, HostHint>>,
  dhcp: readonly Section[],
  routerIp: string | undefined,
): Target[] {
  const out: Target[] = [];
  const hosts = dhcp.filter((s) => s['.type'] === 'host');
  const hostOf = (mac: string): Section | undefined => hosts.find((h) => list(h, 'mac').some((m) => m.toUpperCase() === mac));
  for (const h of hosts) {
    const ip = str(h, 'ip');
    const mac = list(h, 'mac')[0]?.toUpperCase();
    if (ip !== undefined && ipToInt(ip) !== undefined && mac !== undefined)
      out.push({
        ip,
        name: str(h, 'name') ?? hintName(hints[mac]) ?? 'Unnamed device',
        mac,
        reserved: true,
        section: h['.name'],
      });
  }
  for (const [key, hint] of Object.entries(hints)) {
    const mac = key.toUpperCase();
    const host = hostOf(mac);
    for (const ip of hint.ipaddrs ?? []) {
      if (ip === routerIp || out.some((t) => t.ip === ip)) continue;
      // one that has a reserved address leaves its old one soon
      if (host !== undefined && str(host, 'ip') !== undefined) continue;
      const name = str(host, 'name') ?? hintName(hint) ?? 'Unnamed device';
      out.push({ ip, name, mac, reserved: false, section: host?.['.name'] });
    }
  }
  out.sort((a, b) => `${a.name} ${a.ip}`.localeCompare(`${b.name} ${b.ip}`, 'en', { numeric: true }));
  return routerIp === undefined
    ? out
    : [{ ip: routerIp, name: 'This router', mac: undefined, reserved: true, section: undefined }, ...out];
}

function reserveChanges(f: LocalDnsForm, devices: readonly Target[]): Change[] {
  return devices.flatMap((d): Change[] => {
    if (d.reserved || d.mac === undefined || !f.reserve.includes(d.ip) || !f.hosts.some((h) => h.ip === d.ip)) return [];
    return [
      d.section === undefined
        ? {
            op: 'add',
            config: 'dhcp',
            type: 'host',
            values: { mac: d.mac, ip: d.ip, dns: '1', ...(isLocalName(d.name) ? { name: d.name } : {}) },
          }
        : { op: 'set', config: 'dhcp', section: d.section, values: { ip: d.ip } },
    ];
  });
}

/** The lines that keep the names at home. */
export function linesOf(f: LocalDnsForm): string[] {
  const lines = new Set<string>();
  for (const z of f.zones) if (z.mode === 'home') lines.add(`/${z.name}/`);
  const names = f.hosts.flatMap((h) => (h.ip === '' ? [] : h.names));
  for (const name of names) {
    // a short name is in the local domain, which is never asked outside
    if (!name.includes('.') || inside(name, f.domain.toLowerCase())) continue;
    const zone = zoneOf(name, f.zones);
    if (zone?.mode === 'home') continue;
    lines.add(`/${name}/`);
    // a whole domain: only that name is ours, and the ones below it are not
    if (name === zone?.name || name.split('.').length === 2) lines.add(`/*.${name}/#`);
  }
  return [...lines].sort();
}

/** Names from before this page that can still get the internet's answer for IPv6. */
export function unguarded(data: LocalDnsData): string[] {
  return linesOf(data.form)
    .filter((l) => !l.endsWith('#') && !data.servers.includes(l))
    .map((l) => l.slice(1, -1));
}

export interface Problems {
  domain?: string;
  zones: Record<string, string>;
  hosts: Record<string, string>;
}

export function validate(f: LocalDnsForm): Problems {
  const zones: Record<string, string> = {};
  const hosts: Record<string, string> = {};
  for (const z of f.zones) {
    if (!isDomain(z.name)) zones[z.key] = 'Letters, digits and hyphens, with dots between the parts.';
    else if (f.zones.some((o) => o !== z && o.name === z.name)) zones[z.key] = 'You have this zone twice.';
  }
  for (const h of f.hosts) {
    const wrong = h.names.find((n) => !isName(n));
    if (h.names.length === 0) hosts[h.key] = 'Give it a name.';
    else if (wrong !== undefined) hosts[h.key] = `${wrong} is not a name: letters, digits and hyphens.`;
    else if (!isAddress(h.ip)) hosts[h.key] = 'Choose a device, or type its address.';
  }
  return {
    ...(isDomain(f.domain) ? {} : { domain: 'Letters, digits and hyphens, with dots between the parts.' }),
    zones,
    hosts,
  };
}

export const isValid = (p: Problems): boolean =>
  p.domain === undefined && Object.keys(p.zones).length === 0 && Object.keys(p.hosts).length === 0;

const pair = (name: string, ip: string): string => `${name} ${ip}`;

/** Only what differs. Nothing here touches the local domain, unless a person changed it. */
export function toChanges(f: LocalDnsForm, data: LocalDnsData, devices: readonly Target[] = []): Change[] {
  const changes = reserveChanges(f, devices);

  // the names
  const wanted = new Set(f.hosts.flatMap((h) => h.names.map((n) => pair(n, h.ip))));
  const have = new Set<string>();
  for (const r of data.records) {
    const pairs = r.names.map((n) => pair(n, r.ip));
    if (pairs.length > 0 && pairs.every((p) => wanted.has(p) && !have.has(p))) for (const p of pairs) have.add(p);
    else changes.push({ op: 'delete', config: 'dhcp', section: r.section });
  }
  for (const h of f.hosts)
    for (const name of h.names) {
      if (have.has(pair(name, h.ip))) continue;
      have.add(pair(name, h.ip));
      changes.push({ op: 'add', config: 'dhcp', type: 'domain', values: { name, ip: h.ip } });
    }

  // the zones
  const kept = new Set(f.zones.map((z) => z.section));
  for (const z of data.form.zones)
    if (z.section !== undefined && !kept.has(z.section)) changes.push({ op: 'delete', config: 'milkflint', section: z.section });
  for (const z of f.zones) {
    const values = { name: z.name, mode: z.mode };
    const old = data.form.zones.find((o) => o.section === z.section && z.section !== undefined);
    if (z.section === undefined) changes.push({ op: 'add', config: 'milkflint', type: 'dnszone', values });
    else if (old?.name !== z.name || old.mode !== z.mode)
      changes.push({ op: 'set', config: 'milkflint', section: z.section, values });
  }

  if (data.dnsmasq === undefined) return changes;
  if (f.domain !== data.form.domain)
    changes.push({ op: 'set', config: 'dhcp', section: data.dnsmasq, values: { domain: f.domain, local: `/${f.domain}/` } });

  // the lines: ours are exchanged, and the ones of a person stay
  const lines = linesOf(f);
  const others = data.servers.filter((s) => !data.lines.includes(s));
  const servers = [...others, ...lines.filter((l) => !others.includes(l))];
  if (servers.join() !== data.servers.join())
    changes.push(
      servers.length > 0
        ? { op: 'set', config: 'dhcp', section: data.dnsmasq, values: { server: servers } }
        : { op: 'unset', config: 'dhcp', section: data.dnsmasq, options: ['server'] },
    );
  const mine = lines.filter((l) => !others.includes(l));
  if (mine.join() !== data.lines.join()) {
    if (mine.length > 0)
      changes.push(
        data.hasOwnSection
          ? { op: 'set', config: 'milkflint', section: 'localdns', values: { lines: mine } }
          : { op: 'add', config: 'milkflint', type: 'localdns', name: 'localdns', values: { lines: mine } },
      );
    else if (data.hasOwnSection) changes.push({ op: 'unset', config: 'milkflint', section: 'localdns', options: ['lines'] });
  }
  return changes;
}

/** A domain that has some of your names and no zone yet, with those names. */
export function zoneIdea(f: LocalDnsForm): { zone: string; names: string[] } | undefined {
  const found = new Map<string, string[]>();
  for (const name of f.hosts.flatMap((h) => h.names)) {
    const parts = name.split('.');
    if (parts.length < 2 || zoneOf(name, f.zones) !== undefined || inside(name, f.domain.toLowerCase())) continue;
    const zone = parts.length === 2 ? name : parts.slice(1).join('.');
    found.set(zone, [...(found.get(zone) ?? []), name]);
  }
  return [...found].map(([zone, names]) => ({ zone, names })).sort((a, b) => b.names.length - a.names.length)[0];
}

/** Who answers a name, from the saved settings. */
export function whoAnswers(name: string, f: LocalDnsForm): 'you' | 'nobody' | 'devices' | 'internet' {
  const asked = name.toLowerCase();
  const domain = f.domain.toLowerCase();
  const names = f.hosts.flatMap((h) => h.names);
  if (names.includes(asked) || (inside(asked, domain) && names.includes(shortName(asked, domain)))) return 'you';
  if (!asked.includes('.') || inside(asked, domain)) return 'devices';
  if (zoneOf(asked, f.zones)?.mode === 'home') return 'nobody';
  return 'internet';
}
