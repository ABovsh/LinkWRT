# LinkUI on a plain OpenWrt has a log of its own (firewall-log.uc)
own() { [ ! -x /usr/sbin/infra-port-watch ]; }
on() {
	if own; then
		uci set milkflint.firewalllog.enabled=1
		uci commit milkflint
	else
		uci set infra-port-watch.main.enabled=1
		uci commit infra-port-watch
	fi
	# a port forward may leave fields out: the status of the watch stopped at this one
	uci -q batch <<-U
		set firewall.vmfields=redirect
		set firewall.vmfields.src='wan'
		set firewall.vmfields.src_dport='4157'
		set firewall.vmfields.dest_ip='192.168.1.157'
		commit firewall
	U
	rpc milkflint.firewalllog sync @.enabled
}
check() {
	if own; then
		is milkflint.firewalllog.enabled 1
		want "the rules are in the firewall" 'nft list chain inet fw4 input_wan | grep -q INFRA_PORT_BLOCK'
		want "the page says so" '[ "$(rpc milkflint.firewalllog status @.rules)" = true ]'
		want "the collector runs" 'pgrep -f "[l]ogread.*INFRA_PORT_"'
		logger -p kern.info -t kernel "INFRA_PORT_BLOCK: IN=eth1 OUT= SRC=198.51.100.80 DST=203.0.113.2 LEN=60 PROTO=TCP SPT=4242 DPT=3389 SYN"
		want "a line is on the page" 'rpc milkflint.firewalllog events "{\"verdict\":\"blocked\"}" "@.rows[0].source" | grep -qx 198.51.100.80'
		return
	fi
	is infra-port-watch.main.enabled 1
	want "the watch starts with the router" 'enabled infra-port-watch'
	want "the history starts with the router" 'enabled log-viewer-history'
	want "the rules are in the firewall" 'nft list chain inet fw4 input_wan | grep -q INFRA_PORT_BLOCK'
	want "the page finds the WAN zone and the rules" '[ "$(rpc milkflint.firewalllog status @.zone_found)$(rpc milkflint.firewalllog status @.rules)" = truetrue ]'
}
