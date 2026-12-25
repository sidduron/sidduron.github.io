(function () {
  'use strict';

  const STORAGE_KEY = 'siddur_app_state_v1';
  const Cal = window.SiddurCalendar;
  const Data = window.SiddurData;

  const DEFAULT_STATE = {
    nusach: 'edot',
    theme: 'oled',
    accent: '#e5be5f',
    fontFamily: "'Frank Ruhl Libre', 'David Libre', serif",
    fontSize: 24,
    lineHeight: 1.85,
    letterSpacing: 0,
    contentWidth: '820px',
    showNikud: true,
    showInstructions: true,
    highlightInsertions: true,
    autoWakeLock: false,
    location: { ...Cal.DEFAULT_LOCATION },
    dateOverride: '',
    edits: {}, // key: `${nusach}:${prayerId}:${sectionId}` -> { title, instruction, text }
    customPrayers: [], // { id, title, desc, text }
    names: { refuah: [], nishmat: [] }
  };

  let state = loadState();
  let currentPrayerId = null;
  let editMode = false;
  let editingTarget = null; // { prayerId, sectionId, isCustom }
  let drawerTab = 'prayers';
  let autoScrollTimer = null;
  let wakeLock = null;

  const $ = (id) => document.getElementById(id);

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredCloneSafe(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredCloneSafe(DEFAULT_STATE),
        ...parsed,
        location: { ...Cal.DEFAULT_LOCATION, ...(parsed.location || {}) },
        names: {
          refuah: Array.isArray(parsed.names?.refuah) ? parsed.names.refuah : [],
          nishmat: Array.isArray(parsed.names?.nishmat) ? parsed.names.nishmat : []
        },
        edits: parsed.edits || {},
        customPrayers: Array.isArray(parsed.customPrayers) ? parsed.customPrayers : []
      };
    } catch (_) {
      return structuredCloneSafe(DEFAULT_STATE);
    }
  }

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast('לא ניתן לשמור בזיכרון המקומי');
    }
  }

  function getActiveDate() {
    if (state.dateOverride) {
      const parts = state.dateOverride.split('-').map(Number);
      if (parts.length === 3 && !parts.some(Number.isNaN)) {
        return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
      }
    }
    return new Date();
  }

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function applyThemeAndTypography() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = $('metaThemeColor');
    const bgMap = { oled: '#000000', dark: '#14171c', sepia: '#f4ecd8', light: '#ffffff', navy: '#0b132b' };
    if (metaTheme) metaTheme.setAttribute('content', bgMap[state.theme] || '#000000');

    const root = document.documentElement.style;
    root.setProperty('--accent', state.accent);
    root.setProperty('--accent-soft', hexToRgba(state.accent, 0.15));
    root.setProperty('--font-prayer', state.fontFamily);
    root.setProperty('--prayer-size', `${state.fontSize}px`);
    root.setProperty('--prayer-line-height', String(state.lineHeight));
    root.setProperty('--prayer-letter-spacing', `${state.letterSpacing}px`);
    root.setProperty('--content-max', state.contentWidth);

    document.body.classList.toggle('no-highlight-insertions', !state.highlightInsertions);
    $('btnToggleNikud').classList.toggle('active', state.showNikud);
    $('btnEditMode').classList.toggle('active', editMode);

    // Sync settings controls
    document.querySelectorAll('#nusachSelector .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.nusach === state.nusach));
    document.querySelectorAll('#themeSelector .theme-swatch').forEach((b) => b.classList.toggle('active', b.dataset.theme === state.theme));
    document.querySelectorAll('#accentSelector .accent-dot').forEach((b) => b.classList.toggle('active', b.dataset.accent === state.accent));

    $('fontFamilySelect').value = state.fontFamily;
    $('contentWidthSelect').value = state.contentWidth;
    $('fontSizeRange').value = state.fontSize;
    $('fontSizeVal').textContent = `${state.fontSize}px`;
    $('lineHeightRange').value = state.lineHeight;
    $('lineHeightVal').textContent = Number(state.lineHeight).toFixed(2);
    $('letterSpacingRange').value = state.letterSpacing;
    $('letterSpacingVal').textContent = `${state.letterSpacing}px`;
    $('chkNikud').checked = state.showNikud;
    $('chkInstructions').checked = state.showInstructions;
    $('chkHighlightInsertions').checked = state.highlightInsertions;
    $('chkAutoWakeLock').checked = state.autoWakeLock;
    $('dateOverrideInput').value = state.dateOverride || '';

    const nLabel = Data.NUSACHIM[state.nusach]?.label || 'עדות המזרח';
    $('headerSubtitle').textContent = nLabel;
    $('btnQuickNusach').textContent = nLabel;
  }

  function hexToRgba(hex, alpha) {
    const clean = (hex || '#e5be5f').replace('#', '');
    if (clean.length !== 6) return `rgba(229,190,95,${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderHome() {
    const info = Cal.getHalachicInfo(getActiveDate());
    $('homeHebrewDate').textContent = info.formattedHebrew + (state.dateOverride ? ' (סימולציה)' : '');
    $('homeGregDate').textContent = info.formattedGreg;
    $('drawerDateLabel').textContent = info.formattedHebrew;

    // Insertion badges
    const bar = $('activeInsertionsBar');
    bar.innerHTML = info.badges
      .map((b) => `<span class="insertion-chip ${b.highlight ? 'highlight' : ''}">${escapeHtml(b.label)}</span>`)
      .join('');

    // Location & Zmanim
    const loc = state.location || Cal.DEFAULT_LOCATION;
    $('locationLabel').textContent = `📍 ${loc.name}`;
    $('settingsLocationInfo').textContent = `פעיל: ${loc.name} (${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)})`;
    const zmanim = Cal.calculateZmanim(info.date, loc);
    $('zmanimStrip').innerHTML = zmanim
      .map((z) => `<div class="zman-item"><span class="zman-name">${escapeHtml(z.name)}</span><span class="zman-time">${escapeHtml(z.time)}</span></div>`)
      .join('');

    renderPrayerGrid($('homeSearchInput').value.trim());
  }

  function renderPrayerGrid(filterText) {
    const q = (filterText || '').toLowerCase();
    const list = Data.PRAYERS.filter((p) => !q || p.title.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.tag.toLowerCase().includes(q));
    $('prayerGrid').innerHTML = list.map((p) => `
      <button class="prayer-card" data-open-prayer="${escapeHtml(p.id)}">
        <div class="prayer-card-top">
          <span class="prayer-card-title">${escapeHtml(p.title)}</span>
          <span class="prayer-card-tag">${escapeHtml(p.tag)}</span>
        </div>
        <span class="prayer-card-desc">${escapeHtml(p.desc)}</span>
      </button>
    `).join('') || '<p class="muted-note">לא נמצאו תפילות מתאימות לחיפוש.</p>';

    const customList = state.customPrayers.filter((p) => !q || p.title.toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q));
    $('customPrayersSection').classList.toggle('hidden', state.customPrayers.length === 0);
    $('customPrayerGrid').innerHTML = customList.map((p) => `
      <div class="prayer-card" data-open-prayer="${escapeHtml(p.id)}" role="button" tabindex="0">
        <div class="prayer-card-top">
          <span class="prayer-card-title">${escapeHtml(p.title)}</span>
          <span class="prayer-card-tag">אישי</span>
        </div>
        <span class="prayer-card-desc">${escapeHtml(p.desc || 'תפילה אישית')}</span>
        <div class="prayer-card-actions">
          <button class="section-edit-btn" data-delete-custom="${escapeHtml(p.id)}">מחק</button>
        </div>
      </div>
    `).join('');
  }

  function getAllPrayers() {
    const customAsPrayers = state.customPrayers.map((c) => ({
      id: c.id,
      title: c.title,
      desc: c.desc || 'תפילה אישית',
      tag: 'אישי',
      isCustom: true,
      sections: [{ id: 'main', title: c.title, instruction: c.desc || '', text: c.text }]
    }));
    return [...Data.PRAYERS, ...customAsPrayers];
  }

  function formatPrayerText(rawTemplate, tokens) {
    let out = escapeHtml(rawTemplate || '');
    out = out.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => {
      const val = tokens[key];
      if (!val) return '';
      const cleanVal = state.showNikud ? val : Cal.stripNikud(val);
      return `<span class="prayer-insertion">${escapeHtml(cleanVal)}</span>`;
    });
    if (!state.showNikud) {
      out = out.replace(/[\u0591-\u05C7]/g, '');
    }
    return out;
  }

  function getEditKey(prayerId, sectionId) {
    return `${state.nusach}:${prayerId}:${sectionId}`;
  }

  function openPrayer(prayerId, scrollToSectionId) {
    const all = getAllPrayers();
    const idx = all.findIndex((p) => p.id === prayerId);
    if (idx === -1) return;
    const prayer = all[idx];
    currentPrayerId = prayerId;

    $('homeView').classList.add('hidden');
    $('prayerView').classList.remove('hidden');
    $('floatingToolbar').classList.remove('hidden');
    $('headerTitle').textContent = prayer.title;
    $('editBanner').classList.toggle('hidden', !editMode);

    const info = Cal.getHalachicInfo(getActiveDate());
    const tokens = Data.getDynamicTokens(info, state.nusach, state.names);

    // Quick Nav Chips
    $('sectionQuickNav').innerHTML = prayer.sections.map((s, i) => {
      const edit = !prayer.isCustom ? state.edits[getEditKey(prayer.id, s.id)] : null;
      const title = edit?.title || s.title;
      return `<button class="quick-chip ${i === 0 ? 'active' : ''}" data-jump="${escapeHtml(s.id)}">${escapeHtml(title)}</button>`;
    }).join('');

    // Meta Header
    $('prayerHeaderMeta').innerHTML = `
      <div>
        <h1 class="prayer-meta-title">${escapeHtml(prayer.title)}</h1>
        <p class="prayer-meta-sub">${escapeHtml(info.formattedHebrew)} · נוסח ${escapeHtml(Data.NUSACHIM[state.nusach].label)}</p>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="secondary-btn" id="btnPrintPrayer">הדפסה</button>
        <button class="secondary-btn" id="btnInlineEditToggle">${editMode ? 'סיום עריכה' : 'עריכת נוסח'}</button>
      </div>
    `;
    $('btnPrintPrayer').onclick = () => window.print();
    $('btnInlineEditToggle').onclick = () => toggleEditMode();

    // Render Sections
    $('prayerContent').innerHTML = prayer.sections.map((s) => {
      const editKey = getEditKey(prayer.id, s.id);
      const edit = !prayer.isCustom ? state.edits[editKey] : null;
      const title = edit?.title ?? s.title;
      const instruction = edit?.instruction ?? s.instruction ?? '';
      const baseText = edit?.text ?? Data.pick(s.text, state.nusach);
      const htmlText = formatPrayerText(baseText, tokens);

      return `
        <section class="prayer-section" id="sec-${escapeHtml(s.id)}" data-section-id="${escapeHtml(s.id)}">
          <div class="prayer-section-header">
            <h2 class="prayer-section-title">
              ${escapeHtml(title)}
              ${edit ? '<span class="edited-badge">נערך</span>' : ''}
            </h2>
            <button class="section-edit-btn" data-edit-section="${escapeHtml(s.id)}">ערוך</button>
          </div>
          ${state.showInstructions && instruction ? `<div class="section-instruction">${escapeHtml(instruction)}</div>` : ''}
          <div class="prayer-text">${htmlText}</div>
        </section>
      `;
    }).join('');

    // Prev / Next footer buttons
    const prev = idx > 0 ? all[idx - 1] : null;
    const next = idx < all.length - 1 ? all[idx + 1] : null;
    $('btnPrevPrayer').disabled = !prev;
    $('btnPrevPrayer').textContent = prev ? `→ ${prev.title}` : 'התחלה';
    $('btnPrevPrayer').onclick = () => prev && openPrayer(prev.id);
    $('btnNextPrayer').disabled = !next;
    $('btnNextPrayer').textContent = next ? `${next.title} ←` : 'סוף';
    $('btnNextPrayer').onclick = () => next && openPrayer(next.id);

    if (state.autoWakeLock) requestWakeLock(true);
    closeDrawer();
    renderDrawerContent();

    if (scrollToSectionId) {
      const target = document.getElementById(`sec-${scrollToSectionId}`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    updateProgress();
  }

  function goHome() {
    currentPrayerId = null;
    stopAutoScroll();
    $('prayerView').classList.add('hidden');
    $('floatingToolbar').classList.add('hidden');
    $('inPrayerSearch').classList.add('hidden');
    $('homeView').classList.remove('hidden');
    $('headerTitle').textContent = 'סידור תפילה';
    $('readingProgress').style.width = '0%';
    renderHome();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function toggleEditMode(force) {
    editMode = typeof force === 'boolean' ? force : !editMode;
    $('btnEditMode').classList.toggle('active', editMode);
    $('editBanner').classList.toggle('hidden', !editMode || !currentPrayerId);
    const btn = $('btnInlineEditToggle');
    if (btn) btn.textContent = editMode ? 'סיום עריכה' : 'עריכת נוסח';
    showToast(editMode ? 'מצב עריכה הופעל' : 'מצב עריכה כובה');
  }

  function openSectionEditor(sectionId) {
    if (!currentPrayerId) return;
    const all = getAllPrayers();
    const prayer = all.find((p) => p.id === currentPrayerId);
    if (!prayer) return;
    const sec = prayer.sections.find((s) => s.id === sectionId);
    if (!sec) return;
    editingTarget = { prayerId: prayer.id, sectionId: sec.id, isCustom: !!prayer.isCustom };

    const edit = !prayer.isCustom ? state.edits[getEditKey(prayer.id, sec.id)] : null;
    $('editSectionTitle').value = edit?.title ?? sec.title;
    $('editSectionInstruction').value = edit?.instruction ?? sec.instruction ?? '';
    $('editSectionText').value = edit?.text ?? Data.pick(sec.text, state.nusach);
    $('btnRestoreSectionOriginal').classList.toggle('hidden', !!prayer.isCustom);
    $('editorModal').classList.remove('hidden');
  }

  function saveSectionEditor() {
    if (!editingTarget) return;
    const title = $('editSectionTitle').value.trim();
    const instruction = $('editSectionInstruction').value.trim();
    const text = $('editSectionText').value;
    if (editingTarget.isCustom) {
      const idx = state.customPrayers.findIndex((c) => c.id === editingTarget.prayerId);
      if (idx !== -1) {
        state.customPrayers[idx].title = title || state.customPrayers[idx].title;
        state.customPrayers[idx].desc = instruction;
        state.customPrayers[idx].text = text;
      }
    } else {
      const key = getEditKey(editingTarget.prayerId, editingTarget.sectionId);
      state.edits[key] = { title, instruction, text };
    }
    saveState();
    $('editorModal').classList.add('hidden');
    openPrayer(editingTarget.prayerId, editingTarget.sectionId);
    showToast('הקטע נשמר במכשיר');
  }

  function restoreSectionOriginal() {
    if (!editingTarget || editingTarget.isCustom) return;
    delete state.edits[getEditKey(editingTarget.prayerId, editingTarget.sectionId)];
    saveState();
    $('editorModal').classList.add('hidden');
    openPrayer(editingTarget.prayerId, editingTarget.sectionId);
    showToast('שוחזר הנוסח המקורי');
  }

  // Drawer
  function openDrawer() {
    $('sideDrawer').classList.add('open');
    $('drawerBackdrop').classList.remove('hidden');
    renderDrawerContent();
  }

  function closeDrawer() {
    $('sideDrawer').classList.remove('open');
    $('drawerBackdrop').classList.add('hidden');
  }

  function renderDrawerContent() {
    const q = ($('drawerSearchInput').value || '').trim().toLowerCase();
    const container = $('drawerContent');
    if (drawerTab === 'prayers') {
      const items = Data.PRAYERS.filter((p) => !q || p.title.toLowerCase().includes(q));
      container.innerHTML = items.map((p) => `
        <button class="drawer-item ${p.id === currentPrayerId ? 'active' : ''}" data-drawer-prayer="${escapeHtml(p.id)}">
          <span>${escapeHtml(p.title)}</span>
          <small style="color:var(--text-muted)">${escapeHtml(p.tag)}</small>
        </button>
      `).join('');
    } else if (drawerTab === 'toc') {
      if (!currentPrayerId) {
        container.innerHTML = '<p class="muted-note" style="padding:10px">בחר תפילה כדי לראות את חלקיה.</p>';
        return;
      }
      const prayer = getAllPrayers().find((p) => p.id === currentPrayerId);
      if (!prayer) return;
      container.innerHTML = prayer.sections
        .filter((s) => !q || s.title.toLowerCase().includes(q))
        .map((s) => `<button class="drawer-item" data-drawer-jump="${escapeHtml(s.id)}"><span>${escapeHtml(s.title)}</span></button>`)
        .join('');
    } else {
      if (!state.customPrayers.length) {
        container.innerHTML = '<p class="muted-note" style="padding:10px">אין עדיין תפילות אישיות. לחץ על "+ תפילה אישית" במסך הבית.</p>';
        return;
      }
      container.innerHTML = state.customPrayers
        .filter((p) => !q || p.title.toLowerCase().includes(q))
        .map((p) => `<button class="drawer-item ${p.id === currentPrayerId ? 'active' : ''}" data-drawer-prayer="${escapeHtml(p.id)}"><span>${escapeHtml(p.title)}</span></button>`)
        .join('');
    }
  }

  // GPS Detection
  function detectGpsLocation() {
    if (!navigator.geolocation) {
      showToast('הדפדפן לא תומך ב-GPS — נשאר קדומים, שומרון');
      return;
    }
    showToast('מאתר מיקום GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.location = {
          name: 'מיקום GPS נוכחי',
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          elev: pos.coords.altitude || 0,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem',
          isDefault: false
        };
        saveState();
        renderHome();
        showToast('המיקום עודכן לפי GPS');
      },
      () => {
        state.location = { ...Cal.DEFAULT_LOCATION };
        saveState();
        renderHome();
        showToast('לא ניתן לקבל הרשאת GPS — ברירת המחדל קדומים, שומרון');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  // Auto-scroll
  function toggleAutoScroll() {
    if (autoScrollTimer) {
      stopAutoScroll();
      return;
    }
    $('btnAutoScroll').classList.add('active');
    $('autoScrollIcon').textContent = '⏸';
    $('scrollSpeed').classList.remove('hidden');
    autoScrollTimer = setInterval(() => {
      const speed = Number($('scrollSpeed').value || 3);
      window.scrollBy(0, speed * 0.6);
    }, 30);
  }

  function stopAutoScroll() {
    if (autoScrollTimer) {
      clearInterval(autoScrollTimer);
      autoScrollTimer = null;
    }
    $('btnAutoScroll').classList.remove('active');
    $('autoScrollIcon').textContent = '▶';
    $('scrollSpeed').classList.add('hidden');
  }

  // Wake Lock
  async function requestWakeLock(silent) {
    if (!('wakeLock' in navigator)) {
      if (!silent) showToast('הדפדפן לא תומך בהשארת מסך דולק');
      return;
    }
    try {
      if (wakeLock) {
        await wakeLock.release();
        wakeLock = null;
        $('btnWakeLock').classList.remove('active');
        if (!silent) showToast('שמירת מסך דולק כובתה');
        return;
      }
      wakeLock = await navigator.wakeLock.request('screen');
      $('btnWakeLock').classList.add('active');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
        $('btnWakeLock').classList.remove('active');
      });
      if (!silent) showToast('המסך יישאר דולק');
    } catch (_) {
      if (!silent) showToast('לא ניתן להפעיל שמירת מסך דולק');
    }
  }

  function updateProgress() {
    if (!currentPrayerId) return;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    const pct = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
    $('readingProgress').style.width = `${pct}%`;

    // Highlight active quick chip
    const sections = document.querySelectorAll('.prayer-section');
    let activeId = null;
    for (const s of sections) {
      const rect = s.getBoundingClientRect();
      if (rect.top <= 160) activeId = s.dataset.sectionId;
    }
    if (activeId) {
      document.querySelectorAll('.quick-chip').forEach((c) => {
        c.classList.toggle('active', c.dataset.jump === activeId);
      });
    }
  }

  // Search inside prayer
  function runInPrayerSearch(term) {
    const q = term.trim();
    const blocks = document.querySelectorAll('#prayerContent .prayer-text');
    if (!currentPrayerId) return;
    // Re-render cleanly without old highlights first if cleared
    if (!q) {
      $('inPrayerSearchCount').textContent = '';
      openPrayer(currentPrayerId);
      return;
    }
    let count = 0;
    const rx = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'g');
    blocks.forEach((b) => {
      const raw = b.textContent;
      if (rx.test(raw)) {
        const matches = raw.match(rx);
        count += matches ? matches.length : 0;
        b.innerHTML = escapeHtml(raw).replace(rx, '<mark class="search-hit">$1</mark>');
      }
    });
    $('inPrayerSearchCount').textContent = count ? `${count} תוצאות` : 'לא נמצא';
    const first = document.querySelector('.search-hit');
    if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Backup / Restore
  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `siddur-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast('הגיבוי ירד בהצלחה');
  }

  function importBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        state = { ...structuredCloneSafe(DEFAULT_STATE), ...parsed };
        saveState();
        applyThemeAndTypography();
        if (currentPrayerId) openPrayer(currentPrayerId);
        else renderHome();
        showToast('הגיבוי שוחזר בהצלחה');
      } catch (_) {
        showToast('קובץ גיבוי לא תקין');
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    $('btnMenu').onclick = openDrawer;
    $('btnCloseDrawer').onclick = closeDrawer;
    $('drawerBackdrop').onclick = closeDrawer;
    $('btnHome').onclick = goHome;
    $('btnBackHomeBottom').onclick = goHome;

    $('btnFontPlus').onclick = () => {
      state.fontSize = Math.min(44, state.fontSize + 2);
      saveState(); applyThemeAndTypography();
    };
    $('btnFontMinus').onclick = () => {
      state.fontSize = Math.max(16, state.fontSize - 2);
      saveState(); applyThemeAndTypography();
    };
    $('btnToggleNikud').onclick = () => {
      state.showNikud = !state.showNikud;
      saveState(); applyThemeAndTypography();
      if (currentPrayerId) openPrayer(currentPrayerId);
    };
    $('btnEditMode').onclick = () => toggleEditMode();
    $('btnExitEdit').onclick = () => toggleEditMode(false);

    $('btnSettings').onclick = () => $('settingsModal').classList.remove('hidden');
    $('btnCloseSettings').onclick = () => $('settingsModal').classList.add('hidden');
    $('settingsModal').onclick = (e) => { if (e.target === $('settingsModal')) $('settingsModal').classList.add('hidden'); };

    $('btnQuickNusach').onclick = () => {
      const order = ['edot', 'ashkenaz', 'sfard', 'teman'];
      const next = order[(order.indexOf(state.nusach) + 1) % order.length];
      state.nusach = next;
      saveState(); applyThemeAndTypography();
      showToast(`נוסח הוחלף ל: ${Data.NUSACHIM[next].label}`);
    };

    document.querySelectorAll('#nusachSelector .seg-btn').forEach((btn) => {
      btn.onclick = () => {
        state.nusach = btn.dataset.nusach;
        saveState(); applyThemeAndTypography();
        if (currentPrayerId) openPrayer(currentPrayerId);
        showToast(`נוסח: ${Data.NUSACHIM[state.nusach].label}`);
      };
    });

    document.querySelectorAll('#themeSelector .theme-swatch').forEach((btn) => {
      btn.onclick = () => {
        state.theme = btn.dataset.theme;
        saveState(); applyThemeAndTypography();
      };
    });

    document.querySelectorAll('#accentSelector .accent-dot').forEach((btn) => {
      btn.onclick = () => {
        state.accent = btn.dataset.accent;
        saveState(); applyThemeAndTypography();
      };
    });

    $('fontFamilySelect').onchange = (e) => { state.fontFamily = e.target.value; saveState(); applyThemeAndTypography(); };
    $('contentWidthSelect').onchange = (e) => { state.contentWidth = e.target.value; saveState(); applyThemeAndTypography(); };
    $('fontSizeRange').oninput = (e) => { state.fontSize = Number(e.target.value); saveState(); applyThemeAndTypography(); };
    $('lineHeightRange').oninput = (e) => { state.lineHeight = Number(e.target.value); saveState(); applyThemeAndTypography(); };
    $('letterSpacingRange').oninput = (e) => { state.letterSpacing = Number(e.target.value); saveState(); applyThemeAndTypography(); };

    $('chkNikud').onchange = (e) => { state.showNikud = e.target.checked; saveState(); applyThemeAndTypography(); if (currentPrayerId) openPrayer(currentPrayerId); };
    $('chkInstructions').onchange = (e) => { state.showInstructions = e.target.checked; saveState(); if (currentPrayerId) openPrayer(currentPrayerId); };
    $('chkHighlightInsertions').onchange = (e) => { state.highlightInsertions = e.target.checked; saveState(); applyThemeAndTypography(); };
    $('chkAutoWakeLock').onchange = (e) => { state.autoWakeLock = e.target.checked; saveState(); };

    $('btnDetectGps').onclick = detectGpsLocation;
    $('btnSettingsGps').onclick = detectGpsLocation;
    $('btnResetKedumim').onclick = () => {
      state.location = { ...Cal.DEFAULT_LOCATION };
      saveState(); renderHome();
      showToast('המיקום אופס לקדומים, שומרון');
    };
    $('cityPresetSelect').onchange = (e) => {
      if (!e.target.value) return;
      const [lat, lon, name, elev] = e.target.value.split(',');
      state.location = { name, lat: Number(lat), lon: Number(lon), elev: Number(elev || 0), tz: 'Asia/Jerusalem', isDefault: false };
      saveState(); renderHome();
      showToast(`המיקום שונה ל: ${name}`);
    };

    $('dateOverrideInput').onchange = (e) => {
      state.dateOverride = e.target.value;
      saveState(); renderHome();
      if (currentPrayerId) openPrayer(currentPrayerId);
    };
    $('btnResetToday').onclick = () => {
      state.dateOverride = '';
      $('dateOverrideInput').value = '';
      saveState(); renderHome();
      if (currentPrayerId) openPrayer(currentPrayerId);
      showToast('הוחזר לתאריך היום');
    };
    document.querySelectorAll('[data-sim-date]').forEach((btn) => {
      btn.onclick = () => {
        state.dateOverride = btn.dataset.simDate;
        $('dateOverrideInput').value = state.dateOverride;
        saveState(); renderHome();
        if (currentPrayerId) openPrayer(currentPrayerId);
        showToast(`מצב סימולציה: ${btn.textContent}`);
      };
    });

    $('btnExportBackup').onclick = exportBackup;
    $('importBackupInput').onchange = (e) => {
      const f = e.target.files?.[0];
      if (f) importBackup(f);
      e.target.value = '';
    };
    $('btnResetAll').onclick = () => {
      if (!confirm('לאפס את כל ההגדרות, העריכות והתפילות האישיות?')) return;
      localStorage.removeItem(STORAGE_KEY);
      state = structuredCloneSafe(DEFAULT_STATE);
      applyThemeAndTypography();
      goHome();
      showToast('הסידור אופס לברירת המחדל');
    };

    // Home & Drawer interactions
    $('homeSearchInput').oninput = (e) => renderPrayerGrid(e.target.value);
    $('drawerSearchInput').oninput = () => renderDrawerContent();
    document.querySelectorAll('.drawer-tab').forEach((tab) => {
      tab.onclick = () => {
        drawerTab = tab.dataset.tab;
        document.querySelectorAll('.drawer-tab').forEach((t) => t.classList.toggle('active', t === tab));
        renderDrawerContent();
      };
    });

    document.addEventListener('click', (e) => {
      const delCustom = e.target.closest('[data-delete-custom]');
      if (delCustom) {
        e.stopPropagation();
        const id = delCustom.dataset.deleteCustom;
        if (confirm('למחוק תפילה אישית זו?')) {
          state.customPrayers = state.customPrayers.filter((c) => c.id !== id);
          saveState(); renderHome();
          showToast('התפילה נמחקה');
        }
        return;
      }
      const openBtn = e.target.closest('[data-open-prayer]');
      if (openBtn) { openPrayer(openBtn.dataset.openPrayer); return; }

      const drwPrayer = e.target.closest('[data-drawer-prayer]');
      if (drwPrayer) { openPrayer(drwPrayer.dataset.drawerPrayer); return; }

      const drwJump = e.target.closest('[data-drawer-jump]');
      if (drwJump) {
        const el = document.getElementById(`sec-${drwJump.dataset.drawerJump}`);
        closeDrawer();
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      const chip = e.target.closest('[data-jump]');
      if (chip) {
        const el = document.getElementById(`sec-${chip.dataset.jump}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      const editBtn = e.target.closest('[data-edit-section]');
      if (editBtn) { openSectionEditor(editBtn.dataset.editSection); return; }
    });

    // Editor Modal
    $('btnCloseEditor').onclick = () => $('editorModal').classList.add('hidden');
    $('btnCancelEdit').onclick = () => $('editorModal').classList.add('hidden');
    $('btnSaveSectionEdit').onclick = saveSectionEditor;
    $('btnRestoreSectionOriginal').onclick = restoreSectionOriginal;

    // Names Modal
    $('btnOpenNames').onclick = () => {
      $('refuahNamesInput').value = state.names.refuah.join('\n');
      $('nishmatNamesInput').value = state.names.nishmat.join('\n');
      $('namesModal').classList.remove('hidden');
    };
    $('btnCloseNames').onclick = () => $('namesModal').classList.add('hidden');
    $('btnCancelNames').onclick = () => $('namesModal').classList.add('hidden');
    $('btnSaveNames').onclick = () => {
      state.names.refuah = $('refuahNamesInput').value.split('\n').map((s) => s.trim()).filter(Boolean);
      state.names.nishmat = $('nishmatNamesInput').value.split('\n').map((s) => s.trim()).filter(Boolean);
      saveState();
      $('namesModal').classList.add('hidden');
      if (currentPrayerId) openPrayer(currentPrayerId);
      showToast('שמות לתפילה נשמרו');
    };

    // Custom Prayer Modal
    $('btnNewCustomPrayer').onclick = () => {
      $('customPrayerTitle').value = '';
      $('customPrayerDesc').value = '';
      $('customPrayerText').value = '';
      $('customPrayerModal').classList.remove('hidden');
    };
    $('btnCloseCustomModal').onclick = () => $('customPrayerModal').classList.add('hidden');
    $('btnCancelCustomPrayer').onclick = () => $('customPrayerModal').classList.add('hidden');
    $('btnSaveCustomPrayer').onclick = () => {
      const title = $('customPrayerTitle').value.trim();
      const desc = $('customPrayerDesc').value.trim();
      const text = $('customPrayerText').value;
      if (!title || !text.trim()) {
        showToast('נא למלא שם וטקסט לתפילה');
        return;
      }
      const id = 'custom-' + Date.now();
      state.customPrayers.push({ id, title, desc, text });
      saveState();
      $('customPrayerModal').classList.add('hidden');
      renderHome();
      showToast('תפילה אישית נוספה לסידור');
    };

    // Floating toolbar
    $('btnAutoScroll').onclick = toggleAutoScroll;
    $('btnWakeLock').onclick = () => requestWakeLock(false);
    $('btnScrollTop').onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    $('btnSearchInPrayer').onclick = () => {
      $('inPrayerSearch').classList.toggle('hidden');
      if (!$('inPrayerSearch').classList.contains('hidden')) $('inPrayerSearchInput').focus();
    };
    $('btnCloseInPrayerSearch').onclick = () => {
      $('inPrayerSearch').classList.add('hidden');
      $('inPrayerSearchInput').value = '';
      runInPrayerSearch('');
    };
    $('inPrayerSearchInput').oninput = (e) => runInPrayerSearch(e.target.value);

    window.addEventListener('scroll', updateProgress, { passive: true });
  }

  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function init() {
    applyThemeAndTypography();
    bindEvents();
    renderHome();
    registerSW();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
