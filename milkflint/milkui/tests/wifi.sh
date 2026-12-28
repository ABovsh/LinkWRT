# A router with one radio, and the wpad that OpenWrt ships (run.py, part "wifi").
apk update >/dev/null 2>&1
apk add kmod-mac80211-hwsim wpad-basic-mbedtls iwinfo >/tmp/apk.log 2>&1 || { tail -n 5 /tmp/apk.log; exit 1; }
rmmod mac80211_hwsim 2>/dev/null
echo 'mac80211_hwsim radios=1' > /etc/modules.d/mac80211-hwsim
insmod mac80211_hwsim radios=1
sleep 3
wifi config
uci -q delete wireless.radio0.disabled
uci -q delete wireless.default_radio0.disabled
uci set wireless.radio0.country=DK
uci commit wireless
wifi reload
echo ready
