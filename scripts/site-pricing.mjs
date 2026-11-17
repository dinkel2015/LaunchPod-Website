/* =====================================================================
   Every price the marketing site shows.

     node scripts/site-pricing.mjs           rewrite the blocks
     node scripts/site-pricing.mjs --check   fail if any block is stale

   The Pod pages, /pods, Launch, Postcast and Webicast all quote prices.
   They are generated here from PRICING in api/_lib/pricing.js (what
   checkout actually charges), never typed by hand, so the site can't
   advertise a number the portal won't charge. Each block sits between
   <!-- site-pricing:NAME --> and <!-- /site-pricing:NAME --> (or the
   same names as JS block comments inside a script), within the page's
   JSON-escaped bundle template or, for webicast.html, the plain page.
   `npm test` runs --check. PropDoc keeps its own copy in
   config/pricing.ts and must be changed by hand to match.

   A template change means the prerendered copy is stale too: re-run
   node scripts/prerender-bundles.mjs <page> afterwards.
   ===================================================================== */

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PRICING } from "../api/_lib/pricing.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEMPLATE_RE = /(<script type="__bundler\/template">)([\s\S]*?)(<\/script>)/;

/* Reproduces the bundler's own escaping byte for byte: non-ASCII as \uXXXX
   and every "/" as /. */
export function encodeTemplate(tpl) {
  return JSON.stringify(tpl)
    .replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))
    .replace(/\//g, "\\u002F");
}
export function decodeTemplate(html) {
  const m = html.match(TEMPLATE_RE);
  if (!m) throw new Error("no __bundler/template script");
  return JSON.parse(m[2]);
}
export function replaceTemplate(html, tpl) {
  return html.replace(TEMPLATE_RE, (_, a, __, c) => a + encodeTemplate(tpl) + c);
}

const usd = (n) => "$" + n.toLocaleString("en-US");

const ACCENT = {
  web:        { text: "#12C8D8",               tint: "rgba(18,200,216,.14)",      line: "rgba(18,200,216,.45)" },
  production: { text: "oklch(66% 0.15 258)",   tint: "oklch(46% 0.17 258 / .2)",  line: "oklch(46% 0.17 258 / .55)" },
  social:     { text: "#FF2EA0",               tint: "rgba(255,46,160,.13)",      line: "rgba(255,46,160,.45)" },
  boost:      { text: "#a480fa",               tint: "rgba(110,43,242,.16)",      line: "rgba(110,43,242,.5)" },
};

const WEB_FREQ_LABELS = { "1": "Monthly", "2": "Biweekly", "3": "3 a month", "4": "Weekly", "8": "Twice a week", "30": "Daily" };
const WEB_LENGTHS = [["15", "15 min"], ["30", "30 min"], ["45", "45 min"], ["60", "60 min"], ["75", "75 min"], ["90plus", "90+ min"]];
const BLOG_LABELS = { "500": "Blog post, 500–800 words", "801": "Blog post, 801–1,200 words", "1201": "Blog post, 1,201–1,700 words", "1701": "Blog post, 1,701–2,500 words", "2501": "Blog post, 2,501+ words" };

const min = (xs) => Math.min(...xs);
export const FROM = {
  web: min(Object.values(PRICING.WEB_BASE_RATES).flatMap(Object.values)),
  production: min(Object.values(PRICING.PRODUCTION_RATES)),
  social: min(PRICING.SOCIAL_CLIP_OPTIONS.map((n) => PRICING.SOCIAL_CLIP_RATES[n] * n)),
  boost: min(Object.values(PRICING.BOOST_AD_RATES)),
};

const EYEBROW = (a) => `<div style="font:700 12px 'Space Mono',monospace;letter-spacing:.22em;color:${a.text};margin-bottom:20px">PRICING</div>`;
const H2 = (t) => `<h2 style="font:600 44px/1.04 'Space Grotesk',sans-serif;letter-spacing:-.03em;margin:0 0 12px">${t}</h2>`;
const INTRO = (t) => `<p style="font:400 17px/1.6 'Instrument Sans',sans-serif;color:rgba(255,255,255,.6);max-width:600px;margin:0 0 40px">${t}</p>`;
const FROM_LINE = (a, price, unit) =>
  `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:0 0 28px"><span style="font:400 15px 'Instrument Sans';color:rgba(255,255,255,.6)">Starting at</span><span style="font:600 52px/1 'Space Grotesk',sans-serif;letter-spacing:-.03em;color:${a.text}">${price}</span><span style="font:400 15px 'Instrument Sans';color:rgba(255,255,255,.6)">${unit}</span></div>`;

function tiers(a, items) {
  return `<div class="lpm-tiers" style="display:grid;grid-template-columns:repeat(${items.length},1fr);gap:12px">${items.map((t) =>
    `<div style="padding:22px 20px;border-radius:16px;background:linear-gradient(160deg,${a.tint},transparent 70%);border:1px solid ${a.line}"><div style="font:700 10px 'Space Mono',monospace;letter-spacing:.12em;color:rgba(255,255,255,.5);margin-bottom:10px">${t.label}</div><div style="font:600 28px/1 'Space Grotesk',sans-serif;letter-spacing:-.02em">${t.price}</div><div style="font:400 13px 'Instrument Sans';color:rgba(255,255,255,.55);margin-top:6px">${t.note}</div></div>`
  ).join("")}</div>`;
}

const NOTE =
  `<div style="margin-top:22px;display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap;padding:22px 30px;border-radius:16px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08)">` +
  `<p style="font:400 14px/1.6 'Instrument Sans',sans-serif;color:rgba(255,255,255,.6);margin:0;max-width:620px">Pods add on to an Orbit, Webicast or Postcast plan and bill monthly with it. Pay 6 months upfront to save ${Math.round(PRICING.DISCOUNTS.find((d) => d.key === "six_months").rate * 100)}%, or a full year to save ${Math.round(PRICING.DISCOUNTS.find((d) => d.key === "full_year").rate * 100)}%. See your exact number in the portal before you pay.</p>` +
  `<div class="lpm-btn-row" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><a href="/portal" style="display:inline-flex;align-items:center;gap:10px;font:600 14px 'Instrument Sans',sans-serif;color:#08060f;padding:13px 24px;border-radius:100px;background:#fff;white-space:nowrap">Price it in the portal <span>→</span></a><a href="https://calendly.com/dinkel" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:10px;font:600 14px 'Instrument Sans',sans-serif;color:#fff;padding:13px 24px;border-radius:100px;border:1px solid rgba(255,255,255,.22);white-space:nowrap">Book a call</a></div></div>`;

const section = (body) =>
  `<section id="pricing" class="lpm-pad-h" style="padding:90px 56px;border-top:1px solid rgba(255,255,255,.07)">${body}${NOTE}</section>`;

function webSection() {
  const a = ACCENT.web;
  const th = `font:700 10px 'Space Mono',monospace;letter-spacing:.1em;color:rgba(255,255,255,.5);text-align:right;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.12);white-space:nowrap`;
  const td = `font:500 15px 'Space Grotesk',sans-serif;text-align:right;padding:13px 14px;border-bottom:1px solid rgba(255,255,255,.07);white-space:nowrap`;
  const rows = PRICING.WEB_FREQ_OPTIONS.map((f) =>
    `<tr><th scope="row" style="${th};text-align:left;font:500 14px 'Instrument Sans',sans-serif;letter-spacing:0;color:#fff">${WEB_FREQ_LABELS[f]}<span style="display:block;font:400 12px 'Instrument Sans';color:rgba(255,255,255,.45);margin-top:2px">${f === "1" ? "1 episode" : f + " episodes"} a month</span></th>${WEB_LENGTHS.map(([k]) => `<td style="${td}">${usd(PRICING.WEB_BASE_RATES[f][k])}</td>`).join("")}</tr>`
  ).join("");
  const table =
    `<div class="lpm-table-wrap" style="overflow-x:auto;border-radius:18px;border:1px solid ${a.line};background:linear-gradient(160deg,${a.tint},transparent 60%);padding:6px 8px">` +
    `<table style="width:100%;border-collapse:collapse;min-width:640px"><caption style="text-align:left;font:400 13px 'Instrument Sans';color:rgba(255,255,255,.55);padding:12px 14px 4px">Monthly price by how often you publish and how long your episodes run</caption>` +
    `<thead><tr><th scope="col" style="${th};text-align:left">PUBLISHING</th>${WEB_LENGTHS.map(([, l]) => `<th scope="col" style="${th}">${l.toUpperCase()}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const addons = [
    ["Transcript", PRICING.WEB_ADDON_RATES.transcript],
    ["Embedded player", PRICING.WEB_ADDON_RATES.embeddedPlayer],
    ["Embedded video", PRICING.WEB_ADDON_RATES.embeddedVideo],
    ...PRICING.BLOG_LENGTH_OPTIONS.filter((o) => BLOG_LABELS[o.value]).map((o) => [BLOG_LABELS[o.value], o.adder]),
  ];
  const addonList =
    `<div style="margin-top:18px;padding:26px 28px;border-radius:18px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.09)"><div style="font:700 11px 'Space Mono',monospace;letter-spacing:.14em;color:rgba(255,255,255,.5);margin-bottom:14px">ADD-ONS, PER EPISODE</div>` +
    `<div class="lpm-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:0 40px">${addons.map(([l, p]) =>
      `<div style="display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.07);font:400 14.5px 'Instrument Sans';color:rgba(255,255,255,.75)"><span>${l}</span><span style="font:600 15px 'Space Grotesk',sans-serif;color:#fff;white-space:nowrap">${p ? "+" + usd(p) : "Included"}</span></div>`
    ).join("")}</div></div>`;
  return section(
    EYEBROW(a) + H2("What Web costs.") +
    INTRO("One monthly price, set by how often you publish and how long your episodes run. Add transcripts, embeds and longer blog posts per episode.") +
    FROM_LINE(a, usd(FROM.web), "a month") + table + addonList
  );
}

function productionSection() {
  const a = ACCENT.production;
  const lengths = PRICING.EPISODE_LENGTHS;
  const weekly45 = PRICING.PRODUCTION_RATES[45] * 4;
  return section(
    EYEBROW(a) + H2("What Production costs.") +
    INTRO(`Priced per video episode by runtime, billed monthly for the episodes you publish. A weekly 45-minute show is 4 × ${usd(PRICING.PRODUCTION_RATES[45])} = ${usd(weekly45)} a month.`) +
    FROM_LINE(a, usd(FROM.production), "per video episode") +
    `<div class="lpm-tiers lpm-tiers-4" style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">${lengths.map((l) =>
      `<div style="padding:22px 20px;border-radius:16px;background:linear-gradient(160deg,${a.tint},transparent 70%);border:1px solid ${a.line}"><div style="font:700 10px 'Space Mono',monospace;letter-spacing:.12em;color:rgba(255,255,255,.5);margin-bottom:10px">${l} MIN EPISODE</div><div style="font:600 28px/1 'Space Grotesk',sans-serif;letter-spacing:-.02em">${usd(PRICING.PRODUCTION_RATES[l])}</div><div style="font:400 13px 'Instrument Sans';color:rgba(255,255,255,.55);margin-top:6px">per episode</div></div>`
    ).join("")}</div>`
  );
}

function socialSection() {
  const a = ACCENT.social;
  return section(
    EYEBROW(a) + H2("What Social costs.") +
    INTRO("Pick how many clips you want each month. The more you take, the less each one costs.") +
    FROM_LINE(a, usd(FROM.social), "a month") +
    tiers(a, PRICING.SOCIAL_CLIP_OPTIONS.map((n) => ({
      label: `${n} CLIP${n > 1 ? "S" : ""} / MONTH`,
      price: usd(PRICING.SOCIAL_CLIP_RATES[n] * n),
      note: `${usd(PRICING.SOCIAL_CLIP_RATES[n])} per clip`,
    })))
  );
}

function boostSection() {
  const a = ACCENT.boost;
  return section(
    EYEBROW(a) + H2("What Boost costs.") +
    INTRO("A monthly management fee set by how many ads we run, plus the ad budget you choose, which is passed through to the platforms.") +
    FROM_LINE(a, usd(FROM.boost), "a month + ad spend") +
    tiers(a, PRICING.BOOST_AD_OPTIONS.map((n) => ({
      label: `${n} AD${n > 1 ? "S" : ""} / MONTH`,
      price: usd(PRICING.BOOST_AD_RATES[n]),
      note: "management, plus your ad spend",
    })))
  );
}

const fromLine = (pod, text) =>
  `<div style="margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1);display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap"><span style="font:400 14px 'Instrument Sans';color:rgba(255,255,255,.55)">Starting at <span style="font:600 20px 'Space Grotesk',sans-serif;color:#fff;margin-left:4px">${text}</span></span><span style="font:600 14px 'Instrument Sans';color:${ACCENT[pod].text}">Details &amp; pricing →</span></div>`;

export const BLOCKS = {
  "web": webSection,
  "production": productionSection,
  "social": socialSection,
  "boost": boostSection,
  "from-web": () => fromLine("web", `${usd(FROM.web)}<span style="font:400 13px 'Instrument Sans';color:rgba(255,255,255,.5)">/mo</span>`),
  "from-production": () => fromLine("production", `${usd(FROM.production)}<span style="font:400 13px 'Instrument Sans';color:rgba(255,255,255,.5)">/episode</span>`),
  "from-social": () => fromLine("social", `${usd(FROM.social)}<span style="font:400 13px 'Instrument Sans';color:rgba(255,255,255,.5)">/mo</span>`),
  "from-boost": () => fromLine("boost", `${usd(FROM.boost)}<span style="font:400 13px 'Instrument Sans';color:rgba(255,255,255,.5)">/mo + ad spend</span>`),
};

/* Prices quoted elsewhere on the site, outside the Pod pages. */
const LAUNCH_FROM = min(PRICING.LAUNCH_EPISODE_OPTIONS.map((n) => PRICING.LAUNCH_BASE_PRICES[n])) * min(Object.values(PRICING.LAUNCH_LENGTH_MULTIPLIERS));
const ORBIT_FROM = min(Object.values(PRICING.ORBIT_TIERS).map((t) => t.monthly)) + Math.min(0, ...Object.values(PRICING.HOST_ADDERS));
// The Launch card's three prices are for 45-minute episodes (multiplier 1).
const LAUNCH_CARD_LENGTH = Number(Object.keys(PRICING.LAUNCH_LENGTH_MULTIPLIERS).find((k) => PRICING.LAUNCH_LENGTH_MULTIPLIERS[k] === 1));
const unit = (t) => `<span style="font:400 12px 'Instrument Sans';color:rgba(255,255,255,.5)">${t}</span>`;
const rowPrice = (text) => `<span style="font:600 18px 'Space Grotesk',sans-serif;white-space:nowrap">${text}</span>`;

Object.assign(BLOCKS, {
  "launch-orbit": () => rowPrice(`from ${usd(ORBIT_FROM)}${unit("/mo")}`),
  "launch-web": () => rowPrice(`from ${usd(FROM.web)}${unit("/mo")}`),
  "launch-production": () => rowPrice(`from ${usd(FROM.production)}${unit("/episode")}`),
  "launch-social": () => rowPrice(`from ${usd(FROM.social)}${unit("/mo")}`),
  "launch-boost": () => rowPrice(`from ${usd(FROM.boost)}${unit("/mo + ads")}`),
  "launch-from": () => usd(LAUNCH_FROM),
  "launch-card-length": () => String(LAUNCH_CARD_LENGTH),
  "launch-prices": () => `const prices = { ${PRICING.LAUNCH_EPISODE_OPTIONS.map((n) => `${n}: ${PRICING.LAUNCH_BASE_PRICES[n]}`).join(", ")} };`,
  ...Object.fromEntries(PRICING.LAUNCH_EPISODE_OPTIONS.map((n) => [`launch-${n}`, () => usd(PRICING.LAUNCH_BASE_PRICES[n])])),
  "postcast-price": () => `${usd(PRICING.POSTCAST_MONTHLY)} / MONTH`,
  "webicast-from": () => usd(PRICING.WEBICAST.BASE),
  "webicast-calc": () => `var PRICING = { base: ${PRICING.WEBICAST.BASE}, baseEpisodes: ${PRICING.WEBICAST.BASE_EPISODES}, perExtraEpisode: ${PRICING.WEBICAST.PER_EXTRA_EPISODE}, customAbove: ${PRICING.WEBICAST.MAX_EPISODES} };`,
});

/* bundle: true means the blocks live inside the JSON-escaped template. */
export const PAGES = {
  "web-pod.html": { bundle: true, blocks: ["web"] },
  "production-pod.html": { bundle: true, blocks: ["production"] },
  "social-pod.html": { bundle: true, blocks: ["social"] },
  "boost-pod.html": { bundle: true, blocks: ["boost"] },
  "pods.html": { bundle: true, blocks: ["from-production", "from-boost", "from-web", "from-social"] },
  "launch.html": { bundle: true, blocks: ["launch-orbit", "launch-web", "launch-production", "launch-social", "launch-boost", "launch-from", "launch-card-length", "launch-prices", "launch-8", "launch-10", "launch-12"] },
  "postcast.html": { bundle: true, blocks: ["postcast-price"] },
  "webicast.html": { bundle: false, blocks: ["webicast-from", "webicast-calc"] },
};

/* A block is marked with HTML comments, or with JS comments when it sits
   inside a script. */
export function stampTemplate(tpl, names) {
  for (const name of names) {
    let done = false;
    for (const [open, close] of [[`<!-- site-pricing:${name} -->`, `<!-- /site-pricing:${name} -->`], [`/* site-pricing:${name} */`, `/* /site-pricing:${name} */`]]) {
      const s = tpl.indexOf(open), e = tpl.indexOf(close);
      if (s < 0 || e < s) continue;
      tpl = tpl.slice(0, s + open.length) + BLOCKS[name]() + tpl.slice(e);
      done = true;
    }
    if (!done) throw new Error(`site-pricing:${name} markers not found`);
  }
  return tpl;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const stale = [];
  for (const [file, { bundle, blocks }] of Object.entries(PAGES)) {
    const path = join(ROOT, file);
    const html = await readFile(path, "utf8");
    const next = bundle ? replaceTemplate(html, stampTemplate(decodeTemplate(html), blocks)) : stampTemplate(html, blocks);
    if (next === html) continue;
    if (check) stale.push(file);
    else { await writeFile(path, next); console.log(`updated ${file}`); }
  }
  if (stale.length) {
    console.error(`Site pricing is out of date with api/_lib/pricing.js in: ${stale.join(", ")}\nRun: node scripts/site-pricing.mjs, then node scripts/prerender-bundles.mjs <page>`);
    process.exit(1);
  }
}
