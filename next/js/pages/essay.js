// #/essay, #/essay/<id> — Essay prep (PLAN §4.7, CONTENT §5): prompt → order the outline → build the parts → write → self-grade + model. Owner: F1.
import { ITEMS, BY_ID, examName } from "../../data/index.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { esc, icon, emptyState, shuffle, mulberry, toast, statusBadge, fmtClock, plural, announce, flagBadge, wireFlagBadges } from "../ui/components.js?v=2.0.0-dev.2";

export const title = "Essay prep";
const ORDER = { announced: 0, "very likely": 1, likely: 2, possible: 3 };
const LIKE_BADGE = { announced: "badge-t1", "very likely": "badge-t1", likely: "badge-t2", possible: "badge-t3" };

export async function loadEssays() {
  let list = [];
  try { const m = await import("../../data/essays.js?v=2.0.0-dev.2"); list = m.ESSAYS || m.default || []; } catch {}
  list = (Array.isArray(list) ? list : []).filter(e => e && e.id);
  let draft = false;
  if (!list.length) {               // fallback: reassemble essay parts from the bank (items sharing an `essay` key)
    draft = true;
    const groups = {};
    for (const it of ITEMS) if (it.essay) (groups[it.essay] = groups[it.essay] || []).push(it);
    list = Object.entries(groups).map(([k, its]) => ({
      id: k, title: its[0].q.replace(/^\(\w\)\s*/, "").slice(0, 90), likelihood: its.some(i => i.tier === 1) ? "likely" : "possible",
      asked: its[0].asked || [], prompt: its.map((i, n) => its.length > 1 ? `(${String.fromCharCode(97 + n)}) ${i.q.replace(/^\(\w\)\s*/, "")}` : i.q).join("\n"),
      parts: its.map((i, n) => ({ label: its.length > 1 ? String.fromCharCode(97 + n) : "", itemId: i.id })),
      outline: its.flatMap(i => (i.kp || []).map(k => k.t)), model: "", spell: [],
    }));
  }
  for (const e of list) {
    e.parts = (e.parts || []).map(p => typeof p === "string" ? { itemId: p, label: "" } : p).filter(p => p && (p.itemId || p.item || p.id));
    e.parts.forEach(p => p.itemId = p.itemId || p.item || p.id);
    e.outline = (e.outline || []).map(o => typeof o === "string" ? o : (o.t || o.text || "")).filter(Boolean);
    e.asked = e.asked || [];
  }
  list.sort((a, b) => (ORDER[a.likelihood] ?? 4) - (ORDER[b.likelihood] ?? 4));
  return { list, draft };
}

export async function render(el, ctx) {
  const { list, draft } = await loadEssays();
  const id = ctx.params[0];
  if (id) {
    const e = list.find(x => x.id === id);
    if (e) return detail(el, ctx, e);
  }
  el.innerHTML = `
  <div class="page-head"><div><h1>Essay prep</h1><p>The professor hasn't announced the essay. Past pattern: two or three “choose 1 of 2” essays — one Asian American, one migration (African American or Mexican American). Most likely first.</p></div></div>
  ${draft && list.length ? `<div class="notice notice-info mb4">${icon("info")}<div>Draft list assembled from the question bank — full outlines and model answers are being written.</div></div>` : ""}
  ${list.length ? `<div class="list">${list.map(e => {
    const parts = e.parts.map(p => BY_ID[p.itemId]).filter(Boolean);
    const done = parts.filter(p => store.stageOf(p.id) >= 4).length;
    const n = new Set(e.asked.map(a => String(a).split("#")[0])).size || (parts[0] && parts[0].n) || 0;
    return `<a class="list-row" href="#/essay/${esc(e.id)}">
      <div class="grow"><div class="q"><b>${esc(e.title)}</b></div>
        <div class="meta"><span class="badge ${LIKE_BADGE[e.likelihood] || "badge-t3"}">${esc(cap(e.likelihood || "possible"))}</span>
          ${n ? `<span class="faint small">Asked in ${plural(n, "past exam")}</span>` : ""}
          ${parts.length ? `<span class="faint small">· ${done}/${parts.length} parts mastered</span>` : ""}
          ${e.model ? `<span class="badge badge-ok">Model answer</span>` : ""}</div></div>
      ${icon("chevron-right", { cls: "faint" })}</a>`;
  }).join("")}</div>` : emptyState({ icon: "pen", title: "Essay outlines are being written", text: "The 11 likely prompts will appear here. Meanwhile, the long-answer questions are in Learn." })}`;
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ======================= one essay ======================= */
const STEPS = [["prompt", "1 · Prompt"], ["order", "2 · Order the outline"], ["build", "3 · Build the parts"], ["write", "4 · Write"], ["grade", "5 · Self-grade"]];

function detail(el, ctx, e) {
  ctx.setTitle("Essay prep");
  el.classList.add("narrow");
  const key = "essay:" + e.id;
  const D = store.data(key) || { text: "", step: "prompt" };
  const save = () => store.data(key, D);
  const parts = e.parts.map(p => ({ ...p, it: BY_ID[p.itemId] })).filter(p => p.it);
  let timer = null;

  el.innerHTML = `
  <a class="back-link" href="#/essay">${icon("chevron-left", { size: "sm" })}All essays</a>
  <div class="page-head"><div><div class="eyebrow">${esc(cap(e.likelihood || "possible"))}${e.asked.length ? ` · asked in ${plural(new Set(e.asked.map(a => String(a).split("#")[0])).size, "past exam")}` : ""}</div>
    <h1>${esc(e.title)}</h1></div></div>
  <nav class="steps" aria-label="Steps">${STEPS.map(([k, l]) => `<button type="button" class="chip" data-step="${k}" aria-pressed="${D.step === k}">${esc(l)}</button>`).join("")}</nav>
  <div id="ebody"></div>`;
  const body = el.querySelector("#ebody");

  const show = step => {
    clearInterval(timer); timer = null;
    D.step = step; save();
    el.querySelectorAll("[data-step]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.step === step)));
    ({ prompt, order, build, write, grade })[step]();
    const h = body.querySelector("h2"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  };
  el.querySelector(".steps").addEventListener("click", ev => { const b = ev.target.closest("[data-step]"); if (b) show(b.dataset.step); });
  const nextBtn = (step, label) => `<div class="row mt5"><button type="button" class="btn btn-primary" data-go="${step}">${esc(label)}${icon("arrow-right", { size: "sm" })}</button></div>`;
  body.addEventListener("click", ev => { const b = ev.target.closest("[data-go]"); if (b) show(b.dataset.go); });

  function prompt() {
    body.onclick = null; body.onkeydown = null; body.onchange = null;
    body.innerHTML = `
      <section class="card"><h2 class="card-title">The prompt</h2>
        <div class="essay-prompt">${esc(e.prompt || e.title).replace(/\n/g, "<br>")}</div>
        ${e.asked.length ? `<p class="faint small mt3 mb0">Asked: ${esc(e.asked.map(examName).join(" · "))}</p>` : ""}</section>
      ${parts.length ? `<section class="card mt4"><h2 class="card-title">The parts — each one is a question in Learn</h2>
        <div class="list">${parts.map(p => `<a class="list-row" href="#/item/${esc(p.it.id)}"><span class="count-pill">${esc(p.label || "•")}</span>
          <div class="grow"><div class="q">${esc(p.it.q)}</div><div class="meta">${statusBadge(p.it.id)}${flagBadge(p.it)}</div></div></a>`).join("")}</div>
        <a class="btn btn-secondary btn-sm mt3" href="#/learn?ids=${parts.map(p => encodeURIComponent(p.it.id)).join(",")}">${icon("learn", { size: "sm" })}Practice these parts</a></section>` : ""}
      ${e.outline.length ? `<section class="card mt4"><h2 class="card-title">Key points</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="showOut">${icon("eye", { size: "sm" })}Show the outline</button>
        <ol id="outl" hidden class="mt3">${e.outline.map(o => `<li>${esc(o)}</li>`).join("")}</ol></section>` : ""}
      ${nextBtn("order", "Warm up: order the outline")}`;
    const so = body.querySelector("#showOut");
    if (so) so.onclick = () => { body.querySelector("#outl").hidden = false; so.remove(); };
    wireFlagBadges(body, x => BY_ID[x]);
  }

  function order() {
    body.onchange = null;
    if (e.outline.length < 3) { body.innerHTML = `<section class="card"><h2 class="card-title">Order the outline</h2><p class="muted">This essay has no ordered outline yet.</p></section>${nextBtn("build", "Next: build the parts")}`; return; }
    const rnd = mulberry(Date.now() & 0xffff);
    let cur = shuffle(e.outline.map((t, i) => ({ t, i })), rnd);
    if (cur.every((x, k) => x.i === k)) cur.reverse();
    let checked = false;
    const draw = (focusIdx = -1) => {
      body.innerHTML = `<section class="card"><h2 class="card-title">Put the key points in the order you'd write them</h2>
        <p class="muted small">Use the arrows, or focus a row and press <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd>.</p>
        <ol class="order-list" aria-label="Outline order">${cur.map((x, k) => `<li tabindex="0" data-k="${k}" class="${checked ? (x.i === k ? "right" : "wrong") : ""}">
          <span class="count-pill" aria-hidden="true">${k + 1}</span><span class="grow">${esc(x.t)}</span>
          ${checked ? icon(x.i === k ? "check" : "x", { label: x.i === k ? "In the right place" : `Belongs at ${x.i + 1}` }) : `
          <button type="button" class="btn btn-ghost btn-icon btn-sm" data-mv="-1" aria-label="Move up" ${k === 0 ? "disabled" : ""}>${icon("arrow-up", { size: "sm" })}</button>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" data-mv="1" aria-label="Move down" ${k === cur.length - 1 ? "disabled" : ""}>${icon("arrow-down", { size: "sm" })}</button>`}</li>`).join("")}</ol>
        <div class="row mt4">${checked ? `<button type="button" class="btn btn-secondary" id="again">${icon("rotate", { size: "sm" })}Try again</button>` : `<button type="button" class="btn btn-primary" id="chk">Check</button>`}</div>
        ${checked ? `<p class="mt3" id="ores"></p>` : ""}</section>${checked ? nextBtn("build", "Next: build the parts") : ""}`;
      if (focusIdx >= 0) { const li = body.querySelectorAll(".order-list li")[focusIdx]; li && li.focus(); }
      if (checked) {
        const n = cur.filter((x, k) => x.i === k).length;
        const msg = n === cur.length ? "All in order." : `${n} of ${cur.length} in the right place. Correct order:`;
        body.querySelector("#ores").innerHTML = esc(msg) + (n === cur.length ? "" : `<ol class="mt2">${e.outline.map(o => `<li>${esc(o)}</li>`).join("")}</ol>`);
        announce(msg);
      }
    };
    const move = (k, d) => { const j = k + d; if (j < 0 || j >= cur.length) return; [cur[k], cur[j]] = [cur[j], cur[k]]; draw(j); };
    body.onclick = ev => {
      const go = ev.target.closest("[data-go]"); if (go) return;
      const mv = ev.target.closest("[data-mv]"); if (mv) { move(+mv.closest("li").dataset.k, +mv.dataset.mv); return; }
      if (ev.target.closest("#chk")) { checked = true; draw(); }
      if (ev.target.closest("#again")) { checked = false; cur = shuffle(cur, rnd); draw(); }
    };
    body.onkeydown = ev => {
      const li = ev.target.closest && ev.target.closest(".order-list li"); if (!li || checked || !ev.altKey) return;
      if (ev.key === "ArrowUp") { ev.preventDefault(); move(+li.dataset.k, -1); }
      if (ev.key === "ArrowDown") { ev.preventDefault(); move(+li.dataset.k, 1); }
    };
    draw();
  }

  function build() {
    body.onclick = null; body.onkeydown = null;
    const longParts = parts.filter(p => Array.isArray(p.it.kp) && p.it.kp.length);
    if (!longParts.length) { body.innerHTML = `<section class="card"><h2 class="card-title">Build the parts</h2><p class="muted">No buildable parts for this essay yet.</p></section>${nextBtn("write", "Next: write it")}`; return; }
    body.innerHTML = longParts.map((p, n) => {
      const need = Math.min(p.it.need || p.it.kp.length, p.it.kp.length);
      const chips = shuffle([...p.it.kp.map(k => ({ t: k.t, ok: true })), ...(p.it.distract || []).map(t => ({ t, ok: false }))], mulberry(n + 7));
      return `<section class="card mb4" data-part="${n}"><h2 class="card-title">${p.label ? `(${esc(p.label)}) ` : ""}Build the paragraph</h2>
        <p>${esc(p.it.q)}</p><p class="muted small">Pick the ${need === p.it.kp.length ? `${need} right points` : `right points (at least ${need})`}. Some are wrong on purpose.</p>
        <div class="chips-pick" role="group" aria-label="Points">${chips.map((c, i) => `<button type="button" aria-pressed="false" data-ok="${c.ok ? 1 : 0}" data-i="${i}">${esc(c.t)}</button>`).join("")}</div>
        <div class="row mt3"><button type="button" class="btn btn-primary btn-sm" data-check="${n}" data-need="${need}">Check</button><span class="small" data-res="${n}" role="status"></span></div></section>`;
    }).join("") + nextBtn("write", "Next: write it");
    body.onclick = ev => {
      const c = ev.target.closest(".chips-pick button");
      if (c && !c.closest("section").dataset.done) { c.setAttribute("aria-pressed", String(c.getAttribute("aria-pressed") !== "true")); return; }
      const b = ev.target.closest("[data-check]"); if (!b) return;
      const sec = b.closest("section"); if (sec.dataset.done) return;
      const btns = [...sec.querySelectorAll(".chips-pick button")];
      const picked = btns.filter(x => x.getAttribute("aria-pressed") === "true");
      const wrong = picked.filter(x => x.dataset.ok !== "1").length, right = picked.length - wrong;
      const need = +b.dataset.need;
      btns.forEach(x => { const sel = x.getAttribute("aria-pressed") === "true"; if (sel) x.classList.add(x.dataset.ok === "1" ? "right" : "wrong"); else if (x.dataset.ok === "1") x.classList.add("missed"); x.disabled = true; });
      const ok = wrong === 0 && right >= need;
      sec.dataset.done = 1;
      const p = longParts[+b.dataset.check];
      store.record(p.it.id, { ok, grade: "assist", type: "build", source: "essay" });
      const msg = ok ? "Correct — those are the key points." : `Not quite: ${right} right, ${wrong} wrong. Dashed = a key point you missed.`;
      sec.querySelector(`[data-res="${b.dataset.check}"]`).innerHTML = `${icon(ok ? "check-circle" : "x-circle", { size: "sm" })} ${esc(msg)}`;
      sec.querySelector(`[data-res="${b.dataset.check}"]`).style.color = ok ? "var(--ok)" : "var(--bad)";
      announce(msg); b.remove();
    };
  }

  function write() {
    body.onclick = null; body.onkeydown = null;
    body.innerHTML = `<section class="card"><div class="spread mb3"><h2 class="card-title mb0">Write it</h2>
        <div class="row"><label class="sr-only" for="etm">Timer</label><select class="select" id="etm" style="width:auto;min-height:36px;padding-top:4px;padding-bottom:4px">
          <option value="0">No timer</option><option value="15">15 min</option><option value="25">25 min (exam pace)</option></select>
          <span class="tnum" id="eclock" aria-live="off"></span></div></div>
      <details class="mb3"><summary class="muted small" style="cursor:pointer">Show the prompt</summary><div class="essay-prompt mt2">${esc(e.prompt || e.title).replace(/\n/g, "<br>")}</div></details>
      <label class="sr-only" for="etext">Your essay</label>
      <textarea class="textarea writing" id="etext" placeholder="Write as you would on the exam. Names spelled exactly." spellcheck="false" autocorrect="off" autocapitalize="sentences">${esc(D.text || "")}</textarea>
      <div class="spread mt2"><span class="faint small tnum" id="ewc"></span><span class="faint small" id="esaved"></span></div>
      <div class="row mt3"><button type="button" class="btn btn-secondary" id="espell">${icon("search", { size: "sm" })}Check spelling of names</button></div>
      <div id="espellres" class="mt3" role="status"></div></section>${nextBtn("grade", "Done: self-grade")}`;
    const ta = body.querySelector("#etext"), wc = body.querySelector("#ewc"), saved = body.querySelector("#esaved");
    const count = () => { const n = (ta.value.match(/\S+/g) || []).length; wc.textContent = `${n} words`; };
    let st = null;
    ta.addEventListener("input", () => { count(); clearTimeout(st); st = setTimeout(() => { D.text = ta.value; save(); saved.textContent = "Saved on this device"; }, 400); });
    count();
    body.querySelector("#etm").addEventListener("change", ev => {
      clearInterval(timer); const min = +ev.target.value, clock = body.querySelector("#eclock");
      if (!min) { clock.textContent = ""; return; }
      const end = Date.now() + min * 60e3;
      const tick = () => { const s = (end - Date.now()) / 1000; clock.textContent = s > 0 ? fmtClock(s) : "Time"; clock.style.color = s < 120 ? "var(--warn)" : ""; if (s <= 0) { clearInterval(timer); toast("Time's up — finish your sentence, then self-grade.", { kind: "warn" }); } };
      tick(); timer = setInterval(tick, 1000);
    });
    body.querySelector("#espell").onclick = async () => {
      const out = body.querySelector("#espellres");
      const hits = await spellCheck(ta.value, e, parts);
      out.innerHTML = hits.length
        ? `<div class="notice notice-warn">${icon("alert")}<div><p><b>Check these spellings:</b></p><ul class="mb0">${hits.map(x => `<li>${esc(x.word)} → <b>${esc(x.suggestion)}</b></li>`).join("")}</ul></div></div>`
        : `<div class="notice notice-ok">${icon("check-circle")}<div>No misspelled names found.</div></div>`;
    };
  }

  function grade() {
    body.onclick = null; body.onkeydown = null;
    const text = D.text || "";
    const tnorm = norm(text);
    const points = e.outline.length ? e.outline.map(t => ({ t, k: [] }))
      : parts.flatMap(p => (p.it.kp || []).map(k => ({ t: k.t, k: k.k || [] })));
    for (const pt of points) if (!pt.k.length) for (const p of parts) for (const k of p.it.kp || []) if (k.t === pt.t || pt.t.includes(k.t.split(" — ")[0])) pt.k.push(...(k.k || []));
    const found = pt => pt.k.some(k => tnorm.includes(" " + norm(k).trim() + " "));
    D.marks = D.marks || {};
    body.innerHTML = `<section class="card"><h2 class="card-title">Self-grade against the key points</h2>
      ${text.trim() ? "" : `<div class="notice notice-info mb3">${icon("info")}<div>You haven't written anything yet — you can still go through the checklist.</div></div>`}
      <p class="muted small">Tick each point your essay makes. “Found” means we spotted one of its keywords.</p>
      <div>${points.map((pt, i) => `<label class="check"><input type="checkbox" data-m="${i}" ${D.marks[i] ? "checked" : ""}><span>${esc(pt.t)} ${found(pt) ? `<span class="badge badge-ok">Found</span>` : ""}</span></label>`).join("")}</div>
      <p class="mt3"><b id="escore"></b></p></section>
      <section class="card mt4"><h2 class="card-title">Model answer</h2>
      ${e.model ? `<button type="button" class="btn btn-secondary" id="emodel">${icon("eye", { size: "sm" })}Show the model answer</button><div class="model mt3" id="emodelbox" hidden>${e.model}</div>`
        : `<p class="muted mb0">A model answer for this essay is being written. Use the key points above as your outline.</p>`}</section>
      <div class="row mt5"><button type="button" class="btn btn-secondary" data-go="write">${icon("pen", { size: "sm" })}Back to writing</button><a class="btn btn-ghost" href="#/essay">All essays</a></div>`;
    const score = () => { const n = Object.values(D.marks).filter(Boolean).length; body.querySelector("#escore").textContent = `${n} of ${points.length} key points`; };
    body.onchange = ev => { const c = ev.target.closest("[data-m]"); if (c) { D.marks[c.dataset.m] = c.checked; save(); score(); } };
    score();
    const mb = body.querySelector("#emodel"); if (mb) mb.onclick = () => { body.querySelector("#emodelbox").hidden = false; mb.remove(); };
  }

  show(STEPS.some(s => s[0] === D.step) ? D.step : "prompt");
  return () => clearInterval(timer);
}

const norm = s => " " + String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, " ") + " ";

/** names in the essay's spell list (+ its items' answers) that appear misspelled; plus the judge's lexicon scan if available */
async function spellCheck(text, e, parts) {
  const hits = [];
  try {
    const J = await import("../engine/judge.js?v=2.0.0-dev.2");
    if (J.loadLexicon) { try { await J.loadLexicon(); } catch {} }
    if (J.scanText) for (const h of J.scanText(text) || []) if (h && h.word && h.suggestion) hits.push({ word: h.word, suggestion: h.suggestion });
    const names = [...new Set([...(e.spell || []), ...parts.map(p => p.it.a).filter(a => a && a.length <= 40 && !/[,;]/.test(a))])];
    const lev = J.lev || ((a, b) => a === b ? 0 : 99);
    const words = text.split(/[^A-Za-zÀ-ÿ'’-]+/).filter(Boolean);
    for (const name of names) {
      const nw = name.split(/\s+/);
      for (let i = 0; i + nw.length <= words.length; i++) {
        const cand = words.slice(i, i + nw.length).join(" ");
        const a = cand.toLowerCase(), b = name.toLowerCase();
        if (a === b) continue;
        const d = lev(a, b);
        if (d > 0 && d <= Math.max(1, Math.floor(b.length / 6)) && !hits.some(h => h.word === cand)) hits.push({ word: cand, suggestion: name });
      }
    }
  } catch (err) { console.warn("spell check unavailable", err); }
  return hits;
}
