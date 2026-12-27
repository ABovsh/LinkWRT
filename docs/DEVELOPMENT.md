# MilkFlint4 development and testing

Start with [AGENTS.md](../AGENTS.md) and the [maintainer workflow](MAINTAINER-WORKFLOW.md). Use GitHub issues to track work. This guide records technical constraints and reproducible checks. See [DECISIONS.md](DECISIONS.md) for the rationale behind product behavior.

## Source layout and hardware boundary

| Path | Role |
| --- | --- |
| `milkflint/diffconfig` | GL-BE14000 image configuration and `CONFIG_VERSION_NUMBER` |
| `milkflint/router.json` | Device capabilities, including ports, bands, screen, and supported hardware packages |
| `target/linux/mediatek` | MediaTek board support, device defaults and image profile |
| `package/milkflint` | Router packages, including the UI package's rpcd plugins, ACLs and scripts |
| `milkflint/ui` | React UI source, shared components and feature API clients |
| `milkflint/milkui` | Stock OpenWrt packaging, review records and tests |

MilkFlint4 targets the GL-BE14000 on MediaTek Filogic / MT7988A with kernel 6.18. Keep WAN PHY, radios, switch ports, LCD, fan, image, device-tree and U-Boot changes specific to this board. Use selective upstream fixes. Keep other boards' packet-steering, WED, CAKE ECN, GRO, IRQ, PPE/QDMA shaping and sysctl recipes out of this image. Performance Tuning uses stock UCI and sysctl. Smart Queue ships disabled with CAKE and `piece_of_cake.qos`. This firmware has no WED toggle.

The UI build uses `milkflint/router.json` to omit pages for missing hardware. `scripts/check-router.py` checks source and firmware for unsupported hardware, packages, ports, pages and images. MilkFlint2, MilkBerylAX, MilkBeryl7 and MilkBrume2 use the same checker with their own profiles. Add new hardware package categories to `HARDWARE` in the checker. Keep `scripts/check-image.py` passing. If `make defconfig` drops a selected package, correct its dependency or selection and verify the finished image.

Treat configuration and keep-settings upgrades as user data. Validate migrations against a released image. Keep settings when upgrading from MilkFlint4 2.0.0 through the preceding version. Leave it off when coming from GL.iNet stock, official OpenWrt or MilkFlint4 1.x. RTL8261C / USXGMII 10G WAN recovery is mitigation for PHY trouble. A hard wedge may require a power cycle.

## Test the behavior at the layer that can observe it

From the repository root:

```sh
python3 scripts/check-milkflint.py
cd milkflint/ui
pnpm check
```

The UI gate needs Node ^24.11, pnpm and Playwright Chromium. On cloud agents, prefer `PATH=/usr/local/bin:$PATH` if the runner's Node 22 would otherwise take precedence. Use `python3 scripts/check-milkflint.py --self-test` when changing its guardrails. The checks cover pinned dependencies, RPC methods and ACLs, ucode hygiene, filesystem imports, mkdir parents, required apply/undo behavior, and SQM synchronization.

| Layer | Use it to verify |
| --- | --- |
| [UI and wiring](../.github/workflows/check.yml) | Static guards, frontend units and browser behavior. Check capabilities, errors and settings presentation with the existing frontend harness. |
| [Router Tests](../.github/workflows/router-tests.yml) | Run real OpenWrt plugins and scripts in Docker. Preserve plugin/provider calls and bad input, board descriptions, AdGuard Home app name compatibility, USB modem, and the USB disk, Samba and media scenarios. Use the real disk and service fixtures for side effects such as formatting or access control. |
| [Network Tests](../.github/workflows/network-tests.yml) | Save through the page's code, then verify actual packets through OpenWrt. |
| [Firmware VM](../.github/workflows/vm-test.yml) | Boot the composed firmware in QEMU. Exercise upgrade from the previous release with settings kept, and a fresh install with a power cut and snapshot restoration. Use a `vm-test/<name>` branch for a deliberate VM build. |
| [MilkUI](../.github/workflows/milkui.yml) | Install the actual package on stock OpenWrt, restart, change the landing page, exercise pages, update and remove it. Verify package behavior alongside existing router configuration and packages. |
| Flint 4 hardware | Verify board-dependent radios, WAN PHY, switch, LCD and fan changes on the device. |

The frontend should send and understand the documented ubus contract. Run provider checks against installed handlers for inputs, replies, errors and ACLs. Verify backend effects independently through state, filesystem, service or packet observations. For an application change, preserve existing coverage even if a check moves to a more appropriate layer.

Each UI page needs a test under `milkflint/vm-tests/vm/features/<page>.sh` or a justified entry in `milkflint/vm-tests/untested.txt`. The script's `on` action saves as the page does and `check` verifies what survives restart and upgrade. When a page starts saving something new, update the test in the same change. Keep the guardrails and existing assertions when fixing a failure.

In ucode, `^` and `$` anchor lines. For input validation, anchor the whole string with the `s` flag, for example `/^[a-z]+$/s`. A line-only expression can accept input with an additional line. `milkflint/router-tests/bad-input.uc` exercises invalid input against plugin methods.

## MilkUI on stock OpenWrt

`milkflint/milkui/build.py` builds MilkUI for stock OpenWrt 25.12 and newer from the same UI and router sources. The standalone installer owns its configuration and landing-page integration. User settings and their packages stay under the user's control until they save a page. LuCI remains available. See [decisions U1–U7](DECISIONS.md).

For changes to `init`, `uci-defaults`, hotplug or nftables files, check their effects on a non-MilkFlint router. Run `python3 milkflint/milkui/build.py --review` and update `reviewed.txt` with the result. Product-specific UI code checks `ADDON` from `src/lib/product.ts`. Router-side code checks `/usr/share/milkflint/addon`, which belongs to the standalone package.

## Builds, pins and release authority

`build-openwrt.yml` runs on the owner's self-hosted runner. Eligible pushes to `main` produce a firmware artifact and `v*` tags can publish releases. The workflow skips ignored-path changes and can skip a duplicate `main` build when the same commit has a release tag. `build-firmware.yml` is the manual build on GitHub-hosted runners. The self-hosted workflow reuses its named steps through `scripts/workflow-step.py`. The manual workflow can create a version tag and release when dispatched with `publish` enabled and its gates pass. Check both workflow files for the exact gates.

The owner's runner uses `~/openwrt-build` and `~/openwrt-cache/{dl,ccache}`. Leave those trees to GitHub Actions. Public pull requests use GitHub-hosted runners. MilkFlint2 and MilkBerylAX share the build PC, and `scripts/wait-for-pc.sh` coordinates those jobs. MilkFlint2 follows MilkFlint4 releases, so put shared fixes here. `python3 scripts/projects.py` reports related repos' release, branch, PR and CI status.

Each feed in `feeds.conf.default` pins a commit with `url^commit`. Installing feeds makes recipes available. `milkflint/diffconfig` selects what ships. Keep kernel modules aligned with the image's kernel and configuration, and exclude snapshot `kmod-*` packages from public OpenWrt feeds. Read the first build error and let transient download failures retry. A newer upstream version is a notice. For a relevant upstream security advisory, record the decision in `milkflint/upstream-accepted.txt` or take the targeted fix.

`security-watch.yml` looks every six hours, also when nothing is built: `scripts/upstream-watch.py --security` checks the advisories, the fixes that name a CVE, and the kernel. It is red until somebody has read the news and taken the fix or recorded it. It runs only here, because the other firmwares take their fixes from this repository.

The `board` lines of `milkflint/upstream-watch.txt` are the parts of this router: Wi-Fi drivers and firmware, 10G firmware, country rules, U-Boot and the board file. Each build reminds of a change there and never takes it. Look first if it breaks anything, then take it on a branch of its own with the steps below, or record it as `seen`. Every other firmware has its own `board` lines.

Partial networking upgrades broke earlier builds. To intentionally update supported pins, use a dedicated branch for one group:

1. Move `mt76`, `hostapd`, `mac80211`, `wifi-scripts`, `netifd`, `uci` and `firewall4` together from the same OpenWrt commit. Use `HELD_PINS` in `scripts/check-milkflint.py` as the source of truth. Verify `MT76_LOCAL_PATCHES` or confirm their upstream equivalents. Keep unrelated kernel and Wi-Fi changes out of the update.
2. For a feed update, move the four OpenWrt feeds to commits of the same day. Check `package/milkflint/patches/feeds-*`, update the `take` rows in `milkflint/upstream-accepted.txt`, and adjust `milkflint/ui/tests/sqm-tree.sh` when the packages feed changes.
3. Update the relevant pins, accepted decisions and release notes together. Record the reason for the upgrade.
4. Run **Build GL-BE14000 firmware** with `publish` empty. Flash the resulting image on a Flint 4 and verify three radios, WAN, IPv6, VLANs, a keep-settings upgrade and a night of uptime. Keep the prior pins on `main` until the candidate passes.

Keep `CONFIG_VERSION_NUMBER`, `docs/RELEASE-<version>.md`, version tags and published assets aligned. Use `scripts/release-prep.py` for consistency checks. For routine UI work, use the PR checks. The owner authorizes firmware publishing even after all gates are green.

## Shared router state and feature changes

Before editing a shared UCI domain, inspect the other features that read or write it.

| Domain | Features to inspect | Contract |
| --- | --- | --- |
| WAN and switching | `internet`, `mode`, `lan`, `ipv6`, `static-routes`, `mwan3`, `modem`, `network-devices`, `sqm` | Modem owns `network.modem` and leaves `network.wan` alone. Move-port and mode-switch follow the live WAN device. Call `syncSmartQueue` or `afterSqm` after queue writes. |
| Wi-Fi | `wifi`, `wifi-driver`, `wifi-guest`, `wifi-roaming`, `mesh`, `wifi-health`, `wifi-scan`, `radar-scan` | The three MT7996 radios share `phy0`. Use `sensorBand()`, `resolve_radio()` and `hostapd_state()` to resolve the radio and hostapd file for its band. Serialize scans and recovery where required. |
| DNS and filtering | `dns`, `adguardhome`, `content-filtering`, `banip`, `firewall-log`, `device-control` | AdGuard Home ships in-image and `PACKAGE_FEED_READY` is false. Keep stale `milkflint-packages.pages.dev` sources and `adguardhome@milkflint` world tags out. |
| VPN and remote access | `burrow-vpn`, `vpn-client`, `remote-access`, `tailscale`, `cloudflared`, `dynamic-dns`, `ssh` | Configure Burrow through its ubus API. The Cloudflared page installs it on demand. Use mode 0700 for secret directories and 0600 for secret files under `/etc/milkflint/`. |
| Platform and security | `packages`, `apk-pins`, `upgrade`, `backup-reset`, `logs`, `schedules`, `usb-share`, `lcd-setup`, `luci-access` | Add preserved history files to `keep.d/milkflint`. Keep user-facing `/cgi-bin/luci` links in `luci-access`. Pin core packages in the software page and reject snapshot kernel modules. |

- Route saves that can lock out the user through `useApply` or `withUndo`, including network, wireless, firewall and HTTPS changes.
- Keep fan control inside the kernel. The tuning feature changes only the temperatures for the three board speeds, within their board limits, and leaves the critical threshold alone.
- Use the Watch daemon for weekly accumulation and Notifications alerts. Hotplug scripts only leave events under `/tmp/milkflint/watch-events`. Add notifications through `ALERTS` in `notifications.uc`.
- Keep the Terminal bound to the authenticated ubus session through uhttpd. Its handler listens on no port, runs only for open shells, and closes them with the session. Reset ignored signals before starting a shell to preserve Ctrl+C.
- Keep popup live views mounted as the same element when using `src/components/pop-out.tsx`.
- Device limits use `tc` policing on LAN bridge ports. Call `milkflint.sqm sync` when changing a limit or a queue to coordinate hardware offload with those policies.
- Router Access uses the panels in `features/ssh`. The diagnostics page owns the WAN PHY health checks and redacted bundle export. Home surfaces setup and cross-feature health checks.

## UI and tooling conventions

Use the shared feature, API, rpcd ACL, UCI and component patterns. The React UI owns everyday router administration. Advanced **LuCI access** is opt-in and off by default. When enabled it sets the uhttpd LuCI entry point, supports third-party LuCI apps and discovers their menus, with an optional auto-off timer. Verify user-facing paths by searching the UI source for `/cgi-bin/luci`.

Ship **Monokai milk** as the default across React, Footstrap LuCI and the LCD. Theme tokens come from `milkflint/ui/src/theme/themes/monokai-milk.ts` and `DEFAULT_THEME_ID` in `themes/index.ts`. Keep interactions smooth. Use the dedicated **LCD Setup** feature and sidebar route for display controls, with clear help for hardware settings. Track slideshow and ON/OFF/Idle scheduling in the relevant issues. Use `explain()` and its optional `recommended` cue when a setting needs help.

The canonical Cursor plugin lives at `.cursor/plugins/milkflint4/`. Use `./scripts/sync-milkflint4-plugin.sh` to sync it to Cursor. Its skills cover firmware releases, UI checks and OpenWrt research. Use primary OpenWrt sources and library documentation for research. Context.dev, Context7 and project-scoped Supermemory are useful where available. Leave durable, verified lessons in the relevant repository guide or decision record and link the originating issue.
