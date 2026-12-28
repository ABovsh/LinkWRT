import { FanIcon } from 'lucide-react';
import { lazyPage } from '../lazy-page';
import type { Feature } from '../types';

export const feature = {
  id: 'controls',
  title: 'Fan & Lights',
  description: 'The fan, the lights, and the switch on the side of the router.',
  icon: FanIcon,
  group: 'system',
  order: 35,
  needs: { controls: true },
  page: lazyPage(
    () => import('./page'),
    (m) => m.ControlsPage,
  ),
} satisfies Feature;
