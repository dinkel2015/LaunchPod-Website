/* =====================================================================
   SERVER-SIDE PRICING — authoritative.

   This is a faithful mirror of `PRICING` + `computePricing()` in
   portal.html, which are themselves ported from propdoc/config/pricing.ts.
   The client's copy exists only to render a live preview; the number that
   actually gets charged is the one computed HERE, from the client's
   *selections* (never from a client-submitted total).

   If pricing changes it must change in three places until these are
   factored into a shared package: propdoc/config/pricing.ts,
   portal.html, and this file. There is a parity test in
   api/_lib/pricing.test.mjs that guards the portal.html <-> here half.
   ===================================================================== */

export const PRICING = {
  ORBIT_TIERS: {
    basic:    { label: "Basic",    monthly: 3000 },
    standard: { label: "Standard", monthly: 4500 },
    pro:      { label: "Pro",      monthly: 6000 },
  },
  HOST_ADDERS: { ai: 100, "1": 0, "2": 250, "3": 500, "4": 750 },
  EPISODE_LENGTHS: [15, 30, 45, 60, 75, 90, 105, 120],
  RECORDING_LOCATIONS: ["lpm", "client", "third_party"],
  LAUNCH_BASE_PRICES: { 8: 10000, 10: 12500, 12: 15000 },
  LAUNCH_LENGTH_MULTIPLIERS: { 15: .75, 30: .85, 45: 1.00, 60: 1.20, 75: 1.35, 90: 1.50, 105: 1.65, 120: 1.85 },
  LAUNCH_EPISODE_OPTIONS: [8, 10, 12],
  SCRIPT_RATES_PER_EPISODE: { 15: 315, 30: 675, 45: 975, 60: 1350, 75: 1575, 90: 1800, 105: 2200, 120: 2700 },
  WEB_BASE_RATES: {
    "30": { "15": 4000, "30": 5500, "45": 7000, "60": 9000, "75": 11000, "90plus": 13000 },
    "8":  { "15": 1500, "30": 2000, "45": 2800, "60": 3500, "75": 4500, "90plus": 5500 },
    "4":  { "15": 1500, "30": 1500, "45": 1500, "60": 1800, "75": 2200, "90plus": 2800 },
    "3":  { "15": 1500, "30": 1500, "45": 1500, "60": 1500, "75": 2000, "90plus": 2500 },
    "2":  { "15": 1500, "30": 1500, "45": 1500, "60": 1500, "75": 1500, "90plus": 2000 },
    "1":  { "15": 1500, "30": 1500, "45": 1500, "60": 1500, "75": 1500, "90plus": 1500 },
  },
  WEB_FREQ_OPTIONS: ["1", "2", "3", "4", "8", "30"],
  WEB_ADDON_RATES: { transcript: 150, embeddedPlayer: 50, embeddedVideo: 100 },
  BLOG_LENGTH_OPTIONS: [
    { value: "none", adder: 0 },
    { value: "500",  adder: 0 },
    { value: "801",  adder: 100 },
    { value: "1201", adder: 250 },
    { value: "1701", adder: 400 },
    { value: "2501", adder: 600 },
  ],
  SOCIAL_CLIP_RATES: { 1: 400, 2: 375, 4: 350, 6: 325, 8: 300 },
  SOCIAL_CLIP_OPTIONS: [1, 2, 4, 6, 8],
  PRODUCTION_RATES: { 15: 375, 30: 625, 45: 875, 60: 1250, 75: 1500, 90: 1750, 105: 1875, 120: 2000 },
  PRODUCTION_FREQ_OPTIONS: [1, 2, 3, 4, 8, 30],
  BOOST_AD_RATES: { 1: 750, 2: 1000, 4: 1500, 8: 2000 },
  BOOST_AD_OPTIONS: [1, 2, 4, 8],
  DISCOUNTS: [
    { key: "full_year",        label: "Full Year Upfront", rate: 0.10 },
    { key: "six_months",       label: "6 Months Upfront",  rate: 0.05 },
    { key: "partner_referral", label: "Partner Referral",  rate: 0.10 },
    { key: "employee",         label: "Employee",          rate: 0.05 },
  ],
  POSTCAST_MONTHLY: 1200,
  /* Webicast bills monthly by how much content the client sends: each
     webinar yields about one episode per 15 minutes (never fewer than 2),
     and the price is a floor for the first 2 episodes plus a flat rate for
     each episode after that. Above MAX_EPISODES a month it is quoted by
     hand, so checkout refuses it. Mirrored in portal.html and in the
     calculator on webicast.html. */
  WEBICAST: {
    BASE: 1000,
    BASE_EPISODES: 2,
    PER_EXTRA_EPISODE: 250,
    MAX_EPISODES: 12,
    MINUTES_PER_EPISODE: 15,
    MIN_EPISODES_PER_WEBINAR: 2,
    WEBINAR_MINUTES: [30, 45, 60, 90],
    WEBINARS_PER_MONTH: [1, 2, 3, 4],
    RELEASE_CADENCES: ["biweekly", "weekly", "twice"],
  },
  AUDIT_PRICE_DEFAULT: 1000,
};

export const WEBICAST_DEFAULTS = { webinarMinutes: 60, webinarsPerMonth: 1, releaseCadence: "weekly" };

/* Episodes produced per month for a Webicast selection. */
export function webicastEpisodes(wc) {
  const W = PRICING.WEBICAST;
  const perWebinar = Math.max(W.MIN_EPISODES_PER_WEBINAR, Math.round(wc.webinarMinutes / W.MINUTES_PER_EPISODE));
  return perWebinar * wc.webinarsPerMonth;
}

/* Monthly Webicast price in dollars for a selection. */
export function webicastMonthly(wc) {
  const W = PRICING.WEBICAST;
  return W.BASE + Math.max(0, webicastEpisodes(wc) - W.BASE_EPISODES) * W.PER_EXTRA_EPISODE;
}

/* "orbit" is Orbit (plus any Pods) with no Launch package — for a client
   whose show already exists. It is only reachable from a PropDoc proposal
   that left Launch out: checkout refuses it without one (see
   api/_lib/proposal.js), so a stranger cannot skip Launch by editing a URL. */
export const PACKAGE_PATHS = ["launch", "orbit", "postcast", "webicast", "audit"];

/* Paths that carry an Orbit retainer. */
export const ORBIT_PATHS = ["launch", "orbit"];

/* Only these two DISCOUNTS keys are selectable as a *payment plan*. The
   other two exist as promo-style discounts and must not be settable by
   choosing a payment plan. */
export const PAYMENT_PLANS = ["monthly", "full_year", "six_months"];

/* The other two DISCOUNTS keys. A client can never choose these: they
   arrive only from a PropDoc proposal the LPM team wrote, which the
   server re-reads at checkout (see api/_lib/proposal.js). */
export const PROPOSAL_DISCOUNTS = ["partner_referral", "employee"];

const lengthBucket = (len) => (len >= 90 ? "90plus" : String(len));
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

/* ---------------------------------------------------------------------
   validateSelection — hard gate on anything the client sends.

   Every value is checked against the PRICING tables before it is used as
   a lookup key. Without this, a submitted `episodes: 999` yields
   `undefined * undefined = NaN`, and NaN propagates silently to a $0
   charge. Returns a normalized copy; never mutates the input.
   --------------------------------------------------------------------- */
export function validateSelection(raw, { proposalDiscounts = [] } = {}) {
  if (!raw || typeof raw !== "object") throw new ValidationError("selection missing");

  const path = raw.path;
  if (!PACKAGE_PATHS.includes(path)) throw new ValidationError(`unknown path: ${path}`);

  const launch = raw.launch || {};
  const episodes = Number(launch.episodes);
  const lengthMin = Number(launch.lengthMin);
  if (!PRICING.LAUNCH_EPISODE_OPTIONS.includes(episodes)) {
    throw new ValidationError(`invalid launch.episodes: ${launch.episodes}`);
  }
  if (!PRICING.EPISODE_LENGTHS.includes(lengthMin)) {
    throw new ValidationError(`invalid launch.lengthMin: ${launch.lengthMin}`);
  }
  if (!PRICING.RECORDING_LOCATIONS.includes(launch.location)) {
    throw new ValidationError(`invalid launch.location: ${launch.location}`);
  }

  const orbit = raw.orbit || {};
  if (!has(PRICING.ORBIT_TIERS, orbit.tier)) throw new ValidationError(`invalid orbit.tier: ${orbit.tier}`);
  if (!has(PRICING.HOST_ADDERS, orbit.voice)) throw new ValidationError(`invalid orbit.voice: ${orbit.voice}`);

  const pods = raw.pods || {};
  const web = pods.web || {};
  const social = pods.social || {};
  const production = pods.production || {};
  const boost = pods.boost || {};

  if (web.enabled) {
    if (!PRICING.WEB_FREQ_OPTIONS.includes(String(web.freq))) {
      throw new ValidationError(`invalid pods.web.freq: ${web.freq}`);
    }
    if (!PRICING.BLOG_LENGTH_OPTIONS.some((o) => o.value === web.blogLength)) {
      throw new ValidationError(`invalid pods.web.blogLength: ${web.blogLength}`);
    }
  }
  if (social.enabled && !PRICING.SOCIAL_CLIP_OPTIONS.includes(Number(social.clips))) {
    throw new ValidationError(`invalid pods.social.clips: ${social.clips}`);
  }
  if (production.enabled && !PRICING.PRODUCTION_FREQ_OPTIONS.includes(Number(production.freq))) {
    throw new ValidationError(`invalid pods.production.freq: ${production.freq}`);
  }
  if (boost.enabled) {
    if (!PRICING.BOOST_AD_OPTIONS.includes(Number(boost.adsPerMo))) {
      throw new ValidationError(`invalid pods.boost.adsPerMo: ${boost.adsPerMo}`);
    }
    const spend = Number(boost.adSpend);
    // Ad spend is a client-chosen passthrough amount, so it has no lookup
    // table to check against — only sanity bounds.
    if (!Number.isFinite(spend) || spend < 0 || spend > 1_000_000) {
      throw new ValidationError(`invalid pods.boost.adSpend: ${boost.adSpend}`);
    }
  }

  if (!PAYMENT_PLANS.includes(raw.paymentPlan)) {
    throw new ValidationError(`invalid paymentPlan: ${raw.paymentPlan}`);
  }

  /* Webicast inputs are only checked on the Webicast path; every other
     path stores the defaults so the persisted selection keeps one shape. */
  let webicast = { ...WEBICAST_DEFAULTS };
  if (path === "webicast") {
    const wc = raw.webicast || {};
    const W = PRICING.WEBICAST;
    webicast = {
      webinarMinutes: Number(wc.webinarMinutes),
      webinarsPerMonth: Number(wc.webinarsPerMonth),
      releaseCadence: wc.releaseCadence,
    };
    if (!W.WEBINAR_MINUTES.includes(webicast.webinarMinutes)) {
      throw new ValidationError(`invalid webicast.webinarMinutes: ${wc.webinarMinutes}`);
    }
    if (!W.WEBINARS_PER_MONTH.includes(webicast.webinarsPerMonth)) {
      throw new ValidationError(`invalid webicast.webinarsPerMonth: ${wc.webinarsPerMonth}`);
    }
    if (!W.RELEASE_CADENCES.includes(webicast.releaseCadence)) {
      throw new ValidationError(`invalid webicast.releaseCadence: ${wc.releaseCadence}`);
    }
    if (webicastEpisodes(webicast) > W.MAX_EPISODES) {
      throw new ValidationError(`webicast plan needs a custom quote: ${webicastEpisodes(webicast)} episodes a month`);
    }
  }

  return {
    path,
    launch: {
      episodes,
      lengthMin,
      scripting: Boolean(launch.scripting),
      location: launch.location,
    },
    orbit: { tier: orbit.tier, voice: String(orbit.voice) },
    pods: {
      web: {
        enabled: Boolean(web.enabled),
        freq: String(web.freq ?? "4"),
        transcripts: Boolean(web.transcripts),
        embeddedPlayers: Boolean(web.embeddedPlayers),
        embeddedVideo: Boolean(web.embeddedVideo),
        blogLength: web.blogLength ?? "none",
      },
      social:     { enabled: Boolean(social.enabled),     clips: Number(social.clips ?? 4) },
      production: { enabled: Boolean(production.enabled), freq: Number(production.freq ?? 4) },
      boost: {
        enabled: Boolean(boost.enabled),
        adsPerMo: Number(boost.adsPerMo ?? 1),
        adSpend: Number(boost.adSpend ?? 0),
      },
    },
    webicast,
    paymentPlan: raw.paymentPlan,
    /* Never read from `raw`: whatever the browser sends here is dropped.
       Only server code that has looked the proposal up (checkout), or
       that is carrying forward a stored selection (plan changes, the
       billing cron), passes it in. */
    proposalDiscounts: PROPOSAL_DISCOUNTS.filter((k) => proposalDiscounts.includes(k)),
  };
}

/* ---------------------------------------------------------------------
   computePricing — mirrors portal.html's computePricing() exactly.

   Two faithful-to-the-original quirks, preserved deliberately so the
   server and the on-screen preview never disagree:

   1. Web Pod and Production Pod price off `launch.lengthMin` on EVERY
      path, including postcast/webicast/audit where the Launch step is
      never shown and lengthMin keeps its default of 45.
   2. `launchTotal` and `orbitMonthly` are excluded from `discountable`,
      so payment-plan and PropDoc proposal discounts never touch the
      one-time Launch fee or the Orbit retainer.

   Promo codes are the exception (pricing decision, Dec 2026): a promo
   can lower anything. Its monthly base is Orbit + every Pod/entry
   product (`promoBase`), and a percent code also takes the same share
   off the one-time Launch fee. A flat code is a monthly amount and only
   comes off the recurring charge. Ad spend is a passthrough and is
   never discounted.

   All of this must change in portal.html too.

   `promo` is the row from public.promo_codes (or null) — already
   validated and looked up server-side by the caller.
   --------------------------------------------------------------------- */
export function computePricing(sel, promo = null) {
  const path = sel.path;

  const launchBase = PRICING.LAUNCH_BASE_PRICES[sel.launch.episodes] * PRICING.LAUNCH_LENGTH_MULTIPLIERS[sel.launch.lengthMin];
  const scriptingCost = sel.launch.scripting
    ? PRICING.SCRIPT_RATES_PER_EPISODE[sel.launch.lengthMin] * sel.launch.episodes
    : 0;
  const launchTotal = launchBase + scriptingCost;

  const entryMonthly = path === "postcast" ? PRICING.POSTCAST_MONTHLY
                     : path === "webicast" ? webicastMonthly(sel.webicast)
                     : 0;
  const entryOneTime = path === "audit" ? PRICING.AUDIT_PRICE_DEFAULT : 0;

  const orbitMonthly = ORBIT_PATHS.includes(path)
    ? PRICING.ORBIT_TIERS[sel.orbit.tier].monthly + PRICING.HOST_ADDERS[sel.orbit.voice]
    : 0;

  const web = sel.pods.web;
  const webBucket = lengthBucket(sel.launch.lengthMin);
  const webBase = web.enabled ? PRICING.WEB_BASE_RATES[web.freq][webBucket] : 0;
  const freqPerMonth = Number(web.freq);
  const blogAdder = (PRICING.BLOG_LENGTH_OPTIONS.find((o) => o.value === web.blogLength) || {}).adder || 0;
  const webAddons = web.enabled
    ? (web.transcripts     ? PRICING.WEB_ADDON_RATES.transcript     * freqPerMonth : 0) +
      (web.embeddedPlayers ? PRICING.WEB_ADDON_RATES.embeddedPlayer * freqPerMonth : 0) +
      (web.embeddedVideo   ? PRICING.WEB_ADDON_RATES.embeddedVideo  * freqPerMonth : 0) +
      blogAdder * freqPerMonth
    : 0;
  const webMonthly = webBase + webAddons;

  const social = sel.pods.social;
  const socialMonthly = social.enabled ? PRICING.SOCIAL_CLIP_RATES[social.clips] * social.clips : 0;

  const production = sel.pods.production;
  const productionMonthly = production.enabled
    ? PRICING.PRODUCTION_RATES[sel.launch.lengthMin] * production.freq
    : 0;

  const boost = sel.pods.boost;
  const boostMgmt = boost.enabled ? PRICING.BOOST_AD_RATES[boost.adsPerMo] : 0;
  const boostAdSpend = boost.enabled ? Number(boost.adSpend || 0) : 0;

  const discountable = entryMonthly + webMonthly + socialMonthly + productionMonthly + boostMgmt;

  const planDiscountRate = (PRICING.DISCOUNTS.find((d) => d.key === sel.paymentPlan) || {}).rate || 0;
  const planDiscountAmt = discountable * planDiscountRate;

  // Partner/employee discounts from the proposal the package came from.
  // They stack the way PropDoc stacks them: additive rates on the same base.
  const proposalRate = PRICING.DISCOUNTS
    .filter((d) => (sel.proposalDiscounts || []).includes(d.key))
    .reduce((sum, d) => sum + d.rate, 0);
  const proposalDiscountAmt = discountable * proposalRate;

  // Promo comes from the DB, not from PRICING.DISCOUNTS. percent codes
  // store basis points; flat codes store cents. A promo can lower Orbit
  // as well as the Pods, and a percent code also lowers the Launch fee.
  const promoBase = orbitMonthly + discountable;
  let promoDiscountAmt = 0;
  let launchDiscount = 0;
  if (promo) {
    if (promo.discount_type === "percent") {
      promoDiscountAmt = promoBase * (promo.amount / 10000);
      launchDiscount = path === "launch" ? launchTotal * (promo.amount / 10000) : 0;
    } else {
      promoDiscountAmt = promo.amount / 100;
    }
  }

  // Plan and proposal discounts still only apply to the Pods/entry base.
  // Everything stacks additively (matching the portal preview) but can
  // never exceed the promo base, so a generous flat code cannot produce a
  // negative charge.
  const baseDiscountAmt = Math.min(planDiscountAmt + proposalDiscountAmt, discountable);
  const discAmount = Math.min(baseDiscountAmt + promoDiscountAmt, promoBase);

  const recurringTotal = orbitMonthly + discountable - discAmount + boostAdSpend;
  const chargedToday = path === "launch"
    ? launchTotal - launchDiscount
    : entryOneTime + orbitMonthly + entryMonthly + webMonthly + socialMonthly + productionMonthly + boostMgmt - discAmount + boostAdSpend;

  return {
    launchTotal, entryMonthly, entryOneTime, orbitMonthly,
    webMonthly, socialMonthly, productionMonthly, boostMgmt, boostAdSpend,
    discountable, discAmount, launchDiscount,
    recurringTotal, chargedToday,
    chargedTodayCents: toCents(chargedToday),
    recurringCents:    toCents(recurringTotal),
  };
}

/* Dollars -> integer cents. Rounded ONCE, at the edge, so the fractional
   dollars produced by LAUNCH_LENGTH_MULTIPLIERS don't accumulate error. */
export function toCents(dollars) {
  return Math.round((Number(dollars) || 0) * 100);
}
