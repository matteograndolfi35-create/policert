// CertificateController: operazioni REST riservate all'emittente autenticato.
import { Router } from "express";
import { isHexString } from "ethers";
import { ErroreApp } from "./errori.js";

const asincrono = (f) => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next);

function hashDa(req) {
  const h = req.params.hash;
  if (!isHexString(h, 32)) {
    throw new ErroreApp(400, "Hash non valido: servono 32 byte in esadecimale (0x...)");
  }
  return h.toLowerCase();
}

export function creaRouterCertificati(service, autenticazione) {
  const router = Router();
  router.use(autenticazione.middleware());

  // Elenco dei certificati emessi dall'emittente
  router.get("/", (req, res) => {
    res.json(service.elenca(req.emittenteId));
  });

  // Crea un certificato: genera salt e hash e restituisce l'hash da firmare con il wallet
  router.post("/", (req, res) => {
    const hash = service.prepara(req.emittenteId, req.body);
    res.status(201).json({ hash });
  });

  // Conferma l'emissione dopo che la transazione e stata registrata sulla chain
  router.post(
    "/:hash/conferma",
    asincrono(async (req, res) => {
      const esito = await service.conferma(
        req.emittenteId,
        hashDa(req),
        req.body?.tx,
        req.body?.giorniConservazione
      );
      res.json(esito);
    })
  );

  // Motivo della revoca: resta solo nel sistema dell'emittente
  router.post("/:hash/motivo-revoca", (req, res) => {
    service.registraMotivo(req.emittenteId, hashDa(req), req.body?.motivo);
    res.json({ ok: true });
  });

  // Download del documento PDF con il codice QR
  router.get("/:hash/pdf", (req, res) => {
    const hash = hashDa(req);
    const { documento } = service.scarica(req.emittenteId, hash);
    res.set("Content-Type", "application/pdf");
    res.set("Content-Disposition", `attachment; filename="certificato-${hash.slice(2, 10)}.pdf"`);
    res.send(documento);
  });

  // Download del file che contiene il salt
  router.get("/:hash/salt", (req, res) => {
    const hash = hashDa(req);
    const { salt } = service.scarica(req.emittenteId, hash);
    res.set("Content-Type", "text/plain; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="salt-${hash.slice(2, 10)}.txt"`);
    res.send(salt + "\n");
  });

  return router;
}
