# Modifiche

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
