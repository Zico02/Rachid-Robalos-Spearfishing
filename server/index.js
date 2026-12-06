// Rachid Robalos — run the site + API on your own computer.
// Run: npm install && npm start   →  http://localhost:8137   (admin: /admin.html)
// On Vercel the same API runs from api/index.js and the pages are served as static files.
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, finish } from "./app.js";
import { store } from "./store.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 3000);

// photos uploaded from the captain's area (only when the data lives on this computer)
if (store.mode === "file") app.use("/uploads", express.static(store.uploadsDir, { maxAge: "7d" }));
// never serve the server code, its data, secrets or dependencies
app.use((req, res, next) => (/^\/(server|scripts|supabase|node_modules|public|\.env|\.git|\.vercel|package(-lock)?\.json|vercel\.json|api\/index\.js)/i.test(req.path) ? res.status(404).end() : next()));
app.use(express.static(ROOT, { dotfiles: "deny", extensions: ["html"] }));
finish();

app.listen(PORT, () => console.log(`[robalos] site + API on http://localhost:${PORT}  ·  admin: http://localhost:${PORT}/admin.html  ·  storage: ${store.mode}`));
