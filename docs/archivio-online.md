# Archivio online dei pazienti degli ultimi 15 giorni

L'archivio è **facoltativo**. Serve a ritrovare un paziente visto di recente, anche da un altro computer, per aggiornare i valori e ricalcolare lo score alla visita successiva. Senza archivio l'app funziona come prima e non salva nessun dato del paziente.

## Come funziona

- **Cifratura end-to-end.** I dati del paziente sono cifrati **nel browser**, prima dell'invio, con AES-256-GCM. La chiave è ricavata dalla password dell'archivio con PBKDF2-SHA256 (600 000 iterazioni) e resta solo nella memoria della pagina.
- **Il server vede solo dati illeggibili.** Riceve un identificativo casuale e un blocco cifrato per ogni paziente. Nomi, date di nascita e valori clinici non lasciano mai il computer in chiaro. Neanche chi gestisce il server, Cloudflare compreso, può leggerli senza la password.
- **La password non viene mai inviata.** Dalla password si ricava, separatamente, un «gettone» di accesso. Il server ne conserva solo l'impronta (AUTH_HASH) e da questa non può risalire né alla password né alla chiave di cifratura.
- **Cancellazione automatica.** Ogni paziente scade **15 giorni dopo l'ultimo salvataggio**: se lo salvi di nuovo a una visita successiva, i 15 giorni ripartono. La cancellazione la fa il server da solo, senza bisogno che l'app sia aperta.
- **Un paziente, una scheda.** Il paziente è riconosciuto da cognome, nome e data di nascita. Salvandolo di nuovo, la scheda precedente viene sostituita: si conserva solo l'ultima visita.
- **Blocco automatico.** L'archivio si richiude dopo 15 minuti di inattività, con «Blocca» o chiudendo la pagina.
- **Tentativi sbagliati.** Dopo 10 password errate dallo stesso indirizzo internet, il server blocca l'accesso per 15 minuti.

### Cosa resta visibile al server

Il numero di pazienti salvati, la dimensione di ogni blocco cifrato, l'ora delle richieste e l'indirizzo internet da cui arrivano. Nient'altro.

### Se dimentichi la password

I dati non si possono recuperare: è il prezzo della cifratura end-to-end. Si perdono al massimo i pazienti degli ultimi 15 giorni. Prepara il server con una password nuova (vedi sotto) e ricomincia.

## Uso quotidiano

1. **Salvare:** compila il paziente (servono almeno cognome e data di nascita) e premi **Salva nell'archivio**, sotto i pulsanti del foglio paziente. La prima volta l'app chiede la password.
2. **Ritrovare:** premi **Pazienti recenti** in alto. Compare l'elenco con la data dell'ultima visita, il rischio e la data in cui il paziente verrà cancellato.
3. **Aggiornare:** premi **Apri**. I valori dell'ultima visita tornano nel modulo e la data della visita diventa quella di oggi. Cambia i valori nuovi e premi di nuovo **Salva nell'archivio**.
4. **Eliminare subito:** **Elimina** accanto al paziente.

L'archivio funziona con l'app aperta dal sito (installazione A del README), non dalla cartella sul computer.

## Preparare il server (una volta sola, circa 15 minuti)

Il server è un piccolo programma, un *Worker*, che gira gratis su Cloudflare. Il piano gratuito basta ampiamente per uno studio.

### 1. Account Cloudflare

Crea un account gratuito su https://dash.cloudflare.com/sign-up e conferma l'email.

### 2. Spazio per i dati (KV)

1. Nel pannello di Cloudflare, nel menu a sinistra: **Storage & Databases → Workers KV**.
2. **Create instance** (o *Create namespace*), nome: `score2-archivio`.

### 3. Il Worker

1. Menu a sinistra: **Compute (Workers) → Workers & Pages → Create → Worker**, partendo da «Hello World».
2. Nome: `score2-archivio`. Premi **Deploy**.
3. Premi **Edit code**, cancella tutto il codice di esempio e incolla il contenuto del file [`server/worker.js`](../server/worker.js) di questo progetto. Premi **Deploy**.
4. Nella pagina del Worker, scheda **Settings → Bindings → Add → KV namespace**:
   - *Variable name*: `RECORDS`
   - *KV namespace*: `score2-archivio`

### 4. Password dell'archivio

1. Apri l'app dal sito, **Impostazioni → Archivio online → Prepara il server**.
2. Scegli la password dell'archivio, di almeno 12 caratteri. Meglio una frase di 4-5 parole. Annotala in un posto sicuro, per esempio nel gestore di password.
3. Premi **Genera i valori**: compaiono `KDF_SALT` e `AUTH_HASH`.
4. Nella pagina del Worker, **Settings → Variables and Secrets → Add**, due volte, scegliendo il tipo **Secret**:
   - nome `KDF_SALT`, valore quello mostrato dall'app;
   - nome `AUTH_HASH`, valore quello mostrato dall'app.
5. Premi **Deploy** se Cloudflare lo chiede.

### 5. Collegare l'app

1. In alto nella pagina del Worker c'è il suo indirizzo, del tipo `https://score2-archivio.<nome>.workers.dev`.
2. Nell'app: **Impostazioni → Archivio online → Indirizzo del server**, incolla l'indirizzo.
3. Compare il pulsante **Pazienti recenti**: aprilo e inserisci la password per controllare che tutto funzioni.

Su ogni altro computer basta il punto 5: le impostazioni si possono anche trasferire con **Esporta / Importa impostazioni**. La password non è mai nelle impostazioni.

### Con la riga di comando (facoltativo)

Chi preferisce `wrangler` trova la configurazione in [`server/wrangler.toml`](../server/wrangler.toml).

## Cambiare la password

Ripeti il punto 4 con la password nuova e sostituisci i due segreti nel Worker. I pazienti salvati con la password vecchia non sono più leggibili e spariscono da soli entro 15 giorni. Per cancellarli subito: **Workers KV → score2-archivio**, elimina le voci che iniziano con `r:`.

## Altri indirizzi dell'app

Il server risponde solo alla pagina pubblicata su `https://otserc756.github.io`. Se l'app è pubblicata altrove, aggiungi nel Worker una variabile di tipo testo `ALLOWED_ORIGINS` con gli indirizzi ammessi, separati da virgola, per esempio `https://otserc756.github.io,https://app.studio.ch`.

## Aspetti legali

I dati sanitari sono dati personali degni di particolare protezione (nLPD) e coperti dal segreto professionale. La cifratura end-to-end riduce di molto il rischio, perché il fornitore del server non può leggere i dati, ma la responsabilità del trattamento resta del medico. Cloudflare è un'azienda statunitense. Prima dell'uso in studio conviene verificare la soluzione con le indicazioni della propria associazione professionale o del responsabile della protezione dei dati. Questa guida non è una consulenza legale.
