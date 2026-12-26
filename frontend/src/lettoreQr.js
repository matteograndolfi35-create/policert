// Lettura del codice QR da un file (PDF o immagine) o dalla fotocamera.
// Tutto avviene nel browser: il file non viene inviato a nessun server.
import jsQR from "jsqr";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const LATO_MASSIMO = 1600;
const PAGINE_MASSIME = 5;

function cercaQr(imageData) {
  const r = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "attemptBoth",
  });
  return r ? r.data : null;
}

async function daImmagine(file) {
  const bitmap = await createImageBitmap(file);
  const scala = Math.min(1, LATO_MASSIMO / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scala);
  canvas.height = Math.round(bitmap.height * scala);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  return cercaQr(ctx.getImageData(0, 0, canvas.width, canvas.height));
}

async function daPdf(file) {
  const dati = new Uint8Array(await file.arrayBuffer());
  const caricamento = pdfjs.getDocument({ data: dati });
  const pdf = await caricamento.promise;
  try {
    for (let n = 1; n <= Math.min(pdf.numPages, PAGINE_MASSIME); n++) {
      const pagina = await pdf.getPage(n);
      const vista = pagina.getViewport({ scale: 2.5 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vista.width);
      canvas.height = Math.ceil(vista.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      await pagina.render({ canvasContext: ctx, viewport: vista }).promise;
      const testo = cercaQr(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (testo) return testo;
    }
  } finally {
    // La pulizia non deve mai nascondere il risultato della lettura.
    try {
      await caricamento.destroy();
    } catch {
      /* ignorato */
    }
  }
  return null;
}

/** Legge il testo del codice QR contenuto in un PDF o in un'immagine (RF-24, RF-25). */
export async function leggiQrDaFile(file) {
  const ePdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  let testo;
  try {
    testo = await (ePdf ? daPdf(file) : daImmagine(file));
  } catch (e) {
    console.error("Errore nella lettura del file:", e);
    throw new Error(
      `Impossibile leggere il file (${e?.name ?? "Errore"}: ${e?.message ?? e}). ` +
        "Usa un PDF di PoliCert o un'immagine del codice QR"
    );
  }
  if (!testo) throw new Error("Nessun codice QR trovato nel file");
  return testo;
}

/**
 * Avvia la fotocamera e cerca un codice QR. Quando lo trova ferma tutto e chiama alTrovato(testo).
 * Ritorna la funzione per fermare la fotocamera.
 */
export async function avviaFotocamera(video, alTrovato) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "environment" },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let attivo = true;

  function ferma() {
    attivo = false;
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }

  function ciclo() {
    if (!attivo) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      const testo = cercaQr(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (testo) {
        ferma();
        alTrovato(testo);
        return;
      }
    }
    setTimeout(ciclo, 250);
  }
  ciclo();
  return ferma;
}
