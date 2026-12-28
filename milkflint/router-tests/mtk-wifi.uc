// The settings of MediaTek's own Wi-Fi driver: what is read, what is refused, and that a save changes
// only the lines it is about.   ucode milkflint/router-tests/mtk-wifi.uc   (in OpenWrt in Docker)
'use strict';

import { mkdir, readfile, stat, unlink, writefile } from 'fs';

let failed = 0;
function check(what, good) {
	print(good ? 'ok' : 'not ok', ' - ', what, '\n');
	if (!good)
		failed++;
}
const D = '/etc/wireless/mediatek/';
const B0 = D + 'b0.dat', B1 = D + 'b1.dat';
const plugin = loadfile('/usr/share/rpcd/ucode/milkflint-mtk-wifi', { raw_mode: true })()['milkflint.mtk-wifi'];
const status = () => plugin.status.call({ args: {} });
const set = (band, values) => plugin.set.call({ args: { band, values } });

check('without the driver there are no bands', length(status().bands) == 0);
check('and nothing can be saved', set('5g', { ofdma: 0 }).error == 'input');

mkdir('/etc/wireless'); mkdir(D);
const text = '#The word of "Default" must not be removed\nDefault\nMuOfdmaDlEnable=1\nMuOfdmaUlEnable=1\nSSID1=MuOfdmaDlEnable=1\nTWTSupport=1\nDtimPeriod=1\nRTSThreshold=2347\nWPAPSK1=a=b;c\n';
writefile(B0, text); writefile(B1, text);
writefile('/etc/wireless/l1profile.dat', `Default\nINDEX0=MT7986\nINDEX0_profile_path=${B0};${B1}\n`);

let s = status();
check('both bands', length(s.bands) == 2 && s.bands[0].band == '2g' && s.bands[1].band == '5g');
check('what the driver does not have is not there', s.bands[1].values.beacon == null && s.bands[1].values.ofdma == 1);

s = set('5g', { ofdma: 0, dtim: 3 });
check('a save answers with the new values', s.bands?.[1]?.values?.ofdma == 0 && s.bands[1].values.dtim == 3);
check('and with what the driver still runs with', s.bands[1].running.ofdma == 1 && s.bands[1].running.dtim == 1);
check('only those lines are changed', readfile(B1) == replace(replace(replace(text, '\nMuOfdmaDlEnable=1', '\nMuOfdmaDlEnable=0'), 'MuOfdmaUlEnable=1', 'MuOfdmaUlEnable=0'), 'DtimPeriod=1', 'DtimPeriod=3'));
check('the other band is as it was', readfile(B0) == text);
s = set('5g', { ofdma: 1, dtim: 1 });
check('back again, and nothing waits', sprintf('%J', s.bands[1].values) == sprintf('%J', s.bands[1].running) && readfile(B1) == text);

for (let bad in [ { nothing: 1 }, { ofdma: 2 }, { ofdma: '1' }, { ofdma: '1\nSSID1=x' }, { ofdma: true }, { dtim: 0 }, { rts: 99999 }, { rts: 1000.5 }, { beacon: 100 }, { SSID1: 1 }, {}, null, [ 1 ], 'x' ])
	check(sprintf('refused: %J', bad), set('5g', bad)?.error == 'input');
for (let band in [ '6g', '', null, 1, '5g\n', '../b1' ])
	check(sprintf('no such band: %J', band), set(band, { ofdma: 0 })?.error == 'input');
check('and the file is still as it was', readfile(B1) == text && !stat(B1 + '.new'));

writefile('/etc/wireless/l1profile.dat', 'INDEX0_profile_path=/etc/passwd;/etc/wireless/mediatek/../../shadow\n');
check('no file outside its folder', length(status().bands) == 0);
unlink('/etc/wireless/l1profile.dat');
exit(failed ? 1 : 0);
