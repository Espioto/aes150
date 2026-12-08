// #/admin — review queue for Feedback / "Disagree?" / name reports, user moderation, remote switches. Owner: B1.  PLAN §5.7
// Visible to profiles with is_admin (server enforces it; this page only hides itself otherwise).
import { esc, icon, toast, copyText, emptyState, sourceLine, flagBadge } from "../ui/components.js?v=2.0.0-dev.3";
import { BY_ID } from "../../data/index.js?v=2.0.0-dev.3";

export const title = "Review queue";
const STATUSES = [["new", "New"], ["accepted", "Accepted"], ["fixed", "Fixed"], ["rejected", "Rejected"], ["dup", "Duplicate"], ["all", "All"]];
const KINDS = [["", "All kinds"], ["disagree", "Disagree?"], ["wrong", "Something is wrong"], ["content", "Content"], ["bug", "Bug"], ["idea", "Idea"], ["other", "Other"], ["feedback", "Feedback"], ["report_user", "Name report"]];
const KIND_LABEL = Object.fromEntries(KINDS);

export async function render(el) {
  let alive = true, status = "new", kind = "";
  el.innerHTML = `<div class="page-head"><div><h1>Review queue</h1><p>Feedback and “Disagree?” reports. Text here is never shown to other students.</p></div></div><div id="ad-body"><div class="skel" style="height:200px"></div></div>`;
  const body = el.querySelector("#ad-body");
  let rpc, account, supa;
  try { supa = await import("../net/supa.js?v=2.0.0-dev.3"); rpc = supa.rpc; account = await import("../net/account.js?v=2.0.0-dev.3"); }
  catch { body.innerHTML = `<div class="notice notice-warn">${icon("alert")}<div>Can't reach the server right now.</div></div>`; return; }

  const me = await account.me({ fresh: true }).catch(() => null);
  if (!alive) return;
  if (!me || !me.is_admin) { body.innerHTML = emptyState({ icon: "shield", title: "Admins only", text: "This page is for the site admin.", action: `<a class="btn btn-primary" href="#/home">Home</a>` }); return; }

  body.innerHTML = `
    <div id="ad-stats" class="row mb4"></div>
    <div class="tabs" role="tablist" aria-label="Status">${STATUSES.map(([v, l]) => `<button class="tab" role="tab" type="button" data-st="${v}">${l}</button>`).join("")}</div>
    <div class="row mb4"><label class="sr-only" for="ad-kind">Kind</label>
      <select class="select" id="ad-kind" style="max-width:240px">${KINDS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select>
      <button class="btn btn-ghost btn-sm" type="button" id="ad-refresh">${icon("refresh", { size: "sm" })}<span>Refresh</span></button></div>
    <div id="ad-list" aria-live="polite"></div>
    <details class="card mt5"><summary><b>Users</b> — hide, ban, rename, free a name, make admin</summary>
      <form id="ad-user" class="mt3" novalidate>
        <div class="row"><input class="input" name="u" placeholder="username" maxlength="16" autocomplete="off" style="max-width:200px">
          <input class="input" name="nn" placeholder="new name (rename)" maxlength="16" autocomplete="off" style="max-width:200px"></div>
        <div class="row mt3">
          <button class="btn btn-secondary btn-sm" type="button" data-u="hide">Hide</button><button class="btn btn-secondary btn-sm" type="button" data-u="unhide">Unhide</button>
          <button class="btn btn-danger btn-sm" type="button" data-u="ban">Ban</button><button class="btn btn-secondary btn-sm" type="button" data-u="unban">Unban</button>
          <button class="btn btn-secondary btn-sm" type="button" data-u="rename">Rename</button><button class="btn btn-secondary btn-sm" type="button" data-u="admin">Make admin</button>
          <button class="btn btn-danger btn-sm" type="button" data-u="delete">Free the name (delete)</button></div>
      </form></details>
    <details class="card mt4"><summary><b>Switches</b> — remote off-switch, message of the day, item total</summary>
      <form id="ad-cfg" class="mt3" novalidate></form></details>`;

  const list = body.querySelector("#ad-list");
  const paintTabs = () => body.querySelectorAll("[data-st]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.st === status)));

  async function stats() {
    try {
      const s = await rpc("admin_stats", {}, { auth: "session" });
      const fb = s.feedback || {};
      body.querySelector("#ad-stats").innerHTML = [["Profiles", s.profiles], ["Active 1 h", s.active_1h], ["Active 24 h", s.active_24h], ["New reports", s.feedback_new], ["Accepted", fb.accepted || 0], ["Friendships", s.friendships], ["Rooms 24 h", s.rooms_24h]]
        .map(([l, v]) => `<span class="chip"><span class="muted">${l}</span>&nbsp;<b class="tnum">${v ?? 0}</b></span>`).join("");
      paintCfg(s.cfg || {});
    } catch (e) { body.querySelector("#ad-stats").innerHTML = `<span class="muted">${esc(supa.errorText(e))}</span>`; }
  }

  function itemBlock(id) {
    const it = id && BY_ID[id];
    if (!id) return "";
    if (!it) return `<div class="small muted">Item <span class="mono">${esc(id)}</span> (not in the current bank)</div>`;
    let src = ""; try { src = sourceLine(it); } catch {}
    let flag = ""; try { flag = flagBadge(it) || ""; } catch {}
    const alts = Array.isArray(it.acc) && it.acc.length ? ` <span class="muted">(also accepted: ${esc(it.acc.join(", "))})</span>` : "";
    return `<div class="quote small mt2"><div><a href="#/item/${encodeURIComponent(id)}" class="mono">${esc(id)}</a> ${flag}</div>
      <div class="mt2">${esc(it.q || "")}</div><div class="mt2"><b>Our answer:</b> ${esc(it.a || "")}${alts}</div>
      ${it.confNote ? `<div class="mt2 muted">Flag note: ${esc(it.confNote)}</div>` : ""}
      ${src ? `<div class="faint mt2">${esc(src)}</div>` : ""}</div>`;
  }

  function fixRequest(f) {
    const it = f.item_id && BY_ID[f.item_id];
    if (f.kind === "disagree" && f.item_id) {
      return `In ${f.item_id}${it ? ` (“${it.q}” → “${it.a}”)` : ""} ${f.also_correct ? "also accept" : "consider changing the answer to"} “${f.proposed || ""}”` +
        ` — reason: ${f.message || "(none given)"}. Reported from ${f.page || "?"} (feedback #${f.id}).`;
    }
    return `Feedback #${f.id} (${KIND_LABEL[f.kind] || f.kind}) from ${f.username || "anonymous"} on ${f.page || "?"}: ${f.message || ""}`;
  }

  async function load() {
    paintTabs();
    list.innerHTML = `<div class="skel" style="height:160px"></div>`;
    try {
      const rows = await rpc("admin_feedback", { p_status: status, p_kind: kind || null, p_limit: 200, p_offset: 0 }, { auth: "session" });
      if (!alive) return;
      if (!rows.length) { list.innerHTML = emptyState({ icon: "check-circle", title: "Nothing here", text: status === "new" ? "No new reports." : "No reports with this status." }); return; }
      list.innerHTML = `<div class="list card card-tight">${rows.map(f => `
        <div class="list-row" data-id="${f.id}" style="flex-direction:column;align-items:stretch">
          <div class="row"><span class="badge ${f.kind === "disagree" ? "badge-flag" : ""}">${esc(KIND_LABEL[f.kind] || f.kind)}</span>
            <span class="badge">${esc(f.status)}</span>${f.item_open > 1 ? `<span class="badge badge-info">${f.item_open} open on this item</span>` : ""}
            <span class="grow"></span><span class="faint small">#${f.id} · ${esc(new Date(f.created_at).toLocaleString())} · ${esc(f.username || "no username")} · ${esc(f.page || "")}</span></div>
          ${itemBlock(f.item_id)}
          ${f.shown_answer ? `<div class="small mt2"><span class="muted">Shown answer:</span> ${esc(f.shown_answer)}</div>` : ""}
          ${f.proposed ? `<div class="mt2"><span class="muted">They say:</span> <b>${esc(f.proposed)}</b>${f.also_correct ? ` <span class="badge badge-info">should also count</span>` : ""}</div>` : ""}
          ${f.message ? `<div class="mt2" style="white-space:pre-wrap">${esc(f.message)}</div>` : ""}
          ${f.contact ? `<div class="small mt2"><span class="muted">Contact:</span> ${esc(f.contact)}</div>` : ""}
          ${f.admin_note ? `<div class="small mt2"><span class="muted">Note:</span> ${esc(f.admin_note)}</div>` : ""}
          <div class="row mt3">
            <input class="input" data-note placeholder="Note (optional)" maxlength="300" style="max-width:260px" aria-label="Note for report ${f.id}">
            <button class="btn btn-primary btn-sm" type="button" data-set="accepted">Accept</button>
            <button class="btn btn-secondary btn-sm" type="button" data-set="fixed">Mark fixed</button>
            <button class="btn btn-ghost btn-sm" type="button" data-set="rejected">Reject</button>
            <button class="btn btn-ghost btn-sm" type="button" data-set="dup">Duplicate</button>
            ${f.status !== "new" ? `<button class="btn btn-ghost btn-sm" type="button" data-set="new">Reopen</button>` : ""}
            <button class="btn btn-ghost btn-sm" type="button" data-copy>${icon("copy", { size: "sm" })}<span>Copy fix request</span></button>
          </div>
        </div>`).join("")}</div>`;
      list._rows = rows;
    } catch (e) { if (alive) list.innerHTML = `<div class="notice notice-warn">${icon("alert")}<div>${esc(supa.errorText(e))}</div></div>`; }
  }

  list.addEventListener("click", async e => {
    const row = e.target.closest("[data-id]"); if (!row) return;
    const id = Number(row.dataset.id), f = (list._rows || []).find(r => r.id === id);
    if (e.target.closest("[data-copy]")) { if (await copyText(fixRequest(f))) toast("Fix request copied"); return; }
    const b = e.target.closest("[data-set]"); if (!b) return;
    b.disabled = true;
    try {
      await rpc("admin_feedback_set", { p_id: id, p_status: b.dataset.set, p_note: row.querySelector("[data-note]").value.trim() || null }, { auth: "session" });
      toast(`#${id} → ${b.dataset.set}`); await load(); stats();
    } catch (ex) { b.disabled = false; toast(supa.errorText(ex), { kind: "bad" }); }
  });
  body.addEventListener("click", e => {
    const t = e.target.closest("[data-st]"); if (t && t.dataset.st !== status) { status = t.dataset.st; load(); }
    if (e.target.closest("#ad-refresh")) { load(); stats(); }
  });
  body.querySelector("#ad-kind").addEventListener("change", e => { kind = e.target.value; load(); });

  // users
  body.querySelector("#ad-user").addEventListener("click", async e => {
    const b = e.target.closest("[data-u]"); if (!b) return;
    const form = e.currentTarget, u = form.u.value.trim(), nn = form.nn.value.trim(), act = b.dataset.u;
    if (!u) { toast("Enter a username", { kind: "warn" }); return; }
    const args = { p_username: u, p_hidden: null, p_banned: null, p_new_name: null, p_admin: null };
    if (act === "hide") args.p_hidden = true; if (act === "unhide") args.p_hidden = false;
    if (act === "ban") args.p_banned = true; if (act === "unban") args.p_banned = false;
    if (act === "admin") args.p_admin = true;
    if (act === "rename") { if (!nn) { toast("Enter the new name", { kind: "warn" }); return; } args.p_new_name = nn; }
    if ((act === "delete" || act === "ban") && !confirm(`${act === "delete" ? "Delete" : "Ban"} ${u}?`)) return;
    try {
      if (act === "delete") { const ok = await rpc("admin_delete_profile", { p_username: u }, { auth: "session" }); toast(ok ? `${u} deleted — the name is free` : "No such user"); }
      else { const p = await rpc("admin_profile_set", args, { auth: "session" }); toast(`${p.username}: hidden ${p.hidden}, banned ${p.banned}, admin ${p.is_admin}`); }
      stats();
    } catch (ex) { toast(ex.code === "name_taken" ? "That name is taken" : supa.errorText(ex), { kind: "bad" }); }
  });

  // switches
  function paintCfg(cfg) {
    const f = cfg.flags || {};
    const form = body.querySelector("#ad-cfg");
    form.innerHTML = `
      ${["leaderboard", "friends", "multiplayer", "feedback"].map(k => `<label class="switch mb2"><span>${k[0].toUpperCase() + k.slice(1)}</span><input type="checkbox" data-flag="${k}" ${f[k] !== false ? "checked" : ""}></label>`).join("")}
      <label class="field mt3"><span class="label">Message of the day</span><input class="input" name="motd" maxlength="300" value="${esc(cfg.motd || "")}"></label>
      <label class="field"><span class="label">Total items (caps reported “mastered”)</span><input class="input" name="total" inputmode="numeric" value="${esc(cfg.total_items ?? "")}" style="max-width:120px"></label>
      <button class="btn btn-primary btn-sm" type="button" id="ad-cfg-save">Save switches</button>`;
    form.querySelector("#ad-cfg-save").onclick = async () => {
      try {
        const flags = {}; form.querySelectorAll("[data-flag]").forEach(i => flags[i.dataset.flag] = i.checked);
        await rpc("admin_set_cfg", { p_key: "flags", p_value: flags }, { auth: "session" });
        await rpc("admin_set_cfg", { p_key: "motd", p_value: form.motd.value }, { auth: "session" });
        const n = parseInt(form.total.value, 10); if (n > 0) await rpc("admin_set_cfg", { p_key: "total_items", p_value: n }, { auth: "session" });
        await supa.appConfig({ fresh: true }); toast("Switches saved");
      } catch (ex) { toast(supa.errorText(ex), { kind: "bad" }); }
    };
  }

  stats(); await load();
  return () => { alive = false; };
}

export default { title, render };
