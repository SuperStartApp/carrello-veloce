# Architettura e audit

## Prima della Foundation

Le due dashboard duplicavano i collegamenti amministrativi. Il layout forniva navigazione senza autenticazione. Il client Supabase pubblico accedeva direttamente alle tabelle vb_. Categorie su due livelli con riordino per aggiornamenti separati, prodotti con foto e confezione, clienti con zona, agente e PIN leggibile. Lo slug derivava dai nomi e il PIN da Math.random. I listini sostituivano le righe con delete seguito da insert. Lo sconto sulla madre non veniva ereditato dal checkout.

Il portale scaricava cliente, PIN e catalogo prima della verifica React. Totali in virgola mobile, testata e righe separate, errore delle righe ignorato. Storico e PDF dipendevano dai prodotti correnti. La gestione ordini alternava tre stati e consentiva export Excel e PDF. Il filtro mensile ignorava l'anno. Layout, footer e font erano legati al singolo fornitore. Il codice originale resta nella storia Git. Nessuna verifica del catalogo di sistema remoto.

## Confini di fiducia

- Next.js App Router offre due shell pubbliche senza dati, / e /admin. Il componente condiviso usa Poppins locale, IT/EN, colore organizzazione e manifest. Nessuna cache offline dei dati privati.
- POST /api/sbo verifica Origin locale e JSON. Solo il server legge le due variabili SBO. L'endpoint Supabase è fissato al loopback. Nessun fallback alle variabili legacy. Risposte private senza cache, errori generici.
- Amministratori con email verificata, password e TOTP già registrato. Cookie Secure HttpOnly SameSite Strict di 15 minuti senza refresh. getUser verifica il JWT, il database ricontrolla sessione, livello aal2 e membership. Le query dello studio usano il JWT utente. Reset credenziali autorizzato nel route handler e affidato al servizio con FK composta.
- Cliente con link casuale da 256 bit nel frammento URL e PIN numerico. Il backend invia digest SHA-256 di link e token alle RPC riservate. bcrypt costo 11 sul PIN. Dopo cinque errori blocco di 15 minuti per link. Sessione di otto ore. Logout, sospensione e rotazione invalidano le sessioni. Nessun recupero del PIN precedente.
- Considerare ostili carrello, identificativi, prezzi, ruolo dichiarato e retry concorrenti. Il server deriva il cliente dal token. Solo la funzione di checkout decide il totale. Prima del rilascio valutare limiti per IP, segreto aggiuntivo per i PIN, controllo prezzi cambiati tra visualizzazione e conferma, paginazione e monitoraggio.
