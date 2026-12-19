/*
 * Valutazione completa: score + categoria + checklist + lipidi derivati + scenari.
 * È il punto d'ingresso che userà l'interfaccia.
 */
(function (root) {
  'use strict';
  var isNode = typeof module === 'object' && module.exports;
  var NS = isNode ? null : root.ESCScore;
  var risk = isNode ? require('./risk.js') : NS.risk;
  var categories = isNode ? require('./categories.js') : NS.categories;
  var checklist = isNode ? require('./checklist.js') : NS.checklist;
  var units = isNode ? require('./units.js') : NS.units;
  var whatif = isNode ? require('./whatif.js') : NS.whatif;
  var ckdaddon = isNode ? require('./ckdaddon.js') : NS.ckdaddon;

  function isNum(x) { return typeof x === 'number' && isFinite(x); }

  /**
   * @param {object} input input normalizzato (vedi risk.js), più facoltativi:
   *   triglycerides, ldlMeasured (mmol/L), dbp (mmHg), acr + acrUnit ('mg/mmol' | 'mg/g')
   * @param {object} checks caselle della checklist (vedi checklist.evaluate)
   */
  function assess(input, checks) {
    var calc = risk.calculate(input);

    var lipids = { nonHdl: null, ldl: null, ldlSource: null };
    if (isNum(input.totalChol) && isNum(input.hdl)) {
      lipids.nonHdl = units.nonHdl(input.totalChol, input.hdl);
      if (isNum(input.ldlMeasured)) {
        lipids.ldl = input.ldlMeasured; lipids.ldlSource = 'measured';
      } else {
        var f = units.friedewaldLdl(input.totalChol, input.hdl, input.triglycerides);
        if (f !== null) { lipids.ldl = f; lipids.ldlSource = 'friedewald'; }
        else if (isNum(input.triglycerides)) lipids.ldlSource = 'friedewaldNotValid';
      }
    }

    var suggestions = checklist.suggest({
      diabetes: input.diabetes, egfr: input.egfr, acr: input.acr, acrUnit: input.acrUnit,
      microvascular3Sites: checks && checks.microvascular3Sites,
      totalChol: input.totalChol, ldl: lipids.ldl, sbp: input.sbp, dbp: input.dbp
    });
    var checked = checklist.evaluate(checks, { diabetes: input.diabetes });

    var score = calc.ok ? categories.fromScore(calc.model, input.age, calc.risk) : null;
    var finalCategory = categories.worst(score && score.category, checked.category);
    var categoryFromConditions = !!checked.category && (!score || categories.RANK[checked.category] > categories.RANK[score.category]);

    // Confronto con le soglie fisse ESC/EAS 2025: solo se la categoria viene dallo score
    // e se dà un grado di rischio diverso da quello di ESC 2021.
    var esc2025 = null;
    if (score && checked.scoreApplies && !categoryFromConditions) {
      var c25 = categories.fromScore2025(calc.model, calc.risk);
      if (c25) {
        esc2025 = {
          category: c25.category,
          ldlTarget: categories.ldlTarget(c25.category),
          differs: categories.RANK[c25.category] !== categories.RANK[finalCategory]
        };
      }
    }

    // Componente IRC (Matsushita 2023): solo SCORE2/SCORE2-OP, solo se c'è IRC
    // (eGFR < 60 o albuminuria ≥ A2). Informazione in più: non cambia la categoria principale.
    // Resta anche con IRC moderata o severa spuntata (è fatta proprio per questi pazienti),
    // non con le altre condizioni che rendono lo score non applicabile (ASCVD, FH, ...).
    var otherBlock = checked.conditions.some(function (c) {
      return c.scoreApplies === false && c.code !== 'ckdSevere' && c.code !== 'ckdModerate';
    });
    var ckd = null;
    if (score && !otherBlock && isNum(input.egfr)) {
      var a2 = isNum(input.acr) && checklist.acrClass(input.acr, input.acrUnit || 'mg/mmol') !== 'A1';
      if (input.egfr < 60 || a2) {
        var add = ckdaddon.compute(calc.model, calc.risk, input);
        if (add) {
          var ckdCat = categories.fromScore(calc.model, input.age, add.risk);
          ckd = {
            risk: add.risk,
            percent: ckdCat.percent,
            usedAcr: add.usedAcr,
            category: ckdCat.category,
            higher: categories.RANK[ckdCat.category] > categories.RANK[finalCategory]
          };
        }
      }
    }

    // Prevenzione primaria dai 70 anni con rischio alto o molto alto dallo score:
    // ESC 2021 dice che la statina "si può considerare" (classe IIb), quindi obiettivo da decidere col paziente.
    var olderPrimary = !!(score && checked.scoreApplies && !categoryFromConditions &&
      isNum(input.age) && input.age >= 70 && (finalCategory === 'high' || finalCategory === 'veryHigh'));

    return {
      calc: calc,
      score: score,                     // categoria dallo score (null se non calcolabile)
      checklist: checked,               // condizioni spuntate e loro effetto
      suggestions: suggestions,         // caselle che i valori suggeriscono di spuntare
      category: finalCategory,          // categoria finale (la più grave)
      categoryFromConditions: categoryFromConditions,
      esc2025: esc2025,                 // categoria con le soglie fisse 2025 (null se non pertinente)
      ckdAddon: ckd,                    // rischio con la componente IRC (null se non pertinente)
      olderPrimary: olderPrimary,       // ≥ 70 anni in prevenzione primaria: terapia da considerare (IIb)
      ldlTarget: finalCategory ? categories.ldlTarget(finalCategory) : null,
      lipids: lipids,
      whatIf: calc.ok ? whatif.scenarios(input) : null
    };
  }

  var api = { assess: assess };
  if (isNode) module.exports = api;
  else NS.assessment = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
