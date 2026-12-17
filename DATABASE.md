# Database · SBO 3.0.1

## Catalog Experience 3.0 · installata in produzione il 17 dicembre 2026

[Schema, sicurezza e procedura di verifica](docs/CATALOG-EXPERIENCE.md). La migrazione 20261217_sbo_catalog.sql segue quella Excel e aggiunge sbo_brands, la FK composta e i campi prodotto brand_id, active e allow_free. Le nuove funzioni sbo_catalog_page, sbo_assign_brands e sbo_import_catalog mantengono le API precedenti. Il filtro del prezzo effettivo è centralizzato in sbo_private.sbo_catalog.

## Produzione

La [correzione Excel](docs/IMPORT-EXCEL.md) è in produzione. Mastro ha confermato la migrazione della RPC e delle tre policy prodotti con postflight installed. Non ripetere la migrazione.

Su una base Identity 3.0 già installata applicare, solo dopo autorizzazione, [20261216_sbo_access_flags.sql](database/migrations/20261216_sbo_access_flags.sql). La funzione restituisce esclusivamente gli stati booleani delle credenziali per clienti dell'azienda richiesta. Il server fornisce l'attore verificato. Il ruolo service_role è il solo ruolo applicativo con EXECUTE. I grant sulle tabelle e le policy esistenti non cambiano. Seguire la [procedura mirata](docs/RELEASE-3.0.1.md) e il [controllo read only](database/checks/customer-access-release.sql).

## Identity & Access 3.0

Dopo ux.sql applicare una volta database/migrations/20261216_identity.sql. sbo_accounts conserva lo stato globale, la versione dell'attivazione, il consenso Google, il termine di revoca e il digest SHA-256 di un segreto casuale da 192 bit. sbo_audit conserva attore, operazione, destinatario, azienda e data. Entrambe le tabelle sono protette da RLS, senza grant anon o authenticated. La lettura avviene mediante azioni server verificate. Gli acquirenti rimangono in sbo_clients senza membership professionale.

La validità iniziale di expires_at è di 24 ore. La riemissione ruota version, azzera il digest precedente e aggiorna la soglia di revoca. sbo_attempt limita le richieste a cinque per azione e indirizzo normalizzato nella finestra di 15 minuti. Il cambio di flusso non richiede DDL aggiuntivo rispetto alla migrazione 3.0 già preparata.

sbo_identity verifica sessione viva, indirizzo confermato, AMR password oppure OAuth Google esplicitamente autorizzato, sospensione, attivazione e data di creazione della sessione. Le identità Google già verificate con email coincidente e autorizzazioni attive sono conservate al passaggio. I nuovi collegamenti Google non assegnano diritti. La membership è specifica dell'azienda. Le scritture dirette dei team con JWT utente sono disabilitate. Il trigger sbo_guard_access integra la protezione del titolare e dell'operatore. Le sospensioni globali revocano i dati SBO anche dopo riattivazione per le vecchie sessioni.

sbo_private.sbo_mail mantiene l'unicità degli eventi ordine e aggiunge welcome per account e azienda. sbo_outbox è riservata al servizio. La presa in carico con lock di riga consente una sola transizione da queued a sending. Gli esiti sent e failed e la simulazione sono distinti. La posta pregressa va riconciliata prima del rilascio.

## Riferimento precedente

# Database SBO · Business Experience 2.0

Applicare una volta foundation.sql, business.sql e review.sql in database/drafts sul solo stack locale. Il secondo script estende la base ed396c4. I tre script sono transazionali. Review estende 1188bc2. Il trigger sbo_z_cancel richiede una motivazione non vuota di massimo 500 caratteri e impedisce modifiche dopo annullamento. Nessun riempimento retroattivo. sbo_search e sbo_import operano sotto RLS. L'importazione serializza i lotti per azienda, mantiene gli ID in aggiornamento e non scrive in anteprima. Le modifiche concorrenti tra anteprima e conferma non sono versionate. sbo_shop_page è riservata al servizio e deriva cliente e azienda dalla sessione. Nessun DDL di produzione autorizzato.

## Dati e permessi

| Oggetti con prefisso sbo_ | Regole |
| --- | --- |
| organizations, operators | Un operatore attivo può amministrare aziende, demo e team tramite il server. Nessun diritto automatico sugli ordini. La sospensione impedisce accessi aziendali e revoca le sessioni cliente. |
| profiles, memberships | Profilo personale e membership per azienda e utente. Il cambio di ruolo o la disattivazione non può rimuovere l'ultimo owner attivo. |
| clients | Anagrafica, contatti, listino e agente nella stessa azienda. Un agente attivo vede solo i clienti assegnati. La perdita del ruolo rimuove le assegnazioni. |
| categories, products | Albero senza cicli. SKU univoco a parità di azienda ignorando spazi esterni e maiuscole. Confezione, unità, IVA, URL HTTPS, campo image_path riservato al futuro upload. |
| price_lists, discounts, prices | Listino condiviso o dedicato, sconto per categoria e override cliente/prodotto. |
| orders, lines | Chiave univoca azienda/cliente/richiesta, righe immutabili via API. I vecchi ordini mantengono il totale con IVA zero e i dati storici mancanti non vengono inventati. |
| sbo_private | Credenziali, sessioni, contatori e coda mail protetti da RLS. Nessuna lettura diretta per utenti applicativi. |

Owner e admin gestiscono cataloghi, anagrafiche e listini. Staff legge e avanza gli ordini. Le query aziendali usano JWT utente. Le funzioni riservate al servizio richiedono chiavi server. La funzione privata sbo_identity verifica email confermata, sessione Auth, blocchi e durata massima. L'hook sbo_password_check è riservato al ruolo Auth locale. Il contatore per UUID è distinto da quello per azione ed email della rotta Next.

## Regole economiche

Prezzo personalizzato finale imponibile se presente. Altrimenti base × (1 − sconto categoria / 100) × (1 − sconto cliente / 100). Si usa la categoria più vicina, zero esplicito interrompe l'ereditarietà. Arrotondamento numeric a due decimali per unità. Imponibile riga uguale a prezzo unitario per quantità. IVA arrotondata per riga e poi sommata. EUR. Aliquota configurabile per articolo, predefinita a zero.

Minimo e multiplo sono indipendenti. Minimo 5 e multiplo 3 consentono 6, 9, 12. Disponibile e su richiesta sono ordinabili, con indicazione nello snapshot. Nessuna prenotazione delle scorte.

Il portale accetta da 1 a 200 prodotti distinti con id, quantity e quote. Massimo 100000 unità per riga. La versione delle condizioni è legata ad azienda, cliente, prodotto, SKU, confezione, unità, prezzo, IVA e disponibilità su richiesta. Serve solo a rilevare variazioni. Il server determina tutti gli importi. Se cambia la versione il checkout restituisce changed senza scrivere. Un retry identico restituisce l'ordine esistente prima di rivalutare i prezzi. Una chiave con carrello diverso viene respinta.

## Stati e coda

| Stato | Destinazioni consentite |
| --- | --- |
| Ricevuto | Confermato, annullato |
| Confermato | In preparazione, annullato |
| In preparazione | Consegnato, annullato |
| Consegnato, annullato | Nessuna |

Un trigger controlla le transizioni. Un secondo trigger inserisce nella stessa transazione un evento per azienda, ordine e stato. La simulazione acquisisce fino a 50 righe per azienda con SKIP LOCKED. La chiave primaria impedisce duplicati. La simulazione registra il consumo, senza conferma di consegna o chiamate di rete.
