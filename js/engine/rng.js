// Seeded randomness (PLAN §4.2: generators are pure functions of (items, seed)).
// makeRng(seed) → { seed, next(), int(n), pick(a), shuffle(a), sample(a,k), weighted(a, w), chance(p), fork(label) }
export function hashSeed(...parts) {               // FNV-1a over the joined parts → uint32
  let h = 0x811c9dc5;
  const s = parts.map(String).join("\u241f");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function mulberry32(a) {
  a = a >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function makeRng(seed) {
  if (seed && typeof seed === "object" && typeof seed.next === "function") return seed;   // already an rng
  const s0 = typeof seed === "number" && Number.isFinite(seed) ? (seed >>> 0) : hashSeed(seed ?? Date.now());
  const next = mulberry32(s0);
  const r = {
    seed: s0,
    next,
    int: n => Math.floor(next() * n),
    chance: p => next() < p,
    pick: a => a[Math.floor(next() * a.length)],
    shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; },
    sample(a, k) { return r.shuffle(a).slice(0, k); },
    weighted(a, w) {                       // w: item → weight ≥ 0
      const ws = a.map(w); const tot = ws.reduce((x, y) => x + y, 0);
      if (!(tot > 0)) return a.length ? r.pick(a) : undefined;
      let x = next() * tot; for (let i = 0; i < a.length; i++) { x -= ws[i]; if (x < 0) return a[i]; } return a[a.length - 1];
    },
    fork: label => makeRng(hashSeed(s0, label)),
  };
  return r;
}
export default makeRng;
