# Dopo Identity & Access 3.0

- Prima della migrazione verificare il preflight sul solo progetto ammesso, gli HTML di invito e recupero e la durata OTP comune di 24 ore. Verificare anche la consegna indipendente delle credenziali temporanee e il comportamento allo scadere delle 24 ore effettive.
- Collaudare OAuth Google reale e provider email in staging autorizzato, con verifica delle identità esistenti e degli indirizzi mittente. Nessun rilascio automatico.
- Verificare backup e ripristino completi, concorrenza delle operazioni amministrative e profili di carico. Paginare directory e registro per grandi volumi.
- Definire conservazione audit, riconciliazione degli invii incerti, retry e pianificazione del worker automatico. Gli invii automatici sono spenti.
- Valutare raccolta ordine da parte dell'agente con registrazione dell'autore effettivo. Funzione esclusa dalla versione corrente.

## Decisioni di prodotto precedenti

# Prossime decisioni dopo Demo & UX Review 2.1

1. Confermare il trattamento commerciale di IVA per riga, multipli, ordini su richiesta e annullamento anche durante la preparazione. Validare con Daniele il confronto prezzi e la visibilità del motivo di annullamento al cliente.
2. Verificare su iOS e Android fisici installazione, accessibilità, durata delle sessioni e comportamento di più schede. Valutare cancellazione delle preferenze sui dispositivi condivisi e revoca selettiva dei dispositivi.
3. Definire limiti di rete per IP, protezione del recupero password, audit degli operatori, gestione inviti scaduti e rotazione credenziali. MFA rinviata. Nessuna applicazione di autenticazione richiesta.
4. Misurare la ricerca su grandi cataloghi e ridurre il costo del calcolo prezzi prima della paginazione, limitare memoria e decompressione dei file Excel, completare storage privato, policy e validazione degli upload. Definire i domini consentiti per immagini e loghi.
5. Approvare destinatari e testi di SBO Mail, gestione retry, conferme di consegna e conservazione dati. Attivazione Resend, segreti e trasporto reale richiedono un passaggio separato. Non cambiare SMTP condiviso.
6. Solo con autorizzazione esplicita valutare infrastruttura dedicata, inventario dipendenze, ripristino provato e migrazioni revisionate. Nessun rilascio automatico. Fatturazione e contabilità fuori ambito.
