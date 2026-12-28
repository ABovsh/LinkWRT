// Multi-WAN with the mwan3 for iptables: what LinkUI repairs and reads.
'use strict';

import * as old from '/usr/libexec/milkflint/old-mwan3.uc';

let bad = 0;
function ok(good, what) {
	print(`${good ? 'ok' : 'not ok'} - ${what}\n`);
	if (!good)
		bad++;
}

const script = 'for pid in $(pgrep -f "mwan3track $1 $2"); do\nfor pid in $(pgrep -f "mwan3track $1"); do\n';
const now = old.mended(script);
ok(index(now ?? '', 'pgrep -f "mwan3track $1 "); do') > 0 && index(now, '"mwan3track $1 $2"') > 0, 'an event of wan leaves the monitor of wan6 alone');
ok(old.mended(now) == null && old.mended('something else') == null && old.mended(null) == null, 'a script without that fault stays as it is');
const p = old.policies('-N mwan3_policy_gone\n-N mwan3_policy_both\n-A mwan3_policy_gone -m comment --comment unreachable -j MARK\n-A mwan3_policy_both -m statistic --comment "wanb 2 5" -j MARK\n-A mwan3_policy_both -m comment --comment "wan 3 3" -j MARK\n-A mwan3_rules -j mwan3_policy_both\n');
ok(length(keys(p)) == 2 && type(p.gone) == 'array' && length(p.gone) == 0, 'a policy without a line that works is an empty one, not the end');
ok(p.both[0].interface == 'wanb' && p.both[0].percent == 40 && p.both[1].percent == 60, 'the share of each line');
ok(old.monitored([ '/bin/sh /usr/sbin/mwan3track wanb isp0 online ' ], 'wanb') && !old.monitored([ '/bin/sh /usr/sbin/mwan3track wanb isp0 online ' ], 'wan'), 'the monitor of wanb is not that of wan');
const s = old.status();
ok(type(s.interfaces) == 'object' && type(s.policies.ipv4) == 'object', 'there is always an answer');
exit(bad ? 1 : 0);
