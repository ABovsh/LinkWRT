// The name of a backup's file. Plain functions, so ui/tests can run them.
import type { Board } from '@/lib/api/system';
import { ADDON } from '@/lib/product';
import { routerName } from '@/lib/router-name';

/** A part of a file name that every computer takes. */
const part = (s: string): string => s.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
const two = (n: number): string => String(n).padStart(2, '0');

/**
 * LinkWRT-backup-GL-BE14000-attic-2026-12-28.tar.gz: two routers and one
 * Downloads folder give two files. The router's own name is left out while it
 * is still the one the firmware came with.
 */
export function backupName(board: Board | undefined, now: Date): string {
  const model = part((board?.model ?? '').replace(/^GL\.iNet\s+/i, ''));
  const own = routerName(board) === board?.hostname ? part(board.hostname) : '';
  const day = `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const firmware = ADDON ? 'LinkUI' : part(board?.release?.distribution ?? 'LinkWRT');
  return `${[firmware, 'backup', model, own === model ? '' : own, day].filter((x) => x !== '').join('-')}.tar.gz`;
}
