// build-social.mjs: social/posts.json -> site/social/<slug>.png (1080x1350, good for Facebook and Instagram feeds)
// Usage: node tools/build-social.mjs [slug ...]      (no slugs = every post that has no image yet; --all = rebuild all)
//        node tools/build-social.mjs --ads [--all]   ads/creative.json -> site/social/ads/<slug>.png (1080x1080)
// Each page is printed to a one-page PDF by Chrome/Edge, then turned into a PNG by tools/pdf-to-png.py (PyMuPDF).

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, tileHtml, tileDefs } from "./build-products.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "site", "social");
const TMP = join(ROOT, ".wrangler", "tmp-social");

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const rack = (groups) =>
  `<div class="rack">${groups.map((g) => `<span class="grp">${g.split(/\s+/).filter(Boolean).map(tileHtml).join("")}</span>`).join("")}</div>`;

const THEMES = {
  green: { bg: "#1b4332", ink: "#ffffff", soft: "#cfe3d6", accent: "#e9b949", panel: "rgba(255,255,255,0.08)" },
  cream: { bg: "#faf5e9", ink: "#1b4332", soft: "#55625b", accent: "#b7791f", panel: "#ffffff" },
  gold: { bg: "#b7791f", ink: "#ffffff", soft: "#fdf0d5", accent: "#1b4332", panel: "rgba(255,255,255,0.12)" },
};

function body(post) {
  const k = `<div class="kicker">${esc(post.kicker || "")}</div>`;
  switch (post.template) {
    case "tip":
      return `${k}<h1>${esc(post.headline)}</h1>${(post.lines || []).map((l) => `<p>${esc(l)}</p>`).join("")}${post.tiles ? rack(post.tiles) : ""}`;
    case "myth":
      return `${k}<div class="panel"><div class="tag bad">MYTH</div><p class="big">${esc(post.myth)}</p></div><div class="panel"><div class="tag good">FACT</div><p class="big">${esc(post.fact)}</p></div>`;
    case "quiz":
      return `${k}<h1>${esc(post.headline)}</h1>${post.tiles ? rack(post.tiles) : ""}${(post.lines || []).map((l) => `<p>${esc(l)}</p>`).join("")}<div class="ask">${esc(post.ask || "Comment your answer")}</div>`;
    case "steps":
      return `${k}<h1>${esc(post.headline)}</h1><ol>${post.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>${(post.lines || []).map((l) => `<p>${esc(l)}</p>`).join("")}`;
    default:
      throw new Error(`${post.slug}: unknown template ${post.template}`);
  }
}

function html(post, w, h) {
  const t = THEMES[post.theme || "green"];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: ${w}px ${h}px; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { width: ${w}px; height: ${h}px; background: ${t.bg}; color: ${t.ink}; font-family: "Segoe UI", Helvetica, Arial, sans-serif; overflow: hidden; }
.frame { position: absolute; inset: 0; padding: 84px 80px 150px; display: flex; flex-direction: column; justify-content: center; gap: 34px; }
.kicker { font-size: 30px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: ${t.accent}; }
h1 { font-family: Georgia, serif; font-size: ${post.headline && post.headline.length > 70 ? 66 : 80}px; line-height: 1.12; }
p { font-size: 44px; line-height: 1.35; color: ${t.soft}; }
p.big { font-family: Georgia, serif; font-size: 52px; line-height: 1.25; color: ${t.ink}; }
ol { list-style: none; counter-reset: n; display: grid; gap: 24px; }
ol li { counter-increment: n; font-size: 48px; line-height: 1.25; display: grid; grid-template-columns: 84px 1fr; align-items: center; }
ol li::before { content: counter(n); width: 64px; height: 64px; border-radius: 50%; background: ${t.accent}; color: ${t.bg}; display: grid; place-items: center; font-weight: 700; font-size: 36px; }
.panel { background: ${t.panel}; border-radius: 28px; padding: 40px 44px; }
.tag { display: inline-block; font-size: 28px; font-weight: 800; letter-spacing: 0.18em; padding: 6px 22px; border-radius: 999px; margin-bottom: 20px; color: #fff; }
.tag.bad { background: #b3261e; } .tag.good { background: #2d6a4f; border: 2px solid #fff; }
.ask { align-self: flex-start; background: ${t.accent}; color: ${t.bg}; font-weight: 800; font-size: 38px; padding: 16px 34px; border-radius: 999px; }
.rack { display: flex; flex-wrap: wrap; gap: 22px 26px; padding: 30px; background: #efe6d2; border-radius: 26px; justify-content: center; }
.grp { display: inline-flex; gap: 6px; }
.t { display: block; width: 99px; height: 132px; }
.foot { position: absolute; left: 80px; right: 80px; bottom: 60px; display: flex; justify-content: space-between; align-items: center; font-size: 30px; font-weight: 700; color: ${t.soft}; border-top: 2px solid ${t.panel === "#ffffff" ? "#e2dccf" : "rgba(255,255,255,0.25)"}; padding-top: 26px; }
.foot span:last-child { color: ${t.accent}; }
</style></head><body>${tileDefs()}<div class="frame">${body(post)}</div><div class="foot"><span>Mahjong Mastery</span><span>winningatmahjong.shop</span></div></body></html>`;
}

export function renderPost(browser, post, { w = 1080, h = 1350, outDir = OUT } = {}) {
  mkdirSync(TMP, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const htmlFile = join(TMP, `${post.slug}.html`);
  const pdfFile = join(TMP, `${post.slug}.pdf`);
  const pngFile = join(outDir, `${post.slug}.png`);
  writeFileSync(htmlFile, html(post, w, h));
  execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer", `--user-data-dir=${join(TMP, "profile")}`, `--print-to-pdf=${pdfFile}`, pathToFileURL(htmlFile).href], { stdio: "pipe", timeout: 120000 });
  execFileSync("python", [join(ROOT, "tools", "pdf-to-png.py"), pdfFile, pngFile, String(w)], { stdio: "pipe", timeout: 120000 });
  return pngFile;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const all = args.includes("--all");
  const ads = args.includes("--ads");
  const wanted = args.filter((a) => !a.startsWith("--"));
  // --ads renders ads/creative.json as square images; the on-image headline lives in image_headline there.
  const file = ads ? join(ROOT, "ads", "creative.json") : join(ROOT, "social", "posts.json");
  const outDir = ads ? join(OUT, "ads") : OUT;
  const size = ads ? { w: 1080, h: 1080 } : { w: 1080, h: 1350 };
  const posts = JSON.parse(readFileSync(file, "utf8")).map((p) => (ads ? { ...p, headline: p.image_headline } : p));
  const slugs = new Set();
  for (const p of posts) {
    if (slugs.has(p.slug)) throw new Error(`duplicate slug ${p.slug}`);
    slugs.add(p.slug);
  }
  const browser = findBrowser();
  let n = 0;
  for (const post of posts) {
    if (wanted.length ? !wanted.includes(post.slug) : !all && existsSync(join(outDir, `${post.slug}.png`))) continue;
    renderPost(browser, post, { ...size, outDir });
    n++;
    console.log(`rendered ${post.slug}`);
  }
  // Link-preview card for the site itself
  if (!ads && (all || !existsSync(join(OUT, "og-card.png")))) {
    renderPost(browser, { slug: "og-card", template: "tip", theme: "green", kicker: "American Mahjong, explained plainly", headline: "Sit down at the table knowing what to do next.", tiles: ["2B 2B", "4C 4C 4C", "J", "6D 6D"] }, { w: 1200, h: 630 });
    console.log("rendered og-card");
  }
  console.log(`${n} image(s) rendered, ${posts.length} in ${ads ? "ads/creative.json" : "social/posts.json"}`);
}
