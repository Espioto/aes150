// js/pages/game-sort.js — Sort It (#/play/sort), PLAN §4.5. Owner: F3.
// Cards are dealt one at a time; drop each into one of 2-4 buckets (click/tap a bucket, press 1-4, or drag the card).
// Modes: Which group? · Push, pull or hostility? · Chan's hostilities · Southern defenses · Exclusion: who was hit? ·
// Essay key points · Mix. Built from data/groups.js (Group Grid), item group/facet, and long-answer key points.
// Points: 100 per right card + up to 50 for speed. Best per mode.
import { BY_ID } from "../../data/index.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { ansText } from "../engine/exgen.js?v=2.0.0-dev.2";
import { makeRng } from "../engine/rng.js?v=2.0.0-dev.2";
import { esc, icon, announce, h } from "../ui/components.js?v=2.0.0-dev.2";
import { POOL, playable, ensureCss, prefs, onKeys, choiceSeg, weightedOrder, weightOf, recordResults, finishXp, showResults,
  gameHead, stat, norm, fmtTenths } from "./play.js?v=2.0.0-dev.2";

export const title = "Sort It";
const ROUND = 10;

const MODES = [
  { id: "group", name: "Which group?", ask: "Which group does this belong to?" },
  { id: "pushpull", name: "Push, pull or hostility?", ask: "Why they left, why they came, or what they faced here?" },
  { id: "chan", name: "Chan's hostilities", ask: "Which of Sucheng Chan's types of hostility is this an example of?" },
  { id: "south", name: "Southern defenses", ask: "Which defense of slavery is this — or is it the North's rebuttal?" },
  { id: "exclusion", name: "Exclusion: who was hit?", ask: "Which group did this law, case or loophole hit?" },
  { id: "points", name: "Essay key points", ask: "Which key point does this detail belong to?" },
  { id: "mix", name: "Mix", ask: "" },
];
const MODE = Object.fromEntries(MODES.map(m => [m.id, m]));

/* ---------------------------------------------------------------- sources */
const STEM = {
  "Irish": /\birish|ireland/i, "Germans": /\bgerman/i, "Scandinavians": /scandinav|norw|swed|danish|denmark|finland|finnish|iceland/i,
  "Chinese": /\bchin(a|ese)\b/i, "Japanese": /\bjapan/i, "Koreans": /\bkorea/i, "Asian Indians": /\bindia\b|\bindians?\b|punjab|sikh/i,
  "Filipinos": /filipin|philippin|ilocan|ilocos/i, "Hawaiians": /hawai/i, "Mexicans": /mexic|chican/i,
};
const anyStem = t => Object.values(STEM).some(re => re.test(t));
const clean = s => { let t = String(s ?? "").replace(/\s+/g, " ").trim().replace(/[.;,]+$/, ""); return t ? t[0].toUpperCase() + t.slice(1) : t; };
const short = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s;
const splitKp = t => { const m = String(t).split(/\s+[—–]\s+/); return m.length > 1 ? { head: m[0].trim(), detail: m.slice(1).join(" — ").trim() } : null; };
// split on "; " but never inside parentheses or quotes
const splitSemi = s => { const out = []; let depth = 0, cur = ""; const str = String(s);
  for (let i = 0; i < str.length; i++) { const ch = str[i];
    if (ch === "(" || ch === "“") depth++; else if ((ch === ")" || ch === "”") && depth > 0) depth--;
    if (ch === ";" && depth === 0 && /\s/.test(str[i + 1] || "")) { out.push(cur.trim()); cur = ""; i++; continue; }
    cur += ch; }
  if (cur.trim()) out.push(cur.trim()); return out; };
const frags = d => splitSemi(d).map(clean).filter(x => x.length >= 6);

let GROUPS = [];
async function loadGroups() {
  try { const m = await import("../../data/groups.js?v=2.0.0-dev.2"); GROUPS = m.GROUPS || (m.default && m.default.GROUPS) || (Array.isArray(m.default) ? m.default : []); } catch { GROUPS = []; }
}
function cellsOf(g, facet) {
  const v = g.cells && g.cells[facet]; if (!v) return [];
  return (Array.isArray(v) ? v : [v]).map(c => typeof c === "string" ? { t: c, items: [] } : { t: c.t || "", items: c.items || [] }).filter(c => c.t);
}
/** a card records its first linked item; cells linked to any unplayable (unclear / display-only) item are dropped */
function cellCard(c, bucketName, prefix) {
  const ids = (c.items || []).filter(id => BY_ID[id]);
  if (ids.some(id => !playable(BY_ID[id]))) return null;   // a cell that teaches an unclear answer stays out of scored games
  const id = ids[0] || null;
  return { t: short(clean((prefix ? prefix + ": " : "") + c.t), 120), sub: "", bucket: bucketName, id };
}
function itemCard(it, bucketName, prefix) {
  if (!it.label || it.type === "long") return null;
  const a = ansText(it); if (a.length > 80) return null;
  return { t: (prefix ? prefix + ": " : "") + clean(a), sub: clean(it.label), bucket: bucketName, id: it.id };
}

function groupCards() {   // bucket = group name
  const out = [];
  for (const g of GROUPS) for (const f of Object.keys(g.cells || {})) for (const c of cellsOf(g, f)) {
    if (anyStem(c.t)) continue;
    const card = cellCard(c, g.name); if (card && card.t.length >= 8) out.push(card);
  }
  for (const it of POOL) if (it.group && STEM[it.group]) {
    const c = itemCard(it, it.group); if (!c || anyStem(c.t + " " + c.sub)) continue;
    out.push(c);
  }
  return out;
}
const PP = { push: "Push (why they left)", pull: "Pull (why they came)", hostility: "Hostility (what they faced)" };
function pushPullCards() {
  const out = [];
  for (const g of GROUPS) for (const f of ["push", "pull", "hostility"]) for (const c of cellsOf(g, f)) {
    if (/\b(push|pull|hostil)/i.test(c.t)) continue;
    const card = cellCard(c, PP[f], g.name); if (card) out.push(card);
  }
  for (const it of POOL) if (it.group && PP[it.facet]) {
    const c = itemCard(it, PP[it.facet], it.group); if (!c || /\b(push|pull|hostil)/i.test(c.t + " " + c.sub)) continue;
    out.push(c);
  }
  return out;
}
function kpCards(items) {   // bucket = key-point head; cards = detail fragments
  const out = [];
  for (const it of items) for (const k of it.kp || []) {
    const s = splitKp(k.t); if (!s) continue;
    const head = short(clean(s.head), 48);
    for (const f of frags(s.detail)) out.push({ t: short(f, 130), sub: "", bucket: head, id: it.id });
  }
  return out;
}
const CHAN = () => POOL.filter(i => i.type === "long" && i.cl === "chan7");
function southCards() {
  const def = POOL.filter(i => i.type === "long" && i.deck === "D7" && i.cl === "southdefense");
  const out = kpCards(def);
  const reb = POOL.find(i => i.type === "long" && i.deck === "D7" && /rebuttal/i.test(i.q));
  if (reb) for (const k of reb.kp || []) out.push({ t: short(clean(String(k.t).replace(/^Against the [a-z ]+ defense:\s*/i, "")), 130), sub: "", bucket: "The North's rebuttal", id: reb.id });
  return out;
}
function exclusionCards() {
  const out = [];
  for (const it of POOL) if (it.facet === "exclusion" && it.group && STEM[it.group] && (it.type === "short" || it.type === "pic") && it.cat !== "other") {
    const a = clean(ansText(it)); if (a.length > 60 || STEM[it.group].test(a) || /naturalization ban/i.test(a)) continue;
    out.push({ t: a, sub: "", bucket: it.group, id: it.id });
  }
  // Group Grid cells add context (e.g. the Irish were never excluded) unless they repeat an item card
  const itemTexts = out.map(c => norm(c.t).replace(/\b\d+\b/g, "").trim()).filter(Boolean);
  for (const g of GROUPS) for (const c of cellsOf(g, "exclusion")) {
    if (STEM[g.name] && STEM[g.name].test(c.t)) continue;
    const n = norm(c.t); if (itemTexts.some(t => n.includes(t))) continue;
    const card = cellCard(c, g.name); if (card) out.push(card);
  }
  // a law that hit several groups (e.g. the 1924 Act) can't have one right bucket → drop texts seen under 2+ groups
  const key = t => norm(t).replace(/\b\d+\b/g, "").replace(/\s+/g, " ").trim();
  const seen = new Map(); for (const c of out) { const k = key(c.t); seen.set(k, (seen.get(k) || new Set()).add(c.bucket)); }
  return out.filter(c => seen.get(key(c.t)).size === 1 && !/johnson.?reed|1924 act/i.test(c.t));
}

/* ---------------------------------------------------------------- dealing a round */
// drop exact duplicates, and any card whose text contains (or is contained in) a card from a different bucket —
// e.g. "1882 Chinese Exclusion Act" under two of Chan's hostilities would have no single right answer
const near = (a, b) => a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b));
const dedupe = cards => {
  const s = new Set();
  const uniq = cards.filter(c => { const k = norm(c.t); if (!k || s.has(k)) return false; s.add(k); return true; });
  return uniq.filter(c => { const k = norm(c.t); return !uniq.some(o => o !== c && o.bucket !== c.bucket && near(k, norm(o.t))); });
};
const cw = c => (c.id && BY_ID[c.id] ? weightOf(BY_ID[c.id]) : 3);

/** choose nb buckets (each with ≥ min cards), then ROUND cards spread across them */
function deal(cards, rng, { nb = [3, 4], min = 2, ask, title, max = ROUND } = {}) {
  cards = dedupe(cards);
  const by = new Map(); for (const c of cards) { if (!by.has(c.bucket)) by.set(c.bucket, []); by.get(c.bucket).push(c); }
  const ok = [...by.keys()].filter(b => by.get(b).length >= min);
  const want = Math.min(ok.length, Array.isArray(nb) ? nb[rng.int(nb.length)] : nb);
  if (want < 2) return null;
  const buckets = rng.sample(ok, want);
  const lanes = buckets.map(b => weightedOrder(by.get(b), rng, cw));
  const picked = [];
  for (let r = 0; picked.length < max; r++) {
    let added = false;
    for (const lane of lanes) { if (picked.length >= max) break; if (lane[r]) { picked.push(lane[r]); added = true; } }
    if (!added) break;
  }
  if (picked.length < 5) return null;
  // bucket order: stable alphabetical for groups is easier to scan; keep the PP / defense order as authored
  return { ask, title, buckets, cards: rng.shuffle(picked).map(c => ({ ...c, b: buckets.indexOf(c.bucket) })) };
}
function build(mode, rng) {
  switch (mode) {
    case "group": return deal(groupCards(), rng, { nb: [3, 4], min: 3, ask: MODE.group.ask, title: "Which group?" });
    case "pushpull": { const r = deal(pushPullCards(), rng, { nb: 3, min: 3, ask: MODE.pushpull.ask, title: "Push, pull or hostility?" }); if (r) { const order = Object.values(PP); r.cards.forEach(c => { c.b = order.indexOf(c.bucket); }); r.buckets = order; } return r; }
    case "chan": return deal(kpCards(CHAN()), rng, { nb: 4, min: 2, ask: MODE.chan.ask, title: "Sucheng Chan's hostilities" });
    case "south": { const r = deal(southCards(), rng, { nb: 4, min: 2, ask: MODE.south.ask, title: "Defending slavery", max: 12 }); return r; }
    case "exclusion": return deal(exclusionCards(), rng, { nb: [3, 4], min: 2, ask: MODE.exclusion.ask, title: "Exclusion: who was hit?" });
    case "points": {
      const longs = weightedOrder(POOL.filter(i => i.type === "long" && i.cl !== "chan7"), rng);
      for (const it of longs) {
        const r = deal(kpCards([it]), rng, { nb: [3, 4], min: 1, ask: it.q, title: "Essay key points" });
        if (r && r.cards.length >= 5) return r;
      }
      return null;
    }
    case "mix": {
      for (const m of rng.shuffle(["group", "pushpull", "chan", "south", "exclusion", "points"])) { const r = build(m, rng); if (r) return { ...r, mode: m }; }
      return null;
    }
  }
  return null;
}
const avail = {};
function modeAvail(m) { if (!(m in avail)) avail[m] = !!build(m, makeRng(7)); return avail[m]; }

/* ---------------------------------------------------------------- page */
export async function render(el, ctx) {
  await Promise.all([ensureCss(), loadGroups()]);
  const pre = prefs("sort");
  let mode = (ctx.query && ctx.query.get("mode")) || pre.mode || "group";
  if (!MODE[mode] || !modeAvail(mode)) mode = "group";
  const cleanup = [];
  const cleanAll = () => { for (const f of cleanup.splice(0)) { try { f(); } catch {} } };
  el.innerHTML = gameHead("Sort It", "Deal each card into the right bucket. Right answers score 100, quick ones up to 50 more.") + `<div id="g-body"></div>`;
  const body = el.querySelector("#g-body");
  const bestKey = () => `sort:${mode}`;

  function setup() {
    cleanAll();
    body.innerHTML = "";
    const card = h("section", { class: "card g-setup", "aria-label": "Game setup" });
    const bestLine = h("p", { class: "g-best-line" });
    const upd = () => { const b = store.best(bestKey()); bestLine.innerHTML = `${icon("trophy", { size: "sm" })}<span>${esc(MODE[mode].name)} — ${b != null ? `Best: ${b.toLocaleString("en-US")} pts` : "No best score yet"}</span>`; };
    card.append(choiceSeg({ id: "g-smode", label: "Sort by", value: mode,
      opts: MODES.map(m => ({ id: m.id, label: m.name, disabled: !modeAvail(m.id), title: m.ask || "A different sort every round" })),
      onChange: v => { mode = v; prefs("sort", { mode }); upd(); } }), bestLine);
    upd();
    const go = h("button", { class: "btn btn-primary btn-lg", type: "button", html: `${icon("start", { size: "sm" })}Start <kbd>Enter</kbd>` });
    go.addEventListener("click", play);
    card.append(h("div", { class: "row mt4" }, go));
    card.append(h("p", { class: "faint small mt3 mb0" }, "Tap a bucket or drag the card onto it. Keyboard: press 1-4."));
    body.append(card);
    cleanup.push(onKeys(e => { if (e.key === "Enter" && (e.target === document.body || e.target.tagName === "H1")) { e.preventDefault(); go.click(); } }));
  }

  function play() {
    cleanAll();
    const rng = makeRng(Date.now() ^ Math.floor(Math.random() * 1e9));
    const r = build(mode, rng);
    if (!r) { body.innerHTML = `<div class="notice notice-warn">${icon("alert")}<div>Not enough cards for this sort right now. Pick another.</div></div>`; setTimeout(setup, 1800); return; }
    const { buckets, cards } = r;
    let i = 0, pts = 0, right = 0, lock = false, over = false, t0 = performance.now(), tCard = performance.now(), streak = 0;
    const res = new Map(), misses = [], placed = buckets.map(() => 0);

    body.innerHTML = `
      <div class="g-bar" role="group" aria-label="Score">
        ${stat("Card", `1 / ${cards.length}`, "g-stat-card")}${stat("Points", "0", "g-stat-pts")}${stat("Right", "0", "g-stat-right")}
        <span class="grow"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="g-new" aria-label="New deal">${icon("refresh", { size: "sm" })}<span class="g-btn-l">New deal</span></button>
      </div>
      <p class="g-ask"><span class="eyebrow mb0">${esc(r.title)}</span><span>${esc(r.ask)}</span></p>
      <div class="g-deal" id="g-deal"><div class="g-sortcard" id="g-sc" tabindex="-1" role="group" aria-roledescription="card" aria-live="polite"></div><div class="g-left faint small tnum" id="g-left"></div></div>
      <div class="g-buckets n${buckets.length}" role="group" aria-label="Buckets">
        ${buckets.map((b, k) => `<button class="g-bucket" type="button" data-b="${k}"><kbd>${k + 1}</kbd><span class="g-bucket-n">${esc(b)}</span><span class="g-bucket-c tnum" aria-label="placed">0</span></button>`).join("")}
      </div>
      <div class="g-fb" id="g-fb" aria-live="polite"></div>`;
    body.querySelector("#g-new").addEventListener("click", () => { over = true; play(); });
    const sc = body.querySelector("#g-sc"), left = body.querySelector("#g-left"), fb = body.querySelector("#g-fb"), deal = body.querySelector("#g-deal");
    const bEls = [...body.querySelectorAll(".g-bucket")];
    const cardV = body.querySelector(".g-stat-card .g-stat-v"), ptsV = body.querySelector(".g-stat-pts .g-stat-v"), rightV = body.querySelector(".g-stat-right .g-stat-v");
    bEls.forEach(b => b.addEventListener("click", () => place(+b.dataset.b)));

    function showCard() {
      const c = cards[i];
      if (window.__AES_DEBUG) window.__AES_DEBUG.sort = { b: c.b, n: buckets.length, i };   // test hook only
      sc.classList.remove("is-out-ok", "is-out-bad"); sc.style.transform = "";
      sc.innerHTML = `<span class="g-sortcard-t">${esc(c.t)}</span>${c.sub ? `<span class="g-sortcard-s">${esc(c.sub)}</span>` : ""}`;
      sc.classList.remove("is-in"); void sc.offsetWidth; sc.classList.add("is-in");
      left.textContent = `${cards.length - i - 1} more after this`;
      cardV.textContent = `${i + 1} / ${cards.length}`;
      tCard = performance.now();
    }
    function place(k) {
      if (lock || over || k < 0 || k >= buckets.length) return;
      const c = cards[i], ok = k === c.b;
      const secs = (performance.now() - tCard) / 1000;
      if (c.id) res.set(c.id, (res.get(c.id) ?? true) && ok);
      lock = true;
      if (ok) {
        const bonus = Math.max(0, Math.min(50, Math.round(50 - 10 * (secs - 2))));
        pts += 100 + bonus; right++; streak++;
        placed[k]++; bEls[k].querySelector(".g-bucket-c").textContent = String(placed[k]);
        bEls[k].classList.remove("is-ok"); void bEls[k].offsetWidth; bEls[k].classList.add("is-ok");
        sc.classList.add("is-out-ok");
        fb.innerHTML = `<span class="g-fb-ok">${icon("check-circle", { size: "sm" })}Right — ${esc(buckets[k])}${bonus ? ` · +${100 + bonus}` : " · +100"}</span>`;
      } else {
        streak = 0;
        placed[c.b]++; bEls[c.b].querySelector(".g-bucket-c").textContent = String(placed[c.b]);
        bEls[k].classList.remove("is-bad"); void bEls[k].offsetWidth; bEls[k].classList.add("is-bad");
        bEls[c.b].classList.add("is-answer");
        sc.classList.add("is-out-bad");
        misses.push({ id: c.id, q: c.t + (c.sub ? ` — ${c.sub}` : ""), a: buckets[c.b], yours: buckets[k] });
        fb.innerHTML = `<span class="g-fb-bad">${icon("x-circle", { size: "sm" })}Not ${esc(buckets[k])}. “${esc(short(c.t, 60))}” → <b>${esc(buckets[c.b])}</b></span>`;
      }
      ptsV.textContent = pts.toLocaleString("en-US"); rightV.textContent = String(right);
      announce(ok ? `Right. ${buckets[k]}.` : `Not quite. It's ${buckets[c.b]}.`);
      setTimeout(() => {
        bEls.forEach(b => b.classList.remove("is-answer", "is-ok", "is-bad"));
        lock = false;
        if (over) return;
        i++;
        if (i >= cards.length) return finish();
        showCard();
      }, ok ? 260 : 1100);
    }

    /* drag the card onto a bucket (mouse + touch); capture on the deal area */
    let drag = null;
    sc.addEventListener("pointerdown", e => {
      if (lock || e.button !== 0) return;
      drag = { x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
      try { deal.setPointerCapture(e.pointerId); } catch {}
    });
    deal.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.on) { if (Math.hypot(dx, dy) < 8) return; drag.on = true; sc.classList.add("is-drag"); }
      sc.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-6, Math.min(6, dx / 30))}deg)`;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      bEls.forEach(b => b.classList.toggle("is-hover", !!under && b.contains(under)));
    });
    const endDrag = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag; drag = null;
      try { deal.releasePointerCapture(d.id); } catch {}
      sc.classList.remove("is-drag");
      bEls.forEach(b => b.classList.remove("is-hover"));
      if (!d.on) return;
      const under = e && e.type === "pointerup" ? document.elementFromPoint(e.clientX, e.clientY) : null;
      const b = under && under.closest && under.closest(".g-bucket");
      if (b) place(+b.dataset.b); else sc.style.transform = "";
    };
    deal.addEventListener("pointerup", endDrag);
    deal.addEventListener("pointercancel", endDrag);

    cleanup.push(() => { over = true; }, onKeys(e => {
      if (over) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= buckets.length && !e.altKey) { e.preventDefault(); place(n - 1); }
    }));
    showCard();
    setTimeout(() => sc.focus({ preventScroll: true }), 60);

    function finish() {
      over = true;
      const secs = Math.round((performance.now() - t0) / 1000);
      recordResults(res, { grade: "recog", type: "sort" });
      const prev = store.best(bestKey());
      const newBest = store.setBest(bestKey(), pts);
      const xp = finishXp("sort", newBest && prev != null);
      cleanAll();
      cleanup.push(showResults(body, {
        game: "sort", heading: right === cards.length ? "Perfect sort!" : "Sorted",
        big: `${pts.toLocaleString("en-US")} pts`, bigLabel: `${right} of ${cards.length} right · ${fmtTenths(secs * 1000).replace(/\.\d$/, "")}`,
        newBest: newBest && prev != null, perfect: right === cards.length,
        bestText: prev != null ? `Best: ${Math.max(prev, pts).toLocaleString("en-US")} pts` : "First time — that's your best",
        xp, chips: [MODE[mode].name + (mode === "mix" && r.mode ? ` (${MODE[r.mode].name})` : "")],
        misses, ids: cards.map(c => c.id).filter(Boolean), onAgain: play,
      }));
    }
  }

  setup();
  return cleanAll;
}
export default { title, render };
export const _t = { build, loadGroups, modeAvail, groupCards, pushPullCards, exclusionCards, southCards };  // test hooks
