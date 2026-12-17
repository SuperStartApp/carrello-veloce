# Prossimi passi

- Completare il backup cifrato di produzione e il ripristino isolato per [Catalog Experience](docs/CATALOG-EXPERIENCE.md). Verificare pricing e sicurezza sulla copia prima di riprendere il rilascio. Seguire [il passaggio di consegne](docs/PROJECT_CONTEXT.md).
- Dopo la pubblicazione verificare le quattro aree, il catalogo originale e la navigazione per marchio con il team, senza duplicare gli SKU.

## Dopo la revisione 3.0.1

- Verificare su dispositivi fisici il ritorno in primo piano e gli stati degli ordini con due profili indipendenti. Misurare il costo della lettura dello storico a 30 secondi e valutare una RPC incrementale per grandi volumi.
- Verificare da smartphone lo stato storico di Bar Aurora senza modificare le credenziali. Seguire docs/RELEASE-3.0.1.md.
- Approvare e collaudare la consegna manuale dei link via Resend in ambiente separato. Non abilitare la posta con questa revisione. Verificare la validità del link al momento della spedizione e la riconciliazione delle richieste duplicate.
- Mantenere il collaudo Google, password e accessi multipli su staging autorizzato. Monitorare la durata effettiva dei link di 24 ore.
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
