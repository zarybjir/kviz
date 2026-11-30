// ---------- pomocné funkce ----------
// náhoda se seedem (mulberry32), vrací čísla 0..1
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ri = (n, rand) => Math.floor(rand() * n);

export function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = ri(i + 1, rand);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const clone = (o) => JSON.parse(JSON.stringify(o));

// jméno: bez okrajových mezer, zkrácené
export const cleanName = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
