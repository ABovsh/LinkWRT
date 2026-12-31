// Local DNS: which lines dnsmasq gets for your names, and that nothing else changes. The answers with
// these very lines are tested in a real dnsmasq (milkflint/router-tests/local-dns.uc).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fullName,
  isValid,
  linesOf,
  type LocalDnsData,
  type LocalDnsForm,
  read,
  shortName,
  targets,
  toChanges,
  unguarded,
  validate,
  whoAnswers,
  zoneIdea,
} from '../src/features/local-dns/model.ts';
import type { Section } from '../src/lib/api/uci.ts';
import { section } from './uci-fixture.ts';

const DNSMASQ = section('dnsmasq', 'cfg01', { domain: 'lan.local', local: '/lan.local/', server: ['127.0.0.1#5453'] });
const NAMES = [
  section('domain', 'a', { name: 'docker.example.net', ip: '192.168.1.6' }),
  section('domain', 'b', { name: 'media.example.net', ip: '192.168.1.6' }),
  section('domain', 'c', { name: 'nas', ip: '192.168.1.7' }),
];
const load = (dhcp: Section[] = [DNSMASQ, ...NAMES], milkflint: Section[] = []): LocalDnsData => read(dhcp, milkflint);
const withForm = (d: LocalDnsData, over: Partial<LocalDnsForm>): LocalDnsForm => ({ ...d.form, ...over });
const zone = (name: string, mode: 'public' | 'home') => ({ key: name, section: undefined, name, mode });
const host = (ip: string, ...names: string[]) => ({ key: ip, ip, names });

test('names of one address are together, and nothing changes by itself', () => {
  const d = load();
  assert.deepEqual(
    d.form.hosts.map((h) => [h.ip, h.names]),
    [
      ['192.168.1.6', ['docker.example.net', 'media.example.net']],
      ['192.168.1.7', ['nas']],
    ],
  );
  // names from before this page: it offers the missing lines, it does not hide that they are missing
  assert.deepEqual(unguarded(d), ['docker.example.net', 'media.example.net']);
  // without names there is nothing to write, whatever the settings are
  const empty = load([DNSMASQ]);
  assert.deepEqual(toChanges(empty.form, empty), []);
});

test('the local domain of a person is never replaced', () => {
  for (const domain of ['lan.local', 'lan', 'home', 'Example.Net', 'home.arpa']) {
    const d = load([section('dnsmasq', 'cfg01', { domain, local: `/${domain}/` }), ...NAMES]);
    assert.equal(d.form.domain, domain);
    const f = withForm(d, { zones: [zone('home.example', 'home')], hosts: [host('192.168.1.9', 'tv.home.example')] });
    for (const c of toChanges(f, d)) assert.ok(!('values' in c) || !('domain' in c.values || 'local' in c.values), domain);
  }
  const d = load();
  const changed = toChanges(withForm(d, { domain: 'home.arpa' }), d);
  assert.deepEqual(changed[0], {
    op: 'set',
    config: 'dhcp',
    section: 'cfg01',
    values: { domain: 'home.arpa', local: '/home.arpa/' },
  });
});

test('the lines: a listed name only, a whole domain, and a zone only at home', () => {
  const d = load();
  const f = withForm(d, {
    zones: [zone('example.net', 'public'), zone('home.example', 'home')],
    hosts: [
      host('192.168.1.6', 'docker.example.net', 'media.home.example'),
      host('192.168.1.1', 'example.net'),
      // these are never asked outside anyway
      host('192.168.1.7', 'nas', 'tv.lan.local'),
    ],
  });
  assert.deepEqual(new Set(linesOf(f)), new Set(['/docker.example.net/', '/example.net/', '/*.example.net/#', '/home.example/']));
});

test('a save keeps the servers and lines that are not ours, and takes ours away again', () => {
  const d = load();
  const saved = toChanges(d.form, d);
  assert.deepEqual(saved, [
    {
      op: 'set',
      config: 'dhcp',
      section: 'cfg01',
      values: { server: ['127.0.0.1#5453', '/docker.example.net/', '/media.example.net/'] },
    },
    {
      op: 'add',
      config: 'milkflint',
      type: 'localdns',
      name: 'localdns',
      values: { lines: ['/docker.example.net/', '/media.example.net/'] },
    },
  ]);
  const own = '/corp.example/192.0.2.9';
  const later = load(
    [
      section('dnsmasq', 'cfg01', {
        domain: 'lan',
        server: ['127.0.0.1#5453', own, '/docker.example.net/', '/media.example.net/'],
      }),
      ...NAMES,
    ],
    [section('localdns', 'localdns', { lines: ['/docker.example.net/', '/media.example.net/'] })],
  );
  assert.deepEqual(unguarded(later), []);
  assert.deepEqual(toChanges(later.form, later), []);
  assert.deepEqual(toChanges(withForm(later, { hosts: [] }), later), [
    { op: 'delete', config: 'dhcp', section: 'a' },
    { op: 'delete', config: 'dhcp', section: 'b' },
    { op: 'delete', config: 'dhcp', section: 'c' },
    { op: 'set', config: 'dhcp', section: 'cfg01', values: { server: ['127.0.0.1#5453', own] } },
    { op: 'unset', config: 'milkflint', section: 'localdns', options: ['lines'] },
  ]);
});

test('a line that a person wrote stays theirs', () => {
  const d = load([section('dnsmasq', 'cfg01', { domain: 'lan', server: ['/docker.example.net/'] }), ...NAMES.slice(0, 1)]);
  assert.deepEqual(toChanges(d.form, d), []);
  assert.deepEqual(
    toChanges(withForm(d, { hosts: [] }), d).map((c) => c.op),
    ['delete'],
  );
});

test('an address changes: only that name is written', () => {
  const d = load([DNSMASQ, ...NAMES]);
  const f = withForm(d, { hosts: [host('192.168.1.6', 'docker.example.net', 'media.example.net'), host('192.168.1.8', 'nas')] });
  assert.deepEqual(
    toChanges(f, d).filter((c) => c.config === 'dhcp' && (c.op === 'add' || c.op === 'delete')),
    [
      { op: 'delete', config: 'dhcp', section: 'c' },
      { op: 'add', config: 'dhcp', type: 'domain', values: { name: 'nas', ip: '192.168.1.8' } },
    ],
  );
});

test('what a person types', () => {
  assert.equal(fullName('Docker', 'example.net'), 'docker.example.net');
  assert.equal(fullName('docker.example.net.', 'example.net'), 'docker.example.net');
  assert.equal(fullName('@', 'example.net'), 'example.net');
  assert.equal(fullName('nas', undefined), 'nas');
  assert.equal(shortName('a.b.example.net', 'example.net'), 'a.b');
  const d = load([DNSMASQ]);
  for (const name of ['a b', '-a', 'a\nb', 'a/b', '*.example.net', `${'a'.repeat(64)}.net`])
    assert.equal(isValid(validate(withForm(d, { hosts: [host('192.168.1.6', name)] }))), false, name);
  for (const ip of ['', 'nas', '192.168.1', '192.168.1.300', '1:2', '::1/64'])
    assert.equal(isValid(validate(withForm(d, { hosts: [host(ip, 'nas')] }))), false, ip);
  for (const ip of ['192.168.1.6', 'fd00::6'])
    assert.equal(isValid(validate(withForm(d, { hosts: [host(ip, 'nas')] }))), true, ip);
  for (const domain of ['', 'two words', '-lan', 'lan.', 'a/b'])
    assert.equal(isValid(validate(withForm(d, { domain }))), false, domain);
});

test('devices to choose from, and an address that is reserved with the save', () => {
  const dhcp = [
    DNSMASQ,
    section('host', 'h1', { name: 'nas', mac: '00:00:5e:00:53:07', ip: '192.168.1.7' }),
    section('host', 'h2', { name: 'Media box', mac: ['00:00:5E:00:53:06'] }),
  ];
  const hints = {
    '00:00:5E:00:53:06': { ipaddrs: ['192.168.1.6'], name: 'box' },
    '00:00:5E:00:53:07': { ipaddrs: ['192.168.1.99'] },
    '00:00:5E:00:53:08': { ipaddrs: ['192.168.1.8'], name: 'printer.lan' },
    '00:00:5E:00:53:01': { ipaddrs: ['192.168.1.1'] },
  };
  const all = targets(hints, dhcp, '192.168.1.1');
  assert.deepEqual(
    all.map((t) => [t.name, t.ip, t.reserved]),
    [
      ['This router', '192.168.1.1', true],
      ['Media box', '192.168.1.6', false],
      ['nas', '192.168.1.7', true],
      ['printer', '192.168.1.8', false],
    ],
  );
  const d = read(dhcp, []);
  const f = withForm(d, {
    reserve: ['192.168.1.6', '192.168.1.8', '192.168.1.7'],
    hosts: [host('192.168.1.6', 'media'), host('192.168.1.8', 'paper')],
  });
  assert.deepEqual(
    toChanges(f, d, all).filter((c) => c.op === 'set' || (c.op === 'add' && c.type === 'host')),
    [
      { op: 'set', config: 'dhcp', section: 'h2', values: { ip: '192.168.1.6' } },
      {
        op: 'add',
        config: 'dhcp',
        type: 'host',
        values: { mac: '00:00:5E:00:53:08', ip: '192.168.1.8', dns: '1', name: 'printer' },
      },
    ],
  );
});

test('who answers, and the zone it suggests', () => {
  const d = load();
  assert.deepEqual(zoneIdea(d.form), { zone: 'example.net', names: ['docker.example.net', 'media.example.net'] });
  const f = withForm(d, { zones: [zone('example.net', 'public'), zone('home.example', 'home')] });
  assert.equal(zoneIdea(f), undefined);
  assert.equal(whoAnswers('docker.example.net', f), 'you');
  assert.equal(whoAnswers('nas.lan.local', f), 'you');
  assert.equal(whoAnswers('www.example.net', f), 'internet');
  assert.equal(whoAnswers('x.home.example', f), 'nobody');
  assert.equal(whoAnswers('laptop', f), 'devices');
});
