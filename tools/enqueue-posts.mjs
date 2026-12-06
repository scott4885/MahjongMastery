// enqueue-posts.mjs: put social/posts.json into the Worker's publishing queue (Facebook + Instagram).
// Usage: node tools/enqueue-posts.mjs [base-url] [--dry]
// Safe to re-run: the queue ignores a slug it already has. The Worker publishes one post per
// platform per day once META_PAGE_TOKEN is set, so the schedule time only fixes the order.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, PROD, baseUrl, admin } from "./lib.mjs";

const base = baseUrl();
const dry = process.argv.includes("--dry");
const posts = JSON.parse(readFileSync(join(ROOT, "social", "posts.json"), "utf8"));
const start = Math.floor(Date.now() / 1000);

const rows = [];
posts.forEach((p, i) => {
  if (!existsSync(join(ROOT, "site", "social", `${p.slug}.png`))) throw new Error(`no image for ${p.slug}: run npm run build:social`);
  const caption = [p.caption, p.hashtags].filter(Boolean).join("\n\n");
  // Images are always served from production: Meta fetches them from a public URL.
  const image_url = `${PROD}/social/${p.slug}.png`;
  for (const platform of ["facebook", "instagram"]) rows.push({ slug: `${platform}-${p.slug}`, platform, caption, image_url, scheduled_at: start + i * 86400 });
});

if (dry) {
  console.log(`${rows.length} rows would be queued on ${base} (${posts.length} posts x 2 platforms)`);
} else {
  const r = await admin(base, "posts", { method: "POST", body: rows });
  console.log(`queued ${r.added} new of ${rows.length} on ${base}`);
}
