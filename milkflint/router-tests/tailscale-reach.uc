// What a tailnet may reach (tailscale/rpcd.uc): the firewall and what Tailscale is told, with a pretend
// tailscale that writes down how it was called. Run by run-plugins.sh.
'use strict';

import { chmod, mkdir, readfile, unlink, writefile } from 'fs';
import { connect } from 'ubus';
import { cursor } from 'uci';

let bad = 0;
function check(ok, what) {
	print(ok ? 'ok' : 'not ok', ' - ', what, '\n');
	bad += ok ? 0 : 1;
}
const BIN = '/usr/sbin/tailscale', INIT = '/etc/init.d/tailscale', RAN = '/tmp/tailscale-ran';
writefile(BIN, `#!/bin/sh
case "$1" in
	status) echo '{"BackendState":"Running"}' ;;
	debug) echo '{"AdvertiseRoutes":["10.9.0.0/16","0.0.0.0/0","::/0","x;reboot"]}' ;;
	*) echo "$@" >>${RAN} ;;
esac
`);
writefile(INIT, '#!/bin/sh\nexit 0\n');
chmod(BIN, 0o755);
chmod(INIT, 0o755);
system('touch /etc/config/firewall');
const bus = connect();
const got = (o) => cursor().get('firewall', 'milkflint_tailscale', o);
const has = (to) => cursor().get('firewall', `milkflint_tailscale_${to}`) == 'forwarding';

let r = bus.call('milkflint.tailscale', 'status', {});
check(r?.reach && !r.reach.chosen && !r.reach.router && !r.reach.lan && !r.reach.exit, 'an upgrade opens nothing by itself');
bus.call('milkflint.tailscale', 'set_enabled', { enabled: true });
check(got('input') == 'ACCEPT' && got('forward') == 'REJECT' && !has('lan') && !has('wan'), 'turning it on the first time opens the router, and not the home or the internet');
r = bus.call('milkflint.tailscale', 'set_reach', { router: false, lan: true, exit: true });
check(!r?.error && got('input') == 'REJECT' && has('lan') && has('wan') && join('', got('device')) == 'tailscale0', 'each switch does its own thing');
let ran = readfile(RAN) ?? '';
check(index(ran, 'set --advertise-exit-node=true --advertise-routes=10.9.0.0/16') >= 0 && index(ran, 'reboot') < 0 && index(ran, '0.0.0.0/0') < 0, 'a route from the terminal stays, and nothing odd is passed on');
bus.call('milkflint.tailscale', 'set_enabled', { enabled: true });
check(got('input') == 'REJECT', 'turning it on again keeps the choice');
bus.call('milkflint.tailscale', 'set_reach', { router: true, lan: false, exit: false });
check(got('input') == 'ACCEPT' && !has('lan') && !has('wan'), 'and off is off again');
for (let odd in [ {}, { router: 1, lan: true, exit: true }, { router: true, lan: 'yes', exit: false } ])
	// rpcd refuses another type itself, without an answer
	check((bus.call('milkflint.tailscale', 'set_reach', odd) ?? { error: true }).error != null && got('input') == 'ACCEPT' && !has('lan'), `not taken: ${sprintf('%J', odd)}`);
for (let f in [ BIN, INIT, RAN ])
	unlink(f);
exit(bad ? 1 : 0);
