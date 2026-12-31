# LinkWRT 4.0.6

<p align="center"><img src="https://github.com/REFFIXX/LinkWRT/raw/main/media/banner.svg" width="100%" alt="LinkWRT"></p>

Two new pages, and many of your small wishes.

## New

- **Local DNS**, a page of its own under **DNS**. Give your devices and servers names, such as `docker.example.net`, and define whole zones. It works with and without AdGuard Home.
  - **Split DNS:** a name in your zone answers with its address at home. What you did not define still comes from the internet, or stays at home if you choose that.
  - Send one domain to another DNS server, look a name up to see who answers, and change the name of your home network. The name you have now stays until you change it.
- **banIP Map**, below **banIP**. A map of the world that shows live who knocks on your router and gets blocked: the country, the network, the port, and the list that knew them.
- **Tailscale has switches for what your tailnet can reach:** this router, your home network, and the internet through this router (an exit node). (oztech74l, #124)
- **Blocked Activity** in Content Filtering shows the time, sorts by any column, and counts by site or by device: how often, and when last. (SovsOgKartofler, #112, #113)
- **Export and import your own themes**, one or all, as a file or as text. (MilesTEG1, #126)
- **banIP's lists link to their makers**, and to the list itself. (SovsOgKartofler, #115)

## Changed

- **Blocked attempts from the internet** are listed as soon as you turn banIP on, so you see that it works. If you switched that off, it stays off.
- **The country and network databases** are downloaded when you turn banIP on. Firewall Log and the map use them.
- **The old name is gone** from names, rules, and logs that you can see. Your settings stay as they are.

## Fixed

- **The router's pages open at its Tailscale address.** The firewall refused them. If Tailscale is on already, switch on **This router** on the Tailscale page. (oztech74l, #123)
- **What is new** on the Upgrade page opened a page that is not there. (oztech74l, #122)
- **Wi-Fi Health** showed "Auto" for a radio with a fixed channel, when it has only a Wi-Fi 7 multi-link network. (SovsOgKartofler, #120)

## Upgrade

- From LinkWRT 4.0.0 or later: **System → Upgrade**, and leave **Keep settings** on.
- From stock, official OpenWrt, or 1.x: leave Keep settings off.
- **Slate 7 Pro:** this version is 4.0.6-beta1. Keep the GL.iNet firmware at hand, and tell us what works.

## On-router checks

- A wired device and a phone both show online.
- The WAN link is up.
- Settings from the previous version are still there.

## Thank you

**SovsOgKartofler**, **oztech74l**, and **MilesTEG1**, for the wishes and reports in this release.
