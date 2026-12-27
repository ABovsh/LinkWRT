#!/bin/ash
# The time limit for a command (features/watch/bin/limit), on any OpenWrt.
limit=/usr/libexec/milkflint/limit
failed=0
check() { if eval "$2"; then echo "ok - $1"; else echo "not ok - $1"; failed=1; fi; }
now() { cut -d. -f1 /proc/uptime; }
start=$(now)
check 'it gives the answer' '[ "$($limit 20 echo "a b")" = "a b" ]'
check 'and the exit code' '$limit 20 sh -c "exit 3"; [ $? = 3 ]'
check 'nobody waits for the limit' '[ $(( $(now) - start )) -lt 5 ]'
check 'a command that hangs is stopped' '! $limit 1 sleep 30 && [ $(( $(now) - start )) -lt 12 ]'
exit $failed
