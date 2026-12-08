// js/pages/game-match.js — Match-Up (#/play/match), PLAN §4.5. Owner: F3.
// 6 pairs face-up in two columns; select a clue then its answer (either order); the clock counts up, +2 s per miss.
// Deck picker; "Long answers" pairs key-point keywords with their details. Best time per deck and mode.
// Keyboard: Tab or arrow keys move between cards (←/→ switch columns), Enter/Space selects, Esc clears the selection.
import { BY_ID } from "../../data/index.js?v=2.0.0-dev.1";
import * as store from "../store.js?v=2.0.0-dev.1";
import { ansText } from "../engine/exgen.js?v=2.0.0-dev.1";
import { judge } from "../engine/judge.js?v=2.0.0-dev.1";
import { makeRng } from "../engine/rng.js?v=2.0.0-dev.1";
import { esc, icon, announce, h } from "../ui/components.js?v=2.0.0-dev.1";
import { POOL, ensureCss, prefs, onKeys, deckSeg, choiceSeg, weightedOrder, recordResults, finishXp, showResults,
  gameHead, stat, fmtTenths, norm, deckShort, DECK_IDS } from "./play.js?v=2.0.0-dev.1";

export const title = "Match-Up";
const PAIRS = 6, PENALTY = 2000;

/* ---------------------------------------------------------------- pair sources */
const single = i => i.type === "short" || i.type === "pic";
const shortPool = POOL.filter(i => i.label && (single(i) || (i.type === "list" && String(i.a).length <= 60)) && ansText(i).length <= 90);
// two texts are "too close" when equal or one contains the other (e.g. "Johnson-Reed Act" / "1924 Johnson-Reed Act")
export const near = (x, y) => { const a = norm(x), b = norm(y); return !a || !b || a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b)); };
const okPair = (a, b) => !near(a.label, b.label) && !near(ansText(a), ansText(b))
  && !judge(a, ansText(b)).ok && !judge(b, ansText(a)).ok;

const splitKp = t => { const m = String(t).split(/\s+[—–]\s+/); return m.length > 1 ? { head: m[0].trim(), detail: m.slice(1).join(" — ").trim() } : null; };
// split on "; " but never inside parentheses or quotes
const splitSemi = s => { const out = []; let depth = 0, cur = ""; const str = String(s);
  for (let i = 0; i < str.length; i++) { const ch = str[i];
    if (ch === "(" || ch === "“") depth++; else if ((ch === ")" || ch === "”") && depth > 0) depth--;
    if (ch === ";" && depth === 0 && /\s/.test(str[i + 1] || "")) { out.push(cur.trim()); cur = ""; i++; continue; }
    cur += ch; }
  if (cur.trim()) out.push(cur.trim()); return out; };
const firstClause = s => { let t = splitSemi(s)[0] || ""; if (t.length > 130) { t = t.slice(0, 126).replace(/\s+\S*$/, "") + "…"; } return t ? t[0].toUpperCase() + t.slice(1) : t; };
const longPairs = POOL.filter(i => i.type === "long" && Array.isArray(i.kp)).flatMap(i => i.kp.map((k, x) => {
  const s = splitKp(k.t); if (!s || !s.head || !s.detail) return null;
  return { id: i.id, k: `${i.id}#${x}`, head: s.head.length > 70 ? s.head.slice(0, 66).replace(/\s+\S*$/, "") + "…" : s.head, detail: firstClause(s.detail), item: i };
}).filter(Boolean));

const inDeck = (deck, x) => deck === "all" || (x.deck || (x.item && x.item.deck)) === deck;
const availShort = deck => shortPool.filter(i => inDeck(deck, i)).length >= 10;
const availLong = deck => longPairs.filter(p => inDeck(deck, p)).length >= PAIRS;

function buildShort(deck, rng) {
  const cands = weightedOrder(shortPool.filter(i => inDeck(deck, i)), rng);
  const chosen = [];
  for (const it of cands) { if (chosen.length >= PAIRS) break; if (chosen.every(c => okPair(c, it))) chosen.push(it); }
  if (chosen.length < PAIRS) return null;
  return chosen.map(it => ({ k: it.id, id: it.id, left: it.label, right: ansText(it) }));
}
function buildLong(deck, rng) {
  const byItem = new Map();
  for (const p of longPairs) if (inDeck(deck, p)) { if (!byItem.has(p.id)) byItem.set(p.id, []); byItem.get(p.id).push(p); }
  const items = weightedOrder([...byItem.keys()].map(id => BY_ID[id]), rng);
  const out = [];
  for (const it of items) {
    let taken = 0;
    for (const p of rng.shuffle(byItem.get(it.id))) {
      if (out.length >= PAIRS || taken >= 3) break;
      if (out.some(o => near(o.left, p.head) || near(o.right, p.detail))) continue;
      out.push({ k: p.k, id: p.id, left: p.head, right: p.detail, q: it.q }); taken++;
    }
    if (out.length >= PAIRS) break;
  }
  return out.length >= PAIRS ? out : null;
}

/* ---------------------------------------------------------------- page */
export async function render(el, ctx) {
  await ensureCss();
  const pre = prefs("match");
  let deck = (ctx.query && ctx.query.get("deck")) || pre.deck || "all";
  if (deck !== "all" && !DECK_IDS.includes(deck)) deck = "all";
  let long = !!pre.long;
  let cleanup = [];
  const clean = () => { for (const f of cleanup.splice(0)) { try { f(); } catch {} } };

  el.innerHTML = gameHead("Match-Up", "Pair each clue with its answer. The clock counts up; every miss adds 2 seconds.") + `<div id="g-body"></div>`;
  const body = el.querySelector("#g-body");
  const bestKey = () => `${long ? "match-long" : "match"}:${deck}`;
  const bestText = () => { const b = store.best(bestKey()); return b != null ? `Best: ${fmtTenths(b * 100)}` : "No best time yet"; };

  function setup() {
    clean();
    if (long ? !availLong(deck) : !availShort(deck)) deck = "all";
    body.innerHTML = "";
    const card = h("section", { class: "card g-setup", "aria-label": "Game setup" });
    const bestLine = h("p", { class: "g-best-line" });
    const upd = () => { bestLine.innerHTML = `${icon("trophy", { size: "sm" })}<span>${esc(deckShort(deck))} · ${long ? "Long answers" : "Short answers"} — ${esc(bestText())}</span>`; };
    let segHost = h("div");
    const drawDeck = () => { segHost.innerHTML = ""; segHost.append(deckSeg({ value: deck, avail: d => long ? availLong(d) : availShort(d), onChange: d => { deck = d; prefs("match", { deck }); upd(); } })); };
    drawDeck();
    card.append(segHost,
      choiceSeg({ id: "g-mode", label: "Cards", value: long ? "long" : "short", opts: [
        { id: "short", label: "Short answers", title: "Clue ↔ answer (names, laws, places, dates)" },
        { id: "long", label: "Long answers", title: "Essay key point ↔ its detail" }],
      onChange: v => { long = v === "long"; prefs("match", { long }); if (long && !availLong(deck)) { deck = "all"; prefs("match", { deck }); } drawDeck(); upd(); } }),
      bestLine);
    upd();
    const go = h("button", { class: "btn btn-primary btn-lg", type: "button", html: `${icon("start", { size: "sm" })}Start <kbd>Enter</kbd>` });
    go.addEventListener("click", play);
    card.append(h("div", { class: "row mt4" }, go));
    card.append(h("p", { class: "faint small mt3 mb0" }, "Mouse or touch: tap a clue, then its answer. Keyboard: arrow keys to move, Enter to pick, Esc to clear."));
    body.append(card);
    cleanup.push(onKeys(e => { if (e.key === "Enter" && (e.target === document.body || e.target.tagName === "H1" || e.target === el)) { e.preventDefault(); go.click(); } }));
  }

  function play() {
    clean();
    const rng = makeRng(Date.now() ^ Math.floor(Math.random() * 1e9));
    const pairs = long ? buildLong(deck, rng) : buildShort(deck, rng);
    if (!pairs) { body.innerHTML = `<div class="notice notice-warn">${icon("alert")}<div>Not enough questions in ${esc(deckShort(deck))} for this mode. Pick another deck.</div></div>`; setTimeout(setup, 1800); return; }
    const L = rng.shuffle(pairs), R = rng.shuffle(pairs);
    const byK = Object.fromEntries(pairs.map(p => [p.k, p]));
    let sel = null, misses = 0, penalty = 0, done = 0, t0 = performance.now(), over = false;
    const missedK = new Set(), firstWrong = {};

    body.innerHTML = `
      <div class="g-bar" role="group" aria-label="Score">
        ${stat("Time", "0:00.0", "g-stat-time")}${stat("Misses", "0", "g-stat-miss")}${stat("Pairs", `0 / ${PAIRS}`, "g-stat-pairs")}
        <span class="grow"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="g-new" aria-label="New board">${icon("refresh", { size: "sm" })}<span class="g-btn-l">New board</span></button>
      </div>
      <div class="g-match ${long ? "is-long" : ""}">
        <div class="g-col" role="group" aria-label="${long ? "Key points" : "Clues"}"><div class="g-col-h" aria-hidden="true">${long ? "Key point" : "Clue"}</div></div>
        <div class="g-col" role="group" aria-label="${long ? "Details" : "Answers"}"><div class="g-col-h" aria-hidden="true">${long ? "Detail" : "Answer"}</div></div>
      </div>
      <p class="faint small mt3">${long ? "Pair each essay key point with the detail that explains it." : "Pick a clue, then its answer — or the other way round."}</p>`;
    const [colL, colR] = body.querySelectorAll(".g-col");
    const timeV = body.querySelector(".g-stat-time .g-stat-v"), missV = body.querySelector(".g-stat-miss .g-stat-v"), pairV = body.querySelector(".g-stat-pairs .g-stat-v");
    const mk = (p, side, i) => {
      const b = h("button", { class: "g-card", type: "button", "data-k": p.k, "data-side": side, "data-i": String(i), "aria-pressed": "false" },
        h("span", { class: "g-card-t" }, side === "L" ? p.left : p.right));
      b.addEventListener("click", () => pick(b));
      return b;
    };
    L.forEach((p, i) => colL.append(mk(p, "L", i)));
    R.forEach((p, i) => colR.append(mk(p, "R", i)));
    body.querySelector("#g-new").addEventListener("click", () => { over = true; play(); });

    const elapsed = () => performance.now() - t0 + penalty;
    const tick = setInterval(() => { if (!over) timeV.textContent = fmtTenths(elapsed()); }, 100);
    cleanup.push(() => clearInterval(tick), () => { over = true; });

    function clearSel() { if (sel) { sel.setAttribute("aria-pressed", "false"); sel.classList.remove("is-sel"); } sel = null; }
    function pick(b) {
      if (over || b.classList.contains("is-done")) return;
      if (!sel) { sel = b; b.setAttribute("aria-pressed", "true"); b.classList.add("is-sel"); return; }
      if (sel === b) { clearSel(); return; }
      if (sel.dataset.side === b.dataset.side) { clearSel(); sel = b; b.setAttribute("aria-pressed", "true"); b.classList.add("is-sel"); return; }
      const a = sel; clearSel();
      if (a.dataset.k === b.dataset.k) {
        done++;
        for (const x of [a, b]) { x.classList.add("is-done", "is-pop"); x.setAttribute("aria-disabled", "true"); x.setAttribute("aria-pressed", "false"); x.prepend(h("span", { class: "g-card-n", "aria-hidden": "true" }, String(done))); x.append(h("span", { class: "sr-only" }, " — matched")); }
        pairV.textContent = `${done} / ${PAIRS}`;
        announce(`Matched: ${byK[a.dataset.k].left} — ${byK[a.dataset.k].right}`);
        if (done >= PAIRS) return finish();
        const col = b.parentElement; const next = [...col.querySelectorAll(".g-card:not(.is-done)")][0] || body.querySelector(".g-card:not(.is-done)");
        next && next.focus();
      } else {
        misses++; penalty += PENALTY;
        const anchorK = a.dataset.k; missedK.add(anchorK);
        if (!firstWrong[anchorK]) firstWrong[anchorK] = b.querySelector(".g-card-t").textContent;
        missV.textContent = String(misses);
        for (const x of [a, b]) { x.classList.remove("is-miss"); void x.offsetWidth; x.classList.add("is-miss"); setTimeout(() => x.classList.remove("is-miss"), 600); }
        const pen = h("span", { class: "g-pen", "aria-hidden": "true" }, "+2 s");
        body.querySelector(".g-stat-time").append(pen); setTimeout(() => pen.remove(), 1000);
        announce("Not a pair. Plus 2 seconds.");
      }
    }
    function move(cur, dir) {
      const side = cur.dataset.side, i = +cur.dataset.i;
      const col = side === "L" ? colL : colR, other = side === "L" ? colR : colL;
      const cards = c => [...c.querySelectorAll(".g-card")];
      if (dir === "up" || dir === "down") {
        const list = cards(col); const step = dir === "up" ? -1 : 1;
        for (let j = i + step; j >= 0 && j < list.length; j += step) if (!list[j].classList.contains("is-done")) return list[j].focus();
      } else {
        const list = cards(other); let best = null, bd = 1e9;
        list.forEach((c, j) => { if (!c.classList.contains("is-done") && Math.abs(j - i) < bd) { bd = Math.abs(j - i); best = c; } });
        best && best.focus();
      }
    }
    cleanup.push(onKeys(e => {
      if (over) return;
      const cur = document.activeElement && document.activeElement.closest && document.activeElement.closest(".g-card");
      const map = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
      if (map[e.key]) {
        e.preventDefault();
        if (cur && body.contains(cur)) move(cur, map[e.key]);
        else { const f = body.querySelector(".g-card:not(.is-done)"); f && f.focus(); }
      } else if (e.key === "Escape" && sel) { e.preventDefault(); clearSel(); announce("Selection cleared"); }
    }));
    setTimeout(() => { const f = colL.querySelector(".g-card"); f && f.focus(); }, 60);

    function finish() {
      over = true; clearInterval(tick);
      const ms = elapsed(); timeV.textContent = fmtTenths(ms);
      const tenths = Math.round(ms / 100);
      // record once per item: correct if none of its pairs was the anchor of a miss
      const res = new Map();
      for (const p of pairs) res.set(p.id, (res.get(p.id) ?? true) && !missedK.has(p.k));
      recordResults(res, { grade: long ? "assist" : "recog", type: "match" });
      const prev = store.best(bestKey());
      const newBest = store.setBest(bestKey(), tenths, { lower: true });
      const xp = finishXp("match", newBest && prev != null) ;
      const misslist = pairs.filter(p => missedK.has(p.k)).map(p => ({ id: p.id, q: long ? `${p.left} (${(BY_ID[p.id] || {}).q || ""})` : p.left, a: p.right, yours: firstWrong[p.k] }));
      setTimeout(() => {
        clean();
        cleanup.push(showResults(body, {
          game: "match", heading: misses ? "Board cleared" : "Perfect board!",
          big: fmtTenths(tenths * 100), bigLabel: `${PAIRS} pairs · ${misses} ${misses === 1 ? "miss" : "misses"} (+${misses * 2} s)`,
          newBest: newBest && prev != null, perfect: !misses, bestText: prev != null ? `Best: ${fmtTenths(Math.min(prev, tenths) * 100)}` : "First time — that's your best",
          xp, chips: [deckShort(deck), long ? "Long answers" : "Short answers"], misses: misslist, ids: [...new Set(pairs.map(p => p.id))],
          onAgain: play,
        }));
      }, 450);
    }
  }

  setup();
  return clean;
}
export default { title, render };
export const _t = { buildShort, buildLong, availShort, availLong, okPair };  // test hooks
