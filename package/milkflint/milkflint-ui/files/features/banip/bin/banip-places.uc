// banIP's drops on a map (ui feature "banip"): where an address is, for the monitor that writes the
// drops, and the drops read back for the page's live map. The monitor looks each address up as it
// writes it: about 6 ms for a new one, which is too long for a few hundred in a call of the page.
'use strict';

import { access, open, stat } from 'fs';
import * as geo from '/usr/libexec/milkflint/geo.uc';

// MaxMind's list, when a person set it up under Firewall Log, else the one in the image
const DIRS = [ '/usr/share/GeoIP', '/usr/share/milkflint/geoip' ];
const KEEP = 4000;
const NOWHERE = { cc: '', org: '' };

const DAY = 86400;
// drops in one answer for the live map, and spread over the day for its replay
const NEWEST = 40;
const MOMENTS = 400;

export function new_places(dirs) {
	let known = {}, country = null, network = null, opened = false;
	const self = {
		// { cc: 'NL', org: 'Example B.V.' }, both '' when it is not known
		of: function(ip) {
			if (type(ip) != 'string' || !match(ip, /^[0-9a-fA-F:.]{2,45}$/s))
				return NOWHERE;
			if (known[ip])
				return known[ip];
			if (!opened) {
				opened = true;
				for (let dir in dirs ?? DIRS)
					if (access(`${dir}/GeoLite2-Country.mmdb`, 'r')) {
						country = geo.open_db(`${dir}/GeoLite2-Country.mmdb`);
						network = geo.open_db(`${dir}/GeoLite2-ASN.mmdb`);
						break;
					}
			}
			if (length(known) >= KEEP)
				known = {};
			const cc = country ? geo.lookup(country, ip)?.country?.iso_code : null;
			const who = network ? geo.lookup(network, ip)?.autonomous_system_organization : null;
			return known[ip] = {
				cc: (type(cc) == 'string' && match(cc, /^[A-Za-z]{2}$/s)) ? uc(cc) : '',
				org: (type(who) == 'string') ? substr(who, 0, 60) : ''
			};
		},
		// the lists again, the next time: they are replaced once a month
		renew: function() {
			geo.close_db(country);
			geo.close_db(network);
			country = network = null;
			opened = false;
			known = {};
		}
	};
	return self;
};

// Where the router is, as a country code: where its internet address is, as in Live Traffic. The
// country of the Wi-Fi only when that is not known: people set another one there. `lines` is
// netifd's list of interfaces; those with a default route lead to the internet.
export function home_of(lines, wifi, dirs) {
	const places = new_places(dirs);
	let cc = '';
	for (let i in lines) {
		if (!length(filter(i.route ?? [], (r) => r.mask == 0)))
			continue;
		for (let a in [ ...(i['ipv4-address'] ?? []), ...(i['ipv6-address'] ?? []) ])
			cc = cc || places.of(a.address).cc;
	}
	places.renew();
	for (let set in wifi)
		if (cc == '' && match(set ?? '', /^[A-Z]{2}$/s))
			cc = set;
	return cc;
};

// one line of the monitor, as the map needs it. A flood (pre) has no list.
function hit(line) {
	const x = split(line, '\t');
	if (length(x) < 13)
		return null;
	const out = x[1] == 'out';
	return {
		t: +x[0], dir: x[1], ip: out ? x[8] : x[7], set: (x[4] != '') ? x[4] : x[2],
		proto: x[9], sport: x[10], dport: x[11], cc: x[13] ?? '', org: x[14] ?? ''
	};
}

function read_from(path, at) {
	const f = open(path, 'r');
	if (!f)
		return '';
	const s = f.seek(at) ? (f.read('all') ?? '') : '';
	f.close();
	return s;
}

// What was written since `from`, a place in the file. A file that is smaller now is a new one: the
// rest is in the old one.
export function tail_of(path, old, from) {
	const size = stat(path)?.size ?? 0;
	let text = '';
	if (size < from)
		text = read_from(old, from) + read_from(path, 0);
	else if (size > from)
		text = read_from(path, from);
	// a line that is not written to its end stays for the next time
	const end = rindex(text, '\n') + 1;
	const next = (size < from && !end) ? 0 : ((size < from) ? size : from + length(text)) - (length(text) - end);
	const rows = [];
	const lines = split(substr(text, 0, end), '\n');
	let count = 0;
	for (let i = length(lines) - 1; i >= 0; i--) {
		const h = (length(rows) < NEWEST) ? hit(lines[i]) : null;
		if (h)
			push(rows, h);
		if (lines[i] != '')
			count++;
	}
	return { next: `${next}`, count, rows };
};

function top(counts, n) {
	return slice(sort(map(keys(counts), (k) => ({ key: k, count: counts[k] })), (a, x) => x.count - a.count), 0, n);
}

export function day_of(path, old, now) {
	const size = stat(path)?.size ?? 0;
	const text = read_from(path, 0);
	const end = rindex(text, '\n') + 1;
	const lines = [ ...split(read_from(old, 0), '\n'), ...split(substr(text, 0, end), '\n') ];
	const countries = {}, ports = {}, sets = {}, networks = {}, addresses = {}, kept = [];
	let nowhere = 0;
	// split() and no pattern for each line: there can be 20 000
	for (let line in lines) {
		const x = split(line, '\t', 16);
		if (length(x) < 13 || now - (+x[0]) > DAY)
			continue;
		push(kept, line);
		const cc = x[13] ?? '';
		if (cc == '')
			nowhere++;
		else
			countries[cc] = (countries[cc] ?? 0) + 1;
		const port = (substr(x[9], 0, 4) == 'icmp') ? x[9] : `${x[9]}/${x[11]}`;
		ports[port] = (ports[port] ?? 0) + 1;
		const set = (x[4] != '') ? x[4] : x[2];
		sets[set] = (sets[set] ?? 0) + 1;
		if (x[14])
			networks[x[14]] = (networks[x[14]] ?? 0) + 1;
		const ip = (x[1] == 'out') ? x[8] : x[7];
		addresses[ip] = (addresses[ip] ?? 0) + 1;
	}
	const n = length(kept), moments = [], rows = [];
	const step = (n > MOMENTS) ? n / (MOMENTS + 0.0) : 1;
	for (let i = 0; i < n && length(moments) < MOMENTS; i++) {
		const h = hit(kept[int(i * step)]);
		if (h)
			push(moments, h);
	}
	for (let i = n - 1; i >= 0 && length(rows) < NEWEST; i--) {
		const h = hit(kept[i]);
		if (h)
			push(rows, h);
	}
	return {
		next: `${size - (length(text) - end)}`, listed: n, nowhere, countries, ports: top(ports, 40), sets: top(sets, 40),
		networks: top(networks, 40), addresses: top(addresses, 40),
		first: n ? +split(kept[0], '\t', 2)[0] : null, moments, rows
	};
};
