# Misure di validazione

Eseguite il 19/12/2026, 20:33:18 su rete locale Hardhat.
Ambiente: win32 10.0.26300, 12th Gen Intel(R) Core(TM) i7-1255U, Node v26.15.1.

## Esito rispetto ai requisiti

| Requisito | Misura | Esito |
|---|---|---|
| RNF-08 | Verifica entro 3 s: 100/100 | soddisfatto |
| RNF-09 | Emissione confermata entro 5 s: 100/100 | soddisfatto |
| RNF-10 | Gas massimo di un'emissione: 49085 (soglia 150000) | soddisfatto |
| Coerenza | Verifiche con esito sbagliato: 0; revoche non riflesse: 0 | soddisfatto |

## Tempi

| Operazione | Prove | Minimo | Mediana | Media | 95° percentile | Massimo |
|---|---|---|---|---|---|---|
| Verifica (dal contenuto del QR all'esito) | 100 | 27.4 ms | 32.8 ms | 33.4 ms | 37.6 ms | 51.2 ms |
| Emissione (invio e conferma) | 100 | 61.1 ms | 66.9 ms | 71.0 ms | 83.5 ms | 94.4 ms |
| Revoca (invio e conferma) | 10 | 64.7 ms | 66.2 ms | 72.5 ms | 83.2 ms | 83.2 ms |

## Gas

| Operazione | Prove | Minimo | Media | Massimo |
|---|---|---|---|---|
| Emissione | 100 | 49061 | 49084 | 49085 |
| Revoca | 10 | 31471 | 31481 | 31483 |

La verifica non comprende la lettura del QR dal PDF o dalla fotocamera.
