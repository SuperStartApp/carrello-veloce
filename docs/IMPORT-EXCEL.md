# Importazione Excel · produzione del 16 dicembre 2026

Pubblicato su [orders.superstart.it](https://orders.superstart.it) il commit `aa356194e12a95fce6a9cc30ca3e908397a7badb` da archivio Git isolato di 101 file. Vercel ha confermato sul dominio il deployment `dpl_Huaav8kBRmaw56YtrqGQKMKm39m3` in stato READY. Per il ritorno applicativo il precedente è `dpl_9uLYASjsXBexirNmRWcL9dogmcx2` (1187d63), compatibile con la nuova RPC.

Mastro ha confermato su `cnwoqciqawlxfaakckfs` il preflight ready, la migrazione sbo_import_optimization riuscita e il postflight installed con tre policy, guards ed exact_layout veri, agent_policy falso e impronte attese. Migrazione già eseguita, non ripetere. Nessuna modifica ai timeout globali.

Nel deployment URL Supabase vincolato al progetto indicato e SBO_MAIL_ENABLED, SBO_MAIL_AUTOMATIC_ENABLED e SBO_AUTH_MAIL_ENABLED impostati a false in build ed esecuzione. Smoke sul dominio pubblico superato con admin e authMode 200, recovery=false, control, studio, portal, directory, preview e import anonimi 403. Nessun invio o import reale durante i test. Resta il collaudo autenticato di Daniele e Mastro con i 100 prodotti SuPeR HoReCa.

## Operatività

Usare un file .xlsx conforme all'export, fino a 500 prodotti e 3 MB. Selezionare inserimento oppure aggiornamento prima del file. Verificare nome, dati e righe escluse. La conferma riguarda solo i prodotti validi. Un codice ripetuto fra righe valide esclude tutte le sue occorrenze. L’aggiornamento sostituisce i campi del prodotto salvo identificativo e SKU.

Ogni richiesta salva al massimo 25 prodotti in un’unica transazione. La barra avanza solo alla conferma del numero scritto. Al primo errore il lavoro si ferma. I blocchi già confermati rimangono salvati. Se manca la risposta, controllare nel catalogo gli SKU del blocco da verificare prima di procedere. Le righe successive rimangono non elaborate.

Per riprendere un inserimento selezionare di nuovo lo stesso file in modalità inserimento. L’anteprima esclude gli SKU già presenti, anche con spazi esterni o differenze di maiuscole. Verificare il conteggio e confermare. Per gli aggiornamenti controllare prima le modifiche concorrenti e ripresentare solo le righe necessarie. Non ci sono versioni dei prezzi né una transazione unica per l’intero file.

## Diagnosi e sicurezza

La vecchia RPC cercava ogni SKU con FOR UPDATE anche in anteprima e ripeteva le scritture e i controlli RLS. La nuova usa join in anteprima e un solo INSERT o UPDATE per blocco. Le policy prodotti calcolano le aziende ammesse con una sottoquery indipendente dalla riga, filtrata sull’utente autenticato. Restano attivi sbo_role, verifica di sessione, membership, azienda e RLS. Lettura per owner, admin e staff. Importazione e anteprima solo per owner e admin.

La RPC resta SECURITY INVOKER. Il vincolo univoco sbo_sku, la chiave esterna composta della categoria e il controllo del numero di aggiornamenti impediscono salvataggi incompleti nel blocco. Il lock transazionale per azienda rifiuta subito una scrittura concorrente. Nessun aumento dei timeout globali.

## Procedura di riferimento già eseguita

Il controllo è specifico per l’assetto di produzione a tre policy. Il database locale contiene anche sbo_agent_products, una SELECT per agenti assente nell’impronta comunicata da Mastro. La simulazione locale in rollback senza questa quarta policy riproduce esattamente l’impronta iniziale `7c96129b1f492137684a67a8bc00c5e8` e, dopo la migrazione, `2704bdf53ff139015be26ab136a4f072`. In entrambi i casi sono richiesti policy_count 3, agent_policy false, exact_layout true e guards true, oltre allo stato corretto. Qualsiasi policy aggiuntiva causa review. Non aggiungere o rimuovere policy per superare il controllo. Migrazione e rollback restano quelli di dad4a00.

Per Mastro, solo su `cnwoqciqawlxfaakckfs`. Eseguire [il controllo in sola lettura](../database/checks/import-release.sql) prima e dopo la migrazione. Attendere `true | ready` prima e `true | installed` dopo. Se già installata non ripeterla. In caso di errore o `review` fermarsi e confrontare le definizioni, anche eventuali differenze di formattazione tra versioni PostgreSQL. Il controllo confronta il corpo della RPC e le policy prodotti con la base locale e verifica firma, accessi, RLS, indice e FK. Non eseguire il benchmark sul remoto.

Il commit applicativo 1187d63 passa gli stessi quattro parametri, legge la stessa anteprima e ignora il valore restituito dopo la scrittura. Può quindi restare attivo durante il passaggio SQL. Attendere conferma del postflight prima di pubblicare la nuova UI. Nessuna modifica alle configurazioni email o ai timeout globali.

1. Prima di un rilascio autorizzato confrontare le tre policy sbo_read, sbo_add e sbo_manage di sbo_products, la firma e i grant della RPC con la base 3.0.1. Verificare indice sbo_sku e FK composta verso sbo_categories. Fermarsi in caso di differenze.
2. Applicare [la migrazione](../database/migrations/20261216_sbo_import.sql) prima dell'applicazione. La vecchia UI ignora il nuovo conteggio. La nuova UI richiede processed. Non rieseguire Identity o access_flags.
3. Verificare anteprima, conferma e ripetizione su dati sintetici in ambiente isolato. Confrontare conteggio e prezzi. Il [benchmark](../database/checks/import-benchmark.sql) crea fixture Auth e aziendali in rollback ed è esclusivamente locale.
4. Per tornare alla versione precedente ripristinare prima l'applicazione e poi, se necessario, [la definizione SQL precedente](../database/rollback/20261216_sbo_import.sql). I prodotti già salvati restano nel catalogo.

Nel benchmark PostgreSQL locale con 15 categorie, ruolo authenticated e blocchi di 25, una prova ha misurato i seguenti tempi in millisecondi, esclusi Excel, rete e HTTP.

| Prodotti | Anteprima | Inserimento | Aggiornamento |
| --- | ---: | ---: | ---: |
| 100 | 23,6 | 50,2 | 106,2 |
| 500 | 17,1 | 148,3 | 511,3 |

I tempi dipendono da carico e catalogo. Non sono misurazioni di produzione.

Il test HTTP e browser locale ha caricato 100 prodotti in Chrome e 500 in Edge e aggiornato entrambi i file. In Chrome una risposta 504 simulata al secondo blocco ha lasciato 25 inseriti e 75 non elaborati. Alla nuova anteprima i 25 esistenti sono stati scartati e i 75 restanti inseriti. Il controllo finale ha contato 602 prodotti, inclusi i due iniziali. La simulazione verifica la gestione dell’errore nell’interfaccia, senza provocare un timeout reale in produzione.
