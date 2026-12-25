/**
 * סידורון חכם — בקר האפליקציה הראשי (Offline-First PWA)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'sidduron_state_v1';
  const NIKUD_REGEX = /[\u0591-\u05C7]/g;

  const DEFAULT_SETTINGS = {
    nusach: 'edot',
    theme: 'parchment',
    font: "'Frank Ruhl Libre', 'David Libre', serif",
    fontSize: 24,
    lineHeight: 1.95,
    letterSpacing: 0,
    readingWidth: 780,
    showNikud: true,
    highlightAdditions: true,
    useSunset: true,
    cityId: 'jerusalem',
    purimMode: 'prazim',
    overrideDay: 'auto',
    wakeLock: false
  };

  let state = {
    settings: { ...DEFAULT_SETTINGS },
    activePrayerId: 'shacharit_amidah',
    edits: {},        // key: `${nusach}::${prayerId}` -> text
    sefariaCache: {}, // key: `${nusach}::${prayerId}` -> { text, versionTitle, fetchedAt }
    customPrayers: [],
    bookmarks: []
  };

  let wakeLockSentinel = null;
  let deferredInstallPrompt = null;

  // ---------- Storage ----------
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.settings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
        state.activePrayerId = parsed.activePrayerId || 'shacharit_amidah';
        state.edits = parsed.edits || {};
        state.sefariaCache = parsed.sefariaCache || {};
        state.customPrayers = Array.isArray(parsed.customPrayers) ? parsed.customPrayers : [];
        state.bookmarks = Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [];
      }
    } catch (e) {
      console.warn('Could not load saved state:', e);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('לא ניתן לשמור את ההגדרות (אחסון מלא)');
    }
  }

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripNikud(str) {
    return String(str || '').replace(NIKUD_REGEX, '');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function getAllPrayers() {
    return [...SiddurData.PRAYERS, ...state.customPrayers];
  }

  function getPrayerById(id) {
    return getAllPrayers().find(p => p.id === id) || SiddurData.PRAYERS[0];
  }

  function getEditKey(nusach, prayerId) {
    return `${nusach}::${prayerId}`;
  }

  function getRawPrayerText(prayer, nusach) {
    const key = getEditKey(nusach, prayer.id);
    if (state.edits[key] !== undefined) return { text: state.edits[key], source: 'edited' };
    if (state.sefariaCache[key]?.text) return { text: state.sefariaCache[key].text, source: 'sefaria' };
    const text = (prayer.content && (prayer.content[nusach] || prayer.content.edot)) || '';
    return { text, source: 'default' };
  }

  // ---------- Dynamic Halachic Token Resolver ----------
  function getHalachicCtx() {
    return SiddurCalendar.getHalachicContext({
      useSunset: state.settings.useSunset,
      cityId: state.settings.cityId,
      purimMode: state.settings.purimMode,
      overrideDay: state.settings.overrideDay
    });
  }

  function pill(label) {
    return `<span class="dynamic-pill">${escapeHtml(label)}</span>`;
  }

  function renderTokens(rawText, ctx, nusach) {
    const windText = ctx.isMashivHaruach
      ? (SiddurData.ADDITIONS.wind[nusach] || SiddurData.ADDITIONS.wind.edot)
      : (SiddurData.ADDITIONS.dew[nusach] || '');
    const rainText = ctx.isTalUMatar
      ? (SiddurData.ADDITIONS.rainReq[nusach] || SiddurData.ADDITIONS.rainReq.edot)
      : (SiddurData.ADDITIONS.summerReq[nusach] || SiddurData.ADDITIONS.summerReq.edot);

    const shirObj = SiddurData.SHIR_SHEL_YOM[ctx.hebrew.weekdayIndex] || SiddurData.SHIR_SHEL_YOM[0];

    const summaryItems = [];
    summaryItems.push(ctx.isMashivHaruach ? 'משיב הרוח ומוריד הגשם' : (windText || 'ללא משיב הרוח'));
    summaryItems.push(ctx.isTalUMatar ? 'ברך עלינו (טל ומטר)' : 'ברכנו (קיץ)');
    if (ctx.isYaalehVeyavo) summaryItems.push(`יעלה ויבוא (${ctx.yaalehHolidayLabel})`);
    if (ctx.isChanukah) summaryItems.push('על הניסים (חנוכה)');
    if (ctx.isPurim) summaryItems.push('על הניסים (פורים)');
    if (ctx.isFastDay) summaryItems.push(`עננו (${ctx.fastName})`);
    if (ctx.isAseretYemeiTeshuva) summaryItems.push('תוספות עשרת ימי תשובה');

    const map = {
      '{{DYNAMIC_AMIDAH_SUMMARY}}': `<div class="dynamic-summary-box"><strong>הנחיות להיום (${escapeHtml(ctx.hebrew.formatted)}):</strong> ${escapeHtml(summaryItems.join(' • '))}</div>`,
      '{{SEASON_WIND_DEW}}': windText ? pill(windText) : '<span class="dynamic-pill">ללא מוריד הטל (מנהג אשכנז)</span>',
      '{{SEASON_RAIN}}': pill(rainText),
      '{{YAALEH_VEYAVO}}': ctx.isYaalehVeyavo ? pill(`+ ${SiddurData.ADDITIONS.yaalehLabel} — ${ctx.yaalehHolidayLabel}`) : '',
      '{{AL_HANISIM}}': ctx.isChanukah
        ? pill(`+ ${SiddurData.ADDITIONS.alHanisimChanukah}`)
        : ctx.isPurim
          ? pill(`+ ${SiddurData.ADDITIONS.alHanisimPurim}`)
          : '',
      '{{FAST_ANENU}}': ctx.isFastDay ? pill(`+ ${SiddurData.ADDITIONS.anenu}`) : '',
      '{{AYT_ZACHRENU}}': ctx.isAseretYemeiTeshuva ? pill('+ זָכְרֵנוּ לְחַיִּים') : '',
      '{{AYT_MI_CHAMOCHA}}': ctx.isAseretYemeiTeshuva ? pill('+ מִי כָמוֹךָ אַב הָרַחֲמִים') : '',
      '{{AYT_HAMELECH_HAKADOSH}}': ctx.isAseretYemeiTeshuva ? pill('במקום האל הקדוש: הַמֶּלֶךְ הַקָּדוֹשׁ') : '',
      '{{AYT_HAMELECH_HAMISHPAT}}': ctx.isAseretYemeiTeshuva ? pill('במקום מלך אוהב צדקה ומשפט: הַמֶּלֶךְ הַמִּשְׁפָּט') : '',
      '{{AYT_UCHTOV}}': ctx.isAseretYemeiTeshuva ? pill('+ וּכְתֹב לְחַיִּים טוֹבִים') : '',
      '{{AYT_BESEFER}}': ctx.isAseretYemeiTeshuva ? pill('+ בְּסֵפֶר חַיִּים') : '',
      '{{TACHANUN_STATUS}}': ctx.skipTachanun
        ? pill('היום אין אומרים תחנון / וידוי')
        : pill('היום אומרים וידוי ותחנון כרגיל'),
      '{{SHIR_SHEL_YOM}}': pill(`${shirObj.day}: ${shirObj.label}`),
      '{{LDAVID_NOTE}}': ctx.isLDavid
        ? pill('+ אומרים לדוד ה׳ אורי וישעי (תהילים כ״ז)')
        : 'לדוד ה׳ אורי וישעי (לא נאמר בעונה זו)',
      '{{OMER_BLOCK}}': ctx.omerDay > 0
        ? pill(`ספירת העומר: ${ctx.omerText}`)
        : 'ספירת העומר (מחוץ לעונת העומר)'
    };

    let processed = state.settings.showNikud ? rawText : stripNikud(rawText);
    let safeHtml = escapeHtml(processed);
    Object.keys(map).forEach(token => {
      safeHtml = safeHtml.split(escapeHtml(token)).join(map[token]);
    });
    return safeHtml;
  }

  // ---------- Apply Visual Settings ----------
  function applyVisualSettings() {
    const s = state.settings;
    document.body.setAttribute('data-theme', s.theme);
    document.body.classList.toggle('no-highlight', !s.highlightAdditions);
    document.body.classList.toggle('hide-nikud', !s.showNikud);
    const root = document.documentElement;
    root.style.setProperty('--font-prayer', s.font);
    root.style.setProperty('--prayer-size', `${s.fontSize}px`);
    root.style.setProperty('--prayer-line', String(s.lineHeight));
    root.style.setProperty('--prayer-spacing', `${s.letterSpacing}px`);
    root.style.setProperty('--reading-width', `${s.readingWidth}px`);

    $('nusachSelect').value = s.nusach;
    document.querySelectorAll('.swatch').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.setTheme === s.theme);
    });
  }

  // ---------- Render Header & Status Strip ----------
  function renderStatus(ctx) {
    const sunsetTag = ctx.afterSunset ? ' (אחרי שקיעה)' : '';
    $('hebrewDateText').textContent = `יום ${ctx.hebrew.weekdayHe}, ${ctx.hebrew.formatted}${sunsetTag} • ${ctx.city.name}`;

    const strip = $('statusStrip');
    let html = '';
    if (ctx.overrideDay !== 'auto') {
      html += `<span class="badge red">מצב תצוגה מקדימה פעיל</span>`;
    }
    ctx.badges.forEach(b => {
      html += `<span class="badge ${b.color}">${escapeHtml(b.label)}</span>`;
    });
    strip.innerHTML = html;
  }

  // ---------- Render Sidebar Navigation ----------
  function renderSidebar(query = '') {
    const container = $('sidebarList');
    const q = stripNikud(query.trim().toLowerCase());
    const all = getAllPrayers();
    const nusach = state.settings.nusach;
    let html = '';

    // Bookmarks section
    if (!q && state.bookmarks.length > 0) {
      html += `<div class="nav-section-title"><span>⭐ סימניות</span></div><div class="prayer-list">`;
      state.bookmarks.forEach(id => {
        const p = getPrayerById(id);
        if (!p) return;
        const active = p.id === state.activePrayerId ? 'active' : '';
        html += `<button class="prayer-item ${active}" data-prayer-id="${escapeHtml(p.id)}"><span>${escapeHtml(p.title)}</span><span class="meta">★</span></button>`;
      });
      html += `</div>`;
    }

    SiddurData.CATEGORIES.forEach(cat => {
      const items = all.filter(p => {
        if (p.category !== cat.id) return false;
        if (!q) return true;
        const haystack = stripNikud(`${p.title} ${p.subtitle || ''} ${getRawPrayerText(p, nusach).text}`).toLowerCase();
        return haystack.includes(q);
      });
      if (items.length === 0) return;

      html += `<div class="nav-section-title"><span>${cat.icon} ${escapeHtml(cat.label)}</span></div>`;
      html += `<div class="prayer-list">`;
      items.forEach(p => {
        const active = p.id === state.activePrayerId ? 'active' : '';
        const key = getEditKey(nusach, p.id);
        const tag = state.edits[key] !== undefined ? 'נערך' : (state.sefariaCache[key] ? 'מלא' : '');
        html += `<button class="prayer-item ${active}" data-prayer-id="${escapeHtml(p.id)}">
          <span>${escapeHtml(p.title)}</span>
          ${tag ? `<span class="meta">${tag}</span>` : ''}
        </button>`;
      });
      html += `</div>`;
    });

    if (!html) {
      html = `<div style="padding:18px;text-align:center;color:var(--text-muted);font-size:0.88rem;">לא נמצאו תפילות התואמות לחיפוש</div>`;
    }

    container.innerHTML = html;
    container.querySelectorAll('.prayer-item').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activePrayerId = btn.dataset.prayerId;
        saveState();
        renderAll();
        closeSidebarMobile();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  // ---------- Render Active Prayer ----------
  function renderReader(ctx) {
    const prayer = getPrayerById(state.activePrayerId);
    const nusach = state.settings.nusach;
    const raw = getRawPrayerText(prayer, nusach);
    const isBookmarked = state.bookmarks.includes(prayer.id);
    const nusachObj = SiddurData.NUSACHIM.find(n => n.id === nusach) || SiddurData.NUSACHIM[0];

    $('readerTitle').textContent = prayer.title;
    $('readerSubtitle').textContent = `${prayer.subtitle || ''} • ${nusachObj.label}${raw.source === 'edited' ? ' • ערוך אישית' : raw.source === 'sefaria' ? ' • נטען מ-Sefaria' : ''}`;
    $('prayerBody').innerHTML = renderTokens(raw.text, ctx, nusach);

    $('bookmarkBtn').textContent = isBookmarked ? '★ בסימניות' : '☆ סימניה';
    $('bookmarkBtn').classList.toggle('active', isBookmarked);

    const hasSefaria = Boolean(prayer.sefariaRefs && prayer.sefariaRefs[nusach]);
    const banner = $('sefariaBanner');
    if (hasSefaria) {
      banner.style.display = 'flex';
      const cached = state.sefariaCache[getEditKey(nusach, prayer.id)];
      $('sefariaStatusText').textContent = cached
        ? `טקסט מלא שמור באופליין (${cached.versionTitle || 'Sefaria'})`
        : 'ניתן לטעון את הטקסט המלא והמנוקד מהמאגר הפתוח (Sefaria) ולשמור לאופליין';
    } else {
      banner.style.display = 'none';
    }

    // Prev / Next buttons
    const all = getAllPrayers();
    const idx = all.findIndex(p => p.id === prayer.id);
    const prev = idx > 0 ? all[idx - 1] : null;
    const next = idx < all.length - 1 ? all[idx + 1] : null;

    const prevBtn = $('prevPrayerBtn');
    const nextBtn = $('nextPrayerBtn');
    prevBtn.style.visibility = prev ? 'visible' : 'hidden';
    nextBtn.style.visibility = next ? 'visible' : 'hidden';
    if (prev) {
      prevBtn.textContent = `→ הקודם: ${prev.title}`;
      prevBtn.onclick = () => { state.activePrayerId = prev.id; saveState(); renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    }
    if (next) {
      nextBtn.textContent = `הבא: ${next.title} ←`;
      nextBtn.onclick = () => { state.activePrayerId = next.id; saveState(); renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    }
  }

  function renderAll() {
    applyVisualSettings();
    const ctx = getHalachicCtx();
    renderStatus(ctx);
    renderSidebar($('searchInput').value);
    renderReader(ctx);
  }

  // ---------- Sefaria API v3 Live Loader ----------
  function flattenSefariaText(node) {
    if (!node) return '';
    if (typeof node === 'string') {
      return node.replace(/<[^>]+>/g, '').trim();
    }
    if (Array.isArray(node)) {
      return node.map(flattenSefariaText).filter(Boolean).join('\n\n');
    }
    return '';
  }

  async function fetchFromSefaria() {
    const prayer = getPrayerById(state.activePrayerId);
    const nusach = state.settings.nusach;
    const ref = prayer.sefariaRefs && prayer.sefariaRefs[nusach];
    if (!ref) return;

    const btn = $('loadSefariaBtn');
    const oldLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'טוען...';

    try {
      const url = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=hebrew&return_format=text_only`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const ver = data.versions && data.versions[0];
      const text = ver ? flattenSefariaText(ver.text) : '';
      if (!text) throw new Error('לא נמצא טקסט עברי');

      const key = getEditKey(nusach, prayer.id);
      state.sefariaCache[key] = {
        text,
        versionTitle: ver.versionTitle || 'Sefaria',
        fetchedAt: new Date().toISOString()
      };
      delete state.edits[key];
      saveState();
      renderAll();
      showToast('הטקסט המלא נטען ונשמר לשימוש באופליין!');
    } catch (err) {
      console.error(err);
      showToast('שגיאה בטעינה מ-Sefaria — בדוק חיבור אינטרנט');
    } finally {
      btn.disabled = false;
      btn.textContent = oldLabel;
    }
  }

  // ---------- Modals ----------
  function openModal(id) { $(id).classList.add('open'); }
  function closeModal(id) { $(id).classList.remove('open'); }
  function closeSidebarMobile() { $('sidebar').classList.remove('open'); }

  // Editor Modal
  function openEditor() {
    const prayer = getPrayerById(state.activePrayerId);
    const nusach = state.settings.nusach;
    const raw = getRawPrayerText(prayer, nusach);
    $('editorTitle').textContent = `עריכת תפילה: ${prayer.title}`;
    $('editorTextarea').value = raw.text;
    $('deleteCustomBtn').style.display = prayer.category === 'custom' ? 'inline-flex' : 'none';
    openModal('editorModal');
  }

  function saveEditor() {
    const prayer = getPrayerById(state.activePrayerId);
    const key = getEditKey(state.settings.nusach, prayer.id);
    state.edits[key] = $('editorTextarea').value;
    saveState();
    closeModal('editorModal');
    renderAll();
    showToast('השינויים נשמרו בהצלחה');
  }

  function resetPrayerEdit() {
    const prayer = getPrayerById(state.activePrayerId);
    const key = getEditKey(state.settings.nusach, prayer.id);
    delete state.edits[key];
    saveState();
    closeModal('editorModal');
    renderAll();
    showToast('התפילה אופסה לברירת המחדל');
  }

  // Custom Prayer
  function addCustomPrayer() {
    const title = $('customTitleInput').value.trim();
    const text = $('customTextInput').value.trim();
    if (!title || !text) {
      showToast('נא להזין כותרת ותוכן לתפילה');
      return;
    }
    const id = 'custom_' + Date.now();
    state.customPrayers.push({
      id,
      category: 'custom',
      title,
      subtitle: 'תפילה אישית מותאמת',
      hasDynamicTags: true,
      content: { edot: text, ashkenaz: text, sefard: text, yemenite: text }
    });
    state.activePrayerId = id;
    $('customTitleInput').value = '';
    $('customTextInput').value = '';
    saveState();
    closeModal('customModal');
    renderAll();
    showToast('התפילה האישית נוספה לסידור');
  }

  function deleteCustomPrayer() {
    const prayer = getPrayerById(state.activePrayerId);
    if (prayer.category !== 'custom') return;
    if (!confirm(`למחוק את התפילה "${prayer.title}"?`)) return;
    state.customPrayers = state.customPrayers.filter(p => p.id !== prayer.id);
    state.bookmarks = state.bookmarks.filter(b => b !== prayer.id);
    state.activePrayerId = 'shacharit_amidah';
    saveState();
    closeModal('editorModal');
    renderAll();
    showToast('התפילה הוסרה');
  }

  // Zmanim Modal
  function renderZmanimModal() {
    const ctx = getHalachicCtx();
    const z = ctx.zmanim.formatted;
    $('zmanimCitySelect').value = state.settings.cityId;
    $('zmanimGrid').innerHTML = [
      ['עלות השחר', z.alot],
      ['משיכיר', z.misheyakir],
      ['הנץ החמה', z.sunrise],
      ['סוף זמן ק״ש (גר״א)', z.sofShemaGra],
      ['סוף זמן תפילה (גר״א)', z.sofTefilaGra],
      ['חצות היום', z.chatzot],
      ['מנחה גדולה', z.minchaGedola],
      ['מנחה קטנה', z.minchaKetana],
      ['פלג המנחה', z.plag],
      ['שקיעת החמה', z.sunset],
      ['צאת הכוכבים', z.tzeit]
    ].map(([label, time]) => `<div class="zman-card"><div class="label">${label}</div><div class="time">${time}</div></div>`).join('');
  }

  // Settings Modal Population
  function syncSettingsUI() {
    const s = state.settings;
    $('fontSelect').value = s.font;
    $('fontSizeRange').value = s.fontSize;
    $('fontSizeVal').textContent = `${s.fontSize}px`;
    $('lineHeightRange').value = s.lineHeight;
    $('lineHeightVal').textContent = s.lineHeight;
    $('readingWidthRange').value = s.readingWidth;
    $('readingWidthVal').textContent = `${s.readingWidth}px`;
    $('toggleNikud').checked = s.showNikud;
    $('toggleHighlight').checked = s.highlightAdditions;
    $('toggleSunset').checked = s.useSunset;
    $('toggleWakeLock').checked = s.wakeLock;
    $('purimModeSelect').value = s.purimMode;
    $('overrideDaySelect').value = s.overrideDay;
  }

  // Wake Lock
  async function updateWakeLock(enabled) {
    if (!('wakeLock' in navigator)) return;
    try {
      if (enabled && !wakeLockSentinel) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
      } else if (!enabled && wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
    } catch { /* ignore */ }
  }

  // Export / Import JSON backup
  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sidduron-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast('קובץ הגיבוי הורד בהצלחה');
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed.settings) state.settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
        if (parsed.edits) state.edits = parsed.edits;
        if (parsed.sefariaCache) state.sefariaCache = parsed.sefariaCache;
        if (Array.isArray(parsed.customPrayers)) state.customPrayers = parsed.customPrayers;
        if (Array.isArray(parsed.bookmarks)) state.bookmarks = parsed.bookmarks;
        saveState();
        syncSettingsUI();
        renderAll();
        showToast('הגיבוי שוחזר בהצלחה!');
      } catch {
        showToast('קובץ הגיבוי לא תקין');
      }
    };
    reader.readAsText(file);
  }

  // ---------- Event Bindings ----------
  function bindEvents() {
    $('menuBtn').addEventListener('click', () => $('sidebar').classList.toggle('open'));
    $('nusachSelect').addEventListener('change', (e) => {
      state.settings.nusach = e.target.value;
      saveState();
      renderAll();
    });
    $('searchInput').addEventListener('input', (e) => renderSidebar(e.target.value));
    $('bookmarkBtn').addEventListener('click', () => {
      const id = state.activePrayerId;
      if (state.bookmarks.includes(id)) {
        state.bookmarks = state.bookmarks.filter(b => b !== id);
        showToast('הוסר מהסימניות');
      } else {
        state.bookmarks.unshift(id);
        showToast('נוסף לסימניות');
      }
      saveState();
      renderAll();
    });
    $('editBtn').addEventListener('click', openEditor);
    $('saveEditorBtn').addEventListener('click', saveEditor);
    $('resetEditorBtn').addEventListener('click', resetPrayerEdit);
    $('deleteCustomBtn').addEventListener('click', deleteCustomPrayer);

    document.querySelectorAll('.token-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const ta = $('editorTextarea');
        const tok = chip.dataset.token;
        const start = ta.selectionStart || 0;
        const end = ta.selectionEnd || 0;
        ta.value = ta.value.slice(0, start) + tok + ta.value.slice(end);
        ta.focus();
      });
    });

    $('loadSefariaBtn').addEventListener('click', fetchFromSefaria);
    $('newCustomBtn').addEventListener('click', () => openModal('customModal'));
    $('saveCustomBtn').addEventListener('click', addCustomPrayer);

    $('settingsBtn').addEventListener('click', () => { syncSettingsUI(); openModal('settingsModal'); });
    $('zmanimBtn').addEventListener('click', () => { renderZmanimModal(); openModal('zmanimModal'); });
    $('zmanimCitySelect').addEventListener('change', (e) => {
      state.settings.cityId = e.target.value;
      saveState();
      renderZmanimModal();
      renderAll();
    });

    // Focus mode
    $('focusBtn').addEventListener('click', () => document.body.classList.add('focus-mode'));
    $('exitFocusBtn').addEventListener('click', () => document.body.classList.remove('focus-mode'));
    $('printBtn').addEventListener('click', () => window.print());

    // Close modals
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.overlay').forEach(ov => {
      ov.addEventListener('click', (e) => { if (e.target === ov) ov.classList.remove('open'); });
    });

    // Appearance controls
    document.querySelectorAll('.swatch').forEach(btn => {
      btn.addEventListener('click', () => {
        state.settings.theme = btn.dataset.setTheme;
        saveState();
        applyVisualSettings();
      });
    });
    $('fontSelect').addEventListener('change', (e) => { state.settings.font = e.target.value; saveState(); applyVisualSettings(); });
    $('fontSizeRange').addEventListener('input', (e) => {
      state.settings.fontSize = parseInt(e.target.value, 10);
      $('fontSizeVal').textContent = `${state.settings.fontSize}px`;
      saveState(); applyVisualSettings();
    });
    $('lineHeightRange').addEventListener('input', (e) => {
      state.settings.lineHeight = parseFloat(e.target.value);
      $('lineHeightVal').textContent = state.settings.lineHeight;
      saveState(); applyVisualSettings();
    });
    $('readingWidthRange').addEventListener('input', (e) => {
      state.settings.readingWidth = parseInt(e.target.value, 10);
      $('readingWidthVal').textContent = `${state.settings.readingWidth}px`;
      saveState(); applyVisualSettings();
    });
    $('toggleNikud').addEventListener('change', (e) => { state.settings.showNikud = e.target.checked; saveState(); renderAll(); });
    $('toggleHighlight').addEventListener('change', (e) => { state.settings.highlightAdditions = e.target.checked; saveState(); applyVisualSettings(); });
    $('toggleSunset').addEventListener('change', (e) => { state.settings.useSunset = e.target.checked; saveState(); renderAll(); });
    $('toggleWakeLock').addEventListener('change', (e) => {
      state.settings.wakeLock = e.target.checked;
      saveState();
      updateWakeLock(state.settings.wakeLock);
    });
    $('purimModeSelect').addEventListener('change', (e) => { state.settings.purimMode = e.target.value; saveState(); renderAll(); });
    $('overrideDaySelect').addEventListener('change', (e) => { state.settings.overrideDay = e.target.value; saveState(); renderAll(); });

    $('exportBtn').addEventListener('click', exportBackup);
    $('importInput').addEventListener('change', (e) => importBackup(e.target.files[0]));

    // Quick font +/-
    $('fontIncBtn').addEventListener('click', () => {
      state.settings.fontSize = Math.min(44, state.settings.fontSize + 2);
      saveState(); applyVisualSettings();
    });
    $('fontDecBtn').addEventListener('click', () => {
      state.settings.fontSize = Math.max(15, state.settings.fontSize - 2);
      saveState(); applyVisualSettings();
    });

    // Install PWA
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      $('installPwaBtn').style.display = 'inline-flex';
    });
    $('installPwaBtn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('installPwaBtn').style.display = 'none';
    });
  }

  // ---------- Populate Static Select Options ----------
  function initSelects() {
    $('nusachSelect').innerHTML = SiddurData.NUSACHIM
      .map(n => `<option value="${n.id}">${n.label}</option>`).join('');
    $('zmanimCitySelect').innerHTML = SiddurCalendar.CITIES
      .map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  }

  // ---------- Register Service Worker ----------
  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // ---------- Boot ----------
  document.addEventListener('DOMContentLoaded', () => {
    loadState();
    initSelects();
    bindEvents();
    syncSettingsUI();
    renderAll();
    registerSW();
  });
})();
