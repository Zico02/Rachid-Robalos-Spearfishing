// The boarding pass ("carte d'embarquement") as a PDF, drawn like the one on the site.
import PDFDocument from "pdfkit";

const PRICES = { bait: 500, lure: 600 };
const T = {
  fr: {
    title: "CARTE D'EMBARQUEMENT", from: "DÉPART", to: "CAP", formula: "FORMULE", people: "PÊCHEURS", date: "DATE", slot: "CRÉNEAU",
    client: "CLIENT", phone: "TÉLÉPHONE", captain: "CAPITAINE", ref: "RÉFÉRENCE", total: "TOTAL", confirmed: "CONFIRMÉE",
    formulas: { bait: "Pêche aux appâts", lure: "Pêche aux leurres" }, slots: { morning: "Matin", afternoon: "Après-midi", flex: "Flexible" },
    note: "Le paiement se fait directement avec Rachid. Présentez ce billet le jour de la sortie.", locale: "fr-FR",
  },
  en: {
    title: "BOARDING PASS", from: "FROM", to: "HEADING", formula: "PACKAGE", people: "ANGLERS", date: "DATE", slot: "SLOT",
    client: "CLIENT", phone: "PHONE", captain: "CAPTAIN", ref: "REFERENCE", total: "TOTAL", confirmed: "CONFIRMED",
    formulas: { bait: "Bait fishing", lure: "Lure fishing" }, slots: { morning: "Morning", afternoon: "Afternoon", flex: "Flexible" },
    note: "Payment is made directly with Rachid. Show this ticket on the day of the trip.", locale: "en-GB",
  },
};

const C = { abyss: "#031726", sea: "#0a5a7a", paper: "#f1fbfd", ink: "#0b2230", muted: "#6c8c98", line: "#c6dde3", orange: "#ff7a45", cyan: "#3fe0d0", green: "#1f9e6e" };

/** @returns {Promise<Buffer>} */
export function ticketPdf(r) {
  const t = r.lang === "en" ? T.en : T.fr; // Arabic needs an Arabic font: the PDF uses French for ar / ary
  const W = 420, H = 590;
  const doc = new PDFDocument({ size: [W, H], margin: 0, info: { Title: `${t.title} ${r.ref}`, Author: "Rachid Robalos" } });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((ok) => doc.on("end", () => ok(Buffer.concat(chunks))));

  // ocean background
  const bg = doc.linearGradient(0, 0, 0, H);
  bg.stop(0, C.sea).stop(0.55, "#04263b").stop(1, C.abyss);
  doc.rect(0, 0, W, H).fill(bg);

  // the ticket
  const x = 30, y = 34, w = W - 60, h = H - 78, pad = 26;
  doc.roundedRect(x, y, w, h, 22).fill(C.paper);

  // header
  doc.font("Courier-Bold").fontSize(9).fillColor("#4f6f7c").text(t.title, x + pad, y + 28, { characterSpacing: 1.6 });
  const lx = x + w - pad - 13, ly = y + 32;
  doc.circle(lx, ly, 13).lineWidth(1.6).stroke(C.sea);
  doc.moveTo(lx - 10, ly + 1).lineTo(lx + 5, ly - 0.6).lineTo(lx + 10, ly).lineTo(lx + 5, ly + 0.8).closePath().fill(C.sea);
  doc.circle(lx - 5, ly + 0.5, 1.3).fill(C.orange);
  doc.moveTo(x + pad, y + 56).lineTo(x + w - pad, y + 56).dash(3, { space: 3 }).lineWidth(1).stroke(C.line).undash();

  // route
  let cy = y + 74;
  doc.font("Courier").fontSize(7.5).fillColor(C.muted).text(t.from, x + pad, cy, { characterSpacing: 1.2 });
  doc.text(t.to, x + pad, cy, { width: w - pad * 2, align: "right", characterSpacing: 1.2 });
  doc.font("Helvetica-Bold").fontSize(19).fillColor(C.ink).text("PLAGE DAVID", x + pad, cy + 12);
  doc.text("SPOT", x + pad, cy + 12, { width: w - pad * 2, align: "right" });
  // little boat + waves between the two places
  const bx = x + 236, by = cy + 24;
  doc.moveTo(bx - 34, by).lineTo(bx + 14, by).bezierCurveTo(bx + 22, by, bx + 24, by - 4, bx + 24, by - 7).lineTo(bx - 22, by - 7).lineWidth(2).stroke(C.orange);
  doc.moveTo(bx - 36, by + 7).bezierCurveTo(bx - 26, by + 11, bx - 16, by + 3, bx - 6, by + 7).bezierCurveTo(bx + 4, by + 11, bx + 14, by + 3, bx + 26, by + 7)
    .dash(4, { space: 3 }).lineWidth(1.6).stroke(C.sea).undash();

  // details grid
  const date = new Intl.DateTimeFormat(t.locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(r.date + "T12:00:00"));
  const rows = [
    [t.formula, t.formulas[r.formula] || r.formula, t.people, String(r.people)],
    [t.date, date, t.slot, t.slots[r.slot] || r.slot],
    [t.client, r.name, t.phone, r.phone],
    [t.captain, "Rachid Robalos", t.ref, r.ref],
  ];
  cy += 60;
  const colW = (w - pad * 2) / 2;
  rows.forEach(([l1, v1, l2, v2]) => {
    [[l1, v1, 0], [l2, v2, 1]].forEach(([l, v, c]) => {
      const cx = x + pad + c * (colW + 6);
      doc.font("Courier").fontSize(7.5).fillColor(C.muted).text(l, cx, cy, { characterSpacing: 1.2 });
      doc.font("Helvetica-Bold").fontSize(12).fillColor(C.ink).text(v, cx, cy + 12, { width: colW - 8, ellipsis: true, lineBreak: false });
    });
    cy += 44;
  });

  // "CONFIRMÉE" stamp

  // tear line with the two notches
  const ty = cy + 6;
  doc.moveTo(x + 4, ty).lineTo(x + w - 4, ty).dash(4, { space: 4 }).lineWidth(1.4).stroke(C.line).undash();
  doc.circle(x, ty, 13).fill("#052a40");
  doc.circle(x + w, ty, 13).fill("#052a40");

  // total
  const unit = PRICES[r.formula] || r.total / r.people;
  let ky = ty + 22;
  doc.font("Courier").fontSize(7.5).fillColor(C.muted).text(t.total, x + pad, ky, { characterSpacing: 1.2 });
  doc.font("Courier").fontSize(10).fillColor("#4f6f7c").text(`${unit} DH × ${r.people}`, x + pad, ky + 14);
  doc.font("Courier-Bold").fontSize(34).fillColor(C.ink);
  const amount = String(r.total);
  const aw = doc.widthOfString(amount);
  doc.text(amount, x + w - pad - 26 - aw, ky - 4, { lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(11).fillColor(C.orange).text("DH", x + w - pad - 20, ky + 16, { lineBreak: false });
  // green "CONFIRMÉE" stamp between the price details and the amount
  const sx = x + 118, sy = ky - 2;
  doc.save().rotate(-7, { origin: [sx + 50, sy + 15] });
  doc.roundedRect(sx, sy, 100, 30, 6).lineWidth(2.2).stroke(C.green);
  doc.font("Helvetica-Bold").fontSize(12.5).fillColor(C.green).text(t.confirmed, sx, sy + 9.5, { width: 100, align: "center", characterSpacing: 1.4 });
  doc.restore();

  // barcode, made from the reference so every ticket is different
  ky += 52;
  let seed = [...r.ref].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
  let bxp = x + pad;
  doc.fillColor(C.ink);
  while (bxp < x + w - pad - 3) {
    const bw = 1 + Math.floor(rand() * 3);
    if (rand() > 0.35) doc.rect(bxp, ky, bw, 42).fill();
    bxp += bw + 1 + Math.floor(rand() * 2);
  }
  doc.font("Courier").fontSize(8).fillColor(C.muted).text(r.ref, x + pad, ky + 46, { width: w - pad * 2, align: "center", characterSpacing: 3 });

  // note + footer
  doc.font("Helvetica").fontSize(8.5).fillColor("#4f6f7c").text(t.note, x + pad, ky + 66, { width: w - pad * 2 });
  doc.font("Helvetica").fontSize(8).fillColor("#9cc3cf").text("Rachid Robalos · Chasse sous-marine & sorties de pêche en Zodiac · WhatsApp +212 6 06 44 47 48", 20, H - 30, { width: W - 40, align: "center" });

  doc.end();
  return done;
}
