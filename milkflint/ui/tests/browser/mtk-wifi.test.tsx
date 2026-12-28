// MediaTek Wi-Fi: what a save sends, and that the restart is asked for only when something waits for it.
import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import * as system from '@/lib/api/system';
import * as api from '@/features/mtk-wifi/api';
import { MtkWifiPage } from '@/features/mtk-wifi/page';

const values = { ofdma: 1, mu_mimo: 1, beamforming: 1, twt: 1, spatial_reuse: 1, dtim: 1, beacon: 100, rts: 2347 };
const state = (): api.MtkStatus => ({
  names: ['ra0', 'rax0'],
  bands: (['2g', '5g'] as const).map((band) => ({
    band,
    values: { ...values },
    running: { ...values },
    standard: { ...values },
  })),
});
vi.mock('@/features/mtk-wifi/api', { spy: true });
vi.mock('@/lib/api/system', { spy: true });
afterEach(() => {
  vi.resetAllMocks();
});
const open = (): ReturnType<typeof render> =>
  render(
    <TooltipProvider>
      <MtkWifiPage />
    </TooltipProvider>,
  );

test('a save sends only what changed, on that band, and then asks for a restart', async () => {
  const now = state();
  vi.mocked(api.getMtkWifi).mockImplementation(() => Promise.resolve(structuredClone(now)));
  vi.mocked(api.setMtkWifi).mockImplementation((band, more) => {
    const b = now.bands.find((x) => x.band === band);
    if (b !== undefined) b.values = { ...b.values, ...more };
    return Promise.resolve(structuredClone(now));
  });
  vi.mocked(system.reboot).mockResolvedValue();
  const screen = await open();
  await expect.element(screen.getByRole('switch', { name: 'OFDMA 5 GHz' })).toBeChecked();
  await expect.element(screen.getByText('Saved. Restart to use it')).not.toBeInTheDocument();
  await screen.getByRole('switch', { name: 'OFDMA 5 GHz' }).click();
  await screen.getByRole('combobox', { name: 'Ask before sending (RTS) 5 GHz' }).click();
  await screen.getByRole('option', { name: 'Over 1000 bytes' }).click();
  await screen.getByRole('button', { name: /^Save/ }).click();
  await expect.element(screen.getByText('Saved. Restart to use it')).toBeVisible();
  expect(vi.mocked(api.setMtkWifi).mock.calls).toEqual([['5g', { ofdma: 0, rts: 1000 }]]);
  await screen.getByRole('button', { name: 'Restart the router' }).click();
  expect(vi.mocked(system.reboot)).not.toHaveBeenCalled();
  await screen.getByRole('button', { name: 'Yes, restart now' }).click();
  expect(vi.mocked(system.reboot)).toHaveBeenCalledTimes(1);
});

test('the standard values come back with one press', async () => {
  const now = state();
  if (now.bands[0] !== undefined) now.bands[0].values = { ...values, twt: 0 };
  vi.mocked(api.getMtkWifi).mockResolvedValue(now);
  vi.mocked(api.setMtkWifi).mockResolvedValue(state());
  const screen = await open();
  await screen.getByRole('button', { name: 'Back to the standard values' }).click();
  await screen.getByRole('button', { name: /^Save/ }).click();
  expect(vi.mocked(api.setMtkWifi).mock.calls).toEqual([['2g', { twt: 1 }]]);
});

test('a refusal is shown', async () => {
  vi.mocked(api.getMtkWifi).mockResolvedValue(state());
  vi.mocked(api.setMtkWifi).mockRejectedValue(new Error('The router could not save this.'));
  const screen = await open();
  await screen.getByRole('switch', { name: 'Beamforming 2.4 GHz' }).click();
  await screen.getByRole('button', { name: /^Save/ }).click();
  await expect.element(screen.getByText('The router could not save this.')).toBeVisible();
});
