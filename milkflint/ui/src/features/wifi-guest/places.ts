// MediaTek's own Wi-Fi driver (GL.iNet's firmware) has a few interfaces for each radio, with fixed
// names. A network that is added has to take one: without a name, the driver's service stops working.
import { bool, list, type Change, type Section, str } from '@/lib/api/uci';
import { isGuestNetwork } from './guest';

/** Per radio the names that are still free, and the section that has one but does nothing. */
export type Places = Record<string, { name: string; instead?: string }[]>;

/** `names` are the interfaces that the driver made: ra0, ra1, rax0… */
export function freePlaces(wireless: readonly Section[], names: readonly string[]): Places {
  const aps = wireless.filter((s) => s['.type'] === 'wifi-iface');
  const places: Places = {};
  for (const radio of wireless.filter((s) => s['.type'] === 'wifi-device')) {
    const own = aps.filter((s) => str(s, 'device') === radio['.name'] && str(s, 'ifname') !== undefined);
    const prefix = own.map((s) => /^(ra|rax)\d+$/.exec(str(s, 'ifname') ?? '')?.[1]).find((p) => p !== undefined);
    if (prefix === undefined) continue;
    places[radio['.name']] = names
      .filter((n) => n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length)))
      .flatMap((name) => {
        const has = own.find((s) => str(s, 'ifname') === name);
        if (has === undefined) return [{ name }];
        // GL.iNet's own IoT network, which nobody turned on and no page here shows
        const idle = bool(has, 'disabled') && !list(has, 'network').some((n) => n === 'lan' || isGuestNetwork(n));
        return idle ? [{ name, instead: has['.name'] }] : [];
      })
      .sort((a, b) => Number('instead' in a) - Number('instead' in b));
  }
  return places;
}

/** The changes, with a place for each network that is added. The page has checked that there are enough. */
export function withPlaces(changes: Change[], places: Places | undefined): Change[] {
  if (places === undefined) return changes;
  const used: Record<string, number> = {};
  return changes.flatMap((c): Change[] => {
    if (c.op !== 'add' || c.config !== 'wireless' || c.type !== 'wifi-iface') return [c];
    const radio = String(c.values['device']);
    const n = (used[radio] = (used[radio] ?? 0) + 1);
    const place = places[radio]?.[n - 1];
    if (place === undefined) return [];
    const add: Change = { ...c, values: { ...c.values, ifname: place.name } };
    return place.instead === undefined ? [add] : [{ op: 'delete', config: 'wireless', section: place.instead }, add];
  });
}

/** A line in the settings that has one of the driver's interfaces. */
export interface Line {
  section: string;
  device: string;
  name: string;
}

export function linesOf(wireless: readonly Section[]): Line[] {
  return wireless.flatMap((s) => {
    const device = str(s, 'device');
    const name = str(s, 'ifname');
    return s['.type'] === 'wifi-iface' && device !== undefined && name !== undefined && /^rax?[1-9]\d*$/.test(name)
      ? [{ section: s['.name'], device, name }]
      : [];
  });
}

/**
 * MediaTek's service counts the lines, and with one less the driver starts again: the Wi-Fi is gone for
 * most of a minute, and after a restart of the router there is no place for the next network. So a
 * network that is removed leaves a line that is off, as mtk-spares.uc of GlinetMilkUI makes them.
 */
export function leaveSpares(changes: Change[], lines: readonly Line[], password: () => string): Change[] {
  return changes.flatMap((c): Change[] => {
    const line = c.op === 'delete' && c.config === 'wireless' ? lines.find((l) => l.section === c.section) : undefined;
    if (line === undefined) return [c];
    const values = {
      device: line.device,
      network: 'milkspare',
      mode: 'ap',
      ifname: line.name,
      ssid: 'spare',
      encryption: 'psk2',
      key: password(),
      hidden: '1',
      isolate: '1',
      disabled: '1',
    };
    return [c, { op: 'add', config: 'wireless', type: 'wifi-iface', name: `milkspare_${line.name}`, values }];
  });
}
