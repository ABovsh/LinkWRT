// The room on a disk. The ucode of OpenWrt 25.12.0 to 25.12.6 has no statvfs, so there df is asked.
'use strict';

import * as fs from 'fs';

/** Like statvfs of ucode's fs, with what the pages use: blocks and bavail of frsize bytes. Null for a path that is not there. */
export function statvfs(path) {
	if (fs.statvfs)
		return fs.statvfs(path);
	const df = fs.popen(`df -kP '${replace(path, "'", "'\\''")}' 2>/dev/null`);
	const lines = split(trim(df?.read('all') ?? ''), '\n');
	df?.close();
	const m = match(lines[1] ?? '', / ([0-9]+) +[0-9]+ +([0-9]+) +[0-9]+% \//);
	return m ? { frsize: 1024, blocks: +m[1], bavail: +m[2] } : null;
};
