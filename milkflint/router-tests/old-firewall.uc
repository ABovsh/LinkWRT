// The rules for a router with the firewall of older OpenWrt (fw3): what the features write there.
'use strict';

import * as old from '/usr/libexec/milkflint/old-firewall.uc';
import * as dc from '/usr/libexec/milkflint/device-control.uc';
import * as vpn from '/usr/libexec/milkflint/vpn-dns.uc';

let bad = 0;
function ok(good, what) {
	print(`${good ? 'ok' : 'not ok'} - ${what}\n`);
	if (!good)
		bad++;
}

ok(old.OLD == false, 'an OpenWrt with fw4 uses none of this');
let r = old.lookups([ 'br-lan', 'x; reboot', 'br-guest' ], 3053, true);
ok(length(r) == 4 && r[0] == '-i br-lan -p udp -m udp --dport 53 -m addrtype --dst-type LOCAL -j REDIRECT --to-ports 3053', 'lookups to the router, for UDP and TCP of each device, and no name that is none');
ok(index(old.lookups([ 'br-lan' ], 3053, false)[1], 'addrtype') < 0, 'caught lookups go there wherever they were meant for');
ok(old.put('nat', 'PREROUTING', 'x', {}) == false && old.put('nat', 'OUTPUT', 'MF_LOGIN', {}) == false && old.put('filter', 'x; reboot', 'MF_LOG', {}) == false, 'no other place and no other name');
r = vpn.old_rules({ home: [ 'br-lan' ], intercept: [] }, 453);
ok(length(r.nat['4']) == 2 && index(r.nat['6'][0], '-m mark --mark 0x10000000/0xf0000000') > 0 && index(r.out['4'][1], '--uid-owner 453') > 0, 'only the devices of the VPN go to its DNS, and its lookups go out through the tunnel');

const text = dc.table_text([ '02:00:00:00:00:01' ], [ 'br-lan' ]);
// this Docker may not touch the firewall: then nft cannot read a table at all
if (system('echo "table inet x" >/tmp/old.nft; nft -c -f /tmp/old.nft 2>/dev/null') == 0)
	ok(system([ 'sh', '-c', `printf '%s' "$1" >/tmp/old.nft; nft -c -f /tmp/old.nft`, 'x', text ]) == 0, 'the table that keeps devices off loads');
else
	ok(index(text, 'elements = { 02:00:00:00:00:01 }') > 0 && index(text, '"lo", "br-lan"') > 0, 'the table keeps that device off the internet');
ok(index(text, 'oifname != @inside ether saddr @off') > 0, 'they still reach the devices at home');
ok(index(dc.table_text([], [ 'br-lan' ]), 'chain') < 0, 'nobody is off: no table');
exit(bad ? 1 : 0);
