on() {
	rpc milkflint.controls lights '{"on":false}' @.ok
	uci set milkflint.controls=controls
	uci set milkflint.controls.switch=lights
	uci commit milkflint
}
check() {
	is system.@system[0].leds_off 1
	is milkflint.controls.switch lights
	want "the switch on the side is asked at each start" '[ -e /etc/rc.d/S99milkflint-controls ] && [ -x /etc/rc.button/BTN_0 ]'
}
