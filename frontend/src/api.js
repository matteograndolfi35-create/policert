// Chiamate REST al backend dell'emittente. La verifica NON passa da qui.
import config from "./config.json";

async function chiedi(metodo, percorso, { token, corpo } = {}) {
  const res = await fetch(config.backendUrl + percorso, {
    method: metodo,
    headers: {
      ...(corpo ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!res.ok) {
    let messaggio = `Errore ${res.status}`;
    try {
      messaggio = (await res.json()).errore ?? messaggio;
    } catch {
      /* risposta senza JSON */
    }
    throw new Error(messaggio);
  }
  return res;
}

export const login = async (username, password) =>
  (await chiedi("POST", "/api/login", { corpo: { username, password } })).json();

export const elenco = async (token) => (await chiedi("GET", "/api/certificati", { token })).json();

export const creaCertificato = async (token, dati) =>
  (await chiedi("POST", "/api/certificati", { token, corpo: dati })).json();

export const confermaEmissione = async (token, hash, tx, giorniConservazione) =>
  (
    await chiedi("POST", `/api/certificati/${hash}/conferma`, {
      token,
      corpo: { tx, giorniConservazione },
    })
  ).json();

export const salvaMotivo = async (token, hash, motivo) =>
  (await chiedi("POST", `/api/certificati/${hash}/motivo-revoca`, { token, corpo: { motivo } })).json();

export const testoSalt = async (token, hash) =>
  (await chiedi("GET", `/api/certificati/${hash}/salt`, { token })).text();

/** Scarica un file (pdf o salt) con l'autenticazione e lo salva dal browser. */
export async function scaricaFile(token, hash, tipo) {
  const res = await chiedi("GET", `/api/certificati/${hash}/${tipo}`, { token });
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = tipo === "pdf" ? `certificato-${hash.slice(2, 10)}.pdf` : `salt-${hash.slice(2, 10)}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}
