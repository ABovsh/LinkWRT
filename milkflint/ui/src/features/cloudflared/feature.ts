import { CloudIcon } from 'lucide-react';
import { lazyPage } from '../lazy-page';
import type { Feature } from '../types';

export const feature = {
  id: 'cloudflared',
  title: 'Cloudflare Tunnel',
  description:
    'Reach services at home through Cloudflare, with no open port. Installed only when you want it, and off until you turn it on.',
  icon: CloudIcon,
  group: 'vpn',
  order: 50,
  routerOnly: true,
  // GL.iNet's package lists do not have it, or only a version that this page does not know
  needs: { apk: true },
  page: lazyPage(
    () => import('./page'),
    (m) => m.CloudflaredPage,
  ),
} satisfies Feature;
