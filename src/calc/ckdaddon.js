/*
 * Componente IRC ("CKD Add-on") per SCORE2 e SCORE2-OP.
 * Fonte: Matsushita K et al., Eur J Prev Cardiol 2023;30:8-16 (doi:10.1093/eurjpc/zwac176),
 * materiale supplementare, eAppendix 1.1.2, tabelle A e B, con gli esempi 1.1 e 1.2.
 *
 * Il rischio originale viene corretto in base alla differenza tra eGFR e ACR misurati e
 * quelli "attesi" dai fattori di rischio del paziente:
 *   rischio nuovo = 1 − (1 − rischio) ^ exp(somma dei termini)
 * Prima si applica la parte eGFR, poi sul risultato la parte ACR (se l'ACR è noto).
 *
 * Scelte di implementazione (vedi docs/linee-guida.md):
 * - Solo per SCORE2 e SCORE2-OP: non per SCORE2-Diabetes, che contiene già l'eGFR.
 * - Il tratto di eGFR ≥ 90 non si usa, né per SCORE2 né per SCORE2-OP: l'articolo dice che
 *   la correzione serve per l'eGFR ridotto e la applica solo sotto 90 (la formula SCORE2-OP
 *   del supplemento ha anche un termine per ≥ 90, che contraddice il testo).
 * - eGFR con CKD-EPI 2021 (quella dell'articolo); ACR in mg/g nelle formule.
 */
(function (root) {
  'use strict';
  var isNode = typeof module === 'object' && module.exports;
  var NS = isNode ? null : root.ESCScore;
  // Letto al momento del calcolo: nel browser units.js può essere caricato dopo questo file
  function units() { return isNode ? require('./units.js') : NS.units; }

  function isNum(x) { return typeof x === 'number' && isFinite(x); }

  /** eGFR "atteso" (tabella A). Stessa equazione per SCORE2 e SCORE2-OP. */
  function expectedEgfr(p) {
    var a = (p.age - 60) / 5;
    var tc = p.totalChol - 6;
    var hdl = (p.hdl - 1.3) / 0.5;
    var sbp = (p.sbp - 120) / 20;
    var fem = p.sex === 'female' ? 1 : 0;
    var dm = p.diabetes ? 1 : 0;
    var smk = p.smoker ? 1 : 0;
    return 87.8980 - 3.7891 * a - 0.7023 * fem - 0.2941 * tc + 1.0960 * hdl - 0.1364 * sbp +
      0.1205 * dm + 1.3211 * smk +
      0.0555 * a * tc + 0.1717 * a * hdl + 0.0059 * a * sbp - 0.8994 * a * dm + 0.2181 * a * smk;
  }

  /** ACR "atteso" in mg/g (tabella B); dipende anche dall'eGFR misurato. */
  function expectedAcr(p) {
    var a = (p.age - 60) / 5;
    var tc = p.totalChol - 6;
    var hdl = (p.hdl - 1.3) / 0.5;
    var sbp = (p.sbp - 120) / 20;
    var fem = p.sex === 'female' ? 1 : 0;
    var dm = p.diabetes ? 1 : 0;
    var smk = p.smoker ? 1 : 0;
    var g = p.egfr;
    // Nel supplemento l'esempio 1.2 scrive "– 0.4057" ma somma +0.4057: vale il segno della
    // formula e della Web Table 2 (eGFR più basso → ACR atteso più alto).
    var log8 = 1 - 0.0225 + 0.0159 * a + 0.0308 * fem + 0.0185 * tc - 0.0274 * hdl + 0.1339 * sbp +
      0.2171 * dm + 0.0629 * smk -
      0.0062 * a * tc + 0.0003 * a * hdl + 0.0008 * a * sbp - 0.0109 * a * dm + 0.0085 * a * smk +
      0.4057 * Math.min(g - 60, 0) / -15 +
      0.0597 * Math.min(Math.max(g - 60, 0), 30) / -15 -
      0.0916 * Math.max(g - 90, 0) / -15;
    return Math.pow(8, log8);
  }

  // Tratti della spline dell'eGFR, "per −15 mL"
  function below60(g) { return Math.min(g, 60) / -15; }
  function from60to90(g) { return Math.min(Math.max(g - 60, 0), 30) / -15; }

  function log8(x) { return Math.log(x) / Math.log(8); }
  function apply(risk, lp) { return 1 - Math.pow(1 - risk, Math.exp(lp)); }

  /**
   * @param {string} model 'SCORE2' | 'SCORE2-OP'
   * @param {number} risk  rischio del modello, 0–1
   * @param {{age, sex, smoker, diabetes, sbp, totalChol, hdl, egfr, acr?, acrUnit?}} p
   *        acr in mg/mmol (predefinito) o mg/g secondo acrUnit
   * @returns {{risk:number, riskEgfr:number, usedAcr:boolean, expectedEgfr:number,
   *            expectedAcrMgG:number|null}|null} null se non applicabile
   */
  function compute(model, risk, p) {
    if (model !== 'SCORE2' && model !== 'SCORE2-OP') return null;
    if (!isNum(risk) || !isNum(p.egfr) || p.egfr <= 0) return null;

    var g = p.egfr;
    var ex = expectedEgfr(p);
    var d60 = below60(g) - below60(ex);
    var d90 = from60to90(g) - from60to90(ex);
    var lp;
    if (model === 'SCORE2') {
      var a = (p.age - 60) / 5;
      lp = 0.4713 * d60 + 0.0956 * d90 - 0.0802 * a * d60 + 0.0088 * a * d90;
    } else {
      var a73 = p.age - 73;
      lp = 0.3072 * d60 + 0.0942 * d90 - 0.0127 * a73 * d60 - 0.0098 * a73 * d90;
    }
    var riskEgfr = apply(risk, lp);

    var out = { risk: riskEgfr, riskEgfr: riskEgfr, usedAcr: false, expectedEgfr: ex, expectedAcrMgG: null };
    if (isNum(p.acr) && p.acr > 0) {
      var acrMgG = p.acrUnit === 'mg/g' ? p.acr : units().acrMgMmolToMgG(p.acr);
      var exAcr = expectedAcr(p);
      var beta = model === 'SCORE2' ? 0.2432 : 0.2370;
      out.risk = apply(riskEgfr, beta * (log8(acrMgG) - log8(exAcr)));
      out.usedAcr = true;
      out.expectedAcrMgG = exAcr;
    }
    return out;
  }

  var api = { compute: compute, expectedEgfr: expectedEgfr, expectedAcr: expectedAcr };
  if (isNode) module.exports = api;
  else NS.ckdaddon = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
