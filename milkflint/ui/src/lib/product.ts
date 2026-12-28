// LinkWRT is a whole firmware. LinkUI is the same interface as a package on someone's own OpenWrt
// (milkflint/milkui): there the firmware, LuCI and what is installed are theirs.

/** This is LinkUI. */
export const ADDON: boolean = (import.meta.env as Partial<Record<string, unknown>> | undefined)?.['VITE_ADDON'] === '1';

/** Where the firmware of a router with LinkUI comes from. */
export const OPENWRT_IMAGES = 'https://firmware-selector.openwrt.org/';

/** What this router does not have: "wifi", "display". The build of its image writes it on the page (scripts/use-board.py). */
export const LACKS: ReadonlySet<string> = new Set(
  typeof document === 'undefined' ? [] : (document.documentElement.dataset['lacks'] ?? '').split(' '),
);
