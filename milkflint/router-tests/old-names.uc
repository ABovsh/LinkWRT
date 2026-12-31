// The name from before LinkWRT, in what a person sees: AdGuard Home's rules, banIP's allowlist and the
// crontab. The old text is recognised and replaced, never left beside the new one. Run by run-plugins.sh.
'use strict';

import { chmod, mkdir, readfile, unlink, writefile } from 'fs';
import { INIT, managed, MANAGED, SERVICE } from '/usr/libexec/milkflint/banip.uc';
import { merge_user_rules } from '/usr/libexec/milkflint/content-filter.uc';
import { NOVPN_CLIENT, OLD_CLIENTS, own_client, VPN_CLIENT } from '/usr/libexec/milkflint/adguardhome.uc';

let bad = 0;
function check(ok, what) {
	print(ok ? 'ok' : 'not ok', ' - ', what, '\n');
	bad += ok ? 0 : 1;
}
const old = [ '||mine.example^', '! --- milkflint:contentfilter:start ---', '||old.example^', '! --- milkflint:contentfilter:end ---', '||also.example^' ];
const rules = merge_user_rules(old, [ '||new.example^' ]);
check(join(' ', filter(rules, (r) => substr(r, 0, 1) == '|')) == '||mine.example^ ||also.example^ ||new.example^', 'the block of old rules is replaced, and the own rules stay');
check(!match(join('\n', rules), /milkflint/i), 'without the old name');
check(sprintf('%J', merge_user_rules(rules, [ '||new.example^' ])) == sprintf('%J', rules), 'and the next time nothing changes');

check(own_client('Through the VPN (MilkFlint)') && own_client(VPN_CLIENT) && !own_client('My phone'), 'the clients in AdGuard Home are known by both names');
check(OLD_CLIENTS['Not through the VPN (MilkFlint)'] == NOVPN_CLIENT, 'and each has its new one');
check(managed('milkflint: inside network lan') && managed(`${MANAGED}inside network lan`) && !managed('my office') && !managed(null), 'so are the lines in the allowlist');

mkdir('/etc/banip');
mkdir('/etc/crontabs');
writefile('/etc/banip/banip.allowlist', '192.0.2.7  # my office\n192.168.1.0/24  # milkflint: inside network lan\n');
writefile('/etc/crontabs/root', '5 4 * * * /sbin/reboot\n# milkflint-banip begin (managed by the web interface)\n34 3 * * * x\n# milkflint-banip end\n');
for (let f in [ INIT, SERVICE, '/usr/bin/gawk' ]) {
	writefile(f, '#!/bin/sh\n');
	chmod(f, 0o755);
}
system('touch /etc/config/banip /etc/config/milkflint; touch /etc/config/network; uci -q batch <<-X\n\tset banip.global=banip\n\tset banip.global.ban_enabled=1\n\tset milkflint.banip=banip\n\tset network.lan=interface\n\tset network.lan.ipaddr=192.168.1.1/24\nX\nuci commit');
for (let round in [ 1, 2 ]) {
	system('ucode /usr/libexec/milkflint/banip-sync all >/dev/null 2>&1');
	const cron = readfile('/etc/crontabs/root');
	check(index(cron, '5 4 * * * /sbin/reboot\n# LinkWRT banIP begin') == 0 && length(split(cron, ' begin ')) == 2 && index(cron, '# milkflint') < 0, `one block in the crontab, round ${round}`);
	const list = readfile('/etc/banip/banip.allowlist');
	check(index(list, '192.0.2.7') == 0 && index(list, 'milkflint') < 0, `the allowlist keeps the own line and has no old one, round ${round}`);
}
for (let f in [ INIT, SERVICE, '/usr/bin/gawk' ])
	unlink(f);
exit(bad ? 1 : 0);
