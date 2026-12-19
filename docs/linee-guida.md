# Verifica dei contenuti sulle linee guida ESC

Verifica fatta il 22.11.2026. Confronta il testo della specifica ([specifica.md](specifica.md)) con le linee guida ESC in vigore.

Le tabelle delle linee guida su academic.oup.com sono in gran parte immagini. Per questo alcuni punti sono confermati solo da fonti secondarie: sono segnati **[da verificare]** e vanno controllati a mano sul PDF.

## Linee guida in vigore

| Ambito | Linea guida | Note |
|---|---|---|
| Prevenzione CV | ESC 2021 (Visseren, Eur Heart J 2021;42:3227) | Nessuna versione più recente |
| Dislipidemie | ESC/EAS 2019 + aggiornamento mirato 2025 (Mach, Eur Heart J 2025;46:4359) | Esiste un erratum dell'aggiornamento (Atherosclerosis 2026) |
| Diabete | ESC 2023 (Marx, Eur Heart J 2023;44:4043) | |
| Ipertensione | ESC 2024 (McEvoy, Eur Heart J 2024;45:3912) | |
| **Malattia CV e IRC** | **ESC/ERA 2026** (doi:10.1093/eurheartj/ehag098) | **Nuova: sostituisce le categorie di IRC di ESC 2021** |

## Differenze rispetto alla specifica, già applicate nel codice

1. **IRC: classificazione ESC/ERA 2026.**
   - Severa (molto alto): eGFR < 30 con qualsiasi albuminuria; eGFR 30–44 con ACR 3–30 mg/mmol; **ACR > 30 mg/mmol con qualsiasi eGFR**.
   - Moderata (alto): eGFR 30–44 con ACR < 3 mg/mmol; eGFR 45–59 con ACR 3–30 mg/mmol.
   - Cosa cambia rispetto alla specifica (ESC 2021):
     - eGFR ≥ 60 con ACR > 30 mg/mmol passa da **alto** a **molto alto**;
     - eGFR 45–59 con ACR > 30 mg/mmol, che nel 2021 non era classificato, ora è **molto alto**.
   - L'ACR si può inserire in mg/mmol (uso svizzero) o in mg/g. Il confronto si fa con le soglie dell'unità scelta, cioè 3/30 mg/mmol oppure 30/300 mg/g, per non spostare i casi al confine.
2. **Lp(a):** il fattore di rischio scatta già a **> 50 mg/dL (≥ 105 nmol/L)** (aggiornamento 2025). Si raccomanda di misurarla almeno una volta nella vita. La soglia > 180 mg/dL (≈ FH eterozigote) viene dal 2019 e resta valida.
3. **Nuovo modificatore: hs-CRP persistentemente > 2 mg/L** (aggiornamento 2025).
4. **Obiettivo LDL < 1.0 mmol/L** dopo un secondo evento entro 2 anni in terapia massimale con statina. Viene dal 2019 ("si può considerare"); il 2025 non lo modifica.
5. **SCORE2 basso-moderato:** ESC 2021 non fissa un obiettivo LDL esplicito e in genere non raccomanda di trattare. L'app indica < 2.6 mmol/L (< 3.0 se il rischio è basso).
6. **Pressione (2024):**
   - 120–129 mmHg se tollerata, confermata con misurazioni fuori dallo studio;
   - altrimenti il valore più basso ragionevolmente raggiungibile;
   - obiettivi meno stretti con età ≥ 85 anni, fragilità moderata-severa, ipotensione ortostatica sintomatica o aspettativa di vita limitata.
   - Aggiunta la categoria "PA elevata" (120–139/70–89): si considerano i farmaci se SCORE2 è ≥ 10% o in presenza di condizioni ad alto rischio.
7. **HMOD (2024), soglie precisate:**
   - calcio coronarico > 100 UA o ≥ 75° percentile;
   - placca carotidea ≥ 1.5 mm;
   - PWV brachio-caviglia > 14 m/s in alternativa a quella carotido-femorale;
   - albuminuria ≥ 3 mg/mmol (≥ 30 mg/g).
   - La retinopatia ipertensiva è ancora nell'elenco.
   - Un indice caviglia-braccio < 0.9 indica arteriopatia periferica, cioè ASCVD; nei promemoria è riportato così.
8. **Modificatori aggiunti:** menopausa precoce, diabete gestazionale, parto pretermine, etnia ad alto rischio, fragilità, obesità, inattività fisica, stress psicosociale.
9. **Statina indipendentemente dai lipidi** nelle persone con HIV dai 40 anni (2025) e nell'IRC con eGFR < 60 senza terapia sostitutiva renale (2026).
10. **Uso dello score:** l'aggiornamento 2025 conferma SCORE2/SCORE2-OP tra 40 e 89 anni, solo senza malattia CV nota. Va interpretato con cautela in chi è già in terapia ipolipemizzante.

## Decisioni prese

- **A. Categorie SCORE2/SCORE2-OP: ESC 2021, soglie per età** (decisione del 22.11.2026).
  - L'aggiornamento 2025 sulle dislipidemie (tab. 3) usa soglie **uniche**: < 2% basso, 2–< 10% moderato, 10–< 20% alto, ≥ 20% molto alto. Confermato anche dalla pagina MDCalc di SCORE2, che le adotta citando l'aggiornamento 2025 (vedi [confronto-mdcalc.md](confronto-mdcalc.md)).
  - Per esempio, un sessantenne al 12% è "molto alto" per ESC 2021 e "alto" per il 2025, con obiettivi LDL diversi (< 1.4 contro < 1.8 mmol/L).
  - L'app segue ESC 2021, che è la linea guida di prevenzione.
  - **Conferma svizzera:** la guida per la medicina di famiglia del Dipartimento di medicina interna dell'USZ (Rosemann et al., «Hausärztliche Guideline Dyslipidämie», 08/2026) usa le soglie per età di ESC 2021, come i calcolatori ESC (HeartScore) e come AGLA 2025. Le soglie fisse del 2025 non sono state adottate: sono una conversione pragmatica (le soglie del vecchio SCORE raddoppiate), non validata per SCORE2. Finché l'ESC non armonizza, la guida raccomanda di tenere conto dei due sistemi in parallelo.
  - **Realizzato così (22.11.2026):**
    - la categoria principale e quella del foglio paziente usano le soglie ESC 2021;
    - quando le soglie ESC/EAS 2025 darebbero un grado di rischio diverso, il risultato mostra una nota per il medico, con l'obiettivo LDL corrispondente;
    - un'opzione nelle Impostazioni aggiunge «(ESC/EAS 2025: …)» alla riga per Axenita.
  - Non vale per SCORE2-Diabetes: nel diabete l'aggiornamento 2025 classifica in base alla durata della malattia e ai fattori di rischio, non con lo score.
  - Aggiunto anche l'obiettivo non-HDL < 3.8 mmol/L per il rischio basso (guida USZ 2026).

- **D. Prevenzione primaria dai 70 anni** (decisione del 17.12.2026).
  - ESC 2021: in prevenzione primaria dai 70 anni la statina «si può considerare» se il rischio è alto o molto alto (classe IIb). Dopo i 70 anni il rischio a 10 anni dipende soprattutto dall'età.
  - Il risultato e la riga per Axenita mostrano una nota: terapia da considerare e obiettivo LDL da decidere con il paziente (fragilità, comorbilità, politerapia, aspettativa di vita).
  - Solo se la categoria viene dallo score: non con ASCVD accertata né con categoria dovuta ad altre condizioni (IRC, ipercolesterolemia familiare, danno d'organo da diabete), dove valgono le raccomandazioni specifiche.

- **E. Componente IRC (CKD add-on)** (decisione del 19.12.2026).
  - Fonte: Matsushita K et al., Eur J Prev Cardiol 2023;30:8-16, materiale supplementare (eAppendix 1.1.2, tabelle A e B, Web Table 2). Codice in `src/calc/ckdaddon.js`.
  - Il rischio SCORE2/SCORE2-OP viene corretto per la differenza tra eGFR e ACR misurati e quelli attesi dai fattori di rischio: rischio nuovo = 1 − (1 − rischio)^exp(…). Prima l'eGFR, poi l'ACR se noto.
  - Verifica: gli esempi 1.1 e 1.2 del supplemento danno 4.70% e 6.08% (nel testo 4.68% e 6.07%, per arrotondamenti intermedi; rifacendo a mano i loro passaggi si ottiene 4.70%).
  - Incongruenze del supplemento e scelte fatte:
    - l'esempio 1.2 scrive «– 0.4057» per il termine eGFR < 60 dell'ACR atteso, ma lo somma con segno +; si usa il segno + della formula e della Web Table 2;
    - la formula SCORE2-OP ha anche un termine per eGFR ≥ 90, mentre il testo dice che la correzione si applica solo sotto 90: non lo si usa, come per SCORE2;
    - l'esempio parte da un rischio SCORE2 dell'1.96% per il paziente A; l'app, verificata su MDCalc, dà 2.48% per gli stessi valori. La differenza riguarda il rischio di partenza, non la componente IRC.
  - Si mostra solo se c'è IRC (eGFR < 60 o ACR ≥ 3 mg/mmol) e solo con SCORE2/SCORE2-OP: anche con IRC moderata o severa spuntata, non con le altre condizioni che rendono lo score non applicabile. Non con SCORE2-Diabetes, che contiene già l'eGFR.
  - **Informazione aggiuntiva: la categoria principale non cambia.** Le categorie IRC di ESC/ERA 2026 (spunte della checklist) restano. Il testo esatto della linea guida 2026 sull'uso del CKD add-on non è stato ancora riletto: se lo raccomanda come stima principale, la scelta va rivista.
- **F. SCORE2-Diabetes dai 70 anni** (verifica del 19.12.2026).
  - Il calcolatore ufficiale (Appendix 2 dell'articolo, Excel) accetta solo età intere 40–69; le carte del rischio (Appendix 1) coprono 40–54 e 55–69; la ricalibrazione usa solo i fattori di SCORE2. Non esiste una versione pubblicata per i 70 anni e oltre.
  - Si mantiene SCORE2-OP dai 70 anni, con l'avviso `op_diabetes`. Resta da rileggere la raccomandazione di ESC/ERA 2026 citata al punto B.

## Punti aperti

- **B. Diabetici di 70 anni o più.**
  - ESC 2023 indica SCORE2-Diabetes per 40–69 anni e non dice nulla oltre i 70.
  - La linea guida ESC/ERA 2026 su CV e IRC indica SCORE2-Diabetes **dai 40 anni, senza limite superiore**.
  - L'app usa SCORE2-OP oltre i 69 anni, come nella specifica, con le soglie per età di ESC 2021, e mostra un avviso (`op_diabetes`).
- **C. Componente IRC (CKD add-on).** Implementata il 19.12.2026, vedi la decisione E.

## Da verificare a mano sul PDF

- Tabella 4 di ESC/EAS 2019 (FH e fattore singolo marcatamente elevato: CT > 8, LDL > 4.9, PA ≥ 180/110). Confermata da fonti secondarie e dai titoli delle tabelle del 2021.
- Tabella 7 e figura 10 di ESC 2023 diabete: soglie 5/10/20% e obiettivi LDL per categoria. Per il rischio basso nel diabete la linea guida dice che "non si possono dare raccomandazioni chiare"; l'app indica < 3.0 mmol/L come nella linea guida generale sulle dislipidemie.
- Intervalli per l'avviso "fuori dal range del modello". Gli articoli non pubblicano limiti di input. SCORE2-OP tronca i predittori al 1° e al 99° percentile, con i valori nel materiale supplementare. Per ora l'app usa intervalli prudenziali: PAS 100–200 mmHg, CT 3–10 mmol/L, HDL 0.5–3 mmol/L, HbA1c 20–150 mmol/mol, eGFR 15–150.
- Obiettivo diastolico 70–79 mmHg (ESC 2024): non confermato sul testo, quindi non è stato inserito.
