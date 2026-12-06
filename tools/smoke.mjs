// smoke.mjs: checks a deployed site the way a visitor and a buyer would. Exit code 1 if anything fails.
// Usage: node tools/smoke.mjs [base-url] [--checkout]
//   base-url    defaults to https://winningatmahjong.shop
//   --checkout  also creates (then abandons) a real Stripe Checkout session
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, baseUrl, devVars, admin } from "./lib.mjs";
import { PRODUCTS, FREE_GUIDES, ALL_FILES, OFFERS } from "../src/catalog.js";

const base = baseUrl();
const withCheckout = process.argv.includes("--checkout");
const usd = (c) => `$${c / 100}`;
const results = [];
const check = async (name, fn) => {
  try {
    const note = await fn();
    results.push({ ok: true, name, note });
  } catch (err) {
    results.push({ ok: false, name, note: err.message });
  }
};
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const get = (path, opts = {}) => fetch(base + path, { redirect: "manual", ...opts });
const signed = (file) => {
  const exp = Math.floor(Date.now() / 1000) + 600;
  const sig = createHmac("sha256", devVars().DOWNLOAD_SECRET).update(`${file}|${exp}`).digest("base64url").slice(0, 32);
  return `/dl/${file}?x=${exp}&s=${sig}`;
};

// --- Pages render with real, stamped content ---
for (const [path, needles] of [
  ["/", ["Mahjong Mastery", usd(PRODUCTS.p101.amount), usd(PRODUCTS.bundle.amount), 'data-offer="p101"']],
  ["/free-guide", [FREE_GUIDES.card.name, "lead-form"]],
  ["/thanks", ["Mahjong 101", usd(PRODUCTS.p101.amount)]],
  ["/downloads", ["email"]],
  ["/success", ["download"]],
  ["/terms", ["refund"]],
  ["/privacy", ["Privacy"]],
]) {
  await check(`page ${path}`, async () => {
    const res = await get(path);
    expect(res.status === 200, `status ${res.status}`);
    const html = await res.text();
    for (const n of needles) expect(html.toLowerCase().includes(n.toLowerCase()), `missing "${n}"`);
    expect(!/data-price="[^"]*">\s*</.test(html), "an unfilled price slot");
    expect(!/data-(chapters|chapter-count|pages)="[^"]*">\s*<\//.test(html), "an unfilled chapter list or count");
    expect(!/lorem ipsum|undefined|NaN/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "placeholder text on page");
  });
}

await check("404 for unknown path", async () => expect((await get("/no-such-page-xyz")).status === 404, "not 404"));
await check("www redirects to apex", async () => {
  if (!base.includes("winningatmahjong.shop")) return "skipped (not the production host)";
  const res = await fetch(base.replace("://", "://www.") + "/free-guide", { redirect: "manual" });
  expect(res.status === 301 && res.headers.get("location") === `${base}/free-guide`, `status ${res.status} to ${res.headers.get("location")}`);
});

// --- Catalog and config ---
await check("catalog matches source", async () => {
  const c = await (await get("/api/catalog")).json();
  for (const k of Object.keys(PRODUCTS)) expect(c.products[k]?.amount === PRODUCTS[k].amount, `${k} amount differs`);
  for (const k of Object.keys(OFFERS)) expect(c.offers[k], `offer ${k} missing`);
});
await check("config.js", async () => {
  const res = await get("/config.js");
  expect(res.status === 200 && /javascript/.test(res.headers.get("content-type") || ""), `status ${res.status}`);
});

// --- Paid files are locked, and every catalog file exists and downloads with a signature ---
for (const file of ALL_FILES) {
  await check(`locked: ${file}`, async () => {
    for (const p of [`/_protected/${file}`, `/_protected/${file.replace(/\.html$/, "")}`, `/${file}`, `/courses/${file}`]) {
      const res = await get(p);
      expect(res.status !== 200, `${p} is public (200)`);
    }
    // Encoded, doubled-slash, upper-case and ../ variants, following any redirect to its end.
    for (const p of [`/%5Fprotected/${file}`, `/%5fprotected/${file}`, `/%255Fprotected/${file}`, `//_protected/${file}`, `/_PROTECTED/${file}`, `/social/..%2f_protected/${file}`, `/_protected%2F${file}`]) {
      const res = await fetch(base + p, { redirect: "follow" });
      expect(res.status !== 200, `${p} is public (200)`);
    }
    const res = await get(`/dl/${file}`);
    expect(res.status === 302 && /\/downloads/.test(res.headers.get("location") || ""), `unsigned /dl gave ${res.status}`);
    const bad = await get(`/dl/${file}?x=9999999999&s=${"a".repeat(32)}`);
    expect(bad.status === 302, `forged signature gave ${bad.status}`);
  });
  await check(`delivers: ${file}`, async () => {
    expect(existsSync(join(ROOT, "site", "_protected", file)), "file is not in site/_protected");
    const res = await get(signed(file));
    expect(res.status === 200, `signed link gave ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (file.endsWith(".pdf")) expect(buf.subarray(0, 5).toString() === "%PDF-" && buf.length > 20000, `not a real PDF (${buf.length} bytes)`);
    else expect(buf.length > 5000 && buf.toString().includes("</html>"), `not a full page (${buf.length} bytes)`);
    return `${Math.round(buf.length / 1024)} KB`;
  });
}

// --- Redirects from old links ---
for (const [from, to] of [
  ["/free-tile-guide", "/free-guide"],
  ["/courses/dl/anything", "/downloads"],
  ["/courses/mahjong-101.html", "/#guides"],
]) {
  await check(`redirect ${from}`, async () => {
    const res = await get(from);
    expect([301, 302].includes(res.status) && (res.headers.get("location") || "").endsWith(to), `status ${res.status} to ${res.headers.get("location")}`);
  });
}

// --- Social images and link preview ---
await check("og-card image", async () => {
  const res = await get("/social/og-card.png");
  expect(res.status === 200 && res.headers.get("content-type") === "image/png", `status ${res.status}`);
});

// --- APIs ---
await check("event beacon", async () => {
  const res = await get("/api/t", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "smoke", vid: "smoke-test", path: "/" }) });
  expect(res.status < 300, `status ${res.status}`);
});
await check("subscribe rejects a bad email", async () => {
  const res = await get("/api/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "not-an-email" }) });
  expect(res.status === 400, `status ${res.status}`);
});
const postJson = (path, data, headers = {}) => get(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data) });
// Same header as admin() in lib.mjs: checkout calls that carry it skip the public per-address limit.
if (!devVars().ADMIN_TOKEN) throw new Error("ADMIN_TOKEN is missing from .dev.vars");
const asAdmin = { authorization: `Bearer ${devVars().ADMIN_TOKEN}` };
await check("checkout rejects an inherited offer key", async () => {
  const res = await postJson("/api/create-checkout-session", { offer: "constructor" }, asAdmin);
  expect(res.status === 400, `status ${res.status}`);
});
await check("complete-set needs a real purchase", async () => {
  const res = await postJson("/api/create-checkout-session", { offer: "complete-set", session_id: "cs_test_nonexistent" }, asAdmin);
  expect(res.status !== 200, `status ${res.status}`);
});
await check("checkout limit still counts the public", async () => {
  // Rows from the last hour only: allow() prunes rows older than a day, which could hide the new one.
  const sql = "SELECT COUNT(*) AS n FROM rate WHERE k LIKE 'checkout:%' AND ts > CAST(strftime('%s','now') AS INTEGER) - 3600";
  const before = (await admin(base, "query", { method: "POST", body: { sql } }))[0].n;
  const res = await postJson("/api/create-checkout-session", { offer: "constructor" }, { authorization: "Bearer not-the-admin-token" });
  expect(res.status === 400, `status ${res.status}`);
  const after = (await admin(base, "query", { method: "POST", body: { sql } }))[0].n;
  expect(after > before, `a call with a wrong admin token was not counted (${before} then ${after})`);
  return `${before} then ${after}`;
});
await check("unsubscribe GET with a bad token", async () => {
  const res = await get("/unsubscribe?t=doesnotexist");
  expect(res.status === 200 && /not valid/.test(await res.text()), `status ${res.status}`);
});
await check("admin is locked", async () => expect((await get("/api/admin/stats")).status === 401, "admin stats open without a token"));
await check("admin stats", async () => {
  const s = await admin(base, "stats?days=7");
  expect(s.subscribers && Array.isArray(s.totals), "unexpected shape");
  return `drip ${s.config.drip ? "on" : "off"}, posting ${s.config.posting ? "on" : "off"}, pixel ${s.config.pixel ? "on" : "off"}, subscribers ${s.subscribers.total || 0}`;
});
if (withCheckout) {
  for (const offer of Object.keys(OFFERS)) {
    await check(`checkout ${offer}`, async () => {
      const res = await postJson("/api/create-checkout-session", { offer }, asAdmin);
      const d = await res.json();
      expect(res.status === 200 && /^https:\/\/checkout\.stripe\.com\//.test(d.url || ""), `status ${res.status} ${JSON.stringify(d).slice(0, 160)}`);
    });
  }
  await check("stripe webhook points here", async () => {
    const hooks = await admin(base, "stripe");
    const mine = hooks.filter((h) => h.url.startsWith("https://winningatmahjong.shop/") && h.status === "enabled" && (h.events.includes("checkout.session.completed") || h.events.includes("*")));
    expect(mine.length >= 1, `no enabled endpoint for checkout.session.completed: ${JSON.stringify(hooks.map((h) => [h.url, h.status]))}`);
    return mine.map((h) => h.url).join(", ");
  });
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.note ? `  (${r.note})` : ""}`);
console.log(`\n${base}: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
