// catalog.test.mjs: the price list and file list hold together.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRODUCTS, OFFERS, FREE_GUIDES, BUMP, ALL_FILES, expandProducts, listTotal } from "../src/catalog.js";

test("every product has a Stripe product, a price and a whole-cent amount", () => {
  for (const [k, p] of Object.entries(PRODUCTS)) {
    assert.match(p.stripeProduct || "", /^prod_/, `${k} stripeProduct`);
    assert.match(p.price || "", /^price_/, `${k} price`);
    assert.ok(Number.isInteger(p.amount) && p.amount > 0, `${k} amount ${p.amount}`);
  }
});

test("the bundle costs less than its guides bought one at a time", () => {
  assert.ok(PRODUCTS.bundle.amount < listTotal(["bundle"]));
});

test("the add-on costs less than its product's list price", () => {
  assert.ok(Object.hasOwn(PRODUCTS, BUMP.product));
  assert.ok(BUMP.amount < PRODUCTS[BUMP.product].amount);
});

test("file names are unique and safe", () => {
  // ALL_FILES is a Set, so check the lists it is built from for duplicates.
  const all = [...Object.values(FREE_GUIDES).map((g) => g.file), ...Object.values(PRODUCTS).flatMap((p) => (p.files || []).map((f) => f.file))];
  assert.equal(new Set(all).size, all.length, "a file is listed twice");
  assert.equal(ALL_FILES.size, all.length);
  for (const n of ALL_FILES) assert.match(n, /^[a-z0-9-]+\.(pdf|html)$/);
});

test("expandProducts(['bundle']) gives the four guides once each", () => {
  const out = expandProducts(["bundle"]);
  assert.deepEqual(out, PRODUCTS.bundle.includes);
  assert.equal(out.length, 4);
  assert.equal(new Set(out).size, out.length);
});

test("every offer points at a real product", () => {
  for (const [k, o] of Object.entries(OFFERS)) assert.ok(Object.hasOwn(PRODUCTS, o.product), `offer ${k} -> ${o.product}`);
});
