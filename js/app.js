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
    edot: { label: 'עדות המזרח', file: './js/prayers-data.js',
      note: 'עדות המזרח: כיסוי מלא מהמקורות הפתוחים, כולל מחזורי ראש השנה ויום הכיפורים. חסרים ידועים: נוסח מלא של תיקון ליל שבועות, הושענות ובקשות.' },
    ashkenaz: { label: 'אשכנז', file: './js/data-ashkenaz.js',
      note: 'אשכנז: סידור, מחזורי ראש השנה ויום כיפור, סליחות ליטא ופולין, הגדה וקינות מהמקורות הפתוחים.' },
    sefard: { label: 'ספרד (אשכנז)', file: './js/data-sefard.js',
      note: 'ספרד (אשכנז): סידור ומחזורי ראש השנה ויום כיפור מהמקורות הפתוחים, כולל יוצרות, הושענות וסליחות.' },
    teman: { label: 'תימן בלדי', file: './js/data-teman.js',
      note: 'תימן בלדי: כל החומר הזמין במקורות הפתוחים (ויקיטקסט ותכלאל עץ חיים). חסרים במקור הפתוח: מוסף ומנחה של שבת, מוצאי שבת, ראש חודש, רגלים, פסח, שבועות, סליחות ויום הכיפורים — לא הומצא נוסח במקומם.' }
  };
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
  let currentPrayerId = null, editMode = false, editingSection = null;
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
  const location = () => state.location || SiddurCalendar.DEFAULT_LOCATION;
  // היום היהודי מתחיל מהלילה: מהשקיעה התאריך העברי מתחלף
  function jewishDate() {
    const now = currentDate();
    if (state.dateOverride) return now;
    try {
      const z = SiddurCalendar.zmanimMap(now, location());
      if (z.sunset && now.getTime() >= z.sunset.instant.getTime()) {
        return new Date(now.getTime() + 86400000);
      }
    } catch (e) { /* ignore */ }
    return now;
  }
  const info = () => SiddurCalendar.getHalachicInfo(jewishDate(), location().tz || 'Asia/Jerusalem');
  const data = () => (window.SiddurDataSets && window.SiddurDataSets[state.nusach]) ||
    (window.SiddurDataSets && window.SiddurDataSets.edot);
  const tokens = () => data().getDynamicTokens(info(), state.names);
  const prayerById = (id) => data() ? data().PRAYERS.find((p) => p.id === id) : null;
  const editKey = (prayerId, sectionId) => state.nusach + ':' + prayerId + ':' + sectionId;
  const loadingNusachim = {};
  function loadNusach(id) {
    if (window.SiddurDataSets && window.SiddurDataSets[id]) return Promise.resolve(true);
    if (loadingNusachim[id]) return loadingNusachim[id];
    loadingNusachim[id] = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = NUSACHES[id].file;
      script.onload = () => resolve(!!(window.SiddurDataSets && window.SiddurDataSets[id]));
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
    if (prayerId === 'shacharit') {
      if (i.isRoshChodesh) rows.push(['מוסף', 'היום ראש חודש — אומרים מוסף של ראש חודש (בתפילת ראש חודש)']);
      if (i.isCholHaMoedPesach || i.isCholHaMoedSukkot) rows.push(['מוסף', 'היום חול המועד — אומרים מוסף של חול המועד (בתפילת שלוש רגלים)']);
      if (i.isHallelFull) rows.push(['הלל', 'היום אומרים הלל שלם']);
      else if (i.isHallelHalf) rows.push(['הלל', 'היום אומרים חצי הלל']);
      if (i.dow === 1 || i.dow === 4 || i.isRoshChodesh || i.isTaanit || i.isChanukah || i.isPurim)
        rows.push(['קריאת התורה', 'היום יש קריאת תורה בשחרית']);
      if (i.isTaanit) rows.push(['אבינו מלכנו', 'היום צום — אומרים אבינו מלכנו אחרי העמידה']);
    }
    if (prayerId === 'arvit') {
      if (i.omerDay > 0) rows.push(['ספירת העומר', i.omerText]);
      if (i.isBirkatHalevana) rows.push(['ברכת הלבנה', 'הערב זמן ברכת הלבנה (אם הלבנה נראית)']);
      if (i.isShabbat) rows.push(['הבדלה', 'מוצאי שבת — הבדלה בתפילת אתה חוננתנו ובבית']);
    }
    if (prayerId === 'mincha' && i.isTaanit)
      rows.push(['קריאת התורה', 'היום צום — קריאת התורה במנחה (ויחל)']);
    if (prayerId === 'birkat-hamazon') {
      if (i.isShabbat) rows.push(['רצה', 'שבת — אומרים רצה והחליצנו בברכת המזון']);
      if (i.isSukkot && !i.isShminiAtzeret) rows.push(['סוכות', 'יושבים בסוכה — לישב בסוכה']);
    }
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
    const i = info(), t = tokens();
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
      if (/הרחמן הוא/.test(plain) && (plain.match(/הרחמן הוא/g) || []).length > 1) {
        p.innerHTML = p.innerHTML.replace(/(הָ?רַחֲמָן הוּא|הרחמן הוא)/g, '<br>$1').replace(/^<br>/, '');
      }
      if (/רצה והחליצנו/.test(plain) && !i.isShabbat) { p.style.display = 'none'; return; }
      if (/^בפסח:/.test(plain.trim()) && !i.isPesach) { p.style.display = 'none'; return; }
      if (/^בשבועות:/.test(plain.trim()) && !i.isShavuot) { p.style.display = 'none'; return; }
      if (/^בראש השנה:/.test(plain.trim()) && !i.isRoshHashanah) { p.style.display = 'none'; return; }
      if (/^בסוכות:/.test(plain.trim()) && !i.isSukkot) { p.style.display = 'none'; return; }
      if (/^בשמיני עצרת:/.test(plain.trim()) && !i.isSheminiAtzeret) { p.style.display = 'none'; return; }
      if (/לשבת שבתות/.test(plain) && !i.isShabbat) { p.style.display = 'none'; return; }
      if (/מִגְדּוֹל|מגדול/.test(p.textContent) && (i.isShabbat || i.isRoshChodesh || i.isHoliday || i.isCholHaMoedPesach || i.isCholHaMoedSukkot)) {
        p.innerHTML = p.innerHTML.replace(/(מִגְדּוֹל|מגדול)/g, '<span class="season-current">$1</span>');
      }
      // תוספות שלא נצרכות היום — מוסתרות לגמרי מהטקסט הסטטי
      // פסקאות מותנות שלמות — רק כשחלות היום
      const motzei = i.dow === 0 && new Date().getDay() === 6;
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
      if (/הרחמן הוא/.test(plain) && (plain.match(/הרחמן הוא/g) || []).length > 1) {
        p.innerHTML = p.innerHTML.replace(/(הָ?רַחֲמָן הוּא|הרחמן הוא)/g, '<br>$1').replace(/^<br>/, '');
      }
      if (/רצה והחליצנו/.test(plain) && !i.isShabbat) { p.style.display = 'none'; return; }
      if (/^בפסח:/.test(plain.trim()) && !i.isPesach) { p.style.display = 'none'; return; }
      if (/^בשבועות:/.test(plain.trim()) && !i.isShavuot) { p.style.display = 'none'; return; }
      if (/^בראש השנה:/.test(plain.trim()) && !i.isRoshHashanah) { p.style.display = 'none'; return; }
      if (/^בסוכות:/.test(plain.trim()) && !i.isSukkot) { p.style.display = 'none'; return; }
      if (/^בשמיני עצרת:/.test(plain.trim()) && !i.isSheminiAtzeret) { p.style.display = 'none'; return; }
      if (/לשבת שבתות/.test(plain) && !i.isShabbat) { p.style.display = 'none'; return; }
      if (/מִגְדּוֹל|מגדול/.test(p.textContent) && (i.isShabbat || i.isRoshChodesh || i.isHoliday || i.isCholHaMoedPesach || i.isCholHaMoedSukkot)) {
        p.innerHTML = p.innerHTML.replace(/(מִגְדּוֹל|מגדול)/g, '<span class="season-current">$1</span>');
      }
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
    // מוסף / הלל / קריאת התורה / ספירת העומר — הדגשה צבעונית רק כשצריך היום
    const callout = (kind, label, text, targetId, btnLabel) => {
      const div = document.createElement('div');
      div.className = 'inline-insertion kind-' + kind;
      div.innerHTML = '<span class="inline-insertion-label">' + esc(label) + ':</span> ' + esc(text) +
        (targetId && prayerById(targetId)
          ? ' <button class="inline-insertion-btn" data-open-prayer="' + esc(targetId) +
            '" data-tooltip="פתח עכשיו">' + esc(btnLabel || 'פתח') + '</button>' : '');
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
        callout(i.isRoshChodesh ? 'roshchodesh' : i.isTaanit ? 'fast' : i.isChanukah ? 'chanukah' : i.isPurim ? 'purim' : 'torah', 'קריאת התורה היום', 'פרשת ' + (SiddurCalendar.getParasha(currentDate(), location().tz).name || '') + ' — עליות: כהן, לוי, ישראל' + (i.isShabbat ? ', רביעי, חמישי, שישי, שביעי, מפטיר' : '') + '. קריאת התורה בשחרית.', null);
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
      add('birkot-hashachar'); add('shacharit'); add('mincha'); add('arvit');
    }
    add('shema-hamita');
    if (!prayerById('selichot') && prayerById('ashmorot')) add('ashmorot');
    return ids;
  }

  const cardHtml = (p) => '<button class="prayer-card" data-open-prayer="' + esc(p.id) +
    '" data-tooltip="פתח את ' + esc(p.title) + '">' +
    '<span class="prayer-card-top"><span class="prayer-card-title">' + esc(p.title) + '</span>' +
    '<span class="prayer-card-tag">' + esc(p.tag || '') + '</span></span>' +
    '<span class="prayer-card-desc">' + esc(p.desc || '') + '</span>' +
    '<span class="prayer-card-meta">' + p.sections.length + ' קטעים' +
    (state.favorites.includes(state.nusach + ':' + p.id) ? ' · ★ מועדף' : '') + '</span></button>';

  function bindOpenButtons(root) {
    root.querySelectorAll('[data-open-prayer]').forEach((b) =>
      b.addEventListener('click', () => openPrayer(b.dataset.openPrayer, b.dataset.openSection || null)));
  }

  // ---- חלון זמן תפילה והתראה ----
  const dismissedTimeWarnings = new Set();
  let pendingPrayerOpen = null;
  let timeBannerTimer = null;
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
    if (st.state === 'early')
      return 'עוד לא הגיע זמן ' + w.label + '. נשארו בדיוק ' + durationText(st.diff) +
        ' עד תחילת הזמן ב־' + fmtClock(w.start) + '. ' + range + (w.note ? ' ' + w.note : '');
    if (st.state === 'late')
      return 'עבר זמן ' + w.label + '. הזמן הסתיים ב־' + fmtClock(w.end) +
        ', לפני בדיוק ' + durationText(st.diff) + '. ' + range + (w.note ? ' ' + w.note : '');
    return 'זמן ' + w.label + ' פתוח עכשיו. נשארו בדיוק ' + durationText(st.diff) +
      ' עד סוף הזמן ב־' + fmtClock(w.end) + '. ' + range + (w.note ? ' ' + w.note : '');
  }
  function updateTimeBanner(prayerId) {
    const banner = $('prayerTimeBanner');
    if (!banner) return;
    const st = prayerTimeStatus(prayerId);
    if (!st) { banner.classList.add('hidden'); banner.textContent = ''; return; }
    banner.className = 'prayer-time-banner ' + st.state;
    banner.textContent = '⏰ ' + timeStatusText(st);
  }
  function maybeWarnPrayerTime(id, sectionId) {
    if (!state.timeWarnings || state.dateOverride) return false;
    const st = prayerTimeStatus(id);
    if (!st) return false;
    const thresholdMs = Number(state.warningThreshold || 0) * 60000;
    const shouldWarn = st.state === 'late' || st.state === 'early';
    if (!shouldWarn) return false;
    const key = state.nusach + ':' + id + ':' + st.state + ':' +
      SiddurCalendar.civilDateInTZ(currentDate(), location().tz).toISOString().slice(0, 10);
    if (dismissedTimeWarnings.has(key)) return false;
    pendingPrayerOpen = { id, sectionId, key };
    $('timeWarningTitle').textContent =
      st.state === 'late' ? '⚠️ עבר זמן התפילה'
      : st.state === 'early' ? '⏰ עוד לא הגיע הזמן'
      : st.state === 'out' ? '⏰ לא בזמן המקובל'
      : '⏰ נשאר מעט זמן';
    $('timeWarningBody').innerHTML =
      '<p><strong>' + esc(prayerById(id) ? prayerById(id).title : id) + '</strong></p>' +
      '<p>' + esc(timeStatusText(st)) + '</p>' +
      '<p class="muted-note">הזמנים מחושבים לפי המיקום והשיטה שבהגדרות; מנהגים משתנים, ולהלכה למעשה יש לשאול רב.</p>';
    $('timeWarningModal').classList.remove('hidden');
    setTimeout(() => $('btnContinuePrayer').focus(), 30);
    return true;
  }

  function renderHome() {
    const i = info();
    $('homeHebrewDate').textContent = i.formattedHebrew + ' · ' + i.formattedGreg + (state.dateOverride ? ' (סימולטור)' : '');
    $('homeGregDate').textContent = '';
    $('drawerDateLabel').textContent = i.formattedHebrew + ' · ' + i.formattedGreg;
    $('locationLabel').textContent = '📍 ' + location().name;
    $('activeInsertionsBar').innerHTML = i.badges.map((b) => b.prayerId
      ? '<button class="insertion-chip' + (b.highlight ? ' highlight' : '') + '" data-open-prayer="' +
        esc(b.prayerId) + '">' + esc(b.label) + '</button>'
      : '<span class="insertion-chip' + (b.highlight ? ' highlight' : '') + '">' + esc(b.label) + '</span>').join('');
    bindOpenButtons($('activeInsertionsBar'));
    const allZ = SiddurCalendar.calculateZmanim(currentDate(), location());
    $('zmanimStrip').innerHTML = allZ.filter((z) => z.main)
      .map((z) => '<span class="zman"><small>' + esc(z.name) +
        '</small><strong>' + esc(z.time) + '</strong></span>').join('');
    $('allZmanim').innerHTML = allZ.map((z) =>
      '<span class="zman"><small>' + esc(z.name) + '</small><strong>' + esc(z.time) + '</strong></span>').join('');
    const parasha = SiddurCalendar.getParasha(currentDate(), location().tz);
    const daf = SiddurCalendar.getDafYomi(currentDate(), location().tz);
    const moladim = SiddurCalendar.getMoladim(currentDate(), location().tz);
    const shabbatTimes = SiddurCalendar.getShabbatTimes(currentDate(), location(),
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
    // זמני שבת לפי משכן שילה והידברות — כל מקור בנפרד, עם קישור רשמי
    const shabbatCities = [
      ['ירושלים', 31.7767, 35.2345], ['תל אביב', 32.0853, 34.7818],
      ['חיפה', 32.7940, 34.9896], ['באר שבע', 31.2518, 34.7913]
    ];
    // חישוב שמש מדויק (NOAA) לזמני שבת — מכויל מול הידברות ועלון משכן שילה
    const preciseSun = (dateStr, lat, lon, zenith) => {
      const d = new Date(dateStr + 'T12:00:00Z');
      const jd = d.getTime() / 86400000 + 2440587.5;
      const T = (jd - 2451545.0) / 36525;
      const rad = Math.PI / 180;
      const L0 = ((280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360 + 360) % 360;
      const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
      const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
      const Mr = M * rad;
      const C = (1.914602 - T * (0.004817 + 0.000014 * T)) * Math.sin(Mr) +
        (0.019993 - 0.000101 * T) * Math.sin(2 * Mr) + 0.000289 * Math.sin(3 * Mr);
      const lam = L0 + C - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * T) * rad);
      const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
      const eps = eps0 + 0.00256 * Math.cos((125.04 - 1934.136 * T) * rad);
      const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lam * rad)) / rad;
      const varY = Math.tan(eps / 2 * rad) ** 2;
      const eqtime = 4 / rad * (varY * Math.sin(2 * L0 * rad) - 2 * e * Math.sin(Mr) +
        4 * e * varY * Math.sin(Mr) * Math.cos(2 * L0 * rad) -
        0.5 * varY * varY * Math.sin(4 * L0 * rad) - 1.25 * e * e * Math.sin(2 * Mr));
      const cosH = (Math.cos(zenith * rad) - Math.sin(lat * rad) * Math.sin(decl * rad)) /
        (Math.cos(lat * rad) * Math.cos(decl * rad));
      const H = Math.acos(Math.max(-1, Math.min(1, cosH))) / rad;
      return 720 - 4 * lon - eqtime + 4 * H + 120; // דקות שעון ישראל (חורף); בקיץ +60 נוסף בחישוב התאריך
    };
    const fmtMin = (m, summer, ceil) => {
      const total = (ceil ? Math.ceil : Math.round)(m + (summer ? 60 : 0));
      return String(Math.floor(total / 60) % 24).padStart(2, '0') + ':' +
        String(total % 60).padStart(2, '0');
    };
    const isSummer = (dateStr) => {
      const h = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hour12: false })
        .format(new Date(dateStr + 'T12:00:00Z'));
      return parseInt(h, 10) >= 15;
    };
    const shabbatCard = (title, candleFor, havDeg, rtDeg, links, note) => {
      const base = SiddurCalendar.getShabbatTimes(currentDate(),
        { name: 'ירושלים', lat: 31.7767, lon: 35.2345, elev: 0, tz: 'Asia/Jerusalem' }, {});
      const rows = shabbatCities.map(([name, lat, lon]) => {
        const entry = preciseSun(base.fridayDate, lat, lon, 90.833) - candleFor(name);
        const exit = preciseSun(base.shabbatDate, lat, lon, 90 + havDeg);
        const rt = preciseSun(base.shabbatDate, lat, lon, 90 + rtDeg);
        return '<tr><th>' + esc(name) + '</th><td>' + fmtMin(entry, isSummer(base.fridayDate)) +
          '</td><td>' + fmtMin(exit, isSummer(base.shabbatDate), true) +
          '</td><td>' + fmtMin(rt, isSummer(base.shabbatDate)) + '</td></tr>';
      }).join('');
      const jer40 = fmtMin(preciseSun(base.fridayDate, 31.7767, 35.2345, 90.833) - 40,
        isSummer(base.fridayDate));
      return '<article class="shabbat-card"><h3>' + esc(title) + '</h3>' +
        '<table class="shabbat-table"><thead><tr><th>עיר</th><th>כניסה</th><th>יציאה</th><th>רבנו תם</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
        '<p class="shabbat-note">ירושלים לנוהגים 40 דקות: ' + esc(jer40) + '. ' + esc(note) + '</p>' +
        '<div class="shabbat-links">' + links.map(([label, url]) =>
          '<a class="shabbat-link" href="' + url + '" target="_blank" rel="noopener noreferrer" ' +
          'data-tooltip="פתח את האתר הרשמי לבדיקת הזמנים">' +
          esc(label) + ' ↗</a>').join('') + '</div></article>';
    };
    $('shabbatSources').innerHTML =
      shabbatCard('לפי משכן שילה', (name) => ({'ירושלים':16,'תל אביב':19,'חיפה':16,'באר שבע':18}[name] || 18), 7.0, 13.2, [
        ['אתר משכן שילה הרשמי', 'https://sites.google.com/view/mishkan-shilo/%D7%A2%D7%9E%D7%95%D7%AA%D7%AA-%D7%9E%D7%A9%D7%9B%D7%9F-%D7%A9%D7%99%D7%9C%D7%94'],
        ['עלוני משכן שילה — המאורות', 'https://kav.meorot.net/category/%d7%a2%d7%9c%d7%95%d7%a0%d7%99-%d7%a9%d7%91%d7%aa/%d7%9e%d7%a9%d7%9b%d7%9f-%d7%a9%d7%99%d7%9c%d7%94/']
      ], 'כניסה 18 דקות לפני שקיעה, מכויל לעלון; ייתכן הפרש של דקה־שתיים מהעלון.') +
      shabbatCard('לפי הידברות', (name) => ({'ירושלים':35,'תל אביב':21,'חיפה':27,'באר שבע':18}[name] || 18), 8.5, 16.1, [
        ['הידברות — כניסת שבת הרשמי', 'https://www.hidabroot.org/shabbat']
      ], 'ירושלים 40 דקות, חיפה 30 דקות, שאר הערים 18 דקות.');
    syncNusachControls();
    $('heroQuickPrayers').innerHTML =
      [['shacharit','שחרית'],['mincha','מנחה'],['arvit','ערבית'],['birkat-hamazon','ברכת המזון'],
       ['brachot-hanehenin','ברכת מעין שלוש'],['brachot-hanehenin','בורא נפשות'],['brachot-mitzvot','תפילת הדרך'],['birkot-hashachar','אשר יצר'],['brachot-hanehenin','ברכות הנהנין'],['shema-hamita','קריאת שמע על המיטה'],['brachot-mitzvot','ברכת הגומל'],['brachot-hanehenin','שהחיינו']]
        .filter(([id]) => prayerById(id))
        .map(([id,label]) => '<button class="hero-quick-btn" data-open-prayer="' + esc(id) +
          '" data-tooltip="פתח את ' + esc(label) + '">' +
          esc(label) + '</button>').join('');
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
      .map((f) => f.slice(state.nusach.length + 1));
    const last = state.lastPrayer && state.lastPrayer.nusach === state.nusach
      ? prayerById(state.lastPrayer.id) : null;
    todayBox.innerHTML =
      (last ? '<h2 class="section-heading">המשך קריאה</h2><div class="prayer-grid">' + cardHtml(last) + '</div>' : '') +
      (favIds.length ? '<h2 class="section-heading">מועדפים ★</h2><div class="prayer-grid">' +
        favIds.map(prayerById).filter(Boolean).map(cardHtml).join('') + '</div>' : '') +
      '<h2 class="section-heading main-heading">התפילות להיום</h2><div class="prayer-grid main-grid">' +
      todayPrayerIds(i).map(prayerById).filter(Boolean).map(cardHtml).join('') + '</div>' +
      '<h2 class="section-heading main-heading">התפילות העיקריות</h2><div class="prayer-grid main-grid">' +
      ['birkot-hashachar', 'shacharit', 'mincha', 'arvit', 'shema-hamita', 'birkat-hamazon', 'tehillim']
        .map(prayerById).filter(Boolean).map(cardHtml).join('') + '</div>';
    grid.innerHTML = data().CATEGORIES.map((cat) => {
      const items = data().PRAYERS.filter((p) => p.category === cat.id);
      return items.length ? '<h2 class="section-heading">' + esc(cat.label) + '</h2>' +
        '<div class="prayer-grid">' + items.map(cardHtml).join('') + '</div>' : '';
    }).join('');
    bindOpenButtons(todayBox); bindOpenButtons(grid); renderCustomGrid();
  }

  function buildSearchIndex() {
    if (searchIndex) return searchIndex;
    searchIndex = [];
    data().PRAYERS.forEach((p) => {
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
    const sel = $('sectionSelect'); if (sel) sel.value = id;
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
  function openPrayer(id, sectionId, opts) {
    if (!window.__siddurBackPushed) { history.pushState({ siddur: 'prayer' }, ''); window.__siddurBackPushed = true; }
    const p = prayerById(id);
    if (!p) { toast('התפילה אינה קיימת בנוסח ' + NUSACHES[state.nusach].label + ' במקור הפתוח'); return; }
    if (!(opts && opts.skipTimeCheck) && maybeWarnPrayerTime(id, sectionId)) return;
    currentPrayerId = id; closeDrawer();
    $('homeView').classList.add('hidden');
    $('prayerView').classList.remove('hidden');
    $('floatingToolbar').classList.remove('hidden');
    $('headerTitle').textContent = p.title;
    $('headerSubtitle').textContent = NUSACHES[state.nusach].label + ' · ' + info().formattedHebrew + ' · ' + info().formattedGreg;
    const displaySections = id === 'birkat-hamazon' ? p.sections.slice().sort((a,b)=>(/מים אחרונים/.test(a.title)?-1:0)-(/מים אחרונים/.test(b.title)?-1:0)) : id === 'shacharit' && prayerById('birkot-hashachar') ? prayerById('birkot-hashachar').sections.concat(p.sections) : p.sections;
    $('sectionQuickNav').innerHTML = displaySections.map((s) =>
      '<button class="quick-chip" data-goto-section="' + esc(s.id) + '">' + esc(s.title) + '</button>').join('');
    $('sectionQuickNav').querySelectorAll('[data-goto-section]').forEach((b) => {
      b.title = 'עבור לקטע: ' + b.textContent;
      b.dataset.tooltip = b.title;
      b.addEventListener('click', () => gotoSection(b.dataset.gotoSection));
    });
    const _i = info();
    const _torahDay = [1, 4, 6].includes(_i.dow) || _i.isRoshChodesh || _i.isHoliday || _i.isTaanit;
    $('sectionSelect').innerHTML = displaySections.filter((sec) => _torahDay || !(sec.title.includes('הוצאת ספר תורה') || sec.title.includes('קריאת התורה'))).map((sec, idx) =>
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
    $('prayerHeaderMeta').innerHTML = '<div class="prayer-meta-title">' + esc(p.title) + '</div>' +
      '<div class="prayer-meta-sub">' + esc(p.desc || '') + '</div>' +
      '<div class="prayer-meta-actions"><button class="secondary-btn" id="btnPrintPrayer" data-tooltip="הדפס את התפילה">הדפסה</button></div>' +
      insertionsBoxHtml(id);
    $('btnPrintPrayer').addEventListener('click', () => window.print());
    $('prayerContent').innerHTML = displaySections.map((s) => {
      const edit = state.edits[editKey(p.id, s.id)];
      const instruction = edit && edit.instruction != null ? edit.instruction : s.instruction;
      return '<section class="prayer-section" id="sec-' + esc(s.id) + '">' +
        '<div class="prayer-section-header"><h3 class="prayer-section-title">' +
        esc(edit && edit.title ? edit.title : s.title) + '</h3>' +
        (edit ? '<span class="edited-badge">נערך</span>' : '') +
        (editMode ? '<button class="section-edit-btn" data-tooltip="ערוך קטע זה ושמור במכשיר" data-edit-section="' + esc(s.id) + '">ערוך</button>' : '') +
        '</div>' +
        (instruction ? '<div class="section-instruction">' + applyTokens(esc(instruction)) + '</div>' : '') +
        '<div class="prayer-text">' + renderSectionText(s, edit) + '</div>' +
        (s.source ? '<div class="source-note">מקור: ' + esc(s.source) + '</div>' : '') + '</section>';
    }).join('');
    applyInlineInsertions(id);
    (function addTorahReading(){
      const i2 = info();
      const torahDay = [1,4,6].includes(i2.dow) || i2.isRoshChodesh || i2.isHoliday || i2.isTaanit || i2.isChanukah || i2.isPurim;
      if (!torahDay || !window.TORAH_READINGS) return;
      const sec = [...document.querySelectorAll('.prayer-section')].find(el => /הוצאת ספר תורה|קריאת התורה/.test(el.querySelector('.prayer-section-title')?.textContent || ''));
      if (!sec) return;
      let title='', parts=[];
      if (i2.isRoshChodesh) { title='קריאת ראש חודש'; parts=window.TORAH_READINGS.special['rosh-chodesh']; }
      else if (i2.isTaanit) { title='קריאת תענית'; parts=window.TORAH_READINGS.special['fast']; }
      else if (i2.isChanukah) { title='קריאת חנוכה'; parts=window.TORAH_READINGS.special['chanukah']; }
      else if (i2.isPurim) { title='קריאת פורים'; parts=window.TORAH_READINGS.special['purim']; }
      else {
        const name = SiddurCalendar.getParasha(currentDate(), location().tz).name;
        const par = window.TORAH_READINGS.parshiot[name] || Object.values(window.TORAH_READINGS.parshiot).find(v=>name && v.ref);
        if (!par) return;
        title = 'קריאת פרשת ' + name + ' — שני וחמישי';
        const v = par.first, n = v.length, a = Math.ceil(n/3);
        parts = [{ref:'כהן',verses:v.slice(0,a)},{ref:'לוי',verses:v.slice(a,2*a)},{ref:'ישראל',verses:v.slice(2*a)}];
      }
      const labels=['כהן','לוי','ישראל','רביעי','חמישי','שישי','שביעי'];
      const html = '<div class="torah-reading"><h4>' + esc(title) + '</h4>' +
        parts.map((part,idx)=>'<div class="torah-aliyah"><div class="torah-aliyah-label">' + (labels[idx]||'') + '</div><p>' + part.verses.map(esc).join(' ') + '</p></div>').join('') + '</div>';
      sec.querySelector('.prayer-text').insertAdjacentHTML('beforeend', html);
    })();
    if (!state.showNikud) stripNikudInDom($('prayerContent'));
    $('prayerContent').querySelectorAll('[data-edit-section]').forEach((b) =>
      b.addEventListener('click', () => openEditor(p.id, b.dataset.editSection)));
    const idx = data().PRAYERS.indexOf(p);
    const prev = data().PRAYERS[idx - 1], next = data().PRAYERS[idx + 1];
    $('btnPrevPrayer').textContent = prev ? '→ ' + prev.title : '';
    $('btnPrevPrayer').disabled = !prev;
    $('btnPrevPrayer').title = prev ? 'התפילה הקודמת: ' + prev.title : '';
    $('btnPrevPrayer').dataset.tooltip = $('btnPrevPrayer').title;
    $('btnPrevPrayer').onclick = prev ? () => openPrayer(prev.id) : null;
    $('btnNextPrayer').textContent = next ? next.title + ' ←' : '';
    $('btnNextPrayer').disabled = !next;
    $('btnNextPrayer').title = next ? 'התפילה הבאה: ' + next.title : '';
    $('btnNextPrayer').dataset.tooltip = $('btnNextPrayer').title;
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
      box.innerHTML = p ? '<div class="drawer-cat">' + esc(p.title) + '</div>' + p.sections.map((s) =>
        '<button class="drawer-item" data-tooltip="עבור לקטע: ' + esc(s.title) + '" data-goto-section="' + esc(s.id) + '">' + esc(s.title) + '</button>').join('')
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
      data().PRAYERS.filter((p) => p.category === cat.id).map((p) =>
        '<button class="drawer-item' + (p.id === currentPrayerId ? ' active' : '') +
        '" data-tooltip="פתח את ' + esc(p.title) + '" data-open-prayer="' + esc(p.id) + '">' + esc(p.title) + '</button>').join('')).join('');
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
        elev: pos.coords.altitude || 0,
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

  let initialized = false;
  async function init() {
    if (initialized) return;
    initialized = true;
    await loadNusach(state.nusach);
    if (!data()) { state.nusach = 'edot'; await loadNusach('edot'); }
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
    $('btnFontMinus').addEventListener('click', () => { state.fontSize = Math.max(14, state.fontSize - 2); saveState(); applySettings(); toast('גודל גופן: ' + state.fontSize + 'px'); });
    $('btnFontPlus').addEventListener('click', () => { state.fontSize = Math.min(48, state.fontSize + 2); saveState(); applySettings(); toast('גודל גופן: ' + state.fontSize + 'px'); });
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
    const hide = inPrayer && y > 240 && y > lastScrollY && Date.now() > gotoLockUntil;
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
          $('sectionSelect').value = active;
          centerChip(active);
        }
      });
    }, { passive: true });
    // בורר גופן במסך התפילה — אותן אפשרויות כמו בהגדרות
    $('readerFontSelect').innerHTML = $('fontFamilySelect').innerHTML;
    $('readerFontSelect').addEventListener('change', (e) => {
      state.fontFamily = e.target.value; state.customFont = '';
      saveState(); applySettings(); toast('הגופן שונה');
    });
    $('btnBoldToggle').addEventListener('click', () => {
      state.boldText = !state.boldText; saveState(); applySettings();
      toast(state.boldText ? 'מודגש בכל האפליקציה' : 'מודגש כבוי');
    });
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
      const sel = $('sectionSelect');
      const idx = Math.max(0, Math.min(p.sections.length - 1, sel.selectedIndex + dir));
      sel.selectedIndex = idx;
      gotoSection(p.sections[idx].id);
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
    const closeTimeWarning = () => { $('timeWarningModal').classList.add('hidden'); pendingPrayerOpen = null; };
    $('btnContinuePrayer').addEventListener('click', () => {
      if (!pendingPrayerOpen) { closeTimeWarning(); return; }
      const pending = pendingPrayerOpen;
      dismissedTimeWarnings.add(pending.key);
      $('timeWarningModal').classList.add('hidden');
      pendingPrayerOpen = null;
      openPrayer(pending.id, pending.sectionId, { skipTimeCheck: true });
    });
    $('btnPrevDayPrayer').addEventListener('click', () => {
      $('timeWarningModal').classList.add('hidden');
      if (pendingPrayerOpen) {
        const prev = new Date(currentDate()); prev.setDate(prev.getDate() - 1);
        state.dateOverride = prev.toISOString().slice(0, 10);
        dismissedTimeWarnings.add(pendingPrayerOpen.key);
        openPrayer(pendingPrayerOpen.id, pendingPrayerOpen.sectionId, { skipTimeCheck: true });
        pendingPrayerOpen = null;
      }
    });
    $('btnCloseTimeWarning').addEventListener('click', closeTimeWarning);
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
