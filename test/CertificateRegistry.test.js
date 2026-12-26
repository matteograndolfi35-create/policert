const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const VALID = 0n;
const REVOKED = 1n;

const hashOf = (testo) => ethers.keccak256(ethers.toUtf8Bytes(testo));

async function deploy() {
  const [admin, issuer, issuer2, other] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("CertificateRegistry");
  const registry = await Registry.deploy();
  await registry.addIssuer(issuer.address);
  await registry.addIssuer(issuer2.address);
  return { registry, admin, issuer, issuer2, other };
}

describe("CertificateRegistry", () => {
  describe("Accreditamento (UC-01, RF-01..04)", () => {
    it("RF-01: l'admin aggiunge un emittente ed emette l'evento", async () => {
      const { registry, other } = await loadFixture(deploy);
      await expect(registry.addIssuer(other.address))
        .to.emit(registry, "IssuerAdded")
        .withArgs(other.address);
      expect(await registry.isIssuer(other.address)).to.equal(true);
    });

    it("RF-02: l'admin rimuove un emittente ed emette l'evento", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      await expect(registry.removeIssuer(issuer.address))
        .to.emit(registry, "IssuerRemoved")
        .withArgs(issuer.address);
      expect(await registry.isIssuer(issuer.address)).to.equal(false);
    });

    it("RF-02: un emittente rimosso non puo emettere ne revocare", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      await registry.removeIssuer(issuer.address);
      await expect(registry.connect(issuer).issue(hashOf("cert-2"))).to.be.revertedWith(
        "Emittente non accreditato"
      );
      await expect(registry.connect(issuer).revoke(h)).to.be.revertedWith(
        "Emittente non accreditato"
      );
    });

    it("RF-03: un account diverso dall'admin non puo modificare il registro", async () => {
      const { registry, issuer, other } = await loadFixture(deploy);
      await expect(registry.connect(other).addIssuer(other.address)).to.be.revertedWith(
        "Solo admin"
      );
      await expect(registry.connect(other).removeIssuer(issuer.address)).to.be.revertedWith(
        "Solo admin"
      );
      expect(await registry.isIssuer(issuer.address)).to.equal(true);
      expect(await registry.isIssuer(other.address)).to.equal(false);
    });

    it("RF-04: chiunque consulta l'accreditamento senza essere accreditato", async () => {
      const { registry, issuer, other } = await loadFixture(deploy);
      expect(await registry.connect(other).isIssuer(issuer.address)).to.equal(true);
      expect(await registry.connect(other).isIssuer(other.address)).to.equal(false);
    });

    it("rifiuta indirizzo zero, doppio accreditamento e rimozione di chi non c'e", async () => {
      const { registry, issuer, other } = await loadFixture(deploy);
      await expect(registry.addIssuer(ethers.ZeroAddress)).to.be.revertedWith(
        "Indirizzo non valido"
      );
      await expect(registry.addIssuer(issuer.address)).to.be.revertedWith("Gia accreditato");
      await expect(registry.removeIssuer(other.address)).to.be.revertedWith("Non accreditato");
    });

    it("l'admin e chi ha fatto il deploy", async () => {
      const { registry, admin } = await loadFixture(deploy);
      expect(await registry.admin()).to.equal(admin.address);
    });
  });

  describe("Emissione (UC-02, RF-08..10)", () => {
    it("RF-08/09: registra emittente, data e stato valido ed emette l'evento", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await expect(registry.connect(issuer).issue(h))
        .to.emit(registry, "CertificateIssued")
        .withArgs(h, issuer.address);

      const blocco = await ethers.provider.getBlock("latest");
      const c = await registry.verify(h);
      expect(c.issuer).to.equal(issuer.address);
      expect(c.issuedAt).to.equal(BigInt(blocco.timestamp));
      expect(c.status).to.equal(VALID);
    });

    it("RF-09: il certificato ha solo emittente, data e stato (nessun dato personale)", async () => {
      const { registry } = await loadFixture(deploy);
      const campi = registry.interface
        .getFunction("verify")
        .outputs[0].components.map((c) => c.name);
      expect(campi).to.deep.equal(["issuer", "issuedAt", "status"]);
    });

    it("RF-10: rifiuta un hash gia registrato e lo stato originale resta", async () => {
      const { registry, issuer, issuer2 } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      await expect(registry.connect(issuer).issue(h)).to.be.revertedWith("Gia emesso");
      await expect(registry.connect(issuer2).issue(h)).to.be.revertedWith("Gia emesso");
      const c = await registry.verify(h);
      expect(c.issuer).to.equal(issuer.address);
    });

    it("RNF-02: un indirizzo non accreditato non puo emettere (controllo nel contratto)", async () => {
      const { registry, other } = await loadFixture(deploy);
      await expect(registry.connect(other).issue(hashOf("x"))).to.be.revertedWith(
        "Emittente non accreditato"
      );
    });
  });

  describe("Revoca (UC-03, RF-19..22)", () => {
    it("RF-19: l'emittente revoca; lo stato cambia, emittente e data restano", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      const prima = await registry.verify(h);

      await expect(registry.connect(issuer).revoke(h))
        .to.emit(registry, "CertificateRevoked")
        .withArgs(h, issuer.address);

      const dopo = await registry.verify(h);
      expect(dopo.status).to.equal(REVOKED);
      expect(dopo.issuer).to.equal(prima.issuer);
      expect(dopo.issuedAt).to.equal(prima.issuedAt);
    });

    it("RF-20: un altro emittente accreditato non puo revocare", async () => {
      const { registry, issuer, issuer2 } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      await expect(registry.connect(issuer2).revoke(h)).to.be.revertedWith("Non emesso da te");
      expect((await registry.verify(h)).status).to.equal(VALID);
    });

    it("RNF-02: un non accreditato non puo revocare", async () => {
      const { registry, issuer, other } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      await expect(registry.connect(other).revoke(h)).to.be.revertedWith(
        "Emittente non accreditato"
      );
    });

    it("RF-21: rifiuta la revoca di un hash non registrato e di uno gia revocato", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await expect(registry.connect(issuer).revoke(h)).to.be.revertedWith("Non emesso da te");
      await registry.connect(issuer).issue(h);
      await registry.connect(issuer).revoke(h);
      await expect(registry.connect(issuer).revoke(h)).to.be.revertedWith("Gia revocato");
    });

    it("RF-22: il motivo della revoca non e scritto sulla chain", async () => {
      const { registry } = await loadFixture(deploy);
      const ingressi = registry.interface.getFunction("revoke").inputs;
      expect(ingressi.length).to.equal(1);
      expect(ingressi[0].type).to.equal("bytes32");
      const campiEvento = registry.interface
        .getEvent("CertificateRevoked")
        .inputs.map((i) => i.name);
      expect(campiEvento).to.deep.equal(["hash", "issuer"]);
    });
  });

  describe("Verifica (UC-04, RF-27..30)", () => {
    it("RF-28: certificato emesso e non revocato -> stato valido", async () => {
      const { registry, issuer, other } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      const c = await registry.connect(other).verify(h);
      expect(c.issuer).to.equal(issuer.address);
      expect(c.status).to.equal(VALID);
    });

    it("RF-29: dopo la revoca la stessa verifica da stato revocato", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      await registry.connect(issuer).revoke(h);
      expect((await registry.verify(h)).status).to.equal(REVOKED);
    });

    it("RF-30: hash non registrato -> emittente zero (non trovato)", async () => {
      const { registry } = await loadFixture(deploy);
      const c = await registry.verify(hashOf("dati alterati"));
      expect(c.issuer).to.equal(ethers.ZeroAddress);
      expect(c.issuedAt).to.equal(0n);
    });

    it("RF-31: dopo la rimozione dell'emittente il certificato resta leggibile e isIssuer da false", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      await registry.removeIssuer(issuer.address);
      const c = await registry.verify(h);
      expect(c.issuer).to.equal(issuer.address);
      expect(await registry.isIssuer(c.issuer)).to.equal(false);
    });
  });

  describe("Immutabilita e costi (RNF-01, RNF-10)", () => {
    it("RNF-01: dopo la registrazione emittente e data non cambiano con nessuna funzione", async () => {
      const { registry, admin, issuer, issuer2 } = await loadFixture(deploy);
      const h = hashOf("cert-1");
      await registry.connect(issuer).issue(h);
      const prima = await registry.verify(h);

      await registry.connect(issuer2).issue(hashOf("cert-2")).catch(() => {});
      await registry.connect(issuer).revoke(h);
      await registry.removeIssuer(issuer.address);
      await registry.addIssuer(issuer.address);
      await expect(registry.connect(issuer2).issue(h)).to.be.reverted;
      await expect(registry.connect(admin).revoke(h)).to.be.reverted;

      const dopo = await registry.verify(h);
      expect(dopo.issuer).to.equal(prima.issuer);
      expect(dopo.issuedAt).to.equal(prima.issuedAt);
    });

    it("RNF-10: il gas di un'emissione non supera 150.000 unita", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const tx = await registry.connect(issuer).issue(hashOf("cert-gas"));
      const ricevuta = await tx.wait();
      console.log("      gas emissione:", ricevuta.gasUsed.toString());
      expect(ricevuta.gasUsed).to.be.lte(150000n);
    });

    it("misura del gas di revoca (da riportare nella relazione)", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const h = hashOf("cert-gas");
      await registry.connect(issuer).issue(h);
      const tx = await registry.connect(issuer).revoke(h);
      const ricevuta = await tx.wait();
      console.log("      gas revoca:", ricevuta.gasUsed.toString());
      expect(ricevuta.gasUsed).to.be.lte(150000n);
    });
  });
});
