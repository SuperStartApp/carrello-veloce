# Database SBO

Unica sorgente SQL in database/drafts/foundation.sql. DDL transazionale per stack Supabase nuovo con auth.users, auth.sessions, auth.uid(), auth.jwt(), pgcrypto in extensions e ruoli Supabase. Non è una migrazione remota né uno script idempotente. Il test database/test.sql usa fixture sintetiche e rollback.

| Oggetti sbo_ | Regole |
| --- | --- |
| organizations, profiles, memberships | Profilo personale per identità Auth. Membership per coppia azienda/utente. Primo owner e organizzazione tramite provisioning locale. |
| categories, products | Padre nella stessa azienda, trigger anticiclo, padre immutabile tramite API. Confezione testuale, disponibilità booleana, minimo anche come multiplo. |
| clients, price_lists, discounts, prices | Listino facoltativo condivisibile. Sconto per categoria e listino, override per cliente e prodotto. |
| orders, lines | Chiave univoca azienda/cliente/richiesta, stato aggiornabile. Nome cliente, prodotto, confezione, quantità e prezzo congelati. Subtotale generato. |
| sbo_private.sbo_customer_credentials e sbo_customer_sessions | Nessuna lettura diretta per anon o authenticated. Il servizio verifica il token a ogni richiesta. |

## Regole economiche da confermare

Prezzo finale personalizzato se presente. Altrimenti prezzo base × (1 − percentuale più vicina / 100) × (1 − percentuale cliente / 100). Zero esplicito interrompe l'ereditarietà. Arrotondamento PostgreSQL numeric a due decimali per unità, poi moltiplicazione. EUR senza calcolo IVA. Disponibilità senza gestione scorte.

sbo_portal usa sbo_private.sbo_catalog sia per la consultazione sia per il checkout. Accetta 1–200 righe distinte con soli id e quantity, massimo 100000 per prodotto. Un advisory lock transazionale serializza la stessa chiave. Lo stesso array restituisce lo stesso ID, una richiesta diversa viene respinta. Non riordinare le righe durante un retry. La chiave nel browser sopravvive ai retry della pagina aperta, non a un reload.

## Permessi

RLS su tutte le tabelle. Nessun grant ad anon. Profilo personale disponibile al solo titolare. Owner gestisce branding e altri membri, admin e owner gestiscono catalogo, prezzi e clienti. Staff legge e aggiorna lo stato. Agent vede solo la propria membership e l'azienda, in attesa di assegnazioni. Nessun ruolo umano può creare testate o modificare snapshot. Lo schema privato non è pubblicato da PostgREST. Le RPC pubbliche SBO sono invoker riservate al service_role, che bypassa RLS. Proteggere le chiavi locali e isolare Docker. Vedere README per avvio e collaudo.

## Revisione autenticazione

La tabella sbo_operators contiene autorizzazioni di piattaforma indipendenti dalle membership. Il ruolo non concede lettura dei dati commerciali. La funzione privata sbo_identity controlla identità, email confermata, eventuale blocco e sessione attiva entro 30 giorni. Il profilo personale richiede la stessa verifica.

sbo_private.sbo_attempts usa digest separati per email normalizzata e azione. La RPC sbo_attempt limita la rotta applicativa a cinque tentativi per finestra di 15 minuti. Un login riuscito azzera il contatore di accesso. Il recupero ha un contatore indipendente. Il PIN mantiene il blocco per link già presente. La RPC sbo_reset con link nullo conserva il digest del link e sostituisce il PIN. La revoca delle sessioni cliente avviene nella stessa transazione.
