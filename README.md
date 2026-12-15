# SuPeR Business Orders · Foundation 1.0

Prototipo B2B multi-azienda sul branch `review/sbo-foundation`. Funziona solo in locale. Non collegare il progetto a Supabase remoto. Nessuna migrazione di clienti o dati legacy.

## Avvio in PowerShell

Servono Docker Desktop, Node 24, npm e Supabase CLI 3.2.0. Usare un computer di sviluppo isolato, senza esporre le porte Docker in rete. Il progetto usa le porte 58420–58422 e 58424 (Mailpit). Eseguire dalla radice.

```powershell
npm.cmd ci
supabase start -x postgres-meta,studio,edge-runtime,storage-api,vector,logflare,realtime,supavisor,imgproxy | Out-Null
$local = supabase status -o json | ConvertFrom-Json
if ($local.API_URL -ne 'http://127.0.0.1:58421') { throw 'Stack errato' }
$env:SBO_ANON_KEY = $local.ANON_KEY
$env:SBO_SERVICE_KEY = $local.SERVICE_ROLE_KEY
```

Solo alla prima inizializzazione di uno stack vuoto, caricare la bozza. Lo stack utilizzato per il collaudo ha già lo schema.

```powershell
Get-Content database/drafts/foundation.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
```

## Verifica e demo

```powershell
Get-Content database/test.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
supabase db advisors
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run test:http
```

Con questa CLI gli advisor usano lo stack locale per impostazione predefinita. Il test HTTP usa la porta 31876, verifica anche il recupero tramite Mailpit e rimuove il proprio utente e la propria azienda al termine. I messaggi sintetici restano nella casella locale. Non stampare o salvare le chiavi dello stack.

Per conservare una demo sintetica eseguire separatamente `node database/http.mjs --demo` in un terminale privato interattivo. Ogni esecuzione crea un nuovo proprietario e una nuova azienda. Lo stesso account sintetico riceve anche il ruolo operatore per la demo. Usare email e password mostrate solo nel terminale. Non condividere l'output. Avviare `npm.cmd run dev` nella stessa shell e visitare [lo studio](http://localhost:3000/admin). In Clienti scegliere Nuovo accesso, copiare il link personale e il PIN dalla finestra monouso. Aprire il link in un altro profilo browser. Usare localhost per i cookie Secure. Il link viene rimosso dalla barra al caricamento, riaprirlo dopo il logout.

Consultare [stato](STATUS.md), [architettura](ARCHITECTURE.md), [database](DATABASE.md), [roadmap](ROADMAP.md) e [modifiche](CHANGELOG.md).

## Accesso e recupero

- [Control Center](http://localhost:3000/control) per operatori esplicitamente autorizzati. Mostra nome e stato delle aziende.
- [Studio](http://localhost:3000/admin) per titolari, amministratori, collaboratori e agenti. Accesso con email e password, senza applicazioni aggiuntive. Gli agenti in attesa di assegnazione non vedono dati commerciali.
- Selezionare **Password dimenticata** e aprire il messaggio in [Mailpit locale](http://localhost:58424). Il link monouso scade dopo 15 minuti. Scegliere una password di almeno 12 caratteri e accedere nuovamente. Il link conduce a /admin anche per gli operatori, che possono poi tornare a /control.
- Per i clienti, **Nuovo accesso** sostituisce sia il link sia il PIN. **Reimposta PIN** mantiene il link esistente. Entrambe le azioni revocano le sessioni precedenti.
- Selezionare **Resta connesso** solo su un dispositivo personale. Per riprendere la sessione cliente usare la home senza frammento. Riaprire un link personale avvia un nuovo accesso. Usare **Esci** prima di cedere il dispositivo.
