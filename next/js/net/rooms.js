// js/net/rooms.js — multiplayer rooms: DB lookup + Supabase Realtime Broadcast/Presence. Owner: M1 (from B1).
// PLAN §4.6, §5.6, §6.2.
//
//   create(mode:"race"|"raid", settings) → code (5 chars)          needs a username
//   get(code) → { code, mode, settings, status, host, created_at } | null
//   setStatus(code, "open"|"playing"|"done") → boolean (room creator only)
//   invite(code, username) → true                                   friends only (NetError not_friends / no_room)
//   join(code, { onPresence(players), onMsg(event, payload, from), onStatus(status) }) → Promise<Room>
//     Room = { code, room, me:{ id, username }, send(event, payload), track(patch), setReady(bool), players(), isHost(), hostId(),
//              adoptHost(id), leave() }
//     players() → [{ id, u, ready, spec, online_at }] sorted by presence key.
//     Host (§5.6) = the room creator; if the host drops, the player with the lowest presence key. The choice is STICKY: once a
//     player is host it stays host while present (so a returning creator does not snatch a running match back). A newly
//     joined client adopts the host named in the host's `sync` message with adoptHost(id).
//     send() is throttled to 5 messages/s (queued, never dropped); messages should be < 1 KB.
//     onStatus: "joined" | "error" | "closed" | "full"
// Channel "room:<CODE>", broadcast { self:false }, presence key = profile id, presence payload { u, ready, spec }.
import { rpc, client, requireFeature, NetError } from "./supa.js?v=2.0.0-dev.1";
import { me as getMe } from "./account.js?v=2.0.0-dev.1";

const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
export const normCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
export const validCode = c => CODE_RE.test(normCode(c));
const FULL_RE = /too many|limit|capacity|quota|exceed|max(imum)? (connections|channels|clients)|rate/i;
export const FULL_TEXT = "Rooms are full right now — try again in a minute";

export async function create(mode = "race", settings = {}) {
  await requireFeature("multiplayer");
  return rpc("room_create", { p_mode: mode, p_settings: settings || {} }, { auth: "session" });
}
export async function get(code) {
  const c = normCode(code);
  if (!CODE_RE.test(c)) return null;
  return rpc("room_get", { p_code: c }, { auth: "none" });
}
export async function setStatus(code, status) {
  return rpc("room_set_status", { p_code: normCode(code), p_status: status }, { auth: "session" });
}
export async function invite(code, username) {
  await requireFeature("multiplayer");
  return rpc("room_invite", { p_code: normCode(code), p_username: String(username) }, { auth: "session" });
}

export async function join(code, { onPresence = () => {}, onMsg = () => {}, onStatus = () => {} } = {}) {
  await requireFeature("multiplayer");
  const c = normCode(code);
  if (!CODE_RE.test(c)) throw new NetError("no_room", "No room with that code");
  const room = await get(c);
  if (!room) throw new NetError("no_room", "No room with that code");
  const me = await getMe({ fresh: true });
  if (!me || !me.username) throw new NetError("no_profile", "Pick a username first");
  const sb = await client();
  // a stale channel for the same topic (e.g. a quick leave + rejoin) would make subscribe() a no-op
  try { for (const old of sb.getChannels()) if (old.topic === `realtime:room:${c}`) await sb.removeChannel(old); } catch {}
  const ch = sb.channel(`room:${c}`, { config: { broadcast: { self: false, ack: false }, presence: { key: me.id } } });
  let state = { u: me.username, ready: false, spec: false };
  let closed = false;
  let sticky = null;

  const players = () => {
    const ps = ch.presenceState();
    return Object.keys(ps).sort().map(id => {
      const metas = ps[id] || []; const m = metas[metas.length - 1] || {};
      return { id, u: m.u, ready: !!m.ready, spec: !!m.spec, online_at: m.online_at };
    }).filter(p => p.u);
  };
  // sticky host: committed when it is the creator, when a sync names it (adoptHost), or after a real handoff
  // (a committed host left). Before anything is committed, a non-creator pick is provisional — so a joiner whose
  // presence list hasn't caught up yet never "becomes" host.
  const hostId = () => {
    const ps = players();
    if (sticky && ps.some(p => p.id === sticky)) return sticky;
    const creator = ps.find(p => p.u && room.host && p.u.toLowerCase() === String(room.host).toLowerCase());
    const pick = creator ? creator.id : (ps[0] && ps[0].id) || null;
    if (creator || sticky) sticky = pick;          // sticky && absent → handoff to the lowest key (deterministic)
    return pick;
  };
  const firePresence = () => { try { onPresence(players()); } catch (e) { console.warn(e); } };
  ch.on("presence", { event: "sync" }, firePresence);
  ch.on("broadcast", { event: "*" }, msg => {
    try { onMsg(msg.event, (msg.payload && msg.payload.d) ?? msg.payload, msg.payload && msg.payload.f); } catch (e) { console.warn(e); }
  });

  // outgoing queue: ≤ 5 messages per second
  const q = []; let sentAt = []; let pump = null;
  const drain = () => {
    pump = null;
    const now = Date.now(); sentAt = sentAt.filter(t => now - t < 1000);
    while (q.length && sentAt.length < 5) {
      const { event, payload } = q.shift(); sentAt.push(Date.now());
      ch.send({ type: "broadcast", event, payload: { d: payload, f: me.id } }).catch(() => {});
    }
    if (q.length && !closed) pump = setTimeout(drain, Math.max(5, 1000 - (Date.now() - sentAt[0]) + 5));
  };

  await new Promise((resolve, reject) => {
    let settled = false;
    const t = setTimeout(() => { settled = true; try { sb.removeChannel(ch); } catch {} reject(new NetError("timeout", "Joining the room took too long — try again")); }, 12000);
    ch.subscribe(async (status, err) => {
      if (status === "SUBSCRIBED") {
        if (settled) return;
        settled = true; clearTimeout(t);
        try { await ch.track({ ...state, online_at: new Date().toISOString() }); } catch {}
        onStatus("joined"); resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        const full = err && FULL_RE.test(String(err.message || err));
        if (!settled) {
          settled = true; clearTimeout(t);
          try { sb.removeChannel(ch); } catch {}
          onStatus(full ? "full" : "error");
          reject(new NetError(full ? "full" : "unavailable", full ? FULL_TEXT : "Can't connect to the room right now — try again"));
        } else if (!closed) onStatus(full ? "full" : "error");
      } else if (status === "CLOSED") { if (!closed) onStatus("closed"); }
    });
  });

  return {
    code: c, room, me: { id: me.id, username: me.username },
    send(event, payload = {}) {
      if (closed) return false;
      const size = JSON.stringify(payload).length;
      if (size > 1000) console.warn(`rooms.send: ${event} payload is ${size} bytes (limit 1 KB)`);
      q.push({ event, payload }); if (!pump) drain();
      return true;
    },
    async track(patch = {}) { state = { ...state, ...patch }; if (closed) return; try { await ch.track({ ...state, online_at: new Date().toISOString() }); } catch {} },
    setReady(ready) { return this.track({ ready: !!ready }); },
    state: () => ({ ...state }),
    players, hostId,
    adoptHost(id) { if (id && players().some(p => p.id === id)) sticky = id; },
    isHost() { return hostId() === me.id; },
    async leave() {
      if (closed) return;
      closed = true; clearTimeout(pump);
      try { await ch.untrack(); } catch {}
      try { await sb.removeChannel(ch); } catch {}
    },
  };
}

export default { create, get, join, invite, setStatus, normCode, validCode, FULL_TEXT };
