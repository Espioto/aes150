// #/u/<username> — public profile card + friendship button + "Report this name". Owner: B1.  PLAN §2.2, §5.7
import { esc, icon, toast, emptyState, progressBar, deckLabel } from "../ui/components.js?v=2.0.0-dev.2";
import { DECKS } from "../../data/index.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";

export const title = "Profile";

export async function render(el, ctx) {
  const username = decodeURIComponent((ctx && ctx.params && ctx.params[0]) || "").trim();
  let alive = true;
  el.innerHTML = `<div class="page-head"><div><h1>${esc(username || "Profile")}</h1></div></div><div id="pf-body"><div class="skel" style="height:200px"></div></div>`;
  const body = el.querySelector("#pf-body");
  if (!username) { body.innerHTML = emptyState({ icon: "user", title: "No username given", action: `<a class="btn btn-primary" href="#/ranks">Leaderboard</a>` }); return; }

  let social, supa;
  try { [social, supa] = await Promise.all([import("../net/social.js?v=2.0.0-dev.2"), import("../net/supa.js?v=2.0.0-dev.2")]); }
  catch { body.innerHTML = `<div class="notice notice-warn">${icon("alert")}<div>Can't reach the server right now. Studying works offline.</div></div>`; return; }

  async function load() {
    let p;
    try { p = await social.card(username); }
    catch (e) { if (alive) body.innerHTML = `<div class="notice notice-warn" role="status">${icon("alert")}<div>${esc(supa.errorText(e))}</div></div>`; return; }
    if (!alive) return;
    if (!p) { body.innerHTML = emptyState({ icon: "user", title: "No one has that username", text: "Check the spelling — usernames are not case-sensitive.", action: `<a class="btn btn-secondary" href="#/ranks">Leaderboard</a>` }); return; }
    if (ctx && ctx.setTitle) ctx.setTitle(p.username);
    el.querySelector("h1").textContent = p.username;
    const totals = {};
    try { for (const d of DECKS) totals[d.id] = (store.stats().byDeck[d.id] || {}).total || 0; } catch {}
    const deckRows = DECKS.filter(d => totals[d.id]).map(d => {
      const n = (p.decks && p.decks[d.id]) || 0, t = totals[d.id];
      return `<div class="mb3"><div class="row" style="justify-content:space-between"><span class="small">${esc(deckLabel(d.id))}</span><span class="small tnum muted">${n} / ${t}</span></div>${progressBar(t ? (100 * n) / t : 0, { label: `${deckLabel(d.id)}: ${n} of ${t} mastered` })}</div>`;
    }).join("");
    const since = p.created_at ? new Date(p.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
    body.innerHTML = `
      <section class="card mb4">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <div class="row nowrap"><span class="count-pill" aria-hidden="true" style="min-width:48px;height:48px;font-size:18px">${esc(p.username.slice(0, 2).toUpperCase())}</span>
            <div><b>${esc(p.username)}</b>${p.is_me ? ` <span class="badge badge-info">You</span>` : ""}${p.active ? ` <span class="badge badge-ok">online</span>` : ""}
              <div class="muted small">${since ? `Joined ${esc(since)}` : ""}</div></div></div>
          <div class="row" id="pf-actions">${actionsHtml(p)}</div>
        </div>
        <dl class="kv mt4"><dt>Mastered</dt><dd class="tnum">${p.mastered ?? 0}</dd><dt>Seen</dt><dd class="tnum">${p.seen ?? 0}</dd>
          <dt>XP</dt><dd class="tnum">${(p.xp ?? 0).toLocaleString()}</dd><dt>Streak</dt><dd class="tnum">${p.streak ?? 0} day${p.streak === 1 ? "" : "s"}</dd></dl>
      </section>
      ${deckRows ? `<section class="card mb4"><h2 class="card-title">Mastered by deck</h2>${deckRows}</section>` : ""}
      ${p.is_me ? "" : `<p class="small"><button class="linkbtn" type="button" id="pf-report">${icon("flag", { size: "sm" })} Report this name</button></p>`}`;
    wire(p);
  }

  function actionsHtml(p) {
    if (p.is_me) return `<a class="btn btn-secondary btn-sm" href="#/settings">Account settings</a>`;
    if (!p.signed_in) return `<button class="btn btn-secondary btn-sm" data-act="pick" type="button">Pick a username to add friends</button>`;
    switch (p.friend) {
      case "friends": return `<span class="badge badge-ok">${icon("check", { size: "sm" })} Friends</span><a class="btn btn-secondary btn-sm" href="#/room?invite=${encodeURIComponent(p.username)}">Invite to a game</a><button class="btn btn-ghost btn-sm" data-act="remove" type="button">Remove</button>`;
      case "incoming": return `<button class="btn btn-primary btn-sm" data-act="accept" type="button">Accept request</button><button class="btn btn-ghost btn-sm" data-act="remove" type="button">Decline</button>`;
      case "outgoing": return `<span class="faint small">Request sent</span><button class="btn btn-ghost btn-sm" data-act="remove" type="button">Cancel</button>`;
      default: return `<button class="btn btn-primary btn-sm" data-act="add" type="button">${icon("users", { size: "sm" })}<span>Add friend</span></button>`;
    }
  }

  function wire(p) {
    body.querySelector("#pf-actions").addEventListener("click", async e => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      if (b.dataset.act === "pick") { (await import("../ui/modals.js?v=2.0.0-dev.2")).openOnboarding(); return; }
      b.disabled = true;
      try {
        if (b.dataset.act === "add") { const r = await social.request(p.username); toast(r === "friends" ? `You and ${p.username} are now friends` : "Request sent"); }
        else if (b.dataset.act === "accept") { await social.respond(p.username, true); toast(`You and ${p.username} are now friends`); }
        else { await social.respond(p.username, false); toast("Done"); }
        await load();
      } catch (ex) {
        b.disabled = false;
        toast(ex && ex.code === "no_profile" ? "Pick a username first" : supa.errorText(ex), { kind: "bad" });
      }
    });
    const rep = body.querySelector("#pf-report");
    if (rep) rep.onclick = async () => {
      const m = await import("../ui/modals.js?v=2.0.0-dev.2");
      const md = m.openModal({
        title: "Report this name",
        body: `<p>Report <b>${esc(p.username)}</b> as offensive or impersonating someone? The admin will review it. Your report is not shown to anyone else.</p>
               <label class="field"><span class="label">Why? <span class="muted">(optional)</span></span><input class="input" id="rp-why" maxlength="200" autocomplete="off"></label>`,
        actions: [{ label: "Cancel", kind: "ghost" }, { label: "Send report", kind: "danger", onClick: async () => {
          const why = (md.el.querySelector("#rp-why") || {}).value || "";
          try { const fb = await import("../net/feedback.js?v=2.0.0-dev.2"); const r = await fb.sendOrQueue({ kind: "report_user", message: `Report username "${p.username}"${why ? ": " + why : ""}`, page: location.hash });
                toast(r === "sent" ? "Report sent — thank you" : "Saved — it will be sent when you're back online"); }
          catch { toast("Couldn't send the report", { kind: "bad" }); }
          md.close();
        } }],
      });
    };
  }

  import("../ui/inbox-banner.js?v=2.0.0-dev.2").then(m => m.start()).catch(() => {});   // game invites (M1)
  await load();
  return () => { alive = false; };
}

export default { title, render };
