// Generator for the Mahjong Mastery "heirloom" tile set. Writes 44 SVGs to art/tiles/.
// Usage: npm run build:tiles   (node tools/gen-tiles.mjs). Reads glyph paths from vendor/joker-bloom/clear.
import fs from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..").replace(/\\/g, "/");
const OUT = ROOT + "/art/tiles";
const VEND = ROOT + "/vendor/joker-bloom/clear";
fs.mkdirSync(OUT, { recursive: true });

const C = {
  edge: "#d6cdb9", rim: "#e4dccb", green: "#1b4332", emerald: "#2d6a4f", leaf: "#5b8c5a", glaze: "#a7cdb0",
  red: "#b3261e", darkred: "#7f1d17", rose: "#c64a62", pink: "#e8a3ae", blush: "#f8dfe2", gold: "#b7791f",
  lgold: "#d9a441", blue: "#1d4e89", lblue: "#7397c8", cream: "#fbf3e2", ink: "#1f2a25",
};

// ---------- number + path helpers ----------
const f = (n) => {
  let s = (Math.round(n * 10) / 10).toFixed(1);
  if (s.endsWith(".0")) s = s.slice(0, -2);
  if (s === "-0") s = "0";
  return s.replace(/^(-?)0\./, "$1.");
};
function join(arr) {
  let out = "", prev = "";
  for (const s of arr) {
    if (out === "") out = s;
    else if (s[0] === "-" || (s[0] === "." && prev.includes("."))) out += s;
    else out += " " + s;
    prev = s;
  }
  return out;
}
function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return a / 2; }
function poly(pts, sign = 1) {
  let q = pts.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]);
  if (Math.sign(area(q)) !== sign) q = q.reverse();
  const r = [];
  for (const p of q) { const l = r[r.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) r.push(p); }
  const nums = [];
  for (let i = 1; i < r.length; i++) nums.push(f((r[i][0] - r[i - 1][0]) / 10), f((r[i][1] - r[i - 1][1]) / 10));
  return "M" + join([f(r[0][0] / 10), f(r[0][1] / 10)]) + "l" + join(nums) + "z";
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function rdp(pts, eps = 0.05) {
  if (pts.length < 3) return pts;
  let dm = 0, idx = 0; const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i], a, b); if (d > dm) { dm = d; idx = i; } }
  if (dm > eps) { const l = rdp(pts.slice(0, idx + 1), eps), r = rdp(pts.slice(idx), eps); return l.slice(0, -1).concat(r); }
  return [a, b];
}
const app = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const mat = (x, y, s = 1, rot = 0, sx = 1) => { const c = Math.cos(rot * Math.PI / 180) * s, si = Math.sin(rot * Math.PI / 180) * s; return [c * sx, si * sx, -si, c, x, y]; };

// absolute M/L/C/Q/Z path -> dense subpaths
function dense(d, m = [1, 0, 0, 1, 0, 0]) {
  const tk = d.match(/[MLCQZ]|-?(?:\d+\.?\d*|\.\d+)/g); const subs = []; let i = 0, cmd, cur, start, sp;
  const n = () => +tk[i++]; const P = () => app(m, [n(), n()]);
  while (i < tk.length) {
    if (/[MLCQZ]/.test(tk[i])) cmd = tk[i++];
    if (cmd === "M") { cur = P(); start = cur; sp = { pts: [cur], closed: false }; subs.push(sp); cmd = "L"; }
    else if (cmd === "L") { const p = P(); for (let k = 1; k <= 16; k++) sp.pts.push([cur[0] + (p[0] - cur[0]) * k / 16, cur[1] + (p[1] - cur[1]) * k / 16]); cur = p; }
    else if (cmd === "C") { const a = P(), b = P(), p = P(); for (let k = 1; k <= 48; k++) { const t = k / 48, u = 1 - t; sp.pts.push([u * u * u * cur[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * p[0], u * u * u * cur[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * p[1]]); } cur = p; }
    else if (cmd === "Q") { const a = P(), p = P(); for (let k = 1; k <= 32; k++) { const t = k / 32, u = 1 - t; sp.pts.push([u * u * cur[0] + 2 * u * t * a[0] + t * t * p[0], u * u * cur[1] + 2 * u * t * a[1] + t * t * p[1]]); } cur = p; }
    else if (cmd === "Z") { if (Math.hypot(cur[0] - start[0], cur[1] - start[1]) > 0.01) sp.pts.push(start); sp.closed = true; cur = start; }
  }
  return subs;
}
function resample(pts, closed, step = 0.35) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1]; const n = Math.max(4, Math.ceil(L / step)); const out = []; let j = 0;
  const last = closed ? n - 1 : n;
  for (let k = 0; k <= last; k++) { const s = L * k / n; while (j < cum.length - 2 && cum[j + 1] < s) j++; const seg = cum[j + 1] - cum[j] || 1, t = (s - cum[j]) / seg; out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]); }
  return { out, L };
}
// sample a centerline; returns [{p, t:[tx,ty], u, s}]
function samples(d, m) {
  return dense(d, m || [1, 0, 0, 1, 0, 0]).map(({ pts, closed }) => {
    const { out, L } = resample(pts, closed); const N = out.length;
    const S = out.map((p, k) => {
      const a = closed ? out[(k - 1 + N) % N] : out[Math.max(0, k - 1)], b = closed ? out[(k + 1) % N] : out[Math.min(N - 1, k + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return { p, t: [dx / l, dy / l], u: closed ? k / N : k / (N - 1), s: closed ? L * k / N : L * k / (N - 1) };
    });
    return { S, closed, L };
  });
}
// variable-width stroke -> filled path data
function brush(d, m, wf) {
  let out = "";
  for (const { S, closed } of samples(d, m)) {
    const Lp = [], Rp = [];
    for (const q of S) { const w = (typeof wf === "number" ? wf : wf(q.u, q.t[0], q.t[1], q)) / 2, nx = -q.t[1], ny = q.t[0]; Lp.push([q.p[0] + nx * w, q.p[1] + ny * w]); Rp.push([q.p[0] - nx * w, q.p[1] - ny * w]); }
    if (closed) {
      const a = rdp(Lp.concat([Lp[0]])).slice(0, -1), b = rdp(Rp.concat([Rp[0]])).slice(0, -1);
      const [o, i] = Math.abs(area(a)) > Math.abs(area(b)) ? [a, b] : [b, a];
      out += poly(o, 1) + poly(i, -1);
    } else out += poly(rdp(Lp).concat(rdp(Rp).reverse()), 1);
  }
  return out;
}
const key = (fr) => (u) => { for (let i = 1; i < fr.length; i++) if (u <= fr[i][0]) { const [u0, k0] = fr[i - 1], [u1, k1] = fr[i]; let t = (u - u0) / (u1 - u0 || 1); t = t * t * (3 - 2 * t); return k0 + (k1 - k0) * t; } return fr[fr.length - 1][1]; };
// transform an absolute M/L/C/Q/Z path by a matrix
function xf(d, m) {
  const tk = d.match(/[MLCQZ]|-?(?:\d+\.?\d*|\.\d+)/g); let o = "", nums = [];
  const flush = () => { if (nums.length) { o += join(nums); nums = []; } };
  for (let i = 0; i < tk.length; i++) {
    if (/[MLCQZ]/.test(tk[i])) { flush(); o += tk[i]; continue; }
    const p = app(m, [+tk[i], +tk[i + 1]]); i++; nums.push(f(p[0]), f(p[1]));
  }
  flush(); return o;
}
const circ = (x, y, r) => `M${join([f(x - r), f(y)])}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`;
const P = (fill, d, extra = "") => `<path fill="${fill}"${extra} d="${d}"/>`;
const S = (stroke, w, d, extra = "") => `<path fill="none" stroke="${stroke}" stroke-width="${f(w)}"${extra} d="${d}"/>`;
const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80" width="180" height="240"><rect x="1" y="1" width="58" height="78" rx="6" fill="#d6cdb9"/><rect x="2" y="1" width="56" height="74" rx="5" fill="#fff" stroke="#e4dccb"/>';
const files = {};
const tile = (name, body) => { files[name] = HEAD + body + "</svg>"; };
const diamond = (x, y, r) => `M${join([f(x), f(y - r)])}L${join([f(x + r), f(y)])}L${join([f(x), f(y + r)])}L${join([f(x - r), f(y)])}Z`;

// ---------- Didone glyphs (11 units tall, origin top-left) ----------
const G = {
  1: [7, [["M3.6 .2L3.6 11", "T"], ["M3.6 .4L1 2.4", "t"], ["M1.2 10.9L6 10.9", "m"]]],
  2: [7.4, [["M.9 3.4C.9 1.2 2.2 0 3.8 0C5.5 0 6.5 1.2 6.5 2.9C6.5 5.3 4.2 7.2 .8 10.8", "v"], ["M.6 10.85L6.9 10.85", "m"], ["M6.9 9L6.9 11", "t"]]],
  3: [7.2, [["M1 1.8C1.7 .6 2.7 0 3.8 0C5.4 0 6.3 1.1 6.3 2.6C6.3 4.3 5 5.3 3 5.3", "v"], ["M3 5.3C5.3 5.3 6.7 6.5 6.7 8.2C6.7 10 5.3 11.1 3.5 11.1C2.2 11.1 1.1 10.5 .5 9.5", "v"]]],
  4: [7.4, [["M5.1 .3L.5 7.8", "t"], ["M.4 7.8L7.2 7.8", "m"], ["M5.2 0L5.2 11", "T"], ["M3.5 10.9L6.9 10.9", "t"]]],
  5: [7.2, [["M1.8 .45L6.4 .45", "m"], ["M1.95 .2L1.55 5.1", "v"], ["M1.5 5.1C2.3 4.4 3.1 4.1 4 4.1C5.8 4.1 6.8 5.5 6.8 7.5C6.8 9.8 5.3 11.1 3.4 11.1C2.1 11.1 1.1 10.5 .5 9.6", "v"]]],
  6: [7.4, [["M5.9 1C5.3 .4 4.6 .1 3.9 .1C1.9 .1 .6 2.4 .6 6C.6 9.3 1.9 11.1 3.8 11.1C5.6 11.1 6.8 9.7 6.8 7.6C6.8 5.6 5.6 4.3 3.9 4.3C2.4 4.3 1.2 5.3 .7 6.8", "v"]]],
  7: [7.2, [["M.4 .45L6.8 .45", "m"], ["M.5 0L.5 2.2", "t"], ["M6.8 .5C5 3.6 3.4 7.2 3 11", "v"]]],
  8: [7.4, [["M3.7 0C2 0 1 1.1 1 2.6C1 4.1 2 5.2 3.7 5.2C5.4 5.2 6.4 4.1 6.4 2.6C6.4 1.1 5.4 0 3.7 0Z", "v"], ["M3.7 5.2C1.7 5.2 .5 6.5 .5 8.1C.5 9.9 1.8 11.1 3.7 11.1C5.6 11.1 6.9 9.9 6.9 8.1C6.9 6.5 5.7 5.2 3.7 5.2Z", "v"]]],
  0: [7.4, [["M3.7 0C1.7 0 .5 2.4 .5 5.6C.5 8.8 1.7 11.2 3.7 11.2C5.7 11.2 6.9 8.8 6.9 5.6C6.9 2.4 5.7 0 3.7 0Z", "v"]]],
  E: [7.6, [["M1.6 0L1.6 11", "T"], ["M.2 .45L7 .45", "m"], ["M7 .2L7 2.4", "t"], ["M1.6 5.4L5.4 5.4", "m"], ["M5.4 4.2L5.4 6.6", "t"], ["M.2 10.55L7.4 10.55", "m"], ["M7.4 11L7.4 8.4", "t"]]],
  N: [8.4, [["M1.3 .3L1.3 11", "t"], ["N", "P"], ["M7.1 0L7.1 11", "t"], ["M0 .3L2.4 .3", "t"], ["M0 10.85L2.7 10.85", "t"], ["M5.8 .15L8.4 .15", "t"]]],
  W: [12.3, [["W", "WP"], ["M0 .15L3.2 .15", "t"], ["M5.2 .15L8.6 .15", "t"], ["M10.1 .15L12.3 .15", "t"]]],
  S: [7, [["M6.2 1.8C5.6 .6 4.7 0 3.6 0C1.9 0 .8 1 .8 2.6", "v0"], ["M.8 2.6C.8 6 6.8 5 6.8 8.3", "T"], ["M6.8 8.3C6.8 10.1 5.5 11.1 3.6 11.1C2.3 11.1 1.2 10.4 .5 9.2", "v1"], ["M6.3 .2L6.3 2.4", "t"], ["M.5 8.6L.5 11", "t"]]],
  R: [8.2, [["M1.6 0L1.6 11", "T"], ["M.2 .45L4.2 .45C6.1 .45 7 1.5 7 3C7 4.6 6 5.6 4.2 5.6L1.6 5.6", "v"], ["M3.9 5.7C5.6 6 5.8 7.4 6.1 8.8C6.4 10.3 6.8 10.7 8 10.7", "v"], ["M.2 10.85L3.2 10.85", "t"]]],
  G: [8.4, [["M6.7 2.2C6.1 .8 5 0 3.8 0C1.7 0 .4 2.4 .4 5.6C.4 8.8 1.7 11.1 3.9 11.1C5.2 11.1 6.3 10.5 7 9.6", "v"], ["M7 6.3L7 10.4", "T"], ["M4.9 6.3L8.2 6.3", "t"], ["M6.8 .2L6.8 2.6", "t"]]],
  O: [8, [["M4 0C1.8 0 .5 2.5 .5 5.6C.5 8.6 1.8 11.1 4 11.1C6.2 11.1 7.5 8.6 7.5 5.6C7.5 2.5 6.2 0 4 0Z", "v"]]],
  J: [6.6, [["M4.6 0L4.6 7.8", "T"], ["M4.6 7.8C4.6 10 3.6 11.1 2.3 11.1C1.3 11.1 .5 10.6 .3 9.8", "v"], ["M2.8 .15L6.4 .15", "t"]]],
  K: [8.8, [["M1.6 0L1.6 11", "T"], ["M1.8 6.6L6.9 .3", "t"], ["M3.6 4.4L7.2 10.8", "T"], ["M.2 .15L3 .15", "t"], ["M.2 10.85L3 10.85", "t"], ["M5.6 .15L8.2 .15", "t"], ["M5.8 10.85L8.6 10.85", "t"]]],
};
// 9 = 6 rotated 180 degrees
G[9] = [7.4, G[6][1].map(([d, k]) => [xf(d, [-1, 0, 0, -1, 7.4, 11.2]), k])];

function glyph(ch, x, y, s, W) {
  const [, strokes] = G[ch]; const m = [s, 0, 0, s, x, y]; let d = "";
  for (const [p, k] of strokes) {
    if (k === "WP") {
      // one filled outline: thick-thin-thick-thin diagonals with pointed bottom vertices (glyph units)
      const hT = (W.T / s) * 1.03, ht = (W.t / s) * 1.35, a = 0.2727, b = 0.2545;
      const yc = (5.8 - ht - hT) / (a + b), yi = 11 - (hT + ht) / (a + b);
      const pts = [[0.6, 0], [0.6 + hT, 0], [0.6 + hT + a * yc, yc], [6.4 - ht, 0], [5.7 + hT, 0], [8.7 - a * (11 - yi) + hT, yi], [11.5 - ht, 0], [11.5, 0], [8.7, 11], [6.06, 1.33], [3.6, 11]];
      d += xf("M" + pts.map((q) => q.join(" ")).join("L") + "Z", m); continue;
    }
    if (k === "P") { const hw = (W.T / s) * 1.12; d += xf(`M.6 0L${f(.6 + hw)} 0L7.3 11L${f(7.3 - hw)} 11Z`, m); continue; }
    if (k === "v0" || k === "v1") { const e = (u) => { const z = Math.min(1, (k === "v0" ? u : 1 - u) / 0.3); return z * z * (3 - 2 * z); }; d += brush(p, m, (u, tx, ty) => W.t + (W.T - W.t) * Math.pow(Math.abs(ty), 1.5) * e(u)); continue; }
    const wf = k === "T" ? W.T : k === "t" ? W.t : k === "m" ? W.m : (u, tx, ty) => W.t + (W.T - W.t) * Math.pow(Math.abs(ty), 1.5);
    d += brush(p, m, wf);
  }
  return d;
}
const IDX = { T: 2.7, t: 1, m: 1.5 };
const index = (ch, color) => P(color, glyph(ch, 4.2, 3.8, 1.15, IDX));
function word(str, cx, y, s, W, gap) {
  const tot = [...str].reduce((a, c) => a + G[c][0] * s, 0) + gap * (str.length - 1);
  let x = cx - tot / 2, d = "";
  for (const c of str) { d += glyph(c, x, y, s, W); x += G[c][0] * s + gap; }
  return d;
}

// ---------- vendor glyph paths (MIT, Joker & Bloom) ----------
const vpaths = (n) => [...fs.readFileSync(`${VEND}/${n}.svg`, "utf8").matchAll(/<path[^>]* d="([^"]+)"/g)].map((m) => m[1]);
const r1 = (d) => d.replace(/-?(?:\d+\.?\d*|\.\d+)/g, (n) => f(+n)).replace(/ -/g, "-");
const WAN = r1(vpaths("crak-7")[2]);
const CH = { north: r1(vpaths("wind-north")[1]), east: r1(vpaths("wind-east")[1]), south: r1(vpaths("wind-south")[1]), west: r1(vpaths("wind-west")[1]) };

// ---------- DOTS ----------
const blossom = (x, y, r, n = 6) => {
  let d = ""; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), w = r * 0.42;
    const p = (u, v) => [x + c * u - s * v, y + s * u + c * v];
    const [a0, a1, a2, a3, a4] = [p(0, 0), p(r * 0.45, w), p(r, w * 0.75), p(r, -w * 0.75), p(r * 0.45, -w)];
    d += `M${join([f(a0[0]), f(a0[1])])}C${join([a1, a2, p(r, 0)].flat().map(f))}C${join([a3, a4, a0].flat().map(f))}Z`; }
  return d;
};
function dots(n, list, opt = {}) {
  let ring = "", gold = "", core = { [C.red]: "", [C.green]: "" };
  list.forEach(([x, y, R, cc]) => {
    const big = true;
    ring += circ(x, y, R) + circ(x, y, R * (big ? 0.74 : 0.7));
    if (big) gold += blossom(x, y, R * 0.6);
    else gold += circ(x, y, R * 0.46);
    core[cc] += circ(x, y, R * (big ? 0.2 : 0.2));
  });
  return P(C.blue, ring, ' fill-rule="evenodd"') + P(C.gold, gold) + Object.entries(core).filter(([, d]) => d).map(([c, d]) => P(c, d)).join("") + index(n, C.blue);
}
const R_ = C.red, Gn = C.green;
{
  // dot-1: medallion (ring, gold ring, bead band, star core), not a petal burst
  let d = P(C.blue, circ(30, 43, 17) + circ(30, 43, 13.6), ' fill-rule="evenodd"');
  d += S(C.gold, 1.5, circ(30, 43, 11.9));
  let beads = ""; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; beads += circ(30 + Math.cos(a) * 9.4, 43 + Math.sin(a) * 9.4, 0.95); }
  d += P(C.blue, beads);
  d += P(C.blue, circ(30, 43, 7));
  let star = ""; const pts = []; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 2.6 : 5.6; pts.push([30 + Math.cos(a) * r, 43 + Math.sin(a) * r]); }
  star = "M" + pts.map((p) => join(p.map(f))).join("L") + "Z";
  d += P(C.lgold, star) + P(C.red, circ(30, 43, 1.7));
  tile("dot-1", d + index(1, C.blue));
}
tile("dot-2", dots(2, [[30, 30.5, 10.5, R_], [30, 59, 10.5, Gn]]));
tile("dot-3", dots(3, [[19, 28, 8.5, Gn], [30, 45, 8.5, R_], [41, 62, 8.5, Gn]]));
tile("dot-4", dots(4, [[19.5, 32, 9, R_], [40.5, 32, 9, Gn], [19.5, 58, 9, Gn], [40.5, 58, 9, R_]]));
tile("dot-5", dots(5, [[17.5, 28.5, 8.4, Gn], [42.5, 28.5, 8.4, Gn], [30, 45, 8.4, R_], [17.5, 61.5, 8.4, Gn], [42.5, 61.5, 8.4, Gn]]));
tile("dot-6", dots(6, [[20, 25.5, 7.9, Gn], [40, 25.5, 7.9, Gn], [20, 46, 7.9, R_], [40, 46, 7.9, R_], [20, 64.5, 7.9, R_], [40, 64.5, 7.9, R_]]));
tile("dot-7", dots(7, [[17.5, 25, 6.6, Gn], [31, 31, 6.6, Gn], [44.5, 37, 6.6, Gn], [20, 51.5, 6.6, R_], [40, 51.5, 6.6, R_], [20, 66.3, 6.6, R_], [40, 66.3, 6.6, R_]]));
tile("dot-8", dots(8, [21, 39].flatMap((x) => [23.8, 38.1, 52.4, 66.7].map((y) => [x, y, 6.3, R_]))).replace("", ""));
tile("dot-9", dots(9, [26.5, 45.5, 64.5].flatMap((y, ri) => [14.4, 30, 45.6].map((x) => [x, y, 7, ri === 1 ? R_ : Gn]))));

// ---------- BAMS ----------
const leafD = "M0 0C2 -1.9 5.2 -2.2 7.8 -.8C5.2 1.1 2.2 1.3 0 0Z";
const leaf = (x, y, rot, s = 1) => xf(leafD, mat(x, y, s, rot));
function bams(n, sticks, sprigs = []) {
  let body = { [C.emerald]: "", [C.green]: "" }, hl = { [C.emerald]: "", [C.green]: "" }, band = "", lv = "";
  for (const [x, y0, y1, dark] of sticks) {
    const w = 7, r = w / 2, h = y1 - y0, col = dark ? C.green : C.emerald;
    body[col] += `M${join([f(x - r), f(y0 + r)])}a${f(r)} ${f(r)} 0 0 1 ${f(w)} 0v${f(h - w)}a${f(r)} ${f(r)} 0 0 1 ${f(-w)} 0z`;
    hl[col] += `M${join([f(x - 2.2), f(y0 + 2)])}h1v${f(h - 4)}h-1z`;
    const nodes = h > 21 ? [y0 + h / 3, y0 + 2 * h / 3] : [y0 + h / 2];
    for (const ny of nodes) for (const oy of [-1.6, 0.5]) band += `M${join([f(x - r - 0.4), f(ny + oy)])}h${f(w + 0.8)}v1.1h${f(-w - 0.8)}z`;
  }
  for (const [x, y, rot, s] of sprigs) lv += leaf(x, y, rot, s ?? 1);
  return Object.entries(body).filter(([, d]) => d).map(([c, d]) => P(c, d)).join("") +
    Object.entries(hl).filter(([, d]) => d).map(([c, d]) => P(c === C.green ? C.leaf : C.glaze, d)).join("") +
    P(C.gold, band) + (lv ? P(C.leaf, lv) : "") + index(n, C.green);
}
const T2 = [19, 44.5], B2 = [47.5, 73];
tile("bam-2", bams(2, [[30, ...T2], [30, ...B2]], [[33.5, 37, -35], [33.5, 37, 10, 0.75], [26.5, 65, 215], [26.5, 65, 170, 0.75]]));
tile("bam-3", bams(3, [[30, ...T2, 1], [21, ...B2], [39, ...B2]], [[33.5, 37, -35], [33.5, 37, 10, 0.75], [26.5, 28, 215], [26.5, 28, 170, 0.75]]));
tile("bam-4", bams(4, [[21, ...T2], [39, ...T2], [21, ...B2], [39, ...B2]], [[42.5, 37, -30], [42.5, 37, 10, 0.75], [17.5, 65, 210], [17.5, 65, 170, 0.75]]));
tile("bam-5", bams(5, [[15.5, ...T2], [44.5, ...T2], [30, 32, 60, 1], [15.5, ...B2], [44.5, ...B2]]));
tile("bam-6", bams(6, [[16, ...T2], [30, ...T2], [44, ...T2], [16, ...B2], [30, ...B2], [44, ...B2]]));
const R3 = [[18, 34.5], [37, 53.5], [56, 72.5]];
tile("bam-7", bams(7, [[30, ...R3[0], 1], ...[16, 30, 44].map((x) => [x, ...R3[1]]), ...[16, 30, 44].map((x) => [x, ...R3[2]])]));
tile("bam-8", bams(8, [...[16, 30, 44].map((x) => [x, ...R3[0]]), ...[23, 37].map((x) => [x, ...R3[1], 1]), ...[16, 30, 44].map((x) => [x, ...R3[2]])]));
tile("bam-9", bams(9, R3.flatMap((r) => [16, 30, 44].map((x) => [x, ...r, x === 30]))));

// bam-1 songbird on a branch
{
  let d = "";
  d += P(C.green, brush("M5 67C18 62 36 60 55 54.5", null, (u) => 3.4 - 2 * u));
  d += P(C.green, brush("M40 58.6C43 61 44 63.5 43.5 66", null, (u) => 1.6 - 1.1 * u));
  d += P(C.emerald, leaf(16, 63.6, 150, 1.1) + leaf(49, 56.5, -60, 1.05) + leaf(43.4, 65.5, 70, 0.8));
  // blossom on branch end
  let pet = ""; for (let k = 0; k < 5; k++) pet += xf("M0 0C-2.4 -1.5 -2.6 -4.4 0 -4.8C2.6 -4.4 2.4 -1.5 0 0Z", mat(10, 62.5, 1, k * 72));
  d += P(C.rose, pet) + P(C.gold, circ(10, 62.5, 1.3));
  // tail
  d += P(C.blue, "M25.5 50C21.5 56 17 62.5 12.5 68.5C14.8 69.2 16.6 68.6 18 67.2C21 62.5 25 57 29 52Z");
  d += P(C.lblue, "M27 51.5C24 56.5 21 61 18.6 64.8C19.8 64.6 20.8 64 21.6 63.1C24 59.5 26.8 56 29.8 53Z");
  // body
  d += P(C.blue, "M36 26.5C30 26.5 25 30.5 23 37.5C21 44.5 22 51 26 55C30 58.5 36 57.5 40 52.5C43 48.5 44.2 42.5 43.3 37C42.8 34 43.8 31.5 42.6 29.4C41 27.2 38.6 26.5 36 26.5Z");
  d += P(C.blue, "M34.6 27.2C34.8 24.6 36.4 23 38.6 22.6C37.8 24.2 37.9 25.8 38.6 27.4Z");
  d += P(C.red, "M43.3 36.5C44.4 42.5 43 49 38.8 53.6C35.3 57 31 57.6 28.4 56C33 53.6 36.6 49.2 38.6 43.6C39.6 40.6 41.1 37.8 43.3 36.5Z");
  // wing with gold coverts
  d += P(C.emerald, "M34.5 36.5C28.5 37 24.6 42.6 24 49.6C23.8 53 25.2 55.2 27.4 55.8C31.6 52.4 35.4 47 37 41.4C37.6 39 36.6 36.6 34.5 36.5Z");
  d += S(C.lgold, 1, "M34.2 40.5C31 42 28.8 45 27.6 48.8M35.4 45.2C32.8 47.8 30.8 50.6 29.4 53.4");
  d += P(C.gold, "M42.6 29.6L48.4 32L42.8 34Z");
  d += P("#fff", circ(39.3, 31.2, 1.7)) + P(C.ink, circ(39.6, 31.2, 1));
  d += S(C.green, 1.2, "M31.6 56.8L30.8 60.6M35.2 56.4L35.8 60.2", ' stroke-linecap="round"');
  tile("bam-1", d + index(1, C.green));
}

// ---------- CRAKS (brush-drawn numerals over the wan character) ----------
const PR = {
  h: key([[0, .6], [.08, 1], [.3, .84], [.72, .84], [.9, 1.16], [1, .5]]),
  v: key([[0, .65], [.06, 1.05], [.2, .92], [.88, .92], [1, .7]]),
  pie: key([[0, .75], [.08, 1.1], [.4, .88], [1, .14]]),
  na: key([[0, .35], [.5, .85], [.82, 1.25], [.93, 1], [1, .12]]),
  dot: key([[0, .45], [.45, 1.25], [1, .55]]),
  hook: key([[0, .95], [1, .15]]),
};
const NUM = {
  1: [["M-9.5 .8C-3 -.2 3 -.4 9.5 -.6", "h", 3.8]],
  2: [["M-6 -5.2C-2 -5.6 2 -5.8 6 -6", "h", 3.2], ["M-9.5 5.4C-3 4.6 3 4.4 9.5 4.2", "h", 3.6]],
  3: [["M-6.5 -7.6C-2 -8 2 -8.1 6.5 -8.3", "h", 2.9], ["M-5 -.6C-1.7 -.9 1.7 -1 5 -1.1", "h", 2.7], ["M-9.5 7.6C-3 6.8 3 6.6 9.5 6.4", "h", 3.3]],
  4: [["M-8 -7.4L-8 8.6", "v", 2.6], ["M-8 -7.5C-3 -7.8 3 -8 8 -8.2", "h", 2.5], ["M8 -8.2L8 8.6", "v", 2.6], ["M-7.6 7.4L7.6 7.2", "h", 2.2], ["M-2.4 -7.6C-2.4 -3 -3 .6 -5.6 3.2", "pie", 2.3], ["M2.4 -7.8L2.4 1.4C2.4 2.9 3.1 3.3 5.2 3.3", "v", 2.3]],
  5: [["M-7 -8.4C-2 -8.7 2 -8.8 7 -9", "h", 2.7], ["M-1.6 -8.6L-3 7.4", "v", 2.7], ["M-5.6 -1.2C-1 -1.5 2 -1.6 5.4 -1.8", "h", 2.5], ["M5.4 -1.8L5 7.6", "v", 2.7], ["M-9.5 7.9C-3 7.5 3 7.3 9.5 7.1", "h", 3.1]],
  6: [["M-.6 -9.9L1.3 -6.2", "dot", 3.2], ["M-9.5 -3.2C-3 -3.7 3 -3.9 9.5 -4.2", "h", 3.1], ["M-2.8 .6C-3.6 3.8 -5.4 6.6 -8.2 8.6", "pie", 3], ["M2.8 .8C4.8 2.8 6.4 5.2 7.4 8", "na", 3]],
  7: [["M-9.5 -.2C-3 -1.4 3 -2.4 9.5 -3.6", "h", 3.1], ["M-2.6 -9.6L-2.6 4.4C-2.6 7.4 -1.6 8.4 1.6 8.4L7 8.4", "v", 2.9], ["M7 8.4C7.8 8.4 8.4 7.6 8.6 4.6", "hook", 2.7]],
  8: [["M-1.6 -8.4C-1.8 -2 -3.6 3.6 -9 8.6", "pie", 3.2], ["M2.2 -7.4C3 -1 5.4 4.4 9.6 8.2", "na", 3.2]],
  9: [["M-2.4 -9.8C-2.4 -1 -4 4.6 -9.4 8.8", "pie", 3.1], ["M-7.4 -4C-3 -4.3 0 -4.5 3.4 -4.7", "h", 2.7], ["M3.4 -4.7L3.4 4.4C3.4 7.6 4.6 8.4 8.6 8.4", "v", 2.7], ["M8.6 8.4C9.2 8.4 9.6 7.4 9.7 4.6", "hook", 2.5]],
};
for (let n = 1; n <= 9; n++) {
  const s = 1.1, m = [s, 0, 0, s, 30, 30.5]; let nd = "";
  for (const [p, k, w] of NUM[n]) nd += brush(p, m, (u) => w * s * PR[k](u));
  let d = P(C.cream, "M15 18.5H45L47 20.5V71L45 73H15L13 71V20.5Z");
  d += S(C.gold, 1.4, "M13.8 25V19.3H19.5M40.5 19.3H46.2V25M46.2 66V72.2H40.5M19.5 72.2H13.8V66");
  d += S(C.gold, 1.2, "M18 45H26.5M33.5 45H42") + P(C.gold, diamond(30, 45, 2));
  d += P(C.red, nd);
  d += P(C.red, WAN, ` stroke="${C.red}" stroke-width=".25" stroke-linejoin="round" transform="translate(30 59.5) scale(2.3) translate(-29.9 -65)"`);
  tile(`crak-${n}`, d + index(n, C.red));
}

// ---------- WINDS ----------
const BIG = { T: 5.8, t: 1.5, m: 2.4 };
const star5 = (x, y, R, r) => { const pts = []; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r : R; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); } return "M" + pts.map((p) => join(p.map(f))).join("L") + "Z"; };
const EMB = {
  N: P(C.gold, star5(50.5, 10, 4, 1.7)),
  E: P(C.gold, "M45 12.5A4.5 4.5 0 0 1 54 12.5Z") + S(C.gold, 1.1, "M49.5 6V4M45 8.1L43.7 6.8M54 8.1L55.3 6.8M43.4 12.5H42.4M55.6 12.5H56.6", ' stroke-linecap="round"'),
  S: P(C.gold, circ(49.5, 10, 2.9)) + S(C.gold, 1.1, "M49.5 4.2V3M49.5 15.8V17M43.7 10H42.5M55.3 10H56.5M45.4 5.9L44.6 5.1M53.6 14.1L54.4 14.9M53.6 5.9L54.4 5.1M45.4 14.1L44.6 14.9", ' stroke-linecap="round"'),
  W: P(C.gold, "M52 5.2A5 5 0 1 0 52 14.8A4 4 0 1 1 52 5.2Z"),
};
for (const [nm, L, ch] of [["north", "N", "north"], ["east", "E", "east"], ["south", "S", "south"], ["west", "W", "west"]]) {
  const s = 2.7, w = G[L][0] * s;
  let d = P(C.green, glyph(L, 30 - w / 2, 19.5, s, BIG));
  d += S(C.gold, 1.2, "M12 55H26.5M33.5 55H48") + P(C.gold, diamond(30, 55, 2));
  d += P(C.red, CH[ch], ` transform="translate(30 65.5) scale(1.2) translate(-30 -62)"`);
  tile(`wind-${nm}`, d + EMB[L] + index(L, C.green));
}

// ---------- DRAGONS ----------
function head(color) {
  let d = "";
  d += P(C.gold, "M1 -4.2C-2 -8.4 -6.4 -8.6 -8.6 -6.4C-5.6 -6.2 -4.4 -4.4 -3.8 -2.8C-6.4 -3.2 -8.6 -1.2 -9 1.6C-6.4 .6 -3.8 1 -2.2 2.6C-3.2 3.8 -4.2 5.6 -3.8 7.8C-1.6 5.8 0 4.8 1.6 4.4Z");
  d += P(C.gold, brush("M6 -6C3.4 -9.6 .4 -11.6 -4 -12.4", null, (u) => 2.2 - 1.9 * u) + brush("M3.4 -5.6C1.8 -7.8 -.2 -9 -3 -9.4", null, (u) => 1.8 - 1.5 * u));
  d += P(color, "M-1.4 -4.8C2.5 -7.6 7 -8.2 10.6 -6.6L15.6 -5.1C16.7 -4.7 16.7 -3 15.6 -2.6L9.8 -.9L12.9 1.7C13.7 2.4 13.3 3.8 12.2 3.8L6.4 3.4C3.6 5 .6 5.2 -1.4 4.8C-3.6 2.6 -3.6 -2.6 -1.4 -4.8Z");
  d += P(C.lgold, brush("M15.4 -3.4C18.6 -3.8 20.6 -6.2 19.6 -8.8C19 -10.2 17.2 -10 17.2 -8.6", null, (u) => 1.4 - 1 * u));
  d += P(C.gold, "M8 3.5C8.2 5.8 7.2 7.4 5.4 8.4C6.6 6.4 6.4 5 6 3.5Z");
  d += P("#fff", "M6.4 -4.6C7.2 -6 9.4 -6.4 10.6 -5C9.8 -3.6 7.6 -3.4 6.4 -4.6Z") + P(C.ink, circ(8.7, -4.9, 0.85));
  d += P("#fff", "M10.2 -1.1L11.3 .3L11.9 -1.5Z");
  return d;
}
function dragon(name, color, dark, spine, wprof, pearl, hx, hy, hrot, letter, tailTuft, off) {
  const Sx = samples(spine)[0].S; const wf = key(wprof);
  let d = P(color, brush(spine, null, (u) => wf(u)));
  let spikes = "", beads = "";
  let nextS = 0, nextB = 0;
  for (const q of Sx) {
    const w = wf(q.u), [tx, ty] = q.t; let nx = -ty, ny = tx;
    if (nx * (q.p[0] - pearl[0]) + ny * (q.p[1] - pearl[1]) < 0) { nx = -nx; ny = -ny; }
    if (q.u > 0.1 && q.u < 0.86 && q.s >= nextS) {
      nextS = q.s + 3.6; const b = w / 2 - 0.4, h = w / 2 + 2.3;
      const pts = [[q.p[0] + nx * b - tx * 1.3, q.p[1] + ny * b - ty * 1.3], [q.p[0] + nx * h + tx * 1.4, q.p[1] + ny * h + ty * 1.4], [q.p[0] + nx * b + tx * 1.4, q.p[1] + ny * b + ty * 1.4]];
      spikes += "M" + pts.map((p) => join(p.map(f))).join("L") + "Z";
    }
    if (q.u > 0.05 && w > 4 && q.s >= nextB) { nextB = q.s + 2.5; beads += circ(q.p[0] - nx * (w / 2 - 1.5), q.p[1] - ny * (w / 2 - 1.5), 0.85); }
  }
  d = P(dark, spikes) + d + P(C.lgold, beads);
  if (tailTuft) d += P(C.gold, tailTuft);
  d += P(C.lgold, circ(pearl[0], pearl[1], 4.6)) + P(C.gold, brush(`M${pearl[0] - 2.6} ${pearl[1] + 1}C${pearl[0] - 2} ${pearl[1] - 2.6} ${pearl[0] + 2.4} ${pearl[1] - 3} ${pearl[0] + 2.6} ${pearl[1] + .2}`, null, 1)) + P("#fff", circ(pearl[0] + 1.6, pearl[1] - 1.6, 0.9));
  d += `<g transform="translate(${f(hx)} ${f(hy)}) rotate(${hrot}) scale(1.4)">${head(color)}</g>`;
  if (off) d = `<g transform="translate(${off})">${d}</g>`;
  tile(name, d + index(letter, color));
}
dragon("dragon-red", C.red, C.darkred, "M24.5 31C12 33 8.5 45 11 54.5C14 64.5 27 70 38 65.5C46 62 50 54 47.5 47.5C46.5 44.6 44 43.4 41.8 44",
  [[0, 5.4], [.12, 7], [.45, 7.8], [.8, 4.2], [1, .8]], [31, 47], 24, 31, -28, "R");
dragon("dragon-green", C.emerald, C.green, "M37.5 30C25 31.5 15 36.5 15.5 45C16 53 29 51.5 38.5 53.5C48 55.5 49.5 66 41 70C35 72.5 25.5 71.5 19 68",
  [[0, 5.4], [.15, 7], [.5, 7.4], [.85, 3.6], [1, .8]], [44, 43], 35.5, 30.5, -20, "G",
  "M19.4 68C17 66 14.5 66.2 12.4 67.6C14.4 68 15.4 68.8 15.8 70C14 70.2 12.6 71.2 12 73C14.2 72.2 17 71.6 19.4 69.6Z", "-3.5 -2");

// soap
{
  let d = "";
  const fr = "M15 17L45 17L48 20L48 22.4C48 23.4 49 24 50 24L50 66C49 66 48 66.6 48 67.6L48 70L45 73L15 73L12 70L12 67.6C12 66.6 11 66 10 66L10 24C11 24 12 23.4 12 22.4L12 20Z";
  const FM = [0.9, 0, 0, 0.85, 3, 7.8], fp = (x, y) => app(FM, [x, y]);
  d += S(C.blue, 2.2, xf(fr, FM), ' stroke-linejoin="round"');
  d += S(C.blue, 1.2, xf("M17.5 22L42.5 22L42.5 68L17.5 68Z", FM));
  const curl = "M0 0C0 -3 3 -4 4.4 -2.2C5.4 -.8 4.4 1 3 .6";
  d += S(C.blue, 1.2, ["M17.5 22", "M42.5 22", "M42.5 68", "M17.5 68"].map((_, i) => xf(xf(curl, [[1, 0, 0, 1, 19.5, 27], [-1, 0, 0, 1, 40.5, 27], [-1, 0, 0, -1, 40.5, 63], [1, 0, 0, -1, 19.5, 63]][i]), FM)).join(""), ' stroke-linecap="round"');
  d += P(C.gold, [[30, 17], [30, 73], [10, 45], [50, 45]].map(([x, y]) => diamond(...fp(x, y), 2.2)).join("") + [[14.8, 19.8], [45.2, 19.8], [14.8, 70.2], [45.2, 70.2]].map(([x, y]) => circ(...fp(x, y), 1.2)).join(""));
  tile("dragon-white", d + index(0, C.blue));
}

// ---------- JOKER (butterfly) ----------
{
  const half = (sx) => {
    const m = [sx, 0, 0, 1, 30, 0];
    let d = "";
    d += P(C.blue, xf("M-1 28C-4 18 -12 12.5 -18.5 14C-23 15 -22.5 22 -18.5 26.5C-14.5 30.5 -7 31 -1 30Z", m));
    d += P(C.lblue, xf("M-2.6 27.6C-5.4 21 -10.6 17.4 -15.4 18C-18.4 18.6 -18 22.6 -15 25.4C-12 28 -7 28.6 -2.6 28.6Z", m));
    d += P(C.red, xf("M-1 31C-7 31 -14 33.6 -15 38.6C-15.6 42 -12 43.6 -8.6 41.6C-5 39.4 -2 35.4 -1 32.4Z", m));
    d += P(C.gold, circ(30 - 17.6 * sx, 20.2, 1.1) + circ(30 - 19.4 * sx, 24.2, 0.9));
    d += P(C.lgold, circ(30 - 9.6 * sx, 37.4, 1.9));
    d += P(C.gold, brush(xf("M-.6 21.4C-1.6 17.6 -3.6 14.6 -6.6 13.4", m), null, (u) => 1 - 0.4 * u)) + P(C.gold, circ(30 + sx * -6.9, 13.3, 1.1));
    return d;
  };
  let d = half(1) + half(-1);
  d += P(C.gold, "M30 20.4C31.4 20.4 31.6 22.4 31.3 24C31.6 30 31.4 37 30 42C28.6 37 28.4 30 28.7 24C28.4 22.4 28.6 20.4 30 20.4Z");
  d += S(C.gold, 1.2, "M8 50H52M8 69H52") + P(C.gold, diamond(30, 50, 1.9) + diamond(30, 69, 1.9));
  d += P(C.blue, word("JOKER", 30, 54, 1.02, { T: 2.6, t: 0.9, m: 1.4 }, 0.9));
  tile("joker", d);
}

// ---------- FLOWERS ----------
const STEM = P(C.green, brush("M30 38C30 52 29 62 30.5 72", null, 1.8)) + P(C.emerald, "M30 60.5C25 61.5 20 59 18 54.5C23 53.5 28 56 30 60.5ZM30.3 65.5C35 66.5 40 64 42 59.5C37 58.5 32.5 61 30.3 65.5Z") + S(C.leaf, 0.7, "M29.6 60.2C26 58 22.5 56.4 19.6 55.2M30.7 65.2C34.5 63 37.6 61.2 40.6 60");
const FX = 30, FY = 32;
const ring = (n, d, rot0 = 0, s = 1, cx = FX, cy = FY) => { let o = ""; for (let k = 0; k < n; k++) o += xf(d, mat(cx, cy, s, rot0 + k * 360 / n)); return o; };
const ringC = (n, r0, cr, rot0 = 0) => { let o = ""; for (let k = 0; k < n; k++) { const a = (rot0 + k * 360 / n - 90) * Math.PI / 180; o += circ(FX + Math.cos(a) * r0, FY + Math.sin(a) * r0, cr); } return o; };
const FL = {
  // 1 wild rose: one row of five notched petals, pale heart, ring of gold stamens
  1: () => P(C.rose, ring(5, "M0 0C-5.6 -3 -7.6 -9.6 -4.4 -12.8C-2.8 -14.4 -.9 -14 0 -12.4C.9 -14 2.8 -14.4 4.4 -12.8C7.6 -9.6 5.6 -3 0 0Z")) + P(C.blush, circ(FX, FY, 4.8)) + S(C.gold, 0.5, ring(12, "M0 -2L0 -4.2")) + P(C.lgold, ringC(12, 4.6, 0.75)) + P(C.gold, circ(FX, FY, 2)),
  // 2 plum blossom: five round pale petals, red heart, gold filaments
  2: () => P(C.pink, ringC(5, 6.8, 5.8)) + P(C.rose, circ(FX, FY, 3.6)) + S(C.gold, 0.8, ring(8, "M0 -2.4L0 -6.4")) + P(C.gold, ringC(8, 6.8, 0.8)) + P(C.red, circ(FX, FY, 1.6)),
  // 3 chrysanthemum: many slim gold rays in two tiers
  3: () => P(C.lgold, ring(18, "M0 0C-1.3 -4 -1.4 -10 0 -13.6C1.4 -10 1.3 -4 0 0Z")) + P(C.gold, ring(12, "M0 0C-1.3 -3 -1.4 -6.6 0 -8.8C1.4 -6.6 1.3 -3 0 0Z", 15)) + P(C.red, circ(FX, FY, 2.6)),
  // 4 iris: three sapphire falls, three pale standards, gold beards
  4: () => P(C.lblue, "M30 34C26.6 29.6 26.4 23 30 17.6C33.6 23 33.4 29.6 30 34ZM29.4 33C26 30 23.4 25.6 24.4 21.6C27.2 23.2 29.4 27.6 30 32ZM30.6 33C34 30 36.6 25.6 35.6 21.6C32.8 23.2 30.6 27.6 30 32Z") + P(C.blue, "M29.4 33C24.4 30.4 18.8 30.8 17 35C15.8 38.2 18.6 41.2 22 40.2C25.4 39.2 27.8 36 29.8 34ZM30.6 33C35.6 30.4 41.2 30.8 43 35C44.2 38.2 41.4 41.2 38 40.2C34.6 39.2 32.2 36 30.2 34Z") + P(C.lgold, "M27.6 33.4C25 33.2 22.4 34 20.6 35.6C23 35.8 25.4 35.2 27.6 33.4ZM32.4 33.4C35 33.2 37.6 34 39.4 35.6C37 35.8 34.6 35.2 32.4 33.4Z") + P(C.green, "M27.6 34.4L30 40L32.4 34.4C31 35.2 29 35.2 27.6 34.4Z"),
  // 5 peony: layered ruffled cup
  5: () => P(C.pink, ring(7, "M0 0C-6 -2 -7.2 -9 -4.6 -12.6C-3.4 -11.8 -2.4 -13.8 -1.2 -13C-.4 -14 .4 -14 1.2 -13C2.4 -13.8 3.4 -11.8 4.6 -12.6C7.2 -9 6 -2 0 0Z")) + P(C.rose, ring(6, "M0 0C-4.4 -1.6 -5.2 -6.6 -3.4 -9.2C-2.4 -8.6 -1.4 -9.8 0 -9.4C1.4 -9.8 2.4 -8.6 3.4 -9.2C5.2 -6.6 4.4 -1.6 0 0Z", 25)) + P(C.red, ring(5, "M0 0C-2.6 -1 -3.2 -4 -2 -5.6C-1 -5 0 -6 0 -6C0 -6 1 -5 2 -5.6C3.2 -4 2.6 -1 0 0Z", 10)) + P(C.lgold, ringC(6, 2.2, 0.8)),
  // 6 poppy: four broad red petals, dark seed head, gold ring
  6: () => P(C.red, ring(4, "M0 0C-8.4 -1.4 -11 -8 -7.6 -11.8C-5 -14.4 -1.4 -13 0 -11.4C1.4 -13 5 -14.4 7.6 -11.8C11 -8 8.4 -1.4 0 0Z", 45)) + P(C.darkred, ring(4, "M0 0C-2.4 -1 -3.4 -3.6 -2 -5.2C-1 -6 0 -5.4 0 -5.4C0 -5.4 1 -6 2 -5.2C3.4 -3.6 2.4 -1 0 0Z", 45)) + P(C.ink, circ(FX, FY, 3)) + P(C.lgold, ringC(8, 3, 0.65, 22.5)) + S(C.lgold, 0.6, "M28 32H32M30 30V34"),
  // 7 morning glory: open sapphire trumpet seen face-on, scalloped rim, white star bands, pale throat
  7: () => P(C.blue, circ(FX, FY, 10.4) + ringC(5, 7.6, 4.6)) + P(C.lblue, circ(FX, FY, 7)) + P("#fff", ring(5, "M0 -2.6L-1.1 -9.4L0 -11.4L1.1 -9.4Z") + circ(FX, FY, 3.2)) + P(C.lgold, circ(FX, FY, 1.3)),
  // 8 tulip: closed pointed cup in rose and red
  8: () => P(C.rose, "M21.6 22C21 30 22.4 38.6 30 41.4C37.6 38.6 39 30 38.4 22C35.6 23.6 33.6 25.8 32.6 28.6L30 21.4L27.4 28.6C26.4 25.8 24.4 23.6 21.6 22Z") + P(C.red, "M30 19.4C26.2 23.6 24.4 30.4 26 36.6C27 39.6 28.4 41.2 30 41.4C31.6 41.2 33 39.6 34 36.6C35.6 30.4 33.8 23.6 30 19.4Z") + S(C.pink, 0.8, "M30 23.6C28.8 27.6 28.6 32 29.4 36", ' stroke-linecap="round"'),
};
for (let n = 1; n <= 8; n++) tile(`flower-${n}`, STEM + FL[n]() + index(n, C.red));

// ---------- BACK ----------
{
  let d = P(C.green, "M7 2H53A5 5 0 0 1 58 7V70A5 5 0 0 1 53 75H7A5 5 0 0 1 2 70V7A5 5 0 0 1 7 2Z");
  d += S(C.lgold, 1.2, "M8.5 8.5H51.5V68.5H8.5Z") + S(C.gold, 0.7, "M11 11H49V66H11Z");
  d += S(C.lgold, 1.2, diamond(30, 38.5, 13)) + S(C.gold, 0.8, diamond(30, 38.5, 9.6));
  d += P(C.lgold, star5(30, 38.5, 6, 2.6) + diamond(30, 15.5, 1.8) + diamond(30, 61.5, 1.8) + diamond(15.5, 38.5, 1.8) + diamond(44.5, 38.5, 1.8));
  d += P(C.lgold, circ(11, 11, 1.3) + circ(49, 11, 1.3) + circ(11, 66, 1.3) + circ(49, 66, 1.3));
  files["back"] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80" width="180" height="240"><rect x="1" y="1" width="58" height="78" rx="6" fill="#d6cdb9"/>' + d + "</svg>";
}

let total = 0;
for (const [n, s] of Object.entries(files)) { fs.writeFileSync(`${OUT}/${n}.svg`, s); total += s.length; }
console.log(Object.keys(files).length, "files", total, "bytes; max", Math.max(...Object.values(files).map((s) => s.length)));
