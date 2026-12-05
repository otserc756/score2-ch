/*
 * Foglio A4 per il paziente in PDF, da scaricare senza passare dalla finestra di stampa.
 * Disegna gli stessi contenuti del foglio stampato (sheet.buildModel) con pdf.js.
 * build() è una funzione pura (testabile in Node); prepareLogo() serve solo nel browser.
 */
(function (root) {
  'use strict';
  var isNode = typeof module === 'object' && module.exports;
  var NS = isNode ? null : root.ESCScore;
  var PDF = isNode ? require('./pdf.js') : NS.pdf;
  var sheet = isNode ? require('./sheet.js') : NS.sheet;

  // Margini e colori come nel foglio stampato (print.css)
  var LEFT = 14, RIGHT = 196, TOP = 12, BOTTOM = 285;
  var WIDTH = RIGHT - LEFT;
  var LH = 1.32 * 0.3528;   // interlinea: 1.32 × dimensione in pt, in mm
  var SEG_FILL = { low: '#d5ecd6', lowModerate: '#d5ecd6', moderate: '#fff1b8', high: '#ffd4a8', veryHigh: '#f6b9b4' };
  var SEG_CURRENT = { low: '#8fcd93', lowModerate: '#8fcd93', moderate: '#ffdf5e', high: '#ffab57', veryHigh: '#ec7a72' };
  var LOGO_MAX_W = 50, LOGO_MAX_H = 16;

  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function fmt1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function lineH(size) { return size * LH; }
  function ascent(size) { return size * 0.3528 * 0.78; }

  /**
   * Costruisce il PDF.
   * @param {object} m          modello di sheet.buildModel
   * @param {function} t        traduzione nella lingua del foglio
   * @param {function} formatDate
   * @param {object} today      {year, month, day}
   * @param {object} [logo]     {bytes: Uint8Array JPEG, width, height} in pixel
   * @param {object} [meta]     {title, date}
   * @returns {Uint8Array}
   */
  function build(m, t, formatDate, today, logo, meta) {
    meta = meta || {};
    var doc = PDF.create({ title: meta.title || t('sheet.title'), lang: m.lang === 'de' ? 'de-CH' : 'it-CH', producer: 'SCORE2-CH', date: meta.date });
    var page = doc.addPage();
    var y = TOP;

    function newPageIfNeeded(h) {
      if (y + h > BOTTOM) { page = doc.addPage(); y = TOP; }
    }

    /** Paragrafo che va a capo; restituisce l'altezza. */
    function paragraph(x, top, width, segs, size, color, draw) {
      var lines = PDF.wrap(segs, size, width);
      if (draw !== false) {
        lines.forEach(function (l, i) {
          page.richLine(x, top + ascent(size) + i * lineH(size), l, { size: size, color: color });
        });
      }
      return lines.length * lineH(size);
    }

    // ---------------------------------------------------------------- intestazione dello studio
    var p = m.practice || {};
    var practiceLines = [[p.doctors, p.specialty], [p.address, p.phone, p.email]]
      .map(function (parts) { return parts.filter(Boolean).join(' · '); })
      .filter(Boolean);
    if (logo || p.name || practiceLines.length) {
      var logoW = 0, logoH = 0;
      if (logo) {
        var ratio = logo.width / logo.height;
        logoH = LOGO_MAX_H; logoW = logoH * ratio;
        if (logoW > LOGO_MAX_W) { logoW = LOGO_MAX_W; logoH = logoW / ratio; }
      }
      var textW = WIDTH - (logoW ? logoW + 6 : 0);
      var hy = y;
      if (p.name) hy += paragraph(LEFT, hy, textW, [{ text: p.name, bold: true }], 11, '#000');
      practiceLines.forEach(function (line) { hy += paragraph(LEFT, hy, textW, line, 8.5, '#222'); });
      if (logo) page.image(doc.addJpeg(logo.bytes, logo.width, logo.height), RIGHT - logoW, y, logoW, logoH);
      y = Math.max(hy, y + logoH) + 2;
      page.line(LEFT, y, RIGHT, y, { width: 0.6 });
    }

    // ---------------------------------------------------------------- titolo
    y += 3;
    y += paragraph(LEFT, y, WIDTH, [{ text: t('sheet.title'), bold: true }], 17, '#000') + 2;

    // ---------------------------------------------------------------- dati del paziente (2fr 1fr 1fr)
    var fullName = [m.patient.firstName, m.patient.lastName].filter(Boolean).join(' ');
    var colW = (WIDTH - 6) / 4;
    [
      ['sheet.patient', fullName, LEFT, 2 * colW],
      ['sheet.birthDate', m.patient.birth ? formatDate(m.patient.birth) : '', LEFT + 2 * colW + 3, colW],
      ['sheet.visitDate', m.patient.visit ? formatDate(m.patient.visit) : '', LEFT + 3 * colW + 6, colW]
    ].forEach(function (c) {
      page.text(c[2], y + ascent(8), t(c[0]).toUpperCase(), { size: 8, color: '#444' });
      if (c[1]) page.text(c[2], y + lineH(8) + 0.5 + ascent(11), c[1], { size: 11, bold: true });
      page.line(c[2], y + lineH(8) + 7, c[2] + c[3], y + lineH(8) + 7, { color: '#999', width: 0.5 });
    });
    y += lineH(8) + 7 + 3;

    // ---------------------------------------------------------------- rischio
    (function () {
      var boxX = LEFT, pad = 4, innerX = boxX + pad, innerW = WIDTH - 2 * pad;
      var numW = m.risk.percent !== null ? 32 : 0;
      var textX = innerX + (numW ? numW + 6 : 0), textW = innerW - (numW ? numW + 6 : 0);
      var level = t('sheet.riskLevel', { category: t('categories.' + m.risk.category) });
      var sentence = m.risk.percent !== null
        ? (m.risk.perHundred < 1 ? t('sheet.perHundredLess1') : t('sheet.perHundred', { n: m.risk.perHundred }))
        : t('sheet.fromConditions', { category: t('categories.' + m.risk.category) });

      var h2H = lineH(11) + 1.5;
      var levelH = paragraph(textX, 0, textW, [{ text: level, bold: true }], 13, '#000', false);
      var sentH = paragraph(textX, 0, textW, sentence, 9.5, '#000', false);
      var textH = levelH + 1 + sentH;
      var numH = numW ? 28 * 0.3528 + 1 + lineH(8.5) : 0;
      var mainH = Math.max(textH, numH);
      var segs = m.risk.scale;
      var segH = 1.5 + lineH(9.5) + (m.risk.thresholds ? lineH(7.5) : 0) + 0.8 + lineH(8.5) + 1.6;
      var boxH = 3 + h2H + mainH + 2.5 + segH + 3;
      newPageIfNeeded(boxH);

      page.rect(boxX, y, WIDTH, boxH, { stroke: '#000', width: 1, radius: 3 });
      var by = y + 3;
      page.text(innerX, by + ascent(11), t('sheet.yourRisk'), { size: 11, bold: true });
      by += h2H;

      var mainTop = by;
      if (numW) {
        var nTop = mainTop + (mainH - numH) / 2;
        var cx = innerX + numW / 2;
        page.text(cx, nTop + 28 * 0.3528 * 0.86, m.risk.percent.toFixed(1) + '%', { size: 28, bold: true, align: 'center' });
        page.text(cx, nTop + 28 * 0.3528 + 1 + ascent(8.5), t('sheet.inTenYears'), { size: 8.5, color: '#333', align: 'center' });
      }
      var tTop = mainTop + (mainH - textH) / 2;
      tTop += paragraph(textX, tTop, textW, [{ text: level, bold: true }], 13, '#000') + 1;
      paragraph(textX, tTop, textW, sentence, 9.5, '#000');
      by = mainTop + mainH + 2.5;

      // Scala colorata: testo e marcatore leggibili anche in bianco e nero
      var gap = 1.5, sw = (innerW - gap * (segs.length - 1)) / segs.length;
      segs.forEach(function (c, i) {
        var sx = innerX + i * (sw + gap), cur = c === m.risk.category;
        page.rect(sx, by, sw, segH, { fill: cur ? SEG_CURRENT[c] : SEG_FILL[c], stroke: cur ? '#000' : '#666', width: cur ? 2.2 : 0.6, radius: 1.5 });
        var cx = sx + sw / 2, ly = by + 1.5;
        var lsize = cur ? 9.5 : 8.5;
        page.text(cx, ly + ascent(lsize) + (lineH(9.5) - lineH(lsize)) / 2, t('categories.' + c), { size: lsize, bold: true, align: 'center' });
        ly += lineH(9.5);
        if (m.risk.thresholds) {
          var range = sheet.rangeText(m.risk.scheme, m.risk.thresholds, i);
          if (range) page.text(cx, ly + ascent(7.5), range, { size: 7.5, color: '#222', align: 'center' });
          ly += lineH(7.5);
        }
        if (cur) page.text(cx, ly + 0.8 + ascent(8.5), '▲ ' + t('sheet.you'), { size: 8.5, bold: true, align: 'center' });
      });
      y += boxH + 3;
    })();

    // ---------------------------------------------------------------- valori e obiettivi
    (function () {
      var rowsH = m.rows.length * (lineH(9.5) + 2) + lineH(8) + 2;
      newPageIfNeeded(lineH(11) + 1.5 + rowsH + 8);
      page.text(LEFT, y + ascent(11), t('sheet.values'), { size: 11, bold: true });
      y += lineH(11) + 1.5;
      var cols = [LEFT, LEFT + WIDTH * 0.34, LEFT + WIDTH * 0.34 + (WIDTH * 0.66 - 8) * 0.5, RIGHT - 8];
      var pad = 2;
      ['', t('sheet.colValue'), t('sheet.colTarget')].forEach(function (s, i) {
        if (s) page.text(cols[i] + pad, y + 1 + ascent(8), s, { size: 8, bold: true, color: '#333' });
      });
      y += lineH(8) + 2;
      page.line(LEFT, y, RIGHT, y, { width: 0.8 });
      m.rows.forEach(function (r) {
        var v = r.value;
        if (r.key === 'smoking') v = t(r.value === 'yes' ? 'sheet.smokingYes' : 'sheet.smokingNo');
        else if (r.key === 'ldl' && v && r.ldlSource === 'friedewald') v += ' ' + t('sheet.ldlCalculated');
        var target = r.target ? t('sheet.target.' + r.target)
          : (isNum(r.targetValue) ? t('sheet.target.below', { value: r.targetValue.toFixed(1) }) : '—');
        var cells = [
          { text: t('sheet.row.' + r.key), bold: true, w: cols[1] - cols[0] },
          { text: v || '—', color: v ? '#000' : '#666', w: cols[2] - cols[1] },
          { text: target, w: cols[3] - cols[2] }
        ];
        var heights = cells.map(function (c) { return PDF.wrap([{ text: c.text, bold: !!c.bold }], 9.5, c.w - 2 * pad).length; });
        var h = Math.max.apply(null, heights) * lineH(9.5) + 2;
        cells.forEach(function (c, i) {
          paragraph(cols[i] + pad, y + 1, c.w - 2 * pad, [{ text: c.text, bold: !!c.bold }], 9.5, c.color || '#000');
        });
        if (r.status) {
          page.text(RIGHT - 4, y + 1 + ascent(11), r.status === 'ok' ? '✓' : '✗', { size: 11, align: 'center' });
        }
        y += h;
        page.line(LEFT, y, RIGHT, y, { color: '#999', width: 0.5 });
      });
      y += 1.2;
      y += paragraph(LEFT, y, WIDTH, t('sheet.sbpNote'), 7.8, '#333') + 3;
    })();

    // ---------------------------------------------------------------- cosa cambia se
    if (m.whatIf) {
      (function () {
        var items = [{ label: t('sheet.whatIf.now'), value: t('sheet.outOf100', { n: fmt1(m.whatIf.base) }) }]
          .concat(m.whatIf.scenarios.map(function (s) {
            return { label: t('sheet.whatIf.' + s.id), value: t('sheet.outOf100', { n: fmt1(s.percent) }), bold: s.id === 'all' };
          }));
        var pad = 4, colGap = 8, colW = (WIDTH - 2 * pad - colGap) / 2;
        // altezza di ogni elemento (l'etichetta può andare a capo)
        var hs = items.map(function (it) {
          var vw = PDF.measure(it.value, 9.5, true);
          return PDF.wrap([{ text: it.label, bold: !!it.bold }], 9.5, colW - vw - 3).length * lineH(9.5) + 1.2;
        });
        var rowsN = Math.ceil(items.length / 2), rowH = [];
        for (var i = 0; i < rowsN; i++) rowH.push(Math.max(hs[2 * i] || 0, hs[2 * i + 1] || 0));
        var listH = rowH.reduce(function (a, b) { return a + b; }, 0);
        var noteH = paragraph(0, 0, WIDTH - 2 * pad, t('sheet.whatIfNote'), 7.8, '#333', false);
        var boxH = 2 + lineH(11) + 1.5 + listH + 1.2 + noteH + 2;
        newPageIfNeeded(boxH);
        page.rect(LEFT, y, WIDTH, boxH, { fill: '#f4f6f8', stroke: '#666', width: 0.6, radius: 2 });
        var by = y + 2;
        page.text(LEFT + pad, by + ascent(11), t('sheet.whatIfTitle'), { size: 11, bold: true });
        by += lineH(11) + 1.5;
        // ordine per righe, come la griglia a due colonne del foglio stampato
        for (var r = 0; r < rowsN; r++) {
          [0, 1].forEach(function (c) {
            var it = items[2 * r + c];
            if (!it) return;
            var x = LEFT + pad + c * (colW + colGap);
            var vw = PDF.measure(it.value, 9.5, true);
            paragraph(x, by + 0.6, colW - vw - 3, [{ text: it.label, bold: !!it.bold }], 9.5, '#000');
            page.text(x + colW, by + 0.6 + ascent(9.5), it.value, { size: 9.5, bold: true, align: 'right' });
            page.line(x, by + rowH[r], x + colW, by + rowH[r], { color: '#999', width: 0.4, dash: [0.4, 1.6] });
          });
          by += rowH[r];
        }
        by += 1.2;
        paragraph(LEFT + pad, by, WIDTH - 2 * pad, t('sheet.whatIfNote'), 7.8, '#333');
        y += boxH + 3;
      })();
    }

    // ---------------------------------------------------------------- consigli
    (function () {
      var colGap = 8, indent = 4, colW = (WIDTH - indent - colGap) / 2;
      var tips = m.tips.map(function (k) {
        var segs = [{ text: t('sheet.tips.' + k + '.title') + ' ', bold: true }, { text: t('sheet.tips.' + k + '.text') }];
        return { segs: segs, h: PDF.wrap(segs, 9.5, colW - indent).length * lineH(9.5) + 1.2 };
      });
      var rowsN = Math.ceil(tips.length / 2), rowH = [];
      for (var i = 0; i < rowsN; i++) rowH.push(Math.max(tips[2 * i].h, tips[2 * i + 1] ? tips[2 * i + 1].h : 0));
      newPageIfNeeded(lineH(11) + 1.5 + rowH.reduce(function (a, b) { return a + b; }, 0));
      page.text(LEFT, y + ascent(11), t('sheet.tipsTitle'), { size: 11, bold: true });
      y += lineH(11) + 1.5;
      for (var r = 0; r < rowsN; r++) {
        [0, 1].forEach(function (c) {
          var tip = tips[2 * r + c];
          if (!tip) return;
          var x = LEFT + indent + c * (colW + colGap);
          page.text(x - 3, y + ascent(9.5), '•', { size: 9.5 });
          paragraph(x, y, colW - indent, tip.segs, 9.5, '#000');
        });
        y += rowH[r];
      }
    })();

    // ---------------------------------------------------------------- invito a parlarne
    (function () {
      var pad = 4, h = paragraph(0, 0, WIDTH - 2 * pad, [{ text: t('sheet.discuss'), bold: true }], 9.5, '#000', false) + 4;
      y += 2.5;
      newPageIfNeeded(h + 8);   // con il piè di pagina
      page.rect(LEFT, y, WIDTH, h, { fill: '#f4f6f8' });
      page.line(LEFT + 0.35, y, LEFT + 0.35, y + h, { width: 2 });
      paragraph(LEFT + pad, y + 2, WIDTH - 2 * pad, [{ text: t('sheet.discuss'), bold: true }], 9.5, '#000');
      y += h;
    })();

    // ---------------------------------------------------------------- piè di pagina
    y += 3;
    page.line(LEFT, y, RIGHT, y, { color: '#999', width: 0.5 });
    var model = m.model && !m.risk.fromConditions
      ? t('sheet.footModel', { model: m.model, region: t('regions.' + m.region + 'Short') })
      : t('sheet.footNoModel');
    var dateText = t('sheet.printed', { date: formatDate(today) });
    var dateW = PDF.measure(dateText, 7.5);
    var fh = paragraph(LEFT, y + 1.5, WIDTH - dateW - 4, model, 7.5, '#444');
    page.text(RIGHT, y + 1.5 + ascent(7.5), dateText, { size: 7.5, color: '#444', align: 'right' });
    y += 1.5 + fh;

    return doc.output();
  }

  /** Titolo del documento: "SCORE2 - Cognome Nome - 22.11.2026". */
  function title(patient, formatDate) {
    return ['SCORE2', [patient.lastName, patient.firstName].filter(Boolean).join(' '),
      patient.visit ? formatDate(patient.visit) : ''].filter(Boolean).join(' - ');
  }

  /**
   * Nome del file: il titolo senza accenti né caratteri vietati (Müller → Mueller, Città → Citta).
   * Alcuni browser e sistemi rifiutano i nomi di file non ASCII e ripiegano su un nome generico.
   */
  function fileName(patient, formatDate) {
    var map = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'Ä': 'Ae', 'Ö': 'Oe', 'Ü': 'Ue', 'ß': 'ss' };
    var s = title(patient, formatDate)
      .replace(/[äöüÄÖÜß]/g, function (c) { return map[c]; })
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7e]+/g, '')
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, ' ').trim();
    return (s || 'SCORE2') + '.pdf';
  }

  // ------------------------------------------------------------------ solo browser

  /**
   * Converte il logo (data URL PNG, JPG, SVG, WebP, GIF) in JPEG su sfondo bianco, per il PDF.
   * @returns {Promise<{bytes, width, height}|null>} null se manca o non si riesce a leggerlo
   */
  function prepareLogo(dataUrl) {
    if (!dataUrl) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width || 300, h = img.naturalHeight || img.height || 100;
          // circa 300 dpi alla dimensione stampata (al massimo 50 × 16 mm)
          var scale = Math.min(600 / w, 190 / h, 4);
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw; canvas.height = ch;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          var b64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
          var bin = atob(b64), bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve({ bytes: bytes, width: cw, height: ch });
        } catch (e) { resolve(null); }
      };
      img.onerror = function () { resolve(null); };
      img.src = dataUrl;
    });
  }

  /** Scarica i byte come file PDF. */
  function download(bytes, name) {
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  var api = { build: build, title: title, fileName: fileName, prepareLogo: prepareLogo, download: download };
  if (isNode) module.exports = api;
  else NS.sheetPdf = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
