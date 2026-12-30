// Vercel build step: copy only the public pages and their files into public/.
// The server code, the seed data and the secrets never end up among the static files.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public");
const items = ["index.html", "admin.html", "admin.webmanifest", "admin-sw.js", "tableau-de-chasse.html", "favicon.ico", "css", "js", "assets"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const item of items) {
  const from = path.join(root, item);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(out, item), { recursive: true });
}
console.log(`[build] ${items.length} items copied to public/`);
