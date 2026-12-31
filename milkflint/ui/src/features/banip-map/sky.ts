// What flies on the live map of banIP: each blocked connection, from its country to the shield around
// home. Kept outside of React, because it changes on every frame.
import { mapX, mapY } from '../traffic-flow/flat-map';
import { countryCenter } from '../traffic-flow/world-data';
import type { Live, LiveHit } from '../banip/api';

/** How many fly at once: a big attack has thousands. */
const MOST = 70;
/** Seconds of flight, and until its line is gone. */
export const FLIGHT = 1.25;
export const GONE = 3.4;

export interface Comet {
  cc: string;
  /** where it starts on the flat map (0 to 1) */
  x: number;
  y: number;
  /** a device at home that wanted to go there */
  out: boolean;
  /** in seconds of the picture, from its first frame */
  born: number | undefined;
}

/** The same address is always at the same place, a little beside the middle of its country. */
function beside(ip: string): readonly [number, number] {
  let h = 7;
  for (let i = 0; i < ip.length; i++) h = (h * 31 + ip.charCodeAt(i)) % 65_521;
  return [((h % 97) / 97 - 0.5) * 0.012, (((h >> 7) % 89) / 89 - 0.5) * 0.012];
}

export class Sky {
  comets: Comet[] = [];

  launch(hit: LiveHit): void {
    const center = countryCenter(hit.cc);
    if (center === undefined) return;
    const [dx, dy] = beside(hit.ip);
    this.comets.push({
      cc: hit.cc,
      x: mapX(center[1]) + dx,
      y: mapY(center[0]) + dy,
      out: hit.dir === 'out',
      born: undefined,
    });
    if (this.comets.length > MOST) this.comets.shift();
  }

  /** The ones that are still to be seen at `t`. */
  at(t: number): readonly Comet[] {
    for (const c of this.comets) c.born ??= t;
    this.comets = this.comets.filter((c) => t - (c.born ?? t) < GONE);
    return this.comets;
  }

  clear(): void {
    this.comets = [];
  }
}

export type Counts = ReadonlyMap<string, number>;

export const countryName = (cc: string): string => countryCenter(cc)?.[2] ?? (cc === '' ? 'Unknown place' : cc);

export function add(counts: Counts, key: string): Counts {
  return new Map(counts).set(key, (counts.get(key) ?? 0) + 1);
}

export function highest(counts: Counts, n: number): { key: string; count: number }[] {
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

/** How strong each country glows, 0 to 1. One with a tenth of the blocks is still easy to see. */
export function heat(counts: Counts): Map<string, number> {
  const max = Math.max(1, ...counts.values());
  return new Map([...counts].map(([cc, n]) => [cc, Math.log1p(n) / Math.log1p(max)]));
}

export const portKey = (h: Pick<LiveHit, 'proto' | 'dport'>): string =>
  h.proto.startsWith('icmp') ? h.proto : `${h.proto}/${h.dport}`;

export interface Sample {
  now: number;
  packets: number | null;
  count: number;
}

export const sampleOf = (l: Live): Sample => ({ now: l.now, packets: l.packets ?? null, count: l.count ?? 0 });

/** Blocks in a minute, and if the log had them all. A counter that went down started again. */
export function rateOf(samples: readonly Sample[]): { perMinute: number; all: boolean } | undefined {
  const first = samples[0];
  const last = samples.at(-1);
  if (first === undefined || last === undefined || last.now <= first.now) return undefined;
  let counted = 0;
  let listed = 0;
  samples.forEach((s, i) => {
    const before = samples[i - 1];
    if (before === undefined) return;
    listed += s.count;
    counted += s.packets === null || before.packets === null ? s.count : Math.max(0, s.packets - before.packets);
  });
  return {
    perMinute: Math.round((Math.max(counted, listed) * 60) / (last.now - first.now)),
    all: counted <= listed + Math.max(3, listed * 0.2),
  };
}
