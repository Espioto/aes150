/* Answer checking + spelling correction. Pure functions (no DOM) so the build audit can load this file too. */
(function (root) {
"use strict";
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ")
  .replace(/['’‘`]/g, "").replace(/[“”".,!?;:()\[\]{}\/\\\-–—]/g, " ").replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();

/* Damerau-Levenshtein (swapped neighbours count as one slip, e.g. "Tiano") */
function lev(a, b) {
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
const tolOf = m => m.length <= 4 ? 0 : m.length <= 7 ? 1 : m.length <= 12 ? 2 : 3;
const digits = x => x.replace(/\D/g, "");
const fuzzyEq = (a, m) => digits(a) === digits(m) && lev(a, m) <= tolOf(m);   // typos allowed, but never in numbers (13th ≠ 14th)
function close(inp, alt) {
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

const shortAns = x => (x && typeof x === "object") ? (x.s || shortAns(String(x.a)))
  : String(x).replace(/\s*\([^)]*\)/g, "").replace(/\s+—.*$/s, "").replace(/[“”]/g, "").replace(/\s+/g, " ").trim();

/* ---- correctly-cased spelling for an accepted answer ---- */
const SMALL = new Set(["de", "of", "and", "the", "to", "in", "v", "a"]);
const titleCase = s => String(s).split(" ").map((w, i) => i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
function clean(s) {
  s = s.replace(/[()\[\]“”"]/g, "").replace(/^['‘]+/, "");
  let p; do { p = s; s = s.replace(/[’,:;!?]+$/, "").replace(/([A-Za-z\u00C0-\u00FF]{3,})\.$/, "$1"); } while (s !== p);
  return s.trim();
}
function findCased(text, m) {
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
let corpus = null;
function display(item, alt, how) {
  const m = norm(alt), S = typeof SPELL !== "undefined" ? SPELL : {};
  const done = (v, h) => { if (how) how.via = h; return v; };
  if (S[m]) return done(S[m], "map");
  const sa = shortAns(item); if (!item.parts && norm(sa) === m) return done(sa, "answer");
  for (const txt of [item.a, item.why, item.q]) { const f = findCased(txt, m); if (f) return done(f, "item"); }
  if (!corpus) corpus = ITEMS.map(i => `${i.a} . ${i.why || ""}`).join(" . ");
  const g = findCased(corpus, m); if (g) return done(g, "corpus");
  return done(titleCase(alt), "titlecase");
}

/* ---- judge a typed answer: { ok, fixes: [correct spellings the student needs] } ---- */
function judge(item, input) {
  const raw = String(input || ""); if (!raw.trim()) return { ok: false, fixes: [] };
  const ni = norm(raw), pad = ` ${ni} `;
  const has = alt => { const m = norm(alt); return !!m && pad.includes(` ${m} `); };
  if (item.parts) {                                   // list answers: every word can only count toward one part
    const words = ni.split(" "), used = words.map(() => false), fixes = [], open = [];
    const take = (i, k) => { for (let x = i; x < i + k; x++) used[x] = true; };
    const free = (i, k) => { for (let x = i; x < i + k; x++) if (used[x]) return false; return i + k <= words.length; };
    let hit = 0;
    for (const alts of item.parts) {                    // 1) exactly spelled
      let got = false;
      for (const a of [...alts].sort((x, y) => y.length - x.length)) {
        const mw = norm(a).split(" "), k = mw.length;
        for (let i = 0; i + k <= words.length && !got; i++) if (free(i, k) && words.slice(i, i + k).join(" ") === mw.join(" ")) {
          take(i, k); got = true;
          for (const L of alts) {                         // short form spelled right, but a longer form attempted and misspelled ("dysaesthesia ethiopica")
            const lm = norm(L), k2 = lm.split(" ").length; if (k2 <= k || !lm.includes(mw.join(" "))) continue;
            for (const st of [i, i - (k2 - k)]) {
              if (st < 0 || st + k2 > words.length) continue;
              const win = words.slice(st, st + k2).join(" ");
              if (win !== lm && fuzzyEq(win, lm)) { take(st, k2); fixes.push(display(item, L)); break; }
            }
          }
        }
        if (got) break;
      }
      if (got) hit++; else open.push(alts);
    }
    for (const alts of open) {                          // 2) recognisable but misspelled
      let got = null;
      for (const a of alts) {
        const m = norm(a), mw = m.split(" ").length; if (m.length < 5) continue;
        for (let k = Math.max(1, mw - 1); k <= mw + 1 && !got; k++)
          for (let i = 0; i + k <= words.length && !got; i++) if (free(i, k) && fuzzyEq(words.slice(i, i + k).join(" "), m)) { take(i, k); got = a; }
        if (got) break;
      }
      if (got) { hit++; fixes.push(display(item, got)); }
    }
    const ok = hit >= (item.need || item.parts.length);
    return { ok, fixes: ok ? fixes : [] };
  }
  const alts = item.acc && item.acc.length ? item.acc : [shortAns(item)];
  if (alts.some(a => norm(a) === ni)) return { ok: true, fixes: [] };
  // whole answer almost equals a full (multi-word) accepted form → e.g. "Antonyo Gramsci"
  const wc = x => x.split(" ").length;
  const near = item.strict ? null : alts.find(a => { const m = norm(a); return m.includes(" ") && ni !== m && wc(ni) === wc(m) && fuzzyEq(ni, m); });
  if (alts.some(has)) return { ok: true, fixes: near ? [display(item, near)] : [] };
  if (item.strict) return { ok: false, fixes: [] };     // answers where a near-miss means the opposite (colonizers / colonized)
  const a = near || alts.find(x => close(raw, x));
  return a ? { ok: true, fixes: [display(item, a)] } : { ok: false, fixes: [] };
}
const spelledRight = (text, fixes) => { const pad = ` ${norm(text)} `; return fixes.every(f => pad.includes(` ${norm(f)} `)); };

/* ---- scan free text (essay outlines) for misspelled course names/terms ---- */
let LEX = null, OK = null;
function loadLex() {
  if (LEX) return;
  LEX = new Map(); (typeof LEXWORDS !== "undefined" ? LEXWORDS : []).forEach(w => LEX.set(norm(w), w));
  OK = new Set(typeof OKWORDS !== "undefined" ? OKWORDS : []);
}
function nearestLex(w) {
  const tol = w.length <= 7 ? 1 : 2; let best = null, bd = 9;
  for (const [k, disp] of LEX) {
    if (k[0] !== w[0] || Math.abs(k.length - w.length) > tol) continue;
    const d = lev(w, k); if (d <= tol && d < bd) { bd = d; best = disp; }
  }
  return best;
}
function flaggable(w) {            // shared with the build script that computes OKWORDS
  if (w.length < 5 || LEX.has(w)) return false;
  if (LEX.has(w + "s") || (w.endsWith("s") && LEX.has(w.slice(0, -1)))) return false;
  return true;
}
const KNOWN = { fredrick: "Frederick", frederic: "Frederick", phyllis: "Phillis", hemmings: "Hemings", tubmen: "Tubman", pocahantas: "Pocahontas" };   // real names/words that are still wrong here
function scanText(text) {
  loadLex(); const out = [], seen = new Set();
  for (const tok of String(text).match(/[A-Za-z\u00C0-\u00FF’'-]+/g) || []) {
    for (let piece of tok.split("-")) {
      piece = piece.replace(/[’']s$/i, "").replace(/^[’']+|[’']+$/g, "");
      if (/[’']/.test(piece)) continue;                     // contractions
      const w = norm(piece);
      if (KNOWN[w] && !seen.has(w)) { seen.add(w); out.push([piece, KNOWN[w]]); continue; }
      if (!w || w.includes(" ") || seen.has(w) || OK.has(w) || !flaggable(w)) continue;
      seen.add(w);
      const best = nearestLex(w); if (best) out.push([piece, best]);
    }
  }
  return out;
}
function setLex(words) { LEX = new Map(); words.forEach(w => LEX.set(norm(w), w)); OK = new Set(); }

const api = { norm, lev, tolOf, close, shortAns, display, judge, spelledRight, scanText, findCased, flaggable, nearestLex, setLex };
root.SPELLING = api;
if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
