// deploy.mjs: pre-flight checks -> wrangler deploy -> smoke test against the live site.
// Usage: node tools/deploy.mjs            production (winningatmahjong.shop)
//        node tools/deploy.mjs --staging  the staging Worker
//        add --smoke-url <url> to run the smoke test against another address of the same Worker
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, statSync, readFileSync, writeFileSync, copyFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { ROOT, PROD, cloudflareEnv } from "./lib.mjs";
import { ALL_FILES, PRODUCTS, BUMP, FREE_GUIDES } from "../src/catalog.js";

const staging = process.argv.includes("--staging");
const STAGING_URL = "https://winningatmahjong-staging.scott4885.workers.dev";
const fail = (msg) => {
  console.error(`DEPLOY STOPPED: ${msg}`);
  process.exit(1);
};

// 1. Every file the catalog sells or gives away exists and is not a stub.
for (const f of ALL_FILES) {
  const p = join(ROOT, "site", "_protected", f);
  if (!existsSync(p)) fail(`catalog file missing: site/_protected/${f}`);
  if (statSync(p).size < 5000) fail(`catalog file looks empty: ${f}`);
}
// 2. Paid content is not in git (the repo is public): no protected files, no PDFs, no paid guide sources.
const tracked = execFileSync("git", ["ls-files", "site", "products/src"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
const FREE_SOURCES = new Set([...Object.values(FREE_GUIDES).map((g) => g.file.replace(/\.pdf$/, ".md")), "charleston-pass-or-keep.md"]);
const leaked = tracked.filter((f) => f.startsWith("site/_protected/") || /\.pdf$/i.test(f) || (f.startsWith("products/src/") && !FREE_SOURCES.has(f.slice("products/src/".length))));
if (leaked.length) fail(`paid content tracked in git: ${leaked.join(", ")}`);
// 3. Prices are whole dollars and the add-on is cheaper than buying it alone.
for (const [k, p] of Object.entries(PRODUCTS)) if (!(p.amount > 0) || !p.price) fail(`product ${k} has no price`);
if (BUMP.price && BUMP.amount >= PRODUCTS[BUMP.product].amount) fail("add-on price is not below the list price");
// 4. Worker parses (node --check only understands .mjs for ES modules).
for (const f of ["worker.js", "catalog.js", "emails.js"]) {
  const tmp = join(ROOT, ".wrangler", `check-${f.replace(".js", ".mjs")}`);
  copyFileSync(join(ROOT, "src", f), tmp);
  const r = spawnSync(process.execPath, ["--check", tmp], { encoding: "utf8" });
  unlinkSync(tmp);
  if (r.status !== 0) fail(`syntax error in src/${f}\n${r.stderr}`);
}
// 5. No page still carries the claims we removed.
const banned = /only \d+ (spots|copies) left|win your next 3 games|\d{1,3},\d{3}\+? (players|students)|as seen on/i;
for (const f of tracked.filter((x) => /\.html$/.test(x) && !x.includes("_protected"))) {
  const m = readFileSync(join(ROOT, f), "utf8").match(banned);
  if (m) fail(`${f} contains a claim we do not make: "${m[0]}"`);
}
console.log("pre-flight ok");

const env = { ...process.env, ...cloudflareEnv() };
// Staging runs the same code under another name with no cron: the account allows 5 cron triggers in total
// and production needs one of them.
const STAGING_CONFIG = join(ROOT, "wrangler.staging.jsonc");
if (staging) {
  const cfg = JSON.parse(readFileSync(join(ROOT, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  writeFileSync(STAGING_CONFIG, JSON.stringify({ ...cfg, name: "winningatmahjong-staging", triggers: { crons: [] } }, null, 2));
}
const args = ["wrangler", "deploy", ...(staging ? ["--config", "wrangler.staging.jsonc"] : [])];
const d = spawnSync("npx", args, { cwd: ROOT, env, stdio: "inherit", shell: process.platform === "win32" });
if (staging) unlinkSync(STAGING_CONFIG);
if (d.status !== 0) fail("wrangler deploy failed");

// --smoke-url <url> checks a different address for the same Worker (its workers.dev name, for example).
const override = process.argv.includes("--smoke-url") ? process.argv[process.argv.indexOf("--smoke-url") + 1] : null;
const url = override || (staging ? STAGING_URL : PROD);
const s = spawnSync(process.execPath, [join(ROOT, "tools", "smoke.mjs"), url, ...(staging ? [] : ["--checkout"])], { cwd: ROOT, stdio: "inherit" });
if (s.status !== 0) fail(`deployed, but the smoke test failed on ${url}`);
console.log(`live and verified: ${url}`);
