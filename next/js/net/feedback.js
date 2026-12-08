// js/net/feedback.js — Feedback button, "Disagree?", report a username. Owner: B1.  (PLAN §2.5, §5.4)
//
//   send(payload) → { ok:true, id } once stored server-side; throws NetError when it can't (offline, rate_limited, …) —
//        the caller (F1 modals.js) then queues the payload in localStorage["aes150.m2.outbox"] and retries on the next visit.
//        Payload (F1 shape): { kind:"wrong"|"bug"|"idea"|"other"|"disagree"|"report_user"|"content"|"feedback",
//                              itemId, exercise, shownAnswer, proposed, message, alsoCorrect, contact, page }
//        Works without a username: an anonymous session is created on first use (PLAN §5.2 lazy sign-in).
//        Permanent validation errors (bad_kind, empty, bad_input) resolve { ok:false, dropped } so a bad entry can't clog the outbox.
//   sendOrQueue(payload) → "sent" | "queued"        queue(payload)      flush() → number sent   (same outbox format as F1)
//   disagreeCounts() → { [itemId]: n }   open "Disagree?" reports per item (cached 10 min; {} when offline)
import { rpc, available, requireFeature, NetError, ls } from "./supa.js?v=2.0.0-dev.3";
import { VERSION } from "../config.js?v=2.0.0-dev.3";

export const OUTBOX = "aes150.m2.outbox";
const DC_KEY = "aes150.m2.dcounts";
const PERMANENT = new Set(["bad_kind", "empty", "bad_input"]);
const KINDS = new Set(["feedback", "wrong", "bug", "idea", "other", "content", "disagree", "report_user"]);

function toServer(p = {}) {
  const kind = KINDS.has(p.kind) ? p.kind : "other";
  const s = v => (v == null || v === "" ? null : String(v));
  return {
    kind,
    item_id: s(p.itemId ?? p.item_id),
    exercise: s(typeof p.exercise === "object" && p.exercise ? p.exercise.type : p.exercise),
    shown_answer: s(p.shownAnswer ?? p.shown_answer),
    proposed: s(p.proposed),
    also_correct: typeof (p.alsoCorrect ?? p.also_correct) === "boolean" ? (p.alsoCorrect ?? p.also_correct) : null,
    message: s(p.message),
    contact: s(p.contact),
    page: s(p.page ?? (typeof location !== "undefined" ? location.hash : "")),
    app_version: VERSION,
    ua: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : null,
  };
}

export async function send(payload) {
  if (!available()) throw new NetError("unavailable", "Feedback can't be sent right now");
  await requireFeature("feedback");
  try {
    const id = await rpc("submit_feedback", { p: toServer(payload) }, { auth: "session", timeout: 8000 });
    if (payload && payload.kind === "disagree" && payload.itemId) bumpLocalCount(payload.itemId);
    return { ok: true, id };
  } catch (e) {
    if (PERMANENT.has(e.code)) { console.warn("feedback dropped:", e.code, payload); return { ok: false, dropped: e.code }; }
    throw e;
  }
}

/* ---------------- outbox (same format as F1's modals.js: array of payloads with ts) ---------------- */
const readOutbox = () => { const a = ls.get(OUTBOX); return Array.isArray(a) ? a : []; };
const writeOutbox = a => ls.set(OUTBOX, a.length ? a.slice(-50) : null);
export function queue(payload) { const a = readOutbox(); a.push({ ...payload, ts: Date.now() }); writeOutbox(a); }
export function outboxCount() { return readOutbox().length; }
export async function sendOrQueue(payload) {
  try { await send(payload); return "sent"; } catch { queue(payload); return "queued"; }
}
let flushing = null;
export function flush() {
  if (flushing) return flushing;
  flushing = (async () => {
    const a = readOutbox(); if (!a.length || !available()) return 0;
    let sent = 0; const left = [];
    for (let i = 0; i < a.length; i++) {
      try { await send(a[i]); sent++; }
      catch (e) { left.push(...a.slice(i)); break; }     // stop at the first failure (offline / rate limited); keep order
    }
    // entries added meanwhile by another call are kept
    const now = readOutbox(); const extra = now.slice(a.length);
    writeOutbox([...left, ...extra]);
    return sent;
  })().finally(() => { flushing = null; });
  return flushing;
}

/* ---------------- "N people have questioned this answer" ---------------- */
let dcMem = ls.get(DC_KEY);
function bumpLocalCount(itemId) {
  if (dcMem && dcMem.v) { dcMem.v[itemId] = (dcMem.v[itemId] || 0) + 1; ls.set(DC_KEY, dcMem); }
}
export async function disagreeCounts({ fresh = false } = {}) {
  if (!available()) return {};
  if (!fresh && dcMem && Date.now() - dcMem.at < 10 * 60e3) return dcMem.v || {};
  try {
    const v = await rpc("disagree_counts", {}, { auth: "none" });
    dcMem = { at: Date.now(), v: v || {} }; ls.set(DC_KEY, dcMem);
    return dcMem.v;
  } catch { return (dcMem && dcMem.v) || {}; }
}

export default { send, sendOrQueue, queue, flush, outboxCount, disagreeCounts };
