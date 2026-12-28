// The table of networks of MediaTek's own Wi-Fi driver:   ucode milkflint/router-tests/mtk-survey.uc
'use strict';

import { survey } from '/usr/libexec/milkflint/mtk-survey.uc';

let failed = 0;
function check(what, good) {
	print(good ? 'ok' : 'not ok', ' - ', what, '\n');
	if (!good)
		failed++;
}
// as the driver of a Flint 2 prints it (its own spelling too), with other names and addresses
const head = 'No  Ch  SSID                             BSSID               Security               Rssi    Siganl(%)W-Mode      ExtCH  NT SSID_Len WPS DPID BcnRept   MWDSCap MDId FToverDS RsrReqCap\n';
const row = (no, ch, ssid, mac, sec, rssi, mode, side) => sprintf('%-4d%-4d%-33s%-20s%-23s%-8d%-9d%-12s%-7sIn %-9d%-4s%-5s%-10s%s  \n', no, ch, ssid, mac, sec, rssi, 50, mode, side, length(ssid), 'YES', '', 'NO', 'NO');
const table = 'ra0       get_site_survey:\nTotal=7  \n' + head
	+ row(0, 1, 'Two words  ', '02:00:00:00:00:01', 'FT-WPA2PSK/AES', -83, '11b/g/n/ax', 'NONE')
	+ row(1, 6, '', '02:00:00:00:00:02', 'OPEN/NONE', -96, '11b/g/n', 'NONE')
	+ row(2, 11, 'Kaffe\xc3\xa9 \xff "x" \\', '02:00:00:00:00:03', 'WPA2PSKWPA3PSK/AES', -57, '11b/g/n', 'BELOW')
	+ row(3, 104, 'WPA2PSK 11 02:00:00:00:00:09', '02:00:00:00:00:04', 'WPA3PSK/AES', -65, '11a/n/ac', 'ABOVE')
	+ row(4, 36, 'old', '02:00:00:00:00:05', 'WPAPSKWPA2PSK/TKIPAES', -70, '11a/n', 'NONE')
	+ row(5, 36, 'office', '02:00:00:00:00:06', 'WPA2/AES', -70, '11a/n/ac/ax', 'NONE')
	+ row(6, 36, 'mine', '02:00:00:00:00:0A', 'WPA2PSK/AES', -20, '11a/n/ac/ax', 'NONE') + '\n';
const got = survey(table, 'ra0', [ '02:00:00:00:00:0a' ]);

check('all but our own', length(got) == 6);
check('a name with spaces, one at the end too', got[0].ssid == 'Two words  ');
check('channel, frequency, signal and radio', got[0].channel == 1 && got[0].mhz == 2412 && got[0].signal == -83 && got[0].band == '2g' && got[0].radio == 'ra0');
check('fast roaming', sprintf('%J', got[0].security.rsn.akm) == '[ "ft-psk" ]' && got[0].standard == 'ax');
check('a hidden and open network', got[1].ssid == null && !got[1].security.privacy && !got[1].security.rsn && !got[1].security.wpa);
check('a name with quotes and broken bytes is still JSON', json(sprintf('%J', got[2])).ssid == 'Kaffe\xc3\xa9 \ufffd "x" \\');
check('WPA2 and WPA3', sprintf('%J', got[2].security.rsn.akm) == '[ "psk", "sae" ]' && got[2].security.rsn.mfp == 'capable');
check('the second channel below', got[2].width == 40 && got[2].center == 2452);
check('a name that looks like the table', got[3].ssid == 'WPA2PSK 11 02:00:00:00:00:09' && got[3].bssid == '02:00:00:00:00:04');
check('5 GHz, Wi-Fi 5, WPA3 only', got[3].mhz == 5520 && got[3].band == '5g' && got[3].standard == 'ac' && got[3].security.rsn.mfp == 'required' && got[3].center == 5530);
check('WPA and WPA2', got[4].security.wpa?.akm?.[0] == 'psk' && got[4].security.rsn.akm[0] == 'psk' && length(got[4].security.rsn.ciphers) == 2);
check('a server for the password', got[5].security.rsn.akm[0] == 'eap' && !got[5].security.wpa);
for (let bad in [ null, '', 'ra0  no such command', head, 'No  Ch\n1   1\n', replace(table, 'Security', 'Secret__') ])
	check('no table, no networks', length(survey(bad, 'ra0', [])) == 0);
exit(failed ? 1 : 0);
