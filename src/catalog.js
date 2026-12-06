// catalog.js: the single source of truth for what we sell.
// Prices here must match Stripe. Pages read this through /api/catalog,
// so a price change is one edit here plus the Stripe price id.

export const PRODUCTS = {
  p101: {
    name: "Mahjong 101",
    subtitle: "American Mahjong Made Simple",
    stripeProduct: "prod_Twa7hvfYGK8gNm",
    price: "price_1SygxcRRTP7OHPOJud7HmdBx",
    amount: 3700,
    files: [
      { label: "Download the PDF", file: "mahjong-101.pdf" },
      { label: "Read online", file: "mahjong-101.html" },
    ],
  },
  quick: {
    name: "Winning Quick",
    subtitle: "The FAST Framework and table-side cheat sheet",
    stripeProduct: "prod_Twa71gIuzw0rtK",
    price: "price_1SygxdRRTP7OHPOJtWhUkiUn",
    amount: 2700,
    files: [
      { label: "Download the guide (PDF)", file: "winning-quick.pdf" },
      { label: "Download the cheat sheet (PDF)", file: "winning-cheat-sheet.pdf" },
      { label: "Read online", file: "winning-quick.html" },
    ],
  },
  p201: {
    name: "Mahjong 201",
    subtitle: "The Consistency Playbook",
    stripeProduct: "prod_Twa7moJpeuUtlw",
    price: "price_1SygxcRRTP7OHPOJhJBZ0MPO",
    amount: 6700,
    files: [
      { label: "Download the PDF", file: "mahjong-201.pdf" },
      { label: "Read online", file: "mahjong-201.html" },
    ],
  },
  p301: {
    name: "Mahjong 301",
    subtitle: "Advanced Strategy Guide",
    stripeProduct: "prod_Twa798vVZmH8XD",
    price: "price_1SygxdRRTP7OHPOJ16akmk8d",
    amount: 9700,
    files: [
      { label: "Download the PDF", file: "mahjong-301.pdf" },
      { label: "Read online", file: "mahjong-301.html" },
    ],
  },
  bundle: {
    name: "All Courses Bundle",
    subtitle: "Mahjong 101, Winning Quick, 201 and 301",
    stripeProduct: "prod_U5z2oYVy88i7Li",
    price: "price_1T7n4GRRTP7OHPOJy1FnTDuZ",
    amount: 15900,
    includes: ["p101", "quick", "p201", "p301"],
  },
};

// Free lead magnets. The key is what a signup form sends as "magnet".
export const FREE_GUIDES = {
  card: {
    name: "Read the Card in 10 Minutes",
    file: "read-the-card-worksheet.pdf",
    blurb: "It explains how any year's card is laid out: the sections, the colors, the letters and numbers, and the X and C marks. Print it and keep it next to your card.",
  },
  tiles: {
    name: "The Tile Buying Guide",
    file: "tile-buying-guide.pdf",
    blurb: "It covers tile materials and sizes, what a complete American set includes, what to check before you pay, and what to skip.",
  },
  charleston: {
    name: "Charleston: Pass or Keep?",
    file: "charleston-pass-or-keep.pdf",
    blurb: "It lists the passes in order and gives a seven-step way to decide which three tiles to pass. Print it and keep it beside your rack.",
  },
};
export const DEFAULT_MAGNET = "card";

// Add-on offered inside Stripe Checkout next to a single guide.
// "price" is a Stripe price id for the add-on amount; while it is empty the add-on is not offered.
export const BUMP = { product: "quick", amount: 1700, price: "price_1UjWZvRRTP7OHPOJW3InLHon" };

// Stripe product id -> our key (includes the retired $149 bundle product).
export const STRIPE_PRODUCT_TO_KEY = {
  prod_TrJCoMCjuLl0ou: "bundle",
  ...Object.fromEntries(Object.entries(PRODUCTS).map(([k, p]) => [p.stripeProduct, k])),
};

// Old buttons and old links send Stripe price ids; map them to offer ids.
export const LEGACY_PRICE_TO_OFFER = {
  price_bundle_all_courses: "bundle",
  price_1StaaJRRTP7OHPOJbO8OJBIq: "bundle",
  ...Object.fromEntries(Object.entries(PRODUCTS).map(([k, p]) => [p.price, k])),
};

// Offers = what a checkout button can ask for.
//   bump:   offer the BUMP add-on inside Stripe Checkout
//   amount: overrides the list price (a real, stated special price)
export const OFFERS = {
  p101: { product: "p101", bump: true },
  quick: { product: "quick" },
  p201: { product: "p201", bump: true },
  p301: { product: "p301", bump: true },
  bundle: { product: "bundle" },
  // "complete-set" is computed per buyer in the Worker: bundle price minus what they already paid.
};

export const ALL_FILES = new Set([
  ...Object.values(FREE_GUIDES).map((g) => g.file),
  ...Object.values(PRODUCTS).flatMap((p) => (p.files || []).map((f) => f.file)),
]);

// Expand product keys (bundle -> its guides) into a de-duplicated list.
export function expandProducts(keys) {
  const out = [];
  for (const k of keys) {
    const p = PRODUCTS[k];
    if (!p) continue;
    for (const kk of p.includes || [k]) if (!out.includes(kk)) out.push(kk);
  }
  return out;
}

export const listTotal = (keys) => expandProducts(keys).reduce((s, k) => s + PRODUCTS[k].amount, 0);
