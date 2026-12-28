import { CpuIcon } from 'lucide-react';
import { lazyPage } from '../lazy-page';
import type { Feature } from '../types';

export const feature = {
  id: 'mtk-wifi',
  title: 'MediaTek Wi-Fi',
  description: 'How MediaTek’s own Wi-Fi driver shares the air: OFDMA, MU-MIMO, beamforming, wake times and more.',
  icon: CpuIcon,
  group: 'advanced',
  order: 20,
  needs: { wifi: true, vendorWifi: true },
  page: lazyPage(
    () => import('./page'),
    (m) => m.MtkWifiPage,
  ),
} satisfies Feature;
