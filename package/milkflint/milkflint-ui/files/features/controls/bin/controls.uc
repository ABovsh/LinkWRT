// The lights of the router and the switch on its side (the Fan & Lights page). The switch turns one
// thing on and off: the VPN of Send Through a VPN, guest Wi-Fi, all Wi-Fi of its own, or the lights.
'use strict';

import { access, lsdir, readfile, writefile } from 'fs';
import { cursor } from 'uci';

const SEEN = '/tmp/milkflint-switch';
export const ACTIONS = [ 'vpn', 'guest', 'wifi', 'lights' ];

// Lights that the board has by itself, and not those of a Wi-Fi card or a network socket.
export function lights(sys) {
	const dir = `${sys ?? '/sys'}/class/leds`;
	for (let name in lsdir(dir) ?? [])
		if (index(readfile(`${dir}/${name}/device/uevent`) ?? '', 'gpio-leds') >= 0)
			return true;
	return false;
};

// A key in the device tree that is a switch with two sides (EV_SW) and gives BTN_0.
export function has_switch(sys) {
	// GL.iNet's own firmware has its own page and scripts for it
	if (access('/etc/gl-switch.d'))
		return false;
	const tree = `${sys ?? '/sys'}/firmware/devicetree/base`;
	for (let keys in lsdir(tree) ?? [])
		for (let name in (index(keys, 'keys') >= 0 ? lsdir(`${tree}/${keys}`) : null) ?? []) {
			const at = `${tree}/${keys}/${name}`;
			const code = readfile(`${at}/linux,code`) ?? '';
			if (ord(readfile(`${at}/linux,input-type`) ?? '', 3) == 5 && ord(code, 2) == 1 && ord(code, 3) == 0)
				return true;
		}
	return false;
};

// 'pressed', 'released', or null: the kernel tells the side at each start and at each move.
export function side() {
	const s = trim(readfile(SEEN) ?? '');
	return s == 'pressed' || s == 'released' ? s : null;
};

function sections(c, config, wanted) {
	const out = [];
	c.foreach(config, null, (s) => {
		if (wanted(s))
			push(out, s);
	});
	return out;
}

const access_points = (c, wanted) => sections(c, 'wireless', (s) => s['.type'] == 'wifi-iface' && s.mode == 'ap' && wanted(s));
const is_guest = (s) => match(type(s.network) == 'array' ? s.network[0] ?? '' : s.network ?? '', /^guest[0-9]*$/s) != null;

// What can be chosen: a VPN and a guest network have to be there first.
export function choices() {
	const c = cursor();
	return {
		vpn: c.get('network', 'wg_out') == 'interface',
		guest: length(access_points(c, is_guest)) > 0,
		wifi: length(access_points(c, () => true)) > 0,
		lights: lights()
	};
};

function own_vpn(s) {
	return s['.name'] == 'wg_out' || substr(s['.name'], 0, 7) == 'wg_out_';
}

// The same marks as the switch of the page Send Through a VPN.
function vpn(c, on) {
	const done = {};
	if (c.get('network', 'wg_out') != 'interface')
		return done;
	const mark = (config, s, option, value) => {
		if ((s[option] ?? null) == value)
			return;
		if (value == null)
			c.delete(config, s['.name'], option);
		else
			c.set(config, s['.name'], option, value);
		done[config] = true;
	};
	for (let s in sections(c, 'network', (s) => own_vpn(s) && s['.type'] in [ 'interface', 'rule', 'rule6' ]))
		mark('network', s, 'disabled', on ? null : '1');
	for (let s in sections(c, 'firewall', own_vpn))
		mark('firewall', s, 'enabled', on ? null : '0');
	for (let s in sections(c, 'sqm', own_vpn))
		mark('sqm', s, 'enabled', on ? '1' : '0');
	return done;
}

// Only what the switch turned off comes back on, so a network that is off by choice stays off.
// A guest network that nobody's switch turned off is one that it shall turn on.
function wifi(c, on, wanted, all) {
	const was = c.get('milkflint', 'controls', 'off') ?? [];
	const mine = type(was) == 'array' ? was : [ was ];
	const keep = [], done = {};
	const here = access_points(c, wanted);
	const known = length(filter(here, (s) => s['.name'] in mine)) > 0;
	for (let s in here) {
		if (on && s.disabled == '1' && (s['.name'] in mine || (all && !known))) {
			c.delete('wireless', s['.name'], 'disabled');
			done.wireless = true;
		}
		else if (!on && s.disabled != '1') {
			c.set('wireless', s['.name'], 'disabled', '1');
			push(keep, s['.name']);
			done.wireless = true;
		}
		else if (!on && s['.name'] in mine)
			push(keep, s['.name']);
	}
	for (let name in mine)
		if (!length(filter(here, (s) => s['.name'] == name)))
			push(keep, name);
	if (length(keep))
		c.set('milkflint', 'controls', 'off', keep);
	else
		c.delete('milkflint', 'controls', 'off');
	return done;
}

function section(c) {
	if (c.get('milkflint', 'controls') == null)
		c.set('milkflint', 'controls', 'controls');
}

export function set_lights(on) {
	const c = cursor();
	let name = null;
	c.foreach('system', 'system', (s) => { name ??= s['.name']; });
	if (!name)
		return false;
	if ((c.get('system', name, 'leds_off') == '1') == !on)
		return true;
	// OpenWrt's own option: its light service reads it at each start
	if (on)
		c.delete('system', name, 'leds_off');
	else
		c.set('system', name, 'leds_off', '1');
	if (!c.commit('system'))
		return false;
	// on GL.iNet's firmware OpenWrt's own is too old for this
	const service = access('/etc/init.d/milkflint-led') ? 'milkflint-led' : 'led';
	system(`/etc/init.d/${service} ${on ? 'turnon' : 'turnoff'} >/dev/null 2>&1`);
	return true;
};

export function lights_on() {
	let off = false;
	cursor().foreach('system', 'system', (s) => { off = off || s.leds_off == '1'; });
	return !off;
};

// Is the thing on that the switch turns?
export function is_on(action) {
	const c = cursor();
	switch (action) {
	case 'vpn': return c.get('network', 'wg_out') == 'interface' && c.get('network', 'wg_out', 'disabled') != '1';
	case 'guest': return length(access_points(c, (s) => is_guest(s) && s.disabled != '1')) > 0;
	case 'wifi': return length(access_points(c, (s) => s.disabled != '1')) > 0;
	case 'lights': return lights_on();
	}
	return null;
};

export function settings() {
	const c = cursor();
	const action = c.get('milkflint', 'controls', 'switch');
	return { action: action in ACTIONS ? action : null, swap: c.get('milkflint', 'controls', 'swap') == '1' };
};

// Makes it so. Writes only what changes, because the flash wears and a reload interrupts.
export function turn(action, on) {
	if (action == 'lights')
		return set_lights(on);
	const c = cursor();
	section(c);
	const done = action == 'vpn' ? vpn(c, on) :
		action == 'guest' ? wifi(c, on, is_guest, true) :
		action == 'wifi' ? wifi(c, on, () => true, false) : null;
	if (!done)
		return false;
	if (!length(done))
		return true;
	for (let config in [ ...keys(done), 'milkflint' ])
		if (!c.commit(config))
			return false;
	system('/sbin/reload_config >/dev/null 2>&1');
	return true;
};

// What the switch asks for now. null: nothing chosen, or its side is not known.
export function wanted() {
	const s = settings(), now = side();
	return s.action && now ? { action: s.action, on: (now == 'pressed') != s.swap } : null;
};

export function save(action, swap) {
	const c = cursor();
	section(c);
	if (action)
		c.set('milkflint', 'controls', 'switch', action);
	else
		c.delete('milkflint', 'controls', 'switch');
	if (swap)
		c.set('milkflint', 'controls', 'swap', '1');
	else
		c.delete('milkflint', 'controls', 'swap');
	return c.commit('milkflint');
};

export function remember(state) {
	if (state in [ 'pressed', 'released' ])
		writefile(SEEN, `${state}\n`);
};
