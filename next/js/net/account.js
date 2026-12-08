// js/net/account.js — usernames, recovery codes, devices. Owner: B1.  (PLAN §5.2, §6.2)
//
//   me({ fresh }) → { id, username, mastered, xp, is_admin, … } | null     null = no session or no username (never throws offline:
//                                                                           returns the cached profile instead)
//   cached() → same, sync (last known; for instant UI)
//   claim(name) → { username, code, profile }        code = "XXXX-XXXX-XXXX" (shown once)
//   recover(name, code) → { username, profile }       throws NetError bad_code | rate_limited (also when the account is locked)
//   rename(name) → { username, profile }              throws rename_cooldown (1 per 24 h)
//   newCode() → { code }      signOut()      nameStatus(name) → "ok"|"taken"|"blocked"|"reserved"|"format"
//   on("change", fn) → unsubscribe                    fired after claim / recover / rename / signOut / a changed me()
// Errors are NetError with codes F1 maps to text: name_taken, name_format, name_blocked, name_reserved, rate_limited,
// bad_code, already_claimed, rename_cooldown, offline, timeout, unavailable.
import { rpc, available, hasSession, signOutLocal, NetError, ls } from "./supa.js?v=2.0.0-dev.3";

const ME_KEY = "aes150.m2.me";
const L = new Set();
let mem = ls.get(ME_KEY);            // { at, v }
let inflight = null;

export function on(evt, fn) { if (evt !== "change") return () => {}; L.add(fn); return () => L.delete(fn); }
function emit(v) { for (const fn of [...L]) { try { fn(v); } catch (e) { console.warn(e); } } }
const same = (a, b) => JSON.stringify(a && [a.id, a.username, a.is_admin, a.banned]) === JSON.stringify(b && [b.id, b.username, b.is_admin, b.banned]);
function setMe(v, { silent = false } = {}) {
  const old = mem && mem.v;
  mem = { at: Date.now(), v: v || null };
  ls.set(ME_KEY, v ? mem : null);
  if (!silent && !same(old, v)) emit(v || null);
  return v || null;
}

export function cached() { return (available() && hasSession() && mem && mem.v) || null; }

export async function me({ fresh = false } = {}) {
  if (!available() || !hasSession()) { if (mem && mem.v) setMe(null); return null; }
  if (!fresh && mem && mem.v !== undefined && Date.now() - mem.at < 60e3) return mem.v;
  if (!inflight) {
    inflight = rpc("me", {}, { auth: "optional" })
      .then(v => setMe(v && v.username ? v : null))
      .catch(e => { if (e.code === "forbidden" || e.code === "auth_expired") return setMe(null); return (mem && mem.v) || null; })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function isAdmin() { const v = cached(); return !!(v && v.is_admin); }

const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export async function nameStatus(name) {
  if (!NAME_RE.test(name || "")) return "format";
  return rpc("name_status", { p_name: name }, { auth: "none" });
}

export async function claim(name) {
  name = String(name || "").trim();
  if (!NAME_RE.test(name)) throw new NetError("name_format", "Letters, numbers and _ only");
  let r;
  try { r = await rpc("claim_username", { p_name: name }, { auth: "session", timeout: 8000 }); }
  catch (e) {
    if (e.code === "already_claimed") { const cur = await me({ fresh: true }); if (cur) return { username: cur.username, code: "", profile: cur, already: true }; }
    throw e;
  }
  const profile = r && r.profile;
  setMe(profile);
  resetSyncBaseline(profile);
  return { username: profile.username, code: r.recovery_code, recovery_code: r.recovery_code, profile };
}

export async function recover(name, code) {
  name = String(name || "").trim();
  const clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!NAME_RE.test(name) || clean.length !== 12) throw new NetError("bad_code", "That username and code don't match");
  const r = await rpc("recover", { p_name: name, p_code: clean }, { auth: "session", timeout: 8000 });
  if (!r || !r.ok) {
    if (r && r.error === "locked") throw new NetError("rate_limited", "Too many wrong codes for this username — try again in an hour", { locked: true });
    throw new NetError("bad_code", "That username and code don't match");
  }
  setMe(r.profile);
  resetSyncBaseline(r.profile);
  return { username: r.profile.username, profile: r.profile };
}

export async function rename(name) {
  name = String(name || "").trim();
  if (!NAME_RE.test(name)) throw new NetError("name_format", "Letters, numbers and _ only");
  const p = await rpc("rename_username", { p_name: name }, { auth: "session" });
  setMe(p);
  return { username: p.username, profile: p };
}

export async function newCode() {
  const c = await rpc("new_recovery_code", {}, { auth: "session" });
  return { code: c };
}

export async function signOut() {
  if (hasSession()) { try { await rpc("sign_out_device", {}, { auth: "optional" }); } catch (e) { if (e.code !== "forbidden") throw e; } }
  await signOutLocal();
  ls.set("aes150.m2.sync", null);
  setMe(null);
}

// sync.js keeps { pid, sentXp } so XP is reported once per profile; a newly linked profile starts from 0.
function resetSyncBaseline(profile) {
  const s = ls.get("aes150.m2.sync");
  if (!s || s.pid !== (profile && profile.id)) ls.set("aes150.m2.sync", { pid: profile && profile.id, sentXp: 0 });
}

// stats → leaderboard: start the reporter whenever this browser has a username (no wiring needed in main.js)
function startSync() { import("./sync.js?v=2.0.0-dev.3").then(m => m.start()).catch(() => {}); }
on("change", v => { if (v && v.username) startSync(); });
if (typeof window !== "undefined" && cached()) setTimeout(startSync, 3000);

// keep tabs in sync: another tab claimed / signed out
if (typeof window !== "undefined") {
  window.addEventListener("storage", e => {
    if (e.key === ME_KEY) { const v = ls.get(ME_KEY); const old = mem && mem.v; mem = v || { at: 0, v: null }; if (!same(old, mem.v)) emit(mem.v); }
  });
}

export default { me, cached, claim, recover, rename, newCode, signOut, on, isAdmin, nameStatus };
