# Stato al 15 dicembre 2026

Foundation 1.0 in revisione locale. Base Git 50e69c6. Stack sbo-foundation-local con Supabase CLI 3.2.0, PostgreSQL 17, Auth, Kong e PostgREST. Nessuna connessione al database condiviso. Nessun deploy o merge.

## Verifiche eseguite

- database/test.sql superato sul database locale e ripetuto con il DDL finale su schemi vuoti rinominati in una transazione con rollback. Testati anon, assenza di membership, aal1, admin, staff, agent, owner, FK e accessi tra aziende, dati privati, disattivazione e riattivazione, scadenza, cambio PIN, blocco e revoca. Verificati sconto ereditato e più vicino, override, righe duplicate, prezzo contraffatto, minimo, prodotto ritirato, snapshot, conflitto di chiave e rollback forzato dopo la testata.
- database/http.mjs superato sulla build locale con identità sintetica temporanea. Login TOTP, cookie, accesso senza sessione negato, organizzazione estranea negata, branding, inserimenti, link/PIN, prezzo iniettato respinto, due richieste concorrenti con un solo ordine, cambio stato, logout e replay negato per entrambi i ruoli.
- Advisor locali inizialmente con 2 avvisi auth_rls_initplan e 7 multiple_permissive_policies. Dopo la separazione delle policy e le subquery su auth.uid(), nessun risultato al livello predefinito.
- TypeScript, ESLint, build Next.js 16.2.6 e controllo spazi Git superati.

## Problemi risolti e limiti

La CLI richiede local_smtp al posto di inbucket. Un blocco FOR SHARE sui clienti richiedeva privilegi aggiuntivi al servizio. Ora login e sospensione coordinano le credenziali e ricontrollano lo stato. Corretto anche il doppio avvio dell'effetto React sul frammento di accesso.

Non eseguiti test in browser, su dispositivi fisici, offline, di carico prolungato o in produzione. Il test HTTP simula gli header e i cookie. La modalità interattiva --demo non è stata eseguita. Provisioning iniziale locale tramite script, profili e membership via SQL/RLS, senza interfaccia dedicata. Lo studio è essenziale e non riproduce gli export legacy. Nessuna garanzia di prontezza al rilascio. Vedere ROADMAP.md.
