// js/pages/play.js — Play hub (#/play) and the helpers shared by the four solo games (PLAN §4.5). Owner: F3.
// Game pages (game-match / game-timeline / game-sort / game-blitz) import the helpers below.
//   playable(item)            scored games use only these (no noScore/displayOnly, no answerless, no conf "unclear")
//   POOL                      ITEMS.filter(playable)
//   ensureCss()               injects css/games.css once (until index.html links it — see NOTES-F3)
//   prefs(game[, patch])      last deck / mode per game (store.data("f3.prefs"))
//   onKeys(fn) → off          document keydown, skipped while a modal is open or focus is in a text field
//   deckSeg(opts) → Element   deck picker (segmented buttons)
//   weightedOrder(items, rng) tier- and status-weighted order without replacement
//   recordResults(map, opts)  store.record(id, { ok, grade, type, source:"game" }) once per item
//   finishXp(game, newBest)   +15 XP for a finished game (+10 for a new best); marks today as a study day
//   showResults(root, opts)   results card: score, best, XP, misses with answers, Play again / Practice these in Learn
import { ITEMS, DECKS } from "../../data/index.js?v=2.0.0-dev.2";
import { isScorable } from "../engine/scorable.js?v=2.0.0-dev.2";
import { VERSION } from "../config.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { esc, icon, announce, h, fmtClock, plural } from "../ui/components.js?v=2.0.0-dev.2";

export const title = "Play";

/* ---------------------------------------------------------------- data */
export const playable = it => isScorable(it) && it.conf !== "unclear";   // shared scoring rule (FX) + no unclear answers in scored games
export const POOL = ITEMS.filter(playable);
export const DECK_IDS = DECKS.map(d => d.id);
export const deckShort = id => id === "all" ? "All decks" : `Deck ${String(id).replace(/^D/, "")}`;
export const deckFull = id => { const d = DECKS.find(x => x.id === id); return d ? `Deck ${d.n} · ${d.name}` : "All decks"; };
export const norm = s => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[ʻ'’‘`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/* ---------------------------------------------------------------- css */
let cssP = null;
export function ensureCss() {
  if (document.querySelector('link[href*="css/games.css"]')) return Promise.resolve();
  if (cssP) return cssP;
  cssP = new Promise(res => {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = `css/games.css?v=${encodeURIComponent(VERSION || "")}`;
    l.onload = l.onerror = () => res();
    document.head.append(l);
    setTimeout(res, 1500);
  });
  return cssP;
}

/* ---------------------------------------------------------------- prefs, counters */
export function prefs(game, patch) {
  const all = store.data("f3.prefs") || {};
  if (patch === undefined) return all[game] || {};
  all[game] = { ...(all[game] || {}), ...patch };
  store.data("f3.prefs", all);
  return all[game];
}
export function played(game) { return ((store.data("f3.played") || {})[game]) || 0; }
function bumpPlayed(game) { const p = store.data("f3.played") || {}; p[game] = (p[game] || 0) + 1; store.data("f3.played", p); }

/* ---------------------------------------------------------------- keyboard */
export function onKeys(fn) {
  const k = e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
    if (document.querySelector(".modal-backdrop")) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    fn(e);
  };
  document.addEventListener("keydown", k);
  return () => document.removeEventListener("keydown", k);
}
export const reduceMotion = () => document.documentElement.classList.contains("reduce-motion") || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

/* ---------------------------------------------------------------- deck picker */
/** deckSeg({ value, label, avail: id → count|false, onChange }) */
export function deckSeg({ value, label = "Deck", avail = () => true, onChange }) {
  const wrap = h("div", { class: "g-field" });
  const lab = h("div", { class: "g-label", id: "g-deck-l" }, label);
  const seg = h("div", { class: "seg g-seg", role: "group", "aria-labelledby": "g-deck-l" });
  for (const id of ["all", ...DECK_IDS]) {
    const ok = id === "all" ? true : !!avail(id);
    const b = h("button", { type: "button", "aria-pressed": String(id === value), "data-deck": id, disabled: ok ? null : true, title: ok ? deckFull(id) : `${deckFull(id)} — not enough questions for this game` },
      id === "all" ? "All" : id.replace(/^D/, "D"));
    if (id !== "all") b.append(h("span", { class: "sr-only" }, " · " + deckFull(id).replace(/^Deck \d+ · /, "")));
    b.addEventListener("click", () => { for (const x of seg.children) x.setAttribute("aria-pressed", String(x === b)); onChange(id); });
    seg.append(b);
  }
  wrap.append(lab, seg);
  return wrap;
}
/** generic segmented choice: opts = [{ id, label, title? }] */
export function choiceSeg({ id: gid, label, value, opts, onChange }) {
  const wrap = h("div", { class: "g-field" });
  wrap.append(h("div", { class: "g-label", id: gid + "-l" }, label));
  const seg = h("div", { class: "seg g-seg", role: "group", "aria-labelledby": gid + "-l" });
  for (const o of opts) {
    const b = h("button", { type: "button", "aria-pressed": String(o.id === value), disabled: o.disabled ? true : null, title: o.title || null }, o.label);
    b.addEventListener("click", () => { for (const x of seg.children) x.setAttribute("aria-pressed", String(x === b)); onChange(o.id); });
    seg.append(b);
  }
  wrap.append(seg);
  return wrap;
}

/* ---------------------------------------------------------------- selection */
const STAGE_BOOST = [1.6, 1.4, 1.2, 1, .55, .45];
export function weightOf(it) { return (it.weight || 1) * STAGE_BOOST[store.stageOf(it.id) || 0]; }
/** weighted order without replacement (Efraimidis–Spirakis keys), deterministic for a given rng */
export function weightedOrder(items, rng, w = weightOf) {
  return items.map(it => ({ it, k: Math.pow(rng.next() || 1e-9, 1 / Math.max(.01, w(it))) })).sort((a, b) => b.k - a.k).map(x => x.it);
}

/* ---------------------------------------------------------------- recording */
/** results: Map(id → ok) — each item is recorded once */
export function recordResults(results, { grade = "recog", type = "match" } = {}) {
  let ok = 0, bad = 0;
  for (const [id, good] of results) {
    try { store.record(id, { ok: !!good, grade, type, source: "game" }); good ? ok++ : bad++; } catch (e) { console.error(e); }
  }
  return { ok, bad };
}
export function finishXp(game, newBest) {
  const n = 15 + (newBest ? 10 : 0);
  store.addXp(n, "game:" + game);
  bumpPlayed(game);
  return n;
}

/* ---------------------------------------------------------------- results card */
export function confetti(host) {
  if (reduceMotion() || !host) return;
  const box = h("div", { class: "g-confetti", "aria-hidden": "true" });
  const colors = ["var(--accent)", "var(--ok)", "var(--gold)", "var(--info)"];
  for (let i = 0; i < 28; i++) {
    const s = h("i");
    s.style.left = (4 + Math.random() * 92) + "%";
    s.style.background = colors[i % colors.length];
    s.style.animationDelay = (Math.random() * 180) + "ms";
    s.style.setProperty("--dx", (Math.random() * 80 - 40) + "px");
    s.style.setProperty("--rot", (Math.random() * 540 - 270) + "deg");
    box.append(s);
  }
  host.append(box);
  setTimeout(() => box.remove(), 1700);
}

/**
 * showResults(root, { game, heading, big, bigLabel, newBest, bestText, xp, lines, misses:[{ id, q, a, yours }], ids, onAgain })
 * Returns a cleanup function (removes its key listener).
 */
export function showResults(root, o) {
  const misses = o.misses || [];
  const missIds = [...new Set(misses.map(m => m.id).filter(Boolean))];
  const practiceIds = (missIds.length ? missIds : [...new Set(o.ids || [])]).slice(0, 30);
  root.innerHTML = "";
  const card = h("section", { class: "card g-result", "aria-labelledby": "g-res-h" });
  card.innerHTML = `
    <div class="eyebrow">${esc(o.eyebrow || "Round complete")}</div>
    <h2 id="g-res-h" tabindex="-1">${esc(o.heading)}</h2>
    <div class="g-big tnum">${esc(o.big)}</div>
    <div class="g-big-l">${esc(o.bigLabel || "")}</div>
    <div class="row g-res-chips">
      ${o.newBest ? `<span class="badge g-best-new">${icon("trophy", { size: "sm" })}New best</span>` : (o.bestText ? `<span class="badge badge-t3">${icon("trophy", { size: "sm" })}${esc(o.bestText)}</span>` : "")}
      ${o.xp ? `<span class="badge badge-almost">${icon("zap", { size: "sm" })}+${o.xp} XP</span>` : ""}
      ${(o.chips || []).map(c => `<span class="badge badge-t3">${esc(c)}</span>`).join("")}
    </div>
    ${(o.lines || []).map(l => `<p class="muted small mb0">${esc(l)}</p>`).join("")}`;
  const row = h("div", { class: "row g-res-actions" });
  const again = h("button", { class: "btn btn-primary btn-lg", type: "button" }, "Play again ", h("kbd", {}, "Enter"));
  again.addEventListener("click", () => { off(); o.onAgain(); });
  const learn = h("a", { class: "btn btn-secondary btn-lg", href: practiceIds.length ? `#/learn?ids=${practiceIds.map(encodeURIComponent).join(",")}` : "#/learn" },
    "Practice these in Learn");
  const back = h("a", { class: "btn btn-ghost btn-lg", href: "#/play" }, "All games");
  row.append(again, learn, back);
  card.append(row);
  card.append(h("p", { class: "faint small mt3 mb0" }, missIds.length ? "Practice opens a Learn round with the ones you missed." : "Practice opens a Learn round with these questions — typing them is what moves them to Mastered."));
  root.append(card);

  const list = h("section", { class: "card g-misses mt4", "aria-labelledby": "g-miss-h" });
  if (misses.length) {
    list.innerHTML = `<h3 id="g-miss-h">${esc(plural(misses.length, "miss", "misses"))} — the answers</h3>
      <ol class="g-miss-list">${misses.map(m => `<li>
        <div class="g-miss-q">${esc(m.q)}</div>
        <div class="g-miss-a">${icon("check-circle", { size: "sm" })}<span><span class="sr-only">Answer: </span>${esc(m.a)}</span></div>
        ${m.yours ? `<div class="g-miss-y">${icon("x-circle", { size: "sm" })}<span>You picked: ${esc(m.yours)}</span></div>` : ""}
        ${m.id ? `<a class="small" href="#/item/${encodeURIComponent(m.id)}">Open the question</a>` : ""}
      </li>`).join("")}</ol>`;
  } else {
    list.innerHTML = `<h3 id="g-miss-h">No misses</h3><p class="muted mb0">Clean round. Games get an item to Almost — type these in Learn to master them.</p>`;
  }
  root.append(list);
  if (o.newBest || o.perfect) confetti(card);
  announce(`${o.heading}. ${o.big} ${o.bigLabel || ""}. ${o.newBest ? "New best." : ""} ${misses.length ? plural(misses.length, "miss", "misses") : "No misses"}.`);
  setTimeout(() => { const hh = card.querySelector("h2"); hh && hh.focus({ preventScroll: false }); }, 30);
  const off = onKeys(e => {
    if (e.key !== "Enter") return;
    const t = e.target; if (t && t !== document.body && /^(A|BUTTON)$/.test(t.tagName) && t !== again) return;
    if (!document.body.contains(again)) return off();
    e.preventDefault(); again.click();
  });
  return off;
}

/* ---------------------------------------------------------------- shared chrome */
export function gameHead(gtitle, sub) {
  return `<a class="back-link g-back" href="#/play">${icon("chevron-left", { size: "sm" })}All games</a>
    <div class="page-head g-page-head"><div><h1>${esc(gtitle)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</div></div>`;
}
export function stat(label, value, cls = "") {
  return `<div class="g-stat ${cls}"><span class="g-stat-l">${esc(label)}</span><span class="g-stat-v tnum">${value}</span></div>`;
}
export const fmtTenths = ms => { const t = Math.max(0, Math.round(ms / 100)); return fmtClock(Math.floor(t / 10)) + "." + (t % 10); };

/* ---------------------------------------------------------------- hub */
const GAMES = [
  { id: "match", name: "Match-Up", icon: "grid", text: "Six clues, six answers. Pair them fast — every miss adds 2 seconds.", best: () => { const b = store.best("match:all"); return b != null ? `Best (all decks): ${fmtTenths(b * 100)}` : null; } },
  { id: "timeline", name: "Timeline", icon: "timeline", text: "Five boards of five events. Put each board in order; score the right neighbors.", best: () => { const b = store.best("timeline:all"); return b != null ? `Best (all decks): ${b} / 20` : null; } },
  { id: "sort", name: "Sort It", icon: "layers", text: "Which group? Push or pull? Which of Chan's hostilities? Deal each card into its bucket.", best: () => { const b = store.best("sort:group"); return b != null ? `Best (Which group?): ${b.toLocaleString("en-US")} pts` : null; } },
  { id: "blitz", name: "Blitz", icon: "zap", text: "60 seconds of True/False and multiple choice. Streaks multiply your points.", best: () => { const b = store.best("blitz:all"); return b != null ? `Best (all decks): ${b.toLocaleString("en-US")} pts` : null; } },
];

export async function render(el, ctx) {
  await ensureCss();
  const p = ctx && ctx.params && ctx.params[0];
  const unknown = p && !GAMES.some(g => g.id === p);
  el.innerHTML = `
    <div class="page-head"><div><h1>Play</h1>
      <p>Quick games on the same questions you learn. Every answer counts toward your progress.</p></div></div>
    ${unknown ? `<div class="notice notice-info mb4">${icon("info")}<div>There's no game called “${esc(p)}”. Pick one below.</div></div>` : ""}
    <p class="g-note">${icon("pen", { size: "sm" })}<span>Games get an item to Almost. Typing it from memory finishes the job — the exam is fill-in.</span></p>
    <div class="g-hub">
      ${GAMES.map(g => { const b = g.best(); const n = played(g.id); return `
        <a class="card card-link g-tile" href="#/play/${g.id}">
          <span class="g-tile-ic" aria-hidden="true">${icon(g.icon, { size: "lg" })}</span>
          <span class="g-tile-body"><span class="g-tile-name">${esc(g.name)}</span>
            <span class="g-tile-text">${esc(g.text)}</span>
            <span class="g-tile-meta">${b ? icon("trophy", { size: "sm" }) : ""}<span>${b ? esc(b) : "No best yet"}${n ? ` · played ${esc(plural(n, "time"))}` : ""}</span></span></span>
          <span class="g-tile-go" aria-hidden="true">${icon("chevron-right")}</span>
        </a>`; }).join("")}
    </div>
    <h2 class="g-h2">Play with friends</h2>
    <a class="card card-link g-tile g-tile-friends" href="#/room">
      <span class="g-tile-ic" aria-hidden="true">${icon("users", { size: "lg" })}</span>
      <span class="g-tile-body"><span class="g-tile-name">Quiz Race</span>
        <span class="g-tile-text">Same questions, same time, 2-8 players. Create a room and share the 5-letter code, or join a friend's.</span>
        <span class="g-tile-meta">Needs a username</span></span>
      <span class="g-tile-go" aria-hidden="true">${icon("chevron-right")}</span>
    </a>`;
}
export default { title, render };
