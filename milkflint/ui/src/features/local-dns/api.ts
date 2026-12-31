import { z } from 'zod';
import { call } from '@/lib/ubus';

const answerSchema = z.object({ found: z.boolean(), v4: z.array(z.string()), v6: z.array(z.string()) });
const lookupSchema = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  name: z.string().optional(),
  adguard: z.boolean().optional(),
  /** what the router's own DNS says */
  own: answerSchema.nullish(),
  /** what a device gets: AdGuard Home can block it before */
  device: answerSchema.nullish(),
  /** what blocks it in AdGuard Home */
  rule: z.string().nullish(),
});
export type Lookup = z.output<typeof lookupSchema>;

export function lookup(name: string): Promise<Lookup> {
  return call('milkflint.dns', 'lookup', { name }, lookupSchema);
}

/** AdGuard Home keeps old answers after a save, so it is told to forget them. */
export function forgetAnswers(): Promise<{ ok: boolean }> {
  return call('milkflint.dns', 'forget', {}, z.object({ ok: z.boolean() }));
}
