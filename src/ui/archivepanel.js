/*
 * Pannello «Pazienti recenti»: archivio online cifrato dei pazienti degli ultimi 15 giorni.
 *
 * - Compare solo se nelle Impostazioni c'è l'indirizzo del server.
 * - Si sblocca con la password: la chiave resta in memoria e si cancella con «Blocca»,
 *   dopo 15 minuti di inattività o chiudendo la pagina.
 * - «Salva nell'archivio» salva il modulo così com'è; se il paziente (cognome, nome, data di
 *   nascita) c'è già, lo sovrascrive e i 15 giorni ripartono.
 * - «Apri» ricarica i valori nel modulo con la data della visita di oggi, da aggiornare.
 */
(function () {
  'use strict';
  const E = window.ESCScore;
  const A = E.archive;
  const ui = E.ui;
  const form = ui.form;
  const $ = (id) => document.getElementById(id);
  const t = (k, p) => ui.t(k, p);

  const IDLE_MINUTES = 15;
  let session = null;
  let pendingSave = false;
  let lastActivity = Date.now();
  let busy = false;

  // ---------------------------------------------------------------- utilità
  function url() { return ui.getSettings().archiveUrl || ''; }
  function configured() { return A.isValidUrl(url()); }
  function cryptoAvailable() { return !!(window.crypto && window.crypto.subtle); }
  function fmt1(x) { return (Math.round(x * 10) / 10).toFixed(1); }

  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    Object.keys(attrs || {}).forEach((k) => {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach((c) => { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }

  function swissDate(d) {
    return E.age.formatSwissDate({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() });
  }

  function errorText(e) {
    if (!cryptoAvailable()) return t('archive.errors.crypto');
    const code = e && e.code;
    return ['unauthorized', 'locked', 'network', 'notConfigured'].indexOf(code) >= 0
      ? t('archive.errors.' + code) : t('archive.errors.server');
  }

  function setStatus(id, text, isError) {
    const n = $(id);
    n.textContent = text || '';
    n.classList.toggle('archive-error', !!isError);
  }

  // ---------------------------------------------------------------- modulo ↔ archivio
  /** Tutti i campi del modulo, così come sono (unità comprese). */
  function snapshot() {
    const out = {};
    Array.from(form.elements).forEach((f) => {
      if (!f.name || f.tagName === 'BUTTON') return;
      if (f.type === 'radio') { if (f.checked) out[f.name] = f.value; }
      else if (f.type === 'checkbox') out[f.name] = f.checked;
      else out[f.name] = f.value;
    });
    return out;
  }

  function restore(fields) {
    form.reset();
    Array.from(form.elements).forEach((f) => {
      if (!f.name || !Object.prototype.hasOwnProperty.call(fields, f.name)) return;
      const v = fields[f.name];
      if (f.type === 'radio') f.checked = f.value === v;
      else if (f.type === 'checkbox') f.checked = v === true;
      else f.value = v === null || v === undefined ? '' : String(v);
    });
  }

  function currentPatient() {
    const v = (n) => String(form.elements[n].value || '').trim();
    return { lastName: v('lastName'), firstName: v('firstName'), birthDate: v('birthDate'), visitDate: v('visitDate') };
  }

  function canSave() {
    const p = currentPatient();
    return !!(p.lastName && E.age.parseSwissDate(p.birthDate));
  }

  function buildRecord() {
    const p = currentPatient();
    const st = ui.getState();
    const a = st && st.assessment;
    p.birthDate = E.age.formatSwissDate(E.age.parseSwissDate(p.birthDate));
    p.fields = snapshot();
    p.summary = a ? {
      percent: a.calc && a.calc.ok ? a.score.percent : null,
      category: a.category || null,
      model: a.calc && a.calc.ok ? a.calc.model : null
    } : null;
    return p;
  }

  // ---------------------------------------------------------------- azioni
  async function save() {
    if (!canSave()) { setStatus('archive-save-status', t('archive.needName'), true); return; }
    if (!session) {
      pendingSave = true;
      toggle(true);
      setStatus('archive-status', t('archive.unlockToSave'));
      return;
    }
    const btn = $('btn-archive-save');
    btn.disabled = true;
    setStatus('archive-save-status', t('archive.saving'));
    try {
      const saved = await session.save(buildRecord());
      const time = new Date(saved.savedAt).toLocaleTimeString(ui.getLang() + '-CH', { hour: '2-digit', minute: '2-digit' });
      setStatus('archive-save-status', '✓ ' + t('archive.saved', { time: time }));
      renderList();
    } catch (e) {
      setStatus('archive-save-status', errorText(e), true);
    } finally {
      btn.disabled = !canSave();
    }
  }

  async function unlock(password) {
    if (busy || !password) return;
    if (!cryptoAvailable()) { setStatus('archive-status', t('archive.errors.crypto'), true); return; }
    busy = true;
    $('btn-archive-unlock').disabled = true;
    setStatus('archive-status', t('archive.unlocking'));
    try {
      session = await A.open(url(), password);
      $('archive-password').value = '';
      lastActivity = Date.now();
      setStatus('archive-status', '');
      render();
      if (pendingSave) {
        pendingSave = false;
        toggle(false);
        await save();
      }
    } catch (e) {
      setStatus('archive-status', errorText(e), true);
      $('archive-password').select();
    } finally {
      busy = false;
      $('btn-archive-unlock').disabled = false;
    }
  }

  function lock(message) {
    if (session) session.close();
    session = null;
    pendingSave = false;
    render();
    setStatus('archive-status', message || '');
  }

  function load(r) {
    restore(r.fields || {});
    // Nuova visita: oggi. I valori sono quelli dell'ultima visita, da aggiornare.
    form.elements.visitDate.value = E.age.formatSwissDate(E.age.today());
    ui.update();
    toggle(false);
    setStatus('archive-save-status', t('archive.loaded', { date: r.visitDate || '—' }));
    refreshSaveButton();
    form.elements.sbp.focus();
  }

  async function remove(r) {
    const name = (r.lastName || '') + ' ' + (r.firstName || '');
    if (!window.confirm(t('archive.deleteConfirm', { name: name.trim() }))) return;
    try {
      await session.remove(r.id);
      setStatus('archive-status', '');
      renderList();
    } catch (e) {
      setStatus('archive-status', errorText(e), true);
    }
  }

  // ---------------------------------------------------------------- disegno
  function renderList() {
    const ul = $('archive-list');
    ul.textContent = '';
    if (!session) return;
    const list = session.records();
    if (!list.length) {
      ul.appendChild(el('li', { class: 'muted', text: t('archive.empty') }));
      return;
    }
    list.forEach((r) => {
      const meta = [t('archive.visit', { date: r.visitDate || '—' })];
      const s = r.summary;
      if (s && typeof s.percent === 'number') meta.push(fmt1(s.percent) + '%');
      if (s && s.category) meta.push(t('categories.label', { category: t('categories.' + s.category) }));
      const exp = A.expiresAt(r);
      if (exp) meta.push(t('archive.expires', { date: swissDate(exp) }));

      const open = el('button', { type: 'button', class: 'btn btn-primary', text: t('archive.load') });
      open.addEventListener('click', () => load(r));
      const del = el('button', { type: 'button', class: 'btn btn-danger', text: t('archive.delete') });
      del.addEventListener('click', () => remove(r));
      ul.appendChild(el('li', null, [
        el('div', null, [
          el('div', { class: 'archive-who', text: (r.lastName || '').toUpperCase() + ' ' + (r.firstName || '') + ' · ' + (r.birthDate || '') }),
          el('div', { class: 'archive-meta', text: meta.join(' · ') })
        ]),
        el('div', { class: 'archive-actions' }, [open, del])
      ]));
    });
  }

  function render() {
    const on = configured();
    $('btn-archive').hidden = !on;
    $('archive-save').hidden = !on;
    if (!on && session) { session.close(); session = null; }
    $('archive-unlock').hidden = !on || !!session;
    $('btn-archive-lock').hidden = !session;
    $('archive-unlock-hint').textContent = on ? t('archive.lockedHint') : t('archive.notConfigured');
    renderList();
    refreshSaveButton();
  }

  function refreshSaveButton() {
    $('btn-archive-save').disabled = !canSave();
  }

  function toggle(open) {
    const d = $('archive');
    const show = open === undefined ? d.hidden : open;
    d.hidden = !show;
    $('btn-archive').setAttribute('aria-expanded', String(show));
    if (show) {
      if (!session) $('archive-password').focus();
      else $('btn-archive-close').focus();
    } else {
      pendingSave = false;
    }
  }

  // ---------------------------------------------------------------- impostazioni: preparazione del server
  function renderSettings() {
    const u = url();
    const hint = $('s-archiveUrl-hint');
    const invalid = !!u && !A.isValidUrl(u);
    hint.textContent = invalid ? t('settings.archiveUrlInvalid') : t('settings.archiveUrlHelp');
    hint.classList.toggle('archive-error', invalid);
    $('s-archive-setup-help').textContent = t('settings.archiveSetupHelp', { min: A.MIN_PASSWORD });
  }

  async function generateServerValues() {
    const pw1 = $('s-archive-pw1').value, pw2 = $('s-archive-pw2').value;
    $('s-archive-values').hidden = true;
    if (!cryptoAvailable()) { setStatus('s-archive-setup-status', t('archive.errors.crypto'), true); return; }
    if (pw1.length < A.MIN_PASSWORD) { setStatus('s-archive-setup-status', t('settings.archiveTooShort', { min: A.MIN_PASSWORD }), true); return; }
    if (pw1 !== pw2) { setStatus('s-archive-setup-status', t('settings.archiveMismatch'), true); return; }
    const btn = $('s-archive-generate');
    btn.disabled = true;
    setStatus('s-archive-setup-status', t('settings.archiveGenerating'));
    try {
      const salt = A.newSalt();
      const keys = await A.deriveKeys(pw1, salt);
      $('s-archive-salt').value = salt;
      $('s-archive-hash').value = await A.tokenHash(keys.token);
      $('s-archive-values').hidden = false;
      $('s-archive-pw1').value = $('s-archive-pw2').value = '';
      setStatus('s-archive-setup-status', '');
    } catch (e) {
      setStatus('s-archive-setup-status', t('archive.errors.crypto'), true);
    } finally {
      btn.disabled = false;
    }
  }

  // ---------------------------------------------------------------- avvio
  function init() {
    $('btn-archive').addEventListener('click', () => toggle());
    $('btn-archive-close').addEventListener('click', () => toggle(false));
    $('btn-archive-lock').addEventListener('click', () => lock());
    $('btn-archive-save').addEventListener('click', save);
    $('archive-unlock').addEventListener('submit', (e) => { e.preventDefault(); unlock($('archive-password').value); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('archive').hidden) toggle(false); });

    // Il pulsante «Salva» si abilita con cognome e data di nascita; il messaggio precedente sparisce
    const onEdit = () => { refreshSaveButton(); setStatus('archive-save-status', ''); };
    form.addEventListener('input', onEdit);
    $('btn-new').addEventListener('click', onEdit);

    $('s-archive-generate').addEventListener('click', generateServerValues);
    ['s-archive-pw1', 's-archive-pw2'].forEach((id) => {
      $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); generateServerValues(); } });
    });
    ['s-archive-salt', 's-archive-hash'].forEach((id) => $(id).addEventListener('focus', (e) => e.target.select()));
    $('btn-settings').addEventListener('click', renderSettings);

    // Blocco automatico dopo un periodo senza attività
    ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { lastActivity = Date.now(); }, true));
    setInterval(() => {
      if (session && Date.now() - lastActivity > IDLE_MINUTES * 60 * 1000) {
        lock(t('archive.autoLocked', { minutes: IDLE_MINUTES }));
      }
    }, 30 * 1000);

    render();
    renderSettings();
  }

  E.archivePanel = {
    refresh: () => { render(); renderSettings(); },
    isUnlocked: () => !!session
  };

  init();
})();
