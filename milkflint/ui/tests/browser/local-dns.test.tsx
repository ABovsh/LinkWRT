// Local DNS: a host in a zone with a device, what is written, and the names from before this page.
import 'virtual:milkflint-themes.css';
import '@/styles.css';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LocalDnsPage } from '@/features/local-dns/page';
import type { Change, Section } from '@/lib/api/uci';
import { section } from '../uci-fixture';

const router = vi.hoisted((): { dhcp: Section[]; milkflint: Section[]; saved: Change[][]; forgot: number } => ({
  dhcp: [],
  milkflint: [],
  saved: [],
  forgot: 0,
}));

vi.mock('@/lib/api/uci', async (actual) => ({
  ...(await actual<object>()),
  getConfig: (config: string): Promise<Section[]> =>
    Promise.resolve(
      config === 'dhcp'
        ? router.dhcp
        : config === 'milkflint'
          ? router.milkflint
          : [section('interface', 'lan', { ipaddr: ['192.168.1.1/24'] })],
    ),
}));
vi.mock('@/lib/api/network', async (actual) => ({
  ...(await actual<object>()),
  getHostHints: () =>
    Promise.resolve({
      '00:00:5E:00:53:06': { ipaddrs: ['192.168.1.6'], name: 'mediabox' },
      '00:00:5E:00:53:07': { ipaddrs: ['192.168.1.7'], name: 'nas' },
    }),
}));
vi.mock('@/hooks/use-apply', () => ({
  useApply: () => ({
    state: { phase: 'idle' },
    apply: async (changes: Change[], options?: { after?: () => Promise<void> }) => {
      router.saved.push(changes);
      await options?.after?.();
    },
  }),
}));
vi.mock('@/features/local-dns/api', () => ({
  forgetAnswers: () => {
    router.forgot++;
    return Promise.resolve({ ok: true });
  },
  lookup: (name: string) =>
    Promise.resolve({
      ok: true,
      name,
      adguard: true,
      own: { found: true, v4: ['192.168.1.6'], v6: [] },
      device: { found: true, v4: ['192.168.1.6'], v6: [] },
      rule: null,
    }),
}));

const DNSMASQ = section('dnsmasq', 'cfg01', { domain: 'lan.local' });
beforeEach(() => {
  router.dhcp = [DNSMASQ];
  router.milkflint = [];
  router.saved = [];
  router.forgot = 0;
});
afterEach(async () => {
  await cleanup();
});
const open = () =>
  render(
    <TooltipProvider>
      <LocalDnsPage />
    </TooltipProvider>,
  );

test.each([1300, 390])('a zone with a host, saved in one go, %i wide', async (width) => {
  await page.viewport(width, 900);
  const screen = await open();
  await screen.getByLabelText('Domain of the new zone').fill('Example.net');
  await screen.getByRole('button', { name: 'Add zone' }).click();
  const zone = screen.getByRole('region', { name: 'Zone example.net' });
  await zone.getByRole('button', { name: 'Add a host to example.net' }).click();
  await zone.getByLabelText('Add a name, new host').fill('docker');
  await userEvent.keyboard('{Enter}');
  await zone.getByLabelText('Add a name, docker.example.net').fill('media, tv');
  await userEvent.keyboard('{Enter}');
  await zone.getByLabelText('Leads to, docker.example.net').click();
  await page.getByRole('option', { name: 'mediabox · 192.168.1.6' }).click();
  await zone.getByRole('button', { name: 'Reserve it' }).click();
  await expect.element(zone.getByText('Will always have this address')).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  await screen.getByRole('button', { name: /^Save/ }).first().click();
  await vi.waitFor(() => {
    expect(router.forgot).toBe(1);
  });
  const names = router.saved[0]?.flatMap((c) => (c.op === 'add' && c.type === 'domain' ? [c.values] : []));
  expect(names).toEqual(['docker', 'media', 'tv'].map((n) => ({ name: `${n}.example.net`, ip: '192.168.1.6' })));
  expect(router.saved[0]).toContainEqual({
    op: 'set',
    config: 'dhcp',
    section: 'cfg01',
    values: { server: ['/docker.example.net/', '/media.example.net/', '/tv.example.net/'] },
  });
  expect(JSON.stringify(router.saved)).not.toContain('lan.local');
});

test('names from before: made safe with one press, and a zone is offered', async () => {
  await page.viewport(1300, 900);
  router.dhcp = [
    DNSMASQ,
    section('domain', 'a', { name: 'docker.example.net', ip: '192.168.1.6' }),
    section('domain', 'b', { name: 'media.example.net', ip: '192.168.1.6' }),
  ];
  const screen = await open();
  await expect.element(screen.getByText('2 of your names are in example.net')).toBeVisible();
  await screen.getByRole('button', { name: 'Use only my answer' }).click();
  expect(router.saved[0]?.map((c) => c.config)).toEqual(['dhcp', 'milkflint']);
  await screen.getByLabelText('Name to test').fill('docker.example.net');
  await screen.getByRole('button', { name: 'Test', exact: true }).click();
  await expect.element(screen.getByText('found', { exact: true })).toBeVisible();
  await screen.getByRole('button', { name: 'Make a zone of them' }).click();
  const zone = screen.getByRole('region', { name: 'Zone example.net' });
  await expect.element(zone.getByRole('button', { name: 'Remove the name media.example.net' })).toBeVisible();
});

test('a name that cannot be, and one that is there already', async () => {
  await page.viewport(1300, 900);
  router.dhcp = [DNSMASQ, section('domain', 'a', { name: 'nas', ip: '192.168.1.7' })];
  const screen = await open();
  const cards = screen.getByRole('region', { name: 'Names without a zone' });
  await cards.getByLabelText('Add a name, nas').fill('nas');
  await userEvent.keyboard('{Enter}');
  await expect.element(cards.getByText('nas is there already.')).toBeVisible();
  await cards.getByLabelText('Add a name, nas').fill('*.example.net');
  await userEvent.keyboard('{Enter}');
  await expect.element(cards.getByText('A * for all names is not possible yet.')).toBeVisible();
});
