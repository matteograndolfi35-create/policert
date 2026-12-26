// Amministratore (ruolo simulato): gestisce il registro degli emittenti accreditati.
import { useMemo, useState } from "react";
import { ChainClient, WalletAdapter, messaggioErrore } from "./chainClient.js";
import config from "./config.json";

const chain = new ChainClient();

export default function AdminApp() {
  const [indirizzo, setIndirizzo] = useState(config.emittenti?.ateneo1 ?? "");
  const [messaggio, setMessaggio] = useState("");
  const [errore, setErrore] = useState("");
  const [occupato, setOccupato] = useState(false);

  const wallet = useMemo(() => {
    try {
      return new WalletAdapter(config.admin);
    } catch {
      return null;
    }
  }, []);

  async function esegui(compito) {
    setErrore("");
    setMessaggio("");
    setOccupato(true);
    try {
      setMessaggio(await compito());
    } catch (e) {
      setErrore(messaggioErrore(e));
    } finally {
      setOccupato(false);
    }
  }

  const controlla = async () =>
    (await chain.eAccreditato(indirizzo.trim())) ? "Emittente accreditato" : "Emittente NON accreditato";

  const cambia = (funzione, testo) => async () => {
    await wallet.firmaEInvia(funzione, indirizzo.trim());
    return `${testo}. ${await controlla()}.`;
  };

  return (
    <section className="scheda">
      <h2>Registro degli emittenti accreditati</h2>
      <p className="piccolo">
        Nel prototipo l'amministratore è un ruolo simulato (account 0 della rete locale). Solo lui può
        modificare il registro; chiunque può consultarlo.
      </p>
      <label>
        Indirizzo dell'emittente
        <input value={indirizzo} onChange={(e) => setIndirizzo(e.target.value)} />
      </label>
      <div className="azioni">
        <button className="secondario" disabled={occupato} onClick={() => esegui(controlla)}>
          Controlla
        </button>
        <button
          className="primario"
          disabled={occupato || !wallet}
          onClick={() => esegui(cambia("addIssuer", "Emittente aggiunto"))}
        >
          Accredita
        </button>
        <button
          className="secondario"
          disabled={occupato || !wallet}
          onClick={() => esegui(cambia("removeIssuer", "Emittente rimosso"))}
        >
          Rimuovi
        </button>
      </div>
      {!wallet && <div className="errore">Contratto non pubblicato: avvia avvia.bat</div>}
      {messaggio && <div className="ok">{messaggio}</div>}
      {errore && <div className="errore">{errore}</div>}
      <p className="piccolo">
        Emittenti di prova: ateneo1 = {config.emittenti?.ateneo1} · ateneo2 = {config.emittenti?.ateneo2}
      </p>
    </section>
  );
}
