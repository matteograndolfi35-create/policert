# PoliCert

Sistema per emettere, condividere e verificare certificati accademici con il supporto di una blockchain.
Progetto del corso di Ingegneria del Software, Politecnico di Bari (gruppo 53).

Sulla blockchain restano solo l'hash del certificato, l'emittente, la data di emissione e lo stato
(valido o revocato). Documento, dati personali, salt e motivo di una revoca restano fuori dalla chain.

## Requisiti

- Node.js 22.13 o successivo (con npm). Il backend usa il modulo `node:sqlite`, incluso in Node.
- Un browser recente (Chrome, Firefox, Opera).
- Nessun wallet e nessuna criptovaluta: si usa una rete locale di sviluppo.

## Avvio rapido (3 comandi)

Dalla cartella principale del progetto:

```bash
npm install
npm install --prefix frontend
npm run avvia
```

`npm run avvia` avvia la rete locale Hardhat, pubblica il contratto e accredita due emittenti di prova,
poi avvia il backend (porta 3001) e il frontend (porta 5173). Quando compare la scritta con l'indirizzo,
apri **http://localhost:5173** nel browser. Per fermare tutto premi `Ctrl+C`.

Su Windows, in alternativa, basta un doppio clic su `avvia.bat` (dopo i primi due comandi).

Ogni avvio riparte da una rete vuota: i certificati dei giri precedenti risultano "non presenti su questa
rete". Per azzerare anche il database dell'emittente, cancella `backend/dati.sqlite`.

## Credenziali di prova

Sono credenziali simulate, valide solo per la demo. Gli account e gli indirizzi sono quelli della rete
locale Hardhat: nel repository non ci sono chiavi private.

| Utente   | Password | Ruolo                        |
|----------|----------|------------------------------|
| ateneo1  | prova1   | emittente accreditato        |
| ateneo2  | prova2   | emittente accreditato        |

L'amministratore del registro è l'account 0 della rete locale (scheda **Amministratore**).

## Provare il flusso completo

1. Scheda **Emittente**: accedi con `ateneo1` e compila il modulo, poi premi **Emetti**. Scarica il PDF.
2. Scheda **Verificatore**: carica quel PDF (oppure una foto del codice QR, o usa la fotocamera).
   La verifica parte da sola e dà **valido**.
3. Torna su **Emittente** e premi **Revoca**: ripetendo la verifica l'esito è **revocato**.
4. Scheda **Amministratore**: rimuovi `ateneo1` dal registro. La verifica dei suoi certificati segnala che
   l'emittente non è più accreditato.
5. Se modifichi anche un solo carattere dei dati, l'esito è **non trovato**.

## Test

```bash
npx hardhat test          # contratto e libreria di hash
npm run test:backend      # backend (API, PDF, conservazione, database)
npx hardhat coverage      # copertura del contratto
node scripts/verifica-copertura.js 80   # controlla la soglia dell'80%
node scripts/scansione-segreti.js       # cerca chiavi private e credenziali
```

La pipeline di GitHub Actions (`.github/workflows/ci.yml`) esegue questi controlli a ogni pull request.

## Struttura

- `contracts/` smart contract `CertificateRegistry` (Solidity)
- `test/` test del contratto e della libreria di hash
- `shared/` libreria `hashService.mjs`, condivisa da backend e frontend: salt, forma canonica, hash (keccak256), contenuto del QR
- `backend/` API REST (Node.js, Express), PDF con QR, database SQLite, conservazione dei dati
- `frontend/` interfaccia web (React, Vite): emittente, verificatore, amministratore
- `scripts/` deploy sulla rete locale, avvio, controllo della copertura, scansione dei segreti
- `docs/` requisiti, UML, relazione, verbali

Le regole di lavoro sono in [CONTRIBUTING.md](CONTRIBUTING.md).

## Scelte di progetto in breve

- **Hash**: keccak256 dei dati canonici del certificato (titolare, titolo, data, ente) seguiti da un salt
  casuale di 32 byte. Il salt viaggia con il titolare, nel codice QR e in un file allegato.
- **Firma**: ogni emittente firma le transazioni con il proprio account; il backend non detiene chiavi e
  non scrive sulla chain.
- **Verifica**: avviene nel browser del verificatore, che ricalcola l'hash e interroga direttamente il
  contratto, senza passare dal backend e senza account.
- **Revoca**: cambia solo lo stato; l'hash resta invariato. Il motivo resta nel sistema dell'emittente.
- **Conservazione**: l'emittente conserva documento e salt per un numero di giorni impostabile. Alla
  scadenza elimina documento, salt e dati del titolare; lo stato sulla chain resta consultabile.

## Limiti dichiarati

- La rete locale di sviluppo non garantisce la resistenza alla manomissione: la garanzia di immutabilità
  riguarda il contratto, non la rete.
- L'amministratore e l'autenticazione degli emittenti sono simulati. Nella realtà il registro spetterebbe
  a un'autorità di accreditamento.
- Non sono realizzati: firma qualificata, zero-knowledge proof, DID, integrazione con segreterie reali,
  deploy su rete pubblica principale.
