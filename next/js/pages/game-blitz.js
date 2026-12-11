// js/pages/game-blitz.js — Blitz (#/play/blitz), PLAN §4.5. Owner: F3.
// 60 seconds of True/False and multiple choice. Questions are drawn tier-weighted (most-asked first) and never repeat
// in a game. Points per right answer: 15 (asked 6+ times) / 12 / 10, times the streak multiplier
// (×2 after 3 in a row, ×3 after 6, ×4 after 9). A miss resets the streak. Best score per deck.
// Keyboard: T/F (or 1/2) for True/False, 1-4 for multiple choice, Enter to start / play again.
import * as store from "../store.js?v=2.0.10";
import { make, capabilities } from "../engine/exgen.js?v=2.0.10";
import { makeRng } from "../engine/rng.js?v=2.0.10";
import { BY_ID } from "../../data/index.js?v=2.0.10";
import { esc, icon, announce, h } from "../ui/components.js?v=2.0.10";
import { taskHtml } from "../ui/exercises/_util.js?v=2.0.10";
import { POOL, ensureCss, prefs, onKeys, deckSeg, weightedOrder, finishXp, showResults, gameHead, stat, deckShort, DECK_IDS } from "./play.js?v=2.0.10";

export const title = "Blitz";
const SECS = 60;
const BASE = { 1: 15, 2: 12, 3: 10, 4: 10 };
const multOf = streak => Math.min(4, 1 + Math.floor(streak / 3));
const blitzPool = POOL.filter(i => i.type !== "pic");
const avail = deck => blitzPool.filter(i => deck === "all" || i.deck === deck).length >= 25;

export async function render(el, ctx) {
  await ensureCss();
  const pre = prefs("blitz");
  let deck = (ctx.query && ctx.query.get("deck")) || pre.deck || "all";
  if (deck !== "all" && (!DECK_IDS.includes(deck) || !avail(deck))) deck = "all";
  const cleanup = [];
  const clean = () => { for (const f of cleanup.splice(0)) { try { f(); } catch {} } };
  el.innerHTML = gameHead("Blitz", "60 seconds. True/False and multiple choice, most-asked questions first. Keep a streak going to multiply your points.") + `<div id="g-body"></div>`;
  const body = el.querySelector("#g-body");
  const bestKey = () => `blitz:${deck}`;

  function setup() {
    clean();
    body.innerHTML = "";
    const card = h("section", { class: "card g-setup", "aria-label": "Game setup" });
    const bestLine = h("p", { class: "g-best-line" });
    const upd = () => { const b = store.best(bestKey()); bestLine.innerHTML = `${icon("trophy", { size: "sm" })}<span>${esc(deckShort(deck))} — ${b != null ? `Best: ${b.toLocaleString("en-US")} pts` : "No best score yet"}</span>`; };
    card.append(deckSeg({ value: deck, avail, onChange: d => { deck = d; prefs("blitz", { deck }); upd(); } }), bestLine);
    upd();
    const go = h("button", { class: "btn btn-primary btn-lg", type: "button", html: `${icon("zap", { size: "sm" })}Start the clock <kbd>Enter</kbd>` });
    go.addEventListener("click", play);
    card.append(h("div", { class: "row mt4" }, go));
    card.append(h("p", { class: "faint small mt3 mb0" }, "Keys: T / F for True or False, 1-4 for multiple choice. The clock does not stop."));
    body.append(card);
    cleanup.push(onKeys(e => { if (e.key === "Enter" && (e.target === document.body || e.target.tagName === "H1")) { e.preventDefault(); go.click(); } }));
  }

  function play() {
    clean();
    const rng = makeRng(Date.now() ^ Math.floor(Math.random() * 1e9));
    const queue = weightedOrder(blitzPool.filter(i => deck === "all" || i.deck === deck), rng);
    let qi = 0, ex = null, score = 0, streak = 0, bestStreak = 0, right = 0, answered = 0, lock = false, over = false;
    const misses = [], ids = [];
    const tEnd = performance.now() + SECS * 1000;

    body.innerHTML = `
      <div class="g-timebar" aria-hidden="true"><span id="g-tb"></span></div>
      <div class="g-bar" role="group" aria-label="Score">
        ${stat("Time", String(SECS), "g-stat-time")}${stat("Score", "0", "g-stat-score")}${stat("Streak", "0", "g-stat-streak")}
        <span class="g-mult" id="g-mult" aria-live="polite"></span>
        <span class="grow"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="g-stop" aria-label="Stop">${icon("x", { size: "sm" })}<span class="g-btn-l">Stop</span></button>
      </div>
      <section class="card g-q" id="g-q" aria-label="Question" tabindex="-1"></section>`;
    const tb = body.querySelector("#g-tb"), qEl = body.querySelector("#g-q"), mult = body.querySelector("#g-mult");
    const timeV = body.querySelector(".g-stat-time .g-stat-v"), scoreV = body.querySelector(".g-stat-score .g-stat-v"), streakV = body.querySelector(".g-stat-streak .g-stat-v");
    body.querySelector("#g-stop").addEventListener("click", () => finish(true));

    const tick = setInterval(() => {
      const left = Math.max(0, tEnd - performance.now());
      tb.style.transform = `scaleX(${left / (SECS * 1000)})`;
      timeV.textContent = String(Math.ceil(left / 1000));
      body.querySelector(".g-stat-time").classList.toggle("is-low", left < 10000);
      if (left <= 0) finish(false);
    }, 100);
    cleanup.push(() => clearInterval(tick), () => { over = true; });

    function nextQ() {
      ex = null;
      while (qi < queue.length && !ex) {
        const it = queue[qi++];
        const caps = capabilities(it);
        const types = ["tf", "mc"].filter(t => caps.has(t));
        if (!types.length) continue;
        // long-answer MC options are slow to read in a blitz → prefer TF for them
        const t = it.type === "long" ? (types.includes("tf") ? "tf" : types[0]) : rng.pick(types);
        ex = make(t, [it], rng) || make(types.find(x => x !== t) || t, [it], rng);
      }
      if (!ex) return finish(false);
      lock = false;
      const it = BY_ID[ex.itemIds[0]], d = ex.data;
      if (window.__AES_DEBUG) window.__AES_DEBUG.blitz = { type: ex.type, answer: ex.type === "tf" ? d.value : d.answer };   // test hook only
      const hadFocus = qEl.contains(document.activeElement) || document.activeElement === document.body;
      qEl.innerHTML = "";
      qEl.classList.remove("is-in"); void qEl.offsetWidth; qEl.classList.add("is-in");
      const head = h("div", { class: "g-q-head" },
        h("span", { class: "eyebrow mb0" }, ex.type === "tf" ? "True or false?" : d.lead ? "Read carefully" : (d.ask || "Pick the answer")),
        it && it.tier === 1 ? h("span", { class: "badge badge-t1", html: `${icon("star", { size: "sm" })}Most-asked` }) : null);
      qEl.append(head);
      const lead = !!(d.lead && d.ask && ex.type !== "tf");
      const ctx = lead ? ex.prompt : d.context;
      if (ctx) qEl.append(h("div", { class: "ex-q" }, h("span", { class: "ex-q-label" }, "Exam question"), h("p", { class: "ex-q-text" }, ctx)));
      const qt = h("p", { class: "g-q-text" + (lead ? " ex-lead" : ""), id: "g-qt", "aria-live": "polite" });
      if (lead) qt.innerHTML = taskHtml(d.ask); else qt.textContent = ex.type === "tf" ? d.statement : ex.prompt;
      qEl.append(qt);
      const opts = h("div", { class: ex.type === "tf" ? "g-tf" : "g-mc", role: "group", "aria-labelledby": "g-qt" });
      if (ex.type === "tf") {
        for (const [v, lab, key] of [[true, "True", "T"], [false, "False", "F"]]) {
          const b = h("button", { class: "g-opt g-opt-tf", type: "button", "data-v": String(v) }, h("kbd", {}, key), h("span", {}, lab));
          b.addEventListener("click", () => answer({ value: v }, b));
          opts.append(b);
        }
      } else {
        d.options.forEach((o, k) => {
          const b = h("button", { class: "g-opt", type: "button", "data-k": String(k) }, h("kbd", {}, String(k + 1)), h("span", {}, o));
          b.addEventListener("click", () => answer({ choice: k }, b));
          opts.append(b);
        });
      }
      qEl.append(opts);
      if (hadFocus) qEl.focus({ preventScroll: true });
    }

    function answer(resp, btn) {
      if (lock || over || !ex) return;
      lock = true;
      const d = ex.data, it = BY_ID[ex.itemIds[0]];
      const ok = ex.type === "tf" ? resp.value === d.value : resp.choice === d.answer;
      answered++; ids.push(it.id);
      try { store.record(it.id, { ok, grade: "recog", type: ex.type, source: "game" }); } catch (e) { console.error(e); }
      const opts = [...qEl.querySelectorAll(".g-opt")];
      const rightBtn = ex.type === "tf" ? opts.find(b => b.dataset.v === String(d.value)) : opts[d.answer];
      if (ok) {
        const m = multOf(streak), gain = (BASE[it.tier] || 10) * m;
        score += gain; streak++; right++; bestStreak = Math.max(bestStreak, streak);
        btn.classList.add("is-right"); btn.append(h("span", { class: "g-opt-mark", html: `${icon("check", { size: "sm" })}+${gain}` }));
        const fl = h("span", { class: "g-float", "aria-hidden": "true" }, `+${gain}`); body.querySelector(".g-stat-score").append(fl); setTimeout(() => fl.remove(), 900);
      } else {
        streak = 0;
        btn.classList.add("is-wrong"); btn.append(h("span", { class: "g-opt-mark" }, "Wrong"));
        if (rightBtn) { rightBtn.classList.add("is-right"); rightBtn.append(h("span", { class: "g-opt-mark" }, "Answer")); }
        const yours = ex.type === "tf" ? (resp.value ? "True" : "False") : d.options[resp.choice];
        const ans = ex.type === "tf" ? `${d.value ? "True" : "False"}${d.fix ? ` — ${d.fix}` : ""}` : d.options[d.answer] + (d.form === "not" ? " (not one of them)" : "");
        const qText = ex.type === "tf" ? (d.context ? `${d.context} — “${d.statement}”` : d.statement) : ex.prompt;
        const addA = it.type !== "long" && ex.type === "tf" && !d.fix && !String(d.statement).includes(it.a);
        misses.push({ id: it.id, q: qText, a: ans + (addA ? ` · Answer: ${it.a}` : ""), yours });
        qEl.classList.remove("is-shake"); void qEl.offsetWidth; qEl.classList.add("is-shake");
      }
      scoreV.textContent = score.toLocaleString("en-US"); streakV.textContent = String(streak);
      const m = multOf(streak);
      mult.className = "g-mult" + (m > 1 ? " is-on" : "");
      mult.innerHTML = m > 1 ? `${icon("flame", { size: "sm" })}×${m}` : "";
      announce(ok ? `Right. ${m > 1 ? "Times " + m + "." : ""}` : "Wrong.");
      setTimeout(() => { if (!over) nextQ(); }, ok ? 380 : 1200);
    }

    cleanup.push(onKeys(e => {
      if (over || lock || !ex) return;
      const k = e.key.toLowerCase();
      const opts = [...qEl.querySelectorAll(".g-opt")];
      if (ex.type === "tf") {
        if (k === "t" || k === "1") { e.preventDefault(); opts[0].click(); }
        else if (k === "f" || k === "2") { e.preventDefault(); opts[1].click(); }
      } else {
        const n = parseInt(k, 10);
        if (n >= 1 && n <= opts.length) { e.preventDefault(); opts[n - 1].click(); }
      }
    }));

    function finish(stopped) {
      if (over) return;
      over = true; clearInterval(tick);
      const prev = store.best(bestKey());
      const newBest = !stopped && store.setBest(bestKey(), score);
      const xp = stopped ? 0 : finishXp("blitz", newBest && prev != null);   // no finish bonus for a stopped game
      clean();
      cleanup.push(showResults(body, {
        game: "blitz", eyebrow: stopped ? "Stopped early" : "Time!", heading: stopped ? "Blitz stopped" : (misses.length ? "Blitz over" : "Flawless blitz!"),
        big: `${score.toLocaleString("en-US")} pts`, bigLabel: `${right} of ${answered} right · best streak ${bestStreak}`,
        newBest: newBest && prev != null, perfect: !stopped && answered >= 10 && !misses.length,
        bestText: stopped ? "Stopped games don't count for your best" : (prev != null ? `Best: ${Math.max(prev, score).toLocaleString("en-US")} pts` : "First time — that's your best"),
        xp, chips: [deckShort(deck)], misses, ids, onAgain: play,
      }));
    }
    nextQ();
    setTimeout(() => qEl.focus({ preventScroll: true }), 60);
  }

  setup();
  return clean;
}
export default { title, render };
