import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { PAY_TYPES, ruleFor, ruleText } from "./config.js";
import { money, weekLabel, weekRange } from "./week.js";

// Les polices de base du PDF ne connaissent pas les espaces insécables
const m = (n) => money(n).replace(/[  ]/g, " ");

// Fabrique le PDF du sommaire (brut + net) sur le téléphone, sans serveur
export async function exportSummaryPdf({ name, offset, sum, perDriver }) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const rows = PAY_TYPES.filter((t) => sum.by[t.id].n > 0);

  doc.setFont("helvetica", "bold").setFontSize(18).text("Sommaire hebdomadaire", 40, 50);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(90);
  doc.text(`${name} · ${weekLabel(offset)} · ${sum.n} courses`, 40, 68);
  doc.text(`Créé le ${new Date().toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })}`, 40, 82);
  doc.setTextColor(0);

  const style = { headStyles: { fillColor: [15, 61, 76] }, styles: { fontSize: 10 }, columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } } };

  doc.setFont("helvetica", "bold").setFontSize(12).text("Total brut", 40, 110);
  autoTable(doc, {
    ...style, startY: 118,
    head: [["Type", "Courses", "Total"]],
    body: rows.map((t) => [t.full, sum.by[t.id].n, m(sum.by[t.id].brut)]),
    foot: [["Total brut", sum.n, m(sum.brut)]],
    footStyles: { fillColor: [235, 240, 243], textColor: 0, halign: "right" },
  });

  let y = doc.lastAutoTable.finalY + 28;
  doc.setFont("helvetica", "bold").setFontSize(12).text("Total net (après déductions)", 40, y);
  autoTable(doc, {
    ...style, startY: y + 8,
    head: [["Type", "Brut", "Déductions", "Net"]],
    body: rows.map((t) => {
      const r = sum.by[t.id];
      return [t.full, m(r.brut), r.ded ? "-" + m(r.ded) : "—", m(r.net)];
    }),
    foot: [["Total", m(sum.brut), "-" + m(sum.ded), m(sum.net)]],
    footStyles: { fillColor: [235, 240, 243], textColor: 0, halign: "right" },
  });

  if (perDriver?.length) {
    y = doc.lastAutoTable.finalY + 28;
    doc.setFont("helvetica", "bold").setFontSize(12).text("Par chauffeur", 40, y);
    autoTable(doc, {
      ...style, startY: y + 8,
      head: [["Chauffeur", "Brut", "Déductions", "Net"]],
      body: perDriver.map((d) => [d.name, m(d.sum.brut), "-" + m(d.sum.ded), m(d.sum.net)]),
    });
  }

  doc.setFontSize(8).setTextColor(120);
  const note = ruleText(ruleFor(weekRange(offset).start)).replace(/[  ]/g, " ") +
    (sum.fee > 0 ? ` Pourcentages : -${m(sum.pct)} · frais par course : -${m(sum.fee)}.` : "");
  doc.text(doc.splitTextToSize(note, doc.internal.pageSize.getWidth() - 80), 40, doc.internal.pageSize.getHeight() - 40);

  const file = `sommaire-${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${weekLabel(offset).slice(5, 15).replace(/\s/g, "")}.pdf`;
  const blob = doc.output("blob");
  // Sur téléphone : menu Partager (courriel, texto…). Sinon : téléchargement.
  const pdfFile = new File([blob], file, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [pdfFile] })) {
    try {
      await navigator.share({ files: [pdfFile], title: "Sommaire hebdomadaire" });
      return;
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
  }
  doc.save(file);
}
