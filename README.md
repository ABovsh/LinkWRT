<p align="center">
  <img src="media/banner.svg" width="100%" alt="LinkWRT. Upstream OpenWrt with LinkUI, Monokai edition.">
</p>

<p align="center">
  <b>Stock OpenWrt, a UI you will enjoy, and everything your home network needs.</b><br>
  One home for every router. No account. No cloud. Full LuCI when you want it.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-in%20the%20making-ffd866?style=flat-square&labelColor=2d2a2e" alt="In the making">
  <img src="https://img.shields.io/badge/base-OpenWrt-78dce8?style=flat-square&labelColor=2d2a2e" alt="Based on OpenWrt">
  <img src="https://img.shields.io/badge/kernel-6.18-ab9df2?style=flat-square&labelColor=2d2a2e" alt="Kernel 6.18">
  <img src="https://img.shields.io/badge/UI-LinkUI-a9dc76?style=flat-square&labelColor=2d2a2e" alt="With LinkUI">
</p>

**LinkWRT** is the new name for the Milk firmwares: open-source firmware for GL.iNet routers, made of stock **OpenWrt**, open Wi-Fi drivers, and one fast web UI. Today each router has its own repository. LinkWRT brings them together in one.

> [!NOTE]
> **LinkWRT 4.0.0** will be the first release, for all routers on the same day ([draft of the notes](docs/RELEASE-4.0.0.md)). There is nothing to download here yet. Until there is, each router gets its firmware from the repository in the table below.

<h2><img src="https://img.shields.io/badge/%E2%97%8F-ff6188?style=flat-square" alt=""> The routers</h2>

| Router | Model | What it is | Today | Newest |
|---|---|---|---|---|
| **Flint 4** | `GL-BE14000` | Wi-Fi 7, two 10G ports, a touchscreen | [MilkFlint4](https://github.com/REFFIXX/MilkFlint4) | 3.2.13 |
| **Flint 2** | `GL-MT6000` | Wi-Fi 6, two 2.5G ports | [MilkFlint2](https://github.com/REFFIXX/MilkFlint2) | 1.0.14 |
| **Beryl AX** | `GL-MT3000` | Wi-Fi 6 in your pocket | [MilkBerylAX](https://github.com/REFFIXX/MilkBerylAX) | 0.9.5, beta |
| **Beryl 7** | `GL-MT3600BE` | Wi-Fi 7 in your pocket | [MilkBeryl7](https://github.com/REFFIXX/MilkBerylBeryl7) | 0.9.2, beta |
| **Brume 2** | `GL-MT2500`, `GL-MT2500A` | the quiet gateway, without Wi-Fi | [MilkBrume2](https://github.com/REFFIXX/MilkBrume2) | 0.9.2, beta |
| **Beryl** | `GL-MT1300` | Wi-Fi 5 in your pocket | on hold | |

Each image is for one router only. Never put the image of one on another.

**Your router is not here, or you want to keep its firmware?** Then you want only the UI: **[LinkUI](https://github.com/REFFIXX/LinkUI)**.

<table>
  <tr>
    <td width="50%"><img src="media/home.png" alt="Home: ping, internet, Wi-Fi, and devices"></td>
    <td width="50%"><img src="media/vlans.png" alt="VLANs and Ports: a map of the sockets on the router"></td>
  </tr>
</table>

<p align="center"><sub>These pictures, and the firmwares themselves, still have the old name on them.</sub></p>

<h2><img src="https://img.shields.io/badge/%E2%97%8F-fc9867?style=flat-square" alt=""> What is in it</h2>

<table>
  <tr>
    <td width="50%" valign="top">
      <p><b>🛟 You can't lock yourself out</b><br>
      A change that cuts you off <b>goes back by itself</b> after about a minute, and snapshots take you back to settings that worked.</p>
    </td>
    <td width="50%" valign="top">
      <p><b>🌍 See your network live</b><br>
      Every connection on a <b>3D globe</b> or a <b>flat map</b>, with filters, speeds, and replay. Nothing is sent away.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <p><b>📱 A page for every device</b><br>
      Its data use, a <b>speed limit</b>, pause, and the VPN on or off for only that device.</p>
    </td>
    <td valign="top">
      <p><b>🔐 VPN without the pain</b><br>
      <b>Burrow VPN</b>, WireGuard, AmneziaWG, and Tailscale. With a kill switch, and a VPN for each device or VLAN.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <p><b>🚫 Ads and attackers stay out</b><br>
      <b>AdGuard Home</b> for the whole house, <b>banIP</b> at the door, and a firewall log that shows who knocked.</p>
    </td>
    <td valign="top">
      <p><b>🔔 It tells you first</b><br>
      Alerts on your phone for a new device, internet down, or new firmware, and a <b>Weekly Report</b>.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <p><b>⚡ Smooth under load</b><br>
      <b>Smart Queue</b> keeps calls and games quick while somebody downloads.</p>
    </td>
    <td valign="top">
      <p><b>⌨️ Made for both hands</b><br>
      Clear words for beginners, a <b>Terminal</b> in the page and full LuCI for experts.</p>
    </td>
  </tr>
</table>

What a router can do depends on the router: a Brume 2 has no Wi-Fi, and only the Flint 4 has a touchscreen.

<h2><img src="https://img.shields.io/badge/%E2%97%8F-ab9df2?style=flat-square" alt=""> From Milk to Link</h2>

It comes slowly, so that nobody's router breaks on the way.

- [x] A home and a face
- [ ] One source for all routers, with one image for each
- [ ] LinkUI in every image
- [ ] A way over that keeps the settings of a router with Milk firmware
- [ ] The first LinkWRT release

<h2><img src="https://img.shields.io/badge/%E2%97%8F-78dce8?style=flat-square" alt=""> Built on</h2>

[OpenWrt](https://openwrt.org), and all the people behind it. LinkWRT is not made by, or connected to, OpenWrt or GL.iNet.
