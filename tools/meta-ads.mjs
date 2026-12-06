// meta-ads.mjs: turn ads/creative.json into a Meta campaign. Everything is created PAUSED; nothing spends
// until a person switches it on in Ads Manager.
// Usage: node tools/meta-ads.mjs                 show the plan, call nothing
//        node tools/meta-ads.mjs --create        create campaign, one ad set per angle, one ad per creative (all PAUSED)
//        node tools/meta-ads.mjs --report [days] spend and results per ad for the last N days (default 7)
// Options: --budget <dollars per ad set per day, default 10>
// Needs in .dev.vars: META_ADS_TOKEN (system-user token with ads_management), META_AD_ACCOUNT_ID (digits only).
// Page, Instagram account, pixel and API version come from wrangler.jsonc.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, PROD, devVars } from "./lib.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);

const wrangler = JSON.parse(readFileSync(join(ROOT, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
const V = wrangler.vars;
const secrets = devVars();
const account = secrets.META_AD_ACCOUNT_ID ? `act_${secrets.META_AD_ACCOUNT_ID.replace(/^act_/, "")}` : null;
const pixel = secrets.META_PIXEL_ID || V.META_PIXEL_ID;
const budgetCents = Math.round(Number(opt("--budget", "10")) * 100);
const creatives = JSON.parse(readFileSync(join(ROOT, "ads", "creative.json"), "utf8"));
const LEDGER = join(ROOT, "ads", "created.json");

async function graph(method, path, params = {}) {
  const url = new URL(`https://graph.facebook.com/${V.META_GRAPH_VERSION}/${path}`);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) (method === "GET" ? url.searchParams : body).set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  const res = await fetch(url, { method, headers: { authorization: `Bearer ${secrets.META_ADS_TOKEN}` }, body: method === "GET" ? undefined : body });
  const data = await res.json();
  if (data.error) throw new Error(`${method} ${path}: ${data.error.message} (code ${data.error.code}${data.error.error_user_msg ? `, ${data.error.error_user_msg}` : ""})`);
  return data;
}

function plan() {
  const angles = [...new Set(creatives.map((c) => c.angle))];
  // With a pixel we optimise for the Lead event the site sends on signup; without one, for landing-page views.
  const goal = pixel
    ? { optimization_goal: "OFFSITE_CONVERSIONS", promoted_object: { pixel_id: pixel, custom_event_type: "LEAD" } }
    : { optimization_goal: "LANDING_PAGE_VIEWS" };
  return {
    campaign: { name: "Free worksheet: Read the Card", objective: pixel ? "OUTCOME_LEADS" : "OUTCOME_TRAFFIC", status: "PAUSED", special_ad_categories: [], buying_type: "AUCTION", is_adset_budget_sharing_enabled: false },
    adsets: angles.map((angle) => ({
      angle,
      body: {
        name: `Angle: ${angle}`, status: "PAUSED", daily_budget: budgetCents, billing_event: "IMPRESSIONS", bid_strategy: "LOWEST_COST_WITHOUT_CAP", ...goal,
        targeting: { geo_locations: { countries: ["US"] }, age_min: 35, targeting_automation: { advantage_audience: 1 } },
      },
      ads: creatives.filter((c) => c.angle === angle).map((c) => ({
        slug: c.slug,
        creative: {
          name: c.slug,
          object_story_spec: {
            page_id: V.META_PAGE_ID, instagram_user_id: V.META_IG_ID,
            link_data: { link: c.url, message: c.primary_text, name: c.headline, description: c.description, picture: `${PROD}/social/ads/${c.slug}.png`, call_to_action: { type: c.cta, value: { link: c.url } } },
          },
        },
      })),
    })),
  };
}

if (flag("--report")) {
  if (!secrets.META_ADS_TOKEN || !account) throw new Error("META_ADS_TOKEN and META_AD_ACCOUNT_ID are needed in .dev.vars");
  const days = Number(args[args.indexOf("--report") + 1]) || 7;
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const until = new Date().toISOString().slice(0, 10);
  const r = await graph("GET", `${account}/insights`, { level: "ad", fields: "ad_name,spend,impressions,inline_link_clicks,actions", time_range: { since, until }, limit: 200 });
  const rows = r.data.map((x) => {
    const leads = Number((x.actions || []).find((a) => a.action_type === "lead" || a.action_type === "offsite_conversion.fb_pixel_lead")?.value || 0);
    const spend = Number(x.spend);
    return { ad: x.ad_name, spend, impressions: Number(x.impressions), clicks: Number(x.inline_link_clicks || 0), leads, cost_per_lead: leads ? +(spend / leads).toFixed(2) : null };
  });
  console.log(JSON.stringify({ since, until, rows }, null, 2));
} else if (flag("--create")) {
  if (!secrets.META_ADS_TOKEN || !account) throw new Error("META_ADS_TOKEN and META_AD_ACCOUNT_ID are needed in .dev.vars");
  for (const c of creatives) if (!existsSync(join(ROOT, "site", "social", "ads", `${c.slug}.png`))) throw new Error(`no image for ${c.slug}: run node tools/build-social.mjs --ads, then deploy`);
  const done = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : { adsets: {}, ads: {} };
  const save = () => writeFileSync(LEDGER, JSON.stringify(done, null, 2));
  const p = plan();
  if (!done.campaign) {
    done.campaign = (await graph("POST", `${account}/campaigns`, p.campaign)).id;
    save();
  }
  for (const s of p.adsets) {
    if (!done.adsets[s.angle]) {
      done.adsets[s.angle] = (await graph("POST", `${account}/adsets`, { ...s.body, campaign_id: done.campaign })).id;
      save();
    }
    for (const ad of s.ads) {
      if (done.ads[ad.slug]) continue;
      const creative = await graph("POST", `${account}/adcreatives`, ad.creative);
      done.ads[ad.slug] = (await graph("POST", `${account}/ads`, { name: ad.slug, adset_id: done.adsets[s.angle], creative: { creative_id: creative.id }, status: "PAUSED" })).id;
      save();
      console.log(`created (paused) ${ad.slug}`);
    }
  }
  console.log(`campaign ${done.campaign}: ${Object.keys(done.adsets).length} ad sets, ${Object.keys(done.ads).length} ads, all PAUSED`);
} else {
  const p = plan();
  console.log(`PLAN ONLY (nothing sent). Campaign "${p.campaign.name}", objective ${p.campaign.objective}, PAUSED.`);
  for (const s of p.adsets) console.log(`  ad set "${s.body.name}"  $${budgetCents / 100}/day when switched on  ${s.ads.length} ads: ${s.ads.map((a) => a.slug).join(", ")}`);
  console.log(`  if every ad set were switched on: $${(budgetCents * p.adsets.length) / 100}/day`);
  console.log(`  token: ${secrets.META_ADS_TOKEN ? "set" : "MISSING"}, ad account: ${account ? "set" : "MISSING"}, pixel: ${pixel ? "set" : "not set (will optimise for landing-page views)"}`);
}
