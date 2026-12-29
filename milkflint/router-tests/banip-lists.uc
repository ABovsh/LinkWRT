// banIP after a run that was cut off (banip/bin/banip.uc half_loaded, banip-action): its table is
// there, and not all of its lists. And with an internet line that was switched off after banIP
// found it (banip-sync): it must forget that line, or it does not start. The nft here is a small one of our own. Run by run-plugins.sh.
'use strict';

import { access, chmod, mkdir, unlink, writefile } from 'fs';
import { cursor } from 'uci';
import { half_loaded } from '/usr/libexec/milkflint/banip.uc';

const DIR = '/tmp/banip-test';
let bad = 0;
function check(ok, what) {
	print(ok ? 'ok' : 'not ok', ' - ', what, '\n');
	bad += ok ? 0 : 1;
}
function has(...names) {
	system(`rm -rf ${DIR}/has; mkdir -p ${DIR}/has`);
	for (let n in names)
		writefile(`${DIR}/has/${n}`, '');
}

mkdir(DIR);
mkdir('/var/run/banIP');
// "nft -t list set inet banIP NAME": the last word is what it asks for
writefile(`${DIR}/nft`, `#!/bin/sh\nfor last; do :; done\n[ -e ${DIR}/has/$last ]\n`);
chmod(`${DIR}/nft`, 0o755);
system(`cp ${DIR}/nft /usr/sbin/nft`);

has();
check(!half_loaded(), 'banIP is off: nothing is missing');
has('_reject', 'allowlist.v4', 'blocklist.v4');
check(!half_loaded(), 'all lists are there');
has('_reject', 'allowlist.v4');
check(half_loaded(), 'a run that was cut off before the blocklist is seen');
has('_reject');
check(half_loaded(), 'and one before its first list');
writefile('/var/run/banIP/banIP.pid', '1\n');
check(!half_loaded(), 'a run that is under way is left alone');
writefile('/var/run/banIP/banIP.pid', '999999\n');
check(half_loaded(), 'one that died is not');
unlink('/var/run/banIP/banIP.pid');

// the start of the page: it repairs, and does nothing when all is there
writefile('/etc/init.d/banip', `#!/bin/sh\necho "$1" >> ${DIR}/ran\n`);
chmod('/etc/init.d/banip', 0o755);
system('touch /etc/config/banip; uci set banip.global=banip; uci set banip.global.ban_enabled=1; uci commit banip');
const start = () => {
	unlink(`${DIR}/ran`);
	system('/usr/libexec/milkflint/banip-action start');
	return access(`${DIR}/ran`) == true;
};
check(start(), 'a start repairs it');
has('_reject', 'allowlist.v4', 'blocklist.v4');
check(!start(), 'and downloads nothing when all is there');

// an internet line that is off: LinkWRT issue 2
for (let f in [ '/usr/bin/banip-service.sh', '/usr/bin/gawk' ])
	if (!access(f)) {
		writefile(f, '#!/bin/sh\n');
		chmod(f, 0o755);
	}
system('mkdir -p /etc/banip');
// what banIP remembers after a sync with these settings
function sync(commands) {
	system(`touch /etc/config/network /etc/config/milkflint
		for s in wan wan6 pppoe; do uci -q delete network.$s; done
		for s in wan wan6 pppoe; do uci set network.$s=interface; done
		uci -q delete banip.global.ban_ifv4; uci -q delete banip.global.ban_ifv6
		uci set banip.global.ban_autodetect=1
		uci add_list banip.global.ban_ifv4=wan; uci set banip.global.ban_protov4=1
		uci add_list banip.global.ban_ifv6=wan6; uci set banip.global.ban_protov6=1
		${commands}
		uci commit; rm -f ${DIR}/ran
		/usr/libexec/milkflint/banip-sync all > /dev/null 2>&1; sleep 1`);
	const c = cursor();
	const of = (o) => c.get('banip', 'global', o);
	const v4 = of('ban_ifv4'), v6 = of('ban_ifv6');
	return `${v4 ? join(' ', v4) : '-'} ${of('ban_protov4')} ${v6 ? join(' ', v6) : '-'} ${of('ban_protov6')}`;
}
function remembers(commands, want, name) {
	const got = sync(commands);
	check(got == want, `${name}${got == want ? '' : `: ${got}, not ${want}`}`);
}
has();
remembers('', 'wan 1 wan6 1', 'lines that are on stay');
remembers('uci set network.wan6.disabled=0', 'wan 1 wan6 1', 'also after IPv6 was off and on again');
remembers('uci set network.wan6.disabled=1', 'wan 1 - 0', 'IPv6 that is off is forgotten');
check(access(`${DIR}/ran`) == true, 'and banIP starts');
remembers('uci delete network.wan6', 'wan 1 - 0', 'and so is one that was deleted');
const PPPOE = 'uci delete banip.global.ban_ifv6; uci add_list banip.global.ban_ifv6=pppoe_6;';
remembers(PPPOE, 'wan 1 pppoe_6 1', 'the IPv6 part of a PPPoE line stays');
remembers(`${PPPOE} uci set network.pppoe.ipv6=0`, 'wan 1 - 0', 'and is forgotten when its IPv6 is off');
remembers('uci set network.wan6.disabled=1; uci set banip.global.ban_autodetect=0', 'wan 1 wan6 1', 'lines that you chose yourself stay');

system(`rm -rf ${DIR} /etc/init.d/banip /usr/sbin/nft`);
exit(bad ? 1 : 0);
