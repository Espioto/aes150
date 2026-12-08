// js/net/social.js — leaderboard, profile cards, friends, inbox poller. Owner: B1.  (PLAN §5.4, §6.2)
//
//   leaderboard({ scope:"all"|"friends", metric:"mastery"|"mastered"|"xp", limit, fresh }) →
//        { rows:[{ rank, username, mastered, xp, streak, is_me, is_friend, active }], me:{ rank,… }|null, total }   (cached 60 s)
//   card(username) → { username, mastered, xp, streak, decks, best, active, is_me, friend:"none"|"friends"|"incoming"|"outgoing", signed_in } | null
//   friends() → [{ username, mastered, xp, streak, active, last_seen, state:"friends"|"incoming"|"outgoing" }]
//   request(username) → "pending" | "friends"        respond(username, accept) → "friends" | "none" | "removed"
//   remove(username) → "removed"                     reportUser(username, reason) → true
//   inbox.start(cb) → stop()     cb({ requests:[username], invites:[{ code, mode, from, at }] }) every 30 s while the tab is visible
//   inbox.peek() → last inbox (sync)
import { rpc, available, hasSession, requireFeature, NetError, ls } from "./supa.js?v=2.0.0-dev.1";

const lbCache = new Map();
const norm = m => (m === "xp" ? "xp" : "mastery");

export async function leaderboard({ scope = "all", metric = "mastery", limit = 50, fresh = false } = {}) {
  await requireFeature("leaderboard");
  const key = `${scope}|${norm(metric)}|${limit}|${hasSession() ? 1 : 0}`;
  const c = lbCache.get(key);
  if (!fresh && c && Date.now() - c.at < 60e3) return c.v;
  if (scope === "friends" && !hasSession()) return { rows: [], me: null, total: 0, scope, metric: norm(metric) };
  const v = await rpc("leaderboard", { p_scope: scope, p_metric: norm(metric), p_limit: limit }, { auth: "optional" });
  const out = { rows: (v && v.rows) || [], me: (v && v.me) || null, total: (v && v.total) || 0, scope, metric: norm(metric) };
  lbCache.set(key, { at: Date.now(), v: out });
  return out;
}
export function clearCache() { lbCache.clear(); }

export async function card(username) {
  if (!username) return null;
  return rpc("profile_card", { p_username: String(username) }, { auth: "optional" });
}

export async function friends() {
  await requireFeature("friends");
  if (!hasSession()) return [];
  const v = await rpc("friends", {}, { auth: "optional" });
  return Array.isArray(v) ? v : [];
}

export async function request(username) {
  await requireFeature("friends");
  const r = await rpc("friend_request", { p_username: String(username || "").trim() }, { auth: "session" });
  clearCache(); return r;
}
export async function respond(username, accept) {
  await requireFeature("friends");
  const r = await rpc("friend_respond", { p_username: String(username), p_accept: !!accept }, { auth: "session" });
  clearCache(); return r;
}
export const remove = username => respond(username, false);

export async function reportUser(username, reason = "") {
  const fb = await import("./feedback.js?v=2.0.0-dev.1");
  await fb.send({ kind: "report_user", message: `Report username "${username}"${reason ? ": " + reason : ""}`, page: location.hash || "" });
  return true;
}

/* ---------------- inbox poller (one timer shared by all subscribers) ---------------- */
const subs = new Set();
let timer = null, last = ls.get("aes150.m2.inbox") || { requests: [], invites: [] }, running = false;
async function poll() {
  if (running || !subs.size) return;
  if (typeof document !== "undefined" && document.hidden) return;
  if (!available() || !hasSession()) return;
  running = true;
  try {
    const v = await rpc("inbox", {}, { auth: "optional" });
    if (v) { last = { requests: v.requests || [], invites: v.invites || [] }; ls.set("aes150.m2.inbox", last); for (const fn of [...subs]) { try { fn(last); } catch (e) { console.warn(e); } } }
  } catch { /* offline: keep the last value, try again next tick */ }
  finally { running = false; }
}
function onVis() { if (!document.hidden) poll(); }
export const inbox = {
  start(cb) {
    if (typeof cb === "function") subs.add(cb);
    if (!timer) {
      timer = setInterval(poll, 30e3);
      document.addEventListener("visibilitychange", onVis);
    }
    setTimeout(poll, 50);
    return () => inbox.stop(cb);
  },
  stop(cb) {
    if (cb) subs.delete(cb); else subs.clear();
    if (!subs.size && timer) { clearInterval(timer); timer = null; document.removeEventListener("visibilitychange", onVis); }
  },
  peek() { return last; },
  poll,
};

export { NetError };
export default { leaderboard, card, friends, request, respond, remove, reportUser, inbox, clearCache };
