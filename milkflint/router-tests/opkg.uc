// Software & Packages with opkg: what it reads from opkg's lists.
'use strict';

import { writefile } from 'fs';
import * as opkg from '/usr/libexec/milkflint/opkg.uc';

let bad = 0;
function ok(good, what) {
	print(`${good ? 'ok' : 'not ok'} - ${what}\n`);
	if (!good)
		bad++;
}

ok(opkg.OPKG == false, 'an OpenWrt with apk uses none of this');
const status = 'Package: nano\nVersion: 6.4-1\nStatus: install user installed\nArchitecture: x\n\nPackage: gone\nVersion: 1\nStatus: deinstall ok not-installed\n\nPackage: libc\nVersion: 1.1.24-3\nStatus: install hold installed\nConffiles:\n /etc/x 1234\n';
const list = opkg.installed(status, (n) => ({ Description: `about ${n}`, 'Installed-Size': '100' }));
ok(length(list) == 2 && list[0].name == 'nano' && list[0].version == '6.4-1' && list[1].name == 'libc' && list[0].description == 'about nano', 'only what is installed');
ok(opkg.of_firmware(status).libc && !opkg.of_firmware(status).tcpdump, 'the packages of the firmware are known');
ok(opkg.found('tcpdump-mini - 4.9.3-4 - Network monitoring - small')?.description == 'Network monitoring - small', 'a line of a search');
ok(opkg.found('zoneinfo-all - 2023c-1')?.name == 'zoneinfo-all' && opkg.found('Collected errors:') == null && opkg.found(' * opkg_conf: x') == null, 'a line without a description, and lines that are none');
system('mkdir -p /tmp/ipk && cd /tmp/ipk && printf "Package: hello\\nVersion: 2.0\\nDescription: x\\n" >control && tar czf control.tar.gz ./control && echo 2.0 >debian-binary && tar czf hello.ipk ./debian-binary ./control.tar.gz');
ok(opkg.read_file('/tmp/ipk/hello.ipk')?.name == 'hello', 'the name in a package file');
writefile('/tmp/ipk/no.ipk', 'x');
ok(opkg.read_file('/tmp/ipk/no.ipk') == null, 'a file that is no package');
exit(bad ? 1 : 0);
