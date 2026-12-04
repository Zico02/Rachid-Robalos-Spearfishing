/* =========================================================
   Espace capitaine — reservations, statistics, catch board
   (same logic as the TANTONI admin, kept in French: it's Rachid's tool)
   ========================================================= */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  const PRICES = { bait: 500, lure: 600 };
  const MAX_PEOPLE = 3;
  const STATUS = { pending: "En attente", confirmed: "Confirmée", paid: "Payée", cancelled: "Annulée" };
  const STATUS_SHORT = { pending: "Attente", confirmed: "Confirmée", paid: "Payée", cancelled: "Annulée" };
  const SLOT = { morning: "Matin", afternoon: "Après-midi", flex: "Flexible" };
  const FORMULA = { bait: "Appâts", lure: "Leurres" };
  const RARITY = { common: "Classique", prized: "Trophée", legend: "Légende" };
  const COLORS = { paid: "#2fc98a", confirmed: "#4aa3ff", pending: "#f2a93b", cancelled: "#7c8a93" };
  const MONTHS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];

  const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const frDate = (iso, o = { weekday: "long", day: "numeric", month: "long" }) => new Intl.DateTimeFormat("fr-FR", o).format(new Date(iso + "T12:00:00"));
  const dh = (n) => `${Math.round(n).toLocaleString("fr-FR")} DH`;
  const compact = (n) => (n >= 1000 ? `${(n / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}k` : String(n));
  const waNumber = (p) => { let d = String(p || "").replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2); if (d.length === 10 && d.startsWith("0")) d = "212" + d.slice(1); return d; };

  /* ---------- API ---------- */
  const TOKEN_KEY = "rr-admin";
  const token = { get: () => localStorage.getItem(TOKEN_KEY), set: (t) => localStorage.setItem(TOKEN_KEY, t), clear: () => localStorage.removeItem(TOKEN_KEY) };
  async function api(path, opts = {}) {
    const headers = { ...(opts.body && !(opts.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), Authorization: "Bearer " + (token.get() || "") };
    const res = await fetch("/api" + path, { ...opts, headers, body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body });
    if (res.status === 401 && path !== "/admin/login") { token.clear(); showLogin(); throw new Error("unauthorized"); }
    if (!res.ok) { let e = {}; try { e = await res.json(); } catch {} throw new Error(e.error || "http_" + res.status); }
    return res.status === 204 ? null : res.json();
  }

  let toastTimer;
  function toast(msg, err) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("err", !!err);
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  /* ---------- login ---------- */
  function showLogin() { $("#app").hidden = true; $("#login").hidden = false; setTimeout(() => $("#pw").focus(), 50); }
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#loginBtn"), err = $("#loginErr");
    btn.disabled = true; btn.textContent = "Connexion…"; err.hidden = true;
    try {
      const { token: t } = await api("/admin/login", { method: "POST", body: { password: $("#pw").value } });
      token.set(t);
      $("#pw").value = "";
      start();
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message === "admin_disabled" ? "Connexion désactivée : ADMIN_PASSWORD manque dans le fichier .env du serveur."
        : ex.message === "bad_password" ? "Mot de passe incorrect."
        : "Le serveur du site n'est pas lancé. Dans le dossier du projet, lancez « npm start », puis rouvrez cette page.";
    } finally { btn.disabled = false; btn.textContent = "Entrer"; }
  });
  $("#logout").addEventListener("click", () => { token.clear(); showLogin(); });

  /* ---------- state ---------- */
  const S = { res: [], fish: [], tab: "reservations", when: "upcoming", status: "all", q: "", period: "12m", fishFilter: "all", fishQ: "" };

  async function start() {
    $("#login").hidden = true;
    $("#app").hidden = false;
    try {
      const [res, fish] = await Promise.all([api("/admin/reservations"), api("/admin/fish")]);
      S.res = res; S.fish = fish;
      renderAll();
    } catch (e) { if (e.message !== "unauthorized") toast("Impossible de charger les données.", true); }
  }
  function renderAll() { renderBadge(); renderReservations(); renderStats(); renderFish(); }

  /* ---------- tabs ---------- */
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    S.tab = b.dataset.tab;
    $$("#tabs button").forEach((x) => x.classList.toggle("is-on", x === b));
    $$(".adm-view").forEach((v) => { v.hidden = v.id !== "view-" + S.tab; });
    if (S.tab === "stats") renderStats();
    window.scrollTo({ top: 0 });
  });
  function renderBadge() {
    const n = S.res.filter((r) => r.status === "pending" && r.date >= todayIso()).length;
    const b = $("#pendingBadge");
    b.hidden = !n;
    b.textContent = n;
  }

  /* =========================================================
     RÉSERVATIONS
     ========================================================= */
  const active = (r) => r.status !== "cancelled";
  function resFiltered() {
    const today = todayIso(), q = norm(S.q.trim());
    return S.res.filter((r) =>
      (S.when === "all" || (S.when === "upcoming" ? r.date >= today : r.date < today)) &&
      (S.status === "all" || r.status === S.status) &&
      (!q || [r.name, r.phone, r.ref, r.notes, r.adminNotes].some((v) => norm(v).includes(q))));
  }
  function renderReservations() {
    const today = todayIso();
    const up = S.res.filter((r) => r.date >= today && active(r));
    const month = today.slice(0, 7);
    const paidMonth = S.res.filter((r) => r.status === "paid" && r.date.startsWith(month)).reduce((s, r) => s + r.total, 0);
    $("#resKpis").innerHTML =
      kpi("À venir", up.length, "sorties réservées", "accent") +
      kpi("En attente", up.filter((r) => r.status === "pending").length, "à confirmer", up.some((r) => r.status === "pending") ? "warn" : "") +
      kpi("Pêcheurs", up.reduce((s, r) => s + r.people, 0), "à embarquer") +
      kpi("Encaissé ce mois", dh(paidMonth), new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(new Date()));

    // status chips (counted within the current "when")
    const base = S.res.filter((r) => S.when === "all" || (S.when === "upcoming" ? r.date >= today : r.date < today));
    $("#resStatus").innerHTML = ["all", "pending", "confirmed", "paid", "cancelled"].map((k) => {
      const n = k === "all" ? base.length : base.filter((r) => r.status === k).length;
      return `<button class="adm-chip ${S.status === k ? "is-on" : ""}" data-st="${k}">${k === "all" ? "" : `<span class="dot ${k}"></span>`}${k === "all" ? "Tous" : STATUS[k]} <i>${n}</i></button>`;
    }).join("");

    const list = resFiltered();
    if (S.when === "past") list.reverse();
    if (!list.length) { $("#resList").innerHTML = `<p class="res-empty">${S.res.length ? "Aucune réservation ici." : "Aucune réservation pour l'instant. Elles arrivent ici dès qu'un client réserve sur le site."}</p>`; return; }
    const days = new Map();
    list.forEach((r) => { if (!days.has(r.date)) days.set(r.date, []); days.get(r.date).push(r); });
    let html = "";
    days.forEach((rs, date) => {
      const load = S.res.filter((r) => r.date === date && active(r)).reduce((s, r) => s + r.people, 0);
      const tag = date === today ? "Aujourd'hui" : date === addDays(today, 1) ? "Demain" : "";
      const seats = Array.from({ length: Math.max(MAX_PEOPLE, load) }, (_, i) => `<i class="${i < load ? "on" : ""}"></i>`).join("");
      html += `<div class="res-day"><div class="res-day-head"><h3>${esc(frDate(date, { weekday: "long", day: "numeric", month: "long", year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" }))}${tag ? `<small>${tag}</small>` : ""}</h3>` +
        `<span class="load ${load > MAX_PEOPLE ? "over" : ""}" title="Pêcheurs ce jour"><span class="load-seats">${seats}</span>${load}/${MAX_PEOPLE}</span></div>` +
        rs.map(resCard).join("") + `</div>`;
    });
    $("#resList").innerHTML = html;
  }
  const kpi = (label, value, sub, cls = "") => `<div class="kpi ${cls}"><small>${esc(label)}</small><b>${esc(value)}</b><span>${esc(sub)}</span></div>`;
  function resCard(r) {
    const wa = waNumber(r.phone);
    const msg = `Bonjour ${r.name}, c'est Rachid Robalos. Je vous confirme votre sortie de pêche du ${frDate(r.date)} (${SLOT[r.slot] || ""}) pour ${r.people} personne${r.people > 1 ? "s" : ""}, formule ${FORMULA[r.formula]}. Total : ${dh(r.total)}. Réf ${r.ref}. Rendez-vous à la Plage David !`;
    return `<article class="res-card ${r.status}" data-id="${r.id}">
      <div class="res-top">
        <div><div class="res-name">${esc(r.name)}</div>
          <div class="res-meta"><span>${FORMULA[r.formula] || ""}</span><span>${SLOT[r.slot] || ""}</span><span>${r.people} pers.</span><span class="mono">${esc(r.ref)}</span></div></div>
        <div class="res-total"><b>${dh(r.total)}</b><small>${PRICES[r.formula] || ""} × ${r.people}</small></div>
      </div>
      ${r.notes ? `<p class="res-notes">💬 ${esc(r.notes)}</p>` : ""}
      ${r.adminNotes ? `<p class="res-notes">📝 ${esc(r.adminNotes)}</p>` : ""}
      <div class="res-actions">
        <a class="res-btn" href="tel:${esc(r.phone.replace(/[^\d+]/g, ""))}"><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>${esc(r.phone)}</a>
        <a class="res-btn wa" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" class="wa-logo"><path d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.4 5 5.2-1.4A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3.1.8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.3-.3-.4-.7-.6z"/></svg>WhatsApp</a>
      </div>
      <div class="res-status">${Object.keys(STATUS).map((k) => `<button class="${k} ${r.status === k ? "is-on" : ""}" data-set="${k}">${STATUS_SHORT[k]}</button>`).join("")}</div>
      <div class="res-more"><small>Reçue le ${esc(new Date(r.createdAt).toLocaleDateString("fr-FR"))}${r.source === "admin" ? " · ajoutée par vous" : " · via le site"}</small>
        <span><button class="link-btn" data-note>📝 Note</button><button class="link-btn danger" data-del>Supprimer</button></span></div>
    </article>`;
  }
  $("#resWhen").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.when = b.dataset.when; S.status = "all"; $$("#resWhen button").forEach((x) => x.classList.toggle("is-on", x === b)); renderReservations(); });
  $("#resStatus").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.status = b.dataset.st; renderReservations(); });
  let rq; $("#resSearch").addEventListener("input", (e) => { clearTimeout(rq); rq = setTimeout(() => { S.q = e.target.value; renderReservations(); }, 150); });
  $("#resList").addEventListener("click", async (e) => {
    const card = e.target.closest(".res-card");
    if (!card) return;
    const r = S.res.find((x) => x.id === card.dataset.id);
    const set = e.target.closest("[data-set]");
    if (set && r.status !== set.dataset.set) {
      const prev = r.status;
      r.status = set.dataset.set;
      renderReservations(); renderBadge();
      try { Object.assign(r, await api("/admin/reservations/" + r.id, { method: "PATCH", body: { status: r.status } })); toast(`${r.name} : ${STATUS[r.status]}`); }
      catch { r.status = prev; renderReservations(); renderBadge(); toast("Échec de l'enregistrement.", true); }
    }
    if (e.target.closest("[data-note]")) noteSheet(r);
    if (e.target.closest("[data-del]") && confirm(`Supprimer définitivement la réservation de ${r.name} (${r.ref}) ?`)) {
      try { await api("/admin/reservations/" + r.id, { method: "DELETE" }); S.res = S.res.filter((x) => x !== r); renderAll(); toast("Réservation supprimée."); }
      catch { toast("Suppression impossible.", true); }
    }
  });

  /* ---------- bottom sheet ---------- */
  const sheet = $("#sheet");
  let onSheetClose = null;
  function openSheet(title, html, onReady) {
    $("#sheetTitle").textContent = title;
    $("#sheetBody").innerHTML = html;
    sheet.hidden = false;
    requestAnimationFrame(() => sheet.classList.add("open"));
    document.body.style.overflow = "hidden";
    if (onReady) onReady($("#sheetBody"));
  }
  function closeSheet() {
    sheet.classList.remove("open");
    document.body.style.overflow = "";
    setTimeout(() => { sheet.hidden = true; $("#sheetBody").innerHTML = ""; }, 300);
    if (onSheetClose) onSheetClose();
  }
  $("#sheetClose").addEventListener("click", closeSheet);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });
  // drag the grab handle down to close (phones)
  (function () {
    let y0 = null;
    const panel = $(".sheet-panel");
    $(".sheet-head").addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
    $(".sheet-head").addEventListener("touchmove", (e) => { if (y0 == null) return; const dy = Math.max(0, e.touches[0].clientY - y0); panel.style.transition = "none"; panel.style.transform = `translateY(${dy}px)`; }, { passive: true });
    $(".sheet-head").addEventListener("touchend", (e) => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; panel.style.transition = ""; panel.style.transform = ""; y0 = null; if (dy > 100) closeSheet(); });
  })();
  const pick = (name, opts, value) => `<div class="opt-pick" data-pick="${name}">${Object.entries(opts).map(([k, v]) => `<button type="button" data-v="${k}" class="${String(value) === k ? "is-on" : ""}">${esc(v)}</button>`).join("")}</div>`;
  function bindPicks(root) {
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pick] button");
      if (!b) return;
      b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("is-on", x === b));
    });
  }
  const picked = (root, name) => { const b = root.querySelector(`[data-pick="${name}"] button.is-on`); return b ? b.dataset.v : null; };

  function noteSheet(r) {
    openSheet(`Note · ${r.name}`, `<label class="adm-field"><span>Note interne (visible seulement par vous)</span><textarea id="noteTxt">${esc(r.adminNotes || "")}</textarea></label>
      <div class="sheet-foot"><button class="btn btn-ghost" type="button" data-cancel>Annuler</button><button class="btn btn-orange" type="button" data-save>Enregistrer</button></div>`, (root) => {
      root.querySelector("[data-cancel]").onclick = closeSheet;
      root.querySelector("[data-save]").onclick = async () => {
        try { Object.assign(r, await api("/admin/reservations/" + r.id, { method: "PATCH", body: { adminNotes: root.querySelector("#noteTxt").value } })); closeSheet(); renderReservations(); toast("Note enregistrée."); }
        catch { toast("Échec de l'enregistrement.", true); }
      };
    });
  }
  $("#addRes").addEventListener("click", () => {
    openSheet("Nouvelle réservation", `<form id="resForm">
      <label class="adm-field"><span>Nom du client</span><input name="name" required autocomplete="off" /></label>
      <label class="adm-field"><span>Téléphone / WhatsApp</span><input name="phone" type="tel" required inputmode="tel" /></label>
      <label class="adm-field"><span>Date de la sortie</span><input name="date" type="date" required value="${addDays(todayIso(), 1)}" /></label>
      <div class="adm-field"><span>Créneau</span>${pick("slot", SLOT, "morning")}</div>
      <div class="adm-field"><span>Formule</span>${pick("formula", { bait: "Appâts · 500 DH", lure: "Leurres · 600 DH" }, "bait")}</div>
      <div class="adm-field"><span>Pêcheurs</span>${pick("people", { 1: "1", 2: "2", 3: "3" }, "1")}</div>
      <div class="adm-field"><span>Statut</span>${pick("status", STATUS_SHORT, "confirmed")}</div>
      <label class="adm-field"><span>Note</span><textarea name="adminNotes"></textarea></label>
      <div class="sheet-foot"><button class="btn btn-ghost" type="button" data-cancel>Annuler</button><button class="btn btn-orange">Ajouter</button></div></form>`, (root) => {
      bindPicks(root);
      root.querySelector("[data-cancel]").onclick = closeSheet;
      root.querySelector("#resForm").onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const body = { name: f.get("name"), phone: f.get("phone"), date: f.get("date"), adminNotes: f.get("adminNotes"), slot: picked(root, "slot"), formula: picked(root, "formula"), people: +picked(root, "people"), status: picked(root, "status") };
        try { const r = await api("/admin/reservations", { method: "POST", body }); S.res.push(r); closeSheet(); renderAll(); toast("Réservation ajoutée."); }
        catch (ex) { toast({ bad_name: "Nom manquant.", bad_phone: "Téléphone invalide.", bad_date: "Date invalide.", bad_people: "1 à 3 pêcheurs." }[ex.message] || "Échec de l'ajout.", true); }
      };
    });
  });

  /* =========================================================
     STATISTIQUES
     ========================================================= */
  $("#statPeriod").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.period = b.dataset.p; $$("#statPeriod button").forEach((x) => x.classList.toggle("is-on", x === b)); renderStats(); });
  function monthsOfPeriod() {
    const now = new Date(todayIso() + "T12:00:00");
    const out = [];
    if (S.period === "year") for (let m = 0; m < 12; m++) out.push(`${now.getFullYear()}-${String(m + 1).padStart(2, "0")}`);
    else if (S.period === "12m") for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }
    else {
      const ms = S.res.map((r) => r.date.slice(0, 7)).sort();
      let a = ms[0] || todayIso().slice(0, 7), b = ms[ms.length - 1] || a;
      if (b < todayIso().slice(0, 7)) b = todayIso().slice(0, 7);
      for (let [y, m] = a.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= b; m === 12 ? (y++, m = 1) : m++) out.push(`${y}-${String(m).padStart(2, "0")}`);
    }
    return out;
  }
  function renderStats() {
    if (S.tab !== "stats" && $("#view-stats").hidden) { /* render lazily but keep KPIs fresh */ }
    const months = monthsOfPeriod();
    const inP = S.res.filter((r) => months.includes(r.date.slice(0, 7)));
    const act = inP.filter(active);
    const paid = inP.filter((r) => r.status === "paid").reduce((s, r) => s + r.total, 0);
    const expected = act.filter((r) => r.status !== "paid").reduce((s, r) => s + r.total, 0);
    const people = act.reduce((s, r) => s + r.people, 0);
    const cancelRate = inP.length ? Math.round((inP.filter((r) => !active(r)).length / inP.length) * 100) : 0;
    $("#statKpis").innerHTML =
      kpi("Revenu encaissé", dh(paid), "réservations payées", "accent") +
      kpi("Revenu à venir", dh(expected), "confirmées + en attente") +
      kpi("Réservations", act.length, `${people} pêcheurs`) +
      kpi("Panier moyen", act.length ? dh(act.reduce((s, r) => s + r.total, 0) / act.length) : "-", `annulations ${cancelRate}%`, cancelRate > 20 ? "warn" : "");

    const grid = $("#statGrid");
    const w = Math.max(280, (grid.clientWidth || 600) - 38);
    grid.innerHTML =
      card("Revenu par mois", "Selon la date de la sortie · payé, confirmé et en attente", monthChart(months, inP, w), true) +
      card("Statuts", `${inP.length} réservation${inP.length > 1 ? "s" : ""} sur la période`, donut(inP)) +
      card("Formules", "Appâts ou leurres, en réservations et en revenu", splitBars(act, "formula", FORMULA)) +
      card("Créneaux", "Matin, après-midi ou flexible", splitBars(act, "slot", SLOT)) +
      card("Taille des groupes", "Nombre de pêcheurs par réservation", splitBars(act, "people", { 1: "1 pêcheur", 2: "2 pêcheurs", 3: "3 pêcheurs" })) +
      card("Les 14 prochains jours", `Pêcheurs réservés par jour (max ${MAX_PEOPLE})`, upcoming(), true);
  }
  const card = (title, sub, body, wide) => `<figure class="stat-card ${wide ? "wide" : ""}"><h3>${esc(title)}</h3><p>${esc(sub)}</p>${body}</figure>`;
  function niceMax(v) { if (v <= 0) return 2000; const p = 10 ** Math.floor(Math.log10(v / 4)); const step = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= v / 4); return step * Math.ceil(v / step); }
  function monthChart(months, rs, W) {
    const H = 230, L = 44, R = 6, T = 18, B = 26;
    const data = months.map((m) => {
      const of = rs.filter((r) => r.date.startsWith(m) && active(r));
      const sum = (st) => of.filter((r) => r.status === st).reduce((s, r) => s + r.total, 0);
      return { m, paid: sum("paid"), confirmed: sum("confirmed"), pending: sum("pending") };
    });
    const max = niceMax(Math.max(...data.map((d) => d.paid + d.confirmed + d.pending)));
    const band = (W - L - R) / data.length, bw = Math.min(26, band * 0.62);
    const y = (v) => T + (H - T - B) * (1 - v / max);
    const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
    const cur = todayIso().slice(0, 7);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Revenu par mois">`;
    ticks.forEach((t) => { s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="${t ? "grid" : "base"}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${compact(t)}</text>`; });
    data.forEach((d, i) => {
      const cx = L + band * i + band / 2;
      let base = 0;
      ["paid", "confirmed", "pending"].forEach((k) => {
        if (!d[k]) return;
        s += `<rect x="${cx - bw / 2}" y="${y(base + d[k])}" width="${bw}" height="${y(base) - y(base + d[k])}" rx="3" fill="${COLORS[k]}"><title>${MONTHS[+d.m.slice(5) - 1]} ${d.m.slice(0, 4)} · ${STATUS[k]} : ${dh(d[k])}</title></rect>`;
        base += d[k];
      });
      if (base) s += `<text x="${cx}" y="${y(base) - 5}" text-anchor="middle" class="val">${compact(base)}</text>`;
      const lab = MONTHS[+d.m.slice(5) - 1];
      if (data.length <= 14 || i % 2 === 0) s += `<text x="${cx}" y="${H - 8}" text-anchor="middle" ${d.m === cur ? 'style="fill:#3fe0d0"' : ""}>${W < 420 ? lab.slice(0, 1) : lab}</text>`;
    });
    s += "</svg>";
    return s + `<div class="legend">${["paid", "confirmed", "pending"].map((k) => `<span><i class="dot ${k}"></i>${STATUS[k]} <b>${dh(data.reduce((a, d) => a + d[k], 0))}</b></span>`).join("")}</div>`;
  }
  function donut(rs) {
    const counts = Object.keys(STATUS).map((k) => [k, rs.filter((r) => r.status === k).length]);
    const total = rs.length;
    const R = 52, C = 2 * Math.PI * R;
    let off = 0, arcs = "";
    if (total) counts.forEach(([k, n]) => {
      if (!n) return;
      const len = (n / total) * C;
      arcs += `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${COLORS[k]}" stroke-width="20" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${STATUS[k]} : ${n}</title></circle>`;
      off += len;
    });
    else arcs = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="rgba(191,248,255,.1)" stroke-width="20"/>`;
    return `<div class="donut-wrap"><svg class="chart" viewBox="0 0 140 140">${arcs}<text x="70" y="68" text-anchor="middle" style="font-size:24px;fill:#e8f6fa">${total}</text><text x="70" y="86" text-anchor="middle">résa.</text></svg>
      <div class="legend">${counts.map(([k, n]) => `<span><i class="dot ${k}"></i>${STATUS[k]} <b>${n}</b></span>`).join("")}</div></div>`;
  }
  function splitBars(rs, key, labels) {
    const total = rs.length || 1;
    return `<div class="split">${Object.entries(labels).map(([k, lab]) => {
      const of = rs.filter((r) => String(r[key]) === k);
      const rev = of.reduce((s, r) => s + r.total, 0);
      return `<div class="split-row"><header><span>${esc(lab)}</span><b>${of.length} · ${dh(rev)}</b></header><div class="split-bar"><i style="width:${(of.length / total) * 100}%"></i></div></div>`;
    }).join("")}</div>`;
  }
  function upcoming() {
    const today = todayIso();
    return `<div class="upcoming">${Array.from({ length: 14 }, (_, i) => {
      const d = addDays(today, i);
      const n = S.res.filter((r) => r.date === d && active(r)).reduce((s, r) => s + r.people, 0);
      return `<div title="${esc(frDate(d))} : ${n} pêcheur${n > 1 ? "s" : ""}"><i class="${n >= MAX_PEOPLE ? "full" : n ? "some" : ""}" style="height:${Math.max(4, Math.min(1, n / MAX_PEOPLE) * 100)}%"></i><small>${new Date(d + "T12:00:00").getDate()}</small></div>`;
    }).join("")}</div><div class="legend"><span><i class="dot" style="background:var(--cyan)"></i>places réservées</span><span><i class="dot" style="background:var(--orange)"></i>complet</span></div>`;
  }
  window.addEventListener("resize", () => { if (S.tab === "stats") renderStats(); });

  /* =========================================================
     TABLEAU DE CHASSE
     ========================================================= */
  const FISH_FILTERS = { all: "Toutes", caught: "Harponnées", todo: "À harponner", shark: "Requins", bait: "Appâts", archived: "Archivées" };
  function fishFiltered() {
    const q = norm(S.fishQ.trim());
    return [...S.fish].sort((a, b) => a.order - b.order).filter((f) => {
      const ok = { all: !f.archived, caught: f.caught && !f.archived, todo: !f.caught && !f.archived, shark: f.group === "shark" && !f.archived, bait: f.bait && !f.archived, archived: f.archived }[S.fishFilter];
      return ok && (!q || [...Object.values(f.names || {}), f.scientific, f.nickname].some((v) => norm(v).includes(q)));
    });
  }
  function renderFish() {
    const board = S.fish.filter((f) => !f.archived && !f.bait);
    const caught = board.filter((f) => f.caught).length;
    $("#fishScore").innerHTML = `<b>${caught}<span style="color:var(--muted);font-size:1rem">/${board.length}</span></b><div><small style="color:var(--muted)">espèces harponnées</small></div><div class="score-bar"><i style="width:${board.length ? (caught / board.length) * 100 : 0}%"></i></div>`;
    $("#fishFilter").innerHTML = Object.entries(FISH_FILTERS).map(([k, v]) => {
      const n = S.fish.filter((f) => ({ all: !f.archived, caught: f.caught && !f.archived, todo: !f.caught && !f.archived, shark: f.group === "shark" && !f.archived, bait: f.bait && !f.archived, archived: f.archived }[k])).length;
      return `<button class="adm-chip ${S.fishFilter === k ? "is-on" : ""}" data-ff="${k}">${v} <i>${n}</i></button>`;
    }).join("");
    const list = fishFiltered();
    $("#fishList").innerHTML = list.length ? list.map((f) => `<li class="fish-row ${f.archived ? "archived" : ""}" data-id="${esc(f.id)}">
        <span class="fish-thumb">${f.image ? `<img src="${esc(f.image)}" alt="" loading="lazy" />` : ""}</span>
        <div><h4>${esc(f.names.fr)}</h4><p>${esc(f.scientific)}</p><div class="tags"><i class="mini ${f.rarity}">${RARITY[f.rarity] || ""}</i>${f.group === "shark" ? '<i class="mini">Requin</i>' : ""}${f.bait ? '<i class="mini">Appât</i>' : ""}${f.youtube ? '<i class="mini">▶ vidéo</i>' : ""}</div></div>
        <label class="switch" data-noopen><input type="checkbox" ${f.caught ? "checked" : ""} data-caught aria-label="Harponné : ${esc(f.names.fr)}"><span class="track"></span><span class="lbl">Harponné</span></label>
        <div class="fish-actions" data-noopen>
          <span class="fish-pos mono">#${list.indexOf(f) + 1}</span>
          <button class="ico-btn" data-act="up" title="Monter dans la liste" aria-label="Monter" ${list.indexOf(f) === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
          <button class="ico-btn" data-act="down" title="Descendre dans la liste" aria-label="Descendre" ${list.indexOf(f) === list.length - 1 ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>
          <button class="act-btn" data-act="edit">Modifier</button>
          <button class="ico-btn ${f.archived ? "on" : ""}" data-act="archive" title="${f.archived ? "Remettre sur le site" : "Archiver (masquer du site)"}" aria-label="${f.archived ? "Désarchiver" : "Archiver"}">${f.archived ? `<svg viewBox="0 0 24 24"><path d="M3 4h18v4H3zM5 8v12h14V8M12 18v-6M9 14l3-3 3 3"/></svg>` : `<svg viewBox="0 0 24 24"><path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4"/></svg>`}</button>
          <button class="ico-btn danger" data-act="delete" title="Supprimer" aria-label="Supprimer"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
        </div>
      </li>`).join("") : `<li class="adm-empty">Aucune espèce.</li>`;
  }
  $("#fishFilter").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.fishFilter = b.dataset.ff; renderFish(); });
  let fq; $("#fishSearch").addEventListener("input", (e) => { clearTimeout(fq); fq = setTimeout(() => { S.fishQ = e.target.value; renderFish(); }, 150); });
  $("#fishList").addEventListener("change", async (e) => {
    const cb = e.target.closest("[data-caught]");
    if (!cb) return;
    const f = S.fish.find((x) => x.id === cb.closest(".fish-row").dataset.id);
    f.caught = cb.checked;
    try { await api("/admin/fish/" + encodeURIComponent(f.id), { method: "PUT", body: { caught: f.caught } }); toast(f.caught ? `${f.names.fr} : harponné ✓` : `${f.names.fr} : à harponner`); renderFish(); }
    catch { f.caught = !f.caught; cb.checked = f.caught; toast("Échec de l'enregistrement.", true); }
  });
  $("#fishList").addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]");
    const row = e.target.closest(".fish-row");
    if (!row) return;
    const f = S.fish.find((x) => x.id === row.dataset.id);
    if (act) return fishAction(act.dataset.act, f, act);
    if (e.target.closest("[data-noopen]")) return;
    fishSheet(f);
  });
  async function fishAction(act, f, btn) {
    if (act === "edit") return fishSheet(f);
    if (act === "up" || act === "down") {
      const list = fishFiltered();
      const i = list.indexOf(f), j = act === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      // swap the two fish in the full order, then save the whole order
      const all = [...S.fish].sort((a, b) => a.order - b.order);
      const a = all.indexOf(f), b = all.indexOf(list[j]);
      [all[a], all[b]] = [all[b], all[a]];
      all.forEach((x, k) => { x.order = k; });
      renderFish();
      const moved = $(`.fish-row[data-id="${CSS.escape(f.id)}"]`);
      if (moved) { moved.classList.add("moved"); moved.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
      try { await api("/admin/fish/reorder", { method: "POST", body: { ids: all.map((x) => x.id) } }); }
      catch { toast("Échec du déplacement.", true); }
      return;
    }
    if (act === "archive") {
      const next = !f.archived;
      try {
        await api("/admin/fish/" + encodeURIComponent(f.id), { method: "PUT", body: { archived: next } });
        f.archived = next;
        renderFish();
        toast(next ? `${f.names.fr} : archivé (masqué du site)` : `${f.names.fr} : remis sur le site`);
      } catch { toast("Échec de l'enregistrement.", true); }
      return;
    }
    if (act === "delete") {
      if (!confirm(`Supprimer définitivement « ${f.names.fr} » du tableau de chasse ?\n\nAstuce : « Archiver » la masque du site sans la perdre.`)) return;
      try { await api("/admin/fish/" + encodeURIComponent(f.id), { method: "DELETE" }); S.fish = S.fish.filter((x) => x !== f); renderFish(); toast("Espèce supprimée."); }
      catch { toast("Suppression impossible.", true); }
    }
  }
  $("#addFish").addEventListener("click", () => fishSheet(null));

  function fishSheet(f) {
    const isNew = !f;
    f = f || { names: { fr: "", en: "", ar: "" }, scientific: "", nickname: "", rarity: "common", caught: false, catch: {}, youtube: "", image: "", description: {}, range: {}, maxLength: null, maxWeight: null, depth: "", bait: false, group: "", archived: false };
    const c = f.catch || {};
    const v = (x) => esc(x ?? "");
    openSheet(isNew ? "Nouvelle espèce" : f.names.fr, `<form id="fishForm">
      <div class="photo-pick"><div class="prev" id="photoPrev">${f.image ? `<img src="${v(f.image)}" alt="" />` : '<small style="color:var(--muted)">Pas de photo</small>'}</div>
        <label class="btn btn-ghost btn-sm">Changer la photo<input type="file" id="photoInput" accept="image/png,image/webp,image/jpeg" /></label></div>
      <p style="color:var(--muted);font-size:.8rem;margin:-6px 0 14px">PNG ou WebP à fond transparent, poisson de profil, tête à gauche.</p>
      <div class="checks">
        <label class="check"><input type="checkbox" name="caught" ${f.caught ? "checked" : ""}/>Harponné par Rachid</label>
        <label class="check"><input type="checkbox" name="shark" ${f.group === "shark" ? "checked" : ""}/>Requin</label>
        <label class="check"><input type="checkbox" name="bait" ${f.bait ? "checked" : ""}/>Appât vivant</label>
        <label class="check"><input type="checkbox" name="archived" ${f.archived ? "checked" : ""}/>Masquer du site</label>
      </div>
      <p class="sheet-sec">La prise de Rachid</p>
      <div class="grid-2c">
        <label class="adm-field"><span>Date</span><input name="c_date" value="${v(c.date)}" placeholder="ex. 12 mars 2026" /></label>
        <label class="adm-field"><span>Lieu</span><input name="c_location" value="${v(c.location)}" placeholder="ex. Plage David" /></label>
        <label class="adm-field"><span>Poids</span><input name="c_weight" value="${v(c.weight)}" placeholder="ex. 8,4 kg" /></label>
        <label class="adm-field"><span>Taille</span><input name="c_length" value="${v(c.length)}" placeholder="ex. 92 cm" /></label>
      </div>
      <label class="adm-field"><span>Notes</span><textarea name="c_notes">${v(c.notes)}</textarea></label>
      <label class="adm-field"><span>Lien YouTube de la prise</span><input name="youtube" value="${v(f.youtube)}" inputmode="url" placeholder="https://youtu.be/…" /></label>
      <p class="sheet-sec">Fiche de l'espèce</p>
      <label class="adm-field"><span>Nom (français)</span><input name="n_fr" value="${v(f.names.fr)}" required /></label>
      <div class="grid-2c">
        <label class="adm-field"><span>Nom (anglais)</span><input name="n_en" value="${v(f.names.en)}" /></label>
        <label class="adm-field"><span>Nom (arabe)</span><input name="n_ar" value="${v(f.names.ar)}" dir="rtl" /></label>
        <label class="adm-field"><span>Nom scientifique</span><input name="scientific" value="${v(f.scientific)}" /></label>
        <label class="adm-field"><span>Surnom (grand texte)</span><input name="nickname" value="${v(f.nickname)}" /></label>
      </div>
      <div class="adm-field"><span>Rareté</span>${pick("rarity", RARITY, f.rarity)}</div>
      <div class="grid-3c">
        <label class="adm-field"><span>Taille max (cm)</span><input name="maxLength" value="${v(f.maxLength)}" inputmode="numeric" /></label>
        <label class="adm-field"><span>Poids max (kg)</span><input name="maxWeight" value="${v(f.maxWeight)}" inputmode="decimal" /></label>
        <label class="adm-field"><span>Profondeur</span><input name="depth" value="${v(f.depth)}" /></label>
      </div>
      <label class="adm-field"><span>Description (français)</span><textarea name="d_fr">${v(f.description?.fr)}</textarea></label>
      <label class="adm-field"><span>Description (anglais)</span><textarea name="d_en">${v(f.description?.en)}</textarea></label>
      <label class="adm-field"><span>Description (arabe)</span><textarea name="d_ar" dir="rtl">${v(f.description?.ar)}</textarea></label>
      <label class="adm-field"><span>Où le trouver (français)</span><input name="r_fr" value="${v(f.range?.fr)}" /></label>
      <div class="sheet-foot">${isNew ? "" : '<button class="btn btn-danger" type="button" data-del>Supprimer</button>'}<button class="btn btn-orange">${isNew ? "Ajouter" : "Enregistrer"}</button></div>
    </form>`, (root) => {
      bindPicks(root);
      let image = f.image, aspect = f.aspect;
      root.querySelector("#photoInput").onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append("image", file);
        root.querySelector("#photoPrev").innerHTML = '<small style="color:var(--muted)">Envoi…</small>';
        try {
          const { url } = await api("/admin/upload", { method: "POST", body: fd });
          const img = new Image();
          img.onload = () => { aspect = +(img.naturalWidth / img.naturalHeight).toFixed(4); };
          img.src = url;
          image = url;
          root.querySelector("#photoPrev").innerHTML = `<img src="${esc(url)}" alt="" />`;
          toast("Photo envoyée. Pensez à enregistrer.");
        } catch (ex) { root.querySelector("#photoPrev").innerHTML = ""; toast(ex.message === "file_too_large" ? "Photo trop lourde (10 Mo max)." : "Envoi impossible.", true); }
      };
      const del = root.querySelector("[data-del]");
      if (del) del.onclick = async () => {
        if (!confirm(`Supprimer « ${f.names.fr} » du tableau de chasse ? (Astuce : « Masquer du site » la garde de côté.)`)) return;
        try { await api("/admin/fish/" + encodeURIComponent(f.id), { method: "DELETE" }); S.fish = S.fish.filter((x) => x !== f); closeSheet(); renderFish(); toast("Espèce supprimée."); }
        catch { toast("Suppression impossible.", true); }
      };
      root.querySelector("#fishForm").onsubmit = async (e) => {
        e.preventDefault();
        const d = new FormData(e.target);
        const num = (x) => (String(x).trim() === "" ? null : Number(String(x).replace(",", ".")));
        const body = {
          names: { ...(f.names || {}), fr: d.get("n_fr").trim(), en: d.get("n_en").trim(), ar: d.get("n_ar").trim() },
          scientific: d.get("scientific").trim(), nickname: d.get("nickname").trim(), rarity: picked(root, "rarity") || "common",
          caught: !!d.get("caught"), group: d.get("shark") ? "shark" : undefined, bait: !!d.get("bait"), archived: !!d.get("archived"),
          catch: { date: d.get("c_date").trim(), location: d.get("c_location").trim(), weight: d.get("c_weight").trim(), length: d.get("c_length").trim(), notes: d.get("c_notes").trim() },
          youtube: d.get("youtube").trim(), maxLength: num(d.get("maxLength")), maxWeight: num(d.get("maxWeight")), depth: d.get("depth").trim(),
          description: { ...(f.description || {}), fr: d.get("d_fr").trim(), en: d.get("d_en").trim(), ar: d.get("d_ar").trim() },
          range: { ...(f.range || {}), fr: d.get("r_fr").trim() },
          image, aspect,
        };
        if (!body.group) body.group = "";
        try {
          if (isNew) S.fish.push(await api("/admin/fish", { method: "POST", body }));
          else Object.assign(f, await api("/admin/fish/" + encodeURIComponent(f.id), { method: "PUT", body }));
          closeSheet(); renderFish(); toast(isNew ? "Espèce ajoutée." : "Fiche enregistrée.");
        } catch { toast("Échec de l'enregistrement.", true); }
      };
    });
  }

  /* ---------- go ---------- */
  if (token.get()) start(); else showLogin();
})();
