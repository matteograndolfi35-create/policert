// CertificateRepository: persistenza su SQLite (modulo node:sqlite, incluso in Node).
// Qui stanno i dati fuori dalla chain: dati del titolo, salt, documento, motivo di revoca.
import { DatabaseSync } from "node:sqlite";

export class CertificateRepository {
  constructor(percorso = ":memory:") {
    this.db = new DatabaseSync(percorso);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS certificati (
        hash TEXT PRIMARY KEY,
        emittente_id TEXT NOT NULL,
        stato TEXT NOT NULL,
        titolare TEXT,
        titolo TEXT,
        data TEXT,
        ente TEXT,
        salt TEXT,
        documento BLOB,
        creato_il TEXT NOT NULL,
        emesso_il TEXT,
        scadenza TEXT,
        tx TEXT,
        motivo_revoca TEXT
      )
    `);
  }

  /** Salva un certificato appena preparato (non ancora registrato sulla chain). */
  salva(r) {
    this.db
      .prepare(
        `INSERT INTO certificati
           (hash, emittente_id, stato, titolare, titolo, data, ente, salt, creato_il)
         VALUES (?, ?, 'preparato', ?, ?, ?, ?, ?, ?)`
      )
      .run(
        r.hash,
        r.emittenteId,
        r.dati.titolare,
        r.dati.titolo,
        r.dati.data,
        r.dati.ente,
        r.salt,
        r.creatoIl
      );
  }

  /** Segna il certificato come emesso e conserva il documento fino alla scadenza. */
  segnaEmesso(hash, documento, tx, emessoIl, scadenza) {
    this.db
      .prepare(
        `UPDATE certificati
            SET stato = 'emesso', documento = ?, tx = ?, emesso_il = ?, scadenza = ?
          WHERE hash = ?`
      )
      .run(documento, tx, emessoIl, scadenza, hash);
  }

  salvaMotivo(hash, motivo) {
    this.db.prepare(`UPDATE certificati SET motivo_revoca = ? WHERE hash = ?`).run(motivo, hash);
  }

  trovaPerHash(hash) {
    const riga = this.db.prepare(`SELECT * FROM certificati WHERE hash = ?`).get(hash);
    return riga ? this.#aRecord(riga) : null;
  }

  /** Certificati emessi da un emittente, dal piu recente. */
  trovaPerEmittente(emittenteId) {
    return this.db
      .prepare(
        `SELECT * FROM certificati
          WHERE emittente_id = ? AND stato = 'emesso'
          ORDER BY emesso_il DESC`
      )
      .all(emittenteId)
      .map((riga) => this.#aRecord(riga));
  }

  /** Hash dei certificati il cui periodo di conservazione e scaduto e che hanno ancora contenuto. */
  scaduti(adessoIso) {
    return this.db
      .prepare(
        `SELECT hash FROM certificati
          WHERE scadenza IS NOT NULL AND scadenza <= ? AND salt IS NOT NULL`
      )
      .all(adessoIso)
      .map((riga) => riga.hash);
  }

  /** Elimina salt, documento e dati del titolare. Restano hash, date e motivo di revoca. */
  cancellaContenuto(hash) {
    this.db
      .prepare(
        `UPDATE certificati
            SET salt = NULL, documento = NULL,
                titolare = NULL, titolo = NULL, data = NULL, ente = NULL
          WHERE hash = ?`
      )
      .run(hash);
  }

  chiudi() {
    this.db.close();
  }

  #aRecord(r) {
    return {
      hash: r.hash,
      emittenteId: r.emittente_id,
      stato: r.stato,
      dati:
        r.titolare == null
          ? null
          : { titolare: r.titolare, titolo: r.titolo, data: r.data, ente: r.ente },
      salt: r.salt ?? null,
      documento: r.documento ?? null,
      creatoIl: r.creato_il,
      emessoIl: r.emesso_il ?? null,
      scadenza: r.scadenza ?? null,
      tx: r.tx ?? null,
      motivoRevoca: r.motivo_revoca ?? null,
    };
  }
}
