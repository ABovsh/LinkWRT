// The live map of banIP (banip/bin/banip-places.uc, `live` in its plugin): the country of an address,
// the last day of drops, and what came since, also over the change to a new file. Run by run-plugins.sh.
'use strict';

import { chmod, mkdir, open, rename, unlink, writefile } from 'fs';
import { connect } from 'ubus';
import { cursor } from 'uci';
import { INIT, SERVICE } from '/usr/libexec/milkflint/banip.uc';
import { day_of, home_of, new_places, tail_of } from '/usr/libexec/milkflint/banip-places.uc';

let bad = 0;
function check(ok, what) {
	print(ok ? 'ok' : 'not ok', ' - ', what, '\n');
	bad += ok ? 0 : 1;
}

const DIR = '/tmp/banip-live', FILE = `${DIR}/drops.tsv`, OLD = `${DIR}/drops.old.tsv`;
system(`rm -rf ${DIR}`);
mkdir(DIR);

// one network, 1.0.0.0/8, with the record { country: { iso_code: 'AU' }, autonomous_system_organization: 'Example' }
const text = (s) => (length(s) < 29) ? chr(64 + length(s)) + s : chr(64 + 29) + chr(length(s) - 29) + s;
const three = (n) => chr((n >> 16) & 255, (n >> 8) & 255, n & 255);
let tree = '';
for (let i = 0; i < 8; i++)
	tree += (i == 7) ? three(8) + three(8 + 16) : three(i + 1) + three(8);
const whole = (n) => chr(192 + 4) + chr(0, 0, 0, n);
// 1 is 0000 0001: seven times left, once right
const list = tree + substr('\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0', 0, 16) + chr(224 + 2) + text('country') + chr(224 + 1) + text('iso_code') + text('AU') +
	text('autonomous_system_organization') + text('Example') + '\xab\xcd\xefMaxMind.com' + chr(224 + 3) +
	text('node_count') + whole(8) + text('record_size') + whole(24) + text('ip_version') + whole(4);
writefile(`${DIR}/GeoLite2-Country.mmdb`, list);
writefile(`${DIR}/GeoLite2-ASN.mmdb`, list);

const places = new_places([ '/nowhere', DIR ]);
const there = places.of('1.2.3.4');
check(there.cc == 'AU' && there.org == 'Example', 'an address has its country and its network');
check(places.of('9.2.3.4').cc == '', 'one that is not in the list has none');
for (let odd in [ null, '', 'x', '1.2.3.4; reboot', "1.2.3.4\nx", {}, 7 ])
	check(places.of(odd).cc == '', `no address: ${sprintf('%J', odd)}`);
// home is where the internet address is, whatever country the Wi-Fi is set to (a router in Copenhagen
// with its Wi-Fi set to Panama was drawn in Panama)
const way = (ip, mask) => ({ 'ipv4-address': [ { address: ip } ], route: [ { mask } ] });
const at_home = way('1.9.9.9', 24);
check(home_of([ at_home, way('1.2.3.4', 0) ], [ 'PA', 'PA' ], [ DIR ]) == 'AU', 'home is where the internet address is');
check(home_of([ at_home, way('192.168.1.2', 0) ], [ null, 'PA' ], [ DIR ]) == 'PA', 'an address that says nothing: the country of the Wi-Fi');
check(home_of([ at_home, {} ], [], [ DIR ]) == '' && home_of([ way('1.2.3.4', 0) ], [ 'DK' ], [ '/nowhere' ]) == 'DK', 'and no list, or nothing at all, is no error');
unlink(`${DIR}/GeoLite2-Country.mmdb`);
check(places.of('1.2.3.4').cc == 'AU', 'what is known stays known');
places.renew();
check(places.of('1.2.3.4').cc == '', 'until the lists are read again');

const now = 1800000000;
const line = (t, dir, src, port, cc) => join('\t', [ t, dir, '', 'drop', 'debl.v4', 'eth1', '', src, '203.0.113.1', 'tcp', 4000, port, '', ...(cc != null ? [ cc, 'Example' ] : []) ]) + '\n';
writefile(OLD, line(now - 90000, 'in', '1.1.1.1', 22, 'AU') + line(now - 5000, 'in', '1.1.1.2', 22, 'AU'));
// one from before an upgrade, without a country
writefile(FILE, line(now - 400, 'in', '1.1.1.3', 23) + line(now - 300, 'in', '1.1.1.4', 22, 'NL') + line(now - 200, 'out', '192.168.1.5', 443, 'NL'));
let d = day_of(FILE, OLD, now);
check(d.listed == 4 && d.countries.AU == 1 && d.countries.NL == 2 && d.nowhere == 1, 'the last day, with the old file, and nothing from before it');
check(d.ports[0].key == 'tcp/22' && d.ports[0].count == 2 && d.sets[0].key == 'debl.v4', 'its ports and lists');
check(d.networks[0].key == 'Example' && d.networks[0].count == 3 && length(d.addresses) == 4, 'its networks and addresses');
check(d.rows[0].dir == 'out' && d.rows[0].ip == '203.0.113.1' && d.rows[1].ip == '1.1.1.4', 'newest first, and the address outside');
check(d.first == now - 5000 && length(d.moments) == 4 && d.moments[0].t == now - 5000, 'the replay goes from old to new');

function add(s) {
	const f = open(FILE, 'a');
	f.write(s);
	f.close();
}
let t = tail_of(FILE, OLD, +d.next);
check(t.count == 0 && !length(t.rows) && t.next == d.next, 'nothing new');
add(line(now, 'in', '1.1.1.5', 80, 'US') + substr(line(now, 'in', '1.1.1.6', 81, 'US'), 0, 20));
t = tail_of(FILE, OLD, +t.next);
check(t.count == 1 && t.rows[0].ip == '1.1.1.5', 'one new, and not the half of a line');
add(substr(line(now, 'in', '1.1.1.6', 81, 'US'), 20));
t = tail_of(FILE, OLD, +t.next);
check(t.count == 1 && t.rows[0].ip == '1.1.1.6', 'the line when it is whole');
add(line(now, 'in', '1.1.1.7', 82, 'US'));
rename(FILE, OLD);
writefile(FILE, line(now, 'in', '1.1.1.8', 83, 'US'));
t = tail_of(FILE, OLD, +t.next);
check(t.count == 2 && t.rows[0].ip == '1.1.1.8' && t.rows[1].ip == '1.1.1.7', 'both sides of a new file');
check(tail_of(FILE, OLD, +t.next).count == 0, 'and each only once');
let many = '';
for (let i = 0; i < 20000; i++)
	many += line(now - 80000 + i * 4, 'in', `1.${i % 200}.1.1`, 22, 'AU');
writefile(FILE, many);
const began = clock(true);
d = day_of(FILE, `${DIR}/none`, now);
const took = (clock(true)[0] - began[0]) * 1000 + (clock(true)[1] - began[1]) / 1000000;
check(d.listed == 20000 && length(d.moments) == 400 && length(d.rows) == 40, '20 000 drops: 400 for the replay, over the whole day');
check(d.moments[399].t - d.moments[0].t > 75000, 'from its start to its end');
print(`# 20 000 drops took ${int(took)} ms\n`);
check(tail_of(`${DIR}/none`, `${DIR}/none`, 0).next == '0' && day_of(`${DIR}/none`, `${DIR}/none`, now).listed == 0, 'no drops yet');

const bus = connect();
const said = bus.call('milkflint.banip', 'live', {});
check(said?.ok == true && said.listed == 0 && said.next == '0', 'the plugin answers without banIP');
check(bus.call('milkflint.banip', 'live', { from: '0' })?.ok == true, 'and for what is new');
for (let odd in [ '-1', 'x', "1\nx", '1;reboot', '../../etc/passwd' ])
	check(bus.call('milkflint.banip', 'live', { from: odd })?.error == 'range', `no place in the file: ${sprintf('%J', odd)}`);
// turning banIP on takes a newer country list when it is a week old, and each day only after a month
const GEO = '/usr/share/GeoIP';
system(`mkdir -p ${GEO} && echo x > ${GEO}/GeoLite2-Country.mmdb`);
const auto = (args) => system(`/usr/libexec/milkflint/geoip-auto once ${args} > /dev/null 2>&1`);
check(auto('7') == 0, 'a new list is good');
const old = localtime(time() - 10 * 86400);
system(sprintf('touch -d "%04d-%02d-%02d 12:00:00" %s/GeoLite2-Country.mmdb', old.year, old.mon, old.mday, GEO));
check(auto('') == 0 && auto('x') == 0, 'one of ten days is good for each day');
check(auto('7') != 0, 'but not when banIP is turned on: it wants the internet');
unlink(`${GEO}/GeoLite2-Country.mmdb`);
// what comes from the internet is listed from the first time banIP is on, and stays off for who switched it off
const chosen = (now, was) => {
	system('touch /etc/config/banip /etc/config/milkflint; uci -q batch <<-X\n\tset banip.global=banip\n\tset milkflint.banip=banip\n\tdelete banip.global.ban_loginbound\n\tdelete milkflint.banip.log_chosen\nX\n');
	if (now != null)
		system(`uci set banip.global.ban_loginbound=${now}`);
	if (was)
		system('uci set milkflint.banip.log_chosen=1');
	system('uci commit');
	const r = bus.call('milkflint.banip', 'enable', { on: true });
	if (r?.ok != true)
		return sprintf('%J', r);
	return cursor().get('banip', 'global', 'ban_loginbound');
};
for (let f in [ INIT, SERVICE, '/usr/bin/gawk' ]) {
	writefile(f, '#!/bin/sh\n');
	chmod(f, 0o755);
}
const first = chosen(null, false);
check(first == '1', `turning banIP on also lists what comes from the internet${first == '1' ? '' : `: ${first}`}`);
check(chosen('0', false) == '0', 'not for a person who switched that off');
check(chosen(null, true) == null, 'and only the first time');
bus.call('milkflint.banip', 'enable', { on: false });
for (let f in [ INIT, SERVICE, '/usr/bin/gawk' ])
	unlink(f);
system(`rm -rf ${DIR}`);
exit(bad ? 1 : 0);
