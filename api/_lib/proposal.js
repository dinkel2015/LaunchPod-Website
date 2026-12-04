/* =====================================================================
   PropDoc proposals -> portal selections.

   A proposal is created in PropDoc (its own Supabase project) and shared
   as https://propdoc-eight.vercel.app/proposal/<id>. Its "accept" link is
   /portal?proposal=<id>: the portal loads the proposal here, prefills the
   package exactly as proposed, and the client can adjust it and pay.

   PropDoc's `proposals` table is public-read by design (that is what makes
   share links work), so the publishable key is enough and is not a
   secret. Both can be overridden with env vars if PropDoc ever moves.

   This module is also the gate for the "orbit" path (Orbit with no
   Launch): checkout only accepts that path when it names a real proposal
   that itself left Launch out.
   ===================================================================== */

import { PRICING, PROPOSAL_DISCOUNTS } from "./pricing.js";

const PROPDOC_URL = process.env.PROPDOC_SUPABASE_URL || "https://msfuwpsaqpvcvevdekoc.supabase.co";
const PROPDOC_KEY = process.env.PROPDOC_SUPABASE_KEY || "sb_publishable_qDQza2W4iUvDPe2zfSoy8g_V5-umbHa";

const ID = /^[a-z0-9]{6,32}$/i;

export function isProposalId(id) {
  return typeof id === "string" && ID.test(id);
}

/* Returns the raw proposal row, or null if there is no such proposal. */
export async function fetchProposal(id, fetchImpl = fetch) {
  if (!isProposalId(id)) return null;
  const url = `${PROPDOC_URL}/rest/v1/proposals?id=eq.${encodeURIComponent(id)}&select=id,created_at,client_data,show_config,selections,pricing&limit=1`;
  const res = await fetchImpl(url, { headers: { apikey: PROPDOC_KEY, Authorization: `Bearer ${PROPDOC_KEY}` } });
  if (!res.ok) throw new Error(`PropDoc lookup failed: ${res.status}`);
  const rows = await res.json();
  return rows[0] || null;
}

/* The partner/employee discounts the LPM team wrote into a proposal.
   Checkout honours these because it reads them from PropDoc itself, and
   PropDoc only lets its own server write proposals (anon insert is
   revoked; see PropDoc's supabase/lock-proposals.sql). */
export function proposalDiscountsOf(row) {
  const chosen = row?.selections?.discounts?.selected || [];
  return PROPOSAL_DISCOUNTS.filter((k) => chosen.includes(k));
}

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
const nearest = (n, options) => options.reduce((best, o) => (Math.abs(o - n) < Math.abs(best - n) ? o : best), options[0]);

/* Maps a PropDoc proposal onto the portal's selection shape (state.pkg /
   validateSelection). Anything PropDoc sends that the portal has no
   option for falls back to the nearest valid value rather than failing,
   because the client can still adjust before paying and the server
   re-validates everything at checkout. */
export function proposalToSelection(row) {
  const sel = row.selections || {};
  const show = row.show_config || {};

  if (sel.mode === "webicast" || sel.product === "webicast") {
    const wc = sel.webicast || {};
    const W = PRICING.WEBICAST;
    return {
      path: "webicast",
      launch: { episodes: 10, lengthMin: 45, scripting: false, location: "lpm" },
      orbit: { tier: "standard", voice: "1" },
      pods: emptyPods(),
      webicast: {
        webinarMinutes: pick(Number(wc.webinarMinutes), W.WEBINAR_MINUTES, 60),
        webinarsPerMonth: pick(Number(wc.webinarsPerMonth), W.WEBINARS_PER_MONTH, 1),
        releaseCadence: pick(wc.releaseCadence, W.RELEASE_CADENCES, "weekly"),
      },
      paymentPlan: paymentPlanFrom(sel),
      proposalDiscounts: proposalDiscountsOf(row),
    };
  }

  /* Postcast proposals carry no show config, Orbit or Launch. Without this
     branch they would fall through to the Orbit-only mapping below and
     open checkout at an Orbit retainer instead of Postcast's flat fee. */
  if (sel.mode === "postcast" || sel.product === "postcast") {
    return {
      path: "postcast",
      launch: { episodes: 10, lengthMin: 45, scripting: false, location: "lpm" },
      orbit: { tier: "standard", voice: "1" },
      pods: emptyPods(),
      webicast: { webinarMinutes: 60, webinarsPerMonth: 1, releaseCadence: "weekly" },
      paymentPlan: paymentPlanFrom(sel),
      proposalDiscounts: proposalDiscountsOf(row),
    };
  }

  const launch = sel.launch || {};
  const lengthMin = nearest(Number(show.episodeLength) || 45, PRICING.EPISODE_LENGTHS);
  const freq = Number(show.frequency) || 4;

  const web = sel.webPod || {};
  const social = sel.socialPod || {};
  const production = sel.productionPod || {};
  const boost = sel.boostPod || {};

  return {
    path: launch.enabled ? "launch" : "orbit",
    launch: {
      episodes: pick(Number(launch.episodeCount), PRICING.LAUNCH_EPISODE_OPTIONS, 10),
      lengthMin,
      scripting: Boolean(launch.scriptingEnabled),
      location: pick(show.location, PRICING.RECORDING_LOCATIONS, "lpm"),
    },
    orbit: {
      tier: Object.prototype.hasOwnProperty.call(PRICING.ORBIT_TIERS, sel.orbit?.tier) ? sel.orbit.tier : "standard",
      voice: Object.prototype.hasOwnProperty.call(PRICING.HOST_ADDERS, String(show.hosts)) ? String(show.hosts) : "1",
    },
    pods: {
      web: {
        enabled: Boolean(web.enabled),
        freq: pick(String(freq), PRICING.WEB_FREQ_OPTIONS, "4"),
        transcripts: Boolean(web.transcript),
        embeddedPlayers: Boolean(web.embeddedPlayer),
        embeddedVideo: Boolean(web.embeddedVideo),
        blogLength: PRICING.BLOG_LENGTH_OPTIONS.some((o) => o.value === web.blogLengthKey) ? web.blogLengthKey : "none",
      },
      social: { enabled: Boolean(social.enabled), clips: pick(Number(social.clipsPerMonth), PRICING.SOCIAL_CLIP_OPTIONS, 4) },
      production: { enabled: Boolean(production.enabled), freq: pick(freq, PRICING.PRODUCTION_FREQ_OPTIONS, 4) },
      boost: { enabled: Boolean(boost.enabled), adsPerMo: pick(Number(boost.adsManaged), PRICING.BOOST_AD_OPTIONS, 1), adSpend: 500 },
    },
    webicast: { webinarMinutes: 60, webinarsPerMonth: 1, releaseCadence: "weekly" },
    paymentPlan: paymentPlanFrom(sel),
    proposalDiscounts: proposalDiscountsOf(row),
  };
}

function emptyPods() {
  return {
    web: { enabled: false, freq: "4", transcripts: false, embeddedPlayers: false, embeddedVideo: false, blogLength: "none" },
    social: { enabled: false, clips: 4 },
    production: { enabled: false, freq: 4 },
    boost: { enabled: false, adsPerMo: 1, adSpend: 500 },
  };
}

/* PropDoc discounts that are payment terms become the portal's payment
   plan. Partner/employee discounts become selection.proposalDiscounts,
   which the portal shows but the client cannot change. */
function paymentPlanFrom(sel) {
  const chosen = sel.discounts?.selected || [];
  if (chosen.includes("full_year")) return "full_year";
  if (chosen.includes("six_months")) return "six_months";
  return "monthly";
}

/* What the browser gets: enough to prefill and label the checkout. */
export function publicProposal(row) {
  const client = row.client_data || {};
  return {
    id: row.id,
    clientName: String(client.name || "").slice(0, 200),
    company: String(client.company || "").slice(0, 200),
    notes: String(client.notes || "").slice(0, 4000),
    selection: proposalToSelection(row),
    // Partner/employee discounts, honoured at checkout from the proposal.
    proposalDiscounts: proposalDiscountsOf(row),
  };
}
