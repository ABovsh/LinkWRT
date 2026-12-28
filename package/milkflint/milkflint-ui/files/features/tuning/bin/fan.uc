// The fan of the router (the Performance Tuning page). The kernel runs the fan by the
// temperature of the CPU, in three speeds. Here only the temperatures at which it goes to
// each speed change, and only to lower ones. The kernel stays in charge: with this script gone,
// the fan still turns, and the router still switches off when it is much too hot.
'use strict';

import { access, basename, lsdir, readfile, realpath, writefile } from 'fs';

// The board's own, in °C: low, medium, high. The kernel has them at each start, and they are kept
// here before the first change.
const OWN = '/tmp/milkflint-fan-own';
// Lower would keep the fan on for good, and higher than the board's own is never allowed.
const LOWEST = 45;
const APART = 5;

function text(path) {
	return trim(readfile(path) ?? '');
}

function number(path) {
	const v = text(path);
	return match(v, /^-?[0-9]+$/s) ? +v : null;
}

// The temperatures that belong to the fan. The kernel lists which cooling device each is for: some
// boards have one more for a fan that stands still, or for a slower CPU.
function pick(fan, zone, trips) {
	const speeds = {};
	for (let f in lsdir(zone) ?? []) {
		const m = match(f, /^cdev([0-9]+)_trip_point$/s);
		if (m && basename(realpath(`${zone}/cdev${m[1]}`) ?? '') == basename(fan))
			speeds[text(`${zone}/${f}`)] = true;
	}
	const mine = sort(filter(trips, (t) => speeds[t.number]), (a, b) => a.temp - b.temp);
	if (length(mine) < 3 || length(mine) > 4)
		return null;
	return { fan, zone, trips: slice(mine, -3) };
}

// The fan and the files of its temperatures. null: this router has no fan that we know.
export function find(sys) {
	// LinkUI: another router's fan has its own temperatures
	if (access('/usr/share/milkflint/addon'))
		return null;
	const base = `${sys ?? '/sys'}/class/thermal`;
	let fan = null, zone = null;
	for (let name in lsdir(base) ?? []) {
		if (match(name, /^cooling_device[0-9]+$/s) && text(`${base}/${name}/type`) == 'pwm-fan')
			fan = `${base}/${name}`;
		if (match(name, /^thermal_zone[0-9]+$/s) && text(`${base}/${name}/type`) == 'cpu-thermal')
			zone = `${base}/${name}`;
	}
	if (!fan || !zone)
		return null;
	const trips = [];
	for (let f in lsdir(zone) ?? []) {
		const m = match(f, /^trip_point_([0-9]+)_type$/s);
		if (!m || text(`${zone}/${f}`) != 'active')
			continue;
		const path = `${zone}/trip_point_${m[1]}_temp`;
		push(trips, { number: m[1], path, temp: number(path) ?? 0 });
	}
	return pick(fan, zone, trips);
};

// The board's own temperatures, or null.
export function own(sys) {
	const f = find(sys);
	if (!f)
		return null;
	const kept = `${sys ?? ''}${OWN}`;
	if (!access(kept))
		writefile(kept, join(' ', map(f.trips, (t) => int(t.temp / 1000))));
	const t = map(split(text(kept), ' '), (v) => +v);
	return length(t) == 3 ? t : null;
};

// Three temperatures that go up, as numbers, or null.
export function parse(own, low, medium, high) {
	const out = [];
	if (!own)
		return null;
	for (let i, v in [ low, medium, high ]) {
		if (!match(`${v ?? ''}`, /^[0-9]{2,3}$/s))
			return null;
		const n = +v;
		if (n < (i ? out[i - 1] + APART : min(LOWEST, own[0])) || n > own[i])
			return null;
		push(out, n);
	}
	return out;
};

// Gives the kernel the temperatures. False: it did not take them, and it has the board's own.
export function set(temps, sys) {
	const f = find(sys), board = own(sys);
	if (!f || !board)
		return false;
	const write = (list) => {
		let ok = true;
		for (let i, t in f.trips) {
			writefile(t.path, `${list[i] * 1000}\n`);
			ok = ok && number(t.path) == list[i] * 1000;
		}
		return ok;
	};
	if (write(temps))
		return true;
	write(board);
	return false;
};

export function status(sys) {
	const f = find(sys);
	if (!f)
		return null;
	let rpm = null;
	const hwmon = `${sys ?? '/sys'}/class/hwmon`;
	for (let hw in lsdir(hwmon) ?? [])
		if (text(`${hwmon}/${hw}/name`) == 'pwmfan')
			rpm = number(`${hwmon}/${hw}/fan1_input`);
	return {
		own: own(sys),
		temps: map(f.trips, (t) => int(t.temp / 1000)),
		level: number(`${f.fan}/cur_state`),
		rpm,
	};
};
