on() { rpc milkflint.tailscale set_enabled '{"enabled":true}' @.state; }
masquerade() {
	# An unreferenced chain tests the kernel target without changing any traffic.
	"$1" -t nat -N ts-test || return 1
	"$1" -t nat -A ts-test -j MASQUERADE &&
		"$1" -t nat -S ts-test | grep -q '^-A ts-test -j MASQUERADE$'
	local result=$?
	"$1" -t nat -F ts-test
	"$1" -t nat -X ts-test
	return "$result"
}
check() {
	want "it starts with the router" 'enabled tailscale'
	want "it runs" 'running tailscaled'
	[ -z "${patience:-}" ] || return 0
	is tailscale.settings.fw_mode iptables
	want "the running service uses iptables" 'tr "\0" "\n" </proc/$(pidof tailscaled)/environ | grep -qx TS_DEBUG_FIREWALL_MODE=iptables'
	for tool in iptables ip6tables; do
		want "$tool can masquerade traffic" "masquerade $tool" 2
		want "$tool can write the output rules" "$tool -t mangle -S OUTPUT | grep -q -- '-j mwan3_hook'" 10
	done
}
