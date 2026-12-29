(function () {
  'use strict';
  const STORAGE_KEY = 'siddur_app_state_v2';
  const OLD_STORAGE_KEY = 'siddur_app_state_v1';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const stripNikud = (s) => String(s || '').replace(/[֑-ׇ]/g, '');
  const plainOf = (html) => stripNikud(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const DEFAULT_STATE = {
    theme: 'oled', accent: '#e5be5f',
    fontFamily: "'Frank Ruhl Libre', 'David Libre', serif", contentWidth: '820px',
    fontSize: 24, lineHeight: 1.85, letterSpacing: 0,
    showNikud: true, showInstructions: true, highlightInsertions: true, autoWakeLock: false,
    location: null, dateOverride: null, edits: {}, customPrayers: [],
    names: { refuah: [], nishmat: [] }
  };
  let state = loadState();
  let currentPrayerId = null, editMode = false, editingSection = null;
  let drawerTab = 'prayers', wakeLock = null, autoScrollTimer = null, searchIndex = null;

  function sanitizeState(raw) {
    const s = Object.assign({}, DEFAULT_STATE, raw && typeof raw === 'object' ? raw : {});
    s.edits = s.edits && typeof s.edits === 'object' && !Array.isArray(s.edits) ? s.edits : {};
    s.customPrayers = Array.isArray(s.customPrayers)
      ? s.customPrayers.filter((c) => c && typeof c.title === 'string' && typeof c.text === 'string')
          .map((c) => ({ id: String(c.id || ('custom-' + Math.random().toString(36).slice(2, 9))),
            title: c.title, desc: String(c.desc || ''), text: c.text })) : [];
    const n = s.names && typeof s.names === 'object' ? s.names : {};
    s.names = { refuah: Array.isArray(n.refuah) ? n.refuah.map(String).filter(Boolean) : [],
                nishmat: Array.isArray(n.nishmat) ? n.nishmat.map(String).filter(Boolean) : [] };
    if (s.location && (typeof s.location.lat !== 'number' || typeof s.location.lon !== 'number')) s.location = null;
    return s;
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return sanitizeState(JSON.parse(raw));
      const old = localStorage.getItem(OLD_STORAGE_KEY);
      if (old) {
        const migrated = sanitizeState(JSON.parse(old));
        migrated.edits = {};
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    } catch (e) { /* ignore */ }
    return sanitizeState(null);
  }
  function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {} }
  function currentDate() {
    if (state.dateOverride) {
      const d = new Date(state.dateOverride + 'T12:00:00');
      if (!isNaN(d)) return d;
    }
    return new Date();
  }
  const info = () => SiddurCalendar.getHalachicInfo(currentDate());
  const location = () => state.location || SiddurCalendar.DEFAULT_LOCATION;
  const tokens = () => SiddurData.getDynamicTokens(info(), state.names);
  const prayerById = (id) => SiddurData.PRAYERS.find((p) => p.id === id);
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 2600);
  }

  const ALLOWED = { P: 1, B: 1, STRONG: 1, SMALL: 1, BIG: 1, BR: 1, I: 1, EM: 1, SPAN: 1 };
  function sanitizeHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    (function walk(node) {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType !== 1) return;
        if (!ALLOWED[child.tagName]) { child.replaceWith(document.createTextNode(child.textContent)); return; }
        Array.from(child.attributes).forEach((a) => {
          if (!(a.name === 'class' && /^(head|ins|prayer-insertion)$/.test(a.value))) child.removeAttribute(a.name);
        });
        walk(child);
      });
    })(tpl.content);
    return tpl.innerHTML;
  }
  function applyTokens(html) {
    const t = tokens();
    return String(html || '').replace(/\{\{([A-Z_]+)\}\}/g, (m, k) =>
      t[k] ? '<span class="prayer-insertion">' + esc(t[k]) + '</span>' : '');
  }
  function renderSectionText(section, edit) {
    if (edit && typeof edit.text === 'string') {
      return applyTokens(edit.text.split(/\n{2,}/)
        .map((p) => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join(''));
    }
    return applyTokens(sanitizeHtml(section.text));
  }
  function stripNikudInDom(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach((n) => { n.nodeValue = stripNikud(n.nodeValue); });
  }

  function insertionsBoxHtml(prayerId) {
    const daily = ['shacharit', 'mincha', 'arvit', 'birkat-hamazon', 'shacharit-shabbat',
      'arvit-shabbat', 'mincha-shabbat', 'musaf-shabbat'];
    if (!daily.includes(prayerId)) return '';
    const i = info(), t = tokens(), rows = [];
    rows.push(['בברכת גבורות', i.isWinterGashem ? 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם' : 'מוֹרִיד הַטָּל']);
    if (prayerId !== 'birkat-hamazon') rows.push(['בברכת השנים',
      i.isTalUMatarIsrael ? 'בָּרֵךְ עָלֵינוּ … וְתֵן טַל וּמָטָר לִבְרָכָה' : 'בָּרְכֵנוּ … וְתֵן בְּרָכָה']);
    if (i.isAseretYemeiTeshuva) rows.push(['עשרת ימי תשובה',
      'זָכְרֵנוּ לְחַיִּים · מִי כָמוֹךָ אָב הָרַחֲמָן · הַמֶּלֶךְ הַקָּדוֹשׁ · הַמֶּלֶךְ הַמִּשְׁפָּט · וּכְתֹב לְחַיִּים טוֹבִים · וּבְסֵפֶר חַיִּים']);
    if (t.YAALEH_VEYAVO) rows.push(['יעלה ויבוא (בעמידה ובברכת המזון)', t.YAALEH_VEYAVO]);
    if (t.AL_HANISIM) rows.push(['על הניסים (בהודאה ובברכת המזון)', t.AL_HANISIM]);
    if (t.ANENU && (prayerId === 'shacharit' || prayerId === 'mincha'))
      rows.push(['עננו (בשומע תפילה; ש״ץ בין גואל לרופא)', t.ANENU]);
    if (t.NACHEM && prayerId === 'mincha') rows.push(['נחם (בבונה ירושלים במנחה)', t.NACHEM]);
    if (i.noTachanun) rows.push(['תחנון', 'אין אומרים תחנון היום']);
    return '<div class="insertions-box"><div class="insertions-box-title">תוספות להיום — ' +
      esc(i.formattedHebrew) + '</div>' + rows.map(([k, v]) =>
        '<div class="insertion-row"><strong>' + esc(k) + ':</strong> <span class="prayer-insertion">' +
        esc(v) + '</span></div>').join('') + '</div>';
  }

  function todayPrayerIds(i) {
    const ids = [], add = (id) => { if (id && !ids.includes(id)) ids.push(id); };
    if (i.isElulSelichot || i.isAseretYemeiTeshuva) add('selichot');
    if (i.isErevRoshHashana) add('hatarat-nedarim');
    if (i.isRoshHashanah) { add('rosh-hashana-arvit'); add('rosh-hashana-shacharit'); add('rosh-hashana-musaf'); }
    if (i.isErevYomKippur) add('yom-kippur-erev');
    if (i.isYomKippur) { add('yom-kippur-arvit'); add('yom-kippur-shacharit'); add('yom-kippur-musaf-neila'); }
    if (i.isShabbat) ['erev-shabbat', 'arvit-shabbat', 'shacharit-shabbat', 'musaf-shabbat', 'mincha-shabbat', 'motzei-shabbat'].forEach(add);
    else if (i.isFriday) { add('erev-shabbat'); add('arvit-shabbat'); }
    if (i.isRoshChodesh) add('rosh-chodesh');
    if (i.isChanukah) add('chanukah');
    if (i.isPurim || i.isShushanPurim || i.isPurimKatan) add('purim');
    if (i.isTishaBav) add('tisha-bav'); else if (i.isTaanit) add('fasts');
    if (i.isPesach) add('pesach');
    if (i.isShavuot) add('shavuot');
    if (i.isSukkot && !i.isShminiAtzeret) add('sukkot');
    if (i.isShminiAtzeret) add('shemini-atzeret');
    if (i.isCholHaMoedPesach || i.isCholHaMoedSukkot) add('regalim');
    if (i.omerDay > 0) add('omer');
    if (i.isHallelFull || i.isHallelHalf) add('hallel');
    if (!i.isShabbat && !i.isRoshHashanah && !i.isYomKippur) {
      add('birkot-hashachar'); add('shacharit'); add('mincha'); add('arvit');
    }
    add('shema-hamita');
    return ids;
  }

  const cardHtml = (p) => '<button class="prayer-card" data-open-prayer="' + esc(p.id) + '">' +
    '<span class="prayer-card-top"><span class="prayer-card-title">' + esc(p.title) + '</span>' +
    '<span class="prayer-card-tag">' + esc(p.tag || '') + '</span></span>' +
    '<span class="prayer-card-desc">' + esc(p.desc || '') + '</span>' +
    '<span class="prayer-card-meta">' + p.sections.length + ' קטעים</span></button>';

  function bindOpenButtons(root) {
    root.querySelectorAll('[data-open-prayer]').forEach((b) =>
      b.addEventListener('click', () => openPrayer(b.dataset.openPrayer, b.dataset.openSection || null)));
  }

  function renderHome() {
    const i = info();
    $('homeHebrewDate').textContent = i.formattedHebrew + (state.dateOverride ? ' (סימולטור)' : '');
    $('homeGregDate').textContent = i.formattedGreg;
    $('drawerDateLabel').textContent = i.formattedHebrew;
    $('locationLabel').textContent = '📍 ' + location().name;
    $('activeInsertionsBar').innerHTML = i.badges.map((b) => b.prayerId
      ? '<button class="insertion-chip' + (b.highlight ? ' highlight' : '') + '" data-open-prayer="' +
        esc(b.prayerId) + '">' + esc(b.label) + '</button>'
      : '<span class="insertion-chip' + (b.highlight ? ' highlight' : '') + '">' + esc(b.label) + '</span>').join('');
    bindOpenButtons($('activeInsertionsBar'));
    $('zmanimStrip').innerHTML = SiddurCalendar.calculateZmanim(currentDate(), location())
      .map((z) => '<span class="zman"><small>' + esc(z.name) + '</small><strong>' + esc(z.time) + '</strong></span>').join('');
    const query = stripNikud(($('homeSearchInput').value || '').trim());
    const grid = $('prayerGrid'), todayBox = $('todaySection');
    if (query.length >= 2) {
      todayBox.innerHTML = '';
      grid.innerHTML = searchResultsHtml(query);
      bindOpenButtons(grid);
      return;
    }
    todayBox.innerHTML = '<h2 class="section-heading">להיום</h2><div class="prayer-grid">' +
      todayPrayerIds(i).map(prayerById).filter(Boolean).map(cardHtml).join('') + '</div>';
    grid.innerHTML = SiddurData.CATEGORIES.map((cat) => {
      const items = SiddurData.PRAYERS.filter((p) => p.category === cat.id);
      return items.length ? '<h2 class="section-heading">' + esc(cat.label) + '</h2>' +
        '<div class="prayer-grid">' + items.map(cardHtml).join('') + '</div>' : '';
    }).join('');
    bindOpenButtons(todayBox); bindOpenButtons(grid); renderCustomGrid();
  }

  function buildSearchIndex() {
    if (searchIndex) return searchIndex;
    searchIndex = [];
    SiddurData.PRAYERS.forEach((p) => {
      searchIndex.push({ prayer: p, section: null, hay: plainOf(p.title + ' ' + p.desc + ' ' + p.tag) });
      p.sections.forEach((s) => searchIndex.push(
        { prayer: p, section: s, hay: plainOf(s.title) + ' ' + plainOf(s.text) }));
    });
    return searchIndex;
  }
  function searchResultsHtml(query) {
    const q = query.replace(/\s+/g, ' '), results = [], seen = new Set();
    for (const e of buildSearchIndex()) {
      if (!e.hay.includes(q)) continue;
      if (!e.section) { seen.add(e.prayer.id); results.push(e); }
      else if (plainOf(e.section.title).includes(q) || !seen.has(e.prayer.id)) results.push(e);
      if (results.length >= 60) break;
    }
    if (!results.length) return '<p class="muted-note">לא נמצאו תוצאות עבור ״' + esc(query) + '״.</p>';
    return '<h2 class="section-heading">תוצאות חיפוש</h2><div class="search-results">' + results.map((r) => {
      const idx = r.hay.indexOf(q);
      const snippet = r.section && idx > 0
        ? '…' + r.hay.slice(Math.max(0, idx - 40), idx + q.length + 60) + '…' : (r.prayer.desc || '');
      return '<button class="search-result" data-open-prayer="' + esc(r.prayer.id) + '"' +
        (r.section ? ' data-open-section="' + esc(r.section.id) + '"' : '') + '><strong>' +
        esc(r.section ? r.prayer.title + ' — ' + r.section.title : r.prayer.title) +
        '</strong><small>' + esc(snippet) + '</small></button>';
    }).join('') + '</div>';
  }

  function renderCustomGrid() {
    const section = $('customPrayersSection');
    if (!state.customPrayers.length) { section.classList.add('hidden'); return; }
    section.classList.remove('hidden');
    $('customPrayerGrid').innerHTML = state.customPrayers.map((c) =>
      '<div class="prayer-card custom-card"><button class="custom-open" data-open-custom="' + esc(c.id) + '">' +
      '<span class="prayer-card-title">' + esc(c.title) + '</span>' +
      '<span class="prayer-card-desc">' + esc(c.desc || '') + '</span></button>' +
      '<button class="link-btn danger" data-delete-custom="' + esc(c.id) + '">מחק</button></div>').join('');
    $('customPrayerGrid').querySelectorAll('[data-open-custom]').forEach((b) =>
      b.addEventListener('click', () => openCustomPrayer(b.dataset.openCustom)));
    $('customPrayerGrid').querySelectorAll('[data-delete-custom]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!confirm('למחוק את התפילה האישית?')) return;
        state.customPrayers = state.customPrayers.filter((c) => c.id !== b.dataset.deleteCustom);
        saveState(); renderHome(); renderDrawer();
      }));
  }

  function showHome() {
    currentPrayerId = null;
    $('prayerView').classList.add('hidden');
    $('homeView').classList.remove('hidden');
    $('floatingToolbar').classList.add('hidden');
    $('headerTitle').textContent = 'סידור תפילה';
    $('headerSubtitle').textContent = 'עדות המזרח';
    stopAutoScroll(); renderHome(); window.scrollTo(0, 0);
  }
  function gotoSection(id) {
    const el = $('sec-' + id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' });
  }
  function openPrayer(id, sectionId) {
    const p = prayerById(id);
    if (!p) return;
    currentPrayerId = id; closeDrawer();
    $('homeView').classList.add('hidden');
    $('prayerView').classList.remove('hidden');
    $('floatingToolbar').classList.remove('hidden');
    $('headerTitle').textContent = p.title;
    $('headerSubtitle').textContent = 'עדות המזרח · ' + info().formattedHebrew;
    $('sectionQuickNav').innerHTML = p.sections.map((s) =>
      '<button class="quick-chip" data-goto-section="' + esc(s.id) + '">' + esc(s.title) + '</button>').join('');
    $('sectionQuickNav').querySelectorAll('[data-goto-section]').forEach((b) =>
      b.addEventListener('click', () => gotoSection(b.dataset.gotoSection)));
    $('prayerHeaderMeta').innerHTML = '<div class="prayer-meta-title">' + esc(p.title) + '</div>' +
      '<div class="prayer-meta-sub">' + esc(p.desc || '') + '</div>' +
      '<div class="prayer-meta-actions"><button class="secondary-btn" id="btnPrintPrayer">הדפסה</button></div>' +
      insertionsBoxHtml(id);
    $('btnPrintPrayer').addEventListener('click', () => window.print());
    $('prayerContent').innerHTML = p.sections.map((s) => {
      const edit = state.edits[p.id + ':' + s.id];
      const instruction = edit && edit.instruction != null ? edit.instruction : s.instruction;
      return '<section class="prayer-section" id="sec-' + esc(s.id) + '">' +
        '<div class="prayer-section-header"><h3 class="prayer-section-title">' +
        esc(edit && edit.title ? edit.title : s.title) + '</h3>' +
        (edit ? '<span class="edited-badge">נערך</span>' : '') +
        (editMode ? '<button class="section-edit-btn" data-edit-section="' + esc(s.id) + '">ערוך</button>' : '') +
        '</div>' +
        (instruction ? '<div class="section-instruction">' + applyTokens(esc(instruction)) + '</div>' : '') +
        '<div class="prayer-text">' + renderSectionText(s, edit) + '</div>' +
        (s.source ? '<div class="source-note">מקור: ' + esc(s.source) + '</div>' : '') + '</section>';
    }).join('');
    if (!state.showNikud) stripNikudInDom($('prayerContent'));
    $('prayerContent').querySelectorAll('[data-edit-section]').forEach((b) =>
      b.addEventListener('click', () => openEditor(p.id, b.dataset.editSection)));
    const idx = SiddurData.PRAYERS.indexOf(p);
    const prev = SiddurData.PRAYERS[idx - 1], next = SiddurData.PRAYERS[idx + 1];
    $('btnPrevPrayer').textContent = prev ? '→ ' + prev.title : '';
    $('btnPrevPrayer').disabled = !prev;
    $('btnPrevPrayer').onclick = prev ? () => openPrayer(prev.id) : null;
    $('btnNextPrayer').textContent = next ? next.title + ' ←' : '';
    $('btnNextPrayer').disabled = !next;
    $('btnNextPrayer').onclick = next ? () => openPrayer(next.id) : null;
    window.scrollTo(0, 0);
    if (sectionId) setTimeout(() => gotoSection(sectionId), 60);
    if (state.autoWakeLock) requestWakeLock();
  }
  function openCustomPrayer(id) {
    const c = state.customPrayers.find((x) => x.id === id);
    if (!c) return;
    currentPrayerId = null; closeDrawer();
    $('homeView').classList.add('hidden');
    $('prayerView').classList.remove('hidden');
    $('floatingToolbar').classList.remove('hidden');
    $('headerTitle').textContent = c.title;
    $('headerSubtitle').textContent = 'תפילה אישית';
    $('sectionQuickNav').innerHTML = '';
    $('prayerHeaderMeta').innerHTML = '<div class="prayer-meta-title">' + esc(c.title) + '</div>' +
      '<div class="prayer-meta-sub">' + esc(c.desc || '') + '</div>';
    $('prayerContent').innerHTML = '<section class="prayer-section"><div class="prayer-text">' +
      applyTokens(c.text.split(/\n{2,}/).map((p) => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('')) +
      '</div></section>';
    if (!state.showNikud) stripNikudInDom($('prayerContent'));
    $('btnPrevPrayer').textContent = ''; $('btnPrevPrayer').disabled = true;
    $('btnNextPrayer').textContent = ''; $('btnNextPrayer').disabled = true;
    window.scrollTo(0, 0);
  }

  function openDrawer() { $('sideDrawer').classList.add('open'); $('drawerBackdrop').classList.remove('hidden'); renderDrawer(); }
  function closeDrawer() { $('sideDrawer').classList.remove('open'); $('drawerBackdrop').classList.add('hidden'); }
  function renderDrawer() {
    const q = stripNikud(($('drawerSearchInput').value || '').trim());
    const box = $('drawerContent');
    if (q.length >= 2) { box.innerHTML = searchResultsHtml(q); bindOpenButtons(box); return; }
    if (drawerTab === 'toc') {
      const p = currentPrayerId ? prayerById(currentPrayerId) : null;
      box.innerHTML = p ? '<div class="drawer-cat">' + esc(p.title) + '</div>' + p.sections.map((s) =>
        '<button class="drawer-item" data-goto-section="' + esc(s.id) + '">' + esc(s.title) + '</button>').join('')
        : '<p class="muted-note">פתח תפילה כדי לראות את חלקיה.</p>';
      box.querySelectorAll('[data-goto-section]').forEach((b) =>
        b.addEventListener('click', () => { closeDrawer(); gotoSection(b.dataset.gotoSection); }));
      return;
    }
    if (drawerTab === 'custom') {
      box.innerHTML = state.customPrayers.length ? state.customPrayers.map((c) =>
        '<button class="drawer-item" data-open-custom="' + esc(c.id) + '">' + esc(c.title) + '</button>').join('')
        : '<p class="muted-note">אין תפילות אישיות עדיין.</p>';
      box.querySelectorAll('[data-open-custom]').forEach((b) =>
        b.addEventListener('click', () => openCustomPrayer(b.dataset.openCustom)));
      return;
    }
    box.innerHTML = SiddurData.CATEGORIES.map((cat) =>
      '<div class="drawer-cat">' + esc(cat.label) + '</div>' +
      SiddurData.PRAYERS.filter((p) => p.category === cat.id).map((p) =>
        '<button class="drawer-item' + (p.id === currentPrayerId ? ' active' : '') +
        '" data-open-prayer="' + esc(p.id) + '">' + esc(p.title) + '</button>').join('')).join('');
    bindOpenButtons(box);
  }

  function setEditMode(on) {
    editMode = on;
    $('editBanner').classList.toggle('hidden', !on);
    $('btnEditMode').classList.toggle('active', on);
    if (currentPrayerId) openPrayer(currentPrayerId);
    else if (on) toast('מצב עריכה פעיל — פתח תפילה ולחץ ״ערוך״ בקטע');
  }
  function openEditor(prayerId, sectionId) {
    const s = prayerById(prayerId).sections.find((x) => x.id === sectionId);
    const edit = state.edits[prayerId + ':' + sectionId];
    editingSection = { prayerId, sectionId };
    $('editSectionTitle').value = edit && edit.title ? edit.title : s.title;
    $('editSectionInstruction').value = edit && edit.instruction != null ? edit.instruction : (s.instruction || '');
    $('editSectionText').value = edit && typeof edit.text === 'string' ? edit.text
      : s.text.replace(/<\/p>\s*/g, '\n\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    $('editorModal').classList.remove('hidden');
  }
  function closeEditor() { $('editorModal').classList.add('hidden'); editingSection = null; }

  function applySettings() {
    document.documentElement.dataset.theme = state.theme;
    const r = document.documentElement.style;
    r.setProperty('--accent', state.accent);
    r.setProperty('--font-prayer', state.fontFamily);
    r.setProperty('--content-max', state.contentWidth);
    r.setProperty('--prayer-size', state.fontSize + 'px');
    r.setProperty('--prayer-line-height', state.lineHeight);
    r.setProperty('--prayer-letter-spacing', state.letterSpacing + 'px');
    document.body.classList.toggle('hide-instructions', !state.showInstructions);
    document.body.classList.toggle('no-highlight-insertions', !state.highlightInsertions);
    $('fontSizeVal').textContent = state.fontSize + 'px';
    $('lineHeightVal').textContent = state.lineHeight;
    $('letterSpacingVal').textContent = state.letterSpacing + 'px';
    $('fontSizeRange').value = state.fontSize;
    $('lineHeightRange').value = state.lineHeight;
    $('letterSpacingRange').value = state.letterSpacing;
    $('fontFamilySelect').value = state.fontFamily;
    $('contentWidthSelect').value = state.contentWidth;
    $('chkNikud').checked = state.showNikud;
    $('chkInstructions').checked = state.showInstructions;
    $('chkHighlightInsertions').checked = state.highlightInsertions;
    $('chkAutoWakeLock').checked = state.autoWakeLock;
    document.querySelectorAll('#themeSelector [data-theme]').forEach((b) =>
      b.classList.toggle('active', b.dataset.theme === state.theme));
    document.querySelectorAll('#accentSelector [data-accent]').forEach((b) =>
      b.classList.toggle('active', b.dataset.accent === state.accent));
    $('settingsLocationInfo').textContent = 'מיקום נוכחי: ' + location().name +
      ' (' + location().lat.toFixed(4) + ', ' + location().lon.toFixed(4) + ')';
    $('dateOverrideInput').value = state.dateOverride || '';
  }
  function refreshAll() { applySettings(); if (currentPrayerId) openPrayer(currentPrayerId); else renderHome(); }

  function detectGps() {
    if (!navigator.geolocation) { toast('GPS אינו זמין במכשיר זה'); return; }
    toast('מאתר מיקום…');
    navigator.geolocation.getCurrentPosition((pos) => {
      state.location = { name: 'המיקום שלי (GPS)', lat: pos.coords.latitude, lon: pos.coords.longitude,
        elev: pos.coords.altitude || 0,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem' };
      saveState(); refreshAll(); toast('המיקום עודכן');
    }, () => toast('לא הצלחתי לאתר מיקום — נשאר ' + location().name),
    { timeout: 10000, maximumAge: 300000 });
  }

  function stopAutoScroll() {
    if (autoScrollTimer) { clearInterval(autoScrollTimer); autoScrollTimer = null; }
    $('autoScrollIcon').textContent = '▶';
    $('scrollSpeed').classList.add('hidden');
  }
  function toggleAutoScroll() {
    if (autoScrollTimer) { stopAutoScroll(); return; }
    $('autoScrollIcon').textContent = '⏸';
    $('scrollSpeed').classList.remove('hidden');
    autoScrollTimer = setInterval(() => {
      window.scrollBy(0, Number($('scrollSpeed').value) * 0.6);
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 4) stopAutoScroll();
    }, 50);
  }
  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); toast('המסך יישאר דולק'); }
      else toast('הדפדפן אינו תומך בשמירת מסך דולק');
    } catch (e) { toast('לא הצלחתי להשאיר מסך דולק'); }
  }
  function clearInPrayerSearch() {
    document.querySelectorAll('#prayerContent mark.search-hit').forEach((m) =>
      m.replaceWith(document.createTextNode(m.textContent)));
    $('inPrayerSearchCount').textContent = '';
  }
  function runInPrayerSearch() {
    clearInPrayerSearch();
    const q = stripNikud($('inPrayerSearchInput').value.trim());
    if (q.length < 2) return;
    let count = 0;
    const root = $('prayerContent');
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach((node) => {
      let rest = node.nodeValue, idx = stripNikud(rest).indexOf(q);
      if (idx < 0) return;
      const frag = document.createDocumentFragment();
      while (idx >= 0 && count < 500) {
        let pos = 0, seen = 0;
        while (pos < rest.length && seen < idx) { if (!/[֑-ׇ]/.test(rest[pos])) seen++; pos++; }
        let end = pos, seenQ = 0;
        while (end < rest.length && seenQ < q.length) { if (!/[֑-ׇ]/.test(rest[end])) seenQ++; end++; }
        frag.appendChild(document.createTextNode(rest.slice(0, pos)));
        const mark = document.createElement('mark');
        mark.className = 'search-hit'; mark.textContent = rest.slice(pos, end);
        frag.appendChild(mark); count++;
        rest = rest.slice(end);
        idx = stripNikud(rest).indexOf(q);
      }
      frag.appendChild(document.createTextNode(rest));
      node.replaceWith(frag);
    });
    $('inPrayerSearchCount').textContent = count ? count + ' תוצאות' : 'לא נמצא';
    const first = root.querySelector('mark.search-hit');
    if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  let initialized = false;
  function init() {
    if (initialized) return;
    initialized = true;
    applySettings(); renderHome();
    $('btnHome').addEventListener('click', showHome);
    $('btnBackHomeBottom').addEventListener('click', showHome);
    $('btnMenu').addEventListener('click', openDrawer);
    $('btnCloseDrawer').addEventListener('click', closeDrawer);
    $('drawerBackdrop').addEventListener('click', closeDrawer);
    document.querySelectorAll('.drawer-tab').forEach((b) => b.addEventListener('click', () => {
      drawerTab = b.dataset.tab;
      document.querySelectorAll('.drawer-tab').forEach((x) => x.classList.toggle('active', x === b));
      renderDrawer();
    }));
    let dt, ht;
    $('drawerSearchInput').addEventListener('input', () => { clearTimeout(dt); dt = setTimeout(renderDrawer, 200); });
    $('homeSearchInput').addEventListener('input', () => { clearTimeout(ht); ht = setTimeout(renderHome, 200); });
    $('btnFontMinus').addEventListener('click', () => { state.fontSize = Math.max(16, state.fontSize - 1); saveState(); applySettings(); });
    $('btnFontPlus').addEventListener('click', () => { state.fontSize = Math.min(44, state.fontSize + 1); saveState(); applySettings(); });
    $('btnToggleNikud').addEventListener('click', () => {
      state.showNikud = !state.showNikud; saveState(); refreshAll();
      toast(state.showNikud ? 'ניקוד מוצג' : 'ניקוד מוסתר');
    });
    $('btnEditMode').addEventListener('click', () => setEditMode(!editMode));
    $('btnExitEdit').addEventListener('click', () => setEditMode(false));
    $('btnSettings').addEventListener('click', () => { applySettings(); $('settingsModal').classList.remove('hidden'); });
    $('btnCloseSettings').addEventListener('click', () => $('settingsModal').classList.add('hidden'));
    document.querySelectorAll('#themeSelector [data-theme]').forEach((b) =>
      b.addEventListener('click', () => { state.theme = b.dataset.theme; saveState(); applySettings(); }));
    document.querySelectorAll('#accentSelector [data-accent]').forEach((b) =>
      b.addEventListener('click', () => { state.accent = b.dataset.accent; saveState(); applySettings(); }));
    $('fontFamilySelect').addEventListener('change', (e) => { state.fontFamily = e.target.value; saveState(); applySettings(); });
    $('contentWidthSelect').addEventListener('change', (e) => { state.contentWidth = e.target.value; saveState(); applySettings(); });
    $('fontSizeRange').addEventListener('input', (e) => { state.fontSize = Number(e.target.value); saveState(); applySettings(); });
    $('lineHeightRange').addEventListener('input', (e) => { state.lineHeight = Number(e.target.value); saveState(); applySettings(); });
    $('letterSpacingRange').addEventListener('input', (e) => { state.letterSpacing = Number(e.target.value); saveState(); applySettings(); });
    $('chkNikud').addEventListener('change', (e) => { state.showNikud = e.target.checked; saveState(); refreshAll(); });
    $('chkInstructions').addEventListener('change', (e) => { state.showInstructions = e.target.checked; saveState(); applySettings(); });
    $('chkHighlightInsertions').addEventListener('change', (e) => { state.highlightInsertions = e.target.checked; saveState(); applySettings(); });
    $('chkAutoWakeLock').addEventListener('change', (e) => { state.autoWakeLock = e.target.checked; saveState(); });
    $('btnDetectGps').addEventListener('click', detectGps);
    $('btnSettingsGps').addEventListener('click', detectGps);
    $('btnResetKedumim').addEventListener('click', () => { state.location = null; saveState(); refreshAll(); });
    $('cityPresetSelect').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (!opt || !opt.dataset.lat) return;
      state.location = { name: opt.value, lat: Number(opt.dataset.lat), lon: Number(opt.dataset.lon),
        elev: Number(opt.dataset.elev || 0), tz: 'Asia/Jerusalem' };
      saveState(); refreshAll();
    });
    $('dateOverrideInput').addEventListener('change', (e) => { state.dateOverride = e.target.value || null; saveState(); refreshAll(); });
    $('btnResetToday').addEventListener('click', () => { state.dateOverride = null; saveState(); refreshAll(); });
    document.querySelectorAll('[data-sim-date]').forEach((b) => b.addEventListener('click', () => {
      state.dateOverride = b.dataset.simDate; saveState(); refreshAll();
      toast('סימולטור: ' + info().formattedHebrew);
    }));
    $('btnExportBackup').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ app: 'siddur-edot', version: 2, state }, null, 2)],
        { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'siddur-backup.json'; a.click();
      URL.revokeObjectURL(a.href);
    });
    $('importBackupInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      file.text().then((text) => {
        try {
          const parsed = JSON.parse(text);
          const raw = parsed && parsed.state ? parsed.state : parsed;
          if (!raw || typeof raw !== 'object') throw new Error('bad');
          state = sanitizeState(raw); saveState(); refreshAll(); toast('הגיבוי שוחזר');
        } catch (err) { toast('קובץ הגיבוי אינו תקין'); }
        e.target.value = '';
      });
    });
    $('btnResetAll').addEventListener('click', () => {
      if (!confirm('לאפס את כל ההגדרות, העריכות והתפילות האישיות?')) return;
      state = sanitizeState(null); saveState(); refreshAll(); toast('הכול אופס');
    });
    $('btnCloseEditor').addEventListener('click', closeEditor);
    $('btnCancelEdit').addEventListener('click', closeEditor);
    $('btnSaveSectionEdit').addEventListener('click', () => {
      if (!editingSection) return;
      const pid = editingSection.prayerId;
      state.edits[pid + ':' + editingSection.sectionId] = {
        title: $('editSectionTitle').value.trim(),
        instruction: $('editSectionInstruction').value.trim(),
        text: $('editSectionText').value };
      saveState(); closeEditor(); openPrayer(pid); toast('הקטע נשמר במכשיר');
    });
    $('btnRestoreSectionOriginal').addEventListener('click', () => {
      if (!editingSection) return;
      const pid = editingSection.prayerId;
      delete state.edits[pid + ':' + editingSection.sectionId];
      saveState(); closeEditor(); openPrayer(pid); toast('שוחזר הנוסח המקורי');
    });
    $('btnOpenNames').addEventListener('click', () => {
      $('refuahNamesInput').value = state.names.refuah.join('\n');
      $('nishmatNamesInput').value = state.names.nishmat.join('\n');
      $('namesModal').classList.remove('hidden');
    });
    $('btnCloseNames').addEventListener('click', () => $('namesModal').classList.add('hidden'));
    $('btnCancelNames').addEventListener('click', () => $('namesModal').classList.add('hidden'));
    $('btnSaveNames').addEventListener('click', () => {
      state.names = {
        refuah: $('refuahNamesInput').value.split('\n').map((s) => s.trim()).filter(Boolean),
        nishmat: $('nishmatNamesInput').value.split('\n').map((s) => s.trim()).filter(Boolean) };
      saveState(); $('namesModal').classList.add('hidden'); refreshAll(); toast('השמות נשמרו');
    });
    $('btnNewCustomPrayer').addEventListener('click', () => $('customPrayerModal').classList.remove('hidden'));
    $('btnCloseCustomModal').addEventListener('click', () => $('customPrayerModal').classList.add('hidden'));
    $('btnCancelCustomPrayer').addEventListener('click', () => $('customPrayerModal').classList.add('hidden'));
    $('btnSaveCustomPrayer').addEventListener('click', () => {
      const title = $('customPrayerTitle').value.trim(), text = $('customPrayerText').value.trim();
      if (!title || !text) { toast('צריך שם ונוסח'); return; }
      state.customPrayers.push({ id: 'custom-' + Date.now().toString(36), title,
        desc: $('customPrayerDesc').value.trim(), text });
      saveState(); $('customPrayerModal').classList.add('hidden');
      $('customPrayerTitle').value = ''; $('customPrayerDesc').value = ''; $('customPrayerText').value = '';
      renderHome(); toast('התפילה נוספה');
    });
    $('btnAutoScroll').addEventListener('click', toggleAutoScroll);
    $('btnWakeLock').addEventListener('click', () => {
      if (wakeLock) { wakeLock.release(); wakeLock = null; toast('שמירת מסך בוטלה'); }
      else requestWakeLock();
    });
    $('btnScrollTop').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    $('btnSearchInPrayer').addEventListener('click', () => {
      $('inPrayerSearch').classList.toggle('hidden');
      if (!$('inPrayerSearch').classList.contains('hidden')) $('inPrayerSearchInput').focus();
    });
    let st;
    $('inPrayerSearchInput').addEventListener('input', () => { clearTimeout(st); st = setTimeout(runInPrayerSearch, 250); });
    $('btnCloseInPrayerSearch').addEventListener('click', () => {
      clearInPrayerSearch(); $('inPrayerSearchInput').value = '';
      $('inPrayerSearch').classList.add('hidden');
    });
    document.querySelectorAll('.modal').forEach((m) =>
      m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); }));
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const max = document.body.scrollHeight - window.innerHeight;
        $('readingProgress').style.width = (max > 0 ? (window.scrollY / max) * 100 : 0) + '%';
        if (!currentPrayerId) return;
        let active = null;
        document.querySelectorAll('.prayer-section').forEach((sec) => {
          if (sec.getBoundingClientRect().top <= 120) active = sec.id.replace('sec-', '');
        });
        document.querySelectorAll('.quick-chip').forEach((chip) =>
          chip.classList.toggle('active', chip.dataset.gotoSection === active));
      });
    }, { passive: true });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  document.addEventListener('DOMContentLoaded', init);
})();
