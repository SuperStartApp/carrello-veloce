# Modifiche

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
