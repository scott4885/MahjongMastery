// Cloudflare Worker for winningatmahjong.shop.
// Serves the static site (assets) and the API that used to run as the
// Express container + the mahjong-webhook pm2 service on the DigitalOcean droplet.
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY.

import { purchaseEmail, freeGuideEmail } from "./emails.js";

// Site "virtual" bundle id -> real Stripe price ($159 All Courses Bundle)
const BUNDLE_PRICE_ID = "price_1T7n4GRRTP7OHPOJy1FnTDuZ";

// Stripe price -> product (from the old mahjong-webhook service)
const PRICE_TO_PRODUCT = {
  price_1SygxcRRTP7OHPOJud7HmdBx: "prod_Twa7hvfYGK8gNm", // 101
  price_1SygxcRRTP7OHPOJhJBZ0MPO: "prod_Twa7moJpeuUtlw", // 201
  price_1SygxdRRTP7OHPOJ16akmk8d: "prod_Twa798vVZmH8XD", // 301
  price_1SygxdRRTP7OHPOJtWhUkiUn: "prod_Twa71gIuzw0rtK", // Winning Quick / cheat sheet
  price_1StaaJRRTP7OHPOJbO8OJBIq: "prod_TrJCoMCjuLl0ou", // $149 bundle
  price_1T7n4GRRTP7OHPOJy1FnTDuZ: "prod_U5z2oYVy88i7Li", // $159 bundle
};
// No bundle PDF exists: bundle buyers get one email per included guide.
const BUNDLE_PRODUCTS = {
  prod_TrJCoMCjuLl0ou: true,
  prod_U5z2oYVy88i7Li: true,
};
const BUNDLE_CONTENTS = [
  "prod_Twa7hvfYGK8gNm",
  "prod_Twa71gIuzw0rtK",
  "prod_Twa7moJpeuUtlw",
  "prod_Twa798vVZmH8XD",
];

// Price -> success-page download links (from the old get-purchase function)
const PRICE_CATALOG = {
  price_1SygxcRRTP7OHPOJud7HmdBx: { name: "Mahjong 101", url: "/courses/dl/mahjong-101.html" },
  price_1SygxdRRTP7OHPOJtWhUkiUn: { name: "Winning Quick", url: "/courses/dl/winning-quick.html" },
  price_1SygxcRRTP7OHPOJhJBZ0MPO: { name: "Mahjong 201", url: "/courses/dl/mahjong-201.html" },
  price_1SygxdRRTP7OHPOJ16akmk8d: { name: "Mahjong 301", url: "/courses/dl/mahjong-301.html" },
  price_1StaaJRRTP7OHPOJbO8OJBIq: { name: "All Courses Bundle", bundle: true },
  price_1T7n4GRRTP7OHPOJy1FnTDuZ: { name: "All Courses Bundle", bundle: true },
};
const BUNDLE_URLS = [
  { name: "Mahjong 101", url: "/courses/dl/mahjong-101.html" },
  { name: "Winning Quick", url: "/courses/dl/winning-quick.html" },
  { name: "Mahjong 201", url: "/courses/dl/mahjong-201.html" },
  { name: "Mahjong 301", url: "/courses/dl/mahjong-301.html" },
];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// Minimal Stripe REST client (form-encoded)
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

async function sendEmail(env, payload, idempotencyKey) {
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
  return data;
}

// Stripe-Signature: t=...,v1=... ; HMAC-SHA256 over `${t}.${rawBody}`
async function verifyStripeSignature(rawBody, header, secret, toleranceSec = 300) {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i), p.slice(i + 1)];
    })
  );
  const sigs = header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${rawBody}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === hex.length && timingSafeEqual(s, hex));
}

function timingSafeEqual(a, b) {
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function createCheckoutSession(request, env) {
  const { priceId } = await request.json().catch(() => ({}));
  if (!priceId) return json({ error: "priceId required" }, 400);
  const realPriceId = priceId === "price_bundle_all_courses" ? BUNDLE_PRICE_ID : priceId;
  if (!PRICE_CATALOG[realPriceId]) return json({ error: "Unknown product" }, 400);
  const origin = new URL(request.url).origin;
  try {
    const session = await stripe(env, "POST", "/checkout/sessions", {
      mode: "payment",
      "payment_method_types[0]": "card",
      "line_items[0][price]": realPriceId,
      "line_items[0][quantity]": "1",
      success_url: `${origin}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/#courses`,
      allow_promotion_codes: "true",
    });
    return json({ url: session.url });
  } catch (err) {
    console.error("[Stripe] Checkout error:", err.message);
    return json({ error: "Could not start checkout. Please try again." }, 500);
  }
}

async function subscribe(request, env) {
  const { email } = await request.json().catch(() => ({}));
  const clean = (email || "").trim().toLowerCase();
  if (clean.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return json({ error: "email required" }, 400);
  try {
    await sendEmail(env, freeGuideEmail(clean));
    return json({ success: true, message: "Subscribed! Check your inbox." });
  } catch (err) {
    console.error("[Subscribe] Resend error:", err.message);
    return json({ error: "Subscription failed. Please try again." }, 500);
  }
}

async function getPurchase(request, env) {
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!sessionId) return json({ error: "session_id required" }, 400);
  try {
    const id = encodeURIComponent(sessionId);
    const session = await stripe(env, "GET", `/checkout/sessions/${id}`);
    if (session.payment_status !== "paid") return json({ error: "Payment not completed" }, 402);
    const items = await stripe(env, "GET", `/checkout/sessions/${id}/line_items?limit=10`);
    const downloads = [];
    for (const item of items.data) {
      const c = PRICE_CATALOG[item.price?.id];
      if (!c) continue;
      if (c.bundle) downloads.push(...BUNDLE_URLS);
      else downloads.push(c);
    }
    const seen = new Set();
    const unique = downloads.filter((d) => !seen.has(d.url) && seen.add(d.url));
    return json({ email: session.customer_details?.email || "", downloads: unique });
  } catch (err) {
    console.error("get-purchase error:", err.message);
    return json({ error: "Could not retrieve purchase" }, 500);
  }
}

async function webhook(request, env) {
  const raw = await request.text();
  if (!env.STRIPE_WEBHOOK_SECRET) return new Response("Webhook secret not configured", { status: 500 });
  const ok = await verifyStripeSignature(raw, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET);
  if (!ok) return new Response("Webhook Error: signature verification failed", { status: 400 });

  const event = JSON.parse(raw);
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const email = session.customer_details?.email;
    console.log(`[Webhook] Purchase | Session: ${session.id}`);
    if (email) {
      try {
        const items = await stripe(env, "GET", `/checkout/sessions/${encodeURIComponent(session.id)}/line_items?limit=10`);
        const products = new Set();
        for (const item of items.data) {
          const p = PRICE_TO_PRODUCT[item.price?.id];
          if (!p) continue;
          if (BUNDLE_PRODUCTS[p]) BUNDLE_CONTENTS.forEach((b) => products.add(b));
          else products.add(p);
        }
        // One idempotency key per session+product, so a Stripe retry never double-sends.
        for (const p of products) await sendEmail(env, purchaseEmail(p, email), `${session.id}:${p}`);
        if (!products.size) console.warn(`[Webhook] No known products for session ${session.id}`);
      } catch (err) {
        console.error("[Webhook] Delivery error:", err.message);
        return new Response("Delivery failed", { status: 500 }); // Stripe retries
      }
    }
  }
  return json({ received: true });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const m = request.method;

    if (m === "POST" && (pathname === "/api/create-checkout-session" || pathname === "/.netlify/functions/create-checkout-session"))
      return createCheckoutSession(request, env);
    if (m === "POST" && (pathname === "/api/subscribe" || pathname === "/.netlify/functions/subscribe"))
      return subscribe(request, env);
    if (m === "GET" && (pathname === "/api/get-purchase" || pathname === "/.netlify/functions/get-purchase"))
      return getPurchase(request, env);
    if (m === "POST" && (pathname === "/webhook" || pathname === "/api/webhook" || pathname === "/.netlify/functions/webhook"))
      return webhook(request, env);
    if (pathname === "/health")
      return json({ status: "ok", service: "winningatmahjong-worker", timestamp: new Date().toISOString() });
    if (pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);

    return env.ASSETS.fetch(request);
  },
};
