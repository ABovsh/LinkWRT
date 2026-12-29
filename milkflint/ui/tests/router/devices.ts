// All devices: a device with an address set on itself is in the list while its cable is in, also when it
// only talks to other devices at home and never to the router.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadClients } from '@/features/clients/api';
import { editChanges, nameError, startName } from '@/features/clients/model';
import { getTrafficSnapshot } from '@/features/traffic-flow/api';
import { MAC, startRouter, until } from './router.ts';

const router = await startRouter();
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const listed = async (): Promise<string[]> => (await loadClients()).data.devices.filter((d) => d.online).map((d) => d.mac);

test('two devices that only talk to each other are both online', async () => {
  // the router forgets their addresses, and they never ask it for anything
  router.sh('ip neigh flush all; ip netns exec phone ping -c 1 -W 2 192.168.1.102 >/dev/null');
  assert.equal(router.sh('ip -4 neigh show dev br-lan').includes(MAC.phone), false, 'the router has no address of it');
  const { devices } = (await loadClients()).data;
  const phone = devices.find((d) => d.mac === MAC.phone);
  assert.ok(phone, 'it is in the list');
  assert.equal(phone.online, true);
  assert.equal(phone.network, 'lan');
  assert.ok((await listed()).includes(MAC.laptop));
});

test('its address is there once it has talked to the router', async () => {
  assert.ok(router.online('phone'));
  const phone = (await loadClients()).data.devices.find((d) => d.mac === MAC.phone);
  assert.equal(phone?.ip, '192.168.1.101');
});

test('Live Traffic knows which device is on Wi-Fi', async () => {
  // no radio here: hostapd's answer is a pretend one
  router.sh(`cat >/tmp/hostapd.uc <<'EOF'
import * as uloop from 'uloop';
import { connect } from 'ubus';
uloop.init();
const bus = connect();
bus.publish('hostapd.phy1-ap0', { get_clients: { args: {}, call: (req) => req.reply({ clients: { '${MAC.phone}': {} } }) } });
uloop.run();
EOF
ucode /tmp/hostapd.uc >/dev/null 2>&1 &`);
  await until('hostapd answers', () => router.sh('ubus list').includes('hostapd.phy1-ap0'));
  // The router gives the same answer again for almost a second, and the kernel's list can miss a
  // connection while it changes: each try has new traffic and comes a second later.
  const bands: Record<string, string> = {};
  for (let i = 0; i < 15 && Object.keys(bands).length < 2; i++) {
    if (i > 0) await pause(1000);
    assert.ok(router.online('phone') && router.online('laptop'));
    for (const d of (await getTrafficSnapshot()).devices) if (d.mac !== '') bands[d.mac] = d.band;
  }
  assert.deepEqual(bands, { [MAC.phone]: '5g', [MAC.laptop]: 'lan' });
});

test('a device that calls itself LG_Smart_Fridge2_open can be saved, and the DNS server knows the name', async () => {
  const name = startName('LG_Smart_Fridge2_open');
  assert.equal(name, 'LG_Smart_Fridge2_open');
  assert.equal(nameError(name), undefined);
  await router.save(editChanges(undefined, MAC.phone, name, true, '192.168.1.150'));
  await until('dnsmasq answers for the name', () =>
    router.sh(`nslookup ${name}.lan 127.0.0.1 2>&1 || true`).includes('192.168.1.150'),
  );
  const phone = (await loadClients()).data.devices.find((d) => d.mac === MAC.phone);
  assert.equal(phone?.name, name);
});

test('the cable out: it is not online any more', async () => {
  router.sh('ip netns exec phone ip link set eth0 down; ip neigh flush all');
  await until(
    'the port has forgotten it',
    () => !router.sh('ls /sys/class/net/br-lan/brif; bridge fdb show 2>/dev/null || true').includes(MAC.phone),
  );
  // a packet that was on its way can keep it in the list for a second more
  for (let i = 0; i < 10 && (await listed()).includes(MAC.phone); i++) await pause(1000);
  assert.equal((await listed()).includes(MAC.phone), false);
});
