// Tiny JSON database: one file on disk (server/data/db.json), written atomically.
// First run: the catch board is seeded from data/fish.json (the TANTONI catalogue).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(__dirname, "data", "db.json");
const SEED = path.join(__dirname, "..", "data", "fish.json");
const SEED_BEST = path.join(__dirname, "..", "data", "best-catches.json");

let data = null;

function load() {
  if (fs.existsSync(FILE)) {
    data = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } else {
    const fish = JSON.parse(fs.readFileSync(SEED, "utf8"));
    data = { reservations: [], fish };
    write();
  }
  data.reservations ||= [];
  data.blockedDays ||= []; // { date, type: "weather" | "blocked", reason }
  data.fish ||= [];
  data.meta ||= []; // small technical records (e.g. wrong admin passwords)
  // "Meilleures prises" sticker wall: seeded once, then edited from the admin
  if (!data.bestCatches) { data.bestCatches = JSON.parse(fs.readFileSync(SEED_BEST, "utf8")); write(); }
}

function write() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  fs.renameSync(tmp, FILE);
}

// Saves run one after another so two quick changes never overwrite each other.
let queue = Promise.resolve();
export const save = () => (queue = queue.then(write, write));
export const db = () => data;

load();
