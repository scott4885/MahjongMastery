// Cloudflare Worker for winningatmahjong.shop.
// Serves the static site (site/) and runs the whole funnel:
//   checkout (Stripe), delivery + drip email (Resend), signed downloads,
//   first-party funnel events, the social post queue (Meta Graph API) and admin.
//
// Secrets:  STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY,
//           DOWNLOAD_SECRET, ADMIN_TOKEN
// Optional: META_PAGE_TOKEN (posting), META_CAPI_TOKEN (server-side pixel events)
// Vars:     SITE_URL, POSTAL_ADDRESS, META_PIXEL_ID, META_PAGE_ID, META_IG_ID, META_GRAPH_VERSION

import { DurableObject } from "cloudflare:workers";
import { freeGuideEmail, purchaseEmail, dripEmail, DRIP } from "./emails.js";
import CONTENTS from "./contents.json";
import {
  PRODUCTS,
  OFFERS,
  FREE_GUIDES,
  DEFAULT_MAGNET,
  BUMP,
  ALL_FILES,
  STRIPE_PRODUCT_TO_KEY,
  LEGACY_PRICE_TO_OFFER,
  expandProducts,
  listTotal,
} from "./catalog.js";

const DAY = 86400;
const LINK_TTL = 5 * 365 * DAY; // download links in emails stay valid for years
const now = () => Math.floor(Date.now() / 1000);

// ---------- Storage: one SQLite-backed Durable Object ----------

const SCHEMA = `
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY, token TEXT NOT NULL, created_at INTEGER NOT NULL, source TEXT,
  utm_source TEXT, utm_campaign TEXT, utm_content TEXT,
  drip_step INTEGER NOT NULL DEFAULT 0, last_sent_at INTEGER,
  unsubscribed_at INTEGER, purchased INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS subscribers_token ON subscribers(token);
CREATE TABLE IF NOT EXISTS purchases (
  session_id TEXT PRIMARY KEY, email TEXT, amount INTEGER, products TEXT, offer TEXT,
  vid TEXT, created_at INTEGER NOT NULL, emailed_at INTEGER);
CREATE INDEX IF NOT EXISTS purchases_email ON purchases(email);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, type TEXT NOT NULL, path TEXT,
  vid TEXT, ref TEXT, utm_source TEXT, utm_campaign TEXT, utm_content TEXT, detail TEXT, value INTEGER);
CREATE INDEX IF NOT EXISTS events_ts ON events(ts);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE, platform TEXT NOT NULL,
  caption TEXT NOT NULL, image_url TEXT, scheduled_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued', posted_at INTEGER, remote_id TEXT, error TEXT);
CREATE TABLE IF NOT EXISTS email_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, email TEXT, kind TEXT, ok INTEGER, error TEXT);
CREATE TABLE IF NOT EXISTS rate (k TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rate_k ON rate(k, ts);
`;

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec(SCHEMA);
    // Additive migrations for the live database: add a column only when it is missing, so a rerun never throws.
    for (const [table, col, type] of [["purchases", "upgrade_from", "TEXT"], ["posts", "claimed_at", "INTEGER"]]) {
      const cols = ctx.storage.sql.exec(`PRAGMA table_info(${table})`).toArray().map((c) => c.name);
      if (!cols.includes(col)) ctx.storage.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
    }
  }
  q(sql, params = []) {
    return this.ctx.storage.sql.exec(sql, ...params).toArray();
  }
  // true if the caller is still under `max` hits per `windowSec` for key k
  allow(k, max, windowSec) {
    const t = now();
    this.ctx.storage.sql.exec("DELETE FROM rate WHERE ts < ?", t - DAY);
    const n = this.ctx.storage.sql.exec("SELECT COUNT(*) AS n FROM rate WHERE k = ? AND ts > ?", k, t - windowSec).one().n;
    if (n >= max) return false;
    this.ctx.storage.sql.exec("INSERT INTO rate (k, ts) VALUES (?, ?)", k, t);
    return true;
  }
  // give back the most recent hit on key k (used when the action it paid for did not happen)
  release(k) {
    this.ctx.storage.sql.exec("DELETE FROM rate WHERE rowid = (SELECT rowid FROM rate WHERE k = ? ORDER BY ts DESC LIMIT 1)", k);
  }
}

const db = (env) => env.STORE.get(env.STORE.idFromName("main"));

// ---------- Small helpers ----------

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const siteUrl = (env) => (env.SITE_URL || "https://winningatmahjong.shop").replace(/\/$/, "");
const cleanEmail = (e) => {
  const s = String(e || "").trim().toLowerCase();
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : "";
};
const short = (s, n = 200) => (s == null ? null : String(s).slice(0, n));
// A site path from the client: must start with "/", anything else is dropped.
const cleanPath = (s) => (typeof s === "string" && s.startsWith("/") ? s : null);
const clientIp = (request) => request.headers.get("cf-connecting-ip") || "";
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(secret, msg, hex = false) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return hex ? [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("") : b64url(mac);
}
async function sha256hex(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
// Authorization: Bearer ADMIN_TOKEN, compared in constant time.
const isAdmin = (request, env) =>
  !!env.ADMIN_TOKEN && safeEqual((request.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""), env.ADMIN_TOKEN);

// ---------- Signed downloads ----------

async function signedUrl(env, file, ttl = LINK_TTL) {
  const exp = now() + ttl;
  const sig = (await hmac(env.DOWNLOAD_SECRET, `${file}|${exp}`)).slice(0, 32);
  return `${siteUrl(env)}/dl/${file}?x=${exp}&s=${sig}`;
}

async function productItems(env, keys) {
  const items = [];
  for (const k of expandProducts(keys)) {
    const p = PRODUCTS[k];
    const links = [];
    for (const f of p.files) links.push({ label: f.label, url: await signedUrl(env, f.file) });
    items.push({ key: k, name: p.name, subtitle: p.subtitle, links });
  }
  return items;
}

async function download(request, env, url) {
  const file = url.pathname.slice(4);
  if (!ALL_FILES.has(file)) return new Response("Not found", { status: 404 });
  const exp = Number(url.searchParams.get("x"));
  const sig = url.searchParams.get("s") || "";
  const good = exp > now() && safeEqual(sig, (await hmac(env.DOWNLOAD_SECRET, `${file}|${exp}`)).slice(0, 32));
  if (!good) return Response.redirect(`${url.origin}/downloads?expired=1`, 302);
  // html_handling serves /x.html at /x, so ask for the extensionless path
  const assetPath = `/_protected/${file.replace(/\.html$/, "")}`;
  const res = await env.ASSETS.fetch(new Request(new URL(assetPath, url.origin), { headers: request.headers }));
  if (res.status >= 400) return new Response("Not found", { status: 404 });
  const h = new Headers(res.headers);
  h.set("Cache-Control", "private, no-store");
  h.set("X-Robots-Tag", "noindex, nofollow");
  if (file.endsWith(".pdf")) h.set("Content-Disposition", `inline; filename="${file}"`);
  return new Response(res.body, { status: res.status, headers: h });
}

// ---------- Stripe ----------

async function stripe(env, method, path, params) {
  const body = params ? new URLSearchParams(params).toString() : undefined;
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Stripe ${res.status}`);
  return data;
}
// A completed session the buyer owes nothing more on: paid, or $0 after a 100% promotion code.
const settled = (s) => s.payment_status === "paid" || (s.payment_status === "no_payment_required" && s.status === "complete");

// Stripe-Signature: t=...,v1=... ; HMAC-SHA256 over `${t}.${rawBody}`
async function verifyStripeSignature(rawBody, header, secret, toleranceSec = 300) {
  if (!header) return false;
  const parts = header.split(",").map((s) => s.trim());
  const t = Number((parts.find((s) => s.startsWith("t=")) || "").slice(2));
  const sigs = parts.filter((s) => s.startsWith("v1=")).map((s) => s.slice(3));
  if (!t || !sigs.length || Math.abs(now() - t) > toleranceSec) return false;
  const expected = await hmac(secret, `${t}.${rawBody}`, true);
  return sigs.some((s) => safeEqual(s, expected));
}

// A paid session -> the product keys it bought (bundle kept as "bundle")
async function sessionProducts(env, sessionId) {
  const items = await stripe(env, "GET", `/checkout/sessions/${encodeURIComponent(sessionId)}/line_items?limit=20`);
  const keys = [];
  for (const it of items.data) {
    const k = STRIPE_PRODUCT_TO_KEY[it.price?.product];
    if (k && !keys.includes(k)) keys.push(k);
  }
  return keys;
}

async function createCheckoutSession(request, env) {
  // The smoke test sends the admin token and is not counted; everyone else is.
  if (!isAdmin(request, env) && !(await db(env).allow(`checkout:${clientIp(request)}`, 20, 3600))) return json({ error: "Too many requests. Please try again later." }, 429);
  const body = await request.json().catch(() => ({}));
  const offerId = body.offer || (Object.hasOwn(LEGACY_PRICE_TO_OFFER, body.priceId) ? LEGACY_PRICE_TO_OFFER[body.priceId] : undefined);
  const origin = new URL(request.url).origin;
  const params = {
    mode: "payment",
    "payment_method_types[0]": "card",
    "line_items[0][quantity]": "1",
    success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/#guides`,
    "metadata[offer]": String(offerId || ""),
  };
  if (body.vid) params.client_reference_id = short(String(body.vid).replace(/[^a-zA-Z0-9_-]/g, ""), 60);
  for (const k of ["utm_source", "utm_campaign", "utm_content"]) if (body[k]) params[`metadata[${k}]`] = short(body[k], 100);

  if (offerId === "complete-set") {
    // Upgrade to the full set for the bundle price minus what this buyer already paid.
    let prior;
    try {
      prior = await stripe(env, "GET", `/checkout/sessions/${encodeURIComponent(String(body.session_id || ""))}`);
    } catch {
      return json({ error: "Unknown purchase" }, 400);
    }
    if (!settled(prior)) return json({ error: "Unknown purchase" }, 400);
    const owned = expandProducts(await sessionProducts(env, prior.id));
    // The Stripe account is shared: the prior session must have bought at least one of our guides.
    if (!owned.length) return json({ error: "Unknown purchase" }, 400);
    // One upgrade per prior purchase.
    if ((await db(env).q("SELECT 1 FROM purchases WHERE upgrade_from = ? LIMIT 1", [prior.id])).length)
      return json({ error: "This purchase has already been upgraded." }, 400);
    if (owned.length >=PRODUCTS.bundle.includes.length) return json({ error: "You already have every guide." }, 400);
    const amount = PRODUCTS.bundle.amount - (prior.amount_total || 0);
    if (amount < 500) return json({ error: "Upgrade not available" }, 400);
    params["line_items[0][price_data][currency]"] = "usd";
    params["line_items[0][price_data][product]"] = PRODUCTS.bundle.stripeProduct;
    params["line_items[0][price_data][unit_amount]"] = String(amount);
    params["metadata[upgrade_from]"] = prior.id;
    if (prior.customer_details?.email) params.customer_email = prior.customer_details.email;
  } else {
    const offer = Object.hasOwn(OFFERS, offerId) ? OFFERS[offerId] : null;
    if (!offer) return json({ error: "Unknown product" }, 400);
    const product = PRODUCTS[offer.product];
    if (offer.amount) {
      params["line_items[0][price_data][currency]"] = "usd";
      params["line_items[0][price_data][product]"] = product.stripeProduct;
      params["line_items[0][price_data][unit_amount]"] = String(offer.amount);
    } else {
      params["line_items[0][price]"] = product.price;
      params.allow_promotion_codes = "true";
    }
    if (offer.bump && BUMP.price) {
      params["optional_items[0][price]"] = BUMP.price;
      params["optional_items[0][quantity]"] = "1";
    }
  }

  try {
    let session;
    try {
      session = await stripe(env, "POST", "/checkout/sessions", params);
    } catch (err) {
      // Never lose a sale because the add-on is unsupported on this account.
      if (!params["optional_items[0][price]"]) throw err;
      console.warn("[Stripe] retrying without add-on:", err.message);
      delete params["optional_items[0][price]"];
      delete params["optional_items[0][quantity]"];
      session = await stripe(env, "POST", "/checkout/sessions", params);
    }
    await track(env, { type: "checkout_start", vid: body.vid, detail: offerId, utm_source: body.utm_source, utm_campaign: body.utm_campaign, utm_content: body.utm_content });
    return json({ url: session.url });
  } catch (err) {
    console.error("[Stripe] Checkout error:", err.message);
    return json({ error: "Could not start checkout. Please try again." }, 500);
  }
}

async function getPurchase(request, env) {
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!sessionId) return json({ error: "session_id required" }, 400);
  if (!(await db(env).allow(`purchase:${clientIp(request)}`, 30, 3600))) return json({ error: "Too many requests. Please try again later." }, 429);
  try {
    const session = await stripe(env, "GET", `/checkout/sessions/${encodeURIComponent(sessionId)}`);
    if (!settled(session)) return json({ error: "Payment not completed" }, 402);
    const keys = await sessionProducts(env, session.id);
    const items = await productItems(env, keys);
    const owned = expandProducts(keys);
    const out = { email: session.customer_details?.email || "", amount: session.amount_total || 0, items };
    // Offer the rest of the set for the difference, when there is a real difference to offer.
    const missing = PRODUCTS.bundle.includes.filter((k) => !owned.includes(k));
    const upgrade = PRODUCTS.bundle.amount - (session.amount_total || 0);
    if (missing.length && upgrade >= 500) {
      const missingList = missing.reduce((s, k) => s + PRODUCTS[k].amount, 0);
      if (upgrade < missingList)
        out.upgrade = { amount: upgrade, list: missingList, guides: missing.map((k) => PRODUCTS[k].name) };
    }
    return json(out);
  } catch (err) {
    console.error("get-purchase error:", err.message);
    return json({ error: "Could not retrieve purchase" }, 500);
  }
}

async function fulfil(env, session) {
  const email = cleanEmail(session.customer_details?.email);
  const keys = await sessionProducts(env, session.id);
  // The Stripe account is shared with other projects: a session with none of our products is not ours.
  if (!keys.length) return;
  const store = db(env);
  const t = now();
  // ON CONFLICT: two webhook deliveries of the same session record one purchase and one event.
  const inserted = await store.q(
    `INSERT INTO purchases (session_id, email, amount, products, offer, vid, created_at, upgrade_from) VALUES (?,?,?,?,?,?,?,?)
     ON CONFLICT(session_id) DO NOTHING RETURNING session_id`,
    [session.id, email, session.amount_total || 0, keys.join(","), session.metadata?.offer || "", session.client_reference_id || "", t, short(session.metadata?.upgrade_from, 100)]
  );
  if (inserted.length) {
    await track(env, {
      type: "purchase",
      vid: session.client_reference_id,
      detail: keys.join(","),
      value: session.amount_total || 0,
      utm_source: session.metadata?.utm_source,
      utm_campaign: session.metadata?.utm_campaign,
      utm_content: session.metadata?.utm_content,
    });
  }
  const existing = await store.q("SELECT emailed_at FROM purchases WHERE session_id = ?", [session.id]);
  if (!email || existing[0]?.emailed_at) return;
  const items = await productItems(env, keys);
  await sendEmail(env, purchaseEmail(email, items, { siteUrl: siteUrl(env) }), "purchase", `purchase:${session.id}`);
  await store.q("UPDATE purchases SET emailed_at = ? WHERE session_id = ?", [t, session.id]);
  // Buyers stop getting the sales drip.
  await store.q(
    `INSERT INTO subscribers (email, token, created_at, source, purchased, drip_step) VALUES (?,?,?,?,1,?)
     ON CONFLICT(email) DO UPDATE SET purchased = 1`,
    [email, crypto.randomUUID().replace(/-/g, ""), t, "purchase", DRIP.length]
  );
  await metaEvent(env, { name: "Purchase", email, eventId: session.id, value: (session.amount_total || 0) / 100, url: `${siteUrl(env)}/success` });
}

async function webhook(request, env) {
  const raw = await request.text();
  if (!env.STRIPE_WEBHOOK_SECRET) return new Response("Webhook secret not configured", { status: 500 });
  const ok = await verifyStripeSignature(raw, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET);
  if (!ok) return new Response("Webhook Error: signature verification failed", { status: 400 });
  const event = JSON.parse(raw);
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    if (settled(session)) {
      try {
        await fulfil(env, session);
      } catch (err) {
        console.error("[Webhook] Delivery error:", err.message);
        return new Response("Delivery failed", { status: 500 }); // Stripe retries
      }
    }
  }
  return json({ received: true });
}

// Buyers who lost their email: look the address up in Stripe and send fresh links.
async function resendDownloads(request, env) {
  const body = await request.json().catch(() => ({}));
  const email = cleanEmail(body.email);
  const generic = { success: true, message: "If that email has a purchase, fresh download links are on their way." };
  if (!email) return json({ error: "Please enter the email you bought with." }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const store = db(env);
  if (!(await store.allow(`resend:${ip}`, 5, 3600)) || !(await store.allow(`resend:${email}`, 2, 3600))) return json(generic);
  try {
    const keys = [];
    const add = (k) => Object.hasOwn(PRODUCTS, k) && !keys.includes(k) && keys.push(k);
    // Our own records first (stored lowercased), then Stripe.
    for (const r of await store.q("SELECT products FROM purchases WHERE lower(email) = ?", [email])) String(r.products || "").split(",").forEach(add);
    // Stripe matches the address as stored, so ask with it exactly as typed and, if different, lowercased.
    const typed = String(body.email || "").trim();
    for (const e of typed === email ? [email] : [typed, email]) {
      try {
        const sessions = await stripe(env, "GET", `/checkout/sessions?limit=50&status=complete&customer_details[email]=${encodeURIComponent(e)}`);
        for (const s of sessions.data) {
          if (!settled(s)) continue;
          (await sessionProducts(env, s.id)).forEach(add); // sessions with none of our products add nothing
        }
      } catch (err) {
        console.error("[Resend downloads] Stripe:", err.message);
      }
    }
    if (keys.length) await sendEmail(env, purchaseEmail(email, await productItems(env, keys), { siteUrl: siteUrl(env) }), "resend");
  } catch (err) {
    console.error("[Resend downloads]", err.message);
  }
  return json(generic);
}

// ---------- Email ----------

async function sendEmail(env, payload, kind, idempotencyKey) {
  const store = db(env);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || `Resend ${res.status}`);
    await store.q("INSERT INTO email_log (ts, email, kind, ok) VALUES (?,?,?,1)", [now(), payload.to, kind]);
    return data;
  } catch (err) {
    await store.q("INSERT INTO email_log (ts, email, kind, ok, error) VALUES (?,?,?,0,?)", [now(), payload.to, kind, short(err.message)]);
    throw err;
  }
}

async function subscribe(request, env) {
  const body = await request.json().catch(() => ({}));
  if (body.website) return json({ success: true }); // honeypot field: bots fill it, people never see it
  const email = cleanEmail(body.email);
  if (!email) return json({ error: "Please enter a valid email address." }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const store = db(env);
  if (!(await store.allow(`sub:${ip}`, 8, 3600))) return json({ error: "Too many requests. Please try again later." }, 429);
  const t = now();
  const existing = await store.q("SELECT last_sent_at FROM subscribers WHERE email = ?", [email]);
  if (!existing.length) {
    await store.q(
      "INSERT INTO subscribers (email, token, created_at, source, utm_source, utm_campaign, utm_content) VALUES (?,?,?,?,?,?,?)",
      [email, crypto.randomUUID().replace(/-/g, ""), t, short(body.source, 60), short(body.utm_source, 100), short(body.utm_campaign, 100), short(body.utm_content, 100)]
    );
    await track(env, { type: "lead", vid: body.vid, path: cleanPath(body.path), detail: body.source, utm_source: body.utm_source, utm_campaign: body.utm_campaign, utm_content: body.utm_content });
  }
  // Re-send the guide on a repeat signup, but not more than once every 10 minutes
  // and never more than twice a day per address (the reply stays the same, so the cap is not visible).
  // The cap slot is taken before sending, so parallel requests cannot pass it, and given back if the send fails.
  if ((!existing.length || t - (existing[0].last_sent_at || 0) > 600) && (await store.allow(`sub-email:${email}`, 2, DAY))) {
    let sent = false;
    try {
      const guide = FREE_GUIDES[Object.hasOwn(FREE_GUIDES, body.magnet) ? body.magnet : DEFAULT_MAGNET];
      await sendEmail(env, freeGuideEmail(email, { siteUrl: siteUrl(env), guide, freeGuideUrl: await signedUrl(env, guide.file) }), "free-guide");
      sent = true;
      await store.q("UPDATE subscribers SET last_sent_at = ? WHERE email = ?", [t, email]);
    } catch (err) {
      if (!sent) await store.release(`sub-email:${email}`).catch(() => {});
      console.error("[Subscribe] Resend error:", err.message);
      return json({ error: "We could not send the guide. Please try again." }, 500);
    }
  }
  if (!existing.length) await metaEvent(env, { name: "Lead", email, eventId: body.event_id, url: `${siteUrl(env)}${cleanPath(body.path) || "/"}`, request });
  return json({ success: true, message: "Check your inbox for the guide.", redirect: "/thanks" });
}

// GET only shows a confirm button (mail scanners prefetch links); POST unsubscribes.
// The List-Unsubscribe one-click POST (RFC 8058) hits the same URL and gets JSON back;
// the confirm button sends confirm=1 and gets the result page.
async function unsubscribe(request, env, url) {
  const token = url.searchParams.get("t") || "";
  const page = (inner) =>
    new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Unsubscribe | Mahjong Mastery</title><link rel="stylesheet" href="/styles.css"></head><body><main><section class="section"><div class="container final-card"><h1>Unsubscribe</h1>${inner}<p><a class="btn ghost" href="/">Back to the site</a></p></div></section></main></body></html>`,
      { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
    );
  const invalid = "<p>That unsubscribe link is not valid. Reply to any of our emails and we will remove you by hand.</p>";
  if (request.method !== "POST") {
    const found = token ? await db(env).q("SELECT 1 FROM subscribers WHERE token = ?", [token]) : [];
    if (!found.length) return page(invalid);
    return page(
      `<p>Click the button to stop getting emails from this list.</p><form method="post" action="/unsubscribe?t=${encodeURIComponent(token)}"><input type="hidden" name="confirm" value="1"><p><button class="btn" type="submit">Unsubscribe</button></p></form>`
    );
  }
  const form = await request.formData().catch(() => null);
  const rows = token ? await db(env).q("UPDATE subscribers SET unsubscribed_at = COALESCE(unsubscribed_at, ?) WHERE token = ? RETURNING email", [now(), token]) : [];
  if (form?.get("confirm") !== "1") return json({ success: rows.length > 0 });
  return page(rows.length ? "<p>You are unsubscribed. You will not get any more emails from this list.</p>" : invalid);
}

// Send the next drip email to everyone who is due. Marketing email needs a postal address.
async function runDrip(env) {
  if (!env.POSTAL_ADDRESS) return { skipped: "POSTAL_ADDRESS not set" };
  const store = db(env);
  const t = now();
  let sent = 0;
  for (let step = 0; step < DRIP.length; step++) {
    const due = await store.q(
      `SELECT email, token FROM subscribers
       WHERE drip_step = ? AND purchased = 0 AND unsubscribed_at IS NULL AND created_at <= ?
         AND COALESCE(last_sent_at, 0) <= ? LIMIT 25`,
      [step, t - DRIP[step].dayOffset * DAY, t - 20 * 3600] // never two emails within 20 hours
    );
    for (const s of due) {
      const ctx = { siteUrl: siteUrl(env), postalAddress: env.POSTAL_ADDRESS, unsubscribeUrl: `${siteUrl(env)}/unsubscribe?t=${s.token}` };
      try {
        await sendEmail(env, dripEmail(s.email, step, ctx), `drip:${DRIP[step].key}`, `drip:${step}:${s.token}`);
        await store.q("UPDATE subscribers SET drip_step = ?, last_sent_at = ? WHERE email = ?", [step + 1, t, s.email]);
        sent++;
      } catch (err) {
        console.error("[Drip]", err.message);
      }
    }
  }
  return { sent };
}

// ---------- Funnel events ----------

const EVENT_TYPES = new Set(["pageview", "lead", "checkout_start", "purchase", "cta", "offer_view"]);
const BEACON_TYPES = new Set(["pageview", "cta", "offer_view", "smoke"]);

async function track(env, e) {
  if (!EVENT_TYPES.has(e.type)) return;
  try {
    await db(env).q(
      "INSERT INTO events (ts, type, path, vid, ref, utm_source, utm_campaign, utm_content, detail, value) VALUES (?,?,?,?,?,?,?,?,?,?)",
      [now(), e.type, short(e.path, 120), short(e.vid, 60), short(e.ref, 200), short(e.utm_source, 100), short(e.utm_campaign, 100), short(e.utm_content, 100), short(e.detail, 120), e.value ?? null]
    );
  } catch (err) {
    console.error("[Track]", err.message);
  }
}

async function trackBeacon(request, env) {
  const ua = request.headers.get("user-agent") || "";
  if (/bot|crawl|spider|preview|monitor|headless/i.test(ua)) return new Response(null, { status: 204 });
  const b = await request.json().catch(() => ({}));
  // Only what site/app.js sends (plus "smoke" from tools/smoke.mjs, which track() does not store); other types are server-side only.
  if (!BEACON_TYPES.has(b.type)) return new Response(null, { status: 204 });
  // Over the limit: same reply, nothing written.
  if (!(await db(env).allow(`beacon:${clientIp(request)}`, 120, 60))) return new Response(null, { status: 204 });
  // Built field by field: the client never sets value.
  await track(env, { type: b.type, vid: b.vid, path: cleanPath(b.path), ref: b.ref, utm_source: b.utm_source, utm_campaign: b.utm_campaign, utm_content: b.utm_content, detail: b.detail });
  return new Response(null, { status: 204 });
}

// Meta Conversions API. Does nothing until META_PIXEL_ID and META_CAPI_TOKEN are set.
async function metaEvent(env, { name, email, eventId, value, url, request }) {
  if (!env.META_PIXEL_ID || !env.META_CAPI_TOKEN) return;
  try {
    const user_data = { em: [await sha256hex(email)] };
    if (request) {
      user_data.client_ip_address = request.headers.get("cf-connecting-ip") || undefined;
      user_data.client_user_agent = request.headers.get("user-agent") || undefined;
    }
    const data = [{ event_name: name, event_time: now(), action_source: "website", event_source_url: url, event_id: eventId || undefined, user_data, ...(value ? { custom_data: { currency: "USD", value } } : {}) }];
    const v = env.META_GRAPH_VERSION || "v27.0";
    await fetch(`https://graph.facebook.com/${v}/${env.META_PIXEL_ID}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data, access_token: env.META_CAPI_TOKEN }),
    });
  } catch (err) {
    console.error("[Meta CAPI]", err.message);
  }
}

// ---------- Social post queue (Facebook Page + Instagram) ----------

async function graph(env, path, params) {
  const v = env.META_GRAPH_VERSION || "v27.0";
  const res = await fetch(`https://graph.facebook.com/${v}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, access_token: env.META_PAGE_TOKEN }).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data?.error?.message || `Graph ${res.status}`);
  return data;
}

async function publishPost(env, post) {
  if (post.platform === "facebook") {
    if (post.image_url) return (await graph(env, `${env.META_PAGE_ID}/photos`, { url: post.image_url, caption: post.caption })).post_id;
    return (await graph(env, `${env.META_PAGE_ID}/feed`, { message: post.caption })).id;
  }
  if (post.platform === "instagram") {
    if (!post.image_url) throw new Error("Instagram posts need an image");
    const container = await graph(env, `${env.META_IG_ID}/media`, { image_url: post.image_url, caption: post.caption });
    return (await graph(env, `${env.META_IG_ID}/media_publish`, { creation_id: container.id })).id;
  }
  throw new Error(`Unknown platform ${post.platform}`);
}

// Publish queued posts whose time has come. Nothing happens until META_PAGE_TOKEN is set.
// Pace: at most one post per platform every 20 hours, and only between 8am and 8pm Central,
// so a backlog (for example after the token is first added) drips out instead of flooding the feed.
async function runPosts(env, { force = false } = {}) {
  if (!env.META_PAGE_TOKEN) return { skipped: "META_PAGE_TOKEN not set" };
  const store = db(env);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hour12: false }).format(new Date()));
  if (!force && (hour < 8 || hour >= 20)) return { skipped: "outside posting hours" };
  const due = [];
  for (const platform of ["facebook", "instagram"]) {
    const last = await store.q("SELECT MAX(posted_at) AS t FROM posts WHERE platform = ? AND status = 'posted'", [platform]);
    if (!force && now() - (last[0]?.t || 0) < 20 * 3600) continue;
    due.push(...(await store.q("SELECT * FROM posts WHERE platform = ? AND status = 'queued' AND scheduled_at <= ? ORDER BY scheduled_at LIMIT 1", [platform, now()])));
  }
  const results = [];
  for (const post of due) {
    // Claim the row first so an overlapping cron run or admin run cannot publish it twice.
    const claimed = await store.q("UPDATE posts SET status = 'posting', claimed_at = ? WHERE id = ? AND status = 'queued' RETURNING id", [now(), post.id]);
    if (!claimed.length) continue;
    try {
      const id = await publishPost(env, post);
      await store.q("UPDATE posts SET status = 'posted', posted_at = ?, remote_id = ?, error = NULL WHERE id = ?", [now(), String(id || ""), post.id]);
      results.push({ id: post.id, ok: true });
    } catch (err) {
      await store.q("UPDATE posts SET status = 'failed', error = ? WHERE id = ?", [short(err.message, 300), post.id]);
      results.push({ id: post.id, ok: false, error: err.message });
    }
  }
  return { results };
}

// ---------- Admin (Authorization: Bearer ADMIN_TOKEN) ----------

const TEST_COUPON_NAME = "Mahjong Mastery test order";

async function admin(request, env, url) {
  if (!isAdmin(request, env)) return json({ error: "Unauthorized" }, 401);
  const store = db(env);
  const p = url.pathname.slice("/api/admin/".length);
  const m = request.method;

  if (p === "stats" && m === "GET") {
    const days = Math.min(Number(url.searchParams.get("days")) || 30, 365);
    const since = now() - days * DAY;
    const [totals, daily, sources, pages, subs, posts, buys, mail] = await Promise.all([
      store.q("SELECT type, COUNT(*) AS n, COUNT(DISTINCT vid) AS visitors, COALESCE(SUM(value),0) AS value FROM events WHERE ts > ? GROUP BY type", [since]),
      store.q("SELECT date(ts,'unixepoch','-6 hours') AS day, type, COUNT(*) AS n, COALESCE(SUM(value),0) AS value FROM events WHERE ts > ? GROUP BY day, type ORDER BY day", [since]),
      store.q("SELECT COALESCE(NULLIF(utm_source,''),'(direct)') AS source, type, COUNT(*) AS n, COALESCE(SUM(value),0) AS value FROM events WHERE ts > ? GROUP BY source, type", [since]),
      store.q("SELECT path, COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM events WHERE ts > ? AND type = 'pageview' GROUP BY path ORDER BY views DESC LIMIT 20", [since]),
      store.q("SELECT COUNT(*) AS total, SUM(unsubscribed_at IS NOT NULL) AS unsubscribed, SUM(purchased) AS buyers, SUM(drip_step >= ?) AS drip_done FROM subscribers", [DRIP.length]),
      store.q("SELECT platform, status, COUNT(*) AS n FROM posts GROUP BY platform, status"),
      store.q("SELECT session_id, amount, products, offer, created_at FROM purchases ORDER BY created_at DESC LIMIT 25"),
      store.q("SELECT kind, SUM(ok) AS sent, SUM(1-ok) AS failed FROM email_log WHERE ts > ? GROUP BY kind", [since]),
    ]);
    return json({
      days, totals, daily, sources, pages, subscribers: subs[0], posts, purchases: buys, email: mail,
      config: { drip: !!env.POSTAL_ADDRESS, posting: !!env.META_PAGE_TOKEN, pixel: !!env.META_PIXEL_ID, capi: !!env.META_CAPI_TOKEN },
    });
  }
  if (p === "posts" && m === "GET") return json(await store.q("SELECT * FROM posts ORDER BY scheduled_at DESC LIMIT 200"));
  if (p === "posts" && m === "POST") {
    const list = await request.json().catch(() => []);
    let added = 0;
    for (const x of Array.isArray(list) ? list : []) {
      if (!x.platform || !x.caption || !x.scheduled_at) continue;
      const r = await store.q(
        "INSERT INTO posts (slug, platform, caption, image_url, scheduled_at) VALUES (?,?,?,?,?) ON CONFLICT(slug) DO NOTHING RETURNING id",
        [x.slug || null, x.platform, x.caption, x.image_url || null, Number(x.scheduled_at)]
      );
      added += r.length;
    }
    return json({ added });
  }
  if (p === "posts/run" && m === "POST") return json(await runPosts(env, { force: true }));
  // Also re-queues posts stuck in 'posting' for over an hour (the run died between claim and result).
  if (p === "posts/retry" && m === "POST")
    return json(await store.q("UPDATE posts SET status = 'queued', error = NULL WHERE status = 'failed' OR (status = 'posting' AND claimed_at < ?) RETURNING id", [now() - 3600]));
  if (p === "drip/run" && m === "POST") return json(await runDrip(env));
  if (p === "query" && m === "POST") {
    // Read-only window for the weekly review job.
    const { sql } = await request.json().catch(() => ({}));
    if (!/^\s*select\b/i.test(sql || "") || /;\s*\S/.test(sql)) return json({ error: "SELECT only" }, 400);
    return json(await store.q(sql));
  }
  if (p === "stripe" && m === "GET") {
    const hooks = await stripe(env, "GET", "/webhook_endpoints?limit=20");
    return json(hooks.data.map((h) => ({ id: h.id, url: h.url, status: h.status, events: h.enabled_events, api_version: h.api_version })));
  }
  if (p === "stripe/webhook" && m === "POST") {
    // Creates the endpoint for this site and returns its signing secret once, for `wrangler secret put`.
    const hook = await stripe(env, "POST", "/webhook_endpoints", {
      url: `${siteUrl(env)}/webhook`, "enabled_events[0]": "checkout.session.completed", "enabled_events[1]": "checkout.session.async_payment_succeeded",
      description: "winningatmahjong.shop Worker: delivers guides after payment",
    });
    return json({ id: hook.id, url: hook.url, secret: hook.secret });
  }
  if (p === "stripe/webhook/disable" && m === "POST") {
    const { id } = await request.json().catch(() => ({}));
    const hook = await stripe(env, "GET", `/webhook_endpoints/${encodeURIComponent(id || "")}`);
    if (!/mahjong/i.test(hook.url) || hook.url.startsWith(siteUrl(env))) return json({ error: "only an old Mahjong endpoint can be switched off here" }, 400);
    const r = await stripe(env, "POST", `/webhook_endpoints/${hook.id}`, { disabled: "true" });
    return json({ id: r.id, url: r.url, status: r.status });
  }
  if (p === "stripe/price" && m === "POST") {
    const { product, amount, nickname } = await request.json().catch(() => ({}));
    if (!Object.hasOwn(PRODUCTS, product) || !(amount >= 100)) return json({ error: "product key and amount (cents) required" }, 400);
    const price = await stripe(env, "POST", "/prices", { product: PRODUCTS[product].stripeProduct, unit_amount: String(amount), currency: "usd", nickname: nickname || "" });
    return json({ id: price.id, unit_amount: price.unit_amount, product: price.product });
  }
  if (p === "stripe/bump-check" && m === "POST") {
    if (!BUMP.price) return json({ ok: false, error: "BUMP.price is empty" });
    try {
      const s = await stripe(env, "POST", "/checkout/sessions", {
        mode: "payment", "line_items[0][price]": PRODUCTS.p101.price, "line_items[0][quantity]": "1",
        "optional_items[0][price]": BUMP.price, "optional_items[0][quantity]": "1",
        success_url: `${siteUrl(env)}/success`, cancel_url: siteUrl(env),
      });
      await stripe(env, "POST", `/checkout/sessions/${s.id}/expire`);
      return json({ ok: true });
    } catch (err) {
      return json({ ok: false, error: err.message });
    }
  }
  if (p === "stripe/test-coupon" && m === "POST") {
    // One-use 100% code for a $0 live test order. Limited to our products (the Stripe account is shared) and to one hour.
    const expires = now() + 3600;
    const params = { percent_off: "100", duration: "once", max_redemptions: "1", redeem_by: String(expires), name: TEST_COUPON_NAME };
    Object.values(PRODUCTS).forEach((x, i) => (params[`applies_to[products][${i}]`] = x.stripeProduct));
    let coupon;
    try {
      coupon = await stripe(env, "POST", "/coupons", params);
    } catch (err) {
      return json({ error: `coupon not created: ${err.message}` }, 502);
    }
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const code = "MMTEST" + [...crypto.getRandomValues(new Uint8Array(14))].map((b) => alphabet[b % alphabet.length]).join("");
    const common = { code, max_redemptions: "1", expires_at: String(expires) };
    let promo;
    try {
      try {
        promo = await stripe(env, "POST", "/promotion_codes", { ...common, coupon: coupon.id });
      } catch {
        // Newer Stripe API versions name the coupon through promotion[...].
        promo = await stripe(env, "POST", "/promotion_codes", { ...common, "promotion[type]": "coupon", "promotion[coupon]": coupon.id });
      }
    } catch (err) {
      await stripe(env, "DELETE", `/coupons/${encodeURIComponent(coupon.id)}`).catch(() => {});
      return json({ error: `promotion code not created: ${err.message}` }, 502);
    }
    return json({ coupon: coupon.id, promotion_code: promo.id, code: promo.code, expires_at: expires });
  }
  if (p === "stripe/test-coupon/delete" && m === "POST") {
    const { coupon } = await request.json().catch(() => ({}));
    let c;
    try {
      c = await stripe(env, "GET", `/coupons/${encodeURIComponent(coupon || "")}`);
    } catch {
      return json({ error: "unknown coupon" }, 400);
    }
    if (c.name !== TEST_COUPON_NAME || c.percent_off !== 100) return json({ error: "only a Mahjong Mastery test coupon can be deleted here" }, 400);
    await stripe(env, "DELETE", `/coupons/${encodeURIComponent(c.id)}`);
    return json({ deleted: true, coupon: c.id });
  }
  if (p === "test-email" && m === "POST") {
    const { to, kind } = await request.json().catch(() => ({}));
    const email = cleanEmail(to);
    if (!email) return json({ error: "to required" }, 400);
    const guide = FREE_GUIDES[DEFAULT_MAGNET];
    const ctx = { siteUrl: siteUrl(env), postalAddress: env.POSTAL_ADDRESS || "[postal address not set]", unsubscribeUrl: `${siteUrl(env)}/unsubscribe?t=test`, guide, freeGuideUrl: await signedUrl(env, guide.file, DAY) };
    let payload;
    if (kind === "free-guide") payload = freeGuideEmail(email, ctx);
    else if (kind === "purchase") payload = purchaseEmail(email, await productItems(env, ["bundle"]), ctx);
    else if (/^drip[0-9]$/.test(kind || "") && DRIP[Number(kind.slice(4))]) payload = dripEmail(email, Number(kind.slice(4)), ctx);
    else return json({ error: "kind: free-guide | purchase | drip0..drip3" }, 400);
    payload.subject = `[TEST] ${payload.subject}`;
    return json(await sendEmail(env, payload, `test:${kind}`));
  }
  return json({ error: "Not found" }, 404);
}

// ---------- Public catalog + config ----------

function catalog() {
  const products = Object.fromEntries(Object.entries(PRODUCTS).map(([k, p]) => [k, { name: p.name, subtitle: p.subtitle, amount: p.amount, includes: p.includes }]));
  const offers = Object.fromEntries(
    Object.entries(OFFERS).map(([k, o]) => [k, { product: o.product, amount: o.amount || PRODUCTS[o.product].amount, list: PRODUCTS[o.product].amount, note: o.note }])
  );
  return json({ products, offers });
}

const configJs = (env) =>
  new Response(`window.WAM=${JSON.stringify({ pixelId: env.META_PIXEL_ID || "" })};`, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });

// ---------- Router ----------

async function route(request, env) {
  const url = new URL(request.url);
  const p = url.pathname;
  const m = request.method;

  if (url.hostname.startsWith("www.")) {
    url.hostname = url.hostname.slice(4);
    return Response.redirect(url.toString(), 301);
  }

  // API (old /.netlify/functions/* paths still work)
  const api = p.replace(/^\/\.netlify\/functions\//, "/api/");
  if (m === "POST" && api === "/api/create-checkout-session") return createCheckoutSession(request, env);
  if (m === "POST" && api === "/api/subscribe") return subscribe(request, env);
  if (m === "GET" && api === "/api/get-purchase") return getPurchase(request, env);
  if (m === "POST" && api === "/api/resend-downloads") return resendDownloads(request, env);
  if (m === "POST" && api === "/api/t") return trackBeacon(request, env);
  if (m === "GET" && api === "/api/catalog") return catalog();
  if (m === "POST" && (p === "/webhook" || api === "/api/webhook")) return webhook(request, env);
  if (p.startsWith("/api/admin/")) return admin(request, env, url);
  if (p === "/health") return json({ status: "ok", service: "winningatmahjong-worker", timestamp: new Date().toISOString() });
  if (p.startsWith("/api/")) return json({ error: "Not found" }, 404);

  if (p === "/config.js") return configJs(env);
  if (p === "/unsubscribe") return unsubscribe(request, env, url);
  if (p.startsWith("/dl/")) return download(request, env, url);
  // Paid files only leave through signed /dl/ links. Normalise before matching so encoded,
  // doubled-slash, upper-case or ../ variants cannot reach /_protected through ASSETS.
  // Decode until the path stops changing, so double-encoded forms such as %255F are caught too.
  let norm = p;
  try {
    let passes = 0;
    for (let next = decodeURIComponent(norm); next !== norm; next = decodeURIComponent(norm)) {
      if (++passes > 3) return new Response("Bad request", { status: 400 });
      norm = next;
    }
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  norm = norm.replace(/\/{2,}/g, "/").toLowerCase();
  if (norm.includes("_protected")) return new Response("Not found", { status: 404 });

  // Old public URLs. Guides are no longer served from open links.
  if (p === "/free-tile-guide" || /^\/courses\/(dl\/)?(free|tile)[-_]/.test(p)) return Response.redirect(`${url.origin}/free-guide`, 301);
  if (p.startsWith("/courses/dl/")) return Response.redirect(`${url.origin}/downloads`, 302);
  if (p.startsWith("/courses/")) return Response.redirect(`${url.origin}/#guides`, 302);

  const res = await env.ASSETS.fetch(request);
  if (!(res.headers.get("content-type") || "").includes("text/html")) return res;
  const h = new Headers(res.headers);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "SAMEORIGIN");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return stampPrices(new Response(res.body, { status: res.status, headers: h }));
}

// Pages never hardcode a price. Elements carry data-price / data-list / data-calc
// and the Worker fills them from catalog.js on the way out.
const usd = (cents) => (cents % 100 ? `$${(cents / 100).toFixed(2)}` : `$${cents / 100}`);
function stampPrices(res) {
  const bundleList = listTotal(["bundle"]);
  const calc = {
    "bundle-list": usd(bundleList),
    "bundle-save": usd(bundleList - PRODUCTS.bundle.amount),
    "bundle-pct": `${Math.round((1 - PRODUCTS.bundle.amount / bundleList) * 100)}%`,
    "guide-count": String(PRODUCTS.bundle.includes.length),
    "bump-price": usd(BUMP.amount),
    "bump-list": usd(PRODUCTS[BUMP.product].amount),
  };
  const offerAmount = (k) => (OFFERS[k] ? OFFERS[k].amount || PRODUCTS[OFFERS[k].product].amount : PRODUCTS[k]?.amount);
  const offerList = (k) => (OFFERS[k] ? PRODUCTS[OFFERS[k].product].amount : PRODUCTS[k]?.amount);
  const fill = (attr, fn) => ({
    element(el) {
      const v = fn(el.getAttribute(attr));
      if (v != null) el.setInnerContent(v);
    },
  });
  return new HTMLRewriter()
    .on("[data-price]", fill("data-price", (k) => (offerAmount(k) ? usd(offerAmount(k)) : null)))
    .on("[data-list]", fill("data-list", (k) => (offerList(k) ? usd(offerList(k)) : null)))
    .on("[data-calc]", fill("data-calc", (k) => calc[k] ?? null))
    .on("[data-chapter-count]", fill("data-chapter-count", (k) => (CONTENTS[k] ? String(CONTENTS[k].chapters.length) : null)))
    .on("[data-pages]", fill("data-pages", (k) => (CONTENTS[k] ? String(CONTENTS[k].pages) : null)))
    .on("[data-chapters]", {
      element(el) {
        const c = CONTENTS[el.getAttribute("data-chapters")];
        if (c) el.setInnerContent(c.chapters.map((t) => `<li>${t.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch])}</li>`).join(""), { html: true });
      },
    })
    .transform(res);
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (err) {
      console.error("[Worker]", err.stack || err.message);
      return new Response("Something went wrong. Please try again.", { status: 500 });
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        console.log("[Cron] drip", JSON.stringify(await runDrip(env)));
        console.log("[Cron] posts", JSON.stringify(await runPosts(env)));
      })()
    );
  },
};
