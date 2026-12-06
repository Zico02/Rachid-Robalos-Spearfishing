// One-time move of what is on this computer into Supabase:
//   - server/data/db.json  → the rr_docs table (reservations, closed days, catch board, best catches)
//   - server/uploads/*     → the "uploads" storage bucket (and the photo links are updated)
// Run it once, after supabase/schema.sql, with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env:
//   npm run migrate
// It is safe to run again: rows are replaced by id, nothing is duplicated.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// the project address, with or without a trailing "/rest/v1/"
const URL_ = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const BUCKET = process.env.SUPABASE_BUCKET || "uploads";
if (!URL_ || !KEY) { console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are missing in .env"); process.exit(1); }

const dbFile = path.join(root, "server", "data", "db.json");
const data = fs.existsSync(dbFile)
  ? JSON.parse(fs.readFileSync(dbFile, "utf8"))
  : { reservations: [], blockedDays: [], fish: JSON.parse(fs.readFileSync(path.join(root, "data", "fish.json"), "utf8")), bestCatches: JSON.parse(fs.readFileSync(path.join(root, "data", "best-catches.json"), "utf8")) };

const headers = (extra = {}) => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, ...extra });
async function call(pathname, opts = {}) {
  const res = await fetch(URL_ + pathname, { ...opts, headers: headers(opts.headers) });
  if (!res.ok) throw new Error(`${opts.method || "GET"} ${pathname.split("?")[0]} → ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}
const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif" };

// 1) photos uploaded from the captain's area
const upDir = path.join(root, "server", "uploads");
const moved = new Map();
for (const name of fs.existsSync(upDir) ? fs.readdirSync(upDir) : []) {
  const type = TYPES[path.extname(name).toLowerCase()];
  if (!type) continue;
  await call(`/storage/v1/object/${BUCKET}/${name}`, { method: "POST", headers: { "Content-Type": type, "x-upsert": "true" }, body: fs.readFileSync(path.join(upDir, name)) });
  moved.set(`uploads/${name}`, `${URL_}/storage/v1/object/public/${BUCKET}/${name}`);
}
console.log(`photos: ${moved.size} uploaded to the "${BUCKET}" bucket`);

// 2) the data, with the photo links pointing to the bucket
const fix = (item) => (item.image && moved.has(item.image) ? { ...item, image: moved.get(item.image) } : item);
const KEYS = { reservations: "id", blockedDays: "date", fish: "id", bestCatches: "id" };
for (const [coll, key] of Object.entries(KEYS)) {
  const rows = (data[coll] || []).map(fix).map((d) => ({ coll, id: String(d[key]), data: d }));
  for (let i = 0; i < rows.length; i += 200) {
    await call("/rest/v1/rr_docs?on_conflict=coll,id", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows.slice(i, i + 200)) });
  }
  console.log(`${coll}: ${rows.length}`);
}
await call("/rest/v1/rr_docs?on_conflict=coll,id", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ coll: "meta", id: "seeded", data: { at: new Date().toISOString(), by: "migrate" } }]) });
console.log("done: Supabase now has everything that was on this computer.");
