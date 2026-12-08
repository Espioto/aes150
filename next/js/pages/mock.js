// #/mock — Mock exam in the Fall 2024 layout (PLAN §4.7): 15 MC (2 pts) · essay A choose 1 of 2 (25) · essay B choose 1 of 2 (25)
// · 20 fill-ins (3 pts) · 5 extra credit (1 pt). Timer 50 / 60 / 110 min. Review lists every question with sources, flags, Disagree?. Owner: F1.
import { ITEMS, BY_ID, DECKS } from "../../data/index.js?v=2.0.0-dev.3";
import * as store from "../store.js?v=2.0.0-dev.3";
import { isScorable } from "../engine/scorable.js?v=2.0.0-dev.3";
import { esc, icon, shuffle, mulberry, fmtClock, toast, announce, flagBadge, sourceLine, wireFlagBadges, emptyState, deckTag, plural } from "../ui/components.js?v=2.0.0-dev.3";
import { openModal, openDisagree } from "../ui/modals.js?v=2.0.0-dev.3";
import { loadEssays } from "./essay.js?v=2.0.0-dev.3";

export const title = "Mock exam";
const KEY = "mock";
const SPREAD = { D13: .35, D14: .14, D8: .12, D10: .11, D9: .10, D7: .09, D11: .04, D12: .05 };
const W = { 1: 8, 2: 5, 3: 3, 4: 1 };
const PTS = { mc: 2, fill: 3, ec: 1, essay: 25 };
const ok = isScorable;   // noscore / displayOnly / answerless items are never drawn or scored
const ASIAN_RE = /chan|hostil|chinese|japan|korea|filip|india|hawai|asian|coloni/i;

/* ---------- drawing questions ---------- */
function pickSpread(pool, n, rnd, used) {
  pool = pool.filter(i => !used.has(i.id));
  const out = [];
  const take = (cands, k) => {
    cands = cands.filter(i => !used.has(i.id));
    for (let j = 0; j < k && cands.length; j++) {
      const tot = cands.reduce((s, i) => s + (W[i.tier] || 1), 0);
      let r = rnd() * tot, idx = 0;
      for (; idx < cands.length - 1; idx++) { r -= W[cands[idx].tier] || 1; if (r <= 0) break; }
      const [it] = cands.splice(idx, 1); used.add(it.id); out.push(it);
    }
  };
  const quotas = Object.entries(SPREAD).map(([d, p]) => [d, Math.round(n * p)]);
  let sum = quotas.reduce((s, q) => s + q[1], 0);
  while (sum > n) { const q = quotas.sort((a, b) => b[1] - a[1])[0]; q[1]--; sum--; }
  for (const [d, k] of quotas) take(pool.filter(i => i.deck === d), k);
  if (out.length < n) take(pool, n - out.length);
  return out;
}
function mcOptions(it, rnd) {
  const seen = new Set([it.a.toLowerCase()]);
  const pool = [...(it.ch || [])];
  const extra = shuffle(ITEMS.filter(x => x.id !== it.id && ok(x) && x.type === "short" && x.cat === it.cat && x.a.length < 60), rnd);
  const extra2 = shuffle(ITEMS.filter(x => x.id !== it.id && ok(x) && x.type === "short" && x.deck === it.deck && x.a.length < 60), rnd);
  for (const x of [...extra.filter(x => x.deck === it.deck), ...extra, ...extra2]) pool.push(x.a);
  const ds = [];
  for (const d of pool) { const k = String(d).toLowerCase(); if (!seen.has(k)) { seen.add(k); ds.push(d); } if (ds.length === 3) break; }
  return shuffle([it.a, ...ds], rnd);
}
async function draw(minutes) {
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, rnd = mulberry(seed);
  const used = new Set();
  const shorts = ITEMS.filter(i => ok(i) && i.type === "short" && i.conf !== "unclear");
  const mcPool = shorts.filter(i => (i.ch && i.ch.length >= 3) || ITEMS.filter(x => x.cat === i.cat && x.type === "short").length >= 4);
  const mc = pickSpread(mcPool, 15, rnd, used).map(it => ({ id: it.id, opts: mcOptions(it, rnd) }));
  const fill = pickSpread(ITEMS.filter(i => ok(i) && (i.type === "short" || i.type === "list")), 20, rnd, used).map(i => ({ id: i.id }));
  const ec = pickSpread(ITEMS.filter(i => ok(i) && i.type === "short" && i.tier >= 3), 5, rnd, used).map(i => ({ id: i.id }));
  // essays: block A = Asian American, block B = the rest; 2 choices each
  let essays = [];
  try { essays = (await loadEssays()).list; } catch {}
  const toChoice = e => ({ kind: "essay", id: e.id, title: e.title, prompt: e.prompt || e.title, points: (e.outline && e.outline.length ? e.outline : e.parts.flatMap(p => ((BY_ID[p.itemId] || {}).kp || []).map(k => k.t))).slice(0, 10) });
  const longItem = it => ({ kind: "item", id: it.id, title: it.q, prompt: it.q, points: (it.kp || []).map(k => k.t) });
  let A = essays.filter(e => ASIAN_RE.test(e.title + " " + e.id)).map(toChoice).filter(c => c.points.length);
  let B = essays.filter(e => !ASIAN_RE.test(e.title + " " + e.id)).map(toChoice).filter(c => c.points.length);
  const longs = shuffle(ITEMS.filter(i => ok(i) && i.type === "long" && i.kp && i.kp.length >= 2), rnd);
  if (A.length < 2) A = [...A, ...longs.filter(i => i.deck === "D13").map(longItem)];
  if (B.length < 2) B = [...B, ...longs.filter(i => i.deck !== "D13").map(longItem)];
  const blocks = [["A", A.slice(0, 2)], ["B", B.slice(0, 2)]].filter(([, c]) => c.length).map(([blk, choices]) => ({ blk, choices }));
  return { phase: "run", seed, minutes, started: Date.now(), endsAt: Date.now() + minutes * 60e3, mc, fill, ec, blocks, ans: { mc: {}, fill: {}, ec: {}, ess: {} } };
}

/* ---------- grading ---------- */
async function gradeAll(S) {
  let J = null; try { J = await import("../engine/judge.js?v=2.0.0-dev.3"); } catch {}
  const judge = (it, input) => {
    if (!String(input || "").trim()) return { ok: false, slip: false, fixes: [] };
    if (J && J.judge) { try { return J.judge(it, input); } catch (e) { console.warn(e); } }
    const n = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
    return { ok: [it.a, ...(it.acc || [])].some(a => n(a) === n(input)), slip: false, fixes: [] };
  };
  const R = { mc: [], fill: [], ec: [] };
  S.mc.forEach((q, i) => { const it = BY_ID[q.id]; const pick = S.ans.mc[i]; R.mc.push({ ok: pick != null && q.opts[pick] === it.a, pts: pick != null && q.opts[pick] === it.a ? PTS.mc : 0 }); });
  for (const k of ["fill", "ec"]) S[k].forEach((q, i) => {
    const it = BY_ID[q.id];
    if (!ok(it)) { R[k].push({ ok: false, slip: false, fixes: [], pts: 0, skip: true }); return; }   // e.g. an exam resumed from before an item became noscore
    const r = judge(it, S.ans[k][i]);
    const pts = r.ok ? (r.slip ? PTS[k] - (k === "fill" ? 1 : 0) : PTS[k]) : 0;
    R[k].push({ ok: !!r.ok, slip: !!r.slip, fixes: r.fixes || [], pts });
  });
  return R;
}
function essayPts(S) {
  return S.blocks.map(b => { const a = S.ans.ess[b.blk] || {}; const c = b.choices[a.pick ?? -1]; if (!c) return 0;
    const n = Object.values(a.marks || {}).filter(Boolean).length; return Math.round(PTS.essay * n / Math.max(1, c.points.length)); });
}
function total(S) {
  const R = S.result; if (!R) return { got: 0, max: 0 };
  const sec = { mc: R.mc.reduce((s, r) => s + r.pts, 0), fill: R.fill.reduce((s, r) => s + r.pts, 0), ec: R.ec.reduce((s, r) => s + r.pts, 0), essay: essayPts(S).reduce((a, b) => a + b, 0) };
  const max = S.mc.length * PTS.mc + R.fill.filter(r => !r.skip).length * PTS.fill + S.blocks.length * PTS.essay;
  return { ...sec, got: sec.mc + sec.fill + sec.essay + sec.ec, max };
}

/* ---------- page ---------- */
export async function render(el, ctx) {
  let S = store.data(KEY);
  if (S && S.phase === "run" && Date.now() > S.endsAt + 5 * 60e3 && !S.result) { S = await submit(S, true); }
  el.classList.add("narrow");
  if (!S) return start(el, ctx);
  if (S.phase === "run") return run(el, ctx, S);
  return review(el, ctx, S);
}

function start(el, ctx) {
  const last = store.data("mock:last");
  const n = ITEMS.filter(ok).length;
  let minutes = 60;
  el.innerHTML = `
  <div class="page-head"><div><h1>Mock exam</h1><p>Same layout as the Fall 2024 second midterm. Questions are drawn by how often they were asked, with the decks weighted like past exams (Asian Americans ≈ 35%).</p></div></div>
  <section class="card">
    <div class="table-wrap mb4"><table class="table"><thead><tr><th>Part</th><th class="num">Questions</th><th class="num">Points</th></tr></thead><tbody>
      <tr><td>Multiple choice</td><td class="num">15</td><td class="num">30</td></tr>
      <tr><td>Essay A — choose 1 of 2</td><td class="num">1</td><td class="num">25</td></tr>
      <tr><td>Essay B — choose 1 of 2</td><td class="num">1</td><td class="num">25</td></tr>
      <tr><td>Fill-in (spelling counts)</td><td class="num">20</td><td class="num">60</td></tr>
      <tr><td>Extra credit</td><td class="num">5</td><td class="num">+5</td></tr></tbody></table></div>
    <div class="spread"><b>Time</b><div class="seg" role="group" aria-label="Time limit">${[50, 60, 110].map(m => `<button type="button" data-min="${m}" aria-pressed="${m === minutes}">${m} min</button>`).join("")}</div></div>
    <p class="muted small mt3">Fill-ins are checked like the real grader: a misspelled right answer loses a point. Essays are graded by you, against the key points. Your answers count toward your progress.</p>
    ${n < 20 ? `<div class="notice notice-warn mb3">${icon("alert")}<div>The question bank is still small (${n} questions), so this exam will be shorter.</div></div>` : ""}
    <button class="btn btn-primary btn-lg" type="button" id="mstart">${icon("start", { size: "sm" })}Start the mock exam</button>
  </section>
  ${last ? `<p class="muted small mt4">Last mock: <b style="color:var(--text)">${last.got} / ${last.max}</b> (${Math.round(100 * last.got / Math.max(1, last.max))}%) · ${new Date(last.at).toLocaleDateString()}</p>` : ""}`;
  el.querySelector(".seg").addEventListener("click", e => { const b = e.target.closest("[data-min]"); if (!b) return; minutes = +b.dataset.min; el.querySelectorAll("[data-min]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
  el.querySelector("#mstart").onclick = async () => { const S = await draw(minutes); store.data(KEY, S); ctx.rerender(); };
}

function run(el, ctx, S) {
  const save = () => store.data(KEY, S);
  const qn = { n: 0 }; const num = () => ++qn.n;
  const mcHtml = S.mc.map((q, i) => { const it = BY_ID[q.id]; if (!it) return ""; const n = num();
    return `<fieldset class="mock-q" style="border:0;margin:0"><legend><span class="qn">${n}.</span>${esc(it.q)}</legend>
      <div class="opts" role="radiogroup">${q.opts.map((o, k) => `<label class="opt"><input type="radio" class="sr-only" name="mc${i}" value="${k}" data-mc="${i}" ${S.ans.mc[i] === k ? "checked" : ""}><span class="key" aria-hidden="true">${"ABCD"[k]}</span><span>${esc(o)}</span></label>`).join("")}</div></fieldset>`; }).join("");
  const essHtml = S.blocks.map(b => { const a = S.ans.ess[b.blk] || {};
    return `<section class="mock-sec card"><h2>Essay ${b.blk} <small>choose 1 of ${b.choices.length} · 25 points</small></h2>
      ${b.choices.map((c, k) => `<label class="opt mb2" style="align-items:flex-start"><input type="radio" class="sr-only" name="ess${b.blk}" value="${k}" data-ess="${b.blk}" ${a.pick === k ? "checked" : ""}><span class="key" aria-hidden="true">${k + 1}</span><span>${esc(c.prompt).replace(/\n/g, "<br>")}</span></label>`).join("")}
      <label class="sr-only" for="et${b.blk}">Essay ${b.blk}</label>
      <textarea class="textarea writing mt3" id="et${b.blk}" data-esstext="${b.blk}" placeholder="Pick a prompt above, then write here." spellcheck="false" autocorrect="off">${esc(a.text || "")}</textarea></section>`; }).join("");
  const fillHtml = (k, list) => list.map((q, i) => { const it = BY_ID[q.id]; if (!it) return ""; const n = num();
    return `<div class="mock-q"><label for="${k}${i}"><span class="qn">${n}.</span>${esc(it.q)}</label>
      <input class="input mt2" id="${k}${i}" data-fill="${k}" data-i="${i}" value="${esc(S.ans[k][i] || "")}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>`; }).join("");

  el.classList.remove("narrow");
  el.innerHTML = `
  <div class="page-head"><div><h1>Mock exam</h1><p>Answers save as you go. Leaving this page keeps the clock running.</p></div></div>
  <div class="mock-bar" role="region" aria-label="Exam status"><span class="timer" id="mclock">${icon("timer", { size: "sm" })}<span></span></span>
    <span class="muted small" id="mcount"></span><span class="grow"></span>
    <button class="btn btn-ghost btn-sm" type="button" id="mquit">Quit</button>
    <button class="btn btn-primary btn-sm" type="button" id="msubmit">Submit</button></div>
  <div class="page narrow" style="margin:0 auto">
    ${S.mc.length ? `<section class="mock-sec card"><h2>Part I · Multiple choice <small>${S.mc.length} × 2 points</small></h2>${mcHtml}</section>` : ""}
    ${essHtml}
    ${S.fill.length ? `<section class="mock-sec card"><h2>Part II · Fill in the blank <small>${S.fill.length} × 3 points · spelling counts</small></h2>${fillHtml("fill", S.fill)}</section>` : ""}
    ${S.ec.length ? `<section class="mock-sec card"><h2>Extra credit <small>${S.ec.length} × 1 point</small></h2>${fillHtml("ec", S.ec)}</section>` : ""}
    <div class="row mt5 mb5"><button class="btn btn-primary btn-lg" type="button" id="msubmit2">Submit the exam</button></div>
  </div>`;
  const clock = el.querySelector("#mclock span"), count = el.querySelector("#mcount");
  const answered = () => Object.keys(S.ans.mc).length + Object.values(S.ans.fill).filter(v => String(v).trim()).length + Object.values(S.ans.ec).filter(v => String(v).trim()).length
    + S.blocks.filter(b => (S.ans.ess[b.blk] || {}).text).length;
  const totalQ = S.mc.length + S.fill.length + S.ec.length + S.blocks.length;
  const paintCount = () => count.textContent = `${answered()} of ${totalQ} answered`;
  let done = false;
  const tick = () => {
    const s = (S.endsAt - Date.now()) / 1000;
    clock.textContent = fmtClock(s) + " left";
    clock.parentElement.classList.toggle("low", s < 300);
    if (s <= 0 && !done) { done = true; toast("Time's up — your exam was submitted.", { kind: "warn" }); finish(true); }
  };
  tick(); paintCount();
  const t = setInterval(tick, 1000);
  let st = null;
  el.addEventListener("change", e => {
    const r = e.target;
    if (r.dataset.mc != null) { S.ans.mc[r.dataset.mc] = +r.value; save(); paintCount(); }
    if (r.dataset.ess) { const a = S.ans.ess[r.dataset.ess] = S.ans.ess[r.dataset.ess] || {}; a.pick = +r.value; save(); }
  });
  el.addEventListener("input", e => {
    const r = e.target;
    if (r.dataset.fill) S.ans[r.dataset.fill][r.dataset.i] = r.value;
    else if (r.dataset.esstext) { const a = S.ans.ess[r.dataset.esstext] = S.ans.ess[r.dataset.esstext] || {}; a.text = r.value; }
    else return;
    clearTimeout(st); st = setTimeout(() => { save(); paintCount(); }, 300);
  });
  const finish = async (auto = false) => { clearInterval(t); clearTimeout(st); await submit(S, auto); ctx.rerender(); };
  const ask = () => {
    const left = totalQ - answered();
    const m = openModal({ title: "Submit the exam?", body: `<p>${left ? `${plural(left, "question")} still blank. ` : ""}You can't change answers after submitting.</p>`,
      actions: [{ label: "Keep working", kind: "ghost" }, { label: "Submit", kind: "primary", onClick: () => { m.close(); done = true; finish(); } }] });
  };
  el.querySelector("#msubmit").onclick = ask; el.querySelector("#msubmit2").onclick = ask;
  el.querySelector("#mquit").onclick = () => {
    const m = openModal({ title: "Quit this mock exam?", body: `<p>Your answers will be thrown away.</p>`,
      actions: [{ label: "Keep working", kind: "ghost" }, { label: "Quit", kind: "danger", onClick: () => { m.close(); clearInterval(t); store.data(KEY, null); ctx.rerender(); } }] });
  };
  return () => { clearInterval(t); clearTimeout(st); save(); };
}

async function submit(S, auto) {
  S.result = await gradeAll(S);
  S.phase = "done"; S.submittedAt = Date.now(); S.auto = !!auto;
  // answers count toward progress (MC = recognition, fill-ins = recall)
  S.mc.forEach((q, i) => { if (S.ans.mc[i] != null) store.record(q.id, { ok: S.result.mc[i].ok, grade: "recog", type: "mc", source: "mock" }); });
  for (const k of ["fill", "ec"]) S[k].forEach((q, i) => { if (!S.result[k][i].skip && String(S.ans[k][i] || "").trim()) store.record(q.id, { ok: S.result[k][i].ok, slip: S.result[k][i].slip, grade: "recall", type: "typed", source: "mock" }); });
  store.addXp(20, "mock");
  store.data(KEY, S);
  return S;
}

function review(el, ctx, S) {
  const save = () => store.data(KEY, S);
  const tot = () => total(S);
  const T = tot();
  const misses = [];
  const row = (it, res, yours, extra = "") => {
    if (!res.ok) misses.push(it.id);
    const cls = res.ok ? (res.slip ? "part" : "ok") : "bad";
    return `<div class="review-row ${cls}"><span class="res">${icon(res.ok ? (res.slip ? "alert" : "check-circle") : "x-circle", { label: res.ok ? (res.slip ? "Right, misspelled" : "Correct") : "Wrong" })}</span>
      <div><div><a href="#/item/${esc(it.id)}" style="color:var(--text)">${esc(it.q)}</a></div>
        <div class="yours">Your answer: ${yours ? (res.ok ? esc(yours) : `<s>${esc(yours)}</s>`) : `<i>blank</i>`}${res.slip ? ` · spell it <b style="color:var(--text)">${esc((res.fixes || [])[0] || it.a)}</b>` : ""}</div>
        ${!res.ok || res.slip ? `<div>Answer: <b>${esc(it.a)}</b></div>` : ""}
        <div class="row small mt2">${flagBadge(it)}<span class="faint">${esc(sourceLine(it))}</span><button type="button" class="linkbtn small" data-dis="${esc(it.id)}">Disagree?</button></div>${extra}</div></div>`;
  };
  const mcRows = S.mc.map((q, i) => { const it = BY_ID[q.id]; return it ? row(it, S.result.mc[i], S.ans.mc[i] != null ? q.opts[S.ans.mc[i]] : "") : ""; }).join("");
  const fRows = k => S[k].map((q, i) => { const it = BY_ID[q.id]; return it ? row(it, S.result[k][i], S.ans[k][i] || "") : ""; }).join("");
  const essRows = S.blocks.map(b => {
    const a = S.ans.ess[b.blk] || {}; const c = b.choices[a.pick ?? -1];
    if (!c) return `<section class="mock-sec card"><h2>Essay ${b.blk} <small>0 / 25 · not attempted</small></h2></section>`;
    a.marks = a.marks || {};
    return `<section class="mock-sec card"><h2>Essay ${b.blk} <small data-epts="${b.blk}"></small></h2>
      <p class="muted small">${esc(c.prompt)}</p>
      ${a.text ? `<details class="mb3"><summary class="small" style="cursor:pointer">Your essay (${(a.text.match(/\S+/g) || []).length} words)</summary><p class="mt2" style="white-space:pre-wrap">${esc(a.text)}</p></details>` : `<p class="faint small">You didn't write anything.</p>`}
      <p class="small"><b>Self-grade:</b> tick each key point your essay makes.</p>
      ${c.points.map((p, k) => `<label class="check"><input type="checkbox" data-mark="${b.blk}" data-k="${k}" ${a.marks[k] ? "checked" : ""}><span>${esc(p)}</span></label>`).join("")}
      ${c.kind === "essay" ? `<a class="btn btn-ghost btn-sm mt2" href="#/essay/${esc(c.id)}">Open in Essay prep</a>` : `<button type="button" class="linkbtn small mt2" data-dis="${esc(c.id)}">Disagree?</button>`}</section>`;
  }).join("");

  el.innerHTML = `
  <div class="page-head"><div><h1>Mock exam results</h1><p>${S.auto ? "Time ran out, so the exam was submitted automatically. " : ""}Essays count once you self-grade them below.</p></div></div>
  <section class="card card-accent"><div class="spread"><div><div class="eyebrow">Score</div><div class="score-big" id="mscore"></div></div>
    <div class="stat-list" id="msecs"></div></div>
    <div class="row mt4">
      ${misses.length ? "" : ""}<a class="btn btn-primary" id="mpractice" href="#/learn">${icon("learn", { size: "sm" })}Practice my misses</a>
      <a class="btn btn-secondary" href="#/mock" id="mdone">Done</a></div></section>
  ${S.mc.length ? `<section class="mock-sec card"><h2>Multiple choice</h2>${mcRows}</section>` : ""}
  ${essRows}
  ${S.fill.length ? `<section class="mock-sec card"><h2>Fill in the blank</h2>${fRows("fill")}</section>` : ""}
  ${S.ec.length ? `<section class="mock-sec card"><h2>Extra credit</h2>${fRows("ec")}</section>` : ""}
  <div class="row mt5"><a class="btn btn-secondary" href="#/mock" id="mdone2">Done</a></div>`;
  const paint = () => {
    const t = tot();
    el.querySelector("#mscore").textContent = `${t.got} / ${t.max}`;
    el.querySelector("#msecs").innerHTML = `<div>Multiple choice <b>${t.mc}</b> / ${S.mc.length * PTS.mc}</div><div>Essays <b>${t.essay}</b> / ${S.blocks.length * PTS.essay}</div><div>Fill-ins <b>${t.fill}</b> / ${S.fill.length * PTS.fill}</div><div>Extra credit <b>+${t.ec}</b></div>`;
    essayPts(S).forEach((p, i) => { const s = el.querySelector(`[data-epts="${S.blocks[i].blk}"]`); if (s) s.textContent = `${p} / 25`; });
    store.data("mock:last", { got: t.got, max: t.max, at: S.submittedAt });
  };
  paint();
  announce(`Score ${T.got} of ${T.max}`);
  const ids = [...new Set(misses)];
  const pr = el.querySelector("#mpractice");
  if (ids.length) pr.href = `#/learn?ids=${ids.map(encodeURIComponent).join(",")}`; else pr.remove();
  el.addEventListener("change", e => { const c = e.target.closest("[data-mark]"); if (!c) return; const a = S.ans.ess[c.dataset.mark]; a.marks[c.dataset.k] = c.checked; save(); paint(); });
  el.addEventListener("click", e => {
    const d = e.target.closest("[data-dis]"); if (d) { openDisagree(BY_ID[d.dataset.dis], { exercise: { type: "mock" } }); return; }
    if (e.target.closest("#mdone, #mdone2")) store.data(KEY, null);     // router re-renders #/mock → start screen
  });
  wireFlagBadges(el, x => BY_ID[x]);
}
