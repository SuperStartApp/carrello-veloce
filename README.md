# SuPeR Business Orders · Business Experience 2.0

Branch di sviluppo `review/sbo-foundation`, base `ed396c4`. Ambiente esclusivamente locale. Non collegare la CLI a un progetto remoto. Usare dati sintetici e una macchina di sviluppo isolata.

## Avvio in PowerShell

Servono Docker Desktop, Node 24, npm e Supabase CLI 3.2.0. Chrome ed Edge sono necessari solo per i test browser. Le porte locali sono 58420–58422, 58424 e 3000. Non esporre in rete Docker, Mailpit o il server Next.

```powershell
npm.cmd ci
supabase start -x postgres-meta,studio,edge-runtime,storage-api,vector,logflare,realtime,supavisor,imgproxy | Out-Null
$local = supabase status -o json | ConvertFrom-Json
if ($local.API_URL -ne 'http://127.0.0.1:58421') { throw 'Stack errato' }
$env:SBO_ANON_KEY = $local.ANON_KEY
$env:SBO_SERVICE_KEY = $local.SERVICE_ROLE_KEY
```

Per uno stack fermo alla Foundation, prima dello start usare `supabase stop --project-id sbo-foundation-local` per ricaricare la configurazione senza eliminare i volumi. Lo stack di collaudo di questo workspace è già aggiornato. Non riapplicare gli script SQL. Su un database vuoto eseguire entrambi i comandi seguenti, su una Foundation ed396c4 solo il secondo. Non usare il login finché non è stato creato il controllo password di Business.

```powershell
Get-Content database/drafts/foundation.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
Get-Content database/drafts/business.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
```

## Verifica riproducibile

```powershell
Get-Content database/test.sql -Raw | docker exec -i supabase_db_sbo-foundation-local psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
supabase db advisors
node database/boundaries.mjs
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
node database/http.mjs --browser
node database/auth-limit.mjs
```

Gli advisor della CLI indicata usano lo stack locale per impostazione predefinita. Il test HTTP sulla porta 31876 include le prove browser solo con --browser. Usa profili temporanei, rimuove le aziende e le identità sintetiche e lascia email di prova in Mailpit, contatori temporanei e screenshot del catalogo nella cartella temporanea. Non condividere chiavi, PIN o link.

## Percorso demo

Dopo la build eseguire `node database/http.mjs --demo` in un terminale privato interattivo. Conserva una nuova azienda sintetica, un titolare anche operatore, due prodotti e un ordine. Usare le credenziali mostrate solo nel terminale. Avviare `npm.cmd run dev` nella stessa shell.

1. Nel [Control Center](http://localhost:3000/control) creare o selezionare un'azienda, impostare colore e logo HTTPS, gestire i ruoli e simulare la coda SBO Mail. Demo contrassegna l'azienda, senza copiarvi dati. Per il primo titolare scegliere il ruolo Titolare. Gli inviti accettano solo indirizzi sintetici @example.invalid. Gli utenti nuovi ricevono il link in [Mailpit](http://localhost:58424), quelli esistenti vengono associati direttamente.
2. Nello [Studio](http://localhost:3000/admin) creare prima una categoria. L'export Excel del catalogo contiene il modello e un foglio Categories per gli ID. Importare nuovi SKU, massimo 500 righe e 3 MB. Per availability usare available, unavailable o request. Verificare l'anteprima prima della conferma. Un errore invalida il lotto.
3. In Clienti scegliere Nuovo accesso. Il link è disponibile per WhatsApp senza il PIN. Non inviare il collegamento localhost a destinatari esterni. Reimposta PIN mantiene il link. Entrambe le operazioni revocano le sessioni precedenti.
4. Aprire il link in un altro profilo browser. Per riprendere la sessione usare la [home](http://localhost:3000/). Preferiti e carrello rimangono nel browser per cliente. Usare Resta connesso solo su un dispositivo personale.
5. Password dimenticata usa Mailpit, link monouso di 15 minuti e nuova password di almeno 12 caratteri. Gli operatori possono tornare a /control dopo il reset.

Consultare [stato](STATUS.md), [architettura](ARCHITECTURE.md), [database](DATABASE.md), [roadmap](ROADMAP.md) e [modifiche](CHANGELOG.md).
