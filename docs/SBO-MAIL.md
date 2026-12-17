# SBO Mail · 17 dicembre 2026

## Evidenze e limiti

Il 17 dicembre 2026 orders.superstart.it è passato da b4ccce9 a c3cb06d (dpl_6jSjf9LnNyZmFNAoQ3SMdHzzYoFS, READY). Pubblicato archivio Git pulito con modalità off e tre flag false sul deployment. Nessuna migrazione o modifica SMTP. Il nuovo codice richiede anche il consenso esplicito tramite SBO_MAIL_MODE.

Su un deployment Vercel temporaneo protetto, senza alias pubblico e senza accesso applicativo ai dati, una singola richiesta esplicita a Resend con la chiave residente su Vercel ha ricevuto HTTP 200. Il destinatario autorizzato ha confermato la ricezione in posta in arrivo. Mittente sul dominio SuPeR e Reply-To validati nel runtime. Il messaggio conteneva esempi dimostrativi con azioni disattivate. Il deployment è stato eliminato e la revoca dell'accesso temporaneo verificata. Questo test copre il trasporto diretto. La casella appartiene già a un operatore e non è stata usata per invitarlo o reimpostarne la password.

Supabase cnwoqciqawlxfaakckfs usa smtp.resend.com sulla porta 465, dominio notify.superstart.it, Site URL https://orders.superstart.it e OTP email 86400 secondi. Verificati configurazione e oggetti bilingui. Il Mastro ha confrontato integralmente i corpi HTML copiati dalla dashboard con [invito](../supabase/invite.html) e [recupero](../supabase/recovery.html) del commit c3cb06d. Entrambi identici. Confermati SiteURL, TokenHash, percorsi /admin#invite e /admin#recovery, testi bilingui e scadenza. Nessuna modifica necessaria. I flag SBO governano i percorsi applicativi, non gli endpoint diretti Supabase Auth.

## Vercel · solo progetto super-business-orders

| Variabile | Production oggi | Dopo collaudo e apertura del singolo canale |
|---|---|---|
| SBO_MAIL_MODE | off sul deployment | manual |
| SBO_MAIL_ENABLED | false | true solo per consegne manuali Resend |
| SBO_AUTH_MAIL_ENABLED | false | true solo per invito, riemissione e recupero richiesti |
| SBO_MAIL_AUTOMATIC_ENABLED | false | sempre false |

Development e Preview restano senza modalità manuale e con i tre flag false. Lasciare invariati SBO_RESEND_API_KEY, SBO_MAIL_FROM, SBO_MAIL_REPLY_TO, SBO_SUPABASE_URL e SBO_APP_ORIGIN. Non scaricare i segreti. Ogni cambio richiede un nuovo deployment. Non accendere i flag sulla vecchia versione che ignora SBO_MAIL_MODE.

1. Pubblicazione protetta completata. Smoke sul dominio pubblico con home, /admin e authMode HTTP 200, recovery=false, recover e reissue senza destinatario HTTP 403. Control, studio, portal e directory anonimi HTTP 403. Nessun invio durante il rilascio.
2. Prima di aprire un canale, provare il percorso completo su infrastruttura isolata con accesso ristretto e destinatario vincolato lato server. Usare solo una nuova identità di test espressamente autorizzata per Auth. Verificare arrivo, attivazione, riuso respinto, recupero, link personale e accesso con PIN separato. Gli attuali flag sono generali e non limitano il destinatario. Non attivarli per realizzare una prova individuale. Le aziende demo restano simulate per il trasporto diretto.
3. Solo dopo esito positivo abilitare il canale corrispondente e verificare anteprima, singola conferma e registro. Nessun worker, recupero massivo della coda o reinvio automatico.
4. Per sospendere impostare off e tutti i flag false, ridistribuire e verificare il dominio e la protezione dei deployment precedenti. In caso di regressione tornare al deployment noto con invii spenti. Conservare coda e audit.

## Ultimo collaudo isolato · predisposto, non avviato

La nuova casella autorizzata è comunicata privatamente. Non usare operatori esistenti. Prima di procedere controllare in sola lettura che la casella sia assente da Auth e dalle anagrafiche clienti. In caso di corrispondenza fermarsi senza reset, inviti o modifiche.

- Preparare un ambiente di prova separato con soli dati sintetici e blocco di uscita per ogni destinatario diverso dalla casella autorizzata, anche per SMTP. Provare il blocco con un indirizzo sintetico prima di inviare. Nessuna modifica a SMTP condiviso o ai flag di produzione. Il codice pubblicato rifiuta l'invio diretto fuori produzione e per aziende demo. Usare un trasporto di collaudo isolato esplicitamente vincolato, senza rimuovere le protezioni di produzione.
- Con una sola identità senza privilegi amministrativi, verificare invito, impostazione password, riuso respinto, recupero e invalidazione del vecchio link. Su cliente sintetico verificare consegna del solo link, PIN separato, rotazione, doppia conferma e rifiuto da un'altra azienda.
- Registrare solo esiti, tempi e conteggi. Verificare che ogni conferma generi una sola consegna e riconciliare il registro. Revocare le sessioni di prova e rimuovere il trasporto temporaneo. Nessuna apertura automatica dei canali dopo il test.

## Controlli ripetibili

Nel laboratorio locale usare Node 24, node database/checks/mail-delivery.mjs (fetch simulato), node database/checks/auth-config.mjs --self-test, node database/boundaries.mjs e database/demo.ps1 Test con Supabase locale e Mailpit. Verificati invito, attivazione, scadenza, riemissione e recupero con dati sintetici, isolamento tra aziende, PDF, simulazione del link, rotazione e doppia conferma. Eseguiti anche TypeScript, ESLint, build, HTTP, Chrome, Edge e controlli visuali da 320 a 1280 px.

L'anteprima vincola contenuto e destinatario. Per gli ordini si ricontrollano stato e cliente, per il benvenuto membership e account. La coda riserva il messaggio prima del trasporto e conserva la ricevuta del provider. Per il portale si verifica il digest corrente rispetto ad azienda, operatore e cliente. La chiave primaria di sbo_audit riserva una sola conferma per link e modalità. Cercare customer.link.simulated, customer.link.requested, customer.link.accepted con ricevuta oppure customer.link.unconfirmed. La richiesta non prova la consegna. Per richieste prive di esito, timeout o errori verificare prima il registro Resend per orario e destinatario. Non cancellare la prenotazione e non riprovare alla cieca. Non copiare link, PIN o token nei log.
