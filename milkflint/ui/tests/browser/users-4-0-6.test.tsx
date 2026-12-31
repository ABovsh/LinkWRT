// Pages that users asked for in 4.0.6: Tailscale's switches, Blocked Activity together, and a theme from a file.
import 'virtual:milkflint-themes.css';
import '@/styles.css';
import { afterEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BlockedTable } from '@/features/content-filtering/blocked-table';
import { TailscalePage } from '@/features/tailscale/page';
import { ImportDialog } from '@/features/themes/import-dialog';
import type * as Ubus from '@/lib/ubus';

const router = vi.hoisted(() => ({ reach: { chosen: true, router: true, lan: false, exit: false }, asked: [] as unknown[] }));
vi.mock('@/lib/ubus', async (importOriginal) => {
  const real = await importOriginal<typeof Ubus>();
  return {
    ...real,
    call: (_: string, method: string, params: Record<string, unknown>, schema: { parse: (v: unknown) => unknown }) => {
      if (method === 'set_reach') {
        router.asked.push(params);
        router.reach = { ...router.reach, ...params };
      }
      return Promise.resolve(
        schema.parse({
          installed: true,
          enabled: true,
          running: true,
          state: 'connected',
          name: 'router',
          ip: '100.64.0.1',
          url: '',
          reach: router.reach,
          network: '192.168.1.0/24',
        }),
      );
    },
  };
});
afterEach(async () => {
  await cleanup();
});

test('Tailscale: one switch changes one thing', async () => {
  await page.viewport(390, 900);
  const screen = await render(
    <TooltipProvider>
      <TailscalePage />
    </TooltipProvider>,
  );
  await screen.getByRole('switch', { name: 'Your home network (192.168.1.0/24)' }).click();
  await expect.poll(() => router.asked).toEqual([{ router: true, lan: true, exit: false }]);
  await expect.element(screen.getByRole('switch', { name: 'Your home network (192.168.1.0/24)' })).toBeChecked();
  await expect.element(screen.getByRole('switch', { name: 'The internet, through this router' })).not.toBeChecked();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
});

test('Blocked Activity: by site, how often, and each lookup of one', async () => {
  await page.viewport(1200, 900);
  const row = (s: number, domain: string, client_name: string) => ({
    time: `2026-12-31T06:00:0${String(s)}Z`,
    domain,
    client_ip: '192.168.1.6',
    client_name,
    person_id: null,
    reason: 'FilteredBlackList',
    rule: null,
    service_name: null,
  });
  const onShow = vi.fn();
  const screen = await render(
    <BlockedTable
      items={[row(3, 'ads.example', 'tv'), row(2, 'track.example', 'phone'), row(1, 'ads.example', 'phone')]}
      busy={false}
      onAllow={vi.fn()}
      onShow={onShow}
    />,
  );
  await expect.element(screen.getByRole('columnheader', { name: 'Time' })).toHaveAttribute('aria-sort', 'descending');
  await screen.getByRole('button', { name: 'Time' }).click();
  await expect.element(screen.getByRole('columnheader', { name: 'Time' })).toHaveAttribute('aria-sort', 'ascending');
  await screen.getByText('By site').click();
  await expect.element(screen.getByRole('row', { name: /^ads\.example 2 / })).toBeVisible();
  await screen.getByRole('button', { name: 'Show each lookup of ads.example' }).click();
  expect(onShow).toHaveBeenCalledWith('ads.example');
});

test('a theme from pasted text, and a sentence when it is none', async () => {
  const onImport = vi.fn();
  const screen = await render(<ImportDialog open onClose={vi.fn()} taken={[]} onImport={onImport} />);
  await screen.getByLabelText('Theme text').fill('hello');
  await screen.getByRole('button', { name: 'Import' }).click();
  await expect.element(screen.getByRole('alert')).toHaveTextContent('This is not a theme file: it has no valid JSON.');
  await screen
    .getByLabelText('Theme text')
    .fill(JSON.stringify({ name: 'Dracula', base: 'linkwrt', colors: { dark: { background: '#101010' } } }));
  await screen.getByRole('button', { name: 'Import' }).click();
  expect(onImport.mock.calls[0]?.[0]).toMatchObject({ left: 0, themes: [{ id: 'custom-dracula', name: 'Dracula' }] });
});
