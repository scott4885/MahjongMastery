# The factory: how winningatmahjong.shop keeps itself running

One Cloudflare Worker serves the site, takes the money, delivers the files, sends the email,
queues the social posts and records the funnel. Everything that changes over time (guides, posts,
ads, prices) is a text file in this repo, so a person or an agent changes it the same way:
edit the source, run one command, the checks decide whether it ships.

## The funnel

```
Facebook / Instagram post or ad
        |
        v
/free-guide   opt-in for "Read the Card in 10 Minutes"       -> subscriber, event: lead
        |
        v
/thanks       Mahjong 101 at $37                              -> Stripe Checkout
        |       inside Checkout: add Winning Quick at the add-on price
        v
/success      downloads + "Complete the set" (bundle price minus what they paid)
        |
        v
Email         1 delivery email now, then 4 lessons on days 1, 3, 7, 14, each ending in one offer
```

Rules the funnel follows, because the earlier version broke them:

- Nothing invented. No testimonials, counts, countdowns or "spots left" unless they are real and current.
- One guarantee: a 30-day refund, stated the same way everywhere.
- Paid files are never public. They live in `site/_protected/` and leave only through signed links.
- Not affiliated with the National Mah Jongg League, and every page says so. No real card hands are reproduced.

## What lives where

| Thing | Source of truth | Build / ship |
|---|---|---|
| Prices, products, offers, add-on | `src/catalog.js` | `npm run deploy` (pages read prices from here) |
| Pages | `site/*.html`, `site/styles.css`, `site/app.js` | `npm run deploy` |
| Emails (delivery + 4-step drip) | `src/emails.js` | `npm run deploy` |
| Guides and free worksheets | `products/src/*.md` (format: `products/FORMAT.md`, facts: `products/RULES.md`) | `npm run build:products` then deploy |
| Social posts | `social/posts.json` | `npm run build:social`, deploy, `node tools/enqueue-posts.mjs` |
| Ads | `ads/creative.json` | `node tools/build-social.mjs --ads`, deploy, `node tools/meta-ads.mjs --create` (creates PAUSED) |
| Tile artwork | `tools/gen-tiles.mjs` writes `art/tiles/` (original set; crak and wind glyphs adapted from `vendor/joker-bloom/`, MIT) | `npm run build:tiles`; used by the product and social builders, copied to `site/tiles/` |
| Secrets | Worker secrets; local copies of two in `.dev.vars` (gitignored) | `npx wrangler secret put NAME` |

## The loops

**Every 15 minutes (Worker cron, no computer needed).**
Sends any drip email that is due. Publishes at most one queued post per platform per day,
between 8am and 8pm Central. Both do nothing until their switch is on: the drip needs
`POSTAL_ADDRESS`, posting needs the `META_PAGE_TOKEN` secret.

The two weekly jobs below are written out in full in `docs/scheduled/`. They run as scheduled tasks in the
Claude desktop app once someone creates them there from those files.

**Weekly content batch (`docs/scheduled/mahjong-weekly-content.md`).**
Reads the funnel numbers and the queue depth. If fewer than 14 posts are waiting, writes the next
batch into `social/posts.json` against `products/RULES.md`, renders the images, deploys, queues them.

**Weekly funnel review (`docs/scheduled/mahjong-weekly-review.md`).**
Pulls 7 and 28 day numbers from `/api/admin/stats`, finds the weakest step, and writes
`docs/reviews/<date>.md` with the numbers, one proposed change and how it will be judged.
It changes copy or layout only when the sample is big enough to mean something, and it never
changes prices, the guarantee, or anything in Stripe.

**On every deploy.** `tools/deploy.mjs` refuses to ship if a catalog file is missing or empty, a PDF
is tracked in git, a page carries one of the removed claims, or the Worker does not parse. After
shipping it runs `tools/smoke.mjs` against the live site: every page, every locked file, every
signed download, the redirects, a real Stripe Checkout session per offer, and the webhook endpoint.
The site allows one address 20 checkout attempts per hour. The smoke test sends the admin token on its
checkout calls, and calls with a valid admin token are not counted, so repeated runs do not hit that limit.
One check (`checkout limit still counts the public`) makes a single call with a wrong token and confirms
it is counted, so each run uses 1 of the 20 attempts for that address.

## Switches (all off until the value exists)

| Switch | Where | Turns on |
|---|---|---|
| `POSTAL_ADDRESS` | `wrangler.jsonc` vars | The 4-email drip. US law requires a postal address in marketing email. |
| `META_PAGE_TOKEN` | Worker secret | Auto-posting to the Facebook Page and Instagram account |
| `META_PIXEL_ID` | `wrangler.jsonc` vars | Meta Pixel on the pages |
| `META_CAPI_TOKEN` | Worker secret | Server-side Lead and Purchase events to Meta |
| `META_ADS_TOKEN`, `META_AD_ACCOUNT_ID` | `.dev.vars` | `tools/meta-ads.mjs --create` and `--report` |
| `BUMP.price` | `src/catalog.js` | The in-Checkout add-on |

## Download links and refunds

A buyer's download links are signed and last five years. A link is not tied to one person, and a
refund does not cancel it. The only way to cancel links is to replace the `DOWNLOAD_SECRET` Worker
secret, which cancels every link ever sent at once; buyers then get fresh ones from `/downloads`.
Use that if a link is being passed around, not for a single refund.

## Commands

```
npm run build:products            all guides and worksheets -> site/_protected/
node tools/build-products.mjs mahjong-101     one of them
npm run build:social              images for posts that do not have one yet
node tools/build-social.mjs --ads images for ads/creative.json
npm run deploy                    checks, deploy to production, smoke test
node tools/deploy.mjs --staging   the same against the staging Worker
node tools/smoke.mjs [url] [--checkout]
node tools/enqueue-posts.mjs [--dry]
node tools/meta-ads.mjs [--create | --report 7]
```

The funnel dashboard is `/admin` on the site. It asks for the admin token once and keeps it in the browser.

## Adding a product

1. Write `products/src/<name>.md`. Every rules statement must agree with `products/RULES.md`.
2. `node tools/build-products.mjs <name>` and read the PDF.
3. Create the product and price in Stripe, add it to `PRODUCTS` and `OFFERS` in `src/catalog.js`.
4. Add its card to `site/index.html` with `data-offer` and `data-price` attributes.
5. `npm run deploy`. The smoke test proves the file is locked, downloadable with a signed link, and buyable.

## What an agent may and may not do here

May: write and queue posts, write ad variants (created paused), fix copy, rebuild guides from source,
deploy when the checks pass, write the weekly review.

Must ask first: prices, the refund promise, anything that spends money (switching ads on, paid
image or video generation), deleting data, changing DNS, sending email to the list outside the drip.
