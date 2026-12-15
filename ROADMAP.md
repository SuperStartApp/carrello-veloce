# Roadmap

1. Approvare precedenza prezzi, arrotondamento, IVA, minimi e multipli, validità sessioni, ruoli e transizioni di stato. Definire come gestire variazioni di prezzo a carrello aperto.
2. Completare onboarding, gestione dei dispositivi autorizzati, gestione grafica dei membri, assegnazioni agenti, log audit, limiti per IP, paginazione, immagini e logo. Valutare export PDF/Excel dagli snapshot.
3. Collaudare browser mobili, accessibilità, multilingua, installazione PWA, carico e concorrenza. Definire retention, revoca massiva e rotazione credenziali.
4. Valutare Resend con credenziali dedicate e coda transazionale. Nessuna modifica SMTP condivisa. Fatturazione e contabilità escluse.
5. Solo dopo autorizzazione separata definire infrastruttura dedicata, inventario dipendenze, backup e ripristino provato, migrazioni revisionate e piano di rilascio. Nessun passaggio automatico verso main o produzione.

L'eventuale MFA sarà valutata in una fase futura. Prima del rilascio verificare limiti sull'endpoint Auth diretto e per IP, sessioni concorrenti su più dispositivi e consegna email con un servizio dedicato.
