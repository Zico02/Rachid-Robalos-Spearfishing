/* =========================================================
   Rachid Robalos — UI, animations & reservation logic
   ========================================================= */
(function () {
  "use strict";

  /* ---------- CONFIG: edit these ---------- */
  const CONFIG = {
    whatsapp: "212606444748",            // Rachid's WhatsApp (06 06 44 47 48), international format, no "+" or spaces
    prices: { bait: 500, lure: 600 },    // DH per person (starting values: the real ones come from the captain's area)
    maxPeople: 3,
    maxDepth: 30,                        // metres shown on the depth gauge at the bottom of the page
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* =========================================================
     i18n  (French is the source text in the HTML)
     ========================================================= */
  const EN = {
    loader: "Diving in…",
    "nav.captain": "The captain", "nav.trip": "The trip", "nav.offers": "Packages", "nav.gear": "Gear", "nav.videos": "Videos", "nav.board": "Catch board", "foot.admin": "Captain's area", "nav.book": "Book",
    "hero.eyebrow": "Spearfishing · Zodiac fishing trips · Morocco",
    "hero.sub": "Head out with a spearfisherman on his Zodiac. He dives, you fish. Three seats on board, all the gear provided.",
    "hero.cta": "Book my trip", "hero.cta2": "See packages", "hero.hint": "Aim at a fish and fire the spear", "hero.dive": "Dive",
    "stats.people": "anglers max on board", "stats.gear": "of the gear provided", "stats.bait": "bait fishing trip", "stats.lure": "lure fishing trip",
    "cap.badge": "Freediving · Spearfishing · Fishing", "cap.kicker": "01 — The captain",
    "cap.title": "A spearfisherman<br/>opens up <em>his spot</em>.",
    "cap.p1": "Rachid Robalos is a spearfisherman. He knows the sea from the bottom up: the rocks, the currents, the places where fish hide. With his Zodiac he goes hunting… and takes you along.",
    "cap.p2": "While he dives, you fish from the boat with his gear and his advice. Small group, real fishing atmosphere, and a proper day at sea.",
    "cap.l1": "Small group: 1, 2 or 3 people", "cap.l2": "Rods, reels, lures and bait provided", "cap.l3": "Beginners and experienced anglers welcome",
    "trip.kicker": "03 — The trip", "trip.title": "From the dock <em>to the deep</em>.",
    "trip.s1t": "Boarding", "trip.s1": "Meet at Plage David. Rachid welcomes you aboard the Zodiac and shows you the gear.",
    "trip.s2t": "Heading to the spot", "trip.s2": "Off to the places only a spearfisherman knows: rocks, drop-offs, fish-rich waters.",
    "trip.s3t": "Fishing & hunting", "trip.s3": "You fish with bait or lures while Rachid freedives. Tips and tricks on every cast.",
    "trip.s4t": "Back with the catch", "trip.s4": "Back to the beach with your fish… or empty-handed! Smiles, photos and stories to tell. <em class=\"step-quote\">“A bad day of fishing is better than a good day of working.”</em>",
    "off.kicker": "05 — Packages", "off.title": "Choose <em>your weapon</em>.",
    "off.lead": "Two ways to fish. Same boat, same captain, same gear provided.",
    "off.b.tag": "Classic", "off.b.t": "Bait fishing", "off.b.p": "Traditional, effective and accessible fishing. Ideal for beginners or to fill the cooler.",
    "off.per": "/ person", "off.b.l1": "Bait provided", "off.inc1": "Rod & reel provided", "off.inc2": "Zodiac trip with Rachid",
    "off.pick": "Choose this package", "off.fav": "The hunters' choice",
    "off.l.tag": "Sporty", "off.l.t": "Lure fishing", "off.l.p": "Cast, retrieve, trigger the strike. Active, sporty fishing to track predators like a hunter.",
    "off.l.l1": "Selection of lures provided",
    "gear.kicker": "04 — Gear included", "gear.title": "Come <em>empty-handed</em>.",
    "gear.lead": "Rachid provides all the fishing gear. All you have to do is step aboard.",
    "gear.rods": "Fishing rods", "gear.rods.p": "Suited to boat fishing.", "gear.reels": "Reels", "gear.reels.p": "Spooled and ready to go.",
    "gear.lures": "Lures", "gear.lures.p": "A selection picked by a hunter.", "gear.bait": "Bait", "gear.bait.p": "Provided with the bait package.",
    "gear.boat": "The Zodiac", "gear.boat.p": "Fast, stable, 3 angler seats.", "gear.tips": "Pro advice", "gear.tips.p": "A spearfisherman's know-how.",
    "book.kicker": "06 — Booking", "book.title": "Book <em>your seat</em> on board.",
    "book.lead": "Fill in the form and confirm: your booking is saved and Rachid gets back to you. You can also let him know on WhatsApp.",
    "book.f.formula": "Package", "book.f.people": "Number of anglers", "book.f.max": "Maximum 3 anglers per trip",
    "book.f.when": "Date & time slot", "book.f.date": "Preferred date", "book.f.slot": "Time slot",
    "book.f.morning": "Morning", "book.f.afternoon": "Afternoon", "book.f.flex": "Flexible",
    "dp.free": "Available", "dp.taken": "Seats booked", "dp.weather": "Bad weather", "dp.closed": "Closed / full", "book.e.full": "Not enough seats left that day for your group. Please pick another date.", "book.f.you": "Your details", "book.f.name": "Full name", "book.f.phone": "Phone / WhatsApp", "book.f.email": "Email (to receive your ticket)", "book.e.email": "Invalid email address.", "book.e.weather": "No trip that day: bad weather is forecast. Please pick another date.", "book.e.blocked": "Rachid is not available that day. Please pick another date.", "book.f.notes": "Message (level, questions…)",
    "book.e.date": "Pick an upcoming date.", "book.e.name": "Enter your name.", "book.e.phone": "Invalid number.",
    "book.submit": "Confirm my booking", "book.sending": "Sending…", "book.price": "The price has just changed. Check the new total, then confirm again.",
    "pass.title": "BOARDING PASS", "pass.from": "FROM", "pass.to": "HEADING", "pass.formula": "Package", "pass.people": "Anglers",
    "pass.date": "Date", "pass.slot": "Slot", "pass.captain": "Captain", "pass.client": "Client", "pass.phone": "Phone", "pass.total": "ESTIMATED TOTAL",
    "pass.note": "Payment is made directly with Rachid. Your booking is confirmed once he replies.",
    "best.kicker": "02 — Hall of fame", "best.title": "The <em>finest catches</em>.",
    "best.lead": "Groupers, dentex, sea breams… the fish Rachid is proudest of, speared on a breath-hold or caught on the rod.", "best.cta": "See the full catch board", "mb.kicker": "The catch board", "mb.title": "Hold your <em>breath</em>.<br />Aim <em class=\"gold\">true</em>.", "mb.lead": "Species after species, Rachid is filling up his spearfishing board. Every fish he spears gets its red stamp… and the list of species still missing is a long one.", "mb.count": "species speared",
    "faq.kicker": "08 — Questions", "faq.title": "Before we <em>cast off</em>.",
    "faq.q1": "Do I need to know how to fish?", "faq.a1": "No. Rachid shows you how to use the gear and guides you throughout the trip. Beginners and experienced anglers are welcome.",
    "faq.q2": "Is the price per person?", "faq.a2": "Yes: 500 DH per person for bait fishing, 600 DH per person for lure fishing. The total updates automatically with the number of anglers.",
    "faq.q3": "How many people can come?", "faq.a3": "From 1 to 3 people per trip, to keep fishing comfortable with real one-on-one attention on board.",
    "faq.q4": "What should I bring?", "faq.a4": "Fishing gear is provided. Just bring water, sunscreen, a cap, sunglasses and clothes suited to the sea.",
    "faq.q5": "What if the weather is bad?", "faq.a5": "Safety comes first. If the sea isn't fishable, Rachid will contact you to move the trip to another date.",
    "vid.kicker": "07 — On the channel", "vid.title": "The latest <em class=\"gold\">adventures</em>.",
    "vid.lead": "Spearfishing, boat fishing and giant catches: follow Rachid at sea on YouTube.", "vid.channel": "Visit the channel",
    "foot.follow": "Follow the adventures", "wa.tip": "A question? Message Rachid",
    "catch.t": "NICE CATCH!", "catch.count": "catches",
    "deep.hint": "Sea floor, 30 m: aim at the grouper, the badekhou, the marbré, the sole or the octopus",
    "foot.tag": "Spearfishing & Zodiac fishing trips.",
    "modal.t": "Booking saved!", "modal.p": "Thank you! Your booking is saved. Rachid will contact you to confirm it. To speed things up, you can also let him know on WhatsApp.", "modal.manyT": "You already have requests waiting", "modal.manyP": "You already have 3 trip requests waiting for confirmation. Rachid will answer you; for another date, message him directly on WhatsApp.", "modal.errT": "Almost there!", "modal.errP": "Your booking could not be saved online right now. Send it to Rachid on WhatsApp so he receives it.",
    "modal.ref": "Reference", "modal.open": "Let Rachid know on WhatsApp", "modal.close": "Close",
  };
  const FR = {};
  $$("[data-i18n]").forEach((el) => { FR[el.dataset.i18n] = el.textContent; });
  $$("[data-i18n-html]").forEach((el) => { FR[el.dataset.i18nHtml] = el.innerHTML; });

  const DICTS = Object.assign({ en: EN }, window.I18N || {});
  const FLAGS = {
    fr: '<svg viewBox="0 0 3 2"><rect width="1" height="2" fill="#0055A4"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#EF4135"/></svg>',
    gb: '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice"><rect width="60" height="40" fill="#012169"/><path d="M0,0 L60,40 M60,0 L0,40" stroke="#fff" stroke-width="8"/><path d="M0,0 L60,40 M60,0 L0,40" stroke="#C8102E" stroke-width="3"/><path d="M30,0 v40 M0,20 h60" stroke="#fff" stroke-width="12"/><path d="M30,0 v40 M0,20 h60" stroke="#C8102E" stroke-width="7"/></svg>',
    ma: '<svg viewBox="0 0 90 60"><rect width="90" height="60" fill="#C1272D"/><path d="M45 15 L53.82 42.14 L30.73 25.36 L59.27 25.36 L36.18 42.14 Z" fill="none" stroke="#006233" stroke-width="2.6" stroke-linejoin="miter"/></svg>',
    sa: '<svg viewBox="0 0 90 60"><rect width="90" height="60" fill="#006C35"/><text x="45" y="29" text-anchor="middle" font-family="Cairo, Arial, sans-serif" font-size="13" font-weight="700" fill="#fff" direction="rtl">لا إله إلا الله محمد رسول الله</text><path d="M24 40 H64 l4 -2.2 v4.4 l-4 -2.2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M27 37 v6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
  };
  const LANGS = [
    { code: "fr", short: "FR", name: "Français", flag: "fr", locale: "fr-FR" },
    { code: "en", short: "EN", name: "English", flag: "gb", locale: "en-GB" },
    { code: "ar", short: "AR", name: "العربية", flag: "sa", locale: "ar-MA", rtl: true },
    { code: "ary", short: "DAR", name: "الدارجة", flag: "ma", locale: "ar-MA", rtl: true },
  ];
  const navLang = (navigator.language || "fr").toLowerCase();
  let lang = localStorage.getItem("rr-lang") || (navLang.startsWith("en") ? "en" : navLang.startsWith("ar") ? "ary" : "fr");
  if (!LANGS.some((l) => l.code === lang)) lang = "fr";
  const L = () => LANGS.find((l) => l.code === lang);
  const t = (k) => {
    const s = (DICTS[lang] && DICTS[lang][k]) || FR[k] || k;
    // the FAQ answer quotes both prices
    return k === "faq.a2" ? s.replace(/500|600/g, (n) => CONFIG.prices[n === "500" ? "bait" : "lure"]) : s;
  };
  const MSG = () => (window.I18N_MSG || {})[lang] || (window.I18N_MSG || {}).fr;

  function applyLang() {
    const cur = L();
    document.documentElement.lang = lang === "ary" ? "ar-MA" : lang;
    document.documentElement.dir = cur.rtl ? "rtl" : "ltr";
    $$("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    $("#langFlag").innerHTML = FLAGS[cur.flag];
    $("#langCode").textContent = cur.short;
    $$("#langMenu li").forEach((li) => li.setAttribute("aria-selected", li.dataset.lang === lang ? "true" : "false"));
    updatePass();
    renderVideos();
    if (typeof renderBest === "function" && wall) renderBest();
    if (typeof renderMini === "function" && miniEl) renderMini();
    if (typeof renderPicker === "function") renderPicker();
    if (typeof updateWaLinks === "function") updateWaLinks();
  }
  // language menu with flags
  const langWrap = $("#langWrap"), langMenu = $("#langMenu"), langBtn = $("#langBtn");
  langMenu.innerHTML = LANGS.map((l) => `<li role="option" tabindex="0" data-lang="${l.code}"><span class="flag">${FLAGS[l.flag]}</span><span class="lname"${l.rtl ? ' dir="rtl"' : ""}>${l.name}</span><span class="lcode">${l.short}</span></li>`).join("");
  const setMenu = (open) => { langWrap.classList.toggle("open", open); langBtn.setAttribute("aria-expanded", open); };
  langBtn.addEventListener("click", (e) => { e.stopPropagation(); setMenu(!langWrap.classList.contains("open")); });
  const pickLang = (li) => {
    lang = li.dataset.lang;
    localStorage.setItem("rr-lang", lang);
    setMenu(false);
    applyLang();
  };
  langMenu.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) pickLang(li); });
  langMenu.addEventListener("keydown", (e) => { const li = e.target.closest("li"); if (li && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pickLang(li); } });
  document.addEventListener("click", (e) => { if (!langWrap.contains(e.target)) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

  /* =========================================================
     Loader
     ========================================================= */
  const loader = $("#loader");
  const bar = $("#loaderBar");
  let fake = 0;
  const fakeTimer = setInterval(() => { fake = Math.min(90, fake + Math.random() * 18); bar.style.width = fake + "%"; }, 120);
  function finishLoading() {
    clearInterval(fakeTimer);
    bar.style.width = "100%";
    setTimeout(() => {
      loader.classList.add("done");
      document.body.classList.add("ready");
      $$(".hero .reveal").forEach((el, i) => { el.style.setProperty("--d", 0.5 + i * 0.12 + "s"); el.classList.add("in"); });
    }, 350);
  }
  if (window.Ocean && window.Ocean.ready) finishLoading();
  else document.addEventListener("ocean:ready", finishLoading, { once: true });
  setTimeout(() => { if (!loader.classList.contains("done")) finishLoading(); }, 4500); // safety net

  /* =========================================================
     Reveal on scroll + counters
     ========================================================= */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      $$("[data-count]", e.target).forEach(countUp);
      io.unobserve(e.target);
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
  $$(".reveal").forEach((el) => {
    if (el.closest(".hero")) return;
    const sibs = $$(":scope > .reveal", el.parentElement);
    el.style.setProperty("--d", Math.min(sibs.indexOf(el), 6) * 0.08 + "s");
    io.observe(el);
  });
  function countUp(el) {
    if (el.dataset.done) return;
    el.dataset.done = 1;
    const end = +el.dataset.count;
    const start = performance.now();
    const dur = 1600;
    (function step(now) {
      const p = Math.min(1, (now - start) / dur);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(step);
    })(start);
  }

  /* =========================================================
     Nav, depth gauge, timeline progress
     ========================================================= */
  const nav = $("#nav");
  const depthVal = $("#depthVal"), depthFill = $("#depthFill"), depthDot = $("#depthDot");
  const timeline = $(".timeline"), tlFill = $("#timelineFill");
  const sections = $$("main section[id]");
  const links = $$(".nav-links a");

  function onScroll() {
    const y = window.scrollY;
    nav.classList.toggle("scrolled", y > 40);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? y / max : 0;
    depthVal.textContent = (p * CONFIG.maxDepth).toFixed(1);
    depthFill.style.height = p * 100 + "%";
    depthDot.style.top = p * 100 + "%";

    const r = timeline.getBoundingClientRect();
    const tp = Math.min(1, Math.max(0, (window.innerHeight * 0.75 - r.top) / (r.height + window.innerHeight * 0.3)));
    tlFill.style.width = tp * 100 + "%";

    let current = "";
    sections.forEach((s) => { if (s.getBoundingClientRect().top < window.innerHeight * 0.4) current = s.id; });
    links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + current));
  }
  window.addEventListener("scroll", onScroll, { passive: true });

  // the 3D diver appears after the captain section and stops at the FAQ
  function setDiverRange() {
    if (!window.Ocean || !Ocean.setDiverRange) return;
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max <= 0) return;
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const cap = $("#capitaine"), faq = $("#faq");
    const start = (top(cap) + cap.offsetHeight - innerHeight * 0.6) / max;
    const end = (top(faq) - innerHeight * 0.5) / max;
    Ocean.setDiverRange(Math.min(1, Math.max(0, start)), Math.min(1, Math.max(0, end)));
  }
  setDiverRange();
  window.addEventListener("resize", setDiverRange);
  window.addEventListener("load", setDiverRange);
  document.addEventListener("ocean:ready", setDiverRange);
  setTimeout(setDiverRange, 1500);
  onScroll();

  $("#burger").addEventListener("click", () => nav.classList.toggle("open"));
  links.forEach((a) => a.addEventListener("click", () => nav.classList.remove("open")));

  /* porthole bolts */
  $$(".porthole-bolts i").forEach((b, i) => {
    const a = (i / 8) * Math.PI * 2;
    b.style.left = 50 + Math.cos(a) * 47.5 + "%";
    b.style.top = 50 + Math.sin(a) * 47.5 + "%";
  });

  /* =========================================================
     Scope cursor + firing the speargun in the hero
     ========================================================= */
  const hero = $("#hero");
  const scope = $("#scope");
  const hint = $("#fireHint");
  const deepHint = $("#deepHint");
  // the speargun is out in the hero (surface) and at the very bottom of the page (sea floor)
  const atBottom = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    return max > 0 && scrollY / max > 0.955;
  };
  const inHuntZone = (y) => y < hero.getBoundingClientRect().bottom || atBottom();
  window.addEventListener("scroll", () => deepHint.classList.toggle("show", atBottom()), { passive: true });
  if (fine) {
    let sx = -100, sy = -100, cx = -100, cy = -100;
    window.addEventListener("pointermove", (e) => {
      sx = e.clientX; sy = e.clientY;
      const inZone = inHuntZone(e.clientY);
      scope.classList.toggle("on", inZone);
      document.body.style.cursor = inZone ? "none" : "";
      scope.classList.toggle("hover", !!e.target.closest("a, button"));
    });
    let aimFrame = 0;
    (function loop() {
      cx += (sx - cx) * 0.25; cy += (sy - cy) * 0.25;
      scope.style.transform = `translate(${cx}px, ${cy}px)`;
      if (++aimFrame % 3 === 0 && scope.classList.contains("on") && window.Ocean && Ocean.aim) {
        scope.classList.toggle("lock", Ocean.aim((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1));
      }
      requestAnimationFrame(loop);
    })();
    $$("a, button, input, select, textarea, label, summary").forEach((el) => { el.style.cursor = "pointer"; });
  }
  let shots = 0;
  /* catch card */
  let catches = 0, catchTimer;
  const catchEl = $("#catch");
  document.addEventListener("ocean:catch", (e) => {
    const d = e.detail;
    catches++;
    $("#catchImg").src = d.img || `assets/fish/${d.id}.webp`;
    $("#catchName").textContent = lang === "en" ? d.en : lang === "fr" ? d.fr : ((window.I18N_FISH || {})[lang] || {})[d.id] || d.fr;
    $("#catchKg").textContent = d.kg;
    $("#catchCount").textContent = catches;
    catchEl.classList.toggle("vibrate", !!d.vibrate);
    catchEl.classList.remove("show"); void catchEl.offsetWidth; catchEl.classList.add("show");
    clearTimeout(catchTimer);
    catchTimer = setTimeout(() => catchEl.classList.remove("show"), 4200);
  });
  /* the spear hit the boat: the captain comes up, angry */
  const angryEl = $("#angry");
  let angryTimer;
  // the pictures are loaded once the page is ready, so they are there for the first hit
  addEventListener("load", () => $$("img[data-src]", angryEl).forEach((i) => { i.src = i.dataset.src; }), { once: true });
  const calmDown = () => angryEl.classList.remove("show");
  document.addEventListener("ocean:boat", () => {
    scope.classList.add("hit"); setTimeout(() => scope.classList.remove("hit"), 700);
    calmDown(); void angryEl.offsetWidth; angryEl.classList.add("show");
    clearTimeout(angryTimer);
    angryTimer = setTimeout(calmDown, 3200);
  });
  document.addEventListener("ocean:hit", calmDown);
  document.addEventListener("ocean:hit", () => { scope.classList.add("hit"); setTimeout(() => scope.classList.remove("hit"), 700); });

  const NO_FIRE = ".nav, .lang-menu, a, button, input, select, textarea, label, summary, details, form, .pass, .modal, .player, .catch";
  document.addEventListener("click", (e) => {
    if (e.target.closest(NO_FIRE)) return;
    if (!window.Ocean || !inHuntZone(e.clientY)) return;
    const x = (e.clientX / window.innerWidth) * 2 - 1;
    const y = -(e.clientY / window.innerHeight) * 2 + 1;
    if (window.Ocean.fire(x, y)) {
      scope.classList.remove("fire"); void scope.offsetWidth; scope.classList.add("fire");
      if (++shots === 1) hint.style.opacity = "0.4";
    }
  });

  /* =========================================================
     3D tilt cards
     ========================================================= */
  if (fine) {
    $$(".tilt").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--ry", (px - 0.5) * 14 + "deg");
        card.style.setProperty("--rx", (0.5 - py) * 12 + "deg");
        card.style.setProperty("--gx", px * 100 + "%");
        card.style.setProperty("--gy", py * 100 + "%");
      });
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--ry", "0deg");
        card.style.setProperty("--rx", "0deg");
      });
    });
  }
  // pick formula from cards
  $$("[data-pick]").forEach((btn) => btn.addEventListener("click", () => {
    const r = $(`input[name="formula"][value="${btn.dataset.pick}"]`);
    r.checked = true;
    updatePass();
  }));

  /* =========================================================
     YouTube videos (from youtube.com/@RachidRobalosSpearfishing)
     ========================================================= */
  const VIDEOS = [
    { id: "URoztb4wRw4", fr: "Pêche et grillade en pleine mer, une journée légendaire entre amis", en: "Fishing & a barbecue at sea: a legendary day with friends", ar: "صيد وشواء وسط البحر، يوم أسطوري مع الأصدقاء", ary: "صيد وشواء وسط البحر، يوم أسطوري مع الأصدقاء" },
    { id: "xXPL-aGujb4", fr: "Pêche à la canne sur le spot de rêve : poissons à gogo", en: "Rod fishing on a dream spot: fish everywhere", ar: "صيد بالقصبة في مصيد الأحلام! أسماك كثيرة وأجواء بحرية رائعة", ary: "صيد بالقصبة في مصيد الأحلام! أسماك كثيرة وأجواء بحرية رائعة" },
    { id: "Krs1DOLTzCo", fr: "Pêche folle sous la pluie et la tempête", en: "Crazy fishing in the rain and the storm", ar: "صيد مجنون وسط الأمطار والعواصف! حصيلة رائعة وطبخة بحرية لذيذة", ary: "صيد مجنون وسط الأمطار والعواصف! حصيلة رائعة وطبخة بحرية لذيذة" },
    { id: "p8YGcKDhcRw", fr: "Les plus gros poissons en une seule sortie", en: "The biggest fish in a single trip", ar: "صيد الخيال! أكبر وأضخم الأسماك في رحلة واحدة", ary: "صيد الخيال! أكبر وأضخم الأسماك في رحلة واحدة" },
    { id: "_W7wFUahZ-Q", fr: "Courbine géante à 10 mètres : une prise légendaire", en: "Giant meagre at 10 metres: a legendary catch", ar: "صيد كوربين عملاق في 10 متر، صيد أسطوري ومفاجأة لن تتكرر", ary: "صيد كوربين عملاق في 10 متر، صيد أسطوري ومفاجأة لن تتكرر" },
    { id: "o6Oft5HZeRY", fr: "Face à face avec la courbine géante", en: "Face to face with the giant meagre", ar: "مواجهة الكوربين العملاق وجهاً لوجه! ضربات قاضية وصيد أسطوري", ary: "مواجهة الكوربين العملاق وجهاً لوجه! ضربات قاضية وصيد أسطوري" },
  ];
  const grid = $("#videoGrid");
  function renderVideos() {
    grid.innerHTML = VIDEOS.map((v, i) => `
      <button class="vcard reveal in" style="--d:${i * 0.06}s" data-id="${v.id}" aria-label="${v[lang] || v.fr}">
        <span class="vthumb">
          <img src="https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg" alt="" loading="lazy"
               onload="if(this.naturalWidth<200)this.src='https://i.ytimg.com/vi/${v.id}/hqdefault.jpg'"
               onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${v.id}/hqdefault.jpg'" />
          <span class="vplay"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span>
        </span>
        <span class="vtitle">${v[lang] || v.fr}</span>
      </button>`).join("");
  }
  const player = $("#player"), frame = $("#playerFrame");
  grid.addEventListener("click", (e) => {
    const card = e.target.closest(".vcard");
    if (!card) return;
    const v = VIDEOS.find((x) => x.id === card.dataset.id);
    frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0" title="${v[lang] || v.fr}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    $("#playerTitle").textContent = v[lang] || v.fr;
    player.hidden = false;
  });
  function closePlayer() { player.hidden = true; frame.innerHTML = ""; }
  $("#playerClose").addEventListener("click", closePlayer);
  player.addEventListener("click", (e) => { if (e.target === player) closePlayer(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePlayer(); });

  /* =========================================================
     Best catches: a wall of stickers (managed from the admin)
     ========================================================= */
  const BEST_FALLBACK = [{"image": "assets/best/prise-3.webp", "caption": {"fr": "Saint-Pierre, les yeux dans les yeux", "en": "John Dory, eye to eye", "ar": "سان بيير، عين في عين"}}, {"image": "assets/best/prise-8.webp", "caption": {"fr": "Quatre loups d'un coup", "en": "Four sea bass in one trip", "ar": "أربعة قاروص في خرجة وحدة"}}, {"image": "assets/best/prise-1.webp", "caption": {"fr": "Un pageot royal géant, rouge feu", "en": "A giant red porgy, fire red", "ar": "باجو ملكي عملاق، أحمر كالنار"}}, {"image": "assets/best/prise-5.webp", "caption": {"fr": "Courbine au leurre, depuis le Zodiac", "en": "Meagre on a lure, from the Zodiac", "ar": "قرب على الطعم الاصطناعي من الزودياك"}}, {"image": "assets/best/prise-2.webp", "caption": {"fr": "Denté, boulbrade3 et badekhou : la journée parfaite", "en": "Dentex, zebra seabream and dusky grouper: the perfect day", "ar": "دنتي، بولبراضع والبادخو: يوم مثالي"}}, {"image": "assets/best/prise-4.webp", "caption": {"fr": "Un mérou doré et deux boulbrade3", "en": "A golden grouper and two zebra seabreams", "ar": "ميرو ذهبي وجوج بولبراضع"}}, {"image": "assets/best/prise-6.webp", "caption": {"fr": "Badekhou, boulbrade3 et deux dentés", "en": "Dusky grouper, zebra seabream and two dentex", "ar": "بادخو، بولبراضع وجوج دنتي"}}, {"image": "assets/best/prise-7.webp", "caption": {"fr": "Badekhou et congre géant", "en": "Dusky grouper and a giant conger eel", "ar": "بادخو وكونغر عملاق"}}];
  const wall = $("#stickerWall");
  let BEST = BEST_FALLBACK;
  const TILT = [-6, 4, -3, 7, -5, 3, -8, 5, -2, 6];
  const bestCap = (b) => (b.caption && (b.caption[lang === "ary" ? "ar" : lang] || b.caption.fr)) || "";
  const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function renderBest() {
    if (!wall) return;
    wall.innerHTML = BEST.map((b, i) => `
      <button class="sticker" style="--r:${TILT[i % TILT.length]}deg;--i:${i};--tr:${-TILT[(i + 3) % TILT.length] / 2}deg" data-i="${i}" aria-label="${escH(bestCap(b))}">
        <img src="${escH(b.image)}" alt="${escH(bestCap(b))}" loading="lazy" draggable="false" />
        ${bestCap(b) ? `<span class="sticker-tape">${escH(bestCap(b))}</span>` : ""}
      </button>`).join("");
  }
  if (wall) {
    renderBest();
    fetch("/api/best-catches").then((r) => (r.ok ? r.json() : Promise.reject())).then((list) => { if (Array.isArray(list)) { BEST = list; renderBest(); } }).catch(() => {});
    // the stickers slap onto the wall one after the other when it scrolls into view
    new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { wall.classList.add("in"); o.disconnect(); } }), { threshold: 0.12 }).observe(wall);
    // full-size view
    const box = $("#stickerBox"), boxImg = $("#sbImg"), boxCap = $("#sbCap");
    let cur = 0;
    const show = (i) => { cur = (i + BEST.length) % BEST.length; const b = BEST[cur]; boxImg.src = b.image; boxImg.alt = bestCap(b); boxCap.textContent = bestCap(b); };
    const closeBox = () => { box.classList.remove("open"); setTimeout(() => { box.hidden = true; }, 250); document.body.style.overflow = ""; };
    wall.addEventListener("click", (e) => { const s = e.target.closest(".sticker"); if (!s) return; show(+s.dataset.i); box.hidden = false; requestAnimationFrame(() => box.classList.add("open")); document.body.style.overflow = "hidden"; });
    $("#sbClose").addEventListener("click", closeBox);
    $("#sbPrev").addEventListener("click", () => show(cur - 1));
    $("#sbNext").addEventListener("click", () => show(cur + 1));
    box.addEventListener("click", (e) => { if (e.target === box) closeBox(); });
    document.addEventListener("keydown", (e) => {
      if (box.hidden) return;
      if (e.key === "Escape") closeBox();
      if (e.key === "ArrowRight") show(cur + (document.dir === "rtl" ? -1 : 1));
      if (e.key === "ArrowLeft") show(cur - (document.dir === "rtl" ? -1 : 1));
    });
    let sx = null;
    box.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1)); sx = null; });
  }

  /* =========================================================
     Mini catch board: a few speared species, same look as the catch board
     ========================================================= */
  const MINI = [
    { slug: "denti", size: 1.05, img: "assets/catch/denti.webp", ghost: "DENTEX", sci: "Dentex dentex", fr: "Denti", en: "Common dentex", ar: "الدنتي", ary: "الدونطي" },
    { slug: "pageot-royal", size: .72, img: "assets/catch/pageot-royal.webp", ghost: "PAGEOT ROYAL", sci: "Pagrus auriga", fr: "Pageot royal", en: "Redbanded seabream", ar: "البغروس الملكي", ary: "الباجو الملكي" },
    { slug: "boulbrade", size: .6, img: "assets/catch/boulbrade.webp", ghost: "BOULBRADE3", sci: "Diplodus cervinus", fr: "Boulbrade3", en: "Zebra seabream", ar: "الشرغو المخطط", ary: "بولبراضع" },
    { slug: "merou", size: 1.3, img: "assets/catch/merou.webp", ghost: "MÉROU", sci: "Epinephelus marginatus", fr: "Mérou", en: "Dusky grouper", ar: "الهامور", ary: "الميرو" },
  ];
  const miniEl = $("#miniBoard");
  const MINI_SPEAR = `<svg class="mb-spear" viewBox="0 0 40 200" aria-hidden="true"><g transform="rotate(14 20 100)">
      <path d="M20 199 Q 15 210 6 216" fill="none" stroke="rgba(232,246,250,.75)" stroke-width="1.2"/>
      <rect x="18" y="20" width="4" height="178" rx="2" fill="url(#mbSteel)" mask="url(#mbMask)"/>
      <rect x="17" y="188" width="6" height="11" rx="1.5" fill="#8f9ca3"/>
      <path d="M14.5 24 L20 0 L25.5 24 Z" fill="url(#mbSteel)"/><path d="M21.5 34 L31 54 L29.2 55.2 L20 37 Z" fill="#d6dee2"/>
      <g class="spear-blood">
        <ellipse cx="20" cy="66" rx="5.6" ry="3" fill="#a30d17"/><ellipse cx="20.6" cy="65.4" rx="3" ry="1.5" fill="#d21f2b"/>
        <circle cx="27" cy="63" r="1.4" fill="#a30d17"/><circle cx="13.2" cy="68.6" r="1.1" fill="#8a0a13"/>
        <ellipse cx="20" cy="134" rx="6.6" ry="3.5" fill="#a30d17"/><ellipse cx="19.4" cy="133.3" rx="3.4" ry="1.7" fill="#d21f2b"/>
        <path d="M18.2 136 q-1.6 9.5 .9 16.5 q2.7 -6.5 1.7 -16.5 z" fill="#a30d17"/>
        <circle cx="27.4" cy="137.5" r="1.6" fill="#8a0a13"/><circle cx="12.4" cy="131" r="1.2" fill="#a30d17"/><circle cx="23.4" cy="158" r="1.4" fill="#a30d17"/>
      </g></g></svg>`;
  const MINI_STAMP = `<svg class="mb-stamp" viewBox="0 0 300 92" aria-hidden="true"><g filter="url(#mbWear)">
      <rect class="ln" x="4" y="4" width="292" height="84" rx="14" stroke-width="6.5"/><rect class="ln" x="14" y="14" width="272" height="64" rx="9" stroke-width="2.4"/>
      <text x="150" y="63" text-anchor="middle">SPEARED</text></g></svg>`;
  function renderMini() {
    if (!miniEl) return;
    miniEl.innerHTML = MINI.map((f, i) => `
      <a class="mb-item" style="--i:${i};--s:${f.size || 1}" href="tableau-de-chasse.html#${f.slug}" title="${f[lang] || f.fr}">
        <span class="mb-pic"><img src="${f.img}" alt="${f[lang] || f.fr}" loading="lazy" />${MINI_SPEAR}${MINI_STAMP}</span>
      </a>`).join("");
  }
  renderMini();
  // live score: speared species / species on the board
  if (miniEl) fetch("/api/fish").then((r) => (r.ok ? r.json() : Promise.reject())).then((list) => {
    const board = list.filter((f) => !f.bait);
    $("#mbCaught").textContent = board.filter((f) => f.caught).length;
    $("#mbTotal").textContent = "/" + board.length;
  }).catch(() => { const row = $(".mb-count"); if (row) row.hidden = true; });

  /* =========================================================
     Booking form + boarding pass
     ========================================================= */
  const form = $("#bookForm");
  const dateInput = $("#date");
  const today = new Date();
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  dateInput.min = iso(today);
  const maxD = new Date(today); maxD.setMonth(maxD.getMonth() + 6);
  dateInput.max = iso(maxD);

  function getData() {
    const fd = new FormData(form);
    return {
      formula: fd.get("formula"),
      people: Math.min(CONFIG.maxPeople, Math.max(1, +fd.get("people") || 1)),
      date: fd.get("date"),
      slot: fd.get("slot"),
      name: (fd.get("name") || "").trim(),
      phone: (fd.get("phone") || "").trim(),
      email: (fd.get("email") || "").trim(),
      notes: (fd.get("notes") || "").trim(),
    };
  }
  function fmtDate(v) {
    if (!v) return "—";
    const d = new Date(v + "T12:00:00");
    return d.toLocaleDateString(L().locale + (L().rtl ? "-u-nu-latn" : ""), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }
  function setPass(id, val) {
    const el = $(id);
    if (el.textContent === String(val)) return;
    el.textContent = val;
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }
  let lastTotal = null;
  function updatePass() {
    const d = getData();
    const unit = CONFIG.prices[d.formula];
    const total = unit * d.people;
    setPass("#pFormula", d.formula === "bait" ? t("off.b.t") : t("off.l.t"));
    setPass("#pPeople", d.people);
    setPass("#pDate", fmtDate(d.date));
    setPass("#pSlot", t("book.f." + d.slot));
    setPass("#pName", d.name || "—");
    setPass("#pPhone", d.phone || "—");
    $("#pCalc").textContent = `${unit} DH × ${d.people}`;
    animateTotal(total);
    $$(".zodiac-top .seat").forEach((s) => s.classList.toggle("on", +s.dataset.seat <= d.people));
  }
  /* ---------- prices set in the captain's area ---------- */
  function showPrices() {
    $$("[data-price]").forEach((el) => {
      const n = CONFIG.prices[el.dataset.price];
      if (el.dataset.count) el.dataset.count = n;
      // a counter that has not started yet will count up to the new price by itself
      if (!el.dataset.count || el.closest(".reveal.in")) el.textContent = n;
    });
    $$('[data-i18n="faq.a2"]').forEach((el) => { el.textContent = t("faq.a2"); });
    updatePass();
  }
  const loadPrices = () => fetch("/api/prices", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((p) => {
    if (!p || !(p.bait > 0) || !(p.lure > 0)) return;
    if (p.bait === CONFIG.prices.bait && p.lure === CONFIG.prices.lure) return;
    CONFIG.prices = { bait: p.bait, lure: p.lure };
    showPrices();
  }).catch(() => {});
  loadPrices();

  function animateTotal(to) {
    const el = $("#pTotal");
    const from = lastTotal == null ? to : lastTotal;
    lastTotal = to;
    const start = performance.now();
    (function step(now) {
      const p = Math.min(1, (now - start) / 500);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    })(start);
  }
  form.addEventListener("input", updatePass);
  form.addEventListener("change", updatePass);

  // days Rachid closed in his captain's area (bad weather / not available) and seats already taken
  const closedDays = new Map();
  const bookedDays = new Map();
  let maxSeats = CONFIG.maxPeople;
  fetch("/api/availability", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((a) => {
    if (a && Array.isArray(a.blocked)) a.blocked.forEach((b) => closedDays.set(b.date, b.type));
    if (a && a.booked) Object.entries(a.booked).forEach(([d, n]) => bookedDays.set(d, n));
    if (a && a.max) maxSeats = a.max;
    renderPicker();
  }).catch(() => {});

  /* ---------- the date picker: a small calendar like the captain's one ---------- */
  const dp = { month: dateInput.min.slice(0, 7) };
  const dpLocale = () => (lang === "en" ? "en-GB" : lang === "fr" ? "fr-FR" : "ar-MA-u-nu-latn");
  const DP_ICON = {
    weather: '<svg viewBox="0 0 24 24"><path d="M7 15a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 18 8.5a3.5 3.5 0 0 1-.5 6.5z"/><path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2"/></svg>',
    blocked: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/></svg>',
  };
  function dayState(day) {
    const closed = closedDays.get(day);
    const taken = bookedDays.get(day) || 0;
    if (day < dateInput.min || day > dateInput.max) return { off: true, kind: "out", taken };
    if (closed) return { off: true, kind: closed, taken };
    if (taken >= maxSeats) return { off: true, kind: "full", taken };
    return { off: false, kind: taken ? "taken" : "free", taken };
  }
  function renderPicker() {
    const grid = $("#dpGrid");
    if (!grid) return;
    const [y, m] = dp.month.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const lead = (first.getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    $("#dpTitle").textContent = new Intl.DateTimeFormat(dpLocale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
    $("#dpWeek").innerHTML = Array.from({ length: 7 }, (_, i) => `<span>${new Intl.DateTimeFormat(dpLocale(), { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i)))}</span>`).join("");
    $("#dpPrev").disabled = dp.month <= dateInput.min.slice(0, 7);
    $("#dpNext").disabled = dp.month >= dateInput.max.slice(0, 7);
    let html = "";
    for (let i = 0; i < lead; i++) html += '<span class="dp-day empty"></span>';
    for (let d = 1; d <= days; d++) {
      const day = `${dp.month}-${String(d).padStart(2, "0")}`;
      const st = dayState(day);
      const cls = ["dp-day", st.kind, day === dateInput.value ? "on" : "", day === dateInput.min ? "today" : ""].join(" ");
      const extra = st.kind === "weather" || st.kind === "blocked" ? `<i class="dp-ico">${DP_ICON[st.kind]}</i>`
        : st.taken && st.kind !== "out" ? `<i class="dp-dots">${Array.from({ length: maxSeats }, (_, k) => `<b class="${k < st.taken ? "on" : ""}"></b>`).join("")}</i>` : "";
      html += `<button type="button" class="${cls}" data-day="${day}" ${st.off ? "disabled" : ""}>${d}${extra}</button>`;
    }
    grid.innerHTML = html;
    $("#dpChosen").textContent = dateInput.value
      ? new Intl.DateTimeFormat(dpLocale(), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(dateInput.value + "T00:00:00Z"))
      : "";
  }
  function pickDay(day) {
    dateInput.value = day;
    dateInput.dispatchEvent(new Event("input", { bubbles: true }));
    dateInput.dispatchEvent(new Event("change", { bubbles: true }));
    renderPicker();
  }
  const shiftMonth = (n) => { const [y, m] = dp.month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); dp.month = d.toISOString().slice(0, 7); renderPicker(); };
  $("#dpPrev").addEventListener("click", () => shiftMonth(-1));
  $("#dpNext").addEventListener("click", () => shiftMonth(1));
  $("#dpGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (b && !b.disabled) pickDay(b.dataset.day); });
  renderPicker();
  // why a day can't be booked: closed by Rachid, or not enough seats left for the group
  const dayProblem = (day, people) => closedDays.get(day) || ((bookedDays.get(day) || 0) + (people || 1) > maxSeats ? "full" : null);
  $("#date").addEventListener("change", () => {
    const v = $("#date").value, problem = dayProblem(v, getData().people), field = $("#date").closest(".field");
    field.querySelector(".err").textContent = t(problem ? "book.e." + problem : "book.e.date");
    field.classList.toggle("invalid", !!problem);
  });

  function validate(d) {
    let ok = true;
    const mark = (id, bad) => { $(id).closest(".field").classList.toggle("invalid", bad); if (bad) ok = false; };
    const closed = d.date ? dayProblem(d.date, d.people) : null;
    $("#date").closest(".field").querySelector(".err").textContent = t(closed ? "book.e." + closed : "book.e.date");
    mark("#date", !d.date || d.date < dateInput.min || !!closed);
    mark("#name", d.name.length < 2);
    mark("#phone", d.phone.replace(/[^\d]/g, "").length < 8);
    mark("#email", !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email));
    return ok;
  }
  ["#date", "#name", "#phone", "#email"].forEach((id) => $(id).addEventListener("input", (e) => e.target.closest(".field").classList.remove("invalid")));

  function buildMessage(d, ref) {
    const unit = CONFIG.prices[d.formula];
    const m = MSG();
    const sep = lang === "fr" ? " : " : ": ";
    const lines = [
      m.title,
      m.ref + sep + ref,
      m.dep + sep + "Plage David",
      "",
      `• ${m.formula}${sep}${d.formula === "bait" ? t("off.b.t") : t("off.l.t")} (${unit} ${m.per})`,
      `• ${m.people}${sep}${d.people}`,
      `• ${m.date}${sep}${fmtDate(d.date)}`,
      `• ${m.slot}${sep}${t("book.f." + d.slot)}`,
      `• ${m.total}${sep}${unit * d.people} DH`,
      "",
      m.name + sep + d.name,
      m.phone + sep + d.phone,
    ];
    if (d.notes) lines.push("", m.msg + sep + d.notes);
    return lines.join("\n");
  }

  const modal = $("#modal");
  const formOpenedAt = Date.now();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = getData();
    if (!validate(d)) {
      const firstBad = $(".field.invalid input", form);
      if (firstBad) firstBad.focus();
      return;
    }
    const btn = $("#bookBtn");
    if (btn.disabled) return;
    btn.disabled = true;
    $("#bookBtnLabel").textContent = t("book.sending");
    $("#priceNote").hidden = true;
    let ref = "RR-" + Date.now().toString(36).slice(-5).toUpperCase();
    let saved = false, limited = false;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, price: CONFIG.prices[d.formula], ref, lang, trap: (form.elements["rr-leave-empty"] || {}).value || "", took: Date.now() - formOpenedAt }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) { ref = (await res.json()).ref || ref; saved = true; }
      else if (res.status === 429) limited = (await res.json().catch(() => ({}))).error === "too_many";
      else if (res.status === 400) {
        const err = (await res.json().catch(() => ({}))).error;
        if (err === "price_changed") {
          // Rachid changed the price while this page was open: show the new total, then let the client confirm it
          await loadPrices();
          btn.disabled = false;
          $("#bookBtnLabel").textContent = t("book.submit");
          $("#priceNote").hidden = false;
          return;
        }
        if (typeof err === "string" && err.startsWith("day_")) {
          // the day was closed or filled up meanwhile: say it under the date instead of sending the booking
          closedDays.set(d.date, err.slice(4));
          btn.disabled = false;
          $("#bookBtnLabel").textContent = t("book.submit");
          renderPicker();
          validate(d);
          $("#date").focus();
          return;
        }
      }
    } catch {}
    btn.disabled = false;
    $("#bookBtnLabel").textContent = t("book.submit");
    // the booking is confirmed on the site; WhatsApp is an optional extra to let Rachid know right away
    $("#refCode").textContent = ref;
    $("#modalWa").href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(buildMessage(d, ref))}`;
    $("#modalTitle").textContent = t(saved ? "modal.t" : limited ? "modal.manyT" : "modal.errT");
    $("#modalText").textContent = t(saved ? "modal.p" : limited ? "modal.manyP" : "modal.errP");
    modal.classList.toggle("is-error", !saved);
    modal.hidden = false;
  });
  function closeModal() { modal.hidden = true; }
  $("#modalClose").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeModal(); nav.classList.remove("open"); } });

  /* footer links */
  function waQuestionLink() {
    const msg = MSG().hello;
    return `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`;
  }
  function updateWaLinks() { $("#waLink").href = waQuestionLink(); $("#waNav").href = waQuestionLink(); }
  $("#year").textContent = new Date().getFullYear();

  applyLang();
})();
