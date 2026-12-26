// Avvio completo in locale: rete Hardhat, deploy del contratto, backend e frontend.
// Uso: npm run avvia   (Ctrl+C per fermare tutto)
const { spawn, spawnSync } = require("child_process");
const path = require("path");

const radice = path.join(__dirname, "..");
const windows = process.platform === "win32";
const figli = [];
let chiusura = false;

function avvia(etichetta, comando, cartella = radice) {
  const figlio = spawn(comando, {
    cwd: cartella,
    shell: true,
    detached: !windows,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stampa = (flusso) =>
    flusso.on("data", (dati) => {
      for (const riga of dati.toString().split(/\r?\n/)) {
        if (riga.trim()) console.log(`[${etichetta}] ${riga}`);
      }
    });
  stampa(figlio.stdout);
  stampa(figlio.stderr);
  figlio.on("exit", (codice) => {
    if (!chiusura) console.log(`[${etichetta}] terminato (codice ${codice})`);
  });
  figli.push(figlio);
}

function fermaTutto() {
  chiusura = true;
  for (const figlio of figli) {
    try {
      if (windows) spawnSync(`taskkill /pid ${figlio.pid} /T /F`, { shell: true, stdio: "ignore" });
      else process.kill(-figlio.pid);
    } catch {
      /* processo gia terminato */
    }
  }
}

async function attendiRete() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch("http://127.0.0.1:8545", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      });
      if (r.ok) return;
    } catch {
      /* la rete non e ancora pronta */
    }
    await new Promise((ok) => setTimeout(ok, 500));
  }
  throw new Error("La rete locale non risponde su http://127.0.0.1:8545");
}

process.on("SIGINT", () => {
  fermaTutto();
  process.exit(0);
});

(async () => {
  avvia("rete", "npx hardhat node");
  await attendiRete();

  const deploy = spawnSync("npx hardhat run scripts/deploy.js --network localhost", {
    cwd: radice,
    shell: true,
    stdio: "inherit",
  });
  if (deploy.status !== 0) throw new Error("Deploy del contratto non riuscito");

  avvia("backend", "node backend/src/server.js");
  avvia("frontend", "npm run dev", path.join(radice, "frontend"));
  console.log("\nApri http://localhost:5173 nel browser. Premi Ctrl+C per fermare tutto.\n");
})().catch((e) => {
  console.error(e.message);
  fermaTutto();
  process.exit(1);
});
