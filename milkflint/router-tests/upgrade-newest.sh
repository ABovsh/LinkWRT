# Upgrade: the newest release, with a small GitHub of its own that lies, breaks off, and is slow.
mkdir -p /var/run/ubus /var/lock /tmp/run /tmp/sysinfo; echo glinet,gl-be14000 > /tmp/sysinfo/board_name
echo "DISTRIB_RELEASE='4.0.1'" > /etc/openwrt_release
fails=0; ok() { if [ "$2" = "$3" ]; then echo "ok $1"; else echo "FAIL $1: wanted [$2], got [$3]"; fails=1; fi; }
# a small internet of its own: GitHub's answer, and a slow image
head -c 3000000 /dev/urandom > /tmp/real; SUM=$(sha256sum /tmp/real | cut -d' ' -f1); SIZE=3000000
cat > /usr/bin/curl <<C
#!/bin/sh
case "\$*" in
*api.github.com*) cat /tmp/answer; [ -s /tmp/answer ];;
*) while [ \$# -gt 1 ]; do [ "\$1" = -o ] && out=\$2; shift; done; head -c 1000000 /tmp/real > \$out; sleep \$(cat /tmp/slow); [ -e /tmp/broken ] && exit 18; cat /tmp/real > \$out;;
esac
C
chmod +x /usr/bin/curl
N=linkwrt-9.9.9-gl-be14000-squashfs-sysupgrade.bin
answer() { cat > /tmp/answer <<J
[{"tag_name":"v10.0.0-gl-mt6000","assets":[{"name":"linkwrt-10.0.0-gl-mt6000-squashfs-sysupgrade.bin","size":1,"digest":"sha256:$SUM","browser_download_url":"https://github.com/REFFIXX/LinkWRT/releases/download/v10.0.0-gl-mt6000/linkwrt-10.0.0-gl-mt6000-squashfs-sysupgrade.bin"}]},{"tag_name":"${1:-v9.9.9}","prerelease":${PRE:-false},"assets":[{"name":"sha256sums.txt","digest":"sha256:$SUM","size":1,"browser_download_url":"https://github.com/REFFIXX/LinkWRT/releases/download/v9.9.9/sha256sums.txt"},{"name":"${2:-$N}","size":${3:-$SIZE},"digest":"${4-sha256:$SUM}","browser_download_url":"${5:-https://github.com/REFFIXX/LinkWRT/releases/download/v9.9.9/$N}"}]}]
J
}
/sbin/ubusd & sleep 1; /sbin/rpcd & sleep 2
u() { m=$1; shift; ubus -t 40 call milkflint.upgrade $m "$@"; }
g() { u $1 | jsonfilter -e "@.$2"; }
wait_end() { for i in $(seq 30); do [ "$(g fetch_status busy)" = false ] && return; sleep 1; done; }
echo 1 > /tmp/slow; answer
ok "a newer one, with an image" "true $N" "$(u newest | jsonfilter -e @.newer -e @.image.name | tr '\n' ' ' | sed 's/ $//')"
R=v9.9.9-gl-be14000; answer $R $N $SIZE sha256:$SUM https://github.com/REFFIXX/LinkWRT/releases/download/$R/$N
ok "a release of this router alone" "true 9.9.9" "$(u newest | jsonfilter -e @.newer -e @.version | tr '\n' ' ' | sed 's/ $//')"
PRE=true; answer; ok "a beta is not offered" false "$(g newest newer)"; PRE=false
echo glinet,gl-mt3000 > /tmp/sysinfo/board_name; answer; ok "only other routers have a new one" "false 4.0.1" "$(u newest | jsonfilter -e @.newer -e @.version | tr '\n' ' ' | sed 's/ $//')"
echo glinet,gl-be14000 > /tmp/sysinfo/board_name; answer
echo 4 > /tmp/slow
ok "it starts" true "$(g fetch_newest started)"
ok "a second page goes on with it" true "$(g fetch_newest started)"
echo mine > /tmp/firmware.bin; u check > /dev/null; sleep 6
ok "a file of the person is not replaced later" mine "$(cat /tmp/firmware.bin)"
ok "no half image is left" "" "$(ls /tmp/firmware.bin.part 2>/dev/null)"
ok "nothing runs any more" "" "$(ps w | grep '[f]etch-image')"
rm /tmp/firmware.bin; u fetch_newest > /dev/null
echo mine > /tmp/firmware.bin
ok "no install while another one is on its way" false "$(u start '{"keep":true,"force":true}' | jsonfilter -e @.started)"
wait_end; ok "it arrives" "true $SUM" "$(g fetch_status done) $(sha256sum /tmp/firmware.bin | cut -d' ' -f1)"
echo 20 > /tmp/slow; u fetch_newest > /dev/null
ok "one that is here is not fetched again" "false true" "$(g fetch_status busy) $(g fetch_status done)"
u discard > /dev/null; echo 1 > /tmp/slow; touch /tmp/broken; u fetch_newest > /dev/null; wait_end
ok "a line that breaks is said" 1 "$(g fetch_status error | grep -c 'did not arrive')"; rm /tmp/broken
ok "and leaves nothing" "" "$(ls /tmp/firmware.bin* 2>/dev/null)"
answer v9.9.9 $N 3000000 sha256:$(echo | sha256sum | cut -d' ' -f1); u fetch_newest > /dev/null; wait_end
ok "a wrong checksum" 1 "$(g fetch_status error | grep -c checksum)"
answer v9.9.9 $N 99999999999999; ok "no room in the memory" 1 "$(g fetch_newest error | grep -c 'MB is free')"
answer v4.0.1; ok "the same version" "You have the newest version." "$(g fetch_newest error)"
answer v3.2.13; ok "an older one" "You have the newest version." "$(g fetch_newest error)"
for bad in "v9.9.9 a;reboot-gl-be14000-squashfs-sysupgrade.bin" "v9.9.9;reboot $N" "v9.9.9 $N 1 md5:1" "v9.9.9 $N 1 sha256:$SUM https://example.com/$N" "v9.9.9 linkwrt-9.9.9-gl-mt6000-squashfs-sysupgrade.bin" "v9.9.9 linkwrt-9.9.8-gl-be14000-squashfs-sysupgrade.bin" "v9.9.9 linkwrt-9.9.9-gl-be14000-squashfs-factory.bin" "v9.9.9 milkflint4-9.9.9-glinet_gl-be14000-squashfs-sysupgrade.bin" "v9.9.9-beta1 $N"; do answer $bad; ok "no image from: $(echo "$bad" | cut -c1-50)" "false" "$(g fetch_newest started)"; done
for v in "4.0.0-beta1 v4.0.0 true" "4.0.0-beta2 v3.2.13 false" "4.0.0 v4.0.0 false" "3.2.13 v4.0.0 true"; do set -- $v; echo "DISTRIB_RELEASE='$1'" > /etc/openwrt_release; V=linkwrt-${2#v}-gl-be14000-squashfs-sysupgrade.bin; answer $2 $V 1 sha256:$SUM https://github.com/REFFIXX/LinkWRT/releases/download/$2/$V; ok "$1 to $2" "$3" "$(g newest newer)"; done
: > /tmp/answer; ok "no answer" 1 "$(g newest error | grep -c 'does not answer')"
for t in '[]' 'null' '{"tag_name":7}' '[{"tag_name":7},null,7]' '[{"tag_name":"v9.9.9","assets":7}]' '[{"tag_name":"v9.9.9","assets":[null,7,{}]}]' '<html>'; do echo "$t" > /tmp/answer; ok "strange answer $t" false "$(g fetch_newest started)"; done
echo $$ > /tmp/milkflint-fetch.pid; ok "the number of another program" false "$(g fetch_status busy)"
exit $fails
