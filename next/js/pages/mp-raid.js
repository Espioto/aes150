// Boss Raid (co-op, 2-4 players) — PLAN §4.6, §5.6. Owner: M1. Loaded by pages/room.js.
// Shared boss HP (12 per player), shared hearts (3 + players), 6 minutes. Each player answers their OWN due/weak items
// (select.buildRound on their own store, all exercise types). Right = 1 / 2 / 3 damage for recog / assist / recall;
// wrong or "I don't know" = the team loses a heart. Five team hits in a row double the next hit.
// Wire: start {game:"raid", seed, st, r:[[sid,u]], hp, he, dur} · hit {dmg, grade, s} · miss {grade, s}   (s = per-player sequence)
//       state {hp, he, co, t, d:{sid:dealt}, ap:{sid:lastSeq}, x:[sid, dmg, doubled]|[sid, 0]}   host, ≤ 4/s
//       sync {g:"raid", ph, h, r, mhp, mhe, …state}  host, every 5 s · end {win, why, d, hp, he}
// Every client buffers hit/miss events it hears; a new host (handoff) re-applies the ones the last state hadn't counted.
import { buildRound } from "../engine/select.js?v=2.0.0-dev.2";
import * as X from "../engine/exgen.js?v=2.0.0-dev.2";
import { hashSeed } from "../engine/rng.js?v=2.0.0-dev.2";
import { BY_ID } from "../../data/index.js?v=2.0.0-dev.2";
import { mount } from "../ui/exercises/index.js?v=2.0.0-dev.2";
import { showResult } from "../ui/feedback-panel.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { esc, icon, announce, fmtClock } from "../ui/components.js?v=2.0.0-dev.2";
import { heartSvg, standingsHtml, REACTIONS, testHooks } from "./room.js?v=2.0.0-dev.2";

export const HP_PER = 12, DUR_MS = 6 * 60e3, COUNTDOWN_MS = 3000, STATE_MIN_MS = 250, SYNC_MS = 5000, COMBO_N = 5;
const DMG = { recog: 1, assist: 2, recall: 3 };

export function makeStart(st, roster) {
  const n = roster.length;
  return { game: "raid", seed: (Math.random() * 2 ** 31) >>> 0, st: { decks: (st && st.decks) || [] }, r: roster, hp: HP_PER * n, he: 3 + n, dur: DUR_MS };
}

export function create({ root, R, start, sync, spectator, mySid, api }) {
  const src = start || sync || {};
  const seed = src.seed ?? src.s ?? 0;
  const st = src.st || {};
  let roster = src.r || [];
  const maxHp = src.hp != null && start ? src.hp : (src.mhp || HP_PER * Math.max(1, roster.length));
  const maxHe = src.he != null && start ? src.he : (src.mhe || 3 + roster.length);
  let S = start ? { hp: maxHp, he: maxHe, co: 0, d: {}, ap: {} } : { hp: src.hp ?? maxHp, he: src.he ?? maxHe, co: src.co || 0, d: src.d || {}, ap: src.ap || {} };
  let endsAt = start ? Date.now() + COUNTDOWN_MS + (src.dur || DUR_MS) : Date.now() + (src.t ?? DUR_MS);
  let phase = start ? "countdown" : (src.ph || "play");
  const t0 = Date.now();
  const isSpectator = !!spectator;
  let buf = [];                                    // hit/miss events heard (incl. my own) not yet covered by a state
  let mySeq = 0, myDealt = 0, myRight = 0, myWrong = 0, ended = false, wasHost = false, lastState = 0, stateTimer = null, lastSync = 0;
  let queue = [], batch = 0, handle = null, panel = null, ex = null, lastX = null;
  const log = [];

  root.innerHTML = `<div class="mp" data-mp="raid">
    <section class="mp-boss" aria-labelledby="rd-boss-h" id="rd-boss">
      <div class="spread"><h2 class="mb0" id="rd-boss-h" style="font-size:var(--fs-lg)">The Midterm Boss</h2><span class="tnum" id="rd-clock" aria-label="Time left"></span></div>
      <div><div class="spread small"><span>Boss HP</span><span class="tnum" id="rd-hptxt"></span></div>
        <div class="mp-hp" role="progressbar" aria-label="Boss HP" aria-valuemin="0" id="rd-hpbar"><span id="rd-hpfill"></span></div></div>
      <div class="spread"><div class="mp-hearts" id="rd-hearts" role="img"></div><div class="mp-combo" id="rd-combo"></div></div>
      <div class="mp-log" id="rd-log" aria-live="polite"></div>
    </section>
    <div id="rd-main"></div>
    <section class="card" id="rd-team" aria-label="Team damage"></section></div>`;
  const $ = s => root.querySelector(s);
  const main = $("#rd-main");
  const names = () => Object.fromEntries(roster.map(([s, u]) => [s, u]));

  // ---------------------------------------------------- HUD
  function paintBoss() {
    const hp = Math.max(0, S.hp);
    $("#rd-hptxt").textContent = `${hp} / ${maxHp}`;
    $("#rd-hpfill").style.width = `${(100 * hp) / maxHp}%`;
    const bar = $("#rd-hpbar"); bar.setAttribute("aria-valuemax", String(maxHp)); bar.setAttribute("aria-valuenow", String(hp));
    const he = $("#rd-hearts");
    he.innerHTML = Array.from({ length: maxHe }, (_, k) => heartSvg(k >= S.he)).join("") + `<span class="small tnum" style="margin-left:6px">${Math.max(0, S.he)} of ${maxHe} hearts</span>`;
    he.setAttribute("aria-label", `${Math.max(0, S.he)} of ${maxHe} team hearts left`);
    $("#rd-combo").innerHTML = S.co >= COMBO_N ? `<b>Combo ready</b> — next hit does double damage` : `Team streak ${S.co} / ${COMBO_N}`;
    const nm = names();
    $("#rd-team").innerHTML = standingsHtml(roster.map(([s, u]) => ({ sid: s, u, score: S.d[s] || 0, gone: !R.players().some(p => p.id.slice(0, 8) === s) })).sort((a, b) => b.score - a.score), mySid, { caption: "Damage dealt", extra: null });
    const th = $("#rd-team").querySelector("thead th:last-child"); if (th) th.textContent = "Damage";
    if (lastX) {
      const [s, d, x2] = lastX;
      $("#rd-log").textContent = d ? `${nm[s] || "Someone"} hit for ${d}${x2 ? " (double)" : ""}` : `${nm[s] || "Someone"} missed — a heart is gone`;
    }
  }
  function tickClock() {
    const c = $("#rd-clock"); if (!c) return;
    if (phase === "countdown") { const l = Math.max(0, Math.ceil((t0 + COUNTDOWN_MS - Date.now()) / 1000)); c.textContent = `Starts in ${l}`; const b = $("#rd-count"); if (b) b.textContent = l || "Go"; }
    else if (phase === "play") c.textContent = fmtClock(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    else c.textContent = "";
  }

  // ---------------------------------------------------- my questions
  function refill() {
    batch++;
    let r = [];
    try { r = buildRound({ size: 12, decks: st.decks && st.decks.length ? st.decks : undefined, focus: "smart", mix: "balanced", store, rng: hashSeed(seed, mySid, batch) }); } catch (e) { console.error(e); }
    queue.push(...r);
  }
  function nextExercise() {
    if (ended || isSpectator) return;
    if (panel) { try { panel.destroy && panel.destroy(); } catch {} panel = null; }
    if (handle) { try { handle.destroy(); } catch {} handle = null; }
    if (!queue.length) refill();
    ex = queue.shift();
    if (!ex) { main.innerHTML = `<section class="card"><p class="mb0">No questions available for these decks.</p></section>`; return; }
    main.innerHTML = `<div class="mp-ex" id="rd-ex"></div><div id="rd-fb"></div>`;
    handle = mount(main.querySelector("#rd-ex"), ex, { mode: "mp", allowDontKnow: true, onDone: r => onMine(ex, r) });
    if (testHooks()) window.__mpTest = { game: "raid", ex, answer: ok => testAnswer(ok) };
  }
  function testAnswer(ok) {
    if (!handle || ended || phase !== "play") return false;
    if (!ok) { handle.giveUp(); return true; }
    const resp = X.solve(ex); const g = X.grade(ex, resp);
    const h = handle; handle = null; try { h.destroy(); } catch {}
    onMine(ex, { items: g.items, ms: 1200, gaveUp: false, response: resp, graded: g, exercise: ex });
    return true;
  }
  function onMine(e, r) {
    if (ended) return;
    const ok = !r.gaveUp && r.items.length > 0 && r.items.every(x => x.ok);
    for (const it of r.items) { try { store.record(it.id, { ok: !!it.ok && !r.gaveUp, grade: it.grade || e.grade, type: e.type, slip: !!(it.ok && it.slip), source: "mp", xp: false }); } catch (er) { console.warn(er); } }
    const grade = e.grade || "recog";
    const evt = ok ? { k: "hit", dmg: DMG[grade] || 1, grade, s: ++mySeq } : { k: "miss", grade, s: ++mySeq };
    ok ? myRight++ : myWrong++;
    log.push({ ok, prompt: e.prompt, ans: answerText(e), ids: e.itemIds });
    R.send(evt.k, { dmg: evt.dmg, grade, s: evt.s });
    buf.push({ sid: mySid, ...evt });
    if (R.isHost()) applyEvent({ sid: mySid, ...evt });
    // feedback: right answers move on by themselves; misses stay until Next (§2.1)
    const fb = main.querySelector("#rd-fb");
    if (fb && phase === "play") {
      try {
        panel = showResult(fb, { exercise: e, result: r, autoAdvanceMs: ok && !r.items.some(x => x.slip) ? 1200 : 0, onNext: () => { panel = null; nextExercise(); },
          onOverride: ids => { for (const id of ids || []) { try { store.undoLast(id); } catch {} } } });
      } catch (er) { console.warn(er); setTimeout(nextExercise, 800); }
    }
  }
  function answerText(e) { try { const rv = X.reveal(e); return rv.main || (rv.lines || []).join(" · "); } catch { return ""; } }

  // ---------------------------------------------------- host: apply events, broadcast state
  function applyEvent(e) {
    if (ended || phase === "end") return;
    if ((S.ap[e.sid] || 0) >= e.s) return;
    S.ap = { ...S.ap, [e.sid]: e.s };
    if (e.k === "hit") {
      const x2 = S.co >= COMBO_N;
      const d = (e.dmg | 0 || 1) * (x2 ? 2 : 1);
      S.hp = Math.max(0, S.hp - d); S.co = x2 ? 0 : S.co + 1;
      S.d = { ...S.d, [e.sid]: (S.d[e.sid] || 0) + d };
      lastX = [e.sid, d, x2 ? 1 : 0];
    } else { S.he = Math.max(0, S.he - 1); S.co = 0; lastX = [e.sid, 0]; }
    paintBoss(); pushState();
    if (S.hp <= 0) hostEnd(true, "hp");
    else if (S.he <= 0) hostEnd(false, "hearts");
  }
  function pushState(force = false) {
    const now = Date.now();
    if (!force && now - lastState < STATE_MIN_MS) { if (!stateTimer) stateTimer = setTimeout(() => { stateTimer = null; pushState(true); }, STATE_MIN_MS - (now - lastState)); return; }
    lastState = now;
    R.send("state", { hp: S.hp, he: S.he, co: S.co, t: Math.max(0, endsAt - now), d: S.d, ap: S.ap, x: lastX });
    buf = buf.filter(e => e.s > (S.ap[e.sid] || 0));
  }
  function hostSync() {
    lastSync = Date.now();
    R.send("sync", { g: "raid", ph: phase, h: R.me.id, r: roster, mhp: maxHp, mhe: maxHe, s: seed, st, hp: S.hp, he: S.he, co: S.co, t: Math.max(0, endsAt - Date.now()), d: S.d, ap: S.ap });
  }
  function hostEnd(win, why) {
    if (ended) return;
    R.send("end", { win, why, d: S.d, hp: S.hp, he: S.he });
    applyEnd({ win, why, d: S.d, hp: S.hp, he: S.he });
  }
  function takeOver() {
    // new host: count the events the last state hadn't covered
    const pend = buf.filter(e => e.s > (S.ap[e.sid] || 0)).sort((a, b) => a.s - b.s);
    for (const e of pend) applyEvent(e);
    pushState(true); hostSync();
  }

  // ---------------------------------------------------- end
  function applyEnd(p) {
    if (ended) return;
    ended = true; phase = "end";
    if (p.d) S.d = p.d; if (p.hp != null) S.hp = p.hp; if (p.he != null) S.he = p.he;
    if (handle) { try { handle.destroy(); } catch {} handle = null; }
    if (panel) { try { panel.destroy && panel.destroy(); } catch {} panel = null; }
    paintBoss();
    myDealt = S.d[mySid] || 0;
    let xp = 0;
    if (!isSpectator) { xp = 20 + myDealt + (p.win ? 30 : 0); try { store.addXp(xp, "raid"); } catch {} }
    const why = p.win ? "The team emptied the boss's HP bar." : p.why === "hearts" ? "The team ran out of hearts." : "Time ran out.";
    const misses = log.filter(l => !l.ok);
    main.innerHTML = `<section class="card" aria-labelledby="rd-end-h" id="rd-end">
        <h2 class="card-title" id="rd-end-h">${p.win ? "Victory — the boss is down!" : "Defeat"}</h2>
        <p>${esc(why)} ${p.win ? "" : `Boss HP left: ${Math.max(0, S.hp)} of ${maxHp}.`}</p>
        ${isSpectator ? "" : `<p class="mb0">You dealt <b>${myDealt}</b> damage · ${myRight} right, ${myWrong} wrong · +${xp} XP</p>`}
        <div class="row mt4" id="rd-actions"></div></section>
      ${log.length ? `<section class="card mt4" aria-labelledby="rd-recap-h"><h2 class="card-title" id="rd-recap-h">Your recap</h2><div class="mp-recap">${log.map(l => `<div>
          <span>${l.ok ? icon("check-circle", { size: "sm", label: "Right" }) : icon("x-circle", { size: "sm", label: "Wrong" })}</span>
          <div><div class="q">${esc(l.prompt)}</div><div class="a">${esc(l.ans)}</div></div></div>`).join("")}</div>
          ${misses.length ? `<p class="mt3 mb0"><a class="btn btn-secondary btn-sm" href="#/learn?ids=${encodeURIComponent([...new Set(misses.flatMap(l => l.ids))].join(","))}">Practice my misses in Learn</a></p>` : ""}</section>` : ""}`;
    paintEndActions();
    announce(p.win ? "Victory. The boss is down." : `Defeat. ${why}`);
    api.ended && api.ended();
  }
  function paintEndActions() {
    const a = root.querySelector("#rd-actions"); if (!a) return;
    if (R.isHost()) {
      a.innerHTML = `<button class="btn btn-primary" type="button" id="rd-rematch">${icon("refresh", { size: "sm" })}<span>Raid again</span></button>
        <button class="btn btn-secondary" type="button" id="rd-lobby">Back to the lobby</button><a class="btn btn-ghost" href="#/room">Leave room</a>`;
      a.querySelector("#rd-rematch").onclick = () => api.rematch();
      a.querySelector("#rd-lobby").onclick = () => api.toLobby();
    } else {
      a.innerHTML = `<span class="mp-wait">Waiting for the host — raid again or back to the lobby.</span>
        <div class="mp-reacts">${REACTIONS.map((r, k) => `<button class="btn btn-ghost btn-sm" type="button" data-react="${k}">${esc(r)}</button>`).join("")}</div>
        <a class="btn btn-ghost" href="#/room">Leave room</a>`;
      a.querySelector(".mp-reacts").onclick = e => { const b = e.target.closest("[data-react]"); if (b) api.react(+b.dataset.react); };
    }
  }

  // ---------------------------------------------------- tick
  const tick = setInterval(() => {
    tickClock();
    const host = R.isHost();
    if (ended) { if (host !== wasHost) { wasHost = host; paintEndActions(); } return; }
    if (phase === "countdown" && Date.now() >= t0 + COUNTDOWN_MS) { phase = "play"; if (!isSpectator) nextExercise(); else main.innerHTML = `<section class="card"><p class="mb0">You're watching this raid — you'll join the next one.</p></section>`; }
    if (!host) { wasHost = false; return; }
    if (!wasHost) { wasHost = true; if (phase !== "countdown") takeOver(); }
    if (phase === "play" && Date.now() >= endsAt) hostEnd(false, "time");
    else if (Date.now() - lastSync >= SYNC_MS) hostSync();
  }, 250);

  // ---------------------------------------------------- incoming
  function onMsg(ev, p, from) {
    const fs = String(from || "").slice(0, 8);
    if (ev === "hit" || ev === "miss") {
      if (!roster.some(r => r[0] === fs) || typeof p.s !== "number") return;
      const e = { sid: fs, k: ev, dmg: p.dmg, grade: p.grade, s: p.s };
      buf.push(e);
      if (R.isHost()) applyEvent(e);
    } else if (ev === "state" || (ev === "sync" && p.g === "raid")) {
      if (ev === "sync" && p.h) R.adoptHost(p.h);
      if (ev === "sync" && p.r && p.r.length) roster = p.r;
      if (ended) return;
      if (R.isHost() && ev === "state") return;          // stale state from a previous host
      S = { hp: p.hp, he: p.he, co: p.co || 0, d: p.d || {}, ap: p.ap || {} };
      if (typeof p.t === "number") endsAt = Date.now() + p.t;
      if (p.x) lastX = p.x;
      buf = buf.filter(e => e.s > (S.ap[e.sid] || 0));
      if (phase === "countdown" && ev === "sync" && p.ph === "play") { phase = "play"; if (!isSpectator) nextExercise(); }
      paintBoss();
    } else if (ev === "end") {
      applyEnd(p);
    }
  }
  let presT = null;
  function onPresence() {
    if (R.isHost() && !ended) { clearTimeout(presT); presT = setTimeout(() => { if (R.isHost() && !ended) hostSync(); }, 300); }
    if (!ended) paintBoss(); else paintEndActions();
  }

  // ---------------------------------------------------- go
  paintBoss(); tickClock();
  if (phase === "countdown") main.innerHTML = `<section class="card center"><p class="muted mb2">${isSpectator ? "A raid is starting — you're watching this one." : "Answer your own questions. Right answers hit the boss; wrong ones cost the team a heart."}</p><div class="mp-count" id="rd-count" aria-live="polite">3</div>
      <p class="small muted mb0">Recognize = 1 damage · fill in / order = 2 · type it = 3 · ${COMBO_N} team hits in a row = next hit doubled</p></section>`;
  else if (phase === "end") applyEnd({ win: S.hp <= 0, why: S.he <= 0 ? "hearts" : "time" });
  else if (isSpectator) main.innerHTML = `<section class="card"><p class="mb0">A raid is in progress — you're watching. You'll join the next one.</p></section>`;
  else nextExercise();

  return {
    seed, onMsg, onPresence,
    destroy() { clearInterval(tick); clearTimeout(stateTimer); clearTimeout(presT); if (handle) { try { handle.destroy(); } catch {} } if (panel) { try { panel.destroy && panel.destroy(); } catch {} } if (window.__mpTest && window.__mpTest.game === "raid") delete window.__mpTest; },
  };
}
export default { create, makeStart };
