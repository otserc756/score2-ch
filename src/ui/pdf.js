/*
 * Piccolo generatore di PDF, senza librerie esterne e senza rete.
 * Usa Helvetica, uno dei font standard di ogni lettore PDF: nessun font da incorporare.
 * I pochi simboli che Helvetica non ha (✓ ✗ ▲ ≥ ≤) sono disegnati come tracciati.
 * Coordinate in millimetri, origine in alto a sinistra; y del testo = linea di base.
 * Funzioni pure: gira anche in Node, per i test.
 */
(function (root) {
  'use strict';
  var isNode = typeof module === 'object' && module.exports;

  var MM = 72 / 25.4;
  var A4 = { w: 210, h: 297 };

  // Larghezze dei caratteri (1/1000 em) per i codici WinAnsi 32–255 (metriche Adobe AFM)
  var W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
  var W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];

  // Unicode → WinAnsi per i codici 0x80–0x9F (gli altri da 0xA0 coincidono con Latin-1)
  var WINANSI = {
    0x20ac: 0x80, 0x201a: 0x82, 0x192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
    0x2c6: 0x88, 0x2030: 0x89, 0x160: 0x8a, 0x2039: 0x8b, 0x152: 0x8c, 0x17d: 0x8e, 0x2018: 0x91,
    0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2dc: 0x98,
    0x2122: 0x99, 0x161: 0x9a, 0x203a: 0x9b, 0x153: 0x9c, 0x17e: 0x9e, 0x178: 0x9f
  };
  // Simboli che Helvetica non ha: si disegnano come tracciati vettoriali (1000 unità = 1 em, origine sulla linea di base).
  // Così non dipendono dai font Symbol o ZapfDingbats, che non tutti i lettori PDF hanno.
  var CHECK = { w: 720, stroke: 115, paths: [[[90, 300], [280, 90], [640, 640]]] };
  var CROSS = { w: 660, stroke: 115, paths: [[[110, 70], [550, 630]], [[110, 630], [550, 70]]] };
  var GLYPHS = {
    0x2265: { w: 584, stroke: 65, paths: [[[100, 600], [484, 430], [100, 260]], [[100, 110], [484, 110]]] },  // ≥
    0x2264: { w: 584, stroke: 65, paths: [[[484, 600], [100, 430], [484, 260]], [[100, 110], [484, 110]]] },  // ≤
    0x2713: CHECK, 0x2714: CHECK,   // ✓ ✔
    0x2717: CROSS, 0x2718: CROSS,   // ✗ ✘
    0x25b2: { w: 760, fill: true, paths: [[[60, 0], [700, 0], [380, 600]]] }  // ▲
  };
  var FONT_RES = { R: 'F1', B: 'F2' };

  /** Divide il testo in pezzi: [{f:'R'|'B'|'G', codes:[...], glyph, w: larghezza in 1/1000 em}] ('G' = simbolo disegnato) */
  function runs(str, bold) {
    var base = bold ? 'B' : 'R', widths = bold ? W_BOLD : W_REG;
    var out = [], cur = null;
    String(str).replace(/ /g, ' ').split('').forEach(function (ch) {
      var u = ch.charCodeAt(0), f = base, c, w;
      if (GLYPHS[u]) { out.push({ f: 'G', glyph: GLYPHS[u], codes: [], w: GLYPHS[u].w }); cur = null; return; }
      else {
        c = WINANSI[u] || (u >= 32 && u < 127 ? u : (u >= 0xa0 && u <= 0xff ? u : 63)); // 63 = "?"
        w = widths[c - 32] || 0;
      }
      if (!cur || cur.f !== f) { cur = { f: f, codes: [], w: 0 }; out.push(cur); }
      cur.codes.push(c);
      cur.w += w;
    });
    return out;
  }

  /** Larghezza del testo in mm. */
  function measure(str, size, bold) {
    var w = 0;
    runs(str, bold).forEach(function (r) { w += r.w; });
    return w / 1000 * size / MM;
  }

  /**
   * Va a capo per parole. segments: [{text, bold}] oppure una stringa.
   * @returns {Array<Array<{text,bold}>>} righe
   */
  function wrap(segments, size, maxWidth, bold) {
    if (typeof segments === 'string') segments = [{ text: segments, bold: !!bold }];
    var words = [];
    segments.forEach(function (s) {
      s.text.split(/(\s+)/).forEach(function (p) { if (p) words.push({ text: p, bold: !!s.bold, space: /^\s+$/.test(p) }); });
    });
    var lines = [], line = [], width = 0;
    words.forEach(function (wd) {
      var ww = measure(wd.space ? ' ' : wd.text, size, wd.bold);
      if (wd.space) { if (line.length) { line.push({ text: ' ', bold: wd.bold }); width += ww; } return; }
      if (line.length && width + ww > maxWidth) {
        while (line.length && line[line.length - 1].text === ' ') line.pop();
        lines.push(line); line = []; width = 0;
      }
      line.push({ text: wd.text, bold: wd.bold });
      width += ww;
    });
    while (line.length && line[line.length - 1].text === ' ') line.pop();
    if (line.length) lines.push(line);
    // unisce i pezzi vicini con lo stesso stile
    return lines.map(function (l) {
      var merged = [];
      l.forEach(function (s) {
        var last = merged[merged.length - 1];
        if (last && last.bold === s.bold) last.text += s.text; else merged.push({ text: s.text, bold: s.bold });
      });
      return merged;
    });
  }

  function num(x) { return (Math.round(x * 100) / 100).toString(); }

  function rgb(hex) {
    var h = String(hex || '#000').replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { return num(v / 255); }).join(' ');
  }

  function escCodes(codes) {
    return codes.map(function (c) {
      if (c === 40 || c === 41 || c === 92) return '\\' + String.fromCharCode(c);
      if (c < 32 || c > 126) return '\\' + ('00' + c.toString(8)).slice(-3);
      return String.fromCharCode(c);
    }).join('');
  }

  /** Stringa di testo PDF in UTF-16BE (per titolo e metadati con accenti). */
  function utf16hex(str) {
    var out = 'FEFF';
    for (var i = 0; i < str.length; i++) out += ('000' + str.charCodeAt(i).toString(16)).slice(-4).toUpperCase();
    return '<' + out + '>';
  }

  // ------------------------------------------------------------------ pagina

  function Page(doc) {
    this.doc = doc;
    this.ops = [];
    this.images = {};
  }
  Page.prototype.X = function (x) { return num(x * MM); };
  Page.prototype.Y = function (y) { return num((A4.h - y) * MM); };

  /** Testo su una riga. opts: size, bold, color, align ('left'|'center'|'right'). Restituisce la larghezza. */
  Page.prototype.text = function (x, y, str, opts) {
    opts = opts || {};
    var size = opts.size || 10;
    var w = measure(str, size, opts.bold);
    if (opts.align === 'center') x -= w / 2;
    else if (opts.align === 'right') x -= w;
    var self = this, color = rgb(opts.color), cx = x;
    runs(str, opts.bold).forEach(function (r) {
      if (r.f === 'G') self.glyph(r.glyph, cx, y, size, color);
      else self.ops.push('BT ' + color + ' rg /' + FONT_RES[r.f] + ' ' + num(size) + ' Tf ' + self.X(cx) + ' ' + self.Y(y) + ' Td (' + escCodes(r.codes) + ') Tj ET');
      cx += r.w / 1000 * size / MM;
    });
    return w;
  };

  /** Disegna un simbolo vettoriale con origine (x, y) sulla linea di base. */
  Page.prototype.glyph = function (g, x, y, size, color) {
    var self = this, k = size / 1000 / MM;   // unità del simbolo → mm
    var o = ['q', color + ' rg', color + ' RG'];
    if (g.stroke) o.push(num(g.stroke * size / 1000) + ' w 1 J 1 j');
    g.paths.forEach(function (pts) {
      o.push(pts.map(function (pt, i) {
        return self.X(x + pt[0] * k) + ' ' + self.Y(y - pt[1] * k) + (i ? ' l' : ' m');
      }).join(' ') + (g.fill ? ' h f' : ' S'));
    });
    o.push('Q');
    this.ops.push(o.join(' '));
  };

  /** Riga con pezzi in stili diversi (come restituiti da wrap). */
  Page.prototype.richLine = function (x, y, segs, opts) {
    var self = this;
    segs.forEach(function (s) {
      x += self.text(x, y, s.text, { size: opts.size, bold: s.bold, color: opts.color });
    });
  };

  function roundedPath(page, x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    var X = function (v) { return page.X(v); }, Y = function (v) { return page.Y(v); };
    if (!r) return X(x) + ' ' + Y(y + h) + ' ' + num(w * MM) + ' ' + num(h * MM) + ' re';
    var k = r * 0.5523;
    return [
      X(x + r) + ' ' + Y(y) + ' m',
      X(x + w - r) + ' ' + Y(y) + ' l',
      X(x + w - r + k) + ' ' + Y(y) + ' ' + X(x + w) + ' ' + Y(y + r - k) + ' ' + X(x + w) + ' ' + Y(y + r) + ' c',
      X(x + w) + ' ' + Y(y + h - r) + ' l',
      X(x + w) + ' ' + Y(y + h - r + k) + ' ' + X(x + w - r + k) + ' ' + Y(y + h) + ' ' + X(x + w - r) + ' ' + Y(y + h) + ' c',
      X(x + r) + ' ' + Y(y + h) + ' l',
      X(x + r - k) + ' ' + Y(y + h) + ' ' + X(x) + ' ' + Y(y + h - r + k) + ' ' + X(x) + ' ' + Y(y + h - r) + ' c',
      X(x) + ' ' + Y(y + r) + ' l',
      X(x) + ' ' + Y(y + r - k) + ' ' + X(x + r - k) + ' ' + Y(y) + ' ' + X(x + r) + ' ' + Y(y) + ' c',
      'h'
    ].join(' ');
  }

  /** Rettangolo (eventualmente arrotondato). opts: fill, stroke, width (pt), radius (mm). */
  Page.prototype.rect = function (x, y, w, h, opts) {
    opts = opts || {};
    var o = ['q'];
    if (opts.fill) o.push(rgb(opts.fill) + ' rg');
    if (opts.stroke) o.push(rgb(opts.stroke) + ' RG ' + num(opts.width || 0.5) + ' w');
    o.push(roundedPath(this, x, y, w, h, opts.radius));
    o.push(opts.fill && opts.stroke ? 'B' : opts.fill ? 'f' : 'S');
    o.push('Q');
    this.ops.push(o.join(' '));
  };

  /** Linea. opts: color, width (pt), dash ([on, off] in pt). */
  Page.prototype.line = function (x1, y1, x2, y2, opts) {
    opts = opts || {};
    var o = ['q', rgb(opts.color) + ' RG', num(opts.width || 0.5) + ' w'];
    if (opts.dash) o.push('[' + opts.dash.map(num).join(' ') + '] 0 d 1 J');
    o.push(this.X(x1) + ' ' + this.Y(y1) + ' m ' + this.X(x2) + ' ' + this.Y(y2) + ' l S', 'Q');
    this.ops.push(o.join(' '));
  };

  /** Immagine JPEG aggiunta con doc.addJpeg. */
  Page.prototype.image = function (img, x, y, w, h) {
    this.images[img.name] = img.id;
    this.ops.push('q ' + num(w * MM) + ' 0 0 ' + num(h * MM) + ' ' + this.X(x) + ' ' + this.Y(y + h) + ' cm /' + img.name + ' Do Q');
  };

  // ------------------------------------------------------------------ documento

  function Doc(meta) {
    this.meta = meta || {};
    this.pages = [];
    this.jpegs = [];
  }
  Doc.prototype.addPage = function () {
    var p = new Page(this);
    this.pages.push(p);
    return p;
  };
  /** bytes: Uint8Array del JPEG; width/height in pixel. */
  Doc.prototype.addJpeg = function (bytes, width, height) {
    var img = { name: 'Im' + (this.jpegs.length + 1), bytes: bytes, width: width, height: height };
    this.jpegs.push(img);
    return img;
  };

  /** Il PDF come Uint8Array. */
  Doc.prototype.output = function () {
    var chunks = [], offsets = [], length = 0;
    function ascii(s) {
      var b = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
      return b;
    }
    function push(b) { if (typeof b === 'string') b = ascii(b); chunks.push(b); length += b.length; }
    var objects = [];  // ogni oggetto: funzione che scrive il contenuto
    function reserve() { objects.push(null); return objects.length; }
    function set(id, writer) { objects[id - 1] = writer; }

    var catalogId = reserve(), pagesId = reserve(), infoId = reserve();
    var fontIds = {
      F1: reserve(), F2: reserve()
    };
    set(fontIds.F1, function () { push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); });
    set(fontIds.F2, function () { push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); });

    this.jpegs.forEach(function (img) {
      img.id = reserve();
      set(img.id, function () {
        push('<< /Type /XObject /Subtype /Image /Width ' + img.width + ' /Height ' + img.height +
          ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.bytes.length + ' >>\nstream\n');
        push(img.bytes);
        push('\nendstream');
      });
    });

    var fontDict = '/Font << ' + Object.keys(fontIds).map(function (k) { return '/' + k + ' ' + fontIds[k] + ' 0 R'; }).join(' ') + ' >>';
    var self = this;
    var pageIds = this.pages.map(function (p) {
      var pageId = reserve(), contentId = reserve();
      var content = p.ops.join('\n');
      set(contentId, function () { push('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'); });
      set(pageId, function () {
        var xo = Object.keys(p.images).map(function (n) {
          var img = self.jpegs.filter(function (j) { return j.name === n; })[0];
          return '/' + n + ' ' + img.id + ' 0 R';
        }).join(' ');
        push('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + num(A4.w * MM) + ' ' + num(A4.h * MM) + ']' +
          ' /Resources << ' + fontDict + (xo ? ' /XObject << ' + xo + ' >>' : '') + ' >> /Contents ' + contentId + ' 0 R >>');
      });
      return pageId;
    });

    set(pagesId, function () {
      push('<< /Type /Pages /Count ' + pageIds.length + ' /Kids [' + pageIds.map(function (i) { return i + ' 0 R'; }).join(' ') + '] >>');
    });
    var m = this.meta;
    set(catalogId, function () {
      push('<< /Type /Catalog /Pages ' + pagesId + ' 0 R' + (m.lang ? ' /Lang (' + m.lang + ')' : '') +
        ' /ViewerPreferences << /DisplayDocTitle true >> >>');
    });
    set(infoId, function () {
      var d = m.date || new Date();
      function p2(n) { return ('0' + n).slice(-2); }
      var date = 'D:' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
      push('<< /Title ' + utf16hex(m.title || '') + ' /Producer ' + utf16hex(m.producer || '') + ' /CreationDate (' + date + ') >>');
    });

    push('%PDF-1.4\n%âãÏÓ\n');
    objects.forEach(function (writer, i) {
      offsets[i] = length;
      push((i + 1) + ' 0 obj\n');
      writer();
      push('\nendobj\n');
    });
    var xref = length;
    var x = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
    offsets.forEach(function (o) { x += ('0000000000' + o).slice(-10) + ' 00000 n \n'; });
    push(x + 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root ' + catalogId + ' 0 R /Info ' + infoId + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');

    var out = new Uint8Array(length), pos = 0;
    chunks.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }

  var api = {
    A4: A4,
    create: function (meta) { return new Doc(meta); },
    measure: measure,
    wrap: wrap,
    runs: runs
  };
  if (isNode) module.exports = api;
  else (root.ESCScore = root.ESCScore || {}).pdf = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
