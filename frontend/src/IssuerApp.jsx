// IssuerApp: l'emittente accede al backend, firma le transazioni con il proprio account
// (WalletAdapter), emette, revoca e consulta l'elenco dei certificati emessi.
import { useCallback, useEffect, useMemo, useState } from "react";
import { creaPayloadQr } from "../../shared/hashService.mjs";
import * as api from "./api.js";
import { ChainClient, WalletAdapter, STATO, messaggioErrore } from "./chainClient.js";
import config from "./config.json";

const chain = new ChainClient();
const VUOTO = { titolare: "", titolo: "", data: "", ente: "", giorni: "365" };

function Accesso({ onAccesso }) {
  const [utente, setUtente] = useState("ateneo1");
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState("");

  async function invia(e) {
    e.preventDefault();
    setErrore("");
    try {
      onAccesso(await api.login(utente, password));
    } catch (err) {
      setErrore(messaggioErrore(err));
    }
  }

  return (
    <form className="scheda" onSubmit={invia}>
      <h2>Accesso emittente</h2>
      <p className="piccolo">Autenticazione simulata. Credenziali di prova: ateneo1 / prova1.</p>
      <label>
        Utente
        <input value={utente} onChange={(e) => setUtente(e.target.value)} />
      </label>
      <label>
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <button className="primario" type="submit">
        Accedi
      </button>
      {errore && <div className="errore">{errore}</div>}
    </form>
  );
}

function Pannello({ sessione, onEsci }) {
  const [form, setForm] = useState(VUOTO);
  const [stato, setStato] = useState("");
  const [risultato, setRisultato] = useState(null);
  const [elenco, setElenco] = useState([]);
  const [motivi, setMotivi] = useState({});
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState("");

  const wallet = useMemo(() => {
    try {
      return new WalletAdapter(config.emittenti?.[sessione.emittenteId]);
    } catch {
      return null;
    }
  }, [sessione.emittenteId]);

  const ricarica = useCallback(async () => {
    const voci = await api.elenco(sessione.token);
    const conStato = await Promise.all(
      voci.map(async (v) => ({ ...v, onchain: await chain.leggiCertificato(v.hash) }))
    );
    setElenco(conStato);
  }, [sessione.token]);

  useEffect(() => {
    ricarica().catch((e) => setErrore(messaggioErrore(e)));
  }, [ricarica]);

  const campo = (nome) => (e) => setForm({ ...form, [nome]: e.target.value });

  async function emetti(e) {
    e.preventDefault();
    setErrore("");
    setRisultato(null);
    setOccupato(true);
    const t0 = performance.now();
    try {
      const dati = { titolare: form.titolare, titolo: form.titolo, data: form.data, ente: form.ente };
      setStato("1/3 Preparazione di salt e hash sul backend...");
      const { hash } = await api.creaCertificato(sessione.token, dati);

      setStato("2/3 Firma e registrazione sulla blockchain...");
      const ricevuta = await wallet.firmaEInvia("issue", hash);

      setStato("3/3 Generazione del documento con il codice QR...");
      const conferma = await api.confermaEmissione(
        sessione.token,
        hash,
        ricevuta.hash,
        Number(form.giorni)
      );
      const salt = (await api.testoSalt(sessione.token, hash)).trim();

      setRisultato({
        hash,
        payload: creaPayloadQr(dati, salt),
        scadenza: conferma.scadenza,
        gas: ricevuta.gasUsed.toString(),
        ms: Math.round(performance.now() - t0),
      });
      setForm(VUOTO);
      await ricarica();
    } catch (err) {
      setErrore(messaggioErrore(err));
    } finally {
      setOccupato(false);
      setStato("");
    }
  }

  async function revoca(v) {
    setErrore("");
    setOccupato(true);
    try {
      await wallet.firmaEInvia("revoke", v.hash);
      const motivo = (motivi[v.hash] ?? "").trim();
      if (motivo) await api.salvaMotivo(sessione.token, v.hash, motivo);
      await ricarica();
    } catch (err) {
      setErrore(messaggioErrore(err));
    } finally {
      setOccupato(false);
    }
  }

  async function scarica(hash, tipo) {
    setErrore("");
    try {
      await api.scaricaFile(sessione.token, hash, tipo);
    } catch (err) {
      setErrore(messaggioErrore(err));
    }
  }

  return (
    <>
      <section className="scheda">
        <div className="azioni" style={{ justifyContent: "space-between" }}>
          <strong>Emittente: {sessione.emittenteId}</strong>
          <button className="secondario" onClick={onEsci}>
            Esci
          </button>
        </div>
        {!wallet && <div className="errore">Nessun account per questo utente: avvia avvia.bat</div>}
      </section>

      <form className="scheda" onSubmit={emetti}>
        <h2>Emetti un certificato</h2>
        <div className="griglia">
          <label>
            Titolare
            <input required value={form.titolare} onChange={campo("titolare")} />
          </label>
          <label>
            Titolo
            <input required value={form.titolo} onChange={campo("titolo")} />
          </label>
          <label>
            Data
            <input required type="date" value={form.data} onChange={campo("data")} />
          </label>
          <label>
            Ente
            <input required value={form.ente} onChange={campo("ente")} />
          </label>
          <label>
            Conservazione di documento e salt (giorni)
            <input required type="number" min="1" max="3650" value={form.giorni} onChange={campo("giorni")} />
          </label>
        </div>
        <button className="primario" type="submit" disabled={occupato || !wallet}>
          Emetti
        </button>
        {stato && <p className="piccolo">{stato}</p>}
        {errore && <div className="errore">{errore}</div>}
        {risultato && (
          <div className="ok">
            <strong>Certificato emesso.</strong> Hash: <span className="piccolo">{risultato.hash}</span>
            <br />
            Gas usato: {risultato.gas} · tempo totale: {risultato.ms} ms · conservazione fino al{" "}
            {new Date(risultato.scadenza).toLocaleDateString("it-IT")}
            <div className="azioni" style={{ marginTop: 8 }}>
              <button className="secondario" onClick={() => scarica(risultato.hash, "pdf")}>
                Scarica PDF
              </button>
              <button className="secondario" onClick={() => scarica(risultato.hash, "salt")}>
                Scarica file del salt
              </button>
              <button
                className="secondario"
                onClick={() => navigator.clipboard.writeText(risultato.payload)}
              >
                Copia contenuto del QR
              </button>
            </div>
            <p className="piccolo">
              Il contenuto del QR serve alla pagina Verificatore (la lettura da fotocamera non è
              ancora realizzata).
            </p>
            <textarea readOnly value={risultato.payload} style={{ minHeight: 70 }} />
          </div>
        )}
      </form>

      <section className="scheda">
        <h2>Certificati emessi</h2>
        {elenco.length === 0 && <p className="piccolo">Nessun certificato emesso.</p>}
        {elenco.map((v) => (
          <div className="riga" key={v.hash}>
            <div>
              <strong>{v.titolo ?? "(dati eliminati)"}</strong> — {v.titolare ?? "titolare non più conservato"}{" "}
              {v.onchain.trovato ? (
                <span className={`badge ${STATO[v.onchain.stato]}`}>{STATO[v.onchain.stato]}</span>
              ) : (
                <span className="badge">non presente su questa rete</span>
              )}
            </div>
            <div className="piccolo">
              {v.hash}
              <br />
              Emesso il {new Date(v.emessoIl).toLocaleString("it-IT")} · conservazione fino al{" "}
              {new Date(v.scadenza).toLocaleDateString("it-IT")}
              {v.motivoRevoca && <> · Motivo della revoca (solo qui): {v.motivoRevoca}</>}
            </div>
            <div className="azioni" style={{ marginTop: 6 }}>
              <button className="secondario" disabled={!v.conservato} onClick={() => scarica(v.hash, "pdf")}>
                PDF
              </button>
              <button className="secondario" disabled={!v.conservato} onClick={() => scarica(v.hash, "salt")}>
                Salt
              </button>
              {v.onchain.trovato && v.onchain.stato === 0 && (
                <>
                  <input
                    style={{ width: 220, margin: 0 }}
                    placeholder="Motivo (resta fuori dalla chain)"
                    value={motivi[v.hash] ?? ""}
                    onChange={(e) => setMotivi({ ...motivi, [v.hash]: e.target.value })}
                  />
                  <button className="secondario" disabled={occupato || !wallet} onClick={() => revoca(v)}>
                    Revoca
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

export default function IssuerApp() {
  const [sessione, setSessione] = useState(null);
  return sessione ? (
    <Pannello sessione={sessione} onEsci={() => setSessione(null)} />
  ) : (
    <Accesso onAccesso={setSessione} />
  );
}
