// ChainClient (sola lettura, nessun wallet) e WalletAdapter (firma e invio).
// Sulla rete locale Hardhat gli account sono gia sbloccati nel nodo: nel repository
// e nel browser non c'e nessuna chiave privata (RNF-04, RNF-05).
import { JsonRpcProvider, Contract, ZeroAddress } from "ethers";
import config from "./config.json";

const ABI = [
  "function admin() view returns (address)",
  "function isIssuer(address a) view returns (bool)",
  "function issue(bytes32 h)",
  "function revoke(bytes32 h)",
  "function addIssuer(address a)",
  "function removeIssuer(address a)",
  "function verify(bytes32 h) view returns (tuple(address issuer, uint64 issuedAt, uint8 status))",
];

export const STATO = { 0: "valido", 1: "revocato" };

export const provider = new JsonRpcProvider(config.rpcUrl, 31337, { pollingInterval: 500 });

function contratto(runner) {
  if (!config.indirizzoContratto) {
    throw new Error("Contratto non pubblicato: avvia la rete locale e lo script di deploy (avvia.bat)");
  }
  return new Contract(config.indirizzoContratto, ABI, runner);
}

export class ChainClient {
  /** Legge un certificato dato l'hash. Se l'emittente e l'indirizzo zero, non e registrato. */
  async leggiCertificato(hash) {
    const c = await contratto(provider).verify(hash);
    return {
      trovato: c.issuer !== ZeroAddress,
      emittente: c.issuer,
      emessoIl: Number(c.issuedAt),
      stato: Number(c.status),
    };
  }

  async eAccreditato(indirizzo) {
    return contratto(provider).isIssuer(indirizzo);
  }
}

export class WalletAdapter {
  constructor(indirizzo) {
    if (!indirizzo) throw new Error("Nessun account associato a questo utente: esegui il deploy");
    this.indirizzo = indirizzo;
  }

  /** Firma e invia la transazione con l'account dell'utente e attende la conferma. */
  async firmaEInvia(funzione, ...argomenti) {
    const signer = await provider.getSigner(this.indirizzo);
    const tx = await contratto(signer)[funzione](...argomenti);
    return tx.wait();
  }
}

/** Messaggio leggibile per un errore di rete, di backend o del contratto. */
export function messaggioErrore(e) {
  if (e instanceof TypeError) {
    return "Backend non raggiungibile: avvia il backend (npm run start:backend)";
  }
  if (e?.code === "NETWORK_ERROR" || e?.code === "SERVER_ERROR" || e?.code === "TIMEOUT") {
    return "Rete locale non raggiungibile: avvia la rete (npx hardhat node)";
  }
  if (e?.code === "BAD_DATA") {
    return "Il contratto non risponde: riavvia la rete locale e il deploy (avvia.bat)";
  }
  const testo = e?.reason ?? e?.shortMessage ?? e?.message ?? String(e);
  const m = /reverted with reason string '(.*?)'/.exec(testo);
  return m ? m[1] : testo;
}
