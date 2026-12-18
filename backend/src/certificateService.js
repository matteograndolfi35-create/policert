// CertificateService: logica di emissione e conservazione.
// Il backend non detiene chiavi e non scrive sulla chain (RNF-04): prepara salt e hash,
// l'emittente firma dal proprio wallet e poi conferma qui l'avvenuta emissione.
import { generaSalt, calcolaHash, formaCanonica } from "../../shared/hashService.mjs";
import { ErroreApp } from "./errori.js";

const MAX_GIORNI = 3650;
const GIORNO_MS = 24 * 60 * 60 * 1000;

export class CertificateService {
  constructor({ repo, pdf, giorniConservazione = 365, adesso = () => new Date() }) {
    this.repo = repo;
    this.pdf = pdf;
    this.giorniConservazione = giorniConservazione;
    this.adesso = adesso;
  }

  /** Genera salt e hash dei dati del titolo (RF-05..07). Ritorna l'hash. */
  prepara(emittenteId, dati) {
    let canonica;
    try {
      canonica = JSON.parse(formaCanonica(dati));
    } catch (e) {
      throw new ErroreApp(400, e.message);
    }
    const puliti = {
      titolare: canonica.t,
      titolo: canonica.ti,
      data: canonica.d,
      ente: canonica.e,
    };
    const salt = generaSalt();
    const hash = calcolaHash(puliti, salt);
    this.repo.salva({
      hash,
      emittenteId,
      dati: puliti,
      salt,
      creatoIl: this.adesso().toISOString(),
    });
    return hash;
  }

  /** Conferma l'emissione gia registrata sulla chain: genera il PDF e fissa la scadenza (RF-11, RF-14). */
  async conferma(emittenteId, hash, tx, giorniConservazione) {
    const record = this.#proprio(emittenteId, hash);
    if (record.stato === "emesso") {
      throw new ErroreApp(409, "Emissione gia confermata per questo certificato");
    }
    if (typeof tx !== "string" || tx.trim() === "") {
      throw new ErroreApp(400, "Hash della transazione mancante");
    }
    const giorni = this.#giorni(giorniConservazione);
    const documento = await this.pdf.generaDocumento(record.dati, record.salt, hash);
    const ora = this.adesso();
    const scadenza = new Date(ora.getTime() + giorni * GIORNO_MS);
    this.repo.segnaEmesso(hash, documento, tx.trim(), ora.toISOString(), scadenza.toISOString());
    return { hash, scadenza: scadenza.toISOString() };
  }

  /** Il motivo della revoca resta solo qui, mai sulla chain (RF-22, RF-23). */
  registraMotivo(emittenteId, hash, motivo) {
    const record = this.#proprio(emittenteId, hash);
    if (record.stato !== "emesso") {
      throw new ErroreApp(409, "Certificato non ancora emesso");
    }
    if (typeof motivo !== "string" || motivo.trim() === "" || motivo.length > 1000) {
      throw new ErroreApp(400, "Motivo non valido: serve un testo di al massimo 1000 caratteri");
    }
    this.repo.salvaMotivo(hash, motivo.trim());
  }

  /** Documento e salt, finche l'emittente li conserva (RF-13, RF-14, RF-15). */
  scarica(emittenteId, hash) {
    const record = this.#proprio(emittenteId, hash);
    if (record.stato !== "emesso") {
      throw new ErroreApp(409, "Emissione non ancora confermata");
    }
    if (record.scadenza && new Date(record.scadenza) <= this.adesso()) {
      this.repo.cancellaContenuto(hash);
      throw this.#scaduto();
    }
    if (record.salt === null || record.documento === null) {
      throw this.#scaduto();
    }
    return { documento: Buffer.from(record.documento), salt: record.salt };
  }

  /** Elenco dei certificati emessi dall'emittente (RF-16). Lo stato sulla chain lo legge il frontend. */
  elenca(emittenteId) {
    return this.repo.trovaPerEmittente(emittenteId).map((r) => ({
      hash: r.hash,
      titolare: r.dati ? r.dati.titolare : null,
      titolo: r.dati ? r.dati.titolo : null,
      emessoIl: r.emessoIl,
      scadenza: r.scadenza,
      conservato: r.salt !== null,
      motivoRevoca: r.motivoRevoca,
    }));
  }

  #proprio(emittenteId, hash) {
    const record = this.repo.trovaPerHash(hash);
    if (!record || record.emittenteId !== emittenteId) {
      throw new ErroreApp(404, "Certificato non trovato");
    }
    return record;
  }

  #giorni(richiesti) {
    if (richiesti === undefined || richiesti === null) return this.giorniConservazione;
    if (!Number.isInteger(richiesti) || richiesti < 1 || richiesti > MAX_GIORNI) {
      throw new ErroreApp(
        400,
        `Periodo di conservazione non valido: indica un numero intero di giorni tra 1 e ${MAX_GIORNI}`
      );
    }
    return richiesti;
  }

  #scaduto() {
    return new ErroreApp(
      410,
      "Documento e salt non sono piu conservati: il periodo di conservazione e scaduto"
    );
  }
}
