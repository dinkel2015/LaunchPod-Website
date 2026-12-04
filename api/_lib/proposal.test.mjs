/* PropDoc proposal mapping, the Orbit-only path, and cancellation dates.
   Run: node --test api/_lib/proposal.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";

import { proposalToSelection, publicProposal, isProposalId, proposalDiscountsOf } from "./proposal.js";
import { validateSelection, computePricing } from "./pricing.js";
import { cancellationEffectiveOn, toDateString } from "./billing.js";

// Shapes copied from real PropDoc rows.
const ORBIT_ONLY = {
  id: "qt19culhzw",
  client_data: { name: "Rob Duane", company: "Neumont University", notes: "" },
  show_config: { hosts: "1", location: "client", frequency: 2, episodeLength: 60 },
  selections: {
    orbit: { tier: "basic" },
    launch: { enabled: false, episodeCount: 10, scriptingEnabled: false },
    webPod: { enabled: false, transcript: false, blogLengthKey: "none", embeddedVideo: false, embeddedPlayer: false },
    boostPod: { enabled: false, adsManaged: 2 },
    discounts: { selected: [] },
    socialPod: { enabled: false, clipsPerMonth: 4 },
    productionPod: { enabled: false },
  },
};

const LAUNCH_WITH_PODS = {
  id: "mp7k3xq9ra",
  client_data: { name: "Brady McIntyre", company: "Mac's Place" },
  show_config: { hosts: "1", location: "client", frequency: 4, episodeLength: 45 },
  selections: {
    orbit: { tier: "standard" },
    launch: { enabled: true, episodeCount: 12, scriptingEnabled: false },
    webPod: { enabled: false },
    productionPod: { enabled: true },
    socialPod: { enabled: false, clipsPerMonth: 4 },
    discounts: { selected: ["partner_referral"] },
  },
};

const WEBICAST = {
  id: "ntvw2mr6kb",
  client_data: {},
  show_config: {},
  selections: { mode: "webicast", product: "webicast", webicast: { releaseCadence: "weekly", webinarMinutes: 60, webinarsPerMonth: 1 }, discounts: { selected: [] } },
};

test("an Orbit-only proposal becomes the orbit path at its proposed price", () => {
  const sel = validateSelection(proposalToSelection(ORBIT_ONLY));
  assert.equal(sel.path, "orbit");
  assert.equal(sel.orbit.tier, "basic");
  assert.equal(sel.launch.lengthMin, 60);
  const price = computePricing(sel);
  assert.equal(price.launchTotal > 0, true); // computed but not charged on this path
  assert.equal(price.chargedTodayCents, 300000); // first month today
  assert.equal(price.recurringCents, 300000);
});

test("a Launch proposal keeps Launch, episode count, and its Pods", () => {
  const sel = validateSelection(proposalToSelection(LAUNCH_WITH_PODS));
  assert.equal(sel.path, "launch");
  assert.equal(sel.launch.episodes, 12);
  assert.equal(sel.pods.production.enabled, true);
  assert.equal(sel.pods.production.freq, 4);
  assert.deepEqual(publicProposal(LAUNCH_WITH_PODS).proposalDiscounts, ["partner_referral"]);
});

test("a proposal's partner discount is honoured only when the server passes it in", () => {
  const raw = proposalToSelection(LAUNCH_WITH_PODS);
  // What the browser sends is ignored: it can't award itself a discount.
  assert.deepEqual(validateSelection({ ...raw, proposalDiscounts: ["partner_referral", "employee"] }).proposalDiscounts, []);
  const full = computePricing(validateSelection(raw));
  const honoured = computePricing(validateSelection(raw, { proposalDiscounts: proposalDiscountsOf(LAUNCH_WITH_PODS) }));
  // Production Pod 45m x 4 = $3,500; 10% off it, Orbit and Launch untouched.
  assert.equal(full.recurringTotal - honoured.recurringTotal, 350);
  assert.equal(full.launchTotal, honoured.launchTotal);
  // Only the two proposal-only keys survive, whatever the server is handed.
  assert.deepEqual(validateSelection(raw, { proposalDiscounts: ["full_year", "employee", "bogus"] }).proposalDiscounts, ["employee"]);
});

test("a Webicast proposal maps to the webicast path", () => {
  const sel = validateSelection(proposalToSelection(WEBICAST));
  assert.equal(sel.path, "webicast");
  assert.equal(computePricing(sel).recurringCents, 150000);
});

test("a Postcast proposal maps to the postcast path, not Orbit", () => {
  const POSTCAST = {
    id: "pc4k2m9xwq",
    client_data: { name: "A", company: "B" },
    show_config: {},
    selections: { mode: "postcast", product: "postcast", trailer: null, discounts: { selected: ["six_months"] } },
  };
  const sel = validateSelection(proposalToSelection(POSTCAST));
  assert.equal(sel.path, "postcast");
  assert.equal(sel.paymentPlan, "six_months");
  assert.equal(computePricing(sel).orbitMonthly, 0);
  assert.equal(computePricing(sel).recurringCents, 114000); // $1,200 less 5%
});

test("Orbit-only pods price like Launch-path pods", () => {
  const base = proposalToSelection(ORBIT_ONLY);
  base.pods.web.enabled = true;
  const orbit = computePricing(validateSelection(base));
  const launch = computePricing(validateSelection({ ...base, path: "launch" }));
  assert.equal(orbit.recurringCents, launch.recurringCents);
});

test("proposal ids are checked before any lookup", () => {
  assert.equal(isProposalId("qt19culhzw"), true);
  assert.equal(isProposalId("../../etc"), false);
  assert.equal(isProposalId("a b"), false);
  assert.equal(isProposalId(""), false);
});

test("cancellation takes effect 30 days after the request", () => {
  assert.equal(toDateString(cancellationEffectiveOn(new Date("2026-12-04T19:00:00Z"))), "2027-01-03");
  assert.equal(toDateString(cancellationEffectiveOn(new Date("2027-01-31T00:30:00Z"))), "2027-03-02");
});
