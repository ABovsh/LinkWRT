# MilkFlint4 3.2.11

<p align="center"><img src="https://github.com/REFFIXX/MilkFlint4/raw/main/docs/media/readme/hero.svg" width="100%" alt="MilkFlint4. The Flint 4, unlocked."></p>

OpenWrt `main` · kernel **6.18.68** · GL.iNet GL-BE14000 (Flint 4) only · **Monokai milk** theme.

Four new things to play with.

**In short**

- **Terminal**: the command line of your router, in the browser.
- **Live Traffic** has a flat **2D map** too, and can fill the whole window.
- **History**: every change of your settings, and the way back.
- **Why Is It Slow?**: one answer, and what to do.

## Terminal

<p align="center"><img src="https://raw.githubusercontent.com/wiki/REFFIXX/MilkFlint4/images/terminal.webp" width="100%" alt="The Terminal page: a shell of the router in Monokai colours"></p>

**Advanced → Terminal** is the command line of your router in the browser. No SSH program needed.

- Monokai colours, and smooth scrolling with a mouse wheel or a finger.
- Copy and paste with buttons, or with the keys you know from a terminal.
- Smaller or bigger text, and one button makes it as big as the window.
- The shell goes on when you look at another page, and closes when you sign out.

You are `root` there, so a command can change or delete everything.

## A flat map in Live Traffic

<p align="center"><img src="https://raw.githubusercontent.com/wiki/REFFIXX/MilkFlint4/images/world-map.webp" width="100%" alt="Live Traffic on the flat map: moving lines from home to countries all over the world"></p>

- Choose between the **globe** and a **2D map**, with the same moving traffic.
- Scroll to zoom, drag to move, and click a dot for that country.
- The globe, the map, and the devices can each **fill the whole window**.

## History

**System → History** shows every change of your settings, step by step: when it was, and what was different. **Go back to before this change** brings the old settings back.

## Why Is It Slow?

**Speed & Latency → Why Is It Slow?** gives one answer: the internet line, the Wi-Fi, a full line, DNS, or the router. And it says what you can do.

## Fixed

- **Test Bench** measures the right port when it cannot find the internet line by itself.
- **All Devices** and the **Weekly Report** do not speak of Wi-Fi on a router without it.

## New guard rails

- The firmware can only have the drivers, pages, and ports of this router. The build stops when something else gets in.

## Upgrade

- Keep settings from 2.0.0 up to 3.2.10. From stock, official OpenWrt, or 1.x, leave Keep settings off.

## On-router checks

- A wired device and a phone both show online.
- The WAN link is up.
- Settings from the previous version are still there.
