(function () {
  'use strict';
  const STORAGE_KEY = 'siddur_app_state_v2';
  const OLD_STORAGE_KEY = 'siddur_app_state_v1';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const stripNikud = (s) => String(s || '').replace(/[֑-ׇ]/g, '');
  const plainOf = (html) => stripNikud(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const NUSACHES = {
    edot: { label: 'עדות המזרח', file: './js/prayers-index.js',
      note: 'עדות המזרח: כיסוי מלא מהמקורות הפתוחים, כולל מחזורי ראש השנה ויום הכיפורים. חסרים ידועים: נוסח מלא של תיקון ליל שבועות, הושענות ובקשות.' },
    ashkenaz: { label: 'אשכנז', file: './js/data-ashkenaz.js',
      note: 'אשכנז: סידור, מחזורי ראש השנה ויום כיפור, סליחות ליטא ופולין, הגדה וקינות מהמקורות הפתוחים.' },
    sefard: { label: 'ספרד (אשכנז)', file: './js/data-sefard.js',
      note: 'ספרד (אשכנז): סידור ומחזורי ראש השנה ויום כיפור מהמקורות הפתוחים, כולל יוצרות, הושענות וסליחות.' },
    teman: { label: 'תימן בלדי', file: './js/data-teman.js',
      note: 'תימן בלדי: כל החומר הזמין במקורות הפתוחים (ויקיטקסט ותכלאל עץ חיים). חסרים במקור הפתוח: מוסף ומנחה של שבת, מוצאי שבת, ראש חודש, רגלים, פסח, שבועות, סליחות ויום הכיפורים — לא הומצא נוסח במקומם.' }
  };
  const APP_VERSION = '2.0.0';
  // תג בנייה: מצורף לכתובות קבצי הטקסט כדי ששום מטמון לא יגיש גרסה לא תואמת
  const BUILD_TAG = 'v86';
  // תפילות שמשולבות בתוך תפילה אחרת ואינן מוצגות עוד ככרטיס נפרד
  const MERGED_INTO = { 'birkot-hashachar': ['shacharit', 'shacharit-shabbat'] };
  const isMerged = (id) => Object.prototype.hasOwnProperty.call(MERGED_INTO, id);

  // 12 כפתורי יום־יום — 3 בשורה, 4 שורות מלאות
  const QUICK_DAILY = [
    ['שחרית', 'shacharit', null],
    ['מנחה', 'mincha', null],
    ['ערבית', 'arvit', null],
    ['ברכת המזון', 'birkat-hamazon', null],
    ['מעין שלוש', 'brachot-hanehenin', /מעין שלוש/],
    ['בורא נפשות', 'brachot-hanehenin', /בורא נפשות/],
    ['תפילת הדרך', 'brachot-mitzvot', /תפילת הדרך/],
    ['אשר יצר', 'brachot-yomyom', /אשר יצר/],
    ['ברכות הנהנין', 'brachot-hanehenin', /ברכות הנהנין/],
    ['קריאת שמע על המיטה', 'shema-hamita', null],
    ['ברכת הגומל', 'brachot-yomyom', /הגומל/],
    ['שהחיינו', 'brachot-yomyom', /שהחיינו/]
  ];

  // ברכות יומיות קצרות שאינן במאגר הפתוח — נוסח מקובל, קצר ומוכר
  const EXTRA_PRAYER = {
    id: 'brachot-yomyom', title: 'ברכות יומיות', category: 'brachot', tag: 'יומיות',
    desc: 'אשר יצר · ברכת הגומל · שהחיינו', hiddenInGrids: true,
    sections: [
      { id: 'brachot-yomyom-1', title: 'אשר יצר', source: 'נוסח מקובל',
        instruction: 'לאחר שיוצא מבית הכסא, ולפני שיחזור ויברך ברכה אחרת:',
        text: '<p>בָּרוּךְ אַתָּה יְהֹוָה אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, אֲשֶׁר יָצַר אֶת הָאָדָם בְּחָכְמָה, וּבָרָא בוֹ נְקָבִים נְקָבִים חֲלוּלִים חֲלוּלִים. גָּלוּי וְיָדוּעַ לִפְנֵי כִסֵּא כְבוֹדֶךָ, שֶׁאִם יִפָּתֵחַ אֶחָד מֵהֶם אוֹ יִסָּתֵם אֶחָד מֵהֶם, אִי אֶפְשָׁר לְהִתְקַיֵּם וְלַעֲמוֹד לְפָנֶיךָ אֲפִלּוּ שָׁעָה אֶחָת. בָּרוּךְ אַתָּה יְהֹוָה, רוֹפֵא כָל בָּשָׂר וּמַפְלִיא לַעֲשׂוֹת.</p>' },
      { id: 'brachot-yomyom-2', title: 'ברכת הגומל', source: 'נוסח מקובל',
        instruction: 'החוזר ממסע בים או באוויר, מי שהיה חולה ונתרפא, או שיצא מבית האסורים — מברך, והשומעים עונים:',
        text: '<p>בָּרוּךְ אַתָּה יְהֹוָה אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, הַגּוֹמֵל לְחַיָּבִים טוֹבוֹת, שֶׁגְּמָלַנִי כָּל טוּב.</p><p class="ins">העונים: אָמֵן. מִי שֶׁגְּמָלְךָ כָּל טוּב, הוּא יִגְמָלְךָ כָּל טוּב סֶלָה.</p>' },
      { id: 'brachot-yomyom-3', title: 'שהחיינו', source: 'נוסח מקובל',
        instruction: 'על פרי חדש, בגד חדש, או ביום טוב (בקידוש) — וכן ברכות אחרות כגון הטוב והמטיב:',
        text: '<p>בָּרוּךְ אַתָּה יְהֹוָה אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, שֶׁהֶחֱיָנוּ וְקִיְּמָנוּ וְהִגִּיעָנוּ לַזְּמַן הַזֶּה.</p>' }
    ]
  };
  function ensureExtras(set) {
    if (!set || !Array.isArray(set.PRAYERS)) return;
    if (set.PRAYERS.some((p) => p.id === EXTRA_PRAYER.id)) return;
    set.PRAYERS.push(EXTRA_PRAYER);
  }

  const DEFAULT_STATE = {
    nusach: 'edot',
    theme: 'oled', accent: '#e5be5f',
    textColor: null, bgColor: null, surfaceColor: null, instructionColor: null,
    fontFamily: "'Narkisim', 'Frank Ruhl Libre', 'David Libre', serif", customFont: '', narkisimDefaultApplied: true,
    contentWidth: '820px', textAlign: 'right',
    fontSize: 24, lineHeight: 1.85, letterSpacing: 0,
    paragraphSpacing: 0.55, instructionSize: 15, boldText: true, appBoldApplied: true,
    showNikud: true, showInstructions: true, highlightInsertions: true, autoWakeLock: false,
    timeWarnings: true, warningThreshold: 45, zmanimMethod: 'gra',
    candleMinutes: 18, havdalahDegrees: 8.5, scrollSpeed: 12,
    location: null, dateOverride: null, edits: {}, customPrayers: [],
    favorites: [], lastPrayer: null,
    names: { refuah: [], nishmat: [] }
  };
  let state = loadState();
  let currentPrayerId = null, editMode = false, editingSection = null, currentSections = null;
  // יום שנבחר לתצוגה — תקף לכניסה אחת בלבד (״היום שעבר״), ולא נשמר לשום מקום
  let viewDay = null;
  let drawerTab = 'prayers', wakeLock = null, wakeLockOn = false, autoScrollTimer = null, searchIndex = null;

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
    if (!NUSACHES[s.nusach]) s.nusach = 'edot';
    s.favorites = Array.isArray(s.favorites) ? s.favorites.map(String) : [];
    // עריכות ישנות בלי נוסח שייכות לעדות המזרח
    const migratedEdits = {};
    Object.keys(s.edits).forEach((k) => {
      migratedEdits[k.split(':').length >= 3 ? k : 'edot:' + k] = s.edits[k];
    });
    s.edits = migratedEdits;
    if (raw && !raw.narkisimDefaultApplied &&
        s.fontFamily === "'Frank Ruhl Libre', 'David Libre', serif") {
      s.fontFamily = DEFAULT_STATE.fontFamily;
    }
    s.narkisimDefaultApplied = true;
    if (raw && !raw.appBoldApplied) s.boldText = true;
    s.appBoldApplied = true;
    s.scrollSpeed = Math.max(1, Math.min(60, Number(s.scrollSpeed) || 12));
    // בחירת יום (סימולטור / "היום שעבר") תקפה לסשן הזה בלבד — לא נטענת מהאחסון,
    // כדי שתאריך ישן לא יישאר תקוע ולא יעלים את חלון זמן התפילה
    s.dateOverride = null;
    s.dateOverrideTemporary = false;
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
  function saveState() {
    prayerHtmlCache.clear();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function currentDate() {
    if (viewDay) {
      const d = new Date(viewDay.getTime());
      const _n = new Date();
      d.setHours(_n.getHours(), _n.getMinutes(), _n.getSeconds());
      return d;
    }
    if (state.dateOverride) {
      const d = new Date(state.dateOverride + 'T12:00:00'); const _n = new Date(); d.setHours(_n.getHours(), _n.getMinutes(), _n.getSeconds());
      if (!isNaN(d)) return d;
    }
    return new Date();
  }
  const location = () => state.location || SiddurCalendar.DEFAULT_LOCATION;
  // היום היהודי מתחיל מהלילה: מהשקיעה התאריך העברי מתחלף
  function jewishDate() {
    const now = currentDate();
    if (state.dateOverride || viewDay) return now;
    try {
      const z = SiddurCalendar.zmanimMap(now, location());
      if (z.sunset && now.getTime() >= z.sunset.instant.getTime()) {
        // היום הבא לפי התאריך האזרחי (ולא הוספת 24 שעות, שקופצת יום שלם במעבר לשעון קיץ)
        const tz = location().tz || 'Asia/Jerusalem';
        const civil = SiddurCalendar.civilDateInTZ(now, tz);
        return new Date(civil.getTime() + 86400000);
      }
    } catch (e) { /* ignore */ }
    return now;
  }
  const info = () => SiddurCalendar.getHalachicInfo(jewishDate(), location().tz || 'Asia/Jerusalem');
  // תפילות הערב: הזמן שלהן שייך ליום העברי שנכנס בשקיעה
  const EVENING_PRAYERS = ['arvit', 'arvit-shabbat', 'rosh-hashana-arvit', 'yom-kippur-arvit',
    'shema-hamita', 'kiddush-levana', 'tikkun-chatzot', 'megillat-eicha'];
  const isEveningPrayer = (id) => EVENING_PRAYERS.includes(id);
  // היום העברי שאליו שייכת תפילה: ערבית שלפני השקיעה = היום שנכנס
  function prayerDayInfo(prayerId) {
    if (state.dateOverride || viewDay) return info();
    if (!isEveningPrayer(prayerId)) return info();
    try {
      const now = currentDate();
      const z = SiddurCalendar.zmanimMap(now, location());
      if (z.sunset && now.getTime() < z.sunset.instant.getTime()) {
        const tz = location().tz || 'Asia/Jerusalem';
        const civil = SiddurCalendar.civilDateInTZ(now, tz);
        return SiddurCalendar.getHalachicInfo(new Date(civil.getTime() + 86400000), tz);
      }
    } catch (e) { /* ignore */ }
    return info();
  }
  let nusachGap = false;
  // איזו תפילה מוגשת בפועל: תוכן התפילה הולך אחרי היום העברי שלה
  function resolvePrayerForDay(id) {
    const i = prayerDayInfo(id);
    const has = (pid) => !!prayerById(pid);
    // החג קודם לשבת: ראש השנה שחל בשבת נוהג כראש השנה, לא כשבת רגילה
    const festival = [
      [i.isRoshHashanah, 'rosh-hashana'],
      [i.isYomKippur, 'yom-kippur'],
      [i.isPesach, 'pesach'],
      [i.isSukkot, 'sukkot'],
      [i.isShavuot, 'shavuot'],
      [i.isShminiAtzeret, 'shemini-atzeret']
    ];
    const pick = (fallback) => festival.find(([cond]) => cond) || [true, fallback];
    const f = pick(null)[1];
    const rules = {
      'shacharit': [[i.isRoshHashanah, 'rosh-hashana-shacharit'], [i.isYomKippur, 'yom-kippur-shacharit'],
        [f === 'pesach', 'pesach'], [f === 'sukkot', 'sukkot'], [f === 'shavuot', 'shavuot'],
        [f === 'shemini-atzeret', 'shemini-atzeret'], [i.isShabbat, 'shacharit-shabbat']],
      'mincha': [[i.isShabbat, 'mincha-shabbat']],
      'arvit': [[i.isRoshHashanah, 'rosh-hashana-arvit'], [i.isYomKippur, 'yom-kippur-arvit'],
        [f === 'pesach', 'pesach'], [f === 'sukkot', 'sukkot'], [f === 'shavuot', 'shavuot'],
        [f === 'shemini-atzeret', 'shemini-atzeret'], [i.isShabbat, 'arvit-shabbat']]
    };
    const list = rules[id];
    if (!list) return id;
    for (const [cond, target] of list) if (cond && target && has(target)) return target;
    return id;
  }
  // מה הייתה התפילה הנכונה ליום הזה, גם אם הנוסח הנוכחי אינו כולל אותה
  function idealPrayerForDay(id) {
    const i = prayerDayInfo(id);
    const rules = {
      'shacharit': [[i.isRoshHashanah, 'rosh-hashana-shacharit'], [i.isYomKippur, 'yom-kippur-shacharit'],
        [i.isPesach, 'pesach'], [i.isSukkot, 'sukkot'], [i.isShavuot, 'shavuot'],
        [i.isShminiAtzeret, 'shemini-atzeret'], [i.isShabbat, 'shacharit-shabbat']],
      'mincha': [[i.isShabbat, 'mincha-shabbat']],
      'arvit': [[i.isRoshHashanah, 'rosh-hashana-arvit'], [i.isYomKippur, 'yom-kippur-arvit'],
        [i.isPesach, 'pesach'], [i.isSukkot, 'sukkot'], [i.isShavuot, 'shavuot'],
        [i.isShminiAtzeret, 'shemini-atzeret'], [i.isShabbat, 'arvit-shabbat']]
    };
    const list = rules[id];
    if (!list) return null;
    const hit = list.find(([cond]) => cond);
    return hit ? hit[1] : null;
  }
  // היום העברי של רגע נתון (כולל מעבר היום בשקיעה)
  function hebrewDayOfInstant(d) {
    try {
      const tz = location().tz || 'Asia/Jerusalem';
      const civil = SiddurCalendar.civilDateInTZ(d, tz);
      const z = SiddurCalendar.zmanimMap(d, location());
      const day = (z.sunset && d.getTime() >= z.sunset.instant.getTime())
        ? new Date(civil.getTime() + 86400000) : civil;
      return SiddurCalendar.getHalachicInfo(day, tz).formattedHebrew;
    } catch (e) { return ''; }
  }
  // האם התאריך העברי כבר התחלף בשקיעה (היום העברי הוא היום שאחרי התאריך האזרחי)
  function hebrewDayShifted() {
    try {
      const tz = location().tz || 'Asia/Jerusalem';
      const civ = SiddurCalendar.civilDateInTZ(currentDate(), tz);
      const heb = SiddurCalendar.civilDateInTZ(jewishDate(), tz);
      return civ.toISOString().slice(0, 10) !== heb.toISOString().slice(0, 10);
    } catch (e) { return false; }
  }
  const dayNote = () => hebrewDayShifted() ? ' · היום העברי מהשקיעה' : '';
  // התאריך האזרחי של היום המוצג (לפי אזור הזמן) — למפתח קריאות חריגות לפי תאריך
  function isoDay() {
    try { return SiddurCalendar.civilDateInTZ(jewishDate(), location().tz || 'Asia/Jerusalem').toISOString().slice(0, 10); }
    catch (e) { return ''; }
  }
  const data = () => (window.SiddurDataSets && window.SiddurDataSets[state.nusach]) ||
    (window.SiddurDataSets && window.SiddurDataSets.edot);
  const tokens = () => data().getDynamicTokens(info(), state.names);
  // הטקסט של כל תפילה נטען לפי דרישה (קובץ נפרד לכל תפילה) — כדי שהדף הראשון ייטען מהר
  const textLoading = new Map();
  let allTextPromise = null;
  function fillPrayerText(id) {
    const p = prayerById(id);
    const t = window.SIDDUR_TEXT && window.SIDDUR_TEXT[id];
    if (!p || !t) return false;
    p.sections.forEach((sec) => { if (!sec.text && t[sec.id] != null) sec.text = t[sec.id]; });
    const ok = p.sections.every((sec) => !!sec.text);
    if (ok) prayerHtmlCache.clear();
    return ok;
  }
  function ensurePrayerText(id) {
    const p = prayerById(id);
    if (!p) return Promise.resolve(false);
    if (p.sections.every((sec) => !!sec.text)) return Promise.resolve(true);
    if (fillPrayerText(id)) return Promise.resolve(true);
    if (textLoading.has(id)) return textLoading.get(id);
    const pr = new Promise((resolve) => {
      const el = document.createElement('script');
      el.src = './js/text/' + id + '.js?v=' + BUILD_TAG;
      el.onload = () => { const ok = fillPrayerText(id); searchIndex = null; resolve(ok); };
      el.onerror = () => resolve(false);
      document.head.appendChild(el);
    });
    textLoading.set(id, pr);
    return pr;
  }
  let textPreloadDone = false;
  function preloadAllText() {
    if (allTextPromise) return allTextPromise;
    allTextPromise = (async () => {
      const ids = data() ? data().PRAYERS.map((p) => p.id) : [];
      for (const id of ids) { await ensurePrayerText(id); }
      textPreloadDone = true;
      updateVersionLabel();
      searchIndex = null;
      return true;
    })();
    return allTextPromise;
  }
  const prayerById = (id) => data() ? data().PRAYERS.find((p) => p.id === id) : null;
  const editKey = (prayerId, sectionId) => state.nusach + ':' + prayerId + ':' + sectionId;
  const loadingNusachim = {};
  function loadNusach(id) {
    if (window.SiddurDataSets && window.SiddurDataSets[id]) return Promise.resolve(true);
    if (loadingNusachim[id]) return loadingNusachim[id];
    loadingNusachim[id] = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = NUSACHES[id].file;
      script.onload = () => {
        if (window.SiddurDataSets && window.SiddurDataSets[id]) ensureExtras(window.SiddurDataSets[id]);
        resolve(!!(window.SiddurDataSets && window.SiddurDataSets[id]));
      };
      script.onerror = () => { delete loadingNusachim[id]; resolve(false); };
      document.head.appendChild(script);
    });
    return loadingNusachim[id];
  }
  async function setNusach(id, keepPrayer) {
    if (!NUSACHES[id]) return;
    if (id !== state.nusach) toast('טוען נוסח ' + NUSACHES[id].label + '…');
    const ok = await loadNusach(id);
    if (!ok) { toast('לא הצלחתי לטעון את הנוסח — בדוק חיבור ונסה שוב'); syncNusachControls(); return; }
    state.nusach = id; saveState(); searchIndex = null;
    syncNusachControls();
    if (keepPrayer && currentPrayerId && prayerById(currentPrayerId)) openPrayer(currentPrayerId, null, { skipTimeCheck: true });
    else if (currentPrayerId) showHome();
    else renderHome();
    renderDrawer();
  }
  function syncNusachControls() {
    document.querySelectorAll('#nusachSelector [data-nusach]').forEach((b) =>
      b.classList.toggle('active', b.dataset.nusach === state.nusach));
    const sel = $('nusachSelect'); if (sel) sel.value = state.nusach;
    const note = $('coverageNote');
    if (note) note.textContent = NUSACHES[state.nusach].note;
  }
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
  const sanitizeCache = new WeakMap();
  const prayerHtmlCache = new Map();
  function renderSectionText(section, edit) {
    if (edit && typeof edit.text === 'string') {
      return applyTokens(edit.text.split(/\n{2,}/)
        .map((p) => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join(''));
    }
    let clean = sanitizeCache.get(section);
    if (clean === undefined) { clean = sanitizeHtml(section.text); sanitizeCache.set(section, clean); }
    return applyTokens(clean);
  }
  let lastSearchQuery = '';
  // הדגשת מילת החיפוש בקטע שנפתח מתוצאות חיפוש (מתעלם מניקוד)
  function markSearchHit(query, sectionId) {
    const q = plainOf(query || '');
    if (!q || q.length < 2) return;
    const root = $('prayerContent');
    const sec = sectionId ? root.querySelector('#sec-' + sectionId) : null;
    const scope = sec || root;
    const nodes = [];
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) nodes.push(n);
    for (const node of nodes) {
      const raw = node.nodeValue || '';
      if (!raw.trim()) continue;
      let stripped = ''; const map = [];
      for (let i = 0; i < raw.length; i++) {
        if (/[\u0591-\u05C7]/.test(raw[i])) continue;
        stripped += raw[i]; map.push(i);
      }
      const idx = stripped.indexOf(q);
      if (idx < 0) continue;
      const startRaw = map[idx];
      const endRaw = idx + q.length - 1 < map.length ? map[idx + q.length - 1] + 1 : raw.length;
      const range = document.createRange();
      range.setStart(node, startRaw);
      range.setEnd(node, endRaw);
      const mark = document.createElement('mark');
      mark.className = 'search-hit';
      try { range.surroundContents(mark); } catch (e) { continue; }
      mark.scrollIntoView({ block: 'center', behavior: 'auto' });
      return;
    }
  }
  // הגנה: קטע שנשאר בלי טקסט — מנסים שוב מקובץ טקסט טרי, ואם לא עוזר מציגים הודעה במקום חלל ריק
  const healing = new Set();
  function healEmptySections(prayerId) {
    const root = $('prayerContent');
    if (!root) return;
    const empties = () => [...root.querySelectorAll('.prayer-section')].filter((s) => {
      const t = s.querySelector('.prayer-text');
      return !t || t.textContent.trim().length < 2;
    });
    if (!empties().length) return;
    if (healing.has(prayerId)) { showLoadError(); return; }
    healing.add(prayerId);
    const srcIds = [prayerId].concat(Object.keys(MERGED_INTO).filter((k) => MERGED_INTO[k].includes(prayerId)));
    Promise.all(srcIds.map((sid) => new Promise((res) => {
      const el = document.createElement('script');
      el.src = './js/text/' + sid + '.js?v=' + BUILD_TAG + '-' + Date.now();
      el.onload = () => res(true);
      el.onerror = () => res(false);
      document.head.appendChild(el);
    }))).then(() => {
      srcIds.forEach((sid) => { if (prayerById(sid)) fillPrayerText(sid); });
      prayerHtmlCache.clear();
      if (empties().length) { showLoadError(); return; }
      openPrayer(prayerId, null, { skipTimeCheck: true, keepDay: true });
    }).catch(() => showLoadError());
    function showLoadError() {
      empties().forEach((s) => {
        let box = s.querySelector('.prayer-text');
        if (!box) { box = document.createElement('div'); box.className = 'prayer-text'; s.appendChild(box); }
        box.innerHTML = '<div class="load-error">הטקסט של הקטע לא נטען. ' +
          '<button class="link-btn" data-reload-text="1">טען מחדש את הגרסה</button></div>';
        const b = box.querySelector('[data-reload-text]');
        if (b) b.addEventListener('click', () => clearCachesAndReload());
      });
    }
  }
  // תג גרסה גלוי בהגדרות: גרסה, מטמון, וכמה קבצי טקסט נטענו בפועל
  function updateVersionLabel() {
    const av = $('appVersion');
    if (!av) return;
    const loaded = Object.keys(window.SIDDUR_TEXT || {}).length;
    const total = 46;
    let base = 'גרסה ' + APP_VERSION + ' (' + BUILD_TAG + ') · טקסט ' + loaded + '/' + total;
    if (textPreloadDone && loaded < total) base += ' ⚠';
    av.textContent = base;
    caches.keys().then((keys) => {
      const mine = keys.filter((k) => k.startsWith('sidduron-'));
      av.textContent = base + (mine.length ? ' · מטמון ' + mine.join(',') : '');
    }).catch(() => {});
  }
  function updateUi(msg) {
    const el = $('updateStatus');
    if (el) el.textContent = msg || '';
  }
  function clearCachesAndReload() {
    // טוענים מחדש עם כתובת חדשה (עוקפת את מטמון הדפדפן), ומנקים את מטמוני ה-SW ברקע
    const url = window.location.pathname + '?v=' + Date.now();
    try {
      if ('caches' in window) {
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {});
      }
    } catch (e) { /* ignore */ }
    setTimeout(() => { window.location.replace(url); }, 60);
  }
  // בדיקת עדכון: מפעילה את ה-Service Worker החדש וטוענת מחדש כשהוא משתלט
  let updateInFlight = false;
  function applyNewVersion() {
    if (document.__siddurReloading) return;
    // לא קוטעים קריאה באמצע: מציעים עדכון בלחיצה, ומעדכנים כשחוזרים הביתה
    const busy = currentPrayerId || document.querySelector('.modal:not(.hidden)');
    if (busy) {
      updateUi('גרסה חדשה זמינה');
      const el = $('updateStatus');
      if (el) {
        el.innerHTML = 'גרסה חדשה זמינה · <button class="link-btn" id="btnApplyUpdate">עדכן עכשיו</button>';
        const b = el.querySelector('#btnApplyUpdate');
        if (b) b.addEventListener('click', () => { document.__siddurReloading = true; updateUi('מעדכן…'); window.location.reload(); });
      }
      pendingReload = true;
      return;
    }
    document.__siddurReloading = true;
    updateUi('מעדכן לגרסה חדשה…');
    setTimeout(() => window.location.reload(), 350);
  }
  let pendingReload = false;
  async function checkForUpdate(manual) {
    if (!('serviceWorker' in navigator)) {
      if (manual) { updateUi('הדפדפן לא תומך בעדכון אוטומטי — מנקה מטמון'); clearCachesAndReload(); }
      return false;
    }
    if (updateInFlight) return false;
    updateInFlight = true;
    if (manual) updateUi('בודק עדכון…');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        if (manual) { updateUi('אין Service Worker רשום — מרענן'); clearCachesAndReload(); }
        updateInFlight = false;
        return false;
      }
      // מה הגרסה שמופיעה באתר עכשיו? קריאה עם עקיפת מטמון, כי קובץ ה-SW נשמר במטמון הדפדפן/CDN
      let remote = '';
      try {
        const res = await fetch('./sw.js?ts=' + Date.now(), { cache: 'no-store' });
        const txt = await res.text();
        const m = txt.match(/CACHE_NAME\s*=\s*['\"]([^'\"]+)['\"]/);
        remote = m ? m[1] : '';
      } catch (e) { /* offline */ }
      const local = 'sidduron-' + BUILD_TAG;
      if (!remote) {
        if (manual) updateUi('אין חיבור — לא ניתן לבדוק עדכון');
        updateInFlight = false;
        return false;
      }
      if (remote === local) {
        if (manual) updateUi('הגרסה מעודכנת (' + BUILD_TAG + ')');
        updateInFlight = false;
        return false;
      }
      // יש גרסה אחרת באתר: מנסים את מסלול ה-SW הרגיל
      updateUi('נמצאה גרסה חדשה — מתקין…');
      let found = false;
      const onFound = () => { found = true; };
      reg.addEventListener('updatefound', onFound);
      await reg.update();
      for (let i = 0; i < 24 && !found && !reg.installing && !reg.waiting; i++) {
        await new Promise((r) => setTimeout(r, 150));
      }
      reg.removeEventListener('updatefound', onFound);
      const worker = reg.installing || reg.waiting;
      if (!found && !worker) {
        // ה-SW לא זז (קובץ ישן במטמון ה-CDN) — מרעננים בכוח
        updateUi('מנקה מטמון וטוען את הגרסה החדשה…');
        clearCachesAndReload();
        updateInFlight = false;
        return true;
      }
      updateUi('מוריד גרסה חדשה…');
      await new Promise((resolve) => {
        if (!worker) return resolve();
        if (worker.state === 'installed' || worker.state === 'activated') return resolve();
        const onState = () => { if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') { worker.removeEventListener('statechange', onState); resolve(); } };
        worker.addEventListener('statechange', onState);
        setTimeout(resolve, 45000);
      });
      if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      if (reg.installing && reg.installing.state === 'installed') reg.installing.postMessage({ type: 'SKIP_WAITING' });
      // controllerchange יטען מחדש; אם לא הגיע תוך 6 שניות — טוענים מחדש בכל מקרה
      setTimeout(() => { if (!document.__siddurReloading) applyNewVersion(); }, 6000);
      updateInFlight = false;
      return true;
    } catch (e) {
      if (manual) updateUi('בדיקת העדכון נכשלה — מנקה מטמון וטוען מחדש');
      updateInFlight = false;
      if (manual) setTimeout(clearCachesAndReload, 800);
      return false;
    }
  }
  function initAutoUpdate() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => applyNewVersion());
    window.addEventListener('load', () => setTimeout(() => checkForUpdate(false), 2500));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (pendingReload) { applyNewVersion(); return; }
      checkForUpdate(false);
    });
    setInterval(() => checkForUpdate(false), 10 * 60 * 1000);
  }
  function stripNikudInDom(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach((n) => { n.nodeValue = stripNikud(n.nodeValue); });
  }

  // תוספות להיום — רק מה שנאמר בתפילה הזאת, ולא תוספות של תפילה אחרת
  function insertionsBoxHtml(prayerId, dayInfo) {
    const i = dayInfo || prayerDayInfo(prayerId);
    const t = data().getDynamicTokens(i, state.names), rows = [];
    const weekdayAmidah = ['shacharit', 'mincha', 'arvit', 'rosh-chodesh', 'fasts', 'tisha-bav',
      'rosh-hashana-shacharit', 'rosh-hashana-arvit', 'yom-kippur-shacharit', 'yom-kippur-arvit',
      'yom-kippur-musaf-neila', 'yom-kippur-erev'].includes(prayerId);
    const shabbatAmidah = ['shacharit-shabbat', 'musaf-shabbat', 'mincha-shabbat', 'arvit-shabbat',
      'rosh-hashana-musaf'].includes(prayerId);
    const isAmidah = weekdayAmidah || shabbatAmidah;
    const isBirkat = prayerId === 'birkat-hamazon';
    const isMeenShalosh = prayerId === 'brachot-hanehenin';
    const isMusafPrayer = prayerId === 'musaf-shabbat' || prayerId === 'rosh-hashana-musaf';
    if (!isAmidah && !isBirkat && !isMeenShalosh) return '';

    if (isAmidah) {
      rows.push(['בברכת גבורות', i.isWinterGashem ? 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם' : 'מוֹרִיד הַטָּל']);
      if (weekdayAmidah && !isMusafPrayer) rows.push(['בברכת השנים',
        i.isTalUMatarIsrael ? 'בָּרֵךְ עָלֵינוּ … וְתֵן טַל וּמָטָר לִבְרָכָה' : 'בָּרְכֵנוּ … וְתֵן בְּרָכָה']);
      if (i.isAseretYemeiTeshuva) rows.push(['עשרת ימי תשובה',
        'זָכְרֵנוּ לְחַיִּים · מִי כָמוֹךָ אָב הָרַחֲמָן · הַמֶּלֶךְ הַקָּדוֹשׁ · הַמֶּלֶךְ הַמִּשְׁפָּט · וּכְתֹב לְחַיִּים טוֹבִים · וּבְסֵפֶר חַיִּים']);
      if (t.YAALEH_VEYAVO) rows.push([shabbatAmidah ? 'יעלה ויבוא (באתה קדשת)' : 'יעלה ויבוא (בעמידה)', t.YAALEH_VEYAVO]);
      if (t.AL_HANISIM) rows.push(['על הניסים (בהודאה)', t.AL_HANISIM]);
      if (t.ANENU && (prayerId === 'shacharit' || prayerId === 'mincha'))
        rows.push(['עננו (בשומע תפילה; ש״ץ בין גואל לרופא)', t.ANENU]);
      if (t.NACHEM && prayerId === 'mincha') rows.push(['נחם (בבונה ירושלים)', t.NACHEM]);
      if ((prayerId === 'shacharit' || prayerId === 'mincha' || prayerId === 'shacharit-shabbat') && i.noTachanun)
        rows.push(['תחנון', 'אין אומרים תחנון היום']);
      if (prayerId === 'shacharit' || prayerId === 'shacharit-shabbat') {
        if (i.isRoshChodesh) rows.push(['מוסף', 'היום ראש חודש — אומרים מוסף של ראש חודש (בתפילת ראש חודש)']);
        if (i.isCholHaMoedPesach || i.isCholHaMoedSukkot) rows.push(['מוסף', 'היום חול המועד — אומרים מוסף של חול המועד (בתפילת שלוש רגלים)']);
        if (i.isHallelFull) rows.push(['הלל', 'היום אומרים הלל שלם']);
        else if (i.isHallelHalf) rows.push(['הלל', 'היום אומרים חצי הלל']);
        if (i.dow === 1 || i.dow === 4 || i.isRoshChodesh || i.isTaanit || i.isChanukah || i.isPurim)
          rows.push(['קריאת התורה', 'היום יש קריאת תורה בשחרית']);
        if (i.isTaanit && prayerId === 'shacharit') rows.push(['אבינו מלכנו', 'היום צום — אומרים אבינו מלכנו אחרי העמידה']);
        if ((i.isElulSelichot || i.isAseretYemeiTeshuva) && prayerId === 'shacharit')
          rows.push(['סליחות', 'בימים אלה אומרים סליחות לפני שחרית']);
        if (prayerId === 'shacharit-shabbat') {
          const pn = SiddurCalendar.getParasha(jewishDate(), location().tz);
          rows.push(['קריאת התורה', 'פרשת ' + (pn.name || '') + ' — שבע עליות, מפטיר והפטרה']);
        }
        if (prayerId === 'shacharit-shabbat' && i.isRoshChodesh)
          rows.push(['ברכת החודש', 'שבת זו מברכים את החודש החדש']);
      }
      if (prayerId === 'arvit') {
        if (i.omerDay > 0) rows.push(['ספירת העומר', i.omerText]);
        if (i.isBirkatHalevana) rows.push(['ברכת הלבנה', 'הערב זמן ברכת הלבנה (אם הלבנה נראית)']);
        // הבדלה נאמרת במוצאי שבת — כלומר בערבית של היום שאחרי השבת
        if (i.dow === 0) rows.push(['הבדלה', 'מוצאי שבת — אתה חוננתנו בתפילה, והבדלה בבית']);
      }
      if (prayerId === 'mincha' && i.isTaanit)
        rows.push(['קריאת התורה', 'היום צום — קריאת התורה במנחה (ויחל)']);
      if (isMusafPrayer && (i.isRoshChodesh || i.isCholHaMoedPesach || i.isCholHaMoedSukkot))
        rows.push(['מוסף היום', 'מוסף של ' + (i.isRoshChodesh ? 'ראש חודש' : 'חול המועד') + ' — יעלה ויבוא בקרבנות']);
      if (prayerId === 'musaf-shabbat') rows.push(['מוסף שבת', 'תיקון מוסף של שבת (אתה קדשת)']);
    }

    if (isBirkat) {
      if (i.isShabbat) rows.push(['רצה', 'שבת — אומרים רצה והחליצנו בברכת המזון']);
      if (t.YAALEH_VEYAVO) rows.push(['יעלה ויבוא (בבונה ירושלים)', t.YAALEH_VEYAVO]);
      if (t.AL_HANISIM) rows.push(['על הניסים (בברכת הארץ)', t.AL_HANISIM]);
      if (t.NACHEM) rows.push(['נחם (בבונה ירושלים)', 'בתשעה באב מוסיפים נחם בברכת המזון']);
      rows.push(['מגדול / מגדיל', i.hasMusaf
        ? 'מִגְדּוֹל יְשׁוּעוֹת מַלְכּוֹ (יום שיש בו מוסף)'
        : 'מַגְדִּיל יְשׁוּעוֹת מַלְכּוֹ']);
      if (i.isSukkot && !i.isShminiAtzeret) rows.push(['סוכות', 'יושבים בסוכה — לישב בסוכה']);
      rows.push(['מים אחרונים', 'נוטלים ידיים לפני ברכת המזון']);
    }

    if (isMeenShalosh) {
      if (t.YAALEH_VEYAVO) rows.push(['יעלה ויבוא (בברכת מעין שלוש)', t.YAALEH_VEYAVO]);
      if (t.AL_HANISIM) rows.push(['על הניסים (בברכת מעין שלוש)', t.AL_HANISIM]);
    }

    if (!rows.length) return '';
    return '<div class="insertions-box"><div class="insertions-box-title">תוספות להיום — ' +
      esc(i.formattedHebrew) + '</div>' + rows.map(([k, v]) =>
        '<div class="insertion-row"><strong>' + esc(k) + ':</strong> <span class="prayer-insertion">' +
        esc(v) + '</span></div>').join('') + '</div>';
  }

  // תוספות משתנות בתוך התפילה עצמה, במקום המדויק — רק כשהן חלות היום
  function applyInlineInsertions(prayerId) {
    const amidahPrayers = ['shacharit', 'mincha', 'arvit', 'shacharit-shabbat',
      'arvit-shabbat', 'mincha-shabbat', 'musaf-shabbat', 'rosh-chodesh', 'regalim'];
    const isAmidah = amidahPrayers.includes(prayerId);
    const isBirkat = prayerId === 'birkat-hamazon';
    if (!isAmidah && !isBirkat) return;
    const i = prayerDayInfo(prayerId);
    const t = data().getDynamicTokens(i, state.names);
    const yaalehKind = i.isRoshChodesh ? 'roshchodesh' : 'regalim';
    const nisimKind = i.isChanukah ? 'chanukah' : 'purim';
    const root = $('prayerContent');
    const paras = [...root.querySelectorAll('.prayer-text p')];
    root.querySelectorAll('.prayer-section').forEach((sec) => {
      const title = sec.querySelector('.prayer-section-title')?.textContent.trim() || '';
      sec.querySelectorAll('.prayer-text p.head, .prayer-text .head').forEach((h) => {
        if (stripNikud(h.textContent).trim() === stripNikud(title).trim()) h.style.display = 'none';
      });
      if (title.includes('הוצאת ספר תורה') || title.includes('קריאת התורה')) {
        const torahDay = [1, 4, 6].includes(i.dow) || i.isRoshChodesh || i.isHoliday || i.isTaanit;
        if (!torahDay) sec.style.display = 'none';
      }
    });
    // הצג רק את הנוסח שחל בדיוק עכשיו — הסתר וריאציות שלא חלות היום
    const appliesNow = (label, nextText) => {
      const l = stripNikud(label), n = stripNikud(nextText || '');
      if (l.includes('בקיץ')) return !i.isWinterGashem && !i.isTalUMatarIsrael;
      if (l.includes('בחורף')) return i.isWinterGashem || i.isTalUMatarIsrael;
      if (l.includes('בראש חודש') || l.includes('ראש חודש')) return i.isRoshChodesh;
      if (l.includes('בחנוכה')) return i.isChanukah;
      if (l.includes('בפורים')) return i.isPurim;
      if (l.includes('בצום') || l.includes('בתענית')) return i.isTaanit;
      if (l.includes('בעשרת ימי תשובה')) return i.isAseretYemeiTeshuva;
      if (l.includes('בשבת')) return i.isShabbat;
      if (l.includes('ביום טוב') || l.includes('בחג')) return i.isYomTov;
      if (l.includes('בחול המועד')) return i.isCholHaMoedPesach || i.isCholHaMoedSukkot;
      if (n.includes('ותן טל ומטר') || n.includes('ברך עלינו')) return i.isTalUMatarIsrael;
      if (n.includes('ותן ברכה')) return !i.isTalUMatarIsrael;
      return true;
    };
    root.querySelectorAll('.section-instruction').forEach((el) => {
      let txt = el.textContent
        .replace('משיב הרוח/מוריד הטל', stripNikud(t.MASHIV_HARUACH))
        .replace('ותן טל ומטר/ברכנו', i.isTalUMatarIsrael ? 'ותן טל ומטר' : 'ברכנו');
      if (!t.YAALEH_VEYAVO) txt = txt.replace(/,?\s*יעלה ויבוא/g, '');
      if (!t.AL_HANISIM) txt = txt.replace(/,?\s*על הנסים/g, '').replace(/,?\s*על הניסים/g, '');
      if (!t.ANENU) txt = txt.replace(/,?\s*עננו/g, '');
      if (!i.isAseretYemeiTeshuva) txt = txt.replace(/\s*ועשרת ימי תשובה/g, '').replace(/,?\s*עשרת ימי תשובה/g, '');
      el.textContent = txt.replace(/— כמסומן בהערות\.?$/, '.').replace(/\s+,/g, ',');
    });
    paras.forEach((p, idx) => {
      const plain = stripNikud(p.textContent);
      // כל "הרחמן" בשורה נפרדת
      if (/הרחמן/.test(plain)) {
        p.innerHTML = p.innerHTML
          .replace(/(הָ?רַחֲמָן)/g, '<br>$1')
          .replace(/^(\s*<br>)+/, '')
          .replace(/(<br>\s*){2,}/g, '<br>');
        p.classList.add('rachman-lines');
      }
      if (/רצה והחליצנו/.test(plain) && !i.isShabbat) { p.style.display = 'none'; return; }
      if (/^בפסח:/.test(plain.trim()) && !i.isPesach) { p.style.display = 'none'; return; }
      if (/^בשבועות:/.test(plain.trim()) && !i.isShavuot) { p.style.display = 'none'; return; }
      if (/^בראש השנה:/.test(plain.trim()) && !i.isRoshHashanah) { p.style.display = 'none'; return; }
      if (/^בסוכות:/.test(plain.trim()) && !i.isSukkot) { p.style.display = 'none'; return; }
      if (/^בשמיני עצרת:/.test(plain.trim()) && !i.isSheminiAtzeret) { p.style.display = 'none'; return; }
      if (/לשבת שבתות/.test(plain) && !i.isShabbat) { p.style.display = 'none'; return; }
      // תוספות שלא נצרכות היום — מוסתרות לגמרי מהטקסט הסטטי
      // פסקאות מותנות שלמות — רק כשחלות היום
      const motzei = i.dow === 0; // יום ראשון בלוח העברי = מוצאי שבת
      if (/בחנוכה אומרים|בימי מתתיה/.test(plain) && !i.isChanukah) { p.style.display = 'none'; return; }
      if (/בפורים אומרים|בימי מרדכי/.test(plain) && !i.isPurim) { p.style.display = 'none'; return; }
      if (/על הנסים ועל הפרקן|על הניסים ועל הפורקן/.test(plain) && !t.AL_HANISIM) { p.style.display = 'none'; return; }
      if (/בעשרת ימי תשובה/.test(plain) && !i.isAseretYemeiTeshuva) { p.style.display = 'none'; return; }
      if (/בתשעה באב|נחם יהוה אלהינו את אבילי/.test(plain) && !i.isTishaBav) { p.style.display = 'none'; return; }
      if (/ביום הכיפורים אומרים|ביום כיפור אומרים/.test(plain) && !i.isYomKippur) { p.style.display = 'none'; return; }
      if (/בראש השנה אומרים/.test(plain) && !i.isRoshHashanah) { p.style.display = 'none'; return; }
      if (/בפסח אומרים/.test(plain) && !i.isPesach) { p.style.display = 'none'; return; }
      if (/בסוכות אומרים/.test(plain) && !i.isSukkot) { p.style.display = 'none'; return; }
      if (/בשבועות אומרים/.test(plain) && !i.isShavuot) { p.style.display = 'none'; return; }
      if (/בחנוכה ופורים אומרים/.test(plain) && !(i.isChanukah || i.isPurim)) { p.style.display = 'none'; return; }
      if (/בראש חודש ובחול המועד אומרים|בראש חדש ובחול המועד אומרים/.test(plain) && !(i.isRoshChodesh || i.isCholHaMoedPesach || i.isCholHaMoedSukkot)) { p.style.display = 'none'; return; }
      if (/^בשבת אומרים/.test(plain.trim()) && !i.isShabbat) { p.style.display = 'none'; return; }
      if (/^בחול אומרים/.test(plain.trim()) && i.isShabbat) { p.style.display = 'none'; return; }
      if (/ביום טוב אומרים/.test(plain) && !i.isYomTov) { p.style.display = 'none'; return; }
      if (/במוצאי שבת/.test(plain) && !motzei) { p.style.display = 'none'; return; }
      if (/אתה חוננתנו/.test(plain) && !motzei) { p.style.display = 'none'; return; }
      if (/יעלה ויבא/.test(plain) && !t.YAALEH_VEYAVO) { p.style.display = 'none'; return; }
      if (/^בראש חדש:|^בראש חודש:/.test(plain.trim()) && !i.isRoshChodesh) { p.style.display = 'none'; return; }
      if (/בחוה"מ|בחול המועד/.test(plain) && !(i.isCholHaMoedPesach || i.isCholHaMoedSukkot)) { p.style.display = 'none'; return; }
      if (/לרחם בו עלינו ולהושיענו/.test(plain) && !t.YAALEH_VEYAVO) { p.style.display = 'none'; return; }
      if (!t.YAALEH_VEYAVO && plain.includes('יעלה ויבוא') && plain.length < 900) { p.style.display = 'none'; return; }
      if (!t.AL_HANISIM && plain.includes('על הניסים ועל הפורקן')) { p.style.display = 'none'; return; }
      if (!t.ANENU && plain.includes('עננו') && plain.includes('ביום צום')) { p.style.display = 'none'; return; }
      if (!t.NACHEM && plain.includes('נחם') && plain.includes('אבלה וחרבה')) { p.style.display = 'none'; return; }
      // פסקה משולבת קיץ+חורף — השאר רק את הנוסח של עכשיו
      if (plain.includes('בקיץ') && plain.includes('בחורף') && plain.length < 120) {
        p.textContent = state.showNikud ? t.MASHIV_HARUACH : stripNikud(t.MASHIV_HARUACH);
        p.classList.add('season-current');
        return;
      }
      const isLabel = p.classList.contains('ins') || /^ב(קיץ|חורף|ראש חודש|חנוכה|פורים|צום|תענית|שבת|יום טוב|חול המועד)/.test(plain.trim());
      if (isLabel && plain.length < 80) {
        const next = paras[idx + 1];
        if (!appliesNow(plain, next ? next.textContent : '')) {
          p.style.display = 'none';
          if (next && !next.classList.contains('ins')) next.style.display = 'none';
        } else {
          p.style.display = 'none';
          if (next && /ברך עלינו|ברכנו|משיב הרוח|מוריד הטל/.test(stripNikud(next.textContent))) next.classList.add('season-current');
        }
      }
    });
    const findPara = (anchors, fromEnd) => {
      const list = fromEnd ? [...paras].reverse() : paras;
      return list.find((p) => {
        const plain = stripNikud(p.textContent);
        return anchors.some((a) => plain.includes(a));
      });
    };
    const insertAfter = (para, label, text, kind) => {
      if (!para || !text) return false;
      const div = document.createElement('div');
      div.className = 'inline-insertion' + (kind ? ' kind-' + kind : '');
      div.innerHTML = '<span class="prayer-insertion">' + esc(state.showNikud ? text : stripNikud(text)) + '</span>';
      para.after(div);
      return true;
    };
    const hasStatic = (phrase) => paras.some((p) => p.style.display !== 'none' && stripNikud(p.textContent).includes(phrase));
    if (isAmidah) {
      // הנוסח העונתי כבר בתוך העמידה עצמה בצבע — לא מוסיפים הודעה נפרדת
      if (t.YAALEH_VEYAVO && !hasStatic('יעלה ויבא')) {
        insertAfter(findPara(['רצה', 'המחזיר שכינתו', 'ותחזינה']),
          'יעלה ויבוא', t.YAALEH_VEYAVO, yaalehKind);
      }
      if (t.AL_HANISIM && !hasStatic('על הנסים')) {
        insertAfter(findPara(['מודים', 'הטוב שמך', 'ולך נאה להודות']),
          'על הניסים', t.AL_HANISIM, nisimKind);
      }
      if (t.ANENU && (prayerId === 'shacharit' || prayerId === 'mincha')) {
        insertAfter(findPara(['שומע תפילה', 'שמע קולנו']),
          'עננו', t.ANENU, 'fast');
      }
      if (t.NACHEM && prayerId === 'mincha') {
        insertAfter(findPara(['בונה ירושלים', 'ולירושלים עירך']),
          'נחם', t.NACHEM, 'nachem');
      }
      if (i.isAseretYemeiTeshuva) {
        insertAfter(findPara(['מגן אברהם']), 'עשרת ימי תשובה', t.ZACHRENU, 'aseret');
        insertAfter(findPara(['מחיה מתים', 'מחיה המתים']), 'עשרת ימי תשובה', t.MI_CHAMOCHA, 'aseret');
        insertAfter(findPara(['האל הקדוש', 'המלך הקדוש']),
          'עשרת ימי תשובה', 'חותמים: ' + t.HAMELECH_HAKADOSH, 'aseret');
        insertAfter(findPara(['מלך אוהב צדקה', 'המלך המשפט']),
          'עשרת ימי תשובה', 'חותמים: ' + t.HAMELECH_HAMISHPAT, 'aseret');
        insertAfter(findPara(['מודים']), 'עשרת ימי תשובה', t.UCHETOV, 'aseret');
        insertAfter(findPara(['שים שלום', 'שלום רב']), 'עשרת ימי תשובה', t.BESEFER_CHAIM, 'aseret');
      }
    }
    if (isBirkat) {
      if (i.isShabbat) insertAfter(findPara(['רחם', 'בונה ירושלים']),
        'רצה — שבת', 'רְצֵה וְהַחֲלִיצֵנוּ ה׳ אֱלֹהֵינוּ בְּמִצְו‍ֹתֶיךָ וּבְמִצְוַת יוֹם הַשְּׁבִיעִי הַשַּׁבָּת הַגָּדוֹל וְהַקָּדוֹשׁ הַזֶּה…');
      if (t.YAALEH_VEYAVO) insertAfter(findPara(['רחם', 'בונה ירושלים']),
        'יעלה ויבוא', t.YAALEH_VEYAVO, yaalehKind);
      if (t.AL_HANISIM) insertAfter(findPara(['נודה לך', 'על הארץ ועל המזון']),
        'על הניסים', t.AL_HANISIM, nisimKind);
    }
    // "מַגְדִּיל / מִגְדּוֹל ישועות מלכו": בחול מַגְדִּיל (תהלים י״ח, נ״א),
    // וביום שיש בו מוסף — שבת, ראש חודש, יום טוב, חול המועד — מִגְדּוֹל (שמואל ב כ״ב, נ״א)
    if (isBirkat) {
      const NIK = '[\u0591-\u05C7]*';
      const MAGDIL_WORD = new RegExp('מ' + NIK + 'ג' + NIK + 'ד' + NIK + '(?:[יו]' + NIK + ')?ל', 'g');
      root.querySelectorAll('.prayer-text p').forEach((p) => {
        const plain = stripNikud(p.textContent);
        if (!/מגדיל|מגדול/.test(plain)) return;
        let html = p.innerHTML;
        // הסרת הערות הנוסח החלופי (״בשבת וביו״ט אומר: מִגְדּוֹל…״, ״בחול:״)
        html = html
          .replace(/\s*\(<small>[^)]*<\/small>[^)]*\)/g, '')
          .replace(/\s*<small>\s*בחול:\s*<\/small>/g, '')
          .replace(/\s*<small>\s*<small>[^)]*\)\s*<\/small>\s*<\/small>/g, '')
          .replace(/\s*\([^)]*מוסף[^)]*\)/g, '');
        if (i.hasMusaf) {
          html = html.replace(MAGDIL_WORD, '<span class="season-current mizmor-hashem">מִגְדּוֹל</span>');
        }
        p.innerHTML = html;
      });
    }

    // מוסף / הלל / קריאת התורה / ספירת העומר — הדגשה צבעונית רק כשצריך היום
    const callout = (kind, label, text, targetId, btnLabel) => {
      const div = document.createElement('div');
      div.className = 'inline-insertion kind-' + kind;
      div.innerHTML = '<span class="inline-insertion-label">' + esc(label) + ':</span> ' + esc(text) +
        (targetId && prayerById(targetId)
          ? ' <button class="inline-insertion-btn" data-open-prayer="' + esc(targetId) +
            '" >' + esc(btnLabel || 'פתח') + '</button>' : '');
      root.prepend(div);
      const btn = div.querySelector('[data-open-prayer]');
      if (btn) btn.addEventListener('click', () => openPrayer(btn.dataset.openPrayer));
    };
    if (prayerId === 'shacharit') {
      if (i.isRoshChodesh) callout('roshchodesh', 'מוסף היום',
        'היום ראש חודש — אחרי שחרית אומרים מוסף של ראש חודש.', 'rosh-chodesh', 'פתח מוסף ראש חודש');
      if (i.isCholHaMoedPesach || i.isCholHaMoedSukkot) callout('regalim', 'מוסף היום',
        'היום חול המועד — אחרי שחרית אומרים מוסף של חול המועד.', 'regalim', 'פתח מוסף חול המועד');
      if (i.isHallelFull) callout(i.isChanukah ? 'chanukah' : 'regalim', 'הלל היום', 'היום אומרים הלל שלם אחרי העמידה.', 'hallel', 'פתח הלל');
      else if (i.isHallelHalf) callout(i.isRoshChodesh ? 'roshchodesh' : 'regalim', 'הלל היום', 'היום אומרים חצי הלל אחרי העמידה.', 'hallel', 'פתח הלל');
      if (i.dow === 1 || i.dow === 4 || i.isRoshChodesh || i.isTaanit || i.isChanukah || i.isPurim)
        callout(i.isRoshChodesh ? 'roshchodesh' : i.isTaanit ? 'fast' : i.isChanukah ? 'chanukah' : i.isPurim ? 'purim' : 'torah', 'קריאת התורה היום', 'פרשת ' + (SiddurCalendar.getParasha(jewishDate(), location().tz).name || '') + ' — עליות: כהן, לוי, ישראל' + (i.isShabbat ? ', רביעי, חמישי, שישי, שביעי, מפטיר' : '') + '. קריאת התורה בשחרית.', null);
      if (i.isTaanit) callout('fast', 'צום היום',
        'היום ' + (i.fastName || 'צום') + ' — עננו בעמידה, אבינו מלכנו, וקריאת התורה במנחה.', 'fasts', 'פתח תפילות צום');
      if (i.isElulSelichot || i.isAseretYemeiTeshuva)
        callout('aseret', 'סליחות', 'בימים אלה אומרים סליחות.', 'selichot', 'פתח סליחות');
    }
    if (prayerId === 'arvit') {
      if (i.omerDay > 0) callout('omer', 'ספירת העומר הערב', i.omerText, 'omer', 'פתח ספירת העומר');
      if (i.isBirkatHalevana) callout('levana', 'ברכת הלבנה',
        'הערב זמן ברכת הלבנה, אם הלבנה נראית.', 'kiddush-levana', 'פתח ברכת הלבנה');
    }
    if (prayerId === 'shacharit-shabbat')
      callout('shabbat', 'מוסף שבת', 'אחרי שחרית של שבת אומרים מוסף של שבת.', 'musaf-shabbat', 'פתח מוסף שבת');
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
      add('shacharit'); add('mincha'); add('arvit');
    }
    add('shema-hamita');
    if (!prayerById('selichot') && prayerById('ashmorot')) add('ashmorot');
    return ids;
  }

  const cardHtml = (p) => '<button class="prayer-card" data-open-prayer="' + esc(p.id) +
    '" >' +
    '<span class="prayer-card-top"><span class="prayer-card-title">' + esc(p.title) + '</span>' +
    '<span class="prayer-card-tag">' + esc(p.tag || '') + '</span></span>' +
    '<span class="prayer-card-desc">' + esc(p.desc || '') + '</span>' +
    '<span class="prayer-card-meta">' + p.sections.length + ' קטעים' +
    (state.favorites.includes(state.nusach + ':' + p.id) ? ' · ★ מועדף' : '') + '</span></button>';

  function bindOpenButtons(root) {
    root.querySelectorAll('[data-open-prayer]').forEach((b) =>
      b.addEventListener('click', () => {
        const isSearch = b.classList.contains('search-result');
        const q = isSearch ? lastSearchQuery : '';
        const sec = b.dataset.openSection || null;
        Promise.resolve(openPrayer(b.dataset.openPrayer, sec)).then(() => {
          if (q) setTimeout(() => markSearchHit(q, sec), 120);
        });
      }));
  }

  // ---- חלון זמן תפילה והתראה ----
  let pendingPrayerOpen = null;
  let timeBannerTimer = null;
  let timeWarningTimer = null;
  function fmtClock(d) {
    return d ? SiddurCalendar.formatInstant(d, location().tz || 'Asia/Jerusalem') : '--:--';
  }
  function durationText(ms) {
    const totalMin = Math.max(0, Math.round(Math.abs(ms) / 60000));
    const h = Math.floor(totalMin / 60), m = totalMin % 60;
    if (h && m) return h + ' שעות ו־' + m + ' דקות';
    if (h) return h + (h === 1 ? ' שעה' : ' שעות');
    return m + (m === 1 ? ' דקה' : ' דקות');
  }
  function prayerTimeWindow(prayerId) {
    const now = currentDate();
    const i = info();
    const z = SiddurCalendar.zmanimMap(now, location());
    const zPrev = SiddurCalendar.zmanimMap(new Date(now.getTime() - 86400000), location());
    const zNext = SiddurCalendar.zmanimMap(new Date(now.getTime() + 86400000), location());
    const method = state.zmanimMethod === 'ma' ? 'Ma' : '';
    const W = (start, end, label, note) => start && end
      ? { start, end, label, note: note || '' } : null;
    const day = (startId, endId, label, note) =>
      W(z[startId] && z[startId].instant, z[endId] && z[endId].instant, label, note);
    switch (prayerId) {
      case 'birkot-hashachar':
        return day('alos', 'chatzot', 'ברכות השחר',
          'לכתחילה בבוקר; ברכות השחר אפשר לומר עד חצות היום לפי רוב הפוסקים.');
      case 'shacharit': case 'shacharit-shabbat': case 'rosh-chodesh':
      case 'rosh-hashana-shacharit': case 'yom-kippur-shacharit':
        return W(z.alos.instant, z['tefila' + method].instant, 'שחרית',
          'סוף זמן תפילה לפי ' + (method ? 'מגן אברהם' : 'הגר״א') +
          '; סוף זמן קריאת שמע ' + fmtClock(z['shema' + method].instant) +
          '. בדיעבד יש אומרים עד חצות (' + fmtClock(z.chatzot.instant) + ').');
      case 'mincha': case 'mincha-shabbat':
        return day('minchaGedola', 'sunset', 'מנחה',
          'לכתחילה ממנחה קטנה (' + fmtClock(z.minchaKetana.instant) +
          '); בדיעבד עד צאת הכוכבים (' + fmtClock(z.tzais.instant) + ') לפי חלק מהפוסקים.');
      case 'arvit': case 'arvit-shabbat': case 'rosh-hashana-arvit': case 'yom-kippur-arvit':
        return W(z.tzais.instant, zNext.alos.instant, 'ערבית',
          'לכתחילה מצאת הכוכבים; בדיעבד אפשר מפלג המנחה (' + fmtClock(z.plag.instant) + ').');
      case 'shema-hamita':
        return W(z.tzais.instant, zNext.alos.instant, 'קריאת שמע שעל המיטה',
          'לפני השינה בלילה.');
      case 'omer':
        return i.omerDay > 0 || (i.hebrew.month === 'Nisan' && i.hebrew.day === 15)
          ? W(z.tzais.instant, zNext.alos.instant, 'ספירת העומר',
              'מברכים וסופרים בלילה; אם שכח בלילה, סופר ביום בלי ברכה.')
          : null;
      case 'kiddush-levana':
        return i.isBirkatHalevana
          ? W(z.tzais.instant, zNext.alos.instant, 'ברכת הלבנה',
              'בלילה, כשהלבנה נראית; עד אמצע החודש בקירוב.')
          : { start: null, end: null, label: 'ברכת הלבנה', outOfSeason: true,
              note: 'לפי התאריך שנבחר, היום אינו בזמן ברכת הלבנה המקובל (בערך ז׳–ט״ו בחודש, בלילה).' };
      case 'musaf-shabbat': case 'rosh-hashana-musaf':
        return day('sunrise', 'chatzot', 'מוסף',
          'לכתחילה עד סוף שבע שעות; בדיעבד כל היום.');
      case 'yom-kippur-musaf-neila':
        return day('sunrise', 'tzais', 'מוסף, מנחה ונעילה',
          'נעילה מסתיימת עם צאת הכוכבים.');
      case 'erev-shabbat':
        return i.isFriday || i.isShabbat
          ? W(z.plag.instant, z.sunset.instant, 'קבלת שבת והדלקת נרות',
              'הדלקת נרות ' + state.candleMinutes + ' דקות לפני השקיעה לפי ההגדרה שלך.')
          : null;
      case 'motzei-shabbat':
        return i.isShabbat
          ? W(SiddurCalendar.getShabbatTimes(now, location(),
              { candleMinutes: state.candleMinutes, havdalahDegrees: state.havdalahDegrees }).havdalahInstant,
              zNext.alos.instant, 'מוצאי שבת והבדלה', 'הבדלה מצאת השבת לפי ההגדרה שלך.')
          : null;
      case 'chanukah':
        return i.isChanukah
          ? W(z.sunset.instant, zNext.alos.instant, 'הדלקת נרות חנוכה',
              'לכתחילה עם השקיעה או צאת הכוכבים לפי המנהג.')
          : null;
      case 'selichot': case 'selichot-polin': case 'selichot-lita': case 'ashmorot':
        return W(zPrev.tzais ? z.chatzotNight.instant : z.chatzotNight.instant,
          z.sunrise.instant, 'סליחות',
          'לכתחילה באשמורת הבוקר, לפני שחרית.');
      case 'fasts': case 'tisha-bav':
        return i.isTaanit
          ? W(i.isTishaBav ? zPrev.sunset.instant : z.alos.instant, z.tzais.instant,
              i.fastName || 'תענית', 'הצום מסתיים בצאת הכוכבים.')
          : null;
      case 'hallel':
        return day('sunrise', 'sunset', 'הלל', 'הלל נאמר ביום, אחרי שחרית.');
      default:
        return null;
    }
  }
  function prayerTimeStatus(prayerId) {
    const w = prayerTimeWindow(prayerId);
    if (!w) return null;
    const now = currentDate();
    if (w.outOfSeason) return { window: w, state: 'out', now };
    if (now < w.start) return { window: w, state: 'early', now, diff: w.start - now };
    if (now > w.end) return { window: w, state: 'late', now, diff: now - w.end };
    return { window: w, state: 'open', now, diff: w.end - now };
  }
  function timeStatusText(st) {
    if (!st) return '';
    const w = st.window;
    if (st.state === 'out') return w.note;
    const range = 'הזמן: ' + fmtClock(w.start) + '–' + fmtClock(w.end) +
      ' · עכשיו ' + fmtClock(st.now) + ' (' + location().name + ').';
    const title = windowTitle(w);
    if (st.state === 'early')
      return 'עוד לא הגיע זמן ' + title + '. נשארו בדיוק ' + durationText(st.diff) +
        ' עד תחילת הזמן ב־' + fmtClock(w.start) + '. ' + range + (w.note ? ' ' + w.note : '');
    if (st.state === 'late')
      return 'עבר זמן ' + title + '. הזמן הסתיים ב־' + fmtClock(w.end) +
        ', לפני בדיוק ' + durationText(st.diff) + '. ' + range + (w.note ? ' ' + w.note : '');
    return 'זמן ' + title + ' פתוח עכשיו. נשארו בדיוק ' + durationText(st.diff) +
      ' עד סוף הזמן ב־' + fmtClock(w.end) + '. ' + range + (w.note ? ' ' + w.note : '');
  }
  // לאיזה יום עברי שייך חלון הזמן הזה (לפי תחילת החלון: ערבית שאחרי השקיעה = היום הנכנס)
  function windowDayLabel(w) {
    if (!w || !w.start) return '';
    return hebrewDayOfInstant(w.start);
  }
  function windowTitle(w) {
    const d = windowDayLabel(w);
    return w.label + (d ? ' של ' + d : '');
  }
  function timeWarningShort(st) {
    const w = st.window;
    if (st.state === 'out') return w.note || '';
    const title = windowTitle(w);
    if (st.state === 'late')
      return 'עבר זמן ' + title + ' · הסתיים ב־' + fmtClock(w.end) + ' · לפני ' + durationText(st.diff);
    if (st.state === 'early')
      return 'עוד לא הגיע זמן ' + title + ' · מתחיל ב־' + fmtClock(w.start) + ' · בעוד ' + durationText(st.diff);
    return 'זמן ' + title + ' פתוח · נשארו ' + durationText(st.diff) + ' עד ' + fmtClock(w.end);
  }
  // באנר זמן תפילה — שורה אחת קצרה, פרטים בלחיצה, ולא מכסה כפתורים
  function updateTimeBanner(prayerId) {
    const banner = $('prayerTimeBanner');
    if (!banner) return;
    const st = prayerTimeStatus(prayerId);
    if (!st) { banner.className = 'prayer-time-banner hidden'; banner.innerHTML = ''; return; }
    const wasOpen = !!(banner.querySelector('.ptb-details') &&
      !banner.querySelector('.ptb-details').classList.contains('hidden'));
    banner.className = 'prayer-time-banner compact ' + st.state;
    banner.innerHTML = '<div class="ptb-row"><span class="ptb-icon">⏰</span>' +
      '<span class="ptb-short">' + esc(timeWarningShort(st)) + '</span>' +
      '<span class="ptb-now">' + esc('עכשו ' + fmtClock(st.now) + ' · ' + location().name) + '</span>' +
      '<button class="ptb-more" type="button">' + (wasOpen ? 'סגור' : 'פרטים') + '</button></div>' +
      '<div class="ptb-details' + (wasOpen ? '' : ' hidden') + '">' + esc(timeStatusText(st)) + '</div>';
    banner.querySelector('.ptb-more').addEventListener('click', () => {
      const d = banner.querySelector('.ptb-details');
      d.classList.toggle('hidden');
      banner.querySelector('.ptb-more').textContent = d.classList.contains('hidden') ? 'פרטים' : 'סגור';
    });
  }
  function fillTimeWarning(st, id) {
    const title = st.state === 'late' ? '⚠️ עבר זמן התפילה'
      : st.state === 'early' ? '⏰ עוד לא הגיע הזמן'
      : st.state === 'out' ? '⏰ לא בזמן המקובל' : '⏰ נשאר מעט זמן';
    const w = st.window;
    const wDay = windowDayLabel(w);
    const today = info().formattedHebrew;
    const dayLine = (st.state !== 'late' && st.state !== 'early') || !wDay || wDay === today
      ? ''
      : st.state === 'late'
        ? 'הזמן הזה הוא של ' + wDay + '. היום הנכנס הוא ' + today + '.'
        : 'הזמן הזה הוא של ' + wDay + ' (עוד לפניו). היום הנוכחי הוא ' + today + '.';
    $('timeWarningTitle').textContent = title;
    $('timeWarningBody').innerHTML =
      '<p><strong>' + esc(prayerById(id) ? prayerById(id).title : id) + '</strong></p>' +
      '<p class="tw-clock">' + esc('עכשו ' + fmtClock(st.now) + ' · ' + location().name) + '</p>' +
      (dayLine ? '<p class="tw-day">' + esc(dayLine) + '</p>' : '') +
      '<p>' + esc(timeStatusText(st)) + '</p>' +
      '<p class="muted-note">הזמנים מחושבים לפי המיקום והשיטה שבהגדרות; מנהגים משתנים, ולהלכה למעשה יש לשאול רב.</p>';
  }
  // חלון בחירת יום — נפתח בכל כניסה לתפילה שזמנה עבר (או שטרם הגיע)
  function maybeWarnPrayerTime(id, sectionId) {
    if (!state.timeWarnings) return false;
    const st = prayerTimeStatus(id);
    if (!st) return false;
    const thresholdMs = Number(state.warningThreshold || 0) * 60000;
    if (st.state === 'open' && !(thresholdMs > 0 && st.diff <= thresholdMs)) return false;
    pendingPrayerOpen = { id, sectionId };
    fillTimeWarning(st, id);
    $('timeWarningModal').classList.remove('hidden');
    clearInterval(timeWarningTimer);
    timeWarningTimer = setInterval(() => {
      if ($('timeWarningModal').classList.contains('hidden') || !pendingPrayerOpen) {
        clearInterval(timeWarningTimer); return;
      }
      const fresh = prayerTimeStatus(pendingPrayerOpen.id);
      if (fresh) fillTimeWarning(fresh, pendingPrayerOpen.id);
    }, 15000);
    setTimeout(() => $('btnContinuePrayer').focus(), 30);
    return true;
  }

  function locationLabelText() {
    const l = location();
    return '📍 ' + l.name + (l.accuracy ? ' · ±' + Math.round(l.accuracy) + ' מ׳' : '');
  }
  function shabbatTableHtml() {
    const table = SiddurCalendar.getShabbatTable(jewishDate(), location().tz);
    return table.sources.map((src) => {
      const jer = src.rows.find((r) => r.city === 'ירושלים');
      const forty = jer && jer.candle40 && jer.candle40 !== '--:--'
        ? '<p class="shabbat-forty">בירושלים, לנוהגים 40 דקות: <b>' + esc(jer.candle40) + '</b></p>' : '';
      const links = (src.links || []).map((l, k) =>
        '<a class="shabbat-link' + (k === 0 ? ' primary' : '') + '" href="' + esc(l.url) +
        '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + ' ↗</a>').join('');
      const rtTh = src.showRt ? '<th>רבנו תם</th>' : '';
      const badge = src.modeLabel ? '<span class="shabbat-badge ' + (src.mode === 'bulletin' ? 'exact' : 'calc') + '">' + esc(src.modeLabel) + '</span>' : '';
      return '<article class="shabbat-card"><h3>לפי ' + esc(src.label) + '</h3>' + badge +
        '<table class="shabbat-table"><thead><tr><th>עיר</th><th>כניסה</th><th>יציאה</th>' + rtTh + '</tr></thead><tbody>' +
        src.rows.map((r) => '<tr><th>' + esc(r.city) + '</th><td>' + esc(r.candle) + '</td><td>' +
          esc(r.exit) + '</td>' + (src.showRt ? '<td>' + esc(r.rt) + '</td>' : '') + '</tr>').join('') +
        '</tbody></table>' + forty +
        '<p class="shabbat-note">' + esc(src.note) + '</p>' +
        '<div class="shabbat-links">' + links + '</div></article>';
    }).join('');
  }

  function renderHome() {
    const i = info();
    const greg = SiddurCalendar.gregLabel(currentDate(), location().tz) + dayNote();
    $('homeHebrewDate').textContent = i.formattedHebrew + (state.dateOverride ? ' · יום שנבחר' : '');
    $('homeGregDate').innerHTML = esc(greg) +
      (state.dateOverride ? ' <button class="link-btn" id="btnBackToToday">חזרה להיום</button>' : '');
    const backBtn = $('btnBackToToday');
    if (backBtn) backBtn.addEventListener('click', () => {
      state.dateOverride = null; viewDay = null; saveState(); refreshAll();
    });
    $('drawerDateLabel').textContent = i.formattedHebrew + ' · ' + greg;
    $('locationLabel').textContent = locationLabelText();
    $('activeInsertionsBar').innerHTML = i.badges.map((b) => b.prayerId
      ? '<button class="insertion-chip' + (b.highlight ? ' highlight' : '') + '" data-open-prayer="' +
        esc(b.prayerId) + '">' + esc(b.label) + '</button>'
      : '<span class="insertion-chip' + (b.highlight ? ' highlight' : '') + '">' + esc(b.label) + '</span>').join('');
    bindOpenButtons($('activeInsertionsBar'));
    const allZ = SiddurCalendar.calculateZmanim(jewishDate(), location());
    $('zmanimStrip').innerHTML = allZ.filter((z) => z.main)
      .map((z) => '<span class="zman"><small>' + esc(z.name) +
        '</small><strong>' + esc(z.time) + '</strong></span>').join('');
    $('allZmanim').innerHTML = allZ.map((z) =>
      '<span class="zman"><small>' + esc(z.name) + '</small><strong>' + esc(z.time) + '</strong></span>').join('');
    const parasha = SiddurCalendar.getParasha(jewishDate(), location().tz);
    const daf = SiddurCalendar.getDafYomi(currentDate(), location().tz);
    const moladim = SiddurCalendar.getMoladim(jewishDate(), location().tz);
    const shabbatTimes = SiddurCalendar.getShabbatTimes(jewishDate(), location(),
      { candleMinutes: state.candleMinutes, havdalahDegrees: state.havdalahDegrees });
    const dst = SiddurCalendar.getDstInfo(currentDate(), location().tz);
    const infoCards = [
      ['פרשת השבוע', parasha.isHoliday ? parasha.name + ' · שבת הבאה: ' + parasha.nextRegular.name : parasha.name],
      ['הדלקת נרות', shabbatTimes.candleLighting + ' (' + state.candleMinutes + ' דק׳ לפני שקיעה)'],
      ['הבדלה / צאת שבת', shabbatTimes.havdalah],
      ['דף יומי', daf ? daf.tractate + ' ' + daf.dafHe + ' (מחזור ' + daf.cycle + ')' : '—'],
      ['מולד החודש', moladim.current ? moladim.current.label.replace('מולד ', '') : '—'],
      ['מולד הבא', moladim.next ? moladim.next.label.replace('מולד ', '') : '—'],
      ['שעון', dst.label + ' · UTC' + (dst.offsetMinutes >= 0 ? '+' : '') + (dst.offsetMinutes / 60) +
        (dst.nextLabel ? ' · מעבר הבא: ' + dst.nextLabel : '')],
      ['נוסח', NUSACHES[state.nusach].label]
    ];
    $('jewishInfo').innerHTML = infoCards.map(([k, v]) =>
      '<span class="info-card"><small>' + esc(k) + '</small><strong>' + esc(v) + '</strong></span>').join('');
    $('shabbatSources').innerHTML = shabbatTableHtml();
    syncNusachControls();
    $('heroQuickPrayers').innerHTML = QUICK_DAILY.map(([label, pid, re]) => {
      if (!prayerById(pid)) return '';
      const sec = re ? sectionByTitle(pid, re) : null;
      return '<button class="hero-quick-btn" data-open-prayer="' + esc(pid) + '"' +
        (sec ? ' data-open-section="' + esc(sec.id) + '"' : '') + '>' + esc(label) + '</button>';
    }).join('');
    bindOpenButtons($('heroQuickPrayers'));
    const query = stripNikud(($('homeSearchInput').value || '').trim());
    const grid = $('prayerGrid'), todayBox = $('todaySection');
    if (query.length >= 2) {
      todayBox.innerHTML = '';
      grid.innerHTML = searchResultsHtml(query);
      bindOpenButtons(grid);
      return;
    }
    const favIds = state.favorites.filter((f) => f.startsWith(state.nusach + ':'))
      .map((f) => f.slice(state.nusach.length + 1))
      .map((id) => (MERGED_INTO[id] ? MERGED_INTO[id][0] : id))
      .filter((id) => !isMerged(id));
    const last = state.lastPrayer && state.lastPrayer.nusach === state.nusach
      ? prayerById(MERGED_INTO[state.lastPrayer.id] ? MERGED_INTO[state.lastPrayer.id][0] : state.lastPrayer.id) : null;
    todayBox.innerHTML =
      (last ? '<h2 class="section-heading">המשך קריאה</h2><div class="prayer-grid">' + cardHtml(last) + '</div>' : '') +
      (favIds.length ? '<h2 class="section-heading">מועדפים ★</h2><div class="prayer-grid">' +
        favIds.map(prayerById).filter(Boolean).map(cardHtml).join('') + '</div>' : '') +
      '<h2 class="section-heading main-heading">התפילות להיום</h2><div class="prayer-grid main-grid">' +
      todayPrayerIds(i).map(prayerById).filter(Boolean).map(cardHtml).join('') + '</div>' +
      '<h2 class="section-heading main-heading">התפילות העיקריות</h2><div class="prayer-grid main-grid">' +
      ['shacharit', 'mincha', 'arvit', 'shema-hamita', 'birkat-hamazon', 'brachot-hanehenin', 'tehillim']
        .map(prayerById).filter((p) => p && !isMerged(p.id)).map(cardHtml).join('') + '</div>';
    grid.innerHTML = data().CATEGORIES.map((cat) => {
      const items = gridPrayers().filter((p) => p.category === cat.id);
      return items.length ? '<h2 class="section-heading">' + esc(cat.label) + '</h2>' +
        '<div class="prayer-grid">' + items.map(cardHtml).join('') + '</div>' : '';
    }).join('');
    bindOpenButtons(todayBox); bindOpenButtons(grid); renderCustomGrid();
  }

  // רשימות תפילות לתצוגה — בלי תפילות שמשולבות באחרות
  const gridPrayers = () => data().PRAYERS.filter((p) => !isMerged(p.id) && !p.hiddenInGrids);
  const searchPrayers = () => data().PRAYERS.filter((p) => !isMerged(p.id));
  function sectionByTitle(prayerId, re) {
    const p = prayerById(prayerId);
    if (!p) return null;
    return p.sections.find((s) => re.test(s.title)) || null;
  }

  function buildSearchIndex() {
    if (searchIndex) return searchIndex;
    searchIndex = [];
    const hosts = {};
    Object.keys(MERGED_INTO).forEach((src) => MERGED_INTO[src].forEach((h) => {
      (hosts[h] = hosts[h] || []).push(src);
    }));
    searchPrayers().forEach((p) => {
      searchIndex.push({ prayer: p, section: null, hay: plainOf(p.title + ' ' + p.desc + ' ' + p.tag) });
      p.sections.forEach((s) => searchIndex.push(
        { prayer: p, section: s, hay: plainOf(s.title) + ' ' + plainOf(s.text) }));
      (hosts[p.id] || []).forEach((srcId) => {
        const src = prayerById(srcId);
        if (!src) return;
        src.sections.forEach((s) => searchIndex.push(
          { prayer: p, section: s, hay: plainOf(s.title) + ' ' + plainOf(s.text) }));
      });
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
    lastSearchQuery = query;
    // התאמה על גבול מילה קודם להתאמה בתוך מילה (למשל "ברכנו" לפני "ויברכנו")
    const atWordStart = (r) => {
      const i = r.hay.indexOf(q);
      return i <= 0 || /[\s.,:;!?\-\u2013\u2014"'\u05f3\u05f4()\[\]]/.test(r.hay[i - 1]);
    };
    results.sort((a, b) => (atWordStart(b) ? 1 : 0) - (atWordStart(a) ? 1 : 0));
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
    viewDay = null;
    currentPrayerId = null;
    const dayBar = $('dayOverrideBar');
    if (dayBar) { dayBar.classList.add('hidden'); dayBar.innerHTML = ''; }
    $('prayerView').classList.add('hidden');
    $('homeView').classList.remove('hidden');
    $('floatingToolbar').classList.add('hidden');
    $('headerTitle').textContent = 'sidduron';
    $('headerSubtitle').textContent = NUSACHES[state.nusach].label;
    stopAutoScroll(); renderHome(); window.scrollTo(0, 0);
  }
  let gotoLockUntil = 0;
  let gotoTargetId = null;
  function readerOffset() {
    const header = document.querySelector('.app-header');
    const bar = document.querySelector('.reader-bar');
    return (header ? header.offsetHeight : 0) + (bar ? bar.offsetHeight : 0) + 12;
  }
  function centerChip(id) {
    const nav = $('sectionQuickNav');
    if (!nav) return;
    const chip = nav.querySelector('[data-goto-section="' + id + '"]');
    if (!chip) return;
    nav.querySelectorAll('.quick-chip').forEach((c) =>
      c.classList.toggle('active', c === chip));
    // גלילה אופקית בתוך שורת הצ׳יפים בלבד — בלי להזיז את העמוד
    const target = chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2;
    nav.scrollTo({ left: target, behavior: 'smooth' });
  }
  function showBars() {
    document.querySelector('.reader-bar')?.classList.remove('bar-hidden');
    document.querySelector('.app-header')?.classList.remove('bar-hidden');
    $('floatingToolbar')?.classList.remove('bar-hidden');
    document.body.classList.add('bars-visible');
  }
  function gotoSection(id) {
    showBars();
    const el = $('sec-' + id);
    if (!el) return;
    gotoTargetId = id;
    gotoLockUntil = Date.now() + 1600;
    const sel = $('sectionSelect');
    if (sel && [...sel.options].some((o) => o.value === id)) sel.value = id;
    centerChip(id);
    const jump = () => {
      const y = el.getBoundingClientRect().top + window.scrollY - readerOffset();
      window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
    };
    jump();
    // תיקוני מיקום חוזרים עד שהקטע מתייצב בדיוק מתחת לסרגל הקריאה
    let tries = 0;
    const fix = () => {
      if (gotoTargetId !== id) return;
      const delta = el.getBoundingClientRect().top - readerOffset();
      if (Math.abs(delta) > 2 && tries < 12) {
        window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'instant' });
        tries++;
        requestAnimationFrame(fix);
      }
    };
    requestAnimationFrame(fix);
    setTimeout(fix, 120);
    setTimeout(fix, 350);
  }
  // ---- קטעי התפילה לתצוגה: איחוד ברכות השחר בתוך שחרית, מים אחרונים ראשון ----
  function isTorahDayNow() {
    const i = info();
    return [1, 4, 6].includes(i.dow) || !!i.isRoshChodesh || !!i.isHoliday || !!i.isTaanit;
  }
  function buildDisplaySections(p) {
    let merged = [];
    Object.keys(MERGED_INTO).forEach((srcId) => {
      if (!MERGED_INTO[srcId].includes(p.id)) return;
      const src = prayerById(srcId);
      if (!src) return;
      const titles = new Set(p.sections.map((s) => s.title.trim()).concat(merged.map((s) => s.title.trim())));
      src.sections.forEach((sec) => {
        if (titles.has(sec.title.trim())) return;
        titles.add(sec.title.trim());
        merged.push(sec);
      });
    });
    let list = merged.concat(p.sections);
    // אין קריאת תורה ביום שאינו שני/חמישי/שבת/חג/ר״ח/צום — לא מציגים את הקטע
    if (!isTorahDayNow()) {
      list = list.filter((s) => !/הוצאת ספר תורה|קריאת התורה/.test(s.title || ''));
    }
    if (p.id === 'birkat-hamazon') {
      const water = list.filter((s) => /מים אחרונים/.test(s.title));
      if (water.length) list = water.concat(list.filter((s) => !/מים אחרונים/.test(s.title)));
    }
    return list;
  }

  // ---- קריאת התורה: הכתוב עצמו עם טעמי המקרא, לפי היום העברי ----
  const BOOK_HE = { Genesis: 'בראשית', Exodus: 'שמות', Leviticus: 'ויקרא', Numbers: 'במדבר', Deuteronomy: 'דברים' };
  function hebNum(n) {
    const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
    const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
    n = Number(n);
    if (!n || n < 1) return '';
    if (n < 10) return ones[n] + '׳';
    if (n === 15) return 'ט״ו';
    if (n === 16) return 'ט״ז';
    if (n < 100) {
      const t = Math.floor(n / 10), o = n % 10;
      return tens[t] + (o ? '״' + ones[o] : '׳');
    }
    const h = Math.floor(n / 100), r = n % 100;
    return ones[h] + '׳' + (r ? hebNum(r) : '');
  }
  function parseRef(ref) {
    // תומך גם ב־"Exodus 32:11-14" וגם ב־"Exodus 1:18-2:10"
    const m = String(ref || '').match(/([A-Za-z]+)\s+(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?/);
    if (!m) return null;
    return { book: m[1], c1: +m[2], v1: +m[3], c2: m[4] ? +m[4] : +m[2], v2: m[5] ? +m[5] : +m[3] };
  }
  function refToHebrew(ref) {
    const r = parseRef(ref);
    if (!r) return ref;
    const book = BOOK_HE[r.book] || r.book;
    if (r.c1 === r.c2 && r.v1 === r.v2) return book + ' ' + hebNum(r.c1) + ', ' + hebNum(r.v1);
    if (r.c1 === r.c2) return book + ' ' + hebNum(r.c1) + ', ' + hebNum(r.v1) + '–' + hebNum(r.v2);
    return book + ' ' + hebNum(r.c1) + ', ' + hebNum(r.v1) + ' – ' + hebNum(r.c2) + ', ' + hebNum(r.v2);
  }
  function verseNumbers(ref, count) {
    const r = parseRef(ref);
    if (!r) return [];
    const out = [];
    if (r.c1 === r.c2) {
      for (let k = 0; k < count; k++) out.push({ c: r.c1, v: r.v1 + k });
      return out;
    }
    const inFirst = Math.max(0, count - r.v2);
    for (let k = 0; k < inFirst; k++) out.push({ c: r.c1, v: r.v1 + k });
    for (let k = 1; k <= count - inFirst; k++) out.push({ c: r.c2, v: k });
    return out;
  }
  function torahReadingFor(i) {
    const T = window.TORAH_READINGS;
    if (!T || !T.parshiot) return null;
    const LABELS = ['כהן', 'לוי', 'ישראל', 'רביעי', 'חמישי', 'שישי', 'שביעי'];
    const mk = (title, note, parts) => ({
      title, note,
      aliyot: (parts || []).map((part, idx) => ({
        label: LABELS[idx] || '', ref: part.ref, verses: part.verses || []
      }))
    });
    if (i.isTaanit) return mk('קריאת התורה — ' + (i.fastName || 'תענית'), i.isTishaBav ? 'כי תוליד בנים · שלוש עליות' : 'ויחל משה · שלוש עליות', T.special[i.isTishaBav ? 'tisha-bav' : 'fast']);
    if (i.isChanukah && !i.isShabbat) {
      const parts = T.special['chanukah-' + (i.chanukahDay || 1)];
      if (parts && parts.length) {
        return mk('קריאת התורה — חנוכה, יום ' + (i.chanukahDay || 1),
          (i.isRoshChodesh ? 'ראש חודש וחנוכה · ' : '') + 'קוראים את נשיא היום · ' + parts.length + ' עליות', parts);
      }
    }
    if (i.isRoshChodesh && !i.isShabbat)
      return mk('קריאת התורה — ראש חודש', 'ארבע עליות · מוספי ראש חודש', T.special['rosh-chodesh']);
    if (i.isPurim && !i.isShabbat) return mk('קריאת התורה — פורים', 'וַיָּבֹא עֲמָלֵק · שלוש עליות', T.special['purim']);
    if ((i.isCholHaMoedPesach || i.isCholHaMoedSukkot) && !i.isShabbat) {
      const hd = (i.hebrew && i.hebrew.day) || 0;
      const key = (i.isCholHaMoedPesach ? 'chm-pesach-' : 'chm-sukkot-') + (hd - 15);
      const parts = T.special[key];
      if (parts && parts.length) {
        return mk('קריאת התורה — חול המועד ' + (i.isCholHaMoedPesach ? 'פסח' : 'סוכות'),
          'קריאת היום · ' + parts.length + ' עליות · האחרונה היא מוסף היום', parts);
      }
    }
    if (i.isShabbat && (i.isCholHaMoedPesach || i.isCholHaMoedSukkot)) {
      const parts = T.special[i.isCholHaMoedPesach ? 'chm-pesach-shabbat' : 'chm-sukkot-shabbat'];
      if (parts && parts.length) return mk('קריאת התורה — שבת חול המועד', 'שבע עליות', parts);
    }
    const isReadingDay = i.dow === 1 || i.dow === 4;
    if (isReadingDay && !i.isShabbat && !i.isYomTov && !i.isCholHaMoed) {
      const name = SiddurCalendar.getParasha(jewishDate(), location().tz).name;
      let par = T.parshiot[name] || T.parshiot[(T.alias || {})[name]];
      let shown = name;
      if (!par) {
        // כשהשבת הקרובה היא יום טוב, קוראים את הפרשה השבועית הבאה שטרם נקראה
        const alt = (T.byDate || {})[isoDay()];
        if (typeof alt === 'string') { par = T.parshiot[alt] || T.parshiot[(T.alias || {})[alt]]; shown = alt; }
        else if (alt && alt.aliyot) return mk('קריאת התורה — פרשת ' + alt.name, 'שני וחמישי · שלוש עליות: כהן, לוי, ישראל', alt.aliyot);
      }
      if (par) return mk('קריאת התורה — פרשת ' + shown, 'שני וחמישי · שלוש עליות: כהן, לוי, ישראל', par.aliyot);
    }
    return null;
  }
  function torahReadingHtml(reading) {
    if (!reading) return '';
    const head = '<h4 class="torah-title">' + esc(reading.title) + '</h4>' +
      (reading.note ? '<p class="torah-note">' + esc(reading.note) + '</p>' : '');
    if (!reading.aliyot.length) return '<div class="torah-reading">' + head + '</div>';
    const parts = reading.aliyot.map((al) => {
      const nums = verseNumbers(al.ref, al.verses.length);
      let lastChapter = null;
      // {פ} = פרשה פתוחה (שורה חדשה), {ס} = פרשה סתומה (רווח גדול)
      const paras = [];
      let cur = '';
      al.verses.forEach((v, idx) => {
        const n = nums[idx] || null;
        let prefix = '';
        if (n && n.c !== lastChapter) {
          prefix = '<span class="torah-chapter">פרק ' + hebNum(n.c) + '</span>';
          lastChapter = n.c;
        }
        const numHtml = n ? '<sup class="torah-vnum">' + hebNum(n.v) + '</sup>' : '';
        const chunks = String(v).split('{פ}');
        chunks.forEach((chunk, ci) => {
          if (ci > 0) { paras.push(cur); cur = ''; }
          const text = esc(chunk).replace(/\{ס\}/g, '<span class="torah-setuma" aria-hidden="true"></span>');
          if (!text.trim()) return;
          cur += (cur ? ' ' : '') + prefix + '<span class="torah-verse">' + numHtml + text + '</span>';
        });
      });
      if (cur) paras.push(cur);
      return '<div class="torah-aliyah">' +
        '<div class="torah-aliyah-label"><span class="torah-oleh">' + esc(al.label) + '</span>' +
        '<span class="torah-ref">' + esc(refToHebrew(al.ref)) + '</span></div>' +
        paras.filter((t) => t && t.trim()).map((t) => '<p class="torah-verses">' + t + '</p>').join('') + '</div>';
    }).join('');
    return '<div class="torah-reading">' + head + parts + '</div>';
  }
  function renderTorahReading() {
    const reading = torahReadingFor(info());
    if (!reading) return;
    const html = torahReadingHtml(reading);
    const sec = [...document.querySelectorAll('.prayer-section')].find((el) =>
      /הוצאת ספר תורה|קריאת התורה/.test((el.querySelector('.prayer-section-title') || {}).textContent || ''));
    if (sec) {
      const box = sec.querySelector('.prayer-text');
      if (box) box.insertAdjacentHTML('beforeend', html);
      return;
    }
    const wrap = document.createElement('section');
    wrap.className = 'prayer-section torah-section';
    wrap.innerHTML = '<div class="prayer-section-header"><h3 class="prayer-section-title">קריאת התורה היום</h3></div>' +
      '<div class="prayer-text">' + html + '</div>';
    const content = $('prayerContent');
    content.insertBefore(wrap, content.firstChild);
  }

  async function openPrayer(id, sectionId, opts) {
    if (!(opts && opts.keepDay)) viewDay = null;
    if (!window.__siddurBackPushed) { history.pushState({ siddur: 'prayer' }, ''); window.__siddurBackPushed = true; }
    const p = prayerById(id);
    if (!p) { toast('התפילה אינה קיימת בנוסח ' + NUSACHES[state.nusach].label + ' במקור הפתוח'); return; }
    // תפילה שמשולבת באחרת (ברכות השחר) — נפתחת במקום שבו היא נמצאת
    if (isMerged(id)) {
      const host = MERGED_INTO[id].find((h) => prayerById(h));
      if (host) { openPrayer(host, sectionId, opts); return; }
    }
    // תוכן התפילה לפי היום העברי שלה (ערבית בערב שבת = ערבית של שבת)
    const forDay = resolvePrayerForDay(id);
    const ideal = idealPrayerForDay(id);
    nusachGap = !!(ideal && ideal !== forDay);
    if (forDay !== id) {
      openPrayer(forDay, sectionId, Object.assign({}, opts, { dayInfo: prayerDayInfo(id) }));
      return;
    }
    if (!(opts && opts.skipTimeCheck) && maybeWarnPrayerTime(id, sectionId)) return;
    await ensurePrayerText(id);
    // תפילות שמשולבות כאן (למשל ברכות השחר בתוך שחרית) — הטקסט שלהן בקובץ נפרד
    for (const srcId of Object.keys(MERGED_INTO)) {
      if (MERGED_INTO[srcId].includes(id) && prayerById(srcId)) await ensurePrayerText(srcId);
    }
    currentPrayerId = id; closeDrawer();
    $('homeView').classList.add('hidden');
    $('prayerView').classList.remove('hidden');
    $('floatingToolbar').classList.remove('hidden');
    $('headerTitle').textContent = p.title;
    const viewDayInfo = (opts && opts.dayInfo) || prayerDayInfo(id);
    $('headerSubtitle').textContent = NUSACHES[state.nusach].label + ' · ' + viewDayInfo.formattedHebrew +
      ' · ' + SiddurCalendar.gregLabel(currentDate(), location().tz) +
      ((viewDay || state.dateOverride) ? ' · יום אחר' : '');
    const displaySections = buildDisplaySections(p);
    currentSections = displaySections;
    $('sectionQuickNav').innerHTML = displaySections.map((s) =>
      '<button class="quick-chip" data-goto-section="' + esc(s.id) + '">' + esc(s.title) + '</button>').join('');
    $('sectionQuickNav').querySelectorAll('[data-goto-section]').forEach((b) => {
      b.addEventListener('click', () => gotoSection(b.dataset.gotoSection));
    });
    const _i = info();
    const _torahDay = [1, 4, 6].includes(_i.dow) || _i.isRoshChodesh || _i.isHoliday || _i.isTaanit;
    $('sectionSelect').innerHTML = displaySections.map((sec, idx) =>
      '<option value="' + esc(sec.id) + '">' + (idx + 1) + '. ' + esc(sec.title) + '</option>').join('');
    if (sectionId) $('sectionSelect').value = sectionId;
    const favKey = state.nusach + ':' + p.id;
    $('btnFavoritePrayer').textContent = state.favorites.includes(favKey) ? '★' : '☆';
    $('btnFavoritePrayer').classList.toggle('active', state.favorites.includes(favKey));
    updateTimeBanner(id);
    clearInterval(timeBannerTimer);
    timeBannerTimer = setInterval(() => { if (currentPrayerId === id) updateTimeBanner(id); }, 30000);
    state.lastPrayer = { nusach: state.nusach, id, sectionId: sectionId || null };
    saveState();
    const dayBar = $('dayOverrideBar');
    if (dayBar) {
      if (viewDay || state.dateOverride) {
        dayBar.classList.remove('hidden');
        dayBar.innerHTML = '<span>מציג את ' + esc(info().formattedHebrew) +
          ' — לא היום הנוכחי. הכניסה הבאה תשאל שוב.</span>' +
          '<button class="pill-btn small" id="btnDayBarToday">חזרה להיום</button>';
        const back = dayBar.querySelector('#btnDayBarToday');
        if (back) back.addEventListener('click', () => {
          viewDay = null; state.dateOverride = null; saveState(); refreshAll();
        });
      } else { dayBar.classList.add('hidden'); dayBar.innerHTML = ''; }
    }
    $('prayerHeaderMeta').innerHTML = '<div class="prayer-meta-title">' + esc(p.title) + '</div>' +
      '<div class="prayer-meta-sub">' + esc(p.desc || '') + '</div>' +
      '<div class="prayer-meta-actions"><button class="secondary-btn" id="btnPrintPrayer">הדפסה</button></div>' +
      insertionsBoxHtml(id, viewDayInfo) +
      (nusachGap ? '<div class="nusach-gap-note">בנוסח ' + esc(NUSACHES[state.nusach].label) +
        ' אין במהדורה זו את התפילה המתאימה ליום הזה — מוצג נוסח החול.</div>' : '');
    $('btnPrintPrayer').addEventListener('click', () => window.print());
    const renderKey = [id, state.nusach, hebrewKeyOf(prayerDayInfo(id)), state.showNikud ? 1 : 0,
      state.showInstructions ? 1 : 0, Object.keys(state.edits).length, editMode ? 1 : 0].join('|');
    let html = prayerHtmlCache.get(renderKey);
    if (html == null) {
    html = displaySections.map((s) => {
      const edit = state.edits[editKey(p.id, s.id)];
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
    if (prayerHtmlCache.size > 12) prayerHtmlCache.clear();
    prayerHtmlCache.set(renderKey, html);
    }
    $('prayerContent').innerHTML = html;
    healEmptySections(id);
    applyInlineInsertions(id);
    renderTorahReading();
    if (!state.showNikud) stripNikudInDom($('prayerContent'));
    $('prayerContent').querySelectorAll('[data-edit-section]').forEach((b) =>
      b.addEventListener('click', () => openEditor(p.id, b.dataset.editSection)));
    const idx = data().PRAYERS.indexOf(p);
    const prev = data().PRAYERS[idx - 1], next = data().PRAYERS[idx + 1];
    $('btnPrevPrayer').textContent = prev ? '→ ' + prev.title : '';
    $('btnPrevPrayer').disabled = !prev;
    $('btnPrevPrayer').onclick = prev ? () => openPrayer(prev.id) : null;
    $('btnNextPrayer').textContent = next ? next.title + ' ←' : '';
    $('btnNextPrayer').disabled = !next;
    $('btnNextPrayer').onclick = next ? () => openPrayer(next.id) : null;
    window.scrollTo(0, 0);
    if (sectionId) setTimeout(() => gotoSection(sectionId), 60);
    if (state.autoWakeLock) { wakeLockOn = true; $('btnWakeLock')?.classList.add('active'); requestWakeLock(); } else { wakeLockOn = false; $('btnWakeLock')?.classList.remove('active'); }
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
    $('sectionQuickNav').innerHTML = ''; $('sectionSelect').innerHTML = '<option>' + esc(c.title) + '</option>';
    $('prayerTimeBanner').classList.add('hidden');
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
      box.innerHTML = p ? '<div class="drawer-cat">' + esc(p.title) + '</div>' + buildDisplaySections(p).map((s) =>
        '<button class="drawer-item"  data-goto-section="' + esc(s.id) + '">' + esc(s.title) + '</button>').join('')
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
    box.innerHTML = data().CATEGORIES.map((cat) =>
      '<div class="drawer-cat">' + esc(cat.label) + '</div>' +
      gridPrayers().filter((p) => p.category === cat.id).map((p) =>
        '<button class="drawer-item' + (p.id === currentPrayerId ? ' active' : '') +
        '"  data-open-prayer="' + esc(p.id) + '">' + esc(p.title) + '</button>').join('')).join('');
    bindOpenButtons(box);
  }

  function setEditMode(on) {
    editMode = on;
    $('editBanner').classList.toggle('hidden', !on);
    $('btnEditMode').classList.toggle('active', on);
    if (currentPrayerId) openPrayer(currentPrayerId, null, { skipTimeCheck: true });
    else if (on) toast('מצב עריכה פעיל — פתח תפילה ולחץ ״ערוך״ בקטע');
  }
  function openEditor(prayerId, sectionId) {
    const s = prayerById(prayerId).sections.find((x) => x.id === sectionId);
    const edit = state.edits[editKey(prayerId, sectionId)];
    editingSection = { prayerId, sectionId };
    $('editSectionTitle').value = edit && edit.title ? edit.title : s.title;
    $('editSectionInstruction').value = edit && edit.instruction != null ? edit.instruction : (s.instruction || '');
    $('editSectionText').value = edit && typeof edit.text === 'string' ? edit.text
      : s.text.replace(/<\/p>\s*/g, '\n\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    $('editorModal').classList.remove('hidden');
  }
  function closeEditor() { $('editorModal').classList.add('hidden'); editingSection = null; }

  const THEME_DEFAULTS = {
    oled: { text: '#f5f0e6', bg: '#000000', surface: '#0a0a0c', instruction: '#a8a29a' },
    dark: { text: '#eef1f5', bg: '#14171c', surface: '#1c2027', instruction: '#a7b0bc' },
    sepia: { text: '#2c2214', bg: '#f4ecd8', surface: '#efe3c8', instruction: '#6b5b3e' },
    light: { text: '#15181c', bg: '#ffffff', surface: '#f4f4f5', instruction: '#5b6470' },
    navy: { text: '#edf2f7', bg: '#0b132b', surface: '#13203f', instruction: '#a9b8cc' }
  };
  function applySettings() {
    document.documentElement.dataset.theme = state.theme;
    const r = document.documentElement.style;
    const defaults = THEME_DEFAULTS[state.theme] || THEME_DEFAULTS.oled;
    r.setProperty('--accent', state.accent);
    r.setProperty('--text', state.textColor || defaults.text);
    r.setProperty('--bg', state.bgColor || defaults.bg);
    r.setProperty('--surface', state.surfaceColor || defaults.surface);
    r.setProperty('--surface-2', state.surfaceColor || defaults.surface);
    r.setProperty('--text-muted', state.instructionColor || defaults.instruction);
    r.setProperty('--instruction-color', state.instructionColor || defaults.instruction);
    const font = state.customFont && state.customFont.trim()
      ? "'" + state.customFont.trim().replace(/'/g, '') + "', " + state.fontFamily
      : state.fontFamily;
    r.setProperty('--font-prayer', font);
    r.setProperty('--content-max', state.contentWidth);
    r.setProperty('--prayer-size', state.fontSize + 'px');
    r.setProperty('--prayer-line-height', state.lineHeight);
    r.setProperty('--prayer-letter-spacing', state.letterSpacing + 'px');
    r.setProperty('--prayer-paragraph-spacing', state.paragraphSpacing + 'em');
    r.setProperty('--instruction-size', state.instructionSize + 'px');
    r.setProperty('--prayer-align', state.textAlign || 'right');
    r.setProperty('--prayer-weight', state.boldText ? '700' : '400');
    document.body.classList.toggle('app-bold', !!state.boldText);
    const boldBtn = $('btnBoldToggle');
    if (boldBtn) { boldBtn.classList.toggle('active', !!state.boldText);
      boldBtn.setAttribute('aria-pressed', state.boldText ? 'true' : 'false'); }
    document.body.classList.toggle('hide-instructions', !state.showInstructions);
    document.body.classList.toggle('no-highlight-insertions', !state.highlightInsertions);
    const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    const setVal = (id, v) => { const el = $(id); if (el) el.value = v; };
    const setChecked = (id, v) => { const el = $(id); if (el) el.checked = !!v; };
    setText('fontSizeVal', state.fontSize + 'px');
    setText('lineHeightVal', state.lineHeight);
    setText('letterSpacingVal', state.letterSpacing + 'px');
    setText('paragraphSpacingVal', state.paragraphSpacing + 'em');
    setText('instructionSizeVal', state.instructionSize + 'px');
    setVal('fontSizeRange', state.fontSize);
    setVal('lineHeightRange', state.lineHeight);
    setVal('letterSpacingRange', state.letterSpacing);
    setVal('paragraphSpacingRange', state.paragraphSpacing);
    setVal('instructionSizeRange', state.instructionSize);
    setVal('fontFamilySelect', state.fontFamily);
    setVal('readerFontSelect', state.fontFamily);
    setText('readerFontSize', state.fontSize + 'px');
    setVal('customFontInput', state.customFont || '');
    setVal('contentWidthSelect', state.contentWidth);
    setVal('textAlignSelect', state.textAlign || 'right');
    setVal('textColorInput', state.textColor || defaults.text);
    setVal('bgColorInput', state.bgColor || defaults.bg);
    setVal('surfaceColorInput', state.surfaceColor || defaults.surface);
    setVal('accentColorInput', state.accent);
    setVal('instructionColorInput', state.instructionColor || defaults.instruction);
    setVal('zmanimMethodSelect', state.zmanimMethod || 'gra');
    setVal('warningThresholdSelect', String(state.warningThreshold));
    setVal('candleMinutesSelect', String(state.candleMinutes));
    setVal('havdalahSelect', String(state.havdalahDegrees));
    setChecked('chkNikud', state.showNikud);
    setChecked('chkInstructions', state.showInstructions);
    setChecked('chkHighlightInsertions', state.highlightInsertions);
    setChecked('chkAutoWakeLock', state.autoWakeLock);
    setChecked('chkBoldText', state.boldText);
    setChecked('chkTimeWarnings', state.timeWarnings);
    document.querySelectorAll('#themeSelector [data-theme]').forEach((b) =>
      b.classList.toggle('active', b.dataset.theme === state.theme));
    document.querySelectorAll('#accentSelector [data-accent]').forEach((b) =>
      b.classList.toggle('active', b.dataset.accent === state.accent));
    $('settingsLocationInfo').textContent = 'מיקום נוכחי: ' + location().name +
      ' (' + location().lat.toFixed(4) + ', ' + location().lon.toFixed(4) + ') · ' +
      (location().tz || 'Asia/Jerusalem');
    $('dateOverrideInput').value = state.dateOverride || '';
    const meta = $('metaThemeColor');
    if (meta) meta.setAttribute('content', state.bgColor || defaults.bg);
    syncNusachControls();
  }
  function refreshAll() { applySettings(); if (currentPrayerId) openPrayer(currentPrayerId, null, { skipTimeCheck: true }); else renderHome(); }

  function detectGps() {
    if (!navigator.geolocation) { toast('GPS אינו זמין במכשיר זה'); return; }
    toast('מאתר מיקום…');
    navigator.geolocation.getCurrentPosition((pos) => {
      state.location = { name: 'המיקום שלי (GPS)', lat: pos.coords.latitude, lon: pos.coords.longitude,
        elev: pos.coords.altitude || 0, accuracy: pos.coords.accuracy || 0,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem' };
      saveState(); refreshAll(); toast('המיקום עודכן');
    }, () => toast('לא הצלחתי לאתר מיקום — נשאר ' + location().name),
    { timeout: 10000, maximumAge: 300000 });
  }

  function stopAutoScroll() {
    if (autoScrollTimer) { clearInterval(autoScrollTimer); autoScrollTimer = null; }
    $('autoScrollIcon').textContent = '▶';
    $('speedControls').classList.add('hidden');
  }
  function toggleAutoScroll() {
    if (autoScrollTimer) { stopAutoScroll(); return; }
    $('autoScrollIcon').textContent = '⏸';
    $('speedControls').classList.remove('hidden');
    autoScrollTimer = setInterval(() => {
      const v = Number($('scrollSpeed').value);
      window.scrollBy(0, (8 * Math.pow(225, (v - 1) / 59)) / 20);
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 4) stopAutoScroll();
    }, 50);
  }
  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); $('btnWakeLock')?.classList.add('active'); wakeLock.addEventListener('release', () => { wakeLock = null; wakeLockOn = false; $('btnWakeLock')?.classList.remove('active'); }); toast('המסך יישאר דולק'); }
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

  let lastHebrewKey = null;
  const hebrewKeyOf = (i) => i.hebrew.year + '-' + i.hebrew.month + '-' + i.hebrew.day;
  // שעון חי: התאריך העברי, התאריך הלועזי, הבאנר וחלון הזמן — תמיד לפי הזמן האמיתי
  function liveTick() {
    try {
      const i = info();
      const key = hebrewKeyOf(i);
      const label = i.formattedHebrew + ' · ' + SiddurCalendar.gregLabel(currentDate(), location().tz) +
        dayNote() + (state.dateOverride ? ' · יום שנבחר' : '');
      if (!$('homeView').classList.contains('hidden')) {
        $('homeHebrewDate').textContent = i.formattedHebrew + (state.dateOverride ? ' · יום שנבחר' : '');
      }
      const dl = $('drawerDateLabel');
      if (dl) dl.textContent = label;
      if (currentPrayerId) {
        $('headerSubtitle').textContent = NUSACHES[state.nusach].label + ' · ' + label +
          ((viewDay || state.dateOverride) ? ' · יום אחר' : '');
        updateTimeBanner(currentPrayerId);
      }
      if (lastHebrewKey && lastHebrewKey !== key) {
        if (!currentPrayerId) { renderHome(); }
        else { toast('התחלף היום העברי — חזרה למסך הבית לרענון'); }
      }
      lastHebrewKey = key;
    } catch (e) { /* ignore */ }
  }

  let initialized = false;
  async function init() {
    if (initialized) return;
    initialized = true;
    await loadNusach(state.nusach);
    if (!data()) { state.nusach = 'edot'; await loadNusach('edot'); }
    Object.keys(window.SiddurDataSets || {}).forEach((k) => ensureExtras(window.SiddurDataSets[k]));
    applySettings(); renderHome();
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1200));
    idle(() => { preloadAllText().then(() => { if ($('homeSearchInput').value.trim().length >= 2) renderHome(); }); });
    lastHebrewKey = hebrewKeyOf(info());
    setInterval(liveTick, 20000);
    updateVersionLabel();
    const fu = $('btnForceUpdate');
    if (fu) fu.addEventListener('click', () => checkForUpdate(true));
    initAutoUpdate();
    // מיקום אמיתי בהפעלה הראשונה (אם המשתמש לא בחר מיקום)
    if (!state.location && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        state.location = {
          name: 'המיקום שלי (GPS)', lat: pos.coords.latitude, lon: pos.coords.longitude,
          elev: pos.coords.altitude || 0, accuracy: pos.coords.accuracy || 0,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem'
        };
        saveState(); refreshAll();
      }, () => {}, { timeout: 8000, maximumAge: 600000 });
    }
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
    $('homeSearchInput').addEventListener('input', () => {
      clearTimeout(ht);
      ht = setTimeout(() => { if (!allTextPromise) preloadAllText().then(renderHome); else renderHome(); }, 200);
    });
    $('btnFontMinus').addEventListener('click', () => { state.fontSize = Math.max(14, state.fontSize - 2); saveState(); applySettings(); toast('גודל גופן: ' + state.fontSize + 'px'); });
    $('btnFontPlus').addEventListener('click', () => { state.fontSize = Math.min(48, state.fontSize + 2); saveState(); applySettings(); toast('גודל גופן: ' + state.fontSize + 'px'); });
    $('btnToggleNikud').addEventListener('click', () => {
      state.showNikud = !state.showNikud; saveState(); refreshAll();
      toast(state.showNikud ? 'ניקוד מוצג' : 'ניקוד מוסתר');
    });
    $('btnEditMode').addEventListener('click', () => setEditMode(!editMode));
    $('btnExitEdit').addEventListener('click', () => setEditMode(false));
    $('btnSettings').addEventListener('click', () => { applySettings(); updateVersionLabel(); $('settingsModal').classList.remove('hidden'); });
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
      const blob = new Blob([JSON.stringify({ app: 'sidduron', version: 3, state }, null, 2)],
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
          state = sanitizeState(raw); saveState();
          loadNusach(state.nusach).then(() => { searchIndex = null; refreshAll(); });
          toast('הגיבוי שוחזר');
        } catch (err) { toast('קובץ הגיבוי אינו תקין'); }
        e.target.value = '';
      });
    });
    $('btnResetAll').addEventListener('click', () => {
      if (!confirm('לאפס את כל ההגדרות, העריכות והתפילות האישיות?')) return;
      state = sanitizeState(null); saveState(); searchIndex = null; refreshAll(); toast('הכול אופס');
    });
    $('btnCloseEditor').addEventListener('click', closeEditor);
    $('btnCancelEdit').addEventListener('click', closeEditor);
    $('btnSaveSectionEdit').addEventListener('click', () => {
      if (!editingSection) return;
      const pid = editingSection.prayerId;
      state.edits[editKey(pid, editingSection.sectionId)] = {
        title: $('editSectionTitle').value.trim(),
        instruction: $('editSectionInstruction').value.trim(),
        text: $('editSectionText').value };
      saveState(); closeEditor(); openPrayer(pid, null, { skipTimeCheck: true }); toast('הקטע נשמר במכשיר');
    });
    $('btnRestoreSectionOriginal').addEventListener('click', () => {
      if (!editingSection) return;
      const pid = editingSection.prayerId;
      delete state.edits[editKey(pid, editingSection.sectionId)];
      saveState(); closeEditor(); openPrayer(pid, null, { skipTimeCheck: true }); toast('שוחזר הנוסח המקורי');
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
    const syncSpeed = () => {
      state.scrollSpeed = Math.max(1, Math.min(60, Number(state.scrollSpeed) || 12));
      $('scrollSpeed').value = state.scrollSpeed;
      $('scrollSpeedVal').textContent = state.scrollSpeed;
    };
    syncSpeed();
    $('scrollSpeed').addEventListener('input', (e) => {
      state.scrollSpeed = Number(e.target.value);
      $('scrollSpeedVal').textContent = state.scrollSpeed;
      saveState();
    });
    $('btnSpeedPlus').addEventListener('click', () => {
      state.scrollSpeed = Math.min(60, (Number(state.scrollSpeed) || 12) + 3);
      syncSpeed(); saveState(); toast('מהירות גלילה: ' + state.scrollSpeed);
    });
    $('btnSpeedMinus').addEventListener('click', () => {
      state.scrollSpeed = Math.max(1, (Number(state.scrollSpeed) || 12) - 3);
      syncSpeed(); saveState(); toast('מהירות גלילה: ' + state.scrollSpeed);
    });
    $('btnWakeLock').addEventListener('click', () => {
      wakeLockOn = !wakeLockOn;
      $('btnWakeLock').classList.toggle('active', wakeLockOn);
      $('btnWakeLock').blur();
      if (!wakeLockOn) {
        const wl = wakeLock; wakeLock = null;
        if (wl) wl.release();
        toast('שמירת מסך בוטלה');
      } else requestWakeLock();
    });
    $('btnScrollTop').addEventListener('click', () => { gotoLockUntil = 0; gotoTargetId = null; window.scrollTo({ top: 0, behavior: window.scrollY > 3000 ? 'instant' : 'smooth' }); });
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
    ['wheel', 'touchmove'].forEach((ev) => window.addEventListener(ev, () => {
      if (Date.now() < gotoLockUntil - 900) { gotoLockUntil = 0; gotoTargetId = null; }
    }, { passive: true }));
    let lastScrollY = 0;
  window.addEventListener('scroll', () => {
    const inPrayer = !$('prayerView').classList.contains('hidden');
    const y = window.scrollY;
    const show = !inPrayer || y <= 240 || y < lastScrollY;
    const hide = y > 240 && y > lastScrollY && Date.now() > gotoLockUntil;
    if (show || hide) {
      document.querySelector('.reader-bar')?.classList.toggle('bar-hidden', hide);
      document.querySelector('.app-header')?.classList.toggle('bar-hidden', hide);
      $('floatingToolbar')?.classList.toggle('bar-hidden', hide && !autoScrollTimer);
      document.body.classList.toggle('bars-visible', show);
    }
    lastScrollY = y;
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const max = document.body.scrollHeight - window.innerHeight;
        $('readingProgress').style.width = (max > 0 ? (window.scrollY / max) * 100 : 0) + '%';
        if (!currentPrayerId) return;
        if (Date.now() < gotoLockUntil) return;
        let active = null;
        const line = readerOffset() + 4;
        document.querySelectorAll('.prayer-section').forEach((sec) => {
          if (sec.getBoundingClientRect().top <= line) active = sec.id.replace('sec-', '');
        });
        if (active && $('sectionSelect').value !== active) {
          const opt = [...$('sectionSelect').options].some((o) => o.value === active);
          if (opt) { $('sectionSelect').value = active; centerChip(active); }
        }
      });
    }, { passive: true });
    // בורר נוסח
    document.querySelectorAll('#nusachSelector [data-nusach]').forEach((b) =>
      b.addEventListener('click', () => setNusach(b.dataset.nusach, false)));
    $('nusachSelect').addEventListener('change', (e) => setNusach(e.target.value, true));
    // סרגל קריאה
    $('sectionSelect').addEventListener('change', (e) => gotoSection(e.target.value));
    // גרירת שורת חלקי התפילה בעכבר + גלגלת אופקית
    (() => {
      const nav = $('sectionQuickNav');
      let down = false, startX = 0, startScroll = 0, moved = false;
      nav.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') return;
        down = true; moved = false; startX = e.clientX; startScroll = nav.scrollLeft;
      });
      nav.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - startX;
        if (Math.abs(dx) > 4) moved = true;
        if (moved) nav.scrollLeft = startScroll - dx;
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) =>
        nav.addEventListener(ev, () => { down = false; }));
      nav.addEventListener('click', (e) => {
        if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
      }, true);
      nav.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && nav.scrollWidth > nav.clientWidth) {
          e.preventDefault();
          nav.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    })();
    const stepSection = (dir) => {
      const p = currentPrayerId ? prayerById(currentPrayerId) : null;
      if (!p) return;
      const list = currentSections && currentSections.length ? currentSections : p.sections;
      const sel = $('sectionSelect');
      const idx = Math.max(0, Math.min(list.length - 1, sel.selectedIndex + dir));
      sel.selectedIndex = idx;
      if (list[idx]) gotoSection(list[idx].id);
    };
    $('btnPrevSection').addEventListener('click', () => stepSection(-1));
    $('btnNextSection').addEventListener('click', () => stepSection(1));
    $('btnFavoritePrayer').addEventListener('click', () => {
      if (!currentPrayerId) return;
      const key = state.nusach + ':' + currentPrayerId;
      if (state.favorites.includes(key)) {
        state.favorites = state.favorites.filter((f) => f !== key);
        toast('הוסר מהמועדפים');
      } else { state.favorites.push(key); toast('נשמר במועדפים ★'); }
      saveState();
      $('btnFavoritePrayer').textContent = state.favorites.includes(key) ? '★' : '☆';
      $('btnFavoritePrayer').classList.toggle('active', state.favorites.includes(key));
    });
    // חלון זמן תפילה
    const closeTimeWarning = () => {
      $('timeWarningModal').classList.add('hidden');
      clearInterval(timeWarningTimer);
      pendingPrayerOpen = null;
    };
    $('btnContinuePrayer').addEventListener('click', () => {
      if (!pendingPrayerOpen) { closeTimeWarning(); return; }
      const pending = pendingPrayerOpen;
      $('timeWarningModal').classList.add('hidden');
      clearInterval(timeWarningTimer);
      pendingPrayerOpen = null;
      openPrayer(pending.id, pending.sectionId, { skipTimeCheck: true });
    });
    $('btnPrevDayPrayer').addEventListener('click', () => {
      $('timeWarningModal').classList.add('hidden');
      if (pendingPrayerOpen) {
        const pending = pendingPrayerOpen;
        const prev = new Date(jewishDate());
        prev.setDate(prev.getDate() - 1);
        viewDay = prev;
        pendingPrayerOpen = null;
        clearInterval(timeWarningTimer);
        openPrayer(pending.id, pending.sectionId, { skipTimeCheck: true, keepDay: true });
        toast('מציג את היום הקודם — הכניסה הבאה תשאל שוב');
      }
    });
    $('btnCloseTimeWarning').addEventListener('click', closeTimeWarning);
    $('timeWarningModal').addEventListener('click', (e) => { if (e.target.id === 'timeWarningModal') closeTimeWarning(); });
    // מראה וצבעים
    const colorBind = (id, key) => $(id).addEventListener('input', (e) => {
      state[key] = e.target.value; saveState(); applySettings();
    });
    colorBind('textColorInput', 'textColor');
    colorBind('bgColorInput', 'bgColor');
    colorBind('surfaceColorInput', 'surfaceColor');
    colorBind('instructionColorInput', 'instructionColor');
    $('accentColorInput').addEventListener('input', (e) => {
      state.accent = e.target.value; saveState(); applySettings();
    });
    $('btnResetColors').addEventListener('click', () => {
      state.textColor = state.bgColor = state.surfaceColor = state.instructionColor = null;
      state.accent = '#e5be5f'; saveState(); applySettings(); toast('הצבעים אופסו');
    });
    $('btnResetAppearance').addEventListener('click', () => {
      Object.assign(state, {
        theme: 'oled', accent: '#e5be5f', textColor: null, bgColor: null,
        surfaceColor: null, instructionColor: null,
        fontFamily: DEFAULT_STATE.fontFamily, customFont: '', contentWidth: '820px',
        textAlign: 'right', fontSize: 24, lineHeight: 1.85, letterSpacing: 0,
        paragraphSpacing: 0.55, instructionSize: 15, boldText: true
      });
      saveState(); refreshAll(); toast('המראה אופס');
    });
    $('textAlignSelect').addEventListener('change', (e) => {
      state.textAlign = e.target.value; saveState(); applySettings();
    });
    $('customFontInput').addEventListener('input', (e) => {
      state.customFont = e.target.value; saveState(); applySettings();
    });
    $('paragraphSpacingRange').addEventListener('input', (e) => {
      state.paragraphSpacing = Number(e.target.value); saveState(); applySettings();
    });
    $('instructionSizeRange').addEventListener('input', (e) => {
      state.instructionSize = Number(e.target.value); saveState(); applySettings();
    });
    $('chkBoldText').addEventListener('change', (e) => {
      state.boldText = e.target.checked; saveState(); applySettings();
    });
    $('chkTimeWarnings').addEventListener('change', (e) => {
      state.timeWarnings = e.target.checked; saveState();
      toast(state.timeWarnings ? 'התראות זמן פעילות' : 'התראות זמן כבויות');
    });
    $('zmanimMethodSelect').addEventListener('change', (e) => {
      state.zmanimMethod = e.target.value; saveState(); refreshAll();
    });
    $('warningThresholdSelect').addEventListener('change', (e) => {
      state.warningThreshold = Number(e.target.value); saveState();
    });
    $('candleMinutesSelect').addEventListener('change', (e) => {
      state.candleMinutes = Number(e.target.value); saveState(); refreshAll();
    });
    $('havdalahSelect').addEventListener('change', (e) => {
      state.havdalahDegrees = Number(e.target.value); saveState(); refreshAll();
    });
    $('btnManualLocation').addEventListener('click', () => {
      const lat = parseFloat($('manualLatInput').value);
      const lon = parseFloat($('manualLonInput').value);
      const tz = $('manualTzInput').value.trim() || 'Asia/Jerusalem';
      if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        toast('קואורדינטות לא תקינות'); return;
      }
      try { new Intl.DateTimeFormat('he-IL', { timeZone: tz }); }
      catch (e) { toast('אזור זמן לא תקין'); return; }
      state.location = { name: 'מיקום ידני', lat, lon, elev: 0, tz };
      saveState(); refreshAll(); toast('המיקום הידני נשמר');
    });
    $('btnCopyright')?.addEventListener('click', () => $('copyrightModal').classList.remove('hidden'));
    $('btnCopyrightClose')?.addEventListener('click', () => $('copyrightModal').classList.add('hidden'));
    $('copyrightModal')?.addEventListener('click', (e) => { if (e.target.id === 'copyrightModal') e.target.classList.add('hidden'); });
    document.addEventListener('click', (e) => {
      if (e.target.classList && e.target.classList.contains('modal')) e.target.classList.add('hidden');
    });
    window.addEventListener('popstate', () => {
      window.__siddurBackPushed = false;
      if (!$('prayerView').classList.contains('hidden')) {
        $('prayerView').classList.add('hidden');
        $('homeView').classList.remove('hidden');
        $('floatingToolbar').classList.add('hidden');
        history.pushState({ siddur: 'home' }, '');
      }
    });
    if ('serviceWorker' in navigator) {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return; refreshing = true; window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.update();
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); });
        window.addEventListener('online', () => reg.update());
        setInterval(() => reg.update(), 5 * 60 * 1000);
      }).catch(() => {});
    }
  }
  // ---------- התקנת אפליקציה (PWA) ----------
  let deferredInstallPrompt = null, appJustInstalled = false;
  function isAppInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
  }
  function isDesktopComputer() {
    return window.innerWidth >= 1025 && navigator.maxTouchPoints === 0;
  }
  function updateInstallButton() {
    const btn = $('btnInstallApp');
    if (!btn) return;
    const canShow = !isAppInstalled() && !appJustInstalled;
    btn.classList.toggle('hidden', !canShow);
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButton();
  });
  window.addEventListener('appinstalled', () => {
    appJustInstalled = true;
    deferredInstallPrompt = null;
    updateInstallButton();
    toast('sidduron הותקן כאפליקציה');
  });
  window.addEventListener('resize', updateInstallButton);
  const wireInstallButton = () => {
    updateInstallButton();
    $('btnInstallApp')?.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') deferredInstallPrompt = null;
        updateInstallButton();
      } else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
        toast('להתקנה באייפון: כפתור השיתוף ← "הוסף למסך הבית"');
      } else {
        toast('להתקנה: תפריט הדפדפן (⋮) ← "התקן אפליקציה" / "הוסף למסך הבית"');
      }
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireInstallButton);
  else wireInstallButton();
  document.addEventListener('DOMContentLoaded', init);
})();
