import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupName } from '@/features/backup-reset/name';
import type { Board } from '@/lib/api/system';

const day = new Date(2026, 0, 5, 0, 30);
const board = (hostname: string, model = 'GL.iNet GL-BE14000'): Board => ({
  hostname,
  model,
  release: { distribution: 'LinkWRT' },
});

test('a backup names the firmware, the model, the router and the day here', () => {
  assert.equal(backupName(board('Attic'), day), 'LinkWRT-backup-GL-BE14000-Attic-2026-01-05.tar.gz');
  // the name it came with says nothing
  assert.equal(backupName(board('LinkWRT'), day), 'LinkWRT-backup-GL-BE14000-2026-01-05.tar.gz');
  assert.equal(backupName(board('milkflint4', 'GL.iNet GL-MT6000'), day), 'LinkWRT-backup-GL-MT6000-2026-01-05.tar.gz');
});

test('a backup has a name also without an answer, and with letters no file can have', () => {
  assert.equal(backupName(undefined, day), 'LinkWRT-backup-2026-01-05.tar.gz');
  assert.equal(backupName(board('a/b', 'Some: Router (v2)'), day), 'LinkWRT-backup-Some-Router-v2-a-b-2026-01-05.tar.gz');
});
