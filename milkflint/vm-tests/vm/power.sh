# A power for each band, on simulated radios like those of the Flint 4: one phy
# with a radio for 2.4, 5 and 6 GHz. An MLO network has a link on two of them.
# It needs the kernel, iw and wifi-scripts of this firmware, so it runs last:
# the radios of the other tests are gone after it.

# power BAND: what the kernel uses for each network of 2, 5 or 6 GHz, "15 15"
power() {
	iw dev | awk -v band="$1" '
		{ for (i = 1; i < NF; i++) if ($i ~ /^\(?[0-9]+$/ && $(i + 1) ~ /^MHz\)?,?$/ && $(i - 1) !~ /^(width:|center[12]:)$/) mhz = substr($i, 1, 1) == "(" ? substr($i, 2) : $i }
		/txpower/ { b = mhz < 3000 ? 2 : mhz < 5950 ? 5 : 6; if (b == band) print int($2) }
	' | sort -u | tr '\n' ' ' | sed 's/ $//'
}
powers() { echo "$(power 2)/$(power 5)/$(power 6)"; }
radio() { uci show wireless | sed -n "s/^wireless\.\([^.=]*\)\.radio='$1'$/\1/p" | head -n 1; }
set_power() {
	if [ -n "$2" ]; then uci set "wireless.$1.txpower=$2"; else uci -q delete "wireless.$1.txpower"; fi
	uci commit wireless
}

wifi down
sleep 2
rmmod mac80211_hwsim
: >/etc/config/wireless
insmod mac80211_hwsim radios=1 multi_radio=1 mlo=1 channels=1
want "one phy has three radios" '[ "$(iw phy | grep -c "^Wiphy")" = 1 ] && iw phy | grep -q "Idx 2"' 10
wifi config
r2=$(radio 0) r5=$(radio 1) r6=$(radio 2)
want "each band has its own settings" '[ -n "$r2" ] && [ -n "$r5" ] && [ -n "$r6" ]' 10
while uci -q delete wireless.@wifi-iface[0]; do :; done
uci -q batch <<-X
	set wireless.$r2.band='2g'
	set wireless.$r2.channel='11'
	set wireless.$r2.htmode='HE20'
	set wireless.$r2.txpower='15'
	set wireless.$r5.band='5g'
	set wireless.$r5.channel='36'
	set wireless.$r5.htmode='EHT80'
	set wireless.$r5.txpower='16'
	set wireless.$r6.band='6g'
	set wireless.$r6.channel='37'
	set wireless.$r6.htmode='EHT80'
	set wireless.$r6.txpower='9'
X
for radio in "$r2" "$r5" "$r6"; do
	uci -q batch <<-X
		set wireless.$radio.country='US'
		set wireless.$radio.disabled='0'
		set wireless.ap_$radio=wifi-iface
		set wireless.ap_$radio.device='$radio'
		set wireless.ap_$radio.network='lan'
		set wireless.ap_$radio.mode='ap'
		set wireless.ap_$radio.ssid='Power $radio'
		set wireless.ap_$radio.encryption='sae'
		set wireless.ap_$radio.key='vm-test-1234'
	X
done
uci commit wireless
wifi up
want "each band has its own power" '[ "$(powers)" = 15/16/9 ]' 90
set_power "$r5" 14
wifi reload
want "a new power for 5 GHz leaves the other two alone" '[ "$(powers)" = 15/14/9 ]' 60
wifi up "$r2"
sleep 5
want "a restart of 2.4 GHz leaves the other two alone" '[ "$(powers)" = 15/14/9 ]' 60
uci -q batch <<-X
	set wireless.mlo=wifi-iface
	add_list wireless.mlo.device='$r5'
	add_list wireless.mlo.device='$r6'
	set wireless.mlo.mlo='1'
	set wireless.mlo.network='lan'
	set wireless.mlo.mode='ap'
	set wireless.mlo.ssid='Power MLO'
	set wireless.mlo.encryption='sae'
	set wireless.mlo.key='vm-test-1234'
	set wireless.mlo.ieee80211w='2'
	commit wireless
X
wifi reload
want "the MLO network is on the air" 'iw dev | grep -q "ssid Power MLO"' 90
want "each link of it has the power of its band" '[ "$(powers)" = 15/14/9 ]' 60
set_power "$r6" ""
wifi reload
want "6 GHz goes back to the highest, and the others stay" '[ "$(power 2)/$(power 5)" = 15/14 ] && [ "$(power 6)" -gt 9 ]' 60
for i in 0 1 2; do
	never "the RTS limit of radio $i is not changed" "[ -e /sys/kernel/debug/ieee80211/phy*/radio$i/radio_rts_threshold ] && ! grep -qxE '(-1|4294967295)' /sys/kernel/debug/ieee80211/phy*/radio$i/radio_rts_threshold"
done
