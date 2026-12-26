// Controlla che la copertura delle righe del contratto raggiunga la soglia (RNF-15).
// Uso: node scripts/verifica-copertura.js 80   (dopo: npx hardhat coverage)
const fs = require("fs");

const soglia = Number(process.argv[2] ?? 80);
if (!fs.existsSync("coverage.json")) {
  console.error("coverage.json non trovato: esegui prima 'npx hardhat coverage'");
  process.exit(1);
}

const dati = JSON.parse(fs.readFileSync("coverage.json", "utf8"));
let totali = 0;
let coperte = 0;

for (const [file, c] of Object.entries(dati)) {
  if (!c.statementMap || !c.s) continue;
  // Una riga e coperta solo se tutte le istruzioni che iniziano su quella riga sono eseguite.
  const righe = new Map();
  for (const [id, posizione] of Object.entries(c.statementMap)) {
    const riga = posizione.start.line;
    righe.set(riga, (righe.get(riga) ?? true) && c.s[id] > 0);
  }
  const ok = [...righe.values()].filter(Boolean).length;
  totali += righe.size;
  coperte += ok;
  console.log(`${file}: ${ok}/${righe.size} righe coperte`);
}

const percentuale = totali === 0 ? 0 : (100 * coperte) / totali;
console.log(`Copertura delle righe: ${percentuale.toFixed(1)}% (soglia ${soglia}%)`);
if (percentuale < soglia) {
  console.error("Copertura sotto la soglia");
  process.exit(1);
}
