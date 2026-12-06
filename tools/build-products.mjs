// build-products.mjs: products/src/*.md -> site/_protected/<name>.pdf (+ <name>.html for guides)
// Usage: node tools/build-products.mjs [name ...]     (no names = build everything)
// Needs a Chromium browser (Chrome or Edge) for the PDF step. Format: products/FORMAT.md

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { marked } from "marked";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "products", "src");
const OUT = join(ROOT, "site", "_protected");
const TMP = join(ROOT, ".wrangler", "tmp-products");
const CONTENTS = join(ROOT, "src", "contents.json");

export function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    `${process.env.LOCALAPPDATA || ""}/Google/Chrome/Application/chrome.exe`,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("No Chrome or Edge found. Set CHROME_PATH.");
  return found;
}

// ---------- tiles ----------

// Tile faces are the original Mahjong Mastery set in art/tiles/ (built by tools/gen-tiles.mjs, see art/tiles/README.md).
// Each page carries the set once as SVG symbols (tileDefs) and every tile is a <use> of one.
const TILE_DIR = join(ROOT, "art", "tiles");
const SUITS = { B: ["bam", "Bam"], C: ["crak", "Crak"], D: ["dot", "Dot"] };
const HONORS = {
  N: ["wind-north", "North wind"], E: ["wind-east", "East wind"], W: ["wind-west", "West wind"], S: ["wind-south", "South wind"],
  RD: ["dragon-red", "Red dragon"], GD: ["dragon-green", "Green dragon"], SOAP: ["dragon-white", "White dragon (soap)"],
  F: ["flower-1", "Flower"], J: ["joker", "Joker"], "?": ["back", "Face-down tile"],
};

function tileArt(code) {
  const m = /^([1-9])([BCD])$/.exec(code);
  if (m) return [`${SUITS[m[2]][0]}-${m[1]}`, `${m[1]} ${SUITS[m[2]][1]}`];
  if (!HONORS[code]) throw new Error(`Unknown tile shortcode [[${code}]]`);
  return HONORS[code];
}

export function tileHtml(code) {
  const [art, label] = tileArt(code);
  return `<svg class="t" viewBox="0 0 60 80" role="img" aria-label="${label}"><title>${label}</title><use href="#jb-${art}"/></svg>`;
}

let defsCache;
export function tileDefs() {
  if (!defsCache) {
    const symbols = readdirSync(TILE_DIR)
      .filter((f) => f.endsWith(".svg"))
      .map((f) => {
        const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(readFileSync(join(TILE_DIR, f), "utf8"));
        if (!inner) throw new Error(`tile ${f} is not a plain SVG`);
        return `<symbol id="jb-${f.slice(0, -4)}" viewBox="0 0 60 80">${inner[1]}</symbol>`;
      });
    defsCache = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${symbols.join("")}</defs></svg>`;
  }
  return defsCache;
}

// ---------- markdown -> html ----------

function parse(file) {
  const raw = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(raw);
  if (!fm) throw new Error(`${file}: missing front matter`);
  const meta = {};
  for (const line of fm[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).replace(/#.*$/, "").trim().replace(/^["']|["']$/g, "");
  }
  if (!meta.title) throw new Error(`${file}: front matter needs a title`);
  return { meta, body: raw.slice(fm[0].length) };
}

const RACK_WIDTH = 480; // pt available inside the page margins (Letter 8.5in minus 2 x 0.85in = 489.6pt), with a little slack
const LABELS = { "rule": "rule", "tip": "tip", "common mistake": "mistake", "try it": "try", "house rules vary": "house" };

function render(body) {
  let md = body
    // a line that is only tiles (and | separators) is a rack
    .replace(/^(?:\s*(?:\[\[[^\]]+\]\]|\|)\s*)+$/gm, (line) => {
      const groups = line.trim().split("|").map((g) => g.trim()).filter(Boolean);
      const html = groups
        .map((g) => `<span class="grp">${[...g.matchAll(/\[\[([^\]]+)\]\]/g)].map((x) => tileHtml(x[1])).join("")}</span>`)
        .join("");
      // Shrink the tiles of a wide rack so it stays on one line of the printed page.
      const n = (line.match(/\[\[/g) || []).length, g = groups.length;
      const fixed = 2.5 * (n - g) + 9 * (g - 1) + 22;
      const tw = Math.min(28, (RACK_WIDTH - fixed) / n - 1);
      return `\n<div class="rack"${tw < 28 ? ` style="--tw:${tw.toFixed(1)}pt"` : ""}>${html}</div>\n`;
    })
    .replace(/\[\[([^\]]+)\]\]/g, (_, c) => tileHtml(c))
    .replace(/<!--\s*pagebreak\s*-->/g, '\n<div class="pagebreak"></div>\n')
    .replace(/_{4,}/g, '<span class="blank"></span>')
    .replace(/^(\s*[-*] )\[ \] /gm, '$1<span class="box"></span> ');
  let html = marked.parse(md, { gfm: true });
  html = html.replace(/<blockquote>\s*<p><strong>([^<:]+):<\/strong>/g, (m, label) => {
    const cls = LABELS[label.trim().toLowerCase()];
    return cls ? `<blockquote class="callout ${cls}"><p><strong>${label}:</strong>` : m;
  });
  // <!-- snug --> anywhere in a chapter tightens that chapter's spacing, to pull a few stray lines back off a near-empty last page.
  html = html
    .split(/(?=<h2[ >])/)
    .map((ch) => (/<!--\s*snug\s*-->/.test(ch) ? `<section class="snug">${ch.replace(/<!--\s*snug\s*-->\n?/g, "")}</section>` : ch))
    .join("");
  return html;
}

const CSS = `
:root { --green:#1b4332; --green2:#2d6a4f; --ink:#1f2a25; --muted:#55625b; --line:#d9d2c3; --tint:#f4f0e6; --red:#b3261e; --dot:#1d4e89; --gold:#b7791f; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: Georgia, "Times New Roman", serif; font-size: 12.5pt; line-height: 1.55; color: var(--ink); margin: 0; }
h1, h2, h3, th, .t, .cover .kicker, .toc, .callout strong:first-child { font-family: "Segoe UI", Helvetica, Arial, sans-serif; }
h2 { color: var(--green); font-size: 21pt; line-height: 1.2; margin: 0 0 14pt; padding-bottom: 6pt; border-bottom: 2pt solid var(--green); break-before: page; break-after: avoid; }
h3 { color: var(--green2); font-size: 14.5pt; margin: 18pt 0 6pt; break-after: avoid; }
p { margin: 0 0 9pt; orphans: 3; widows: 3; }
a { color: inherit; text-decoration: none; }
.snug { line-height: 1.45; }
.snug p { margin-bottom: 6pt; }
.snug li { margin-bottom: 2pt; }
.snug h3 { margin-top: 12pt; }
.snug th, .snug td { padding: 3.5pt 6pt; }
.snug .rack { margin: 5pt 0 8pt; padding: 6pt 8pt; }
.snug blockquote { margin: 7pt 0; padding: 6pt 11pt; }
ul, ol { margin: 0 0 10pt 20pt; padding: 0; }
li { margin: 0 0 4pt; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 12pt; font-size: 11.5pt; break-inside: avoid; }
th, td { border: 1pt solid var(--line); padding: 5pt 7pt; text-align: left; vertical-align: top; }
th { background: var(--tint); color: var(--green); }
.rack { display: flex; flex-wrap: wrap; gap: 9pt; margin: 8pt 0 12pt; padding: 8pt 9pt; background: var(--tint); border: 1pt solid var(--line); border-radius: 6pt; break-inside: avoid; }
p:has(+ .rack) { break-after: avoid; }
.grp { display: inline-flex; gap: 2.5pt; }
.t { display: inline-block; width: 21pt; height: 28pt; vertical-align: middle; margin: 0 0.5pt; }
.rack .t { width: var(--tw, 28pt); height: calc(var(--tw, 28pt) * 4 / 3); }
blockquote { margin: 10pt 0; padding: 8pt 12pt; border-left: 4pt solid var(--line); background: #faf8f3; break-inside: avoid; }
blockquote p:last-child { margin-bottom: 0; }
.callout.rule { border-color: var(--green); background: #e9f2ec; }
.callout.tip { border-color: var(--gold); background: #fbf3e2; }
.callout.mistake { border-color: var(--red); background: #fbeceb; }
.callout.try { border-color: var(--dot); background: #e9f0f8; }
.callout.house { border-color: #777; background: #f1f1ee; }
.blank { display: inline-block; min-width: 150pt; border-bottom: 1pt solid #555; height: 14pt; vertical-align: bottom; }
.box { display: inline-block; width: 10pt; height: 10pt; border: 1.2pt solid #333; border-radius: 1.5pt; margin-right: 4pt; vertical-align: -1pt; }
li:has(> .box) { list-style: none; margin-left: -14pt; }
.pagebreak { break-after: page; }
.cover { height: 9in; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; break-after: page; }
.cover .kicker { letter-spacing: 0.35em; font-size: 10pt; color: var(--gold); text-transform: uppercase; }
.cover h1 { font-size: 40pt; color: var(--green); margin: 18pt 0 8pt; line-height: 1.1; }
.cover .sub { font-size: 16pt; color: var(--muted); font-style: italic; }
.cover .tiles { margin-top: 30pt; }
.cover .t { width: 39pt; height: 52pt; }
.cover .fine { margin-top: 60pt; font-size: 9pt; color: var(--muted); max-width: 4.6in; font-family: "Segoe UI", Helvetica, Arial, sans-serif; }
.toc { break-after: page; }
.toc h2 { break-before: auto; }
.toc ol { list-style: none; margin: 0; }
.toc li { margin: 0; padding: 3pt 0; border-bottom: 0.6pt dotted var(--line); font-size: 12pt; }
.sheet-head { border-bottom: 2pt solid var(--green); margin-bottom: 10pt; padding-bottom: 5pt; }
.sheet-head h1 { font-size: 22pt; color: var(--green); margin: 0; }
.sheet-head p { margin: 2pt 0 0; color: var(--muted); font-style: italic; }
.worksheet { font-size: 11pt; line-height: 1.4; }
.worksheet h2 { break-before: auto; font-size: 15pt; border-bottom-width: 1pt; margin: 12pt 0 8pt; }
.worksheet table { font-size: 11pt; margin: 4pt 0 8pt; }
.worksheet th, .worksheet td { padding: 3.5pt 6pt; }
.worksheet h2:first-of-type { margin-top: 0; }
.legal { margin-top: 18pt; font-size: 8.5pt; color: var(--muted); font-family: "Segoe UI", Helvetica, Arial, sans-serif; border-top: 0.6pt solid var(--line); padding-top: 6pt; }
@page { size: Letter; margin: 0.8in 0.85in 0.9in; @bottom-center { content: counter(page); font-family: "Segoe UI", Helvetica, Arial, sans-serif; font-size: 9pt; color: #777; } @bottom-left { content: "Mahjong Mastery"; font-family: "Segoe UI", Helvetica, Arial, sans-serif; font-size: 8pt; color: #999; } }
@page :first { @bottom-center { content: ""; } @bottom-left { content: ""; } }
@media screen {
  body { background: #faf8f3; font-size: 19px; }
  .doc { max-width: 760px; margin: 0 auto; padding: 24px 18px 80px; }
  .cover { height: auto; padding: 48px 0 32px; }
  .cover h1 { font-size: 2.4rem; } .cover .fine { margin-top: 24px; }
  h2 { font-size: 1.6rem; margin-top: 56px; } h3 { font-size: 1.2rem; }
  table { font-size: 0.95rem; display: block; overflow-x: auto; }
  .t, .rack .t { width: 36px; height: 48px; }
  .rack { gap: 12px; }
}
`;

const LEGAL = "Mahjong Mastery is an independent publisher, not affiliated with or endorsed by the National Mah Jongg League. The League's card is sold separately and is not reproduced here. Example hands are made up for teaching. For personal use only. winningatmahjong.shop";

function page({ meta, body }, forScreen) {
  const html = render(body);
  const worksheet = meta.kind === "worksheet";
  let front = "";
  if (worksheet) {
    front = `<div class="sheet-head"><h1>${meta.title}</h1><p>${meta.subtitle || ""}</p></div>`;
  } else {
    const chapters = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    front =
      `<div class="cover"><div class="kicker">Mahjong Mastery</div><h1>${meta.title}</h1><div class="sub">${meta.subtitle || ""}</div>` +
      `<div class="tiles">${["2B", "4C", "6D", "J", "F"].map(tileHtml).join(" ")}</div><div class="fine">${LEGAL}</div></div>` +
      `<div class="toc"><h2>Contents</h2><ol>${chapters.map((c) => `<li>${c}</li>`).join("")}</ol></div>`;
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="robots" content="noindex, nofollow"><title>${meta.title} | Mahjong Mastery</title><style>${CSS}</style></head>` +
    `<body class="${worksheet ? "worksheet" : "guide"}">${tileDefs()}<div class="doc">${front}${html}${worksheet ? `<p class="legal">${LEGAL}</p>` : ""}</div></body></html>`;
}

function toPdf(browser, htmlFile, pdfFile) {
  execFileSync(browser, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer",
    `--user-data-dir=${join(TMP, "profile")}`,
    `--print-to-pdf=${pdfFile}`, pathToFileURL(htmlFile).href,
  ], { stdio: "pipe", timeout: 120000 });
  if (!existsSync(pdfFile) || statSync(pdfFile).size < 5000) throw new Error(`PDF not produced: ${pdfFile}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(TMP, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const browser = findBrowser();
  const wanted = process.argv.slice(2);
  const files = readdirSync(SRC).filter((f) => f.endsWith(".md") && (!wanted.length || wanted.includes(f.replace(/\.md$/, ""))));
  if (!files.length) throw new Error("Nothing to build");
  const contents = existsSync(CONTENTS) ? JSON.parse(readFileSync(CONTENTS, "utf8")) : {};
  for (const f of files) {
    const name = f.replace(/\.md$/, "");
    const doc = parse(join(SRC, f));
    const html = page(doc);
    const tmpHtml = join(TMP, `${name}.html`);
    writeFileSync(tmpHtml, html);
    toPdf(browser, tmpHtml, join(OUT, `${name}.pdf`));
    if (doc.meta.kind !== "worksheet") writeFileSync(join(OUT, `${name}.html`), html);
    const words = doc.body.replace(/<!--[\s\S]*?-->/g, "").split(/\s+/).length;
    const pages = (readFileSync(join(OUT, `${name}.pdf`), "latin1").match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
    const chapters = [...doc.body.matchAll(/^## (.+)$/gm)].map((m) => m[1].replace(/^Chapter \d+:\s*/, "").trim());
    contents[name] = { title: doc.meta.title, subtitle: doc.meta.subtitle || "", kind: doc.meta.kind || "guide", pages, words, chapters };
    console.log(`${name}: ${words} words, ${pages} pages, ${chapters.length} chapters, pdf ${(statSync(join(OUT, `${name}.pdf`)).size / 1024).toFixed(0)} KB`);
  }
  // The site reads chapter lists and page counts from here, so the pages never claim more than the files hold.
  writeFileSync(CONTENTS, JSON.stringify(Object.fromEntries(Object.entries(contents).sort()), null, 2) + "\n");
}
