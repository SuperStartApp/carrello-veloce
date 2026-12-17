# SBO Mail · 17 dicembre 2026

## Evidenze e limiti

Il dominio orders.superstart.it è rimasto su b4ccce9. In Production i tre flag di invio sono stati verificati a false. Nessuna migrazione, modifica SMTP o attivazione commerciale. Il nuovo codice richiede anche il consenso esplicito tramite SBO_MAIL_MODE.

Su un deployment Vercel temporaneo protetto, senza alias pubblico e senza accesso applicativo ai dati, una singola richiesta esplicita a Resend con la chiave residente su Vercel ha ricevuto HTTP 200. Il destinatario autorizzato ha confermato la ricezione in posta in arrivo. Mittente sul dominio SuPeR e Reply-To validati nel runtime. Il messaggio conteneva esempi dimostrativi con azioni disattivate. Il deployment è stato eliminato e la revoca dell'accesso temporaneo verificata. Questo test copre il trasporto diretto. La casella appartiene già a un operatore e non è stata usata per invitarlo o reimpostarne la password.

Supabase cnwoqciqawlxfaakckfs usa smtp.resend.com sulla porta 465, dominio notify.superstart.it, Site URL https://orders.superstart.it e OTP email 86400 secondi. Verificati configurazione e oggetti bilingui. Il confronto CLI non certifica il corpo HTML remoto. Prima dell'attivazione Auth confrontare in sola lettura in Authentication → Email Templates i corpi con [invito](../supabase/invite.html) e [recupero](../supabase/recovery.html). Conservare i frammenti /admin#invite={{ .TokenHash }} e /admin#recovery={{ .TokenHash }} dopo {{ .SiteURL }}. Bloccare il rilascio in caso di divergenza. I flag SBO governano i percorsi applicativi, non gli endpoint diretti Supabase Auth.

## Vercel · solo progetto super-business-orders

| Variabile | Production oggi | Dopo collaudo e apertura del singolo canale |
|---|---|---|
| SBO_MAIL_MODE | assente oppure off | manual |
| SBO_MAIL_ENABLED | false | true solo per consegne manuali Resend |
| SBO_AUTH_MAIL_ENABLED | false | true solo per invito, riemissione e recupero richiesti |
| SBO_MAIL_AUTOMATIC_ENABLED | false | sempre false |

Development e Preview restano senza modalità manuale e con i tre flag false. Lasciare invariati SBO_RESEND_API_KEY, SBO_MAIL_FROM, SBO_MAIL_REPLY_TO, SBO_SUPABASE_URL e SBO_APP_ORIGIN. Non scaricare i segreti. Ogni cambio richiede un nuovo deployment. Non accendere i flag sulla vecchia versione che ignora SBO_MAIL_MODE.

1. Pubblicare prima il codice protetto con i flag spenti. Verificare su /admin che il recupero sia disattivato e che le anteprime restino simulate.
2. Prima di aprire un canale, provare il percorso completo su infrastruttura isolata con accesso ristretto e destinatario vincolato lato server. Usare solo una nuova identità di test espressamente autorizzata per Auth. Verificare arrivo, attivazione, riuso respinto, recupero, link personale e accesso con PIN separato. Gli attuali flag sono generali e non limitano il destinatario. Non attivarli per realizzare una prova individuale. Le aziende demo restano simulate per il trasporto diretto.
3. Solo dopo esito positivo abilitare il canale corrispondente e verificare anteprima, singola conferma e registro. Nessun worker, recupero massivo della coda o reinvio automatico.
4. Per sospendere impostare off e tutti i flag false, ridistribuire e verificare il dominio e la protezione dei deployment precedenti. In caso di regressione tornare al deployment noto con invii spenti. Conservare coda e audit.

## Controlli ripetibili

Nel laboratorio locale usare Node 24, node database/checks/mail-delivery.mjs (fetch simulato), node database/checks/auth-config.mjs --self-test, node database/boundaries.mjs e database/demo.ps1 Test con Supabase locale e Mailpit. Verificati invito, attivazione, scadenza, riemissione e recupero con dati sintetici, isolamento tra aziende, PDF, simulazione del link, rotazione e doppia conferma. Eseguiti anche TypeScript, ESLint, build, HTTP, Chrome, Edge e controlli visuali da 320 a 1280 px.

L'anteprima vincola contenuto e destinatario. Per gli ordini si ricontrollano stato e cliente, per il benvenuto membership e account. La coda riserva il messaggio prima del trasporto e conserva la ricevuta del provider. Per il portale si verifica il digest corrente rispetto ad azienda, operatore e cliente. La chiave primaria di sbo_audit riserva una sola conferma per link e modalità. Cercare customer.link.simulated, customer.link.requested, customer.link.accepted con ricevuta oppure customer.link.unconfirmed. La richiesta non prova la consegna. Per richieste prive di esito, timeout o errori verificare prima il registro Resend per orario e destinatario. Non cancellare la prenotazione e non riprovare alla cieca. Non copiare link, PIN o token nei log.
