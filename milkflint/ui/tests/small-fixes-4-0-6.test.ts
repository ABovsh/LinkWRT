// The wishes and bugs of users that came with 4.0.6: the link to a release, the channel of a radio that
// has only an MLO network, the sources of banIP's lists, Blocked Activity together, and themes as a file.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEED_INFO, sourcesOf } from '../src/features/banip/feeds.ts';
import { groupBlocked, sortBlocked, sortGroups } from '../src/features/content-filtering/blocked.ts';
import { exportText, parseImport } from '../src/features/themes/transfer.ts';
import { releaseNotes } from '../src/features/upgrade/notes.ts';
import { MAX_CUSTOM } from '../src/theme/custom-runtime.ts';

const RELEASES = 'https://github.com/REFFIXX/LinkWRT/releases';
test('What is new opens the release of this router', () => {
  assert.equal(releaseNotes(RELEASES, '4.0.6', 'glinet,gl-mt6000'), `${RELEASES}/tag/v4.0.6-gl-mt6000`);
  // never a page that is not there
  assert.equal(releaseNotes(RELEASES, '4.0.6', undefined), RELEASES);
  assert.equal(releaseNotes(RELEASES, '4.0.6', 'other,board/../x'), RELEASES);
});

test('banIP: who makes a list, and the list itself', () => {
  assert.deepEqual(sourcesOf({ name: 'debl', url_4: 'https://lists.blocklist.de/lists/all.txt' }), {
    maker: 'https://www.blocklist.de/en/index.html',
    list: 'https://lists.blocklist.de/lists/all.txt',
  });
  // a key in the address, a list that a person changed, and an address that is none
  assert.deepEqual(sourcesOf({ name: 'urlhaus', url_4: 'https://x.example/{authkey}/a.txt' }), {
    maker: 'https://urlhaus.abuse.ch',
  });
  assert.deepEqual(sourcesOf({ name: 'debl', changed: true, url_4: 'https://a.example/x' }), { list: 'https://a.example/x' });
  assert.deepEqual(sourcesOf({ name: 'mine', own: true, url_4: 'javascript:alert(1)' }), {});
  for (const name of Object.keys(FEED_INFO)) assert.ok(sourcesOf({ name }).maker !== undefined || name === 'backscatterer', name);
});

const hit = (time: string, domain: string, client_ip: string, client_name = client_ip) => ({
  time,
  domain,
  client_ip,
  client_name,
});
const HITS = [
  hit('2026-12-31T06:00:03.5+01:00', 'ads.example', '192.168.1.6', 'tv'),
  hit('2026-12-31T06:00:02+01:00', 'track.example', '192.168.1.7', 'phone'),
  hit('2026-12-31T06:00:01+01:00', 'ads.example', '192.168.1.7', 'phone'),
  hit('', 'ads.example', '192.168.1.7', 'phone'),
];
test('Blocked Activity: sorted, by site and by device', () => {
  assert.deepEqual(
    sortBlocked(HITS, 'time', false).map((x) => x.time.slice(17, 19)),
    ['', '01', '02', '03'],
  );
  // the same name: the newest first, both ways
  assert.deepEqual(
    sortBlocked(HITS, 'domain', true).map((x) => x.domain[0]),
    ['t', 'a', 'a', 'a'],
  );
  const sites = sortGroups(groupBlocked(HITS, 'domain'), 'count', true);
  assert.deepEqual(
    sites.map((g) => [g.key, g.count, g.others]),
    [
      ['ads.example', 3, ['phone', 'tv']],
      ['track.example', 1, ['phone']],
    ],
  );
  assert.equal(sites[0]?.last, Date.parse('2026-12-31T06:00:03.5+01:00'));
  assert.deepEqual(
    groupBlocked(HITS, 'device').map((g) => [g.name, g.key, g.count]),
    [
      ['tv', '192.168.1.6', 1],
      ['phone', '192.168.1.7', 3],
    ],
  );
});

const theme = (name: string, more: object = {}) => ({
  id: 'custom-x',
  name,
  base: 'linkwrt',
  colors: { light: {}, dark: { background: '#101010' } },
  ...more,
});
test('themes as a file: there and back, and nothing odd comes in', () => {
  const first = parseImport(JSON.stringify(theme('Dracula')), []).themes;
  assert.equal(first[0]?.id, 'custom-dracula');
  // the same theme again is no new one, and one with the same name and other colours is
  assert.throws(() => parseImport(exportText(first), first), /no new theme/);
  const other = parseImport(JSON.stringify([theme('Dracula', { colors: { dark: { background: '#202020' } } })]), first);
  assert.notEqual(other.themes[0]?.id, 'custom-dracula');
  const both = [...first, ...other.themes];
  assert.equal(parseImport(exportText(both), []).themes.length, 2);

  const odd = parseImport(
    JSON.stringify({
      theme: 'custom-x',
      custom: [theme('Good', { colors: { dark: { background: 'url(x)', nothing: '#111111' } } }), 5, theme('')],
    }),
    [],
  );
  assert.deepEqual([odd.themes.length, odd.left, odd.themes[0]?.colors.dark], [1, 2, {}]);
  for (const text of ['', 'x', 'null', '{}', '[]', '{"custom":5}']) assert.throws(() => parseImport(text, []), Error, text);

  const many = Array.from({ length: 40 }, (_, i) => theme(`T${String(i)}`));
  assert.equal(parseImport(JSON.stringify(many), []).themes.length, MAX_CUSTOM);
});
