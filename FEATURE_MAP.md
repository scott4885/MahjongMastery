# Feature map

What exists, where the code is, and what proves it works. `node tools/smoke.mjs` is the verify driver;
"smoke" below means a named check in it.

| Feature | Code | Proof |
|---|---|---|
| Home, free-guide, thanks, success, downloads, terms, privacy pages | `site/*.html`, `site/styles.css` | smoke: `page <path>` (content present, prices filled, no placeholder text) |
| Prices on pages come from one place | `src/catalog.js`, `stampPrices()` in `src/worker.js` | smoke: `page /` checks the catalog amounts appear; `catalog matches source` |
| Free worksheet signup | `site/app.js` (`form.lead-form[data-source]`), `POST /api/subscribe` | smoke: `subscribe rejects a bad email`; admin stats shows subscribers |
| Stripe Checkout per offer, in-Checkout add-on, "complete the set" upgrade | `POST /api/create-checkout-session` | smoke `--checkout`: `checkout <offer>`; smoke: `checkout limit still counts the public` |
| One-use 100% test code for a $0 live order, and its removal | `POST /api/admin/stripe/test-coupon`, `POST /api/admin/stripe/test-coupon/delete` (only deletes a coupon named "Mahjong Mastery test order") | run by hand; a $0 order is fulfilled like a paid one (`settled()` in `src/worker.js`) |
| Payment received -> record + delivery email | `POST /webhook` (signature checked, idempotent) | smoke `--checkout`: `stripe webhook points here`; `email_log` in admin stats |
| Paid files locked, signed download links | `/dl/<file>`, `site/_protected/` | smoke: `locked: <file>`, `delivers: <file>` for every catalog file |
| "Send my downloads again" | `site/downloads.html`, `POST /api/resend-downloads` | smoke: `page /downloads` |
| Delivery email and 4-step drip, unsubscribe | `src/emails.js`, `runDrip()`, `/unsubscribe` | `POST /api/admin/test-email`; drip is off until `POSTAL_ADDRESS` is set |
| Funnel analytics | `POST /api/t`, `events` table, `/admin` | smoke: `event beacon`, `admin stats` |
| Social post queue and publishing | `posts` table, `runPosts()`, `tools/enqueue-posts.mjs` | admin stats `posts`; publishing is off until `META_PAGE_TOKEN` is set |
| Meta Pixel and Conversions API | `site/app.js`, `capi()` in `src/worker.js` | off until `META_PIXEL_ID` / `META_CAPI_TOKEN` are set |
| Old links keep working | redirects in `src/worker.js` | smoke: `redirect <path>`, `www redirects to apex` |
| Guides and worksheets from Markdown | `products/src/*.md`, `tools/build-products.mjs` | build prints word count and size; `delivers:` checks the PDF is real |
| Social and ad images | `social/posts.json`, `ads/creative.json`, `tools/build-social.mjs` | smoke: `og-card image`; `tools/enqueue-posts.mjs` refuses a post with no image |
| Paused Meta campaign from creative file | `tools/meta-ads.mjs` | plan mode prints what would be created; not yet run against a live ad account |
| Deploy gate | `tools/deploy.mjs` | stops on missing files, tracked PDFs, removed claims, syntax errors, failed smoke |

## Data (SQLite inside the `Store` Durable Object)

`subscribers`, `purchases`, `events`, `posts`, `email_log`, `rate`. Read it with
`POST /api/admin/query` (SELECT only) or the `/admin` page.
