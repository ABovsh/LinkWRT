// MediaTek's own driver has a few interfaces for each radio. A network that is added gets a free one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freePlaces, leaveSpares, linesOf, withPlaces } from '../src/features/wifi-guest/places.ts';
import type { Change, Section } from '../src/lib/api/uci.ts';

const section = (type: string, name: string, values: Record<string, string>): Section => ({
  '.type': type,
  '.name': name,
  ...values,
});
const ap = (name: string, device: string, network: string, ifname: string, disabled = '0'): Section =>
  section('wifi-iface', name, { device, network, ifname, disabled, mode: 'ap' });

// as GL.iNet's firmware comes
const wireless = [
  section('wifi-device', 'mt798611', { type: 'mtk', band: '2g' }),
  section('wifi-device', 'mt798612', { type: 'mtk', band: '5g' }),
  ap('wifi2g', 'mt798611', 'lan', 'ra0'),
  ap('guest2g', 'mt798611', 'guest', 'ra1', '1'),
  ap('iot2g', 'mt798611', 'iot', 'ra2', '1'),
  ap('wifi5g', 'mt798612', 'lan', 'rax0'),
  ap('guest5g', 'mt798612', 'guest', 'rax1', '1'),
  ap('iot5g', 'mt798612', 'iot', 'rax2', '1'),
];
const names = ['ra0', 'ra1', 'ra2', 'rax0', 'rax1', 'rax2', 'rax3'];

test('the free ones come first, then the network that nobody turned on', () => {
  assert.deepEqual(freePlaces(wireless, names), {
    mt798611: [{ name: 'ra2', instead: 'iot2g' }],
    mt798612: [{ name: 'rax3' }, { name: 'rax2', instead: 'iot5g' }],
  });
});

test('an IoT network that is on keeps its place', () => {
  const on = wireless.map((s): Section => (s['.name'] === 'iot2g' ? ap('iot2g', 'mt798611', 'iot', 'ra2') : s));
  assert.deepEqual(freePlaces(on, names)['mt798611'], []);
});

test('each network that is added gets a name of its own, and what had it goes', () => {
  const add = (name: string, device: string): Change => ({
    op: 'add',
    config: 'wireless',
    type: 'wifi-iface',
    name,
    values: { device },
  });
  const other: Change = { op: 'set', config: 'network', section: 'guest', values: { disabled: '0' } };
  const changes = [other, add('guest2_a', 'mt798611'), add('guest2_b', 'mt798612'), add('guest3_b', 'mt798612')];
  assert.deepEqual(withPlaces(changes, freePlaces(wireless, names)), [
    other,
    { op: 'delete', config: 'wireless', section: 'iot2g' },
    { ...add('guest2_a', 'mt798611'), values: { device: 'mt798611', ifname: 'ra2' } },
    { ...add('guest2_b', 'mt798612'), values: { device: 'mt798612', ifname: 'rax3' } },
    { op: 'delete', config: 'wireless', section: 'iot5g' },
    { ...add('guest3_b', 'mt798612'), values: { device: 'mt798612', ifname: 'rax2' } },
  ]);
});

test("a driver of the kernel's own needs none of this", () => {
  const changes: Change[] = [{ op: 'add', config: 'wireless', type: 'wifi-iface', name: 'x', values: { device: 'radio0' } }];
  assert.equal(withPlaces(changes, undefined), changes);
});

test('a network that is removed leaves a line that is off, so the driver does not start again', () => {
  const lines = linesOf([...wireless, section('wifi-iface', 'open', { device: 'radio0' })]);
  // never for the home's own Wi-Fi
  assert.deepEqual(
    lines.map((l) => l.name),
    ['ra1', 'ra2', 'rax1', 'rax2'],
  );
  const other: Change = { op: 'delete', config: 'network', section: 'iot2g' };
  const gone: Change = { op: 'delete', config: 'wireless', section: 'iot2g' };
  const [first, second, spare, ...rest] = leaveSpares([other, gone], lines, () => 'a password');
  assert.deepEqual([first, second, rest], [other, gone, []]);
  assert.ok(spare?.op === 'add' && spare.name === 'milkspare_ra2');
  assert.equal(spare.values['ifname'], 'ra2');
  assert.equal(spare.values['disabled'], '1');
  assert.equal(spare.values['key'], 'a password');
  assert.deepEqual(
    leaveSpares([gone], [], () => ''),
    [gone],
  );
});
