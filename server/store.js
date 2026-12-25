// Storage layer: the same small API on top of two back ends.
//  - Supabase (when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set): one "rr_docs" table
//    (coll, id, data jsonb) and a public storage bucket for the photos. Used in production (Vercel).
//  - A JSON file on disk (server/data/db.json) + server/uploads/ otherwise. Used on your own computer.
// The server only talks to this file, so nothing else needs to know where the data lives.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED = {
  fish: path.join(__dirname, "..", "data", "fish.json"),
  bestCatches: path.join(__dirname, "..", "data", "best-catches.json"),
};

// the project address, with or without a trailing "/rest/v1/"
const URL_ = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const BUCKET = process.env.SUPABASE_BUCKET || "uploads";
const TABLE = "rr_docs";

export const mode = URL_ && KEY ? "supabase" : "file";
// each collection is a list of objects with one key field
const KEYS = { reservations: "id", fish: "id", blockedDays: "date", bestCatches: "id", meta: "id" };
const keyOf = (coll, item) => String(item[KEYS[coll]]);

/* ------------------------------------------------------------------ Supabase */
const headers = (extra = {}) => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, ...extra });
async function sb(pathname, opts = {}) {
  const res = await fetch(URL_ + pathname, { ...opts, headers: headers(opts.headers), signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`supabase_${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}
const rest = (q) => `/rest/v1/${TABLE}${q}`;

const supa = {
  async all(coll) {
    const out = [];
    // PostgREST returns at most 1000 rows per call: read page after page
    for (let from = 0; ; from += 1000) {
      const res = await sb(rest(`?coll=eq.${coll}&select=data&order=id`), { headers: { Range: `${from}-${from + 999}`, "Range-Unit": "items" } });
      const rows = await res.json();
      out.push(...rows.map((r) => r.data));
      if (rows.length < 1000) return out;
    }
  },
  async putMany(coll, items) {
    if (!items.length) return;
    await sb(rest("?on_conflict=coll,id"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(items.map((data) => ({ coll, id: keyOf(coll, data), data }))),
    });
  },
  async del(coll, key) {
    await sb(rest(`?coll=eq.${coll}&id=eq.${encodeURIComponent(key)}`), { method: "DELETE", headers: { Prefer: "return=minimal" } });
  },
  // first start on an empty database: the catch board and the best catches come from the repo's seed files
  async seed() {
    const done = await (await sb(rest("?coll=eq.meta&id=eq.seeded&select=id"))).json();
    if (done.length) return;
    for (const coll of ["fish", "bestCatches"]) {
      const have = await (await sb(rest(`?coll=eq.${coll}&select=id&limit=1`))).json();
      if (!have.length) await supa.putMany(coll, JSON.parse(fs.readFileSync(SEED[coll], "utf8")));
    }
    await sb(rest("?on_conflict=coll,id"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify([{ coll: "meta", id: "seeded", data: { at: new Date().toISOString() } }]),
    });
  },
  async saveUpload(buffer, filename, contentType) {
    await sb(`/storage/v1/object/${BUCKET}/${filename}`, { method: "POST", headers: { "Content-Type": contentType, "x-upsert": "true", "Cache-Control": "public, max-age=31536000" }, body: buffer });
    return `${URL_}/storage/v1/object/public/${BUCKET}/${filename}`;
  },
  async removeUpload(url) {
    const prefix = `${URL_}/storage/v1/object/public/${BUCKET}/`;
    if (!String(url).startsWith(prefix)) return;
    await sb(`/storage/v1/object/${BUCKET}/${url.slice(prefix.length)}`, { method: "DELETE" }).catch(() => {});
  },
};

/* ------------------------------------------------------------------ JSON file */
const UPLOADS = path.join(__dirname, "uploads");
let filedb; // loaded only in file mode: on Vercel the disk is read-only
const file = {
  async load() {
    if (!filedb) { filedb = await import("./db.js"); fs.mkdirSync(UPLOADS, { recursive: true }); }
    return filedb;
  },
  async all(coll) { return (await file.load()).db()[coll]; },
  async putMany(coll, items) {
    const { db, save } = await file.load();
    const list = db()[coll];
    for (const item of items) {
      const i = list.findIndex((x) => keyOf(coll, x) === keyOf(coll, item));
      if (i < 0) list.push(item); else list[i] = item;
    }
    await save();
  },
  async del(coll, key) {
    const { db, save } = await file.load();
    db()[coll] = db()[coll].filter((x) => keyOf(coll, x) !== String(key));
    await save();
  },
  async seed() { await file.load(); }, // db.js seeds itself
  async saveUpload(buffer, filename) {
    await file.load();
    await fs.promises.writeFile(path.join(UPLOADS, filename), buffer);
    return `uploads/${filename}`;
  },
  async removeUpload(url) {
    if (String(url).startsWith("uploads/")) await fs.promises.unlink(path.join(UPLOADS, path.basename(url))).catch(() => {});
  },
};

const be = mode === "supabase" ? supa : file;
let seeded;
// species added to data/fish.json after the site went live: put on the existing board once
// (a marker remembers it, so a fish deleted from the admin does not come back)
const NEW_FISH = ["sabre"];
async function addNewFish() {
  const done = new Set((await be.all("meta")).map((m) => m.id));
  const todo = NEW_FISH.filter((id) => !done.has("fish-added:" + id));
  if (!todo.length) return;
  const have = new Set((await be.all("fish")).map((f) => f.id));
  const items = JSON.parse(fs.readFileSync(SEED.fish, "utf8")).filter((f) => todo.includes(f.id) && !have.has(f.id));
  await be.putMany("fish", items);
  await be.putMany("meta", todo.map((id) => ({ id: "fish-added:" + id, at: new Date().toISOString() })));
}
const ready = () => (seeded ||= be.seed().then(addNewFish).catch((e) => { seeded = null; throw e; }));

export const store = {
  mode,
  uploadsDir: UPLOADS,
  /** every object of a collection (a fresh array: sort or filter it freely) */
  async all(coll) { await ready(); return [...(await be.all(coll))]; },
  async put(coll, item) { await ready(); await be.putMany(coll, [item]); return item; },
  async putMany(coll, items) { await ready(); await be.putMany(coll, items); },
  async del(coll, key) { await ready(); await be.del(coll, key); },
  saveUpload: (buffer, filename, contentType) => be.saveUpload(buffer, filename, contentType),
  removeUpload: (url) => be.removeUpload(url),
  /** true when this image URL is one of ours (a seed asset, a local upload or a file in the bucket) */
  ownImage(url) {
    const u = String(url || "");
    if (/^(uploads|assets)\/[\w./-]+$/.test(u) && !u.includes("..")) return true;
    return mode === "supabase" && u.startsWith(`${URL_}/storage/v1/object/public/${BUCKET}/`) && !u.includes("..");
  },
};
