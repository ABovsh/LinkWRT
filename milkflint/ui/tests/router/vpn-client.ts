// Send Through a VPN: which way the packets of a device go, with a real WireGuard server on the internet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadClient } from '@/features/vpn-client/api';
import { type ClientForm, fromConf, removal, toChanges } from '@/features/vpn-client/model';
import { checkProfile, saveProfiles } from '@/features/vpn-client/profiles-api';
import { syncActiveProfile, type VpnProfile } from '@/features/vpn-client/profiles';
import { CLIENT } from '@/features/vpn-client/sections';
import { newKeys, parseConf, renewInterface } from '@/lib/api/wireguard';
import { type Device, MAC, startRouter, until } from './router.ts';

// What the web server on the internet sees.
const THROUGH_VPN = '10.64.0.2';
const DIRECTLY = '203.0.113.2';
// Each DNS server gives its own answer for every name. The router drops an answer from a reserved range.
const VPN_DNS = '11.0.0.1';
const NORMAL_DNS = '11.0.0.2';
// The router looks every 30 seconds if the server answers.
const NEXT_CHECK = 45;

const router = await startRouter();
const { sh, addressOf } = router;
const client = await newKeys();

sh(`cd /tmp && umask 077 && wg genkey >server.key
  ip -n internet link add wg0 type wireguard
  ip netns exec internet wg set wg0 listen-port 51820 private-key server.key peer '${client.publicKey}' allowed-ips ${THROUGH_VPN}
  rm server.key
  ip -n internet addr add 10.64.0.1/24 dev wg0
  ip -n internet link set wg0 up
  # The addresses in the VPN answer only in the tunnel.
  ip netns exec internet nft 'table inet vpn { chain in { type filter hook input priority 0; iifname eth0 ip daddr 10.64.0.0/24 drop; }; }'
  dns() { ip netns exec internet dnsmasq -C /dev/null -R -h -u root -z -a $1 -A /missing.invalid/ -A /#/$2 -q -8 $3 -x $3.pid; }
  dns 10.64.0.1 ${VPN_DNS} /tmp/vpn-dns
  dns 203.0.113.1 ${NORMAL_DNS} /tmp/normal-dns
  uci add_list network.wan.dns=203.0.113.1 && uci commit network && ubus call network reload`);

const conf = parseConf(`[Interface]
PrivateKey = ${client.privateKey}
Address = ${THROUGH_VPN}/32
DNS = 10.64.0.1

[Peer]
PublicKey = ${sh('ip netns exec internet wg show wg0 public-key').trim()}
AllowedIPs = 0.0.0.0/0
Endpoint = 203.0.113.1:51820`);
assert.ok(!('error' in conf));

/** Saves the page with these settings changed. */
async function save(edit: (form: ClientForm) => ClientForm): Promise<void> {
  const data = await loadClient();
  assert.ok(data.profiles);
  const form = edit(data.form);
  await saveProfiles(syncActiveProfile(data.profiles, form));
  await router.save(toChanges(form, data));
}

const goes = (device: Device, way: string, seconds?: number): Promise<void> =>
  until(`the internet sees ${device} as ${way}`, () => addressOf(device) === way, seconds);

const stopServer = (): string => sh('ip -n internet link set wg0 down');
const startServer = (): string => sh('ip -n internet link set wg0 up');
/** Stops the server, and starts the tunnel again: the VPN is dead at once then, and not after 3 minutes. */
async function loseServer(): Promise<void> {
  stopServer();
  sh('ifup wg_out');
  await until('the new tunnel is up, with no answer', () =>
    /\t0\n.*default dev wg_out/s.test(sh('wg show wg_out latest-handshakes; ip route show table 2100; true')),
  );
}
/** Waits until the router has looked again if the server answers. It sleeps between two looks. */
async function nextCheck(): Promise<void> {
  const service = `ubus call service list '{"name":"milkflint-vpn"}' | jsonfilter -e '@["milkflint-vpn"].instances.dead.pid'`;
  const sleeping = (): string => sh(`pgrep -P $(${service}) sleep || true`).trim();
  await until('the router sleeps', () => sleeping() !== '');
  const before = sleeping();
  await until('the router has looked again', () => !['', before].includes(sleeping()), NEXT_CHECK);
}

const asks = (device: Device, name: string, server: string): Promise<void> =>
  until(`${device} gets ${name} from ${server}`, () =>
    sh(`ip netns exec ${device} nslookup -type=a ${name} 192.168.1.1 || true`).includes(server),
  );

test('only the chosen device goes through the VPN', async () => {
  await goes('phone', DIRECTLY);
  await save((form) => ({ ...fromConf(form, conf), enabled: true, who: 'only', macs: [MAC.phone] }));
  // The page does this after a save with a new server. It also ignores that a new tunnel is not there yet.
  await renewInterface(CLIENT).catch(() => undefined);
  await goes('phone', THROUGH_VPN);
  assert.equal(addressOf('laptop'), DIRECTLY);
});

test('only the chosen device uses the DNS server of the VPN', async () => {
  await asks('phone', 'first.example', VPN_DNS);
  await asks('phone', 'phone.example', VPN_DNS);
  await asks('laptop', 'laptop.example', NORMAL_DNS);
  assert.doesNotMatch(sh('cat /tmp/normal-dns'), /phone\.example/);
});

test('with the kill switch, nothing of the device leaves when the VPN stops', async () => {
  sh(
    `nft 'table inet watch { chain leaves { type filter hook postrouting priority 0; oifname wan0 ip saddr 192.168.1.101 counter; }; }'`,
  );
  stopServer();
  assert.equal(addressOf('phone'), undefined);
  await loseServer();
  await nextCheck();
  assert.equal(addressOf('phone'), undefined);
  sh('ifdown wg_out');
  assert.equal(addressOf('phone'), undefined);
  assert.match(sh('nft list table inet watch'), /counter packets 0 /);
  assert.equal(addressOf('laptop'), DIRECTLY);
  startServer();
  sh('ifup wg_out');
  await goes('phone', THROUGH_VPN);
});

test('without the kill switch, the device stays in a VPN that works', async () => {
  await save((form) => ({ ...form, killSwitch: false }));
  await goes('phone', THROUGH_VPN);
  await nextCheck();
  assert.equal(addressOf('phone'), THROUGH_VPN);
});

test('without the kill switch, the device goes directly until the server is back', async () => {
  await loseServer();
  await goes('phone', DIRECTLY, NEXT_CHECK);
  startServer();
  await goes('phone', THROUGH_VPN, NEXT_CHECK);
});

test('Check uses a second tunnel with the same address, even with the kill switch for everyone', async () => {
  await save((form) => ({ ...form, who: 'all', killSwitch: true }));
  await goes('laptop', THROUGH_VPN);
  const { profiles } = await loadClient();
  const active = profiles?.profiles.find((p) => p.id === profiles.active);
  assert.ok(profiles && active);
  const spare = await newKeys();
  const wrong = await newKeys();
  sh(`set -e
    umask 077
    ip -n internet link add wg1 type wireguard
    wg genkey >/tmp/key
    ip netns exec internet wg set wg1 listen-port 51821 private-key /tmp/key peer '${spare.publicKey}' allowed-ips ${THROUGH_VPN}
    rm /tmp/key
    # The second server has its own routes back to the very same client address.
    ip netns add spare
    ip -n internet link set wg1 netns spare
    ip -n spare link set lo up
    ip -n spare link set wg1 up
    ip -n spare addr add 10.64.0.1/24 dev wg1
    ip -n spare addr add 1.1.1.1/32 dev lo
    ip -n spare addr add 9.9.9.9/32 dev lo
    ip netns exec spare uhttpd -h /tmp/internet -p 1.1.1.1:80 -p 9.9.9.9:80
    echo ok >/tmp/internet/index.html
    chmod 644 /tmp/internet/index.html
    nft 'table inet capture { chain out { type filter hook output priority -10;
      ip daddr { 1.1.1.1, 9.9.9.9 } tcp dport { 80, 443 } meta nftrace set 1;
      udp dport 51821 meta nftrace set 1;
    }; }'
    nft monitor trace >/tmp/packets 2>&1 & echo $! >/tmp/capture.pid`);
  const other: VpnProfile = {
    ...active,
    id: 'spare',
    privateKey: spare.privateKey,
    publicKey: sh('ip netns exec spare wg show wg1 public-key').trim(),
    endpointPort: '51821',
  };
  await saveProfiles({
    ...profiles,
    profiles: [
      ...profiles.profiles,
      other,
      { ...active, id: 'duplicate' },
      { ...other, id: 'wrong', privateKey: wrong.privateKey },
      { ...other, id: 'dead', endpointPort: '51822' },
      { ...other, id: 'missing', endpointHost: 'missing.invalid' },
    ],
  });
  const before = sh('ip link show wg_out; ip rule; ip route show table 2100');
  try {
    assert.equal((await checkProfile('duplicate')).state, 'error');
    sh(`ubus call milkflint.vpn check '{"id":"dead"}'`);
    await until('the check has brought up its tunnel', () =>
      sh('ip -n milkflint-check link show wgcheck 2>/dev/null || true').includes('LOWER_UP'),
    );
    assert.equal((await checkProfile('spare')).state, 'error');
    sh(`kill -9 $(ps w | awk '/[u]code -e .*vpn-check.uc/ && $5 == "ucode" && $7 == "import" {print $1}')`);
    assert.match(sh('ip netns list'), /milkflint-check/);
    await until('the killed check has released its lock', () =>
      sh('flock -n /tmp/milkflint-vpn-check.lock echo free || true').includes('free'),
    );
    assert.deepEqual(await checkProfile('spare'), { state: 'ready', device: 'wan0' });
    assert.doesNotMatch(sh('ip netns list'), /milkflint-check/);
    assert.equal(sh('ip link show wg_out; ip rule; ip route show table 2100'), before);
    await goes('phone', THROUGH_VPN);
    assert.match(sh('cat /tmp/packets'), /oif "wan0".*udp dport 51821/);
    assert.doesNotMatch(sh('cat /tmp/packets'), /tcp dport/);
    assert.equal((await checkProfile('wrong')).state, 'silent');
    assert.equal((await checkProfile('dead')).state, 'silent');
    assert.equal((await checkProfile('missing')).state, 'dns');
    // A server that refuses a new client for a moment still works.
    sh(`ip netns exec spare nft 'table inet refuse { chain in { type filter hook input priority 0; tcp dport 80 reject with tcp reset; }; }'
      (sleep 5; ip netns exec spare nft delete table inet refuse) >/dev/null 2>&1 &`);
    assert.equal((await checkProfile('spare')).state, 'ready');
    sh(`ip netns exec spare nft 'table inet block { chain in { type filter hook input priority 0; tcp dport 80 drop; }; }'`);
    assert.equal((await checkProfile('spare')).state, 'blocked');
    assert.doesNotMatch(sh('cat /tmp/packets'), /tcp dport/);
    assert.doesNotMatch(sh('ip netns list'), /milkflint-check/);
  } finally {
    sh('kill $(cat /tmp/capture.pid); nft delete table inet capture; ip -n spare link del wg1; ip netns del spare');
    await saveProfiles(profiles);
    await save((form) => ({ ...form, who: 'only', killSwitch: false }));
  }
  await goes('phone', THROUGH_VPN);
});

test('with the VPN off, the device goes directly', async () => {
  await save((form) => ({ ...form, enabled: false }));
  await goes('phone', DIRECTLY);
  await asks('phone', 'off.example', NORMAL_DNS);
});

test('with the VPN removed, the device goes directly', async () => {
  await save((form) => ({ ...form, enabled: true, killSwitch: true }));
  await goes('phone', THROUGH_VPN);
  await router.save(removal(await loadClient()));
  await goes('phone', DIRECTLY);
  await asks('phone', 'removed.example', NORMAL_DNS);
});
