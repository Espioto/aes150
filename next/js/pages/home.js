// #/home — PLAN §2.2. Owner: F1.
import { EXAM_LABEL, FLAGS, SUPABASE_URL } from "../config.js?v=2.0.0-dev.3";
import { ITEMS, DECKS, USING_SAMPLE } from "../../data/index.js?v=2.0.0-dev.3";
import * as store from "../store.js?v=2.0.0-dev.3";
import { esc, icon, ring, progressBar, countdown, deckVar, plural } from "../ui/components.js?v=2.0.0-dev.3";
import { openOnboarding, loadAccount } from "../ui/modals.js?v=2.0.0-dev.3";
import { account } from "../ui/shell.js?v=2.0.0-dev.3";

export const title = "Home";

export async function render(el) {
  const s = store.stats();
  const flagged = ITEMS.filter(i => i.conf && i.conf !== "ok").length;
  const today = store.today(), streak = store.streak();
  let essays = [], news = [];
  try { essays = (await import("../../data/essays.js?v=2.0.0-dev.3")).default || []; } catch {}
  try { const m = await import("../../data/changelog.js?v=2.0.0-dev.3"); news = m.default || m.CHANGELOG || []; } catch {}
  const pinned = essays.filter(e => e.likelihood === "announced");

  const c = countdown();
  const cdHtml = () => { const c = countdown(); return c.past ? `<div><b>Today</b><span>Good luck</span></div>`
    : `<div><b>${c.d}</b><span>days</span></div><div><b>${c.h}</b><span>hours</span></div><div><b>${c.m}</b><span>minutes</span></div>`; };
  const startLabel = s.seen ? "Continue learning" : "Start learning";
  const nextLine = s.due ? `${plural(s.due, "question")} due for review · ${s.fresh} new`
    : s.fresh ? `${s.fresh} new questions to learn` : "You're caught up — refresh rounds keep it fresh";

  el.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">AES 150 · Second midterm</div><h1>Midterm 2 Lab</h1>
    <p>${esc(EXAM_LABEL)}. Everything here comes from the 8 slide decks and 19 past exams.</p></div></div>
  ${USING_SAMPLE ? `<div class="notice notice-info mb4">${icon("info")}<div>Preview: the question bank is still being written — you're seeing ${ITEMS.length} sample questions.</div></div>` : ""}
  ${pinned.map(e => `<a class="card card-link card-accent mb4" href="#/essay/${esc(e.id)}"><div class="eyebrow">Announced essay</div><b>${esc(e.title)}</b><div class="muted small mt2">Open the outline and practice it</div></a>`).join("")}
  <div class="hero">
    <section class="card card-accent hero-main" aria-labelledby="cd-h">
      <div><h2 id="cd-h" class="eyebrow">Time to the midterm</h2><div class="cd-big" id="cdBig" role="timer" aria-live="off">${cdHtml()}</div></div>
      <div><div class="row"><a class="btn btn-primary btn-lg" href="#/learn">${icon("start", { size: "sm" })}${startLabel}</a>
        <a class="btn btn-secondary btn-lg" href="#/top">Most-asked questions</a></div>
        <p class="muted small mt3 mb0">${esc(nextLine)}</p></div>
    </section>
    <section class="card ready-card" aria-labelledby="rd-h">
      ${ring(s.ready, s.ready + "%", "ready", { label: `Exam readiness ${s.ready} percent` })}
      <div class="stat-list"><h2 id="rd-h" class="card-title">Exam readiness</h2>
        <div><b>${s.mastered}</b> of ${s.total} mastered</div>
        <div><b>${s.almost}</b> almost · <b>${s.learning + s.struggling}</b> learning</div>
        <div>${icon("flame", { size: "sm" })} <b>${streak}</b> day streak · <b>${store.xp()}</b> XP</div>
        ${today.a ? `<div class="faint">${plural(today.a, "answer")} today</div>` : ""}
      </div>
    </section>
  </div>

  <div class="section-title"><h2>Quick links</h2></div>
  <div class="quick-links">
    <a class="card card-link" href="#/top">${icon("star")}<div><b>Most-asked</b><span>${s.top.mastered} of ${s.top.total} mastered</span></div></a>
    <a class="card card-link" href="#/unclear">${icon("help")}<div><b>Answers we're not sure about (${flagged})</b><span>Flagged, with notes</span></div></a>
    <a class="card card-link" href="#/cheat">${icon("file")}<div><b>Cheat sheet</b><span>Half sheet, print or PDF</span></div></a>
    <a class="card card-link" href="#/mock">${icon("mock")}<div><b>Mock exam</b><span>Fall 2024 format, timed</span></div></a>
    <a class="card card-link" href="#/essay">${icon("pen")}<div><b>Essay prep</b><span>Likely prompts + outlines</span></div></a>
    <a class="card card-link" href="#/grid">${icon("grid")}<div><b>Group Grid</b><span>Push, pull, jobs, exclusion</span></div></a>
  </div>

  <div class="section-title"><h2>Decks</h2><a href="#/browse">Browse all</a></div>
  <div class="list">${DECKS.map(d => {
    const b = s.byDeck[d.id] || { mastered: 0, total: 0, ready: 0 };
    return `<a class="deck-row" href="#/browse/${d.id}" style="--deck:${deckVar(d.id)}">
      <span class="nm">Deck ${d.n} · ${esc(d.name)}</span>
      <span class="ct">${b.total ? `${b.mastered}/${b.total} mastered · ${b.ready}% ready` : "No questions yet"}</span>
      ${progressBar(b.ready, { label: `Deck ${d.n} readiness`, cls: "thin" })}</a>`;
  }).join("")}</div>

  <div class="grid g2 mt5">
    <section class="card" id="friendsCard" aria-labelledby="fr-h"><h2 id="fr-h" class="card-title">Friends</h2><div id="friendsBody" class="muted small">…</div></section>
    <section class="card" aria-labelledby="nw-h"><h2 id="nw-h" class="card-title">What's new</h2>${newsHtml(news)}</section>
  </div>`;

  const t = setInterval(() => { const b = el.querySelector("#cdBig"); if (b) b.innerHTML = cdHtml(); }, 30e3);
  friends(el.querySelector("#friendsBody"));
  return () => clearInterval(t);
}

function newsHtml(news) {
  if (!Array.isArray(news) || !news.length) return `<p class="muted small mb0">Version 2 for the second midterm: new question bank for decks 7-14, mixed exercises, flags on unclear answers, Feedback and “Disagree?”.</p>`;
  return `<ul class="news" style="padding-left:1.1em">${news.slice(0, 5).map(n => {
    if (typeof n === "string") return `<li>${esc(n)}</li>`;
    const d = n.date || n.d || "", t = n.text || n.t || n.msg || "";
    return `<li>${d ? `<b>${esc(d)}</b> · ` : ""}${esc(t)}</li>`;
  }).join("")}</ul>`;
}

async function friends(box) {
  if (!box) return;
  const prompt = () => {
    box.innerHTML = `<p class="mb3">Pick a username to add friends, see the leaderboard and play together. Studying doesn't need one.</p><button class="btn btn-secondary btn-sm" type="button" id="pickName">Pick a username</button>`;
    box.querySelector("#pickName").onclick = () => openOnboarding();
  };
  if (!FLAGS.social || !SUPABASE_URL) { prompt(); return; }
  const acc = await loadAccount();
  let me = account();
  if (!me && acc && acc.me) { try { me = await acc.me(); } catch {} }
  if (!me || !me.username) { prompt(); return; }
  try {
    const social = await import("../net/social.js?v=2.0.0-dev.3");
    const res = await social.leaderboard({ scope: "friends", metric: "mastered" });
    const rows = (res && (res.rows || res)) || [];
    if (!rows.length) { box.innerHTML = `<p class="mb3">No friends yet.</p><a class="btn btn-secondary btn-sm" href="#/friends">Add friends</a>`; return; }
    box.innerHTML = `<div class="list">${rows.slice(0, 5).map((r, i) => `<a class="list-row" href="#/u/${encodeURIComponent(r.username)}"><span class="count-pill">${i + 1}</span><span class="grow">${esc(r.username)}</span><span class="muted tnum">${r.mastered ?? 0} mastered</span></a>`).join("")}</div><a class="btn btn-ghost btn-sm mt3" href="#/ranks">Leaderboard</a>`;
  } catch {
    box.innerHTML = `<p class="mb0">Can't reach the server right now. Studying works offline.</p>`;
  }
}
