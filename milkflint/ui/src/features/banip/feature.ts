import { ShieldXIcon } from 'lucide-react';
import { lazyPage } from '../lazy-page';
import type { Feature } from '../types';

export const feature = {
  id: 'banip',
  title: 'banIP',
  description: 'IP blocklists and threat filtering.',
  icon: ShieldXIcon,
  group: 'security',
  order: 50,
  routerOnly: true,
  // GL.iNet's package lists do not have it, or only a version that this page does not know
  needs: { apk: true },
  page: lazyPage(
    () => import('./page'),
    (m) => m.BanipPage,
  ),
} satisfies Feature;
