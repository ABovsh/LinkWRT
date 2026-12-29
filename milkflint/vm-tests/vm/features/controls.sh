on() {
	if ubus list milkflint.controls >/dev/null 2>&1; then
		rpc milkflint.controls lights '{"on":false}' @.ok
	else
		# a release from before this page: what the page saves
		uci set system.@system[0].leds_off=1
		uci commit system
	fi
	uci set milkflint.controls=controls
	uci set milkflint.controls.switch=lights
	uci set milkflint.controls.connection=1
	uci commit milkflint
}
check() {
	is system.@system[0].leds_off 1
	is milkflint.controls.switch lights
	is milkflint.controls.connection 1
	want "the lights that show the connection are looked after" '/etc/init.d/milkflint-controls running'
	want "the switch on the side is asked at each start" '[ -e /etc/rc.d/S99milkflint-controls ] && [ -x /etc/rc.button/BTN_0 ]'
}
