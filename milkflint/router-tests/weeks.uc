// One report for each week (features/watch/bin/watch.uc), also when the time zone or the clock
// changes in the middle of it:
//   ucode milkflint/router-tests/weeks.uc      (run-plugins.sh runs it)
'use strict';

import { unlink } from 'fs';
import { DAY, load, monday, new_week, one_each_week, save, summary, week_state } from '/usr/libexec/milkflint/watch.uc';

let failed = false;
function check(what, ok) {
	print(ok ? 'ok' : 'not ok', ` - ${what}\n`);
	failed = failed || !ok;
}

const HOUR = 3600;
const thursday = 1798081200;
const start = monday(thursday);
const next = monday(start + 8 * DAY);
const at = (s, now) => week_state({ start: s }, now);

check('the week goes on', at(start, thursday) == 'same');
check('and is over on Monday at 0:00, not before', at(start, next - 1) == 'same' && at(start, next) == 'next');
check('and after a month without power', at(start, start + 30 * DAY) == 'next');
for (let h in [ -14, -11, -5, 5, 11, 14 ])
	check(`a time zone ${h} hours away does not end it`, at(start + h * HOUR, thursday) == 'same');
check('a clock that goes back over Monday waits', at(next, next - 5) == 'wait' && at(next, next - 11 * HOUR) == 'wait');
check('a clock that was days ahead starts again', at(next, thursday) == 'wrong');
check('and so does one that was a year ahead', at(start + 364 * DAY, thursday) == 'wrong');

function part(s, since, down, firewall, mac, out) {
	const w = new_week(since);
	w.start = s;
	w.firewall = firewall;
	w.usage[mac] = [ down, 1 ];
	w.usage['02:00:00:00:00:09'] = [ 5, 5 ];
	if (out)
		push(w.outages, { start: since, end: since + out });
	return summary(w, since + DAY);
}
const old = part(start - 7 * DAY, start - 7 * DAY, 7, 7, '02:00:00:00:00:01');
const first = part(start, start, 100, 0, '02:00:00:00:00:01', 60);
const second = part(start - 11 * HOUR, start + 2 * DAY, 90, 9033, '02:00:00:00:00:02', 30);
const all = one_each_week([ second, first, old ]);
check('two parts of a week are one report, and the week before stays', length(all) == 2 && all[1].down == 12);
check('it has the sum of both', all[0].down == 200 && all[0].up == 12 && all[0].firewall == 9033 && all[0].offline == 90);
check('from the first moment to the last', all[0].since == start && all[0].end == start + 3 * DAY && length(all[0].outages) == 2);
check('each device is there once, the busiest first',
	join(' ', map(all[0].devices, (d) => `${d.mac}=${d.down}`)) == '02:00:00:00:00:01=100 02:00:00:00:00:02=90 02:00:00:00:00:09=10');
check('and to do it again changes nothing', sprintf('%J', one_each_week(all)) == sprintf('%J', all));
check('nothing is fine too', length(one_each_week([])) == 0 && length(one_each_week(null)) == 0);

const FILE = '/tmp/weeks-test.json';
save(FILE, { version: 1, week: new_week(thursday), reports: [ second, first, old ] });
check('doubles of an older version are joined when it is read', length(load(FILE, thursday).reports) == 2);
unlink(FILE);

exit(failed ? 1 : 0);
