import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isHexString } from "ethers";
import { creaApp } from "../src/app.js";
import { CertificateRepository } from "../src/certificateRepository.js";
import { calcolaHash } from "../../shared/hashService.mjs";

const DATI = {
  titolare: "Mario Rossi",
  titolo: "Laurea in Ingegneria Informatica",
  data: "2026-07-15",
  ente: "Politecnico di Bari",
};
const GIORNO_MS = 24 * 60 * 60 * 1000;

describe("Backend PoliCert", () => {
  const inizio = new Date("2026-12-18T10:00:00Z");
  let ora = inizio;
  let ctx;
  let server;
  let base;

  before(async () => {
    const repo = new CertificateRepository(":memory:");
    ctx = creaApp({ repo, utenti: { ateneo1: "pw1", ateneo2: "pw2" }, adesso: () => ora });
    server = await new Promise((ok) => {
      const s = ctx.app.listen(0, () => ok(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.close();
    server.closeAllConnections();
    ctx.repo.chiudi();
  });

  async function chiama(metodo, percorso, { token, corpo } = {}) {
    return fetch(base + percorso, {
      method: metodo,
      headers: {
        ...(corpo ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  }

  async function accedi(utente, password) {
    const r = await chiama("POST", "/api/login", { corpo: { username: utente, password } });
    return (await r.json()).token;
  }

  async function emetti(token, giorni) {
    const r1 = await chiama("POST", "/api/certificati", { token, corpo: DATI });
    assert.equal(r1.status, 201);
    const { hash } = await r1.json();
    const r2 = await chiama("POST", `/api/certificati/${hash}/conferma`, {
      token,
      corpo: { tx: "0xabc123", giorniConservazione: giorni },
    });
    assert.equal(r2.status, 200);
    return hash;
  }

  test("login: credenziali giuste danno un token, sbagliate sono rifiutate", async () => {
    const ok = await chiama("POST", "/api/login", {
      corpo: { username: "ateneo1", password: "pw1" },
    });
    assert.equal(ok.status, 200);
    assert.ok((await ok.json()).token);

    const no = await chiama("POST", "/api/login", {
      corpo: { username: "ateneo1", password: "sbagliata" },
    });
    assert.equal(no.status, 401);
    const sconosciuto = await chiama("POST", "/api/login", {
      corpo: { username: "nessuno", password: "x" },
    });
    assert.equal(sconosciuto.status, 401);
  });

  test("RNF-03: senza autenticazione emissione, elenco e download sono rifiutati", async () => {
    const hash = "0x" + "11".repeat(32);
    assert.equal((await chiama("POST", "/api/certificati", { corpo: DATI })).status, 401);
    assert.equal((await chiama("GET", "/api/certificati")).status, 401);
    assert.equal((await chiama("GET", `/api/certificati/${hash}/pdf`)).status, 401);
    assert.equal((await chiama("GET", `/api/certificati/${hash}/salt`)).status, 401);
  });

  test("RF-05: un dato mancante e rifiutato e il messaggio dice quale", async () => {
    const token = await accedi("ateneo1", "pw1");
    const incompleti = { ...DATI };
    delete incompleti.ente;
    const r = await chiama("POST", "/api/certificati", { token, corpo: incompleti });
    assert.equal(r.status, 400);
    assert.match((await r.json()).errore, /Dato mancante: ente/);
  });

  test("emissione: hash, PDF con QR e file del salt coerenti (RF-07, RF-11, RF-13)", async () => {
    const token = await accedi("ateneo1", "pw1");
    const hash = await emetti(token);
    assert.ok(isHexString(hash, 32));

    const pdf = await chiama("GET", `/api/certificati/${hash}/pdf`, { token });
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("content-type"), "application/pdf");
    const byte = Buffer.from(await pdf.arrayBuffer());
    assert.equal(byte.subarray(0, 5).toString(), "%PDF-");

    const saltRes = await chiama("GET", `/api/certificati/${hash}/salt`, { token });
    assert.equal(saltRes.status, 200);
    const salt = (await saltRes.text()).trim();
    assert.ok(isHexString(salt, 32));
    // Salt e dati ricalcolano esattamente l'hash restituito all'emissione.
    assert.equal(calcolaHash(DATI, salt), hash);
  });

  test("il QR si genera come immagine PNG", async () => {
    const png = await ctx.service.pdf.codificaQr(DATI, "0x" + "ab".repeat(32));
    assert.equal(png.subarray(1, 4).toString(), "PNG");
  });

  test("un altro emittente non vede ne scarica i certificati altrui", async () => {
    const t1 = await accedi("ateneo1", "pw1");
    const t2 = await accedi("ateneo2", "pw2");
    const hash = await emetti(t1);
    assert.equal((await chiama("GET", `/api/certificati/${hash}/pdf`, { token: t2 })).status, 404);
    assert.equal((await chiama("GET", `/api/certificati/${hash}/salt`, { token: t2 })).status, 404);
    assert.equal(
      (await chiama("POST", `/api/certificati/${hash}/motivo-revoca`, {
        token: t2,
        corpo: { motivo: "x" },
      })).status,
      404
    );
    const elenco2 = await (await chiama("GET", "/api/certificati", { token: t2 })).json();
    assert.ok(!elenco2.some((c) => c.hash === hash));
  });

  test("la conferma non si ripete e richiede la transazione", async () => {
    const token = await accedi("ateneo1", "pw1");
    const r1 = await chiama("POST", "/api/certificati", { token, corpo: DATI });
    const { hash } = await r1.json();
    const senzaTx = await chiama("POST", `/api/certificati/${hash}/conferma`, {
      token,
      corpo: {},
    });
    assert.equal(senzaTx.status, 400);
    const prima = await chiama("POST", `/api/certificati/${hash}/conferma`, {
      token,
      corpo: { tx: "0x1" },
    });
    assert.equal(prima.status, 200);
    const seconda = await chiama("POST", `/api/certificati/${hash}/conferma`, {
      token,
      corpo: { tx: "0x1" },
    });
    assert.equal(seconda.status, 409);
  });

  test("RF-23: il motivo della revoca si salva e compare solo nell'elenco dell'emittente", async () => {
    const token = await accedi("ateneo1", "pw1");
    const hash = await emetti(token);
    const r = await chiama("POST", `/api/certificati/${hash}/motivo-revoca`, {
      token,
      corpo: { motivo: "Errore nel voto" },
    });
    assert.equal(r.status, 200);
    const elenco = await (await chiama("GET", "/api/certificati", { token })).json();
    const voce = elenco.find((c) => c.hash === hash);
    assert.equal(voce.motivoRevoca, "Errore nel voto");

    const vuoto = await chiama("POST", `/api/certificati/${hash}/motivo-revoca`, {
      token,
      corpo: { motivo: "   " },
    });
    assert.equal(vuoto.status, 400);
  });

  test("periodo di conservazione non valido e rifiutato", async () => {
    const token = await accedi("ateneo1", "pw1");
    const { hash } = await (await chiama("POST", "/api/certificati", { token, corpo: DATI })).json();
    const r = await chiama("POST", `/api/certificati/${hash}/conferma`, {
      token,
      corpo: { tx: "0x1", giorniConservazione: 0 },
    });
    assert.equal(r.status, 400);
    assert.match((await r.json()).errore, /Periodo di conservazione non valido/);
  });

  test("RF-15: dopo la scadenza il download e rifiutato e il contenuto e cancellato", async () => {
    const token = await accedi("ateneo1", "pw1");
    const hash = await emetti(token, 1);

    ora = new Date(inizio.getTime() + 2 * GIORNO_MS);
    try {
      const pdf = await chiama("GET", `/api/certificati/${hash}/pdf`, { token });
      assert.equal(pdf.status, 410);
      assert.match((await pdf.json()).errore, /non sono piu conservati/);

      const record = ctx.repo.trovaPerHash(hash);
      assert.equal(record.salt, null);
      assert.equal(record.documento, null);
      assert.equal(record.dati, null);
    } finally {
      ora = inizio;
    }
  });

  test("RetentionService: elimina i contenuti scaduti e lascia gli altri", async () => {
    const token = await accedi("ateneo1", "pw1");
    const breve = await emetti(token, 1);
    const lungo = await emetti(token, 30);

    const dopo = new Date(inizio.getTime() + 2 * GIORNO_MS);
    const eliminati = ctx.retention.eliminaScaduti(dopo);
    assert.ok(eliminati >= 1);

    assert.equal(ctx.repo.trovaPerHash(breve).salt, null);
    assert.notEqual(ctx.repo.trovaPerHash(lungo).salt, null);

    // L'hash resta nell'elenco anche dopo la cancellazione del contenuto.
    const elenco = await (await chiama("GET", "/api/certificati", { token })).json();
    const voce = elenco.find((c) => c.hash === breve);
    assert.equal(voce.conservato, false);
  });

  test("hash non valido nell'URL e rifiutato con un messaggio chiaro", async () => {
    const token = await accedi("ateneo1", "pw1");
    const r = await chiama("GET", "/api/certificati/non-un-hash/pdf", { token });
    assert.equal(r.status, 400);
    assert.match((await r.json()).errore, /Hash non valido/);
  });
});

describe("CertificateRepository", () => {
  test("RNF-12: i dati restano dopo la chiusura e la riapertura del database", () => {
    const cartella = mkdtempSync(join(tmpdir(), "policert-"));
    const file = join(cartella, "prova.sqlite");
    try {
      const a = new CertificateRepository(file);
      a.salva({
        hash: "0x01",
        emittenteId: "ateneo1",
        dati: DATI,
        salt: "0xaa",
        creatoIl: "2026-12-18T10:00:00.000Z",
      });
      a.chiudi();

      const b = new CertificateRepository(file);
      const record = b.trovaPerHash("0x01");
      assert.equal(record.salt, "0xaa");
      assert.equal(record.dati.titolare, "Mario Rossi");
      b.chiudi();
    } finally {
      rmSync(cartella, { recursive: true, force: true });
    }
  });
});
