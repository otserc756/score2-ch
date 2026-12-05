(function () {
  'use strict';
  var h = typeof require === 'function' ? require('./harness.js') : ESCTest;
  var test = h.test, assert = h.assert, L = h.lib;
  var P = L.pdf, SP = L.sheetPdf;

  var patient = { firstName: 'Mario', lastName: 'Rossi', birth: { year: 1957, month: 3, day: 15 }, visit: { year: 2026, month: 11, day: 22 } };
  var ex = { age: 69, sex: 'male', smoker: true, diabetes: false, sbp: 140, totalChol: 5.23, hdl: 1.24, triglycerides: 1.5, region: 'low' };
  var today = { year: 2026, month: 12, day: 5 };

  function text(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }
  function pdfFor(lang, input, checks, practice, logo) {
    var settings = { sheetLanguage: lang, region: 'low', practice: practice || { name: 'Studio' } };
    var m = L.sheet.buildModel(L.assessment.assess(input, checks || {}), { input: input, patient: patient }, settings);
    return text(SP.build(m, function (k, p) { return L.i18n.t(lang, k, p); }, L.age.formatSwissDate, today, logo));
  }

  test('PDF: struttura valida (intestazione, xref coerente, fine file)', function () {
    var s = pdfFor('it', ex);
    assert.equal(s.slice(0, 8), '%PDF-1.4');
    assert.ok(/%%EOF\n$/.test(s));
    var startxref = Number(s.match(/startxref\n(\d+)\n%%EOF/)[1]);
    assert.equal(s.slice(startxref, startxref + 4), 'xref');
    // ogni voce della tabella xref punta all'inizio del suo oggetto
    var entries = s.slice(startxref).match(/^(\d{10}) 00000 n $/gm);
    entries.forEach(function (e, i) {
      var off = Number(e.slice(0, 10));
      assert.equal(s.slice(off, off + String(i + 1).length + 6), (i + 1) + ' 0 obj', 'oggetto ' + (i + 1));
    });
  });

  test('PDF: contiene i dati del paziente e il rischio, in una sola pagina A4', function () {
    var s = pdfFor('it', ex);
    assert.ok(s.indexOf('(Mario Rossi)') > 0);
    assert.ok(s.indexOf('(12.9%)') > 0);
    assert.ok(s.indexOf('(15.03.1957)') > 0);
    assert.equal((s.match(/\/Type \/Page /g) || []).length, 1);
    assert.ok(s.indexOf('/MediaBox [0 0 595.28 841.89]') > 0);
  });

  test('PDF: anche il caso più lungo (diabete, tedesco, intestazione completa) sta in una pagina', function () {
    var practice = { name: 'Studio medico', doctors: 'Dr. med. A. Bianchi', specialty: 'Allgemeine Innere Medizin FMH', address: 'Via Lugano 1, 6900 Lugano', phone: '091 000 00 00', email: 'studio@example.ch' };
    var dm = { age: 60, sex: 'male', smoker: true, diabetes: true, sbp: 150, totalChol: 6.5, hdl: 1.0, triglycerides: 2, ageAtDiagnosis: 50, hba1c: 70, egfr: 60, region: 'low' };
    var s = pdfFor('de', dm, {}, practice, { bytes: new Uint8Array([255, 216, 255, 217]), width: 300, height: 100 });
    assert.equal((s.match(/\/Type \/Page /g) || []).length, 1);
    assert.ok(s.indexOf('/Filter /DCTDecode') > 0, 'logo incorporato');
  });

  test('PDF: accenti in WinAnsi, caratteri speciali protetti', function () {
    var doc = P.create({ title: 'Prova' });
    doc.addPage().text(10, 10, 'Città (prova) \\ Grösse', { size: 10 });
    var s = text(doc.output());
    assert.ok(s.indexOf('(Citt\\340 \\(prova\\) \\\\ Gr\\366sse)') > 0, s);
  });

  test('PDF: misure del testo e a capo', function () {
    assert.near(P.measure('Hello', 10), 22.78 / (72 / 25.4) * 1, 0.05);
    assert.ok(P.measure('Bold', 10, true) > P.measure('Bold', 10));
    var lines = P.wrap('uno due tre quattro cinque sei sette otto', 10, 30);
    assert.ok(lines.length > 1);
    lines.forEach(function (l) {
      var w = l.reduce(function (a, s) { return a + P.measure(s.text, 10, s.bold); }, 0);
      assert.ok(w <= 30, 'riga troppo lunga: ' + w);
    });
  });

  test('PDF: simboli ✓ ✗ ▲ ≥ disegnati, non come testo', function () {
    var r = P.runs('≥ 10% ▲ ✓', false);
    assert.deepEqual(r.map(function (x) { return x.f; }), ['G', 'R', 'G', 'R', 'G']);
  });

  test('PDF: nome del file con cognome, nome e data, senza caratteri vietati', function () {
    assert.equal(SP.fileName(patient, L.age.formatSwissDate), 'SCORE2 - Rossi Mario - 22.11.2026.pdf');
    assert.equal(SP.fileName({ lastName: 'A/B:C' }, L.age.formatSwissDate), 'SCORE2 - ABC.pdf');
    assert.equal(SP.fileName({}, L.age.formatSwissDate), 'SCORE2.pdf');
    assert.equal(SP.fileName({ lastName: 'Müller', firstName: 'Niccolò' }, L.age.formatSwissDate), 'SCORE2 - Mueller Niccolo.pdf');
    assert.equal(SP.title({ lastName: 'Müller' }, L.age.formatSwissDate), 'SCORE2 - Müller');
  });
})();
