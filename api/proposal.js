/* =====================================================================
   GET /api/proposal?id=<propdoc id>

   Loads a PropDoc proposal so the portal can open checkout with the
   package exactly as proposed (/portal?proposal=<id>). Public: anyone
   holding the proposal link can already read the proposal itself.
   ===================================================================== */

import { fetchProposal, publicProposal, isProposalId } from "./_lib/proposal.js";
import { json, fail, methodGuard } from "./_lib/http.js";

export default async function handler(req, res) {
  if (!methodGuard(req, res, "GET")) return;

  const id = String(req.query?.id || "");
  if (!isProposalId(id)) return json(res, 400, { error: "That proposal link isn't valid." });

  try {
    const row = await fetchProposal(id);
    if (!row) return json(res, 404, { error: "We couldn't find that proposal." });
    res.setHeader("Cache-Control", "no-store");
    return json(res, 200, publicProposal(row));
  } catch (e) {
    return fail(res, 502, "Could not load the proposal", e);
  }
}
