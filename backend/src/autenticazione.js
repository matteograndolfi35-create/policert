// Autenticazione simulata (assunzione del progetto): credenziali di prova, sessioni in memoria.
// Serve a proteggere emissione, elenco, motivo di revoca e download (RNF-03).
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { ErroreApp } from "./errori.js";

/** Utenti di prova. Si possono sostituire con la variabile d'ambiente UTENTI_PROVA (JSON). */
export function utentiDiProva() {
  if (process.env.UTENTI_PROVA) return JSON.parse(process.env.UTENTI_PROVA);
  return { ateneo1: "prova1", ateneo2: "prova2" };
}

const impronta = (testo) => createHash("sha256").update(testo).digest();

export class Autenticazione {
  constructor(utenti) {
    this.utenti = utenti;
    this.sessioni = new Map();
  }

  accedi(username, password) {
    const atteso =
      typeof username === "string" && Object.hasOwn(this.utenti, username)
        ? this.utenti[username]
        : undefined;
    if (
      typeof password !== "string" ||
      atteso === undefined ||
      !timingSafeEqual(impronta(password), impronta(atteso))
    ) {
      throw new ErroreApp(401, "Credenziali non valide");
    }
    const token = randomBytes(24).toString("hex");
    this.sessioni.set(token, username);
    return { token, emittenteId: username };
  }

  /** Middleware Express: rifiuta le richieste senza token valido. */
  middleware() {
    return (req, res, next) => {
      const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
      const utente = m ? this.sessioni.get(m[1]) : undefined;
      if (!utente) {
        return res.status(401).json({ errore: "Autenticazione richiesta" });
      }
      req.emittenteId = utente;
      next();
    };
  }
}
