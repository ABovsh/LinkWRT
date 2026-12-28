// mwan3 2.8, for iptables, has two faults. Its status script stops at a policy without a line that
// works, so there is no status at all. And an event of the line "wan" also stops the monitors of
// "wan6" and "wanb": nobody would see those break. OpenWrt 25.12 has a newer one, without them.
'use strict';

import { access, basename, glob, popen, readfile, writefile } from 'fs';
import { cursor } from 'uci';
import { connect } from 'ubus';

const LIB = '/lib/mwan3/mwan3.sh';
const TRACK = '/var/run/mwan3track';
const NAME = /^[A-Za-z0-9_]+$/s;

/** The script with the monitors of only that line stopped, or null when there is nothing to change. */
export function mended(text) {
	if (type(text) != 'string')
		return null;
	const now = replace(text, 'pgrep -f "mwan3track $1")', 'pgrep -f "mwan3track $1 ")');
	return now != text ? now : null;
};

export function mend() {
	const now = access(LIB) ? mended(readfile(LIB)) : null;
	return now ? writefile(LIB, now) == length(now) : false;
};

/** { balanced: [ { interface: "wan", percent: 60 }, … ] } from the rules of iptables. */
export function policies(rules) {
	const out = {};
	for (let line in split(rules ?? '', '\n')) {
		const chain = match(line, /^-[NA] mwan3_policy_([A-Za-z0-9_]+)( |$)/);
		if (!chain)
			continue;
		out[chain[1]] ??= [];
		// "wan 3 5": the line, its weight, and the sum of all weights when the rule was made. The
		// first rule has the full sum
		const m = match(line, /--comment "([A-Za-z0-9_]+) ([0-9]+) ([0-9]+)"/);
		if (m)
			push(out[chain[1]], { interface: m[1], weight: +m[2] });
	}
	for (let name, list in out) {
		let sum = 0;
		for (let p in list)
			sum += p.weight;
		out[name] = map(list, (p) => ({ interface: p.interface, percent: sum ? int(p.weight * 100 / sum) : 0 }));
	}
	return out;
};

function output(command) {
	const p = popen(command);
	const text = p?.read('all') ?? '';
	p?.close();
	return text;
}

/** Whether a monitor runs, from the command lines of all processes. */
export function monitored(commands, name) {
	return length(filter(commands, (c) => index(c, `mwan3track ${name} `) >= 0)) > 0;
};

const commands = () => split(output('ps ww 2>/dev/null'), '\n');

export function running() {
	return length(filter(commands(), (c) => index(c, 'mwan3rtmon') >= 0 || index(c, 'mwan3track ') >= 0)) > 0;
};

/** The same answer as "ubus call mwan3 status" of a newer one. */
export function status() {
	const interfaces = {}, all = commands(), bus = connect(), uci = cursor();
	const now = +split(readfile('/proc/uptime') ?? '0', '.')[0];
	uci.load('mwan3');
	uci.foreach('mwan3', 'interface', (s) => {
		const name = s['.name'];
		if (!match(name, NAME))
			return;
		const file = (f) => trim(readfile(`${TRACK}/${name}/${f}`) ?? '');
		const since = (f) => +file(f) ? now - +file(f) : 0;
		const net = bus?.call(`network.interface.${name}`, 'status', {});
		const enabled = s.enabled == '1', on = monitored(all, name);
		interfaces[name] = {
			age: since('TIME'), online: since('ONLINE'), offline: since('OFFLINE'), uptime: net?.uptime ?? 0,
			score: +file('SCORE') || 0, lost: +file('LOST') || 0, turn: +file('TURN') || 0,
			// without its monitor the last word in the file is old
			status: !enabled ? 'disabled' : on && length(file('STATUS')) ? file('STATUS') : net?.up ? 'online' : 'offline',
			enabled, running: on, tracking: on ? 'active' : enabled && net?.up ? 'down' : 'disabled', up: net?.up == true,
			track_ip: map(glob(`${TRACK}/${name}/TRACK_[0-9a-f]*`), (path) => ({ ip: substr(basename(path), 6), status: trim(readfile(path) ?? '') }))
		};
	});
	return {
		interfaces,
		policies: {
			ipv4: policies(output('iptables -t mangle -w -S 2>/dev/null')),
			ipv6: policies(output('ip6tables -t mangle -w -S 2>/dev/null'))
		}
	};
};
