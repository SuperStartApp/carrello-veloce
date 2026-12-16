# SuPeR Business Orders 3.0.1

## Registro della finestra di produzione

Rilascio autorizzato per il commit `1187d634b9b4fdeb83e02576ef2836f64141ea77`. Verificati 95 file dell'archivio Git isolato. Destinazione Vercel super-business-orders, unico dominio personalizzato orders.superstart.it. Prima della finestra il deployment attivo era `dpl_9zsv8cK3HZgKyz2P97gdeqjeDCSD` sul commit `4c7b6e77f85fae0774874317a22dc8a12b71af3d`.

**In produzione il 16 dicembre 2026** su [orders.superstart.it](https://orders.superstart.it). Vercel ha confermato il deployment `dpl_9uLYASjsXBexirNmRWcL9dogmcx2` in stato READY e il commit indicato sul dominio. La promozione è avvenuta dopo il completamento della build, senza sospendere il traffico.

Mastro ha confermato sul solo progetto `cnwoqciqawlxfaakckfs` il preflight `true | ready`, la migrazione `sbo_access_flags_301` con `success=true` e due controlli `true | installed`. Nessuna riesecuzione della migrazione da parte di Codex.

I tre flag SBO_MAIL_ENABLED, SBO_MAIL_AUTOMATIC_ENABLED e SBO_AUTH_MAIL_ENABLED sono stati impostati a false nel deployment. La risposta pubblica authMode ha confermato recovery=false. Il trasporto cliente rimane bloccato dal codice. Nessun invio reale durante il rilascio.

| Controllo sul dominio dopo la promozione | Esito |
|---|---|
| Pagine /, /admin e /control | HTTP 200 |
| authMode | HTTP 200 |
| control, studio, portal, directory senza sessione | HTTP 403 |
| history, areas, status e customerMail senza sessione | HTTP 403 |
| Footer sulle pagine / e /control | Presente |

Prima del cambio di versione erano già passati i sei controlli di smoke.mjs. Dopo la promozione sono passati tutti i 12 controlli HTTP distinti. Nessun accesso al profilo cliente, reset o rigenerazione. Il collaudo con link e PIN esistenti di Bar Aurora da smartphone resta al team. Il [controllo facoltativo in sola lettura](../database/checks/customer-access-existing.sql) è stato provato solo con un cliente sintetico locale. Non prova il PIN in possesso del cliente.

## Base e perimetro

Ramo review/sbo-ux-recovery, base 4c7b6e77f85fae0774874317a22dc8a12b71af3d. Il team ha confermato il rilascio di Identity & Access 3.0, due operatori funzionanti e le verifiche di ripristino. La 3.0.1 mantiene la consegna manuale di link e PIN e l'apertura del portale introdotte in 4c7b6e7. Nessun aggiornamento dello schema è necessario per catalogo, stati ordine o navigazione. Non eseguire le procedure pre-3.0 su Identity già attivo.

## Evidenze locali

- [Anteprima sintetica del catalogo a 390 px](sbo-catalog-301.png). La prova database/catalog-visual.mjs usa risposte simulate, verifica 320, 375, 390, 768 e 1280 px, quattro colonne a 375 e 390 px, lingua inglese e quattro collegamenti nel footer. Il team ha confermato i contatti ufficiali di Gloria per posta, chiamata e WhatsApp.
- Suite locale con PostgreSQL, HTTP, Chrome ed Edge. Controllati conferma rifiutata con errore simulato, assenza di falso successo, conferma effettiva letta dal database, preparazione e consegna su entrambe le interfacce, reload, filtro mantenuto e carrello non vuoto. Il timer è stato osservato in Chrome. Ritorno in primo piano e visibilità sono stati simulati con eventi del browser. Verificati anche annullamento HTTP e transizioni non consentite, Excel, PDF, navigazione per categoria e sottocategoria, preferiti, abituali, variazione prezzi, riordino e sessioni isolate.
- PostgreSQL con rollback ha verificato RLS, prezzo riservato, permessi, credenziali assenti e presenti, confronto del digest del link e isolamento della funzione 3.0.1. Verificati anche TypeScript, ESLint, build, smoke test anonimo e controllo dei riferimenti legacy.
- La prima esecuzione browser ha rilevato un mancato aggiornamento del preventivo al checkout. Corretto il caricamento del catalogo dopo una variazione. Le suite successive sono passate.
- Collaudo fisico Safari/iOS, spedizione effettiva Resend e riproduzione dell'episodio specifico in produzione restano esclusi. La prova desktop usa viewport ridimensionati e non certifica ogni browser o dispositivo.

## Portale cliente

La griglia usa i percorsi restituiti da sbo_shop_categories. Le etichette sono quelle del distributore. Le icone seguono la famiglia quando riconoscibile e usano una confezione negli altri casi. Il selettore Filtri consente l'accesso diretto a tutti i livelli. Il conteggio è quello dei risultati filtrati dal server. Evitare una richiesta separata per ciascuna categoria. Cambio categoria e ricerca riportano alla prima pagina. I dati del carrello e i preferiti rimangono separati per cliente.

Ordini effettua una lettura all'apertura, ogni 30 secondi in primo piano e al ritorno nell'app. Aggiorna ordini richiede una lettura immediata. Le richieste non si sovrappongono. La risposta deve corrispondere al cliente corrente e viene scartata dopo la chiusura. Si conserva l'ultimo storico se la rete fallisce, con avviso. Il server usa la sessione cliente tramite sbo_portal e restituisce solo scope e ordini. La RPC esistente calcola anche la prima pagina del catalogo. Misurare il carico prima di ridurre l'intervallo.

## Gestione ordini

Titolare, amministratore e collaboratore possono passare da ricevuto a confermato, poi in preparazione e infine consegnato. I primi tre stati consentono anche l'annullamento con motivazione da 1 a 500 caratteri. Consegnato e annullato sono definitivi. L'agente resta in sola lettura. Il comando Salva stato verifica la transizione, vincola l'UPDATE ad azienda, ordine e stato letto tramite RLS, richiede una riga e rilegge l'esito prima di confermare. Se lo stato di partenza è obsoleto o la verifica fallisce, ricaricare e controllare prima di riprovare. Non attribuire l'episodio Bar Aurora a una causa specifica senza evidenze della richiesta originale.

## Accessi e comunicazioni

Le aree disponibili derivano dalle query con la sessione dell'utente. Un operatore privo di membership accede al Control Center. Un utente con entrambe le autorizzazioni può cambiare ambiente dall'intestazione. Il cambio di nome e cognome del profilo globale è limitato agli operatori Control Center e tracciato. Il titolare non può rinominare globalmente un utente condiviso da più aziende.

Il registro amministrativo contiene ID e tipo di operazione. Nessun PIN, URL personale o corpo email. Il link e il PIN si copiano separatamente. WhatsApp apre la conversazione senza inserire credenziali nell'URL. Verificare il destinatario prima di incollare il solo PIN. La conferma della comunicazione bilingue è una simulazione con anteprima del messaggio e del destinatario. Il trasporto Resend è predisposto, con conferma legata all’anteprima, controllo del digest corrente e chiave di idempotenza. Il blocco deliveryApproved=false impedisce invii anche se cambiano i flag ambiente. Nessun link accodato. Mantenere spenti gli invii fino all'approvazione dedicata.

La [migrazione 3.0.1](../database/migrations/20261216_sbo_access_flags.sql) crea solo public.sbo_access_flags(uuid,uuid,uuid[],text) e ne limita i permessi. La funzione SQL STABLE, SECURITY INVOKER, usa nomi qualificati e search_path vuoto. Il server ricava l'attore dalla sessione e l'elenco clienti tramite RLS, a blocchi di massimo 500. Il database ricontrolla azienda attiva, membership attiva di titolare o amministratore, profilo non sospeso e non in attesa. Nessuna autorizzazione è concessa ai soli operatori di piattaforma. La chiamata applicativa è riservata a service_role. Il risultato associa solo ID autorizzati a booleani. Nessun hash, PIN, link o identificativo di sessione viene restituito.

“Attivato” indica che esistono credenziali, anche in assenza di audit o primo login. La sospensione ha precedenza. Se la RPC non risponde o manca un risultato compare “Accesso da verificare”. Non interpretare questo stato come invito a rigenerare link o PIN. Con digest facoltativo si controlla un solo cliente attivo per volta.

## Procedura di riferimento già eseguita · non ripetere la migrazione

1. Confermare in console il solo progetto Supabase `cnwoqciqawlxfaakckfs` e la destinazione Vercel `orders.superstart.it`. Registrare il deployment attualmente funzionante. Verificare che SBO_MAIL_ENABLED, SBO_MAIL_AUTOMATIC_ENABLED e SBO_AUTH_MAIL_ENABLED siano disattivati e che il blocco di consegna cliente rimanga attivo. Non cambiare SMTP, OAuth, chiavi o template.
2. Eseguire [il controllo read only](../database/checks/customer-access-release.sql). Atteso `true | ready`. Con `stop` interrompere. Con `installed` non ripetere il DDL, verificare la definizione già presente. Il controllo non identifica l'host e non sostituisce la selezione del progetto.
3. Solo dopo autorizzazione applicare una volta il singolo file 20261216_sbo_access_flags.sql in transazione. Blocca collisioni di nome e privilegi inattesi. Nessun ALTER sulle tabelle, nessuna scrittura di dati e nessuna modifica alle policy. La notifica finale richiede a PostgREST il ricaricamento dello schema. Rieseguire lo stesso controllo e procedere solo con `true | installed`. Non usare db push generico, seed, reset, ruolo preflight o migrazione Identity. Non è prevista la sospensione del traffico per questa aggiunta compatibile con la build precedente.
4. Dopo autorizzazione pubblicare il commit verificato del ramo su orders.superstart.it. Eseguire `node database/checks/smoke.mjs --after-release`. Verificare che un titolare veda lo stato di un cliente storico senza rigenerarne le credenziali, che un agente non riceva il campo e che gli accessi già aperti funzionino. Nessun comando di prova che invii email. Il team verificherà Bar Aurora su smartphone, il ciclo degli ordini e la navigazione.
5. Con errori ripristinare il deployment precedente, lasciando la funzione aggiuntiva inutilizzata. Non eliminare dati. Se vi è un problema di sicurezza disabilitare l'accesso alla sola nuova funzione previa autorizzazione. Non alterare privilegi globali o PostGIS.

Sul database sintetico il confronto prima e dopo il DDL ha rilevato impronte identiche per tutte le 19 tabelle SBO. [Il test transazionale](../database/checks/customer-access-test.sql) è esclusivamente locale e termina con rollback. Le verifiche coprono anche un cliente storico senza eventi amministrativi, un cliente nuovo e la continuità di una sessione già aperta.

## Collaudo e ritorno alla versione precedente

Usare esclusivamente stack di sviluppo locale, fixture sintetiche e Mailpit. Eseguire npm.cmd run typecheck, npm.cmd run lint, npm.cmd run build, node database/boundaries.mjs, database/test.sql con ON_ERROR_STOP e database/demo.ps1 Test. Verificare Chrome ed Edge a 375, 768 e 1280 pixel e completare il collaudo con dispositivi fisici prima della pubblicazione. Verificare l'accesso Google reale solo su ambiente autorizzato.

In caso di errore mantenere disabilitati gli invii e ripristinare la build precedente approvata. Non annullare gli ordini o le variazioni di stato già registrate. Non eseguire il rollback Identity 3.0 per questa revisione applicativa.
