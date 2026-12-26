// Avvio del backend: npm run start:backend
import { fileURLToPath } from "node:url";
import { creaApp } from "./app.js";
import { CertificateRepository } from "./certificateRepository.js";
import { utentiDiProva } from "./autenticazione.js";

const porta = Number(process.env.PORT ?? 3001);
const percorsoDb =
  process.env.DB_PATH ?? fileURLToPath(new URL("../dati.sqlite", import.meta.url));

const repo = new CertificateRepository(percorsoDb);
const { app, retention } = creaApp({
  repo,
  utenti: utentiDiProva(),
  giorniConservazione: Number(process.env.GIORNI_CONSERVAZIONE ?? 365),
});

retention.avvia();
app.listen(porta, () => {
  console.log(`Backend PoliCert in ascolto su http://localhost:${porta}`);
});
