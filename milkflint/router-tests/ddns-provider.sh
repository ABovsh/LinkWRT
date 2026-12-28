#!/bin/sh
# An upgrade puts right what Dynamic DNS saved for Cloudflare with IPv6 up to 3.2.13, and nothing else.
failed=0
is() { [ "$2" = "$3" ] && echo "ok - $1" || { failed=1; echo "not ok - $1: got '$2', not '$3'"; }; }
touch /etc/config/ddns
uci -q batch <<-U
	set ddns.six=service
	set ddns.six.service_name='cloudflare.com-v6'
	set ddns.six.use_ipv6='1'
	set ddns.four=service
	set ddns.four.service_name='cloudflare.com-v4'
	set ddns.ovh=service
	set ddns.ovh.service_name='ovh.com'
	commit ddns
U
sh "$1"
is "the upgrade ends well" "$?" 0
is "Cloudflare with IPv6 has a provider that is there" "$(uci -q get ddns.six.service_name)" cloudflare.com-v4
is "it stays IPv6" "$(uci -q get ddns.six.use_ipv6)" 1
is "OVH stays" "$(uci -q get ddns.ovh.service_name)" ovh.com
is "it is saved" "$(uci changes ddns)" ""
before=$(md5sum /etc/config/ddns)
sh "$1"
is "the next upgrade changes nothing" "$(md5sum /etc/config/ddns)" "$before"
exit "$failed"
