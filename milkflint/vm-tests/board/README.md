# The finished image, as a virtual router

`vm/` tests the packages on a PC. There the ports have the names of a PC, and the internet is on `eth1`. This test starts the image that people flash, with the name and the ports of its own board.

It found what no other test could: Smart Queue started on `eth1`, and on most of our routers that is not the internet port.

```bash
./board.sh start milkflint4-….-squashfs-sysupgrade.bin /tmp/flint4 1
node pages.mjs /tmp/flint4 1          # all parts, or one: vlan, guest, queue, move, open
./board.sh stop /tmp/flint4
```

- It works for the images of all our routers. For another project's image, `PAGES=~/MilkBrume2/milkflint/ui` opens the pages of that one.
- Not tested: the real radios and ports, hardware offload, and shaping itself. The kernel is OpenWrt's for virtual machines, not ours.
- Several boards run at the same time with different numbers. Each takes 512 MB of memory.

The part `travel` joins a hotel's Wi-Fi that wants a login first (`hotel.sh`). It needs a third radio, for the hotel: start the board with `RADIOS=3` in front of `board.sh`.
