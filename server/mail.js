// E-mails through Resend (https://resend.com):
//  - a new booking: a receipt to the client and an alert to Rachid
//  - a confirmed booking: the boarding pass PDF to the client and to Rachid. Settings in .env: RESEND_API_KEY, MAIL_FROM, ADMIN_EMAIL.
import { ticketPdf } from "./ticket.js";

const API = () => process.env.RESEND_API_URL || "https://api.resend.com/emails";
export const mailReady = () => Boolean(process.env.RESEND_API_KEY);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const FORMULA = { fr: { bait: "Pêche aux appâts", lure: "Pêche aux leurres" }, en: { bait: "Bait fishing", lure: "Lure fishing" }, ar: { bait: "الصيد بالطُّعم", lure: "الصيد بالطُّعم الاصطناعي" } };
const SLOT = { fr: { morning: "Matin", afternoon: "Après-midi", flex: "Flexible" }, en: { morning: "Morning", afternoon: "Afternoon", flex: "Flexible" }, ar: { morning: "صباحاً", afternoon: "بعد الظهر", flex: "مرن" } };
const COPY = {
  fr: {
    subject: (r) => `Votre sortie de pêche est confirmée · ${r.ref}`,
    hello: (r) => `Bonjour ${esc(r.name)},`,
    body: "Bonne nouvelle : Rachid a confirmé votre sortie de pêche. Votre carte d'embarquement est jointe à cet e-mail (PDF). Présentez-la le jour de la sortie.",
    labels: ["Formule", "Date", "Créneau", "Pêcheurs", "Total", "Référence", "Départ"],
    meet: "Rendez-vous à la Plage David. Le paiement se fait directement avec Rachid.",
    question: "Une question ? Écrivez à Rachid sur WhatsApp :",
    badge: "✓ Sortie confirmée",
    locale: "fr-FR",
  },
  en: {
    subject: (r) => `Your fishing trip is confirmed · ${r.ref}`,
    hello: (r) => `Hello ${esc(r.name)},`,
    body: "Good news: Rachid has confirmed your fishing trip. Your boarding pass is attached to this e-mail (PDF). Please show it on the day of the trip.",
    labels: ["Package", "Date", "Slot", "Anglers", "Total", "Reference", "Departure"],
    meet: "Meeting point: Plage David. Payment is made directly with Rachid.",
    question: "A question? Message Rachid on WhatsApp:",
    badge: "✓ Trip confirmed",
    locale: "en-GB",
  },
  ar: {
    subject: (r) => `تم تأكيد رحلة الصيد · ${r.ref}`,
    hello: (r) => `مرحباً ${esc(r.name)}،`,
    body: "خبر سار: أكّد رشيد رحلة الصيد الخاصة بك. تجد بطاقة الصعود مرفقة بهذا البريد (PDF). المرجو تقديمها يوم الرحلة.",
    labels: ["العرض", "التاريخ", "الفترة", "الصيادون", "المجموع", "المرجع", "الانطلاق"],
    meet: "نقطة اللقاء: شاطئ دافيد. يتم الدفع مباشرة مع رشيد.",
    question: "سؤال؟ راسل رشيد على واتساب:",
    badge: "✓ تم تأكيد الرحلة",
    locale: "ar-MA-u-nu-latn",
  },
};

// the public address of the site: the logo of the e-mails is loaded from there
const SITE = () => (process.env.SITE_URL || "https://rachid-robalos.vercel.app").trim().replace(/\/+$/, "");
const ADMIN = () => (process.env.ADMIN_EMAIL || "").trim();
const BADGES = {
  ok: "background:#e3f8ee;color:#12784d;border:1px solid #9fdcc0",
  wait: "background:#fff3df;color:#9a5a00;border:1px solid #f3cf8f",
  new: "background:#ffe9df;color:#b8430f;border:1px solid #ffc3a6",
};
/** The frame of every e-mail: logo centred on top, a status badge, the content, a footer. */
function shell(inner, dir = "ltr", badge) {
  const site = SITE();
  return `<!doctype html><html dir="${dir}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head>
  <body style="margin:0;background:#031726;padding:26px 12px;font-family:Arial,Helvetica,sans-serif;color:#0b2230">
  <div style="max-width:560px;margin:0 auto;background:#f4fbfd;border-radius:22px;overflow:hidden">
    <div style="background:#06324a;background:linear-gradient(160deg,#0a5a7a,#031726);padding:30px 24px 24px;text-align:center">
      <a href="${site}" style="text-decoration:none"><img src="${site}/assets/icons/logo-mail.png" width="190" alt="Rachid Robalos" style="display:block;margin:0 auto;width:190px;max-width:60%;height:auto;border:0" /></a>
      <div style="font-size:12px;letter-spacing:3px;color:#ff9a6b;margin-top:14px">RACHID ROBALOS</div>
      <div style="font-size:17px;font-weight:bold;color:#e8f6fa;margin-top:5px">Chasse sous-marine &amp; pêche en Zodiac</div>
    </div>
    <div style="padding:26px 26px 22px;font-size:15px;line-height:1.6;text-align:${dir === "rtl" ? "right" : "left"}">
      ${badge ? `<div style="text-align:center;margin:0 0 18px"><span style="display:inline-block;padding:7px 16px;border-radius:99px;font-size:13px;font-weight:bold;${BADGES[badge.kind] || BADGES.ok}">${esc(badge.text)}</span></div>` : ""}
      ${inner}
    </div>
    <div style="background:#e6f3f7;padding:16px 24px;text-align:center;font-size:12px;line-height:1.6;color:#5d7f8c">
      Plage David · Maroc &nbsp;·&nbsp; <a href="https://wa.me/212606444748" style="color:#0a5a7a;font-weight:bold;text-decoration:none">WhatsApp +212 6 06 44 47 48</a><br />
      <a href="${site}" style="color:#5d7f8c">${site.replace(/^https?:\/\//, "")}</a>
    </div>
  </div></body></html>`;
}
const waButton = (label, href = "https://wa.me/212606444748") =>
  `<div style="text-align:center;margin:20px 0 6px"><a href="${href}" style="display:inline-block;background:#25d366;color:#04331a;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:99px;text-decoration:none">${esc(label)}</a></div>`;
function table(rows, dir) {
  const align = dir === "rtl" ? "right" : "left";
  return `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">${rows.map(([k, v]) =>
    `<tr><td style="padding:8px 0;border-bottom:1px solid #d6e8ee;color:#6c8c98;text-align:${align}">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #d6e8ee;font-weight:bold;text-align:${dir === "rtl" ? "left" : "right"}">${esc(v)}</td></tr>`).join("")}</table>`;
}

async function send({ to, subject, html, attachment }) {
  const res = await fetch(API(), {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || "Rachid Robalos <onboarding@resend.dev>",
      to: [to],
      subject,
      html,
      ...(attachment ? { attachments: [attachment] } : {}),
    }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

/** Sends the boarding pass to the client and to Rachid. Returns what happened for each. */
export async function sendTicket(r) {
  const out = { client: "skipped", admin: "skipped" };
  if (!mailReady()) return { ...out, reason: "not_configured" };
  const pdf = await ticketPdf(r);
  const attachment = { filename: `billet-${r.ref}.pdf`, content: pdf.toString("base64") };
  const lang = r.lang === "en" ? "en" : r.lang === "ar" || r.lang === "ary" ? "ar" : "fr";
  const c = COPY[lang], dir = lang === "ar" ? "rtl" : "ltr";
  const date = new Intl.DateTimeFormat(c.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(r.date + "T12:00:00"));
  const L = c.labels;
  const rows = [[L[0], FORMULA[lang][r.formula]], [L[1], date], [L[2], SLOT[lang][r.slot]], [L[3], r.people], [L[4], `${r.total} DH`], [L[5], r.ref], [L[6], "Plage David"]];

  if (r.email) {
    try {
      await send({
        to: r.email,
        subject: c.subject(r),
        html: shell(`<p style="margin-top:0">${c.hello(r)}</p><p>${c.body}</p>${table(rows, dir)}<p>${c.meet}</p><p style="margin-bottom:0;text-align:center;color:#5d7f8c">${c.question}</p>${waButton("WhatsApp · Rachid")}`, dir, { kind: "ok", text: c.badge }),
        attachment,
      });
      out.client = "sent";
    } catch (e) { console.error("[robalos] client e-mail:", e.message); out.client = "error"; }
  }
  if (ADMIN()) {
    const fr = COPY.fr, frDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(r.date + "T12:00:00"));
    try {
      await send({
        to: ADMIN(),
        subject: `Réservation confirmée · ${r.name} · ${frDate} · ${r.ref}`,
        html: shell(`<p style="margin-top:0">Le billet est en pièce jointe${r.email ? " et a aussi été envoyé au client" : " (le client n'a pas laissé d'e-mail)"}.</p>${table([
          ["Client", r.name], ["Téléphone", r.phone], ["E-mail", r.email || "-"], [fr.labels[0], FORMULA.fr[r.formula]], [fr.labels[1], frDate],
          [fr.labels[2], SLOT.fr[r.slot]], [fr.labels[3], r.people], [fr.labels[4], `${r.total} DH`], [fr.labels[5], r.ref],
        ])}${r.notes ? `<p><b>Message du client :</b> ${esc(r.notes)}</p>` : ""}`, "ltr", { kind: "ok", text: "Réservation confirmée" }),
        attachment,
      });
      out.admin = "sent";
    } catch (e) { console.error("[robalos] admin e-mail:", e.message); out.admin = "error"; }
  }
  return out;
}

const RECEIVED = {
  fr: {
    subject: (r) => `Demande de sortie bien reçue · ${r.ref}`,
    body: "Merci ! Votre demande de sortie de pêche est bien enregistrée. Elle n'est pas encore confirmée : Rachid vous contacte très vite pour la valider. Vous recevrez alors votre carte d'embarquement par e-mail.",
    wait: "Pour aller plus vite, vous pouvez aussi lui écrire sur WhatsApp :",
    badge: "En attente de confirmation",
  },
  en: {
    subject: (r) => `We received your fishing trip request · ${r.ref}`,
    body: "Thank you! Your fishing trip request is saved. It is not confirmed yet: Rachid will contact you very soon to validate it. You will then receive your boarding pass by e-mail.",
    wait: "To speed things up, you can also message him on WhatsApp:",
    badge: "Waiting for confirmation",
  },
  ar: {
    subject: (r) => `توصلنا بطلب رحلة الصيد · ${r.ref}`,
    body: "شكراً! تم تسجيل طلب رحلة الصيد الخاصة بك. لم يتم تأكيده بعد: سيتصل بك رشيد قريباً لتأكيده، ثم تتوصل ببطاقة الصعود عبر البريد الإلكتروني.",
    wait: "للإسراع، يمكنك أيضاً مراسلته على واتساب:",
    badge: "في انتظار التأكيد",
  },
};

/** A new booking came in from the site: receipt to the client, alert to Rachid. Never throws. */
export async function sendBookingReceived(r, adminUrl = "") {
  const out = { client: "skipped", admin: "skipped" };
  if (!mailReady()) return { ...out, reason: "not_configured" };
  const lang = r.lang === "en" ? "en" : r.lang === "ar" || r.lang === "ary" ? "ar" : "fr";
  const c = COPY[lang], rc = RECEIVED[lang], dir = lang === "ar" ? "rtl" : "ltr";
  const fmt = (loc) => new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(r.date + "T12:00:00"));
  const L = c.labels;
  const jobs = [];
  if (r.email) jobs.push(send({
    to: r.email,
    subject: rc.subject(r),
    html: shell(`<p>${c.hello(r)}</p><p>${rc.body}</p>${table([[L[0], FORMULA[lang][r.formula]], [L[1], fmt(c.locale)], [L[2], SLOT[lang][r.slot]], [L[3], r.people], [L[4], `${r.total} DH`], [L[5], r.ref]], dir)}<p style="margin-bottom:0;text-align:center;color:#5d7f8c">${rc.wait}</p>${waButton("WhatsApp · Rachid")}`, dir, { kind: "wait", text: rc.badge }),
  }).then(() => { out.client = "sent"; }, (e) => { console.error("[robalos] receipt e-mail:", e.message); out.client = "error"; }));
  if (ADMIN()) {
    const wa = String(r.phone).replace(/\D/g, "").replace(/^00/, "").replace(/^0(\d{9})$/, "212$1");
    const fr = COPY.fr;
    jobs.push(send({
      to: ADMIN(),
      subject: `Nouvelle réservation · ${r.name} · ${fmt("fr-FR")} · ${r.people} pers.`,
      html: shell(`<p style="margin-top:0">Une demande de réservation vient d'arriver sur le site. Elle est <b>en attente</b> : confirmez-la dans l'espace capitaine pour envoyer le billet au client.</p>${table([
        ["Client", r.name], ["Téléphone", r.phone], ["E-mail", r.email || "-"], [fr.labels[0], FORMULA.fr[r.formula]], [fr.labels[1], fmt("fr-FR")],
        [fr.labels[2], SLOT.fr[r.slot]], [fr.labels[3], r.people], [fr.labels[4], `${r.total} DH`], [fr.labels[5], r.ref],
      ])}${r.notes ? `<p><b>Message du client :</b> ${esc(r.notes)}</p>` : ""}
      ${adminUrl ? `<div style="text-align:center;margin:20px 0 0"><a href="${esc(adminUrl)}" style="display:inline-block;background:#ff7a45;color:#1a0b04;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:99px;text-decoration:none">Ouvrir l'espace capitaine</a></div>` : ""}${waButton("Écrire au client sur WhatsApp", "https://wa.me/" + wa)}`, "ltr", { kind: "new", text: "Nouvelle réservation" }),
    }).then(() => { out.admin = "sent"; }, (e) => { console.error("[robalos] new-booking alert:", e.message); out.admin = "error"; }));
  }
  // never keep the client waiting on a slow mail server
  await Promise.race([Promise.all(jobs), new Promise((ok) => setTimeout(ok, 6000))]);
  return out;
}
