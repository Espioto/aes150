// #/room — "Play with friends": create / join a room, lobby, then Quiz Race (mp-race.js) or Boss Raid (mp-raid.js). Owner: M1.
// PLAN §4.6, §5.6.  Routes:
//   #/room                     create a room (mode, decks, questions, likely-only, typing) or join by 5-character code
//   #/room?invite=<username>   same, and the new room invites that friend (Friends / Profile "Invite to a game")
//   #/room?code=<CODE>         prefill the join box
//   #/room/<CODE>              the lobby: presence list with ready states, 4 preset reactions, invite friends, host starts
// The match modules get a small api (see enterGame) and own everything inside the match. Lobby-level wire events:
//   sync {ph:"lobby", h, st, m}  host, every 5 s + on presence change     cfg {st, m}  host changed settings / mode
//   start {game, seed, plan|…, st, r}  host                                lobby {}     host sends everyone back to the lobby
//   react {k:0-3}  anyone
import { FLAGS, SUPABASE_URL } from "../config.js?v=2.0.0-dev.3";
import { DECKS } from "../../data/index.js?v=2.0.0-dev.3";
import * as store from "../store.js?v=2.0.0-dev.3";
import { esc, icon, toast, copyText, emptyState, announce } from "../ui/components.js?v=2.0.0-dev.3";

export const title = "Play with friends";
export const MODES = {
  race: { name: "Quiz Race", kind: "Versus", min: 2, max: 8, blurb: "Everyone gets the same 10 questions at the same time. Fast right answers score more." },
  raid: { name: "Boss Raid", kind: "Co-op", min: 2, max: 4, blurb: "Team up against one boss. Each of you answers your own weak and due questions; right answers hit, wrong ones cost a shared heart." },
};
export const REACTIONS = ["Nice one", "Good luck", "So close", "GG"];
export const shortId = id => String(id || "").slice(0, 8);
const DEFAULTS = { decks: [], n: 10, likely: false, typing: false };
const LOBBY_SYNC_MS = 5000;

/* ---------------------------------------------------------------- styles (scoped .mp-*; dark tokens only) */
export function ensureStyle() {
  if (document.getElementById("mp-style")) return;
  const s = document.createElement("style");
  s.id = "mp-style";
  s.textContent = `
.mp { display: grid; gap: var(--s4); max-width: 920px; }
.mp-grid2 { display: grid; gap: var(--s4); grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); align-items: start; }
.mp-code { font-family: var(--mono); font-size: 2rem; letter-spacing: .18em; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }
.mp-codebox { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3); justify-content: space-between; }
.mp-codein { font-family: var(--mono); text-transform: uppercase; letter-spacing: .2em; font-size: 1.2rem; max-width: 12ch; }
.mp-players { display: grid; gap: 6px; }
.mp-player { position: relative; display: flex; align-items: center; gap: var(--s3); padding: 8px 12px; min-height: 48px; border: 1px solid var(--border); border-radius: var(--r); background: var(--surface); }
.mp-player .grow { min-width: 0; overflow-wrap: anywhere; }
.mp-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--text-3); flex: none; }
.mp-dot.on { background: var(--ok); }
.mp-bubble { position: absolute; right: 10px; top: -12px; background: var(--surface-3, var(--surface-2)); border: 1px solid var(--accent); color: var(--text); padding: 2px 10px; border-radius: 999px; font-size: var(--fs-sm); pointer-events: none; animation: mpfade 4s ease-out forwards; }
@keyframes mpfade { 0% { opacity: 0; transform: translateY(4px); } 8% { opacity: 1; transform: none; } 80% { opacity: 1; } 100% { opacity: 0; } }
.reduce-motion .mp-bubble { animation: none; }
.mp-reacts { display: flex; flex-wrap: wrap; gap: var(--s2); }
.mp-hud { display: flex; flex-wrap: wrap; gap: var(--s2) var(--s4); align-items: center; justify-content: space-between; }
.mp-hud .tnum { font-variant-numeric: tabular-nums; }
.mp-stand { width: 100%; border-collapse: collapse; font-size: var(--fs-sm); }
.mp-stand th, .mp-stand td { padding: 6px 8px; border-bottom: 1px solid var(--border); text-align: left; }
.mp-stand td.num, .mp-stand th.num { text-align: right; font-variant-numeric: tabular-nums; }
.mp-stand tr.me td { background: var(--accent-soft); }
.mp-wait { color: var(--text-2); font-size: var(--fs-sm); }
.mp-reveal { border: 1px solid var(--border-strong); border-radius: var(--r-lg, 12px); background: var(--surface); padding: var(--s4); display: grid; gap: var(--s3); }
.mp-reveal .ans { font-size: 1.25rem; font-weight: 600; color: var(--text); overflow-wrap: anywhere; }
.mp-res-ok { color: var(--ok); font-weight: 600; } .mp-res-bad { color: var(--bad); font-weight: 600; }
.mp-podium { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s2); align-items: end; text-align: center; }
.mp-podium > div { border: 1px solid var(--border-strong); border-radius: var(--r); background: var(--surface-2); padding: var(--s3) var(--s2); overflow-wrap: anywhere; }
.mp-podium .p1 { min-height: 132px; border-color: var(--gold); } .mp-podium .p2 { min-height: 108px; } .mp-podium .p3 { min-height: 88px; }
.mp-podium .place { font-size: var(--fs-sm); color: var(--text-2); } .mp-podium .pts { font-variant-numeric: tabular-nums; color: var(--text-2); font-size: var(--fs-sm); }
.mp-recap { display: grid; gap: 6px; }
.mp-recap > div { display: grid; grid-template-columns: 24px 1fr; gap: var(--s2); padding: 8px 0; border-bottom: 1px solid var(--border); font-size: var(--fs-sm); }
.mp-recap .q { color: var(--text-2); overflow-wrap: anywhere; } .mp-recap .a { color: var(--text); font-weight: 500; overflow-wrap: anywhere; }
.mp-count { font-size: 3rem; font-weight: 600; text-align: center; font-variant-numeric: tabular-nums; color: var(--text); }
.mp-boss { border: 1px solid var(--border-strong); border-radius: var(--r-lg, 12px); background: var(--surface); padding: var(--s4); display: grid; gap: var(--s3); }
.mp-hp { height: 18px; border-radius: 9px; background: var(--surface-3, var(--bg)); border: 1px solid var(--border-strong); overflow: hidden; }
.mp-hp > span { display: block; height: 100%; background: var(--bad); transition: width .18s ease-out; }
.reduce-motion .mp-hp > span { transition: none; }
.mp-hearts { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.mp-heart { width: 20px; height: 20px; color: var(--bad); } .mp-heart.lost { color: var(--text-3); opacity: .5; }
.mp-log { font-size: var(--fs-sm); color: var(--text-2); min-height: 1.5em; }
.mp-combo { font-size: var(--fs-sm); }
.mp-combo b { color: var(--warn); }
.mp-ex { min-width: 0; }
body[data-mp-playing] .page-head p { display: none; }
body[data-mp-playing] .page-head { margin-bottom: var(--s3); }
@media (max-width: 480px) { .mp-code { font-size: 1.6rem; } .mp-podium { gap: 4px; } .mp-count { font-size: 2.4rem; } }
`;
  document.head.append(s);
}

/* ---------------------------------------------------------------- shared bits for mp-race / mp-raid */
export function heartSvg(lost = false) {
  return `<svg class="mp-heart${lost ? " lost" : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 4.3 2.4.7-1.3 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>`;
}
/** rows: [{ sid, u, score, last?, correct? }] already sorted; returns a table */
export function standingsHtml(rows, mySid, { delta = false, caption = "Standings", extra = null } = {}) {
  let rank = 0, prev = null;
  const body = rows.map((r, i) => {
    if (prev === null || r.score !== prev) rank = i + 1; prev = r.score;
    return `<tr class="${r.sid === mySid ? "me" : ""}"><td class="num">${rank}</td><td>${esc(r.u || "?")}${r.sid === mySid ? ` <span class="muted">(you)</span>` : ""}${r.gone ? ` <span class="muted small">left</span>` : ""}</td>
      ${delta ? `<td class="num">${r.last ? `+${r.last}` : "—"}</td>` : ""}${extra ? `<td class="num">${esc(extra(r))}</td>` : ""}<td class="num"><b>${r.score}</b></td></tr>`;
  }).join("");
  return `<table class="mp-stand"><caption class="sr-only">${esc(caption)}</caption><thead><tr><th class="num" scope="col">#</th><th scope="col">Player</th>${delta ? `<th class="num" scope="col">This round</th>` : ""}${extra ? `<th class="num" scope="col">${esc(extra.label || "")}</th>` : ""}<th class="num" scope="col">${esc(extra && extra.scoreLabel || "Score")}</th></tr></thead><tbody>${body}</tbody></table>`;
}
export function settingsSummary(mode, st) {
  const s = { ...DEFAULTS, ...(st || {}) };
  const decks = !s.decks || !s.decks.length ? "All 8 decks" : s.decks.map(d => `Deck ${String(d).replace(/^D/, "")}`).join(", ");
  if (mode === "raid") return `${decks} · 6 minutes · your own due and weak questions`;
  return `${decks} · ${s.n || 10} questions${s.likely ? " · likely on the exam only" : ""}${s.typing ? " · typing included" : ""}`;
}
/** marks "a match is running" on <body> (compact header; the invite banner stays out of the way) */
export function setPlaying(on) {
  if (on) document.body.dataset.mpPlaying = "1"; else delete document.body.dataset.mpPlaying;
  try { window.dispatchEvent(new CustomEvent("mp:playing", { detail: !!on })); } catch {}
}
export const testHooks = () => { try { return localStorage.getItem("aes150.m2.mptest") === "1"; } catch { return false; } };

/* ---------------------------------------------------------------- page */
export async function render(el, ctx) {
  ensureStyle();
  let alive = true;
  const cleanups = [];
  const done = () => { alive = false; setPlaying(false); for (const f of cleanups.splice(0)) { try { f(); } catch (e) { console.warn(e); } } };
  const code = ctx && ctx.params && ctx.params[0] ? String(ctx.params[0]) : "";
  const q = (ctx && ctx.query) || new URLSearchParams();

  el.innerHTML = `<div class="page-head"><div><h1>${code ? `Room ${esc(code.toUpperCase())}` : "Play with friends"}</h1>
    <p>Quiz Race (versus, 2-8 players) or Boss Raid (co-op, 2-4). Every answer also counts toward your own progress.</p></div></div>
    <div id="mp-root" class="mp"><div class="skel" style="height:220px"></div></div>`;
  const root = el.querySelector("#mp-root");
  const notice = (t, kind = "warn", extra = "") => `<div class="notice notice-${kind}" role="status">${icon(kind === "bad" ? "x-circle" : kind === "info" ? "info" : "alert")}<div><p>${esc(t)}</p>${extra}</div></div>`;

  if (!FLAGS.social || !FLAGS.multiplayer || !SUPABASE_URL) {
    root.innerHTML = emptyState({ icon: "users", title: "Games with friends are switched off", text: "Studying and the solo games work as usual.", action: `<a class="btn btn-primary" href="#/play">Solo games</a>` });
    return done;
  }
  let supa, account, rooms, social;
  try { [supa, account, rooms, social] = await Promise.all([import("../net/supa.js?v=2.0.0-dev.3"), import("../net/account.js?v=2.0.0-dev.3"), import("../net/rooms.js?v=2.0.0-dev.3"), import("../net/social.js?v=2.0.0-dev.3")]); }
  catch { root.innerHTML = notice("Can't reach the server right now. Studying works offline."); return done; }
  if (!alive) return done;
  try { const ib = await import("../ui/inbox-banner.js?v=2.0.0-dev.3"); ib.start(); } catch {}

  let on = true;
  try { on = await supa.enabled("multiplayer"); } catch { on = true; }
  if (!on) { root.innerHTML = notice("Games with friends are switched off for now. Studying works as usual."); return done; }

  let me = null;
  try { me = await account.me(); } catch { me = null; }
  if (!alive) return done;
  const unsubAcct = account.on("change", v => { if (alive && v && v.username && (!me || !me.username)) ctx.rerender(); });
  cleanups.push(unsubAcct);
  if (!me || !me.username) {
    root.innerHTML = emptyState({ icon: "users", title: "Pick a username to play with friends",
      text: "Classmates see your username in the room. No password, no email.", action: `<button class="btn btn-primary" type="button" id="mp-pick">Pick a username</button>` });
    root.querySelector("#mp-pick").onclick = async () => (await import("../ui/modals.js?v=2.0.0-dev.3")).openOnboarding();
    return done;
  }

  if (!code) { landing(); return done; }
  await lobby(rooms.normCode(code));
  return done;

  /* ============================================================ landing: create / join */
  function landing() {
    const invitee = (q.get("invite") || "").trim().slice(0, 16);
    const saved = { ...DEFAULTS, ...(store.data("mpSettings") || {}) };
    let mode = MODES[q.get("mode")] ? q.get("mode") : (store.data("mpMode") === "raid" ? "raid" : "race");
    const st = { ...saved, decks: Array.isArray(saved.decks) ? saved.decks.filter(d => DECKS.some(x => x.id === d)) : [] };
    root.innerHTML = `
      ${invitee ? notice(`Pick a game — ${invitee} gets an invite as soon as the room is ready.`, "info") : ""}
      <div class="mp-grid2">
        <section class="card" aria-labelledby="mp-create-h">
          <h2 class="card-title" id="mp-create-h">Create a room</h2>
          <fieldset class="mb4" style="border:0;padding:0;margin:0 0 var(--s4)"><legend class="label mb2">Game</legend>
            <div class="radio-cards" id="mp-mode">
              ${Object.entries(MODES).map(([k, m]) => `<label><input type="radio" name="mpmode" value="${k}" ${k === mode ? "checked" : ""}><span><b>${m.name}</b><br><span class="muted small">${m.kind} · ${m.min}-${m.max} players</span></span></label>`).join("")}
            </div>
            <p class="hint mt2 mb0" id="mp-blurb">${esc(MODES[mode].blurb)}</p>
          </fieldset>
          <div class="mb4"><div class="label mb2" id="mp-decks-l">Decks</div>
            <div class="chips-pick" role="group" aria-labelledby="mp-decks-l" id="mp-decks">
              <button type="button" data-deck="" aria-pressed="${st.decks.length ? "false" : "true"}">All decks</button>
              ${DECKS.map(d => `<button type="button" data-deck="${d.id}" aria-pressed="${st.decks.includes(d.id)}">${d.n} · ${esc(d.name)}</button>`).join("")}
            </div></div>
          <div id="mp-race-opts" ${mode === "race" ? "" : "hidden"}>
            <div class="mb3"><div class="label mb2" id="mp-n-l">Questions</div>
              <div class="seg" role="group" aria-labelledby="mp-n-l" id="mp-n">${[5, 10, 15].map(n => `<button type="button" data-n="${n}" aria-pressed="${st.n === n}">${n}</button>`).join("")}</div></div>
            <label class="switch"><span>Likely on the exam only<br><span class="muted small">Questions asked in past exams (tiers 1-2)</span></span><input type="checkbox" id="mp-likely" ${st.likely ? "checked" : ""}></label>
            <label class="switch"><span>Include typing<br><span class="muted small">Type-it questions get 30 seconds</span></span><input type="checkbox" id="mp-typing" ${st.typing ? "checked" : ""}></label>
          </div>
          <div class="error mt3" id="mp-cerr" role="alert" hidden></div>
          <button class="btn btn-primary btn-block mt4" type="button" id="mp-create">${invitee ? `Create room and invite ${esc(invitee)}` : "Create room"}</button>
        </section>
        <section class="card" aria-labelledby="mp-join-h">
          <h2 class="card-title" id="mp-join-h">Join with a code</h2>
          <p class="muted small">Ask the host for the 5-character room code.</p>
          <form id="mp-join" class="row" novalidate>
            <label class="sr-only" for="mp-codein">Room code</label>
            <input class="input mp-codein" id="mp-codein" maxlength="7" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="ABCDE" value="${esc(rooms.normCode(q.get("code") || ""))}">
            <button class="btn btn-primary" type="submit">Join</button>
          </form>
          <div class="error mt2" id="mp-jerr" role="alert" hidden></div>
          <p class="hint mt4 mb0">Friends can also invite you from their room — the invite shows up at the top of any page.</p>
        </section>
      </div>`;
    const $ = s => root.querySelector(s);
    const showErr = (box, t) => { box.innerHTML = `${icon("alert", { size: "sm" })}<span>${esc(t)}</span>`; box.hidden = false; };
    $("#mp-mode").addEventListener("change", e => {
      mode = e.target.value; $("#mp-blurb").textContent = MODES[mode].blurb; $("#mp-race-opts").hidden = mode !== "race";
    });
    $("#mp-decks").addEventListener("click", e => {
      const b = e.target.closest("button[data-deck]"); if (!b) return;
      const d = b.dataset.deck;
      if (!d) st.decks = []; else st.decks = st.decks.includes(d) ? st.decks.filter(x => x !== d) : [...st.decks, d];
      if (st.decks.length === DECKS.length) st.decks = [];
      for (const x of root.querySelectorAll("#mp-decks button")) x.setAttribute("aria-pressed", String(x.dataset.deck ? st.decks.includes(x.dataset.deck) : !st.decks.length));
    });
    $("#mp-n").addEventListener("click", e => {
      const b = e.target.closest("button[data-n]"); if (!b) return; st.n = +b.dataset.n;
      for (const x of root.querySelectorAll("#mp-n button")) x.setAttribute("aria-pressed", String(+x.dataset.n === st.n));
    });
    $("#mp-create").onclick = async () => {
      const btn = $("#mp-create"); btn.disabled = true; $("#mp-cerr").hidden = true;
      st.likely = $("#mp-likely").checked; st.typing = $("#mp-typing").checked;
      const settings = mode === "race" ? { decks: st.decks, n: st.n, likely: st.likely, typing: st.typing } : { decks: st.decks };
      try { store.data("mpSettings", { ...saved, ...settings }); store.data("mpMode", mode); } catch {}
      try {
        const c = await rooms.create(mode, settings);
        if (invitee) {
          try { await rooms.invite(c, invitee); toast(`Invite sent to ${invitee}`); }
          catch (e) { toast(`Couldn't invite ${invitee}: ${supa.errorText(e)}`, { kind: "warn" }); }
        }
        location.hash = `#/room/${c}`;
      } catch (e) {
        btn.disabled = false;
        showErr($("#mp-cerr"), e && e.code === "rate_limited" ? "You've made a lot of rooms this hour — reuse one, or try again later." : e && e.code === "full" ? rooms.FULL_TEXT : supa.errorText(e));
      }
    };
    $("#mp-join").addEventListener("submit", async e => {
      e.preventDefault();
      const c = rooms.normCode($("#mp-codein").value);
      const box = $("#mp-jerr"); box.hidden = true;
      if (!rooms.validCode(c)) { showErr(box, "No room with that code"); return; }
      const btn = $("#mp-join button"); btn.disabled = true;
      try {
        const r = await rooms.get(c);
        if (!r) { showErr(box, "No room with that code"); btn.disabled = false; return; }
        location.hash = `#/room/${c}`;
      } catch (ex) { btn.disabled = false; showErr(box, supa.errorText(ex)); }
    });
    $("#mp-codein").addEventListener("input", e => { $("#mp-jerr").hidden = true; const v = rooms.normCode(e.target.value); if (v !== e.target.value) e.target.value = v; });
  }

  /* ============================================================ lobby + match host */
  async function lobby(c) {
    root.innerHTML = `<div class="card"><p class="muted mb0">Joining room <b class="mono">${esc(c)}</b>…</p></div>`;
    let R = null, phase = "lobby", game = null, gameMod = null, pending = [], settings = { ...DEFAULTS }, mode = "race";
    let lastSyncAt = 0, gotHostSync = false, syncTimer = null, presTimer = null, friends = null, invited = new Set();
    const handlers = {
      onPresence: ps => { if (!alive) return; if (phase === "lobby") { paintPlayers(); schedulePresSync(); } else if (game && game.onPresence) game.onPresence(ps); },
      onMsg: (ev, p, from) => { if (!alive) return; onMsg(ev, p || {}, from); },
      onStatus: s => { if (!alive) return; if (s === "closed" || s === "error" || s === "full") connNote(s); },
    };
    try { R = await rooms.join(c, handlers); }
    catch (e) {
      if (!alive) return;
      const t = e && e.code === "no_room" ? "No room with that code" : e && e.code === "full" ? rooms.FULL_TEXT : e && e.code === "timeout" ? "Joining the room took too long — try again." : supa.errorText(e);
      root.innerHTML = notice(t, e && e.code === "no_room" ? "bad" : "warn",
        `<div class="row mt3"><a class="btn btn-primary btn-sm" href="#/room">Create or join a room</a>${e && e.code !== "no_room" ? `<button class="btn btn-ghost btn-sm" type="button" id="mp-retry">Try again</button>` : ""}</div>`);
      const rt = root.querySelector("#mp-retry"); if (rt) rt.onclick = () => ctx.rerender();
      return;
    }
    if (!alive) { R.leave(); return; }
    cleanups.push(() => { clearInterval(syncTimer); clearTimeout(presTimer); if (game) { try { game.destroy(); } catch {} game = null; } R.leave(); });
    const onUnload = () => { try { R.leave(); } catch {} };
    window.addEventListener("pagehide", onUnload); cleanups.push(() => window.removeEventListener("pagehide", onUnload));
    mode = R.room.mode === "raid" ? "raid" : "race";
    settings = { ...DEFAULTS, ...(R.room.settings || {}) };
    const mySid = shortId(R.me.id);
    if (testHooks()) window.__mpRoom = R;

    // ---- host lobby sync (also tells late joiners who the host is)
    syncTimer = setInterval(() => {
      if (phase === "lobby" && R.isHost() && Date.now() - lastSyncAt >= LOBBY_SYNC_MS - 50) lobbySync();
    }, 1000);
    function lobbySync() { lastSyncAt = Date.now(); R.send("sync", { ph: "lobby", h: R.me.id, st: settings, m: mode }); }
    function schedulePresSync() { clearTimeout(presTimer); presTimer = setTimeout(() => { if (alive && phase === "lobby" && R.isHost()) lobbySync(); }, 300); }
    // wait briefly for the current host's sync before acting as host (a returning creator must not grab a running room)
    setTimeout(() => { gotHostSync = true; if (alive && phase === "lobby") paintLobby(); }, 1500);

    function onMsg(ev, p, from) {
      if (ev === "react") { showReact(from, p.k); return; }
      if (ev === "sync" && p.h) {
        // two clients claiming host: the one running a match wins; otherwise follow the sender
        if (phase === "game" && R.isHost() && p.ph === "lobby" && from !== R.me.id) return;
        R.adoptHost(p.h); gotHostSync = true;
      }
      if (ev === "sync" && p.ph === "lobby") {
        if (phase !== "lobby") { backToLobby(); }
        const changed = JSON.stringify(p.st) !== JSON.stringify(settings) || (p.m && p.m !== mode);
        if (p.st) settings = { ...DEFAULTS, ...p.st }; if (p.m) mode = p.m;
        if (changed) paintLobby(); else paintPlayers();
        return;
      }
      if (ev === "cfg") { if (p.st) settings = { ...DEFAULTS, ...p.st }; if (p.m) mode = p.m; if (phase === "lobby") paintLobby(); return; }
      if (ev === "start") { enterGame(p, null); return; }
      if (ev === "lobby") { backToLobby(); return; }
      if (ev === "sync" && p.ph && p.ph !== "lobby" && phase === "lobby") { enterGame(null, p); return; }
      if (phase === "game") { if (game) game.onMsg(ev, p, from); else pending.push([ev, p, from]); }
    }

    function connNote(s) {
      const box = root.querySelector("#mp-conn"); if (!box) return;
      box.hidden = false;
      box.innerHTML = notice(s === "full" ? rooms.FULL_TEXT : "Connection to the room dropped — reconnecting…", "warn", `<button class="btn btn-ghost btn-sm mt2" type="button" id="mp-reconn">Rejoin</button>`);
      box.querySelector("#mp-reconn").onclick = () => ctx.rerender();
    }

    // ---- lobby UI
    function paintLobby() {
      if (phase !== "lobby") return;
      const host = R.isHost() && gotHostSync;
      const link = `${location.origin}${location.pathname}#/room/${R.code}`;
      root.innerHTML = `
        <div id="mp-conn" hidden></div>
        <section class="card mp-codebox" aria-label="Room code">
          <div><div class="muted small">Room code</div><div class="mp-code" id="mp-code">${esc(R.code)}</div></div>
          <div class="row"><button class="btn btn-secondary btn-sm" type="button" id="mp-copycode">${icon("copy", { size: "sm" })}<span>Copy code</span></button>
            <button class="btn btn-ghost btn-sm" type="button" id="mp-copylink">${icon("external", { size: "sm" })}<span>Copy link</span></button></div>
        </section>
        <div class="mp-grid2">
          <section class="card" aria-labelledby="mp-pl-h">
            <div class="spread mb3"><h2 class="card-title mb0" id="mp-pl-h">Players</h2><span class="muted small tnum" id="mp-count"></span></div>
            <div class="mp-players" id="mp-players" aria-live="polite"></div>
            <div class="row mt3">
              <button class="btn btn-secondary" type="button" id="mp-ready" aria-pressed="false">Ready</button>
              <a class="btn btn-ghost" href="#/room" id="mp-leave">Leave room</a>
            </div>
            <div class="mt3"><div class="label mb2" id="mp-react-l">Reactions</div>
              <div class="mp-reacts" role="group" aria-labelledby="mp-react-l">${REACTIONS.map((r, k) => `<button class="btn btn-ghost btn-sm" type="button" data-react="${k}">${esc(r)}</button>`).join("")}</div></div>
          </section>
          <section class="card" aria-labelledby="mp-game-h">
            <h2 class="card-title" id="mp-game-h">${esc(MODES[mode].name)} <span class="badge badge-info">${MODES[mode].kind}</span></h2>
            <p class="small muted" id="mp-sum">${esc(settingsSummary(mode, settings))}</p>
            ${host ? `<details class="mb3" id="mp-edit"><summary class="small">Change game or settings</summary>
                <div class="mt3">
                  <div class="seg mb3" role="group" aria-label="Game">${Object.entries(MODES).map(([k, m]) => `<button type="button" data-mode="${k}" aria-pressed="${k === mode}">${m.name}</button>`).join("")}</div>
                  <div class="chips-pick mb3" role="group" aria-label="Decks" id="mp-edecks"><button type="button" data-deck="" aria-pressed="${!settings.decks.length}">All decks</button>${DECKS.map(d => `<button type="button" data-deck="${d.id}" aria-pressed="${settings.decks.includes(d.id)}">${d.n}</button>`).join("")}</div>
                  ${mode === "race" ? `<div class="seg mb3" role="group" aria-label="Questions">${[5, 10, 15].map(n => `<button type="button" data-n="${n}" aria-pressed="${(settings.n || 10) === n}">${n} questions</button>`).join("")}</div>
                  <label class="switch"><span>Likely on the exam only</span><input type="checkbox" id="mp-elikely" ${settings.likely ? "checked" : ""}></label>
                  <label class="switch"><span>Include typing</span><input type="checkbox" id="mp-etyping" ${settings.typing ? "checked" : ""}></label>` : ""}
                </div></details>` : ""}
            <p class="small">${esc(MODES[mode].blurb)}</p>
            <div id="mp-startbox"></div>
          </section>
        </div>
        <section class="card" aria-labelledby="mp-inv-h">
          <h2 class="card-title" id="mp-inv-h">Invite friends</h2>
          <div id="mp-friends"><p class="muted small mb0">Loading your friends…</p></div>
        </section>`;
      const $ = s => root.querySelector(s);
      $("#mp-copycode").onclick = async () => { if (await copyText(R.code)) toast("Code copied"); };
      $("#mp-copylink").onclick = async () => { if (await copyText(link)) toast("Link copied"); };
      $("#mp-ready").onclick = () => { const v = !R.state().ready; R.setReady(v); paintReady(v); };
      paintReady(R.state().ready);
      root.querySelector(".mp-reacts").addEventListener("click", e => {
        const b = e.target.closest("[data-react]"); if (!b) return;
        const k = +b.dataset.react; R.send("react", { k }); showReact(R.me.id, k);
      });
      const ed = $("#mp-edit");
      if (ed) ed.addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.mode) { mode = b.dataset.mode; }
        else if (b.dataset.deck !== undefined) {
          const d = b.dataset.deck; let ds = settings.decks || [];
          ds = !d ? [] : ds.includes(d) ? ds.filter(x => x !== d) : [...ds, d]; if (ds.length === DECKS.length) ds = [];
          settings = { ...settings, decks: ds };
        } else if (b.dataset.n) settings = { ...settings, n: +b.dataset.n };
        else return;
        pushCfg(true);
      });
      if (ed) ed.addEventListener("change", e => {
        if (e.target.id === "mp-elikely") settings = { ...settings, likely: e.target.checked };
        else if (e.target.id === "mp-etyping") settings = { ...settings, typing: e.target.checked };
        else return;
        pushCfg(false);
      });
      paintPlayers();
      paintFriends();
    }
    function pushCfg(repaint) {
      R.send("cfg", { st: settings, m: mode });
      if (repaint) { paintLobby(); const d = root.querySelector("#mp-edit"); if (d) d.open = true; }
      else { const s = root.querySelector("#mp-sum"); if (s) s.textContent = settingsSummary(mode, settings); }
    }
    function paintReady(v) {
      const b = root.querySelector("#mp-ready"); if (!b) return;
      b.setAttribute("aria-pressed", String(!!v)); b.className = `btn ${v ? "btn-primary" : "btn-secondary"}`;
      b.innerHTML = v ? `${icon("check", { size: "sm" })}<span>Ready</span>` : `<span>I'm ready</span>`;
    }
    function paintPlayers() {
      const box = root.querySelector("#mp-players"); if (!box) return;
      const ps = R.players(), hid = R.hostId(), max = MODES[mode].max;
      const playing = ps.slice(0, max);
      box.innerHTML = ps.map((p, i) => `<div class="mp-player" data-pid="${esc(p.id)}">
          <span class="mp-dot on" aria-hidden="true"></span>
          <div class="grow"><b>${esc(p.u)}</b>${p.id === R.me.id ? ` <span class="muted small">(you)</span>` : ""}
            ${p.id === hid ? ` <span class="badge badge-info">Host</span>` : ""}${i >= max ? ` <span class="badge">Watching</span>` : ""}</div>
          <span class="${p.ready ? "badge badge-ok" : "muted small"}">${p.ready ? `${icon("check", { size: "sm" })}Ready` : "Not ready"}</span></div>`).join("");
      const cnt = root.querySelector("#mp-count");
      const readyN = playing.filter(p => p.ready).length;
      if (cnt) cnt.textContent = `${playing.length} of ${max} · ${readyN} ready`;
      paintStart();
      // host status may have changed (handoff) → the settings editor appears / disappears
      const hostNow = R.isHost() && gotHostSync;
      if (!!root.querySelector("#mp-edit") !== hostNow) paintLobby();
    }
    function paintStart() {
      const box = root.querySelector("#mp-startbox"); if (!box) return;
      const ps = R.players(), m = MODES[mode], n = Math.min(ps.length, m.max);
      if (R.isHost() && gotHostSync) {
        const enough = n >= m.min;
        const allReady = ps.slice(0, m.max).every(p => p.ready || p.id === R.me.id);
        box.innerHTML = `<button class="btn btn-primary btn-block" type="button" id="mp-start" ${enough ? "" : "aria-disabled=\"true\""}>${icon("start", { size: "sm" })}<span>Start ${esc(m.name)}</span></button>
          <p class="hint mt2 mb0">${enough ? (allReady ? "Everyone is ready." : "You can start now — not everyone has pressed Ready.") : `Waiting for at least ${m.min} players. Share the code or invite a friend.`}</p>`;
        box.querySelector("#mp-start").onclick = () => {
          if (!enough) { announce(`Need at least ${m.min} players`); toast(`Need at least ${m.min} players to start`, { kind: "warn" }); return; }
          hostStart();
        };
      } else {
        const h = ps.find(p => p.id === R.hostId());
        box.innerHTML = R.isHost() ? `<p class="mp-wait mb0">${icon("clock", { size: "sm" })} Connecting…</p>`
          : `<p class="mp-wait mb0">${icon("clock", { size: "sm" })} Waiting for ${esc(h ? h.u : "the host")} to start.</p>`;
      }
    }
    async function paintFriends() {
      const box = root.querySelector("#mp-friends"); if (!box) return;
      if (!friends) {
        try { friends = (await social.friends()).filter(f => f.state === "friends"); }
        catch (e) { box.innerHTML = `<p class="muted small mb0">${esc(supa.errorText(e))}</p>`; return; }
      }
      const b2 = root.querySelector("#mp-friends"); if (!b2 || !alive) return;
      const here = new Set(R.players().map(p => (p.u || "").toLowerCase()));
      if (!friends.length) { b2.innerHTML = `<p class="muted small mb0">No friends yet. Add classmates on the <a href="#/friends">Friends</a> page — or just share the room code.</p>`; return; }
      b2.innerHTML = `<div class="list">${friends.map(f => {
        const inRoom = here.has(f.username.toLowerCase()), sent = invited.has(f.username.toLowerCase());
        return `<div class="list-row" data-u="${esc(f.username)}"><span class="mp-dot ${f.active ? "on" : ""}" aria-hidden="true"></span>
          <div class="grow"><b>${esc(f.username)}</b>${f.active ? ` <span class="badge badge-ok">online</span>` : ""}</div>
          ${inRoom ? `<span class="muted small">In the room</span>` : `<button class="btn ${sent ? "btn-ghost" : "btn-secondary"} btn-sm" type="button" data-inv="${esc(f.username)}">${sent ? "Invited — send again" : "Invite"}</button>`}</div>`;
      }).join("")}</div><p class="hint mt2 mb0">They see the invite at the top of any page within about 30 seconds.</p>`;
      b2.querySelector(".list").addEventListener("click", async e => {
        const b = e.target.closest("[data-inv]"); if (!b) return;
        const u = b.dataset.inv; b.disabled = true;
        try { await rooms.invite(R.code, u); invited.add(u.toLowerCase()); toast(`Invite sent to ${u}`); b.textContent = "Invited — send again"; b.className = "btn btn-ghost btn-sm"; }
        catch (ex) { toast(ex && ex.code === "no_room" ? "Invites only work while the room is open — try again after this match." : supa.errorText(ex), { kind: "bad" }); }
        finally { b.disabled = false; }
      });
    }
    function showReact(from, k) {
      const label = REACTIONS[k | 0]; if (!label) return;
      const ps = R.players(); const p = ps.find(x => x.id === from);
      const row = root.querySelector(`.mp-player[data-pid="${CSS.escape(from || "")}"]`);
      if (row) { const b = document.createElement("span"); b.className = "mp-bubble"; b.textContent = label; row.append(b); setTimeout(() => b.remove(), 4100); }
      else if (from !== R.me.id) toast(`${p ? p.u : "Someone"}: ${label}`, { ms: 5000 });
      if (from !== R.me.id) announce(`${p ? p.u : "Someone"}: ${label}`);
    }

    // ---- starting / leaving a match
    async function hostStart(sameSettings = false) {
      const m = MODES[mode];
      const ps = R.players().slice(0, m.max);          // rematch: late joiners who watched now play too
      if (ps.length < m.min) { toast(`Need at least ${m.min} players to start`, { kind: "warn" }); return; }
      let mod;
      try { mod = await import(mode === "race" ? "./mp-race.js" : "./mp-raid.js"); }
      catch (e) { toast("Couldn't load the game — reload the page.", { kind: "bad" }); console.error(e); return; }
      const payload = mod.makeStart(settings, ps.map(p => [shortId(p.id), p.u]));
      if (!payload) { toast("No questions match these settings — pick more decks.", { kind: "warn" }); return; }
      R.send("start", payload);
      enterGame(payload, null, mod);
      rooms.setStatus(R.code, "playing").catch(() => {});
    }
    async function enterGame(start, sync, mod) {
      if (phase === "game" && game && start && game.seed === start.seed) return;
      if (game) { try { game.destroy(); } catch {} game = null; }
      phase = "game"; pending = []; setPlaying(true);
      const kind = (start && start.game) || (sync && sync.g) || mode;
      const roster = start ? start.r : (sync && sync.r) || [];
      const inRoster = roster.some(r => r[0] === mySid);
      R.track({ ready: false, spec: !inRoster });
      root.innerHTML = `<div id="mp-conn" hidden></div><div id="mp-game"><div class="skel" style="height:240px"></div></div>`;
      try { gameMod = mod || await import(kind === "raid" ? "./mp-raid.js" : "./mp-race.js"); }
      catch (e) { root.innerHTML = notice("Couldn't load the game — reload the page."); return; }
      if (!alive || phase !== "game") return;
      game = gameMod.create({
        root: root.querySelector("#mp-game"), R, start, sync, spectator: !inRoster, mySid,
        api: {
          rematch: () => { if (R.isHost()) hostStart(true); },
          toLobby: () => { if (R.isHost()) { R.send("lobby", {}); backToLobby(); rooms.setStatus(R.code, "open").catch(() => {}); } },
          ended: () => { if (R.isHost()) rooms.setStatus(R.code, "open").catch(() => {}); },
          react: k => { R.send("react", { k }); },
        },
      });
      for (const [ev, p, from] of pending.splice(0)) game.onMsg(ev, p, from);
    }
    function backToLobby() {
      if (game) { try { game.destroy(); } catch {} game = null; }
      phase = "lobby"; setPlaying(false); R.track({ spec: false, ready: false });
      paintLobby();
    }

    paintLobby();
  }
}

export default { title, render };
