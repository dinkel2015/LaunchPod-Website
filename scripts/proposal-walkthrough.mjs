/* =====================================================================
   Walk one real PropDoc proposal through the whole client journey,
   against Square SANDBOX, the live Supabase project and live ClickUp,
   using the real /api handlers behind a local shim:

     proposal link -> account -> checkout -> ClickUp folder -> dashboard
     -> plan change (+ team alert) -> end contract (+ alert) -> withdraw

     node --env-file=.env scripts/proposal-walkthrough.mjs <proposalId>
     node --env-file=.env scripts/proposal-walkthrough.mjs --cleanup <stamp>

   The client is a throwaway e2e-<digits>@launchpodmedia.com account (the
   only shape e2e_purge_client accepts). Its data is KEPT after the run
   so the dashboard can be looked at; --cleanup removes the client, its
   ClickUp folder and the alert tasks the run created.
   ===================================================================== */

import { createServer } from "node:http";
import { writeFileSync, readFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

if (process.env.SQUARE_ENV !== "sandbox") {
  console.error("Refusing to run: SQUARE_ENV must be sandbox.");
  process.exit(1);
}
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const CU = (p, init = {}) => fetch(`https://api.clickup.com/api/v2${p}`, {
  ...init, headers: { Authorization: process.env.CLICKUP_API_TOKEN, "Content-Type": "application/json", ...(init.headers || {}) },
}).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const stateFile = (stamp) => join(tmpdir(), `lpm-walkthrough-${stamp}.json`);

/* ------------------------------ cleanup ------------------------------ */
if (process.argv[2] === "--cleanup") {
  const st = JSON.parse(readFileSync(stateFile(process.argv[3]), "utf8"));
  const { error } = await db.rpc("e2e_purge_client", { p_client: st.userId });
  console.log("client rows purged:", !error, error?.message ?? "");
  await db.auth.admin.deleteUser(st.userId).catch(() => {});
  if (st.folderId) console.log("ClickUp folder deleted:", (await CU(`/folder/${st.folderId}`, { method: "DELETE" })).status === 200);
  const alerts = await CU(`/list/${process.env.CLICKUP_ALERTS_LIST_ID}/task?include_closed=true`);
  for (const t of alerts.body.tasks || []) {
    if (t.name.includes(st.company)) console.log("alert deleted:", t.name, (await CU(`/task/${t.id}`, { method: "DELETE" })).status);
  }
  unlinkSync(stateFile(process.argv[3]));
  process.exit(0);
}

/* ------------------------------ the run ------------------------------ */
const proposalId = process.argv[2];
if (!proposalId) { console.error("usage: proposal-walkthrough.mjs <proposalId>"); process.exit(1); }
if (!process.env.CLICKUP_ALERTS_LIST_ID) { console.error("Set CLICKUP_ALERTS_LIST_ID"); process.exit(1); }

const routes = {};
for (const r of ["proposal", "account", "checkout", "plan-change", "contract"]) {
  routes[`/api/${r}`] = (await import(`../api/${r}.js`)).default;
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const handler = routes[url.pathname];
  if (!handler) { res.statusCode = 404; return res.end("{}"); }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  req.body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  req.query = Object.fromEntries(url.searchParams);
  res.status = (c) => { res.statusCode = c; return res; };
  res.send = (b) => { res.end(b); return res; };
  await handler(req, res);
});
await new Promise((r) => server.listen(4013, r));
const BASE = "http://127.0.0.1:4013";
const call = (path, body, token, method = "POST") => fetch(`${BASE}${path}`, {
  method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: method === "POST" ? JSON.stringify(body) : undefined,
}).then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }));

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail !== "" ? ` — ${detail}` : ""}`); ok ? pass++ : fail++; };
const $ = (cents) => `$${(cents / 100).toLocaleString("en-US")}`;

const stamp = Date.now();
const email = `e2e-${stamp}@launchpodmedia.com`;
const password = `Walk-${stamp}-ok`;

console.log(`\n1. PROPOSAL LINK  /portal?proposal=${proposalId}`);
const prop = await call(`/api/proposal?id=${proposalId}`, null, null, "GET");
check("proposal loads", prop.status === 200, `${prop.data.clientName} · ${prop.data.company}`);
const sel = prop.data.selection;
console.log(`     package: ${sel.path}, Orbit ${sel.orbit.tier}, discounts: ${JSON.stringify(prop.data.proposalDiscounts)}`);

const company = `TEST ${prop.data.company} ${stamp}`;
writeFileSync(stateFile(stamp), JSON.stringify({ company, email }));

console.log("\n2. ACCOUNT (created at checkout)");
const acct = await call("/api/account", { name: `${prop.data.clientName} (test)`, company, email, password });
check("account created", acct.status === 201, acct.data.error ?? "");
const login = await fetch(`${process.env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: "POST", headers: { "Content-Type": "application/json", apikey: process.env.SUPABASE_ANON_KEY },
  body: JSON.stringify({ email, password }),
}).then((r) => r.json());
const token = login.access_token, userId = login.user?.id;
check("signed in", Boolean(token));
writeFileSync(stateFile(stamp), JSON.stringify({ company, email, userId }));

console.log("\n3. CHECKOUT (Square sandbox)");
const tos = { text: "LAUNCHPOD MEDIA STANDARD SERVICE AGREEMENT\n\nWalkthrough test document.", rev: "walkthrough" };
const noProposal = await call("/api/checkout", { selection: sel, sourceId: "cnon:card-nonce-ok", tos }, token);
check("Orbit-only without the proposal is refused", noProposal.status === 400, noProposal.data.error);
const declined = await call("/api/checkout", { selection: { ...sel, proposalDiscounts: ["partner_referral", "employee"] }, sourceId: "cnon:card-declined", tos, proposalId }, token);
check("a declined card fails cleanly", declined.status >= 400, declined.data.error);
const out = await call("/api/checkout", { selection: { ...sel, proposalDiscounts: ["employee"] }, sourceId: "cnon:card-nonce-ok", tos, proposalId }, token);
check("checkout succeeds", out.status === 200, out.data.error ?? `charged ${$(out.data.chargedTodayCents ?? 0)}`);

const { data: sub } = await db.from("subscriptions")
  .select("id, path, status, charged_today_cents, recurring_cents, billing_anchor, next_charge_on, proposal_id, selection, clickup_folder_id, clickup_dashboard_url")
  .eq("client_id", userId).eq("status", "active").single();
check("package is Orbit-only", sub?.path === "orbit");
check("charged the proposal's price today", sub?.charged_today_cents === 300000, $(sub?.charged_today_cents ?? 0));
check("monthly is the proposal's price", sub?.recurring_cents === 300000, `${$(sub?.recurring_cents ?? 0)}/mo`);
check("a forged discount from the browser was ignored", (sub?.selection?.proposalDiscounts ?? []).length === 0);
check("linked to the proposal", sub?.proposal_id === proposalId);
console.log(`     status ${sub?.status}, billing from ${sub?.billing_anchor}, next charge ${sub?.next_charge_on}`);
const again = await call("/api/checkout", { selection: sel, sourceId: "cnon:card-nonce-ok", tos, proposalId }, token);
check("a second package is refused", again.status === 409, again.data.error);

console.log("\n4. CLICKUP PROVISIONING");
const folder = sub?.clickup_folder_id ? await CU(`/folder/${sub.clickup_folder_id}`) : { status: 0, body: {} };
writeFileSync(stateFile(stamp), JSON.stringify({ company, email, userId, folderId: sub?.clickup_folder_id }));
check("client folder created in Delivery", folder.status === 200, folder.body?.name);
check("lists for an Orbit client", JSON.stringify((folder.body.lists || []).map((l) => l.name)) !== "[]", (folder.body.lists || []).map((l) => l.name).join(", "));
console.log(`     dashboard: ${sub?.clickup_dashboard_url}`);

console.log("\n5. PLAN CHANGE from the dashboard (add Web Pod)");
const more = { ...sub.selection, pods: { ...sub.selection.pods, web: { ...sub.selection.pods.web, enabled: true } } };
const change = await call("/api/plan-change", { selection: more }, token);
check("plan change scheduled", change.status === 200, change.data.error ?? `effective ${change.data.effectiveAt}, new ${$(change.data.newRecurringCents ?? change.data.toRecurringCents ?? 0)}/mo`);
const switchPkg = await call("/api/plan-change", { selection: { ...more, path: "postcast" } }, token);
check("switching package type is refused", switchPkg.status === 400, switchPkg.data.error);

console.log("\n6. END CONTRACT");
const noConfirm = await call("/api/contract", { action: "cancel", reason: "budget", confirm: "end?" }, token);
check("needs END typed", noConfirm.status === 400, noConfirm.data.error);
const cancel = await call("/api/contract", { action: "cancel", reason: "budget", details: "Walkthrough test", confirm: "END" }, token);
check("cancellation recorded", cancel.status === 200, `effective ${cancel.data.effectiveOn}`);
const { data: pc } = await db.from("plan_changes").select("status").eq("subscription_id", sub.id);
check("pending plan change was canceled with it", (pc || []).every((r) => r.status === "canceled"));
const blocked = await call("/api/plan-change", { selection: more }, token);
check("plan changes are blocked while ending", blocked.status === 409, blocked.data.error);
const withdraw = await call("/api/contract", { action: "withdraw" }, token);
check("cancellation withdrawn", withdraw.status === 200);
const { data: after } = await db.from("subscriptions").select("cancel_effective_on, status").eq("id", sub.id).single();
check("contract continues", after?.cancel_effective_on === null && after?.status === "active");

console.log("\n7. TEAM ALERTS in ClickUp");
const alerts = await CU(`/list/${process.env.CLICKUP_ALERTS_LIST_ID}/task`);
const mine = (alerts.body.tasks || []).filter((t) => t.name.includes(company));
for (const t of mine) console.log(`     • ${t.name}`);
check("plan change, cancellation and withdrawal each alerted", mine.length === 3, `${mine.length} tasks`);

server.close();
console.log(`\n${pass} passed, ${fail} failed`);
console.log(`\nKept for viewing. Sign in at the local portal as ${email}`);
console.log(`Clean up: node --env-file=.env scripts/proposal-walkthrough.mjs --cleanup ${stamp}\n`);
process.exit(fail ? 1 : 0);
