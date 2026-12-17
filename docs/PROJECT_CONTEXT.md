# SuPeR Business Orders · contesto operativo

Aggiornamento del 17 dicembre 2026. Leggere questo documento, [stato](../STATUS.md), [regole del repository](../AGENTS.md) e [roadmap](../ROADMAP.md) prima di intervenire. Per il codice Next.js consultare le guide della versione installata in node_modules/next/dist/docs. I documenti Foundation e Identity descrivono anche fasi storiche. Non usarli per ripetere migrazioni già applicate.

## Situazione da cui ripartire

**Produzione attiva con importatore Excel. Rilascio Catalog Experience 3.0 sospeso prima della migrazione.** Il team ha approvato il codice e subordinato il rilascio a backup cifrato di produzione, ripristino isolato e controlli positivi. Il test locale sintetico non soddisfa questi requisiti. Nessun deploy del catalogo finché non sono completati.

| Riferimento | Valore |
| --- | --- |
| Repository e ramo | SuperStartApp/carrello-veloce · review/sbo-ux-recovery |
| Vercel | super-business-orders · https://orders.superstart.it |
| Ultimo codice in produzione verificato | aa356194e12a95fce6a9cc30ca3e908397a7badb |
| Deployment attivo verificato | dpl_Huaav8kBRmaw56YtrqGQKMKm39m3 |
| Supabase ufficiale | SuPeR · cnwoqciqawlxfaakckfs |
| Sviluppo locale | Docker sbo-foundation-local · app 127.0.0.1:3000 · API 58421 · PostgreSQL 58422 · Mailpit 58424 |

Il codice pubblicato e la testa Git possono differire. Il commit cd99b26 registra il rilascio Excel. Per trovare la revisione del catalogo usare `git log -1 -- database/migrations/20261217_sbo_catalog.sql`. Prima del deploy verificare l’intero SHA da pubblicare. Nessuna modifica a main, ai database precedenti, a Todde, Vinciguerra o vb_. Non usare credenziali o dati reali in demo. Non includere nel repository configurazioni private, dump, token o link personali.

## Prodotto e architettura

SBO è l’evoluzione multi-azienda di Carrello Veloce per ordini B2B di distributori, grossisti e fornitori professionali. Priorità al riordino veloce da smartphone durante il servizio. Italiano e inglese, Poppins, rosso SuPeR e neutri, logo e colori personalizzabili per azienda, manifest PWA. Fatturazione, contabilità e pagamenti esclusi dall’MVP.

Next.js App Router, React, TypeScript e Supabase PostgreSQL/Auth. La UI usa app/portal.tsx e app/model.ts. Le richieste passano per app/api/sbo/route.ts e i moduli server adiacenti. Le chiamate Studio usano la sessione dell’attore e RLS. Le operazioni privilegiate sono limitate lato server. Le sessioni cliente sono distinte da Auth. Schema public per oggetti sbo_ esposti con grant espliciti e RLS, sbo_private per logiche interne, credenziali, sessioni e coda. Usare chiavi esterne composte con organization_id. Non fidarsi di ruolo, azienda, cliente o totali forniti dal browser. Vedere [architettura](../ARCHITECTURE.md) e [database](../DATABASE.md).

| Area | Autorizzazioni e moduli |
| --- | --- |
| Control Center · /control | Operatori esplicitamente autorizzati. Aziende, identità e accessi globali, attivazione e sospensione. Un operatore non riceve automaticamente l’accesso commerciale. |
| Business Studio · /admin | Titolare e amministratore gestiscono catalogo, prezzi, clienti, assegnazioni e ordini. Il titolare gestisce il team aziendale. Collaboratori limitati alle funzioni operative autorizzate, senza scritture sul catalogo. |
| Agent Studio · /admin | Agente in sola lettura. Clienti assegnati, condizioni, catalogo per cliente, ordini, indicatori ed export limitati al suo perimetro. |
| Portale cliente · / | Link personale e PIN a sei cifre. Ricerca, categorie, preferiti, abituali, carrello persistente separato per cliente, riordino, storico e PDF. |

Accessi interni tramite email e password, Google solo per account autorizzati. Link di attivazione monouso come prima scelta, password temporanea alternativa, durata prevista 24 ore. Verifica server, limitazione tentativi e revoca delle sessioni. Nessun TOTP o MFA obbligatoria. Il reset del PIN può mantenere il link e revoca le sessioni. Non recuperare o registrare PIN in chiaro. Gli invii reali restano disattivati, inclusi quelli di autenticazione gestiti dall’app. Mantenere SBO_MAIL_ENABLED, SBO_MAIL_AUTOMATIC_ENABLED e SBO_AUTH_MAIL_ENABLED a false, oltre al blocco di consegna nel codice. Resend e coda transazionale restano in simulazione. Nessuna modifica SMTP.

## Prezzi, ordini e Excel

Il prezzo specifico cliente/prodotto prevale. In sua assenza si applica al prezzo base lo sconto di listino della categoria più vicina, ereditato dagli antenati, poi lo sconto cliente. Arrotondamento a due decimali, imponibile, IVA per riga e totale. Minimo e multiplo sono distinti. Disponibilità su richiesta da confermare. Il server ricontrolla quantità, disponibilità e preventivo al checkout. In caso di variazione mostrare vecchio e nuovo prezzo. Ordine e snapshot sono transazionali, con chiave di idempotenza per azienda e cliente persistente al reload. Ricevuto → confermato → in preparazione → consegnato. Annullamento motivato consentito dai primi tre stati. Consegnato e annullato sono terminali. Export dagli snapshot. Storico aggiornato all’apertura, periodicamente, al ritorno e manualmente.

[Importatore in produzione](IMPORT-EXCEL.md) con ExcelJS, file xlsx da massimo 3 MB e 500 righe, anteprima e conferma esplicita, inserimento o aggiornamento per SKU normalizzato univoco nell’azienda. Blocchi atomici da 25 con conteggio confermato. In caso di interruzione verificare i blocchi incerti, poi ripetere l’anteprima. Non aumentare il timeout globale. Controllare le modifiche concorrenti prima di ripetere aggiornamenti.

[Catalog Experience in attesa](CATALOG-EXPERIENCE.md) aggiunge marchi per azienda e produttore facoltativo, assegnazione massiva, colonna brand facoltativa, immagini a sinistra, lista o gruppi, filtri e pagine da 12. Il prezzo effettivo positivo diventa requisito di visibilità anche nel carrello e in conferma. Solo allow_free esplicito autorizza zero per tutti i clienti del prodotto. I prodotti inattivi rimangono gestibili in Studio. Prima di applicare il DDL valutare quanti prodotti a zero oggi visibili cambierebbero comportamento, anche per effetto degli sconti.

## Migrazioni e sicurezza del rilascio

- Base storica locale in database/drafts, in ordine foundation, business, review, ux. Non riprodurre gli script sul progetto inizializzato.
- Identity 3.0 risulta già installata secondo il team. Anche 20261216_sbo_access_flags.sql e 20261216_sbo_import.sql risultano installate. Vedere [registro 3.0.1](RELEASE-3.0.1.md) e [registro Excel](IMPORT-EXCEL.md).
- Mastro riferisce 19 tabelle SBO con RLS su public e sbo_private tramite DaN. Tre policy prodotti in produzione. La demo ne ha anche una quarta per gli agenti. Non aggiungerla sul remoto. Non usare il vecchio ruolo sbo_preflight, gli script di backup Identity dimensionati per una base precedente, privilegi globali o eccezioni PostGIS.
- Unico nuovo file previsto [20261217_sbo_catalog.sql](../database/migrations/20261217_sbo_catalog.sql). Aggiunge sbo_brands, brand_id, active, allow_free e tre RPC. Modifica la funzione privata sbo_catalog, quindi il filtro prezzo diventa effettivo già con la vecchia UI. Non applicare in blocco tutte le migrazioni.

### Sequenza per riprendere la pubblicazione

1. Verificare riferimento esatto del progetto e abilitazioni dell’operatore. DaN è disponibile al Mastro. La disponibilità in una sessione non implica accesso in un’altra. Usare soltanto un canale DBA già autorizzato nel perimetro SBO.
2. Acquisire una copia coerente cifrata dei soli dati e oggetti SBO, con schema, funzioni, policy, privilegi, sequenze, dipendenze e manifest. Proteggere separatamente chiave e copia. Documentare il recupero delle identità Auth senza esportare credenziali. Verificare decrittazione e ripristino effettivo in PostgreSQL isolato, senza rete applicativa o invii. Confrontare conteggi e impronte prima e dopo, incluse assegnazioni, listini, ordini e snapshot. Registrare solo esiti aggregati.
3. Controllare [base Excel](../database/checks/import-release.sql) con installed e [catalogo](../database/checks/catalog-release.sql) con ready. Provare la migrazione sulla copia e verificare installed, grant, RLS e isolamento. Non usare test sintetici sul remoto. In caso di divergenza fermarsi e confrontare definizioni e privilegi.
4. Dopo le verifiche e la ripresa autorizzata, applicare solo il DDL del catalogo in transazione sul progetto ufficiale. Ripetere i controlli in sola lettura, confrontare colonne preesistenti e distinguere eventuali scritture legittime concorrenti. Nessuna ripetizione se già installed.
5. Creare da archivio Git pulito il deployment Vercel con promozione separata, verificare progetto, URL Supabase e flag email prima di promuovere. Verificare SHA e dominio. Eseguire `node database/checks/smoke.mjs --after-release`. Provare le quattro aree con autorizzazioni distinte, marchi, prezzo, carrello e anteprima Excel. Per prove di scrittura usare un’azienda sintetica autorizzata in isolamento. Nessun ordine reale o import nel catalogo commerciale per test.
6. In caso di errore applicativo ripromuovere l’ultimo deployment verificato senza eliminare colonne o associazioni. Se il problema riguarda il filtro SQL, il solo rollback Vercel non lo risolve. Bloccare la pubblicazione e concordare una correzione mirata con il DBA, preservando eventuali scritture successive al backup. Aggiornare questo registro e STATUS.md.

## Sviluppo e decisioni aperte

Seguire [README](../README.md) per ambiente e test. Non rieseguire Seed sulla demo esistente. Usare test SQL locali in rollback, database/boundaries.mjs, TypeScript, lint, build, database/demo.ps1 Test e database/catalog-visual.mjs. Registrare separatamente prove sintetiche e verifiche reali. Restano il collaudo con dispositivi fisici, la verifica del file commerciale originale, la politica di conservazione audit, il futuro invio controllato e l’eventuale raccolta ordini da agente con tracciabilità. Nessun invio o ampliamento di autorizzazioni implicito nel rilascio del catalogo.
