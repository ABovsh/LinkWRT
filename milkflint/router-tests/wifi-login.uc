// The login page of a joined Wi-Fi network (features/wifi-uplink/bin/wifi-login.uc):
//   ucode milkflint/router-tests/wifi-login.uc      (run-plugins.sh runs it)
'use strict';

import { meaning, ruleset, wifi_line } from '/usr/libexec/milkflint/wifi-login.uc';

let failed = false;
function check(what, ok) {
	print(ok ? 'ok' : 'not ok', ` - ${what}\n`);
	failed = failed || !ok;
}

const route = [ { target: '0.0.0.0', mask: 0 } ];
const lan = { interface: 'lan', up: true, proto: 'static', l3_device: 'br-lan' };
const hotel = { interface: 'wwan', up: true, proto: 'dhcp', l3_device: 'phy0-sta0', metric: 30, route, 'dns-server': [ 'fe80::1', '10.5.0.1' ] };
const wan = { interface: 'wan', up: true, proto: 'dhcp', l3_device: 'eth1', metric: 0, route, 'dns-server': [ '192.0.2.1' ] };
const vpn = { interface: 'wg0', up: true, proto: 'wireguard', l3_device: 'wg0', metric: 0, route };
const air = { radio0: { interfaces: [ { config: { mode: 'ap', network: [ 'lan' ] } }, { config: { mode: 'sta', ssid: 'Hotel', network: [ 'wwan' ] } } ] } };
const line = (list, w) => wifi_line({ interface: list }, w ?? air);

check('the joined network is the line', line([ lan, hotel ])?.device == 'phy0-sta0' && line([ lan, hotel ]).dns[0] == '10.5.0.1' && !line([ lan, hotel ]).vpn);
check('a cable that works comes first', line([ lan, wan, hotel ]) == null);
check('a cable without internet does not', line([ lan, { ...wan, up: false, route: [] }, hotel ])?.ssid == 'Hotel');
check('a tunnel does not either, and it is told', line([ lan, vpn, hotel ])?.vpn == true);
check('not before it has an address', line([ lan, { ...hotel, up: false, route: [] } ]) == null);
check('a router that joined nothing', line([ lan, wan ], { radio0: { interfaces: [ { config: { mode: 'ap', network: [ 'lan' ] } } ] } }) == null && wifi_line(null, null) == null);
check('no name of a device from outside gets in a command', line([ lan, { ...hotel, l3_device: "x'; reboot" } ]) == null);

check('the right answer is online', meaning(200, '', "success\n").state == 'online');
check('no answer is offline', meaning(0, '', '').state == 'offline');
check('another page is a login', meaning(200, '', '<html>Welcome').state == 'login' && meaning(200, '', '<html>').url == null);
check('and a way to it is used', meaning(302, 'http://10.5.0.1/login?a=1&b=2', '').url == 'http://10.5.0.1/login?a=1&b=2');
for (let bad in [ 'javascript:alert(1)', 'http://a b', "http://a\nb", 'http://a"onclick=', 'file:///etc/passwd', '//x', 'http://' ])
	check(`${sprintf('%J', bad)} is no address of a page`, meaning(302, bad, '').url == null);

check('no rules without a home or a server', ruleset([], '10.5.0.1') == null && ruleset([ 'br-lan' ], 'fe80::1') == null && ruleset([ 'br-lan' ], "10.5.0.1 }\n") == null);
check('only names of devices', index(ruleset([ 'br-lan', 'x" }' ], '10.5.0.1'), 'x"') < 0);
exit(failed ? 1 : 0);
