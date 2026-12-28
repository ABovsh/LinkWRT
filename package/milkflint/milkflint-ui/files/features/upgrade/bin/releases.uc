// The newest release that has an image for this router. A release is of one router
// (v4.0.0-gl-mt6000) or of all of them (v4.0.1), so the newest one of all can be another
// router's. Nothing in GitHub's answer is trusted: the file has to be one of our own
// releases, by its address and its name.
'use strict';

import { readfile } from 'fs';
import { newer } from '/usr/libexec/milkflint/watch.uc';

export const PROJECT = 'REFFIXX/LinkWRT';
export const RELEASES = `https://api.github.com/repos/${PROJECT}/releases?per_page=30`;

// glinet,gl-mt6000 -> gl-mt6000, as in the name of our file
export function board() {
	return match(trim(readfile('/tmp/sysinfo/board_name') ?? ''), /^glinet,(gl-[a-z0-9-]+)$/s)?.[1] ?? '';
};

// { version, image: { name, size, url, sha256 } }, or null
export function newest_for(router, answer) {
	let best = null;
	for (let r in (type(answer) == 'array' && router != '') ? answer : []) {
		if (type(r) != 'object' || r.draft || r.prerelease || type(r.tag_name) != 'string')
			continue;
		const version = match(r.tag_name, /^v([0-9]+\.[0-9]+\.[0-9]+)(-gl-[a-z0-9-]+)?$/s)?.[1];
		if (!version || (best && !newer(version, best.version)))
			continue;
		const from = `https://github.com/${PROJECT}/releases/download/${r.tag_name}/`, wanted = `linkwrt-${version}-${router}-squashfs-sysupgrade.bin`;
		for (let a in (type(r.assets) == 'array') ? r.assets : []) {
			if (type(a) != 'object')
				continue;
			const name = `${a.name}`, url = from + name, sum = match(`${a.digest}`, /^sha256:([0-9a-f]{64})$/s)?.[1];
			if (sum && name == wanted && a.browser_download_url == url)
				best = { version, image: { name, size: +a.size, url, sha256: sum } };
		}
	}
	return best;
};
