// rpcd plugin for "Internet over Wi-Fi": the login page of a hotel or a café.
'use strict';

import * as portal from '/usr/libexec/milkflint/wifi-login.uc';

const TOOL = '/usr/libexec/milkflint/wifi-login';
const FRESH_S = 20;

function status() {
	const s = portal.saved();
	const old = !s || clock(true)[0] - s.time > FRESH_S;
	// it can take seconds, and rpcd has other work: the page asks again
	if (old)
		system(`${TOOL} check >/dev/null 2>&1 &`);
	return { state: s?.state ?? 'none', ssid: s?.ssid ?? null, url: s?.url ?? null, vpn: s?.vpn == true, open: portal.open_s() };
}

return {
	'milkflint.wifilogin': {
		status: { call: status },
		open: {
			call: function() {
				if (!portal.open_login())
					return { error: 'line' };
				system(`${TOOL} wait >/dev/null 2>&1 &`);
				return status();
			}
		},
		close: {
			call: function() {
				portal.close_login();
				return status();
			}
		}
	}
};
