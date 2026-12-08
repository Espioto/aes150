// #/friends — friends, requests, add by username, share link, invite to a game. Owner: B1.  PLAN §2.2, §5.4
import { esc, icon, toast, copyText, emptyState } from "../ui/components.js?v=2.0.0-dev.2";

export const title = "Friends";
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export async function render(el) {
  let alive = true;
  el.innerHTML = `
    <div class="page-head"><div><h1>Friends</h1><p>Add classmates by username to compare progress and invite them to games.</p></div></div>
    <div id="fr-body"><div class="skel" style="height:240px"></div></div>`;
  const body = el.querySelector("#fr-body");

  let social, account, supa;
  try { [social, account, supa] = await Promise.all([import("../net/social.js?v=2.0.0-dev.2"), import("../net/account.js?v=2.0.0-dev.2"), import("../net/supa.js?v=2.0.0-dev.2")]); }
  catch { body.innerHTML = notice("Can't reach the server right now. Studying works offline."); return; }

  function notice(t, kind = "warn") { return `<div class="notice notice-${kind}" role="status">${icon(kind === "warn" ? "alert" : "info")}<div>${esc(t)}</div></div>`; }

  let me = null, list = [];
  async function load() {
    try {
      me = await account.me();
      if (!alive) return;
      if (!me) {
        body.innerHTML = emptyState({ icon: "users", title: "Pick a username first", text: "Friends find each other by username. No password, no email.",
          action: `<button class="btn btn-primary" type="button" id="fr-pick">Pick a username</button>` });
        body.querySelector("#fr-pick").onclick = async () => (await import("../ui/modals.js?v=2.0.0-dev.2")).openOnboarding();
        return;
      }
      list = await social.friends();
      if (!alive) return;
      paint();
    } catch (e) { if (alive) body.innerHTML = notice(supa.errorText(e)); }
  }

  function personRow(f, actions) {
    return `<div class="list-row" data-u="${esc(f.username)}">
      <span class="count-pill" aria-hidden="true">${esc(f.username.slice(0, 2).toUpperCase())}</span>
      <div class="grow"><a href="#/u/${encodeURIComponent(f.username)}"><b>${esc(f.username)}</b></a>${f.active ? ` <span class="badge badge-ok">online</span>` : ""}
        <div class="muted small tnum">${f.mastered ?? 0} mastered · ${(f.xp ?? 0).toLocaleString()} XP${f.streak ? ` · ${f.streak}-day streak` : ""}</div></div>
      <div class="row">${actions}</div></div>`;
  }

  function paint() {
    const inc = list.filter(f => f.state === "incoming"), out = list.filter(f => f.state === "outgoing"), fr = list.filter(f => f.state === "friends");
    const share = `${location.origin}${location.pathname}#/u/${encodeURIComponent(me.username)}`;
    body.innerHTML = `
      <section class="card mb4" aria-labelledby="fr-add-h">
        <h2 class="card-title" id="fr-add-h">Add a friend</h2>
        <form id="fr-add" class="row" novalidate>
          <label class="sr-only" for="fr-name">Their username</label>
          <input class="input grow" id="fr-name" name="u" maxlength="16" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Their username" style="max-width:280px">
          <button class="btn btn-primary" type="submit">Send request</button>
        </form>
        <div class="error mt2" id="fr-err" role="alert" hidden></div>
        <p class="hint mt3 mb0">Or share your link: <span class="mono">${esc(share)}</span>
          <button class="btn btn-ghost btn-sm" type="button" id="fr-copy">${icon("copy", { size: "sm" })}<span>Copy</span></button></p>
      </section>
      ${inc.length ? `<section class="mb4" aria-labelledby="fr-in-h"><h2 id="fr-in-h">Requests <span class="badge badge-info">${inc.length}</span></h2>
        <div class="list card card-tight">${inc.map(f => personRow(f, `<button class="btn btn-primary btn-sm" data-act="accept" type="button">Accept</button><button class="btn btn-ghost btn-sm" data-act="decline" type="button">Decline</button>`)).join("")}</div></section>` : ""}
      <section class="mb4" aria-labelledby="fr-list-h"><h2 id="fr-list-h">Friends ${fr.length ? `<span class="muted">(${fr.length})</span>` : ""}</h2>
        ${fr.length ? `<div class="list card card-tight">${fr.map(f => personRow(f, `<a class="btn btn-secondary btn-sm" href="#/room?invite=${encodeURIComponent(f.username)}">Invite to a game</a><button class="btn btn-ghost btn-sm" data-act="unfriend" type="button" aria-label="Remove ${esc(f.username)} from friends">Remove</button>`)).join("")}</div>`
          : `<p class="muted">No friends yet. Send a request above — when they accept, you'll see each other here and on the Friends leaderboard.</p>`}
      </section>
      ${out.length ? `<section aria-labelledby="fr-out-h"><h2 id="fr-out-h">Sent requests</h2>
        <div class="list card card-tight">${out.map(f => personRow(f, `<span class="faint small">Waiting</span><button class="btn btn-ghost btn-sm" data-act="cancel" type="button">Cancel</button>`)).join("")}</div></section>` : ""}`;

    const form = body.querySelector("#fr-add"), err = body.querySelector("#fr-err"), inp = body.querySelector("#fr-name");
    const showErr = t => { err.innerHTML = `${icon("alert", { size: "sm" })}<span>${esc(t)}</span>`; err.hidden = false; };
    inp.addEventListener("input", () => { err.hidden = true; });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const u = inp.value.trim();
      if (!NAME_RE.test(u)) { showErr("Usernames are 3-16 letters, numbers or _"); return; }
      const btn = form.querySelector("button"); btn.disabled = true;
      try {
        const r = await social.request(u);
        toast(r === "friends" ? `You and ${u} are now friends` : `Request sent to ${u}`);
        inp.value = ""; await load();
      } catch (ex) { showErr(supa.errorText(ex)); }
      finally { btn.disabled = false; }
    });
    body.querySelector("#fr-copy").onclick = async () => { if (await copyText(share)) toast("Link copied"); };
  }

  body.addEventListener("click", async e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const u = b.closest("[data-u]").dataset.u, act = b.dataset.act;
    b.disabled = true;
    try {
      if (act === "accept") { await social.respond(u, true); toast(`You and ${u} are now friends`); }
      else { await social.respond(u, false); toast(act === "unfriend" ? `Removed ${u}` : act === "cancel" ? "Request cancelled" : "Request declined"); }
      await load();
    } catch (ex) { b.disabled = false; toast(supa.errorText(ex), { kind: "bad" }); }
  });

  // new requests arrive through the shared 30 s inbox poll
  let lastReq = null;
  const stopInbox = social.inbox.start(ib => {
    const key = JSON.stringify(ib.requests || []);
    if (lastReq !== null && key !== lastReq) load();
    lastReq = key;
  });
  const unsub = account.on("change", () => load());
  import("../ui/inbox-banner.js?v=2.0.0-dev.2").then(m => m.start()).catch(() => {});   // game invites (M1)
  await load();
  return () => { alive = false; stopInbox(); unsub(); };
}

export default { title, render };
