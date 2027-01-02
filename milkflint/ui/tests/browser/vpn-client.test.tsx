import 'virtual:milkflint-themes.css';
import '@/styles.css';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import * as api from '@/features/vpn-client/api';
import { blankForm } from '@/features/vpn-client/model';
import { VpnClientPage } from '@/features/vpn-client/page';
import { profileFromForm } from '@/features/vpn-client/profiles';
import * as profiles from '@/features/vpn-client/profiles-api';
import * as wg from '@/lib/api/wireguard';

vi.mock('@/features/vpn-client/api', { spy: true });
vi.mock('@/features/vpn-client/profiles-api', { spy: true });
vi.mock('@/lib/api/wireguard', { spy: true });
const applied = vi.hoisted(() => ({ answer: true, ended: undefined as string | undefined }));
vi.mock('@/hooks/use-apply', () => ({
  useApply: () => ({
    state: { phase: 'idle' },
    apply: async (_changes: unknown, options?: { after?: () => Promise<void> }) => {
      if (!applied.answer) {
        applied.ended = 'refused';
        return false;
      }
      try {
        await options?.after?.();
        applied.ended = 'done';
        return true;
      } catch (e) {
        applied.ended = e instanceof Error ? e.message : 'failed';
        return false;
      }
    },
  }),
}));
afterEach(async () => {
  await cleanup();
  vi.resetAllMocks();
  applied.answer = true;
  applied.ended = undefined;
});

async function page(canCheck: boolean) {
  const form = {
    ...blankForm({ sqm: false, wanRates: undefined }),
    privateKey: 'a'.repeat(42) + 'A=',
    publicKey: 'b'.repeat(42) + 'E=',
    addresses: ['10.64.0.2/32'],
    endpointHost: 'vpn.example',
  };
  vi.mocked(api.loadClient).mockResolvedValue({
    installed: true,
    exists: true,
    form,
    peerSection: 'wg_out_server',
    present: {
      network: [{ '.name': 'wg_out', '.type': 'interface', proto: 'wireguard' }],
      firewall: [],
      sqm: undefined,
      milkflint: [],
    },
    presentDhcp: [],
    wanZone: 'wan',
    lanZone: 'lan',
    guestZones: [],
    devices: [],
    sqm: false,
    wanRates: undefined,
    lan: undefined,
    taken: [],
    profiles: {
      active: 'first',
      profiles: [
        profileFromForm(form, 'First', 'first'),
        profileFromForm({ ...form, privateKey: 'c'.repeat(42) + 'I=' }, 'Spare', 'spare'),
      ],
    },
  });
  vi.mocked(wg.getWgStatus).mockResolvedValue({
    installed: true,
    now: 0,
    interfaces: [],
    client: {
      enabled: true,
      kill_switch: true,
      connected: true,
      stale: false,
      handshake_age: 0,
      profile: 'First',
      can_check: canCheck,
    },
  });
  return render(
    <TooltipProvider>
      <VpnClientPage />
    </TooltipProvider>,
  );
}

test('Check shows the answer on the spare profile and leaves the first one active', async () => {
  vi.mocked(profiles.checkProfile).mockResolvedValue({ state: 'ready', device: 'wan0' });
  const screen = await page(true);
  await screen.getByRole('button', { name: 'Spare', exact: true }).click();
  await screen.getByRole('button', { name: 'Check', exact: true }).click();
  await expect.element(screen.getByText('Ready · wan0')).toBeVisible();
  await expect.element(screen.getByText('Active', { exact: true })).toBeVisible();
  expect(vi.mocked(profiles.checkProfile).mock.calls).toEqual([['spare']]);
  expect(profiles.saveAndApplyProfiles).not.toHaveBeenCalled();
});

test('a router without network namespaces has no Check', async () => {
  const screen = await page(false);
  await screen.getByRole('button', { name: 'Spare', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: 'Check', exact: true })).not.toBeInTheDocument();
});

const nothing = { active: undefined, profiles: [] };
async function remove(): Promise<void> {
  const screen = await page(false);
  await screen.getByRole('button', { name: 'Remove the VPN' }).click();
  await expect.element(screen.getByText(/All saved profiles are deleted with their keys/)).toBeVisible();
  await screen.getByRole('button', { name: 'Remove', exact: true }).click();
}

test('Remove the VPN is done only when the saved profiles are deleted', async () => {
  const write = Promise.withResolvers<typeof nothing>();
  vi.mocked(profiles.saveProfiles).mockReturnValue(write.promise);
  await remove();
  await expect.poll(() => vi.mocked(profiles.saveProfiles).mock.calls).toEqual([[nothing]]);
  expect(applied.ended).toBeUndefined();
  write.resolve(nothing);
  await expect.poll(() => applied.ended).toBe('done');
});

test('the profiles stay when the VPN could not be removed', async () => {
  applied.answer = false;
  await remove();
  await expect.poll(() => applied.ended).toBe('refused');
  expect(profiles.saveProfiles).not.toHaveBeenCalled();
});

test('a removal that leaves the profiles says so', async () => {
  vi.mocked(profiles.saveProfiles).mockRejectedValue(new Error('write'));
  await remove();
  await expect.poll(() => applied.ended).toMatch(/keys may still be on this router/);
});
