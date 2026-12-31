#!/bin/sh
# Makes the OpenWrt image that a test runs in:
#   milkflint/router-tests/image.sh TARGET NAME
# TARGET is a stage of the Dockerfile. OPENWRT=25.12.0 takes another version of OpenWrt.
# With KEPT=FILE the image comes from that file, and is written to it when it is not there: the
# workflows keep it between runs. All of their jobs used to download the same packages at the same
# time, and one connection that OpenWrt's server cut stopped a release.
set -eu
target=$1 name=$2
here=$(cd "$(dirname "$0")" && pwd)

if [ -s "${KEPT:-}" ]; then
	docker load -q -i "$KEPT" >&2
	docker tag "milkflint-kept-$target" "$name"
	exit 0
fi

build() {
	# a download can also hang, and OpenWrt's server can be slow: 40 kB/s on 2026-12-31
	timeout 900 docker build -q -t "$name" ${1:+--build-arg "OPENWRT=$1"} --target "$target" - <"$here/Dockerfile" >&2
}
try=1
until build "${OPENWRT:-}"; do
	if [ $try -ge 2 ]; then
		# OpenWrt builds its packages again now and then, and one that fails is gone until the next
		# time: on 2026-12-27 that was Samba. The newest OpenWrt then has it.
		[ "$target" = disk ] || exit 1
		echo "The release of OpenWrt lacks a package. The tests run in the newest OpenWrt." >&2
		build SNAPSHOT || exit 1
		break
	fi
	echo "The image did not build. Try $((try + 1)) of 2 in $((try * 15)) seconds." >&2
	sleep $((try * 15))
	try=$((try + 1))
done
[ -n "${KEPT:-}" ] || exit 0
mkdir -p "$(dirname "$KEPT")"
docker tag "$name" "milkflint-kept-$target"
docker save "milkflint-kept-$target" | gzip -1 >"$KEPT.part"
mv "$KEPT.part" "$KEPT"
