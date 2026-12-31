// rpcd plugin for the "dns" feature: whether the encrypted-DNS proxy
// (AdGuard's dnsproxy) is installed and running, and a DNS program set up
// outside LinkWRT that devices' lookups reach (bin/dns-path.uc). And for the
// Local DNS page: the answer that a device gets for a name, and AdGuard Home
// forgetting its old answers after a save.
'use strict';

import { access } from 'fs';
import { connect } from 'ubus';
import { query } from 'resolv';
import * as agh from '/usr/libexec/milkflint/adguardhome.uc';
import * as dnspath from '/usr/libexec/milkflint/dns-path.uc';

const NAME = /^[A-Za-z0-9_]([A-Za-z0-9_-]{0,62})(\.[A-Za-z0-9_]([A-Za-z0-9_-]{0,62}))*$/s;

// { status, v4, v6 } from the server at `at`, or null when it does not answer
function ask(name, at) {
	const r = query([ name ], { type: [ 'A', 'AAAA' ], nameserver: [ at ], timeout: 2000, retries: 1 })?.[name];
	if (!r || r.rcode == 'TIMEOUT')
		return null;
	return { found: r.rcode == null || r.rcode == 'NOERROR', v4: r.A ?? [], v6: r.AAAA ?? [] };
}

return {
	'milkflint.dns': {
		// what a device gets for a name, and what the router's own DNS says (AdGuard Home can block it)
		lookup: {
			args: { name: '' },
			call: function(req) {
				const name = req.args?.name;
				if (type(name) != 'string' || length(name) > 253 || !match(name, NAME))
					return { ok: false, error: 'name' };
				const adguard = agh.installed() && agh.dns_alive(1000) === true;
				const own = ask(name, '127.0.0.1');
				const device = adguard ? ask(name, `127.0.0.1#${agh.DNS_PORT}`) : own;
				let rule = null;
				if (adguard) {
					const r = agh.api('GET', `/control/filtering/check_host?name=${name}`, null, 2);
					if (type(r) == 'object' && match(r.reason ?? '', /^Filtered/s))
						rule = r.rules?.[0]?.text ?? r.service_name ?? r.reason;
				}
				return { ok: true, name, adguard, own, device, rule };
			}
		},
		// after a save: dnsmasq starts again and forgets, AdGuard Home does not
		forget: {
			call: function() {
				if (!agh.installed() || agh.dns_alive(1000) !== true)
					return { ok: true, cleared: false };
				return { ok: true, cleared: agh.api('POST', '/control/cache_clear', null, 3) != null };
			}
		},
		status: {
			call: function() {
				const installed = access('/etc/init.d/dnsproxy', 'x') == true;
				let running = false;
				if (installed) {
					const bus = connect();
					const svc = bus?.call('service', 'list', { name: 'dnsproxy' });
					bus?.disconnect();
					for (let name, inst in svc?.dnsproxy?.instances ?? {})
						if (inst.running)
							running = true;
				}
				// { how: 'front' | 'forward', program, addr, port, file }, or none
				const outside = dnspath.lookups().outside;
				return outside ? { installed, running, outside } : { installed, running };
			}
		}
	}
};
