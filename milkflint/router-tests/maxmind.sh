#!/bin/sh
# The account of MaxMind (issue 165 of MilkFlint4): the real plugin saves it, and the real
# download script logs in with it at a stand-in for MaxMind, which is a curl of our own.
# run-plugins.sh starts this in a container, so ubusd and rpcd run already.
failed=0
expect() {
	[ "$3" = "$2" ] && { echo "ok - maxmind: $1"; return; }
	failed=1
	echo "not ok - maxmind: $1: got '$3', not '$2'"
}
set_key() { ubus call milkflint.firewalllog set_key "$1" | jsonfilter -e @.ok -e @.error | tr '\n' ' ' | sed 's/ $//'; }
KEY=/etc/milkflint/maxmind.key ACCOUNT=/etc/milkflint/maxmind.account
rm -f $KEY $ACCOUNT

expect "an account without a key is not enough" "false key" "$(set_key '{"key":"","account":"42"}')"
expect "both are saved" true "$(set_key '{"key":"abc_123","account":" 42 "}')"
expect "for root only" "-rw------- -rw-------" "$(ls -l $KEY $ACCOUNT | cut -c1-10 | tr '\n' ' ' | sed 's/ $//')"
expect "the page gets the account" 42 "$(ubus call milkflint.firewalllog status | jsonfilter -e @.account)"
expect "and never the key" 0 "$(ubus call milkflint.firewalllog status | grep -c abc_123)"
expect "an account that is no number is refused" "false account" "$(set_key '{"key":"abc_123","account":"4\"2"}')"
expect "one with a second line too" "false account" "$(set_key '{"key":"abc_123","account":"42\nurl=x"}')"
expect "a bad key leaves the saved one" "false key abc_123" "$(set_key '{"key":"a b","account":"43"}') $(cat $KEY)"
expect "a new account keeps the key" "true 43 abc_123" "$(set_key '{"key":"","account":"43"}') $(cat $ACCOUNT) $(cat $KEY)"

# what MaxMind gets, and its answer
bin=/tmp/maxmind-bin
mkdir -p $bin /tmp/geo/GeoLite2
cat >$bin/curl <<'X'
#!/bin/sh
cp "$2" /tmp/maxmind-asked
echo "$*" >/tmp/maxmind-command
printf %s "$(cat /tmp/maxmind-code)"
[ "$(cat /tmp/maxmind-code)" = 200 ] || exit 22
out=$(sed -n 's/^output = "\(.*\)"$/\1/p' "$2")
case "$out" in
	*country.tar.gz) cp /tmp/geo/country.tar.gz "$out" ;;
	*asn.tar.gz) cp /tmp/geo/asn.tar.gz "$out" ;;
	*) exit 22 ;;
esac
X
chmod 755 $bin/curl
echo country >/tmp/geo/GeoLite2/GeoLite2-Country.mmdb
echo asn >/tmp/geo/GeoLite2/GeoLite2-ASN.mmdb
tar -czf /tmp/geo/country.tar.gz -C /tmp/geo GeoLite2/GeoLite2-Country.mmdb
tar -czf /tmp/geo/asn.tar.gz -C /tmp/geo GeoLite2/GeoLite2-ASN.mmdb
# download ANSWER: "state message"
download() {
	echo "$1" >/tmp/maxmind-code
	PATH=$bin:$PATH sh /usr/libexec/milkflint/maxmind-geo >/dev/null 2>&1
	jsonfilter -i /tmp/log-viewer/geoip-update.status -e @.state
}
message() { jsonfilter -i /tmp/log-viewer/geoip-update.status -e @.message; }
asked() { grep -cF "$1" /tmp/maxmind-asked; }

expect "a wrong login" failed "$(download 401)"
expect "says what to check" 1 "$(message | grep -c 'the account ID and the license key')"
expect "too many downloads" "failed 1" "$(download 429) $(message | grep -c '30 downloads a day')"
expect "it logs in with both" 1 "$(asked 'user = "43:abc_123"')"
expect "at the address of now" 1 "$(asked 'https://download.maxmind.com/geoip/databases/GeoLite2-Country/download?suffix=tar.gz')"
expect "the key is not in the address" 0 "$(asked license_key)"
expect "and not on the command line" 0 "$(grep -c abc_123 /tmp/maxmind-command)"
rm -f /usr/share/GeoIP/GeoLite2-Country.mmdb
download 200 >/dev/null
expect "a good login installs the database" country "$(cat /usr/share/GeoIP/GeoLite2-Country.mmdb 2>&1)"

rm -f $ACCOUNT
expect "a key alone, from an older version" failed "$(download 401)"
expect "tries the address of before" 1 "$(asked 'license_key=abc_123')"
expect "and says that the account is missing" 1 "$(message | grep -c 'Save your account ID too')"
expect "both empty removes both" "true gone" "$(set_key '{"key":"","account":""}') $([ -e $KEY ] || [ -e $ACCOUNT ] || echo gone)"
rm -rf $bin /tmp/geo /tmp/maxmind-* /usr/share/GeoIP/GeoLite2-Country.mmdb /usr/share/GeoIP/GeoLite2-ASN.mmdb
exit "$failed"
