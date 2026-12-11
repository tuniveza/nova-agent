// A tree of web files served over the live site, the way live serves its own (ns CLAUDE.md 2e, 2f).
//   WEB_ROOT: the tree (default: this folder's web/). Two layouts:
//     - this project's web/ (agent/chat.html is live's agent/index.html, agent/assets/X is live's agent/X);
//     - live's own layout, as scripts/deploy-trees.sh builds the before and after trees (a .live-layout file in it).
//   A file the tree doesn't have comes from live, as it would for anyone.
// Each file is sent with the headers live sends for it (Cache-Control, its CSP, Content-Type…), read from live once
// (HEADERS_DIR keeps them for every check in a run), never "no-store": so a page served from a tree caches,
// re-uses and re-downloads exactly as on live, and a before tree and an after tree are served identically.
// (A file live doesn't have yet gets what live sends for its kind of file.) A tree in live's layout never changes
// during a run, so its files are served from memory.
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { extname, join, resolve } from "node:path";
import type { BrowserContext, Route } from "playwright";
import { NA, base } from "./looks";

export const DIRS = ["shared", "portal", "agent", "calendar", "notes", "board", "index", "quests", "fixer", "computer", "observatory", "console", "lossless", "invoicer", "contracts", "phone", "nova-fixer"];
export const webRoot = () => resolve(process.env.WEB_ROOT || join(NA, "web"));
const TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".mp3": "audio/mpeg", ".ogg": "audio/ogg",
};
// (what goes with the bytes, not with the file: never copied)
const DROP = /^(content-length|content-encoding|transfer-encoding|connection|keep-alive|etag|last-modified|set-cookie|date|age|alt-svc|accept-ranges|cf-cache-status|via|server)$/i;

// The file in the tree for a live address, or null
export function fileFor(root: string, pathname: string): string | null {
  let file = decodeURIComponent(pathname).replace(/^\/+/, "");
  if (file.includes("..")) return null;
  if (!existsSync(join(root, ".live-layout"))) {
    if (file === "agent/" || file === "agent/index.html") file = "agent/chat.html";
    else if (file.startsWith("agent/") && !file.slice(6).includes("/") && existsSync(join(root, "agent/assets", file.slice(6)))) file = "agent/assets/" + file.slice(6);
  }
  if (file === "" || file.endsWith("/")) file += "index.html";
  const path = join(root, file);
  try { return statSync(path).isFile() ? path : null; } catch { return null; }
}

const mem = new Map<string, Record<string, string>>();
const hdir = process.env.HEADERS_DIR ? resolve(process.env.HEADERS_DIR) : "";
const keyOf = (k: string) => createHash("sha1").update(k).digest("hex").slice(0, 20);
function remembered(k: string) {
  if (mem.has(k)) return mem.get(k)!;
  if (hdir) try { const h = JSON.parse(readFileSync(join(hdir, keyOf(k) + ".json"), "utf8")); mem.set(k, h); return h; } catch {}
  return null;
}
function remember(k: string, h: Record<string, string>) {
  mem.set(k, h);
  if (hdir) try { mkdirSync(hdir, { recursive: true }); const f = join(hdir, keyOf(k) + ".json"); writeFileSync(f + "." + process.pid, JSON.stringify(h)); renameSync(f + "." + process.pid, f); } catch {}
}
// Live's headers for this address. Pages are asked for one by one (each has its own CSP); everything else that's a
// plain file is served alike by live's file server, so the first answer for that kind of file (.js, .css…) is used
// for all of them, which keeps the checks from going to the server for every script.
async function liveHeaders(route: Route, pathname: string, path: string): Promise<Record<string, string>> {
  const ext = extname(path).toLowerCase();
  const k = ext === ".html" ? "page " + pathname : "kind " + ext;
  const got = remembered(k);
  if (got) return got;
  const res = await route.fetch({ maxRedirects: 0 }).catch(() => null);
  const h = res ? res.headers() : {};
  const type = String(h["content-type"] || "");
  // (live answers an address it doesn't have with 200 text/plain: not a file of this kind)
  const real = res && res.status() < 300 && (!TYPES[ext] || type.split(";")[0].trim() === TYPES[ext].split(";")[0].trim());
  if (!real) {
    // (live doesn't have this one yet: what live's file server sends for any file; a new page has no CSP yet)
    return { "content-type": TYPES[ext] || "application/octet-stream", "cache-control": "public, max-age=0, must-revalidate", "x-content-type-options": "nosniff", vary: "Accept-Encoding" };
  }
  const keep: Record<string, string> = Object.fromEntries(Object.entries(h).filter(([n]) => !DROP.test(n))) as Record<string, string>;
  remember(k, keep);
  return keep;
}

// (a before or after tree never changes during a run: its files are read once and served from memory)
const bodies = new Map<string, Buffer>();
export function makeServe(root = webRoot()) {
  const fixed = existsSync(join(root, ".live-layout"));
  const body = (path: string) => { if (!fixed) return readFileSync(path); let b = bodies.get(path); if (!b) bodies.set(path, (b = readFileSync(path))); return b; };
  return async (route: Route) => {
    const u = new URL(route.request().url());
    const path = u.origin === base ? fileFor(root, u.pathname) : null;
    if (!path || !["GET", "HEAD"].includes(route.request().method())) return route.fallback();
    const headers = await liveHeaders(route, u.pathname, path);
    return route.fulfill({ status: 200, body: body(path), headers });
  };
}
// Every address under the suite's folders, served from the tree
export async function routeLocal(ctx: BrowserContext, root = webRoot()) {
  const serve = makeServe(root);
  await ctx.route((url) => url.origin === base && DIRS.includes(url.pathname.split("/")[1]), serve);
}
