// Quiz Race (versus, 2-8 players) — PLAN §4.6, §5.6. Owner: M1. Loaded by pages/room.js.
// Host authority: the host (rooms.js hostId) builds the plan from a seed, paces questions and scores answers. Only item ids,
// types and the seed travel; every client rebuilds the identical exercise with exgen.makeSeeded(type, items, hashSeed(seed, i)).
// Wire: start {game:"race", seed, plan:[[t, id]], st, r:[[sid, u]]} · q {i} · ans {i, ok, ms} · reveal {i, sc} · end {sc} ·
//       sync {g:"race", ph, i, h, sc, r, n, left} (host, every 5 s — a new host or a late joiner continues from it)
//   sc = { sid: [score, streak, correct, lastPoints] }
// Every client runs the same 250 ms tick; only the current host acts on it, so a host handoff mid-match just continues.
import * as X from "../engine/exgen.js?v=2.0.0-dev.3";
import { makeRng, hashSeed } from "../engine/rng.js?v=2.0.0-dev.3";
import { ITEMS, BY_ID } from "../../data/index.js?v=2.0.0-dev.3";
import { mount } from "../ui/exercises/index.js?v=2.0.0-dev.3";
import * as store from "../store.js?v=2.0.0-dev.3";
import { esc, icon, announce } from "../ui/components.js?v=2.0.0-dev.3";
import { standingsHtml, REACTIONS, testHooks } from "./room.js?v=2.0.0-dev.3";

export const Q_SECS = 20, TYPED_SECS = 30, REVEAL_MS = 5500, GRACE_MS = 1500, COUNTDOWN_MS = 3000, SYNC_MS = 5000;
const TIER_W = { 1: 8, 2: 5, 3: 3, 4: 1 };
const TYPE_W = { mc: 3, tf: 2, picmc: 2, cloze: 1.5, match: 1, typed: 2 };
const secsFor = t => (t === "typed" ? TYPED_SECS : Q_SECS);

/* ---------------------------------------------------------------- plan (pure; also used by the node test) */
export function racePool(st = {}) {
  const decks = Array.isArray(st.decks) ? st.decks : [];
  const base = ITEMS.filter(i => X.scorable(i) && i.conf !== "unclear" && i.deck !== "P");
  let pool = base.filter(i => !decks.length || decks.includes(i.deck));
  if (st.likely) { const l = pool.filter(i => (i.tier || 4) <= 2); if (l.length >= 6) pool = l; }
  return pool.length ? pool : base;
}
function trimMatch(ex, k = 3) {
  const left = ex.data.left.slice(0, k); const keys = new Set(left.map(l => l.k));
  const right = ex.data.right.filter(r => keys.has(r.k));
  const pairs = Object.fromEntries(Object.entries(ex.data.pairs).filter(([l]) => keys.has(l)));
  const itemIds = ex.itemIds.length > 1 ? ex.itemIds.filter(id => keys.has(id)) : ex.itemIds;
  return { ...ex, itemIds, data: { ...ex.data, left, right, pairs } };
}
/** the exercise for plan entry i — identical on every client */
export function exAt(entry, seed, i) {
  const [t, id] = entry; const it = BY_ID[id];
  if (!it) return null;
  let ex = X.makeSeeded(t, [it], hashSeed(seed, "q", i));
  if (ex && ex.type === "match") ex = trimMatch(ex, 3);
  return ex;
}
export function buildPlan(st = {}, seed) {
  const n = Math.max(3, Math.min(15, +st.n || 10));
  const allowed = ["mc", "tf", "picmc", "cloze", "match", ...(st.typing ? ["typed"] : [])];
  const rng = makeRng(hashSeed(seed, "plan"));
  let cand = racePool(st).slice();
  const used = new Set(), plan = [];
  let guard = 0;
  while (plan.length < n && cand.length && guard++ < 400) {
    const it = rng.weighted(cand, i => TIER_W[i.tier] || 1);
    cand = cand.filter(x => x !== it);
    if (used.has(it.id)) continue;
    const caps = X.capabilities(it);
    let types = allowed.filter(t => caps.has(t));
    // keep typing to at most ~a third of the race
    if (st.typing && plan.filter(p => p[0] === "typed").length >= Math.ceil(n / 3)) types = types.filter(t => t !== "typed");
    // no type three times in a row
    if (plan.length >= 2 && plan[plan.length - 1][0] === plan[plan.length - 2][0]) types = types.filter(t => t !== plan[plan.length - 1][0]);
    while (types.length) {
      const t = rng.weighted(types, x => TYPE_W[x] || 1);
      types = types.filter(x => x !== t);
      const entry = [t, it.id];
      const ex = exAt(entry, seed, plan.length);
      if (!ex || ex.itemIds.some(x => used.has(x) || !BY_ID[x] || BY_ID[x].conf === "unclear" || !X.scorable(BY_ID[x]))) continue;   // bundles: no unclear companions
      ex.itemIds.forEach(x => used.add(x)); used.add(it.id);
      plan.push(entry);
      break;
    }
  }
  return plan;
}
export function makeStart(st, roster) {
  const seed = (Math.random() * 2 ** 31) >>> 0;
  const plan = buildPlan(st, seed);
  if (plan.length < 3) return null;
  return { game: "race", seed, plan, st: { decks: st.decks || [], n: st.n || 10, likely: !!st.likely, typing: !!st.typing }, r: roster };
}
/** host scoring (§4.6): 100 + up to 50 for speed + 10 per consecutive correct before this one (max +30) */
export function points(ok, ms, limitMs, streakBefore) {
  if (!ok) return 0;
  const speed = Math.round(50 * Math.max(0, Math.min(1, 1 - ms / limitMs)));
  return 100 + speed + 10 * Math.min(3, streakBefore);
}

/* ---------------------------------------------------------------- the match */
export function create({ root, R, start, sync, spectator, mySid, api }) {
  let seed = start ? start.seed : (sync && sync.s != null ? sync.s : null), plan = start ? start.plan : (sync && sync.p) || null;
  let roster = start ? start.r : (sync && sync.r) || [];
  const names = () => Object.fromEntries(roster.map(([s, u]) => [s, u]));
  const N = plan ? plan.length : (sync && sync.n) || 10;
  let phase = start ? "countdown" : (sync ? sync.ph : "countdown");
  let i = start ? -1 : (sync ? sync.i : -1);
  let sc = Object.fromEntries(roster.map(([s]) => [s, [0, 0, 0, 0]]));
  if (sync && sync.sc) sc = { ...sc, ...sync.sc };
  let phaseAt = Date.now();                                  // local time the current phase began
  if (sync && sync.left != null && phase === "q") phaseAt = Date.now() - (secsFor(plan && plan[i] ? plan[i][0] : "mc") * 1000 - sync.left);
  const answers = {};                                        // i → { sid: { ok, ms } }
  const revealed = new Set();
  const log = [];                                            // my own answers for the recap
  let handle = null, ex = null, myAnswered = false, ended = false, xpGiven = false;
  let lastSync = 0, wasHost = false;
  const isSpectator = !!spectator || !plan;
  const sent = (ev, p) => R.send(ev, p);

  root.innerHTML = `<div class="mp" data-mp="race">
    <div class="mp-hud card card-tight" id="rc-hud"></div>
    <div id="rc-main"></div>
    <div id="rc-side"></div></div>`;
  const hud = root.querySelector("#rc-hud"), main = root.querySelector("#rc-main"), side = root.querySelector("#rc-side");

  // ---------------------------------------------------- rendering
  const rows = () => roster.map(([s, u]) => ({ sid: s, u, score: (sc[s] || [0])[0], last: (sc[s] || [])[3] || 0, correct: (sc[s] || [])[2] || 0,
    gone: !R.players().some(p => p.id.slice(0, 8) === s) }))
    .sort((a, b) => b.score - a.score || b.correct - a.correct || a.u.localeCompare(b.u));
  function paintHud() {
    const my = sc[mySid] ? sc[mySid][0] : null;
    const qn = Math.max(0, i) + 1;
    hud.innerHTML = `<span><b>Quiz Race</b> <span class="muted small">${isSpectator ? "· watching" : ""}</span></span>
      <span class="tnum" id="rc-qn">${phase === "countdown" ? `${N} questions` : phase === "end" ? "Finished" : `Question ${Math.min(qn, N)} of ${N}`}</span>
      <span class="tnum" id="rc-clock" aria-live="off"></span>
      ${my != null ? `<span class="tnum">Score <b id="rc-myscore">${my}</b></span>` : ""}`;
  }
  function tickClock() {
    const c = root.querySelector("#rc-clock"); if (!c) return;
    if (phase === "q" && plan && plan[i]) { const left = Math.max(0, Math.ceil((phaseAt + secsFor(plan[i][0]) * 1000 - Date.now()) / 1000)); c.textContent = `${left} s`; }
    else if (phase === "reveal") { const left = Math.max(0, Math.ceil((phaseAt + REVEAL_MS - Date.now()) / 1000)); c.textContent = i + 1 < N ? `Next in ${left} s` : `Results in ${left} s`; }
    else if (phase === "countdown") { const left = Math.max(0, Math.ceil((phaseAt + COUNTDOWN_MS - Date.now()) / 1000)); c.textContent = ""; const big = root.querySelector("#rc-count"); if (big) big.textContent = left || "Go"; }
    else c.textContent = "";
  }
  function waitingFor() {
    const got = answers[i] || {};
    const here = new Set(R.players().filter(p => !p.spec).map(p => p.id.slice(0, 8)));
    return roster.filter(([s]) => here.has(s) && !got[s]).map(([, u]) => u);
  }
  function paintWaiting() {
    const w = root.querySelector("#rc-wait"); if (!w) return;
    const ws = waitingFor();
    w.textContent = ws.length ? `Waiting for ${ws.join(", ")}` : "Everyone has answered";
  }
  function paintCountdown() {
    paintHud();
    main.innerHTML = `<section class="card center"><p class="muted mb2">${isSpectator ? "A match is starting — you're watching this one." : "Get ready"}</p><div class="mp-count" id="rc-count" aria-live="polite">3</div>
      <p class="small muted mb0">${N} questions · 20 seconds each${plan && plan.some(p => p[0] === "typed") ? " (typing: 30)" : ""} · faster right answers score more</p></section>`;
    side.innerHTML = `<section class="card">${standingsHtml(rows(), mySid)}</section>`;
  }
  function showQuestion(k) {
    if (handle) { try { handle.destroy(); } catch {} handle = null; }
    i = k; phase = "q"; phaseAt = Date.now(); myAnswered = false;
    paintHud();
    ex = plan ? exAt(plan[k], seed, k) : null;
    if (!ex) {
      main.innerHTML = `<section class="card" data-mp-q="${k}"><p>${isSpectator ? "Watching — you'll play in the next match." : "This question isn't in your version of the site. Reload after the match."}</p><p class="mp-wait" id="rc-wait"></p></section>`;
      side.innerHTML = `<section class="card">${standingsHtml(rows(), mySid)}</section>`;
      if (!isSpectator && plan) submit({ ok: false, ms: secsFor(plan[k][0]) * 1000, items: [], skipped: true });
      paintWaiting();
      return;
    }
    main.innerHTML = `<div class="mp-ex" data-mp-q="${k}" id="rc-ex"></div><p class="mp-wait mt2" id="rc-wait" aria-live="polite"></p>`;
    side.innerHTML = `<section class="card">${standingsHtml(rows(), mySid)}</section>`;
    const host = main.querySelector("#rc-ex");
    if (isSpectator) {
      host.innerHTML = `<section class="card"><div class="muted small mb2">${esc(X.NAMES[ex.type] || "")} · you're watching</div><h2 class="ex-prompt">${esc(ex.prompt)}</h2>
        ${ex.data && ex.data.options ? `<ol class="small">${ex.data.options.map(o => `<li>${esc(o)}</li>`).join("")}</ol>` : ""}</section>`;
    } else {
      handle = mount(host, ex, { mode: "mp", allowDontKnow: false, timerSecs: secsFor(ex.type), onDone: r => onMine(k, r) });
      if (testHooks()) window.__mpTest = { game: "race", i: k, ex, answer: ok => testAnswer(k, ok) };
    }
    paintWaiting();
    announce(`Question ${k + 1} of ${N}`);
  }
  function testAnswer(k, ok) {
    if (k !== i || myAnswered || !handle) return false;
    if (!ok) { handle.giveUp(); return true; }
    const resp = X.solve(ex); const g = X.grade(ex, resp);
    onMine(k, { items: g.items, ms: 1500 + Math.round(Math.random() * 3000), gaveUp: false, response: resp, graded: g, exercise: ex });
    try { handle.destroy(); } catch {} handle = null;
    const h = root.querySelector("#rc-ex"); if (h) h.innerHTML = `<section class="card"><p class="mb0">${esc(ex.prompt)}</p><p class="mp-res-ok mb0">Answered (test)</p></section>`;
    return true;
  }
  function onMine(k, r) {
    if (k !== i || myAnswered || phase !== "q") {
      // the reveal came first (late): still record the attempt in my own progress
      recordStore(r);
      if (k === i && !myAnswered && ex) { myAnswered = true; log.push({ i: k, ok: false, prompt: ex.prompt, ans: answerText(ex), type: ex.type, timeout: true }); }
      return;
    }
    const limit = secsFor(ex.type) * 1000;
    const ok = !r.gaveUp && r.items.length > 0 && r.items.every(x => x.ok);
    recordStore(r);
    log.push({ i: k, ok, prompt: ex.prompt, ans: answerText(ex), type: ex.type, timeout: r.gaveUp });
    submit({ ok, ms: Math.min(limit, Math.max(0, r.ms | 0)) });
  }
  function submit({ ok, ms }) {
    myAnswered = true;
    (answers[i] = answers[i] || {})[mySid] = { ok, ms };
    sent("ans", { i, ok, ms });
    const w = root.querySelector("#rc-wait"); if (w) w.classList.add("mt2");
    paintWaiting();
    if (R.isHost()) maybeReveal();
  }
  function recordStore(r) {
    for (const it of r.items || []) {
      try { store.record(it.id, { ok: !!it.ok && !r.gaveUp, grade: it.grade || (ex && ex.grade), type: ex && ex.type, slip: !!(it.ok && it.slip), source: "mp", xp: false }); } catch (e) { console.warn(e); }
    }
  }
  function answerText(e) {
    try { const rv = X.reveal(e); return rv.main || (rv.lines || []).join(" · "); } catch { return ""; }
  }
  function applyReveal(k, nsc) {
    if (revealed.has(k)) return;
    revealed.add(k);
    if (k !== i && plan) { i = k; ex = exAt(plan[k], seed, k); }
    sc = { ...sc, ...nsc };
    phase = "reveal"; phaseAt = Date.now();
    if (handle && !myAnswered) { try { handle.giveUp(); } catch {} }      // time's up on this screen too (records a miss)
    handle = null;                                                          // the marked exercise stays on screen until the next question
    paintHud();
    const it = ex ? BY_ID[ex.itemIds[0]] : null;
    const mine = (answers[k] || {})[mySid];
    const pts = (sc[mySid] || [])[3] || 0;
    const res = isSpectator ? "" : !mine ? `<span class="mp-res-bad">${icon("x-circle", { size: "sm" })} Time's up</span>`
      : mine.ok ? `<span class="mp-res-ok">${icon("check-circle", { size: "sm" })} Correct · +${pts}</span>` : `<span class="mp-res-bad">${icon("x-circle", { size: "sm" })} Not quite</span>`;
    const rv = ex ? X.reveal(ex) : { main: "", lines: [] };
    const box = document.createElement("section");
    box.className = "mp-reveal mt3"; box.setAttribute("aria-label", "Answer");
    box.innerHTML = `<div>${res}</div>
      ${rv.main ? `<div><div class="muted small">Answer</div><div class="ans" id="rc-ans">${esc(rv.main)}</div></div>` : ""}
      ${rv.lines && rv.lines.length ? `<ul class="small mb0" id="rc-lines">${rv.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
      ${it && it.why ? `<p class="small mb0"><span class="muted">Why: </span>${esc(it.why)}</p>` : ""}`;
    const w = main.querySelector("#rc-wait"); if (w) w.remove();
    main.append(box);
    try { box.scrollIntoView({ block: "nearest", behavior: document.documentElement.classList.contains("reduce-motion") ? "auto" : "smooth" }); } catch {}
    side.innerHTML = `<section class="card" aria-label="Standings" id="rc-stand">${standingsHtml(rows(), mySid, { delta: true })}</section>`;
    announce(isSpectator ? "Answer shown" : !mine ? "Time's up" : mine.ok ? `Correct, plus ${pts}` : `Not quite. The answer is ${rv.main || ""}`);
  }
  function applyEnd(nsc) {
    if (ended) return;
    ended = true; phase = "end";
    if (nsc) sc = { ...sc, ...nsc };
    if (handle) { try { handle.destroy(); } catch {} handle = null; }
    const rs = rows();
    const top = rs[0] ? rs[0].score : 0;
    const myRow = rs.find(r => r.sid === mySid);
    let xp = 0;
    if (!isSpectator && myRow && !xpGiven) {
      xpGiven = true;
      const first = myRow.score === top && top > 0;
      xp = 15 + 5 * (myRow.correct || 0) + (first ? 20 : 0);
      try { store.addXp(xp, "race"); } catch {}
    }
    paintHud();
    const pod = rs.slice(0, 3);
    const order = [pod[1], pod[0], pod[2]];
    const cls = ["p2", "p1", "p3"], place = ["2nd", "1st", "3rd"];
    main.innerHTML = `<section class="card" aria-labelledby="rc-end-h">
        <h2 class="card-title" id="rc-end-h">${myRow && myRow.score === top && top > 0 ? "You won!" : "Race finished"}</h2>
        <div class="mp-podium" id="rc-podium" style="grid-template-columns:repeat(${pod.length}, minmax(0, 1fr))">${order.map((r, k) => r ? `<div class="${cls[k]}"><div class="place">${place[k]}</div><b>${esc(r.u)}</b><div class="pts">${r.score} pts · ${r.correct}/${N}</div></div>` : "").join("")}</div>
        ${xp ? `<p class="mt3 mb0">+${xp} XP · ${myRow.correct} of ${N} right</p>` : ""}
        <div class="row mt4" id="rc-actions"></div>
      </section>
      ${log.length ? `<section class="card mt4" aria-labelledby="rc-recap-h"><h2 class="card-title" id="rc-recap-h">Your recap</h2><div class="mp-recap">${log.map(l => `<div>
          <span>${l.ok ? icon("check-circle", { size: "sm", label: "Right" }) : icon("x-circle", { size: "sm", label: l.timeout ? "Time ran out" : "Wrong" })}</span>
          <div><div class="q">${esc(l.prompt)}</div><div class="a">${esc(l.ans)}</div></div></div>`).join("")}</div>
          ${log.some(l => !l.ok) ? `<p class="mt3 mb0"><a class="btn btn-secondary btn-sm" href="#/learn?ids=${encodeURIComponent([...new Set(log.filter(l => !l.ok).map(l => exAt(plan[l.i], seed, l.i)).filter(Boolean).flatMap(e => e.itemIds))].join(","))}">Practice my misses in Learn</a></p>` : ""}</section>` : ""}`;
    side.innerHTML = `<section class="card mt4" aria-label="Final standings" id="rc-final">${standingsHtml(rs, mySid, { extra: Object.assign(r => `${r.correct}/${N}`, { label: "Right" }) })}</section>`;
    paintEndActions();
    announce(myRow ? `Race finished. You scored ${myRow.score}.` : "Race finished.");
    api.ended && api.ended();
  }
  function paintEndActions() {
    const a = root.querySelector("#rc-actions"); if (!a) return;
    if (R.isHost()) {
      a.innerHTML = `<button class="btn btn-primary" type="button" id="rc-rematch">${icon("refresh", { size: "sm" })}<span>Rematch</span></button>
        <button class="btn btn-secondary" type="button" id="rc-lobby">Back to the lobby</button><a class="btn btn-ghost" href="#/room">Leave room</a>`;
      a.querySelector("#rc-rematch").onclick = () => api.rematch();
      a.querySelector("#rc-lobby").onclick = () => api.toLobby();
    } else {
      a.innerHTML = `<span class="mp-wait">Waiting for the host — Rematch or back to the lobby.</span>
        <div class="mp-reacts">${REACTIONS.map((r, k) => `<button class="btn btn-ghost btn-sm" type="button" data-react="${k}">${esc(r)}</button>`).join("")}</div>
        <a class="btn btn-ghost" href="#/room">Leave room</a>`;
      a.querySelector(".mp-reacts").onclick = e => { const b = e.target.closest("[data-react]"); if (b) api.react(+b.dataset.react); };
    }
  }

  // ---------------------------------------------------- host logic
  function activeSids() {
    const here = new Set(R.players().filter(p => !p.spec).map(p => p.id.slice(0, 8)));
    return roster.map(r => r[0]).filter(s => here.has(s));
  }
  function maybeReveal() {
    if (phase !== "q" || revealed.has(i)) return;
    const got = answers[i] || {};
    const act = activeSids();
    if (act.length && act.every(s => got[s])) setTimeout(() => { if (R.isHost() && phase === "q" && !revealed.has(i)) hostReveal(i); }, 250);
  }
  function hostReveal(k) {
    const got = answers[k] || {};
    const limit = secsFor(plan[k][0]) * 1000;
    const nsc = {};
    for (const [s] of roster) {
      const [score, streak, correct] = sc[s] || [0, 0, 0];
      const a = got[s];
      const p = a ? points(a.ok, a.ms, limit, streak) : 0;
      nsc[s] = a && a.ok ? [score + p, streak + 1, correct + 1, p] : [score, 0, correct, 0];
    }
    sent("reveal", { i: k, sc: nsc });
    applyReveal(k, nsc);
  }
  function hostNext() {
    if (i + 1 < N) { sent("q", { i: i + 1 }); showQuestion(i + 1); }
    else { sent("end", { sc }); applyEnd(sc); }
  }
  function hostSync() {
    lastSync = Date.now();
    let left = null;
    if (phase === "q" && plan && plan[i]) left = Math.max(0, phaseAt + secsFor(plan[i][0]) * 1000 - Date.now());
    sent("sync", { g: "race", ph: phase, i, h: R.me.id, sc, r: roster, n: N, left, s: seed, p: plan });
  }
  const tick = setInterval(() => {
    tickClock();
    if (ended && phase === "end") { if (R.isHost() !== wasHost) { wasHost = R.isHost(); paintEndActions(); } }
    if (!R.isHost()) { wasHost = false; return; }
    if (!wasHost) { wasHost = true; if (phase === "end") paintEndActions(); }
    if (!plan) return;                       // a spectator who became host can't run the match; the next match fixes it
    const now = Date.now();
    if (phase === "countdown" && now >= phaseAt + COUNTDOWN_MS) { sent("q", { i: 0 }); showQuestion(0); }
    else if (phase === "q") {
      maybeReveal();
      if (now >= phaseAt + secsFor(plan[i][0]) * 1000 + GRACE_MS && !revealed.has(i)) hostReveal(i);
    } else if (phase === "reveal" && now >= phaseAt + REVEAL_MS) hostNext();
    if (phase !== "end" && now - lastSync >= SYNC_MS) hostSync();
    else if (phase === "end" && now - lastSync >= SYNC_MS * 2) hostSync();
  }, 250);

  // ---------------------------------------------------- incoming
  function onMsg(ev, p, from) {
    const fs = String(from || "").slice(0, 8);
    if (ev === "ans") {
      if (typeof p.i !== "number" || !roster.some(r => r[0] === fs)) return;
      (answers[p.i] = answers[p.i] || {})[fs] = { ok: !!p.ok, ms: Math.max(0, +p.ms || 0) };
      if (p.i === i) paintWaiting();
      if (R.isHost()) maybeReveal();
    } else if (ev === "q") {
      if (typeof p.i === "number" && (p.i !== i || phase !== "q") && !revealed.has(p.i) && p.i < N && !ended) showQuestion(p.i);
    } else if (ev === "reveal") {
      if (typeof p.i === "number" && p.sc && !ended) applyReveal(p.i, p.sc);
    } else if (ev === "end") {
      applyEnd(p.sc);
    } else if (ev === "sync") {
      if (p.h) R.adoptHost(p.h);
      if (p.r && p.r.length) roster = p.r;
      if (!plan && p.p) { plan = p.p; seed = p.s; }
      if (ended) return;
      if (p.ph === "end") { applyEnd(p.sc); return; }
      if (p.sc && (p.ph !== "q" || p.i !== i)) sc = { ...sc, ...p.sc };
      if (p.ph === "q" && typeof p.i === "number" && (p.i > i || (p.i === i && phase !== "q" && !revealed.has(p.i)))) { showQuestion(p.i); if (p.left != null) phaseAt = Date.now() - (secsFor(plan ? plan[p.i][0] : "mc") * 1000 - p.left); }
      else if (p.ph === "reveal" && typeof p.i === "number" && !revealed.has(p.i) && p.i >= i) applyReveal(p.i, p.sc || {});
    }
  }
  let presT = null;
  function onPresence() {
    if (R.isHost()) { clearTimeout(presT); presT = setTimeout(() => { if (R.isHost() && !ended) hostSync(); }, 300); }   // tell joiners who hosts
    if (phase === "q") { paintWaiting(); if (R.isHost()) maybeReveal(); }
    if (phase === "reveal") { const st = root.querySelector("#rc-stand"); if (st) st.innerHTML = standingsHtml(rows(), mySid, { delta: true }); }
    if (phase === "end") paintEndActions();
  }

  // ---------------------------------------------------- go
  if (start) { phaseAt = Date.now(); paintCountdown(); }
  else if (phase === "q" && plan) showQuestion(i);
  else if (phase === "end") applyEnd(sync && sync.sc);
  else { paintHud(); main.innerHTML = `<section class="card"><p class="mb0">A race is in progress — you're watching. You'll play in the next match.</p></section>`; side.innerHTML = `<section class="card">${standingsHtml(rows(), mySid)}</section>`; }

  return {
    seed, onMsg, onPresence,
    destroy() { clearInterval(tick); clearTimeout(presT); if (handle) { try { handle.destroy(); } catch {} handle = null; } if (window.__mpTest && window.__mpTest.game === "race") delete window.__mpTest; },
  };
}
export default { create, makeStart, buildPlan, exAt, points, racePool };
