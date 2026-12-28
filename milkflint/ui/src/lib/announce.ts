// What a screen reader says by itself: the result of a save, and the page that opened. A region that comes
// into the page together with its text is often not read, so one region is always there (app-shell.tsx).
import { useSyncExternalStore } from 'react';

let said = '';
const listeners = new Set<() => void>();

/** Reads this out when the reader has a moment. Not for figures that move by themselves. */
export function announce(text: string): void {
  // the same words again are read again, too
  said = text === said ? `${text}\u00a0` : text;
  for (const l of listeners) l();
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
