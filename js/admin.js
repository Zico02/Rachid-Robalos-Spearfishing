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

  /* ---------- installed on the phone (admin.webmanifest + admin-sw.js) ---------- */
  const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" }).catch(() => {});

  const INSTALL_KEY = "rr-admin-install"; // the card was closed
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let installPrompt = null;
  function showInstall() {
    const can = !installed() && !localStorage.getItem(INSTALL_KEY) && matchMedia("(pointer: coarse)").matches && (installPrompt || isIos);
    $("#install").hidden = !can;
    $("#installBtn").hidden = !installPrompt;
    if (isIos) $("#installText").innerHTML = "Touchez <b>Partager</b>, puis <b>Sur l'écran d'accueil</b>.";
  }
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; showInstall(); });
  window.addEventListener("appinstalled", () => { installPrompt = null; $("#install").hidden = true; });
  $("#installBtn").addEventListener("click", async () => {
    if (!installPrompt) return;
    const p = installPrompt;
    installPrompt = null; // it can only be used once
    p.prompt();
    await p.userChoice;
    showInstall();
  });
  $("#installClose").addEventListener("click", () => { localStorage.setItem(INSTALL_KEY, "1"); showInstall(); });
  showInstall();

  /* ---------- API ---------- */
  const TOKEN_KEY = "rr-admin";
  const token = { get: () => localStorage.getItem(TOKEN_KEY), set: (t) => localStorage.setItem(TOKEN_KEY, t), clear: () => localStorage.removeItem(TOKEN_KEY) };
  async function api(path, opts = {}) {
    const headers = { ...(opts.body && !(opts.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), Authorization: "Bearer " + (token.get() || "") };
    const res = await fetch("/api" + path, { ...opts, headers, body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body });
    if (res.status === 401 && path !== "/admin/login") { token.clear(); showLogin(); throw new Error("unauthorized"); }
    if (!res.ok) { let e = {}; try { e = await res.json(); } catch {} throw Object.assign(new Error(e.error || "http_" + res.status), { info: e }); }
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
        : ex.message === "bad_password" ? `Mot de passe incorrect.${ex.info?.left ? ` Encore ${ex.info.left} essai${ex.info.left > 1 ? "s" : ""}.` : ""}`
        : ex.message === "locked" ? `Trop d'essais. Réessayez dans ${ex.info?.minutes || 15} minute${(ex.info?.minutes || 15) > 1 ? "s" : ""}.`
        : !navigator.onLine ? "Pas de connexion internet. Vérifiez votre réseau, puis réessayez."
        : "Le serveur du site n'est pas lancé. Dans le dossier du projet, lancez « npm start », puis rouvrez cette page.";
    } finally { btn.disabled = false; btn.textContent = "Entrer"; }
  });
  const logout = () => { token.clear(); showLogin(); };
  $("#logout").addEventListener("click", logout);
  // easy to touch by mistake on a phone, so it asks first
  $("#logoutPhone").addEventListener("click", () => { if (confirm("Se déconnecter ? Il faudra retaper le mot de passe.")) logout(); });

  /* ---------- state ---------- */
  const S = { res: [], fish: [], tab: "reservations", when: "upcoming", status: "all", q: "", period: "12m", fishFilter: "all", fishQ: "", blocked: [], cal: todayIso().slice(0, 7), best: [], weather: null, prices: { bait: 500, lure: 600 } };

  let loadedAt = 0;
  async function loadData() {
    const [res, fish, blocked, best, prices] = await Promise.all([api("/admin/reservations"), api("/admin/fish"), api("/admin/blocked"), api("/admin/best"), api("/admin/prices")]);
    return { res, fish, blocked, best, prices };
  }
  function showOffline(on) {
    $("#app").classList.toggle("is-offline", on);
    $("#offline").hidden = !on;
    if (!on) return;
    $("#offlineTitle").textContent = navigator.onLine ? "Chargement impossible" : "Pas de connexion";
    $("#offlineText").textContent = navigator.onLine ? "Le site ne répond pas. Réessayez dans un instant." : "Vos réservations s'afficheront dès que le téléphone aura du réseau.";
  }

  async function start() {
    $("#login").hidden = true;
    $("#app").hidden = false;
    try {
      Object.assign(S, await loadData());
      loadedAt = Date.now();
      showOffline(false);
      renderAll();
      // sea & wind forecast: loaded on the side, the page does not wait for it
      api("/admin/weather").then((w) => { S.weather = w; renderAvail(); }).catch(() => { S.weather = { error: true }; renderSea(); });
    } catch (e) { if (e.message !== "unauthorized") { loadedAt = 0; showOffline(true); } }
  }
  function renderAll() { renderBadge(); renderReservations(); renderStats(); renderFish(); renderAvail(); renderBest(); renderPrices(); }

  /* ---------- TARIFS (price per person of each formula) ---------- */
  const priceForm = $("#priceForm");
  const priceVal = (k) => { const v = priceForm.elements[k].value.trim(); return /^\d+$/.test(v) ? +v : NaN; };
  const priceOk = (n) => Number.isInteger(n) && n >= 1 && n <= 20000;
  function renderPrices() {
    ["bait", "lure"].forEach((k) => { priceForm.elements[k].value = S.prices[k]; });
    $("#priceDate").textContent = S.prices.updatedAt ? `Dernière modification : ${new Date(S.prices.updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : "";
    previewPrices();
  }
  function previewPrices() {
    let ok = true, changed = false;
    ["bait", "lure"].forEach((k) => {
      const n = priceVal(k), good = priceOk(n);
      ok = ok && good;
      changed = changed || n !== S.prices[k];
      const card = priceForm.querySelector(`[data-price="${k}"]`);
      card.classList.toggle("is-bad", !good);
      card.querySelector(".price-prev").innerHTML = [1, 2, 3].map((p) => `<span><small>${p} pêcheur${p > 1 ? "s" : ""}</small><b class="mono">${good ? dh(n * p) : "—"}</b></span>`).join("");
    });
    $("#priceSave").disabled = $("#priceReset").disabled = !changed;
    if (!ok) $("#priceSave").disabled = true;
  }
  priceForm.addEventListener("input", previewPrices);
  $("#priceReset").addEventListener("click", renderPrices);
  priceForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = { bait: priceVal("bait"), lure: priceVal("lure") };
    if (!priceOk(body.bait) || !priceOk(body.lure)) return;
    $("#priceSave").disabled = true;
    try { S.prices = await api("/admin/prices", { method: "PUT", body }); renderPrices(); toast("Tarifs enregistrés. Le site est à jour."); }
    catch (ex) { previewPrices(); if (ex.message !== "unauthorized") toast("Échec de l'enregistrement.", true); }
  });

  /* ---------- MEILLEURES PRISES (sticker wall on the site) ---------- */
  const IC = {
    up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  };
  function renderBest() {
    const list = [...S.best].sort((a, b) => a.order - b.order);
    $("#bestList").innerHTML = list.length ? list.map((b, i) => `<li class="best-card ${b.hidden ? "is-hidden" : ""}" data-id="${esc(b.id)}">
        <div class="best-pic" data-act="edit"><img src="${esc(b.image)}" alt="" loading="lazy" />${b.hidden ? '<span class="best-flag">Masquée</span>' : ""}</div>
        <p class="best-cap" data-act="edit">${esc(b.caption?.fr) || '<i style="color:var(--muted)">Sans légende</i>'}</p>
        <div class="best-actions">
          <span class="fish-pos mono">#${i + 1}</span>
          <button class="ico-btn" data-act="up" title="Plus tôt sur le site" aria-label="Monter" ${i === 0 ? "disabled" : ""}>${IC.up}</button>
          <button class="ico-btn" data-act="down" title="Plus tard sur le site" aria-label="Descendre" ${i === list.length - 1 ? "disabled" : ""}>${IC.down}</button>
          <button class="btn btn-ghost btn-sm best-edit" data-act="edit">Modifier</button>
          <button class="ico-btn ${b.hidden ? "on" : ""}" data-act="hide" title="${b.hidden ? "Remettre sur le site" : "Masquer du site"}" aria-label="${b.hidden ? "Afficher" : "Masquer"}">${b.hidden ? IC.eyeOff : IC.eye}</button>
          <button class="ico-btn danger" data-act="delete" title="Supprimer" aria-label="Supprimer">${IC.del}</button>
        </div>
      </li>`).join("") : '<li class="empty">Aucune photo pour le moment. Ajoutez la première !</li>';
  }
  $("#bestList").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    const card = e.target.closest(".best-card");
    if (!btn || !card) return;
    const b = S.best.find((x) => x.id === card.dataset.id);
    const act = btn.dataset.act;
    if (act === "edit") return bestSheet(b);
    if (act === "up" || act === "down") {
      const list = [...S.best].sort((x, y) => x.order - y.order);
      const i = list.indexOf(b), j = act === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      list.forEach((x, k) => { x.order = k; });
      renderBest();
      try { S.best = await api("/admin/best/reorder", { method: "POST", body: { ids: list.map((x) => x.id) } }); renderBest(); }
      catch { toast("Échec de l'enregistrement.", true); }
      return;
    }
    if (act === "hide") {
      try { Object.assign(b, await api("/admin/best/" + encodeURIComponent(b.id), { method: "PUT", body: { hidden: !b.hidden } })); renderBest(); toast(b.hidden ? "Photo masquée du site." : "Photo remise sur le site."); }
      catch { toast("Échec de l'enregistrement.", true); }
      return;
    }
    if (act === "delete") {
      if (!confirm("Supprimer définitivement cette photo des meilleures prises ?\n\nAstuce : l'œil la masque du site sans la perdre.")) return;
      try { await api("/admin/best/" + encodeURIComponent(b.id), { method: "DELETE" }); S.best = S.best.filter((x) => x !== b); S.best.sort((x, y) => x.order - y.order).forEach((x, k) => { x.order = k; }); renderBest(); toast("Photo supprimée."); }
      catch { toast("Suppression impossible.", true); }
    }
  });
  $("#addBest").addEventListener("click", () => bestSheet(null));
  function bestSheet(b) {
    const isNew = !b;
    b = b || { image: "", caption: { fr: "", en: "", ar: "" }, hidden: false };
    const v = (x) => esc(x ?? "");
    openSheet(isNew ? "Nouvelle photo" : "Modifier la photo", `<form id="bestForm">
      <div class="photo-pick best-pick"><div class="prev" id="bestPrev">${b.image ? `<img src="${v(b.image)}" alt="" />` : '<small style="color:var(--muted)">Pas de photo</small>'}</div>
        <label class="btn btn-ghost btn-sm">${isNew ? "Choisir la photo" : "Changer la photo"}<input type="file" id="bestInput" accept="image/png,image/webp,image/jpeg" /></label></div>
      <p style="color:var(--muted);font-size:.8rem;margin:-6px 0 14px">Photo détourée en sticker (PNG ou WebP transparent), 4 Mo max.</p>
      <label class="adm-field"><span>Légende (français)</span><input name="fr" value="${v(b.caption?.fr)}" maxlength="160" placeholder="ex. Un mérou de 18 kg à Plage David" /></label>
      <label class="adm-field"><span>Légende (anglais)</span><input name="en" value="${v(b.caption?.en)}" maxlength="160" /></label>
      <label class="adm-field"><span>Légende (arabe / darija)</span><input name="ar" value="${v(b.caption?.ar)}" maxlength="160" dir="rtl" /></label>
      <div class="checks"><label class="check"><input type="checkbox" name="hidden" ${b.hidden ? "checked" : ""}/>Masquer du site</label></div>
      <div class="sheet-foot">${isNew ? '<button class="btn btn-ghost" type="button" data-cancel>Annuler</button>' : '<button class="btn btn-danger" type="button" data-del>Supprimer</button>'}<button class="btn btn-orange">${isNew ? "Ajouter" : "Enregistrer"}</button></div>
    </form>`, (root) => {
      let image = b.image;
      root.querySelector("#bestInput").onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append("image", file);
        root.querySelector("#bestPrev").innerHTML = '<small style="color:var(--muted)">Envoi…</small>';
        try {
          const { url } = await api("/admin/upload", { method: "POST", body: fd });
          image = url;
          root.querySelector("#bestPrev").innerHTML = `<img src="${esc(url)}" alt="" />`;
        } catch (ex) { root.querySelector("#bestPrev").innerHTML = ""; toast(ex.message === "file_too_large" ? "Photo trop lourde (4 Mo max)." : "Envoi impossible.", true); }
      };
      const cancel = root.querySelector("[data-cancel]");
      if (cancel) cancel.onclick = closeSheet;
      const del = root.querySelector("[data-del]");
      if (del) del.onclick = async () => {
        if (!confirm("Supprimer définitivement cette photo des meilleures prises ?")) return;
        try { await api("/admin/best/" + encodeURIComponent(b.id), { method: "DELETE" }); S.best = S.best.filter((x) => x.id !== b.id); S.best.sort((x, y) => x.order - y.order).forEach((x, k) => { x.order = k; }); closeSheet(); renderBest(); toast("Photo supprimée."); }
        catch { toast("Suppression impossible.", true); }
      };
      root.querySelector("#bestForm").onsubmit = async (e) => {
        e.preventDefault();
        if (!image) return toast("Choisissez d'abord une photo.", true);
        const d = new FormData(e.target);
        const body = { image, caption: { fr: d.get("fr").trim(), en: d.get("en").trim(), ar: d.get("ar").trim() }, hidden: !!d.get("hidden") };
        try {
          if (isNew) { await api("/admin/best", { method: "POST", body }); S.best = await api("/admin/best"); toast("Photo ajoutée en tête du mur."); }
          else { Object.assign(S.best.find((x) => x.id === b.id), await api("/admin/best/" + encodeURIComponent(b.id), { method: "PUT", body })); toast("Photo enregistrée."); }
          closeSheet(); renderBest();
        } catch { toast("Échec de l'enregistrement.", true); }
      };
    });
  }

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
  // the same bait / lures pictures as on the site's offers
  const GEAR_ART = {
    bait: '<div class="res-gear bait" title="Formule appâts"><img src="assets/lures/crevette.webp" alt="Appâts" /></div>',
    lure: '<div class="res-gear lure" title="Formule leurres"><img class="l1" src="assets/lures/calamar-leurre.webp" alt="" /><img class="l2" src="assets/lures/shad.webp" alt="Leurres" /><img class="l3" src="assets/lures/jig.webp" alt="" /></div>',
  };
  function resCard(r) {
    const wa = waNumber(r.phone);
    const msg = `Bonjour ${r.name}, c'est Rachid Robalos. Je vous confirme votre sortie de pêche du ${frDate(r.date)} (${SLOT[r.slot] || ""}) pour ${r.people} personne${r.people > 1 ? "s" : ""}, formule ${FORMULA[r.formula]}. Total : ${dh(r.total)}. Réf ${r.ref}. Rendez-vous à la Plage David !`;
    return `<article class="res-card ${r.status}" data-id="${r.id}">
      <div class="res-top">
        ${GEAR_ART[r.formula] || ""}
        <div class="res-who"><div class="res-name">${esc(r.name)}</div>
          ${r.email ? `<a class="res-mail" href="mailto:${esc(r.email)}"><svg class="ni" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/></svg><span>${esc(r.email)}</span></a>` : ""}
          <div class="res-meta"><span>${FORMULA[r.formula] || ""}</span><span>${SLOT[r.slot] || ""}</span><span>${r.people} pers.</span><span class="mono">${esc(r.ref)}</span></div></div>
        <div class="res-total"><b>${dh(r.total)}</b><small>${Math.round(r.total / r.people)} × ${r.people}</small></div>
      </div>
      ${r.notes ? `<p class="res-notes"><svg class="ni" viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/></svg><span>${esc(r.notes)}</span></p>` : ""}
      ${r.adminNotes ? `<p class="res-notes admin"><svg class="ni" viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg><span>${esc(r.adminNotes)}</span></p>` : ""}
      <div class="res-actions">
        <a class="res-btn" href="tel:${esc(r.phone.replace(/[^\d+]/g, ""))}"><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>${esc(r.phone)}</a>
        <a class="res-btn wa" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" class="wa-logo"><path d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.4 5 5.2-1.4A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3.1.8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.3-.3-.4-.7-.6z"/></svg>WhatsApp</a>
      </div>
      <div class="res-status">${Object.keys(STATUS).map((k) => `<button class="${k} ${r.status === k ? "is-on" : ""}" data-set="${k}">${STATUS_SHORT[k]}</button>`).join("")}</div>
      <div class="res-more"><small>Reçue le ${esc(new Date(r.createdAt).toLocaleDateString("fr-FR"))}${r.source === "admin" ? " · ajoutée par vous" : " · via le site"}${r.ticketSentAt ? ` · <b class="sent">billet envoyé le ${esc(new Date(r.ticketSentAt).toLocaleDateString("fr-FR"))}</b>` : ""}</small>
        <span class="res-links"><button class="pill-btn" data-pdf title="Ouvrir le billet PDF"><svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg><span>Billet</span></button>${r.status === "confirmed" || r.status === "paid" ? `<button class="pill-btn" data-resend title="Renvoyer le billet par e-mail"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/></svg><span>Renvoyer</span></button>` : ""}<button class="pill-btn" data-note title="Note interne"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg><span>Note</span></button><button class="pill-btn danger" data-del title="Supprimer la réservation"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg><span>Supprimer</span></button></span></div>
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
      try {
        const { mail, ...saved } = await api("/admin/reservations/" + r.id, { method: "PATCH", body: { status: r.status } });
        Object.assign(r, saved);
        if (mail) { renderReservations(); mailToast(r, mail); } else toast(`${r.name} : ${STATUS[r.status]}`);
      }
      catch { r.status = prev; renderReservations(); renderBadge(); toast("Échec de l'enregistrement.", true); }
    }
    if (e.target.closest("[data-note]")) noteSheet(r);
    if (e.target.closest("[data-pdf]")) {
      // opened from a click, so the new tab is not blocked; filled once the PDF arrives
      // (the installed app has no tabs: there the PDF is downloaded instead)
      const win = installed() ? null : window.open("", "_blank");
      try {
        const res = await fetch(`/api/admin/reservations/${r.id}/ticket.pdf`, { headers: { Authorization: "Bearer " + token.get() } });
        if (!res.ok) throw new Error();
        const url = URL.createObjectURL(await res.blob());
        if (win) win.location.href = url;
        else if (installed()) Object.assign(document.createElement("a"), { href: url, download: `billet-${r.ref}.pdf` }).click();
        else window.location.href = url;
      } catch { if (win) win.close(); toast("Impossible d'ouvrir le billet.", true); }
    }
    if (e.target.closest("[data-resend]")) {
      const b = e.target.closest("[data-resend]");
      b.disabled = true; b.classList.add("busy"); b.querySelector("span").textContent = "Envoi…";
      try { const { mail, ticketSentAt } = await api(`/admin/reservations/${r.id}/ticket`, { method: "POST" }); r.ticketSentAt = ticketSentAt; renderReservations(); mailToast(r, mail); }
      catch { renderReservations(); toast("Envoi impossible.", true); }
    }
    if (e.target.closest("[data-del]") && confirm(`Supprimer définitivement la réservation de ${r.name} (${r.ref}) ?`)) {
      try { await api("/admin/reservations/" + r.id, { method: "DELETE" }); S.res = S.res.filter((x) => x !== r); renderAll(); toast("Réservation supprimée."); }
      catch { toast("Suppression impossible.", true); }
    }
  });

  // what happened to the e-mails after a confirmation / a resend
  function mailToast(r, mail) {
    if (mail.reason === "not_configured") return toast(`${r.name} : confirmée. E-mails non configurés (RESEND_API_KEY dans .env).`, true);
    const parts = [];
    if (mail.client === "sent") parts.push("billet envoyé au client");
    else if (mail.client === "error") parts.push("échec de l'envoi au client");
    else if (!r.email) parts.push("pas d'e-mail client");
    if (mail.admin === "sent") parts.push("copie envoyée à Rachid");
    else if (mail.admin === "error") parts.push("échec de la copie");
    const bad = mail.client === "error" || mail.admin === "error";
    toast(`${r.name} : ${STATUS[r.status].toLowerCase()} · ${parts.join(" · ")}`, bad);
  }

  /* ---------- bottom sheet ---------- */
  const sheet = $("#sheet");
  let onSheetClose = null;
  let SHEET_HAND = false; // the fish sheet shows its name in handwriting
  function openSheet(title, html, onReady, titleClass = "") {
    $("#sheetTitle").textContent = title;
    $("#sheetTitle").className = titleClass || (SHEET_HAND ? "hand" : "");
    SHEET_HAND = false;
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
      <label class="adm-field"><span>E-mail (pour lui envoyer le billet)</span><input name="email" type="email" inputmode="email" autocomplete="off" /></label>
      <label class="adm-field"><span>Date de la sortie</span><input name="date" type="date" required value="${addDays(todayIso(), 1)}" /></label>
      <div class="adm-field"><span>Créneau</span>${pick("slot", SLOT, "morning")}</div>
      <div class="adm-field"><span>Formule</span>${pick("formula", { bait: `Appâts · ${dh(S.prices.bait)}`, lure: `Leurres · ${dh(S.prices.lure)}` }, "bait")}</div>
      <div class="adm-field"><span>Pêcheurs</span>${pick("people", { 1: "1", 2: "2", 3: "3" }, "1")}</div>
      <div class="adm-field"><span>Statut</span>${pick("status", STATUS_SHORT, "confirmed")}</div>
      <label class="adm-field"><span>Note</span><textarea name="adminNotes"></textarea></label>
      <div class="sheet-foot"><button class="btn btn-ghost" type="button" data-cancel>Annuler</button><button class="btn btn-orange">Ajouter</button></div></form>`, (root) => {
      bindPicks(root);
      root.querySelector("[data-cancel]").onclick = closeSheet;
      root.querySelector("#resForm").onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const body = { name: f.get("name"), phone: f.get("phone"), email: f.get("email"), date: f.get("date"), adminNotes: f.get("adminNotes"), slot: picked(root, "slot"), formula: picked(root, "formula"), people: +picked(root, "people"), status: picked(root, "status") };
        try { const r = await api("/admin/reservations", { method: "POST", body }); S.res.push(r); closeSheet(); renderAll(); toast("Réservation ajoutée."); }
        catch (ex) { toast({ bad_name: "Nom manquant.", bad_phone: "Téléphone invalide.", bad_date: "Date invalide.", bad_people: "1 à 3 pêcheurs.", bad_email: "E-mail invalide." }[ex.message] || "Échec de l'ajout.", true); }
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
  // same as the catch board: a steel spear through the thumbnail of a speared fish + a red "SPEARED" ink stamp
  const SPEAR_MINI = `<svg class="spear-mini" viewBox="0 0 40 200" aria-hidden="true"><g transform="rotate(14 20 100)">
    <rect x="18" y="20" width="4" height="178" rx="2" fill="url(#admSteel)"/><rect x="17" y="188" width="6" height="11" rx="1.5" fill="#8f9ca3"/>
    <path d="M14.5 24 L20 0 L25.5 24 Z" fill="url(#admSteel)"/><path d="M21.5 34 L31 54 L29.2 55.2 L20 37 Z" fill="#d6dee2"/>
      <g class="spear-blood">
        <ellipse cx="20" cy="66" rx="5.6" ry="3" fill="#a30d17"/><ellipse cx="20.6" cy="65.4" rx="3" ry="1.5" fill="#d21f2b"/>
        <circle cx="27" cy="63" r="1.4" fill="#a30d17"/><circle cx="13.2" cy="68.6" r="1.1" fill="#8a0a13"/>
        <ellipse cx="20" cy="134" rx="6.6" ry="3.5" fill="#a30d17"/><ellipse cx="19.4" cy="133.3" rx="3.4" ry="1.7" fill="#d21f2b"/>
        <path d="M18.2 136 q-1.6 9.5 .9 16.5 q2.7 -6.5 1.7 -16.5 z" fill="#a30d17"/>
        <circle cx="27.4" cy="137.5" r="1.6" fill="#8a0a13"/><circle cx="12.4" cy="131" r="1.2" fill="#a30d17"/><circle cx="23.4" cy="158" r="1.4" fill="#a30d17"/>
      </g></g></svg>`;
  const SPEARED_STAMP = `<svg class="speared-mini" viewBox="0 0 300 92" aria-label="Speared"><g>
    <rect class="ln" x="4" y="4" width="292" height="84" rx="14" stroke-width="7"/><rect class="ln" x="15" y="15" width="270" height="62" rx="9" stroke-width="3"/>
    <text x="150" y="63" text-anchor="middle">SPEARED</text></g></svg>`;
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
        <span class="fish-thumb ${f.caught ? "is-speared" : ""}">${f.image ? `<img src="${esc(f.image)}" alt="" loading="lazy" />` : ""}${f.caught ? SPEAR_MINI : ""}</span>
        <div><h4>${esc(f.names.fr)}</h4><p>${esc(f.scientific)}</p><div class="tags">${f.caught ? SPEARED_STAMP : ""}<i class="mini ${f.rarity}">${RARITY[f.rarity] || ""}</i>${f.group === "shark" ? '<i class="mini">Requin</i>' : ""}${f.bait ? '<i class="mini">Appât</i>' : ""}${f.youtube ? '<i class="mini">▶ vidéo</i>' : ""}</div></div>
        <label class="switch" data-noopen><input type="checkbox" ${f.caught ? "checked" : ""} data-caught aria-label="Harponné : ${esc(f.names.fr)}"><span class="track"></span><span class="lbl">Harponné</span></label>
        <div class="fish-actions" data-noopen>
          <button class="ico-btn grip" data-grip title="Maintenir et glisser pour déplacer" aria-label="Déplacer ${esc(f.names.fr)}"><svg viewBox="0 0 24 24"><path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/></svg></button>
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
  /* ---------- drag & drop: hold the hand and move a species elsewhere in the list ---------- */
  (function fishDrag() {
    const listEl = $("#fishList");
    let drag = null;
    const rows = () => $$(".fish-row", listEl);
    // smooth slide of the other cards when one moves (FLIP)
    function flip(mutate) {
      const before = new Map(rows().map((r) => [r, r.getBoundingClientRect()]));
      mutate();
      rows().forEach((r) => {
        if (drag && r === drag.row) return;
        const a = before.get(r), b = r.getBoundingClientRect();
        if (!a) return;
        const dx = a.left - b.left, dy = a.top - b.top;
        if (!dx && !dy) return;
        r.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.8,.3,1)" });
      });
    }
    function placeAt(x, y) {
      const under = document.elementFromPoint(x, y);
      const target = under && under.closest(".fish-row");
      if (!target || target === drag.row || !listEl.contains(target)) return;
      const r = target.getBoundingClientRect();
      const cols = getComputedStyle(listEl).gridTemplateColumns.split(" ").length;
      // reading order: left/right half on a grid with columns, top/bottom half on a single column
      const after = cols > 1 ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
      const ref = after ? target.nextElementSibling : target;
      if (ref === drag.row) return;
      flip(() => listEl.insertBefore(drag.row, ref));
    }
    function autoScroll() {
      if (!drag) return;
      const edge = 90, y = drag.y, h = window.innerHeight;
      const v = y < edge ? -(edge - y) / 4 : y > h - edge ? (y - (h - edge)) / 4 : 0;
      if (v) { window.scrollBy(0, v); placeAt(drag.x, drag.y); }
      drag.raf = requestAnimationFrame(autoScroll);
    }
    listEl.addEventListener("pointerdown", (e) => {
      const grip = e.target.closest("[data-grip]");
      if (!grip || e.button > 0) return;
      e.preventDefault();
      const row = grip.closest(".fish-row");
      const r = row.getBoundingClientRect();
      const ghost = row.cloneNode(true);
      ghost.classList.add("fish-ghost");
      Object.assign(ghost.style, { width: r.width + "px", height: r.height + "px", left: r.left + "px", top: r.top + "px" });
      document.body.appendChild(ghost);
      row.classList.add("is-dragging");
      document.body.classList.add("is-grabbing");
      drag = { row, ghost, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, startOrder: rows().map((x) => x.dataset.id).join(",") };
      grip.setPointerCapture(e.pointerId);
      drag.raf = requestAnimationFrame(autoScroll);
    });
    window.addEventListener("pointermove", (e) => {
      if (!drag) return;
      drag.x = e.clientX; drag.y = e.clientY;
      drag.ghost.style.left = e.clientX - drag.dx + "px";
      drag.ghost.style.top = e.clientY - drag.dy + "px";
      placeAt(e.clientX, e.clientY);
    });
    async function drop() {
      if (!drag) return;
      const { row, ghost, raf, startOrder } = drag;
      cancelAnimationFrame(raf);
      const r = row.getBoundingClientRect();
      // the floating card lands on its new place, then goes away
      const anim = ghost.animate([{ left: ghost.style.left, top: ghost.style.top }, { left: r.left + "px", top: r.top + "px" }], { duration: 180, easing: "ease-out", fill: "forwards" });
      const clear = () => ghost.parentNode && ghost.parentNode.removeChild(ghost);
      anim.onfinish = clear;
      setTimeout(clear, 260); // in case the animation is paused (background tab)
      row.classList.remove("is-dragging");
      document.body.classList.remove("is-grabbing");
      drag = null;
      const ids = rows().map((x) => x.dataset.id);
      if (ids.join(",") === startOrder) return;
      // the species on screen keep the same slots in the full order, in their new sequence
      const all = [...S.fish].sort((a, b) => a.order - b.order);
      const shown = new Set(ids);
      const slots = all.map((f, i) => (shown.has(f.id) ? i : -1)).filter((i) => i >= 0);
      const moved = ids.map((id) => all.find((f) => f.id === id));
      slots.forEach((slot, k) => { all[slot] = moved[k]; });
      all.forEach((f, i) => { f.order = i; });
      renderFish();
      const back = $(`.fish-row[data-id="${CSS.escape(row.dataset.id)}"]`);
      if (back) back.classList.add("moved");
      try { await api("/admin/fish/reorder", { method: "POST", body: { ids: all.map((f) => f.id) } }); toast("Nouvel ordre enregistré."); }
      catch { toast("Échec du déplacement.", true); }
    }
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
    // the hand never opens the edit sheet
    listEl.addEventListener("click", (e) => { if (e.target.closest("[data-grip]")) e.stopPropagation(); }, true);
  })();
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
    SHEET_HAND = true; openSheet(isNew ? "Nouvelle espèce" : f.names.fr, `<form id="fishForm">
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
        } catch (ex) { root.querySelector("#photoPrev").innerHTML = ""; toast(ex.message === "file_too_large" ? "Photo trop lourde (4 Mo max)." : "Envoi impossible.", true); }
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

  /* =========================================================
     DISPONIBILITÉS — close days for bad weather or when Rachid is not available
     ========================================================= */
  const DAY_TYPE = { free: "Disponible", weather: "Mauvaise météo", blocked: "Indisponible" };
  const ICO = {
    weather: '<svg viewBox="0 0 24 24"><path d="M7 15a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 18 8.5a3.5 3.5 0 0 1-.5 6.5z"/><path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2"/></svg>',
    blocked: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/></svg>',
  };
  const blockedOn = (d) => S.blocked.find((b) => b.date === d);
  const bookedPeople = (d) => S.res.filter((r) => r.date === d && r.status !== "cancelled").reduce((a, r) => a + r.people, 0);
  /* ---------- sea & wind forecast ---------- */
  const SEA_LABEL = { good: "Bonne mer", fair: "Mer agitée", bad: "Mer forte" };
  const WX = {
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
    part: '<svg viewBox="0 0 24 24"><path d="M8.5 6.2A4 4 0 0 1 15.6 8"/><path d="M8.6 2.8v1.4M3.6 7.8H5M4.9 4.1l1 1"/><path d="M7 19a4 4 0 0 1 .4-8 5 5 0 0 1 9.6 1.3A3.4 3.4 0 0 1 17 19z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24"><path d="M6.5 18.5a4.5 4.5 0 0 1 .5-9 6 6 0 0 1 11.3 1.8 3.8 3.8 0 0 1-.3 7.2z"/></svg>',
    fog: '<svg viewBox="0 0 24 24"><path d="M6.5 13a4.5 4.5 0 0 1 .5-8 6 6 0 0 1 11.3 1.8A3.6 3.6 0 0 1 18 13"/><path d="M4 16.5h16M6 20h12"/></svg>',
    rain: '<svg viewBox="0 0 24 24"><path d="M6.5 15a4.5 4.5 0 0 1 .5-9 6 6 0 0 1 11.3 1.8A3.6 3.6 0 0 1 18 15"/><path d="M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5"/></svg>',
    storm: '<svg viewBox="0 0 24 24"><path d="M6.5 14.5a4.5 4.5 0 0 1 .5-9 6 6 0 0 1 11.3 1.8A3.6 3.6 0 0 1 18 14.5"/><path d="M12.5 12l-2.5 4.5h3.5L11 21"/></svg>',
  };
  const wxIcon = (c) => (c === 0 ? WX.sun : c <= 2 ? WX.part : c === 3 ? WX.cloud : c <= 48 ? WX.fog : c >= 95 ? WX.storm : WX.rain);
  const WAVE_SVG = '<svg viewBox="0 0 24 24"><path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 19.5c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M7 9.5c1.6-3.4 5.8-4.4 8.6-2.6"/></svg>';
  const DROP_SVG = '<svg viewBox="0 0 24 24"><path d="M12 3.5s6 6.6 6 10.8a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.5z"/></svg>';
  const COMPASS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  const compass = (deg) => (deg == null ? "" : COMPASS[Math.round(deg / 45) % 8]);
  // the arrow shows where the wind blows to (the API gives where it comes from)
  const windArrow = (deg) => `<svg viewBox="0 0 24 24" class="wind-arrow" style="rotate:${(deg ?? 0) + 180}deg"><path d="M12 20V4M6 10l6-6 6 6"/></svg>`;
  const num = (v, d = 1) => (v == null ? "–" : Number(v).toLocaleString("fr-FR", { maximumFractionDigits: d }));
  const wxOn = (iso) => (S.weather && S.weather.days ? S.weather.days.find((d) => d.date === iso) : null);
  function renderSea() {
    const strip = $("#seaStrip"), meta = $("#seaMeta");
    if (!S.weather) return;
    if (S.weather.error || !S.weather.days) { meta.textContent = "Prévisions indisponibles pour le moment."; strip.innerHTML = ""; return; }
    const t = new Date(S.weather.updated);
    meta.textContent = `${S.weather.place} · ${S.weather.days.length} jours · mis à jour à ${t.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · source ${S.weather.source}${S.weather.stale ? " (ancienne)" : ""}`;
    const today = todayIso();
    strip.innerHTML = S.weather.days.filter((d) => d.date >= today).map((d) => {
      const b = blockedOn(d.date);
      const dt = new Date(d.date + "T12:00:00");
      return `<button class="sea-day r-${d.rating || "none"} ${d.date === today ? "is-today" : ""}" data-day="${d.date}" title="Ouvrir ce jour">
        <span class="sd-date"><b>${d.date === today ? "Aujourd'hui" : new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(dt)}</b>${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(dt)}</span>
        <span class="sd-sky">${wxIcon(d.code)}<b>${num(d.tmax, 0)}°</b></span>
        <span class="sd-row" title="Hauteur max. des vagues · période">${WAVE_SVG}${d.wave != null ? `<b>${num(d.wave)} m</b><small>${d.period != null ? d.period + " s" : ""}</small>` : '<small class="sd-na">vagues : pas encore</small>'}</span>
        <span class="sd-row" title="Vent max. · rafales · direction">${windArrow(d.windDir)}<b>${num(d.wind, 0)} km/h</b><small>${compass(d.windDir)}</small></span>
        <span class="sd-sub">Rafales ${num(d.gust, 0)} km/h</span>
        <span class="sd-row" title="Température de l'eau">${DROP_SVG}<b>${d.sst != null ? d.sst + "°" : "–"}</b><small>eau</small></span>
        <span class="sd-pill">${b ? (b.type === "weather" ? "Fermé · météo" : "Fermé") : SEA_LABEL[d.rating] || "—"}</span>
      </button>`;
    }).join("");
  }
  $("#seaStrip").addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (b) daySheet(b.dataset.day); });
  function seaBlock(iso) {
    const d = wxOn(iso);
    if (!d) return "";
    return `<div class="day-sea r-${d.rating || "none"}">
      <div class="ds-top">${wxIcon(d.code)}<b>${SEA_LABEL[d.rating] || "Prévision"}</b><small>${S.weather.place}</small></div>
      <div class="ds-grid">
        <span><small>Vagues max.</small><b>${num(d.wave)} m</b></span>
        <span><small>Période</small><b>${d.period != null ? d.period + " s" : "–"}</b></span>
        <span><small>Houle</small><b>${num(d.swell)} m</b></span>
        <span><small>Vent max.</small><b>${num(d.wind, 0)} km/h ${compass(d.windDir)}</b></span>
        <span><small>Rafales</small><b>${num(d.gust, 0)} km/h</b></span>
        <span><small>Eau · air</small><b>${d.sst != null ? d.sst + "°" : "–"} · ${num(d.tmax, 0)}°</b></span>
      </div>
      ${d.rating === "bad" ? '<p class="ds-warn">Mer forte annoncée : pensez à fermer ce jour en « Mauvaise météo ».</p>' : ""}
    </div>`;
  }
  function renderAvail() {
    const [y, m] = S.cal.split("-").map(Number);
    $("#calTitle").textContent = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
    const today = todayIso();
    $("#calPrev").disabled = S.cal <= today.slice(0, 7);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const lead = (first.getUTCDay() + 6) % 7; // Monday first
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let html = "";
    for (let i = 0; i < lead; i++) html += '<span class="cal-day empty"></span>';
    for (let d = 1; d <= days; d++) {
      const iso = `${S.cal}-${String(d).padStart(2, "0")}`;
      const b = blockedOn(iso), n = bookedPeople(iso), past = iso < today;
      const cls = ["cal-day", past ? "past" : "", b ? b.type : n ? "booked" : "free", iso === today ? "today" : ""].join(" ");
      html += `<button class="${cls}" data-day="${iso}" ${past ? "disabled" : ""} title="${esc(frDate(iso))}${b ? " · " + DAY_TYPE[b.type] + (b.reason ? " : " + b.reason : "") : n ? ` · ${n} pêcheur${n > 1 ? "s" : ""}` : ""}">
        <b>${d}</b>${b ? `<span class="cal-ico">${ICO[b.type]}</span><small>${b.type === "weather" ? "Météo" : "Fermé"}</small>` : n ? `<span class="cal-dots" aria-label="${n} sur ${MAX_PEOPLE}">${Array.from({ length: MAX_PEOPLE }, (_, k) => `<i class="${k < n ? "on" : ""}"></i>`).join("")}</span>` : ""}${(() => { const w = !past && wxOn(iso); return w ? `<span class="cal-wx r-${w.rating}" title="${SEA_LABEL[w.rating] || ""}${w.wave != null ? " · vagues " + num(w.wave) + " m" : ""} · vent ${num(w.wind, 0)} km/h">${w.wave != null ? `${WAVE_SVG}<em>${num(w.wave)} m</em>` : `${windArrow(w.windDir)}<em>${num(w.wind, 0)} km/h</em>`}</span>` : ""; })()}${b && n ? `<i class="cal-warn" title="${n} pêcheur(s) déjà réservé(s)">${n}</i>` : ""}
      </button>`;
    }
    $("#calGrid").innerHTML = html;
    renderSea();
    const upcoming = S.blocked.filter((b) => b.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    $("#closedList").innerHTML = upcoming.length ? upcoming.map((b) => {
      const n = bookedPeople(b.date);
      return `<li class="closed-row ${b.type}"><span class="cal-ico">${ICO[b.type]}</span><div><b>${esc(frDate(b.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</b><small>${DAY_TYPE[b.type]}${b.reason ? " · " + esc(b.reason) : ""}${n ? ` · <em>${n} pêcheur${n > 1 ? "s" : ""} déjà réservé${n > 1 ? "s" : ""}</em>` : ""}</small></div>
        <button class="pill-btn" data-reopen="${b.date}"><svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg><span>Rouvrir</span></button></li>`;
    }).join("") : '<li class="adm-empty">Aucun jour fermé. Tous les jours à venir sont ouverts aux réservations.</li>';
  }
  $("#calPrev").addEventListener("click", () => { const [y, m] = S.cal.split("-").map(Number); const d = new Date(y, m - 2, 1); S.cal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; renderAvail(); });
  $("#calNext").addEventListener("click", () => { const [y, m] = S.cal.split("-").map(Number); const d = new Date(y, m, 1); S.cal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; renderAvail(); });
  $("#calGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (b && !b.disabled) daySheet(b.dataset.day); });
  $("#closedList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-reopen]");
    if (!b) return;
    try { await setDay(b.dataset.reopen, b.dataset.reopen, "free", ""); toast("Jour rouvert aux réservations."); } catch { toast("Échec de l'enregistrement.", true); }
  });
  async function setDay(from, to, type, reason) {
    if (type === "free") {
      for (let d = from; d <= to; d = addDays(d, 1)) if (blockedOn(d)) await api("/admin/blocked/" + d, { method: "DELETE" });
      S.blocked = S.blocked.filter((b) => b.date < from || b.date > to);
      renderAvail();
      return { affected: [] };
    }
    const out = await api("/admin/blocked", { method: "POST", body: { from, to, type, reason } });
    S.blocked = await api("/admin/blocked");
    renderAvail();
    return out;
  }
  const affectedNote = (aff) => (aff.length ? ` Attention : ${aff.length} réservation${aff.length > 1 ? "s" : ""} ce${aff.length > 1 ? "s" : ""} jour${aff.length > 1 ? "s" : ""}-là (${aff.map((r) => r.name).join(", ")}), pensez à prévenir.` : "");
  function daySheet(iso) {
    const b = blockedOn(iso);
    const rs = S.res.filter((r) => r.date === iso && r.status !== "cancelled");
    openSheet(frDate(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), `
      ${seaBlock(iso)}
      <div class="adm-field"><span>Ce jour-là</span>${pick("dtype", DAY_TYPE, b ? b.type : "free")}</div>
      <label class="adm-field"><span>Raison (visible seulement par vous)</span><input id="dReason" value="${esc(b?.reason || "")}" placeholder="ex. vent fort, malade, voyage…" /></label>
      ${rs.length ? `<div class="day-res"><b>${rs.length} réservation${rs.length > 1 ? "s" : ""} ce jour :</b>${rs.map((r) => `<span>${esc(r.name)} · ${r.people} pers. · ${esc(r.ref)}</span>`).join("")}<small>Si vous fermez ce jour, prévenez ces clients (WhatsApp dans l'onglet Réservations).</small></div>` : ""}
      <div class="sheet-foot"><button class="btn btn-ghost" type="button" data-cancel>Annuler</button><button class="btn btn-orange" type="button" data-save>Enregistrer</button></div>`, (root) => {
      bindPicks(root);
      root.querySelector("[data-cancel]").onclick = closeSheet;
      root.querySelector("[data-save]").onclick = async () => {
        const type = picked(root, "dtype");
        try {
          const { affected } = await setDay(iso, iso, type, root.querySelector("#dReason").value);
          closeSheet();
          toast((type === "free" ? "Jour ouvert aux réservations." : `Jour fermé : ${DAY_TYPE[type].toLowerCase()}.`) + affectedNote(affected), affected.length > 0);
        } catch { toast("Échec de l'enregistrement.", true); }
      };
    });
  }
  $("#addPeriod").addEventListener("click", () => {
    const t = todayIso();
    openSheet("Bloquer une période", `<form id="periodForm">
      <div class="grid-2c">
        <label class="adm-field"><span>Du</span><input type="date" name="from" required min="${t}" value="${t}" /></label>
        <label class="adm-field"><span>Au</span><input type="date" name="to" required min="${t}" value="${addDays(t, 2)}" /></label>
      </div>
      <div class="adm-field"><span>Raison</span>${pick("ptype", { weather: "Mauvaise météo", blocked: "Indisponible" }, "blocked")}</div>
      <label class="adm-field"><span>Détail (visible seulement par vous)</span><input name="reason" placeholder="ex. voyage, tempête annoncée…" /></label>
      <div class="sheet-foot"><button class="btn btn-ghost" type="button" data-cancel>Annuler</button><button class="btn btn-orange">Fermer ces jours</button></div></form>`, (root) => {
      bindPicks(root);
      root.querySelector("[data-cancel]").onclick = closeSheet;
      root.querySelector("#periodForm").onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const from = f.get("from"), to = f.get("to");
        if (to < from) return toast("La date de fin doit être après la date de début.", true);
        try {
          const { days, affected } = await setDay(from, to, picked(root, "ptype"), f.get("reason"));
          closeSheet();
          S.cal = from.slice(0, 7); renderAvail();
          toast(`${days} jour${days > 1 ? "s" : ""} fermé${days > 1 ? "s" : ""}.` + affectedNote(affected), affected.length > 0);
        } catch { toast("Échec de l'enregistrement.", true); }
      };
    });
  });

  /* ---------- the app stays open for days on a phone: fresh data when Rachid comes back to it ---------- */
  let refreshing = false;
  async function refresh() {
    if (refreshing || document.hidden || $("#app").hidden) return;
    if (!loadedAt) { refreshing = true; await start(); refreshing = false; return; }
    const busy = () => !$("#sheet").hidden || !$("#priceReset").disabled; // never under a form being filled
    if (Date.now() - loadedAt < 60000 || busy()) return;
    refreshing = true;
    try {
      const data = await loadData();
      if (!busy()) { Object.assign(S, data); loadedAt = Date.now(); renderAll(); }
    } catch { /* the last data stays on screen */ }
    refreshing = false;
  }
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("online", refresh);
  $("#retry").addEventListener("click", refresh);

  /* ---------- go ---------- */
  if (token.get()) start(); else showLogin();
})();
