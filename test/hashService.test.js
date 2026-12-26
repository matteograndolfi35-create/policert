const { expect } = require("chai");
const { ethers } = require("hardhat");

const DATI = {
  titolare: "Mario Rossi",
  titolo: "Laurea in Ingegneria Informatica",
  data: "2026-07-15",
  ente: "Politecnico di Bari",
};

describe("HashService", () => {
  let H;
  before(async () => {
    H = await import("../shared/hashService.mjs");
  });

  describe("Salt (RF-06)", () => {
    it("ha 32 byte", () => {
      const salt = H.generaSalt();
      expect(ethers.isHexString(salt, 32)).to.equal(true);
    });

    it("due salt consecutivi sono diversi", () => {
      expect(H.generaSalt()).to.not.equal(H.generaSalt());
    });
  });

  describe("Hash (RF-07)", () => {
    it("stessi dati e stesso salt danno lo stesso hash", () => {
      const salt = H.generaSalt();
      expect(H.calcolaHash(DATI, salt)).to.equal(H.calcolaHash({ ...DATI }, salt));
    });

    it("un solo carattere diverso nei dati cambia l'hash", () => {
      const salt = H.generaSalt();
      const alterati = { ...DATI, titolare: "Mario Rosso" };
      expect(H.calcolaHash(alterati, salt)).to.not.equal(H.calcolaHash(DATI, salt));
    });

    it("lo stesso certificato con salt diversi ha hash diversi", () => {
      expect(H.calcolaHash(DATI, H.generaSalt())).to.not.equal(
        H.calcolaHash(DATI, H.generaSalt())
      );
    });

    it("l'hash e un bytes32", () => {
      expect(ethers.isHexString(H.calcolaHash(DATI, H.generaSalt()), 32)).to.equal(true);
    });

    it("spazi in piu e a capo non cambiano l'hash", () => {
      const salt = H.generaSalt();
      const sporchi = {
        titolare: "  Mario   Rossi ",
        titolo: "Laurea in  Ingegneria\nInformatica",
        data: " 2026-07-15 ",
        ente: "Politecnico di   Bari",
      };
      expect(H.calcolaHash(sporchi, salt)).to.equal(H.calcolaHash(DATI, salt));
    });

    it("lettera accentata composta o scomposta da lo stesso hash", () => {
      const salt = H.generaSalt();
      const a = { ...DATI, titolare: "Jos\u00e9 Rossi" };
      const b = { ...DATI, titolare: "Jose\u0301 Rossi" };
      expect(H.calcolaHash(a, salt)).to.equal(H.calcolaHash(b, salt));
    });
  });

  describe("Validazione dei dati (RF-05)", () => {
    for (const campo of ["titolare", "titolo", "data", "ente"]) {
      it(`rifiuta il dato mancante: ${campo}`, () => {
        const incompleti = { ...DATI };
        delete incompleti[campo];
        expect(() => H.formaCanonica(incompleti)).to.throw(`Dato mancante: ${campo}`);
      });
    }

    it("rifiuta un dato fatto solo di spazi", () => {
      expect(() => H.formaCanonica({ ...DATI, ente: "   " })).to.throw("Dato mancante: ente");
    });

    it("rifiuta una data nel formato sbagliato", () => {
      expect(() => H.formaCanonica({ ...DATI, data: "15/07/2026" })).to.throw("Data non valida");
    });

    it("rifiuta una data che non esiste", () => {
      expect(() => H.formaCanonica({ ...DATI, data: "2026-02-30" })).to.throw("Data non valida");
    });

    it("rifiuta un salt non valido", () => {
      expect(() => H.calcolaHash(DATI, "0x1234")).to.throw("Salt non valido");
    });
  });

  describe("Codice QR (RF-12)", () => {
    it("il payload contiene i dati e il salt e si rilegge senza perdite", () => {
      const salt = H.generaSalt();
      const testo = H.creaPayloadQr(DATI, salt);
      const letto = H.leggiPayloadQr(testo);
      expect(letto.salt).to.equal(salt);
      expect(H.calcolaHash(letto.dati, letto.salt)).to.equal(H.calcolaHash(DATI, salt));
    });

    it("rifiuta un contenuto che non e JSON", () => {
      expect(() => H.leggiPayloadQr("ciao")).to.throw("Codice QR non valido");
    });

    it("rifiuta un payload a cui mancano dei campi", () => {
      expect(() => H.leggiPayloadQr(JSON.stringify({ t: "x" }))).to.throw("mancano dei campi");
    });
  });

  describe("Con il contratto", () => {
    it("emissione e verifica: l'hash ricalcolato dal QR e trovato e valido", async () => {
      const [, issuer] = await ethers.getSigners();
      const registry = await (await ethers.getContractFactory("CertificateRegistry")).deploy();
      await registry.addIssuer(issuer.address);

      const salt = H.generaSalt();
      await registry.connect(issuer).issue(H.calcolaHash(DATI, salt));

      const letto = H.leggiPayloadQr(H.creaPayloadQr(DATI, salt));
      const c = await registry.verify(H.calcolaHash(letto.dati, letto.salt));
      expect(c.issuer).to.equal(issuer.address);
      expect(c.status).to.equal(0n);
    });

    it("dati alterati: l'hash non e registrato (non trovato)", async () => {
      const [, issuer] = await ethers.getSigners();
      const registry = await (await ethers.getContractFactory("CertificateRegistry")).deploy();
      await registry.addIssuer(issuer.address);

      const salt = H.generaSalt();
      await registry.connect(issuer).issue(H.calcolaHash(DATI, salt));

      const alterati = { ...DATI, titolo: "Laurea Magistrale in Ingegneria Informatica" };
      const c = await registry.verify(H.calcolaHash(alterati, salt));
      expect(c.issuer).to.equal(ethers.ZeroAddress);
    });
  });
});
