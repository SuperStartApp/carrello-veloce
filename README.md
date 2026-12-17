# SuPeR Business Orders · Identity & Access 3.0

Per riprendere il progetto partire da [PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) e [STATUS.md](STATUS.md). Catalog Experience è in attesa di backup cifrato di produzione e prova di ripristino. Le procedure Identity sottostanti sono riferimenti storici per ambienti già inizializzati.

Branch di sviluppo `review/sbo-ux-recovery`. Consultare [procedura di rilascio, backup, rollback e configurazione](docs/RELEASE-3.md) prima di intervenire. Per il collaudo usare solo Docker locale. La demo conserva le modifiche apportate manualmente.


Per email e attivazione seguire [i template Supabase](docs/AUTH-TEMPLATES.md). Per la compatibilità usare [la query in sola lettura](database/checks/identity-preflight.sql). Il test aggiuntivo `node database/activation.mjs` richiede la demo locale attiva, Mailpit e la chiave di servizio locale in ambiente. Usa un indirizzo sintetico, poi elimina l’utente di prova.

## Collaudo di Daniele

Nello stack già configurato aprire PowerShell privato nella radice ed eseguire `powershell.exe -NoProfile -File database/demo.ps1 Access`. Il comando mostra i collegamenti e gli accessi iniziali. Non redirigere l'output. Usare profili distinti o uscire prima di cambiare ruolo. Dopo un reset manuale il segreto iniziale non è più valido. Seed non ripristina le password o i PIN cambiati.

- Control Center mostra l'azienda dimostrativa. Il titolare vede 10 clienti e l'agente ne vede 5.
- In Studio esportare il catalogo filtrato, modificare una copia e scegliere aggiornamento SKU. L'inserimento richiede codici nuovi. Verificare anteprima, prezzo precedente e conferma. Un errore invalida il lotto. Massimo 500 righe, 3 MB. Il foglio Categories riporta gli ID.
- Nel negozio cercare SD-002 e verificare la disponibilità da confermare. Per il confronto prezzi mettere in carrello un articolo senza prezzo personalizzato, modificarne il prezzo in Studio e inviare. Verificare prima e dopo, aggiornare e inviare nuovamente. Annullare da Studio specificando il motivo e controllare il PDF.
- Non spedire link, inviti o email reali. Mailpit resta locale. Le azioni manuali modificano la demo.

## Preparazione da zero in PowerShell su Windows

Servono Docker Desktop, Node 24, npm e Supabase CLI 3.2.0. Chrome ed Edge sono necessari solo per i test browser. Le porte locali sono 58420–58422, 58424 e 3000. Non esporre in rete Docker, Mailpit o il server Next.

```powershell
npm.cmd ci
docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 sbo-review-loopback
supabase start --network-id sbo-review-loopback -x postgres-meta,studio,edge-runtime,storage-api,vector,logflare,realtime,supavisor,imgproxy | Out-Null
node database/loopback.mjs
```

Solo su macchina isolata dalla LAN durante la prima configurazione. La CLI può aprire porte su tutte le interfacce anche con il bridge dedicato. Il correttivo Windows ricrea solo i container del progetto con porte pubblicate, conservando i volumi e i precedenti container spenti. Non riavviare le copie. Ricontrollare i binding dopo ogni riavvio dello stack. Su database vuoto eseguire i cinque script una volta, in sequenza. Da 2.2 applicare solo la migrazione 3.0. Sullo stack già aggiornato saltare il DDL.

```powershell
Get-Content database/drafts/foundation.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
Get-Content database/drafts/business.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
Get-Content database/drafts/review.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
Get-Content database/drafts/ux.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -q
Get-Content database/migrations/20261216_identity.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -q
Get-Content database/migrations/20261216_sbo_import.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -q
Get-Content database/migrations/20261217_sbo_catalog.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -q
npm.cmd run build
powershell.exe -NoProfile -File database/demo.ps1 Seed
powershell.exe -NoProfile -File database/demo.ps1 Start
powershell.exe -NoProfile -File database/demo.ps1 Check
```

Seed è ripetibile e preserva i dati esistenti. Il materiale di accesso è protetto da Windows DPAPI nel profilo locale in SBO-Review-21. Conservare il profilo. Start richiede la porta libera e stampa il PID. Check verifica i conteggi della demo iniziale e richiede Chrome.

## Verifica riproducibile

```powershell
Get-Content database/test.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
supabase db advisors
node database/boundaries.mjs
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
powershell.exe -NoProfile -File database/demo.ps1 Test
```

Gli advisor della CLI indicata usano lo stack locale per impostazione predefinita. Il test HTTP sulla porta 31876 include le prove browser solo con --browser. Usa profili temporanei, rimuove le aziende e le identità sintetiche e lascia email di prova in Mailpit, contatori temporanei e screenshot del catalogo nella cartella temporanea. Non condividere chiavi, PIN o link.

Consultare [stato](STATUS.md), [architettura](ARCHITECTURE.md), [database](DATABASE.md), [roadmap](ROADMAP.md) e [modifiche](CHANGELOG.md).
