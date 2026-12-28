import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blank, changes, readForm, type ServiceForm, valid } from '@/features/dynamic-dns/model';

const form = (over: Partial<ServiceForm>): ServiceForm => ({ ...blank, domain: 'home.example.com', ...over });
const saved = (f: ServiceForm): Record<string, unknown> => {
  const [c] = changes(f, false);
  assert.ok(c?.op === 'add');
  return c.values;
};

test('Cloudflare is one provider for IPv4 and IPv6: its v4 is the version of the API', () => {
  const six = saved(form({ ipv6: true }));
  assert.deepEqual([six['service_name'], six['use_ipv6'], six['interface']], ['cloudflare.com-v4', '1', 'wan6']);
  assert.equal(saved(form({}))['service_name'], 'cloudflare.com-v4');
});

test('a service saved with the provider that never was opens as Cloudflare with IPv6', () => {
  const f = readForm({ '.name': 'six', service_name: 'cloudflare.com-v6', use_ipv6: '1', domain: 'a@example.com' });
  assert.deepEqual([f.provider, f.ipv6], ['cloudflare.com-v4', true]);
});

test('OVH is on the list, and a provider that is not keeps its own id', () => {
  assert.equal(readForm({ '.name': 'ovh', service_name: 'ovh.com' }).provider, 'ovh.com');
  assert.equal(saved(form({ provider: 'ovh.com' }))['service_name'], 'ovh.com');
  const other = readForm({ '.name': 'x', service_name: 'desec.io' });
  assert.deepEqual([other.provider, other.providerId], ['custom', 'desec.io']);
  assert.match(valid(form({ provider: 'ovh.com', enabled: true, password: 'x' }), false, false) ?? '', /username/);
});
