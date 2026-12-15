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
