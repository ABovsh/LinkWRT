# MilkFlint4 3.2.13

<p align="center"><img src="https://github.com/REFFIXX/MilkFlint4/raw/main/docs/media/readme/hero.svg" width="100%" alt="MilkFlint4. The Flint 4, unlocked."></p>

OpenWrt `main` · kernel **6.18.68** · GL.iNet GL-BE14000 (Flint 4) only · **Monokai milk** theme.

A small hotfix for **Smart Queue**. Do you use it? Then take this one.

## Fixed

- **Smart Queue works on the internet port.** When you turned it on, it started on `eth1`, a leftover example, and not on your internet line. Your line was not kept smooth, and the page did not say so.
- **The upgrade puts it right by itself.** Your speeds and the switch stay as you set them. A queue that you put on another port yourself is left alone.
- **Smart Queue tells you** when it runs on a port of your home network, where download and upload are the other way round.

Smart Queue is off until you turn it on. Never used it? Then nothing changes for you.

## Upgrade

- Open **System → Upgrade** and press the button.
- Keep settings from 2.0.0 up to 3.2.12. From stock, official OpenWrt, or 1.x, leave Keep settings off.

## On-router checks

- A wired device and a phone both show online.
- The WAN link is up.
- Settings from the previous version are still there.
- With Smart Queue on, **More settings** on its page shows your internet port.
