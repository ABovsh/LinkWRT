# LinkWRT 4.0.0: what has to be true before it goes live

Each router gets its release when its row is done: the tag `v4.0.0-<folder in targets/>`, as `v4.0.0-gl-mt6000`, builds and publishes only that one (the owner, 2026-12-28). The repository goes public when all of them are there.

## Each router

Every column needs a real run, not a guess. "Pages" is the finished image looked at: theme, logo, and name on the pages, in LuCI, in the terminal text, and on the screen if there is one. "Upgrade" keeps the settings of the last Milk release of that router.

| Router | Moved in | Image builds | Router and packet tests | VM test | Pages | Upgrade |
|---|---|---|---|---|---|---|
| Flint 4 (`gl-be14000`) | yes | yes | yes | yes | yes | yes, from MilkFlint4 3.2.13 |
| Flint 2 (`gl-mt6000`) | yes | yes | yes | yes | yes | yes, from MilkFlint2 1.0.13 |
| Beryl AX (`gl-mt3000`) | yes | yes | yes | yes | yes | yes, from MilkBerylAX 0.9.4 |
| Beryl 7 (`gl-mt3600be`) | yes | yes | yes | yes | yes | yes, from MilkBeryl7 0.9.1 |
| Brume 2 (`gl-mt2500`, `gl-mt2500-airoha`) | yes | yes | yes | yes | yes | yes, from MilkBrume2 0.9.1 |

## The guards, each one seen to stop something bad

- [x] A push to another repository, a rewritten `main`, and a moved tag are refused on the owner's PC
- [x] A wrong file name, a missing router, an extra file, and a strange tag are refused (`linkwrt.py --self-test`)
- [x] The updater refuses another router's file, another version, another server, and a wrong checksum
- [x] Rules on GitHub for `main` and `v*` tags (possible once the repository is public)
- [ ] A beta tag makes a pre-release, and a router does not offer it
- [ ] A release with one failed router publishes nothing
- [x] A router is offered only a release that has its own image, also when a newer one of another router is out (`upgrade-newest.sh`)
- [ ] A router with a beta gets the release

## The day itself

- [ ] Fixes and wishes promised for the next Milk release are in, also those reported after 3.2.13
- [ ] `upstream-watch.py` is quiet, the notes thank everyone by name, README and wiki have the new names and pictures
- [ ] The touchscreen of the Flint 4 shows the LinkWRT logo while the router starts. (Its bootloader shows OpenWrt's picture for a moment before that. An upgrade never writes the bootloader, so that one stays.)
- [x] LinkUI has the theme Link (dark and light) as its default, the new logo, and its own name, looked at on OpenWrt. A router that has MilkUI gets there with an update and keeps its settings and its theme
- [x] The old repositories get one last release or a clear note that leads to LinkWRT. Their updaters look only at themselves, so without it nobody hears of LinkWRT
- [ ] After it is live: the owner has the demo of the Flint 4 at https://reffix.dk/demo made again with the new theme and logo. Then the README gets its link, not before
- [x] The old READMEs lead here, and nothing in the old repositories is deleted
