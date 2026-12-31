// Your own themes as a file: one theme, a list of them, or all of /etc/milkflint/themes.json.
import { newCustomId } from '@/theme/custom';
import { type CustomTheme, MAX_CUSTOM, parseSettings } from '@/theme/custom-runtime';

export function exportText(themes: readonly CustomTheme[]): string {
  return `${JSON.stringify(themes.length === 1 ? themes[0] : { custom: themes }, null, 2)}\n`;
}

export interface Imported {
  themes: CustomTheme[];
  /** how many in the file are no theme, or did not fit */
  left: number;
}

/** Throws with a sentence for the page when there is no theme in it. */
export function parseImport(text: string, taken: readonly CustomTheme[]): Imported {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This is not a theme file: it has no valid JSON.');
  }
  const bundle = typeof raw === 'object' && raw !== null && 'custom' in raw ? raw.custom : raw;
  const list: unknown[] = Array.isArray(bundle) ? bundle : [bundle];
  const ids = taken.map((t) => t.id);
  const themes: CustomTheme[] = [];
  for (const item of list) {
    // a file that a person wrote can lack the id: the router makes its own
    const named = typeof item === 'object' && item !== null ? { ...item, id: 'custom-import' } : item;
    const theme = parseSettings({ custom: [named] }).custom[0];
    if (theme === undefined) continue;
    // the same theme again changes nothing
    if (taken.some((t) => t.name === theme.name && t.base === theme.base && same(t.colors, theme.colors))) continue;
    if (taken.length + themes.length >= MAX_CUSTOM) break;
    const id = newCustomId(theme.name, ids);
    ids.push(id);
    themes.push({ ...theme, id });
  }
  if (themes.length === 0)
    throw new Error(
      taken.length >= MAX_CUSTOM
        ? `The router keeps ${String(MAX_CUSTOM)} themes of your own. Delete one first.`
        : 'There is no new theme in it.',
    );
  return { themes, left: list.length - themes.length };
}

function same(a: CustomTheme['colors'], b: CustomTheme['colors']): boolean {
  const text = (c: CustomTheme['colors']): string =>
    JSON.stringify([c.light, c.dark].map((x) => Object.entries(x).sort(([p], [q]) => p.localeCompare(q))));
  return text(a) === text(b);
}
