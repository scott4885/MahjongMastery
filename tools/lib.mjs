// Shared helpers for the tools in this folder.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const PROD = "https://winningatmahjong.shop";

function parseEnvFile(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

// Worker secrets used by local tools (ADMIN_TOKEN, DOWNLOAD_SECRET). Never printed.
export const devVars = () => parseEnvFile(join(ROOT, ".dev.vars"));

// Cloudflare credentials for wrangler, read from the one shared key file.
export function cloudflareEnv() {
  const all = parseEnvFile(join(homedir(), "Documents", "Workspaces", ".env"));
  const env = {};
  for (const k of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]) if (all[k]) env[k] = all[k];
  return env;
}

export function baseUrl(argv = process.argv.slice(2)) {
  const a = argv.find((x) => /^https?:\/\//.test(x));
  return (a || process.env.SITE_URL || PROD).replace(/\/$/, "");
}

export async function admin(base, path, { method = "GET", body } = {}) {
  const token = devVars().ADMIN_TOKEN;
  if (!token) throw new Error("ADMIN_TOKEN missing from .dev.vars");
  const res = await fetch(`${base}/api/admin/${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!res.ok) throw new Error(`admin ${path}: ${res.status} ${text.slice(0, 300)}`);
  return data;
}
