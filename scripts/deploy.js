// Pubblica il contratto sulla rete locale, accredita due emittenti di prova
// e scrive la configurazione letta dal frontend (frontend/src/config.json).
// Uso: npx hardhat run scripts/deploy.js --network localhost
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

async function main() {
  const [admin, ateneo1, ateneo2] = await ethers.getSigners();

  const registry = await (await ethers.getContractFactory("CertificateRegistry")).deploy();
  await registry.waitForDeployment();
  await (await registry.addIssuer(ateneo1.address)).wait();
  await (await registry.addIssuer(ateneo2.address)).wait();

  const config = {
    rpcUrl: "http://127.0.0.1:8545",
    backendUrl: "http://localhost:3001",
    indirizzoContratto: await registry.getAddress(),
    admin: admin.address,
    emittenti: { ateneo1: ateneo1.address, ateneo2: ateneo2.address },
  };
  const file = path.join(__dirname, "..", "frontend", "src", "config.json");
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n");

  console.log("Contratto pubblicato:", config.indirizzoContratto);
  console.log("Emittenti accreditati: ateneo1 =", ateneo1.address, " ateneo2 =", ateneo2.address);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
