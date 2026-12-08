/* Answer checking + spelling correction (PLAN §6.2). ES-module port of v1 site/spell.js — same behaviour:
   case / diacritic / punctuation-insensitive, accepts alternates, flags misspellings as a "slip" with the exact
   spellings to retype, never forgives a wrong number (13th ≠ 14th, 1848 ≠ 1849).
   Pure functions, no DOM, no imports — node build scripts load this file directly.

   judge(item, input) → { ok, slip, fixes:[exact spellings to retype], matched:[accepted forms that matched], missing:n }
   scanText(text)     → [{ word, suggestion }]   (needs setLexicon(LEXWORDS, OKWORDS) or loadLexicon() first)

   v2 differences from v1 (all additive):
   - `a` is always accepted in addition to `acc` (v1 required `a` to be repeated inside `acc`).
   - The Hawaiian ʻokina (U+02BB) and modifier apostrophes are ignored like ' (Liliʻuokalani = Liliuokalani).
   - `long` items with `kp` are judged as keyword outlines: each key point = one "part" whose alternatives are its `k`.
   - Display spellings come from setCorpus(items) / setSpellMap(map) instead of v1 globals. */

export const norm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ")
  .replace(/['’‘`ʻʼ´ʹ]/g, "").replace(/[“”".,!?;:()\[\]{}\/\\\-–—]/g, " ").replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();

/* Damerau-Levenshtein (swapped neighbours count as one slip, e.g. "Tiano") */
export function lev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let pp = null, p = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const c = [i];
    for (let j = 1; j <= n; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      c[j] = v;
    }
    pp = p; p = c;
  }
  return p[n];
}
export const tolOf = m => m.length <= 4 ? 0 : m.length <= 7 ? 1 : m.length <= 12 ? 2 : 3;
/* Numbers are never "typos": digits, Roman numerals (World War I ≠ II, Napoleon III) and ordinal words
   (Thirteenth ≠ Fourteenth, First ≠ Second Great Awakening) form a signature that must match exactly.
   "v" is left out on purpose (U.S. v. Thind = versus). */
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 };
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
  thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20 };
export function numSig(s) {
  const out = [];
  for (const t of String(s).split(" ")) {
    if (!t) continue;
    if (/\d/.test(t)) out.push(...t.match(/\d+/g).map(Number));
    else if (ORD[t]) out.push(ORD[t]);
    else if (ROMAN[t]) out.push(ROMAN[t]);
  }
  return out.join(",");
}
const fuzzyEq = (a, m) => numSig(a) === numSig(m) && lev(a, m) <= tolOf(m);   // typos allowed, but never in numbers
export function close(inp, alt) {
  const n = norm(inp), m = norm(alt); if (!n || !m) return false;
  if (n === m) return true;
  if (fuzzyEq(n, m)) return true;
  if (m.length >= 4 && (` ${n} `).includes(` ${m} `)) return true;            // answer contained in a sentence
  if (m.length < 5) return false;
  const words = n.split(" "), mw = m.split(" ").length;                        // fuzzy n-gram window
  for (let k = Math.max(1, mw - 1); k <= mw + 1; k++)
    for (let i = 0; i + k <= words.length; i++) if (fuzzyEq(words.slice(i, i + k).join(" "), m)) return true;
  return false;
}

export const shortAns = x => (x && typeof x === "object") ? (x.s || shortAns(String(x.a ?? "")))
  : String(x).replace(/\s*\([^)]*\)/g, "").replace(/\s+—.*$/s, "").replace(/[“”]/g, "").replace(/\s+/g, " ").trim();

/* ---- correctly-cased spelling for an accepted answer ---- */
const SMALL = new Set(["de", "of", "and", "the", "to", "in", "v", "a"]);
const titleCase = s => String(s).split(" ").map((w, i) => i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
function clean(s) {
  s = s.replace(/[()\[\]“”"]/g, "").replace(/^['‘]+/, "");
  let p; do { p = s; s = s.replace(/[’,:;!?]+$/, "").replace(/([A-Za-z\u00C0-\u00FF]{3,})\.$/, "$1"); } while (s !== p);
  return s.trim();
}
export function findCased(text, m) {
  if (!text) return null;
  const toks = String(text).replace(/<[^>]+>/g, " ").split(/[\s\/]+/).filter(Boolean).map(raw => ({ raw, n: norm(raw) }));
  for (let i = 0; i < toks.length; i++) {
    if (!toks[i].n) continue;
    let acc = "", j = i;
    while (j < toks.length && acc.length < m.length) { if (toks[j].n) acc = acc ? acc + " " + toks[j].n : toks[j].n; j++; }
    if (acc === m) return clean(toks.slice(i, j).map(t => t.raw).join(" "));
  }
  return null;
}
let SPELL = {}, CORPUS_ITEMS = [], corpus = null;
export function setSpellMap(map) { SPELL = {}; for (const [k, v] of Object.entries(map || {})) SPELL[norm(k)] = v; }
export function setCorpus(items) { CORPUS_ITEMS = items || []; corpus = null; }
export function display(item, alt, how) {
  const m = norm(alt);
  const done = (v, h) => { if (how) how.via = h; return v; };
  if (SPELL[m]) return done(SPELL[m], "map");
  const sa = shortAns(item); if (!item.parts && norm(sa) === m) return done(sa, "answer");
  for (const x of [...(item.acc || []), ...((item.parts || []).flat())]) if (norm(x) === m && x !== x.toLowerCase()) return done(x, "acc");
  for (const txt of [item.a, item.why, item.q]) { const f = findCased(txt, m); if (f) return done(f, "item"); }
  if (corpus === null) corpus = CORPUS_ITEMS.map(i => `${i.a} . ${i.why || ""}`).join(" . ");
  const g = findCased(corpus, m); if (g) return done(g, "corpus");
  if (String(alt) !== String(alt).toLowerCase()) return done(String(alt), "alt");
  return done(titleCase(alt), "titlecase");
}

/* the accepted forms of a single-answer item: the display answer, its short form, and every `acc` */
export function altsOf(item) {
  const out = [], seen = new Set();
  for (const x of [item.a, shortAns(item), ...(item.acc || [])]) {
    if (x == null) continue; const n = norm(x); if (!n || seen.has(n)) continue; seen.add(n); out.push(String(x));
  }
  return out;
}
/* parts for list / keyword-outline judging */
export function partsOf(item) {
  if (item.parts && item.parts.length) return item.parts;
  if (item.kp && item.kp.length) return item.kp.map(p => (p.k && p.k.length ? p.k : [String(p.t).split(" — ")[0]]));
  return null;
}

function judgeParts(item, parts, need, raw) {
  const ni = norm(raw);
  const words = ni.split(" "), used = words.map(() => false), fixes = [], open = [], matched = [];
  const take = (i, k) => { for (let x = i; x < i + k; x++) used[x] = true; };
  const free = (i, k) => { for (let x = i; x < i + k; x++) if (used[x]) return false; return i + k <= words.length; };
  let hit = 0;
  parts.forEach((alts, pi) => {                        // 1) exactly spelled
    let got = false;
    for (const a of [...alts].sort((x, y) => y.length - x.length)) {
      const mw = norm(a).split(" "), k = mw.length; if (!mw[0]) continue;
      for (let i = 0; i + k <= words.length && !got; i++) if (free(i, k) && words.slice(i, i + k).join(" ") === mw.join(" ")) {
        take(i, k); got = true; matched[pi] = a;
        for (const L of alts) {                         // short form right, but a longer form attempted and misspelled
          const lm = norm(L), k2 = lm.split(" ").length; if (k2 <= k || !lm.includes(mw.join(" "))) continue;
          for (const st of [i, i - (k2 - k)]) {
            if (st < 0 || st + k2 > words.length) continue;
            const win = words.slice(st, st + k2).join(" ");
            // every extra word must itself look like an attempt at the longer form ("ethiopica" ~ "aethiopica", not "and" ~ "case")
            const ww = win.split(" "), lw = lm.split(" ");
            const extraOk = ww.every((w, x) => w === lw[x] || (lw[x].length >= 5 && fuzzyEq(w, lw[x])));
            if (win !== lm && extraOk && fuzzyEq(win, lm)) { take(st, k2); fixes.push(display(item, L)); break; }
          }
        }
      }
      if (got) break;
    }
    if (got) hit++; else open.push(pi);
  });
  for (const pi of open) {                               // 2) recognisable but misspelled
    const alts = parts[pi]; let got = null;
    for (const a of alts) {
      const m = norm(a), mw = m.split(" ").length; if (m.length < 5) continue;
      for (let k = Math.max(1, mw - 1); k <= mw + 1 && !got; k++)
        for (let i = 0; i + k <= words.length && !got; i++) if (free(i, k) && fuzzyEq(words.slice(i, i + k).join(" "), m)) { take(i, k); got = a; }
      if (got) break;
    }
    if (got) { hit++; matched[pi] = got; fixes.push(display(item, got)); }
  }
  const ok = hit >= need;
  const f = ok ? fixes : [];
  return { ok, slip: ok && f.length > 0, fixes: f, matched: matched.filter(Boolean), missing: Math.max(0, need - hit), hits: hit };
}

/* ---- judge a typed answer ---- */
export function judge(item, input) {
  const raw = String(input ?? "");
  const parts = partsOf(item);
  const need0 = parts ? Math.min(item.need || parts.length, parts.length) : 1;
  if (!raw.trim()) return { ok: false, slip: false, fixes: [], matched: [], missing: need0 };
  if (parts) return judgeParts(item, parts, need0, raw);
  const ni = norm(raw), pad = ` ${ni} `;
  const has = alt => { const m = norm(alt); return !!m && pad.includes(` ${m} `); };
  const res = (ok, fixes, m) => ({ ok, slip: ok && fixes.length > 0, fixes, matched: m ? [m] : [], missing: ok ? 0 : 1 });
  const alts = altsOf(item);
  const exact = alts.find(a => norm(a) === ni); if (exact) return res(true, [], exact);
  // whole answer almost equals a full (multi-word) accepted form → e.g. "Guadalupe Hildago"
  const wc = x => x.split(" ").length;
  const near = item.strict ? null : alts.find(a => { const m = norm(a); return m.includes(" ") && ni !== m && wc(ni) === wc(m) && fuzzyEq(ni, m); });
  const contained = alts.find(has);
  if (contained) return res(true, near ? [display(item, near)] : [], contained);
  if (item.strict) return res(false, []);               // answers where a near-miss means the opposite (colonizers / colonized)
  const a = near || alts.find(x => close(raw, x));
  return a ? res(true, [display(item, a)], a) : res(false, []);
}
export const spelledRight = (text, fixes) => { const pad = ` ${norm(text)} `; return fixes.every(f => pad.includes(` ${norm(f)} `)); };

/* ---- scan free text (essay outlines) for misspelled course names/terms ---- */
let LEX = null, OK = null;
export function setLexicon(words, okWords) { LEX = new Map(); (words || []).forEach(w => LEX.set(norm(w), w)); OK = new Set(okWords || []); }
export const setLex = words => setLexicon(words, []);
export async function loadLexicon() {      // browser helper: data/lexicon.js is generated by build/lexicon.mjs (C3)
  try { const m = await import("../../data/lexicon.js?v=2.0.0-dev.1"); setLexicon(m.LEXWORDS || m.default?.LEXWORDS || [], m.OKWORDS || m.default?.OKWORDS || []); return true; }
  catch { return false; }
}
function loadLex() { if (!LEX) { LEX = new Map(); OK = new Set(); } }
export function nearestLex(w) {
  loadLex();
  const tol = w.length <= 7 ? 1 : 2; let best = null, bd = 9;
  for (const [k, disp] of LEX) {
    if (k[0] !== w[0] || Math.abs(k.length - w.length) > tol) continue;
    const d = lev(w, k); if (d <= tol && d < bd) { bd = d; best = disp; }
  }
  return best;
}
export function flaggable(w) {            // shared with the build script that computes OKWORDS
  loadLex();
  if (w.length < 5 || LEX.has(w)) return false;
  if (LEX.has(w + "s") || (w.endsWith("s") && LEX.has(w.slice(0, -1)))) return false;
  return true;
}
const KNOWN = { fredrick: "Frederick", frederic: "Frederick", tubmen: "Tubman", lilioukalani: "Liliuokalani" };   // real words/names that are still wrong here
export function scanText(text) {
  loadLex(); const out = [], seen = new Set();
  for (const tok of String(text).match(/[A-Za-z\u00C0-\u00FF’'ʻ-]+/g) || []) {
    for (let piece of tok.split("-")) {
      piece = piece.replace(/[’']s$/i, "").replace(/^[’']+|[’']+$/g, "");
      if (/[’']/.test(piece)) continue;                     // contractions
      const w = norm(piece);
      if (KNOWN[w] && !seen.has(w)) { seen.add(w); out.push({ word: piece, suggestion: KNOWN[w] }); continue; }
      if (!w || w.includes(" ") || seen.has(w) || OK.has(w) || !flaggable(w)) continue;
      seen.add(w);
      const best = nearestLex(w); if (best) out.push({ word: piece, suggestion: best });
    }
  }
  return out;
}

export default { norm, lev, tolOf, close, shortAns, display, judge, spelledRight, scanText, findCased, flaggable, nearestLex,
  setLex, setLexicon, loadLexicon, setCorpus, setSpellMap, altsOf, partsOf };
