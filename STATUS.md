# SBO · 17 dicembre 2026

**Catalog Experience 3.0 approvato, rilascio sospeso prima della migrazione.** [Contesto per il passaggio di consegne](docs/PROJECT_CONTEXT.md) e [procedura catalogo](docs/CATALOG-EXPERIENCE.md). Il backup cifrato di produzione e il ripristino su copia isolata mancano. Non applicare il nuovo DDL e non promuovere la build finché le verifiche non sono concluse.

Vercel ha confermato sul dominio orders.superstart.it il commit aa35619, deployment dpl_Huaav8kBRmaw56YtrqGQKMKm39m3 READY. Smoke pubblico sulla versione Excel esistente superato con admin e authMode 200, control, studio, portal e directory anonimi 403. Nessun test autenticato della nuova versione in produzione.

Mastro ha confermato tramite DaN il progetto SuPeR cnwoqciqawlxfaakckfs e 19 tabelle SBO con RLS. I tre collegamenti di questa sessione negano l’accesso e la CLI non elenca il progetto. Nei percorsi verificati è stato trovato soltanto il vecchio profilo sbo_preflight, escluso dall’uso. Nessuna modifica remota SQL. Verifiche finali locali positive anche con le tre policy prodotti simulate in rollback, postflight installed locale, TypeScript, ESLint e controllo legacy.

## Registro storico · SBO 3.0.1 · Customer Experience & UX Polish

**Pubblicata il 16 dicembre 2026** su [orders.superstart.it](https://orders.superstart.it). Commit `1187d634b9b4fdeb83e02576ef2836f64141ea77`, deployment Vercel `dpl_9uLYASjsXBexirNmRWcL9dogmcx2` verificato sul dominio. Superati 12 controlli HTTP distinti. Posta disattivata, nessun accesso effettuato con le credenziali di Bar Aurora.

Base di sviluppo `4c7b6e77f85fae0774874317a22dc8a12b71af3d` su review/sbo-ux-recovery. Il team riferisce Identity 3.0 in produzione con preflight 10/10, verifica successiva 9/9, backup e ripristino, accesso di entrambi gli operatori, password e Google. Nessuna nuova verifica autenticata sul remoto da questa sessione. Invii disabilitati.

[Note 3.0.1 e procedura di verifica](docs/RELEASE-3.0.1.md). Sono preservati la consegna manuale e il test del portale introdotti nel commit di partenza. La revisione dei privilegi PUBLIC ha escluso il ruolo temporaneo sul progetto. La procedura DBA offline resta un riferimento per la base precedente alla 3.0.

Esito locale 3.0.1 positivo su PostgreSQL, HTTP, Chrome, Edge, TypeScript, ESLint e build. Vedi [anteprima mobile con dati sintetici](docs/sbo-catalog-301.png).

La funzione [sbo_access_flags](database/migrations/20261216_sbo_access_flags.sql) è installata anche sul progetto dedicato secondo la conferma di Mastro, con due esiti `true | installed`. Il confronto locale delle 19 tabelle SBO prima e dopo la migrazione ha dato impronte identiche. Il [controllo mirato](database/checks/customer-access-release.sql) restituisce `true | installed` in locale. Il controllo generale Identity sulla demo restituisce 8/9. Dopo la suite risultano due utenti attivi senza record in sbo_accounts, entrambi contrassegnati come demo. Nessuna modifica correttiva automatica a tali utenti.

## Archivio · Identity & Access 3.0

Il ramo review/sbo-ux-recovery è stato sincronizzato in fast-forward da 3204fed a f834f27. Il cambiamento remoto riguarda il pulsante Google in portal.tsx e globals.css. La consegna 3.0 è destinata al ramo di revisione. La modifica preesistente a .gitignore è conservata. Nessun deploy o intervento sui database remoti. La dichiarazione sul funzionamento online non è stata verificata in produzione.

## Revisione attivazione · 24 ore

- Il link email monouso è il percorso principale. La password temporanea è alternativa e richiede consegna verificata dall’operatore. Consultare [template e parametri](docs/AUTH-TEMPLATES.md).
- Auth locale verificato con OTP a 86400 secondi. Hash dei due template montati in Kong corrispondenti ai file del repository. Scadenza simulata su fixture, controllo della durata registrata e riuso respinto. Nessuna attesa reale di 24 ore.
- Mailpit e Chrome hanno verificato la riemissione per un invito mai confermato, il salvataggio della password e il rifiuto del vecchio link. La prova dopo reset temporaneo ha inizialmente ricevuto HTTP 429 perché il tempo del provider non era avanzato con la scadenza simulata. Ripetuta rispettando il limite reale con esito positivo. Controllati anche i 16 profili demo locali, SQL/RLS con rollback, TypeScript, lint, build e regressione browser.
- Il connettore Supabase ha negato l'accesso in lettura ai metadati remoti. La [query di compatibilità](database/checks/identity-preflight.sql) è stata provata sul database locale già aggiornato. Nove prerequisiti soddisfatti e controllo di assenza degli oggetti 3.0 correttamente negativo. Compatibilità remota da verificare prima di procedere. Nessuna migrazione o distribuzione eseguita in questa revisione.

## Verifiche locali

- PostgreSQL con RLS sullo stack sbo-foundation-local. Prove con utenti sintetici, account pendenti, scaduti e sospesi, sessioni revocate, accesso OAuth senza autorizzazione, ruoli e isolamento. Installazione, rollback e riapplicazione su schemi temporanei nella stessa transazione. Backup locale delle tabelle SBO protetto con DPAPI e controllo di decifratura.
- La demo ha conservato 150 prodotti, 10 acquirenti, 3 listini e 50 ordini. Accessi professionali controllati via HTTP per operatore, titolare, due agenti con clienti distinti, amministratore e collaboratore. Tutti i dieci accessi cliente sono stati verificati con link e PIN. Il collaudo cliente su Chrome ha verificato ricerca e paginazione.
- HTTP locale con Mailpit, attivazione con link monouso oppure password temporanea, riuso del link respinto, team e revoca. Percorso ordine da catalogo a consegna e annullamento su fixture separate. Verificati anche la stessa identità con due ruoli in aziende distinte, diniego di escalation, reset con token Auth diretto senza lettura delle membership, limitazione dopo cinque tentativi errati, ultimo operatore, doppia presa in carico respinta e download PDF in anteprima via HTTP. Nessuna spedizione esterna.
- Chrome ed Edge headless, mobile 375 × 812 e desktop 1280 × 850. Ricerca della directory, Control Center, Studio, catalogo cliente, carrello, download e installabilità. Il test Google simula solo la risposta authMode e verifica il pulsante e il percorso di avvio. Nessun OAuth reale.
- Verificati TypeScript, lint, build e controllo statico. Quest'ultimo accetta il solo URL Supabase del progetto autorizzato nel codice server e include migrazioni e rollback.

Il controllo di avvio basato su quattro secondi ha dato un falso negativo. Verificato il processo in ascolto sul solo loopback e completato Check. Lo script ora attende la porta del processo specifico. Ripetuti da fermo Start e Check con esito positivo sul solo loopback.

## Prima di qualsiasi rilascio

Confermare le identità Google effettive, il funzionamento di OAuth e SMTP, i privilegi remoti e il ripristino completo in staging. Non eseguiti invii Resend, prove su telefoni fisici, test di durata o di carico. Il trasporto manuale è disabilitato. Nessun worker automatico attivo. Vedere [procedura di rilascio](docs/RELEASE-3.md).

## Storico locale precedente

# Demo & UX Review 2.1 · 15 dicembre 2026

Base 1188bc2. Stack locale attivo al collaudo, accessi separati in PowerShell privato. Demo SuPeR Distribuzione — Beverage & Food Service con 150 articoli, 2 radici e 15 famiglie, 10 clienti, 2 agenti, 3 listini, 6 sconti di categoria, 20 prezzi dedicati e 50 ordini su cinque stati. Seed ripetuto a conteggi invariati. Mantiene le modifiche manuali. Un solo cliente ha il link iniziale. Il titolare può abilitare gli altri.

- SQL verificato sullo stack e su schemi temporanei con i tre script e rollback. Incluse transizioni, motivo obbligatorio e controlli Foundation. HTTP verificato con import atomico, aggiornamento SKU, anteprima senza scritture, annullamento e storico. Test di limitazione Auth diretto eseguito con identità temporanea.
- Chrome ed Edge headless, viewport touch 375 × 812 e Studio 1280 × 850. Ricerca, reload, riordino, PDF, Excel con anteprima e conferma nelle due modalità, isolamento e Control Center. Chrome ha anche verificato il confronto dopo un cambio del prezzo in fase di invio. Nessun errore di installabilità segnalato. Verificati i quattro accessi via HTTP sulla demo persistente e in Chrome mobile il portale cliente, il cambio pagina e la ricerca di un articolo su richiesta.
- TypeScript, ESLint, build Next e verifica statica dei riferimenti legacy eseguiti. Nessun test di carico o installazione fisica. Il catalogo cliente calcola i prezzi sul server prima di paginare. Misurare il costo su volumi maggiori.
- La CLI esponeva le porte Docker su tutte le interfacce. Prima del seed i tre container interessati sono stati ricreati con binding esplicito di loopback e controllati anche dall'interfaccia LAN. Copie di sicurezza ferme. Il terminale di accesso non salva output nel repository.

## Storico Business Experience 2.0

Revisione sul branch review/sbo-foundation a partire da ed396c4. Foundation accettata come base di sviluppo. Nessun merge, rilascio, collegamento al database remoto o modifica a Todde e vb_. Stack sbo-foundation-local con PostgreSQL 17, Supabase CLI 3.2.0, Auth, PostgREST, Kong e Mailpit. Solo dati sintetici.

## Risultati effettivi

- SQL superato sullo stack e su schemi vuoti temporanei con Foundation e Business in sequenza, rollback finale. Verificati anonimato, sessioni, isolamento tenant, agenti assegnati, FK, privilegi, PIN, sospensione e revoca, prezzi personalizzati ed ereditati, IVA, anti-manomissione, rollback, snapshot, idempotenza e consumo unico della coda. Tutte le 25 combinazioni di stato testate, sei consentite. Advisor locali con zero risultati al livello predefinito.
- HTTP superato attraverso la build Next. Provati creazione, modifica e sospensione azienda, invito e attivazione del titolare via Mailpit, protezione ultimo owner, accessi incrociati negati, ruoli, refresh, dispositivi cliente separati, reset PIN, recupero password e revoca. Verificati lotto Excel duplicato respinto interamente, lotto valido, variazione prezzo senza ordine, due richieste concorrenti con un solo ordine, IVA, stato ed eventi simulati.
- Browser reali in modalità headless con profili temporanei ordinari. Chrome 159.0.8154.58 ed Edge 159.0.4402.55, viewport touch 375 × 812 e ridimensionamento Studio a 1280 × 850. Controllati accesso, ricerca, preferito, carrello dopo reload, invio, ripristino artificiale di un carrello già inviato, storico, download PDF, riordino, profilo isolato, login Studio, anteprima Excel con duplicati, import valido di 13 articoli, pagina successiva, export Excel ordini e apertura del Control Center. Assenza di overflow orizzontale nelle viste controllate. Service worker pronto e nessun errore di installabilità riportato da Page.getInstallabilityErrors in entrambi i browser.
- Auth diretto locale verificato con un account temporaneo. Accesso valido, cinque errori con password sintetica errata e successivo rifiuto della password corretta con HTTP 400. La prima prova di 35 login validi non aveva prodotto 429. Il controllo aggiunto blocca gli errori per account, non il volume complessivo di accessi. Nessun limite di rete globale dimostrato.
- TypeScript, ESLint e build Next.js 16.2.6 superati. Controllo statico su app, JavaScript pubblico e DDL senza riferimenti legacy. Non è un audit di un database remoto.

## Problemi incontrati

La fixture iniziale tentava di declassare l'unico titolare. Il database lo ha impedito. La prova ruoli ora parte con un admin. Chromium in incognito rifiutava la verifica PWA, ripetuta su profili ordinari. La creazione del file Excel di test con spliceRows lasciava righe esistenti, sostituita con una cartella nuova. Il limite configurato inizialmente nella CLI non era esposto dal container Auth. Ora un hook locale verifica gli errori sul percorso diretto.

## Verifiche e decisioni aperte

Non eseguite installazione nel sistema operativo, prove su telefoni fisici, Safari, Firefox, carico prolungato, prove di durata reale di 30 giorni o invio esterno. I preferiti e i carrelli sono locali al browser. Il caricamento immagini è predisposto nello schema, senza storage attivo. Le immagini da URL sono visualizzate dal browser. WhatsApp apre una bozza su azione dell'utente, il link locale non è raggiungibile da altri dispositivi. Resend è solo simulato. Vedere ROADMAP.md per i passaggi prima di un eventuale rilascio.
