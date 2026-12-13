// Round builder (PLAN §4.3, contract §6.2).
//   buildRound({ size, decks, focus, mix, now, rng, store, bank, ids }) → Exercise[]   (array also carries .meta)
//   retryFor(exercise, itemId, rng, { bank, exclude }) → Exercise   one step easier, a different type
// Every exercise gets: reason "due" | "new" | "refresh" | "repeat" | "retry"; the array gets
//   meta = { size, refresh, label, fallback, pool, available }   label = "Refresh round — you're caught up" when ≥ 70% refresh.
// store: anything with get(id) → { st, due, last, ok, bad, lapses, lastType }  (js/store.js); a missing store = everything new.
import { ITEMS } from "../../data/index.js?v=2.0.20";
import { makeRng } from "./rng.js?v=2.0.20";
import * as X from "./exgen.js?v=2.0.20";
import { isScorable } from "./scorable.js?v=2.0.20";
import TWINS from "../../data/twins.js?v=2.0.20";
const TWIN_GROUP = new Map(); TWINS.forEach((g, k) => g.forEach(id => TWIN_GROUP.set(id, k)));
/** keep one wording per twin group (rotates every 10 minutes so both wordings get used) */
function oneTwin(pool, now) {
  const by = new Map(), out = [];
  for (const i of pool) { const k = TWIN_GROUP.get(i.id); if (k === undefined) out.push(i); else (by.get(k) || by.set(k, []).get(k)).push(i); }
  for (const [k, list] of by) out.push(list[(Math.floor(now / 6e5) + k) % list.length]);
  return out;
}
/** isScorable(item) → false for noscore / displayOnly / answerless items. Games, multiplayer and mock must filter pools with it. */
export { isScorable };

const TIER_W = { 1: 8, 2: 5, 3: 3, 4: 1 };
const BUNDLE = new Set(["match", "sort", "order"]);
const EMPTY = { st: 0, due: 0, last: 0, ok: 0, bad: 0, lapses: 0, lastType: "" };
const recOf = (store, id) => { try { return (store && store.get && store.get(id)) || EMPTY; } catch { return EMPTY; } };
const tierW = i => TIER_W[i.tier] || i.weight || 1;
export const FOCI = { smart: "Smart", likely: "Likely on the exam", mistakes: "My mistakes", new: "New only", flagged: "Flagged answers" };
export const MIXES = { balanced: "Balanced", typing: "More typing", lighter: "Lighter" };

/** items in the chosen decks (+ focus), scorable only */
export function poolFor({ decks, focus = "smart", store, bank = ITEMS, ids, now = Date.now() } = {}) {
  let deckPool = bank.filter(X.scorable);
  if (decks && decks.length) deckPool = deckPool.filter(i => decks.includes(i.deck));
  if (ids && ids.length) { const want = new Set(ids); const p = bank.filter(i => want.has(i.id) && X.scorable(i)); return { deckPool, pool: p.length ? p : deckPool, fallback: !p.length }; }
  let pool = deckPool;
  if (focus === "likely") pool = deckPool.filter(i => (i.tier || 4) <= 2);
  else if (focus === "mistakes") pool = deckPool.filter(i => { const r = recOf(store, i.id); return r.lapses > 0 || r.bad > 0; });
  else if (focus === "new") pool = deckPool.filter(i => !recOf(store, i.id).st);
  else if (focus === "flagged") pool = deckPool.filter(i => i.conf && i.conf !== "ok");
  const fallback = !pool.length;
  return { deckPool, pool: oneTwin(fallback ? deckPool : pool, now), fallback };
}

/** desired level from the stage (§4.3 step 4) */
// New items start TYPED ("test out"): right first time → Almost (stage 3), one more typed answer ≥ 20 min later → Mastered.
// A miss drops to stage 1, which brings the checkbox/partial step, then typing again. "Lighter" keeps the old easy start.
function baseLevel(st, mix) { return st <= 0 ? (mix === "lighter" ? 0 : 2) : st === 1 ? 1 : 2; }

export function buildRound(opts = {}) {
  const size = Math.max(1, opts.size || 10);
  const now = opts.now ?? Date.now();
  const rng = makeRng(opts.rng ?? opts.seed ?? now);
  const bank = opts.bank || ITEMS;
  const store = opts.store;
  const mix = opts.mix || "balanced";
  const { deckPool, pool, fallback } = poolFor({ ...opts, bank, now });
  if (!pool.length) { const out = []; out.meta = { size, refresh: 0, label: null, fallback, pool: 0, available: 0, empty: true }; return out; }

  const recs = new Map(pool.map(i => [i.id, recOf(store, i.id)]));
  const R = i => recs.get(i.id);
  const due = pool.filter(i => R(i).st > 0 && (R(i).due || 0) <= now);
  const fresh = pool.filter(i => !R(i).st);
  const rest = pool.filter(i => R(i).st > 0 && (R(i).due || 0) > now);

  // ---- 1. pick items
  const picks = [];               // { item, reason }
  const taken = new Set();
  const add = (i, reason) => { if (!taken.has(i.id)) { taken.add(i.id); picks.push({ item: i, reason }); } };
  const prio = i => { const r = R(i); return (1 + Math.max(0, now - (r.due || 0)) / 60000) * tierW(i) * (1 + 0.5 * (r.lapses || 0)); };
  const dueSorted = due.slice().sort((a, b) => prio(b) - prio(a) || a.id.localeCompare(b.id));
  const minNew = Math.min(3, fresh.length);
  let takeDue = Math.min(dueSorted.length, Math.floor(size * 0.6), size - minNew);
  dueSorted.slice(0, takeDue).forEach(i => add(i, "due"));
  // new: choose a tier by weight × remaining count, then the next item in lecture order (deck chosen by remaining count)
  const freshLeft = fresh.slice();
  const nextNew = () => {
    if (!freshLeft.length) return null;
    const tiers = [...new Set(freshLeft.map(i => i.tier || 4))];
    const t = rng.weighted(tiers, t => TIER_W[t] * freshLeft.filter(i => (i.tier || 4) === t).length);
    const inTier = freshLeft.filter(i => (i.tier || 4) === t);
    const decks = [...new Set(inTier.map(i => i.deck))];
    const d = rng.weighted(decks, d => inTier.filter(i => i.deck === d).length);
    const it = inTier.find(i => i.deck === d);
    freshLeft.splice(freshLeft.indexOf(it), 1); return it;
  };
  while (picks.length < size && freshLeft.length) add(nextNew(), "new");
  for (const i of dueSorted.slice(takeDue)) { if (picks.length >= size) break; add(i, "due"); }
  // never starve: lowest-stage not-due items, then the least recently seen mastered items
  if (picks.length < size) {
    const low = rest.filter(i => R(i).st < 4).sort((a, b) => R(a).st - R(b).st || (R(a).due || 0) - (R(b).due || 0));
    const mast = rest.filter(i => R(i).st >= 4).sort((a, b) => (R(a).last || 0) - (R(b).last || 0));
    for (const i of [...low, ...mast]) { if (picks.length >= size) break; add(i, "refresh"); }
  }
  // tiny pools: cycle the same items again (they get a different exercise type below)
  const base = picks.slice();
  for (let k = 0; picks.length < size && base.length; k++) picks.push({ item: base[k % base.length].item, reason: "repeat" });

  // interleave: keep due/new mixed, never three repeats of one item in a row
  const order = rng.shuffle(picks.filter(p => p.reason !== "repeat"));
  const repeats = picks.filter(p => p.reason === "repeat");
  for (const p of repeats) { // insert far from its first occurrence
    let best = order.length, bestD = -1;
    for (let pos = 0; pos <= order.length; pos++) {
      const near = order.slice(Math.max(0, pos - 2), pos + 2).some(q => q.item.id === p.item.id);
      const d = near ? -1 : Math.min(...order.map((q, j) => q.item.id === p.item.id ? Math.abs(j - pos) : 99));
      if (d > bestD) { bestD = d; best = pos; }
    }
    order.splice(best, 0, p);
  }

  // ---- 2. choose an exercise type per step
  const capOpts = { bank, pool: deckPool };
  const used = []; const count = {};
  const typesFor = new Map();
  const steps = [];
  const companionsPool = deckPool.slice().sort((a, b) => (recs.get(a.id) || recOf(store, a.id)).st - (recs.get(b.id) || recOf(store, b.id)).st);
  for (const p of order) {
    const it = p.item, st = R(it).st || 0;
    let lvl = baseLevel(st, mix);
    if (p.reason === "repeat") lvl = Math.min(2, lvl + 1);
    if (mix === "typing" && rng.chance(1 / 3)) lvl = Math.min(2, lvl + 1);
    if (mix === "lighter" && rng.chance(1 / 3) && st === 1 && lvl > 1) lvl = 1;   // never easier than a step that can still raise the stage
    const caps = typesFor.get(it.id) || X.capabilities(it, capOpts); typesFor.set(it.id, caps);
    const prevTypes = steps.filter(s => s.itemIds[0] === it.id).map(s => s.type);
    const ex = chooseAndMake(it, caps, lvl, { rng, used, count, avoid: prevTypes, bank, pool: deckPool, companions: companionsPool, mix });
    if (!ex) continue;
    ex.reason = p.reason;
    steps.push(ex); used.push(ex.type); count[ex.type] = (count[ex.type] || 0) + 1;
  }

  const itemOfStep = ex => bank.find(x => x.id === ex.itemIds[0]) || pool.find(x => x.id === ex.itemIds[0]);
  const stOf = ex => (recs.get(ex.itemIds[0]) || recOf(store, ex.itemIds[0])).st || 0;
  const capsOf = it => typesFor.get(it.id) || X.capabilities(it, capOpts);
  const counts = () => { const c = {}; steps.forEach(s => c[s.type] = (c[s.type] || 0) + 1); return c; };
  const convert = (i, filter, rank) => {      // rebuild step i as another type allowed by filter
    const s = steps[i], it = itemOfStep(s); if (!it) return false;
    const c = counts();
    const cands = rng.shuffle([...capsOf(it)].filter(t => t !== s.type && filter(t, it))).sort((a, b) => (rank ? rank(a, it) - rank(b, it) : 0) || (c[a] || 0) - (c[b] || 0));
    for (const t of cands) { const ex = X.make(t, [it], rng, { bank, pool: deckPool, companions: companionsPool }); if (ex) { ex.reason = s.reason; steps[i] = ex; return true; } }
    return false;
  };
  const isRecall = t => X.RECALL_TYPES.includes(t);

  // ---- 3. Balanced: typing stays near half the round. Reviews of mastered items (stage ≥ 4) give way first, then stage-2 items;
  //         stage-3 items (one recall away from Mastered) always keep their recall step.
  if (mix === "balanced") {
    const cap = Math.ceil(steps.length * 0.5);
    // only reviews of Mastered items give up their typing: for anything below Mastered a tapped answer can't raise the stage,
    // so swapping it out just brings the same question back in a few minutes with no progress
    const order = steps.map((s, i) => ({ s, i })).filter(x => isRecall(x.s.type) && stOf(x.s) >= 4)
      .sort((a, b) => (stOf(b.s) >= 4) - (stOf(a.s) >= 4) || stOf(b.s) - stOf(a.s));
    for (const { i } of order) {
      if (steps.filter(s => isRecall(s.type)).length <= cap) break;
      convert(i, t => !isRecall(t), (t, it) => (X.levelOf(t, it) === 1 ? 0 : 1));
    }
  }
  // ---- 4. variety: ≥ 4 distinct types (3 for Lighter) when the pool allows
  const wantDistinct = mix === "lighter" ? 3 : 4;
  for (let pass = 0; pass < 3 && new Set(steps.map(s => s.type)).size < wantDistinct; pass++) {
    for (let i = 0; i < steps.length && new Set(steps.map(s => s.type)).size < wantDistinct; i++) {
      const s = steps[i]; if ((counts()[s.type] || 0) < 2) continue;
      const it = itemOfStep(s); if (!it) continue;
      const cur = X.levelOf(s.type, it), st = stOf(s);
      const have = new Set(steps.map(x => x.type));
      convert(i, t => !have.has(t) && Math.abs(X.levelOf(t, it) - cur) <= pass + 1 && !(isRecall(s.type) && !isRecall(t) && st < 4));
    }
  }
  // ---- 5. no type three times in a row: convert surplus steps of a dominant type, then arrange
  for (let guard = 0; guard < steps.length; guard++) {
    const c = counts(); const [top, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [];
    if (!top || n <= 2 * (steps.length - n + 1)) break;
    const cands = steps.map((s, i) => ({ s, i })).filter(x => x.s.type === top && !(isRecall(top) && stOf(x.s) < 4)).sort((a, b) => ([0, 3].includes(stOf(a.s))) - ([0, 3].includes(stOf(b.s))) || stOf(b.s) - stOf(a.s));
    if (!cands.some(({ i }) => convert(i, () => true, (t, it) => Math.abs(X.levelOf(t, it) - X.levelOf(top, it))))) break;
  }
  const arranged = arrange(steps);
  steps.length = 0; steps.push(...arranged);

  const refresh = steps.filter(s => s.reason === "refresh" || s.reason === "repeat").length;
  steps.meta = { size, refresh, label: steps.length && refresh / steps.length >= 0.7 ? "Refresh round — you're caught up" : null, fallback, pool: pool.length, available: due.length + fresh.length };
  return steps;
}
/** order steps so no type appears three times in a row: always continue with the type that has the most steps left
    (ties → earliest original position). Feasible whenever no type exceeds 2 × (others + 1). */
function arrange(steps) {
  const pos = new Map(steps.map((s, i) => [s, i]));
  const left = new Map(); steps.forEach(s => { if (!left.has(s.type)) left.set(s.type, []); left.get(s.type).push(s); });
  const out = [];
  while (out.length < steps.length) {
    const n = out.length, ban = n >= 2 && out[n - 1].type === out[n - 2].type ? out[n - 1].type : null;
    let c = [...left.entries()].filter(([t, a]) => a.length && t !== ban);
    if (!c.length) c = [...left.entries()].filter(([, a]) => a.length);
    c.sort((a, b) => b[1].length - a[1].length || pos.get(a[1][0]) - pos.get(b[1][0]));
    out.push(c[0][1].shift());
  }
  return out;
}
function wouldTriple(steps, i, t) {
  const tt = k => (k === i ? t : steps[k] && steps[k].type);
  for (let a = i - 2; a <= i; a++) if (a >= 0 && tt(a) === t && tt(a + 1) === t && tt(a + 2) === t) return true;
  return false;
}

/** pick a type at `lvl` (fall back to the nearest level), favouring types not used recently, and build it */
function chooseAndMake(item, caps, lvl, { rng, used, count, avoid = [], bank, pool, companions, mix }) {
  const order = lvl === 2 ? [2, 1, 0] : lvl === 1 ? [1, 2, 0] : [0, 1, 2];
  const last2 = used.slice(-2);
  for (const L of order) {
    let cands = [...caps].filter(t => X.levelOf(t, item) === L);
    if (!cands.length) continue;
    const fresh = cands.filter(t => !avoid.includes(t));
    if (fresh.length) cands = fresh;
    const noTriple = cands.filter(t => !(last2.length === 2 && last2[0] === t && last2[1] === t));
    if (noTriple.length) cands = noTriple;
    const tries = rng.shuffle(cands).sort((a, b) => score(b) - score(a));
    for (const t of tries) { const ex = X.make(t, [item], rng, { bank, pool, companions }); if (ex) return ex; }
  }
  return null;
  function score(t) {
    let s = 1 / (1 + (count[t] || 0));
    if (used[used.length - 1] === t) s -= 0.6;
    if (BUNDLE.has(t)) s += 0.15;                  // bundles cover several items; a little more often
    if (t === "tf" && item.tf && item.tf.length) s += 0.1;
    if ((t === "picmc" || t === "pictyped") && item.img) s += 0.3;
    return s + rng.next() * 0.25;
  }
}

/** a miss comes back as a different, one-step-easier exercise (§4.3 step 6) */
export function retryFor(exercise, itemId, rng, opts = {}) {
  const bank = opts.bank || ITEMS;
  const r = makeRng(rng ?? Date.now());
  const item = bank.find(i => i.id === itemId); if (!item) return null;
  const caps = [...X.capabilities(item, { bank, pool: opts.pool })];
  const cur = exercise ? X.levelOf(exercise.type, item) : 2;
  const target = Math.max(0, cur - 1);
  const notSame = t => !exercise || t !== exercise.type;
  const singleOk = t => !BUNDLE.has(t) || (t === "order" && Array.isArray(item.order)) || (t === "match" && item.type === "long") || (t === "sort" && (item.type === "list" || item.type === "long"));
  const tiers = [
    caps.filter(t => X.levelOf(t, item) === target && notSame(t) && singleOk(t)),
    caps.filter(t => X.levelOf(t, item) === target && notSame(t)),
    caps.filter(t => X.levelOf(t, item) === cur && notSame(t)),
    caps.filter(t => X.levelOf(t, item) < cur && notSame(t)),
    caps.filter(notSame),
    caps,
  ];
  for (const cands of tiers) for (const t of r.shuffle(cands)) {
    const ex = X.make(t, [item], r, { bank, pool: opts.pool });
    if (ex) { ex.reason = "retry"; ex.retryOf = itemId; return ex; }
  }
  return null;
}
export default { buildRound, retryFor, poolFor, FOCI, MIXES, isScorable };
