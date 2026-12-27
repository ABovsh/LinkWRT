// The switch on the side of a travel router (Fan & Lights), from run-plugins.sh:
//   ucode milkflint/router-tests/controls.uc DIR      (DIR is empty)
import { readfile, unlink, writefile } from 'fs';
import { cursor } from 'uci';
import * as controls from '/usr/libexec/milkflint/controls.uc';

const sys = ARGV[0];
let failed = false;
function check(what, ok) {
	print(ok ? 'ok' : 'not ok', ` - ${what}\n`);
	failed = failed || !ok;
}
check('a router without a switch or lights', !controls.has_switch(sys) && !controls.lights(sys));
const keys = `${sys}/firmware/devicetree/base/gpio-keys`;
system(`mkdir -p ${keys}/button-mode ${keys}/button-reset ${sys}/class/leds/blue:run/device ${sys}/class/leds/mt76-phy0/device`);
writefile(`${keys}/button-reset/linux,code`, "\x00\x00\x01\x98");
writefile(`${sys}/class/leds/mt76-phy0/device/uevent`, 'OF_COMPATIBLE_0=mediatek,mt7986-wmac\n');
check('a button to press and the light of a Wi-Fi card do not count', !controls.has_switch(sys) && !controls.lights(sys));
writefile(`${keys}/button-mode/linux,code`, "\x00\x00\x01\x00");
writefile(`${keys}/button-mode/linux,input-type`, "\x00\x00\x00\x05");
writefile(`${sys}/class/leds/blue:run/device/uevent`, 'OF_COMPATIBLE_0=gpio-leds\n');
check('the switch and the lights of a Beryl', controls.has_switch(sys) && controls.lights(sys));

// a VPN as Send Through a VPN saves it, two guest networks with one off by choice, and a hotel's Wi-Fi
const before = {};
for (let config in [ 'network', 'firewall', 'wireless', 'sqm', 'milkflint' ])
	before[config] = readfile(`/etc/config/${config}`);
writefile('/etc/config/network', `config interface 'lan'
config interface 'wg_out'
	option proto 'wireguard'
config wireguard_wg_out 'wg_out_server'
	option public_key 'x'
config rule 'wg_out_main'
	option priority '900'
config rule6 'wg_out_kill6'
	option priority '902'
config rule 'mine'
	option priority '10'
`);
writefile('/etc/config/firewall', `config zone 'wg_out'
	option name 'wg_out'
config rule 'wg_out_leak_lan'
	option target 'DROP'
config rule 'mine'
	option target 'DROP'
`);
writefile('/etc/config/sqm', `config queue 'wg_out'
	option enabled '1'
config queue 'eth1'
	option enabled '0'
`);
writefile('/etc/config/wireless', `config wifi-iface 'home'
	option mode 'ap'
	option network 'lan'
config wifi-iface 'g1'
	option mode 'ap'
	option network 'guest'
config wifi-iface 'g2'
	option mode 'ap'
	option network 'guest2'
	option disabled '1'
config wifi-iface 'hotel'
	option mode 'sta'
	option network 'wwan'
`);
const all = () => join('', map([ 'network', 'firewall', 'sqm', 'wireless' ], (c) => { const u = cursor(), out = []; u.foreach(c, null, (s) => push(out, sprintf('%J', s))); return join('\n', out); }));
const off = (c, s, o) => cursor().get(c, s, o);
const whole = all();
check('all four can be chosen', sprintf('%J', controls.choices()) == sprintf('%J', { vpn: true, guest: true, wifi: true, lights: controls.lights() }));

controls.turn('vpn', false);
check('the VPN is off, with every part of it', !controls.is_on('vpn') && off('network', 'wg_out_main', 'disabled') == '1' && off('network', 'wg_out_kill6', 'disabled') == '1' &&
	off('firewall', 'wg_out', 'enabled') == '0' && off('firewall', 'wg_out_leak_lan', 'enabled') == '0' && off('sqm', 'wg_out', 'enabled') == '0');
check('and nothing else', off('network', 'mine', 'disabled') == null && off('firewall', 'mine', 'enabled') == null && off('network', 'wg_out_server', 'disabled') == null);
controls.turn('vpn', true);
check('and on again, all as before', controls.is_on('vpn') && all() == whole);

controls.turn('guest', false);
check('guest Wi-Fi is off, and the own one not', !controls.is_on('guest') && off('wireless', 'home', 'disabled') == null);
controls.turn('guest', true);
check('and on again, without the one that was off by choice', all() == whole);

controls.turn('wifi', false);
check('all Wi-Fi is off, but not the way to the hotel', !controls.is_on('wifi') && off('wireless', 'hotel', 'disabled') == null);
controls.turn('wifi', false);
controls.turn('wifi', true);
check('and on again after two times off', all() == whole);

controls.save('vpn', false);
unlink('/tmp/milkflint-switch');
check('a side that is not known changes nothing', controls.wanted() == null);
controls.remember('released; reboot');
check('no other word is a side', controls.side() == null);
const button = (action, type) => system(`ACTION=${action} TYPE=${type} BUTTON=BTN_0 sh /etc/rc.button/BTN_0`);
unlink('/tmp/milkflint-switch-ready');
button('released', 'switch');
check('early at a start the switch only tells its side', controls.side() == 'released' && controls.is_on('vpn'));
writefile('/tmp/milkflint-switch-ready', '');
system('/usr/libexec/milkflint/side-switch now');
check('and it counts when the router is ready', !controls.is_on('vpn'));
button('pressed', 'switch');
check('moved: the VPN comes on', controls.is_on('vpn') && all() == whole);
button('released', '');
check('a button to press does nothing here', controls.is_on('vpn'));
controls.save('vpn', true);
system('/usr/libexec/milkflint/side-switch now');
check('with the sides swapped it is off', !controls.is_on('vpn'));

for (let config, text in before)
	if (text != null)
		writefile(`/etc/config/${config}`, text);
	else
		unlink(`/etc/config/${config}`);
unlink('/tmp/milkflint-switch');
unlink('/tmp/milkflint-switch-ready');
exit(failed ? 1 : 0);
