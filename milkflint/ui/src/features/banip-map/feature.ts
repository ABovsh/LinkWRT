import { RadarIcon } from 'lucide-react';
import { lazyPage } from '../lazy-page';
import type { Feature } from '../types';

export const feature = {
  id: 'banip-map',
  title: 'banIP Map',
  description: 'Who banIP blocks, live on a map of the world.',
  icon: RadarIcon,
  group: 'security',
  order: 51,
  routerOnly: true,
  page: lazyPage(
    () => import('./page'),
    (m) => m.BanipMapPage,
  ),
} satisfies Feature;
