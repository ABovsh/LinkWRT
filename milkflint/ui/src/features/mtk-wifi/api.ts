// The settings of MediaTek's own Wi-Fi driver (features/mtk-wifi/rpcd.uc).
import { z } from 'zod';
import { call } from '@/lib/ubus';

export const KEYS = ['ofdma', 'mu_mimo', 'beamforming', 'twt', 'spatial_reuse', 'dtim', 'beacon', 'rts'] as const;
export type Key = (typeof KEYS)[number];

const valuesSchema = z.partialRecord(z.enum(KEYS), z.number());
export type Values = z.output<typeof valuesSchema>;

const bandSchema = z.object({
  band: z.enum(['2g', '5g']),
  /** What is saved, and what the driver took at the last start. */
  values: valuesSchema,
  running: valuesSchema,
  /** As the firmware came. */
  standard: valuesSchema,
});
export type MtkBand = z.output<typeof bandSchema>;

const statusSchema = z.object({
  bands: z.array(bandSchema),
  /** The interfaces that it made for networks: ra0, rax0… */
  names: z.array(z.string()),
});
export type MtkStatus = z.output<typeof statusSchema>;

export const getMtkWifi = (): Promise<MtkStatus> => call('milkflint.mtk-wifi', 'status', {}, statusSchema);

const ERRORS: Record<string, string> = {
  input: 'The router refused this value.',
  write: 'The router could not save this.',
};

export async function setMtkWifi(band: string, values: Values): Promise<MtkStatus> {
  const r = await call('milkflint.mtk-wifi', 'set', { band, values }, z.union([statusSchema, z.object({ error: z.string() })]));
  if ('error' in r) throw new Error(ERRORS[r.error] ?? 'The router could not change this.');
  return r;
}

/** The values of a band that differ, and only those. */
export function changed(now: Values, saved: Values): Values {
  return Object.fromEntries(KEYS.filter((k) => now[k] !== undefined && now[k] !== saved[k]).map((k) => [k, now[k]]));
}

/** True when the driver still works with something else than what is saved. */
export function waits(bands: readonly MtkBand[]): boolean {
  return bands.some((b) => Object.keys(changed(b.values, b.running)).length > 0);
}
