// Assembla l'applicazione: servizi, autenticazione e rotte REST.
import express from "express";
import cors from "cors";
import { CertificateService } from "./certificateService.js";
import { PdfQrGenerator } from "./pdfQrGenerator.js";
import { RetentionService } from "./retentionService.js";
import { Autenticazione } from "./autenticazione.js";
import { creaRouterCertificati } from "./certificateController.js";
import { ErroreApp } from "./errori.js";

export function creaApp({
  repo,
  utenti,
  pdf = new PdfQrGenerator(),
  giorniConservazione = 365,
  adesso = () => new Date(),
}) {
  const service = new CertificateService({ repo, pdf, giorniConservazione, adesso });
  const retention = new RetentionService(repo);
  const autenticazione = new Autenticazione(utenti);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "50kb" }));

  app.post("/api/login", (req, res) => {
    const { username, password } = req.body ?? {};
    res.json(autenticazione.accedi(username, password));
  });

  app.use("/api/certificati", creaRouterCertificati(service, autenticazione));

  app.use((req, res) => {
    res.status(404).json({ errore: "Risorsa non trovata" });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ErroreApp) {
      return res.status(err.stato).json({ errore: err.message });
    }
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ errore: "Corpo della richiesta non valido (JSON)" });
    }
    // Nei log solo il messaggio dell'errore: mai salt ne dati personali (RNF-07).
    console.error("Errore interno:", err?.message);
    res.status(500).json({ errore: "Errore interno del server" });
  });

  return { app, service, retention, repo };
}
