// What a screen reader says by itself: the result of a save, and the page that opened. A region that comes
// into the page together with its text is often not read, so one region is always there (app-shell.tsx).
import { useSyncExternalStore } from 'react';

let said = '';
let timer: ReturnType<typeof setTimeout> | undefined;
/** Then it goes: a reader that walks through the page later must not find old news. */
const STAYS_MS = 10_000;
const listeners = new Set<() => void>();

function say(text: string): void {
  said = text;
  for (const l of listeners) l();
}

/** Reads this out when the reader has a moment. Not for figures that move by themselves. */
export function announce(text: string): void {
  // the same words again are read again, too
  say(text === said ? `${text}\u00a0` : text);
  clearTimeout(timer);
  timer = setTimeout(() => {
    say('');
  }, STAYS_MS);
}

export function useAnnounced(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => said,
  );
}
