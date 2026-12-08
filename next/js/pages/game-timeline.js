// js/pages/game-timeline.js — Timeline (#/play/timeline), PLAN §4.5. Owner: F3.
// 5 boards × 5 events. Order each board (drag, Alt+↑/↓ on a focused row, or the up/down buttons), then Check.
// Score = correct neighbors (4 per board, 20 per game). Years are shown after each board.
// A board never holds two events with the same year. Events come from data/timelines.js when it has content
// (curated boards first) and from items with a `year` otherwise.
import { BY_ID } from "../../data/index.js?v=2.0.0-dev.1";
import * as store from "../store.js?v=2.0.0-dev.1";
import { ansText } from "../engine/exgen.js?v=2.0.0-dev.1";
import { makeRng } from "../engine/rng.js?v=2.0.0-dev.1";
import { esc, icon, announce, h } from "../ui/components.js?v=2.0.0-dev.1";
import { POOL, playable, ensureCss, prefs, onKeys, deckSeg, weightedOrder, weightOf, recordResults, finishXp, showResults,
  gameHead, stat, norm, deckShort, deckFull, DECK_IDS, fmtTenths } from "./play.js?v=2.0.0-dev.1";

export const title = "Timeline";
const BOARDS = 5, PER = 5;

/* ---------------------------------------------------------------- events */
const YEAR_RE = /\b(1[5-9]\d\d|20\d\d)\b/;
const mask = t => String(t ?? "")
  .replace(/\s*\(\s*(?:c\.\s*)?(?:1[5-9]\d\d|20\d\d)(?:\s*[-–]\s*\d{2,4})?s?\s*\)/g, "")
  .replace(/\b(in|of|by|from|since|until)\s+(?:1[5-9]\d\d|20\d\d)(?:[-–]\d{2,4})?s?\b/gi, "")
  .replace(/\b(?:1[5-9]\d\d|20\d\d)(?:[-–]\d{2,4})?s?\b/g, "…")
  .replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1")
  .replace(/^[\s…,:;–—-]+/, "").replace(/[\s…,:;–—-]+$/, "").trim();
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const EVENTY = new Set(["event", "law", "treaty", "case", "date", "org", "work"]);

function itemEvent(it) {
  if (!Number.isInteger(it.year) || it.cat === "number" || it.cat === "term") return null;
  const a = ansText(it);
  let t, sub = "";
  if (EVENTY.has(it.cat)) {
    if (it.cat === "date" || YEAR_RE.test(a)) { if (!it.label) return null; t = mask(it.label); }
    else { t = mask(a); sub = it.label ? mask(it.label) : ""; }
  } else {
    if (!it.label) return null;
    t = mask(it.label); sub = mask(a);
  }
  t = cap(t);
  if (!t || t.length < 4 || YEAR_RE.test(t) || YEAR_RE.test(sub)) return null;
  if (norm(sub) === norm(t)) sub = "";
  return { key: "i:" + it.id, y: it.year, yl: String(it.year), t, sub, id: it.id, deck: it.deck };
}
const ITEM_EVENTS = POOL.map(itemEvent).filter(Boolean);

let CURATED = [];   // [{ id, title, deck, events:[…] }]
async function loadCurated() {
  let raw = [];
  try { const m = await import("../../data/timelines.js?v=2.0.0-dev.1"); raw = m.default || m.TIMELINES || []; } catch { raw = []; }
  if (!Array.isArray(raw)) raw = [];
  CURATED = raw.map((tl, n) => {
    const evs = (tl.events || []).map((e, x) => {
      const arr = Array.isArray(e);
      const yRaw = arr ? e[0] : (e.y ?? e.year);
      const tRaw = arr ? e[1] : (e.t ?? e.text ?? e.label);
      const idRaw = arr ? e[2] : (e.item ?? (Array.isArray(e.items) ? e.items[0] : null));
      const m = YEAR_RE.exec(String(yRaw ?? "")); if (!m || !tRaw) return null;
      const it = idRaw ? BY_ID[idRaw] : null;
      if (idRaw && !playable(it)) return null;            // unclear / unscored items stay out of scored games
      const t = cap(mask(tRaw)); if (!t || t.length < 4) return null;
      return { key: `t:${tl.id || n}:${x}`, y: +m[1], yl: String(yRaw), t, sub: "", id: it ? it.id : null, deck: it ? it.deck : tl.deck };
    }).filter(Boolean);
    const decks = evs.map(e => e.deck).filter(Boolean);
    const deck = tl.deck || (decks.length ? decks.sort((a, b) => decks.filter(x => x === b).length - decks.filter(x => x === a).length)[0] : null);
    return { id: tl.id || "tl" + n, title: tl.title || "Timeline", deck, events: evs };
  }).filter(tl => new Set(tl.events.map(e => e.y)).size >= PER);
}

function sourcesFor(deck) {
  const src = [];
  for (const tl of CURATED) if (deck === "all" || tl.deck === deck) src.push({ title: tl.title, curated: true, events: tl.events });
  for (const d of DECK_IDS) {
    if (deck !== "all" && d !== deck) continue;
    const evs = ITEM_EVENTS.filter(e => e.deck === d);
    if (new Set(evs.map(e => e.y)).size >= PER) src.push({ title: deckFull(d), events: evs });
  }
  return src;
}
const avail = deck => sourcesFor(deck).length > 0;

/** 5 boards; each from one source; distinct years on a board; no event reused while unused ones remain */
function buildBoards(deck, rng) {
  const srcs = sourcesFor(deck); if (!srcs.length) return null;
  const used = new Set(), boards = [];
  const curated = rng.shuffle(srcs.filter(s => s.curated)), plain = rng.shuffle(srcs.filter(s => !s.curated));
  let ci = 0, pi = 0;
  for (let i = 0; boards.length < BOARDS && i < BOARDS * 4; i++) {
    const s = curated.length && (!plain.length || i % 2 === 0) ? curated[ci++ % curated.length] : plain[pi++ % plain.length];
    const w = e => (e.id && BY_ID[e.id] ? weightOf(BY_ID[e.id]) : 3) * (used.has(e.key) ? .02 : 1);
    const cand = weightedOrder(s.events, rng, w);
    const years = new Set(), texts = new Set(), ids = new Set(), pick = [];
    for (const e of cand) {
      if (pick.length >= PER) break;
      if (years.has(e.y) || texts.has(norm(e.t)) || (e.id && ids.has(e.id))) continue;
      years.add(e.y); texts.add(norm(e.t)); if (e.id) ids.add(e.id); pick.push(e);
    }
    if (pick.length < PER) continue;
    pick.forEach(e => used.add(e.key));
    let rows = rng.shuffle(pick);
    const sorted = pick.slice().sort((a, b) => a.y - b.y);
    for (let t = 0; t < 6 && rows.every((r, i) => r === sorted[i]); t++) rows = rng.shuffle(pick);
    if (rows.every((r, i) => r === sorted[i])) rows = sorted.slice().reverse();
    boards.push({ title: s.title, rows, sorted });
  }
  return boards.length ? boards : null;
}

/* ---------------------------------------------------------------- page */
export async function render(el, ctx) {
  await Promise.all([ensureCss(), loadCurated()]);
  const pre = prefs("timeline");
  let deck = (ctx.query && ctx.query.get("deck")) || pre.deck || "all";
  if (deck !== "all" && (!DECK_IDS.includes(deck) || !avail(deck))) deck = "all";
  const cleanup = [];
  const clean = () => { for (const f of cleanup.splice(0)) { try { f(); } catch {} } };
  el.innerHTML = gameHead("Timeline", "Put each board in order, earliest at the top. You score a point for every pair of neighbors you get right.") + `<div id="g-body"></div>`;
  const body = el.querySelector("#g-body");
  const bestKey = () => `timeline:${deck}`;

  function setup() {
    clean();
    body.innerHTML = "";
    const card = h("section", { class: "card g-setup", "aria-label": "Game setup" });
    const bestLine = h("p", { class: "g-best-line" });
    const upd = () => { const b = store.best(bestKey()); bestLine.innerHTML = `${icon("trophy", { size: "sm" })}<span>${esc(deckShort(deck))} — ${b != null ? `Best: ${b} / ${BOARDS * (PER - 1)}` : "No best score yet"}</span>`; };
    card.append(deckSeg({ value: deck, avail, onChange: d => { deck = d; prefs("timeline", { deck }); upd(); } }), bestLine);
    upd();
    const go = h("button", { class: "btn btn-primary btn-lg", type: "button", html: `${icon("start", { size: "sm" })}Start <kbd>Enter</kbd>` });
    go.addEventListener("click", play);
    card.append(h("div", { class: "row mt4" }, go));
    card.append(h("p", { class: "faint small mt3 mb0" }, "Drag rows, or use the arrow buttons. Keyboard: Tab to a row, Alt+↑/↓ moves it, Enter checks the board."));
    body.append(card);
    cleanup.push(onKeys(e => { if (e.key === "Enter" && (e.target === document.body || e.target.tagName === "H1")) { e.preventDefault(); go.click(); } }));
  }

  function play() {
    clean();
    const rng = makeRng(Date.now() ^ Math.floor(Math.random() * 1e9));
    const boards = buildBoards(deck, rng);
    if (!boards) { body.innerHTML = `<div class="notice notice-warn">${icon("alert")}<div>Not enough dated events here. Pick another deck.</div></div>`; setTimeout(setup, 1800); return; }
    const total = boards.length * (PER - 1);
    let b = 0, score = 0, t0 = performance.now(), over = false;
    const res = new Map(), misses = [], allIds = [];
    let off = null;

    body.innerHTML = `
      <div class="g-bar" role="group" aria-label="Score">
        ${stat("Board", `1 / ${boards.length}`, "g-stat-board")}${stat("Score", `0 / ${total}`, "g-stat-score")}${stat("Time", "0:00", "g-stat-time")}
        <span class="grow"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="g-new" aria-label="Restart">${icon("refresh", { size: "sm" })}<span class="g-btn-l">Restart</span></button>
      </div>
      <div id="g-board"></div>`;
    body.querySelector("#g-new").addEventListener("click", () => { over = true; play(); });
    const boardV = body.querySelector(".g-stat-board .g-stat-v"), scoreV = body.querySelector(".g-stat-score .g-stat-v"), timeV = body.querySelector(".g-stat-time .g-stat-v");
    const tick = setInterval(() => { if (!over) timeV.textContent = fmtTenths(performance.now() - t0).replace(/\.\d$/, ""); }, 250);
    cleanup.push(() => clearInterval(tick), () => { over = true; }, () => off && off());
    const host = body.querySelector("#g-board");

    function showBoard() {
      if (off) { off(); off = null; }
      const bd = boards[b];
      let rows = bd.rows.slice();
      if (window.__AES_DEBUG) window.__AES_DEBUG.timeline = { answer: bd.sorted.map(r => r.key), years: bd.sorted.map(r => r.y) };   // test hook only
      boardV.textContent = `${b + 1} / ${boards.length}`;
      host.innerHTML = `<div class="g-tl-head"><span class="eyebrow mb0">${esc(bd.title)}</span><span class="faint small">Earliest at the top</span></div>`;
      const ol = h("ol", { class: "g-tl", "aria-label": `Board ${b + 1}: events, earliest at the top` });
      host.append(ol);
      const bar = h("div", { class: "g-actions" });
      const check = h("button", { class: "btn btn-primary btn-lg", type: "button", html: `${icon("check", { size: "sm" })}Check <kbd>Enter</kbd>` });
      bar.append(check); host.append(bar);
      let focusK = null;
      function draw(keep) {
        ol.innerHTML = "";
        rows.forEach((r, i) => {
          const up = h("button", { class: "btn btn-ghost btn-icon g-mv", type: "button", "aria-label": `Move “${r.t}” up`, disabled: i === 0 ? true : null, html: icon("arrow-up", { size: "sm" }) });
          const dn = h("button", { class: "btn btn-ghost btn-icon g-mv", type: "button", "aria-label": `Move “${r.t}” down`, disabled: i === rows.length - 1 ? true : null, html: icon("arrow-down", { size: "sm" }) });
          up.addEventListener("click", () => move(i, -1, up)); dn.addEventListener("click", () => move(i, 1, dn));
          const li = h("li", { class: "g-row", tabindex: "0", "data-k": r.key, "aria-label": `${i + 1}. ${r.t}${r.sub ? " — " + r.sub : ""}. Alt plus up or down arrow moves it.` },
            h("span", { class: "g-grip", "aria-hidden": "true" }),
            h("span", { class: "g-pos tnum", "aria-hidden": "true" }, String(i + 1)),
            h("span", { class: "g-txt" }, h("span", { class: "g-txt-t" }, r.t), r.sub ? h("span", { class: "g-txt-s" }, r.sub) : null),
            h("span", { class: "g-mvs" }, up, dn));
          li.addEventListener("focus", () => { focusK = r.key; });
          ol.append(li);
        });
        if (keep && focusK) { const n = ol.querySelector(`[data-k="${CSS.escape(focusK)}"]`); n && n.focus(); }
      }
      function move(i, dir, btn) {
        const j = i + dir; if (j < 0 || j >= rows.length) return;
        [rows[i], rows[j]] = [rows[j], rows[i]];
        focusK = rows[j].key; draw(false);
        // keep focus on the same control (button) when it still exists, else the row
        const li = ol.querySelector(`[data-k="${CSS.escape(focusK)}"]`);
        if (btn) { const bs = li.querySelectorAll(".g-mv"); const nb = bs[dir < 0 ? 0 : 1]; (nb && !nb.disabled ? nb : li).focus(); } else li.focus();
        announce(`${rows[j].t} moved to position ${j + 1}`);
      }
      draw(false);

      /* drag (mouse + touch) — pointer captured on the list, rows move in the DOM as you pass midpoints */
      let drag = null;
      ol.addEventListener("pointerdown", e => {
        if (e.button !== 0 || e.target.closest("button")) return;
        const li = e.target.closest(".g-row"); if (!li || !ol.contains(li) || ol.classList.contains("is-checked")) return;
        drag = { li, k: li.dataset.k, y0: e.clientY, base: 0, on: false, id: e.pointerId };
        try { ol.setPointerCapture(e.pointerId); } catch {}
      });
      ol.addEventListener("pointermove", e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dy = e.clientY - drag.y0;
        if (!drag.on) { if (Math.abs(dy) < 6) return; drag.on = true; drag.li.classList.add("is-drag"); ol.classList.add("is-dragging"); }
        e.preventDefault();
        const li = drag.li;
        const prev = li.previousElementSibling, next = li.nextElementSibling;
        const r = li.getBoundingClientRect(), mid = r.top + r.height / 2;
        if (prev && e.clientY < prev.getBoundingClientRect().top + prev.getBoundingClientRect().height / 2) {
          const hgt = prev.getBoundingClientRect().height + 8;
          ol.insertBefore(li, prev); drag.y0 -= hgt;
        } else if (next && e.clientY > next.getBoundingClientRect().top + next.getBoundingClientRect().height / 2) {
          const hgt = next.getBoundingClientRect().height + 8;
          ol.insertBefore(next, li); drag.y0 += hgt;
        }
        li.style.transform = `translateY(${e.clientY - drag.y0}px)`;
      });
      const endDrag = e => {
        if (!drag || (e && e.pointerId !== drag.id)) return;
        const d = drag; drag = null;
        try { ol.releasePointerCapture(d.id); } catch {}
        if (!d.on) { d.li.focus(); return; }
        const keys = [...ol.querySelectorAll(".g-row")].map(x => x.dataset.k);
        rows = keys.map(k => rows.find(r => r.key === k));
        focusK = d.k; draw(true);
        const at = keys.indexOf(d.k);
        announce(`${rows[at].t} moved to position ${at + 1}`);
      };
      ol.addEventListener("pointerup", endDrag);
      ol.addEventListener("pointercancel", endDrag);
      ol.addEventListener("lostpointercapture", endDrag);

      let checked = false;
      function doCheck() {
        if (checked) return; checked = true;
        const pos = new Map(bd.sorted.map((r, i) => [r.key, i]));
        const linkOk = rows.slice(0, -1).map((r, i) => pos.get(rows[i + 1].key) === pos.get(r.key) + 1);
        const pts = linkOk.filter(Boolean).length; score += pts;
        scoreV.textContent = `${score} / ${total}`;
        // per event: right if in its exact place or every neighbor link it has is right
        rows.forEach((r, i) => {
          const links = [i > 0 ? linkOk[i - 1] : null, i < rows.length - 1 ? linkOk[i] : null].filter(x => x !== null);
          const ok = pos.get(r.key) === i || links.every(Boolean);
          if (r.id) { allIds.push(r.id); res.set(r.id, (res.get(r.id) ?? true) && ok); }
          if (!ok) misses.push({ id: r.id, q: r.t + (r.sub ? ` — ${r.sub}` : ""), a: `${r.yl} · place ${pos.get(r.key) + 1} of ${rows.length}`, yours: `place ${i + 1}` });
        });
        // reveal
        ol.classList.add("is-checked");
        ol.innerHTML = "";
        rows.forEach((r, i) => {
          const right = pos.get(r.key) === i;
          ol.append(h("li", { class: `g-row is-done ${right ? "is-right" : "is-wrong"}` },
            h("span", { class: "g-pos tnum", "aria-hidden": "true" }, String(i + 1)),
            h("span", { class: "g-txt" }, h("span", { class: "g-txt-t" }, r.t), r.sub ? h("span", { class: "g-txt-s" }, r.sub) : null),
            h("span", { class: "g-year tnum" }, r.yl),
            h("span", { class: "sr-only" }, right ? " — right place" : ` — belongs at ${pos.get(r.key) + 1}`)));
          if (i < rows.length - 1) {
            const ok = linkOk[i];
            ol.append(h("li", { class: `g-link ${ok ? "ok" : "bad"}`, "aria-label": ok ? "Neighbors right" : "Not neighbors", html: `${icon(ok ? "check" : "x", { size: "sm" })}<span>${ok ? "neighbors" : "not neighbors"}</span>` }));
          }
        });
        if (pts < PER - 1) {
          host.append(h("div", { class: "g-correct", html: `<div class="eyebrow">Correct order</div><ol>${bd.sorted.map(r => `<li><span class="g-year tnum">${esc(r.yl)}</span> ${esc(r.t)}</li>`).join("")}</ol>` }));
        }
        const last = b >= boards.length - 1;
        check.innerHTML = `${icon(last ? "trophy" : "arrow-right", { size: "sm" })}${last ? "See results" : "Next board"} <kbd>Enter</kbd>`;
        const head = host.querySelector(".g-tl-head");
        head.append(h("span", { class: `badge ${pts === PER - 1 ? "badge-ok" : "badge-t3"} g-pts` }, pts === PER - 1 ? `Perfect · +${pts}` : `+${pts} of ${PER - 1}`));
        announce(`${pts} of ${PER - 1} neighbors right. Score ${score} of ${total}.`);
        check.focus();
      }
      function next() {
        // record this board's items as soon as it's checked (assist: ordering is "produced with help")
        if (b >= boards.length - 1) return finish();
        b++; showBoard();
      }
      check.addEventListener("click", () => checked ? next() : doCheck());
      off = onKeys(e => {
        if (over) return;
        const row = document.activeElement && document.activeElement.closest && document.activeElement.closest(".g-row");
        if (!checked && row && ol.contains(row)) {
          const i = rows.findIndex(r => r.key === row.dataset.k);
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); move(i, e.key === "ArrowUp" ? -1 : 1); return; }
          if (!e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); const n = ol.children[i + (e.key === "ArrowUp" ? -1 : 1)]; n && n.focus(); return; }
        }
        if (e.key === "Enter") {
          const t = e.target; if (t && /^(A|BUTTON)$/.test(t.tagName) && t !== check) return;
          e.preventDefault(); check.click();
        }
      });
      setTimeout(() => { const f = ol.querySelector(".g-row"); f && f.focus({ preventScroll: true }); }, 60);
    }

    function finish() {
      over = true; clearInterval(tick); if (off) { off(); off = null; }
      const secs = Math.round((performance.now() - t0) / 1000);
      recordResults(res, { grade: "assist", type: "order" });
      const prev = store.best(bestKey());
      const newBest = store.setBest(bestKey(), score);
      const xp = finishXp("timeline", newBest && prev != null);
      clean();
      cleanup.push(showResults(body, {
        game: "timeline", heading: score === total ? "Perfect timeline!" : "Timeline done",
        big: `${score} / ${total}`, bigLabel: `neighbors right · ${boards.length} boards · ${fmtTenths(secs * 1000).replace(/\.\d$/, "")}`,
        newBest: newBest && prev != null, perfect: score === total,
        bestText: prev != null ? `Best: ${Math.max(prev, score)} / ${total}` : "First time — that's your best",
        xp, chips: [deckShort(deck)], misses, ids: allIds, onAgain: play,
      }));
    }
    showBoard();
  }

  setup();
  return clean;
}
export default { title, render };
export const _t = { buildBoards, loadCurated, ITEM_EVENTS, avail, mask, itemEvent };  // test hooks
