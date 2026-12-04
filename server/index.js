// Rachid Robalos — site + API (reservations, catch board, captain's area).
// Run: npm install && npm start   →  http://localhost:3000   (admin: /admin.html)
import "dotenv/config";
import express from "express";
import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, save } from "./db.js";
import { ticketPdf } from "./ticket.js";
import { mailReady, sendTicket } from "./mail.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const UPLOADS = path.join(__dirname, "uploads");
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SECRET = process.env.ADMIN_SECRET || crypto.createHash("sha256").update("rr:" + ADMIN_PASSWORD).digest("hex");
const TOKEN_TTL = 1000 * 60 * 60 * 24 * 7; // admin stays logged in for a week

export const PRICES = { bait: 500, lure: 600 }; // DH per person
export const MAX_PEOPLE = 3;
const SLOTS = ["morning", "afternoon", "flex"];
const STATUSES = ["pending", "confirmed", "paid", "cancelled"];

if (!ADMIN_PASSWORD) console.warn("[robalos] ADMIN_PASSWORD is missing in .env - the captain's area is disabled.");
fs.mkdirSync(UPLOADS, { recursive: true });

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

// ---------- helpers ----------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v, max = 200) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const todayCasa = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
const newRef = () => "RR-" + crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);

function signToken() {
  const exp = Date.now() + TOKEN_TTL;
  const sig = crypto.createHmac("sha256", SECRET).update(String(exp)).digest("hex");
  return `${exp}.${sig}`;
}
function validToken(t) {
  const [exp, sig] = String(t || "").split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = crypto.createHmac("sha256", SECRET).update(exp).digest("hex");
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
function requireAdmin(req, res, next) {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "");
  if (!validToken(t)) return res.status(401).json({ error: "unauthorized" });
  next();
}

function makeReservation(body, { admin = false } = {}) {
  const name = clean(body.name, 80);
  const phone = clean(body.phone, 30);
  const date = clean(body.date, 10);
  const slot = SLOTS.includes(body.slot) ? body.slot : "flex";
  const formula = body.formula === "lure" ? "lure" : "bait";
  const people = Number(body.people);
  const email = clean(body.email, 120).toLowerCase();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  if (name.length < 2) return { error: "bad_name" };
  if (!admin && !emailOk) return { error: "bad_email" };
  if (admin && email && !emailOk) return { error: "bad_email" };
  if (phone.replace(/\D/g, "").length < 8) return { error: "bad_phone" };
  if (!DATE_RE.test(date) || (!admin && date < todayCasa())) return { error: "bad_date" };
  const closed = !admin && db().blockedDays.find((b) => b.date === date);
  if (closed) return { error: closed.type === "weather" ? "day_weather" : "day_blocked" };
  if (!Number.isInteger(people) || people < 1 || people > MAX_PEOPLE) return { error: "bad_people" };
  const ref = /^RR-[A-Z0-9]{4,6}$/.test(body.ref || "") && !db().reservations.some((r) => r.ref === body.ref) ? body.ref : newRef();
  return {
    reservation: {
      id: crypto.randomUUID(),
      ref,
      name, phone, email, date, slot, formula, people,
      notes: clean(body.notes, 1000),
      total: PRICES[formula] * people,
      lang: clean(body.lang, 5) || "fr",
      status: admin && STATUSES.includes(body.status) ? body.status : "pending",
      source: admin ? "admin" : "site",
      adminNotes: admin ? clean(body.adminNotes, 1000) : "",
      createdAt: new Date().toISOString(),
    },
  };
}

// ---------- availability ----------
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const bookedOn = (date) => db().reservations.filter((r) => r.date === date && r.status !== "cancelled").reduce((s, r) => s + r.people, 0);

// public: which days are closed (no names, no reasons) and how many anglers are booked
app.get("/api/availability", (_req, res) => {
  const today = todayCasa();
  const booked = {};
  for (const r of db().reservations) if (r.date >= today && r.status !== "cancelled") booked[r.date] = (booked[r.date] || 0) + r.people;
  res.set("Cache-Control", "no-store").json({
    blocked: db().blockedDays.filter((b) => b.date >= today).map(({ date, type }) => ({ date, type })),
    booked, max: MAX_PEOPLE,
  });
});

// ---------- public API ----------
app.get("/api/fish", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(db().fish.filter((f) => !f.archived).sort((a, b) => a.order - b.order));
});

app.get("/api/best-catches", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(db().bestCatches.filter((b) => !b.hidden).sort((a, b) => a.order - b.order));
});

app.post("/api/reservations", async (req, res) => {
  const { error, reservation } = makeReservation(req.body || {});
  if (error) return res.status(400).json({ error });
  db().reservations.push(reservation);
  await save();
  res.status(201).json({ ref: reservation.ref, total: reservation.total });
});

// ---------- captain's area ----------
app.post("/api/admin/login", (req, res) => {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: "admin_disabled" });
  const a = crypto.createHash("sha256").update(String(req.body?.password || "")).digest();
  const b = crypto.createHash("sha256").update(ADMIN_PASSWORD).digest();
  if (!crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: "bad_password" });
  res.json({ token: signToken() });
});

app.use("/api/admin", requireAdmin);

app.get("/api/admin/reservations", (_req, res) => {
  res.json([...db().reservations].sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date))));
});
app.post("/api/admin/reservations", async (req, res) => {
  const { error, reservation } = makeReservation(req.body || {}, { admin: true });
  if (error) return res.status(400).json({ error });
  db().reservations.push(reservation);
  await save();
  res.status(201).json(reservation);
});
app.patch("/api/admin/reservations/:id", async (req, res) => {
  const r = db().reservations.find((x) => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: "not_found" });
  const { status, adminNotes } = req.body || {};
  const before = r.status;
  if (status !== undefined) {
    if (!STATUSES.includes(status)) return res.status(400).json({ error: "bad_status" });
    r.status = status;
  }
  if (typeof adminNotes === "string") r.adminNotes = clean(adminNotes, 1000);
  // confirmed → the boarding pass PDF goes by e-mail to the client and to Rachid
  let mail;
  if (status === "confirmed" && before !== "confirmed") {
    mail = await sendTicket(r).catch((e) => ({ client: "error", admin: "error", reason: e.message }));
    if (mail.client === "sent" || mail.admin === "sent") r.ticketSentAt = new Date().toISOString();
  }
  await save();
  res.json({ ...r, mail });
});
// send the boarding pass again (button in the captain's area)
app.post("/api/admin/reservations/:id/ticket", async (req, res) => {
  const r = db().reservations.find((x) => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: "not_found" });
  const mail = await sendTicket(r).catch((e) => ({ client: "error", admin: "error", reason: e.message }));
  if (mail.client === "sent" || mail.admin === "sent") { r.ticketSentAt = new Date().toISOString(); await save(); }
  res.json({ mail, ticketSentAt: r.ticketSentAt });
});
// the boarding pass itself, to open or download
app.get("/api/admin/reservations/:id/ticket.pdf", async (req, res) => {
  const r = db().reservations.find((x) => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: "not_found" });
  res.type("application/pdf").set("Content-Disposition", `inline; filename="billet-${r.ref}.pdf"`).send(await ticketPdf(r));
});
// days off: one day or a whole period, "weather" (bad weather) or "blocked" (Rachid not available)
app.get("/api/admin/blocked", (_req, res) => res.json([...db().blockedDays].sort((a, b) => a.date.localeCompare(b.date))));
app.post("/api/admin/blocked", async (req, res) => {
  const from = clean(req.body?.from || req.body?.date, 10), to = clean(req.body?.to || from, 10);
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || to < from) return res.status(400).json({ error: "bad_date" });
  const type = req.body?.type === "weather" ? "weather" : "blocked";
  const reason = clean(req.body?.reason, 200);
  const days = [];
  for (let d = from; d <= to && days.length < 366; d = addDays(d, 1)) days.push(d);
  for (const date of days) {
    const ex = db().blockedDays.find((b) => b.date === date);
    if (ex) Object.assign(ex, { type, reason }); else db().blockedDays.push({ date, type, reason });
  }
  await save();
  // bookings already made on those days, so Rachid can warn the clients
  const affected = db().reservations.filter((r) => days.includes(r.date) && r.status !== "cancelled").map((r) => ({ id: r.id, name: r.name, date: r.date, ref: r.ref }));
  res.status(201).json({ days: days.length, affected });
});
app.delete("/api/admin/blocked/:date", async (req, res) => {
  const before = db().blockedDays.length;
  db().blockedDays = db().blockedDays.filter((b) => b.date !== req.params.date);
  if (db().blockedDays.length === before) return res.status(404).json({ error: "not_found" });
  await save();
  res.status(204).end();
});

app.get("/api/admin/mail-status", (_req, res) => res.json({ ready: mailReady(), admin: Boolean(process.env.ADMIN_EMAIL) }));

app.delete("/api/admin/reservations/:id", async (req, res) => {
  const list = db().reservations;
  const i = list.findIndex((x) => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: "not_found" });
  list.splice(i, 1);
  await save();
  res.status(204).end();
});

const FISH_FIELDS = ["names", "nickname", "scientific", "maxLength", "maxWeight", "depth", "habitat", "techniques", "season",
  "description", "range", "rarity", "seas", "group", "bait", "credit", "image", "aspect", "caught", "catch", "youtube", "archived", "order"];
const pickFish = (b) => Object.fromEntries(FISH_FIELDS.filter((k) => k in (b || {})).map((k) => [k, b[k]]));
const slugify = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");

app.get("/api/admin/fish", (_req, res) => res.json([...db().fish].sort((a, b) => a.order - b.order)));
app.post("/api/admin/fish", async (req, res) => {
  const data = pickFish(req.body);
  if (!data.names?.fr) return res.status(400).json({ error: "missing_name" });
  let slug = slugify(data.names.fr) || "espece";
  while (db().fish.some((f) => f.slug === slug)) slug += "-2";
  const fish = {
    caught: false, catch: { date: "", weight: "", length: "", location: "", notes: "" }, youtube: "", image: "", aspect: null,
    habitat: [], techniques: [], season: [], seas: [], description: { fr: "" }, range: {}, rarity: "common",
    scientific: "", maxLength: null, maxWeight: null, depth: "",
    ...data,
    id: slug, slug,
    order: data.order ?? Math.max(-1, ...db().fish.map((f) => f.order)) + 1,
  };
  db().fish.push(fish);
  await save();
  res.status(201).json(fish);
});
app.put("/api/admin/fish/:id", async (req, res) => {
  const fish = db().fish.find((f) => f.id === req.params.id);
  if (!fish) return res.status(404).json({ error: "not_found" });
  Object.assign(fish, pickFish(req.body));
  await save();
  res.json(fish);
});
// new order of the catch board: the list of ids, first one shown first
app.post("/api/admin/fish/reorder", async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
  if (!ids) return res.status(400).json({ error: "bad_ids" });
  const rank = new Map(ids.map((id, i) => [id, i]));
  // fish missing from the list keep their relative order, after the listed ones
  const sorted = [...db().fish].sort((a, b) => (rank.get(a.id) ?? ids.length + a.order) - (rank.get(b.id) ?? ids.length + b.order));
  sorted.forEach((f, i) => { f.order = i; });
  await save();
  res.json(sorted.map((f) => ({ id: f.id, order: f.order })));
});

app.delete("/api/admin/fish/:id", async (req, res) => {
  const before = db().fish.length;
  db().fish = db().fish.filter((f) => f.id !== req.params.id);
  if (db().fish.length === before) return res.status(404).json({ error: "not_found" });
  await save();
  res.status(204).end();
});

// ---------- best catches (sticker wall) ----------
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const pickBest = (b = {}) => {
  const out = {};
  if (b.caption && typeof b.caption === "object") out.caption = { fr: clip(b.caption.fr, 160), en: clip(b.caption.en, 160), ar: clip(b.caption.ar, 160) };
  if (typeof b.image === "string" && /^(uploads|assets)\/[\w./-]+$/.test(b.image) && !b.image.includes("..")) out.image = b.image;
  if (typeof b.hidden === "boolean") out.hidden = b.hidden;
  return out;
};
const sortedBest = () => [...db().bestCatches].sort((a, b) => a.order - b.order);
app.get("/api/admin/best", (_req, res) => res.json(sortedBest()));
app.post("/api/admin/best", async (req, res) => {
  const data = pickBest(req.body);
  if (!data.image) return res.status(400).json({ error: "missing_image" });
  // a new photo goes first on the wall
  db().bestCatches.forEach((b) => { b.order += 1; });
  const item = { id: crypto.randomUUID(), caption: { fr: "", en: "", ar: "" }, hidden: false, ...data, order: 0 };
  db().bestCatches.push(item);
  await save();
  res.status(201).json(item);
});
app.put("/api/admin/best/:id", async (req, res) => {
  const item = db().bestCatches.find((b) => b.id === req.params.id);
  if (!item) return res.status(404).json({ error: "not_found" });
  Object.assign(item, pickBest(req.body));
  await save();
  res.json(item);
});
app.post("/api/admin/best/reorder", async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
  if (!ids) return res.status(400).json({ error: "bad_ids" });
  const rank = new Map(ids.map((id, i) => [id, i]));
  sortedBest().sort((a, b) => (rank.get(a.id) ?? ids.length + a.order) - (rank.get(b.id) ?? ids.length + b.order)).forEach((b, i) => { b.order = i; });
  await save();
  res.json(sortedBest());
});
app.delete("/api/admin/best/:id", async (req, res) => {
  const item = db().bestCatches.find((b) => b.id === req.params.id);
  if (!item) return res.status(404).json({ error: "not_found" });
  db().bestCatches = db().bestCatches.filter((b) => b !== item);
  sortedBest().forEach((b, i) => { b.order = i; });
  await save();
  // an uploaded photo is removed from disk too (the original stickers in assets/ stay)
  if (item.image.startsWith("uploads/")) fs.promises.unlink(path.join(UPLOADS, path.basename(item.image))).catch(() => {});
  res.status(204).end();
});

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (_req, file, cb) => cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}${path.extname(file.originalname).toLowerCase() || ".png"}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(png|jpe?g|webp|avif)$/.test(file.mimetype)),
});
app.post("/api/admin/upload", upload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "bad_file" });
  res.status(201).json({ url: `uploads/${req.file.filename}` });
});

// ---------- the site itself ----------
app.use("/uploads", express.static(UPLOADS, { maxAge: "7d" }));
// never serve the server code, its data, secrets or dependencies
app.use((req, res, next) => (/^\/(server|node_modules|\.env|\.git|package(-lock)?\.json)/i.test(req.path) ? res.status(404).end() : next()));
app.use(express.static(ROOT, { dotfiles: "deny", extensions: ["html"] }));
app.use("/api", (_req, res) => res.status(404).json({ error: "not_found" }));

app.use((err, _req, res, _next) => {
  if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "file_too_large" });
  console.error("[robalos]", err);
  res.status(500).json({ error: "server_error" });
});

app.listen(PORT, () => console.log(`[robalos] site + API on http://localhost:${PORT}  ·  admin: http://localhost:${PORT}/admin.html`));
