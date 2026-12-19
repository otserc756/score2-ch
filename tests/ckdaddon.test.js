(function () {
  'use strict';
  var h = typeof require === 'function' ? require('./harness.js') : ESCTest;
  var test = h.test, assert = h.assert, L = h.lib;
  var C = L.ckdaddon, A = L.assessment, X = L.axenita;

  // Paziente A, esempi 1.1 e 1.2 del supplemento di Matsushita 2023 (rischio SCORE2 di partenza 1.96%)
  var pA = { age: 42, sex: 'male', smoker: true, diabetes: false, sbp: 128, totalChol: 3.8, hdl: 1.4, egfr: 45 };

  test('Componente IRC: eGFR atteso dell\'esempio 1.1 (103.1941)', function () {
    assert.near(C.expectedEgfr(pA), 103.1941, 0.001);
  });

  test('Componente IRC: esempio 1.1, solo eGFR (4.68% nel testo, 4.70% rifacendo i suoi passaggi)', function () {
    var r = C.compute('SCORE2', 0.0196, pA);
    assert.near(r.risk, 0.0470, 0.0002);
    assert.equal(r.usedAcr, false);
  });

  test('Componente IRC: esempio 1.2, eGFR + ACR 150 mg/g (ACR atteso 15.39, rischio 6.07%)', function () {
    var r = C.compute('SCORE2', 0.0196, Object.assign({ acr: 150, acrUnit: 'mg/g' }, pA));
    assert.near(r.expectedAcrMgG, 15.39, 0.05);
    assert.near(r.risk, 0.0607, 0.0003);
    assert.equal(r.usedAcr, true);
  });

  test('Componente IRC: ACR in mg/mmol dà lo stesso risultato di mg/g', function () {
    var g = C.compute('SCORE2', 0.05, Object.assign({ acr: 150, acrUnit: 'mg/g' }, pA));
    var m = C.compute('SCORE2', 0.05, Object.assign({ acr: 150 / 8.84, acrUnit: 'mg/mmol' }, pA));
    assert.near(g.risk, m.risk, 1e-6);
  });

  test('Componente IRC: nessun effetto se eGFR ≥ 90 e uguale all\'atteso sopra 90', function () {
    var p = Object.assign({}, pA, { egfr: 110 });
    assert.near(C.compute('SCORE2', 0.05, p).risk, 0.05, 1e-9);
    var op = { age: 75, sex: 'female', smoker: false, diabetes: false, sbp: 140, totalChol: 5, hdl: 1.5, egfr: 95 };
    assert.ok(C.expectedEgfr(op) < 90);
    assert.ok(C.compute('SCORE2-OP', 0.15, op).risk < 0.15, 'eGFR sopra l\'atteso: rischio più basso');
  });

  test('Componente IRC: SCORE2-OP, effetto più piccolo che in SCORE2 a parità di IRC', function () {
    var op = { age: 75, sex: 'male', smoker: false, diabetes: false, sbp: 140, totalChol: 5, hdl: 1.3, egfr: 40 };
    var r = C.compute('SCORE2-OP', 0.15, op);
    assert.ok(r.risk > 0.15 && r.risk < 0.30, r.risk);
  });

  test('Componente IRC: non si applica a SCORE2-Diabetes', function () {
    assert.equal(C.compute('SCORE2-Diabetes', 0.1, pA), null);
  });

  var ckdPt = { age: 62, sex: 'male', smoker: false, diabetes: false, sbp: 135, totalChol: 5.5, hdl: 1.2, egfr: 52, region: 'low' };

  test('Valutazione: componente IRC presente con eGFR < 60, assente senza IRC', function () {
    var a = A.assess(ckdPt, {});
    assert.ok(a.ckdAddon, 'presente');
    assert.ok(a.ckdAddon.risk > a.calc.risk);
    assert.equal(a.ckdAddon.usedAcr, false);
    assert.equal(A.assess(Object.assign({}, ckdPt, { egfr: 85 }), {}).ckdAddon, null);
    // eGFR ≥ 60 ma albuminuria A2: presente, con ACR
    var alb = A.assess(Object.assign({}, ckdPt, { egfr: 75, acr: 10, acrUnit: 'mg/mmol' }), {});
    assert.ok(alb.ckdAddon && alb.ckdAddon.usedAcr);
    // Albuminuria A1 con eGFR ≥ 60: assente
    assert.equal(A.assess(Object.assign({}, ckdPt, { egfr: 75, acr: 1, acrUnit: 'mg/mmol' }), {}).ckdAddon, null);
  });

  test('Valutazione: componente IRC non cambia la categoria principale', function () {
    var a = A.assess(ckdPt, {});
    var noCkd = A.assess(Object.assign({}, ckdPt, { egfr: 85 }), {});
    assert.equal(a.score.category, noCkd.score.category);
    assert.equal(a.calc.risk, noCkd.calc.risk);
  });

  test('Valutazione: nessuna componente IRC con diabete sotto i 70 anni né con ASCVD', function () {
    var dm = Object.assign({}, ckdPt, { diabetes: true, ageAtDiagnosis: 50, hba1c: 55 });
    assert.equal(A.assess(dm, {}).ckdAddon, null);
    assert.equal(A.assess(ckdPt, { ascvd: true }).ckdAddon, null);
  });

  test('Valutazione: componente IRC presente anche con IRC spuntata nella checklist', function () {
    var mod = A.assess(ckdPt, { ckd: 'moderate' });
    assert.equal(mod.checklist.scoreApplies, false);
    assert.ok(mod.ckdAddon, 'IRC moderata');
    assert.ok(A.assess(ckdPt, { ckd: 'severe' }).ckdAddon, 'IRC severa');
    assert.equal(A.assess(ckdPt, { ckd: 'moderate', fh: 'fh' }).ckdAddon, null, 'con FH no');
  });

  test('Axenita: riga con la componente IRC', function () {
    var s = X.buildLine(A.assess(ckdPt, {}), ckdPt, 'it');
    assert.ok(/Con componente IRC \(eGFR\): \d+\.\d% – rischio /.test(s), s);
    var p = Object.assign({ acr: 40, acrUnit: 'mg/mmol' }, ckdPt);
    var de = X.buildLine(A.assess(p, {}), p, 'de');
    assert.ok(/Mit CKD-Komponente \(eGFR\+ACR\): \d+\.\d% – Risiko /.test(de), de);
  });
})();
