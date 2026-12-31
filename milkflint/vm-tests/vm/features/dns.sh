on() {
	uci -q batch <<-X
		set dhcp.@dnsmasq[0].noresolv='1'
		add_list dhcp.@dnsmasq[0].server='11.22.33.1'
		commit dhcp
	X
	/etc/init.d/dnsmasq restart
}
check() {
	# local-dns.sh adds its zones to the same list
	want "the DNS server is kept" "uci get dhcp.@dnsmasq[0].server | grep -qw '^11[.]22[.]33[.]1'"
	want "the router finds a name" "nslookup vm-test.example 127.0.0.1 | grep -q $WEB"
	want "a device at home finds a name" "at_home nslookup vm-test.example 192.168.1.1 | grep -q $WEB"
}
