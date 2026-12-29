# LinkWRT 4.0.2

<p align="center"><img src="https://github.com/REFFIXX/LinkWRT/raw/main/media/banner.svg" width="100%" alt="LinkWRT"></p>

**A small update for all five routers.** It makes access point mode better, and repairs what you told us about. Thank you!

## New

- **Access point mode: your devices have names.** All Devices and Live Traffic ask the DNS server of your network for the names, so they no longer show only addresses.
- **Live Traffic** explains what it can see in access point mode: only the traffic of the access point itself.
- **The address of the pages is now `/linkwrt/`.** Your old bookmarks still work.

## Fixed

**Access point mode**

- **You can pull the plug right after the switch.** The settings of your router are on its storage before anything changes, so the way back to router mode always has them.
- **Switching without a main router:** the page says before the switch that the router goes back to router mode by itself when it finds none.

**Internet and VPN**

- **USB modem: the signal** shows right for more modems. (ABovsh)
- **Send Through a VPN: your profiles are safe** when their file can't be read. Before, the next save could replace all of them. (ABovsh)

**Wi-Fi**

- **Fast roaming:** a device that is sent to a better access point keeps its saved login, so it connects at once. This is a fix of hostapd.

**Security**

- **banIP 2.0.1-r6:** the allowlist goes first after a reload too, a list that answers with an error page no longer replaces the good one, and the list of encrypted DNS servers blocks fewer addresses by mistake. The list **urlhaus** no longer needs a personal key.

## Upgrade

- From LinkWRT 4.0.0 or 4.0.1: **System → Upgrade**, and leave **Keep settings** on.
- From the last Milk release of the same router: choose the file yourself on Firmware Upgrade, and keep your settings.
- From stock, official OpenWrt, or 1.x: leave Keep settings off.

## On-router checks

- A wired device and a phone both show online.
- The WAN link is up.
- Settings from the previous version are still there.

## Thank you

**@ABovsh**, for the VPN profiles and the modem signal, and **OzTech74L**, for the report about a phone as backup internet.
