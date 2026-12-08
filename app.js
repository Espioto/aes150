/* AES 150 Midterm Lab — adaptive study app (no backend; progress lives in localStorage) */
(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const strip = h => String(h).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const now = () => Date.now();
const MIN = 60e3, HR = 60 * MIN, DAY = 24 * HR;
const app = $("#app");
const EXAM = new Date("2026-11-13T10:30:00-08:00"), EXAM_LABEL = "Fri, Nov 13 · 10:30 AM PST";   // same instant in every time zone
function cdParts() {
  const ms = EXAM - now(); if (ms <= 0) return null;
  const sec = Math.floor(ms / 1000);
  return { d: Math.floor(sec / 86400), h: Math.floor(sec % 86400 / 3600), m: Math.floor(sec % 3600 / 60), s: sec % 60 };
}
function cdBig() {
  const p = cdParts(), pad = n => String(n).padStart(2, "0");
  if (!p) return now() - EXAM < 3 * HR ? `<div class="cd"><div class="cd-l">Midterm is happening now</div><div class="cd-go">Good luck! 🍀</div></div>` : "";
  return `<div class="cd"><div class="cd-l">⏳ Midterm · ${EXAM_LABEL}</div><div class="cd-n">${[[p.d, "days"], [pad(p.h), "hrs"], [pad(p.m), "min"], [pad(p.s), "sec"]].map(x => `<span><b>${x[0]}</b><i>${x[1]}</i></span>`).join("")}</div></div>`;
}
function cdSmall() {
  const p = cdParts(); if (!p) return now() - EXAM < 3 * HR ? "⏳ Midterm is now — good luck!" : "";
  return `⏳ <b>${p.d ? p.d + "d " : ""}${p.h}h ${String(p.m).padStart(2, "0")}m</b> to the midterm`;
}
setInterval(() => { const a = $("#cdBig"); if (a) a.innerHTML = cdBig(); const b = $("#cdSmall"); if (b) b.innerHTML = cdSmall(); }, 1000);

/* ---------------- items ---------------- */
const BY = Object.fromEntries(ITEMS.map(i => [i.id, i]));
const kindOf = i => i.kind || "fill";
const isQuiz = i => kindOf(i) === "fill";
const isShort = i => kindOf(i) === "short";
const isCard = i => kindOf(i) === "flash";
const learnable = i => isQuiz(i) || isCard(i);
const examCount = i => new Set((i.src || []).filter(z => z !== "SL").map(z => z.split(" ")[0])).size;   // how many past midterms asked it
const { norm, close, shortAns, judge, spelledRight, scanText } = SPELLING;   // spell.js
const check = (item, input) => judge(item, input).ok;

/* ---------------- storage ---------------- */
const KEY = "aes150.lab.v1";
let DB = load();
// Progress hand-off from the old espioto.io/aes150 address (localStorage is per-domain).
(() => {
  const h = location.hash; if (!h.startsWith("#import=")) return;
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(h.slice(8))))));
    const n = x => (x && x.log ? x.log.length : 0) + Object.keys((x && x.s) || {}).length;
    if (d && d.s && n(d) > n(DB)) { DB = d; if (!DB.set.v7) { DB.set.slidesOnly = true; DB.set.v7 = 1; } save(); }
  } catch (e) {}
  history.replaceState(null, "", location.pathname + "#/home");
})();
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.s) { if (!d.set.v7) { d.set.slidesOnly = true; d.set.v7 = 1; localStorage.setItem(KEY, JSON.stringify(d)); } return d; } } catch (e) {}
  return { s: {}, star: {}, days: {}, log: [], set: { topics: Object.keys(TOPICS), slidesOnly: true, v7: 1 }, best: {} };   // slides-only by default: no Civil War / expansion
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
const INT = [0, 4 * MIN, 30 * MIN, 12 * HR, 2 * DAY, 5 * DAY];
function st(id) { return DB.s[id] || (DB.s[id] = { c: 0, w: 0, s: 0, b: 0, due: 0, last: 0 }); }
function record(id, ok, o = {}) {              // o.typed: answered by typing · o.slip: right answer, wrong spelling
  const x = st(id); x.last = now();
  if (o.slip) { x.sp = (x.sp || 0) + 1; x.so = 1; }
  if (ok && o.slip) { x.c++; x.due = now() + INT[1]; }                 // knows it, can't spell it yet: no mastery step, comes back soon
  else if (ok) { x.c++; x.s++; x.b = Math.min(5, x.b + 1); x.due = now() + INT[x.b]; if (o.typed) delete x.so; }
  else { x.w++; x.s = 0; x.b = 0; x.lw = now(); x.due = now() + INT[0]; }
  const d = new Date().toISOString().slice(0, 10);
  DB.days[d] = (DB.days[d] || 0) + 1;
  DB.log.push([id, ok ? 1 : 0, now()]); if (DB.log.length > 3000) DB.log = DB.log.slice(-2000);
  save(); paintNav();
}
function undoWrongToRight(id) { // "I was right" override
  const x = st(id); x.w = Math.max(0, x.w - 1); x.c++; x.s = 1; x.b = Math.max(1, x.b + 1); x.due = now() + INT[x.b];
  const L = DB.log; for (let i = L.length - 1; i >= 0; i--) if (L[i][0] === id) { L[i][1] = 1; break; }
  save(); paintNav();
}
function status(id) {
  const x = DB.s[id]; if (!x || (!x.c && !x.w)) return "new";
  if (x.b >= 4) return "mastered";
  if (x.w > x.c && x.b < 2) return "struggling";
  if (x.b >= 2) return "familiar";
  return x.w ? "struggling" : "learning";
}
const SC = { new: "#4b4d78", learning: "#818cf8", struggling: "#fb7185", familiar: "#22d3ee", mastered: "#34d399" };
function weight(id) {
  const x = DB.s[id]; if (!x) { const it = BY[id], n = examCount(it); return (it.focus ? 3.6 : 0) + (n ? 2.6 + n * .5 : 1.4); } // new: essay material + past-exam questions first
  let w = (6 - x.b) * (1 + x.w * 1.4) / (1 + x.c * 0.35);
  if (x.due <= now()) w += 2; if (x.lw && now() - x.lw < 2 * HR) w += 1.5; if (x.so) w += 2.5;
  return Math.max(0.15, w);
}
function weightedPick(arr, n) {
  const pool = arr.map(i => ({ i, k: Math.pow(Math.random(), 1 / weight(i.id)) })); // weighted reservoir
  return pool.sort((a, b) => b.k - a.k).slice(0, n).map(o => o.i);
}
const inScope = i => !(DB.set.slidesOnly && i.t === "X");
const X_YEARS = new Set([1820, 1835, 1848, 1854, 1857, 1859, 1860, 1863, 1865, 1870, 1890]);   // timeline entries outside the slides
const timeline = () => DB.set.slidesOnly ? TIMELINE.filter(e => !X_YEARS.has(e[0])) : TIMELINE;
function pool(filter = () => true) {
  const T = DB.set.topics;
  return ITEMS.filter(i => T.includes(i.t) && !(DB.set.slidesOnly && i.t === "X") && filter(i));
}
const mistakes = () => ITEMS.filter(i => { const x = DB.s[i.id]; return x && inScope(i) && ((x.w > 0 && status(i.id) !== "mastered") || x.so); }).sort((a, b) => weight(b.id) - weight(a.id));

/* ---------------- MC generation ---------------- */
function mcChoices(item) {
  if (item.ch) {
    const exact = [shortAns(item), ...(item.acc || [])].map(norm);
    let right = item.ch.findIndex(c => exact.includes(norm(c)));
    if (right < 0) right = item.ch.findIndex(c => (item.acc || [shortAns(item)]).some(a => close(c, a)));
    return { opts: item.ch, right };
  }
  const right = shortAns(item);
  const same = ITEMS.filter(o => o.id !== item.id && isQuiz(o) && o.cat === item.cat && norm(shortAns(o)) !== norm(right) && !check(item, shortAns(o)));
  const sameT = shuffle(same.filter(o => o.t === item.t)), other = shuffle(same.filter(o => o.t !== item.t));
  const seen = new Set([norm(right)]), ds = [];
  for (const o of [...sameT, ...other]) { const s = shortAns(o); if (!seen.has(norm(s))) { seen.add(norm(s)); ds.push(s); } if (ds.length === 3) break; }
  if (ds.length < 3) return null;
  const opts = shuffle([right, ...ds]);
  return { opts, right: opts.indexOf(right) };
}

/* ---------------- UI helpers ---------------- */
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 1800); }
const topicChip = t => `<span class="chip t" style="--c:${TOPICS[t].color}">${TOPICS[t].icon} ${esc(TOPICS[t].name)}</span>`;
const srcChips = i => {
  const L = i.src || [], n = examCount(i);
  if (L.length > 3) return `<span class="chip" style="color:var(--pink);border-color:rgba(244,114,182,.4)" title="${esc(L.join(" · "))}">🔥 on ${n} of 8 past exams</span>`;
  return L.map(s => `<span class="chip src">${esc(s === "SL" ? "slides" : s)}</span>`).join("");
};
const confChip = i => i.c === "m" ? `<span class="chip warn" title="Best answer from slides/history — double-check against your notes">⚠ verify</span>` : "";
function confetti() {
  const cv = $("#confetti"), cx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
  const cols = ["#22d3ee", "#f472b6", "#a78bfa", "#34d399", "#fbbf24"];
  const P = Array.from({ length: 140 }, () => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - .5) * 14, vy: Math.random() * -12 - 2, r: Math.random() * 6 + 3, c: cols[Math.random() * 5 | 0], a: Math.random() * 6 }));
  let f = 0; (function step() { cx.clearRect(0, 0, cv.width, cv.height); P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .35; p.vx *= .99; p.a += .2; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * .6); cx.restore(); }); if (++f < 140) requestAnimationFrame(step); else cx.clearRect(0, 0, cv.width, cv.height); })();
}
let keyHandler = null;
document.addEventListener("keydown", e => { if (keyHandler) keyHandler(e); });
function setKeys(fn) { keyHandler = fn; }
const typingTarget = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);

/* ---------------- nav ---------------- */
const NAV = [
  ["home", "🏠", "Dashboard"], ["learn", "🎯", "Learn"], ["flash", "🃏", "Flashcards"], ["test", "📝", "Practice Test"], ["mock", "⏱️", "Mock Midterm"],
  ["sep"], ["why", "⛓️", "Slavery Essay"], ["essays", "✍️", "Essay Prep"], ["match", "🧩", "Match"], ["timeline", "🕰️", "Timeline"], ["mistakes", "🔁", "Mistakes"],
  ["sep"], ["browse", "🔎", "Study Guide"], ["cheat", "📄", "Cheat Sheet"], ["settings", "⚙️", "Settings"]
];
const TABS = ["home", "learn", "flash", "test", "more"];
function paintNav() {
  const r = route().name, mc = mistakes().length;
  $("#nav").innerHTML = NAV.map(n => n[0] === "sep" ? `<div class="nav-sep"></div>` :
    `<a class="nav-a ${r === n[0] ? "on" : ""}" href="#/${n[0]}"><span class="ic">${n[1]}</span>${n[2]}${n[0] === "mistakes" && mc ? `<span class="badge">${mc}</span>` : ""}</a>`).join("");
  const m = masteryPct();
  $("#sideFoot").innerHTML = `<div class="ring-mini"><div class="bar" style="flex:1"><i style="width:${m}%"></i></div><b>${m}%</b></div><div style="margin-top:6px">mastered · progress saves in this browser</div><div id="cdSmall" class="cd-s">${cdSmall()}</div>`;
  const more = ["why", "essays", "match", "timeline", "mistakes", "browse", "cheat", "settings", "mock"].includes(r);
  $("#tabbar").innerHTML = [["home", "🏠", "Home"], ["learn", "🎯", "Learn"], ["flash", "🃏", "Cards"], ["test", "📝", "Test"], ["more", "☰", "More"]]
    .map(t => `<a href="#/${t[0]}" class="${r === t[0] || (t[0] === "more" && (more || r === "more")) ? "on" : ""}"><span class="ic">${t[1]}</span>${t[2]}</a>`).join("");
}
function masteryPct(items = ITEMS.filter(i => !isShort(i) && inScope(i))) {
  if (!items.length) return 0; return Math.round(100 * items.filter(i => status(i.id) === "mastered").length / items.length);
}

/* ---------------- router ---------------- */
function route() { const h = location.hash.replace(/^#\/?/, "") || "home"; const [name, ...rest] = h.split("/"); return { name, arg: rest.join("/") }; }
const PAGES = {};
function go() {
  setKeys(null); clearInterval(window.__tick);
  const r = route(); (PAGES[r.name] || PAGES.home)(r.arg);
  paintNav(); window.scrollTo(0, 0); app.focus({ preventScroll: true });
}
addEventListener("hashchange", go);
// A quiz/results screen runs "inside" its page without changing the URL, so a link back to that same page
// (Done, ✕, the sidebar item) fires no hashchange. Re-render in that case.
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (a && a.getAttribute("href") === (location.hash || "#/home")) { e.preventDefault(); go(); }
});

/* =============== Filter bar (shared) =============== */
function filterBar(onChange) {
  const wrap = document.createElement("div"); wrap.className = "row"; wrap.style.marginBottom = "18px";
  const paint = () => {
    wrap.innerHTML = Object.entries(TOPICS).filter(([k]) => k !== "X" || !DB.set.slidesOnly).map(([k, t]) => `<span class="toggle ${DB.set.topics.includes(k) ? "on" : ""}" data-t="${k}" style="--c:${t.color}">${t.icon} ${esc(t.name)}${k === "X" ? ' <span class="tiny dim">(past exams)</span>' : ""}</span>`).join("");
    $$(".toggle", wrap).forEach(el => el.onclick = () => {
      const k = el.dataset.t, T = DB.set.topics;
      if (T.includes(k)) { if (T.length > 1) T.splice(T.indexOf(k), 1); } else T.push(k);
      save(); paint(); onChange && onChange();
    });
  };
  paint(); return wrap;
}

/* =============== DASHBOARD =============== */
PAGES.home = () => {
  const all = ITEMS.filter(i => !isShort(i) && inScope(i));
  const counts = { new: 0, learning: 0, struggling: 0, familiar: 0, mastered: 0 };
  all.forEach(i => counts[status(i.id)]++);
  const m = masteryPct(all), today = DB.days[new Date().toISOString().slice(0, 10)] || 0;
  let streak = 0; for (let d = new Date(); ; d.setDate(d.getDate() - 1)) { const k = d.toISOString().slice(0, 10); if (DB.days[k]) streak++; else if (streak || k !== new Date().toISOString().slice(0, 10)) break; }
  const totalAns = DB.log.length, acc = totalAns ? Math.round(100 * DB.log.filter(l => l[1]).length / totalAns) : 0;
  const countdown = `<div id="cdBig">${cdBig()}</div>`;
  const weak = mistakes().slice(0, 7);
  const modes = [
    ["learn", "🎯", "Learn", "Adaptive rounds: multiple choice → type it. Misses come back until you nail them.", "#22d3ee"],
    ["flash", "🃏", "Flashcards", "Flip through every term, person & theory. Mark what you know.", "#a78bfa"],
    ["test", "📝", "Practice Test", "Custom quiz from real past-exam questions, weighted toward your weak spots.", "#f472b6"],
    ["mock", "⏱️", "Mock Midterm", "Timed, exam-format run: MC + fill-in + essays.", "#fbbf24"],
    ["essays", "✍️", "Essay Prep", "Every past essay prompt with model answers & a key-point checklist.", "#34d399"],
    ["match", "🧩", "Match", "Race the clock matching people & terms.", "#fb7185"],
    ["timeline", "🕰️", "Timeline", "459 AD → 1831 in order, plus an ordering game.", "#22d3ee"],
    ["cheat", "📄", "Cheat Sheet", "Printable half-sheet (the 2024 exam allowed one!).", "#a78bfa"]
  ];
  const essayBanner = `<a class="card essay-banner" href="#/why"><div class="mi">⛓️</div><div style="flex:1"><div class="eyebrow" style="color:var(--pink)">Your midterm essay</div><h3 style="margin:0">Why did slavery occur? Degler vs. Handlin vs. Takaki</h3><p class="small muted" style="margin:2px 0 0">Thesis, evidence, counterargument and a model essay for each POV — plus an evidence-sorting quiz.</p></div><span class="btn pri">Open →</span></a>`;
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">AES 150 · In/Justice For All</div><h1>Midterm Lab</h1><p>Built from 8 past midterms (2019–2024) + your 5 lecture decks. Questions that repeat across years come up first.</p></div><div class="sp"></div>${countdown}</div>
  <div class="card hero">
    <div class="ring" style="--p:${m}"><span><b>${m}%</b><small>mastered</small></span></div>
    <div>
      <h2 style="margin-bottom:6px">${totalAns ? (mistakes().length ? `You have <span style="color:var(--red)">${mistakes().length}</span> question${mistakes().length > 1 ? "s" : ""} to fix.` : "Clean slate — no open mistakes. 🔥") : "Start with a Learn round — it finds your gaps fast."}</h2>
      <div class="stack" style="margin:12px 0 8px">${Object.entries(counts).map(([k, v]) => `<i style="width:${100 * v / all.length}%;background:${SC[k]}" title="${k}: ${v}"></i>`).join("")}</div>
      <div class="legend">${Object.entries(counts).map(([k, v]) => `<span><i style="background:${SC[k]}"></i>${k} ${v}</span>`).join("")}</div>
      <div class="row" style="margin-top:16px">
        <a class="btn pri" href="#/learn">🎯 ${totalAns ? "Continue learning" : "Start learning"}</a>
        ${mistakes().length ? `<a class="btn" href="#/mistakes">🔁 Drill mistakes</a>` : ""}
        <a class="btn ghost" href="#/mock">⏱️ Mock midterm</a>
      </div>
    </div>
  </div>
  ${essayBanner}
  <div class="grid g4" style="margin-top:16px">
    <div class="card stat"><b>${totalAns}</b><span>answers logged</span></div>
    <div class="card stat"><b>${acc}%</b><span>overall accuracy</span></div>
    <div class="card stat"><b>${today}</b><span>answered today</span></div>
    <div class="card stat"><b>${streak}🔥</b><span>day streak</span></div>
  </div>
  <h2 style="margin:28px 0 12px">Study modes</h2>
  <div class="grid g4">${modes.map(x => `<a class="card mode" href="#/${x[0]}" style="--c:${x[4]}"><div class="mi">${x[1]}</div><h3>${x[2]}</h3><p>${x[3]}</p></a>`).join("")}</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Progress by unit</h3>${Object.entries(TOPICS).filter(([k]) => k !== "X" || !DB.set.slidesOnly).map(([k, t]) => {
      const its = ITEMS.filter(i => i.t === k && !isShort(i)), p = masteryPct(its), s = its.filter(i => status(i.id) !== "new").length;
      return `<div class="topic-row"><span style="font-size:1.2rem">${t.icon}</span><div><div class="row small" style="justify-content:space-between"><b>${esc(t.name)}</b><span class="dim tiny">${s}/${its.length} seen</span></div><div class="bar" style="margin-top:6px"><i style="width:${p}%;background:${t.color}"></i></div></div><b style="text-align:right">${p}%</b></div>`;
    }).join("")}<p class="tiny dim" style="margin:10px 0 0">${DB.set.slidesOnly ? "Slides-only mode is on: Civil War & westward-expansion questions from older exams are hidden. Settings → Scope brings them back." : "Showing older-exam questions on the Civil War & expansion (not on your midterm). Turn on slides-only mode in Settings to hide them."}</p></div>
    <div class="card"><h3>Weakest right now</h3>${weak.length ? `<ul class="weak">${weak.map(i => `<li><span class="dot" style="background:${SC[status(i.id)]}"></span><span style="flex:1">${esc(strip(i.q)).slice(0, 110)}</span>${DB.s[i.id].w ? `<span class="chip" style="color:var(--red)">✗${DB.s[i.id].w}</span>` : `<span class="chip warn">✎ spelling</span>`}</li>`).join("")}</ul><div class="row" style="margin-top:12px"><a class="btn sm" href="#/mistakes">Drill these →</a></div>` : `<div class="empty">Nothing yet. Questions you miss (or hit “I don't know” on) show up here and get repeated more often.</div>`}</div>
  </div>`;
};

/* =============== QUIZ ENGINE =============== */
/* opts: {queue:[{item, fmt:'mc'|'typed'|'short'}], mode:'test'|'learn', title, onDone(results), timer:secs} */
function runQuiz(opts) {
  let idx = 0, results = [], locked = false, retype = null;
  const q = opts.queue;
  const t0 = now();
  function header() {
    const done = opts.mode === "learn" ? opts.learnProgress() : idx;
    const total = opts.mode === "learn" ? opts.learnTotal() : q.length;
    return `<div class="qtop"><a class="btn sm ghost" href="#/${opts.back || "home"}">✕</a><div class="bar"><i style="width:${100 * done / total}%"></i></div><span class="small muted">${done}/${total}</span>${opts.timer ? `<span class="chip" id="qtimer">⏱</span>` : ""}</div>`;
  }
  function tickTimer() {
    if (!opts.timer) return; clearInterval(window.__tick);
    const upd = () => { const left = Math.max(0, opts.timer - Math.round((now() - t0) / 1000)); const el = $("#qtimer"); if (el) el.textContent = `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; if (!left) { clearInterval(window.__tick); toast("Time! Finishing exam…"); finish(); } };
    upd(); window.__tick = setInterval(upd, 1000);
  }
  function render() {
    if (idx >= q.length) return finish();
    locked = false; retype = null;
    const { item, fmt, stage } = q[idx];
    const it = item;
    let body = "";
    if (fmt === "mc") {
      const mc = q[idx].mc || (q[idx].mc = mcChoices(it));
      body = `<div class="choices">${mc.opts.map((o, k) => `<button class="choice" data-k="${k}"><span class="k">${k + 1}</span><span>${esc(o)}</span></button>`).join("")}</div>`;
    } else if (fmt === "typed") {
      const hint = it.parts ? `<div class="tiny dim" style="margin-top:6px">Needs ${it.need || it.parts.length} part${(it.need || it.parts.length) > 1 ? "s" : ""} — separate with commas.</div>` : "";
      body = `<div class="typed-row"><input type="text" id="ans" placeholder="Type your answer…" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn pri" id="sub">Check</button></div>${hint}`;
    } else if (fmt === "card") {
      body = `<div class="small muted" style="margin-bottom:10px">Say or jot the answer in your head, then reveal it and grade yourself honestly.</div><button class="btn pri" id="show">Show answer <kbd>Space</kbd></button>`;
    } else {
      body = `<textarea id="ans" spellcheck="true" placeholder="Outline your answer (bullets are fine) — then reveal the model answer and grade yourself."></textarea><div class="row" style="margin-top:10px"><button class="btn pri" id="reveal">Reveal model answer</button></div>`;
    }
    app.innerHTML = `<div class="qwrap">${header()}
      <div class="card qcard ${q[idx].again ? "again" : ""}">
        <div class="qmeta">${topicChip(it.t)}${srcChips(it)}${confChip(it)}${opts.mode === "learn" ? `<span class="stagepill">${fmt === "mc" ? "Step 1 · recognize" : fmt === "card" ? (stage ? "Step 2 · recall again" : "Step 1 · recall") : "Step 2 · recall"}</span>` : ""}${q[idx].again ? `<span class="chip" style="color:var(--pink)">↻ again</span>` : ""}</div>
        ${it.img ? `<img class="qimg" src="${it.img}" alt="">` : ""}
        <div class="qtext">${esc(it.q)}</div>
        ${body}
        <div class="qactions" id="acts">
          ${fmt !== "short" ? `<button class="btn idk" id="idk">🤷 I don't know <kbd>?</kbd></button>` : `<button class="btn idk" id="idk">🤷 I don't know</button>`}
          <span class="sp"></span><span class="tiny dim">${fmt === "mc" ? "<kbd>1</kbd>–<kbd>4</kbd> to answer" : fmt === "typed" ? "<kbd>Enter</kbd> to check" : ""}</span>
        </div>
        <div id="fb"></div>
      </div></div>`;
    tickTimer();
    if (fmt === "mc") $$(".choice").forEach(b => b.onclick = () => answerMC(+b.dataset.k));
    if (fmt === "typed") { const inp = $("#ans"); inp.focus(); $("#sub").onclick = () => answerTyped(inp.value); inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); answerTyped(inp.value); } }; }
    if (fmt === "short") $("#reveal").onclick = () => revealShort(false);
    if (fmt === "card") $("#show").onclick = () => showCard();
    $("#idk").onclick = () => fmt === "short" ? revealShort(true) : idk();
    setKeys(e => {
      if (locked) { if (retype || typingTarget(e)) return; if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") { e.preventDefault(); next(); } return; }
      if (typingTarget(e)) return;
      if (fmt === "mc" && /^[1-4]$/.test(e.key)) answerMC(+e.key - 1);
      if (fmt === "card" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); if ($("#show")) showCard(); }
      if (e.key === "?" || e.key === "/") { e.preventDefault(); fmt === "short" ? revealShort(true) : idk(); }
    });
  }
  function lock() { locked = true; $$(".choice").forEach(c => c.classList.add("locked")); const a = $("#acts"); if (a) a.innerHTML = `<span class="sp"></span><button class="btn pri" id="next">Next <kbd>Enter</kbd></button>`; $("#next").onclick = next; setTimeout(() => $("#next") && $("#next").focus(), 30); const inp = $("#ans"); if (inp) inp.disabled = true; const sb = $("#sub"); if (sb) sb.remove(); }
  function autoGo() {                                  // optional (Settings): move on by itself after a correct answer
    if (!DB.set.autoNext) return;
    const b = $("#next"); setTimeout(() => { if (b && b.isConnected && !b.disabled) next(); }, 1500);
  }
  function feedback(kind, it, extra = "") {
    const t = { ok: ["✓ Correct", "ok"], no: ["✗ Not quite", "no"], idk: ["🤷 Here's the answer — counted as a miss", "idk"] }[kind];
    $("#fb").innerHTML = `<div class="fb ${t[1]}"><h4>${t[0]}</h4>${kind !== "ok" || opts.mode !== "learn" ? `<div class="ans">${esc(it.a)}</div>` : ""}${it.why ? `<div class="why">💡 ${esc(it.why)}</div>` : ""}${extra}</div>`;
  }
  function push(ok, given, o = {}) {
    const e = q[idx]; results.push({ item: e.item, fmt: e.fmt, ok, given, fixes: o.fixes });
    record(e.item.id, ok, { typed: e.fmt === "typed", slip: !!o.slip });
    if (opts.onAnswer) opts.onAnswer(e, ok, q, idx, !!o.slip);
  }
  function answerMC(k) {
    if (locked) return; const e = q[idx], mc = e.mc, ok = k === mc.right;
    $$(".choice").forEach((c, j) => { if (j === mc.right) c.classList.add("right"); else if (j === k) c.classList.add("wrong"); else c.classList.add("fade"); });
    push(ok, mc.opts[k]); feedback(ok ? "ok" : "no", e.item); lock();
    if (ok) autoGo();
  }
  function answerTyped(v) {
    if (locked) return; if (!v.trim()) { $("#ans").classList.add("shake"); setTimeout(() => $("#ans") && $("#ans").classList.remove("shake"), 400); return; }
    const e = q[idx], j = judge(e.item, v), slip = j.ok && j.fixes.length > 0, strict = !!DB.set.strictSpell;
    const ok = j.ok && !(slip && strict);
    push(ok, v, { slip, fixes: j.fixes });
    if (slip) return spellingFix(e, v, j.fixes, strict);
    feedback(ok ? "ok" : "no", e.item, ok ? (opts.mode === "learn" ? `<div class="why">Answer: <b>${esc(e.item.a)}</b></div>` : "") : `<div class="row" style="margin-top:10px"><span class="small muted">You wrote: “${esc(v)}”</span><span class="sp"></span><button class="btn sm" id="ovr">I was right — count it</button></div>`);
    lock(); if (ok) autoGo();
    const o = $("#ovr"); if (o) o.onclick = () => { undoWrongToRight(e.item.id); const r = results[results.length - 1]; r.ok = true; if (opts.onOverride) opts.onOverride(e, q, idx); o.outerHTML = `<span class="chip" style="color:var(--green)">✓ counted as correct</span>`; };
  }
  function spellingFix(e, v, fixes, strict) {          // right answer, wrong spelling → show it and make them write it correctly
    $("#fb").innerHTML = `<div class="fb sp"><h4>✎ Right answer — fix the spelling${strict ? " (counted as a miss)" : ""}</h4>
      <div class="sprow"><span class="small muted">You wrote</span><span class="spbad">${esc(v)}</span></div>
      <div class="sprow"><span class="small muted">Correct spelling</span><span class="spgood">${fixes.map(esc).join(" · ")}</span></div>
      ${e.item.why ? `<div class="why">💡 ${esc(e.item.why)}</div>` : ""}
      <div class="typed-row" style="margin-top:12px"><input type="text" id="rt" placeholder="Type the correct spelling to continue…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn sm ghost" id="rtskip">Skip</button></div>
      <div class="tiny dim" style="margin-top:6px">Spelling is graded on the exam${strict ? "" : " — this will come back until you type it correctly"}.</div></div>`;
    lock(); retype = fixes;
    const nx = $("#next"), rt = $("#rt"); nx.disabled = true; nx.style.display = "none";
    const done = () => { retype = null; nx.disabled = false; nx.style.display = ""; rt.disabled = true; rt.classList.add("okin"); $("#rtskip").remove(); nx.focus(); };
    $("#fb").scrollIntoView({ block: "nearest", behavior: "smooth" });
    rt.oninput = () => { if (spelledRight(rt.value, fixes)) done(); };
    rt.onkeydown = ev => { ev.stopPropagation(); if (ev.key === "Enter" && !spelledRight(rt.value, fixes)) { rt.classList.add("shake"); setTimeout(() => rt.classList.remove("shake"), 400); } };
    $("#rtskip").onclick = done;
    setTimeout(() => rt.focus(), 60);
  }
  function showCard() {                                // concept card: reveal, then self-grade
    const e = q[idx], it = e.item; if (locked || !$("#show")) return;
    $("#show").remove(); $("#acts").innerHTML = "";
    $("#fb").innerHTML = `<div class="model"><div class="eyebrow">Answer</div>${esc(it.a)}${it.why ? `<div class="why" style="margin-top:8px">💡 ${esc(it.why)}</div>` : ""}</div>
      <div class="row" style="margin-top:14px"><span class="small muted">Did you know it?</span><span class="sp"></span><button class="btn danger" id="cno">✗ Didn't know <kbd>2</kbd></button><button class="btn pri" id="cyes">✓ Knew it <kbd>1</kbd></button></div>`;
    const grade = ok => { push(ok, ok ? "(knew it)" : "(didn't know)"); lock(); feedback(ok ? "ok" : "no", it); if (ok) autoGo(); };
    $("#cyes").onclick = () => grade(true); $("#cno").onclick = () => grade(false);
    setKeys(ev => {
      if (locked) { if (ev.key === "Enter" || ev.key === " " || ev.key === "ArrowRight") { ev.preventDefault(); next(); } return; }
      if (ev.key === "1" || ev.key.toLowerCase() === "k") grade(true); else if (ev.key === "2" || ev.key.toLowerCase() === "l") grade(false);
    });
  }
  function idk() {
    if (locked) return; const e = q[idx];
    if (e.fmt === "mc") $$(".choice").forEach((c, j) => c.classList.add(j === e.mc.right ? "right" : "fade"));
    if (e.fmt === "card" && $("#show")) $("#show").remove();
    push(false, "(I don't know)"); feedback("idk", e.item); lock();
  }
  function revealShort(dontKnow) {
    const e = q[idx], it = e.item, given = ($("#ans") || {}).value || "";
    $("#reveal") && $("#reveal").remove();
    $("#ans").disabled = true;
    $("#acts").innerHTML = "";
    const slips = dontKnow ? [] : scanText(given);
    const spBox = slips.length ? `<div class="fb sp" style="margin-top:0;margin-bottom:14px"><h4>✎ Spelling check — ${slips.length} to fix</h4>${slips.map(x => `<div class="sprow"><span class="spbad">${esc(x[0])}</span><span class="dim">→</span><span class="spgood">${esc(x[1])}</span></div>`).join("")}<div class="tiny dim" style="margin-top:6px">Checks course names and key terms. Spelling is graded on the exam.</div></div>`
      : (given.trim().length > 20 ? `<div class="tiny dim" style="margin-bottom:10px">✎ Spelling check: no misspelled course names or key terms found.</div>` : "");
    $("#fb").innerHTML = `${spBox}<div class="model"><div class="eyebrow">Model answer</div>${it.a}</div>
      ${dontKnow ? "" : `<div class="keys"><div class="small muted">Check off every key point your answer hit:</div>${it.keys.map((k, j) => `<label><input type="checkbox" data-j="${j}"> ${esc(k)}</label>`).join("")}</div>`}
      <div class="row" style="margin-top:14px">${dontKnow ? `<span class="chip warn">Marked as a miss — it'll come back.</span><span class="sp"></span><button class="btn pri" id="sgo">Continue</button>` :
      `<span class="small muted" id="kscore">0/${it.keys.length} key points</span><span class="sp"></span><button class="btn danger" id="miss">✗ Missed it</button><button class="btn pri" id="got">✓ Nailed it</button>`}</div>`;
    if (dontKnow) { push(false, "(I don't know)"); locked = true; $("#sgo").onclick = next; setKeys(ev => { if (ev.key === "Enter") next(); }); return; }
    const upd = () => { const n = $$(".keys input:checked").length; $("#kscore").textContent = `${n}/${it.keys.length} key points${n / it.keys.length >= .6 ? " — that's a strong answer" : ""}`; };
    $$(".keys input").forEach(c => c.onchange = upd);
    $("#got").onclick = () => { push(true, given); locked = true; next(); };
    $("#miss").onclick = () => { push(false, given); locked = true; next(); };
    setKeys(null);
  }
  function next() { idx++; if (opts.mode === "learn" && opts.refill) opts.refill(q, idx); render(); }
  function finish() { clearInterval(window.__tick); setKeys(null); opts.onDone(results, Math.round((now() - t0) / 1000)); }
  render();
}

function resultsView(results, secs, title, againFn, backTo) {
  const n = results.length, ok = results.filter(r => r.ok).length, pct = n ? Math.round(100 * ok / n) : 0;
  if (pct >= 80 && n >= 5) confetti();
  const missed = results.filter(r => !r.ok), slips = results.filter(r => r.fixes && r.fixes.length).length;
  app.innerHTML = `<div class="qwrap">
    <div class="card" style="text-align:center;padding:30px">
      <div class="eyebrow">${esc(title)} complete</div>
      <div class="score-big">${pct}%</div>
      <p class="muted">${ok} of ${n} correct${secs ? ` · ${Math.floor(secs / 60)}m ${secs % 60}s` : ""}${slips ? ` · <span style="color:var(--amber)">✎ ${slips} spelling slip${slips > 1 ? "s" : ""}</span>` : ""}</p>
      <div class="row" style="justify-content:center;margin-top:10px">
        ${missed.length ? `<button class="btn pink" id="retry">🔁 Retry the ${missed.length} I missed</button>` : ""}
        <button class="btn pri" id="again">Another round</button><a class="btn ghost" href="#/${backTo || "home"}">Done</a>
      </div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Review</h3>${results.map(r => `<div class="res-item"><span class="ic">${r.ok ? "✅" : "❌"}</span><div><div>${esc(strip(r.item.q))}</div>
      ${isShort(r.item) ? `<details><summary class="small" style="cursor:pointer;color:var(--cyan)">Model answer</summary><div class="model small">${r.item.a}</div></details>` : `<div class="small"><b style="color:var(--green)">${esc(r.item.a)}</b>${!r.ok && r.given ? ` <span class="dim">· you: ${esc(r.given)}</span>` : ""}${r.fixes && r.fixes.length ? `<div style="color:var(--amber)">✎ spelling: “${esc(r.given)}” → <b>${r.fixes.map(esc).join(" · ")}</b></div>` : ""}</div>`}</div></div>`).join("")}</div></div>`;
  $("#again").onclick = againFn;
  const rt = $("#retry"); if (rt) rt.onclick = () => runQuiz({ queue: shuffle(missed.map(r => ({ item: r.item, fmt: r.fmt === "short" ? "short" : "typed" }))), mode: "test", back: backTo, onDone: (r, s) => resultsView(r, s, "Retry", againFn, backTo) });
}

/* =============== LEARN (Quizlet-style adaptive rounds) =============== */
PAGES.learn = () => {
  const avail = pool(learnable);
  const unmastered = avail.filter(i => status(i.id) !== "mastered");
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Adaptive</div><h1>🎯 Learn</h1><p>Rounds of 7. Each question: pick it from choices first, then type it from memory (concept cards: recall it twice). Miss it and it comes back later in the round — and more often in future rounds.</p></div></div>`;
  app.append(filterBar(() => PAGES.learn()));
  const c = document.createElement("div"); c.className = "card";
  c.innerHTML = `<div class="row"><div><h3 style="margin:0">${unmastered.length ? `${unmastered.length} of ${avail.length} still to master` : "Everything in these units is mastered 🎉"}</h3><div class="small muted">${unmastered.length ? `Only unmastered items until they're done${unmastered.length < 7 ? ", topped up with your oldest reviews" : ""}. Concept cards: reveal and grade yourself.` : "Rounds now review what you mastered longest ago."}</div></div><span class="sp"></span>
    <div class="seg" id="sz">${[5, 7, 10, 15].map(n => `<button data-n="${n}" class="${n === 7 ? "on" : ""}">${n}</button>`).join("")}</div>
    <button class="btn pri" id="go">Start round →</button></div>`;
  app.append(c);
  let size = 7; $$("#sz button").forEach(b => b.onclick = () => { size = +b.dataset.n; $$("#sz button").forEach(x => x.classList.toggle("on", x === b)); });
  $("#go").onclick = () => startLearn(size);
  setKeys(e => { if (e.key === "Enter") startLearn(size); });
};
function startLearn(size) {
  const avail = pool(learnable);
  const open = avail.filter(i => status(i.id) !== "mastered");
  let batch = weightedPick(open, size);
  if (batch.length < size) {                           // top up with the mastered items reviewed longest ago (not random repeats)
    const old = avail.filter(i => !batch.includes(i)).sort((a, b) => (DB.s[a.id] ? DB.s[a.id].last : 0) - (DB.s[b.id] ? DB.s[b.id].last : 0));
    batch = shuffle([...batch, ...old.slice(0, size - batch.length)]);
  }
  // stage per item: 0 → 1 → 2 (done). Typed questions: MC then typed. Cards: recall twice.
  const need = {}; batch.forEach(i => need[i.id] = isCard(i) || mcChoices(i) ? 0 : 1);
  const fmtFor = i => isCard(i) ? "card" : need[i.id] === 0 ? "mc" : "typed";
  const done = new Set();
  const queue = batch.map(i => ({ item: i, fmt: fmtFor(i), stage: need[i.id] }));
  runQuiz({
    queue, mode: "learn", back: "learn",
    learnTotal: () => batch.length * 2, learnProgress: () => batch.reduce((s, i) => s + need[i.id], 0),
    onAnswer: (e, ok, q, idx, slip) => {
      const id = e.item.id;
      const later = () => Math.min(q.length, idx + 1 + 2 + Math.floor(Math.random() * 2));
      if (ok && slip) q.splice(later(), 0, { item: e.item, fmt: "typed", again: true });
      else if (ok) { need[id] = (e.stage ?? need[id]) + 1; if (e.fmt === "mc") need[id] = 1; else if (e.fmt === "typed") need[id] = 2;
        if (need[id] < 2) q.splice(later(), 0, { item: e.item, fmt: fmtFor(e.item), stage: need[id] }); else done.add(id); }
      else { if (e.fmt === "card") need[id] = 0; else need[id] = Math.min(need[id], e.fmt === "mc" ? 0 : 1); q.splice(later(), 0, { item: e.item, fmt: fmtFor(e.item), stage: need[id], again: true }); }
    },
    onOverride: (e, q, idx) => { // was marked wrong but user says right → drop the re-queued copy & advance
      const id = e.item.id; for (let j = q.length - 1; j > idx; j--) if (q[j].item.id === id && q[j].again) { q.splice(j, 1); break; }
      need[id] = 2; done.add(id);
    },
    onDone: (res, secs) => resultsView(res, secs, "Learn round", () => startLearn(size), "learn")
  });
}

/* =============== PRACTICE TEST =============== */
PAGES.test = () => {
  const cfg = DB.set.test || (DB.set.test = { n: 20, fmt: "mixed", short: false, weak: true, hot: false });
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Real past-exam questions</div><h1>📝 Practice Test</h1><p>Weak spots are weighted to show up more. Every question has an “I don't know” button — it shows the answer and counts as a miss so it comes back.</p></div></div>`;
  app.append(filterBar(() => PAGES.test()));
  const c = document.createElement("div"); c.className = "card";
  const avail = pool(isQuiz).length, shorts = pool(isShort).length, hot = pool(i => isQuiz(i) && examCount(i) >= 3).length;
  c.innerHTML = `<div class="grid g2">
    <div><h3>Questions</h3><div class="seg" id="n">${[10, 20, 40, 0].map(n => `<button data-n="${n}" class="${cfg.n === n ? "on" : ""}">${n || "All " + avail}</button>`).join("")}</div></div>
    <div><h3>Format</h3><div class="seg" id="f">${[["mixed", "Mixed"], ["mc", "Multiple choice"], ["typed", "Type answers"]].map(f => `<button data-f="${f[0]}" class="${cfg.fmt === f[0] ? "on" : ""}">${f[1]}</button>`).join("")}</div></div>
    <div><h3>Options</h3><div class="row"><span class="toggle ${cfg.weak ? "on" : ""}" id="wk">🎯 Prioritize weak spots</span><span class="toggle ${cfg.short ? "on" : ""}" id="sh">✍️ Include short-answer (${shorts})</span><span class="toggle ${cfg.hot ? "on" : ""}" id="hot" style="--c:#f472b6">🔥 Only repeat questions (3+ exams · ${hot})</span></div></div>
    <div style="display:flex;align-items:flex-end;justify-content:flex-end"><button class="btn pri" id="go">Start test →</button></div></div>`;
  app.append(c);
  const seg = (sel, key, attr, cast) => $$(sel + " button").forEach(b => b.onclick = () => { cfg[key] = cast(b.dataset[attr]); save(); $$(sel + " button").forEach(x => x.classList.toggle("on", x === b)); });
  seg("#n", "n", "n", Number); seg("#f", "fmt", "f", String);
  $("#wk").onclick = e => { cfg.weak = !cfg.weak; save(); e.currentTarget.classList.toggle("on"); };
  $("#sh").onclick = e => { cfg.short = !cfg.short; save(); e.currentTarget.classList.toggle("on"); };
  $("#hot").onclick = e => { cfg.hot = !cfg.hot; save(); e.currentTarget.classList.toggle("on"); };
  $("#go").onclick = () => startTest(cfg);
};
function buildQueue(items, fmt) {
  return items.map(i => {
    if (isShort(i)) return { item: i, fmt: "short" };
    let f = fmt === "mixed" ? (i.ch ? "mc" : Math.random() < .5 ? "mc" : "typed") : fmt;
    if (f === "mc" && !mcChoices(i)) f = "typed";
    return { item: i, fmt: f };
  });
}
function startTest(cfg) {
  let items = pool(i => (isQuiz(i) || (cfg.short && isShort(i))) && (!cfg.hot || examCount(i) >= 3));
  const n = Math.min(cfg.n || items.length, items.length);
  items = cfg.weak ? weightedPick(items, n) : shuffle(items).slice(0, n);
  runQuiz({ queue: buildQueue(shuffle(items), cfg.fmt), mode: "test", back: "test", onDone: (r, s) => resultsView(r, s, "Practice test", () => startTest(cfg), "test") });
}

/* =============== MOCK MIDTERM =============== */
PAGES.mock = () => {
  const best = DB.best.mock;
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Exam simulation</div><h1>⏱️ Mock Midterm</h1><p>Modeled on the Autumn 2024 exam: Part I multiple choice → Part II fill-in → essays. Timed. No hints until the end.</p></div></div>`;
  app.append(filterBar(() => PAGES.mock()));
  const c = document.createElement("div"); c.className = "card";
  c.innerHTML = `<div class="grid g3">
    <div class="stat"><b>25</b><span>multiple choice</span></div><div class="stat"><b>12</b><span>fill-in (typed)</span></div><div class="stat"><b>2</b><span>essays (self-graded)</span></div></div>
    <hr class="sep"><div class="row"><div class="seg" id="len">${[[45, "45 min"], [60, "60 min"], [80, "80 min"], [0, "Untimed"]].map(x => `<button data-m="${x[0]}" class="${x[0] === 60 ? "on" : ""}">${x[1]}</button>`).join("")}</div><span class="sp"></span>${best ? `<span class="chip">Best: ${best}%</span>` : ""}<button class="btn pri" id="go">Begin exam →</button></div>`;
  app.append(c);
  let mins = 60; $$("#len button").forEach(b => b.onclick = () => { mins = +b.dataset.m; $$("#len button").forEach(x => x.classList.toggle("on", x === b)); });
  $("#go").onclick = () => startMock(mins);
};
function startMock(mins) {
  const exam = i => examCount(i) > 0;
  const q = pool(i => isQuiz(i));
  const mcPool = q.filter(i => i.ch || (exam(i) && mcChoices(i)));
  const mc = weightedPick(mcPool.length >= 25 ? mcPool : q.filter(i => mcChoices(i)), 25);
  const fillPool = q.filter(i => !mc.includes(i) && exam(i) && !i.ch);
  const fill = weightedPick(fillPool.length >= 12 ? fillPool : q.filter(i => !mc.includes(i)), 12);
  const ess = [BY.pov0, ...weightedPick(pool(i => isShort(i) && !i.focus), 1)];   // the real essay prompt is always one of the two
  const queue = [...shuffle(mc).map(i => ({ item: i, fmt: "mc", mc: mcChoices(i) })), ...fill.map(i => ({ item: i, fmt: "typed" })), ...ess.map(i => ({ item: i, fmt: "short" }))];
  runQuiz({ queue, mode: "test", back: "mock", timer: mins * 60, onDone: (r, s) => { const p = r.length ? Math.round(100 * r.filter(x => x.ok).length / r.length) : 0; if (!DB.best.mock || p > DB.best.mock) { DB.best.mock = p; save(); } resultsView(r, s, "Mock midterm", () => startMock(mins), "mock"); } });
}

/* =============== FLASHCARDS =============== */
PAGES.flash = () => {
  const F = DB.set.flash || (DB.set.flash = { which: "all", front: "q", kinds: "all" });
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Click / <kbd>Space</kbd> to flip · <kbd>←</kbd><kbd>→</kbd> move · <kbd>K</kbd> know · <kbd>L</kbd> still learning</div><h1>🃏 Flashcards</h1></div></div>`;
  app.append(filterBar(() => PAGES.flash()));
  const opts = document.createElement("div"); opts.className = "row noprint"; opts.style.marginBottom = "16px";
  opts.innerHTML = `<div class="seg" id="which">${[["all", "All"], ["weak", "Missed / learning"], ["new", "Unseen"], ["star", "★ Starred"]].map(x => `<button data-v="${x[0]}" class="${F.which === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>
    <div class="seg" id="kinds">${[["all", "Everything"], ["facts", "Fill-ins"], ["concepts", "Concepts & essays"]].map(x => `<button data-v="${x[0]}" class="${F.kinds === x[0] ? "on" : ""}">${x[1]}</button>`).join("")}</div>
    <span class="toggle ${F.front === "a" ? "on" : ""}" id="front">⇄ Answer first</span>`;
  app.append(opts);
  const stage = document.createElement("div"); app.append(stage);
  let deck = pool(i => {
    if (F.kinds === "facts" && !isQuiz(i)) return false;
    if (F.kinds === "concepts" && isQuiz(i)) return false;
    const s = status(i.id);
    if (F.which === "weak") return s === "struggling" || s === "learning";
    if (F.which === "new") return s === "new";
    if (F.which === "star") return DB.star[i.id];
    return true;
  });
  deck = weightedPick(deck, deck.length); // weak cards drift toward the front
  let k = 0, flipped = false, known = 0, learning = 0;
  const segBind = (sel, key) => $$(sel + " button").forEach(b => b.onclick = () => { F[key] = b.dataset.v; save(); PAGES.flash(); });
  segBind("#which", "which"); segBind("#kinds", "kinds");
  $("#front").onclick = () => { F.front = F.front === "a" ? "q" : "a"; save(); PAGES.flash(); };
  function face(i, side) {
    const isQ = side === "q";
    if (isQ) return `${i.img ? `<img src="${i.img}" alt="">` : ""}<div class="fbody">${esc(i.q)}</div>`;
    const html = isShort(i) ? `<div class="fbody model" style="border:0;background:none;padding:0">${i.a}</div>` : `<div class="fbody ${String(i.a).length < 70 ? "centered" : ""}">${esc(i.a)}</div>${i.why ? `<div class="small muted" style="margin-top:12px">💡 ${esc(i.why)}</div>` : ""}`;
    return html;
  }
  function render() {
    if (!deck.length) { stage.innerHTML = `<div class="card empty">No cards match. Try “All”.</div>`; setKeys(null); return; }
    if (k >= deck.length) {
      stage.innerHTML = `<div class="card" style="text-align:center;padding:34px;max-width:620px;margin:0 auto"><div class="score-big">${known}/${deck.length}</div><p class="muted">known this pass · ${learning} still learning</p><div class="row" style="justify-content:center"><button class="btn pri" id="re">Shuffle & go again</button>${learning ? `<button class="btn pink" id="weak">Just the ${learning} I'm learning</button>` : ""}</div></div>`;
      if (known === deck.length && deck.length > 4) confetti();
      $("#re").onclick = () => { k = 0; known = learning = 0; deck = shuffle(deck); render(); };
      const w = $("#weak"); if (w) w.onclick = () => { deck = deck.filter(i => stage._learn && stage._learn.has(i.id)); k = 0; known = learning = 0; render(); };
      setKeys(null); return;
    }
    const i = deck[k]; flipped = false;
    const A = F.front === "a" ? "a" : "q", B = A === "a" ? "q" : "a";
    stage.innerHTML = `<div class="fc-stage">
      <div class="row small muted" style="margin-bottom:10px"><span>${k + 1} / ${deck.length}</span><div class="bar" style="flex:1"><i style="width:${100 * k / deck.length}%"></i></div>${topicChip(i.t)}${confChip(i)}<button class="star ${DB.star[i.id] ? "on" : ""}" id="star" title="Star">★</button></div>
      <div class="fc" id="fc"><div class="face front">${face(i, A)}<div class="fhint">tap to flip</div></div><div class="face back">${face(i, B)}<div class="row" style="margin-top:14px;gap:6px">${srcChips(i)}</div></div></div>
      <div class="fc-ctrl"><button class="btn sm ghost" id="prev">← Back</button><button class="btn danger" id="lrn">✗ Still learning <kbd>L</kbd></button><button class="btn" style="border-color:rgba(52,211,153,.5);color:var(--green)" id="kn">✓ Know it <kbd>K</kbd></button><button class="btn sm ghost" id="skip">Skip →</button></div></div>`;
    const fc = $("#fc"); fc.onclick = () => { flipped = !flipped; fc.classList.toggle("flip", flipped); };
    $("#star").onclick = e => { DB.star[i.id] = !DB.star[i.id]; if (!DB.star[i.id]) delete DB.star[i.id]; save(); e.currentTarget.classList.toggle("on"); };
    const mark = ok => { record(i.id, ok); ok ? known++ : (learning++, (stage._learn = stage._learn || new Set()).add(i.id)); k++; render(); };
    $("#kn").onclick = () => mark(true); $("#lrn").onclick = () => mark(false);
    $("#prev").onclick = () => { if (k) { k--; render(); } }; $("#skip").onclick = () => { k++; render(); };
    setKeys(e => {
      if (typingTarget(e)) return;
      if (e.key === " " || e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); fc.click(); }
      else if (e.key === "ArrowRight") { k++; render(); } else if (e.key === "ArrowLeft") { if (k) { k--; render(); } }
      else if (e.key.toLowerCase() === "k") mark(true); else if (e.key.toLowerCase() === "l") mark(false);
    });
  }
  render();
};

/* =============== ESSAY PREP =============== */
PAGES.essays = () => {
  const list = pool(isShort);
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Parts II–VI of past exams</div><h1>✍️ Essay Prep</h1><p>${list.length} short-answer / essay prompts. Write an outline, reveal the model answer, then check off the key points you hit. Sorted by how many past exams asked them — the South-defends-slavery / North-rebuts essay was on 6 of 8. Your outline is spell-checked for course names and terms when you reveal the answer.</p></div><span class="sp"></span><button class="btn pri" id="drill">Drill essays →</button></div>`;
  app.append(filterBar(() => PAGES.essays()));
  const c = document.createElement("div"); c.className = "card";
  c.innerHTML = list.sort((a, b) => (b.focus ? 1 : 0) - (a.focus ? 1 : 0) || examCount(b) - examCount(a)).map(i => `<details class="qa"><summary><span class="dot" style="background:${SC[status(i.id)]}"></span><span class="q">${esc(i.q)}<div class="row" style="margin-top:6px;gap:6px">${topicChip(i.t)}${srcChips(i)}</div></span></summary><div class="a"><div class="model">${i.a}</div><div class="small muted" style="margin-top:8px">Key points: ${i.keys.map(esc).join(" · ")}</div><button class="btn sm" style="margin-top:10px" data-id="${i.id}">Practice this one</button></div></details>`).join("");
  app.append(c);
  $$("button[data-id]").forEach(b => b.onclick = () => runQuiz({ queue: [{ item: BY[b.dataset.id], fmt: "short" }], mode: "test", back: "essays", onDone: (r, s) => resultsView(r, s, "Essay", () => PAGES.essays(), "essays") }));
  $("#drill").onclick = () => { const L = weightedPick(pool(isShort), 4); runQuiz({ queue: L.map(i => ({ item: i, fmt: "short" })), mode: "test", back: "essays", onDone: (r, s) => resultsView(r, s, "Essay drill", () => $("#drill") ? $("#drill").click() : PAGES.essays(), "essays") }); };
};

/* =============== SLAVERY ESSAY (pick one POV) =============== */
PAGES.why = () => {
  const evid = pool(i => i.cat === "pov"), cur = DB.set.pov || POV_PICK;
  const card = p => `<div class="card pov ${p.key === cur ? "sel" : ""}" style="--c:${p.color}" data-k="${p.key}">
    <div class="row"><div class="mi">${p.icon}</div><div style="flex:1"><h3 style="margin:0">${esc(p.label)}</h3><div class="small muted">${esc(p.who)} · ${esc(p.school)}</div></div>${p.key === POV_PICK ? `<span class="chip" style="color:var(--pink);border-color:rgba(244,114,182,.4)">★ Recommended</span>` : ""}</div>
    <p class="pov-claim">${esc(p.claim)}</p><button class="btn sm" data-pick="${p.key}">${p.key === cur ? "✓ Selected" : "Use this POV"}</button></div>`;
  const P = POVS.find(p => p.key === cur);
  const answer = { takaki: "laws like John Punch's case (1640) came before Bacon's Rebellion.", degler: "early Africans were indentured servants who could be freed (Anthony Johnson), so race wasn't fixed yet.", handlin: "discrimination (John Punch, 1640) came before slavery was profitable." };
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Midterm essay</div><h1>⛓️ Why did slavery occur?</h1><p>You have to argue ONE point of view. Pick one below, learn its evidence, practise writing it, and know how to answer the other two.</p></div></div>
  <div class="grid g3">${POVS.map(card).join("")}</div>
  <div class="card" style="margin-top:14px;border-color:rgba(244,114,182,.35)"><b>★ Recommended: Takaki.</b> <span class="muted">${esc(POV_WHY)}</span></div>
  <div class="row" style="margin:18px 0 6px"><h2 style="margin:0">${P.icon} ${esc(P.label)}</h2><span class="sp"></span>
    <button class="btn" id="sort">🧩 Evidence sort quiz (${evid.length})</button><button class="btn pri" id="write">✍️ Write this essay</button></div>
  <div class="grid g2">
    <div class="card"><div class="eyebrow">The theory</div><p style="margin:0 0 12px">${esc(P.define)}</p>
      <div class="eyebrow">Thesis you can use</div><p class="thesis">${esc(P.thesis)}</p>
      <div class="eyebrow" style="margin-top:14px">Counterargument → your rebuttal</div>
      <p style="margin:0 0 6px"><b style="color:var(--red)">They'll say:</b> ${esc(P.counter)}</p><p style="margin:0"><b style="color:var(--green)">You answer:</b> ${esc(P.rebut)}</p>
      <div class="eyebrow" style="margin-top:14px;color:var(--amber)">Watch out</div><p class="small" style="margin:0">${esc(P.weak)}</p></div>
    <div class="card"><div class="eyebrow">Evidence (pick 3 for your body paragraphs)</div>${P.evidence.map(([h, d]) => `<div class="ev"><b>${esc(h)}</b><span>${esc(d)}</span></div>`).join("")}</div>
  </div>
  <div class="card" style="margin-top:16px"><div class="eyebrow">Structure</div><ol class="small" style="margin:6px 0 0;padding-left:1.2em;line-height:1.7">
    <li><b>Intro:</b> name the historian and theory, define it, state your thesis.</li><li><b>Body 1–3:</b> one piece of evidence each — a specific name, date or law, then explain how it proves your POV.</li>
    <li><b>Counterargument:</b> name a rival historian's point and rebut it.</li><li><b>Conclusion:</b> restate the thesis in one or two sentences.</li></ol>
    <p class="small muted" style="margin:10px 0 0">Spelling is graded — names to get right: Carl Degler · Oscar and Mary Handlin · Ronald Takaki · Nathaniel Bacon · Edna Bonacich · John Punch · Anthony Johnson · John Casor · Angola · Jamestown · indentured · ethnocentrism · exploitation.</p></div>
  <details class="card" style="margin-top:16px" open><summary style="cursor:pointer"><b>📄 Model essay — ${esc(P.label)}</b> <span class="small muted">(~${strip(P.model).split(" ").length} words)</span></summary><div class="model essay-model">${P.model}</div></details>
  <div class="card" style="margin-top:16px"><h3>Know the other two (one line each)</h3>${POVS.filter(p => p.key !== cur).map(p => `<p style="margin:6px 0"><b style="color:${p.color}">${esc(p.label)}:</b> ${esc(p.claim)} <span class="muted">Your answer: ${esc(answer[p.key])}</span></p>`).join("")}</div>`;
  $$("[data-pick]").forEach(b => b.onclick = () => { DB.set.pov = b.dataset.pick; save(); PAGES.why(); });
  $("#write").onclick = () => runQuiz({ queue: [{ item: BY["pov_" + cur], fmt: "short" }], mode: "test", back: "why", onDone: (r, s2) => resultsView(r, s2, "Essay", () => PAGES.why(), "why") });
  $("#sort").onclick = () => { const L = shuffle(evid); runQuiz({ queue: L.map(i => ({ item: i, fmt: "mc", mc: mcChoices(i) })), mode: "test", back: "why", onDone: (r, s2) => resultsView(r, s2, "Evidence sort", () => $("#sort") ? $("#sort").click() : PAGES.why(), "why") }); };
};

/* =============== MATCH =============== */
PAGES.match = () => {
  const best = DB.best.match;
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Speed round</div><h1>🧩 Match</h1><p>Match each clue to its answer. Wrong pairs add +2s. ${best ? `Best time: <b>${best.toFixed(1)}s</b>` : ""}</p></div><span class="sp"></span><div class="timer" id="tm">0.0s</div></div>`;
  app.append(filterBar(() => PAGES.match()));
  const grid = document.createElement("div"); grid.className = "mgrid"; app.append(grid);
  const cands = pool(i => isQuiz(i) && !i.parts && !i.img && shortAns(i).length <= 40 && strip(i.q).length <= 170);
  const seen = new Set(), pick = [];
  for (const i of weightedPick(cands, 30)) { const k = norm(shortAns(i)); if (!seen.has(k)) { seen.add(k); pick.push(i); } if (pick.length === 6) break; }
  if (pick.length < 4) { grid.outerHTML = `<div class="card empty">Turn on more units to play.</div>`; return; }
  const tiles = shuffle(pick.flatMap(i => [{ id: i.id, txt: i.q, ans: false }, { id: i.id, txt: shortAns(i), ans: true }]));
  grid.innerHTML = tiles.map((t, j) => `<div class="tile ${t.ans ? "ans" : ""}" data-j="${j}">${esc(t.txt.length > 150 ? t.txt.slice(0, 147) + "…" : t.txt)}</div>`).join("");
  let sel = null, left = pick.length, pen = 0, start = 0, missed = new Set();
  const tick = () => { if (start) $("#tm").textContent = ((now() - start) / 1000 + pen).toFixed(1) + "s"; };
  $$(".tile", grid).forEach(el => el.onclick = () => {
    if (!start) { start = now(); window.__tick = setInterval(tick, 100); }
    const j = +el.dataset.j, t = tiles[j];
    if (sel === null) { sel = j; el.classList.add("sel"); return; }
    if (sel === j) { el.classList.remove("sel"); sel = null; return; }
    const a = tiles[sel], ea = $(`.tile[data-j="${sel}"]`, grid);
    if (a.id === t.id && a.ans !== t.ans) {
      [ea, el].forEach(x => { x.classList.remove("sel"); x.classList.add("gone"); });
      if (!missed.has(t.id)) record(t.id, true);
      if (--left === 0) { clearInterval(window.__tick); const tt = (now() - start) / 1000 + pen; tick(); const nb = !DB.best.match || tt < DB.best.match; if (nb) { DB.best.match = tt; save(); confetti(); }
        setTimeout(() => { grid.outerHTML = `<div class="card" style="text-align:center;padding:30px"><div class="score-big">${tt.toFixed(1)}s</div><p class="muted">${nb ? "New best time! 🏆" : `Best: ${DB.best.match.toFixed(1)}s`}${missed.size ? ` · ${missed.size} mismatch${missed.size > 1 ? "es" : ""} logged as misses` : ""}</p><button class="btn pri" onclick="location.hash='#/match';dispatchEvent(new HashChangeEvent('hashchange'))">Play again</button></div>`; }, 350); }
    } else {
      pen += 2; [ea, el].forEach(x => { x.classList.remove("sel"); x.classList.add("bad"); setTimeout(() => x.classList.remove("bad"), 400); });
      [a, t].forEach(x => { if (!missed.has(x.id)) { missed.add(x.id); record(x.id, false); } });
    }
    sel = null;
  });
};

/* =============== TIMELINE =============== */
PAGES.timeline = () => {
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Chronology</div><h1>🕰️ Timeline</h1><p>Key dates across all five lecture decks.</p></div><span class="sp"></span><button class="btn pri" id="og">Play: put 5 in order →</button></div>
  <div class="card"><div class="tl">${timeline().map(([y, e]) => `<div class="tl-i"><span class="tl-y">${y}</span><span>${esc(e)}</span></div>`).join("")}</div></div>`;
  $("#og").onclick = orderGame;
};
function orderGame() {
  let ev; do { ev = shuffle(timeline()).slice(0, 5); } while (new Set(ev.map(e => e[0])).size < 5);
  let cur = shuffle(ev), checked = false;
  const paint = () => {
    app.innerHTML = `<div class="qwrap"><div class="qtop"><a class="btn sm ghost" href="#/timeline">✕</a><h2 style="margin:0">Earliest → latest</h2></div><div class="card">
    ${cur.map((e, j) => `<div class="ord ${checked ? (e === [...ev].sort((a, b) => a[0] - b[0])[j] ? "ok" : "no") : ""}"><span class="n">${j + 1}</span><span style="flex:1">${esc(e[1])}${checked ? ` <b style="color:var(--cyan)">— ${e[0]}</b>` : ""}</span>${checked ? "" : `<button class="btn sm ghost" data-u="${j}">▲</button><button class="btn sm ghost" data-d="${j}">▼</button>`}</div>`).join("")}
    <div class="row" style="margin-top:12px"><span class="sp"></span>${checked ? `<button class="btn pri" id="again">Next set</button>` : `<button class="btn pri" id="chk">Check order</button>`}</div></div></div>`;
    $$("[data-u]").forEach(b => b.onclick = () => { const j = +b.dataset.u; if (j) { [cur[j - 1], cur[j]] = [cur[j], cur[j - 1]]; paint(); } });
    $$("[data-d]").forEach(b => b.onclick = () => { const j = +b.dataset.d; if (j < cur.length - 1) { [cur[j + 1], cur[j]] = [cur[j], cur[j + 1]]; paint(); } });
    const c = $("#chk"); if (c) c.onclick = () => { checked = true; const ok = cur.every((e, j) => e === [...ev].sort((a, b) => a[0] - b[0])[j]); if (ok) confetti(); else toast("Close — correct years shown"); paint(); };
    const a = $("#again"); if (a) a.onclick = orderGame;
  };
  paint();
}

/* =============== MISTAKES =============== */
PAGES.mistakes = () => {
  const L = mistakes();
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Spaced repetition</div><h1>🔁 Mistakes</h1><p>Everything you've missed, hit “I don't know” on, or misspelled. A question leaves this list once you've mastered it — and a misspelled one once you type it correctly.</p></div><span class="sp"></span>${L.length ? `<button class="btn pri" id="dr">Drill ${Math.min(15, L.length)} weakest →</button>` : ""}</div>`;
  const c = document.createElement("div"); c.className = "card";
  c.innerHTML = L.length ? L.map(i => { const x = DB.s[i.id]; return `<details class="qa"><summary><span class="dot" style="background:${SC[status(i.id)]}"></span><span class="q">${esc(strip(i.q))}</span>${x.so ? `<span class="chip warn">✎ spelling</span>` : ""}<span class="chip" style="color:var(--red)">✗${x.w}</span><span class="chip" style="color:var(--green)">✓${x.c}</span></summary><div class="a">${isShort(i) ? `<div class="model">${i.a}</div>` : `<b>${esc(i.a)}</b>${i.why ? `<div class="why">💡 ${esc(i.why)}</div>` : ""}`}</div></details>`; }).join("") : `<div class="empty">No open mistakes. 🎉<br><span class="small">Take a practice test to find some.</span></div>`;
  app.append(c);
  const d = $("#dr"); if (d) d.onclick = () => { const Q = L.slice(0, 15); runQuiz({ queue: buildQueue(shuffle(Q), "typed"), mode: "test", back: "mistakes", onDone: (r, s) => resultsView(r, s, "Mistake drill", () => PAGES.mistakes(), "mistakes") }); };
};

/* =============== STUDY GUIDE (browse/search) =============== */
PAGES.browse = () => {
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Every question & answer</div><h1>🔎 Study Guide</h1></div></div>
  <div class="row noprint" style="margin-bottom:12px"><input type="search" id="q" placeholder="Search people, terms, years… (e.g. “Handlin”, “1619”, “Tempest”)"></div>`;
  app.append(filterBar(() => draw()));
  const list = document.createElement("div"); list.className = "card"; app.append(list);
  const draw = () => {
    const s = norm($("#q").value);
    const L = pool(i => !s || norm(i.q + " " + strip(i.a) + " " + (i.why || "") + " " + (i.src || []).join(" ")).includes(s));
    list.innerHTML = Object.keys(TOPICS).filter(t => L.some(i => i.t === t)).map(t => `<h3 style="margin:14px 0 4px">${TOPICS[t].icon} ${esc(TOPICS[t].name)}</h3>` + L.filter(i => i.t === t).map(i => `<details class="qa" ${s ? "open" : ""}><summary><span class="dot" style="background:${SC[status(i.id)]}"></span><span class="q">${esc(i.q)}</span>${confChip(i)}</summary><div class="a">${isShort(i) ? `<div class="model">${i.a}</div>` : `<b>${esc(i.a)}</b>`}${i.why ? `<div class="why">💡 ${esc(i.why)}</div>` : ""}<div class="row" style="margin-top:6px;gap:6px">${srcChips(i)}</div></div></details>`).join("")).join("") || `<div class="empty">No matches.</div>`;
  };
  $("#q").oninput = draw; draw();
};

/* =============== CHEAT SHEET =============== */
PAGES.cheat = () => {
  const C = DB.set.cheat || (DB.set.cheat = { mine: true });
  const fmt = l => esc(l).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const body = side => side.map(([h, lines]) => `<h5>${esc(h)}</h5>` + lines.map(l => `<p>${fmt(l)}</p>`).join("")).join("");
  const sheet = (id, label, inner) => `<div class="sheet-wrap"><div class="sheet" id="${id}"><div class="sheet-h"><span>AES 150 Midterm</span><span>${label}</span></div><div class="sheet-b">${inner}</div></div></div>`;
  app.innerHTML = `<div class="page-head noprint"><div><div class="eyebrow">Half sheet · 8.5 × 5.5 in · front and back</div><h1>📄 Cheat Sheet</h1>
    <p>Sized to exactly half a letter page. Print at 100% scale (“Actual size”), cut on the dashed line. Side A alone covers the fill-in answers if only one side is allowed. Every name is spelled the way it should be written.</p></div><span class="sp"></span>
    <div class="row"><span class="toggle ${C.mine ? "on" : ""}" id="mine">🎯 Add my misses to side B</span><a class="btn" href="aes150-cheatsheet.pdf" target="_blank" rel="noopener">⬇ PDF</a><button class="btn pri" id="pr">🖨 Print</button></div></div>
    ${sheet("shA", "Side A · names & facts", body(CHEAT.a))}${sheet("shB", "Side B · theories & essays", body(CHEAT.b))}
    <p class="small muted noprint" style="text-align:center">If the sheet has to be handwritten, copy the <b>bold</b> words first — those are the answers.</p>`;
  $("#pr").onclick = () => print();
  $("#mine").onclick = () => { C.mine = !C.mine; save(); PAGES.cheat(); };
  const fits = sh => { const b = $(".sheet-b", sh); return b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1; };
  const fit = sh => { let fs = 10.1; do { fs = Math.round((fs - 0.1) * 10) / 10; sh.style.setProperty("--fs", fs + "pt"); } while (!fits(sh) && fs > 5); return fs; };
  const layout = () => {
    const A = $("#shA"), B = $("#shB"); if (!A || !B) return;
    [A, B].forEach(x => x.style.zoom = 1);
    fit(A); const fb = fit(B);
    if (C.mine) {                                        // fill the space left on side B with this student's own trouble spots
      const b = $(".sheet-b", B), L = mistakes().filter(isQuiz).slice(0, 14);
      if (L.length) {
        if (fb > 8.6) B.style.setProperty("--fs", "8.6pt");   // leave room for them
        const h = document.createElement("h5"); h.textContent = "My misses"; b.append(h);
        if (!fits(B)) h.remove();
        else for (const i of L) {
          const el = document.createElement("p"), qq = strip(i.q);
          el.innerHTML = `${esc(qq.length > 64 ? qq.slice(0, 62) + "…" : qq)} → <b>${esc(shortAns(i))}</b>`; b.append(el);
          if (!fits(B)) { el.remove(); break; }
        }
      }
    }
    const w = $(".sheet-wrap").clientWidth, z = Math.min(1, w / A.offsetWidth);
    [A, B].forEach(x => x.style.zoom = z);
  };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(layout);
  window.__cheatLayout = layout;
};

/* =============== SETTINGS =============== */
PAGES.more = () => {
  app.innerHTML = `<div class="page-head"><div><h1>More</h1></div></div><div class="grid g2">${NAV.filter(n => n[0] !== "sep" && !["home", "learn", "flash", "test"].includes(n[0])).map(n => `<a class="card mode" href="#/${n[0]}" style="--c:#22d3ee;flex-direction:row;align-items:center;gap:14px"><div class="mi" style="margin:0">${n[1]}</div><h3>${n[2]}</h3></a>`).join("")}</div>`;
};
PAGES.settings = () => {
  app.innerHTML = `<div class="page-head"><div><h1>⚙️ Settings</h1><p>Progress is saved in this browser only. Use a backup code to move it to another device.</p></div></div>
  <div class="grid g2">
   <div class="card"><h3>Answer flow</h3><p class="small muted">By default the answer and its 💡 tip stay on screen until you press Next (or Enter). Turn this on to move on by itself after a correct answer.</p><span class="toggle ${DB.set.autoNext ? "on" : ""}" id="an" style="--c:#34d399">⏩ Auto-advance after correct answers</span></div>
   <div class="card"><h3>Scope</h3><p class="small muted">On by default: hides “Expansion, Civil War & Beyond” — older-exam questions your 5 slide decks don't cover (your midterm won't have them).</p><span class="toggle ${DB.set.slidesOnly ? "on" : ""}" id="so">📚 Slides-only mode</span></div>
   <div class="card"><h3>Spelling</h3><p class="small muted">Misspelled answers always show the correct spelling and make you retype it. Strict mode also counts them as wrong.</p><span class="toggle ${DB.set.strictSpell ? "on" : ""}" id="ss" style="--c:#fbbf24">✎ Strict spelling — misspelled = wrong</span></div>
   <div class="card"><h3>Backup / transfer progress</h3><div class="row"><button class="btn" id="exp">Copy backup code</button><button class="btn" id="imp">Paste backup code</button></div><textarea id="bk" style="margin-top:10px;min-height:80px;display:none"></textarea></div>
   <div class="card"><h3>Reset</h3><p class="small muted">Wipes all answers, stars & best times.</p><button class="btn danger" id="rs">Reset all progress</button></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>About the answers</h3><p class="small muted" style="margin:0">The 8 past exams didn't include answer keys (the 2019/2020 ones do include matching answer banks), so answers come from your lecture slides first and standard history second. Anything marked <span class="chip warn">⚠ verify</span> is a best answer where the slides don't settle it (e.g., “first Anglo settlement” = Roanoke per slides vs. Jamestown as first <i>permanent</i>). A typed answer that is recognisable but misspelled is flagged with the correct spelling (your professor's own variants, like Wahunsonacook, are accepted). If the checker is wrong, hit “I was right — count it.”</p></div>`;
  $("#an").onclick = e => { DB.set.autoNext = !DB.set.autoNext; save(); e.currentTarget.classList.toggle("on"); };
  $("#ss").onclick = e => { DB.set.strictSpell = !DB.set.strictSpell; save(); e.currentTarget.classList.toggle("on"); };
  $("#so").onclick = e => { DB.set.slidesOnly = !DB.set.slidesOnly; save(); e.currentTarget.classList.toggle("on"); };
  $("#exp").onclick = async () => { const code = btoa(unescape(encodeURIComponent(JSON.stringify(DB)))); const t = $("#bk"); t.style.display = "block"; t.value = code; t.select(); try { await navigator.clipboard.writeText(code); toast("Backup code copied"); } catch (e) { toast("Select & copy the code"); } };
  $("#imp").onclick = () => { const t = $("#bk"); if (t.style.display === "none" || !t.value.trim()) { t.style.display = "block"; t.value = ""; t.placeholder = "Paste your code, then click again"; t.focus(); return; } try { const d = JSON.parse(decodeURIComponent(escape(atob(t.value.trim())))); if (!d.s) throw 0; DB = d; save(); toast("Progress restored"); go(); } catch (e) { toast("That code didn't work"); } };
  $("#rs").onclick = () => { if (confirm("Reset all progress?")) { const set = DB.set; DB = { s: {}, star: {}, days: {}, log: [], set, best: {} }; save(); toast("Reset"); go(); } };
};

window.__aes = { check, mcChoices, shortAns, judge, scanText };
go();
})();
