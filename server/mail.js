// E-mails through Resend (https://resend.com): the boarding pass PDF goes to the client and to Rachid
// when a reservation is confirmed. Settings in .env: RESEND_API_KEY, MAIL_FROM, ADMIN_EMAIL.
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
    locale: "fr-FR",
  },
  en: {
    subject: (r) => `Your fishing trip is confirmed · ${r.ref}`,
    hello: (r) => `Hello ${esc(r.name)},`,
    body: "Good news: Rachid has confirmed your fishing trip. Your boarding pass is attached to this e-mail (PDF). Please show it on the day of the trip.",
    labels: ["Package", "Date", "Slot", "Anglers", "Total", "Reference", "Departure"],
    meet: "Meeting point: Plage David. Payment is made directly with Rachid.",
    question: "A question? Message Rachid on WhatsApp:",
    locale: "en-GB",
  },
  ar: {
    subject: (r) => `تم تأكيد رحلة الصيد · ${r.ref}`,
    hello: (r) => `مرحباً ${esc(r.name)}،`,
    body: "خبر سار: أكّد رشيد رحلة الصيد الخاصة بك. تجد بطاقة الصعود مرفقة بهذا البريد (PDF). المرجو تقديمها يوم الرحلة.",
    labels: ["العرض", "التاريخ", "الفترة", "الصيادون", "المجموع", "المرجع", "الانطلاق"],
    meet: "نقطة اللقاء: شاطئ دافيد. يتم الدفع مباشرة مع رشيد.",
    question: "سؤال؟ راسل رشيد على واتساب:",
    locale: "ar-MA-u-nu-latn",
  },
};

function shell(inner, dir = "ltr") {
  return `<!doctype html><html dir="${dir}"><body style="margin:0;background:#031726;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#0b2230">
  <div style="max-width:560px;margin:0 auto;background:#f1fbfd;border-radius:18px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#0a5a7a,#031726);padding:22px 26px;color:#e8f6fa">
      <div style="font-size:12px;letter-spacing:3px;color:#ff7a45">RACHID ROBALOS</div>
      <div style="font-size:22px;font-weight:bold;margin-top:4px">Chasse sous-marine &amp; pêche en Zodiac</div>
    </div>
    <div style="padding:24px 26px;font-size:15px;line-height:1.55">${inner}</div>
  </div></body></html>`;
}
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
      attachments: [attachment],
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
        html: shell(`<p>${c.hello(r)}</p><p>${c.body}</p>${table(rows, dir)}<p>${c.meet}</p><p>${c.question} <a href="https://wa.me/212606444748" style="color:#0a5a7a;font-weight:bold">+212 6 06 44 47 48</a></p>`, dir),
        attachment,
      });
      out.client = "sent";
    } catch (e) { console.error("[robalos] client e-mail:", e.message); out.client = "error"; }
  }
  if (process.env.ADMIN_EMAIL) {
    const fr = COPY.fr, frDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(r.date + "T12:00:00"));
    try {
      await send({
        to: process.env.ADMIN_EMAIL,
        subject: `Réservation confirmée · ${r.name} · ${frDate} · ${r.ref}`,
        html: shell(`<p>Réservation confirmée. Le billet est en pièce jointe${r.email ? " et a aussi été envoyé au client" : " (le client n'a pas laissé d'e-mail)"}.</p>${table([
          ["Client", r.name], ["Téléphone", r.phone], ["E-mail", r.email || "-"], [fr.labels[0], FORMULA.fr[r.formula]], [fr.labels[1], frDate],
          [fr.labels[2], SLOT.fr[r.slot]], [fr.labels[3], r.people], [fr.labels[4], `${r.total} DH`], [fr.labels[5], r.ref],
        ])}${r.notes ? `<p><b>Message du client :</b> ${esc(r.notes)}</p>` : ""}`),
        attachment,
      });
      out.admin = "sent";
    } catch (e) { console.error("[robalos] admin e-mail:", e.message); out.admin = "error"; }
  }
  return out;
}
