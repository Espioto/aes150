// Exercise generators (PLAN §4.2, contract §6.2). Pure functions of (items, seed) — no DOM, no store.
//   capabilities(item, { bank }) → Set<type>
//   make(type, items, rng, { bank, pool, companions }) → Exercise | null      items[0] = the primary item
//   makeSeeded(type, items, seed, opts) → same as make with a fixed seed (multiplayer: host sends { t, ids, seed })
//   grade(ex, response) → { ok, items:[{ id, ok, slip, grade, fixes }], fixes, detail }
//   solve(ex) → a perfect response · randomResponse(ex, rng) → a random response (simulation bots)
//   reveal(ex) → { main, lines:[…] }  the correct answer for the feedback panel
// Exercise = { type, grade:"recog"|"assist"|"recall", itemIds:[…], seed, prompt, data:{ ask, … }, secs }
// Response shapes: mc/picmc {choice} · tf {value} · match {pairs:{leftKey:rightKey}} · sort {placed:[bucketIdx…]}
//   order {order:[key…]} · cloze {fills:[text…]} · build {picked:[chipIdx…]} | {tokens:[tokenIdx…]} · typed/pictyped/list/outline {text}
import { ITEMS } from "../../data/index.js?v=2.0.12";
import * as J from "./judge.js?v=2.0.12";
import { makeRng } from "./rng.js?v=2.0.12";
import { isScorable } from "./scorable.js?v=2.0.12";

export const TYPES = ["mc", "tf", "match", "sort", "picmc", "order", "cloze", "build", "typed", "list", "outline", "pictyped"];
export const GRADE = { mc: "recog", tf: "recog", match: "recog", sort: "recog", picmc: "recog", order: "assist", cloze: "assist", build: "assist", typed: "recall", list: "recall", outline: "recall", pictyped: "recall" };
export const LEVEL = { recog: 0, assist: 1, recall: 2 };
export const BY_LEVEL = [["mc", "tf", "match", "sort", "picmc"], ["order", "cloze", "build"], ["typed", "list", "outline", "pictyped"]];
export const RECALL_TYPES = BY_LEVEL[2];
export const NAMES = { mc: "Multiple choice", tf: "True or false", match: "Match", sort: "Sort", picmc: "Picture", order: "Put in order", cloze: "Fill the blanks", build: "Build the answer", typed: "Type it", list: "Type the list", outline: "Keyword outline", pictyped: "Picture — type it" };
const SECS = { mc: 20, tf: 15, picmc: 20, match: 45, sort: 45, order: 45, cloze: 40, build: 40, typed: 30, pictyped: 30, list: 60, outline: 60 };

/** level (0 recog / 1 assist / 2 recall) of a type for an item — match on a long item's key points is "assist" */
export function levelOf(type, item) { if (type === "match" && item && item.type === "long") return 1; return LEVEL[GRADE[type]]; }

// ---------------------------------------------------------------- helpers
export const scorable = isScorable;          // shared rule (engine/scorable.js): noscore / noScore / displayOnly / no answer → never scored
const nrm = J.norm;
const uniqBy = (arr, f) => { const s = new Set(), out = []; for (const x of arr) { const k = f(x); if (!k || s.has(k)) continue; s.add(k); out.push(x); } return out; };
export const ansText = i => (i.type === "list" || i.type === "long") ? String(i.a) : J.shortAns(i);
const splitKp = t => { const s = String(t); const m = s.split(/\s+[—–]\s+/); return m.length > 1 ? { head: m[0].trim(), detail: m.slice(1).join(" — ").trim() } : { head: s.trim(), detail: "" }; };
const kpHead = k => splitKp(k.t).head;
const words = s => String(s).trim().split(/\s+/).filter(Boolean);
const single = i => i && (i.type === "short" || i.type === "pic");

const IDX = new WeakMap(), PIDS = new WeakMap(); let pidN = 0;
const poolId = p => { let x = PIDS.get(p); if (!x) { x = ++pidN; PIDS.set(p, x); } return x; };
const poolSig = p => { let x = PIDS.get(p); if (!x) { x = [...new Set(p.map(i => i.deck))].sort().join(",") + ":" + p.length; PIDS.set(p, x); } return x; };
const countUpTo = (arr, f, k) => { let n = 0; for (const x of arr) if (f(x) && ++n >= k) return n; return n; };
function index(bank) {
  let x = IDX.get(bank); if (x) return x;
  const all = bank.filter(scorable);
  x = { all, byId: Object.fromEntries(all.map(i => [i.id, i])), caps: new Map(), dis: new Map() };
  IDX.set(bank, x); return x;
}
const bankOf = opts => (opts && opts.bank) || ITEMS;

/** wrong answers for a single-answer item: hand-written ch first, then same deck + cat, then same cat. Never passes the checker. */
function distractors(item, bank, r, k = 3) {
  const X = index(bank);
  const key = item.id;
  let pool = X.dis.get(key);
  if (!pool) {
    const own = new Set(J.altsOf(item).map(nrm));
    const cand = [];
    const ok = s => { const n = nrm(s); return n && !own.has(n) && !J.judge(item, s).ok; };
    for (const c of item.ch || []) if (ok(c)) cand.push({ t: c, rank: 0 });
    const others = X.all.filter(o => o.id !== item.id && single(o) && o.cat === item.cat);
    const sameDeck = others.filter(o => o.deck === item.deck), otherDeck = others.filter(o => o.deck !== item.deck);
    for (const [arr, rank] of [[sameDeck, 1], [otherDeck, 2]]) {
      let n = 0;
      for (const o of arr) { const t = ansText(o); if (ok(t)) { cand.push({ t, rank }); if (++n > 12) break; } }
    }
    pool = uniqBy(cand, c => nrm(c.t));
    X.dis.set(key, pool);
  }
  if (!r) return pool.slice(0, k).map(c => c.t);
  const out = [];
  for (const rank of [0, 1, 2]) { const tier = r.shuffle(pool.filter(c => c.rank === rank)); for (const c of tier) { if (out.length >= k) break; out.push(c.t); } }
  return out.slice(0, k);
}
/** wrong options for a list / long item (things that are NOT part of the answer) */
/** readable checkbox labels for a list item's parts: the matching segment of the written answer when it lines up
    ("Legal (Page Law)" instead of the keyword "legal"), else the keyword, capitalised */
const capF = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const LBL = new WeakMap();
export function partLabels(item) {
  if (LBL.has(item)) return LBL.get(item);
  const a = String(item.a || ""), n = item.parts.length;
  let out = item.parts.map(p => capF(p[0]));
  for (const sep of [/\s*;\s*/, /\s*,\s*(?:and\s+)?|\s+and\s+/]) {
    const segs = a.split(sep).map(s => s.trim().replace(/[.]$/, "")).filter(Boolean);
    if (segs.length !== n) continue;
    out = segs.map((s, i) => item.parts[i].some(v => nrm(s).includes(nrm(v))) ? capF(s) : capF(item.parts[i][0]));
    break;
  }
  LBL.set(item, out); return out;
}
function nonMembers(item, bank, r, k = 3) {
  const X = index(bank);
  const key = item.id + "|nm";
  let pool = X.dis.get(key);
  if (!pool) {
    const cand = [];
    if (item.type === "long") (item.distract || []).forEach(d => cand.push({ t: d, rank: 0 }));
    else {
      const ok = s => nrm(s) && !J.judge({ ...item, need: 1 }, s).ok;
      for (const c of item.ch || []) if (ok(c)) cand.push({ t: c, rank: 0 });
      const others = X.all.filter(o => o.id !== item.id && o.deck === item.deck && (o.cat === item.cat));
      let n = 0;
      // same topic first (plausible), then the rest of the deck
      for (const o of [...others.filter(o => o.topic === item.topic), ...others.filter(o => o.topic !== item.topic)]) {
        const ts = o.type === "list" ? partLabels(o) : single(o) ? [ansText(o)] : [];
        for (const t of ts) if (ok(t)) { cand.push({ t, rank: o.topic === item.topic ? 1 : 2 }); n++; }
        if (n > 24) break;
      }
    }
    pool = uniqBy(cand, c => nrm(c.t));
    X.dis.set(key, pool);
  }
  if (!r) return pool.slice(0, k).map(c => c.t);
  const out = [];
  for (const rank of [0, 1, 2]) for (const c of r.shuffle(pool.filter(c => c.rank === rank))) { if (out.length >= k) break; out.push(c.t); }
  return out;
}
/** the cased answer text inside `why`, for the auto cloze */
function clozeFromWhy(item) {
  if (!item.why) return null;
  const alts = J.altsOf(item).sort((a, b) => b.length - a.length);
  for (const a of alts) {
    const m = nrm(a); if (m.length < 3) continue;
    const cased = J.findCased(item.why, m);
    if (!cased) continue;
    const at = item.why.indexOf(cased); if (at < 0) continue;
    // keep only the sentence holding the answer, minus "Slide 12:" style prefixes, and require real context around the blank
    const w = item.why; let s0 = 0, s1 = w.length;
    for (const m of w.matchAll(/[.!?][”"’)]?\s+(?=[A-Z“"(])/g)) { if (m.index + m[0].length <= at) s0 = m.index + m[0].length; else if (m.index >= at + cased.length) { s1 = m.index + 1; break; } }
    let before = w.slice(s0, at), after = w.slice(at + cased.length, s1);
    before = before.replace(/^\s*(Slides?\s+[\d,\s–-]+(?:'s)?(?:\s+(?:scanned\s+)?note)?(?:\s+says?)?\s*[:.—-]?\s*)/i, "");
    const ctx = (before + " " + after).replace(/[^A-Za-z\s]/g, " ").split(/\s+/).filter(x => x.length > 2 && !/^(the|and|was|were|that|this|for|with|its|his|her|slide|slides|note|says|prints)$/i.test(x));
    if (ctx.length < 5) continue;
    return { before, blank: cased, after };
  }
  return null;
}
const parseCloze = s => {
  const segs = [], blanks = []; let last = 0; const re = /\{\{([^}]+)\}\}/g; let m;
  while ((m = re.exec(s))) { if (m.index > last) segs.push(s.slice(last, m.index)); segs.push({ b: blanks.length }); blanks.push(m[1].trim()); last = re.lastIndex; }
  if (last < s.length) segs.push(s.slice(last));
  return { segs, blanks };
};
const maskYears = t => String(t).replace(/\s*\(\s*1[5-9]\d\d(?:\s*[-–]\s*\d{2,4})?\s*\)/g, "").replace(/\b(in|of|by)\s+1[5-9]\d\d(?:[-–]\d{2,4})?\b/gi, "").replace(/\b1[5-9]\d\d(?:[-–]\d{2,4})?\b/g, "…").replace(/^[\s…]*[:,–—-]\s*/, "").replace(/\s{2,}/g, " ").trim();
const EVENTY = new Set(["event", "law", "treaty", "case", "date", "org", "work"]);
const orderable = o => Number.isInteger(o.year) && EVENTY.has(o.cat) && !!o.label;
const hasYear = t => /\b1[5-9]\d\d\b/.test(String(t));
const kpWithDetail = i => (i.kp || []).filter(k => splitKp(k.t).detail);

// companions for bundles (match / sort / order). `pool` restricts to the round's decks.
function companionsFor(type, item, bank, opts) {
  const X = index(bank);
  const pool = (opts && opts.pool) ? opts.pool.filter(scorable) : X.all;
  const prefer = (opts && opts.companions) || [];
  const fits = {
    match: o => o.label && (single(o) || o.type === "list") && o.id !== item.id,
    order: o => orderable(o) && o.id !== item.id,
    sort: o => o.group && o.id !== item.id,
  }[type];
  const seen = new Set(), out = [];
  for (const o of [...prefer, ...pool]) if (o && fits(o) && !seen.has(o.id)) { seen.add(o.id); out.push(o); }
  return out;
}
const MATCH_OK = (a, b) => nrm(a.label) !== nrm(b.label) && nrm(ansText(a)) !== nrm(ansText(b)) && !J.judge(a, ansText(b)).ok && !J.judge(b, ansText(a)).ok;

/** Only the formats the exam uses: multiple choice (Part I), fill-in (Part II), essays. Multi-answer questions are
    practiced as a checkbox list (Build: pick the right ones), never as "only one of these" multiple choice.
    No true/false, matching, sorting, ordering, fill-the-blanks or picture questions. */
export const EXAM_TYPES = ["mc", "build", "typed", "list", "outline"];
function examFormat(t, item) {
  if (!EXAM_TYPES.includes(t)) return false;
  if (t === "build") return item.type === "list" || item.type === "long";        // checkbox list only
  if (t === "mc") return single(item) || (item.type === "list" && !partial(item) && item.parts.length >= 3);   // "Which is NOT one?" like the exam
  return true;
}
/** true when the exam question only asks for some of the listed answers ("name 4 of the 6") */
export const partial = it => it.type === "list" ? (it.need || it.parts.length) < it.parts.length : it.type === "long" ? (it.need || it.kp.length) < it.kp.length : false;
// ---------------------------------------------------------------- capabilities
export function capabilities(item, opts = {}) {
  const bank = bankOf(opts);
  const X = index(bank);
  const poolKey = opts.pool ? "|p" + (opts.poolKey || poolSig(opts.pool)) : "";
  const ck = item.id + poolKey;
  if (X.caps.has(ck)) return new Set(X.caps.get(ck));
  const s = new Set();
  if (!scorable(item)) { X.caps.set(ck, s); return new Set(s); }
  const decks = companionsFor;
  if (single(item)) {
    const nd = distractors(item, bank, null, 3).length;
    if (item.type === "short") { s.add("typed"); if (nd >= 3) s.add("mc"); if (clozeFromWhy(item) && nd >= 2) s.add("cloze"); }
    if (item.img) { s.add("pictyped"); if (nd >= 3) { s.add("picmc"); s.add("mc"); } }
    if ((item.tf && item.tf.length) || (item.label && nd >= 1)) s.add("tf");
    { const w = words(ansText(item)).length; if (w >= 2 && w <= 7) s.add("build"); }
    if (item.label && countUpTo(decks("match", item, bank, opts), o => MATCH_OK(item, o), 3) >= 3) s.add("match");
    if (orderable(item)) { const c = decks("order", item, bank, opts); if (new Set(c.map(o => o.year).filter(y => y !== item.year)).size >= 3) s.add("order"); }
    if (item.group) { const c = decks("sort", item, bank, opts); if (new Set(c.map(o => o.group).filter(g => g !== item.group)).size >= 1 && c.length >= 4) s.add("sort"); }
    if (item.cloze) s.add("cloze");
  } else if (item.type === "list") {
    const nm = nonMembers(item, bank, null, 3).length;
    s.add("list"); if (item.cloze) s.add("cloze");
    // "Which is NOT one?" and Sort both need every listed answer, so only when the question asks for all of them
    if (!partial(item) && item.parts.length >= 3 && nm >= 1) s.add("mc"); else if (nm >= 3) s.add("mc");
    if ((item.tf && item.tf.length) || nm >= 1) s.add("tf");
    if (nm >= 2) { if (!partial(item)) s.add("sort"); s.add("build"); }
    if (item.label && countUpTo(decks("match", item, bank, opts), o => MATCH_OK(item, o), 3) >= 3) s.add("match");
    if (item.img) { s.add("pictyped"); }
  } else if (item.type === "long") {
    s.add("outline"); s.add("build"); s.add("mc"); s.add("tf"); if (!partial(item)) s.add("sort");
    if (kpWithDetail(item).length >= 3) s.add("match");
    if (kpWithDetail(item).length >= 2 || item.cloze) s.add("cloze");
  }
  if (Array.isArray(item.order) && item.order.length >= 3) s.add("order");
  for (const t of [...s]) if (!examFormat(t, item)) s.delete(t);
  if (single(item)) s.add("typed");
  X.caps.set(ck, s);
  return new Set(s);
}

// ---------------------------------------------------------------- make
export function makeSeeded(type, items, seed, opts = {}) { return make(type, items, makeRng(seed >>> 0), { ...opts, _seed: seed >>> 0 }); }

export function make(type, items, rng, opts = {}) {
  items = (Array.isArray(items) ? items : [items]).filter(Boolean);
  const item = items[0]; if (!item || !scorable(item)) return null;
  const bank = bankOf(opts);
  const seed = opts._seed != null ? opts._seed : (makeRng(rng).int(2 ** 31));
  const r = makeRng(seed);
  const gen = GEN[type]; if (!gen) return null;
  let ex = null;
  try { ex = gen(item, items, r, bank, opts); } catch (e) { if (opts.debug) throw e; ex = null; }
  if (!ex) return null;
  return { type, grade: ex.grade || GRADE[type], itemIds: ex.itemIds || [item.id], seed, prompt: ex.prompt, data: ex.data, secs: SECS[type] };
}

const GEN = {
  mc(item, _items, r, bank) {
    if (single(item)) {
      const d = distractors(item, bank, r, 3); if (d.length < 3) return null;
      const opts = r.shuffle([ansText(item), ...d]);
      return { prompt: item.q, data: { ask: "Pick the answer", options: opts, answer: opts.indexOf(ansText(item)), form: "one" } };
    }
    if (item.type === "list") {
      const nm = nonMembers(item, bank, r, 3);
      if (!partial(item) && item.parts.length >= 3 && nm.length >= 1) {
        const ins = r.sample(item.parts, 3).map(p => p[0]); const odd = nm[0];
        const opts = r.shuffle([...ins, odd]);
        return { prompt: item.q, data: { ask: "Three of these are correct answers. Which one is NOT?", lead: true, options: opts, answer: opts.indexOf(odd), form: "not" } };
      }
      return null;            // several right answers → checkbox list (Build), never "only one of these is right"
    }
    return null;
  },
  picmc(item, items, r, bank) {
    if (!item.img) return null;
    const d = distractors(item, bank, r, 3); if (d.length < 3) return null;
    const opts = r.shuffle([ansText(item), ...d]);
    return { prompt: item.q, data: { ask: "Who or what is this?", img: item.img, alt: item.alt || "Picture from the slides", options: opts, answer: opts.indexOf(ansText(item)), form: "one" } };
  },
  tf(item, _items, r, bank) {
    const hand = item.tf && item.tf.length ? item.tf : null;
    // hand-written statements first (2 of 3 times when an automatic one is also possible)
    const autoOk = single(item) ? !!item.label : (item.type === "list" || item.type === "long");
    if (hand && (!autoOk || r.next() < 0.67)) {
      const t = r.pick(hand);
      return { prompt: t.s, data: { ask: "True or false?", statement: t.s, value: !!t.v, fix: t.fix || "", cue: "" } };
    }
    const truth = r.chance(0.5);
    if (single(item)) {
      if (!item.label) return null;
      const d = distractors(item, bank, r, 1); if (!d.length && !truth) return null;
      const shown = truth || !d.length ? ansText(item) : d[0];
      const st = `${item.label}: ${shown}`;
      return { prompt: st, data: { ask: "True or false?", statement: st, value: shown === ansText(item), fix: shown === ansText(item) ? "" : `No — ${item.label}: ${ansText(item)}.`, cue: item.label, shown } };
    }
    if (item.type === "list") {
      const nm = nonMembers(item, bank, r, 1);
      const useTrue = truth || !nm.length;
      const shown = useTrue ? r.pick(item.parts)[0] : nm[0];
      const st = `${shown} is one of the answers.`;
      return { prompt: st, data: { ask: "True or false?", context: item.q, statement: st, value: useTrue, fix: useTrue ? "" : `No — the answer is ${item.a}.` } };
    }
    if (item.type === "long") {
      const useTrue = truth;
      const shown = useTrue ? r.pick(item.kp).t : r.pick(item.distract);
      return { prompt: shown, data: { ask: "True or false? This is one of the right points.", context: item.q, statement: shown, value: useTrue, fix: useTrue ? "" : `Not one of them. The points are: ${item.kp.map(kpHead).join("; ")}.` } };
    }
    return null;
  },
  match(item, items, r, bank, opts) {
    if (item.type === "long") {
      let kps = kpWithDetail(item); if (kps.length < 3) return null;
      kps = kps.length > 5 ? r.sample(kps, 5) : kps;
      const left = kps.map((k, x) => ({ k: "p" + x, t: splitKp(k.t).head }));
      const right = r.shuffle(kps.map((k, x) => ({ k: "p" + x, t: splitKp(k.t).detail })));
      return { grade: "assist", prompt: item.q, data: { ask: "Match each point to its detail", left, right, pairs: Object.fromEntries(left.map(l => [l.k, l.k])) } };
    }
    if (!item.label) return null;
    const L = r.fork("layout");
    let chosen = [item];
    const given = items.slice(1).filter(o => o.label);
    const coin = r.chance(0.5), pool = r.shuffle(companionsFor("match", item, bank, opts));
    if (given.length >= 3) chosen = [item, ...given.slice(0, 4)];
    else {
      const want = coin ? 4 : 5;
      for (const o of [...given, ...pool.filter(o => !given.includes(o))]) { if (chosen.length >= want) break; if (chosen.every(c => MATCH_OK(c, o))) chosen.push(o); }
    }
    if (chosen.length < 4) return null;
    const left = L.shuffle(chosen.map(o => ({ k: o.id, t: o.label })));
    const right = L.shuffle(chosen.map(o => ({ k: o.id, t: ansText(o) })));
    return { itemIds: chosen.map(o => o.id), prompt: "Match each clue to its answer", data: { ask: "Pick a clue, then its answer", left, right, pairs: Object.fromEntries(chosen.map(o => [o.id, o.id])) } };
  },
  sort(item, items, r, bank, opts) {
    if (item.type === "list" || item.type === "long") {
      if (partial(item)) return null;
      const ins = item.type === "list" ? item.parts.map(p => p[0]) : item.kp.map(kpHead);
      const nm = item.type === "list" ? nonMembers(item, bank, r, 4) : r.sample(item.distract, Math.min(4, item.distract.length)).map(d => splitKp(d).head);
      if (nm.length < 2) return null;
      const yes = ins.length > 6 ? r.sample(ins, 6) : ins;
      const no = nm.slice(0, Math.max(2, Math.min(4, 9 - yes.length)));
      const cards = r.shuffle([...yes.map(t => ({ t, b: 0 })), ...no.map(t => ({ t, b: 1 }))]);
      return { prompt: item.q, data: { ask: "Drag each card into a box: is it part of the answer to this question?", lead: true, mode: "member", buckets: ["Part of the answer", "Not part of the answer"], cards } };
    }
    if (!item.group) return null;
    const L = r.fork("layout");
    let chosen = [item];
    const given = items.slice(1).filter(o => o.group);
    if (given.length >= 3) chosen = [item, ...given];
    else {
      const comp = companionsFor("sort", item, bank, opts);
      const groups = uniqBy(r.shuffle(comp.map(o => o.group)).filter(g => g !== item.group), g => g);
      if (!groups.length) return null;
      const bucketGroups = [item.group, ...groups.slice(0, r.chance(0.5) ? 2 : 3)];
      const used = new Set([nrm(ansText(item))]);
      bucketGroups.forEach((g, bi) => {
        let n = bi === 0 ? 1 : 0;
        for (const o of r.shuffle(comp.filter(o => o.group === g))) { if (n >= 3 || chosen.length >= 10) break; const t = ansText(o); if (used.has(nrm(t))) continue; used.add(nrm(t)); chosen.push(o); n++; }
      });
    }
    const buckets = uniqBy(chosen.map(o => o.group), g => g);
    if (buckets.length < 2 || chosen.length < 4) return null;
    const cards = L.shuffle(chosen.map(o => ({ t: ansText(o), b: buckets.indexOf(o.group), id: o.id })));
    return { itemIds: chosen.map(o => o.id), prompt: "Which group does each belong to?", data: { ask: "Drag each card into its group's box", mode: "group", buckets, cards } };
  },
  order(item, items, r, bank, opts) {
    let rows, answer, itemIds = [item.id], prompt;
    const yearMode = orderable(item) && (items.length > 1 || r.chance(0.4)) && (items.length > 3 || companionsFor("order", item, bank, opts).length >= 3);
    if (Array.isArray(item.order) && item.order.length >= 3 && !yearMode) {
      const seq = item.order.length > 6 ? item.order.slice(0, 6) : item.order;
      rows = seq.map((t, x) => ({ k: "o" + x, t })); answer = rows.map(x => x.k);
      prompt = item.q;
    } else {
      if (!orderable(item)) return null;
      let chosen = [item]; const years = new Set([item.year]);
      const given = items.slice(1).filter(o => Number.isInteger(o.year));
      const want = r.chance(0.5) ? 4 : 5;
      if (given.length >= 3) chosen = [item, ...given];
      else for (const o of [...given, ...r.shuffle(companionsFor("order", item, bank, opts))]) { if (chosen.length >= want) break; if (!years.has(o.year)) { years.add(o.year); chosen.push(o); } }
      if (chosen.length < 4) return null;
      rows = chosen.map(o => (o.cat === "date" || o.cat === "number" || hasYear(ansText(o)))
        ? { k: o.id, t: maskYears(o.label || o.q), sub: "", y: o.year }
        : { k: o.id, t: ansText(o), sub: o.label ? maskYears(o.label) : "", y: o.year });
      answer = chosen.slice().sort((a, b) => a.year - b.year).map(o => o.id);
      itemIds = chosen.map(o => o.id);
      prompt = "Put these in order, earliest first";
    }
    const L = r.fork("layout");
    let shuffled = L.shuffle(rows);
    for (let t = 0; t < 5 && shuffled.every((x, i) => x.k === answer[i]); t++) shuffled = L.shuffle(rows);
    if (shuffled.every((x, i) => x.k === answer[i])) shuffled = rows.slice().reverse();
    return { itemIds, prompt, data: { ask: "Earliest at the top. Move rows with Alt+↑/↓ or the arrow buttons.", rows: shuffled, answer } };
  },
  cloze(item, _items, r, bank) {
    let segs, blanks, extra = [];
    let groups = null, given = false;
    if (item.cloze && (item.type === "short" || item.type === "list" || r.chance(0.7))) {
      ({ segs, blanks } = parseCloze(item.cloze)); extra = item.type === "list" || item.type === "long" ? nonMembers(item, bank, r, 3) : distractors(item, bank, r, 3);
      const need = item.type === "list" ? Math.min(item.need || blanks.length, blanks.length) : blanks.length;
      if (need < blanks.length) {           // "name 3 of the 4": fill some in, so only `need` blanks are asked
        const g0 = clozeGroups({ segs }); const show = new Set(r.sample(blanks.map((_, i) => i), blanks.length - need));
        const map = {}; const nb = []; const ns = [];
        for (const sg of segs) { if (typeof sg === "string" || show.has(sg.b)) { const t = typeof sg === "string" ? sg : blanks[sg.b]; if (typeof ns[ns.length - 1] === "string") ns[ns.length - 1] += t; else ns.push(t); } else { map[sg.b] = nb.length; ns.push({ b: nb.length }); nb.push(blanks[sg.b]); } }
        groups = g0.map(g => g.filter(i => !show.has(i)).map(i => map[i])).filter(g => g.length); segs = ns; blanks = nb; given = true;
      }
    }
    else if (single(item)) {
      const w = clozeFromWhy(item); if (!w) return null;
      segs = [w.before, { b: 0 }, w.after].filter(x => x !== ""); blanks = [w.blank]; extra = distractors(item, bank, r, 3);
      if (extra.length < 2) return null;
    } else if (item.type === "list") {
      return null;   // bare list answers make order-free blanks with no sentence around them: Build/Sort/Type the list cover these
    } else if (item.type === "long") {
      let kps = kpWithDetail(item); if (kps.length < 2) return null;
      kps = r.sample(kps, Math.min(3, kps.length));
      segs = []; blanks = [];
      kps.forEach((k, x) => { const s = splitKp(k.t); if (x) segs.push("\n"); segs.push({ b: blanks.length }); segs.push(" — " + s.detail); blanks.push(s.head); });
      extra = r.sample(item.distract, Math.min(3, item.distract.length)).map(d => splitKp(d).head);
    } else return null;
    const bank2 = uniqBy([...blanks, ...extra.slice(0, blanks.length > 2 ? 2 : 3)], nrm);
    const anyOrder = (groups || clozeGroups({ segs })).some(g => g.length > 1);
    return { prompt: item.q, data: { ask: (given ? "Some are filled in for you. " : "") + (anyOrder ? "Fill each blank from the word bank — items in a list can go in any order" : "Fill each blank from the word bank"), segs, blanks, ...(groups ? { groups } : {}), bank: r.shuffle(bank2), ...(item.type === "pic" && item.img ? { img: item.img, alt: item.alt } : {}) } };
  },
  build(item, _items, r, bank) {
    if (item.type === "long") {
      const right = item.kp.length > 4 ? r.sample(item.kp, 4) : item.kp;
      const wrong = r.sample(item.distract, Math.min(3, item.distract.length));
      const chips = r.shuffle([...right.map(k => ({ t: k.t, ok: true })), ...wrong.map(t => ({ t, ok: false }))]);
      const pick = Math.min(item.need || right.length, right.length);
      return { prompt: item.q, data: { ask: pick < right.length ? `Pick any ${pick} right points — more than ${pick} are right, any ${pick} count` : `Pick the ${right.length} right points`, mode: "chips", chips, pick, total: right.length } };
    }
    if (item.type === "list") {
      const labels = partLabels(item);
      const right = (item.parts.length > 5 ? r.sample(item.parts.map((_, i) => i), 5) : item.parts.map((_, i) => i)).map(i => labels[i]);
      // wrong options that look like the right ones (similar length), so the style doesn't give the answer away
      const wc = s => String(s).split(/\s+/).length, avg = right.reduce((t, s) => t + wc(s), 0) / right.length;
      nonMembers(item, bank, null, 1); const pool = r.shuffle([...(index(bank).dis.get(item.id + "|nm") || [])]);
      // most plausible first (its own wrong answers, then the same topic), similar length within a rank
      const nm = pool.sort((x, y) => x.rank - y.rank || Math.abs(wc(x.t) - avg) - Math.abs(wc(y.t) - avg)).slice(0, 3).map(c => c.t); if (nm.length < 2) return null;
      const chips = r.shuffle([...right.map(t => ({ t, ok: true })), ...nm.map(t => ({ t, ok: false }))]);
      const pick = Math.min(item.need || right.length, right.length);
      return { prompt: item.q, data: { ask: pick < right.length ? `Pick any ${pick} that belong — more than ${pick} are right, any ${pick} count` : `Pick all ${right.length} that belong`, mode: "chips", chips, pick, total: right.length } };
    }
    const ans = words(ansText(item)); if (ans.length < 2 || ans.length > 7) return null;
    const decoyPool = uniqBy(distractors(item, bank, r, 3).flatMap(words).filter(w => !ans.some(a => nrm(a) === nrm(w))), nrm);
    const decoys = r.sample(decoyPool, Math.min(3, decoyPool.length));
    const tokens = r.shuffle([...ans, ...decoys]);
    return { prompt: item.q, data: { ask: "Build the answer — tap the words in order", mode: "words", tokens, answer: ans, ...(item.img ? { img: item.img, alt: item.alt } : {}) } };
  },
  typed(item) {
    if (!single(item)) return null;
    return { prompt: item.q, data: { ask: "Type the answer — spelling counts" } };
  },
  pictyped(item) {
    if (!item.img) return null;
    return { prompt: item.q, data: { ask: "Type the answer — spelling counts", img: item.img, alt: item.alt || "Picture from the slides" } };
  },
  list(item) {
    if (item.type !== "list") return null;
    const need = Math.min(item.need || item.parts.length, item.parts.length);
    return { prompt: item.q, data: { ask: `Type ${need === item.parts.length ? "all " + need : need + " of " + item.parts.length} — separate with commas or new lines`, need, total: item.parts.length } };
  },
  outline(item) {
    if (item.type !== "long") return null;
    const need = Math.min(item.need || item.kp.length, item.kp.length);
    return { prompt: item.q, data: { ask: `List ${need} point${need > 1 ? "s" : ""} — keywords are enough`, need, total: item.kp.length } };
  },
};

// ---------------------------------------------------------------- grade / solve / reveal
const itemOf = (id, opts) => index(bankOf(opts)).byId[id] || (opts && opts.byId && opts.byId[id]);
/** Groups of blank indices that are interchangeable: consecutive blanks separated only by ", " / " and " / "; " / " or ". */
export function clozeGroups(d) {
  const groups = []; let cur = [], gap = true;
  for (const s of d.segs) {
    if (typeof s === "string") { if (!/^\s*(,|;|,?\s+and|,?\s+or|&)\s*$/i.test(s)) { if (cur.length) groups.push(cur); cur = []; } continue; }
    cur.push(s.b);
  }
  if (cur.length) groups.push(cur);
  return groups;
}
/** wrong blank indices, letting blanks in the same interchangeable group be filled in any order */
function clozeWrong(d, f) {
  const wrong = [];
  for (const g of (d.groups || clozeGroups(d))) {
    if (g.length < 2) { for (const i of g) if (nrm(f[i]) !== nrm(d.blanks[i])) wrong.push(i); continue; }
    const pool = g.map(i => nrm(d.blanks[i]));
    const ok = new Set();
    for (const i of g) { const k = pool.indexOf(nrm(f[i])); if (k >= 0) { pool.splice(k, 1); ok.add(i); } }
    for (const i of g) if (!ok.has(i)) wrong.push(i);
  }
  return wrong.sort((x, y) => x - y);
}
export function grade(ex, resp = {}, opts = {}) {
  const d = ex.data, g = ex.grade, ids = ex.itemIds;
  const all = ok => ({ ok, items: ids.map(id => ({ id, ok, slip: false, grade: g, fixes: [] })), fixes: [], detail: {} });
  switch (ex.type) {
    case "mc": case "picmc": return { ...all(resp.choice === d.answer), detail: { choice: resp.choice } };
    case "tf": return { ...all(resp.value === d.value), detail: { value: resp.value } };
    case "match": {
      const pairs = resp.pairs || {}; const wrong = d.left.filter(l => pairs[l.k] !== d.pairs[l.k]).map(l => l.k);
      if (ids.length > 1 && d.left.every(l => ids.includes(l.k))) {
        const items = ids.map(id => ({ id, ok: !wrong.includes(id), slip: false, grade: g, fixes: [] }));
        return { ok: !wrong.length, items, fixes: [], detail: { wrong } };
      }
      return { ...all(!wrong.length), detail: { wrong } };
    }
    case "sort": {
      const placed = resp.placed || []; const wrong = d.cards.map((c, i) => placed[i] === c.b ? -1 : i).filter(i => i >= 0);
      if (d.mode === "group") {
        const items = ids.map(id => ({ id, ok: d.cards.every((c, i) => c.id !== id || placed[i] === c.b), slip: false, grade: g, fixes: [] }));
        return { ok: !wrong.length, items, fixes: [], detail: { wrong } };
      }
      return { ...all(!wrong.length), detail: { wrong } };
    }
    case "order": {
      const ord = resp.order || []; const wrongPos = d.answer.map((k, i) => ord[i] === k ? -1 : i).filter(i => i >= 0);
      if (ids.length > 1) {
        const items = ids.map(id => ({ id, ok: ord.indexOf(id) === d.answer.indexOf(id), slip: false, grade: g, fixes: [] }));
        return { ok: !wrongPos.length, items, fixes: [], detail: { wrongPos } };
      }
      return { ...all(!wrongPos.length), detail: { wrongPos } };
    }
    case "cloze": { const f = resp.fills || []; const wrong = clozeWrong(d, f); return { ...all(!wrong.length), detail: { wrong } }; }
    case "build": {
      if (d.mode === "chips") { const p = new Set(resp.picked || []); const nRight = [...p].filter(i => d.chips[i] && d.chips[i].ok).length; const ok = [...p].every(i => d.chips[i] && d.chips[i].ok) && nRight >= Math.min(d.pick || Infinity, d.chips.filter(c => c.ok).length); return { ...all(ok), detail: { picked: [...p] } }; }
      const built = (resp.tokens || []).map(i => d.tokens[i]); const bt = nrm(built.join(" ")), at = nrm(d.answer.join(" "));
      const sw = at.split(" and "); const it = itemOf(ids[0], opts);
      const ok = bt === at || (sw.length === 2 && bt === `${sw[1]} and ${sw[0]}`) || (built.length === d.answer.length && !!it && J.judge(it, built.join(" ")).ok);
      return { ...all(ok), detail: { built } };
    }
    case "typed": case "pictyped": case "list": case "outline": {
      const item = itemOf(ids[0], opts); const r = J.judge(item, resp.text || "");
      return { ok: r.ok, items: [{ id: ids[0], ok: r.ok, slip: r.slip, grade: g, fixes: r.fixes }], fixes: r.fixes, detail: { judge: r, text: resp.text || "" } };
    }
  }
  return all(false);
}
export function solve(ex, opts = {}) {
  const d = ex.data;
  switch (ex.type) {
    case "mc": case "picmc": return { choice: d.answer };
    case "tf": return { value: d.value };
    case "match": return { pairs: { ...d.pairs } };
    case "sort": return { placed: d.cards.map(c => c.b) };
    case "order": return { order: d.answer.slice() };
    case "cloze": return { fills: d.blanks.slice() };
    case "build": if (d.mode === "chips") return { picked: d.chips.map((c, i) => c.ok ? i : -1).filter(i => i >= 0) };
      { const used = new Set(); return { tokens: d.answer.map(w => { const i = d.tokens.findIndex((t, k) => !used.has(k) && t === w); used.add(i); return i; }) }; }
    case "typed": case "pictyped": return { text: ansText(itemOf(ex.itemIds[0], opts)) };
    case "list": { const it = itemOf(ex.itemIds[0], opts); return { text: it.parts.slice(0, d.need).map(p => p[0]).join(", ") }; }
    case "outline": { const it = itemOf(ex.itemIds[0], opts); return { text: it.kp.slice(0, d.need).map(k => k.k[0]).join(", ") }; }
  }
  return {};
}
export function randomResponse(ex, rng, opts = {}) {
  const r = makeRng(rng); const d = ex.data;
  if (r.chance(0.5)) return solve(ex, opts);
  switch (ex.type) {
    case "mc": case "picmc": return { choice: r.int(d.options.length) };
    case "tf": return { value: r.chance(0.5) };
    case "match": { const rk = r.shuffle(d.right.map(x => x.k)); return { pairs: Object.fromEntries(d.left.map((l, i) => [l.k, rk[i]])) }; }
    case "sort": return { placed: d.cards.map(() => r.int(d.buckets.length)) };
    case "order": return { order: r.shuffle(d.answer) };
    case "cloze": return { fills: d.blanks.map(() => r.pick(d.bank)) };
    case "build": return d.mode === "chips" ? { picked: d.chips.map((_, i) => i).filter(() => r.chance(0.5)) } : { tokens: r.shuffle(d.tokens.map((_, i) => i)).slice(0, d.answer.length) };
    default: { const s = solve(ex, opts).text || ""; return { text: r.chance(0.5) ? s.split("").map((c, i) => i === 2 ? "x" : c).join("") : "no idea" }; }
  }
}
export function reveal(ex, opts = {}) {
  const d = ex.data, it = itemOf(ex.itemIds[0], opts);
  switch (ex.type) {
    case "mc": case "picmc": return d.form === "not" ? { main: `Not one of them: ${d.options[d.answer]}`, lines: [`The answer: ${it.a}`] } : { main: d.options[d.answer], lines: it && d.form === "one" ? [] : it ? [`Full answer: ${it.a}`] : [] };
    case "tf": return { main: d.value ? "True" : "False", lines: [d.fix, it && it.type !== "long" ? `Answer: ${it.a}` : ""].filter(Boolean) };
    case "match": return { main: "", lines: d.left.map(l => `${l.t} → ${d.right.find(x => x.k === d.pairs[l.k]).t}`) };
    case "sort": return { main: "", lines: d.buckets.map((b, bi) => `${b}: ${d.cards.filter(c => c.b === bi).map(c => c.t).join(" · ")}`) };
    case "order": { const byK = Object.fromEntries(d.rows.map(x => [x.k, x])); return { main: "", lines: d.answer.map((k, i) => `${i + 1}. ${byK[k].t}${byK[k].y ? ` (${byK[k].y})` : ""}`) }; }
    case "cloze": return { main: d.segs.map(s => typeof s === "string" ? s : d.blanks[s.b]).join(""), lines: [] };
    case "build": return d.mode === "chips" ? { main: d.pick < d.chips.filter(c => c.ok).length ? `Any ${d.pick} of these ${d.chips.filter(c => c.ok).length} count:` : "", lines: d.chips.filter(c => c.ok).map(c => c.t) } : { main: d.answer.join(" "), lines: [] };
    case "list": return { main: it.a, lines: [`Any ${d.need} of the ${d.total} count.`] };
    case "outline": return { main: it.a, lines: it.kp.map(k => k.t) };
    default: return { main: it ? it.a : "", lines: [] };
  }
}
export default { TYPES, GRADE, LEVEL, BY_LEVEL, NAMES, capabilities, make, makeSeeded, grade, solve, randomResponse, reveal, levelOf, ansText, scorable };
