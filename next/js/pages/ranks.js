// #/ranks — leaderboard (Everyone / Friends · Mastery / XP · my row pinned). Owner: B1.  PLAN §2.2, §5.4
import { esc, icon, emptyState } from "../ui/components.js?v=2.0.0-dev.2";

export const title = "Leaderboard";

const offline = (msg) => `<div class="notice notice-warn" role="status">${icon("alert")}<div>${esc(msg)}</div></div>`;

export async function render(el, ctx) {
  const q = ctx && ctx.query;
  let scope = (q && q.get("scope")) === "friends" ? "friends" : "all";
  let metric = (q && q.get("metric")) === "xp" ? "xp" : "mastery";
  let alive = true, me = null;

  el.innerHTML = `
    <div class="page-head"><div><h1>Leaderboard</h1>
      <p>Ranked by items mastered (typed from memory twice). Scores are reported by each browser and checked by the server.</p></div></div>
    <div class="tabs" role="tablist" aria-label="Who">
      <button class="tab" role="tab" data-scope="all" type="button">Everyone</button>
      <button class="tab" role="tab" data-scope="friends" type="button">Friends</button>
    </div>
    <div class="row mb4" style="justify-content:space-between">
      <div class="seg" role="group" aria-label="Rank by">
        <button type="button" data-metric="mastery">Mastered</button><button type="button" data-metric="xp">XP</button>
      </div>
      <button class="btn btn-ghost btn-sm" type="button" id="lb-refresh">${icon("refresh", { size: "sm" })}<span>Refresh</span></button>
    </div>
    <div id="lb-who" class="mb4"></div>
    <div id="lb-body" aria-live="polite"><div class="skel" style="height:220px"></div></div>`;

  const body = el.querySelector("#lb-body"), who = el.querySelector("#lb-who");
  const paintCtl = () => {
    el.querySelectorAll("[data-scope]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.scope === scope)));
    el.querySelectorAll("[data-metric]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.metric === metric)));
  };

  let social, account;
  try { [social, account] = await Promise.all([import("../net/social.js?v=2.0.0-dev.2"), import("../net/account.js?v=2.0.0-dev.2")]); }
  catch { body.innerHTML = offline("Can't reach the server right now. Studying works offline."); return; }
  const { errorText } = await import("../net/supa.js?v=2.0.0-dev.2");

  async function load(fresh = false) {
    paintCtl();
    body.innerHTML = `<div class="skel" style="height:220px"></div>`;
    try {
      me = await account.me().catch(() => null);
      if (!alive) return;
      who.innerHTML = me ? "" : `<div class="notice notice-info">${icon("user")}<div class="grow">Pick a username to appear on the leaderboard and add friends. Studying doesn't need one.</div><button class="btn btn-secondary btn-sm" type="button" id="lb-pick">Pick a username</button></div>`;
      const pick = who.querySelector("#lb-pick");
      if (pick) pick.onclick = async () => { const m = await import("../ui/modals.js?v=2.0.0-dev.2"); m.openOnboarding(); };
      if (scope === "friends" && !me) { body.innerHTML = emptyState({ icon: "users", title: "Friends need a username", text: "Pick a username, then add classmates by theirs." }); return; }
      const res = await social.leaderboard({ scope, metric, limit: 100, fresh });
      if (!alive) return;
      paintTable(res);
    } catch (e) {
      if (!alive) return;
      body.innerHTML = offline(errorText(e));
    }
  }

  function row(r, extraCls = "") {
    const name = `<a href="#/u/${encodeURIComponent(r.username)}">${esc(r.username)}</a>${r.is_me ? ` <span class="badge badge-info">You</span>` : ""}${r.is_friend ? ` <span class="badge">Friend</span>` : ""}${r.active ? ` <span class="faint small" title="Active in the last 5 minutes">· online</span>` : ""}`;
    return `<tr class="${r.is_me ? "me" : ""} ${extraCls}"><td class="num" data-label="Rank">${r.rank}</td><td data-label="Name">${name}</td>
      <td class="num" data-label="Mastered">${r.mastered ?? 0}</td><td class="num" data-label="XP">${(r.xp ?? 0).toLocaleString()}</td><td class="num" data-label="Streak">${r.streak ?? 0}</td></tr>`;
  }
  function paintTable(res) {
    const rows = res.rows || [];
    if (!rows.length) {
      body.innerHTML = scope === "friends"
        ? emptyState({ icon: "users", title: "No friends yet", text: "Add classmates by username and compare progress here.", action: `<a class="btn btn-primary" href="#/friends">Add friends</a>` })
        : emptyState({ icon: "trophy", title: "Nobody on the board yet", text: "Master an item in Learn to be the first.", action: `<a class="btn btn-primary" href="#/learn">Start learning</a>` });
      return;
    }
    const mine = res.me && !rows.some(r => r.is_me) ? `<tr aria-hidden="true"><td colspan="5" class="faint" style="text-align:center">⋯</td></tr>` + row({ ...res.me, is_me: true }) : "";
    body.innerHTML = `
      ${res.me ? `<p class="muted mb3">You are <b>#${res.me.rank}</b> of ${res.total} by ${metric === "xp" ? "XP" : "items mastered"}.</p>` : ""}
      <div class="table-wrap"><table class="table stack-sm">
        <caption class="sr-only">${scope === "friends" ? "Friends" : "Everyone"}, ranked by ${metric === "xp" ? "XP" : "items mastered"}</caption>
        <thead><tr><th class="num" scope="col">#</th><th scope="col">Name</th><th class="num" scope="col">Mastered</th><th class="num" scope="col">XP</th><th class="num" scope="col">Streak</th></tr></thead>
        <tbody>${rows.map(r => row(r)).join("")}${mine}</tbody></table></div>
      <p class="faint small mt3">Updated every minute. See something offensive? Open the name and use “Report this name”.</p>`;
  }

  el.addEventListener("click", e => {
    const s = e.target.closest("[data-scope]"), m = e.target.closest("[data-metric]");
    if (s && s.dataset.scope !== scope) { scope = s.dataset.scope; load(); }
    else if (m && m.dataset.metric !== metric) { metric = m.dataset.metric; load(); }
    else if (e.target.closest("#lb-refresh")) load(true);
  });
  const unsub = account.on("change", () => load(true));
  load();
  return () => { alive = false; unsub(); };
}

export default { title, render };
