# Catalog Experience 3.0 · produzione del 17 dicembre 2026

## Registro del rilascio

Il profilo CLI dedicato a DaN ha restituito SuPeR, cnwoqciqawlxfaakckfs, ACTIVE_HEALTHY in eu-west-1. Nessun link del repository o cambio del profilo predefinito. Il ruolo in sola lettura ha confermato copertura completa delle 19 tabelle SBO, tutte con RLS. Privilegi DBA verificati separatamente. Nessun utilizzo del vecchio profilo preflight.

Backup alle 10:34:39 UTC in una singola lettura coerente. Dati delle 19 tabelle, definizioni, vincoli, indici, trigger, policy, privilegi e 29 funzioni SBO. Cifratura Windows DPAPI CurrentUser fuori dal repository. La decifratura dipende dal profilo Windows e dalle relative chiavi. Il verificatore privato richiede il checkout b4ccce9 e Docker Desktop. Il backup esclude password e identità del provider Auth, Storage, configurazioni e altri progetti. Per il recupero completo di Auth serve la procedura del provider.

Ripristino effettivo su PostgreSQL 17.12 in container temporaneo senza rete, con filesystem dati in memoria e riferimenti Auth minimi. Verificate le impronte di schema e privilegi, i conteggi e gli hash SHA-256 di tutte le tabelle. Migrazione e test sintetici sul clone superati con isolamento, checkout, prezzi e RLS. Nessuna combinazione visibile a zero per i clienti attivi prima del DDL. Numero di combinazioni a prezzo positivo invariato.

Preflight remoto Excel installed, catalogo ready. Applicato il solo file 20261217_sbo_catalog.sql. PowerShell ha riportato un errore sul messaggio di destinazione della CLI. Il controllo indipendente ha confermato installed senza ritentare la migrazione. Ora 20 tabelle con RLS e 32 funzioni SBO. Impronta delle definizioni e dei privilegi coincidente con il clone. Su tutte le 19 tabelle precedenti conteggi e contenuto delle colonne originarie verificati tramite impronte, senza differenze prima del DDL, dopo il DDL e dopo il deploy.

Commit b4ccce9c538f5b6dcc1c58996c7df67d6a966e4d, 106 file da archivio Git. Vercel dpl_6terUBsyQ63HEeec8q5DBhsSEY3t READY su orders.superstart.it. Precedente dpl_Huaav8kBRmaw56YtrqGQKMKm39m3, commit aa35619. Tre flag email disabilitati in build ed esecuzione. Smoke pubblico con 200 sulle tre pagine e sul manifest, authMode 200 con recovery disabilitato, 403 su 12 azioni protette anonime. Controllo Chrome dell’interfaccia pubblicata con risposte sintetiche intercettate a 320, 375, 390, 768 e 1280 px. Restano da verificare le sessioni autenticate reali e il file originale con il team. Nessuna scrittura di prova su dati commerciali.

## Catalogo del cliente

La modalità lista o per marchio è salvata nel browser con la stessa chiave di ambito azienda e cliente usata dal carrello, con prefisso distinto. La ricerca include SKU, prodotto, percorso merceologico, marchio e produttore. Le categorie includono i discendenti. La pagina contiene al massimo 12 prodotti ordinati stabilmente. I contatori di tutti i marchi tengono conto di ricerca, categoria, preferiti o abituali, prima della selezione di un singolo marchio. Si apre un gruppo alla volta. Altri prodotti raccoglie gli articoli senza associazione. Il carrello viene ricalcolato indipendentemente dai filtri.

Le immagini misurano 82 px su mobile e 96 px sugli schermi più grandi. I colori personalizzati e Poppins restano attivi.

## Business Studio e Excel

In Catalogo aprire Marchi e produttori. Ogni voce ha nome univoco nell’azienda senza distinzione di maiuscole e produttore facoltativo. Se esiste solo un produttore usare il suo nome come nome della voce. Il produttore può comparire su più marchi. Le modifiche del nome conservano l’identificativo. La cancellazione anagrafica non è esposta.

Titolari e amministratori possono scegliere il marchio nella scheda prodotto o selezionare fino a 500 prodotti anche su pagine diverse. Assegna marchio permette anche di rimuovere esplicitamente le associazioni. La scrittura è atomica. Una selezione non valida annulla l’operazione.

L’export aggiunge in coda la colonna facoltativa brand con il nome del marchio. I file precedenti restano validi. In aggiornamento una colonna assente o una cella vuota conserva il marchio. Un nome sconosciuto è segnalato in anteprima. Crearlo prima di ripetere l’anteprima. L’import usa la RPC ottimizzata esistente e assegna i marchi nella stessa transazione di ciascun blocco di 25. Excel non abilita prezzi gratuiti e non modifica il flag attivo.

## Prezzo e sicurezza

La base precedente disponeva di available e on_request, senza anagrafica marchi o flag di attivazione del prodotto. I prodotti esistenti partono attivi, senza marchio e senza autorizzazione al prezzo zero. La disponibilità resta distinta dall’attivazione. Il catalogo applica il prezzo personalizzato, altrimenti il prezzo base con sconto di categoria più vicino, ereditato dagli antenati, e sconto cliente. Dopo l’arrotondamento a due decimali, un prezzo effettivo zero richiede allow_free. Questa autorizzazione vale per tutti i clienti del prodotto, inclusi quelli con uno sconto del 100%. Nessuna sostituzione di uno zero personalizzato con il prezzo base.

La funzione privata sbo_catalog filtra i prodotti anche per categorie, carrello, riordino, preventivo agente e conferma ordine. Uno SKU non più acquistabile impedisce la conferma di un nuovo ordine. I precedenti snapshot restano invariati. La nuova RPC di pagina è eseguibile dal solo ruolo applicativo service_role e verifica sessione cliente, azienda e account attivi. Le RPC di gestione usano i privilegi dell’utente autenticato con RLS. La FK composta impedisce collegamenti tra aziende.

## Esiti locali del 17 dicembre 2026

Backup delle 19 tabelle SBO sintetiche prima della migrazione, conservato fuori dal repository. Ripristino della struttura di base e dei dati in un database locale temporaneo con 150 prodotti. Dopo le regressioni coincidono le impronte delle colonne preesistenti di 17 tabelle. Restano tutti i 191 eventi di audit precedenti più 27 eventi di prova. Le 9 finestre di rate limiting del giorno precedente erano scadute e sono state sostituite da quelle delle prove Auth. Il ripristino delle tabelle non verifica le dipendenze di una copia completa di produzione.

Superati test SQL di isolamento, controllo installed locale, HTTP, Chrome ed Edge con Excel da 100 righe senza brand e da 500 con brand, ordini e accessi. Controllate posizione e dimensioni delle immagini a 320, 375, 390, 768 e 1280 px. Superati TypeScript, ESLint, build, smoke in loopback e controllo dei riferimenti legacy. Nessuna prova sul progetto remoto.

## Procedura storica · non ripetere sul progetto aggiornato

1. Sul solo progetto autorizzato cnwoqciqawlxfaakckfs verificare definizioni e privilegi correnti, incluso il controllo precedente import-release.sql. Eseguire [catalog-release.sql](../database/checks/catalog-release.sql) in sola lettura. Atteso ready. In caso di review o errore interrompere. Confrontare anche le policy, i grant e gli oggetti effettivi. Le impronte verificano il corpo delle funzioni, non tutte le dipendenze.
2. Prima del DDL ottenere un backup cifrato verificato dei soli oggetti e dati SBO, incluse le definizioni delle funzioni e delle policy. Provare il ripristino e la migrazione su copia isolata. Confrontare quantità e contenuto delle colonne preesistenti di prodotti, listini, prezzi, clienti e ordini. Non eseguire le fixture sintetiche sul remoto.
3. Solo dopo autorizzazione applicare una volta [20261217_sbo_catalog.sql](../database/migrations/20261217_sbo_catalog.sql). La transazione non contiene aggiornamenti dei dati esistenti. La modifica di sbo_catalog ha effetto immediato anche con la UI precedente. Rieseguire il controllo e attendere installed prima della nuova build.
4. Verificare filtri e prezzi con utenze autorizzate. In caso di errore applicativo ripristinare la build precedente mantenendo le nuove colonne, le associazioni e il filtro prezzi. Non eliminare la tabella e non riabilitare implicitamente articoli a zero. Per un problema SQL interrompere il rilascio e concordare una correzione mirata.
5. Sullo stack locale eseguire database/test.sql, database/checks/catalog-test.sql e database/checks/import-benchmark.sql con ON_ERROR_STOP. Le fixture terminano con rollback. Completare con database/demo.ps1 Test e database/catalog-visual.mjs sulla demo loopback.
