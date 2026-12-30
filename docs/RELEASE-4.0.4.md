# LinkWRT 4.0.4

<p align="center"><img src="https://github.com/REFFIXX/LinkWRT/raw/main/media/banner.svg" width="100%" alt="LinkWRT"></p>

## New

- **A sixth router: the Slate 7 Pro (GL-BE10000).** Wi-Fi 7 on three bands, two 2.5G ports, the touchscreen, the fan, and the switch on the side.
- **More backup DNS servers.** One main server and as many as seven backups. (mtsg)
- **The Live Traffic map on Home.** It is off until you add it: **Home → Edit → Add widget**. (mtsg)
- **Live Traffic remembers** the view and the refresh rate that you chose. (Format88, #59)

## Fixed

- **Device names in router mode**, when a DHCP or DNS server of your own has them, such as a Pi-hole or Technitium. The router now asks it.
- **Access point mode:** devices on a VLAN have their names and addresses, and wired mesh nodes are in the right place on the map. (stoli412, #58)
- **IPv6 Off** turns IPv6 off for your home network too, not only on the internet port. (Aargvark)
- **Terminal:** Copy always works, also on a phone, where it opens all text to select. (Format88, #46 and #61)
- **Wi-Fi scan:** a 5 GHz radio on a radar channel cannot scan, and the page now says so. (Aargvark, cook4015)
- **Upgrade page:** a clear sentence when there is nothing to install. (Format88, #60)
- **Live Traffic** shows Wi-Fi 7 devices with more than one link as MLO.

## Security

- **Wrong passwords have a limit.** After ten, a device gets one try a minute. Other devices can still sign in.
- **Other sites cannot show the router's pages in a frame.**
- **The router's name is no longer announced on the internet port**, and the helper for NFS does not run without an NFS folder.
- **A newer firewall (firewall4).** If no rules can be loaded, nothing is forwarded. One wrong setting no longer stops all other rules. A flood of new connections from the internet no longer uses up the limit of your home network.
- **Linux 6.18.71**, with the security fixes of three kernel versions.

## From OpenWrt

- A firmware part for faster Wi-Fi on the Flint 2 is loaded correctly.
- Parts connected over PCIe start more reliably.

## Upgrade

- From LinkWRT 4.0.0 or later: **System → Upgrade**, and leave **Keep settings** on.
- From stock, official OpenWrt, or 1.x: leave Keep settings off.

## On-router checks

- A wired device and a phone both show online.
- The WAN link is up.
- Settings from the previous version are still there.

## Thank you

**mtsg**, **stoli412**, **Format88**, **Aargvark**, and **cook4015**, for the wishes and reports in this release.
