import type { createStorage } from './storage';

/**
 * Remembers which review texts this phone has already submitted (copied / sent to Google), so a
 * new draft never repeats one. Only short hashes are kept, never the review text itself.
 */
const KEY = 'reviews.used';
const MAX = 300;

/** Case/punctuation/spacing-insensitive fingerprint, so "Good!" and "good." count as the same review. */
export function fingerprint(text: string): string {
  const t = text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  let h1 = 5381,
    h2 = 52711;
  for (let k = 0; k < t.length; k++) {
    const c = t.charCodeAt(k);
    h1 = (h1 * 33) ^ c;
    h2 = (h2 * 33) ^ c;
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}${t.length.toString(36)}`;
}

export function createMemory(store: ReturnType<typeof createStorage>['store']) {
  const used = () => store.get<string[]>(KEY) ?? [];
  const isUsed = (text: string) => used().includes(fingerprint(text));
  function markUsed(text: string) {
    if (!text.trim()) return;
    const f = fingerprint(text);
    const list = used().filter((x) => x !== f);
    store.set(KEY, [f, ...list].slice(0, MAX));
  }
  return { isUsed, markUsed };
}
