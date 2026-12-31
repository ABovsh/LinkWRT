// Local DNS (dns/rpcd.uc): the answers for a name with the very lines that the page
// writes, in a real dnsmasq, with an "internet" that knows the same names. Run by run-plugins.sh.
'use strict';

import { writefile } from 'fs';
import { query } from 'resolv';
import { connect } from 'ubus';

let bad = 0;
function check(ok, what) {
	print(ok ? 'ok' : 'not ok', ' - ', what, '\n');
	bad += ok ? 0 : 1;
}
const start = (port, args) => system(`dnsmasq -C /dev/null --port=${port} --listen-address=127.0.0.1 --bind-interfaces --no-resolv --no-hosts --pid-file=/tmp/dns-${port}.pid ${args}`);
const stop = (port) => system(`kill $(cat /tmp/dns-${port}.pid) 2>/dev/null; sleep 1`);
function answer(name, port) {
	const r = query([ name ], { type: [ 'A', 'AAAA' ], nameserver: [ `127.0.0.1#${port}` ], timeout: 2000 })?.[name];
	return r?.rcode && r.rcode != 'NOERROR' ? r.rcode : join(' ', [ ...(r?.A ?? []), ...(r?.AAAA ?? []) ]);
}

system('killall dnsmasq 2>/dev/null; sleep 1');
start(5400, '--address=/example.net/9.9.9.1 --address=/example.net/2620:fe::1');
// what milkflint/ui/src/features/local-dns/model.ts writes for these names (tests/local-dns.test.ts has the same)
const SERVERS = [ '/docker.example.net/', '/example.net/', '/*.example.net/#', '/home.example/' ];
writefile('/tmp/dns-hosts', '192.168.1.6 docker.example.net media.home.example\n192.168.1.1 example.net\n');
const lines = join(' ', map(SERVERS, (s) => `'--server=${s}'`));
start(53, `--addn-hosts=/tmp/dns-hosts --server=127.0.0.1#5400 --stop-dns-rebind ${lines}`);
check(answer('docker.example.net', 53) == '192.168.1.6', 'a name that is public too has only our answer, also for IPv6');
check(answer('example.net', 53) == '192.168.1.1', 'also the domain itself');
check(answer('www.example.net', 53) == '9.9.9.1 2620:fe::1', 'the other names of that domain are the ones of the internet');
check(answer('media.home.example', 53) == '192.168.1.6', 'a zone only at home');
check(answer('other.home.example', 53) == 'NXDOMAIN', 'does not ask the internet for the names it does not have');

const bus = connect();
let r = bus.call('milkflint.dns', 'lookup', { name: 'docker.example.net' });
check(r?.ok && !r.adguard && join(' ', r.device.v4) == '192.168.1.6' && !length(r.device.v6) && r.device.found, 'the page shows that answer');
r = bus.call('milkflint.dns', 'lookup', { name: 'other.home.example' });
check(r?.ok && r.device.found === false, 'and that there is no such name');
for (let odd in [ '', 'a b', "a\nb", 'a;reboot', '-x', '../etc', join('.', map(split(sprintf('%200s', ''), ''), () => 'aa')) ])
	check(bus.call('milkflint.dns', 'lookup', { name: odd })?.error == 'name', `no name: ${substr(sprintf('%J', odd), 0, 20)}`);
check(bus.call('milkflint.dns', 'forget', {})?.cleared === false, 'nothing to forget without AdGuard Home');

stop(53);
stop(5400);
exit(bad ? 1 : 0);
