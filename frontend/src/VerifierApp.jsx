// VerifierApp: la verifica avviene tutta nel browser. Legge il QR (da PDF, immagine,
// fotocamera o testo incollato), ricalcola l'hash con la libreria condivisa e interroga
// direttamente il contratto: nessuna chiamata al backend (RNF-11).
import { useEffect, useRef, useState } from "react";
import { calcolaHash, leggiPayloadQr } from "../../shared/hashService.mjs";
import { ChainClient, STATO, messaggioErrore } from "./chainClient.js";
import { leggiQrDaFile, avviaFotocamera } from "./lettoreQr.js";

const chain = new ChainClient();

function erroreFotocamera(e) {
  if (e?.name === "NotAllowedError") return "Accesso alla fotocamera negato: consentilo dal browser";
  if (e?.name === "NotFoundError") return "Nessuna fotocamera trovata";
  return messaggioErrore(e);
}

export default function VerifierApp() {
  const [testo, setTesto] = useState("");
  const [esito, setEsito] = useState(null);
  const [errore, setErrore] = useState("");
  const [occupato, setOccupato] = useState(false);
  const [camera, setCamera] = useState(false);
  const videoRef = useRef(null);

  async function eseguiVerifica(contenuto) {
    setErrore("");
    setEsito(null);
    setOccupato(true);
    const t0 = performance.now();
    try {
      const { dati, salt } = leggiPayloadQr(contenuto.trim());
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

  async function daFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrore("");
    setEsito(null);
    try {
      const letto = await leggiQrDaFile(file);
      setTesto(letto);
      await eseguiVerifica(letto);
    } catch (err) {
      setErrore(messaggioErrore(err));
    }
  }

  // Fotocamera: parte quando camera diventa true e si ferma quando torna false o si lascia la pagina
  useEffect(() => {
    if (!camera) return undefined;
    let ferma = null;
    let annullato = false;
    avviaFotocamera(videoRef.current, (letto) => {
      setCamera(false);
      setTesto(letto);
      eseguiVerifica(letto);
    })
      .then((f) => {
        if (annullato) f();
        else ferma = f;
      })
      .catch((e) => {
        setCamera(false);
        setErrore(erroreFotocamera(e));
      });
    return () => {
      annullato = true;
      if (ferma) ferma();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  return (
    <section className="scheda">
      <h2>Verifica di un certificato</h2>
      <p className="piccolo">
        Carica il PDF del certificato, una foto del codice QR, oppure inquadralo con la fotocamera.
        Non servono account né wallet.
      </p>

      <div className="azioni">
        <label className="secondario" style={{ cursor: "pointer", margin: 0, padding: "9px 16px" }}>
          Carica PDF o immagine
          <input
            type="file"
            accept="application/pdf,image/*"
            onChange={daFile}
            style={{ display: "none" }}
            disabled={occupato}
          />
        </label>
        <button className="primario" disabled={occupato} onClick={() => setCamera(!camera)}>
          {camera ? "Ferma la fotocamera" : "Usa la fotocamera"}
        </button>
      </div>

      {camera && (
        <video
          ref={videoRef}
          playsInline
          muted
          style={{ width: "100%", maxWidth: 420, marginTop: 12, borderRadius: 8, background: "#000" }}
        />
      )}

      <label style={{ marginTop: 14 }}>
        Oppure incolla il contenuto del codice QR
        <textarea value={testo} onChange={(e) => setTesto(e.target.value)} />
      </label>
      <div className="azioni">
        <button
          className="secondario"
          onClick={() => eseguiVerifica(testo)}
          disabled={occupato || testo.trim() === ""}
        >
          {occupato ? "Verifica in corso..." : "Verifica il testo"}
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
