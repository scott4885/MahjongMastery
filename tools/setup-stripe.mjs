// setup-stripe.mjs: one-time Stripe wiring for this site. Safe to re-run.
//   1. Makes sure a webhook endpoint exists for https://winningatmahjong.shop/webhook and stores its
//      signing secret as the Worker secret STRIPE_WEBHOOK_SECRET (the secret is never printed).
//   2. Creates the add-on price if src/catalog.js has none, and prints the id to paste into BUMP.price.
// Usage: node tools/setup-stripe.mjs [admin-base-url]   (default: the production site)
import { spawnSync } from "node:child_process";
import { ROOT, PROD, baseUrl, admin, cloudflareEnv } from "./lib.mjs";
import { BUMP, PRODUCTS } from "../src/catalog.js";

const base = baseUrl();
const hooks = await admin(base, "stripe");
const mine = hooks.find((h) => h.url === `${PROD}/webhook` && h.status === "enabled");
if (mine) {
  console.log(`webhook endpoint already exists: ${mine.id}`);
} else {
  const hook = await admin(base, "stripe/webhook", { method: "POST" });
  const r = spawnSync("npx", ["wrangler", "secret", "put", "STRIPE_WEBHOOK_SECRET"], {
    cwd: ROOT, env: { ...process.env, ...cloudflareEnv() }, input: hook.secret, encoding: "utf8", shell: process.platform === "win32",
  });
  if (r.status !== 0) throw new Error(`endpoint ${hook.id} created but the secret was not stored: ${(r.stderr || "").slice(0, 300)}`);
  console.log(`webhook endpoint created: ${hook.id} -> ${hook.url}; signing secret stored on the Worker`);
}
const others = hooks.filter((h) => h.url !== `${PROD}/webhook`);
if (others.length) console.log(`other endpoints on this Stripe account:\n${others.map((h) => `  ${h.id}  ${h.status}  ${h.url}`).join("\n")}`);

if (BUMP.price) {
  console.log(`add-on price already set: ${BUMP.price}`);
} else {
  const price = await admin(base, "stripe/price", { method: "POST", body: { product: BUMP.product, amount: BUMP.amount, nickname: `${PRODUCTS[BUMP.product].name} add-on` } });
  console.log(`add-on price created: ${price.id} ($${price.unit_amount / 100}). Put it in BUMP.price in src/catalog.js and deploy.`);
}
