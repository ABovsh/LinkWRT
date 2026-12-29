// Send Through a VPN: which way the packets of a device go, with a real WireGuard server on the internet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadClient } from '@/features/vpn-client/api';
import { type ClientForm, fromConf, removal, toChanges } from '@/features/vpn-client/model';
import { saveProfiles } from '@/features/vpn-client/profiles-api';
import { syncActiveProfile } from '@/features/vpn-client/profiles';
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
const server = await newKeys();
const client = await newKeys();

sh(`cd /tmp && echo '${server.privateKey}' >server.key
  ip -n internet link add wg0 type wireguard
  ip netns exec internet wg set wg0 listen-port 51820 private-key server.key peer '${client.publicKey}' allowed-ips ${THROUGH_VPN}
  ip -n internet addr add 10.64.0.1/24 dev wg0
  ip -n internet link set wg0 up
  # The addresses in the VPN answer only in the tunnel.
  ip netns exec internet nft 'table inet vpn { chain in { type filter hook input priority 0; iifname eth0 ip daddr 10.64.0.0/24 counter drop; }; }'
  dns() { ip netns exec internet dnsmasq -C /dev/null -R -h -u root -z -a $1 -A /#/$2 -q -8 $3 -x $3.pid; }
  dns 10.64.0.1 ${VPN_DNS} /tmp/vpn-dns
  dns 198.51.100.80 ${VPN_DNS} /tmp/public-dns
  dns 203.0.113.1 ${NORMAL_DNS} /tmp/normal-dns
  uci add_list network.wan.dns=203.0.113.1 && uci commit network && ubus call network reload`);

const conf = parseConf(`[Interface]
PrivateKey = ${client.privateKey}
Address = ${THROUGH_VPN}/32
DNS = 10.64.0.1

[Peer]
PublicKey = ${server.publicKey}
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

const [ROUTER = ''] = sh('uci get network.lan.ipaddr').trim().split('/');
assert.match(ROUTER, /^[0-9.]+$/);
const dnsRules = (): string =>
  sh('ip -4 rule; ip -6 rule')
    .split('\n')
    .filter((line) => /^89[678]:/.test(line))
    .join('\n');
const noVpnDns = (): boolean =>
  dnsRules() === '' &&
  sh('nft list table inet milkflint_vpn_dns 2>/dev/null || true') === '' &&
  !sh('ubus call service list \'{"name":"milkflint-vpn"}\'').includes('"dns":');

test('only the chosen device goes through the VPN', async () => {
  await goes('phone', DIRECTLY);
  await save((form) => ({ ...fromConf(form, conf), enabled: true, who: 'only', macs: [MAC.phone] }));
  // The page does this after a save with a new server. It also ignores that a new tunnel is not there yet.
  await renewInterface(CLIENT).catch(() => undefined);
  await goes('phone', THROUGH_VPN);
  assert.equal(addressOf('laptop'), DIRECTLY);
});

test('only the chosen device uses the DNS server of the VPN', async () => {
  sh('ip route add 10.0.0.0/8 via 203.0.113.1 dev wan0');
  await asks('phone', 'first.example', VPN_DNS);
  assert.match(sh('ip netns exec internet nft list table inet vpn'), /counter packets 0 /);
  await asks('phone', 'phone.example', VPN_DNS);
  await asks('laptop', 'laptop.example', NORMAL_DNS);
  assert.doesNotMatch(sh('cat /tmp/normal-dns'), /phone\.example/);
});

test('even with BusyBox ip the forwarder starts and the hotel never sees a lookup', async () => {
  sh(`mkdir -p /tmp/small && ln -s /bin/busybox /tmp/small/ip
    /etc/init.d/milkflint-vpn stop
    PATH=/tmp/small:$PATH /etc/init.d/milkflint-vpn start`);
  await asks('phone', 'busybox.example', VPN_DNS);
  assert.doesNotMatch(sh('cat /tmp/normal-dns'), /busybox\.example/);
  assert.match(sh('ip netns exec internet nft list table inet vpn'), /counter packets 0 /);
});

test('with IPv6 off the forwarder starts too', async () => {
  sh(`/etc/init.d/milkflint-vpn stop
    sysctl -w net.ipv6.conf.all.disable_ipv6=1
    ip -6 route flush table all
    /etc/init.d/milkflint-vpn start`);
  await asks('phone', 'no-ipv6.example', VPN_DNS);
  sh('sysctl -w net.ipv6.conf.all.disable_ipv6=0; /etc/init.d/network restart');
  await goes('phone', THROUGH_VPN, NEXT_CHECK);
});

test('a DNS server at home answers even if the tunnel is down', async () => {
  const home = ROUTER.replace(/[0-9]+$/, '102'); // the laptop
  sh(`ip netns exec laptop dnsmasq -C /dev/null -R -h -u root -z -a ${home} -A /#/${VPN_DNS} -x /tmp/home-dns.pid`);
  await save((form) => ({ ...form, dns: [home] }));
  await asks('phone', 'home.example', VPN_DNS);
  sh('ifdown wg_out');
  await asks('phone', 'home-down.example', VPN_DNS);
  sh('kill $(cat /tmp/home-dns.pid)');
  await save((form) => ({ ...form, dns: ['10.64.0.1'] }));
  sh('ifup wg_out');
  await goes('phone', THROUGH_VPN);
});

test('a new inside network takes only its own addresses out of the tunnel', () => {
  const uid = sh('id -u adguardvpn').trim();
  const update = 'ACTION=ifupdate INTERFACE=lan sh /etc/hotplug.d/iface/35-milkflint-vpn';
  const route = (address: string): string => sh(`ip -6 route get ${address} uid ${uid} ipproto udp dport 53`);
  sh(`ip addr add 2001:db8:1::1/64 dev br-lan nodad; ${update}`);
  assert.match(route('2001:db8:1::53'), /dev br-lan/);
  assert.match(route('2001:db8:2::53'), /dev wg_out/);
  sh(`ip addr del 2001:db8:1::1/64 dev br-lan; ${update}`);
  assert.match(route('2001:db8:1::53'), /dev wg_out/);
});

test('only the forwarder sends DNS through table 2100, even after a network restart', async () => {
  sh('/etc/init.d/network restart');
  await goes('phone', THROUGH_VPN, NEXT_CHECK);
  sh('ip route add 10.0.0.0/8 via 203.0.113.1 dev wan0');
  const uid = sh('id -u adguardvpn').trim();
  await until('the rules are back', () => (dnsRules().match(/^89[78]:/gm)?.length ?? 0) === 8);
  for (const family of ['-4', '-6']) {
    const rules = sh(`ip ${family} rule`);
    for (const proto of ['udp', 'tcp']) {
      const selector = `uidrange ${uid}-${uid}.*ipproto ${proto}.*dport 53`;
      assert.equal(rules.match(new RegExp(`897:.*${selector}.*lookup 2100`, 'g'))?.length, 1);
      assert.equal(rules.match(new RegExp(`898:.*${selector}.*unreachable`, 'g'))?.length, 1);
    }
  }
  await asks('phone', 'network-restart.example', VPN_DNS);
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
  sh('PATH=/tmp/small:$PATH /etc/init.d/milkflint-vpn restart');
  assert.doesNotMatch(sh(`ip netns exec phone nslookup -type=a blocked.example ${ROUTER} || true`), /11\.0\.0\./);
  assert.doesNotMatch(sh('cat /tmp/normal-dns'), /blocked\.example/);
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
  await asks('phone', 'outage.example', NORMAL_DNS);
  sh('/etc/init.d/milkflint-vpn restart');
  await goes('phone', DIRECTLY, NEXT_CHECK);
  await asks('phone', 'restart.example', NORMAL_DNS);
  startServer();
  await goes('phone', THROUGH_VPN, NEXT_CHECK);
  await asks('phone', 'returned.example', VPN_DNS);
  assert.doesNotMatch(sh('cat /tmp/normal-dns'), /returned\.example/);
});

test('a public VPN DNS server cannot be reached directly while table 2100 is empty', async () => {
  await save((form) => ({ ...form, dns: ['198.51.100.80'] }));
  await asks('phone', 'public.example', VPN_DNS);
  stopServer();
  sh('ifdown wg_out');
  await until('the tunnel route is gone', () => !sh('ip route show table 2100 || true').includes('wg_out'));
  const uid = sh('id -u adguardvpn').trim();
  for (const proto of ['tcp', 'udp']) {
    const route = sh(`ip route get 198.51.100.80 uid ${uid} ipproto ${proto} dport 53 2>&1 || true`);
    assert.match(route, /unreachable|no route to host/i);
  }
  await until('fallthrough is in place', () => sh('ip rule').includes('899:'), NEXT_CHECK);
  await goes('phone', DIRECTLY, NEXT_CHECK);
  await asks('phone', 'public-outage.example', NORMAL_DNS);
  await save((form) => ({ ...form, killSwitch: true }));
  await until('no fallthrough', () => !sh('ip rule').includes('899:'));
  assert.doesNotMatch(sh(`ip netns exec phone nslookup -type=a closed.example ${ROUTER} || true`), /11\.0\.0\./);
  assert.doesNotMatch(sh('cat /tmp/normal-dns /tmp/public-dns'), /closed\.example/);
  startServer();
  sh('ifup wg_out');
  await goes('phone', THROUGH_VPN);
  await asks('phone', 'public-return.example', VPN_DNS);
});

test('with VPN DNS off, only the router answers', async () => {
  await save((form) => ({ ...form, useVpnDns: false }));
  await until('no VPN DNS rules, table or forwarder', noVpnDns);
  await goes('phone', THROUGH_VPN);
  await asks('phone', 'router.example', NORMAL_DNS);
  // Fail the first load, before there is a redirect to keep.
  sh(`printf '%s\\n' '#!/bin/sh' 'test "$1" != -f || exit 1' 'exec /usr/sbin/nft "$@"' >/tmp/small/nft
    chmod +x /tmp/small/nft
    uci set milkflint.vpn_client.use_vpn_dns=1
    PATH=/tmp/small:$PATH /etc/init.d/milkflint-vpn reload`);
  assert.doesNotMatch(sh(`ip netns exec phone nslookup -type=a failed.example ${ROUTER} || true`), /11\.0\.0\./);
  assert.doesNotMatch(sh('cat /tmp/normal-dns'), /failed\.example/);
  sh('uci revert milkflint.vpn_client.use_vpn_dns; rm /tmp/small/nft');
  await save((form) => ({ ...form, useVpnDns: true }));
  await asks('phone', 'enabled.example', VPN_DNS);
});

test('with the VPN off, the device goes directly', async () => {
  await save((form) => ({ ...form, enabled: false }));
  await until('no VPN DNS rules, table or forwarder', noVpnDns);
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
