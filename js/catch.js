/* =========================================================
   Tableau de chasse — catch board (same logic as TANTONI)
   ========================================================= */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const phone = matchMedia("(max-width: 700px)");
  const CHANNEL = "https://www.youtube.com/@RachidRobalosSpearfishing";

  /* ---------- texts ---------- */
  const T = {
    fr: {
      "nav.home": "Accueil", "nav.board": "Tableau de chasse", "nav.videos": "Vidéos", "nav.book": "Réserver",
      kicker: "Le tableau de chasse", title: "Toutes les espèces. Un tampon à la fois.",
      sub: "Chaque poisson marqué SPEARED a été harponné par Rachid, en chasse sous-marine. Touchez une espèce pour découvrir sa fiche et la vidéo de la prise.",
      species: "espèces", caughtWord: "harponnées", "f.all": "Toutes", "f.caught": "Harponnées", "f.todo": "À harponner",
      search: "Rechercher une espèce…", empty: "Aucune espèce ne correspond.", sharks: "Requins", baits: "Appâts vivants",
      bait: "Le vif des géants", count: (n) => `${n} espèce${n > 1 ? "s" : ""}`,
      seas: { all: "Toutes les mers", atlantique: "Atlantique", mediterranee: "Méditerranée", "mer-rouge": "Mer Rouge", "mer-oman": "Golfe d'Oman", golfe: "Golfe Persique", indonesie: "Océan Indien" },
      badgeCaught: "Harponné", badgeTodo: "À harponner", rarity: { common: "Classique", prized: "Trophée", legend: "Légende" },
      range: "Où le trouver", fseas: "Mers", maxLength: "Taille max.", maxWeight: "Poids max.", depth: "Profondeur", habitat: "Habitat",
      techniques: "Techniques", season: "Meilleure saison", record: "La prise de Rachid", date: "Date", weight: "Poids", length: "Taille",
      location: "Lieu", notes: "Notes", noRecord: "Pas encore harponné… la chasse continue !", video: "La vidéo de la prise",
      noVideo: "Vidéo bientôt sur la chaîne", channel: "Voir la chaîne", close: "Fermer", prev: "Précédent", next: "Suivant", admin: "Espace capitaine",
      habitatL: { pelagic: "Large (pélagique)", reef: "Roches & récifs", coastal: "Côtier", surf: "Plages & estuaires" },
      tech: { jigging: "Jigging", trolling: "Traîne", livebait: "Pêche au vif", popping: "Popping", spinning: "Lancer-ramener", bottom: "Pêche de fond" },
    },
    en: {
      "nav.home": "Home", "nav.board": "Catch board", "nav.videos": "Videos", "nav.book": "Book",
      kicker: "The catch board", title: "Every species. One stamp at a time.",
      sub: "Every fish marked SPEARED has been speared by Rachid, freediving. Tap a species to see its profile and the video of the catch.",
      species: "species", caughtWord: "speared", "f.all": "All", "f.caught": "Speared", "f.todo": "To spear",
      search: "Search a species…", empty: "No species match.", sharks: "Sharks", baits: "Live baits", bait: "Live bait for giants",
      count: (n) => `${n} species`,
      seas: { all: "All seas", atlantique: "Atlantic", mediterranee: "Mediterranean", "mer-rouge": "Red Sea", "mer-oman": "Gulf of Oman", golfe: "Persian Gulf", indonesie: "Indian Ocean" },
      badgeCaught: "Speared", badgeTodo: "To spear", rarity: { common: "Classic", prized: "Trophy", legend: "Legend" },
      range: "Where it lives", fseas: "Seas", maxLength: "Max. length", maxWeight: "Max. weight", depth: "Depth", habitat: "Habitat",
      techniques: "Techniques", season: "Best season", record: "Rachid's catch", date: "Date", weight: "Weight", length: "Length",
      location: "Location", notes: "Notes", noRecord: "Not speared yet… the hunt goes on!", video: "Video of the catch",
      noVideo: "Video coming soon on the channel", channel: "See the channel", close: "Close", prev: "Previous", next: "Next", admin: "Captain's area",
      habitatL: { pelagic: "Offshore (pelagic)", reef: "Rocks & reefs", coastal: "Coastal", surf: "Beaches & estuaries" },
      tech: { jigging: "Jigging", trolling: "Trolling", livebait: "Live bait", popping: "Popping", spinning: "Spinning", bottom: "Bottom fishing" },
    },
    ar: {
      "nav.home": "الرئيسية", "nav.board": "لوحة الصيد", "nav.videos": "الفيديوهات", "nav.book": "احجز",
      kicker: "لوحة الصيد", title: "كل الأنواع. ختم تلو الآخر.",
      sub: "كل سمكة عليها علامة SPEARED اصطادها رشيد بالرمح تحت الماء. اضغط على أي نوع لاكتشاف بطاقته وفيديو الصيد.",
      species: "نوعًا", caughtWord: "صيدت بالرمح", "f.all": "الكل", "f.caught": "صيدت بالرمح", "f.todo": "للصيد",
      search: "ابحث عن نوع…", empty: "لا يوجد نوع مطابق.", sharks: "أسماك القرش", baits: "الطُعوم الحية", bait: "طُعم العمالقة الحي",
      count: (n) => `${n} نوعًا`,
      seas: { all: "كل البحار", atlantique: "المحيط الأطلسي", mediterranee: "البحر المتوسط", "mer-rouge": "البحر الأحمر", "mer-oman": "خليج عُمان", golfe: "الخليج العربي", indonesie: "المحيط الهندي" },
      badgeCaught: "صيد بالرمح", badgeTodo: "للصيد", rarity: { common: "كلاسيكي", prized: "جائزة", legend: "أسطورة" },
      range: "أين يعيش", fseas: "البحار", maxLength: "أقصى طول", maxWeight: "أقصى وزن", depth: "العمق", habitat: "الموطن",
      techniques: "التقنيات", season: "أفضل موسم", record: "صيدة رشيد", date: "التاريخ", weight: "الوزن", length: "الطول",
      location: "المكان", notes: "ملاحظات", noRecord: "لم يُصطد بالرمح بعد… المطاردة مستمرة!", video: "فيديو الصيد",
      noVideo: "الفيديو قريبًا على القناة", channel: "شاهد القناة", close: "إغلاق", prev: "السابق", next: "التالي", admin: "فضاء القبطان",
      habitatL: { pelagic: "عرض البحر", reef: "الصخور والشعاب", coastal: "ساحلي", surf: "الشواطئ والمصبات" },
      tech: { jigging: "جيغينغ", trolling: "الجر", livebait: "الطعم الحي", popping: "بوبينغ", spinning: "الرمي والسحب", bottom: "صيد القاع" },
    },
    ary: {
      "nav.home": "الرئيسية", "nav.board": "لوحة الصيد", "nav.videos": "الفيديوهات", "nav.book": "حجز",
      kicker: "لوحة الصيد", title: "كاع الأنواع. طابع بطابع.",
      sub: "كل حوتة عليها SPEARED صطادها رشيد بالفليشة تحت الما. كليكي على شي نوع باش تشوف البطاقة ديالو والفيديو ديال الصيدة.",
      species: "نوع", caughtWord: "تصطادو بالفليشة", "f.all": "كلشي", "f.caught": "بالفليشة", "f.todo": "باقي",
      search: "قلب على شي نوع…", empty: "ما كاين حتى نوع.", sharks: "القروش", baits: "الطعم الحي", bait: "الطعم ديال الحوت الكبير",
      count: (n) => `${n} نوع`,
      seas: { all: "كاع البحورا", atlantique: "المحيط الأطلسي", mediterranee: "البحر المتوسط", "mer-rouge": "البحر الأحمر", "mer-oman": "خليج عمان", golfe: "الخليج", indonesie: "المحيط الهندي" },
      badgeCaught: "بالفليشة", badgeTodo: "باقي", rarity: { common: "كلاسيك", prized: "تروفي", legend: "أسطورة" },
      range: "فين كيعيش", fseas: "البحورا", maxLength: "أكبر طول", maxWeight: "أكبر وزن", depth: "العمق", habitat: "فين كيعيش",
      techniques: "التقنيات", season: "أحسن وقت", record: "الصيدة ديال رشيد", date: "النهار", weight: "الوزن", length: "الطول",
      location: "البلاصة", notes: "ملاحظات", noRecord: "مازال ما تصطادش بالفليشة… الصيد مكمل!", video: "الفيديو ديال الصيدة",
      noVideo: "الفيديو قريب فالقناة", channel: "شوف القناة", close: "سد", prev: "اللي قبل", next: "اللي من بعد", admin: "فضاء الرايس",
      habitatL: { pelagic: "الغميق", reef: "الحجر", coastal: "قريب من الشط", surf: "الشطوط والمصبات" },
      tech: { jigging: "جيغينغ", trolling: "الجر", livebait: "الطعم الحي", popping: "بوبينغ", spinning: "الرمي والجر", bottom: "صيد القاع" },
    },
  };
  const FLAGS = {
    fr: '<svg viewBox="0 0 3 2"><rect width="1" height="2" fill="#0055A4"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#EF4135"/></svg>',
    gb: '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice"><rect width="60" height="40" fill="#012169"/><path d="M0,0 L60,40 M60,0 L0,40" stroke="#fff" stroke-width="8"/><path d="M0,0 L60,40 M60,0 L0,40" stroke="#C8102E" stroke-width="3"/><path d="M30,0 v40 M0,20 h60" stroke="#fff" stroke-width="12"/><path d="M30,0 v40 M0,20 h60" stroke="#C8102E" stroke-width="7"/></svg>',
    sa: '<svg viewBox="0 0 90 60"><rect width="90" height="60" fill="#006C35"/><text x="45" y="29" text-anchor="middle" font-family="Cairo, Arial, sans-serif" font-size="13" font-weight="700" fill="#fff" direction="rtl">لا إله إلا الله محمد رسول الله</text><path d="M24 40 H64 l4 -2.2 v4.4 l-4 -2.2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    ma: '<svg viewBox="0 0 90 60"><rect width="90" height="60" fill="#C1272D"/><path d="M45 15 L53.82 42.14 L30.73 25.36 L59.27 25.36 L36.18 42.14 Z" fill="none" stroke="#006233" stroke-width="2.6"/></svg>',
  };
  const LANGS = [
    { code: "fr", short: "FR", name: "Français", flag: "fr", locale: "fr-FR" },
    { code: "en", short: "EN", name: "English", flag: "gb", locale: "en-GB" },
    { code: "ar", short: "AR", name: "العربية", flag: "sa", locale: "ar-MA", rtl: true },
    { code: "ary", short: "DAR", name: "الدارجة", flag: "ma", locale: "ar-MA", rtl: true },
  ];
  let lang = localStorage.getItem("rr-lang") || "fr";
  if (!T[lang]) lang = "fr";
  const L = () => LANGS.find((l) => l.code === lang);
  const t = (k) => {
    const d = T[lang];
    return k.split(".").reduce((o, p) => (o ? o[p] : undefined), d) ?? d[k] ?? T.fr[k] ?? k;
  };

  /* ---------- data ---------- */
  let fish = (window.CATCH_FISH || []).slice();
  const nameOf = (f) => f.names[lang] || (lang === "ary" ? f.names.ar : "") || f.names.fr;
  const descOf = (f) => (f.description || {})[lang] || (lang === "ary" ? (f.description || {}).ar : "") || (lang !== "fr" ? (f.description || {}).en : "") || (f.description || {}).fr || "";
  const rangeOf = (f) => (f.range || {})[lang] || (lang === "ary" ? (f.range || {}).ar : "") || (lang !== "fr" ? (f.range || {}).en : "") || (f.range || {}).fr || "";
  const ghost = (f) => (f.nickname || f.names.en || f.names.fr).toUpperCase();
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const youtubeId = (u) => { const m = String(u || "").match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(u || "") ? u : ""); };

  const state = { filter: "all", sea: "all", sharks: false, baits: false, q: "" };
  const SEAS = ["atlantique", "mediterranee", "mer-rouge", "mer-oman", "golfe", "indonesie"];
  let list = [];

  /* ---------- swimming fish: strips + travelling wave (head on the left) ---------- */
  const swimIO = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("paused", !e.isIntersecting)), { rootMargin: "120px" }) : null;
  function swim(src, aspect, period, strips) {
    const el = document.createElement("div");
    el.className = "swim";
    el.style.aspectRatio = String(aspect || 2.6);
    const body = document.createElement("div");
    body.className = "swim-body";
    body.style.setProperty("--period", period + "s");
    el.appendChild(body);
    const build = () => {
      const w = el.clientWidth;
      if (!w) return;
      const h = w / (aspect || 2.6), sw = w / strips;
      body.innerHTML = "";
      for (let i = 0; i < strips; i++) {
        const k = i / (strips - 1);
        const s = document.createElement("span");
        s.className = "swim-strip";
        s.style.cssText = `left:${i * sw}px;width:${sw + 1}px;background-image:url("${src}");background-size:${w}px ${h}px;background-position:${-i * sw}px 0;--a:${(h * 0.045 * (0.08 + Math.pow(k, 1.7))).toFixed(2)}px;animation-delay:${(-k * period * 0.85).toFixed(3)}s`;
        body.appendChild(s);
      }
      el._w = w;
    };
    if ("ResizeObserver" in window) new ResizeObserver(() => { if (Math.abs((el._w || 0) - el.clientWidth) > 2) build(); }).observe(el);
    requestAnimationFrame(build);
    if (swimIO) swimIO.observe(el);
    return el;
  }
  // a speared fish: the steel spear goes in under the belly and comes out above the back,
  // and a red "SPEARED" rubber stamp (worn ink, see #stampWear) is pressed next to it
  const spearSVG = (hit) => `<svg class="spear ${hit ? "hit" : ""}" viewBox="0 0 40 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <g class="spear-shot" transform="rotate(14 20 100)">
      <path d="M20 199 Q 15 210 6 216" fill="none" stroke="rgba(232,246,250,.75)" stroke-width="1.2"/>
      <rect x="18" y="20" width="4" height="178" rx="2" fill="url(#spearSteelX)" mask="url(#spearMask)"/>
      <rect x="17" y="188" width="6" height="11" rx="1.5" fill="#8f9ca3"/>
      <path d="M14.5 24 L20 0 L25.5 24 Z" fill="url(#spearSteelX)"/>
      <path d="M21.5 34 L31 54 L29.2 55.2 L20 37 Z" fill="#d6dee2"/>
      <g class="spear-blood">
        <ellipse cx="20" cy="66" rx="5.6" ry="3" fill="#a30d17"/><ellipse cx="20.6" cy="65.4" rx="3" ry="1.5" fill="#d21f2b"/>
        <circle cx="27" cy="63" r="1.4" fill="#a30d17"/><circle cx="13.2" cy="68.6" r="1.1" fill="#8a0a13"/>
        <ellipse cx="20" cy="134" rx="6.6" ry="3.5" fill="#a30d17"/><ellipse cx="19.4" cy="133.3" rx="3.4" ry="1.7" fill="#d21f2b"/>
        <path d="M18.2 136 q-1.6 9.5 .9 16.5 q2.7 -6.5 1.7 -16.5 z" fill="#a30d17"/>
        <circle cx="27.4" cy="137.5" r="1.6" fill="#8a0a13"/><circle cx="12.4" cy="131" r="1.2" fill="#a30d17"/><circle cx="23.4" cy="158" r="1.4" fill="#a30d17"/>
      </g>
    </g>
  </svg>`;
  const spearTag = (hit) => `<svg class="speared-stamp ${hit ? "hit" : ""}" viewBox="0 0 300 92" aria-hidden="true">
    <g class="stamp-ink-red" filter="url(#stampWear)">
      <rect class="ln" x="4" y="4" width="292" height="84" rx="14" stroke-width="6.5"/>
      <rect class="ln" x="14" y="14" width="272" height="64" rx="9" stroke-width="2.4"/>
      <text x="150" y="63" text-anchor="middle">SPEARED</text>
    </g>
  </svg>`;
  const addSpear = (fishBox, stage, hit) => { fishBox.insertAdjacentHTML("beforeend", spearSVG(hit)); stage.insertAdjacentHTML("beforeend", spearTag(hit)); };
  const HOOK = '<svg class="hook-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M14 2v11a4 4 0 0 1-8 0v-2"/><path d="M6 11l-2.5 2.5"/><circle cx="14" cy="2.5" r="1.2"/></svg>';
  const tick = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

  /* ---------- static texts ---------- */
  function applyTexts() {
    const cur = L();
    document.documentElement.lang = lang === "ary" ? "ar-MA" : lang;
    document.documentElement.dir = cur.rtl ? "rtl" : "ltr";
    $$("[data-t]").forEach((el) => { const v = t(el.dataset.t); if (typeof v === "string") el.textContent = v; });
    $$("[data-tp]").forEach((el) => { el.placeholder = t(el.dataset.tp); });
    $("#langFlag").innerHTML = FLAGS[cur.flag];
    $("#langCode").textContent = cur.short;
    $$("#langMenu li").forEach((li) => li.setAttribute("aria-selected", li.dataset.lang === lang ? "true" : "false"));
    $("#fmClose").setAttribute("aria-label", t("close"));
    document.title = `${t("kicker")} · Rachid Robalos`;
    const msg = { fr: "Bonjour Rachid, j'ai une question concernant les sorties de pêche.", en: "Hello Rachid, I have a question about the fishing trips.", ar: "السلام عليكم رشيد، لدي سؤال بخصوص رحلات الصيد.", ary: "السلام عليكم رشيد، عندي سؤال على الخرجات ديال الصيد." }[lang];
    $("#waNav").href = "https://wa.me/212606444748?text=" + encodeURIComponent(msg);
  }

  /* ---------- score ---------- */
  function renderScore() {
    const board = fish.filter((f) => !f.bait);
    const caught = board.filter((f) => f.caught).length;
    $("#scoreCaught").textContent = String(caught).padStart(2, "0");
    $("#scoreTotal").textContent = "/" + String(board.length).padStart(2, "0");
    requestAnimationFrame(() => { $("#scoreFill").style.width = (board.length ? (caught / board.length) * 100 : 0) + "%"; });
    $("#scoreRarity").innerHTML = ["legend", "prized", "common"].map((r) => {
      const of = board.filter((f) => f.rarity === r);
      return `<li><span class="rarity rarity--${r}">${esc(t("rarity")[r])}</span><b>${of.filter((f) => f.caught).length}/${of.length}</b></li>`;
    }).join("");
  }

  /* ---------- chips ---------- */
  function renderChips() {
    const seasHere = SEAS.filter((s) => fish.some((f) => (f.seas || []).includes(s)));
    $("#chips").innerHTML =
      `<button class="chip-btn special ${state.sharks ? "is-on" : ""}" data-chip="sharks" aria-pressed="${state.sharks}"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M2 14c3-1 6-1.5 9-1.2L14 6l1.5 7.3c2.6.6 4.8 1.6 6.5 2.7-2.4.2-4.7.7-7 1.6L14 20l-1.6-2.8C8.6 17.6 5 16.4 2 14z"/></svg>${esc(t("sharks"))}</button>` +
      `<button class="chip-btn special ${state.baits ? "is-on" : ""}" data-chip="baits" aria-pressed="${state.baits}">${HOOK}${esc(t("baits"))}</button>` +
      `<span class="chip-sep" aria-hidden="true"></span>` +
      ["all", ...seasHere].map((s) => `<button class="chip-btn ${state.sea === s ? "is-on" : ""}" data-sea="${s}" aria-pressed="${state.sea === s}">${esc(t("seas")[s])}</button>`).join("");
  }
  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.chip === "sharks") { state.sharks = !state.sharks; state.baits = false; }
    else if (b.dataset.chip === "baits") { state.baits = !state.baits; state.sharks = false; }
    else if (b.dataset.sea) state.sea = b.dataset.sea;
    renderChips();
    renderGrid(true);
  });

  /* ---------- segmented filter ---------- */
  function placePill() {
    const on = $("#seg button.is-on"), pill = $("#segPill");
    if (!on) return;
    pill.style.width = on.offsetWidth + "px";
    pill.style.transform = `translateX(${on.offsetLeft}px)`;
    if (pill.offsetWidth) requestAnimationFrame(() => $("#seg").classList.add("ready"));
  }
  $("#seg").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    state.filter = b.dataset.f;
    $$("#seg button").forEach((x) => x.classList.toggle("is-on", x === b));
    placePill();
    renderGrid(true);
  });
  let qTimer;
  $("#search").addEventListener("input", (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { state.q = e.target.value; renderGrid(true); }, 140);
  });

  /* ---------- grid ---------- */
  function filtered() {
    const nq = norm(state.q.trim());
    return fish.filter((f) =>
      (state.filter === "all" || (state.filter === "caught" ? f.caught : !f.caught)) &&
      (state.sea === "all" || (f.seas || []).includes(state.sea)) &&
      (!state.sharks || f.group === "shark") &&
      (state.baits ? f.bait : !f.bait) &&
      (!nq || [...Object.values(f.names || {}), f.scientific, f.nickname || ""].some((n) => norm(n).includes(nq))));
  }
  const stampIO = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const card = e.target;
    stampIO.unobserve(card);
    if (card.dataset.caught === "1") addSpear(card.querySelector(".fcard-fish"), card.querySelector(".fcard-stage"), true);
  }), { threshold: 0.5 }) : null;
  const cardIO = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    cardIO.unobserve(e.target);
    const f = fish.find((x) => x.id === e.target.dataset.id);
    if (!f) return;
    const holder = e.target.querySelector(".fcard-fish");
    holder.appendChild(swim(f.image, f.aspect, (2.8 + (+e.target.dataset.i % 5) * 0.35) * (f.caught ? 1.3 : 1), phone.matches ? 14 : 24));
  }), { rootMargin: "300px" }) : null;

  function renderGrid(animate) {
    list = filtered();
    const board = fish.filter((f) => !f.bait), baits = fish.filter((f) => f.bait);
    const grid = $("#grid");
    grid.innerHTML = "";
    const frag = document.createDocumentFragment();
    list.forEach((f, i) => {
      const num = f.bait ? baits.indexOf(f) : board.indexOf(f);
      const word = ghost(f);
      const a = document.createElement("article");
      a.className = `fcard fcard--${f.rarity} ${f.caught ? "is-caught" : "is-todo"}`;
      a.tabIndex = 0;
      a.setAttribute("role", "button");
      a.dataset.id = f.id;
      a.dataset.i = num;
      a.dataset.caught = f.caught ? "1" : "0";
      a.setAttribute("aria-label", `${nameOf(f)} - ${f.caught ? t("badgeCaught") : t("badgeTodo")}`);
      if (animate) a.style.setProperty("--d", Math.min(i, 8) * 0.04 + "s"); else a.style.animation = "none";
      a.innerHTML =
        `<header class="fcard-head"><span class="fcard-num">#${String(num + 1).padStart(2, "0")}</span><span class="rarity rarity--${f.rarity}">${esc(t("rarity")[f.rarity])}</span></header>` +
        `<div class="fcard-stage"><span class="fcard-ghost" style="--len:${word.length}" aria-hidden="true">${esc(word)}</span><div class="fcard-fish"></div></div>` +
        `<footer class="fcard-foot"><div><h3>${esc(nameOf(f))}</h3><p class="fcard-sci">${esc(f.scientific)}</p>${f.bait ? `<p class="bait-badge">${HOOK}${esc(t("bait"))}</p>` : ""}</div>` +
        `<span class="status ${f.caught ? "is-caught" : ""}">${f.caught ? tick + esc(t("badgeCaught")) : esc(t("badgeTodo"))}</span></footer>`;
      frag.appendChild(a);
      if (cardIO) cardIO.observe(a); else a.querySelector(".fcard-fish").appendChild(swim(f.image, f.aspect, 3, 14));
      if (stampIO) stampIO.observe(a);
    });
    grid.appendChild(frag);
    $("#empty").hidden = list.length > 0;
    $("#count").textContent = T[lang].count(list.length);
  }
  $("#grid").addEventListener("click", (e) => { const c = e.target.closest(".fcard"); if (c) openFish(c.dataset.id); });
  $("#grid").addEventListener("keydown", (e) => { const c = e.target.closest(".fcard"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openFish(c.dataset.id); } });

  /* ---------- species sheet ---------- */
  const fm = $("#fm"), panel = $("#fmPanel");
  let browse = [], idx = -1, scrollY0 = 0;
  function lockScroll(on) {
    if (on) {
      scrollY0 = window.scrollY;
      document.body.style.cssText += `position:fixed;top:-${scrollY0}px;left:0;right:0;overflow:hidden;`;
    } else {
      document.body.style.position = document.body.style.top = document.body.style.left = document.body.style.right = document.body.style.overflow = "";
      window.scrollTo(0, scrollY0);
    }
  }
  function openFish(id, fromHash) {
    browse = list.some((f) => f.id === id) ? list : fish;
    idx = browse.findIndex((f) => f.id === id);
    if (idx < 0) return;
    renderSheet();
    if (fm.hidden) {
      fm.hidden = false;
      lockScroll(true);
      requestAnimationFrame(() => fm.classList.add("open"));
    }
    if (!fromHash) history.replaceState(null, "", "#" + browse[idx].slug);
  }
  function closeFish() {
    fm.classList.remove("open");
    panel.style.transform = "";
    setTimeout(() => { fm.hidden = true; $("#fmStage").innerHTML = ""; $("#fmInfo").innerHTML = ""; }, 380);
    lockScroll(false);
    history.replaceState(null, "", location.pathname + location.search);
  }
  const step = (d) => { idx = (idx + d + browse.length) % browse.length; renderSheet(); history.replaceState(null, "", "#" + browse[idx].slug); };
  function renderSheet() {
    const f = browse[idx];
    const word = ghost(f);
    const stage = $("#fmStage");
    stage.innerHTML = `<span class="fm-ghost" style="--len:${word.length}" aria-hidden="true">${esc(word)}</span><div class="fm-fish"></div>` +
      (f.credit && f.credit.author ? `<a class="fm-credit" ${f.credit.url ? `href="${esc(f.credit.url)}" target="_blank" rel="noreferrer"` : ""}>Photo : ${esc(f.credit.author)} · ${esc(f.credit.license)}</a>` : "") +
      `<div class="fm-navs"><button data-nav="-1" aria-label="${esc(t("prev"))}">‹</button><span>${idx + 1} / ${browse.length}</span><button data-nav="1" aria-label="${esc(t("next"))}">›</button></div>`;
    stage.querySelector(".fm-fish").appendChild(swim(f.image, f.aspect, 3.2, phone.matches ? 18 : 28));
    if (f.caught) addSpear(stage.querySelector(".fm-fish"), stage, true);
    panel.setAttribute("aria-label", nameOf(f));

    const locale = L().locale + (L().rtl ? "-u-nu-latn" : "");
    const months = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(2026, m, 1)));
    const num = (n, u) => (n == null ? "-" : `${Number(n).toLocaleString(locale)} ${u}`);
    const others = LANGS.filter((l) => l.code !== lang && l.code !== "ary" && f.names[l.code] && !(lang === "ary" && l.code === "ar"));
    const rec = ["date", "weight", "length", "location", "notes"].filter((k) => f.catch && f.catch[k]);
    const vid = youtubeId(f.youtube);
    $("#fmInfo").innerHTML =
      `<div class="fm-chips">${f.bait ? `<span class="bait-badge">${HOOK}${esc(t("bait"))}</span>` : ""}<span class="rarity rarity--${f.rarity}">${esc(t("rarity")[f.rarity])}</span>${f.group === "shark" ? `<span class="tag-chip sun">${esc(t("sharks"))}</span>` : ""}<span class="status ${f.caught ? "is-caught" : ""}">${f.caught ? tick + esc(t("badgeCaught")) : esc(t("badgeTodo"))}</span></div>` +
      `<h2 class="fm-name">${esc(nameOf(f))}</h2>` +
      `<p class="fm-sci">${esc(f.scientific)}${f.nickname ? ` · <b>« ${esc(f.nickname)} »</b>` : ""}</p>` +
      (others.length ? `<ul class="fm-langs">${others.map((l) => `<li><small>${l.short}</small>${esc(f.names[l.code])}</li>`).join("")}</ul>` : "") +
      (descOf(f) ? `<p class="fm-desc">${esc(descOf(f))}</p>` : "") +
      (rangeOf(f) ? `<p class="fm-range"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><span><b>${esc(t("range"))}</b>${esc(rangeOf(f))}</span></p>` : "") +
      `<div class="fm-stats"><div><small>${esc(t("maxLength"))}</small><b>${num(f.maxLength, "cm")}</b></div><div><small>${esc(t("maxWeight"))}</small><b>${num(f.maxWeight, "kg")}</b></div><div><small>${esc(t("depth"))}</small><b>${esc(f.depth || "-")}</b></div></div>` +
      ((f.seas || []).length ? `<div class="fm-row"><h4>${esc(t("fseas"))}</h4><div>${f.seas.map((s) => `<span class="tag-chip">${esc(t("seas")[s] || s)}</span>`).join("")}</div></div>` : "") +
      ((f.habitat || []).length ? `<div class="fm-row"><h4>${esc(t("habitat"))}</h4><div>${f.habitat.map((h) => `<span class="tag-chip">${esc(t("habitatL")[h] || h)}</span>`).join("")}</div></div>` : "") +
      ((f.techniques || []).length ? `<div class="fm-row"><h4>${esc(t("techniques"))}</h4><div>${f.techniques.map((h) => `<span class="tag-chip sun">${esc(t("tech")[h] || h)}</span>`).join("")}</div></div>` : "") +
      ((f.season || []).length ? `<div class="fm-row"><h4>${esc(t("season"))}</h4><div class="fm-months">${months.map((m, i) => `<span class="${f.season.includes(i + 1) ? "on" : ""}">${esc(m)}</span>`).join("")}</div></div>` : "") +
      `<div class="fm-record ${f.caught ? "is-caught" : ""}"><h4>${esc(t("record"))}</h4>${f.caught ? (rec.length ? `<dl>${rec.map((k) => `<div><dt>${esc(t(k))}</dt><dd>${esc(f.catch[k])}</dd></div>`).join("")}</dl>` : `<p class="fm-shout">ROBALOS !</p>`) : `<p>${esc(t("noRecord"))}</p>`}</div>` +
      `<div class="fm-row"><h4>${esc(t("video"))}</h4>${vid
        ? `<div class="fm-video"><button data-play="${vid}" aria-label="${esc(t("video"))}"><img src="https://i.ytimg.com/vi/${vid}/hqdefault.jpg" alt="" loading="lazy" /><span class="vplay"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span></button></div>`
        : `<div class="fm-novideo"><p>${esc(t("noVideo"))}</p><a class="btn btn-ghost btn-sm" href="${CHANNEL}" target="_blank" rel="noopener">${esc(t("channel"))}</a></div>`}</div>`;
    $("#fmInfo").scrollTop = 0;
  }
  fm.addEventListener("click", (e) => {
    if (e.target === fm) return closeFish();
    const nav = e.target.closest("[data-nav]");
    if (nav) return step(+nav.dataset.nav);
    const play = e.target.closest("[data-play]");
    if (play) play.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${play.dataset.play}?autoplay=1&rel=0" title="YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  });
  $("#fmClose").addEventListener("click", closeFish);
  document.addEventListener("keydown", (e) => {
    if (fm.hidden) return;
    const rtl = document.documentElement.dir === "rtl";
    if (e.key === "Escape") closeFish();
    if (e.key === "ArrowRight") step(rtl ? -1 : 1);
    if (e.key === "ArrowLeft") step(rtl ? 1 : -1);
  });
  // touch: swipe sideways on the fish to browse, drag the sheet down to close
  (function gestures() {
    let x0 = 0, y0 = 0, mode = null, dy = 0;
    const stage = $("#fmStage");
    stage.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; mode = null; dy = 0; }, { passive: true });
    stage.addEventListener("touchmove", (e) => {
      const dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0;
      if (!mode) mode = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (mode === "y" && dy > 0 && phone.matches) { fm.classList.add("dragging"); panel.style.transform = `translateY(${dy}px)`; }
    }, { passive: true });
    stage.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - x0;
      fm.classList.remove("dragging");
      if (mode === "x" && Math.abs(dx) > 50) { const rtl = document.documentElement.dir === "rtl"; step((dx < 0) !== rtl ? 1 : -1); }
      if (mode === "y" && phone.matches) { if (dy > 110) closeFish(); else panel.style.transform = ""; }
    });
  })();
  window.addEventListener("hashchange", () => {
    const slug = decodeURIComponent(location.hash.slice(1));
    const f = fish.find((x) => x.slug === slug);
    if (f) openFish(f.id, true); else if (!fm.hidden) closeFish();
  });

  /* ---------- nav: language menu + burger ---------- */
  const langWrap = $("#langWrap"), langBtn = $("#langBtn");
  $("#langMenu").innerHTML = LANGS.map((l) => `<li role="option" tabindex="0" data-lang="${l.code}"><span class="flag">${FLAGS[l.flag]}</span><span class="lname"${l.rtl ? ' dir="rtl"' : ""}>${l.name}</span><span class="lcode">${l.short}</span></li>`).join("");
  const setMenu = (open) => { langWrap.classList.toggle("open", open); langBtn.setAttribute("aria-expanded", open); };
  langBtn.addEventListener("click", (e) => { e.stopPropagation(); setMenu(!langWrap.classList.contains("open")); });
  $("#langMenu").addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (!li) return;
    lang = li.dataset.lang;
    localStorage.setItem("rr-lang", lang);
    setMenu(false);
    refresh(false);
  });
  document.addEventListener("click", (e) => { if (!langWrap.contains(e.target)) setMenu(false); });
  const nav = $("#nav");
  $("#burger").addEventListener("click", () => nav.classList.toggle("open"));
  $$(".nav-links a").forEach((a) => a.addEventListener("click", () => nav.classList.remove("open")));

  // on phones the chip row hides while scrolling down the list and comes back when scrolling up
  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    const y = window.scrollY, bar = $("#colBar");
    if (phone.matches) bar.classList.toggle("compact", y > lastY && y > bar.offsetTop + 200);
    lastY = y;
  }, { passive: true });
  window.addEventListener("resize", placePill);

  function refresh(animate) {
    applyTexts();
    renderScore();
    renderChips();
    renderGrid(animate);
    placePill();
    if (!fm.hidden && idx >= 0) renderSheet();
  }

  $("#year").textContent = new Date().getFullYear();
  refresh(true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placePill);

  // live data from the server (admin edits) when it runs; the embedded list is the fallback
  fetch("/api/fish", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((data) => {
    if (Array.isArray(data) && data.length) { fish = data; refresh(false); }
  }).catch(() => {}).finally(() => {
    const slug = decodeURIComponent(location.hash.slice(1));
    const f = slug && fish.find((x) => x.slug === slug);
    if (f) openFish(f.id, true);
  });
})();
