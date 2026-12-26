#!/usr/bin/env python3
"""Install MilkUI on a plain OpenWrt and see that it is a good guest.

    python3 run.py APK [NEXT-APK] [--machine x86|mips|arm] [--part guest|owner|pages|wifi|ap] [--images FOLDER]

The machine is an untouched OpenWrt of images.txt in QEMU. Parts:
  guest   nothing of the router changes with the install, a restart, the other start page, an
          update, and the removal
  owner   the same on a router whose owner has other packages set up
  pages   every page opens without an error, and the pages save (pages.mjs, features.txt)
  wifi    the same on a router with one radio and the basic wpad
  ap      the same on a simple access point: one network, no DHCP, no firewall
"""

from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
USUAL = "index_page 'index.html index.htm default.html default.htm'"
PASSWORD = "vm-test-password"
MACHINES = {"x86": (4, 256), "mips": (2, 128), "arm": (2, 256)}  # network cards, MB of memory
failed = 0


def check(text: str, good: bool, more: str = "") -> bool:
    global failed
    print(f"{'ok' if good else 'not ok'} - {text}" + (f"\n    {more}" if more and not good else ""), flush=True)
    failed += not good
    return good


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def fetch(machine: str, images: Path) -> None:
    """The images of images.txt, checked, where they are not there yet."""
    images.mkdir(parents=True, exist_ok=True)
    for line in (HERE / "images.txt").read_text().splitlines():
        if line.startswith("#") or not line.startswith(f"{machine}."):
            continue
        name, digest, url = line.split()
        if (images / name).exists():
            continue
        with urllib.request.urlopen(url, timeout=60) as answer:
            data = answer.read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise SystemExit(f"{url} is not the file of images.txt")
        if url.endswith(".gz"):
            # OpenWrt's images have some bytes after the end, which gzip.decompress refuses
            data = zlib.decompressobj(31).decompress(data)
        (images / name).write_bytes(data)
        if name == "mips.img":
            # as small as its files: room for a package
            os.truncate(images / name, 300 << 20)
            subprocess.run(["e2fsck", "-fy", images / name], capture_output=True)
            subprocess.run(["resize2fs", images / name], check=True, capture_output=True)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args):
        return None


class Router:
    def __init__(self, machine: str, images: Path, work: Path):
        self.machine, self.work = machine, work
        self.nics, self.memory = MACHINES[machine]
        self.slow = 1 if machine == "x86" and os.access("/dev/kvm", os.W_OK) else 6
        self.ssh_port, self.web_port = free_port(), free_port()
        self.key = work / "key"
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", self.key], check=True)
        self.disk = work / "disk.img"
        shutil.copyfile(images / f"{machine}.img", self.disk)
        self.kernel = images / f"{machine}.kernel"
        self.process = None

    def start(self) -> None:
        nic = "pcnet" if self.machine == "mips" else "virtio-net-pci"
        net: list = []
        for i in range(self.nics + 1):
            option = f"user,id=n{i}"
            # the last one is only to reach the machine, whatever happens to its own network
            if i == self.nics:
                option += f",net=10.9.0.0/24,hostfwd=tcp:127.0.0.1:{self.ssh_port}-10.9.0.9:22,hostfwd=tcp:127.0.0.1:{self.web_port}-10.9.0.9:80"
            elif i == 0:
                option += ",net=192.168.1.0/24,host=192.168.1.250,restrict=on"
            net += ["-netdev", option, "-device", f"{nic},netdev=n{i},mac=52:54:00:00:00:{i + 1:02x},romfile="]
        fast = ["-accel", "kvm", "-cpu", "host"] if self.slow == 1 else ["-accel", "tcg"]
        base = {
            "x86": ["qemu-system-x86_64", *fast, "-smp", "2", "-drive", f"file={self.disk},format=raw,if=virtio"],
            "mips": ["qemu-system-mipsel", "-M", "malta", "-cpu", "24Kc", "-kernel", self.kernel, "-drive", f"file={self.disk},format=raw", "-append", "root=/dev/sda console=ttyS0"],
            "arm": ["qemu-system-aarch64", "-M", "virt", "-cpu", "cortex-a53", "-smp", "4", "-accel", "tcg,thread=multi", "-kernel", self.kernel, "-drive", f"file={self.disk},format=raw,if=virtio", "-append", "root=/dev/vda rootwait console=ttyAMA0"],
        }[self.machine]
        self.console = self.work / "console"
        self.console.unlink(missing_ok=True)
        rest = ["-m", self.memory, "-display", "none", "-vga", "none", "-monitor", "none", "-chardev", f"socket,id=con,path={self.console},server=on,wait=off", "-serial", "chardev:con"]
        with open(self.work / "qemu.log", "w") as log:
            self.process = subprocess.Popen([str(x) for x in [*base, *rest, *net]], stderr=log)

    def stop(self) -> None:
        if self.process:
            self.process.kill()
            self.process.wait()

    def first_setup(self) -> None:
        """A key for ssh and the extra network, typed on the console. All else stays as OpenWrt ships it."""
        con = socket.socket(socket.AF_UNIX)
        for _ in range(60):
            try:
                con.connect(str(self.console))
                break
            except OSError:
                if self.process.poll() is not None:
                    break
                time.sleep(0.5)
        else:
            raise SystemExit("The machine has no console")
        if self.process.poll() is not None:
            raise SystemExit("The machine did not start: " + (self.work / "qemu.log").read_text())
        con.settimeout(1)
        seen = ""

        def until(pattern: str, seconds: float) -> bool:
            nonlocal seen
            end = time.time() + seconds
            while time.time() < end:
                try:
                    seen += con.recv(65536).decode("utf8", "replace")
                except TimeoutError:
                    con.sendall(b"\n")
                if re.search(pattern, seen):
                    return True
            return False

        if not until(r"root@[^ ]*:[^ ]*# ", 60 * self.slow):
            raise SystemExit("OpenWrt did not start:\n" + seen[-1500:])
        time.sleep(4 * self.slow)
        for line in (
            f"echo '{Path(str(self.key) + '.pub').read_text().strip()}' > /etc/dropbear/authorized_keys",
            f"uci set network.service=interface; uci set network.service.device=eth{self.nics}; uci set network.service.proto=static; uci set network.service.ipaddr=10.9.0.9/24; uci commit network",
            "uci set firewall.service=zone; uci set firewall.service.name=service; uci add_list firewall.service.network=service; uci set firewall.service.input=ACCEPT; uci set firewall.service.output=ACCEPT; uci commit firewall",
            f"printf '{PASSWORD}\\n{PASSWORD}\\n' | passwd; /etc/init.d/network restart; /etc/init.d/firewall restart; echo DO''NE",
        ):
            seen = ""
            con.sendall(line.encode() + b"\n")
            time.sleep(0.6)
        until("DONE", 60 * self.slow)
        con.close()
        self.wait()

    def sh(self, command: str, data: bytes | None = None, seconds: int = 100) -> str:
        run = subprocess.run(
            ["ssh", "-q", "-p", str(self.ssh_port), "-i", self.key, "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null", "-o", "ConnectTimeout=5", "root@127.0.0.1", command],
            input=data, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=seconds * self.slow,
        )
        return run.stdout.decode("utf8", "replace").strip()

    def wait(self) -> None:
        for _ in range(60 * self.slow):
            try:
                if self.sh("[ -z \"$(uci -q get system.@system[0].hostname)\" ] || echo up", seconds=8) == "up":
                    return
            except subprocess.TimeoutExpired:
                pass
            time.sleep(1)
        raise SystemExit("the router does not answer")

    def settle(self) -> None:
        """Until the services of the start have run (OpenWrt's 'done' is the last)."""
        # quiet for eight seconds in a row: a slow router loads its firewall in more than one go
        busy = "[/]etc/rc.d/S\\|[r]c.common\\|[f]w4\\|[f]irewall4\\|[h]otplug-call"
        self.sh(f"i=0; q=0; while [ $i -lt 240 ] && [ $q -lt 8 ]; do if ps w | grep -q '{busy}'; then q=0; else q=$((q+1)); fi; sleep 1; i=$((i+1)); done")
        self.sh("i=0; while [ -x /etc/init.d/banip ] && [ $i -lt 60 ] && ! /etc/init.d/banip status 2>/dev/null | grep -q 'status.*active'; do sleep 1; i=$((i+1)); done; [ ! -x /etc/init.d/banip ] || sleep 8")

    def restart(self) -> None:
        before = self.sh("cat /proc/sys/kernel/random/boot_id")
        self.sh("sync; reboot")
        for _ in range(90 * self.slow):
            time.sleep(1)
            try:
                now = self.sh("cat /proc/sys/kernel/random/boot_id", seconds=6)
                if re.fullmatch(r"[0-9a-f-]{36}", now) and now != before:
                    break
            except subprocess.TimeoutExpired:
                continue
        else:
            raise SystemExit("the router did not come back after a restart")
        self.settle()

    def web(self, path: str) -> tuple[int, str, str]:
        """Status, where it leads to, and the text."""
        opener = urllib.request.build_opener(NoRedirect)
        for _ in range(20):
            try:
                with opener.open(f"http://127.0.0.1:{self.web_port}{path}", timeout=20) as r:
                    return r.status, "", r.read().decode("utf8", "replace")
            except urllib.error.HTTPError as e:
                return e.code, e.headers.get("Location") or "", e.read().decode("utf8", "replace")
            except OSError:
                time.sleep(1)
        return 0, "", ""

    def install(self, apk: Path) -> str:
        self.sh("cat > /tmp/milkui.apk", apk.read_bytes())
        out = self.sh("apk update >/dev/null 2>&1; apk add --allow-untrusted /tmp/milkui.apk 2>&1; echo status $?; rm /tmp/milkui.apk", seconds=170)
        time.sleep(5 * self.slow)
        return out

    def state(self) -> dict[str, str]:
        """All that belongs to the owner, as text for each subject."""
        out = self.sh(
            r"""
            for f in /etc/config/*; do n=${f##*/}; [ $n = milkui ] || { echo "@@config $n"; uci export $n; }; done
            echo "@@files"; find /etc /root /www/index.html /www/cgi-bin/luci /lib/preinit /lib/upgrade -type f ! -path '/etc/config/*' ! -path '*milkui*' | grep -vE '^/etc/(apk/|passwd|shadow|group|urandom.seed)|^/etc/board.json' | sort | xargs sha256sum
            echo "@@start"; ls /etc/rc.d | grep -v milkui
            echo "@@accounts"; cat /etc/passwd /etc/group | grep -v adguardvpn
            echo "@@cron"; cat /etc/crontabs/* 2>/dev/null
            echo "@@firewall"; nft -s list ruleset | sed 's/counter packets [0-9]* bytes [0-9]*/counter/; s/ # handle .*//' | grep -v 'expires'
            echo "@@kernel"; sysctl -a 2>/dev/null | grep -E '^net\.(core|ipv4|ipv6|netfilter)' | grep -vE 'nf_conntrack_count|random|_id |stable_secret|dentry|netdev_rss_key|tcp_fastopen_key|inode-nr|hop_limit|mtu|fib_info|base_reachable|error_|file-nr'
            echo "@@network"; ip addr | sed 's/^[0-9]*: //' | grep -vE 'valid_lft|dynamic'; ip rule; ip route | sort; ls /sys/class/net/br-lan/brif
            echo "@@programs"; ps w | awk 'NR>1 && $3 != "0" {$1=$2=$3=$4=""; print}' | sed 's/^ *//' | grep -vE '^(\{|\[|ps |awk|sed|grep|sort|ash|-ash|sh |dropbear|/usr/sbin/dropbear|flock |utpl |nft |/usr/sbin/nft |sleep|udhcpc|/bin/ash|/bin/login|/usr/sbin/uhttpd|ubus call network.interface)|milkui|sshd|xargs' | sort -u
            """,
            seconds=60,
        )
        parts = {}
        for part in out.split("@@")[1:]:
            name, _, text = part.partition("\n")
            parts[name.strip()] = text.strip()
        return parts


def same(text: str, before: dict[str, str], now: dict[str, str], ours: bool) -> None:
    """ours: MilkUI is there, so the web server may have its start page and programs of it run."""
    problems = []
    for name in sorted({*before, *now}):
        a, b = before.get(name, ""), now.get(name, "")
        if ours and name in ("config uhttpd", "firewall"):
            b = b.replace("'milkui.html ", "'")
            b = "\n".join(line for line in b.splitlines() if "milkui" not in line.lower() and not (USUAL in line and USUAL not in a))
        if a.split("\n") != b.split("\n"):
            lines = [d for d in difflib.unified_diff(a.splitlines(), b.splitlines(), lineterm="", n=0) if not d.startswith(("---", "+++", "@@"))]
            lines = [d for d in lines if len(d) > 1]
            if lines:
                problems.append(f"{name}:\n      " + "\n      ".join(lines[:14]))
    check(text, not problems, "\n    ".join(problems))


def start_pages(router: Router, mode: str, when: str) -> None:
    status, _, text = router.web("/")
    luci = router.web("/cgi-bin/luci/")
    page = router.web("/milkui/")
    check(f"{when}: /milkui/ opens", page[0] == 200 and "<script" in page[2], str(page)[:200])
    if mode == "milkui":
        check(f"{when}: the router's address opens MilkUI", status == 200 and "milkui" in text, text[:300])
        check(f"{when}: LuCI leads to MilkUI", luci[0] == 303 and luci[1] == "/milkui/", str(luci)[:200])
    else:
        check(f"{when}: the router's address opens LuCI", status == 200 and "cgi-bin/luci" in text, text[:300])
        check(f"{when}: LuCI opens", luci[0] in (200, 403) and "luci" in luci[2].lower(), str(luci)[:200])


def ubus(router: Router, call: str, arguments: dict) -> dict:
    out = router.sh(f"ubus -t 60 call {call} '{json.dumps(arguments)}'")
    time.sleep(4 * router.slow)
    try:
        return json.loads(out)
    except ValueError:
        return {"error": out}


def guest(router: Router, apk: Path, following: Path | None, owner: bool) -> None:
    if owner:
        out = router.sh((HERE / "owner.sh").read_text(), seconds=180)
        check("the owner's packages are set up", out.endswith("ready"), out[-600:])
        router.restart()
    before = router.state()
    out = router.install(apk)
    if not check("MilkUI installs", "status 0" in out and "rror" not in out, out[-1500:]):
        return
    start_pages(router, "milkui", "installed")
    others = router.sh("sed 's/$//' /lib/apk/packages/milkui.list | while read -r f; do case $f in /etc/uci-defaults/*) continue;; esac; [ -e \"$f\" ] || echo \"$f is not there\"; [ ! -e \"$f\" ] || [ \"$(stat -c %u:%g \"$f\" 2>/dev/null || ls -ln \"$f\" | awk '{print $3\":\"$4}')\" = 0:0 ] || echo \"$f is not of root\"; done")
    check("its files belong to root", others == "", others[:600])
    router.settle()
    same("the install changes nothing of the router", before, router.state(), True)
    router.restart()
    start_pages(router, "milkui", "after a restart")
    same("a restart with MilkUI changes nothing of the router", before, router.state(), True)

    answer = ubus(router, "milkui.luci enable", {"minutes": 60})
    status = router.web("/cgi-bin/luci/")
    check("LuCI Access opens LuCI", answer.get("enabled") is True and status[0] in (200, 403) and "luci" in status[2].lower(), f"{answer} {status}"[:300])
    check("and the start page stays MilkUI", "milkui" in router.web("/")[2])
    ubus(router, "milkui.luci disable", {})
    start_pages(router, "milkui", "LuCI Access off again")

    answer = ubus(router, "milkui.luci set_start", {"start": "luci"})
    check("the start page can be LuCI", answer.get("start") == "luci", str(answer))
    start_pages(router, "luci", "beside LuCI")
    same("beside LuCI, the web server is as it was", before, router.state(), True)
    if following:
        version = router.sh("cat /usr/share/milkui/addon")
        router.sh("uci set milkui.mine=mine; uci set milkui.mine.kept=1; uci commit milkui")
        out = router.install(following)
        check("an update installs", "status 0" in out and router.sh("cat /usr/share/milkui/addon") != version, out[-800:])
        check("an update keeps the settings", router.sh("uci -q get milkui.mine.kept") == "1")
        start_pages(router, "luci", "after an update")
        same("an update changes nothing of the router", before, router.state(), True)
    ubus(router, "milkui.luci set_start", {"start": "milkui"})
    start_pages(router, "milkui", "MilkUI again")

    # an OpenWrt upgrade keeps /etc and takes the package away
    router.sh("mkdir /tmp/away; mv /www/milkui.html /usr/share/milkui/luci-closed.uc /tmp/away; /etc/init.d/uhttpd restart; sleep 2")
    text, luci = router.web("/")[2], router.web("/cgi-bin/luci/")
    check("when an OpenWrt upgrade takes MilkUI away, LuCI is there", "cgi-bin/luci" in text and luci[0] in (200, 403), f"{text[:200]} {luci[:2]}")
    router.sh("mv /tmp/away/milkui.html /www/; mv /tmp/away/luci-closed.uc /usr/share/milkui/; /etc/init.d/uhttpd restart")

    out = router.sh("apk del milkui 2>&1; echo status $?", seconds=60)
    time.sleep(5 * router.slow)
    check("MilkUI can be removed", "status 0" in out and "rror" not in out, out[-800:])
    same("the removal leaves the router as it was", before, router.state(), False)
    left = router.sh("find / -xdev -name '*milkui*' ! -path '/proc/*' ! -path '/etc/config/*' ! -path '/etc/milkui*' ! -path '/overlay/*' ! -path '/tmp/*' 2>/dev/null; ps w | grep '[m]ilkui' | grep -v ' ash -c '")
    check("and nothing of MilkUI but its settings", left == "", left)
    status, _, text = router.web("/")
    check("and LuCI is the start page", "cgi-bin/luci" in text and router.web("/cgi-bin/luci/")[0] in (200, 403), text[:200])
    router.restart()
    same("also after a restart", before, router.state(), False)


def pages(router: Router, apk: Path, kind: str) -> None:
    if kind != "pages":
        out = router.sh((HERE / f"{kind}.sh").read_text(), seconds=120)
        check(f"it is a router of the kind {kind}", out.endswith("ready"), out[-600:])
        router.restart()
    before = router.state()
    out = router.install(apk)
    if not check("MilkUI installs", "status 0" in out, out[-1500:]):
        return
    same("the install changes nothing of the router", before, router.state(), True)
    run = subprocess.run(["node", HERE / "pages.mjs", str(router.web_port), str(router.slow), kind], env={**os.environ, "PASSWORD": PASSWORD, "SSH": f"ssh -q -p {router.ssh_port} -i {router.key} -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null root@127.0.0.1"})
    check("the pages", run.returncode == 0)
    if kind != "pages":
        return
    # the page tests of the firmware, with MilkUI's names: one test for both
    sys.path.insert(0, str(HERE.parent))
    import build  # noqa: PLC0415

    source = ROOT / "milkflint/vm-tests/vm"
    names = [line for line in (HERE / "features.txt").read_text().split("\n") if line and not line.startswith("#")]
    for name in names:
        router.sh(f"mkdir -p /root/t/features; cat > /root/t/features/{name}.sh", build.rename((source / "features" / f"{name}.sh").read_bytes()))
    router.sh("cat > /root/t/lib.sh", build.rename((source / "lib.sh").read_bytes()))
    each = "cd /root/t; patience=20; . ./lib.sh; feature=%s; on() { :; }; check() { :; }; . ./features/%s.sh; %s"
    out = ""
    for name in names:
        out += router.sh(each % (name, name, "on >/tmp/on.log 2>&1 </dev/null || not_ok 'cannot be turned on'"), seconds=60) + "\n"
    router.restart()
    for name in names:
        out += router.sh(each % (name, name, "check"), seconds=100) + "\n"
    print(out)
    check(f"the page tests of the firmware ({len(names)})", "not ok" not in out and out.count("ok - ") >= len(names))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("apk", type=Path)
    parser.add_argument("next", type=Path, nargs="?")
    parser.add_argument("--machine", choices=MACHINES, default="x86")
    parser.add_argument("--part", choices=("guest", "owner", "pages", "wifi", "ap"), default="guest")
    parser.add_argument("--images", type=Path, default=HERE / "images")
    options = parser.parse_args()
    # stopped from outside: the machine goes too
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
    fetch(options.machine, options.images)
    with tempfile.TemporaryDirectory(prefix="milkui-vm-") as folder:
        router = Router(options.machine, options.images, Path(folder))
        try:
            router.start()
            router.first_setup()
            router.settle()
            if options.part in ("pages", "wifi", "ap"):
                pages(router, options.apk, options.part)
            else:
                guest(router, options.apk, options.next, options.part == "owner")
        finally:
            router.stop()
    print(f"{failed} failed" if failed else "all good")
    sys.exit(bool(failed))


if __name__ == "__main__":
    main()
