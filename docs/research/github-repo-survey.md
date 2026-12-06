# GitHub repo survey: reusable components for the digital-products factory

Survey date: 2026-12-05. Read-only survey (web search, repo pages, READMEs, license files, GitHub REST metadata). Nothing was cloned, downloaded, installed or run.

## Bottom line

Most of the factory is thin glue over four HTTP APIs (Meta Graph, Stripe, Resend, R2/D1). For that glue, about 100 to 150 lines of our own plain JavaScript beats every dependency found: the candidate repos are either heavy self-hosted apps (Postiz, Mixpost, listmonk, n8n), or tiny single-author projects with 0 to 40 stars that we would have to audit line by line anyway.

The things worth pulling in are assets and tools we cannot cheaply reproduce: an MIT American Mahjong tile set that includes jokers and eight flowers, a mature marketing skill pack for Claude Code, Meta's own Ads CLI, and an HTML-to-MP4 renderer for Reels.

## How to read the tables

- Stars and "last push" come from the GitHub REST API on 2026-12-05. "Last push" is the `pushed_at` timestamp (UTC date, any branch), which is close to but not always the last commit on the default branch.
- License is the SPDX id GitHub reports, checked against the README or LICENSE file where GitHub reported "Other".
- Effort: S = under half a day, M = one to two days, L = a week or more or a new server.
- "Reference" means read the code for the pattern, do not add it as a dependency.

## Stack fit rules used for every verdict

1. Runs in a single plain-JS Cloudflare Worker, or runs as a local scheduled job on Windows with Node 26 / Python 3.13.
2. No new server, no Docker, no Postgres/Redis.
3. Permissive license (MIT, Apache, BSD, CC0). AGPL and "fair-code" licenses are flagged.
4. Workers Free plan compatible where possible (Queues and some Analytics features need Workers Paid).

---

## 1. Scheduling and publishing to Facebook Pages and Instagram

| Candidate | License | Stars | Last push | Type | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|---|
| [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) | AGPL-3.0 | 43.1k | 2026-12-04 | Heavy self-hosted app | Nothing. Has public API, CLI, MCP, n8n node | L | AGPL. Next.js + NestJS + Prisma/Postgres + Redis + Temporal. Needs a server and our own Meta app anyway |
| [inovector/mixpost](https://github.com/inovector/mixpost) | MIT (Lite) | 4.0k | 2026-03-16 | Heavy self-hosted app (Laravel) | Nothing | L | Free Lite edition covers Facebook Pages, X and Mastodon only. Instagram (posts, reels, stories) is in paid Pro ($299 one-time per third-party review). Needs PHP + MySQL + Redis |
| [n8n-io/n8n](https://github.com/n8n-io/n8n) | Sustainable Use License (fair-code, not OSI) | 213k | 2026-12-05 | Heavy workflow server | Nothing | L | Needs a server; license restricts commercial redistribution |
| [ralphcrisostomo/n8n-nodes-meta-publisher](https://github.com/ralphcrisostomo/n8n-nodes-meta-publisher) | MIT | 23 | 2026-10-25 | n8n community node | Reference: the create, poll, publish flow for IG image/video/reel/story/carousel, FB Page photo/video/reel/story, Threads. Poll defaults: 2 s interval, 300 s max, children polled first for carousels | Reference | Coupled to n8n. FB multi-photo marked work in progress |
| [JavoxirJava/ig-publisher](https://github.com/JavoxirJava/ig-publisher) | MIT | 2 | 2026-11-13 | Small CLI + MCP | Reference: resumable video upload, token auto-refresh, duplicate protection, ffmpeg media validation | Reference | 2 commits. Scheduler is Linux systemd only. Node 24+ |
| [AdriaMG98/instagram-scheduler](https://github.com/AdriaMG98/instagram-scheduler) | MIT | 0 | 2026-12-01 | Small CLI + MCP, zero deps | Reference: JSON queue, retry ladder (1, 2, 5, 10, 20 min), dry-run-by-default safety, pre-publish duplicate check | Reference | 1 commit. README states it has not been run against Meta's live servers |
| [mikusnuz/meta-mcp](https://github.com/mikusnuz/meta-mcp) | MIT | 38 | 2026-10-19 | MCP server (TypeScript) | Optional: interactive IG and Threads management from Claude Code (57 tools, Graph API v25.0) | S | Low adoption. Instagram and Threads, not Facebook Page publishing |
| [bmachek/social-mcp](https://github.com/bmachek/social-mcp) | GPL-3.0 | 1 | 2026-07-28 | MCP server (Python) | Nothing | n/a | GPL, 1 star |
| [fbsamples/reels_publishing_apis](https://github.com/fbsamples/reels_publishing_apis) | Meta sample license (GitHub: Other) | 79 | 2026-10-31 | Official sample apps | Reference: the canonical Reels upload sequence for FB Pages and IG | Reference | Sample code, not a library |

**Verdict: build it ourselves (about 150 lines).** The whole surface is a handful of `fetch` calls:

- Instagram image: `POST /{ig-user-id}/media` with `image_url`, then `POST /{ig-user-id}/media_publish`.
- Instagram carousel: one child container per item, one `media_type=CAROUSEL` parent, publish.
- Instagram reel: `media_type=REELS` with `video_url`, poll `status_code` until `FINISHED`, publish.
- Facebook Page: `POST /{page-id}/photos`, `/{page-id}/feed`, and the three-phase `/{page-id}/video_reels` upload.

Design notes that the reference repos agree on:

- Instagram fetches images itself from a public HTTPS URL. We already have that: serve the rendered asset from the Worker's static assets or R2.
- A D1 `posts` table (`id, platform, kind, payload_json, scheduled_at, status, attempts, remote_id, error`) plus the existing cron trigger replaces every scheduler app in this table.
- Poll container status before publishing reels and carousels. Split create and publish across cron ticks rather than sleeping inside one Worker invocation.
- Pin the Graph API version in one constant. Check the account's publishing quota with the `content_publishing_limit` edge rather than hardcoding a number (sources disagree on the figure).
- Use a system-user or long-lived Page token and alert on error code 190 (token invalid). Do not use browser automation or unofficial endpoints: both small repos warn that this gets accounts restricted.

---

## 2. Meta Marketing API: ad creation, management, reporting

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| **Meta Ads CLI** ([docs](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-cli/ads-cli-overview), [launch post](https://developers.facebook.com/blog/post/2026/04/29/introducing-ads-cli), PyPI package `meta-ads`, command `meta`) | Not verified. No public repo or license found | n/a | Launched 2026-04-29 | The whole tool. `meta ads campaign/adset/creative/ad create`, `meta ads insights get`, output as table, JSON or TSV, `--no-input` for unattended runs. New objects are created PAUSED by default | S | Official but possibly closed source. Needs Python 3.12+ (we have 3.13) and a system-user token. Do not confuse with the unaffiliated `meta-ads-cli` on PyPI |
| **Meta Ads MCP server** ([docs](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-overview), `https://mcp.facebook.com/ads`) | Hosted service, not a repo | n/a | Opened to any developer with own Meta app 2026-07-16 | Interactive use from Claude Code: reporting, create and edit campaigns/ad sets/ads, A/B tests, activity log | S | Hosted by Meta, beta terms and cost not stated in docs. Not suitable as the unattended path |
| [facebook/facebook-python-business-sdk](https://github.com/facebook/facebook-python-business-sdk) | Meta "Platform License" (custom, not OSI) | 1.6k | 2026-11-21 | Fallback for anything the CLI does not cover, in a local Python job | M | Large auto-generated SDK. Custom license |
| [facebook/facebook-nodejs-business-sdk](https://github.com/facebook/facebook-nodejs-business-sdk) | Meta "Platform License" (custom) | 627 | 2026-11-19 | Local Node jobs only | M | v27.0.0 depends on axios plus six other packages. Poor fit for a Worker bundle. Custom license |
| [pipeboard-co/meta-ads-mcp](https://github.com/pipeboard-co/meta-ads-mcp) | BUSL-1.1 (converts to Apache-2.0 on 2029-01-01) | 1.4k | 2026-12-01 | Optional MCP for campaigns, ad sets, ads, creatives, image upload, insights, targeting search | S | Not open source today. Vendor steers users to its hosted remote MCP. Whether local use is fully independent of a Pipeboard account is not confirmed |
| [byadsco/meta-ads-mcp](https://github.com/byadsco/meta-ads-mcp) | MIT | 31 | 2026-12-02 | Optional MIT alternative MCP (135 tools, TypeScript) | S | Low adoption, agency multi-tenant features we do not need |
| [attainmentlabs/meta-ads-mcp](https://github.com/attainmentlabs/meta-ads-mcp) | MIT | 20 | 2026-10-20 | Optional MIT alternative (Python) with a YAML-driven companion CLI | S | Low adoption |

**Verdict: adopt Meta's own Ads CLI for the scheduled local jobs, and the hosted Ads MCP for interactive sessions.** Both arrived in 2026 and make the third-party MCP servers largely redundant for a single ad account. Verify the CLI's license terms on install. For a nightly insights pull into D1, a direct `GET /act_{id}/insights` fetch (about 40 lines) is also fine and avoids any dependency.

---

## 3. Meta Conversions API from a Cloudflare Worker

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| [arbragaa/server-side-tracking-cloudflare](https://github.com/arbragaa/server-side-tracking-cloudflare) | MIT | 0 | 2026-10-01 | Reference: single `worker/src/index.js` with `/track/event` and `/track/webhook`, shared `event_id` for Pixel/CAPI dedup, SHA-256 of normalized user data, `fbp`/`fbc` pass-through, purchase event from a payment webhook, tests | Reference | 9 commits, README in Portuguese, logs unhashed PII to Supabase (do not copy that part) |
| [facebook/capi-param-builder](https://github.com/facebook/capi-param-builder) | Meta license (GitHub: Other) | 41 | 2026-11-05 | Reference: official rules for building `fbc` from `fbclid`, `fbp`, and client IP | Reference | Custom license, Node package pulls deps |
| [poms32/shopsignal](https://github.com/poms32/shopsignal) | MIT | 0 | 2026-11-29 | Reference only (Shopify-specific) | Reference | Shopify coupling |
| Meta Conversions API Gateway | n/a | n/a | n/a | Nothing | L | Runs on AWS or GCP, not Workers |
| facebook-nodejs-business-sdk `ServerEvent` | Custom | 627 | 2026-11-19 | Nothing | n/a | axios-based, not Worker friendly |

**Verdict: build it ourselves (about 80 lines).** No credible Worker library exists; every hit has zero stars. The implementation is one `fetch` to `POST /{pixel-id}/events`:

- Hash `em`, `ph`, `fn`, `ln` with `crypto.subtle.digest('SHA-256', …)` after trim and lowercase. Phone is digits only with country code.
- Do not hash `fbp`, `fbc`, `client_ip_address`, `client_user_agent`.
- Send `event_id` equal to the browser Pixel's `eventID` so Meta deduplicates.
- Fire `Purchase` from the Stripe webhook handler, with `fbp`/`fbc` carried through Checkout Session `metadata` or `client_reference_id`.
- Use `test_event_code` in staging, and check our hash against the test vectors in Meta's customer-information-parameters doc.

---

## 4. Branded social images and short vertical videos

### Images

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| Playwright screenshot of our own HTML templates | Apache-2.0 (already installed) | n/a | n/a | `page.setViewportSize` + `page.screenshot` at 1080x1080, 1080x1350, 1080x1920 | S | None. Full CSS, real fonts, inline SVG tiles |
| [vercel/satori](https://github.com/vercel/satori) | MPL-2.0 | 14.2k | 2026-12-03 | HTML/CSS subset to SVG, then resvg to PNG | S | CSS subset only (flexbox, no grid). MPL is file-level copyleft, fine as an unmodified dependency |
| [kvnang/workers-og](https://github.com/kvnang/workers-og) | MIT | 356 | 2025-06-12 | `ImageResponse` in the Worker for dynamic share cards. Accepts plain HTML strings via HTMLRewriter, so no React needed | S | Quiet since mid-2025. WASM adds bundle size. Satori's own image fetch fails silently on Workers, so embed images as base64 |
| [fineshopdesign/cf-wasm](https://github.com/fineshopdesign/cf-wasm) (`@cf-wasm/og` 0.5.0) | MIT (package.json; no root LICENSE detected) | 302 | 2026-10-28 | Same job as workers-og, more recently maintained | S | Same WASM and CPU limits |

**Verdict:** render the scheduled post images locally with Playwright (about 50 lines, and the same HTML templates can share CSS with the site). Only add `workers-og` or `@cf-wasm/og` if we want per-URL dynamic Open Graph cards served live from the Worker.

### Video

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | Apache-2.0 | 96.3k | 2026-12-05 | CLI `npx hyperframes render`: plain HTML compositions with `data-*` timing attributes and GSAP/CSS animation, rendered to MP4 through headless Chrome + FFmpeg. Ships a Claude Code skill | M | Needs Node 22.19+ (we have 26) and FFmpeg. CLI support on Windows is not explicitly documented (Studio app is). Vertical 1080x1920 is set per composition but no preset is documented. Young, fast-moving project. Cloud render and share features need a HeyGen login; local render does not appear to |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | Custom Remotion License | 77.9k | 2026-12-05 | React compositions rendered to MP4 | M | Not OSI. Free for individuals and for-profit organizations with up to three employees, company license beyond that; terms change slightly in v5. Requires React and a bundler, which is against our no-framework rule |
| FFmpeg slideshow script (ours) | n/a | n/a | n/a | PNG frames from Playwright + `ffmpeg -loop/-t/xfade` + audio track | S | Limited motion design |
| [mifi/editly](https://github.com/mifi/editly) | MIT | 5.7k | 2025-05-12 | Declarative JSON to video | M | Quiet since May 2025. Native dependencies are known to be awkward on Windows (not re-verified here) |
| [harry0703/MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) | MIT | 147.7k | 2026-12-03 | Nothing | L | Topic to stock-footage + TTS pipeline. Generic output, wrong fit for branded tile-based teaching content. Heavy Python app |
| [gyoridavid/short-video-maker](https://github.com/gyoridavid/short-video-maker) | MIT | 1.5k | 2026-12-01 | Nothing | n/a | Archived |

**Verdict:** start with the FFmpeg slideshow (about 40 lines) for the first Reels, and trial HyperFrames for animated pieces because it matches how we already author (plain HTML, no React). Remotion is the fallback if HyperFrames disappoints on Windows; its license is free at our size but it brings React.

---

## 5. PDFs and ebooks from Markdown

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| Playwright `page.pdf()` + our print CSS | Apache-2.0 (already installed) | n/a | n/a | Markdown to HTML (any small renderer), one print stylesheet, `@page` size and margins, inline SVG tiles | S to M | We own the design work. Table-of-contents page numbers need a polyfill or a second pass |
| [pagedjs/pagedjs](https://github.com/pagedjs/pagedjs) | MIT | 1.6k | 2026-11-14 | Polyfill for paged-media CSS in Chrome: running headers, page counters, `target-counter` TOC page numbers, named pages | S to M | Slower on long documents, occasional layout quirks with complex floats |
| [typst/typst](https://github.com/typst/typst) | Apache-2.0 | 57.8k | 2026-12-05 | Single-binary typesetter. Pandoc can emit Typst from Markdown. Best typography and speed of the group; good for dense cheat sheets and worksheets | M | A new markup language to template in. Community book templates on Typst Universe (bookly, min-book, orange-book and others) are academic or fiction oriented, and their licenses must be checked one by one |
| [Wandmalfarbe/pandoc-latex-template](https://github.com/Wandmalfarbe/pandoc-latex-template) (Eisvogel) | BSD-3-Clause | 7.3k | 2026-07-04 | Pandoc + LaTeX template | M | Needs a multi-gigabyte TeX install. Output looks like a technical report, not a designed consumer guide |
| [Kozea/WeasyPrint](https://github.com/Kozea/WeasyPrint) | BSD-3-Clause | 9.8k | 2026-12-04 | HTML/CSS to PDF in Python with good paged-media support and no browser | M | Pango/GTK native libraries are a known pain point on Windows. No JavaScript, limited flex/grid compared with Chrome |
| [simonhaenisch/md-to-pdf](https://github.com/simonhaenisch/md-to-pdf) | MIT | 2.0k | 2025-12-03 | Thin Markdown to Chrome PDF wrapper | S | Wraps Puppeteer; we would be adding a second browser driver to do what Playwright already does |
| [vivliostyle/vivliostyle-cli](https://github.com/vivliostyle/vivliostyle-cli) | AGPL-3.0 | 247 | 2026-12-05 | Nothing | n/a | AGPL |

**Verdict: build on what we have.** The guides are heavily visual (tile diagrams, callouts, cheat-sheet grids) and we already write HTML and CSS, so the shortest path is Markdown to HTML to `page.pdf()` with a print stylesheet, sharing the tile SVGs with the site. Add Paged.js only when a guide needs TOC page numbers or running chapter headers that Chrome's native print CSS cannot give us. Typst is the one alternative worth a half-day spike, specifically for one-page printable cheat sheets and worksheets.

---

## 6. Email drip engine on Workers + Resend + D1

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| [robconery/kolea](https://github.com/robconery/kolea) | MIT | 14 | 2026-12-03 | Reference: data model for sequences with day-based delays, three consent scopes (one series, newsletter, everything), consent re-checked just before each send, hard bounce or complaint stops all mail, Stripe sale attribution to the email that drove the click | Reference | Whole app, not a library: Hono + Drizzle + Tiptap + Bun, D1 + two R2 buckets + two Queues, requires Workers Paid. Single author, no releases |
| [djpardis/newsletter](https://github.com/djpardis/newsletter) | MIT | 1 | 2026-12-04 | Reference: double opt-in, list-unsubscribe, campaign send via Resend on Workers + D1 | Reference | 1 star, no sequences |
| [verygoodplugins/automail](https://github.com/verygoodplugins/automail) | MIT | 2 | 2025-10-14 | Reference: plain JavaScript waitlist on Workers + D1 + Resend | Reference | Inactive for a year |
| [alexmensch/feedmail](https://github.com/alexmensch/feedmail) | AGPL-3.0 | 0 | 2026-08-02 | Nothing (RFC 8058 one-click unsubscribe endpoint is worth reading) | n/a | AGPL |
| [resend/react-email](https://github.com/resend/react-email) | MIT | 20.0k | 2026-12-05 | Optional: author templates in JSX and pre-render them to static HTML strings at build time | S to M | Needs React and a build step. Overkill for five to eight plain emails |
| [knadh/listmonk](https://github.com/knadh/listmonk) (comparison) | AGPL-3.0 | 24.6k | 2026-12-05 | Nothing | L | Go binary + Postgres on a server. AGPL. No native drip sequences in core |
| [mdwt/mailshot](https://github.com/mdwt/mailshot) | MIT | 3 | 2026-09-15 | Nothing | n/a | AWS Step Functions + SES + DynamoDB |
| Resend Automations (hosted feature, launched 2026-04-13) | Not open source | n/a | n/a | Alternative to writing an engine: event-triggered sequences inside Resend, 10,000 automation runs free | S | Vendor lock-in for sequence logic; branching is condition-based only; purchase state lives in our D1 so we must push events to Resend |

**Verdict: build it ourselves (about 150 lines).** Two D1 tables and the existing cron trigger are the whole engine:

- `sequence_steps(sequence, step, delay_hours, subject, template)` in code or D1.
- `enrollments(email, sequence, step, next_send_at, status)`; the cron selects `next_send_at <= now AND status='active'`, sends through Resend, advances the step.
- Stop conditions checked at send time: unsubscribed, purchased (so buyers leave the sales sequence), bounced or complained (Resend webhook).
- Unsubscribe: HMAC-signed token link, plus `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers (RFC 8058) passed through Resend's `headers` field, with a `POST` endpoint that needs no login. Gmail and Yahoo bulk-sender rules expect this.
- Plain HTML template strings. Skip react-email until the template count justifies a build step.

Resend Automations is a legitimate zero-code alternative if we prefer to keep sequence logic out of the Worker.

---

## 7. Digital product delivery on Workers

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| [stripe-samples/stripe-node-cloudflare-worker-template](https://github.com/stripe-samples/stripe-node-cloudflare-worker-template) | MIT | 110 | 2026-04-15 | Reference: official pattern for `stripe-node` inside a Worker with a `/webhook` route and `STRIPE_WEBHOOK_SECRET` | Reference | Template uses the `stripe` npm package; we can avoid the dependency entirely |
| [mhart/aws4fetch](https://github.com/mhart/aws4fetch) | MIT | 895 | 2024-12-06 | SigV4 signer for R2 presigned URLs (the library Cloudflare's own docs use) | S | Only needed if the browser must download straight from R2's S3 endpoint. Stable but quiet |
| [upfilesh/worker](https://github.com/upfilesh/worker) | Not checked | n/a | n/a | Reference: Worker + R2 + KV paid file delivery | Reference | Uses Polar, not Stripe |
| JoeyTbuilds Stripe-to-email delivery tutorial | n/a | n/a | n/a | Reference only | Reference | Netlify, not Workers |

A GitHub search for "stripe cloudflare worker digital download" returned zero repositories. There is no off-the-shelf reference for our exact stack.

**Verdict: build it ourselves (about 120 lines), no dependencies.**

- Webhook verification: parse the `Stripe-Signature` header, compute HMAC-SHA256 of `"{t}.{rawBody}"` with `crypto.subtle`, constant-time compare, reject timestamps older than five minutes. About 25 lines. Read the raw body before any JSON parsing.
- On `checkout.session.completed`: upsert `purchases(session_id UNIQUE, email, product, created_at)` (idempotent on retries), email the download link through Resend, fire the CAPI `Purchase` event.
- Download link: `/dl/{product}?e={expiry}&s={hmac(product|email|expiry)}`. The Worker verifies and streams the PDF from the R2 binding. No S3 presigning and no aws4fetch needed, and the bucket stays private.
- Purchase lookup page: enter email, Worker emails fresh links for every purchase on file. Never show purchases directly in the browser from an email address alone.

---

## 8. Privacy-friendly funnel analytics and A/B testing on Workers/D1

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| [benvinegar/counterscale](https://github.com/benvinegar/counterscale) | MIT | 2.2k | 2026-10-04 | Pageview dashboard | S to M | Stores in Workers Analytics Engine, not D1: 90-day window, sampled, cannot join to our purchases. README documents no custom events or funnels. Installer requires macOS or Linux, and we are on Windows |
| [qiayue/pvuv.ai](https://github.com/qiayue/pvuv.ai) | MIT | 150 | 2026-11-03 | Full analytics on Workers + D1: UTM, custom events, goals, funnels with drop-off, revenue | M | v0.1.0, schema may change. Several Workers plus Queues and KV; Workers Paid is mandatory. Ships AdSense protection and AI-report code we do not need |
| [founderdata/founderdata](https://github.com/founderdata/founderdata) | MIT core, paid Pro | 5 | 2026-12-05 | Reference: ties each Stripe payment to the visit that produced it by passing a visitor id in Checkout metadata; daily-rotating hashed visitor ids, no cookies, no stored IPs | Reference | 5 stars. Hono + React dashboard. Open-core |
| [writerslogic/facet](https://github.com/writerslogic/facet) | AGPL-3.0 | 5 | 2026-11-30 | Nothing (cookieless analytics + A/B + funnels on Workers/D1) | n/a | AGPL |
| [YuriCrystal/relay](https://github.com/YuriCrystal/relay) | MIT | 72 | 2026-06-24 | Reference: link shortener with cookieless conversion tracking on Workers + D1 (useful pattern for per-post tracked links) | Reference | Small project |
| Cloudflare docs A/B example and `create-cloudflare` `ab-test.ts` | Cloudflare docs / MIT-style template | n/a | n/a | The 20-line pattern: assign a bucket cookie, serve the variant | S | None |
| Plausible, Umami (comparison) | AGPL-3.0, MIT | n/a | n/a | Nothing | L | Need a server and a database |

**Verdict: build it ourselves (about 120 lines).** Our funnel has five steps (landing view, checkout click, purchase, download, email click), and the value is in joining them to `purchases` in the same D1 database, which no hosted-style tracker gives us.

- `events(ts, visitor, name, path, utm_source, utm_campaign, variant, session_id)`.
- Visitor id: SHA-256 of a daily salt + IP + user agent, never stored raw (the pattern FounderData and Plausible use), so no cookie banner is needed for analytics.
- A 15-line beacon script (`navigator.sendBeacon`) for pageviews and CTA clicks; server-side events from the Stripe webhook.
- A/B: the Worker assigns `variant` from a hash of the visitor id, swaps headline or price block with `HTMLRewriter`, and records the variant on every event. Compare conversion per variant with one SQL query.
- Pass the visitor id and UTM fields into Stripe Checkout `metadata` so revenue attributes to the ad or post that produced it.
- Watch the D1 free-tier write quota (100,000 rows written per day) if ad traffic grows.

---

## 9. American Mahjong assets

### Tile art

| Candidate | License | Stars | Last push | Contents | Effort | Risks |
|---|---|---|---|---|---|---|
| **Joker & Bloom free tiles** ([jokerandbloom.com/free/tiles](https://jokerandbloom.com/free/tiles/); unchanged copy with LICENSE mirrored in [brianAckermann/AmMaJo](https://github.com/brianAckermann/AmMaJo/tree/main/dist/assets/joker-bloom)) | MIT (c) 2026 Joker & Bloom. Site states free for things you sell; credit appreciated, not required | n/a (site download; mirror repo has 0 stars) | Mirror pushed 2026-11-12 | 44 SVG + PNG faces per style: bams, craks, dots 1 to 9, four winds, three dragons, **eight flowers, joker**, back. Six styles: Garden (traditional), Clear (large numerals for learners), Ink (one-color for cheap printing), Blush, Night, Contrast (color-blind safe) | S | Distributed from a small 2026 website, not a GitHub repo: no history to judge provenance. Keep the LICENSE file with the assets and archive the ZIPs we use. Seasons are not separate tiles (American sets treat all eight as flowers, so this is correct for our use) |
| [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) | CC0 1.0 (README: "All assets are in the public domain") | 623 | 2024-06-15 | 40 SVGs per variant (Regular, Black): suits, winds, dragons, red fives, Front, Back, Blank. **No flowers, no jokers** (verified from the file list) | S | Riichi styling: no Arabic numerals on character tiles and no wind letters, which American learners rely on. Blank.svg is a usable base for drawing our own joker and flowers |
| [johnmorrisdotca/jarajara](https://github.com/johnmorrisdotca/jarajara) (`@johnmorrisdotca/jarajara`) | MIT, original art | 0 | 2026-12-05 | 42 faces as SVG strings via `tileSvg()`: suits, winds, dragons, four flowers, four seasons. **No joker** | S | 0 stars, single author. Chinese-set layout |
| Wikimedia Commons, Cangjie6 set ([category](https://commons.wikimedia.org/wiki/Category:SVG_Oblique_illustrations_of_Mahjong_tiles), joker: [MJj1-.svg](https://commons.wikimedia.org/wiki/File:MJj1-.svg)) | CC BY-SA 4.0 | n/a | 2019 | 549 SVG files including a joker (百搭), flowers and many variants | S | Share-alike plus mandatory attribution. Awkward inside a paid PDF: adapted artwork must carry the same license. Avoid for product pages; acceptable for social posts with credit |
| [zddd312/mahjong-tiles](https://github.com/zddd312/mahjong-tiles) | Custom (M+ font style terms, GitHub: Other) | 1 | 2026-09-07 | 42 flat PNGs with flowers and seasons, 17 SVG sources. No joker, no back | S | Non-standard license text, derived from two upstream sources |
| [lietxia/mahjong_graphic](https://github.com/lietxia/mahjong_graphic) | Custom, "free for commercial use" | 153 | not checked | Riichi vector set | S | Riichi only, license wording informal |
| [perthmahjongsoc/mahjong-tiles-svg](https://github.com/perthmahjongsoc/mahjong-tiles-svg) | CC-BY-SA-4.0 | 6 | 2023-11-20 | Minified SVG tiles | S | Share-alike |
| [WarL0ckNet/tile-art](https://github.com/WarL0ckNet/tile-art) | GPL-3.0 | 27 | 2019-04-19 | SVG tiles | n/a | GPL |

**Verdict:** adopt the Joker & Bloom set as the house tile art. It is the only permissively licensed set found that is drawn for American Mahjong and includes the joker and all eight flowers, and the Clear and Ink styles map directly onto beginner guides and printable cheat sheets. Keep FluffyStuff (CC0) as the zero-risk fallback and as a base tile for any custom art.

### Fonts and Unicode

- The Unicode Mahjong Tiles block (U+1F000 to U+1F02B) contains the suits, winds, dragons, four flowers, four seasons, a joker (U+1F02A) and a tile back (U+1F02B).
- Noto Sans Symbols 2 (OFL-1.1) lists the Mahjong Tiles block in its coverage. Per-glyph presence of the joker was not confirmed; check the glyph before relying on it.
- Font glyphs render small and inconsistently across devices and in email clients. Use inline SVG or PNG for anything a customer sees; treat Unicode as a convenience for alt text and plain-text email.
- [rutopio/mahjong-font](https://github.com/rutopio/mahjong-font) (MIT, 31 stars, 2026-11-24) and [kfarwell/Mahjong-Colored](https://github.com/kfarwell/Mahjong-Colored) (no license file, 2021) are riichi-only and have no flowers or jokers.

### Rules, quiz and practice engines

About 63 GitHub repositories match "american mahjong". Nearly all have 0 to 6 stars and no license, so they cannot be reused. The licensed ones:

| Candidate | License | Stars | Last push | What we would take | Risks |
|---|---|---|---|---|---|
| [ClaysonIO/american-mahjong](https://github.com/ClaysonIO/american-mahjong) | MIT | 0 | 2026-10-11 | Reference: zero-dependency ES modules; `js/card.js` holds an **original practice card** in a compact text notation (for example `FF 2026a 2026b DDDDc`) with tests that every hand has 14 tiles and is buildable from one set; Charleston, calls, joker swaps, scoring | 6 commits, single author |
| [whelanh/omarchy-american-mahjong-game](https://github.com/whelanh/omarchy-american-mahjong-game) | MIT | 0 | 2026-12-02 | Reference: three dependency-free engine files that run in browser and Node, plain-text `.card` format with an original 52-hand card, bots, coach, simulator | 11 commits. UI is three.js, which we do not need |
| [brianAckermann/AmMaJo](https://github.com/brianAckermann/AmMaJo) | Unlicense | 0 | 2026-11-12 | Reference: plain-JS hand-shaping practice loop (deal, Charleston, 25 draw/discard rounds), localStorage progress | 11 commits, no tests |
| [EpicOrange/riichi_advanced](https://github.com/EpicOrange/riichi_advanced) | AGPL-3.0 | 81 | 2026-12-05 | Nothing (has an American ruleset document) | AGPL, Elixir server |
| francisling07/mahjong-steps-preview, timkindberg/mahjong-card, wenjon/mahjong-nmjl, pauls-gh/mahjong and others | No license | 1 to 6 | various | Nothing | No license means all rights reserved |

**Legal note that shapes the product:** the National Mah Jongg League card is copyrighted and changes every year. Both MIT engines above explicitly ship their own original cards for this reason. Our guides, quizzes and social posts should teach categories and patterns (2468, like numbers, consecutive runs, winds and dragons, quints, singles and pairs) with our own example hands, and tell readers to buy the current card, rather than reproduce NMJL hands.

**Verdict:** build our own small quiz/practice engine (a hand-notation parser, a "which category is this hand" quiz, a Charleston passing drill) and borrow the card-notation idea from the two MIT repos. A lead-magnet practice tool on the site is a realistic one-to-two-day build on top of the Joker & Bloom SVGs.

---

## 10. Content factory and AI marketing agent repos

| Candidate | License | Stars | Last push | What we would take | Effort | Risks |
|---|---|---|---|---|---|---|
| [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | MIT | 64.6k | 2026-12-05 | Selected skills only: `social`, `ad-creative`, `ads`, `emails`, `lead-magnets`, `offers`, `pricing`, `copywriting`, `conversion-tracking`, `ab-testing`, `launch`. Install per skill with `npx skills add coreyhaines31/marketingskills --skill <name>` | S | SaaS/B2B bias in the examples; needs a short product-context file for a consumer hobby audience. Skills are prompts, so quality depends on our brief. Overlaps with marketing skills already installed locally, so install only the gaps |
| [AgriciDaniel/claude-ads](https://github.com/AgriciDaniel/claude-ads) | MIT | 11.6k | 2026-12-02 | Meta Ads audit and reporting: scored controls, creative-fatigue detection, MER and nCAC math, works from Ads Manager CSV exports. Read-only by default with draft-only launch and optimize plans | S | Full runtime wants a hash-locked Python venv (CPython 3.11 to 3.13). It audits and plans; it does not replace the Ads CLI for creating ads |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) skill | Apache-2.0 | 96.3k | 2026-12-05 | The `/hyperframes` Claude Code skill for authoring video compositions (see section 4) | S | Same as section 4 |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | No license detected | 8.8k | 2026-12-02 | Only if we choose Remotion | S | No license file; Remotion license applies to the runtime |
| [anthropics/skills](https://github.com/anthropics/skills) | No single SPDX license detected (per-skill terms) | 204.8k | 2026-12-04 | Document skills (pdf, docx, xlsx) are already available in this environment | n/a | Check per-skill license before redistributing |
| [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) "agentic" surfaces | AGPL-3.0 | 43.1k | 2026-12-04 | Nothing | L | See section 1 |
| marcolang/marketing-skills, hyperfx-ai/marketing-skills | not checked | 60, 29 | n/a | Nothing | n/a | Low adoption, superseded by the above |

**Verdict:** the credible reusable layer here is skills, not agent frameworks. Use `marketingskills` for the writing side (post ideas, ad angles, email sequence copy) and `claude-ads` for a weekly ad-account review. The factory loop itself (pick topic, render image, queue post, report results) is our own D1 queue and cron, not an agent repo.

---

## Ranked shortlist: what to actually pull in (8)

| # | Item | License | Component we take | Effort |
|---|---|---|---|---|
| 1 | [Joker & Bloom tiles](https://jokerandbloom.com/free/tiles/) (mirror: [AmMaJo/dist/assets/joker-bloom](https://github.com/brianAckermann/AmMaJo/tree/main/dist/assets/joker-bloom)) | MIT | American tile SVG/PNG sets with joker and eight flowers, six styles. House tile art for PDFs, site, posts, ads | S |
| 2 | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | MIT | Hand-picked skills: `social`, `ad-creative`, `ads`, `emails`, `lead-magnets`, `offers`, `pricing` | S |
| 3 | Meta Ads CLI (PyPI `meta-ads`, [docs](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-cli/ads-cli-overview)) plus hosted Ads MCP | Official; license not verified, no public repo found | Ad creation (PAUSED by default) and insights from local scheduled jobs; MCP for interactive work | S |
| 4 | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | Apache-2.0 | HTML-to-MP4 renderer and its Claude Code skill for vertical Reels | M |
| 5 | [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) | CC0 | Fallback tile art and blank base tile for custom artwork | S |
| 6 | [AgriciDaniel/claude-ads](https://github.com/AgriciDaniel/claude-ads) | MIT | Meta ads audit and weekly reporting skill | S |
| 7 | [pagedjs/pagedjs](https://github.com/pagedjs/pagedjs) | MIT | Paged-media polyfill, only when a guide needs TOC page numbers or running headers | S to M |
| 8 | [kvnang/workers-og](https://github.com/kvnang/workers-og) or [@cf-wasm/og](https://github.com/fineshopdesign/cf-wasm) | MIT | Dynamic share-card images in the Worker, only if we want per-URL Open Graph images | S |

Items 7 and 8 are conditional: do not install them until the need is real.

Worth a half-day spike but not on the list: [typst/typst](https://github.com/typst/typst) (Apache-2.0) for one-page printable cheat sheets.

## Read for the pattern, do not depend on

- [robconery/kolea](https://github.com/robconery/kolea) (MIT): sequence and consent-scope data model.
- [arbragaa/server-side-tracking-cloudflare](https://github.com/arbragaa/server-side-tracking-cloudflare) (MIT): CAPI from a Worker with Pixel dedup.
- [stripe-samples/stripe-node-cloudflare-worker-template](https://github.com/stripe-samples/stripe-node-cloudflare-worker-template) (MIT): Stripe webhook in a Worker.
- [ralphcrisostomo/n8n-nodes-meta-publisher](https://github.com/ralphcrisostomo/n8n-nodes-meta-publisher) (MIT) and [fbsamples/reels_publishing_apis](https://github.com/fbsamples/reels_publishing_apis): create, poll, publish for IG and FB.
- [AdriaMG98/instagram-scheduler](https://github.com/AdriaMG98/instagram-scheduler) (MIT): queue, retry ladder, dry-run safety.
- [founderdata/founderdata](https://github.com/founderdata/founderdata) (MIT core): attributing Stripe revenue to the originating visit.
- [ClaysonIO/american-mahjong](https://github.com/ClaysonIO/american-mahjong) and [whelanh/omarchy-american-mahjong-game](https://github.com/whelanh/omarchy-american-mahjong-game) (MIT): original-card notation and validation tests.

## Build ourselves (each roughly 40 to 150 lines of plain JS in the Worker or a local job)

1. **Facebook Page + Instagram publisher and scheduler**: D1 `posts` queue, cron, Graph API fetch calls, container polling. About 150 lines.
2. **Meta Conversions API sender**: SHA-256 with `crypto.subtle`, `event_id` dedup, fired from the Stripe webhook. About 80 lines.
3. **Email drip engine and unsubscribe**: `enrollments` table, cron sender via Resend, RFC 8058 one-click headers, HMAC unsubscribe tokens, stop-on-purchase. About 150 lines.
4. **Purchase and delivery**: Stripe signature verification with Web Crypto, idempotent `purchases` insert, HMAC-signed expiring download route streaming from R2, re-send-my-links page. About 120 lines.
5. **Funnel analytics and A/B testing**: `events` table, 15-line beacon, cookieless daily-hash visitor id, `HTMLRewriter` variant swap, UTM and visitor id into Stripe metadata. About 120 lines.
6. **Social image renderer**: Playwright screenshots of HTML templates at 1080x1080, 1080x1350, 1080x1920. About 50 lines.
7. **PDF builder**: Markdown to HTML to `page.pdf()` with a print stylesheet. About 60 lines plus the CSS design work.
8. **Reel slideshow fallback**: Playwright frames plus an FFmpeg command. About 40 lines.
9. **American Mahjong quiz/practice engine with our own example hands**: required for copyright reasons, not just convenience.
10. **Nightly ad insights pull into D1**: one Graph API call, about 40 lines (or the Ads CLI with JSON output).

## Skip

- Postiz (AGPL, server stack), Mixpost (Instagram is paid Pro, Laravel server), n8n (server, fair-code license), listmonk (AGPL, Postgres server), Plausible and vivliostyle and feedmail and facet (AGPL).
- pipeboard meta-ads-mcp: BUSL-1.1 and now redundant next to Meta's own CLI and MCP.
- facebook-nodejs-business-sdk inside the Worker: axios-based, custom license.
- Counterscale: no custom events or funnels, Analytics Engine storage, installer does not support Windows.
- MoneyPrinterTurbo and other topic-to-stock-footage generators: wrong output for a tile-teaching brand.
- Eisvogel/LaTeX: heavy install, technical-report look.
- Any American Mahjong repo without a license file, and anything that embeds NMJL card hands.

## Items not fully verified

- Meta Ads CLI: no public source repository or license text was found; treat as a proprietary official tool until checked at install time.
- HyperFrames: CLI behavior on Windows and a 1080x1920 preset are not documented on the repo page; confirm in a spike.
- Joker & Bloom: license confirmed on the site and in the mirrored LICENSE file (MIT, 2026), but the publisher has no public track record. Archive the downloaded ZIPs and LICENSE.
- Instagram daily publishing quota: sources quote different figures; read it from the API.
- Noto Sans Symbols 2 joker glyph (U+1F02A): block coverage confirmed, individual glyph not.
- editly on Windows and WeasyPrint on Windows: difficulty stated from general experience, not re-tested.
- Chrome's native print CSS may cover page numbers and running headers without Paged.js; check before adding the dependency.
- Star counts and push dates are a snapshot from 2026-12-05.
