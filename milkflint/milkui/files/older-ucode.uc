// The ucode of OpenWrt 25.12.0 to 25.12.6 has the s flag of a regular expression the wrong way
// round: with it, ^ and $ are the ends of a line, and without it the ends of the whole text. So a
// check like /^[a-z]+$/s lets a second line through there. build.py gives every script these three
// in place of ucode's own. On a newer ucode they are ucode's own.
'use strict';

const own = { match, replace, split };
const older = own.match('a\nb', /^a$/s) != null;
const turned = {};

// the same expression, with the s flag taken away, or added
function turn(re) {
	if (type(re) != 'regexp')
		return re;
	const text = `${re}`;
	const end = rindex(text, '/');
	const flags = substr(text, end + 1);
	// it prints itself as a text with escapes
	return turned[text] ??= regexp(json(`"${substr(text, 1, end - 1)}"`), index(flags, 's') < 0 ? flags + 's' : own.replace(flags, 's', ''));
}

function match_(text, re) {
	return own.match(text, turn(re));
}

function replace_(text, re, by, limit) {
	return limit == null ? own.replace(text, turn(re), by) : own.replace(text, turn(re), by, limit);
}

function split_(text, by, limit) {
	return limit == null ? own.split(text, turn(by)) : own.split(text, turn(by), limit);
}

const exported = older ? { match: match_, replace: replace_, split: split_ } : own;
const m = exported.match, r = exported.replace, s = exported.split;
export { m as match, r as replace, s as split };
