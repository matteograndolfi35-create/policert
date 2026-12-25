// Cerca chiavi private e credenziali nei file del repository (RNF-05).
// Uso: node scripts/scansione-segreti.js [cartella]
// Per ignorare una riga voluta, scrivi su quella riga: scansione-segreti: ignora
const fs = require("fs");
const path = require("path");

const radice = path.resolve(process.argv[2] ?? ".");
const CARTELLE_IGNORATE = new Set(["node_modules", ".git", "artifacts", "cache", "coverage", "dist", "typechain-types"]);
const FILE_IGNORATI = new Set(["package-lock.json", "coverage.json"]);
const ESTENSIONI_BINARIE = /\.(pdf|png|jpe?g|gif|zip|sqlite\d?|woff2?|ico)$/i;
const NOMI_SOSPETTI = /^\.env(\..*)?$|\.(pem|key|p12|pfx)$/i;
const NOMI_AMMESSI = new Set([".env.example"]);
// Nei file di test le password finte (per provare i rifiuti) sono normali: vale solo la regola sulle assegnazioni.
const CARTELLE_DI_TEST = /(^|\/)(test|tests)\//;

const REGOLE = [
  ["chiave privata in formato PEM", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
  ["valore di 32 byte in esadecimale (possibile chiave privata)", /\b0x[0-9a-fA-F]{64}\b/],
  ["token di GitHub", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ["chiave di accesso AWS", /\bAKIA[0-9A-Z]{16}\b/],
  [
    "assegnazione di un segreto",
    /\b(?:private[_-]?key|secret|password|passwd|mnemonic|api[_-]?key)\b["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i,
  ],
];

const problemi = [];
let esaminati = 0;

function visita(cartella) {
  for (const voce of fs.readdirSync(cartella, { withFileTypes: true })) {
    const percorso = path.join(cartella, voce.name);
    const relativo = path.relative(radice, percorso).split(path.sep).join("/");
    if (voce.isDirectory()) {
      if (!CARTELLE_IGNORATE.has(voce.name)) visita(percorso);
      continue;
    }
    if (NOMI_SOSPETTI.test(voce.name) && !NOMI_AMMESSI.has(voce.name)) {
      problemi.push(`${relativo}: file che di solito contiene segreti`);
    }
    if (FILE_IGNORATI.has(voce.name) || ESTENSIONI_BINARIE.test(voce.name)) continue;
    if (fs.statSync(percorso).size > 1_000_000) continue;
    const testo = fs.readFileSync(percorso, "utf8");
    if (testo.includes("\u0000")) continue;
    esaminati++;
    testo.split(/\r?\n/).forEach((riga, i) => {
      if (riga.includes("scansione-segreti: ignora")) return;
      for (const [nome, regola] of REGOLE) {
        if (nome === "assegnazione di un segreto" && CARTELLE_DI_TEST.test(relativo)) continue;
        if (regola.test(riga)) problemi.push(`${relativo}:${i + 1}: ${nome}`);
      }
    });
  }
}

visita(radice);
console.log(`File esaminati: ${esaminati}`);
if (problemi.length > 0) {
  console.error("Possibili segreti trovati:");
  for (const p of problemi) console.error("  - " + p);
  process.exit(1);
}
console.log("Nessuna chiave privata o credenziale trovata.");
