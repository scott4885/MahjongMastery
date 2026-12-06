# winningatmahjong.shop (Mahjong Mastery)

Digital American Mahjong guides, sold from one Cloudflare Worker: site, Stripe Checkout, signed
downloads, email through Resend, social post queue, funnel analytics.

- How it runs and how to change it: [docs/FACTORY.md](docs/FACTORY.md)
- What exists and what proves it works: [FEATURE_MAP.md](FEATURE_MAP.md)
- Research behind the funnel: [docs/research/](docs/research/)

## Quick start

```
npm install
npm run build:products     # products/src/*.md -> site/_protected/*.pdf (needs Chrome or Edge, Python with PyMuPDF for previews)
npm run build:social       # social/posts.json -> site/social/*.png
npm run deploy             # checks, wrangler deploy, smoke test on the live site
```

Cloudflare credentials are read from `~/Documents/Workspaces/.env`. `ADMIN_TOKEN` and
`DOWNLOAD_SECRET` for the local tools are in `.dev.vars` (gitignored). Stripe and Resend keys exist
only as Worker secrets.

## Layout

```
src/         worker.js (routes, Store Durable Object, cron), catalog.js (prices, offers), emails.js
site/        pages and assets; site/_protected/ holds the paid files and is never served directly
products/    guide sources (Markdown), FORMAT.md, RULES.md
social/      posts.json
ads/         creative.json
tools/       build, deploy, smoke test, post queue, Meta ads
art/         tiles/: the Mahjong Mastery tile set (built by tools/gen-tiles.mjs)
vendor/      Joker & Bloom tile artwork (MIT), source of the crak and wind glyphs in art/tiles/
docs/        factory playbook, research, weekly reviews
```

This repo is public, so paid content is not in it: `site/_protected/` and the paid guide sources in
`products/src/` exist only on disk (see `.gitignore`). Back that folder up. `npm run build:products`
rebuilds every PDF from the sources.

Folders left from the earlier Netlify and droplet versions (`netlify/`, `server.js`, `Dockerfile`,
`email-drip-cron.js`, `generate_courses.js`, `content/`, `email-sequences/`, `social-media/`,
`legacy-images/`) are not used by the Worker.

Mahjong Mastery is not affiliated with or endorsed by the National Mah Jongg League.
