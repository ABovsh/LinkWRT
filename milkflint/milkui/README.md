# MilkUI

The interface of MilkFlint as a package for a plain OpenWrt 25.12 or newer. There is no second copy
of the source: `build.py` makes the package from `milkflint/ui` and `package/milkflint/milkflint-ui`.

| File | What it is |
| --- | --- |
| `build.py` | Makes `milkui-<version>.apk`. It stops when a word, link or file of the firmware is left in it. |
| `version` | The version of the package. |
| `files/first-start` | All that runs at the install. It writes `/etc/config/milkui` and the start page, and nothing else. |
| `files/start-page` | MilkUI or LuCI at the router's address, by the config of the web server only. |
| `files/install.sh` | What a person runs: it looks at the router, asks one question, and installs from the signed source. |
| `files/back` | Installs MilkUI again after an upgrade of OpenWrt. |
| `milkui.pem` | The public key of the source. The private one is only on the owner's PC. |
| `release.py` | Publishes in REFFIXX/MilkUI what the tests passed. `notes/` has the text of each release. |
| `reviewed.txt` | Each script of a feature that acts by itself, and what it means on someone's own router. |
| `tests/run.py` | Puts the package on a plain OpenWrt in QEMU and compares the whole router before and after. |

After a release, `python3 milkflint/milkui/tests/run.py - --part live` installs what people get now, with the line of the README, from the internet.

```bash
python3 milkflint/milkui/build.py --next --apk docker --out /tmp/milkui
```

```bash
python3 milkflint/milkui/tests/run.py /tmp/milkui/*-r1.apk /tmp/milkui/*-r99.apk --part guest
```

The other parts are `owner`, `pages`, `wifi`, `ap`, and `install`, which needs a source: `build.py --key TEST-KEY --source http://10.0.2.2:18473`. `--machine mips` is a small router with 128 MB.
