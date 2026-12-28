// For a router with the firewall of older OpenWrt (fw3, iptables), as in GL.iNet's own firmware. Its
// kernel has nftables too, so our filter tables work there as they are. What it has not is NAT in
// nftables: the redirects of our DNS pages are chains of iptables there. fw3 throws away every chain
// that is not its own when it starts, so each chain is kept as a file and put back by an include of
// the firewall (old-firewall restore). With fw4 nothing here is used.
'use strict';

import { access, lsdir, mkdir, popen, readfile, unlink, writefile } from 'fs';
import { cursor } from 'uci';

export const OLD = access('/sbin/fw3', 'x') == true && access('/sbin/fw4', 'x') != true;
export const DIR = '/var/run/milkflint/old-firewall';

// The order in which chains at the same place see a packet, first to last.
const ORDER = [ 'MF_LOGIN', 'MF_ADGUARD', 'MF_VPN_DNS', 'MF_LOG' ];
const NAME = /^MF_[A-Z_]{1,20}$/s;
const TABLES = { nat: [ 'PREROUTING' ], filter: [ 'INPUT' ], mangle: [ 'PREROUTING', 'OUTPUT' ] };
// where fw3 turns away what no rule let in
const LAST = /^(reject|zone_[A-Za-z0-9_]{1,11}_src_DROP)$/s;
const FILE = /^(nat|filter|mangle)-(PREROUTING|INPUT|OUTPUT|reject|zone_[A-Za-z0-9_]{1,11}_src_DROP)-(MF_[A-Z_]{1,20})\.([46])$/s;

const tool = (v) => v == '6' ? 'ip6tables' : 'iptables';

function chains(table, hook, v) {
	const out = [];
	for (let f in lsdir(DIR) ?? []) {
		const m = match(f, FILE);
		if (m && m[1] == table && m[2] == hook && m[4] == v)
			push(out, m[3]);
	}
	return sort(out, (a, b) => index(ORDER, a) - index(ORDER, b));
}

// The chain itself, all of it or none, and then the way to it, in front of the firewall's own.
function load(table, hook, name, v) {
	const file = `${DIR}/${table}-${hook}-${name}.${v}`;
	if (system(`${tool(v)}-restore -w 5 --noflush <${file} 2>/dev/null`) != 0)
		return false;
	const t = `${tool(v)} -w 5 -t ${table}`;
	const wanted = chains(table, hook, v);
	const p = popen(`${t} -S ${hook} 2>/dev/null`);
	const have = map(filter(split(p?.read('all') ?? '', '\n'), (l) => match(l, / -j MF_[A-Z_]+$/s)), (l) => replace(l, /^.* -j /, ''));
	p?.close();
	if (join(' ', have) == join(' ', wanted))
		return true;
	for (let i = length(wanted) - 1; i >= 0; i--)
		system(`while ${t} -D ${hook} -j ${wanted[i]} 2>/dev/null; do :; done; ${t} -I ${hook} 1 -j ${wanted[i]} 2>/dev/null`);
	return true;
}

// Our include in the firewall's settings, the first time that somebody turns on what needs it.
function include() {
	const c = cursor();
	if (c.get('firewall', 'milkflint_chains') == 'include')
		return;
	c.set('firewall', 'milkflint_chains', 'include');
	c.set('firewall', 'milkflint_chains', 'type', 'script');
	c.set('firewall', 'milkflint_chains', 'path', '/usr/libexec/milkflint/old-firewall-include');
	c.set('firewall', 'milkflint_chains', 'reload', '1');
	c.commit('firewall');
}

/** One chain, for IPv4 and IPv6: `rules` is { '4': [ … ], '6': [ … ] }, each as iptables takes it after the chain's name. */
export function put(table, hook, name, rules) {
	if (!match(name, NAME) || !(hook in (TABLES[table] ?? []) || (table == 'filter' && match(hook, LAST))))
		return false;
	mkdir('/var/run/milkflint', 0o755);
	mkdir(DIR, 0o700);
	include();
	let ok = true;
	for (let v in [ '4', '6' ]) {
		const text = `*${table}\n:${name} - [0:0]\n` + join('', map(rules[v] ?? [], (r) => `-A ${name} ${r}\n`)) + 'COMMIT\n';
		const file = `${DIR}/${table}-${hook}-${name}.${v}`;
		if (index(join('', rules[v] ?? []), '\n') >= 0 || writefile(file, text) != length(text) || !load(table, hook, name, v))
			ok = false;
	}
	return ok;
};

/** Every chain with this name, gone. */
export function clear(name) {
	if (!match(name, NAME))
		return;
	for (let f in lsdir(DIR) ?? []) {
		const m = match(f, FILE);
		if (m?.[3] != name)
			continue;
		unlink(`${DIR}/${f}`);
		const t = `${tool(m[4])} -w 5 -t ${m[1]}`;
		system(`while ${t} -D ${m[2]} -j ${name} 2>/dev/null; do :; done; ${t} -F ${name} 2>/dev/null; ${t} -X ${name} 2>/dev/null`);
	}
};

/** After the firewall started: all of them back. */
export function restore() {
	for (let f in sort(lsdir(DIR) ?? [])) {
		const m = match(f, FILE);
		if (m)
			load(m[1], m[2], m[3], m[4]);
	}
};

/** Lookups (port 53) that come in at these devices, sent to a port of this router. `local`: only the ones to the router itself. */
export function lookups(devices, port, local, before) {
	const out = [];
	for (let d in devices)
		if (match(d, /^[A-Za-z0-9_.-]{1,15}$/s))
			for (let proto in [ 'udp', 'tcp' ])
				push(out, `-i ${d} ${before ? `${before} ` : ''}-p ${proto} -m ${proto} --dport 53 ${local ? '-m addrtype --dst-type LOCAL ' : ''}-j REDIRECT --to-ports ${port}`);
	return out;
};

/** What the redirect above changed is let in, from every zone, as the lookup to port 53 that it was. */
export function let_in(port) {
	return map([ 'udp', 'tcp' ], (proto) => `-p ${proto} -m ${proto} --dport ${port} -m conntrack --ctstate DNAT --ctorigdstport 53 -j ACCEPT`);
};

// MediaTek's own driver has an acceleration of its own (mtkhnat), with its own setting. What it
// carries, neither Smart Queue nor a speed limit sees.
const HNAT = '/sys/kernel/debug/hnat/hook_toggle';
export const OWN_HARDWARE = access(HNAT) == true && access('/etc/config/mtkhnat') == true;

/** Whether the hardware carries connections: '1' or '0', as the firewall's flow_offloading_hw. */
export function hardware() {
	const c = cursor();
	return (OWN_HARDWARE ? c.get('mtkhnat', 'global', 'enable') : c.get('firewall', '@defaults[0]', 'flow_offloading_hw')) == '1' ? '1' : '0';
};

/** MediaTek's: from now on, and after a restart. */
export function set_hardware(on) {
	const c = cursor();
	c.set('mtkhnat', 'global', 'enable', on ? '1' : '0');
	const saved = c.commit('mtkhnat');
	return writefile(HNAT, on ? '1' : '0') != null && saved != false;
};
