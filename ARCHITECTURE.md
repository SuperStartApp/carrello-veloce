# Identity & Access 3.0

Control Center e Team usano la stessa interfaccia IT/EN. Il server ricava l'attore dal JWT convalidato e controlla su PostgreSQL il ruolo effettivo prima delle chiamate amministrative. L'operatore gestisce account globali e assegnazioni. Il titolare agisce su admin, collaboratori e agenti della propria azienda. L'accesso cliente rimane separato con PIN e sessione dedicata. L'elenco amministrativo contiene solo utenti SBO, non l'intera directory Auth.

Il link monouso è il percorso principale. L'apertura rimuove il frammento dall'indirizzo e mostra solo il campo della nuova password. Il server verifica l'OTP al salvataggio, chiude le sessioni e richiede il login. Come alternativa l'operatore verifica identità ed email con un canale indipendente e consegna una password temporanea casuale. Il server ne conserva il digest, lo consuma con un aggiornamento condizionale e conferma l'email in Auth al completamento. Questa alternativa si basa sulla verifica dell'operatore. Non prova autonomamente il possesso della casella. Entrambe le credenziali scadono dopo 24 ore. Gli account pendenti scaduti possono richiedere un link nuovo con risposta neutra e limite per email. Nessuna autorizzazione è assegnata da Google. Auth e PostgreSQL non condividono una transazione. Se il salvataggio fallisce durante l'attivazione, il blocco dati resta attivo e l'operatore può riemettere l'accesso.

Auth gestisce invito e recupero. SBO Mail utilizza la coda transazionale per benvenuto ed eventi ordine. Il trasporto Resend manuale, disabilitato di default, è separato dagli invii Auth. Configurazione e rilascio in [RELEASE-3](docs/RELEASE-3.md).

## Riferimento precedente

# Architettura e audit

## Prima della Foundation

Le due dashboard duplicavano i collegamenti amministrativi. Il layout forniva navigazione senza autenticazione. Il client Supabase pubblico accedeva direttamente alle tabelle vb_. Categorie su due livelli con riordino per aggiornamenti separati, prodotti con foto e confezione, clienti con zona, agente e PIN leggibile. Lo slug derivava dai nomi e il PIN da Math.random. I listini sostituivano le righe con delete seguito da insert. Lo sconto sulla madre non veniva ereditato dal checkout.

Il portale scaricava cliente, PIN e catalogo prima della verifica React. Totali in virgola mobile, testata e righe separate, errore delle righe ignorato. Storico e PDF dipendevano dai prodotti correnti. La gestione ordini alternava tre stati e consentiva export Excel e PDF. Il filtro mensile ignorava l'anno. Layout, footer e font erano legati al singolo fornitore. Il codice originale resta nella storia Git. Nessuna verifica del catalogo di sistema remoto.

## Confini di fiducia

- Next.js App Router offre tre shell pubbliche senza dati, /, /admin e /control. Il componente condiviso usa Poppins locale, IT/EN, colore organizzazione e manifest. Nessuna cache offline dei dati privati.
- POST /api/sbo verifica Origin locale e JSON. Solo il server legge le due variabili SBO. L'endpoint Supabase è fissato al loopback. Nessun fallback alle variabili legacy. Risposte private senza cache, errori generici.
- Operatori, titolari, amministratori, collaboratori e agenti usano email verificata e password. Cookie Secure HttpOnly SameSite Strict. getUser verifica il JWT, il database ricontrolla la sessione Auth e i permessi. Il Control Center verifica sbo_operators sotto RLS prima di amministrare organizzazioni e membership con il client di servizio. Le query dello studio usano il JWT utente. Reset credenziali autorizzato nel route handler e affidato al servizio con FK composta.
- Cliente con link casuale da 256 bit nel frammento URL e PIN numerico. Il backend invia digest SHA-256 di link e token alle RPC riservate. bcrypt costo 11 sul PIN. Dopo cinque errori blocco di 15 minuti per link. Sessione di otto ore salvo autorizzazione esplicita del dispositivo. Logout, sospensione e rotazione invalidano le sessioni. Nessun recupero del PIN precedente.
- Considerare ostili carrello, identificativi, prezzi, ruolo dichiarato e retry concorrenti. Il server deriva il cliente dal token. Solo la funzione di checkout decide il totale. La conferma verifica la versione delle condizioni economiche. Prima del rilascio valutare limiti per IP, segreto aggiuntivo per i PIN, prestazioni su cataloghi estesi e monitoraggio.

## Persistenza e recupero

Senza consenso alla persistenza, il browser riceve un cookie di sessione. Il JWT del personale scade dopo 15 minuti, la sessione cliente dopo otto ore. Con consenso, il cookie del personale contiene anche il refresh token, ruotato da Supabase al rinnovo. RLS limita la validità a 30 giorni dalla creazione della sessione Auth. Il cliente riceve un token opaco con scadenza nel database a 30 giorni. L'autorizzazione del dispositivo consiste nella scelta esplicita al login, senza identificazione hardware o elenco remoto dei dispositivi.

Le richieste di recupero hanno risposta generica. Il link contiene il token nel frammento, rimosso dalla barra degli indirizzi. Il backend verifica il token di recupero, aggiorna la password e richiede il logout globale. Mailpit è riservato ai test locali e contiene link sensibili. Non esporlo in rete.

## Business Experience 2.0

- app/portal.tsx gestisce sessione e lingua. Control Center amministra aziende e team. Il backend limita inviti a example.invalid, risolve identità esistenti e usa Mailpit per quelle nuove. Un operatore non riceve una membership implicita. La creazione azienda e l'assegnazione del titolare sono due azioni. Prima di assegnare un titolare l'azienda resta amministrabile dal Control Center.
- Studio e Shop chiedono 12 prodotti alla volta con filtri server e conteggio. Le risposte obsolete vengono scartate. Il carrello recupera le proprie righe anche fuori pagina. Storico, selettore prezzi e export possono ancora caricare insiemi completi. ExcelJS condivide il validatore con la route. Il database ricontrolla SKU e categorie alla conferma. Gli export ordini usano snapshot e riportano l'eventuale motivo di annullamento.
- Shop conserva preferiti, identificativi, quantità, imponibile unitario e aliquota per confronto, versioni e chiave di retry nel localStorage per azienda e cliente. Nessun PIN, token di sessione o anagrafica nel carrello. Il logout conserva i carrelli su quel browser. Non c'è sincronizzazione fra dispositivi. Lo storico riconcilia la chiave dopo un reload. Il service worker non salva risposte private. Manifest, icone e pagina di errore di rete preparano l'installazione, senza ordini offline.
- SBO Mail usa eventi transazionali per stato. Il Control Center avvia la simulazione per azienda. app/api/sbo/mail.ts prepara sul server il formato Resend con chiave di idempotenza e mittente sintetico. Nessun trasporto, chiave Resend o chiamata esterna. Il destinatario deriva dall'email cliente e può mancare. Gli inviti e il recupero password sono flussi Auth distinti.
- Il limite Next per email normalizzata resta attivo. Il controllo password aggiuntivo di Supabase Auth locale applica un blocco anche saltando Next, per identità verificata da Auth. Cinque errori nella finestra di 15 minuti bloccano l'accesso fino alla sua fine. Il blocco non disconnette dispositivi già autorizzati. Per indirizzi inesistenti e attacchi distribuiti occorrono ulteriori limiti di rete.
