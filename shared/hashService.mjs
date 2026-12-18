// HashService: libreria condivisa tra backend (emissione) e frontend (verifica).
// Le regole di forma canonica e di calcolo dell'hash stanno solo qui, cosi
// emissione e verifica non possono divergere.
import { keccak256, randomBytes, toUtf8Bytes, concat, hexlify, isHexString } from "ethers";

export const SALT_BYTES = 32;
export const CAMPI = ["titolare", "titolo", "data", "ente"];

/** Genera un salt di 32 byte con il generatore crittografico del sistema. Ritorna "0x...". */
export function generaSalt() {
  return hexlify(randomBytes(SALT_BYTES));
}

function pulisci(valore) {
  return String(valore).normalize("NFC").trim().replace(/\s+/g, " ");
}

function controllaData(testo) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(testo)) {
    throw new Error("Data non valida: usa il formato AAAA-MM-GG");
  }
  const d = new Date(testo + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== testo) {
    throw new Error("Data non valida: il giorno non esiste");
  }
}

/**
 * Forma canonica dei dati del certificato: stringa JSON con chiavi in ordine fisso.
 * Dati: { titolare, titolo, data (AAAA-MM-GG), ente }.
 */
export function formaCanonica(dati) {
  for (const campo of CAMPI) {
    if (dati == null || dati[campo] == null || pulisci(dati[campo]) === "") {
      throw new Error(`Dato mancante: ${campo}`);
    }
  }
  const data = pulisci(dati.data);
  controllaData(data);
  return JSON.stringify({
    t: pulisci(dati.titolare),
    ti: pulisci(dati.titolo),
    d: data,
    e: pulisci(dati.ente),
  });
}

function controllaSalt(salt) {
  if (!isHexString(salt, SALT_BYTES)) {
    throw new Error("Salt non valido: servono 32 byte in esadecimale (0x...)");
  }
}

/** Hash (bytes32, "0x...") = keccak256(forma canonica in UTF-8 + salt). */
export function calcolaHash(dati, salt) {
  controllaSalt(salt);
  return keccak256(concat([toUtf8Bytes(formaCanonica(dati)), salt]));
}

/** Testo da inserire nel codice QR: forma canonica dei dati piu il salt. */
export function creaPayloadQr(dati, salt) {
  controllaSalt(salt);
  const canonica = JSON.parse(formaCanonica(dati));
  return JSON.stringify({ ...canonica, s: salt });
}

/** Legge il testo di un codice QR. Ritorna { dati, salt } pronti per calcolaHash. */
export function leggiPayloadQr(testo) {
  let p;
  try {
    p = JSON.parse(testo);
  } catch {
    throw new Error("Codice QR non valido: il contenuto non e leggibile");
  }
  if (p == null || ["t", "ti", "d", "e", "s"].some((k) => typeof p[k] !== "string")) {
    throw new Error("Codice QR non valido: mancano dei campi");
  }
  controllaSalt(p.s);
  return {
    dati: { titolare: p.t, titolo: p.ti, data: p.d, ente: p.e },
    salt: p.s,
  };
}
