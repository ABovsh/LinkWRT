import { BookMarkedIcon } from 'lucide-react';
import { lazyPage } from '../lazy-page';
import type { Feature } from '../types';

export const feature = {
  id: 'local-dns',
  title: 'Local DNS',
  description: 'Your own names and zones at home.',
  icon: BookMarkedIcon,
  group: 'network',
  order: 11,
  routerOnly: true,
  page: lazyPage(
    () => import('./page'),
    (m) => m.LocalDnsPage,
  ),
} satisfies Feature;
