// RetentionService: elimina documento, salt e dati del titolare allo scadere del periodo
// di conservazione. Lo stato sulla blockchain non viene toccato (RF-15).
export class RetentionService {
  constructor(repo) {
    this.repo = repo;
  }

  /** Ritorna quanti certificati sono stati ripuliti. */
  eliminaScaduti(adesso = new Date()) {
    const hash = this.repo.scaduti(adesso.toISOString());
    for (const h of hash) this.repo.cancellaContenuto(h);
    return hash.length;
  }

  /** Esegue subito la pulizia e poi la ripete a intervalli regolari (default: ogni ora). */
  avvia(intervalloMs = 60 * 60 * 1000, adesso = () => new Date()) {
    this.eliminaScaduti(adesso());
    const timer = setInterval(() => this.eliminaScaduti(adesso()), intervalloMs);
    timer.unref();
    return timer;
  }
}
