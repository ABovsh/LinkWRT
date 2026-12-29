# Pages: data-statistics traffic-flow
# What counts and records by itself, from the first start.
check() {
	want "Data Usage counts" 'running nlbwmon && enabled nlbwmon'
	want "Live Traffic sees the connection of a device" "at_home curl -s -m 5 http://$WEB/cgi-bin/ip; conntrack=\$(cat /proc/net/nf_conntrack); echo \"\$conntrack\" | grep -q 'src=$HOME_IP'"
	# no real station here: an access point that says the laptop is on it
	cat >/tmp/ap.uc <<-X
		import * as uloop from 'uloop';
		import { connect } from 'ubus';
		uloop.init();
		const bus = connect();
		bus.publish('hostapd.vm-ap0', { get_clients: { args: {}, call: (req) => req.reply({ clients: { '$LAPTOP_MAC': {} } }) } });
		uloop.run();
	X
	ucode /tmp/ap.uc >/dev/null 2>&1 &
	ap=$!
	band() { echo "$seen" | jsonfilter -e "@.devices[@.mac='$1'].band"; }
	want "and which device is on Wi-Fi" 'seen_as >/dev/null; seen_as laptop >/dev/null; seen=$(ubus -t 60 call milkflint.trafficflow snapshot "{}"); echo "laptop $(band $LAPTOP_MAC), home $(band $HOME_MAC)"; [ "$(band $LAPTOP_MAC)/$(band $HOME_MAC)" = 5g/lan ]'
	kill "$ap"
}
