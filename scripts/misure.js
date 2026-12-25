// Misure di validazione sul sistema in esecuzione (rete locale avviata con: npm run avvia).
// Uso: node scripts/misure.js
// Scrive il risultato in docs/misure.md e finisce con codice 1 se una soglia non e rispettata.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { JsonRpcProvider, Contract, ZeroAddress } = require("ethers");

const N_EMISSIONI = 100;
const N_VERIFICHE = 100;
const N_REVOCHE = 10;
const SOGLIA_VERIFICA_MS = 3000; // RNF-08
const SOGLIA_EMISSIONE_MS = 5000; // RNF-09
const SOGLIA_GAS = 150000; // RNF-10
const MINIMO_ENTRO_SOGLIA = 95; // su 100 prove

const ABI = [
  "function isIssuer(address a) view returns (bool)",
  "function issue(bytes32 h)",
  "function revoke(bytes32 h)",
  "function verify(bytes32 h) view returns (tuple(address issuer, uint64 issuedAt, uint8 status))",
];

function statistiche(valori) {
  const v = [...valori].sort((a, b) => a - b);
  const pos = (q) => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)];
  return {
    n: v.length,
    min: v[0],
    mediana: pos(0.5),
    media: v.reduce((a, b) => a + b, 0) / v.length,
    p95: pos(0.95),
    max: v[v.length - 1],
  };
}
const ms = (x) => `${x.toFixed(1)} ms`;

async function main() {
  const fileConfig = path.join(__dirname, "..", "frontend", "src", "config.json");
  const config = JSON.parse(fs.readFileSync(fileConfig, "utf8"));
  if (!config.indirizzoContratto) {
    throw new Error("Contratto non pubblicato: avvia prima il sistema con 'npm run avvia'");
  }

  const H = await import("../shared/hashService.mjs");
  const provider = new JsonRpcProvider(config.rpcUrl, 31337, { pollingInterval: 500 });
  try {
    await provider.getBlockNumber();
  } catch {
    throw new Error("Rete locale non raggiungibile: avvia prima il sistema con 'npm run avvia'");
  }
  const signer = await provider.getSigner(config.emittenti.ateneo1);
  const scrittura = new Contract(config.indirizzoContratto, ABI, signer);
  const lettura = new Contract(config.indirizzoContratto, ABI, provider);

  // 1. Emissioni (RNF-09, RNF-10)
  console.log(`Emissione di ${N_EMISSIONI} certificati...`);
  const certificati = [];
  const tempiEmissione = [];
  const gasEmissione = [];
  for (let i = 0; i < N_EMISSIONI; i++) {
    const dati = {
      titolare: `Titolare di prova ${i + 1}`,
      titolo: "Laurea in Ingegneria Informatica",
      data: "2026-07-15",
      ente: "Politecnico di Bari",
    };
    const salt = H.generaSalt();
    const hash = H.calcolaHash(dati, salt);
    const t0 = performance.now();
    const ricevuta = await (await scrittura.issue(hash)).wait();
    tempiEmissione.push(performance.now() - t0);
    gasEmissione.push(Number(ricevuta.gasUsed));
    certificati.push({ dati, salt, hash, payload: H.creaPayloadQr(dati, salt) });
  }

  // 2. Verifiche (RNF-08): dal contenuto del QR all'esito, come nel browser
  console.log(`Verifica di ${N_VERIFICHE} certificati...`);
  const tempiVerifica = [];
  let verificheErrate = 0;
  for (let i = 0; i < N_VERIFICHE; i++) {
    const c = certificati[i % certificati.length];
    const t0 = performance.now();
    const { dati, salt } = H.leggiPayloadQr(c.payload);
    const hash = H.calcolaHash(dati, salt);
    const r = await lettura.verify(hash);
    const accreditato = await lettura.isIssuer(r.issuer);
    tempiVerifica.push(performance.now() - t0);
    if (r.issuer === ZeroAddress || Number(r.status) !== 0 || !accreditato) verificheErrate++;
  }

  // 3. Revoche (gas e tempo)
  console.log(`Revoca di ${N_REVOCHE} certificati...`);
  const tempiRevoca = [];
  const gasRevoca = [];
  let revocheErrate = 0;
  for (let i = 0; i < N_REVOCHE; i++) {
    const t0 = performance.now();
    const ricevuta = await (await scrittura.revoke(certificati[i].hash)).wait();
    tempiRevoca.push(performance.now() - t0);
    gasRevoca.push(Number(ricevuta.gasUsed));
    const r = await lettura.verify(certificati[i].hash);
    if (Number(r.status) !== 1) revocheErrate++;
  }

  const sV = statistiche(tempiVerifica);
  const sE = statistiche(tempiEmissione);
  const sR = statistiche(tempiRevoca);
  const gE = statistiche(gasEmissione);
  const gR = statistiche(gasRevoca);
  const entroV = tempiVerifica.filter((t) => t <= SOGLIA_VERIFICA_MS).length;
  const entroE = tempiEmissione.filter((t) => t <= SOGLIA_EMISSIONE_MS).length;

  const esiti = [
    ["RNF-08", `Verifica entro 3 s: ${entroV}/${N_VERIFICHE}`, entroV >= MINIMO_ENTRO_SOGLIA && verificheErrate === 0],
    ["RNF-09", `Emissione confermata entro 5 s: ${entroE}/${N_EMISSIONI}`, entroE >= MINIMO_ENTRO_SOGLIA],
    ["RNF-10", `Gas massimo di un'emissione: ${gE.max} (soglia ${SOGLIA_GAS})`, gE.max <= SOGLIA_GAS],
    ["Coerenza", `Verifiche con esito sbagliato: ${verificheErrate}; revoche non riflesse: ${revocheErrate}`, verificheErrate === 0 && revocheErrate === 0],
  ];

  const righe = [];
  righe.push("# Misure di validazione", "");
  righe.push(`Eseguite il ${new Date().toLocaleString("it-IT")} su rete locale Hardhat.`);
  righe.push(`Ambiente: ${os.platform()} ${os.release()}, ${os.cpus()[0].model}, Node ${process.version}.`, "");
  righe.push("## Esito rispetto ai requisiti", "");
  righe.push("| Requisito | Misura | Esito |", "|---|---|---|");
  for (const [id, testo, ok] of esiti) righe.push(`| ${id} | ${testo} | ${ok ? "soddisfatto" : "NON soddisfatto"} |`);
  righe.push("", "## Tempi", "");
  righe.push("| Operazione | Prove | Minimo | Mediana | Media | 95° percentile | Massimo |", "|---|---|---|---|---|---|---|");
  for (const [nome, s] of [["Verifica (dal contenuto del QR all'esito)", sV], ["Emissione (invio e conferma)", sE], ["Revoca (invio e conferma)", sR]]) {
    righe.push(`| ${nome} | ${s.n} | ${ms(s.min)} | ${ms(s.mediana)} | ${ms(s.media)} | ${ms(s.p95)} | ${ms(s.max)} |`);
  }
  righe.push("", "## Gas", "");
  righe.push("| Operazione | Prove | Minimo | Media | Massimo |", "|---|---|---|---|---|");
  righe.push(`| Emissione | ${gE.n} | ${gE.min} | ${Math.round(gE.media)} | ${gE.max} |`);
  righe.push(`| Revoca | ${gR.n} | ${gR.min} | ${Math.round(gR.media)} | ${gR.max} |`);
  righe.push("", "La verifica non comprende la lettura del QR dal PDF o dalla fotocamera.", "");

  fs.writeFileSync(path.join(__dirname, "..", "docs", "misure.md"), righe.join("\n"));
  console.log("\n" + righe.join("\n"));
  console.log("Risultato scritto in docs/misure.md");
  if (!esiti.every((e) => e[2])) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
