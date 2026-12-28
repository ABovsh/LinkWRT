# LinkWRT 4.0.0

<p align="center"><img src="https://github.com/REFFIXX/LinkWRT/raw/main/media/banner.svg" width="100%" alt="LinkWRT"></p>

**Milk grew up, and it has a new name: LinkWRT.**

What began as a playful name on firmware for one router is now one project for five. So we changed the name and the look to something more professional, at home on any shelf and in any office. What we did not change is the reason people use it: **a router should be easy, but professional.** The same pages, the same clear words, and the same way back when something goes wrong.

One home, one version, and every fix on every router. And if you love the milk, Monokai milk is still there, one click away. 🥛

Thank you for coming along.

## New

- **A new name and a new logo**: two links of a chain, on the pages, in LuCI, and in the terminal.
- **A new theme, Link**, in the colours of the logo, dark and light. Monokai milk and the other themes are still there, and who chose a theme keeps it.
- **One name for the files**: `linkwrt-4.0.0-<router>-squashfs-sysupgrade.bin`, and `sha256sums.txt` for all of them.
- **Fan & Lights**: the fan, the lights, and the switch on the side, on one page.
- **The login page of a hotel**: on Internet over Wi-Fi, the router sees that the network wants a login and leads you to it.
- **A milk background for the touchscreen**, to pick. (Mikey)
- **A LAN port as a second internet line** that takes over by itself, on Internet. (cook4015)
- **WireGuard server: the DNS server that your devices use**, for all of them or for one. Without a choice they get the one that your devices use at home. It is in the file and in the QR code. (MilesTEG1)
- **WireGuard server: Disguise (AmneziaWG)**, for networks that block VPNs. Off until you turn it on; devices then need the AmneziaWG app. (MilesTEG1)
- **OVH and No-IP** in Dynamic DNS. (MilesTEG1)
- **The name of a backup** says which router it is from, and when: `LinkWRT-backup-GL-BE14000-Attic-2026-01-05.tar.gz`. (MilesTEG1)

## Fixed

- **DNS**: the router itself can be in the list of DNS servers that your devices get, next to another one. (donmimo)
- **Firewall Log** no longer says that the WAN zone was not found when it is there. (stoli412)
- **Country lists of MaxMind**: MaxMind wants your account ID with the license key, so banIP has a field for it. Both are now also kept in an upgrade. (MilesTEG1)
- **Dynamic DNS**: Cloudflare with IPv6 was saved with a provider that does not exist, and never updated. An upgrade repairs it.
- **IPv6 with Multi-WAN** or a backup line works for the whole home again.
- **AdGuard Home** starts when it is turned on again after it was off.
- **Full LuCI** opens in our look when you turn it on, not in the plain one. A look that you picked stays.
- **Radar Scan** goes on after the clock changes, and puts a legal channel and width back.
- **For screen readers**: a page that can't load, a scan that is done, and the results of a search are read out. (MondayDecember)

## Upgrade

- Pick the file with the name of your router. The old Milk firmware does not know the new names, so choose the file yourself on Firmware Upgrade.
- Keep settings from the last Milk release of the same router. From stock, official OpenWrt, or 1.x, leave Keep settings off.

## On-router checks

- A wired device and a phone both show online.
- The WAN link is up.
- Settings from the previous version are still there.

## Thank you

**A special thanks to @simonsolts.** He built USB Sharing, repaired Content Filtering, and wrote the tests that send real packets through the firewall and the VPN, and the guide that helps new people to join in. All of it is in LinkWRT. Simon, I look forward to working with you more!

@donmimo, @stoli412, @MilesTEG1, @MondayDecember, @mikeyjmatthews, cook4015 on Discord, and everyone who wrote, tested, and asked.
