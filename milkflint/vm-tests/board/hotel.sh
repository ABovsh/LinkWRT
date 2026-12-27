# Runs on a virtual board with three radios (RADIOS=3 board.sh start …): a hotel in a network
# namespace of its own, on the third radio. It answers every name with its login page. pages.mjs
# uses it for the part "travel".
uci -q delete wireless.radio2; uci -q delete wireless.default_radio2; 
for r in 0 1; do uci set wireless.radio$r.band=2g; uci set wireless.radio$r.channel=$((r * 5 + 1)); uci set wireless.radio$r.htmode=HE20; uci set wireless.radio$r.country=DK; done
uci set wireless.default_radio0.disabled=0; uci set wireless.default_radio0.ssid=Home; uci commit wireless; wifi reload; sleep 3
for i in $(iw dev | sed -n '/phy#2/,/phy#/s/.*Interface //p'); do iw dev $i del; done
ip netns add hotel; iw phy phy2 set netns name /run/netns/hotel || iw phy phy2 set netns name hotel
N="ip netns exec hotel"
$N iw phy phy2 interface add hot0 type managed; $N ip link set lo up
cat >/tmp/hotel.conf <<X
interface=hot0
driver=nl80211
ssid=Grand Hotel
hw_mode=g
channel=6
X
$N hostapd -B /tmp/hotel.conf >/tmp/hostapd.log 2>&1; tail -2 /tmp/hostapd.log
$N ip addr add 10.5.0.1/24 dev hot0
$N ip addr add 198.51.100.90/32 dev lo
mkdir -p /tmp/hotel/cgi-bin /tmp/internet; echo success >/tmp/internet/success.txt
printf '#!/bin/sh\nprintf "Status: 302 Found\\r\\nLocation: http://10.5.0.1/login\\r\\n\\r\\n"\n' >/tmp/hotel/cgi-bin/portal; chmod +x /tmp/hotel/cgi-bin/portal; echo '<h1>Grand Hotel</h1>' >/tmp/hotel/login
$N uhttpd -h /tmp/hotel -p 10.5.0.1:80 -E /cgi-bin/portal
$N uhttpd -h /tmp/internet -p 198.51.100.90:80
$N dnsmasq -C /dev/null -R -h -u root -i hot0 -F 10.5.0.50,10.5.0.99,1h -O 3,10.5.0.1 -O 6,10.5.0.1 -A /#/10.5.0.1 -x /tmp/hotel.pid -l /tmp/hotel.leases
# the hotel can disturb the home while it starts
wifi up radio0; sleep 8
