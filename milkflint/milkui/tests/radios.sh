# A router with three radios, one for each band (run.py, part "radios").
apk update >/dev/null 2>&1
apk add kmod-mac80211-hwsim wpad-basic-mbedtls iwinfo >/tmp/apk.log 2>&1 || { tail -n 5 /tmp/apk.log; exit 1; }
rmmod mac80211_hwsim 2>/dev/null
echo 'mac80211_hwsim radios=3' > /etc/modules.d/mac80211-hwsim
insmod mac80211_hwsim radios=3
sleep 3
wifi config
n=0
for band in 2g:1:HE20 5g:36:HE80 6g:37:HE80; do
	rest=${band#*:}
	uci -q delete wireless.radio$n.disabled
	uci -q delete wireless.default_radio$n.disabled
	uci set wireless.radio$n.band=${band%%:*}
	uci set wireless.radio$n.channel=${rest%%:*}
	uci set wireless.radio$n.htmode=${rest#*:}
	uci set wireless.radio$n.country=DK
	n=$((n + 1))
done
uci set wireless.default_radio2.encryption=sae
uci set wireless.default_radio2.key=milk-and-cookies
uci commit wireless
wifi reload
echo ready
