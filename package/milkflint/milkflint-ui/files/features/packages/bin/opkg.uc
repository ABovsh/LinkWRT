// Software & Packages on a router with opkg, the package manager before OpenWrt 25.12: GL.iNet's own
// firmware has it. Everything here only reads.
'use strict';

import { access, popen, readfile } from 'fs';

export const OPKG = access('/usr/bin/apk') != true && access('/bin/opkg', 'x') == true;
const STATUS = '/usr/lib/opkg/status';
const INFO = '/usr/lib/opkg/info';

// The paragraphs of a list of opkg: a name, a version and so on each, with the first line of a value.
export function paragraphs(text) {
	const out = [];
	let cur = {};
	for (let line in split(text ?? '', '\n')) {
		if (line == '') {
			if (cur.Package)
				push(out, cur);
			cur = {};
			continue;
		}
		const m = match(line, /^([A-Za-z-]+): ?(.*)$/s);
		if (m)
			cur[m[1]] = m[2];
	}
	if (cur.Package)
		push(out, cur);
	return out;
};

const there = (p) => match(p.Status ?? '', / installed$/s) != null;

/** The packages of the firmware itself: opkg cannot take them away, it only hides them. */
export function of_firmware(text) {
	const out = {};
	for (let p in paragraphs(text ?? readfile(`/rom${STATUS}`)))
		out[p.Package] = true;
	return out;
};

export function installed(text, about) {
	const out = [];
	for (let p in paragraphs(text ?? readfile(STATUS))) {
		if (!there(p) || !p.Version)
			continue;
		const more = about ? about(p.Package) : (paragraphs(readfile(`${INFO}/${p.Package}.control`))[0] ?? {});
		push(out, { name: p.Package, version: p.Version, description: more.Description ?? '', size: more['Installed-Size'] ?? '' });
	}
	return out;
};

/** A line of `opkg find`: "name - version - description", or without a description. */
export function found(line) {
	const m = match(trim(line), /^([A-Za-z0-9][A-Za-z0-9._+-]*) - ([0-9A-Za-z][^ ]*)( - (.*))?$/s);
	return m ? { name: m[1], version: m[2], description: m[4] ?? '' } : null;
};

/** Name and version in a package file (.ipk), or null. */
export function read_file(path) {
	const p = popen(`tar -xzOf '${path}' ./control.tar.gz 2>/dev/null | tar -xzO ./control 2>/dev/null | head -c 20000`, 'r');
	const c = paragraphs(p?.read('all') ?? '')[0];
	p?.close();
	return c?.Version ? { name: c.Package, version: c.Version } : null;
};
