// Rachid Robalos — the API (reservations, catch board, best catches, captain's area).
// This file only builds the Express app: server/index.js runs it on your computer,
// api/index.js runs it on Vercel. Data and photos go through server/store.js.
import "dotenv/config";
import express from "express";
import multer from "multer";
import crypto from "node:crypto";
import path from "node:path";
import { store } from "./store.js";
import { ticketPdf } from "./ticket.js";
import { mailReady, sendTicket, sendBookingReceived } from "./mail.js";

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SECRET = process.env.ADMIN_SECRET || crypto.createHash("sha256").update("rr:" + ADMIN_PASSWORD).digest("hex");
const TOKEN_TTL = 1000 * 60 * 60 * 24 * 7; // admin stays logged in for a week

const DEFAULT_PRICES = { bait: 500, lure: 600 }; // DH per person, until Rachid changes them in his area
const PRICE_MIN = 1, PRICE_MAX = 20000;
export const MAX_PEOPLE = 3;
const SLOTS = ["morning", "afternoon", "flex"];
const STATUSES = ["pending", "confirmed", "paid", "cancelled"];

if (!ADMIN_PASSWORD) console.warn("[robalos] ADMIN_PASSWORD is missing - the captain's area is disabled.");

export const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

// ---------- helpers ----------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v, max = 200) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const todayCasa = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
const newRef = () => "RR-" + crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
const byOrder = (a, b) => a.order - b.order;
// who is calling (behind Vercel the real address is in x-forwarded-for); stored only as a short hash
const clientIp = (req) => String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
const ipKey = (req) => crypto.createHmac("sha256", SECRET).update("ip:" + clientIp(req)).digest("hex").slice(0, 20);
const siteUrl = (req) => `${req.headers["x-forwarded-proto"] || req.protocol || "https"}://${req.headers["x-forwarded-host"] || req.headers.host}`;
// Express 4 does not catch errors of async handlers by itself
const getPrices = async () => {
  const saved = (await store.all("meta")).find((m) => m.id === "prices") || {};
  return { bait: saved.bait || DEFAULT_PRICES.bait, lure: saved.lure || DEFAULT_PRICES.lure, updatedAt: saved.updatedAt || null };
};
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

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

async function makeReservation(body, { admin = false } = {}) {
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
  if (!Number.isInteger(people) || people < 1 || people > MAX_PEOPLE) return { error: "bad_people" };
  const reservations = await store.all("reservations");
  if (!admin) {
    const closed = (await store.all("blockedDays")).find((b) => b.date === date);
    if (closed) return { error: closed.type === "weather" ? "day_weather" : "day_blocked" };
    const taken = reservations.filter((r) => r.date === date && r.status !== "cancelled").reduce((n, r) => n + r.people, 0);
    if (taken + people > MAX_PEOPLE) return { error: "day_full" };
  }
  const prices = await getPrices();
  // the visitor saw another price (page opened before Rachid changed it): show the new one before booking
  if (!admin && body.price !== undefined && Number(body.price) !== prices[formula]) return { error: "price_changed" };
  const ref = /^RR-[A-Z0-9]{4,6}$/.test(body.ref || "") && !reservations.some((r) => r.ref === body.ref) ? body.ref : newRef();
  return {
    reservation: {
      id: crypto.randomUUID(),
      ref,
      name, phone, email, date, slot, formula, people,
      notes: clean(body.notes, 1000),
      total: prices[formula] * people,
      lang: clean(body.lang, 5) || "fr",
      status: admin && STATUSES.includes(body.status) ? body.status : "pending",
      source: admin ? "admin" : "site",
      adminNotes: admin ? clean(body.adminNotes, 1000) : "",
      createdAt: new Date().toISOString(),
    },
  };
}

const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// ---------- public API ----------
// which days are closed (no names, no reasons) and how many anglers are booked
app.get("/api/availability", h(async (_req, res) => {
  const today = todayCasa();
  const [reservations, blockedDays] = await Promise.all([store.all("reservations"), store.all("blockedDays")]);
  const booked = {};
  for (const r of reservations) if (r.date >= today && r.status !== "cancelled") booked[r.date] = (booked[r.date] || 0) + r.people;
  res.set("Cache-Control", "no-store").json({
    blocked: blockedDays.filter((b) => b.date >= today).map(({ date, type }) => ({ date, type })),
    booked, max: MAX_PEOPLE,
  });
}));

app.get("/api/prices", h(async (_req, res) => {
  const { bait, lure } = await getPrices();
  res.set("Cache-Control", "no-store").json({ bait, lure });
}));

app.get("/api/fish", h(async (_req, res) => {
  res.set("Cache-Control", "no-store").json((await store.all("fish")).filter((f) => !f.archived).sort(byOrder));
}));

app.get("/api/best-catches", h(async (_req, res) => {
  res.set("Cache-Control", "no-store").json((await store.all("bestCatches")).filter((b) => !b.hidden).sort(byOrder));
}));

// ---- booking from the site, with protection against robots and floods ----
const recentByIp = new Map(); // best effort (per server instance): bookings in the last 10 minutes
const MAX_OPEN_PER_CLIENT = 3; // upcoming requests one phone / e-mail may have at the same time
const MAX_SITE_PER_HOUR = 15; // all visitors together
app.post("/api/reservations", h(async (req, res) => {
  const body = req.body || {};
  // a hidden field people never see, or a form sent faster than a human can: answer "ok" and save nothing
  if (clean(body.trap, 200) || (Number.isFinite(Number(body.took)) && body.took !== undefined && Number(body.took) < 2500)) {
    return res.status(201).json({ ref: newRef(), total: 0 });
  }
  const ip = ipKey(req), now = Date.now();
  const mine = (recentByIp.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (mine.length >= 5) return res.status(429).json({ error: "too_many" });

  const { error, reservation } = await makeReservation(body);
  if (error) return res.status(400).json({ error });

  const all = await store.all("reservations");
  const today = todayCasa();
  const digits = (v) => String(v).replace(/\D/g, "").slice(-9);
  const open = all.filter((r) => r.source === "site" && r.status === "pending" && r.date >= today
    && (digits(r.phone) === digits(reservation.phone) || (r.email && r.email === reservation.email)));
  if (open.length >= MAX_OPEN_PER_CLIENT) return res.status(429).json({ error: "too_many" });
  if (all.filter((r) => r.source === "site" && now - Date.parse(r.createdAt) < 60 * 60 * 1000).length >= MAX_SITE_PER_HOUR) return res.status(429).json({ error: "busy" });

  await store.put("reservations", reservation);
  recentByIp.set(ip, [...mine, now]);
  // receipt to the client + alert to Rachid (a mail problem never blocks the booking)
  await sendBookingReceived(reservation, siteUrl(req) + "/admin.html").catch((e) => console.error("[robalos] booking e-mails:", e.message));
  res.status(201).json({ ref: reservation.ref, total: reservation.total });
}));

// a tiny read, called once a day by Vercel so the free Supabase project never goes to sleep
app.get("/api/ping", h(async (_req, res) => {
  const fish = await store.all("fish");
  res.set("Cache-Control", "no-store").json({ ok: true, storage: store.mode, species: fish.length });
}));

// ---------- captain's area ----------
// 5 wrong passwords from the same address → that address waits 15 minutes
const LOGIN_TRIES = 5, LOGIN_WINDOW = 15 * 60 * 1000;
app.post("/api/admin/login", h(async (req, res) => {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: "admin_disabled" });
  const id = "login:" + ipKey(req), now = Date.now();
  let guard = (await store.all("meta")).find((m) => m.id === id);
  if (guard && now - guard.first > LOGIN_WINDOW && !(guard.until > now)) guard = null; // old tries are forgotten
  if (guard?.until > now) return res.status(429).json({ error: "locked", minutes: Math.ceil((guard.until - now) / 60000) });
  const a = crypto.createHash("sha256").update(String(req.body?.password || "")).digest();
  const b = crypto.createHash("sha256").update(ADMIN_PASSWORD).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    const fails = (guard?.fails || 0) + 1;
    const next = { id, fails, first: guard?.first || now, until: fails >= LOGIN_TRIES ? now + LOGIN_WINDOW : 0 };
    await store.put("meta", next);
    return next.until
      ? res.status(429).json({ error: "locked", minutes: Math.ceil(LOGIN_WINDOW / 60000) })
      : res.status(401).json({ error: "bad_password", left: LOGIN_TRIES - fails });
  }
  if (guard) await store.del("meta", id);
  res.json({ token: signToken() });
}));

app.use("/api/admin", requireAdmin);

// prices per person: new bookings use them, existing bookings keep their total
app.get("/api/admin/prices", h(async (_req, res) => res.json(await getPrices())));
app.put("/api/admin/prices", h(async (req, res) => {
  const { bait, lure } = req.body || {};
  if (![bait, lure].every((n) => Number.isInteger(n) && n >= PRICE_MIN && n <= PRICE_MAX)) return res.status(400).json({ error: "bad_price" });
  await store.put("meta", { id: "prices", bait, lure, updatedAt: new Date().toISOString() });
  res.json(await getPrices());
}));

const findReservation = async (id) => (await store.all("reservations")).find((x) => x.id === id);

app.get("/api/admin/reservations", h(async (_req, res) => {
  res.json((await store.all("reservations")).sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date))));
}));
app.post("/api/admin/reservations", h(async (req, res) => {
  const { error, reservation } = await makeReservation(req.body || {}, { admin: true });
  if (error) return res.status(400).json({ error });
  await store.put("reservations", reservation);
  res.status(201).json(reservation);
}));
app.patch("/api/admin/reservations/:id", h(async (req, res) => {
  const r = await findReservation(req.params.id);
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
  await store.put("reservations", r);
  res.json({ ...r, mail });
}));
// send the boarding pass again (button in the captain's area)
app.post("/api/admin/reservations/:id/ticket", h(async (req, res) => {
  const r = await findReservation(req.params.id);
  if (!r) return res.status(404).json({ error: "not_found" });
  const mail = await sendTicket(r).catch((e) => ({ client: "error", admin: "error", reason: e.message }));
  if (mail.client === "sent" || mail.admin === "sent") { r.ticketSentAt = new Date().toISOString(); await store.put("reservations", r); }
  res.json({ mail, ticketSentAt: r.ticketSentAt });
}));
// the boarding pass itself, to open or download
app.get("/api/admin/reservations/:id/ticket.pdf", h(async (req, res) => {
  const r = await findReservation(req.params.id);
  if (!r) return res.status(404).json({ error: "not_found" });
  res.type("application/pdf").set("Content-Disposition", `inline; filename="billet-${r.ref}.pdf"`).send(await ticketPdf(r));
}));
app.delete("/api/admin/reservations/:id", h(async (req, res) => {
  if (!(await findReservation(req.params.id))) return res.status(404).json({ error: "not_found" });
  await store.del("reservations", req.params.id);
  res.status(204).end();
}));

// days off: one day or a whole period, "weather" (bad weather) or "blocked" (Rachid not available)
app.get("/api/admin/blocked", h(async (_req, res) => res.json((await store.all("blockedDays")).sort((a, b) => a.date.localeCompare(b.date)))));
app.post("/api/admin/blocked", h(async (req, res) => {
  const from = clean(req.body?.from || req.body?.date, 10), to = clean(req.body?.to || from, 10);
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || to < from) return res.status(400).json({ error: "bad_date" });
  const type = req.body?.type === "weather" ? "weather" : "blocked";
  const reason = clean(req.body?.reason, 200);
  const days = [];
  for (let d = from; d <= to && days.length < 366; d = addDays(d, 1)) days.push(d);
  await store.putMany("blockedDays", days.map((date) => ({ date, type, reason })));
  // bookings already made on those days, so Rachid can warn the clients
  const affected = (await store.all("reservations")).filter((r) => days.includes(r.date) && r.status !== "cancelled").map((r) => ({ id: r.id, name: r.name, date: r.date, ref: r.ref }));
  res.status(201).json({ days: days.length, affected });
}));
app.delete("/api/admin/blocked/:date", h(async (req, res) => {
  if (!(await store.all("blockedDays")).some((b) => b.date === req.params.date)) return res.status(404).json({ error: "not_found" });
  await store.del("blockedDays", req.params.date);
  res.status(204).end();
}));

app.get("/api/admin/mail-status", (_req, res) => res.json({ ready: mailReady(), admin: Boolean(process.env.ADMIN_EMAIL) }));

// ---------- catch board ----------
const FISH_FIELDS = ["names", "nickname", "scientific", "maxLength", "maxWeight", "depth", "habitat", "techniques", "season",
  "description", "range", "rarity", "seas", "group", "bait", "credit", "image", "aspect", "caught", "catch", "youtube", "archived", "order"];
const pickFish = (b) => Object.fromEntries(FISH_FIELDS.filter((k) => k in (b || {})).map((k) => [k, b[k]]));
const slugify = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");

app.get("/api/admin/fish", h(async (_req, res) => res.json((await store.all("fish")).sort(byOrder))));
app.post("/api/admin/fish", h(async (req, res) => {
  const data = pickFish(req.body);
  if (!data.names?.fr) return res.status(400).json({ error: "missing_name" });
  const all = await store.all("fish");
  let slug = slugify(data.names.fr) || "espece";
  while (all.some((f) => f.slug === slug)) slug += "-2";
  const fish = {
    caught: false, catch: { date: "", weight: "", length: "", location: "", notes: "" }, youtube: "", image: "", aspect: null,
    habitat: [], techniques: [], season: [], seas: [], description: { fr: "" }, range: {}, rarity: "common",
    scientific: "", maxLength: null, maxWeight: null, depth: "",
    ...data,
    id: slug, slug,
    order: data.order ?? Math.max(-1, ...all.map((f) => f.order)) + 1,
  };
  await store.put("fish", fish);
  res.status(201).json(fish);
}));
app.put("/api/admin/fish/:id", h(async (req, res) => {
  const fish = (await store.all("fish")).find((f) => f.id === req.params.id);
  if (!fish) return res.status(404).json({ error: "not_found" });
  Object.assign(fish, pickFish(req.body));
  await store.put("fish", fish);
  res.json(fish);
}));
// new order of the catch board: the list of ids, first one shown first
app.post("/api/admin/fish/reorder", h(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
  if (!ids) return res.status(400).json({ error: "bad_ids" });
  const rank = new Map(ids.map((id, i) => [id, i]));
  // fish missing from the list keep their relative order, after the listed ones
  const sorted = (await store.all("fish")).sort((a, b) => (rank.get(a.id) ?? ids.length + a.order) - (rank.get(b.id) ?? ids.length + b.order));
  const moved = sorted.filter((f, i) => f.order !== i);
  sorted.forEach((f, i) => { f.order = i; });
  await store.putMany("fish", moved);
  res.json(sorted.map((f) => ({ id: f.id, order: f.order })));
}));
app.delete("/api/admin/fish/:id", h(async (req, res) => {
  if (!(await store.all("fish")).some((f) => f.id === req.params.id)) return res.status(404).json({ error: "not_found" });
  await store.del("fish", req.params.id);
  res.status(204).end();
}));

// ---------- sea & wind forecast (Open-Meteo, free, no key) for the availability calendar ----------
const SPOT = { name: process.env.WEATHER_PLACE || "Plage David", lat: Number(process.env.WEATHER_LAT || 33.56), lon: Number(process.env.WEATHER_LON || -7.8) };
let weatherCache = { at: 0, data: null };
// a rough "can we go out?" for a small Zodiac: waves first, then wind and gusts
const seaRating = (d) => {
  if (d.wave == null && d.wind == null) return null;
  if ((d.wave ?? 0) >= 2 || (d.wind ?? 0) >= 35 || (d.gust ?? 0) >= 50) return "bad";
  if ((d.wave ?? 0) >= 1.3 || (d.wind ?? 0) >= 22 || (d.gust ?? 0) >= 38) return "fair";
  return "good";
};
app.get("/api/admin/weather", h(async (_req, res) => {
  if (weatherCache.data && Date.now() - weatherCache.at < 60 * 60 * 1000) return res.json(weatherCache.data);
  const q = `latitude=${SPOT.lat}&longitude=${SPOT.lon}&timezone=Africa%2FCasablanca&forecast_days=16`;
  try {
    const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error("http_" + r.status); return r.json(); };
    const [sea, air] = await Promise.all([
      get(`https://marine-api.open-meteo.com/v1/marine?${q}&daily=wave_height_max,wave_period_max,wave_direction_dominant,swell_wave_height_max&hourly=sea_surface_temperature`),
      get(`https://api.open-meteo.com/v1/forecast?${q}&daily=weather_code,temperature_2m_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant&wind_speed_unit=kmh`),
    ]);
    // daily water temperature = average of the hourly values of that day
    const sst = {};
    (sea.hourly?.time || []).forEach((t, i) => { const v = sea.hourly.sea_surface_temperature[i]; if (v == null) return; const d = t.slice(0, 10); (sst[d] ||= []).push(v); });
    const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10), r0 = (v) => (v == null ? null : Math.round(v));
    const days = (air.daily?.time || []).map((date, i) => {
      const j = (sea.daily?.time || []).indexOf(date);
      const pickSea = (k) => (j < 0 ? null : sea.daily[k]?.[j] ?? null);
      const temps = sst[date];
      const d = {
        date, code: air.daily.weather_code[i], tmax: r0(air.daily.temperature_2m_max[i]),
        wind: r0(air.daily.wind_speed_10m_max[i]), gust: r0(air.daily.wind_gusts_10m_max[i]), windDir: r0(air.daily.wind_direction_10m_dominant[i]),
        wave: r1(pickSea("wave_height_max")), period: r0(pickSea("wave_period_max")), waveDir: r0(pickSea("wave_direction_dominant")), swell: r1(pickSea("swell_wave_height_max")),
        sst: temps ? r0(temps.reduce((a, b) => a + b, 0) / temps.length) : null,
      };
      d.rating = seaRating(d);
      return d;
    });
    weatherCache = { at: Date.now(), data: { place: SPOT.name, updated: new Date().toISOString(), source: "Open-Meteo", days } };
    res.json(weatherCache.data);
  } catch (e) {
    if (weatherCache.data) return res.json({ ...weatherCache.data, stale: true });
    res.status(502).json({ error: "weather_unavailable" });
  }
}));

// ---------- best catches (sticker wall) ----------
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const pickBest = (b = {}) => {
  const out = {};
  if (b.caption && typeof b.caption === "object") out.caption = { fr: clip(b.caption.fr, 160), en: clip(b.caption.en, 160), ar: clip(b.caption.ar, 160) };
  if (typeof b.image === "string" && store.ownImage(b.image)) out.image = b.image;
  if (typeof b.hidden === "boolean") out.hidden = b.hidden;
  return out;
};
const sortedBest = async () => (await store.all("bestCatches")).sort(byOrder);
app.get("/api/admin/best", h(async (_req, res) => res.json(await sortedBest())));
app.post("/api/admin/best", h(async (req, res) => {
  const data = pickBest(req.body);
  if (!data.image) return res.status(400).json({ error: "missing_image" });
  // a new photo goes first on the wall
  const others = await sortedBest();
  others.forEach((b, i) => { b.order = i + 1; });
  const item = { id: crypto.randomUUID(), caption: { fr: "", en: "", ar: "" }, hidden: false, ...data, order: 0 };
  await store.putMany("bestCatches", [item, ...others]);
  res.status(201).json(item);
}));
app.put("/api/admin/best/:id", h(async (req, res) => {
  const item = (await store.all("bestCatches")).find((b) => b.id === req.params.id);
  if (!item) return res.status(404).json({ error: "not_found" });
  Object.assign(item, pickBest(req.body));
  await store.put("bestCatches", item);
  res.json(item);
}));
app.post("/api/admin/best/reorder", h(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
  if (!ids) return res.status(400).json({ error: "bad_ids" });
  const rank = new Map(ids.map((id, i) => [id, i]));
  const sorted = (await sortedBest()).sort((a, b) => (rank.get(a.id) ?? ids.length + a.order) - (rank.get(b.id) ?? ids.length + b.order));
  sorted.forEach((b, i) => { b.order = i; });
  await store.putMany("bestCatches", sorted);
  res.json(sorted);
}));
app.delete("/api/admin/best/:id", h(async (req, res) => {
  const all = await sortedBest();
  const item = all.find((b) => b.id === req.params.id);
  if (!item) return res.status(404).json({ error: "not_found" });
  await store.del("bestCatches", item.id);
  const rest = all.filter((b) => b !== item);
  rest.forEach((b, i) => { b.order = i; });
  await store.putMany("bestCatches", rest);
  // an uploaded photo is removed too (the original stickers in assets/ stay)
  await store.removeUpload(item.image);
  res.status(204).end();
}));

// ---------- photo uploads ----------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }, // Vercel refuses requests above ~4.5 MB
  fileFilter: (_req, file, cb) => cb(null, /^image\/(png|jpe?g|webp|avif)$/.test(file.mimetype)),
});
app.post("/api/admin/upload", upload.single("image"), h(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "bad_file" });
  const ext = path.extname(req.file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "") || ".png";
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}${ext}`;
  res.status(201).json({ url: await store.saveUpload(req.file.buffer, name, req.file.mimetype) });
}));

/** Call last, once every route (and any static files) is attached. */
export function finish() {
  app.use("/api", (_req, res) => res.status(404).json({ error: "not_found" }));
  app.use((err, _req, res, _next) => {
    if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "file_too_large" });
    console.error("[robalos]", err);
    res.status(500).json({ error: "server_error" });
  });
  return app;
}
