// rpcd plugin for the Terminal page: starts bin/terminal, which has the shells. It
// runs only while somebody has a terminal open.
'use strict';

import { connect } from 'ubus';
import { cursor } from 'uci';

const SHELLS = 'milkflint.terminal.shell';
/** When it was started last. A slow router is asked again before it is there, and one is enough. */
let started = -10;

return {
	'milkflint.terminal': {
		start: {
			call: function() {
				const c = connect();
				const there = () => length(c?.list(SHELLS) ?? []) > 0;
				let ready = there();
				if (!ready) {
					if (clock(true)[0] - started >= 5) {
						started = clock(true)[0];
						system('setsid /usr/libexec/milkflint/terminal </dev/null >/dev/null 2>&1 &');
					}
					// not long: rpcd answers no other page while it waits. The page asks again.
					for (let i = 0; i < 6 && !ready; i++) {
						sleep(50);
						ready = there();
					}
				}
				c?.disconnect();
				return { ok: true, ready, idle: +(cursor().get('milkflint', 'terminal', 'idle') ?? 30) };
			}
		},
		// after how many minutes a prompt that nobody uses closes. 0: never
		limit: {
			args: { minutes: 0 },
			call: function(req) {
				const minutes = req.args.minutes;
				if (type(minutes) != 'int' || minutes < 0 || minutes > 1440) return { error: 'That is not a time limit.' };
				const c = cursor();
				c.set('milkflint', 'terminal', 'terminal');
				c.set('milkflint', 'terminal', 'idle', `${minutes}`);
				return c.commit('milkflint') ? { ok: true } : { error: 'The router could not save it.' };
			}
		}
	}
};
