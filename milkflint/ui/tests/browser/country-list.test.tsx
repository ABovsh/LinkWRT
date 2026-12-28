// Live Traffic on a router whose image has no country list: a button gets it, and the page says how it goes.
import 'virtual:milkflint-themes.css';
import '@/styles.css';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';
import { CountryData } from '@/features/traffic-flow/country-data';
import { CountryList } from '@/features/traffic-flow/country-list';
import type * as Api from '@/features/traffic-flow/api';

const get = vi.hoisted(() => vi.fn<() => Promise<void>>());
const router = vi.hoisted(() => ({ status: vi.fn<typeof Api.loadGeoStatus>(), save: vi.fn<typeof Api.saveGeoSettings>() }));
vi.mock('@/features/traffic-flow/api', async (importOriginal) => ({
  ...(await importOriginal<typeof Api>()),
  getCountryList: get,
  loadGeoStatus: router.status,
  saveGeoSettings: router.save,
}));

afterEach(async () => {
  await cleanup();
  get.mockReset();
});

test('the button asks for the list once, and waits while the router gets it', async () => {
  get.mockResolvedValue();
  const screen = await render(<CountryList state="" />);
  await screen.getByRole('button', { name: 'Get the country list' }).click();
  expect(get).toHaveBeenCalledTimes(1);
  await screen.rerender(<CountryList state="busy" />);
  await expect.element(screen.getByRole('button', { name: 'Getting it…' })).toBeDisabled();
});

test('what went wrong is said, and one can try again', async () => {
  const screen = await render(<CountryList state="room" />);
  await expect.element(screen.getByText(/not enough room/)).toBeVisible();
  await screen.rerender(<CountryList state="failed" />);
  await expect.element(screen.getByText(/did not work/)).toBeVisible();
  get.mockRejectedValue(new Error('The router could not start the download.'));
  await screen.getByRole('button', { name: 'Get the country list' }).click();
  await expect.element(screen.getByText(/could not start/)).toBeVisible();
});

test('MilkUI says how old its list is, and keeps it up to date when one wants', async () => {
  router.status.mockResolvedValue({
    own: true,
    made: Math.floor(Date.now() / 1000) - 60 * 86_400,
    state: '',
    country_bytes: 8_000_000,
    network_bytes: 0,
    auto: false,
    networks: false,
  });
  router.save.mockResolvedValue();
  get.mockResolvedValue();
  const screen = await render(<CountryData />);
  await screen.getByText(/Country list of/).click();
  await expect.element(screen.getByText('· old')).toBeVisible();
  await screen.getByRole('switch', { name: 'Keep it up to date, once a month' }).click();
  expect(router.save).toHaveBeenCalledWith(true, false);
  await screen.getByRole('button', { name: 'Get a new one now' }).click();
  expect(get).toHaveBeenCalledTimes(1);
});
