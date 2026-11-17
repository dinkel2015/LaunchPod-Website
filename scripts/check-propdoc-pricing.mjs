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
import { PRICING as C } from "../api/_lib/pricing.js";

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
