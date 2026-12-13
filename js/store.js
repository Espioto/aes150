// js/store.js — local progress model (PLAN §4.1, contract §6.2). Owner: F1.
//
// Everything lives in localStorage[LS_KEY] ("aes150.m2.v1"). No network.
//
//   get(id) → rec                     rec = { st:0-5, due, last, ok, bad, lapses, lastType }  (times = ms epoch)
//   record(id, { ok, grade, type, slip, source }) → { before, after }
//        grade: "recog" | "assist" | "recall"   (default "recog")
//        ok:    true = correct; false = wrong OR "I don't know"
//        slip:  true = right answer with a spelling slip (counts as correct, stage does not rise, due in 10 min)
//        XP IS AWARDED HERE (recog +4, assist +6, recall +10, slip +3). Pass { xp:false } to suppress
//        (e.g. multiplayer modes that have their own XP rules). Do NOT also call addXp() per answer.
//   undoLast(id) → { before, after } | null   "I was right": reverses the last WRONG mark of this item
//        (restores the record from before that mark and applies it as a correct answer of the same grade).
//   status(id) → "new" | "learning" | "almost" | "mastered" | "struggling"
//   stats(now?) → { mastered, seen, total, pct, ready, due, fresh, learning, almost, struggling,
//                   top:{ mastered, total }, byDeck:{ D7:{ mastered, seen, total, ready, pct } } }
//        pct and ready are integer percents 0-100. "Mastered" = stage ≥ 4. total excludes noScore/displayOnly/answerless items.
//   addXp(n, why)  — why starting with "round" | "game" | "mock" | "race" | "raid" also marks today as a
//                    "finished round" day for the streak. Use addXp(20, "round") at the end of a Learn round.
//   xp()  streak()  today()  days()
//   settings.get(key?) / settings.set(key, value) / settings.set({ ... })   → emits "settings"
//   best(key) / setBest(key, value, { lower }) → true if it is a new best        (games)
//   data(key[, value])   small per-feature scratch space included in the export (mock, essay drafts…)
//   questioned(id) / markQuestioned(id)      "You questioned this answer" (Disagree? sent from this device)
//   exportCode() → string     importCode(s) → { items }   (throws Error with a readable message)
//   reset()   wipes progress, XP, days, bests, data, questioned; keeps settings
//   on("change" | "xp" | "settings", fn) → unsubscribe()
//   _setClock(fn) / _reload()  test hooks
import { LS_KEY, OLD_LS_KEYS } from "./config.js?v=2.0.20";
import { ITEMS } from "../data/index.js?v=2.0.20";
import { isScorable } from "./engine/scorable.js?v=2.0.20";
import TWINS from "../data/twins.js?v=2.0.20";

/* twins: same fact, different wording → one shared record, kept under the group's first id */
const TWIN_KEY = {};
for (const g of TWINS) for (const id of g) TWIN_KEY[id] = g[0];
export const keyOf = id => TWIN_KEY[id] || id;
export const isTwinCopy = id => !!TWIN_KEY[id] && TWIN_KEY[id] !== id;
function mergeTwins(items) {           // older progress saved per twin → keep the most advanced record under the shared key
  for (const g of TWINS) {
    const recs = g.map(id => items[id]).filter(Boolean); if (!recs.length) continue;
    const best = recs.reduce((a, b) => ((b.st || 0) > (a.st || 0) || ((b.st || 0) === (a.st || 0) && (b.last || 0) > (a.last || 0))) ? b : a);
    const sum = f => recs.reduce((t, r) => t + (r[f] || 0), 0);
    items[g[0]] = { ...best, ok: sum("ok"), bad: sum("bad"), lapses: sum("lapses") };
    for (const id of g.slice(1)) delete items[id];
  }
  return items;
}

const MIN = 60e3, HR = 60 * MIN, DAY = 24 * HR;
export const STAGE_DUE = [0, 3 * MIN, 15 * MIN, 20 * MIN, 1 * DAY, 3 * DAY];  // next due after a correct answer at stage n (Almost → back in 20 min: exam-week pace)
export const GAP_TO_4 = 20 * MIN, GAP_TO_5 = 6 * HR;
export const WRONG_DUE = 2 * MIN, SLIP_DUE = 10 * MIN;
export const XP_FOR = { recog: 4, assist: 6, recall: 10, slip: 3 };
const CREDIT = [0, .2, .4, .7, 1, 1];
const TIER_W = { 1: 8, 2: 5, 3: 3, 4: 1 };
const ROUND_RE = /^(round|game|mock|race|raid)/;

export const DEFAULT_SETTINGS = {
  autoAdvance: false,      // Learn: advance 1.5 s after a correct answer
  mix: "balanced",         // balanced | typing | lighter
  length: 10,              // 8 | 10 | 15
  focus: "smart",          // smart | likely | mistakes | new | flagged
  decks: null,             // null = all decks, else ["D7", …]
  textSize: 100,           // 100 | 112 | 125  (percent)
  reducedMotion: false,
  onboarded: false,        // onboarding modal seen (claimed or skipped)
};

let clock = () => Date.now();
export function _setClock(fn) { clock = fn || (() => Date.now()); }
const now = () => clock();

const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };

function blank() {
  return { v: 1, items: {}, xp: 0, days: {}, bests: {}, data: {}, q: {}, settings: { ...DEFAULT_SETTINGS }, created: now() };
}
function load() {
  const s = ls(); let d = null;
  if (s) {
    try { for (const k of OLD_LS_KEYS || []) s.removeItem(k); } catch {}
    try { d = JSON.parse(s.getItem(LS_KEY)); } catch { d = null; }
  }
  return normalize(d);
}
function normalize(d) {
  const b = blank();
  if (!d || typeof d !== "object" || d.v !== 1) return b;
  return {
    v: 1, created: d.created || b.created,
    items: mergeTwins({ ...obj(d.items) }), xp: num(d.xp), days: obj(d.days), bests: obj(d.bests), data: obj(d.data), q: obj(d.q),
    settings: { ...DEFAULT_SETTINGS, ...obj(d.settings) },
  };
}
const obj = x => (x && typeof x === "object" && !Array.isArray(x)) ? x : {};
const num = x => (typeof x === "number" && isFinite(x)) ? x : 0;

let S = load();
let lastSaveError = null;
function save() {
  const s = ls(); if (!s) return;
  try { s.setItem(LS_KEY, JSON.stringify(S)); lastSaveError = null; } catch (e) { lastSaveError = e; }
}
export function _reload() { S = load(); emit("change", { all: true }); emit("xp", { xp: S.xp }); emit("settings", { ...S.settings }); }
export function saveError() { return lastSaveError; }

/* ---------- events ---------- */
const L = { change: new Set(), xp: new Set(), settings: new Set() };
export function on(evt, fn) { (L[evt] || (L[evt] = new Set())).add(fn); return () => L[evt].delete(fn); }
function emit(evt, payload) { for (const fn of [...(L[evt] || [])]) { try { fn(payload); } catch (e) { console.error(e); } } }

// another tab changed progress → reload and tell the page
try {
  globalThis.addEventListener?.("storage", e => { if (e.key === LS_KEY) _reload(); });
} catch {}

/* ---------- records ---------- */
const EMPTY = { st: 0, due: 0, last: 0, ok: 0, bad: 0, lapses: 0, lastType: null };
export function get(id) { id = keyOf(id); const r = S.items[id]; return r ? { ...EMPTY, ...strip(r) } : { ...EMPTY }; }
const strip = r => { const { prev, rc, lg, lw, ...rest } = r; return rest; };

function dayKey(t = now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function bumpDay(field, n = 1) {
  const k = dayKey(); const d = S.days[k] || (S.days[k] = {});
  d[field] = (d[field] || 0) + n;
}

function apply(r, { ok, grade, slip }, t) {
  grade = XP_FOR[grade] && grade !== "slip" ? grade : "recog";
  r.last = t;
  if (!ok) {
    r.st = Math.max(1, (r.st || 0) - 1);
    r.lapses = (r.lapses || 0) + 1; r.bad = (r.bad || 0) + 1;
    r.due = t + WRONG_DUE; r.lw = t;
    return 0;
  }
  r.ok = (r.ok || 0) + 1;
  // spelling slip: no stage rise (except that an answered item is no longer "new"), comes back in 10 min
  if (slip) { r.st = Math.max(r.st || 0, 1); r.due = t + SLIP_DUE; return XP_FOR.slip; }
  const st = r.st || 0;
  if (grade === "recog") r.st = Math.max(st, 1);
  else if (grade === "assist") r.st = Math.max(st, 2);
  else {                                       // recall
    if (st < 3) { r.st = 3; r.rc = t; }
    else if (st === 3) { if (t - (r.rc || 0) >= GAP_TO_4) { r.st = 4; r.rc = t; } }
    else if (st === 4) { if (t - (r.rc || 0) >= GAP_TO_5) { r.st = 5; r.rc = t; } }
    else r.rc = r.rc || t;
  }
  r.due = t + STAGE_DUE[Math.max(1, r.st)];
  return XP_FOR[grade];
}

export function record(id, o = {}) {
  if (!id) throw new Error("record: missing id");
  id = keyOf(id);
  const t = now();
  const before = get(id);
  const cur = S.items[id] ? { ...S.items[id] } : { ...EMPTY };
  const snapshot = { ...cur }; delete snapshot.prev;
  const r = { ...cur };
  const ok = !!o.ok, slip = !!(o.ok && o.slip);
  const grade = o.grade || "recog";
  const gained = apply(r, { ok, grade, slip }, t);
  r.lastType = o.type || r.lastType || null;
  r.lg = grade;
  r.prev = ok ? null : snapshot;               // remembered only for "I was right"
  if (!r.prev) delete r.prev;
  S.items[id] = r;
  bumpDay("a");
  if (gained && o.xp !== false) { S.xp += gained; bumpDay("xp", gained); }
  save();
  const after = get(id);
  emit("change", { id, before, after, ok, slip, grade, source: o.source || null });
  if (gained && o.xp !== false) emit("xp", { xp: S.xp, delta: gained, why: grade });
  return { before, after };
}

export function undoLast(id) {
  id = keyOf(id);
  const cur = S.items[id];
  if (!cur || !cur.prev) return null;
  const t = now();
  const before = get(id);
  const r = { ...cur.prev };
  const gained = apply(r, { ok: true, grade: cur.lg || "recog", slip: false }, t);
  r.lastType = cur.lastType; r.lg = cur.lg;
  delete r.prev;
  S.items[id] = r;
  S.xp += gained; bumpDay("xp", gained);
  save();
  const after = get(id);
  emit("change", { id, before, after, ok: true, undo: true });
  emit("xp", { xp: S.xp, delta: gained, why: "override" });
  return { before, after };
}

export function stageOf(id) { id = keyOf(id); return (S.items[id] && S.items[id].st) || 0; }
function statusOfRec(r) {
  const st = (r && r.st) || 0;
  if (!st) return "new";
  if ((r.lapses || 0) >= 2 && st <= 2) return "struggling";
  if (st <= 2) return "learning";
  if (st === 3) return "almost";
  return "mastered";
}
export function status(id) { return statusOfRec(S.items[keyOf(id)]); }
export const STATUS_LABEL = { new: "New", learning: "Learning", almost: "Almost", mastered: "Mastered", struggling: "Struggling" };

/* ---------- stats ---------- */
// same rule as engine/exgen.js scorable(): display-only items (e.g. the residential-school film) don't count
export const scorable = isScorable;
export function stats(t = now()) {
  const out = { mastered: 0, seen: 0, total: 0, pct: 0, ready: 0, due: 0, fresh: 0, learning: 0, almost: 0, struggling: 0, top: { mastered: 0, total: 0 }, byDeck: {} };
  let wSum = 0, wGot = 0;
  const dw = {};
  for (const it of ITEMS) {
    if (!scorable(it) || isTwinCopy(it.id)) continue;      // a fact asked two ways counts once
    const r = S.items[it.id]; const st = (r && r.st) || 0;
    const d = out.byDeck[it.deck] || (out.byDeck[it.deck] = { mastered: 0, seen: 0, total: 0, ready: 0, pct: 0 });
    const w = TIER_W[it.tier] || 1;
    const c = CREDIT[st] * w;
    out.total++; d.total++;
    wSum += w; wGot += c;
    const x = dw[it.deck] || (dw[it.deck] = [0, 0]); x[0] += w; x[1] += c;
    if (st >= 1) { out.seen++; d.seen++; } else out.fresh++;
    if (st >= 4) { out.mastered++; d.mastered++; }
    if (st >= 1 && r.due <= t) out.due++;
    const s = statusOfRec(r);
    if (s === "learning") out.learning++; else if (s === "almost") out.almost++; else if (s === "struggling") out.struggling++;
    if (it.tier <= 2) { out.top.total++; if (st >= 4) out.top.mastered++; }
  }
  out.pct = out.total ? Math.round(100 * out.mastered / out.total) : 0;
  out.ready = wSum ? Math.round(100 * wGot / wSum) : 0;
  for (const [k, d] of Object.entries(out.byDeck)) {
    d.pct = d.total ? Math.round(100 * d.mastered / d.total) : 0;
    d.ready = dw[k][0] ? Math.round(100 * dw[k][1] / dw[k][0]) : 0;
  }
  return out;
}

/* ---------- xp, streak ---------- */
export function addXp(n, why = "") {
  n = Math.round(Number(n) || 0);
  if (n) { S.xp = Math.max(0, S.xp + n); bumpDay("xp", n); }
  if (ROUND_RE.test(String(why))) bumpDay("r");
  save();
  emit("xp", { xp: S.xp, delta: n, why });
  return S.xp;
}
export function xp() { return S.xp; }
export function days() { return JSON.parse(JSON.stringify(S.days)); }
export function today() { return { ...(S.days[dayKey()] || {}) }; }
export function streak(t = now()) {
  let n = 0; const d = new Date(t);
  if (!(S.days[dayKey(d.getTime())] || {}).r) d.setDate(d.getDate() - 1);   // today not finished yet → count from yesterday
  for (;;) {
    const k = dayKey(d.getTime());
    if (!(S.days[k] || {}).r) break;
    n++; d.setDate(d.getDate() - 1);
  }
  return n;
}

/* ---------- settings ---------- */
export const settings = {
  get(key) { return key == null ? { ...S.settings } : S.settings[key]; },
  set(key, value) {
    if (key && typeof key === "object") Object.assign(S.settings, key);
    else S.settings[key] = value;
    save(); emit("settings", { ...S.settings });
  },
};

/* ---------- bests, data, questioned ---------- */
export function best(key) { return S.bests[key]; }
export function setBest(key, value, { lower = false } = {}) {
  const cur = S.bests[key];
  if (cur == null || (lower ? value < cur : value > cur)) { S.bests[key] = value; save(); return true; }
  return false;
}
export function data(key, value) {
  if (arguments.length < 2) return S.data[key] === undefined ? undefined : JSON.parse(JSON.stringify(S.data[key]));
  if (value === undefined || value === null) delete S.data[key]; else S.data[key] = value;
  save();
}
export function questioned(id) { return !!S.q[id]; }
export function markQuestioned(id) { S.q[id] = now(); save(); emit("change", { id, questioned: true }); }

/* ---------- export / import ---------- */
const PREFIX = "AES150M2:";
const b64e = str => {
  if (typeof btoa === "function") return btoa(unescape(encodeURIComponent(str)));
  return Buffer.from(str, "utf8").toString("base64");
};
const b64d = str => {
  if (typeof atob === "function") return decodeURIComponent(escape(atob(str)));
  return Buffer.from(str, "base64").toString("utf8");
};
const F = ["st", "due", "last", "ok", "bad", "lapses", "lastType", "rc"];
export function exportCode() {
  // compact: items as arrays, times as seconds
  const it = {};
  for (const [id, r] of Object.entries(S.items)) {
    it[id] = F.map(f => (f === "due" || f === "last" || f === "rc") ? Math.round((r[f] || 0) / 1000) : (r[f] ?? 0));
  }
  const payload = { v: 1, t: Math.round(now() / 1000), it, xp: S.xp, days: S.days, bests: S.bests, data: S.data, q: S.q, set: S.settings, cr: S.created };
  return PREFIX + b64e(JSON.stringify(payload));
}
export function importCode(code) {
  let s = String(code || "").trim().replace(/\s+/g, "");
  if (!s) throw new Error("Paste a code first.");
  if (s.startsWith(PREFIX)) s = s.slice(PREFIX.length);
  let p;
  try { p = JSON.parse(b64d(s)); } catch { throw new Error("That code didn't work — make sure you copied all of it."); }
  if (!p || p.v !== 1 || typeof p.it !== "object") throw new Error("That isn't a Midterm 2 Lab progress code.");
  const items = {};
  for (const [id, a] of Object.entries(p.it)) {
    if (!Array.isArray(a)) continue;
    const r = {};
    F.forEach((f, i) => { const v = a[i]; r[f] = (f === "due" || f === "last" || f === "rc") ? (Number(v) || 0) * 1000 : (f === "lastType" ? (v || null) : (Number(v) || 0)); });
    if (!r.rc) delete r.rc;
    r.st = Math.max(0, Math.min(5, r.st | 0));
    items[id] = r;
  }
  S = normalize({ v: 1, items, xp: p.xp, days: p.days, bests: p.bests, data: p.data, q: p.q, settings: { ...S.settings, ...obj(p.set) }, created: p.cr });
  save();
  emit("change", { all: true }); emit("xp", { xp: S.xp }); emit("settings", { ...S.settings });
  return { items: Object.keys(items).length };
}

export function reset() {
  const keep = { ...S.settings };
  S = blank(); S.settings = { ...DEFAULT_SETTINGS, ...keep };
  save();
  emit("change", { all: true }); emit("xp", { xp: 0 });
}

/* ---------- helpers for pages ---------- */
export function mistakes(limit = 50) {      // items with lapses, most lapses first, then most recent
  return Object.entries(S.items).filter(([, r]) => (r.lapses || 0) > 0)
    .sort((a, b) => (b[1].lapses - a[1].lapses) || (b[1].last - a[1].last)).slice(0, limit).map(([id]) => id);
}

export default { get, record, undoLast, status, stageOf, stats, addXp, xp, streak, today, days, settings, best, setBest, data,
  questioned, markQuestioned, exportCode, importCode, reset, on, mistakes, STATUS_LABEL };
