// Learn page (PLAN §4.4): setup → round → results. Routes: #/learn (setup), #/learn/run (start with saved settings),
// #/learn?ids=a,b (practice these), ?focus=mistakes|likely|new|flagged|smart, ?deck=D8 (prefill setup).
import * as store from "../store.js?v=2.0.20";
import { ITEMS, BY_ID, DECKS, askedLabel } from "../../data/index.js?v=2.0.20";
import { buildRound, retryFor, poolFor, FOCI, MIXES, isScorable } from "../engine/select.js?v=2.0.20";
import { makeRng } from "../engine/rng.js?v=2.0.20";
import * as J from "../engine/judge.js?v=2.0.20";
import * as X from "../engine/exgen.js?v=2.0.20";
import { mount } from "../ui/exercises/index.js?v=2.0.20";
import { showResult } from "../ui/feedback-panel.js?v=2.0.20";
import { el, esc, svg } from "../ui/exercises/_util.js?v=2.0.20";

export const title = "Learn";
J.setCorpus(ITEMS);
const STATUS_WORD = { new: "New", learning: "Learning", almost: "Almost", mastered: "Mastered", struggling: "Struggling" };
const FLAG = it => !it || !it.conf || it.conf === "ok" ? null : it.conf === "unclear" ? "Unclear answer" : it.confKind === "conflict" ? "Slides disagree" : it.confKind === "offslide" ? "Not in the slides" : "Double-check this";
const deckOf = id => DECKS.find(d => d.id === id);
const S = () => (store.settings && store.settings.get ? store.settings.get() : {}) || {};
const setS = o => { try { store.settings.set(o); } catch {} };

let comp = null;   // F1 components (optional; used for flag popovers)
import("../ui/components.js?v=2.0.20").then(m => comp = m).catch(() => {});

export function render(root, ctx = {}) {
  root.classList.add("narrow", "learn-page");
  const q = ctx.query || new URLSearchParams();
  const ids = (q.get("ids") || "").split(",").map(s => s.trim()).filter(id => BY_ID[id] && isScorable(BY_ID[id]));   // display-only items are never practised
  const prefill = {};
  if (q.get("focus") && FOCI[q.get("focus")]) prefill.focus = q.get("focus");
  if (q.get("deck")) prefill.decks = q.get("deck").split(",").filter(d => deckOf(d));
  let cleanup = () => {};
  const run = opts => { cleanup(); cleanup = startRound(root, opts, () => setup()) || (() => {}); };
  const setup = () => { cleanup(); cleanup = renderSetup(root, prefill, run) || (() => {}); };
  if (ids.length) run({ ids, size: Math.max(8, Math.min(15, ids.length)), label: "Practice these" });
  else if ((ctx.params || [])[0] === "run") run(null);
  else setup();
  return () => cleanup();
}

// ------------------------------------------------------------------ setup
function renderSetup(root, prefill, run) {
  const s = S();
  const st = { decks: prefill.decks || s.decks || null, focus: prefill.focus || s.focus || "smart", length: s.length || 10, mix: s.mix || "balanced" };
  root.innerHTML = "";
  const head = el("div", { class: "page-head" }, el("div", {},
    el("h1", { tabindex: "-1" }, "Learn"),
    el("p", {}, "Short rounds of exam-style questions only: multiple choice like Part I, checking off the right answers for “name 2…” questions, and typing it like the fill-in. New questions start as typing: get one right and it skips the easy steps. Typing it right twice, at least 20 minutes apart, makes it Mastered; misses get multiple choice and checkbox practice first. Spelling counts.")));
  const form = el("div", { class: "card learn-setup" });
  const summary = el("p", { class: "learn-summary", "aria-live": "polite" });
  const counts = d => { const p = poolFor({ decks: d ? [d] : null, focus: "smart", store }).pool; let due = 0, nw = 0, m = 0; const now = Date.now(); for (const i of p) { const r = store.get(i.id); if (!r.st) nw++; else if (r.due <= now) due++; if (r.st >= 4) m++; } return { due, nw, m, total: p.length }; };

  // decks
  const deckBox = el("div", { class: "chips-row", role: "group", "aria-label": "Decks" });
  const allChip = el("button", { class: "chip", type: "button", onclick: () => { st.decks = null; paint(); } }, "All decks");
  deckBox.append(allChip);
  const present = DECKS.filter(d => ITEMS.some(i => i.deck === d.id));
  const dChips = present.map(d => { const c = counts(d.id); return el("button", { class: "chip deck-chip", type: "button", style: `--deck: var(--${d.id.toLowerCase()})`, title: d.name, onclick: () => toggleDeck(d.id) }, `Deck ${d.n}`, el("span", { class: "chip-n faint" }, ` ${c.m}/${c.total}`)); });
  dChips.forEach(c => deckBox.append(c));
  function toggleDeck(id) { const cur = new Set(st.decks || []); cur.has(id) ? cur.delete(id) : cur.add(id); st.decks = cur.size ? [...cur] : null; paint(); }

  const seg = (label, entries, key, conv = x => x) => {
    const box = el("div", { class: "seg", role: "group", "aria-label": label });
    const btns = entries.map(([v, t]) => el("button", { type: "button", "data-v": v, onclick: () => { st[key] = conv(v); paint(); } }, t));
    btns.forEach(b => box.append(b));
    return { box, paint: () => btns.forEach(b => b.setAttribute("aria-pressed", String(String(st[key]) === b.dataset.v))) };
  };
  const fSeg = seg("Focus", Object.entries(FOCI), "focus");
  const lSeg = seg("Round length", [["8", "8 steps"], ["10", "10 steps"], ["15", "15 steps"]], "length", Number);
  const mSeg = seg("Mix", Object.entries(MIXES), "mix");
  const start = el("button", { class: "btn btn-primary btn-lg", type: "button", onclick: go }, "Start round ", el("kbd", {}, "Enter"));
  form.append(
    el("div", { class: "field" }, el("span", { class: "label" }, "Decks"), deckBox),
    el("div", { class: "field" }, el("span", { class: "label" }, "Focus"), fSeg.box),
    el("div", { class: "learn-two" },
      el("div", { class: "field" }, el("span", { class: "label" }, "Length"), lSeg.box),
      el("div", { class: "field" }, el("span", { class: "label" }, "Mix"), mSeg.box, el("p", { class: "hint" }, "More typing = closer to the exam. Lighter = more tapping, but mastered still needs typing."))),
    summary,
    el("div", { class: "learn-start" }, start));
  root.append(head, form);
  function paint() {
    allChip.setAttribute("aria-pressed", String(!st.decks)); allChip.classList.toggle("on", !st.decks);
    dChips.forEach((c, i) => { const on = !!(st.decks && st.decks.includes(present[i].id)); c.setAttribute("aria-pressed", String(on)); c.classList.toggle("on", on); });
    fSeg.paint(); lSeg.paint(); mSeg.paint();
    const { pool, fallback } = poolFor({ decks: st.decks, focus: st.focus, store });
    const now = Date.now(); let due = 0, nw = 0, m = 0;
    for (const i of pool) { const r = store.get(i.id); if (!r.st) nw++; else if (r.due <= now) due++; if (r.st >= 4) m++; }
    summary.textContent = fallback ? `Nothing matches “${FOCI[st.focus]}” here yet — the round will use all items in these decks (${pool.length}).`
      : `${pool.length} items · ${due} due for review · ${nw} new · ${m} mastered`;
  }
  paint();
  function go() {
    setS({ decks: st.decks, focus: st.focus, length: st.length, mix: st.mix });
    try { history.replaceState(null, "", "#/learn/run"); } catch {}
    run({ decks: st.decks, focus: st.focus, size: st.length, mix: st.mix });
  }
  const onKey = e => { if (e.key === "Enter" && !e.defaultPrevented && !document.querySelector(".modal-backdrop") && !(e.target && e.target.tagName === "BUTTON" && e.target !== start)) { e.preventDefault(); go(); } };
  document.addEventListener("keydown", onKey);
  const h1 = root.querySelector("h1"); h1 && h1.focus({ preventScroll: true });
  return () => document.removeEventListener("keydown", onKey);
}

// ------------------------------------------------------------------ round
function startRound(root, opts, back) {
  const s = S();
  const o = opts || { decks: s.decks || null, focus: s.focus || "smart", size: s.length || 10, mix: s.mix || "balanced" };
  const rng = makeRng(Date.now());
  const round = buildRound({ size: o.size || 10, decks: o.decks, focus: o.focus, mix: o.mix || "balanced", ids: o.ids, now: Date.now(), rng, store });
  root.innerHTML = "";
  if (!round.length) {
    root.append(el("h1", { tabindex: "-1" }, "Learn"), el("div", { class: "empty" }, el("h2", {}, "Nothing to practise here yet"), el("p", {}, "Pick other decks or another focus."), el("button", { class: "btn btn-primary", type: "button", onclick: back }, "Back to setup")));
    return;
  }
  const queue = round.slice();
  const planned = round.length;
  const retries = {};                 // itemId -> count
  const log = [];                     // { ex, result, overridden }
  const seen = new Map();             // itemId -> status before the round
  const xp0 = store.xp();
  let i = 0, handle = null, panel = null, destroyed = false;

  const wrap = el("div", { class: "learn-run" });
  const top = el("div", { class: "learn-top" });
  const h1 = el("h1", { class: "learn-h1", tabindex: "-1" }, o.label || (round.meta && round.meta.label) || "Learn");
  const dots = el("ol", { class: "dots", "aria-label": "Round progress" });
  const meta = el("div", { class: "learn-meta" });
  const endBtn = el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => finish(true) }, "End round");
  top.append(el("div", { class: "learn-top-row" }, h1, endBtn), dots, meta);
  const exHost = el("div", { class: "learn-ex" });
  const fbHost = el("div", { class: "learn-fb" });
  wrap.append(top, exHost, fbHost);
  root.append(wrap);
  if (round.meta && round.meta.fallback && o.focus && o.focus !== "smart") meta.before(el("p", { class: "notice notice-info" }, `Nothing matched “${FOCI[o.focus]}”, so this round uses all items in your decks.`));

  function paintDots() {
    dots.innerHTML = "";
    queue.forEach((ex, k) => {
      const r = log[k];
      const cls = k === i && !r ? "cur" : r ? (r.overridden || r.result.items.every(x => x.ok) ? (r.result.items.some(x => x.slip) ? "slip" : "ok") : "bad") : "";
      const word = k === i && !r ? "current" : r ? cls === "ok" ? "right" : cls === "slip" ? "right, spelling" : "missed" : ex.reason === "retry" ? "comes back" : "to do";
      dots.append(el("li", { class: `dot ${cls} ${ex.reason === "retry" ? "retry" : ""}`, title: `Step ${k + 1}: ${X.NAMES[ex.type]} — ${word}` }, el("span", { class: "sr-only" }, `Step ${k + 1}, ${word}`)));
    });
  }
  function paintMeta(ex) {
    meta.innerHTML = "";
    const it = BY_ID[ex.itemIds[0]];
    if (!it) return;
    const d = deckOf(it.deck);
    meta.append(el("span", { class: "deck-tag", style: `--deck: var(--${String(it.deck).toLowerCase()})` }, d ? `Deck ${d.n} · ${d.name}` : it.deck));
    if (ex.itemIds.length === 1) {
      meta.append(el("span", { class: `badge badge-t${it.tier || 4}` }, askedLabel(it)));
      const f = FLAG(it);
      if (f) {
        const b = el("button", { class: "badge badge-flag", type: "button", "data-flag": it.id, "aria-label": `${f} — what does this mean?`, html: `${svg("alert")}${esc(f)}` });
        b.addEventListener("click", () => {
          if (comp && comp.popover) comp.popover(b, `<p>${esc(it.confNote || "")}</p>`, { label: f });
          else { const n = b.nextElementSibling; if (n && n.classList.contains("flag-note")) n.remove(); else b.after(el("span", { class: "flag-note hint" }, it.confNote || "")); }
        });
        meta.append(b);
      }
    } else meta.append(el("span", { class: "badge badge-t4" }, `${ex.itemIds.length} questions`));
    meta.append(el("span", { class: "faint step-of" }, `Step ${i + 1} of ${queue.length}`));
  }
  function show() {
    if (destroyed) return;
    if (i >= queue.length) return finish(false);
    if (handle) { handle.destroy(); handle = null; }
    if (panel) { panel.destroy(); panel = null; }
    exHost.innerHTML = ""; fbHost.innerHTML = "";
    const ex = queue[i];
    for (const id of ex.itemIds) if (!seen.has(id)) seen.set(id, store.status(id));
    paintDots(); paintMeta(ex);
    handle = mount(exHost, ex, { mode: "learn", allowDontKnow: true, onDone: r => answered(ex, r) });
    if (window.__AES_DEBUG) Object.assign(window.__AES_DEBUG, { ex, i, queue });          // test hook (set by the browser test only)
    window.scrollTo({ top: 0, behavior: "auto" });
  }
  function answered(ex, result) {
    const entry = { ex, result, overridden: false, retryIds: [] };
    log[i] = entry;
    let added = 0;
    const totalRetries = () => Object.values(retries).reduce((a, b) => a + b, 0);
    for (const r of result.items) {
      try { store.record(r.id, { ok: r.ok, grade: r.grade || ex.grade, type: ex.type, slip: r.ok && r.slip, source: "learn" }); } catch (e) { console.error(e); }
      // a miss comes back 3-5 steps later (≤ 2× per item; ≤ 2 comebacks per step and ≤ round size in total, so bundles can't flood the round)
      if (!r.ok && (retries[r.id] || 0) < 2 && added < 2 && totalRetries() < planned) {
        added++;
        const re = retryFor(ex, r.id, rng, { store });
        if (re) {
          retries[r.id] = (retries[r.id] || 0) + 1;
          const at = Math.min(queue.length, i + 3 + rng.int(3));
          queue.splice(at, 0, re); entry.retryIds.push(re);
        }
      }
    }
    paintDots(); paintMeta(ex);
    const auto = S().autoAdvance ? 1500 : 0;
    panel = showResult(fbHost, {
      exercise: ex, result, autoAdvanceMs: auto,
      onNext: () => { i++; show(); },
      onOverride: ids => {
        entry.overridden = true;
        for (const id of ids) { try { store.undoLast(id); } catch (e) { console.error(e); } }
        // the "miss" is gone, so its scheduled comeback goes too (if not reached yet)
        for (const re of entry.retryIds) { const k = queue.indexOf(re); if (k > i) { queue.splice(k, 1); retries[re.retryOf] = Math.max(0, (retries[re.retryOf] || 1) - 1); } }
        paintDots();
      },
    });
  }
  function finish(early) {
    if (handle) { handle.destroy(); handle = null; }
    if (panel) { panel.destroy(); panel = null; }
    const answeredSteps = log.filter(Boolean);
    if (!early || answeredSteps.length) { try { store.addXp(20, "round"); } catch {} }
    renderResults(root, { log: answeredSteps, seen, xp: store.xp() - xp0, early, o, again: opts2 => { destroyed = true; startRound2(opts2); }, back });
  }
  function startRound2(opts2) { const c = startRound(root, opts2, back); if (c) cleanupFns.push(c); }
  const cleanupFns = [];
  show();
  return () => { destroyed = true; if (handle) handle.destroy(); if (panel) panel.destroy(); cleanupFns.forEach(f => { try { f(); } catch {} }); };
}

// ------------------------------------------------------------------ results
function renderResults(root, { log, seen, xp, early, o, again, back }) {
  root.innerHTML = "";
  const answers = log.flatMap(e => e.result.items.map(r => ({ ...r, ok: r.ok || e.overridden, ex: e.ex })));
  const firstTry = new Map();
  for (const a of answers) if (!firstTry.has(a.id)) firstTry.set(a.id, a.ok);
  const right = answers.filter(a => a.ok).length;
  const acc = answers.length ? Math.round(100 * right / answers.length) : 0;
  const trans = {};
  for (const [id, before] of seen) { const after = store.status(id); if (after !== before) { const k = `${STATUS_WORD[before]} → ${STATUS_WORD[after]}`; trans[k] = (trans[k] || 0) + 1; } }
  const mastered = [...seen].filter(([id, b]) => store.status(id) === "mastered" && b !== "mastered").length;
  const missIds = [...new Set(answers.filter(a => !a.ok).map(a => a.id))];
  const head = el("div", { class: "page-head" }, el("div", {}, el("h1", { tabindex: "-1" }, early ? "Round ended" : "Round complete!"), el("p", {}, `${log.length} step${log.length === 1 ? "" : "s"} · ${answers.length} answer${answers.length === 1 ? "" : "s"}`)));
  const stats = el("div", { class: "learn-stats" },
    stat(`+${xp}`, "XP"), stat(`${acc}%`, "accuracy"), stat(String(mastered), "newly mastered"), stat(String(missIds.length), "to review"));
  const moves = el("p", { class: "learn-moves" }, Object.keys(trans).length ? Object.entries(trans).map(([k, n]) => `${n} ${k}`).join(" · ") : "No status changes this time — reviews keep them fresh.");
  const missBox = el("div", { class: "learn-misses" });
  if (missIds.length) {
    missBox.append(el("h2", {}, "Missed this round"));
    const ul = el("ul", { class: "list" });
    for (const id of missIds) { const it = BY_ID[id]; if (!it) continue; ul.append(el("li", { class: "list-row" }, el("div", {}, el("div", { class: "q" }, it.q), el("div", { class: "a" }, "Answer: ", el("b", {}, it.a))))); }
    missBox.append(ul);
  } else missBox.append(el("p", { class: "notice notice-ok" }, "No misses. "));
  const nextBtn = el("button", { class: "btn btn-primary btn-lg", type: "button", onclick: () => again({ ...o, ids: undefined, label: undefined }) }, "Next round ", el("kbd", {}, "Enter"));
  const revBtn = missIds.length ? el("button", { class: "btn btn-secondary btn-lg", type: "button", onclick: () => again({ ids: missIds, size: Math.max(8, Math.min(15, missIds.length * 2)), label: "Review misses", mix: o.mix }) }, "Review misses") : null;
  const play = el("a", { class: "btn btn-ghost btn-lg", href: "#/play" }, "Play a game");
  const bar = el("div", { class: "learn-endbar" }, nextBtn, revBtn, play, el("button", { class: "btn btn-ghost", type: "button", onclick: back }, "Change settings"));
  // once per device: a new user's first rounds are all recognition (stage 0 → recog, §4.3) — say when typing starts
  let typingHint = null;
  try {
    const typedHere = log.some(e => e.ex.grade === "recall");
    const wasNew = [...seen.values()].some(b => b === "new");
    if (!typedHere && wasNew && !store.data("hint:typingStarts")) {
      store.data("hint:typingStarts", Date.now());
      typingHint = el("div", { class: "notice notice-info learn-typing-hint", role: "note" },
        el("div", {}, el("p", {}, el("b", {}, "Typing starts soon."), " This round was tapping and matching, to get to know the questions. Items you got right come back as fill-the-blank, then as typing from memory — the exam is fill-in and spelling counts."),
          el("p", { class: "small muted" }, "Want typing sooner? Pick Mix: More typing in Change settings.")));
    }
  } catch {}
  root.append(head, stats, moves, ...(typingHint ? [typingHint] : []), missBox, bar);
  const onKey = e => { if (e.key === "Enter" && !e.defaultPrevented && document.body.contains(nextBtn) && !(e.target && /BUTTON|A/.test(e.target.tagName) && e.target !== nextBtn)) { e.preventDefault(); document.removeEventListener("keydown", onKey); nextBtn.click(); } };
  setTimeout(() => document.addEventListener("keydown", onKey), 0);
  nextBtn.addEventListener("click", () => document.removeEventListener("keydown", onKey));
  root.querySelector("h1").focus({ preventScroll: true });
  const live = document.getElementById("live"); if (live) live.textContent = `Round complete. ${acc}% accuracy, ${xp} XP.`;
}
function stat(big, small) { return el("div", { class: "card card-tight stat" }, el("b", { class: "tnum" }, big), el("span", { class: "faint" }, small)); }
export default { title, render };
