// Errore previsto dal backend: ha un codice HTTP e un messaggio che indica la causa (RNF-14).
export class ErroreApp extends Error {
  constructor(stato, messaggio) {
    super(messaggio);
    this.stato = stato;
  }
}
