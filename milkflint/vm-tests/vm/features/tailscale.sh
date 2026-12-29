on() { rpc milkflint.tailscale set_enabled '{"enabled":true}' @.state; }
check() {
	want "it starts with the router" 'enabled tailscale'
	want "it runs" 'running tailscaled'
	# the release before this did not work next to Multi-WAN
	[ -z "${patience:-}" ] || return 0
	want "Multi-WAN has its rules next to Tailscale's" 'iptables -t mangle -S OUTPUT | grep -q -- "-j mwan3_hook"'
	want "it can share its address (masquerade)" 'lsmod | grep -q ^xt_MASQUERADE'
	# There is no login here: a route in its table stands for a peer.
	ip route add 100.64.1.1 dev lo table 52
	service mwan3 restart
	want "its own packets use the line that Multi-WAN chose" "ip route get $WEB mark 0x80100 | grep -q 'table 1 '"
	want "an answer from the internet finds the way to a peer" 'ip route get 100.64.1.1 from $WEB iif "$(uci get network.wan.device)" | grep -q "table 52"'
	ip route del 100.64.1.1 dev lo table 52
	want "it checks its connections when Multi-WAN changes the line" 'ACTION=disconnected sh /etc/hotplug.d/iface/16-milkflint-tailscale; logread | grep -q "localapi/v0/debug"'
}
