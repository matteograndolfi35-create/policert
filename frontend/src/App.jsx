import { useState } from "react";
import VerifierApp from "./VerifierApp.jsx";
import IssuerApp from "./IssuerApp.jsx";
import AdminApp from "./AdminApp.jsx";

const SCHEDE = [
  ["verifica", "Verificatore", VerifierApp],
  ["emittente", "Emittente", IssuerApp],
  ["admin", "Amministratore", AdminApp],
];

export default function App() {
  const [scheda, setScheda] = useState("verifica");
  return (
    <div className="pagina">
      <header>
        <h1>PoliCert</h1>
        <p>Certificati accademici verificabili su blockchain (prototipo)</p>
      </header>
      <nav>
        {SCHEDE.map(([id, nome]) => (
          <button key={id} className={id === scheda ? "attiva" : ""} onClick={() => setScheda(id)}>
            {nome}
          </button>
        ))}
      </nav>
      <main>
        {/* Tutte montate, solo nascoste: cambiando scheda non si perde la sessione dell'emittente */}
        {SCHEDE.map(([id, , Componente]) => (
          <div key={id} hidden={id !== scheda}>
            <Componente />
          </div>
        ))}
      </main>
    </div>
  );
}
