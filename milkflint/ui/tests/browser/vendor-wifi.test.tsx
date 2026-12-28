// Networks & Radios with MediaTek's own driver: only what its service hands to the driver is offered.
import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import * as device from '@/lib/device';
import { RadioFields } from '@/features/wifi/radio-card';
import type { RadioForm } from '@/features/wifi/model';

vi.mock('@/lib/device', { spy: true });

const form = {
  radio: 'mt798612',
  band: '5g',
  enabled: true,
  channel: '36',
  modePrefix: 'HE',
  width: '80',
  requireMode: '',
  txpower: '100',
  allowDfs: true,
  iface: 'wifi5g',
  ssid: 'home',
  encryption: 'psk2',
  cipher: '',
  key: 'correct horse',
  hidden: false,
  beamforming: true,
  muMimo: true,
} as unknown as RadioForm;
const show = (): ReturnType<typeof render> =>
  render(
    <TooltipProvider>
      <RadioFields form={form} options={undefined} rules={undefined} onChange={() => undefined} onBand={() => undefined} />
    </TooltipProvider>,
  );

test('no switch that the driver never hears of, and a link to its own page', async () => {
  vi.mocked(device.useKernelWifi).mockReturnValue(false);
  const screen = await show();
  await expect.element(screen.getByRole('link', { name: 'MediaTek Wi-Fi' })).toBeVisible();
  await expect.element(screen.getByRole('switch', { name: 'Beamforming' })).not.toBeInTheDocument();
  await screen.getByRole('combobox', { name: 'Wi-Fi mode' }).click();
  await expect.element(screen.getByRole('option').first()).toBeVisible();
  const modes = screen
    .getByRole('option')
    .elements()
    .map((o) => o.textContent);
  expect(modes.some((m) => m.includes('and older'))).toBe(true);
  expect(modes.some((m) => m.includes('legacy') || m.includes('only'))).toBe(false);
});

test('the kernel’s Wi-Fi keeps all of it', async () => {
  vi.mocked(device.useKernelWifi).mockReturnValue(true);
  const screen = await show();
  await expect.element(screen.getByRole('link', { name: 'Wi-Fi Driver' })).toBeVisible();
  await screen.getByRole('combobox', { name: 'Wi-Fi mode' }).click();
  await expect.element(screen.getByRole('option', { name: /legacy/ })).toBeVisible();
});
