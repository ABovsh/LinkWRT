// What MediaTek's own Wi-Fi driver heard, from the table that `iwpriv ra0 get_site_survey` prints.
// Names can hold spaces and any byte, so the columns count, and not the words.
'use strict';

const CIPHERS = { AES: [ 'ccmp' ], TKIP: [ 'tkip' ], TKIPAES: [ 'tkip', 'ccmp' ], CCMP256: [ 'ccmp256' ], GCMP128: [ 'gcmp' ], GCMP256: [ 'gcmp256' ] };

function mhz_of(ch) {
	return ch == 14 ? 2484 : ch < 14 ? 2407 + 5 * ch : 5000 + 5 * ch;
}

// valid UTF-8 only, without control characters: the answer has to be JSON
function text(s) {
	let out = '';
	const n = length(s);
	for (let i = 0; i < n; ) {
		const b = ord(s, i);
		const len = b < 0x80 ? 1 : (b & 0xe0) == 0xc0 ? 2 : (b & 0xf0) == 0xe0 ? 3 : (b & 0xf8) == 0xf0 ? 4 : 0;
		let good = len > 0 && i + len <= n && (len != 2 || b >= 0xc2);
		for (let k = 1; good && k < len; k++)
			good = (ord(s, i + k) & 0xc0) == 0x80;
		if (!good) {
			out += '\ufffd';
			i++;
			continue;
		}
		if (len > 1 || (b >= 0x20 && b != 0x7f))
			out += substr(s, i, len);
		i += len;
	}
	return out;
}

function security(word) {
	const parts = split(word, '/');
	const how = parts[0] ?? '', ciphers = CIPHERS[parts[1] ?? ''] ?? [];
	const out = { privacy: parts[1] != 'NONE', wpa: null, rsn: null };
	const akm = [];
	const ft = index(how, 'FT-') >= 0 ? 'ft-' : '';
	const sae = index(how, 'WPA3PSK') >= 0, psk = index(how, 'WPA2PSK') >= 0;
	if (psk)
		push(akm, ft + 'psk');
	if (sae)
		push(akm, ft + 'sae');
	if (index(how, 'OWE') >= 0)
		push(akm, 'owe');
	// WPA2 and WPA3 without PSK ask a server for the password
	if (match(how, /WPA[23]($|[^P])/s))
		push(akm, ft + 'eap');
	if (length(akm))
		out.rsn = { ciphers, akm, mfp: sae && !psk ? 'required' : sae ? 'capable' : null };
	if (index(how, 'WPAPSK') >= 0)
		out.wpa = { ciphers, akm: [ 'psk' ] };
	else if (match(how, /WPA($|[^P23])/s))
		out.wpa = { ciphers, akm: [ 'eap' ] };
	return out;
}

export function survey(table, radio, own) {
	const lines = split(table ?? '', '\n');
	const out = [];
	let head = null;
	for (let line in lines) {
		if (substr(line, 0, 2) == 'No' && index(line, 'BSSID') > 0) {
			head = { ch: index(line, 'Ch'), ssid: index(line, 'SSID'), bssid: index(line, 'BSSID'), security: index(line, 'Security'),
				rssi: index(line, 'Rssi'), signal: index(line, 'Siganl'), side: index(line, 'ExtCH'), size: index(line, 'SSID_Len') };
			continue;
		}
		if (!head || head.ssid < 0 || head.security < 0 || head.rssi < 0 || head.signal < 0 || !match(line, /^[0-9]/s))
			continue;
		const bssid = lc(substr(line, head.bssid, 17));
		const channel = +trim(substr(line, head.ch, head.ssid - head.ch));
		const signal = +trim(substr(line, head.rssi, head.signal - head.rssi));
		if (!match(bssid, /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/s) || type(channel) != 'int' || channel < 1 || channel > 196 || index(own ?? [], bssid) >= 0)
			continue;
		// the length is in the table too, so a space at the end of a name is not lost
		const said = head.size > 0 ? match(substr(line, head.size, 8), /^ *([0-9]+)/s) : null;
		const field = substr(line, head.ssid, head.bssid - head.ssid);
		const name = text(said ? substr(field, 0, +said[1]) : rtrim(field));
		const side = head.side > 0 ? substr(line, head.side, 5) : '';
		const modes = substr(line, head.signal, (head.side > 0 ? head.side : head.signal + 20) - head.signal);
		const mhz = mhz_of(channel);
		push(out, {
			bssid,
			ssid: name == '' ? null : name,
			mhz,
			band: channel <= 14 ? '2g' : '5g',
			channel,
			// the driver says on which side the second channel is, and nothing of 80 or 160 MHz
			width: side == 'ABOVE' || side == 'BELOW' ? 40 : 20,
			center: mhz + (side == 'ABOVE' ? 10 : side == 'BELOW' ? -10 : 0),
			signal: type(signal) == 'int' && signal < 0 ? signal : null,
			standard: index(modes, '/be') >= 0 ? 'be' : index(modes, '/ax') >= 0 ? 'ax' : index(modes, '/ac') >= 0 ? 'ac' : index(modes, '/n') >= 0 ? 'n' : 'legacy',
			security: security(trim(substr(line, head.security, head.rssi - head.security))),
			radio
		});
	}
	return out;
};
