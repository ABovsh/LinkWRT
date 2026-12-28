# A router whose owner has set things up before MilkUI came (run.py, part "owner").
apk update >/dev/null 2>&1
apk add banip nlbwmon miniupnpd-nftables sqm-scripts >/tmp/apk.log 2>&1 || { tail -n 5 /tmp/apk.log; exit 1; }
uci set banip.global.ban_enabled=1
uci set banip.global.ban_autodetect=1
# This test tries SSH while the router starts, and gives up on a slow answer. banIP blocks an
# address for one such line. Its rule for the logins on the web page stays.
uci del_list banip.global.ban_logterm='Exit before auth from'
uci commit banip
echo '198.51.100.7' >> /etc/banip/banip.blocklist
/etc/init.d/banip enable
/etc/init.d/nlbwmon stop; /etc/init.d/nlbwmon disable
uci set upnpd.config.enabled=1; uci commit upnpd; /etc/init.d/miniupnpd enable
# GL.iNet's firmware has a dnsproxy like this: a service that is on, without /etc/config/dnsproxy
printf '#!/bin/sh /etc/rc.common\nUSE_PROCD=1\nSTART=18\nSTOP=89\nstart_service() { :; }\n' > /etc/init.d/dnsproxy
chmod +x /etc/init.d/dnsproxy
/etc/init.d/dnsproxy enable
echo '17 4 * * * /bin/true' >> /etc/crontabs/root
echo 'net.ipv4.tcp_keepalive_time=1234' > /etc/sysctl.d/77-owner.conf
uci set uhttpd.main.index_page='index.html home.html'
uci add_list uhttpd.main.ucode_prefix='/owner=/usr/share/ucode/owner.uc'
uci commit uhttpd
mkdir -p /mnt/usb-owner
echo ready
