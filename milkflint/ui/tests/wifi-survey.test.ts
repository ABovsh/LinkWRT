import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canSurvey } from '../src/features/wifi/live.ts';

test('a radio of an open driver is asked how busy its channel is', () => {
  assert.equal(canSurvey({ ifname: 'phy0-ap0', info: { phy: 'phy0' } }), true);
  assert.equal(canSurvey({ ifname: 'wlan0', info: {} }), true);
  assert.equal(canSurvey({ ifname: 'wlan0' }), true);
});

test("MediaTek's closed driver never is: the question ends rpcd on GL.iNet's firmware", () => {
  assert.equal(canSurvey({ ifname: 'ra0', info: { phy: 'ra0' } }), false);
  assert.equal(canSurvey({ ifname: 'rax0', info: { phy: 'rax0' } }), false);
  // a guest network has the name of the radio's first one
  assert.equal(canSurvey({ ifname: 'ra2', info: { phy: 'ra0' } }), false);
});
