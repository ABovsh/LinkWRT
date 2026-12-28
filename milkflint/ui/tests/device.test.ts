// The menu follows the router: no Wi-Fi pages without a radio, no LCD page
// without a display, and everything while the router has not said (lib/device.ts).
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { menuFor } from '@/features';
import { getMeshLinks } from '@/features/clients/mesh';
import { getDevices } from '@/lib/api/network';
import { getWirelessStatus } from '@/lib/api/wireless';
import { canMultiLink, type Device, fits, getDevice } from '@/lib/device';

const bare: Device = {
  model: 'PC',
  board: 'pc',
  switching: 'none',
  ports: [],
  internet: 'port',
  radios: [],
  memory: 256e6,
  storage: null,
  sensors: { temperature: false, fan: false },
  display: false,
  usb: false,
  wpad: { installed: false },
  packages: { burrow: false },
  quirks: [],
};
const radio = { phy: 'phy0', radio: null, bands: [{ band: '2g', generation: 4, width: 40 }] };
const flint: Device = { ...bare, radios: [radio], display: true, packages: { burrow: true } };

const pages = (device: Device | undefined, mode: 'router' | 'ap' = 'router'): string[] =>
  menuFor(mode, device).flatMap((e) => (e.kind === 'page' ? [e.feature.id] : e.group.features.map((f) => f.id)));

test('a router without a radio has no Wi-Fi group, and no page for a display or Burrow', () => {
  const shown = pages(bare);
  assert.deepEqual(
    shown.filter((id) => /wifi|mesh|radar|lcd|burrow/.test(id)),
    [],
  );
  assert.ok(!menuFor('router', bare).some((e) => e.kind === 'group' && e.group.id === 'wifi'));
  for (const id of ['dashboard', 'internet', 'vlans', 'firewall', 'packages']) assert.ok(shown.includes(id), id);
});

test('a Flint 4 keeps every page, and so does a router that has not said', () => {
  assert.deepEqual(pages(flint), pages(undefined));
  assert.ok(pages(flint).includes('lcd-setup'));
});

test('access point mode and the hardware both count', () => {
  const shown = pages(bare, 'ap');
  assert.ok(!shown.includes('firewall'));
  assert.ok(!shown.includes('wifi'));
  assert.ok(pages({ ...bare, radios: [radio] }, 'ap').includes('wifi'));
});

test('a package is missing only when the router says so', () => {
  assert.equal(fits({ package: 'burrow' }, bare), false);
  assert.equal(fits({ package: 'burrow' }, { ...bare, packages: {} }), true);
});

test('without apk there is no page for an OpenWrt image or LuCI, and the tunnel has its own install', () => {
  const old = pages({ ...bare, quirks: ['no-apk'] });
  assert.ok(!old.includes('upgrade') && !old.includes('luci-access') && old.includes('packages'));
  assert.ok(old.includes('cloudflared'));
  assert.ok(old.includes('backup-reset'));
  assert.ok(pages(bare).includes('upgrade'));
});

test('a bridge that is off has no numbers, and the other devices still show', async () => {
  const reply = { 'br-iot': { up: false, statistics: {} }, 'br-lan': { up: true, statistics: { rx_bytes: 5, tx_bytes: 7 } } };
  const body = JSON.stringify([{ jsonrpc: '2.0', id: 0, result: [0, reply] }]);
  const fetching = mock.method(globalThis, 'fetch', (_url: string, init: { body: string }) => {
    const ids = (JSON.parse(init.body) as { id: number }[]).map((r) => r.id);
    return Promise.resolve(new Response(body.replace('"id":0', `"id":${String(ids[0])}`)));
  });
  try {
    const devices = await getDevices();
    assert.equal(devices['br-iot']?.statistics?.rx_bytes, 0);
    assert.equal(devices['br-lan']?.statistics?.tx_bytes, 7);
  } finally {
    fetching.mock.restore();
  }
});

test('a page for a part that the firmware’s router never has is not there, also before the router has said', () => {
  const none = new Set(['wifi', 'display']);
  assert.equal(fits({ wifi: true }, undefined, none), false);
  assert.equal(fits({ wifi: true }, flint, none), false);
  assert.equal(fits({ display: true }, undefined, none), false);
  assert.equal(fits({ wifi: true }, undefined, new Set([''])), true);
  assert.equal(fits(undefined, undefined, none), true);
});

test('an empty answer about the radios is no radio', async () => {
  const fetching = mock.method(globalThis, 'fetch', (_url: string, init: { body: string }) => {
    const batch = JSON.parse(init.body) as { id: number }[];
    return Promise.resolve(new Response(JSON.stringify(batch.map(({ id }) => ({ jsonrpc: '2.0', id, result: [0, null] })))));
  });
  try {
    assert.deepEqual(await getWirelessStatus(), {});
  } finally {
    fetching.mock.restore();
  }
});

test('usteer is asked about devices on other access points only on a router with Wi-Fi', async () => {
  const asked: string[] = [];
  const fetching = mock.method(globalThis, 'fetch', (_url: string, init: { body: string }) => {
    const batch = JSON.parse(init.body) as { id: number; params: [string, string, string, object] }[];
    const replies = batch.map(({ id, params }) => {
      asked.push(params[1]);
      return { jsonrpc: '2.0', id, result: [0, params[1] === 'milkflint.device' ? bare : {}] };
    });
    return Promise.resolve(new Response(JSON.stringify(replies)));
  });
  try {
    await getMeshLinks();
    assert.deepEqual(asked, ['usteer', 'usteer'], 'a router that has not said is asked');
    await getDevice();
    asked.length = 0;
    assert.deepEqual(await getMeshLinks(), []);
    assert.deepEqual(asked, []);
  } finally {
    fetching.mock.restore();
  }
});

test('with MediaTek’s own driver the Wi-Fi settings are there, and what needs the kernel’s Wi-Fi is not', () => {
  const shown = pages({ ...bare, radios: [radio], quirks: ['vendor-wifi'] });
  for (const id of ['wifi', 'wifi-guest', 'wifi-iot', 'mtk-wifi', 'wifi-scan']) assert.ok(shown.includes(id), id);
  assert.ok(!pages({ ...bare, radios: [radio] }).includes('mtk-wifi'));
  for (const id of ['wifi-driver', 'wifi-roaming', 'wifi-health', 'mesh', 'radar-scan']) assert.ok(!shown.includes(id), id);
});

test('Multi-Link needs two radios of Wi-Fi 7: a Flint 4 has them, a Flint 2 not', () => {
  const at = (generation: number, ...bands: string[]): Device => ({
    ...bare,
    radios: [{ phy: 'phy0', radio: null, bands: bands.map((band) => ({ band, generation, width: 80 })) }],
  });
  assert.equal(canMultiLink(at(7, '2g', '5g', '6g')), true);
  assert.equal(canMultiLink(at(6, '2g', '5g')), false);
  assert.equal(canMultiLink(at(7, '5g')), false);
  assert.equal(canMultiLink(undefined), true);
});
