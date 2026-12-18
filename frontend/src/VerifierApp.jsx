// VerifierApp: la verifica avviene tutta nel browser. Ricalcola l'hash con la libreria
// condivisa e interroga direttamente il contratto: nessuna chiamata al backend (RNF-11).
import { useState } from "react";
import { calcolaHash, leggiPayloadQr } from "../../shared/hashService.mjs";
import { ChainClient, STATO, messaggioErrore } from "./chainClient.js";

const chain = new ChainClient();

export default function VerifierApp() {
  const [testo, setTesto] = useState("");
  const [esito, setEsito] = useState(null);
  const [errore, setErrore] = useState("");
  const [occupato, setOccupato] = useState(false);

  async function verifica() {
    setErrore("");
    setEsito(null);
    setOccupato(true);
    const t0 = performance.now();
    try {
      const { dati, salt } = leggiPayloadQr(testo.trim());
      const hash = calcolaHash(dati, salt);
      const c = await chain.leggiCertificato(hash);
      if (!c.trovato) {
        setEsito({ tipo: "non trovato", hash, ms: Math.round(performance.now() - t0) });
        return;
      }
      const accreditato = await chain.eAccreditato(c.emittente);
      setEsito({
        tipo: STATO[c.stato],
        hash,
        emittente: c.emittente,
        emessoIl: new Date(c.emessoIl * 1000),
        accreditato,
        ms: Math.round(performance.now() - t0),
      });
    } catch (e) {
      setErrore(messaggioErrore(e));
    } finally {
      setOccupato(false);
    }
  }

  return (
    <section className="scheda">
      <h2>Verifica di un certificato</h2>
      <p className="piccolo">
        Incolla il contenuto del codice QR del certificato. Non servono account né wallet.
      </p>
      <label>
        Contenuto del codice QR
        <textarea value={testo} onChange={(e) => setTesto(e.target.value)} />
      </label>
      <div className="azioni">
        <button className="primario" onClick={verifica} disabled={occupato || testo.trim() === ""}>
          {occupato ? "Verifica in corso..." : "Verifica"}
        </button>
      </div>

      {errore && <div className="errore">{errore}</div>}

      {esito && (
        <div className={`esito ${esito.tipo.replace(" ", "")}`}>
          <h3>{esito.tipo}</h3>
          {esito.tipo === "non trovato" ? (
            <p>
              Nessun certificato registrato corrisponde a questi dati: il documento potrebbe essere
              stato alterato o non essere stato emesso con PoliCert.
            </p>
          ) : (
            <>
              <p>
                Emittente: <code>{esito.emittente}</code>
                <br />
                Data di emissione: {esito.emessoIl.toLocaleString("it-IT")}
              </p>
              {!esito.accreditato && (
                <div className="avviso">
                  Attenzione: questo emittente non è più accreditato nel registro.
                </div>
              )}
            </>
          )}
          <div className="piccolo">
            Hash ricalcolato: {esito.hash}
            <br />
            Verifica completata in {esito.ms} ms
          </div>
        </div>
      )}
    </section>
  );
}
