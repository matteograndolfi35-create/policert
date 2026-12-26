// PdfQrGenerator: produce il documento PDF e il codice QR (dati canonici + salt).
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { creaPayloadQr } from "../../shared/hashService.mjs";

export class PdfQrGenerator {
  /** Immagine PNG del codice QR, con dentro dati canonici e salt. */
  async codificaQr(dati, salt) {
    return QRCode.toBuffer(creaPayloadQr(dati, salt), {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 320,
    });
  }

  /** Documento PDF (Buffer) con i dati del titolo e il codice QR. */
  async generaDocumento(dati, salt, hash) {
    const qr = await this.codificaQr(dati, salt);
    const doc = new PDFDocument({ size: "A4", margin: 56, info: { Title: "Certificato PoliCert" } });

    const pezzi = [];
    const fine = new Promise((ok, ko) => {
      doc.on("data", (p) => pezzi.push(p));
      doc.on("end", () => ok(Buffer.concat(pezzi)));
      doc.on("error", ko);
    });

    const larghezza = doc.page.width - 112;
    doc.fontSize(22).font("Helvetica-Bold").text("Certificato accademico", { align: "center" });
    doc
      .moveDown(0.3)
      .fontSize(11)
      .font("Helvetica")
      .fillColor("#555555")
      .text("PoliCert - prototipo", { align: "center" });

    doc.moveDown(2).fillColor("#000000").fontSize(13);
    const riga = (etichetta, valore) => {
      doc.font("Helvetica-Bold").text(`${etichetta}: `, { continued: true });
      doc.font("Helvetica").text(valore);
      doc.moveDown(0.5);
    };
    riga("Titolare", dati.titolare);
    riga("Titolo", dati.titolo);
    riga("Data", dati.data);
    riga("Ente", dati.ente);

    doc.moveDown(0.5).fontSize(9).font("Helvetica-Bold").text("Impronta (hash) del certificato:");
    doc.font("Courier").fontSize(8).text(hash);

    const y = doc.y + 24;
    doc.image(qr, (doc.page.width - 220) / 2, y, { width: 220 });
    doc.y = y + 236;
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#444444")
      .text(
        "Per verificare il certificato inquadra il codice QR con il verificatore PoliCert. " +
          "Conserva questo documento e il file del salt: senza di essi la verifica non e possibile.",
        56,
        doc.y,
        { width: larghezza, align: "center" }
      );

    doc.end();
    return fine;
  }
}
