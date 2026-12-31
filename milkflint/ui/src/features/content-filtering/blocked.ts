// Blocked lookups, sorted and together. AdGuard Home sends the newest ones first.
import type { BlockedLogItem } from './api';

export type BlockedView = 'each' | 'domain' | 'device';
export type BlockedKey = 'time' | 'domain' | 'device' | 'count';

export interface BlockedGroup {
  /** the site, or the device's address */
  key: string;
  name: string;
  count: number;
  /** ms */
  last: number;
  /** the devices that asked for the site, or the sites of the device: most often first */
  others: string[];
}

type Item = Pick<BlockedLogItem, 'time' | 'domain' | 'client_ip' | 'client_name'>;
const at = (x: Pick<Item, 'time'>): number => {
  const t = Date.parse(x.time);
  return Number.isNaN(t) ? 0 : t;
};

export function sortBlocked<T extends Item>(items: readonly T[], key: BlockedKey, down: boolean): T[] {
  const by = (a: T, b: T): number =>
    key === 'domain'
      ? a.domain.localeCompare(b.domain)
      : key === 'device'
        ? a.client_name.localeCompare(b.client_name)
        : at(a) - at(b);
  return [...items].sort((a, b) => {
    const n = down ? by(b, a) : by(a, b);
    return n === 0 ? at(b) - at(a) : n;
  });
}

export function groupBlocked(items: readonly Item[], view: 'domain' | 'device'): BlockedGroup[] {
  const groups = new Map<string, { group: BlockedGroup; others: Map<string, number> }>();
  for (const x of items) {
    const key = view === 'domain' ? x.domain : x.client_ip;
    const other = view === 'domain' ? x.client_name : x.domain;
    let g = groups.get(key);
    if (g === undefined) {
      g = {
        group: { key, name: view === 'domain' ? x.domain : x.client_name, count: 0, last: 0, others: [] },
        others: new Map(),
      };
      groups.set(key, g);
    }
    g.group.count++;
    g.group.last = Math.max(g.group.last, at(x));
    g.others.set(other, (g.others.get(other) ?? 0) + 1);
  }
  return [...groups.values()].map(({ group, others }) => ({
    ...group,
    others: [...others].sort((a, b) => b[1] - a[1]).map(([name]) => name),
  }));
}

export function sortGroups(groups: readonly BlockedGroup[], key: BlockedKey, down: boolean): BlockedGroup[] {
  const by = (a: BlockedGroup, b: BlockedGroup): number =>
    key === 'count' ? a.count - b.count : key === 'time' ? a.last - b.last : a.name.localeCompare(b.name);
  return [...groups].sort((a, b) => {
    const n = down ? by(b, a) : by(a, b);
    return n === 0 ? b.last - a.last : n;
  });
}
