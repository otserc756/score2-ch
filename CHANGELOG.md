# Note di versione

Qui trovi cosa cambia in ogni versione dell'app.
Le versioni 0.x sono **beta**, in prova in studio. Su GitHub sono pubblicate come «pre-release».

Il formato di ogni versione è: **Aggiunto** (funzioni nuove), **Modificato** (cambiamenti a funzioni esistenti), **Corretto** (errori risolti), **Contenuti clinici** (cambiamenti di soglie, obiettivi o testi basati sulle linee guida).

## [0.11.1] – 19.12.2026

### Corretto
- **La componente IRC resta visibile anche quando nel controllo preliminare è spuntata l'IRC moderata o severa.** Prima spariva insieme allo score, proprio nei pazienti a cui è destinata. Non compare con le altre condizioni che rendono lo score non applicabile (ASCVD, ipercolesterolemia familiare, danno d'organo severo da diabete).

### Modificato
- README aggiornato: componente IRC, confronto ESC/EAS 2025, nota dai 70 anni, fonti e limiti.

## [0.11.0] – 19.12.2026

### Aggiunto
- **Componente IRC ("CKD Add-on", Matsushita 2023)** per SCORE2 e SCORE2-OP. Se c'è IRC (eGFR < 60 o albuminuria da A2 in su), il risultato e la riga per Axenita mostrano anche il rischio corretto con eGFR e, se inserito, ACR, con la sua categoria. La categoria principale non cambia. Verificata sugli esempi del materiale supplementare dell'articolo.

### Contenuti clinici
- **SCORE2-Diabetes resta limitato a 40–69 anni.** Il calcolatore ufficiale degli autori (Appendix 2 dell'articolo) accetta solo età 40–69 e le carte del rischio coprono solo questa fascia: dai 70 anni si continua con SCORE2-OP.

## [0.10.1] – 17.12.2026

### Contenuti clinici
- **Prevenzione primaria dai 70 anni**: con rischio alto o molto alto dallo score, il risultato e la riga per Axenita ricordano che la statina «si può considerare» (ESC 2021, classe IIb) e che l'obiettivo LDL si decide con il paziente, secondo fragilità, comorbilità, politerapia e aspettativa di vita. La nota non compare con ASCVD accertata né quando la categoria viene da altre condizioni (per esempio IRC o ipercolesterolemia familiare).

## [0.10.0] – 15.12.2026

### Aggiunto
- **Archivio online dei pazienti degli ultimi 15 giorni**, facoltativo e cifrato end-to-end.
  - «Salva nell'archivio» salva il paziente; «Pazienti recenti» mostra l'elenco, da cui si riapre un paziente per aggiornare i valori alla visita successiva e ricalcolare lo score.
  - Si conserva solo l'ultima visita di ogni paziente, riconosciuto da cognome, nome e data di nascita.
  - I dati sono cifrati nel browser con la password dell'archivio prima dell'invio: il server non può leggerli e la password non lascia mai il computer.
  - Ogni paziente si cancella da solo 15 giorni dopo l'ultimo salvataggio.
  - L'archivio si blocca dopo 15 minuti di inattività.
  - Il server è un Cloudflare Worker gratuito, da preparare una volta sola: guida in `docs/archivio-online.md`.

### Modificato
- **Avviso al primo avvio e testi sulla privacy** aggiornati per l'archivio online: l'avviso viene richiesto di nuovo.
- **Connessioni:** la pagina permette ora le connessioni verso i server dell'archivio (`*.workers.dev`), e solo quelle.

## [0.9.3] – 05.12.2026

### Aggiunto
- **Pulsante «Scarica foglio paziente (PDF)»**: il foglio A4 si scarica direttamente come file PDF, senza passare dalla finestra di stampa.
  - Il file si chiama «SCORE2 - Cognome Nome - data della visita.pdf». Nel nome del file le lettere accentate diventano semplici (Müller → Mueller), perché alcuni sistemi rifiutano gli accenti nei nomi dei file; nel foglio restano.
  - Il PDF è creato nel computer, senza librerie esterne e senza rete, come il resto dell'app. Contiene gli stessi dati del foglio stampato, logo compreso.
  - Il pulsante «Stampa foglio paziente» resta disponibile.

## [0.9.2] – 22.11.2026

### Aggiunto
- **Avviso al primo avvio**, in italiano o tedesco:
  - strumento di supporto alla decisione clinica per medici, non un dispositivo medico certificato;
  - il risultato va interpretato dal medico, sotto la sua responsabilità;
  - è una versione beta;
  - i dati dei pazienti non vengono salvati né inviati.

  Si conferma una volta per browser. Se il testo dell'avviso cambia in modo sostanziale, viene richiesto di nuovo.

### Modificato
- **Fuori dai motori di ricerca:** il sito chiede ai motori di ricerca di non indicizzare né archiviare la pagina. Chi ha il link la usa come prima.
- **Sito pubblicato senza README e licenza:** restano nel repository e nello zip della release.

## [0.9.1] – 22.11.2026

### Aggiunto
- **Confronto con le soglie ESC/EAS 2025.**
  - Quando la categoria calcolata con le soglie fisse dell'aggiornamento ESC/EAS 2025 sulle dislipidemie è diversa da quella principale, il risultato mostra una nota per il medico con l'obiettivo LDL corrispondente.
  - La nota non compare per SCORE2-Diabetes, né quando la categoria è decisa dal controllo preliminare.
- **Opzione per la riga Axenita.** Nelle Impostazioni si può aggiungere «(ESC/EAS 2025: …)» alla riga per la cartella clinica. Di serie è disattivata.
- **Note di versione** nel file `CHANGELOG.md`; le release su GitHub riportano lo stesso testo.

### Contenuti clinici
- **Categoria principale invariata:** restano le soglie per età di ESC 2021, in linea con AGLA 2025, con la guida per la medicina di famiglia USZ 2026 e con il calcolatore ESC HeartScore.
- **Obiettivo non-HDL per il rischio basso:** < 3.8 mmol/L (guida USZ 2026). Compare sul foglio paziente e nei promemoria.
- **Promemoria nuovi:**
  - le due classificazioni (2021 e 2025) e come comportarsi nei casi discordanti;
  - gli obiettivi secondari non-HDL per tutte le categorie.
- **Nuova fonte:** Rosemann A et al., DIM-USZ, «Hausärztliche Guideline Dyslipidämie», 08/2026.

### Verifiche
- **Confronto con MDCalc:** 36 casi su 36 identici, per SCORE2, SCORE2-OP e SCORE2-Diabetes in tutte le regioni di rischio. I casi nuovi sono entrati nei test automatici (vedi `docs/confronto-mdcalc.md`).
- **Test automatici:** 208.

## [0.9.0] – 22.11.2026

Prima versione beta.

### Aggiunto
- **Calcolo del rischio cardiovascolare a 10 anni:**
  - SCORE2 per 40–69 anni;
  - SCORE2-Diabetes per 40–69 anni con diabete tipo 2;
  - SCORE2-OP per 70–89 anni.

  Il modello si sceglie in automatico, con la regione a basso rischio (Svizzera) di serie e le altre 3 regioni selezionabili.
- **Categorie di rischio** ESC 2021 (soglie per età) ed ESC 2023 per il diabete, con l'obiettivo LDL di ogni categoria.
- **Controllo preliminare:** ASCVD, danno d'organo severo da diabete, IRC (classificazione ESC/ERA 2026 con ACR in mg/mmol o mg/g), ipercolesterolemia familiare, fattore singolo marcatamente elevato. L'app propone le caselle deducibili dai valori inseriti.
- **Strumenti di calcolo:**
  - eGFR dalla creatinina (CKD-EPI 2021);
  - LDL con Friedewald;
  - non-HDL;
  - conversioni mg/dL ↔ mmol/L e HbA1c % ↔ mmol/mol.
- **«Cosa cambia se…»:** smettere di fumare, PAS 130 mmHg, colesterolo totale −1 mmol/L, HbA1c 53 mmol/mol, e tutti i cambiamenti insieme.
- **Riga per la cartella clinica (Axenita)**, senza dati anagrafici, con il pulsante Copia.
- **Foglio A4 per il paziente**, a colori e leggibile in bianco e nero, su una sola pagina, salvabile in PDF.
- **Promemoria per il medico** con le fonti ESC per ogni voce.
- **Interfaccia e foglio paziente in italiano e tedesco**, con la lingua del foglio scelta a parte.
- **Impostazioni dello studio:** intestazione, logo, lingue e regione, con esportazione e importazione su file.
- **Installazione come app** (Chrome, Edge, Safari), funzionamento offline e aggiornamenti automatici. In alternativa si può usare lo zip da aprire in una cartella.
- **Privacy:** nessun dato del paziente salvato o inviato; la pagina blocca qualsiasi connessione verso l'esterno.

[0.9.2]: https://github.com/otserc756/score2-ch/releases/tag/v0.9.2
[0.9.1]: https://github.com/otserc756/score2-ch/releases/tag/v0.9.1
[0.9.0]: https://github.com/otserc756/score2-ch/releases/tag/v0.9.0
