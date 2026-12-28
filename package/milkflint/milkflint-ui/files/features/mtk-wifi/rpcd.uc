// rpcd plugin for the "mtk-wifi" feature: the settings of MediaTek's own Wi-Fi driver that have no
// place in /etc/config/wireless. The driver reads them from one file for each band, at a start of the
// router only. GL.iNet's firmware for the Flint 2 has this driver; OpenWrt's own images do not.
'use strict';

import { chmod, lsdir, mkdir, readfile, rename, stat, unlink, writefile } from 'fs';

const FOLDER = '/etc/wireless/mediatek/';
// what the driver runs with: each band as it was before the first change since the start
const RUNNING = '/tmp/milkflint/mtk-wifi.json';

// Only these can be set. A setting can be more than one line of the file, and all get the same value.
const SETTINGS = {
	ofdma: { keys: [ 'MuOfdmaDlEnable', 'MuOfdmaUlEnable' ], min: 0, max: 1 },
	mu_mimo: { keys: [ 'MuMimoDlEnable', 'MuMimoUlEnable' ], min: 0, max: 1 },
	beamforming: { keys: [ 'ETxBfEnCond' ], min: 0, max: 1 },
	twt: { keys: [ 'TWTSupport' ], min: 0, max: 1 },
	spatial_reuse: { keys: [ 'SREnable' ], min: 0, max: 1 },
	dtim: { keys: [ 'DtimPeriod' ], min: 1, max: 5 },
	beacon: { keys: [ 'BeaconPeriod' ], min: 50, max: 500 },
	rts: { keys: [ 'RTSThreshold' ], min: 256, max: 2347 }
};

// The file of each band, 2.4 GHz first, as the driver finds them.
function profiles() {
	const l1 = readfile('/etc/wireless/l1profile.dat') ?? '';
	const line = match(l1, /INDEX0_profile_path=([^\n]*)/);
	const out = [];
	for (let path in split(line?.[1] ?? '', ';')) {
		path = trim(path);
		const name = substr(path, length(FOLDER));
		if (substr(path, 0, length(FOLDER)) == FOLDER && match(name, /^[A-Za-z0-9._-]+$/s) && stat(path)?.type == 'file')
			push(out, path);
	}
	return length(out) <= 2 ? out : [];
}

function parse(text) {
	const have = {};
	for (let line in split(text ?? '', '\n')) {
		const m = match(trim(line), /^([A-Za-z0-9_]+)=([0-9]+)$/s);
		if (m)
			have[m[1]] = +m[2];
	}
	const values = {};
	for (let id, s in SETTINGS) {
		const all = map(s.keys, (k) => have[k]);
		// a driver without one of the lines does not have the setting
		if (index(all, null) < 0)
			values[id] = min(...all);
	}
	return values;
}

function status() {
	let running = {};
	try { running = json(readfile(RUNNING) ?? '{}') ?? {}; } catch (e) { }
	const files = profiles();
	const bands = [];
	for (let i = 0; i < length(files); i++) {
		const values = parse(readfile(files[i]));
		push(bands, {
			band: i ? '5g' : '2g',
			values,
			running: running[files[i]] ?? values,
			standard: parse(readfile('/rom' + files[i]))
		});
	}
	return { bands, names: sort(filter(lsdir('/sys/class/net') ?? [], (n) => match(n, /^rax?[0-9]+$/s))) };
}

function set(band, wanted) {
	const files = profiles();
	const path = band == '2g' ? files[0] : band == '5g' ? files[1] : null;
	if (!path || type(wanted) != 'object' || !length(wanted))
		return { error: 'input' };
	const text = readfile(path);
	const now = parse(text);
	const lines = {};
	for (let id, value in wanted) {
		const s = SETTINGS[id];
		if (!s || now[id] == null || type(value) != 'int' || value < s.min || value > s.max)
			return { error: 'input' };
		for (let key in s.keys)
			lines[key] = value;
	}
	let running = {};
	try { running = json(readfile(RUNNING) ?? '{}') ?? {}; } catch (e) { }
	if (!running[path]) {
		running[path] = now;
		mkdir('/tmp/milkflint', 0o755);
		if (!writefile(RUNNING, sprintf('%J', running)))
			return { error: 'write' };
	}
	const out = map(split(text, '\n'), function(line) {
		const m = match(line, /^([A-Za-z0-9_]+)=/);
		return m && lines[m[1]] != null ? `${m[1]}=${lines[m[1]]}` : line;
	});
	// a whole new file, then its name: a power cut leaves the old one or the new one
	const fresh = path + '.new';
	const mode = stat(path).mode;
	const whole = join('\n', out);
	if (writefile(fresh, whole) != length(whole) || !chmod(fresh, mode) || !rename(fresh, path)) {
		unlink(fresh);
		return { error: 'write' };
	}
	return status();
}

return {
	'milkflint.mtk-wifi': {
		status: {
			call: () => status()
		},
		set: {
			args: { band: 'band', values: {} },
			call: (req) => set(req.args.band, req.args.values)
		}
	}
};
