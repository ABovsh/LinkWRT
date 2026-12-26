# MilkUI

The interface of MilkFlint as a package for a plain OpenWrt 25.12 or newer. There is no second copy
of the source: `build.py` makes the package from `milkflint/ui` and `package/milkflint/milkflint-ui`.

| File | What it is |
| --- | --- |
| `build.py` | Makes `milkui-<version>.apk`. It stops when a word, link or file of the firmware is left in it. |
| `version` | The version of the package. |
| `files/first-start` | All that runs at the install. It writes `/etc/config/milkui` and the start page, and nothing else. |
| `files/start-page` | MilkUI or LuCI at the router's address, by the config of the web server only. |
| `reviewed.txt` | Each script of a feature that acts by itself, and what it means on someone's own router. |
| `tests/run.py` | Puts the package on a plain OpenWrt in QEMU and compares the whole router before and after. |

```bash
python3 milkflint/milkui/build.py --next --apk docker --out /tmp/milkui
```

```bash
python3 milkflint/milkui/tests/run.py /tmp/milkui/*-r1.apk /tmp/milkui/*-r99.apk --part guest
```

The other parts are `owner`, `pages`, `wifi`, and `ap`. `--machine mips` is a small router with 128 MB.
