/**
 * Name ordering used by every "sorted by name" list (materials, rooms, report summary).
 * The ICU root collation sorts Latin/digits first (A→Z), then Thai in dictionary order (ก→ฮ),
 * correctly ignoring Thai leading vowels (เ แ โ ใ ไ).
 */
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export const compareNames = (a: string, b: string): number => collator.compare(a, b);
