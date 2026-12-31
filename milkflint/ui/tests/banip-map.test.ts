// The live map of banIP: how strong a country glows, how fast the blocks come, and what flies.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LiveHit } from '../src/features/banip/api.ts';
import { add, countryName, FLIGHT, GONE, heat, highest, portKey, rateOf, Sky } from '../src/features/banip-map/sky.ts';

const hit = (cc: string, more: Partial<LiveHit> = {}): LiveHit => ({
  t: 1,
  dir: 'in',
  ip: '203.0.113.7',
  set: 'debl.v4',
  proto: 'tcp',
  sport: '4000',
  dport: '22',
  cc,
  org: 'Example',
  ...more,
});

test('one starts at its country and is gone after its flight; a pause keeps it', () => {
  const sky = new Sky();
  sky.launch(hit('AU'));
  sky.launch(hit(''));
  sky.launch(hit('XX'));
  assert.equal(sky.at(5).length, 1);
  assert.equal(sky.at(5)[0]?.cc, 'AU');
  assert.ok((sky.at(5)[0]?.x ?? 0) > 0.8);
  assert.equal(sky.at(5 + FLIGHT).length, 1);
  assert.equal(sky.at(5 + GONE).length, 0);
});

test('a big attack does not fill the memory', () => {
  const sky = new Sky();
  for (let i = 0; i < 5000; i++) sky.launch(hit('NL', { ip: `198.51.100.${String(i % 250)}` }));
  assert.equal(sky.at(0).length, 70);
  sky.clear();
  assert.equal(sky.at(0).length, 0);
});

test('the most blocked country glows most, and a small one can still be seen', () => {
  const glow = heat(
    new Map([
      ['CN', 1000],
      ['SE', 10],
    ]),
  );
  assert.equal(glow.get('CN'), 1);
  assert.ok((glow.get('SE') ?? 0) > 0.3 && (glow.get('SE') ?? 0) < 0.5);
  assert.equal(heat(new Map()).size, 0);
});

test('counting', () => {
  const counts = add(add(add(new Map<string, number>(), 'a'), 'b'), 'b');
  assert.deepEqual(highest(counts, 1), [{ key: 'b', count: 2 }]);
  assert.equal(portKey(hit('SE')), 'tcp/22');
  assert.equal(portKey(hit('SE', { proto: 'icmpv6', dport: '' })), 'icmpv6');
  assert.equal(countryName(''), 'Unknown place');
});

test('the blocks of a minute, and if the map has them all', () => {
  assert.equal(rateOf([]), undefined);
  assert.equal(rateOf([{ now: 10, packets: 5, count: 0 }]), undefined);
  assert.deepEqual(
    rateOf([
      { now: 0, packets: 100, count: 9 },
      { now: 30, packets: 110, count: 10 },
    ]),
    { perMinute: 20, all: true },
  );
  assert.deepEqual(
    rateOf([
      { now: 0, packets: 0, count: 0 },
      { now: 6, packets: 500, count: 40 },
    ]),
    { perMinute: 5000, all: false },
  );
  // banIP started again, or does not count
  assert.deepEqual(
    rateOf([
      { now: 0, packets: 900, count: 0 },
      { now: 60, packets: 2, count: 3 },
    ]),
    { perMinute: 3, all: true },
  );
  assert.deepEqual(
    rateOf([
      { now: 0, packets: null, count: 0 },
      { now: 60, packets: null, count: 4 },
    ]),
    { perMinute: 4, all: true },
  );
});
