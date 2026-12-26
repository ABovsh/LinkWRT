// The history of changes (features/history). The router compares its settings
// with the last time by itself; the page only says which page saved. It asks
// after a save, and when a person leaves a page, so a page that saves in a way
// of its own is in it too. It never stops a save: without an answer, the
// change is found the next time.
import { z } from 'zod';
import type { FeatureId } from '@/features/ids';
import { call } from '@/lib/ubus';

export async function noteChange(page: FeatureId | ''): Promise<void> {
  await call('milkflint.history', 'note', { page }, z.object({ ok: z.boolean().optional() })).catch(() => undefined);
}
