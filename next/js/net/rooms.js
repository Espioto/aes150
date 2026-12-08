// js/net/rooms.js — multiplayer rooms: DB lookup + Supabase Realtime Broadcast/Presence. Owner: B1 (M1 may take it over).
// PLAN §4.6, §5.6, §6.2.
//
//   create(mode:"race"|"raid", settings) → code (5 chars)          needs a username
//   get(code) → { code, mode, settings, status, host, created_at } | null
//   setStatus(code, "open"|"playing"|"done") → boolean (host only)
//   invite(code, username) → true                                   friends only (NetError not_friends / no_room)
//   join(code, { onPresence(players), onMsg(event, payload, from), onStatus(status) }) → Promise<Room>
//     Room = { code, room, me:{ id, username }, send(event, payload), track(state), setReady(bool), players(), isHost(), hostId(), leave() }
//     players() → [{ id, u, ready, online_at }] sorted by presence key; isHost() = I am the room creator, or (creator absent)
//     I have the lowest presence key. send() is throttled to 5 messages/s (queued, never dropped) and messages must be < 1 KB.
//     onStatus: "joined" | "error" | "closed" | "full"
// Channel "room:<CODE>", broadcast { self:false }, presence key = profile id, presence payload { u, ready }.
import { rpc, client, requireFeature, NetError } from "./supa.js";
import { me as getMe } from "./account.js";

const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
export const normCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);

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
  const room = await get(c);
  if (!room) throw new NetError("no_room", "No room with that code");
  const me = await getMe({ fresh: true });
  if (!me || !me.username) throw new NetError("no_profile", "Pick a username first");
  const sb = await client();
  const ch = sb.channel(`room:${c}`, { config: { broadcast: { self: false, ack: false }, presence: { key: me.id } } });
  let state = { u: me.username, ready: false };
  let closed = false;

  const players = () => {
    const ps = ch.presenceState();
    return Object.keys(ps).sort().map(id => {
      const metas = ps[id] || []; const m = metas[metas.length - 1] || {};
      return { id, u: m.u, ready: !!m.ready, online_at: m.online_at };
    });
  };
  const hostId = () => {
    const ps = players();
    const creator = ps.find(p => p.u && room.host && p.u.toLowerCase() === String(room.host).toLowerCase());
    return creator ? creator.id : (ps[0] && ps[0].id) || null;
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
    if (q.length && !closed) pump = setTimeout(drain, 1000 - (Date.now() - sentAt[0]) + 5);
  };

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => { reject(new NetError("timeout", "Joining the room took too long")); }, 10000);
    ch.subscribe(async (status, err) => {
      if (status === "SUBSCRIBED") {
        clearTimeout(t);
        try { await ch.track({ ...state, online_at: new Date().toISOString() }); } catch {}
        onStatus("joined"); resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        clearTimeout(t);
        const full = err && /too many|limit|capacity/i.test(String(err.message || err));
        onStatus(full ? "full" : "error");
        reject(new NetError(full ? "full" : "unavailable", full ? "Rooms are full right now — try again in a minute" : "Can't connect to the room"));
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
    async track(patch = {}) { state = { ...state, ...patch }; try { await ch.track({ ...state, online_at: new Date().toISOString() }); } catch {} },
    setReady(ready) { return this.track({ ready: !!ready }); },
    players, hostId,
    isHost() { return hostId() === me.id; },
    async leave() {
      closed = true; clearTimeout(pump);
      try { await ch.untrack(); } catch {}
      try { await sb.removeChannel(ch); } catch {}
    },
  };
}

export default { create, get, join, invite, setStatus, normCode };
