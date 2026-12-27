import assert from 'node:assert/strict';
import { test } from 'node:test';
import { switchText } from '@/features/controls/api';

const s = { action: 'vpn', swap: false, side: 'pressed', on: true } as const;

test('the page says what moving the switch does', () => {
  assert.equal(switchText(s), 'The switch is at On. Move it to turn the VPN off.');
  assert.equal(switchText({ ...s, swap: true }), 'The switch is at Off. Move it to turn the VPN on.');
  assert.equal(switchText({ ...s, side: 'released' }), 'The switch is at Off. Move it to turn the VPN on.');
  assert.match(switchText({ ...s, side: null }), /learns the position/);
  assert.match(switchText({ ...s, action: null }), /does nothing/);
});
