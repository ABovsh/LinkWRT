# A simple access point, as the wiki of OpenWrt describes it (run.py, part "ap"): one network, its
# address from the main router, and no DHCP, firewall, or DNS of its own.
uci -q delete network.wan
uci -q delete network.wan6
uci set network.lan.proto=dhcp
uci -q delete network.lan.ipaddr
uci -q delete network.lan.netmask
uci -q delete network.lan.ip6assign
uci set network.lan.defaultroute=0
uci set network.lan.peerdns=0
uci set network.service.gateway=10.9.0.2
uci add_list network.service.dns=10.9.0.3
uci commit network
for service in dnsmasq odhcpd firewall; do /etc/init.d/$service disable; /etc/init.d/$service stop; done >/dev/null 2>&1
/etc/init.d/network restart >/dev/null 2>&1
echo ready
