---
name: firmware-release
description: Prepare or verify a MilkFlint4 firmware version tag and GitHub Actions release build for GL-BE14000.
---

# Firmware release

1. Confirm `CONFIG_VERSION_NUMBER` in `milkflint/diffconfig` matches the intended tag (e.g. `1.1.2` → tag `v1.1.2`).
2. Ensure `docs/RELEASE-<version>.md` exists and matches the changelog intent.
3. Run `python3 scripts/upstream-watch.py` before a firmware build. A newer upstream version is only a notice: do not update a package or a feed pin because of it. A new security advisory stops the build: read it, and record it as `seen` in `milkflint/upstream-accepted.txt` or take that one fix. To upgrade mt76, hostapd, or the feeds on purpose, follow **Upgrading the core** in `docs/DEVELOPMENT.md`.
4. Release only when the owner authorizes it. A tag push uses `build-openwrt.yml`. A manual run of **Build GL-BE14000 firmware** with `publish` set uses `build-firmware.yml` and creates the version tag upon publication. Both paths wait for the image, VM, router and network tests and a green Check MilkFlint result for the release commit.
5. Release assets appear only after the **Publish release** job succeeds. Until then `gh release view vX.Y.Z` may 404.
6. Image name pattern: `milkflint4-*-glinet_gl-be14000-squashfs-sysupgrade.bin`.
7. Save notable release/CI facts to Supermemory (project scope) when the user cares about follow-up.
