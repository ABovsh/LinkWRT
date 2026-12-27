{%
// While LuCI Access is off, LuCI's address leads to MilkFlint4 (start-page). The server reads this
// as a template, and it does not start at all without a handle_request: keep the first line.
'use strict';

global.handle_request = function(env) {
	uhttpd.send('Status: 303 See Other\r\nLocation: /milkflint/\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n');
};
%}
