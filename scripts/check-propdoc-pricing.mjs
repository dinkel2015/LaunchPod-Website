/* =====================================================================
   Compare PropDoc's price list with checkout's.

     npm run check:propdoc                       PropDoc at ~/Desktop/propdoc
     node scripts/check-propdoc-pricing.mjs <path-to-propdoc>

   PropDoc (a separate repo) keeps its own copy of the prices in
   config/pricing.ts. This checks every number in it against PRICING in
   api/_lib/pricing.js, which is what checkout charges. Run it after any
   price change; it isn't part of npm test because PropDoc isn't
   checked out on Vercel. Needs Node 22.18+ to import the .ts file.
   ===================================================================== */

import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
import { PRICING as C, validateSelection, computePricing } from "../api/_lib/pricing.js";
import { proposalToSelection, proposalDiscountsOf } from "../api/_lib/proposal.js";

const root = process.argv[2] || join(homedir(), "Desktop", "propdoc");
const P = await import(pathToFileURL(join(root, "config", "pricing.ts")).href);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pairs = [
  ["ORBIT_TIERS", P.ORBIT_TIERS, C.ORBIT_TIERS],
  ["HOST_ADDERS", P.HOST_ADDERS, C.HOST_ADDERS],
  ["EPISODE_LENGTHS", P.EPISODE_LENGTHS, C.EPISODE_LENGTHS],
  ["LAUNCH_BASE_PRICES", P.LAUNCH_BASE_PRICES, C.LAUNCH_BASE_PRICES],
  ["LAUNCH_LENGTH_MULTIPLIERS", P.LAUNCH_LENGTH_MULTIPLIERS, C.LAUNCH_LENGTH_MULTIPLIERS],
  ["LAUNCH_EPISODE_OPTIONS", P.LAUNCH_EPISODE_OPTIONS, C.LAUNCH_EPISODE_OPTIONS],
  ["SCRIPT_RATES_PER_EPISODE", P.SCRIPT_RATES_PER_EPISODE, C.SCRIPT_RATES_PER_EPISODE],
  ["WEB_BASE_RATES", P.WEB_BASE_RATES, C.WEB_BASE_RATES],
  ["WEB_ADDON_RATES", P.WEB_ADDON_RATES, C.WEB_ADDON_RATES],
  ["blog length adders", P.BLOG_LENGTH_ADDERS.map((o) => o.adder), C.BLOG_LENGTH_OPTIONS.filter((o) => o.value !== "none").map((o) => o.adder)],
  ["SOCIAL_CLIP_RATES", P.SOCIAL_CLIP_RATES, C.SOCIAL_CLIP_RATES],
  ["SOCIAL_CLIP_OPTIONS", P.SOCIAL_CLIP_OPTIONS, C.SOCIAL_CLIP_OPTIONS],
  ["PRODUCTION_RATES", P.PRODUCTION_RATES, C.PRODUCTION_RATES],
  ["BOOST_AD_RATES", P.BOOST_AD_RATES, C.BOOST_AD_RATES],
  ["BOOST_AD_OPTIONS", P.BOOST_AD_OPTIONS, C.BOOST_AD_OPTIONS],
  ["DISCOUNTS", P.DISCOUNTS, C.DISCOUNTS],
  ["Postcast monthly", P.STANDALONE_PRODUCTS.postcast.monthly, C.POSTCAST_MONTHLY],
  ["Webicast from-price", P.STANDALONE_PRODUCTS.webicast.monthly, C.WEBICAST.BASE],
  ["Webicast pricing", [P.WEBICAST_PRICING.base, P.WEBICAST_PRICING.baseEpisodes, P.WEBICAST_PRICING.perExtraEpisode, P.WEBICAST_PRICING.maxEpisodes, P.WEBICAST_PRICING.minutesPerEpisode, P.WEBICAST_PRICING.minEpisodesPerWebinar],
    [C.WEBICAST.BASE, C.WEBICAST.BASE_EPISODES, C.WEBICAST.PER_EXTRA_EPISODE, C.WEBICAST.MAX_EPISODES, C.WEBICAST.MINUTES_PER_EPISODE, C.WEBICAST.MIN_EPISODES_PER_WEBINAR]],
];

const bad = pairs.filter(([, p, c]) => !same(p, c));
for (const [name, p, c] of bad) console.error(`DIFFERENT ${name}\n  propdoc:  ${JSON.stringify(p)}\n  checkout: ${JSON.stringify(c)}`);
if (bad.length) process.exit(1);
console.log(`PropDoc matches checkout (${pairs.length} price tables checked).`);

/* ---- End to end: a proposal PropDoc prices, opened in the portal via
   /portal?proposal=<id>, must check out at the price the proposal shows.
   Runs PropDoc's own calculator (lib/pricing.ts) over every proposal shape
   and compares it with proposalToSelection -> computePricing. ---- */

// PropDoc imports through its "@/..." tsconfig alias; point it at the repo.
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(pathToFileURL(join(root, spec.slice(2) + ".ts")).href, ctx);
    return next(spec, ctx);
  },
});
const L = await import(pathToFileURL(join(root, "lib", "pricing.ts")).href);

const mismatches = [];
let checked = 0;
const near = (a, b) => Math.abs(a - b) < 0.005;
const record = (what, propdoc, portal, row) => {
  checked++;
  if (!near(propdoc, portal)) mismatches.push({ what, propdoc, portal, selections: row.selections, show: row.show_config });
};

// Checkout honours partner/employee discounts from the proposal (re-read
// server-side, as here). The portal has one payment term, so proposals that
// tick both payment terms at once are left out.
const DISCOUNT_SETS = [[], ["full_year"], ["six_months"], ["partner_referral"], ["employee"],
  ["full_year", "partner_referral"], ["six_months", "employee"], ["partner_referral", "employee"],
  ["full_year", "partner_referral", "employee"]];
// What api/checkout.js does with a proposal row.
const checkoutSelection = (row) => validateSelection(proposalToSelection(row), { proposalDiscounts: proposalDiscountsOf(row) });

for (const episodeLength of P.EPISODE_LENGTHS)
for (const f of P.PUBLISHING_FREQUENCIES)
for (const hosts of Object.keys(P.HOST_ADDERS))
for (const tier of Object.keys(P.ORBIT_TIERS))
for (const launchOn of [true, false])
for (const selected of DISCOUNT_SETS)
for (const podMix of [0, 1, 2, 3]) {
  const inputs = {
    show: { episodeLength, frequency: f.perMonth, hosts, location: "client" },
    orbit: { tier },
    launch: { enabled: launchOn, episodeCount: 12, scriptingEnabled: podMix % 2 === 1 },
    webPod: { enabled: podMix >= 1, transcript: podMix === 2, embeddedPlayer: true, embeddedVideo: podMix === 3, blogLengthKey: podMix === 3 ? "1201" : "none" },
    socialPod: { enabled: podMix >= 2, clipsPerMonth: 6 },
    productionPod: { enabled: podMix === 1 || podMix === 3 },
    boostPod: { enabled: podMix === 3, adsManaged: 4 },
    discounts: { selected },
  };
  const pd = L.calculatePricing(inputs);
  const { show, ...rest } = inputs;
  const row = { show_config: show, selections: rest };
  const sel = checkoutSelection(row);
  sel.pods.boost.adSpend = 0; // passthrough ad budget, outside PropDoc's totals
  const pt = computePricing(sel);
  const months = launchOn ? 10 : 12;
  record("monthly", pd.monthlyPodsTotal - pd.discountAmount / months, pt.recurringTotal, row);
  if (launchOn) record("launch", pd.launchTotal, pt.launchTotal, row);
}

for (const product of ["postcast", "webicast"])
for (const selected of DISCOUNT_SETS)
for (const webinarMinutes of P.WEBICAST_PRICING.webinarMinutes)
for (const webinarsPerMonth of P.WEBICAST_PRICING.webinarsPerMonth) {
  const webicast = { webinarMinutes, webinarsPerMonth, releaseCadence: "weekly" };
  const pd = L.calculateStandalonePricing({ product, discounts: { selected }, webicast });
  if (pd.webicast?.custom) continue; // PropDoc refuses to save these
  const row = { show_config: {}, selections: { mode: product, product, discounts: { selected }, ...(product === "webicast" ? { webicast } : {}) } };
  const pt = computePricing(checkoutSelection(row));
  record(`${product} monthly`, pd.effectiveMonthly, pt.recurringTotal, row);
  if (product === "postcast") break;
}

for (const m of mismatches.slice(0, 10)) console.error("PROPOSAL PRICE DIFFERS", JSON.stringify(m));
if (mismatches.length) {
  console.error(`${mismatches.length} of ${checked} proposal prices differ between PropDoc and checkout.`);
  process.exit(1);
}
console.log(`Proposals check out at their proposed price (${checked} proposal prices compared).`);
