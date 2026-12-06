// tile-sheet.mjs: contact sheet of a tile SVG folder -> one PNG, to judge a tile set at a glance.
// Usage: node tools/tile-sheet.mjs <tilesDir> <outPng>
// Sections: (1) every tile at 150x200 with its file name, (2) the same tiles at phone size 44x59,
// (3) a sample rack of up to 14 tiles at 58x78 on a cream band. Rendered like build-social.mjs:
// HTML -> one-page PDF in headless Chrome/Edge -> PNG via tools/pdf-to-png.py (PyMuPDF).
// Each SVG is an <img> with a data: URI so ids inside different files can never collide.

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser } from "./build-products.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const [dirArg, outArg] = process.argv.slice(2);
if (!dirArg || !outArg) {
  console.error("Usage: node tools/tile-sheet.mjs <tilesDir> <outPng>");
  process.exit(1);
}
const tilesDir = resolve(dirArg);
const outPng = resolve(outArg);
const names = readdirSync(tilesDir).filter((f) => f.toLowerCase().endsWith(".svg")).sort();
if (!names.length) throw new Error(`No .svg files in ${tilesDir}`);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const tiles = names.map((f) => ({
  name: f.replace(/\.svg$/i, ""),
  src: `data:image/svg+xml;base64,${readFileSync(join(tilesDir, f)).toString("base64")}`,
}));

// Sample rack: a mixed hand when those names exist, topped up with the rest in name order.
const HAND = ["bam-1", "bam-2", "bam-3", "crak-4", "crak-5", "crak-6", "dot-7", "dot-8", "dot-9", "dragon-red", "wind-north", "flower-1", "joker", "dragon-white"];
const byName = new Map(tiles.map((t) => [t.name, t]));
const rack = HAND.filter((n) => byName.has(n)).map((n) => byName.get(n));
for (const t of tiles) if (rack.length < 14 && !rack.includes(t)) rack.push(t);

// Fixed layout so the page height is known before printing (one page, no clipping).
const W = 1240, PAD = 40, HEAD = 40, SECT_GAP = 30;
const COLS = 7, CELL_W = 150, CELL_H = 200, LABEL = 24, ROW_GAP = 16;
const PH_W = 44, PH_H = 59, PH_GAP = 6, PH_ROW_GAP = 8, PH_PER_ROW = Math.ceil(tiles.length / Math.ceil(tiles.length / 22));
const RK_W = 58, RK_H = 78, RK_GAP = 4, RK_PAD = 24;
const gridRows = Math.ceil(tiles.length / COLS);
const phRows = Math.ceil(tiles.length / PH_PER_ROW);
const gridH = gridRows * (CELL_H + LABEL) + (gridRows - 1) * ROW_GAP;
const phH = phRows * PH_H + (phRows - 1) * PH_ROW_GAP;
const rkH = RK_H + 2 * RK_PAD;
const H = 2 * PAD + 4 * HEAD + gridH + phH + rkH + 3 * SECT_GAP;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: ${W}px ${H}px; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { width: ${W}px; height: ${H}px; background: #ffffff; color: #1b4332; font-family: "Segoe UI", Helvetica, Arial, sans-serif; padding: ${PAD}px; overflow: hidden; }
h1, h2 { height: ${HEAD}px; line-height: ${HEAD}px; white-space: nowrap; overflow: hidden; }
h1 { font-size: 22px; } h2 { font-size: 17px; color: #55625b; }
section { margin-bottom: ${SECT_GAP}px; }
.grid { display: grid; grid-template-columns: repeat(${COLS}, ${CELL_W}px); justify-content: space-between; row-gap: ${ROW_GAP}px; }
.cell img { display: block; width: ${CELL_W}px; height: ${CELL_H}px; }
.cell div { height: ${LABEL}px; line-height: ${LABEL}px; font-size: 13px; text-align: center; color: #333; }
.phone { display: grid; grid-template-columns: repeat(${PH_PER_ROW}, ${PH_W}px); gap: ${PH_ROW_GAP}px ${PH_GAP}px; }
.phone img { display: block; width: ${PH_W}px; height: ${PH_H}px; }
.rack { height: ${rkH}px; padding: ${RK_PAD}px; background: #f7f4ec; border-radius: 14px; display: flex; gap: ${RK_GAP}px; justify-content: center; }
.rack img { display: block; width: ${RK_W}px; height: ${RK_H}px; }
</style></head><body>
<h1>${esc(basename(tilesDir))}: ${tiles.length} tiles</h1>
<section><h2>Full size, 150 x 200</h2><div class="grid">${tiles.map((t) => `<div class="cell"><img src="${t.src}"><div>${esc(t.name)}</div></div>`).join("")}</div></section>
<section><h2>Phone size, 44 x 59</h2><div class="phone">${tiles.map((t) => `<img src="${t.src}">`).join("")}</div></section>
<h2>Sample rack, 58 x 78</h2><div class="rack">${rack.map((t) => `<img src="${t.src}">`).join("")}</div>
</body></html>`;

// Temp files are named after the output path, so parallel runs to different outputs never clash.
mkdirSync(dirname(outPng), { recursive: true });
const stem = outPng.replace(/\.png$/i, "");
const tmpHtml = `${stem}.sheet-tmp.html`;
const tmpPdf = `${stem}.sheet-tmp.pdf`;
const tmpProfile = `${stem}.sheet-tmp-profile`;
try {
  writeFileSync(tmpHtml, html);
  execFileSync(findBrowser(), [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer",
    `--user-data-dir=${tmpProfile}`, `--print-to-pdf=${tmpPdf}`, pathToFileURL(tmpHtml).href,
  ], { stdio: "pipe", timeout: 120000 });
  if (!existsSync(tmpPdf)) throw new Error(`PDF not produced: ${tmpPdf}`);
  execFileSync("python", [join(ROOT, "tools", "pdf-to-png.py"), tmpPdf, outPng, String(W)], { stdio: "pipe", timeout: 120000 });
  console.log(`${outPng} (${tiles.length} tiles, ${W}x${H} px)`);
} finally {
  for (const p of [tmpHtml, tmpPdf, tmpProfile]) rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
