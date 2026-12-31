// banIP Map: what is on it, the list beside it, the filter, the replay, and what it says while banIP is
// off or does not list what comes from the internet.
import 'virtual:milkflint-themes.css';
import '@/styles.css';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import type * as Api from '@/features/banip/api';
import { BanipMapPage } from '@/features/banip-map/page';
import { WidgetInfoContext } from '@/features/dashboard/widget-info';
import { widgets } from '@/features/dashboard/widgets';

const NOW = 1_800_000_000;
const router = vi.hoisted(() => ({ on: true, inbound: true, asked: [] as string[], saved: [] as unknown[], packets: 100 }));

const hit = (t: number, cc: string, ip: string, dport = '22', dir = 'in'): Api.LiveHit => ({
  t,
  dir,
  ip,
  set: 'debl.v4',
  proto: 'tcp',
  sport: '4000',
  dport,
  cc,
  org: 'Example Hosting',
});

vi.mock('@/features/banip/api', async (importOriginal) => {
  const real = await importOriginal<typeof Api>();
  const getStatus = (): Promise<Api.BanipStatus> =>
    Promise.resolve({
      installed: true,
      enabled: router.on,
      mode: 'router',
      state: router.on ? 'protecting' : 'off',
      now: NOW,
      logging: { inbound: router.inbound, outbound: true },
      drops: {
        step: 300,
        end: NOW,
        counted: Array.from({ length: 288 }, (_, i) => 5 + (i % 40)),
        logged: [],
        flood: [],
        hour: 12,
        day: 18_342,
        source: 'counters',
      },
    } as unknown as Api.BanipStatus);
  return {
    ...real,
    getStatus,
    getStatusShared: getStatus,
    getConfig: () =>
      Promise.resolve({
        installed: true,
        mode: 'router',
        enabled: true,
        options: {},
        milkflint: {},
      } as unknown as Api.BanipConfig),
    saveOptions: (o: unknown) => {
      router.saved.push(o);
      router.inbound = true;
      return Promise.resolve({ ok: true } as unknown as Api.Result);
    },
    getLive: (from = '') => {
      router.asked.push(from);
      router.packets += 1;
      if (from === '')
        return Promise.resolve({
          now: NOW,
          packets: router.packets,
          next: '10',
          home: 'DK',
          rows: [hit(NOW - 5, 'AU', '203.0.113.7'), hit(NOW - 9, 'BR', '198.51.100.9', '23')],
          countries: { AU: 40, BR: 9 },
          ports: [{ key: 'tcp/22', count: 40 }],
          sets: [{ key: 'debl.v4', count: 49 }],
          networks: [{ key: 'Example Hosting', count: 49 }],
          addresses: [{ key: '203.0.113.7', count: 40 }],
          moments: Array.from({ length: 200 }, (_, i) => hit(NOW - 86_400 + i * 430, 'JP', '192.0.2.55', '3389')),
        });
      return Promise.resolve({
        now: NOW + router.asked.length * 3,
        packets: router.packets,
        next: String(router.asked.length * 10),
        count: 1,
        rows: [hit(NOW, 'US', '192.0.2.8', '445')],
      });
    },
  };
});

beforeEach(() => {
  Object.assign(router, { on: true, inbound: true, asked: [], saved: [], packets: 100 });
});
afterEach(async () => {
  await cleanup();
});

const draw = async (): Promise<Awaited<ReturnType<typeof render>>> =>
  render(
    <TooltipProvider>
      <div className="p-4">
        <BanipMapPage />
      </div>
    </TooltipProvider>,
  );

for (const width of [1400, 390])
  test(`it shows who was blocked, and the new ones as they come (${String(width)} px)`, async () => {
    await page.viewport(width, 1000);
    const screen = await draw();
    await expect.element(screen.getByText('18,342')).toBeVisible();
    const list = screen.getByRole('region', { name: 'Just blocked' });
    await expect.element(list.getByText('203.0.113.7')).toBeVisible();
    await expect.element(list.getByText('192.0.2.8').first(), { timeout: 8000 }).toBeVisible();
    expect(router.asked.slice(0, 2)).toEqual(['', '10']);
    await expect.element(screen.getByText('Every one is on the map')).toBeVisible();
    await expect.element(screen.getByText('Example Hosting')).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `../../node_modules/.shots/banip-map-${String(width)}.png` });
  });

test('a click on a country shows only that one', async () => {
  await page.viewport(1400, 1000);
  const screen = await draw();
  const list = screen.getByRole('region', { name: 'Just blocked' });
  await expect.element(list.getByText('203.0.113.7')).toBeVisible();
  const canvas = document.querySelector('canvas');
  if (canvas === null) throw new Error('no map');
  const { width, height } = canvas.getBoundingClientRect();
  // Australia, as Live Traffic's own map test looks for it
  let found = false;
  for (let y = height * 0.5; y < height && !found; y += 30)
    for (let x = width * 0.75; x < width && !found; x += 30) {
      await userEvent.click(canvas, { position: { x, y } });
      found = list.element().querySelector('h2')?.textContent === 'Australia';
    }
  expect(found).toBe(true);
  await expect.element(list.getByText('198.51.100.9')).not.toBeInTheDocument();
  await list.getByRole('button', { name: 'Show all' }).click();
  await expect.element(list.getByText('198.51.100.9')).toBeVisible();
});

test('the replay goes through the day, a pause holds it, and it goes back to live', async () => {
  await page.viewport(1400, 1000);
  const screen = await draw();
  await screen.getByRole('button', { name: 'Replay 24 hours' }).click();
  await expect.element(screen.getByRole('region', { name: 'Just blocked' }).getByText('192.0.2.55').first()).toBeVisible();
  await screen.getByRole('button', { name: 'Pause' }).click();
  const slider = screen.getByRole('slider', { name: 'A moment in the last 24 hours' });
  const held = (slider.element() as HTMLInputElement).value;
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect((slider.element() as HTMLInputElement).value).toBe(held);
  const asked = router.asked.length;
  await screen.getByRole('button', { name: 'Back to live' }).click();
  await expect.element(screen.getByText('203.0.113.7').first()).toBeVisible();
  await expect.poll(() => router.asked.length, { timeout: 5000 }).toBeGreaterThan(asked);
});

test('banIP off, or no list of what comes from the internet', async () => {
  router.on = false;
  const off = await draw();
  await expect.element(off.getByText('The map starts when banIP is on')).toBeVisible();
  expect(router.asked).toEqual([]);
  await cleanup();
  router.on = true;
  router.inbound = false;
  const screen = await draw();
  await screen.getByRole('button', { name: 'Show them' }).click();
  await expect.element(screen.getByText('Show the attacks from the internet')).not.toBeInTheDocument();
  expect(router.saved).toEqual([{ ban_loginbound: '1' }]);
});

test('the widget on Home is a picture with the numbers under it', async () => {
  await page.viewport(900, 600);
  const def = widgets['ban-map'];
  const screen = await render(
    <WidgetInfoContext value={{ title: def.title, icon: def.icon, size: def.sizes[0] }}>
      <div style={{ width: 620, height: 340 }}>{def.render()}</div>
    </WidgetInfoContext>,
  );
  await expect.element(screen.getByText('18,342 blocked in 24 hours · most from Australia')).toBeVisible();
  expect(document.querySelector('canvas')?.getBoundingClientRect().height).toBeGreaterThan(200);
});
