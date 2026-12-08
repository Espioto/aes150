// #/settings — PLAN §2.2. Owner: F1.
import { FLAGS, SUPABASE_URL, VERSION } from "../config.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { esc, icon, toast, copyText, downloadText, h } from "../ui/components.js?v=2.0.0-dev.2";
import { openModal, openOnboarding, openRecover, showRecoveryCode, loadAccount, accountErrorText, outboxCount, flushOutbox } from "../ui/modals.js?v=2.0.0-dev.2";
import { refreshAccount } from "../ui/shell.js?v=2.0.0-dev.2";

export const title = "Settings";

const seg = (name, value, opts) => `<div class="seg" role="group" aria-label="${esc(name)}">${opts.map(([v, l]) =>
  `<button type="button" data-set="${name}" data-val="${v}" aria-pressed="${String(v) === String(value)}">${esc(l)}</button>`).join("")}</div>`;

export async function render(el, ctx) {
  const S = store.settings.get();
  const queued = outboxCount();
  el.classList.add("narrow");
  el.innerHTML = `
  <div class="page-head"><div><h1>Settings</h1><p>Progress is saved in this browser. Use a progress code to move it to another device.</p></div></div>

  <section class="card mb4" aria-labelledby="s-learn"><h2 class="card-title" id="s-learn">Learning</h2>
    <label class="switch"><span><b>Auto-advance</b><br><span class="muted small">Move on 1.5 s after a correct answer. Off: the answer stays until you press Next.</span></span>
      <input type="checkbox" data-toggle="autoAdvance" ${S.autoAdvance ? "checked" : ""}></label>
    <hr style="margin:12px 0">
    <div class="spread"><span><b>Exercise mix</b><br><span class="muted small">More typing = harder, closer to the exam.</span></span>${seg("mix", S.mix, [["balanced", "Balanced"], ["typing", "More typing"], ["lighter", "Lighter"]])}</div>
    <hr style="margin:12px 0">
    <div class="spread"><b>Round length</b>${seg("length", S.length, [[8, "8"], [10, "10"], [15, "15"]])}</div>
  </section>

  <section class="card mb4" aria-labelledby="s-disp"><h2 class="card-title" id="s-disp">Display</h2>
    <div class="spread"><b>Text size</b>${seg("textSize", S.textSize, [[100, "Normal"], [112, "Larger"], [125, "Largest"]])}</div>
    <hr style="margin:12px 0">
    <label class="switch"><span><b>Reduce motion</b><br><span class="muted small">Turns off animations and confetti.</span></span>
      <input type="checkbox" data-toggle="reducedMotion" ${S.reducedMotion ? "checked" : ""}></label>
  </section>

  <section class="card mb4" aria-labelledby="s-acct" id="account"><h2 class="card-title" id="s-acct">Account</h2><div id="acctBody" class="muted">…</div></section>

  <section class="card mb4" aria-labelledby="s-bk"><h2 class="card-title" id="s-bk">Move or back up progress</h2>
    <p class="muted small">Copy the code here, then paste it under “Restore” on your other device. It contains only your study progress.</p>
    <div class="row mb3"><button class="btn btn-secondary" type="button" id="exp">${icon("copy")}Copy progress code</button>
      <button class="btn btn-ghost" type="button" id="expDl">${icon("download")}Download .txt</button></div>
    <label class="field mb2"><span class="label">Restore from a code</span>
      <textarea class="textarea mono" id="impText" style="min-height:76px;font-size:.75rem" placeholder="Paste a progress code (starts with AES150M2:)" spellcheck="false" autocomplete="off"></textarea>
      <div class="error" id="impErr" hidden role="alert"></div></label>
    <button class="btn btn-secondary" type="button" id="imp">${icon("upload")}Restore progress</button>
  </section>

  ${queued ? `<section class="card mb4"><h2 class="card-title">Reports waiting to be sent</h2><p class="muted small">${queued} feedback report${queued === 1 ? " is" : "s are"} saved on this device because the server couldn't be reached.</p><button class="btn btn-secondary btn-sm" type="button" id="flush">${icon("refresh")}Try sending now</button></section>` : ""}

  <section class="card mb4" aria-labelledby="s-rs"><h2 class="card-title" id="s-rs">Reset</h2>
    <p class="muted small">Deletes all progress, XP and streaks on this device. Settings stay.</p>
    <button class="btn btn-danger" type="button" id="reset">${icon("trash")}Reset all progress</button></section>

  <p class="faint small">Version ${esc(VERSION)} · <a href="#/about">About this site</a></p>`;

  el.addEventListener("click", e => {
    const b = e.target.closest("[data-set]"); if (!b) return;
    let v = b.dataset.val; if (/^\d+$/.test(v)) v = +v;
    store.settings.set(b.dataset.set, v);
    b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  });
  el.querySelectorAll("[data-toggle]").forEach(inp => inp.addEventListener("change", () => store.settings.set(inp.dataset.toggle, inp.checked)));

  el.querySelector("#exp").onclick = async () => { const ok = await copyText(store.exportCode()); toast(ok ? "Progress code copied" : "Couldn't copy — use Download instead", { kind: ok ? "ok" : "warn" }); };
  el.querySelector("#expDl").onclick = () => downloadText("aes150-progress-code.txt", store.exportCode());
  el.querySelector("#imp").onclick = () => {
    const t = el.querySelector("#impText"), err = el.querySelector("#impErr");
    try {
      const r = store.importCode(t.value);
      err.hidden = true; t.value = "";
      toast(`Progress restored (${r.items} questions)`);
    } catch (ex) { err.innerHTML = `${icon("alert", { size: "sm" })}<span>${esc(ex.message)}</span>`; err.hidden = false; t.focus(); }
  };
  const fl = el.querySelector("#flush");
  if (fl) fl.onclick = async () => { const n = await flushOutbox(); toast(n ? `Sent ${n}` : "Still can't reach the server — we'll keep trying", { kind: n ? "ok" : "warn" }); if (n) ctx.rerender(); };
  el.querySelector("#reset").onclick = () => {
    const m = openModal({ title: "Reset all progress?", body: `<p>This deletes every answer, XP and your streak on this device. It can't be undone — copy a progress code first if you might want it back.</p>`,
      actions: [{ label: "Cancel", kind: "ghost" }, { label: "Reset", kind: "danger", onClick: () => { store.reset(); m.close(); toast("Progress reset"); ctx.rerender(); } }] });
  };
  accountSection(el.querySelector("#acctBody"), ctx);
}

async function accountSection(box, ctx) {
  const soon = () => { box.innerHTML = `<p class="mb0">Usernames are coming soon — you can study now. Your progress is saved on this device either way.</p>`; };
  if (!FLAGS.social || !SUPABASE_URL) return soon();
  const acc = await loadAccount(); if (!acc) return soon();
  let me = null; try { me = acc.me ? await acc.me() : null; } catch {}
  if (!me || !me.username) {
    box.innerHTML = `<p>No username on this device.</p><div class="row"><button class="btn btn-primary btn-sm" type="button" id="pick">Pick a username</button><button class="btn btn-secondary btn-sm" type="button" id="rec">${icon("key")}Use my username on this device</button></div>`;
    box.querySelector("#pick").onclick = () => openOnboarding();
    box.querySelector("#rec").onclick = () => { const m = openRecover(); };
    return;
  }
  box.innerHTML = `<p>Signed in as <b style="color:var(--text)">${esc(me.username)}</b>.</p>
    <div class="row"><button class="btn btn-secondary btn-sm" type="button" id="code">${icon("key")}New recovery code</button>
    <button class="btn btn-secondary btn-sm" type="button" id="ren">Rename</button>
    <button class="btn btn-ghost btn-sm" type="button" id="out">Sign out this device</button></div>
    <p class="hint">Lost your code? Make a new one here while you're still signed in. One rename per 24 hours.</p>`;
  box.querySelector("#code").onclick = async () => {
    try { const r = await acc.newCode(); const m = openModal({ title: "Save your recovery code" }); showRecoveryCode(m, me.username, typeof r === "string" ? r : r.code); }
    catch (e) { toast(accountErrorText(e), { kind: "bad" }); }
  };
  box.querySelector("#ren").onclick = () => {
    const f = h("form", { novalidate: true });
    f.innerHTML = `<label class="field"><span class="label">New username</span><input class="input" name="n" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="hint">3-16 letters, numbers or _ .</div><div class="error" hidden role="alert"></div></label>`;
    const m = openModal({ title: "Rename", body: f, actions: [{ label: "Cancel", kind: "ghost" }, { label: "Rename", kind: "primary", onClick: () => f.requestSubmit() }] });
    f.addEventListener("submit", async e => {
      e.preventDefault(); const er = f.querySelector(".error");
      try { await acc.rename(f.n.value.trim()); m.close(); toast("Renamed"); refreshAccount(); ctx.rerender(); }
      catch (ex) { er.textContent = accountErrorText(ex); er.hidden = false; }
    });
  };
  box.querySelector("#out").onclick = async () => { try { await acc.signOut(); } catch {} refreshAccount(); ctx.rerender(); };
}
