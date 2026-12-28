import 'virtual:milkflint-themes.css';
import '@/styles.css';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';
import { MaxMindKey } from '@/features/banip/maxmind-key';
import * as api from '@/features/firewall-log/api';

vi.mock('@/features/firewall-log/api', { spy: true });

const status = (has_key: boolean, account: string): api.FirewallLogStatus => ({
  installed: true,
  own: false,
  rules: true,
  zone_found: true,
  port_count: 0,
  geoip: false,
  geo_reason: '',
  geo_stale: false,
  update_state: 'idle',
  update_message: '',
  has_key,
  account,
  zones: false,
});

beforeEach(() => {
  vi.mocked(api.loadLogStatus).mockResolvedValue(status(false, ''));
  vi.mocked(api.setMaxMindKey).mockResolvedValue('');
});
afterEach(async () => {
  await cleanup();
  vi.clearAllMocks();
});

test('MaxMind’s account ID and key are saved together', async () => {
  const screen = await render(<MaxMindKey source="maxmind" />);
  const save = screen.getByRole('button', { name: 'Save' });
  await expect.element(save).toBeDisabled();
  await screen.getByLabelText('MaxMind license key').fill('abc_123');
  await expect.element(screen.getByText(/Enter your account ID too/)).toBeVisible();
  await expect.element(save).toBeDisabled();
  await screen.getByLabelText('MaxMind account ID').fill('42');
  await save.click();
  expect(api.setMaxMindKey).toHaveBeenCalledWith('42', 'abc_123');
  await expect.element(screen.getByText('Saved on the router.')).toBeVisible();
});

test('who saved a key before only adds the account ID', async () => {
  vi.mocked(api.loadLogStatus).mockResolvedValue(status(true, ''));
  const screen = await render(<MaxMindKey source="maxmind" />);
  await expect.element(screen.getByText(/MaxMind now wants the account ID too/)).toBeVisible();
  await screen.getByLabelText('MaxMind account ID').fill('42');
  await screen.getByRole('button', { name: 'Save' }).click();
  expect(api.setMaxMindKey).toHaveBeenCalledWith('42', '');
});

test('both fields emptied removes them', async () => {
  vi.mocked(api.loadLogStatus).mockResolvedValue(status(true, '42'));
  const screen = await render(<MaxMindKey source="maxmind" />);
  await expect.element(screen.getByLabelText('MaxMind account ID')).toHaveValue('42');
  await screen.getByLabelText('MaxMind account ID').fill('');
  await screen.getByRole('button', { name: 'Save' }).click();
  expect(api.setMaxMindKey).toHaveBeenCalledWith('', '');
});
