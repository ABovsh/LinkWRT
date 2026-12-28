import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fanError, fanModeOf, fanModes } from '@/features/controls/fan';

const boards = { 'Flint 4': [60, 80, 110], 'Beryl AX': [60, 85, 115], 'Beryl 7': [40, 85, 115] };

for (const [name, own] of Object.entries(boards))
  test(`every choice of the fan is one that the ${name} takes`, () => {
    for (const m of fanModes(own)) {
      assert.equal(fanError(m.temps.map(String), own), undefined, m.id);
      assert.equal(fanModeOf(m.temps, own), m.id);
    }
    assert.equal(fanModeOf([50, 66, 81], own), 'own');
  });

test('the fan can not start too low, too late, or out of order', () => {
  for (const bad of [
    ['44', '65', '80'],
    ['61', '80', '110'],
    ['50', '54', '80'],
    ['50', '81', '110'],
    ['50', '65', '111'],
    ['', '65', '80'],
    ['5x', '65', '80'],
  ])
    assert.notEqual(fanError(bad, boards['Flint 4']), undefined, bad.join(' '));
});
