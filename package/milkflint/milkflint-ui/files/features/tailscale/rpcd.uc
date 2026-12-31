// Tailscale. The package is in the image; the daemon stays off until this
// page turns it on. Login tells Tailscale not to replace the router's DNS
// and not to accept other nodes' routes. What the tailnet may reach is up to
// the page's switches: this router, the home network (a subnet route), and
// the internet (an exit node). The firewall drops the rest, because
// Tailscale's own interface is in no other zone.
'use strict';

import { access, popen } from 'fs';
import { connect } from 'ubus';
import { cursor } from 'uci';

function sh(cmd) {
	const p = popen(cmd, 'r');
	if (!p)
		return '';
	const v = trim(p.read('all') ?? '');
	p.close();
	return v;
}

function installed() {
	return access('/usr/sbin/tailscale', 'x') == true;
}

function service_enabled() {
	return system('/etc/init.d/tailscale enabled >/dev/null 2>&1') == 0;
}

function running() {
	// Not pidof: the command `tailscale` is the same file, so it finds that too.
	return system('/etc/init.d/tailscale running >/dev/null 2>&1') == 0;
}

function https_url(text) {
	if (type(text) != 'string' || text == '')
		return '';
	const m = match(text, /https:\/\/[^ \t\r\n<>"')\],;]+/);
	if (!m)
		return '';
	const url = m[0];
	return substr(url, 0, 8) == 'https://' ? url : '';
}

function first_ip(ips) {
	if (type(ips) != 'array')
		return '';
	let v6 = '';
	for (let ip in ips) {
		if (type(ip) != 'string' || ip == '')
			continue;
		if (match(ip, /^\d+\.\d+\.\d+\.\d+$/s))
			return ip;
		if (v6 == '')
			v6 = ip;
	}
	return v6;
}

function read_state() {
	const raw = sh('tailscale status --json 2>/dev/null || true');
	let data = null;
	if (raw != '') {
		try {
			data = json(raw);
		}
		catch (e) {
			data = null;
		}
	}
	let state = 'starting';
	let name = '';
	let ip = '';
	let url = '';
	if (type(data) == 'object') {
		const backend = data.BackendState ?? '';
		if (backend == 'Running')
			state = 'connected';
		else if (backend == 'NeedsLogin' || backend == 'NeedsMachineAuth')
			state = 'login';
		else if (backend == 'Stopped')
			state = 'stopped';
		url = https_url(data.AuthURL ?? '');
		const self = data.Self;
		if (type(self) == 'object') {
			const dns = self.DNSName ?? '';
			if (type(dns) == 'string' && dns != '')
				name = replace(dns, /\.$/, '');
			else if (type(self.HostName) == 'string')
				name = self.HostName;
			ip = first_ip(self.TailscaleIPs);
		}
		if (ip == '')
			ip = first_ip(data.TailscaleIPs);
	}
	return { state, name, ip, url };
}

const ZONE = 'milkflint_tailscale';

function reach() {
	const c = cursor();
	return {
		chosen: c.get('firewall', ZONE) == 'zone',
		router: c.get('firewall', ZONE, 'input') == 'ACCEPT',
		lan: c.get('firewall', `${ZONE}_lan`) == 'forwarding',
		exit: c.get('firewall', `${ZONE}_wan`) == 'forwarding'
	};
}

// "192.168.1.0/24", or null
function home_network() {
	const bus = connect();
	const a = bus?.call('network.interface.lan', 'status')?.['ipv4-address']?.[0];
	bus?.disconnect();
	const ip = iptoarr(a?.address ?? '');
	if (length(ip) != 4 || type(a.mask) != 'int' || a.mask < 8 || a.mask > 30)
		return null;
	for (let i = 0; i < 4; i++) {
		const bits = max(0, min(8, a.mask - i * 8));
		ip[i] &= (0xff << (8 - bits)) & 0xff;
	}
	return `${arrtoip(ip)}/${a.mask}`;
}

// Routes that a person set in the terminal stay.
function offers(r) {
	const home = home_network();
	let routes = [];
	try {
		routes = json(sh('/usr/libexec/milkflint/limit 5 tailscale debug prefs 2>/dev/null')).AdvertiseRoutes ?? [];
	}
	catch (e) {}
	routes = filter(routes, (x) => match(x, /^[0-9a-fA-F.:]+\/[0-9]+$/s) && !(x in [ '0.0.0.0/0', '::/0', home ]));
	if (r.lan && home)
		push(routes, home);
	return `--advertise-exit-node=${r.exit ? 'true' : 'false'} --advertise-routes=${join(',', routes)}`;
}

function save_reach(r) {
	const c = cursor();
	c.set('firewall', ZONE, 'zone');
	c.set('firewall', ZONE, 'name', 'tailscale');
	c.set('firewall', ZONE, 'device', [ 'tailscale0' ]);
	c.set('firewall', ZONE, 'input', r.router ? 'ACCEPT' : 'REJECT');
	c.set('firewall', ZONE, 'output', 'ACCEPT');
	c.set('firewall', ZONE, 'forward', 'REJECT');
	c.set('firewall', ZONE, 'mtu_fix', '1');
	for (let to, on in { lan: r.lan, wan: r.exit }) {
		if (on) {
			c.set('firewall', `${ZONE}_${to}`, 'forwarding');
			c.set('firewall', `${ZONE}_${to}`, 'src', 'tailscale');
			c.set('firewall', `${ZONE}_${to}`, 'dest', to);
		}
		else if (c.get('firewall', `${ZONE}_${to}`))
			c.delete('firewall', `${ZONE}_${to}`);
	}
	c.commit('firewall');
	system('/etc/init.d/firewall reload >/dev/null 2>&1');
}

function status() {
	const on = installed() && service_enabled();
	let state = 'off';
	let name = '';
	let ip = '';
	let url = '';
	if (on && running()) {
		const live = read_state();
		state = live.state;
		name = live.name;
		ip = live.ip;
		url = live.url;
	} else if (on) {
		state = 'stopped';
	}
	return {
		installed: installed(),
		enabled: on,
		running: on && running(),
		state,
		name,
		ip,
		url,
		reach: reach(),
		network: home_network(),
	};
}

function ensure_started() {
	system('/etc/init.d/tailscale enable >/dev/null 2>&1');
	if (!running()) {
		system('/etc/init.d/tailscale start >/dev/null 2>&1');
		sh('i=0; while [ "$i" -lt 8 ]; do /etc/init.d/tailscale running && [ -S /var/run/tailscale/tailscaled.sock ] && exit 0; i=$((i+1)); sleep 1; done; exit 0');
	}
}

function set_enabled(on) {
	if (!installed())
		return status();
	if (on) {
		// the first time: a person who joins this router wants to reach it
		if (!reach().chosen)
			save_reach({ router: true, lan: false, exit: false });
		ensure_started();
	} else {
		if (running())
			system('/usr/libexec/milkflint/limit 8 tailscale down >/dev/null 2>&1 || true');
		system('/etc/init.d/tailscale stop >/dev/null 2>&1');
		system('/etc/init.d/tailscale disable >/dev/null 2>&1');
	}
	return status();
}

function login() {
	if (!installed())
		return status();
	ensure_started();
	let out = status();
	if (out.state == 'connected')
		return out;
	// Safe on a router: do not take Tailscale's DNS or other nodes' routes,
	// and offer only what the page's switches say. Runs only to join.
	const text = sh(`tailscale up --accept-dns=false --accept-routes=false --ssh=false ${offers(reach())} --timeout=8s 2>&1 || true`);
	out = status();
	if (out.url == '')
		out.url = https_url(text);
	return out;
}

function set_reach(want) {
	if (!installed())
		return status();
	save_reach(want);
	if (running() && read_state().state == 'connected') {
		const text = sh(`/usr/libexec/milkflint/limit 8 tailscale set ${offers(want)} 2>&1 || echo failed`);
		if (match(text, /failed$/s))
			return { ...status(), error: 'Tailscale did not take it. Try again in a moment.' };
	}
	return status();
}

function logout() {
	if (running())
		system('/usr/libexec/milkflint/limit 8 tailscale logout >/dev/null 2>&1 || true');
	return status();
}

return {
	'milkflint.tailscale': {
		status: {
			call: function() {
				return status();
			},
		},
		set_enabled: {
			args: { enabled: false },
			call: function(req) {
				if (type(req.args?.enabled) != 'bool')
					return { ...status(), error: 'enabled must be a boolean' };
				return set_enabled(req.args.enabled);
			},
		},
		set_reach: {
			args: { router: false, lan: false, exit: false },
			call: function(req) {
				const a = req.args ?? {};
				if (type(a.router) != 'bool' || type(a.lan) != 'bool' || type(a.exit) != 'bool')
					return { ...status(), error: 'router, lan and exit must be booleans' };
				return set_reach({ router: a.router, lan: a.lan, exit: a.exit });
			},
		},
		login: {
			call: function() {
				return login();
			},
		},
		logout: {
			call: function() {
				return logout();
			},
		},
	},
};
