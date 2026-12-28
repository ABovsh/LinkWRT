// OpenWrt 25.x / LinkWRT gate for roaming + mesh pages.
import { OURS } from '@/features/upgrade/keep';
import type { Board } from '@/lib/api/system';

/** True when this firmware is LinkWRT or an OpenWrt 25.x release. */
export function supports25RoamingMesh(board: Board | undefined): boolean {
  const dist = board?.release?.distribution ?? '';
  const ver = board?.release?.version ?? '';
  if (OURS.test(dist)) return true;
  return ver.startsWith('25.');
}
