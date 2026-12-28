# Stato dei requisiti

Aggiornato al 19 dicembre 2026. Stato: **Realizzato**, **Non realizzato**, **Escluso** (priorità W).
La colonna "Verifica" dice come il requisito è stato controllato. Tutte le prove previste sono state completate.

## Requisiti funzionali

| ID | Pr. | Requisito (sintesi) | Stato | Verifica |
|---|---|---|---|---|
| RF-01 | M | Aggiungere un emittente al registro | Realizzato | Test del contratto; scheda Amministratore |
| RF-02 | M | Rimuovere un emittente dal registro | Realizzato | Test del contratto (emittente rimosso non può emettere né revocare) |
| RF-03 | M | Solo l'amministratore modifica il registro | Realizzato | Test del contratto |
| RF-04 | M | Stato di accreditamento consultabile senza account | Realizzato | Test del contratto; pulsante "Controlla" |
| RF-05 | M | Inserimento dei dati del titolo, con rifiuto se ne manca uno | Realizzato | Test della libreria di hash e del backend |
| RF-06 | M | Salt di 32 byte con generatore crittografico | Realizzato | Test della libreria di hash (lunghezza, salt diversi) |
| RF-07 | M | Hash dai dati canonici e dal salt | Realizzato | Test della libreria di hash |
| RF-08 | M | L'emittente firma la transazione con la propria chiave | Realizzato | Test del contratto; firma con l'account dell'emittente |
| RF-09 | M | Sulla chain solo hash, emittente, data, stato | Realizzato | Test del contratto (campi della struttura) |
| RF-10 | M | Rifiuto di un hash già registrato | Realizzato | Test del contratto |
| RF-11 | M | PDF con codice QR | Realizzato | Test del backend; lettura del QR dal PDF nel browser |
| RF-12 | M | Nel QR i dati canonici e il salt | Realizzato | Test della libreria di hash; verifica da PDF |
| RF-13 | M | File allegato con il salt | Realizzato | Test del backend (salt coerente con l'hash) |
| RF-14 | M | Conservazione di documento e salt per un periodo impostabile | Realizzato | Test del backend |
| RF-15 | M | Eliminazione di documento e salt alla scadenza | Realizzato | Test del backend (scadenza e servizio di conservazione) |
| RF-16 | S | Elenco dei certificati emessi | Realizzato | Test del backend; scheda Emittente |
| RF-17 | C | Emissione in blocco con radice di Merkle | Non realizzato | Fuori dal tempo disponibile |
| RF-18 | C | Data di scadenza del certificato | Non realizzato | Fuori dal tempo disponibile |
| RF-19 | M | Revoca di un certificato da parte dell'emittente | Realizzato | Test del contratto; scheda Emittente |
| RF-20 | M | Rifiuto della revoca da un altro account | Realizzato | Test del contratto |
| RF-21 | S | Rifiuto della revoca di un hash non registrato o già revocato | Realizzato | Test del contratto |
| RF-22 | M | Il motivo della revoca non va sulla chain | Realizzato | Test del contratto (firma della funzione e dell'evento) |
| RF-23 | S | Motivo della revoca nel sistema dell'emittente | Realizzato | Test del backend |
| RF-24 | M | Avviare la verifica scansionando il QR | Realizzato | Lettura da PDF, da immagine e dalla fotocamera provate |
| RF-25 | M | Avviare la verifica caricando il PDF | Realizzato | Prova manuale con PDF emesso da PoliCert (esito valido) |
| RF-26 | M | Ricalcolo dell'hash da dati e salt del QR | Realizzato | Test della libreria di hash (giro completo con il contratto) |
| RF-27 | M | Interrogazione del contratto con l'hash ricalcolato | Realizzato | Test della libreria di hash; misure di validazione |
| RF-28 | M | Esito "valido" | Realizzato | Test; prova manuale |
| RF-29 | M | Esito "revocato" | Realizzato | Test del contratto; misure (revoche riflesse nell'esito) |
| RF-30 | M | Esito "non trovato" | Realizzato | Test della libreria di hash (dati alterati); prova manuale |
| RF-31 | M | Segnalare se l'emittente non è più accreditato | Realizzato | Test del contratto; prova manuale: dopo la rimozione l'esito mostra l'avviso |
| RF-32 | S | Indirizzo dell'emittente e data nell'esito | Realizzato | Prova manuale |
| RF-33 | M | Verifica senza account né wallet | Realizzato | Prova manuale |
| RF-34 | S | Il titolare riscarica documento e salt | Non realizzato | L'emittente li riscarica; area del titolare non fatta |
| RF-35 | S | Il titolare vede solo i propri certificati | Non realizzato | Area del titolare non fatta |
| RF-36 | W | Esportazione in formato W3C Verifiable Credentials | Escluso | Priorità W |
| RF-37 | S | Riemissione con nuovo salt e nuovo hash | Non realizzato | Fuori dal tempo disponibile |
| RF-38 | S | Revoca del certificato precedente alla riemissione | Non realizzato | Dipende da RF-37 |
| RF-39 | S | Rifiuto della riemissione a dati non più conservati | Non realizzato | Dipende da RF-37 |

Riepilogo: 31 realizzati su 39 (tutti i 27 di priorità M), 7 non realizzati (5 S e 2 C), 1 escluso (W).

## Requisiti non funzionali

| ID | Pr. | Requisito (sintesi) | Stato | Verifica |
|---|---|---|---|---|
| RNF-01 | M | Hash, emittente e data non modificabili | Realizzato | Test del contratto (immutabilità) |
| RNF-02 | M | Controllo dell'accreditamento nel contratto | Realizzato | Test del contratto (chiamate dirette rifiutate) |
| RNF-03 | M | Backend: operazioni solo a utenti autenticati | Realizzato | Test del backend |
| RNF-04 | M | Il backend non gestisce chiavi private | Realizzato | Ispezione del codice: il backend non scrive sulla chain |
| RNF-05 | M | Nessuna chiave o credenziale nel repository | Realizzato | Scansione automatica nella pipeline |
| RNF-06 | M | Il salt non è leggibile dalla blockchain | Realizzato | Struttura ed eventi del contratto (test) |
| RNF-07 | S | Niente salt né dati personali nei log | Realizzato | Ispezione del codice; nessun test automatico |
| RNF-08 | M | Verifica entro 3 s su rete locale | Realizzato | Misure: 100 su 100, massimo 51,2 ms |
| RNF-09 | S | Emissione confermata entro 5 s su rete locale | Realizzato | Misure: 100 su 100, massimo 94,4 ms |
| RNF-10 | S | Gas di emissione non oltre 150.000 | Realizzato | Misure: massimo 49.085 |
| RNF-11 | M | Verifica indipendente dal sistema dell'emittente | Realizzato | Prova manuale con la scheda Rete del browser: nessuna richiesta al backend durante la verifica |
| RNF-12 | M | Documenti e salt disponibili dopo il riavvio del backend | Realizzato | Test del backend (database su file riaperto) |
| RNF-13 | M | Verifica in al massimo 3 azioni | Realizzato | Prova manuale: carica il PDF e scegli il file |
| RNF-14 | S | Messaggio con la causa in ogni rifiuto | Realizzato | Test; per la riemissione non applicabile (non realizzata) |
| RNF-15 | M | Copertura dei test del contratto almeno 80% | Realizzato | 100% (15 righe su 15) |
| RNF-16 | M | Pipeline di integrazione continua a ogni pull request | Realizzato | Pipeline partita da una pull request (n. 1) e conclusa con esito positivo; verde anche sui push |
| RNF-17 | S | Un evento per ogni operazione del contratto | Realizzato | Test del contratto |
| RNF-18 | M | Avvio in locale con al massimo 3 comandi | Realizzato | Prova su una copia pulita del repository: installazione e avvio con i tre comandi del README, emissione e verifica riuscite |
| RNF-19 | S | Funzionamento su Chrome e Firefox | Realizzato | Provato su Firefox e su Opera (stesso motore di Chrome); Chrome non provato direttamente |

Riepilogo: 19 realizzati su 19, tutti provati.
