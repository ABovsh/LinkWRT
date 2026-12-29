#!/bin/ash
# On the new image, run with ash and the IPv4 address of a peer that
# answers ping. Leave Multi-WAN off. Set up two tracked IPv4 lines with
# different priorities in the default policy first.
umask 077
exec 9>/tmp/mwan3-failover.lock
flock -n 9 || exit 1
exec >/tmp/mwan3-failover.log 2>&1
fail() { echo "FAIL $1"; exit 1; }
quiet() { "$@" >/dev/null 2>&1 9>&-; }
peer=$1
online() {
	ip route get "$peer" | grep -q 'table 52' && ping -c 1 -W 4 "$peer"
}
rules() {
	iptables -t nat -S ts-postrouting | grep -q -- '-j MASQUERADE' &&
		iptables -t mangle -S PREROUTING | grep -q -- 'CONNMARK --restore-mark' &&
		iptables -t mangle -S OUTPUT | grep -q -- 'CONNMARK --save-mark'
}
active() {
	iptables -t mangle -S "mwan3_policy_$policy" 2>/dev/null |
		awk -F'"' '/--comment ".* [0-9]+ [0-9]+"/ {split($2,a," "); print a[1]}'
}

echo "Checking the private connection before starting Multi-WAN"
quiet service mwan3 enabled && fail "Multi-WAN starts at boot"
quiet pidof mwan3track mwan3rtmon && fail "Multi-WAN is already running"
iptables -t mangle -S 2>/dev/null | grep -q mwan3 && fail "Multi-WAN rules already present"
quiet rules || fail "Masquerade or connection marks are missing"
case "$peer" in ''|*[!0-9.]*) fail "Give the peer's IPv4 address" ;; esac
quiet online || fail "No reachable peer"
policy=$(uci -q get mwan3.default_rule_v4.use_policy)
[ -n "$policy" ] || fail "No default IPv4 policy"

# The timer owns its session so it survives a lost SSH connection.
setsid sh -c 'sleep 210; echo "FAIL timed out, stopping Multi-WAN"
	timeout -k 5 30 service mwan3 stop >/dev/null 2>&1' </dev/null 9>&- &
undo=$!
kill -0 "$undo" || fail "Could not start the timer"
restore() {
	quiet timeout -k 5 30 service mwan3 stop || fail "Could not stop Multi-WAN"
	iptables -t mangle -S 2>/dev/null | grep -q mwan3 && fail "Multi-WAN rules remain"
	quiet rules && quiet online || fail "The peer did not recover"
	kill -TERM -"$undo" 2>/dev/null || fail "Timer expired"
	wait "$undo" 2>/dev/null
	echo "Multi-WAN stopped and peer reachable"
}
trap 'restore' EXIT
trap 'exit 1' HUP INT TERM
quiet timeout -k 5 25 service mwan3 start || fail "Could not start Multi-WAN"
for n in $(seq 20); do
	lines=$(timeout -k 1 2 mwan3 interfaces 2>/dev/null 9>&- | awk '$4=="online" {print $2}')
	[ "$(echo "$lines" | wc -w)" -ge 2 ] && break
	sleep 1
done
[ "$(echo "$lines" | wc -w)" -ge 2 ] || fail "Fewer than two lines online"
iptables -t mangle -S OUTPUT 2>/dev/null | grep -q -- '-j mwan3_hook' || fail "Missing Multi-WAN output rules"
quiet rules && quiet online || fail "Peer unreachable with Multi-WAN on"
first=$(active)
[ -n "$first" ] && [ "$(echo "$first" | wc -w)" = 1 ] || fail "Expected one preferred line"
echo "Both services work, taking the preferred line out of the policy"
quiet timeout -k 5 20 mwan3 ifdown "$first" || fail "Could not take the line out"
sleep 5
second=$(active)
[ -n "$second" ] && [ "$second" != "$first" ] && [ "$(echo "$second" | wc -w)" = 1 ] || fail "No change of line"
echo "$lines" | grep -Fxq "$second" || fail "The backup line was not online"
quiet rules && quiet online || fail "Peer unreachable on the backup line"
echo "The policy changed lines and the peer answered"
trap - EXIT
restore
echo PASS
