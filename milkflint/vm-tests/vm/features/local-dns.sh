on() {
	uci -q batch <<-X
		add dhcp domain
		set dhcp.@domain[-1].name='media.public.example'
		set dhcp.@domain[-1].ip='192.168.1.60'
		add dhcp domain
		set dhcp.@domain[-1].name='nas.home.example'
		set dhcp.@domain[-1].ip='192.168.1.61'
		add_list dhcp.@dnsmasq[0].server='/media.public.example/'
		add_list dhcp.@dnsmasq[0].server='/home.example/'
		add milkflint dnszone
		set milkflint.@dnszone[-1].name='home.example'
		set milkflint.@dnszone[-1].mode='home'
		set milkflint.localdns=localdns
		add_list milkflint.localdns.lines='/home.example/'
		add_list milkflint.localdns.lines='/media.public.example/'
		set milkflint.localdns.vm_domain='$(uci -q get dhcp.@dnsmasq[0].domain)'
		commit dhcp
		commit milkflint
	X
	/etc/init.d/dnsmasq restart
}
check() {
	is milkflint.@dnszone[-1].name home.example
	want "a name of your own, with the same local domain as before" "nslookup nas.home.example 127.0.0.1 | grep -q 192.168.1.61 && [ \"\$(uci get dhcp.@dnsmasq[0].domain)\" = \"\$(uci get milkflint.localdns.vm_domain)\" ]"
	want "a name that is public too has only our answer" "nslookup media.public.example 127.0.0.1 | grep -q 192.168.1.60 && ! nslookup media.public.example 127.0.0.1 | grep -q 2600::1"
	want "the internet has the others" "nslookup www.public.example 127.0.0.1 | grep -q $WEB"
	want "a zone only at home has no others" "! nslookup other.home.example 127.0.0.1 | grep -q $WEB"
	want "a device at home gets the same" "at_home nslookup nas.home.example 192.168.1.1 | grep -q 192.168.1.61"
}
