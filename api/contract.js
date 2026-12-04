/* =====================================================================
   POST /api/contract

   Ends (or un-ends) a client's contract from the dashboard.

     { action: "cancel", reason, details, confirm: "END" }
     { action: "withdraw" }

   Follows the TOS "Termination for Convenience" clauses:
   * Orbit / Postcast / Webicast: 30 calendar days' notice through the
     portal. Cancellation takes effect at the end of the notice period;
     cycles that start before then are still billed. The billing cron
     (/api/billing/charge-cycle) stops charging and marks the
     subscription canceled when the effective date arrives.
   * Launch: no termination for convenience while the Launch Package is
     in progress (before Orbit billing starts) — the client is pointed to
     their account manager instead.
   * Audit: one-time, nothing to cancel.

   A request can be withdrawn any time before it takes effect. Every
   request and withdrawal is kept in cancellation_requests, and the team
   is alerted in ClickUp.
   ===================================================================== */

import { serviceClient, requireUser } from "./_lib/supabase.js";
import { cancellationEffectiveOn, parseDate, toDateString } from "./_lib/billing.js";
import { notifyTeam } from "./_lib/clickup.js";
import { json, fail, methodGuard, readBody } from "./_lib/http.js";

export const CANCEL_REASONS = ["budget", "results", "time", "switching", "show_ending", "other"];

const REASON_LABELS = {
  budget: "Budget",
  results: "Not seeing the results we wanted",
  time: "Our team doesn't have time for it",
  switching: "Moving to another provider or in-house",
  show_ending: "The show is ending",
  other: "Other",
};

export default async function handler(req, res) {
  if (!methodGuard(req, res, "POST")) return;

  const { user, error: authError } = await requireUser(req);
  if (authError) return json(res, 401, { error: authError });

  let body;
  try {
    body = readBody(req);
  } catch (e) {
    return json(res, 400, { error: e.message });
  }

  const db = serviceClient();

  try {
    const { data: sub, error: subErr } = await db
      .from("subscriptions")
      .select("id, path, status, billing_anchor, next_charge_on, recurring_cents, cancel_effective_on, selection")
      .eq("client_id", user.id)
      .in("status", ["active", "past_due"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (subErr) throw subErr;
    if (!sub) return json(res, 404, { error: "There's no active contract on this account." });

    const { data: client } = await db.from("clients").select("name, company, email").eq("id", user.id).maybeSingle();
    const who = `${client?.company || "A client"} (${client?.name || ""} · ${client?.email || user.email})`;

    if (body.action === "withdraw") {
      if (!sub.cancel_effective_on) return json(res, 400, { error: "There's no cancellation to withdraw." });

      const { error: updErr } = await db
        .from("subscriptions")
        .update({ cancel_requested_at: null, cancel_effective_on: null, cancel_reason: null })
        .eq("id", sub.id);
      if (updErr) throw updErr;
      await db
        .from("cancellation_requests")
        .update({ withdrawn_at: new Date().toISOString() })
        .eq("subscription_id", sub.id)
        .is("withdrawn_at", null);

      await notifyTeam({
        name: `Cancellation withdrawn: ${client?.company || user.email}`,
        description: `${who} withdrew their request to end their contract. Their plan continues as normal.`,
      });
      return json(res, 200, { withdrawn: true });
    }

    if (body.action !== "cancel") return json(res, 400, { error: "Unknown action." });

    if (String(body.confirm || "").trim().toUpperCase() !== "END") {
      return json(res, 400, { error: 'Type END to confirm.' });
    }
    const reason = CANCEL_REASONS.includes(body.reason) ? body.reason : null;
    if (!reason) return json(res, 400, { error: "Tell us why you're ending your contract." });
    const details = typeof body.details === "string" ? body.details.trim().slice(0, 2000) : "";

    if (sub.path === "audit") {
      return json(res, 400, { error: "The Podcast Audit is a one-time engagement — there's nothing recurring to cancel." });
    }

    const today = new Date();
    if (sub.path === "launch" && sub.billing_anchor && parseDate(sub.billing_anchor) > today) {
      return json(res, 409, {
        error: "Your Launch package is still in progress, and it can't be ended early under your agreement. Contact your account manager at management@launchpod.media to talk it through.",
        code: "LAUNCH_IN_PROGRESS",
      });
    }

    if (sub.cancel_effective_on) {
      return json(res, 200, { effectiveOn: sub.cancel_effective_on, alreadyRequested: true });
    }

    const effectiveOn = toDateString(cancellationEffectiveOn(today));

    const { error: updErr } = await db
      .from("subscriptions")
      .update({ cancel_requested_at: today.toISOString(), cancel_effective_on: effectiveOn, cancel_reason: reason })
      .eq("id", sub.id);
    if (updErr) throw updErr;

    const { error: logErr } = await db.from("cancellation_requests").insert({
      subscription_id: sub.id,
      client_id: user.id,
      reason,
      details: details || null,
      effective_on: effectiveOn,
      ip_address: (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || null,
      user_agent: req.headers["user-agent"] || null,
    });
    if (logErr) throw logErr;

    // A pending upgrade/downgrade would otherwise land after notice is given.
    await db.from("plan_changes").update({ status: "canceled" }).eq("subscription_id", sub.id).eq("status", "pending");

    await notifyTeam({
      name: `Contract ending: ${client?.company || user.email} (effective ${effectiveOn})`,
      description: [
        `${who} asked to end their contract through the client portal.`,
        ``,
        `- Package: ${sub.path}`,
        `- Recurring: $${(sub.recurring_cents / 100).toLocaleString("en-US")}/mo`,
        `- Effective: ${effectiveOn} (30-day notice). Cycles starting before then are still billed.`,
        `- Reason: ${REASON_LABELS[reason]}`,
        details ? `- In their words: ${details}` : null,
        ``,
        `They can withdraw this from their dashboard until it takes effect.`,
      ].filter((l) => l !== null).join("\n"),
    });

    return json(res, 200, { effectiveOn });
  } catch (e) {
    return fail(res, 500, "Could not update your contract", e);
  }
}
