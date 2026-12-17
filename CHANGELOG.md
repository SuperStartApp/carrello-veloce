# Modifiche

## SBO Mail · pubblicato il 17 dicembre 2026 con invii spenti (c3cb06d)

Conferma vincolata all'anteprima, controllo del link corrente, prenotazione contro i duplicati, registro degli esiti e attivazione separata per Resend manuale e Supabase Auth. Nessuna migrazione. [Collaudo e rilascio](docs/SBO-MAIL.md).

## Catalog Experience 3.0 · 17 dicembre 2026 · pubblicato in produzione

Schede compatte con immagini a sinistra, marchi per azienda, assegnazione massiva, colonna Excel facoltativa, ricerca per produttore, gruppi e contatori filtrati. Visibilità vincolata al prezzo effettivo anche in conferma ordine. [Dettagli e controlli](docs/CATALOG-EXPERIENCE.md).

## 16 dicembre 2026 · Importazione Excel pubblicata in produzione

Blocchi atomici di 25 prodotti, avanzamento su conferma del database, nome file, errori nel pannello e riepilogo. Anteprima senza blocchi di scrittura, verifica RLS per azienda e recupero dopo interruzioni. Vedi [procedura e limiti](docs/IMPORT-EXCEL.md).

## 3.0.1 · Customer Experience & UX Polish · pubblicata il 16 dicembre 2026

Deployment di produzione verificato su orders.superstart.it al commit `1187d63`. Controlli HTTP 12/12. Invii email disabilitati.

- Catalogo visuale dinamico, preferiti, abituali, filtri responsive e footer bilingue.
- Conferma degli stati dopo rilettura dal database, storico aggiornato all'apertura, al ritorno e ogni 30 secondi.
- Navigazione secondo autorizzazioni, modifica del profilo dal Control Center e consegna separata di link e PIN. Email cliente solo in simulazione.
- Aggiunta della sola funzione sbo_access_flags per le credenziali storiche. [Verifica e rilascio](docs/RELEASE-3.0.1.md).

## Attivazione 3.0 · pre-rilascio

- Durata di 24 ore, link monouso come prima scelta, password temporanea indipendente con consegna verificata, richiesta di riemissione dopo scadenza.
- Template HTML IT/EN per invito e recupero, verifica di compatibilità in sola lettura.

## Identity & Access 3.0 · 16 dicembre 2026

- Sincronizzazione del ramo review/sbo-ux-recovery a f834f27 e mantenimento del pulsante Google.
- Control Center, utenti e autorizzazioni, team per titolare, attivazione, autorizzazione Google individuale, sospensione, revoca e registro.
- Migrazione e rollback 20261216, coda SBO Mail, anteprima, PDF e trasporto manuale configurabile.
- Accessi locali per amministratore, collaboratore, secondo agente e acquirenti. Test in ambiente isolato.


## Demo & UX Review 2.1 · 15 dicembre 2026

- Demo locale ripetibile, quattro accessi privati, icone di categoria Lucide e verifica dei binding.
- Ricerca e paginazione server, export filtrato e import Excel con anteprima, inserimento o aggiornamento SKU e conferma.
- Confronto prezzi e IVA, disponibilità da confermare e motivazione obbligatoria di annullamento visibile anche al cliente e negli export.

## Business Experience 2.0 · 15 dicembre 2026 · review

- Control Center con gestione aziende, invito titolare, ruoli e identità grafica.
- Studio con indicatori, anagrafiche, assegnazioni, catalogo paginato, import Excel con anteprima, listini ed export ordini da snapshot.
- IVA per articolo, minimi e multipli separati, tre disponibilità, conferma delle variazioni e cinque stati ordine.
- Portale con carrello persistente, preferiti, abituali, riordino, storico PDF e PWA.
- Coda SBO Mail simulata e controllo password nel solo Auth locale. Test SQL, HTTP e browser ampliati.

## Foundation 1.0 · 15 dicembre 2026 · review

- Sostituiti i percorsi legacy del branch con portale cliente e studio fornitori locali. Il vecchio link /ordine/[slug] non è valido per SBO.
- Introdotti account aziendali, permessi, credenziali cliente revocabili e RLS.
- Aggiunti catalogo gerarchico, listini, prezzi personali, checkout atomico e storico con snapshot.
- Aggiunti configurazione Supabase locale, test SQL e HTTP, Poppins, IT/EN e manifest.
- Esclusi gli export e i riferimenti commerciali della precedente applicazione. Nessun rilascio.

## Aggiornamento autenticazione · 15 dicembre 2026

- Accesso con email e password per operatori, titolari, amministratori, collaboratori e agenti. Rimosso il requisito di un secondo fattore.
- Aggiunti Control Center in sola lettura, recupero email tramite Mailpit, limiti persistenti per indirizzo, sessioni facoltative di 30 giorni e reset del solo PIN.
- Aggiornati RLS e collaudi SQL e HTTP.
