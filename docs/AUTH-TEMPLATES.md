# Supabase Auth · configurazione 3.0

Destinazione prevista dopo approvazione del rilascio, solo progetto `cnwoqciqawlxfaakckfs`. La configurazione delle chiavi Resend dedicate, di SMTP e delle sei variabili Vercel è stata comunicata dal team. I flag restano spenti. Non trasferire i valori delle chiavi nei template.

## Impostazioni

- In Authentication → URL Configuration impostare Site URL su `https://orders.superstart.it` senza slash finale. Mantenere tra i redirect consentiti `https://orders.superstart.it/api/sbo/google/callback` per PKCE. Non modificare la callback Google del provider.
- In Authentication → Providers → Email impostare Email OTP Expiration a **86400 secondi**. Il JWT mantiene la propria durata indipendente. L'impostazione è comune ai token email di Auth, quindi anche il recupero usa 24 ore. Verificare l'impatto su eventuali altri template prima del rilascio.
- In Authentication → Email Templates incollare il sorgente HTML completo dei due file indicati sotto. Niente tracciamento dei link nel servizio SMTP. Non usare il link di conferma generato dal provider al posto del frammento. Non aggiungere token ai parametri della query. L'apertura della pagina non consuma il codice.
- Conservare la configurazione precedente per rollback. Attivare SBO_AUTH_MAIL_ENABLED solo dopo collaudo autorizzato di pubblicazione, SMTP, scadenze e indirizzi. SBO_MAIL_ENABLED e SBO_MAIL_AUTOMATIC_ENABLED sono separati.

| Template | Oggetto suggerito | HTML da incollare |
|---|---|---|
| Invite user | SuPeR Business Orders · Attiva il tuo account / Activate your account | [invite.html](../supabase/invite.html) |
| Reset password | SuPeR Business Orders · Imposta la password / Set your password | [recovery.html](../supabase/recovery.html) |

Il primo usa `{{ .SiteURL }}/admin#invite={{ .TokenHash }}`. Il secondo usa `{{ .SiteURL }}/admin#recovery={{ .TokenHash }}` per recupero, reset e riemissione. SBO rimuove il frammento dalla cronologia e chiama verifyOtp con il tipo corrispondente al salvataggio. Il codice non va condiviso con assistenza o operatori.

## Percorsi

1. **Link predefinito**. Aprire il link, salvare la password personale di almeno 12 caratteri, quindi accedere. Nessun campo per password temporanea nel modulo link.
2. **Alternativa riservata all'operatore**. Verificare separatamente identità ed email. Selezionare Password temporanea e consegnare il segreto attraverso un canale sicuro. La visualizzazione dura 60 secondi, l'uso è consentito una sola volta entro 24 ore. L'utente seleziona Ho una password temporanea e inserisce email, segreto temporaneo e password personale differente. La conferma dell'email si basa sull'attestazione dell'operatore. Non usare questa opzione senza verifica.
3. **Scadenza**. Usare Attivazione scaduta nella pagina di accesso. Il server risponde in modo neutro per email sconosciute, account già attivi, sospesi o ancora validi. Un account pendente scaduto riceve un nuovo link tramite Reset password. Il server sostituisce la credenziale precedente. Limite di cinque richieste ogni 15 minuti per azione e indirizzo, oltre ai limiti Auth. Se il provider rifiuta la spedizione il termine torna scaduto e si può riprovare dopo il suo intervallo minimo. Con invii disattivati rivolgersi all'operatore.
4. **Recupero ordinario**. Gli account attivi usano Password dimenticata. La riemissione di attivazione non riapre un account sospeso.

Riferimenti ufficiali per [template e variabili](https://supabase.com/docs/guides/auth/auth-email-templates) e [durata degli OTP email](https://supabase.com/docs/guides/auth/auth-email-passwordless).
