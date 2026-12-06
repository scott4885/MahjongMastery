// emails.test.mjs: every email renders cleanly with realistic data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { freeGuideEmail, purchaseEmail, dripEmail, DRIP } from "../src/emails.js";
import { FREE_GUIDES, DEFAULT_MAGNET, PRODUCTS, expandProducts } from "../src/catalog.js";

const to = "reader@example.com";
const ctx = {
  siteUrl: "https://winningatmahjong.shop",
  postalAddress: "123 Main St, Springfield, IL 62701",
  unsubscribeUrl: "https://winningatmahjong.shop/unsubscribe?t=abc123def456",
  guide: FREE_GUIDES[DEFAULT_MAGNET],
  freeGuideUrl: "https://winningatmahjong.shop/dl/read-the-card-worksheet.pdf?x=1999999999&s=abcdefabcdefabcdefabcdefabcdefab",
};
const items = expandProducts(["bundle"]).map((k) => ({
  key: k,
  name: PRODUCTS[k].name,
  subtitle: PRODUCTS[k].subtitle,
  links: PRODUCTS[k].files.map((f) => ({ label: f.label, url: `https://winningatmahjong.shop/dl/${f.file}?x=1999999999&s=sig` })),
}));

const clean = (name, e) => {
  for (const f of ["subject", "html"]) {
    assert.ok(typeof e[f] === "string" && e[f].length > 0, `${name}: ${f} missing`);
    assert.ok(!/undefined|NaN/.test(e[f]), `${name}: ${f} has undefined or NaN`);
    assert.ok(!e[f].includes("—"), `${name}: ${f} has an em dash`);
  }
  // Emails are HTML only today; if a text part exists it must be clean too.
  if (e.text != null) {
    assert.ok(!/undefined|NaN/.test(e.text) && !e.text.includes("—"), `${name}: text not clean`);
  }
  assert.equal(e.to, to);
};

test("free guide email", () => clean("free-guide", freeGuideEmail(to, ctx)));
test("purchase email, one guide and the bundle", () => {
  clean("purchase:one", purchaseEmail(to, items.slice(0, 1), ctx));
  clean("purchase:bundle", purchaseEmail(to, items, ctx));
});
test("every drip step carries the postal address and the unsubscribe link", () => {
  assert.ok(DRIP.length > 0);
  DRIP.forEach((d, i) => {
    const e = dripEmail(to, i, ctx);
    clean(`drip:${d.key}`, e);
    assert.ok(e.html.includes(ctx.postalAddress), `drip:${d.key}: no postal address`);
    assert.ok(e.html.includes(ctx.unsubscribeUrl), `drip:${d.key}: no unsubscribe link`);
    assert.equal(e.headers["List-Unsubscribe"], `<${ctx.unsubscribeUrl}>`);
  });
});
