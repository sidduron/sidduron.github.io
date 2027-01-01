(function (global) {
  'use strict';

  const DEFAULT_LOCATION = {
    name: 'קדומים, שומרון',
    lat: 32.2121,
    lon: 35.1575,
    elev: 417,
    tz: 'Asia/Jerusalem',
    isDefault: true
  };

  const HEBREW_MONTH_LABELS = {
    Tishri: 'תשרי',
    Heshvan: 'חשוון',
    Kislev: 'כסלו',
    Tevet: 'טבת',
    Shevat: 'שבט',
    Adar: 'אדר',
    'Adar I': 'אדר א׳',
    'Adar II': 'אדר ב׳',
    Nisan: 'ניסן',
    Iyar: 'אייר',
    Sivan: 'סיון',
    Tamuz: 'תמוז',
    Av: 'אב',
    Elul: 'אלול'
  };

  const HEBREW_DAYS = [
    '', 'א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳', 'ח׳', 'ט׳', 'י׳',
    'י״א', 'י״ב', 'י״ג', 'י״ד', 'ט״ו', 'ט״ז', 'י״ז', 'י״ח', 'י״ט', 'כ׳',
    'כ״א', 'כ״ב', 'כ״ג', 'כ״ד', 'כ״ה', 'כ״ו', 'כ״ז', 'כ״ח', 'כ״ט', 'ל׳'
  ];

  const WEEKDAYS_HE = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת קודש'];

  function numToHebrewYear(year) {
    let y = year % 1000;
    const hundreds = [
      [400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק']
    ];
    const tens = [
      [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'],
      [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י']
    ];
    const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
    let out = '';
    for (const [v, ch] of hundreds) {
      while (y >= v) {
        out += ch;
        y -= v;
      }
    }
    if (y === 15) {
      out += 'טו';
    } else if (y === 16) {
      out += 'טז';
    } else {
      for (const [v, ch] of tens) {
        if (y >= v) {
          out += ch;
          y -= v;
          break;
        }
      }
      out += ones[y] || '';
    }
    if (out.length >= 2) {
      out = out.slice(0, -1) + '״' + out.slice(-1);
    } else if (out.length === 1) {
      out += '׳';
    }
    return 'ה׳' + out;
  }

  function parseHebrewParts(date, tz) {
    const fmt = new Intl.DateTimeFormat('en-US-u-ca-hebrew', {
      timeZone: tz || 'Asia/Jerusalem',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    const parts = fmt.formatToParts(date);
    let day = 1, monthEn = 'Tishri', year = 5787;
    for (const p of parts) {
      if (p.type === 'day') day = parseInt(p.value, 10);
      if (p.type === 'month') monthEn = p.value;
      if (p.type === 'year') year = parseInt(p.value, 10);
    }
    // Normalize spelling variants across ICU versions
    const normalized = normalizeMonth(monthEn);
    return {
      day,
      month: normalized,
      monthHe: HEBREW_MONTH_LABELS[normalized] || monthEn,
      year,
      yearHe: numToHebrewYear(year),
      dayHe: HEBREW_DAYS[day] || String(day)
    };
  }

  function normalizeMonth(m) {
    if (!m) return 'Tishri';
    const s = m.toLowerCase();
    if (s.includes('tish')) return 'Tishri';
    if (s.includes('hesh') || s.includes('chesh')) return 'Heshvan';
    if (s.includes('kis')) return 'Kislev';
    if (s.includes('tev')) return 'Tevet';
    if (s.includes('shev') || s.includes('shv')) return 'Shevat';
    if (s.includes('adar ii') || s.includes('adar 2') || s.includes('adar b')) return 'Adar II';
    if (s.includes('adar i') || s.includes('adar 1') || s.includes('adar a')) return 'Adar I';
    if (s.includes('adar')) return 'Adar';
    if (s.includes('nis')) return 'Nisan';
    if (s.includes('iya') || s.includes('iyy')) return 'Iyar';
    if (s.includes('siv')) return 'Sivan';
    if (s.includes('tam')) return 'Tamuz';
    if (s === 'av') return 'Av';
    if (s.includes('elul')) return 'Elul';
    return m;
  }

  function isHebrewLeapYear(year) {
    const r = year % 19;
    return [0, 3, 6, 8, 11, 14, 17].includes(r);
  }

  function getOmerDay(h) {
    if (h.month === 'Nisan' && h.day >= 16) return h.day - 15; // 16 Nisan = 1 .. 30 Nisan = 15
    if (h.month === 'Iyar') return 15 + h.day; // 1 Iyar = 16 .. 29 Iyar = 44
    if (h.month === 'Sivan' && h.day <= 5) return 44 + h.day; // 1 Sivan = 45 .. 5 Sivan = 49
    return 0;
  }

  const OMER_ONES = ['', 'אֶחָד', 'שְׁנַיִם', 'שְׁלֹשָׁה', 'אַרְבָּעָה', 'חֲמִשָּׁה', 'שִׁשָּׁה', 'שִׁבְעָה', 'שְׁמֹנָה', 'תִּשְׁעָה'];
  const OMER_TEENS = ['עֲשָׂרָה', 'אַחַד עָשָׂר', 'שְׁנֵים עָשָׂר', 'שְׁלֹשָׁה עָשָׂר', 'אַרְבָּעָה עָשָׂר', 'חֲמִשָּׁה עָשָׂר', 'שִׁשָּׁה עָשָׂר', 'שִׁבְעָה עָשָׂר', 'שְׁמֹנָה עָשָׂר', 'תִּשְׁעָה עָשָׂר'];
  const OMER_TENS = ['', '', 'עֶשְׂרִים', 'שְׁלֹשִׁים', 'אַרְבָּעִים'];
  function omerDayWords(n) {
    if (n === 1) return 'יוֹם אֶחָד';
    if (n < 10) return OMER_ONES[n] + ' יָמִים';
    if (n < 20) return OMER_TEENS[n - 10] + ' יוֹם';
    const t = Math.floor(n / 10), o = n % 10;
    return (o ? OMER_ONES[o] + ' וּ' : '') + OMER_TENS[t] + ' יוֹם';
  }
  function formatOmerText(omerDay) {
    if (!omerDay || omerDay < 1 || omerDay > 49) return '';
    const weeks = Math.floor(omerDay / 7);
    const days = omerDay % 7;
    const head = 'הַיּוֹם ' + omerDayWords(omerDay);
    if (omerDay < 7) return head + ' לָעוֹמֶר.';
    const weekStr = weeks === 1 ? 'שָׁבוּעַ אֶחָד' : OMER_ONES[weeks] + ' שָׁבוּעוֹת';
    const remStr = days === 0 ? '' : ' וְ' + (days === 1 ? 'יוֹם אֶחָד' : OMER_ONES[days] + ' יָמִים');
    return head + ', שֶׁהֵם ' + weekStr + remStr + ' לָעוֹמֶר.';
  }

  function chanukahDay(date, h) {
    for (let offset = 0; offset < 8; offset++) {
      const d = new Date(date.getTime() - offset * 86400000);
      const p = parseHebrewParts(d);
      if (p.month === 'Kislev' && p.day === 25) return offset + 1;
    }
    return 0;
  }
  function isChanukah(date, h) {
    if (h.month === 'Kislev' && h.day >= 25) return true;
    if (h.month === 'Tevet' && h.day <= 3) {
      // Check how many days have elapsed since 25 Kislev
      for (let offset = 0; offset < 8; offset++) {
        const d = new Date(date.getTime() - offset * 86400000);
        const p = parseHebrewParts(d);
        if (p.month === 'Kislev' && p.day === 25) return true;
      }
    }
    return false;
  }

  function getHalachicInfo(inputDate, tz) {
    const zone = tz || 'Asia/Jerusalem';
    const civil = civilDateInTZ(inputDate || new Date(), zone);
    const date = new Date(civil.getTime());
    const h = parseHebrewParts(date, zone);
    const dow = date.getUTCDay(); // 0=Sun..6=Sat, civil date in zone
    const leap = isHebrewLeapYear(h.year);
    const isShabbat = dow === 6;
    const isFriday = dow === 5;
    const isRoshChodesh = ((h.day === 1 && h.month !== 'Tishri') || h.day === 30);
    const isAseretYemeiTeshuva = (h.month === 'Tishri' && h.day >= 1 && h.day <= 10);
    const isRoshHashanah = (h.month === 'Tishri' && (h.day === 1 || h.day === 2));
    const isYomKippur = (h.month === 'Tishri' && h.day === 10);
    const isSukkot = (h.month === 'Tishri' && h.day >= 15 && h.day <= 22);
    const isCholHaMoedSukkot = (h.month === 'Tishri' && h.day >= 16 && h.day <= 21);
    const isHoshanaRaba = (h.month === 'Tishri' && h.day === 21);
    const isShminiAtzeret = (h.month === 'Tishri' && h.day === 22);
    const isPesach = (h.month === 'Nisan' && h.day >= 15 && h.day <= 21);
    const isCholHaMoedPesach = (h.month === 'Nisan' && h.day >= 16 && h.day <= 20);
    const isShavuot = (h.month === 'Sivan' && h.day === 6);
    const chanukah = isChanukah(date, h);
    const isPurim = (!leap && h.month === 'Adar' && h.day === 14) || (leap && h.month === 'Adar II' && h.day === 14);
    const isShushanPurim = (!leap && h.month === 'Adar' && h.day === 15) || (leap && h.month === 'Adar II' && h.day === 15);
    const isPurimKatan = leap && h.month === 'Adar I' && (h.day === 14 || h.day === 15);
    const isLagBaOmer = h.month === 'Iyar' && h.day === 18;
    const isTuBiShvat = h.month === 'Shevat' && h.day === 15;
    const isPesachSheni = h.month === 'Iyar' && h.day === 14;
    const isElulSelichot = h.month === 'Elul' && h.day >= 2;
    const isErevRoshHashana = h.month === 'Elul' && h.day === 29;
    const isErevYomKippur = h.month === 'Tishri' && h.day === 9;
    const isTishaBav = (h.month === 'Av' && ((h.day === 9 && !isShabbat) || (h.day === 10 && dow === 0)));

    // Fasts (Tzom Gedalia, 10 Tevet, Taanit Esther, 17 Tammuz, 9 Av)
    const isTzomGedalia = (h.month === 'Tishri' && ((h.day === 3 && !isShabbat) || (h.day === 4 && dow === 0)));
    const isAsaraBTevet = (h.month === 'Tevet' && h.day === 10);
    const isTaanitEsther = ((!leap && h.month === 'Adar') || (leap && h.month === 'Adar II')) &&
      ((h.day === 13 && !isShabbat) || (h.day === 11 && dow === 4));
    const isShivaAsarBTammuz = (h.month === 'Tamuz' && ((h.day === 17 && !isShabbat) || (h.day === 18 && dow === 0)));
    const isTaanit = isTzomGedalia || isAsaraBTevet || isTaanitEsther || isShivaAsarBTammuz || isTishaBav;

    let fastName = '';
    if (isTzomGedalia) fastName = 'צום גדליה';
    else if (isAsaraBTevet) fastName = 'עשרה בטבת';
    else if (isTaanitEsther) fastName = 'תענית אסתר';
    else if (isShivaAsarBTammuz) fastName = 'שבעה עשר בתמוז';
    else if (isTishaBav) fastName = 'תשעה באב';

    // משיב הרוח ומוריד הגשם — מתחילים במוסף של שמיני עצרת ומפסיקים במוסף של יום א׳ דפסח (שו״ע או״ח קי״ד:א).
    // לכן ביום המעבר עצמו (כ״ב תשרי / ט״ו ניסן) התפילה שלפני מוסף היא עדיין של היום הקודם.
    const isGashemStart = (h.month === 'Tishri' && h.day === 22);
    const isGashemEnd = (h.month === 'Nisan' && h.day === 15);
    const isWinterGashem =
      (h.month === 'Tishri' && h.day >= 23) ||
      h.month === 'Heshvan' || h.month === 'Kislev' || h.month === 'Tevet' ||
      h.month === 'Shevat' || h.month === 'Adar' || h.month === 'Adar I' || h.month === 'Adar II' ||
      (h.month === 'Nisan' && h.day <= 15);

    // Tal UMatar (Israel custom: 7 Heshvan .. 15 Nisan)
    const isTalUMatarIsrael =
      (h.month === 'Heshvan' && h.day >= 7) ||
      h.month === 'Kislev' || h.month === 'Tevet' ||
      h.month === 'Shevat' || h.month === 'Adar' || h.month === 'Adar I' || h.month === 'Adar II' ||
      (h.month === 'Nisan' && h.day < 15);

    const isYaalehVeYavo = isRoshChodesh || isCholHaMoedPesach || isCholHaMoedSukkot || isPesach || isSukkot || isShavuot || isRoshHashanah || isYomKippur;
    let yaalehLabel = '';
    if (isPesach || isCholHaMoedPesach) yaalehLabel = 'חַג הַמַּצּוֹת';
    else if (isSukkot || isCholHaMoedSukkot) yaalehLabel = 'חַג הַסֻּכּוֹת';
    else if (isShavuot) yaalehLabel = 'חַג הַשָּׁבוּעוֹת';
    else if (isRoshHashanah) yaalehLabel = 'יוֹם הַזִּכָּרוֹן הַזֶּה';
    else if (isYomKippur) yaalehLabel = 'יוֹם הַכִּפּוּרִים הַזֶּה';
    else if (isRoshChodesh) yaalehLabel = 'רֹאשׁ הַחֹדֶשׁ';

    const omerDay = getOmerDay(h);
    const isHallelFull = chanukah || isSukkot || isShavuot || (h.month === 'Nisan' && h.day === 15);
    const chanukahDayNum = chanukah ? chanukahDay(date, h) : 0;
    const isThreeFasts = isTzomGedalia || isAsaraBTevet || isShivaAsarBTammuz;
    const isHallelHalf = isRoshChodesh || (h.month === 'Nisan' && h.day >= 16 && h.day <= 21);
    const isBirkatHalevana = (h.day >= 7 && h.day <= 15 && !isTishaBav);

    // No Tachanun days (simplified accurate list)
    const noTachanun = isShabbat || isRoshChodesh || chanukah || isPurim || isShushanPurim ||
      isRoshHashanah || isYomKippur ||
      h.month === 'Nisan' || (h.month === 'Iyar' && h.day === 14) || (h.month === 'Iyar' && h.day === 18) ||
      (h.month === 'Sivan' && h.day <= 12) || isTishaBav || (h.month === 'Av' && h.day === 15) ||
      // מתשרי: מערב יום כיפור עד אסרו חג סוכות (כ״ד תשרי). מיום כ״ה תשרי חוזרים לומר תחנון (ויש נוהגים להמתין לראש חודש חשוון)
      (h.month === 'Tishri' && h.day >= 9 && h.day <= 24) || (h.month === 'Shevat' && h.day === 15) ||
      (h.month === 'Elul' && h.day === 29) || isPurimKatan || isLagBaOmer || isTuBiShvat || isPesachSheni || isErevYomKippur;

    const isYomTov = isRoshHashanah || isYomKippur || isShavuot || isShminiAtzeret ||
      (h.month === 'Nisan' && (h.day === 15 || h.day === 21)) ||
      (h.month === 'Tishri' && h.day === 15);
    const isCholHaMoed = isCholHaMoedPesach || isCholHaMoedSukkot;
    const isHoliday = isYomTov || isCholHaMoed || isHoshanaRaba;
    // ימים שיש בהם תפילת מוסף (שבת, ראש חודש, יום טוב, חול המועד)
    const hasMusaf = isShabbat || isRoshChodesh || isYomTov || isCholHaMoed;
    const isErevYomTov = isErevRoshHashana || isErevYomKippur ||
      (h.month === 'Nisan' && (h.day === 14 || h.day === 20)) ||
      (h.month === 'Sivan' && h.day === 5) ||
      (h.month === 'Tishri' && (h.day === 14 || h.day === 21));
    const badges = [];
    badges.push({ label: isWinterGashem ? 'משיב הרוח ומוריד הגשם' : 'מוריד הטל', highlight: false });
    if (isGashemStart) badges.push({ label: 'היום מתחילים משיב הרוח ומוריד הגשם — בחזרת הש״ץ של מוסף; עד מוסף אומרים מוריד הטל', highlight: true });
    if (isGashemEnd) badges.push({ label: 'מהיום מפסיקים משיב הרוח — ממוסף היום אומרים מוריד הטל', highlight: true });
    badges.push({ label: isTalUMatarIsrael ? 'ותן טל ומטר לברכה' : 'ברכנו (ותן ברכה)', highlight: false });
    if (isShabbat) badges.push({ label: 'שבת קודש', highlight: true, prayerId: 'arvit-shabbat' });
    if (isRoshHashanah) badges.push({ label: 'ראש השנה — יעלה ויבוא: יום הזיכרון הזה', highlight: true, prayerId: 'rosh-hashana-shacharit' });
    if (isYomKippur) badges.push({ label: 'יום הכיפורים — יעלה ויבוא: יום הכיפורים הזה', highlight: true, prayerId: 'yom-kippur-shacharit' });
    if (isErevRoshHashana) badges.push({ label: 'ערב ראש השנה — התרת נדרים', highlight: true, prayerId: 'hatarat-nedarim' });
    if (isErevYomKippur) badges.push({ label: 'ערב יום הכיפורים — כפרות ומנחה', highlight: true, prayerId: 'yom-kippur-erev' });
    if (isRoshChodesh) badges.push({ label: 'ראש חודש — יעלה ויבוא, הלל בדילוג ומוסף', highlight: true, prayerId: 'rosh-chodesh' });
    else if (isCholHaMoedPesach) badges.push({ label: 'חול המועד פסח — יעלה ויבוא וחצי הלל', highlight: true, prayerId: 'pesach' });
    else if (isCholHaMoedSukkot) badges.push({ label: 'חול המועד סוכות — יעלה ויבוא והלל שלם', highlight: true, prayerId: isHoshanaRaba ? 'sukkot' : 'regalim' });
    if (isPesach && !isCholHaMoedPesach) badges.push({ label: 'פסח — יעלה ויבוא: חג המצות', highlight: true, prayerId: 'pesach' });
    if (isSukkot && !isCholHaMoedSukkot && !isShminiAtzeret) badges.push({ label: 'סוכות — יעלה ויבוא: חג הסוכות', highlight: true, prayerId: 'sukkot' });
    if (isShminiAtzeret) badges.push({ label: 'שמיני עצרת ושמחת תורה — תפילת הגשם', highlight: true, prayerId: 'shemini-atzeret' });
    if (isShavuot) badges.push({ label: 'שבועות — יעלה ויבוא: חג השבועות, הלל שלם', highlight: true, prayerId: 'shavuot' });
    if (isAseretYemeiTeshuva && !isRoshHashanah && !isYomKippur) badges.push({ label: 'עשרת ימי תשובה — המלך הקדוש, המלך המשפט, אבינו מלכנו וסליחות', highlight: true, prayerId: 'selichot' });
    if (isElulSelichot) badges.push({ label: 'חודש אלול — זמן סליחות', highlight: true, prayerId: 'selichot' });
    if (chanukah) badges.push({ label: `חנוכה, יום ${chanukahDayNum} — מדליקים ${chanukahDayNum} נרות, על הניסים והלל שלם`, highlight: true, prayerId: 'chanukah' });
    if (isPurim) badges.push({ label: 'פורים — על הניסים וקריאת המגילה', highlight: true, prayerId: 'purim' });
    if (isShushanPurim) badges.push({ label: 'שושן פורים', highlight: true, prayerId: 'purim' });
    if (isPurimKatan) badges.push({ label: 'פורים קטן — אין תחנון', highlight: false, prayerId: 'purim' });
    if (isTaanit) badges.push({ label: `${fastName} — עננו${isTishaBav ? ' ונחם במנחה' : ''}`, highlight: true, prayerId: isTishaBav ? 'tisha-bav' : 'fasts' });
    if (omerDay > 0) badges.push({ label: `ספירת העומר: יום ${omerDay}`, highlight: true, prayerId: 'omer' });
    if (isLagBaOmer) badges.push({ label: 'ל״ג בעומר — אין תחנון', highlight: false, prayerId: 'omer' });
    if (isTuBiShvat) badges.push({ label: 'ט״ו בשבט — אין תחנון', highlight: false });
    if (isPesachSheni) badges.push({ label: 'פסח שני — אין תחנון', highlight: false });
    if (h.month === 'Nisan') badges.push({ label: 'חודש ניסן — ברכת האילנות, אין תחנון', highlight: false, prayerId: 'nissan' });
    if (isHallelFull && !chanukah && !isSukkot && !isShavuot) badges.push({ label: 'הלל שלם', highlight: true, prayerId: 'hallel' });
    if (isHallelHalf && !isRoshChodesh && !isCholHaMoedPesach) badges.push({ label: 'חצי הלל', highlight: true, prayerId: 'hallel' });
    if (noTachanun) badges.push({ label: 'אין אומרים תחנון', highlight: false });
    if (isBirkatHalevana && !isShabbat && !isTaanit && !isRoshHashanah && !isYomKippur) badges.push({ label: 'זמן ברכת הלבנה', highlight: false, prayerId: 'kiddush-levana' });

    return {
      date,
      weekdayHe: WEEKDAYS_HE[dow],
      dow,
      hebrew: h,
      formattedHebrew: `${WEEKDAYS_HE[dow]}, ${h.dayHe} ב${h.monthHe} ${h.yearHe}`,
      formattedGreg: date.toLocaleDateString('he-IL', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }),
      isShabbat,
      isFriday,
      isRoshChodesh,
      isAseretYemeiTeshuva,
      isRoshHashanah,
      isYomKippur,
      isPesach,
      isCholHaMoedPesach,
      isSukkot,
      isCholHaMoedSukkot,
      isHoshanaRaba,
      isShminiAtzeret,
      isShavuot,
      isChanukah: chanukah,
      chanukahDay: chanukahDayNum,
      isThreeFasts,
      isPurimKatan,
      isLagBaOmer,
      isTuBiShvat,
      isPesachSheni,
      isElulSelichot,
      isErevRoshHashana,
      isErevYomKippur,
      isRoshHashanah,
      isYomKippur,
      isPurim,
      isShushanPurim,
      isTaanit,
      isTishaBav,
      fastName,
      isWinterGashem,
      isGashemStart,
      isGashemEnd,
      isTalUMatarIsrael,
      isYaalehVeYavo,
      yaalehLabel,
      omerDay,
      omerText: formatOmerText(omerDay),
      isHallelFull,
      isHallelHalf,
      isBirkatHalevana,
      isYomTov,
      isErevYomTov,
      isHoliday,
      isCholHaMoed,
      hasMusaf,
      civil,
      noTachanun,
      badges
    };
  }

  // ---- Pure JS NOAA Solar Position Zmanim Calculator ----
  function deg2rad(d) { return (d * Math.PI) / 180; }
  function rad2deg(r) { return (r * 180) / Math.PI; }

  function calcSunTimeUTCMinutes(date, lat, lon, zenithDeg, isSunrise) {
    const start = Date.UTC(date.getFullYear(), 0, 0);
    const curr = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const N = Math.floor((curr - start) / 86400000);
    const lngHour = lon / 15;
    const t = N + ((isSunrise ? 6 : 18) - lngHour) / 24;
    const M = (0.9856 * t) - 3.289;
    let L = M + (1.916 * Math.sin(deg2rad(M))) + (0.020 * Math.sin(deg2rad(2 * M))) + 282.634;
    L = (L + 360) % 360;
    let RA = rad2deg(Math.atan(0.91764 * Math.tan(deg2rad(L))));
    RA = (RA + 360) % 360;
    const Lquad = Math.floor(L / 90) * 90;
    const RAquad = Math.floor(RA / 90) * 90;
    RA = (RA + (Lquad - RAquad)) / 15;
    const sinDec = 0.39782 * Math.sin(deg2rad(L));
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH = (Math.cos(deg2rad(zenithDeg)) - (sinDec * Math.sin(deg2rad(lat)))) /
                 (cosDec * Math.cos(deg2rad(lat)));
    if (cosH > 1 || cosH < -1) return null;
    let H = isSunrise ? 360 - rad2deg(Math.acos(cosH)) : rad2deg(Math.acos(cosH));
    H = H / 15;
    const T = H + RA - (0.06571 * t) - 6.622;
    let UT = (T - lngHour) % 24;
    if (UT < 0) UT += 24;
    return UT * 60;
  }

  function formatMinutesInTZ(date, utcMinutes, tz) {
    if (utcMinutes == null || Number.isNaN(utcMinutes)) return '--:--';
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0) + Math.round(utcMinutes * 60000));
    try {
      return new Intl.DateTimeFormat('he-IL', {
        timeZone: tz || 'Asia/Jerusalem',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(d);
    } catch (_) {
      return new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    }
  }

  function civilDateInTZ(date, tz) {
    const zone = tz || 'Asia/Jerusalem';
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date)) p[x.type] = x.value;
    return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, 12));
  }
  const addDaysUTC = (d, n) => new Date(d.getTime() + n * 86400000);
  const ymdKey = (d) => d.toISOString().slice(0, 10);

  function instantFromUTCMinutes(civil, utcMinutes) {
    if (utcMinutes == null || Number.isNaN(utcMinutes)) return null;
    return new Date(Date.UTC(civil.getUTCFullYear(), civil.getUTCMonth(), civil.getUTCDate()) +
      Math.round(utcMinutes * 60000));
  }
  function formatInstant(instant, tz) {
    if (!instant) return '--:--';
    return new Intl.DateTimeFormat('he-IL', {
      timeZone: tz || 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).format(instant);
  }

  const zmanimCache = new Map();
  function calculateZmanim(date, loc, opts) {
    const location = loc || DEFAULT_LOCATION;
    const tz = location.tz || 'Asia/Jerusalem';
    const civil = civilDateInTZ(date || new Date(), tz);
    const ckey = ymdKey(civil) + '|' + location.lat + ',' + location.lon + '|' + tz + '|' + (location.elev || 0);
    const cached = zmanimCache.get(ckey);
    if (cached) return cached;
    const base = new Date(civil.getUTCFullYear(), civil.getUTCMonth(), civil.getUTCDate(), 12);
    const elevAdj = location.elev ? 0.0347 * Math.sqrt(Math.max(0, location.elev)) : 0;
    const sun = (zenith, rise) => calcSunTimeUTCMinutes(base, location.lat, location.lon, zenith, rise);
    const sunrise = sun(90.833 + elevAdj, true);
    const sunset = sun(90.833 + elevAdj, false);
    const alos161 = sun(106.1, true);
    const misheyakir = sun(101.5, true);
    const tzais85 = sun(98.5, false);
    const tzais7083 = sun(97.083, false);
    const shaahGra = (sunrise != null && sunset != null) ? (sunset - sunrise) / 12 : 60;
    const alos72 = sunrise != null ? sunrise - 72 : null;
    const tzais72 = sunset != null ? sunset + 72 : null;
    const tzais42 = sunset != null ? sunset + 42 : null;
    const shaahMa = (alos72 != null && tzais72 != null) ? (tzais72 - alos72) / 12 : shaahGra;
    const at = (start, hours, shaah) => start == null ? null : start + shaah * hours;
    const rows = [
      ['alos', 'עלות השחר (16.1°)', alos161, true],
      ['alos72', 'עלות השחר (72 דק׳)', alos72, false],
      ['misheyakir', 'משיכיר', misheyakir, false],
      ['sunrise', 'הנץ החמה', sunrise, true],
      ['shemaMa', 'סוף ק״ש מגן אברהם', at(alos72, 3, shaahMa), false],
      ['shema', 'סוף ק״ש גר״א', at(sunrise, 3, shaahGra), true],
      ['tefilaMa', 'סוף תפילה מגן אברהם', at(alos72, 4, shaahMa), false],
      ['tefila', 'סוף תפילה גר״א', at(sunrise, 4, shaahGra), true],
      ['chatzot', 'חצות היום', at(sunrise, 6, shaahGra), true],
      ['minchaGedola', 'מנחה גדולה', at(sunrise, 6.5, shaahGra), true],
      ['minchaKetana', 'מנחה קטנה', at(sunrise, 9.5, shaahGra), false],
      ['plag', 'פלג המנחה', at(sunrise, 10.75, shaahGra), true],
      ['sunset', 'שקיעה', sunset, true],
      ['tzais7083', 'צאת הכוכבים (7.083°)', tzais7083, false],
      ['tzais', 'צאת הכוכבים (8.5°)', tzais85, true],
      ['tzais42', 'צאת הכוכבים (42 דק׳)', tzais42, false],
      ['tzais72', 'צאת הכוכבים (72 דק׳ / רבנו תם)', tzais72, false],
      ['chatzotNight', 'חצות הלילה', (sunrise != null && sunset != null) ? (sunset + sunrise + 1440) / 2 : null, false]
    ];
    const out = rows.map(([id, name, mins, main]) => {
      const instant = instantFromUTCMinutes(civil, mins);
      return { id, name, time: formatInstant(instant, tz), instant, main };
    });
    if (zmanimCache.size > 60) zmanimCache.clear();
    zmanimCache.set(ckey, out);
    return out;
  }
  function zmanimMap(date, loc) {
    const map = {};
    for (const z of calculateZmanim(date, loc)) map[z.id] = z;
    return map;
  }

  // ---- פרשת השבוע (ארץ ישראל) ----
  const PARSHIOT = ['בראשית','נח','לך לך','וירא','חיי שרה','תולדות','ויצא','וישלח','וישב','מקץ','ויגש','ויחי','שמות','וארא','בא','בשלח','יתרו','משפטים','תרומה','תצוה','כי תשא','ויקהל','פקודי','ויקרא','צו','שמיני','תזריע','מצורע','אחרי מות','קדושים','אמור','בהר','בחוקותי','במדבר','נשא','בהעלותך','שלח','קרח','חקת','בלק','פינחס','מטות','מסעי','דברים','ואתחנן','עקב','ראה','שופטים','כי תצא','כי תבוא','נצבים','וילך','האזינו','וזאת הברכה'];
  const hebDateCache = new Map();
  function findHebrewDate(year, month, day) {
    const key = year + '|' + month + '|' + day;
    if (hebDateCache.has(key)) return hebDateCache.get(key);
    const approx = month === 'Tishri'
      ? new Date(Date.UTC(year - 3761, 8, 20, 12))
      : new Date(Date.UTC(year - 3760, 3, 15, 12));
    for (let i = -90; i <= 90; i++) {
      const d = addDaysUTC(approx, i), h = parseHebrewParts(d);
      if (h.year === year && h.month === month && h.day === day) {
        hebDateCache.set(key, d); return d;
      }
    }
    throw new Error('Hebrew date not found: ' + key);
  }
  function specialShabbat(h) {
    const m = h.month, d = h.day;
    if (m === 'Tishri' && (d === 1 || d === 2)) return 'ראש השנה';
    if (m === 'Tishri' && d === 10) return 'יום הכיפורים';
    if (m === 'Tishri' && d >= 15 && d <= 22) return d === 22 ? 'שמיני עצרת / שמחת תורה' : 'סוכות / חול המועד סוכות';
    if (m === 'Nisan' && d >= 15 && d <= 21) return (d === 15 || d === 21) ? 'פסח' : 'חול המועד פסח';
    if (m === 'Sivan' && d === 6) return 'שבועות';
    return null;
  }
  const sedraCache = new Map();
  function scheduleForYear(y) {
    if (sedraCache.has(y)) return sedraCache.get(y);
    const rh = findHebrewDate(y, 'Tishri', 1);
    const pesach = findHebrewDate(y, 'Nisan', 15);
    const nextRh = findHebrewDate(y + 1, 'Tishri', 1);
    const leap = isHebrewLeapYear(y), dbl = new Set();
    if (!leap) {
      if (!(rh.getUTCDay() === 4 && pesach.getUTCDay() === 0)) dbl.add(21);
      dbl.add(26); dbl.add(28);
      if (pesach.getUTCDay() !== 6) dbl.add(31);
    }
    if (!(leap && (rh.getUTCDay() === 4 || pesach.getUTCDay() === 6))) dbl.add(41);
    if (nextRh.getUTCDay() === 4 || nextRh.getUTCDay() === 6) dbl.add(50);
    const readings = [];
    for (let i = 0; i < 53; i++) {
      if (dbl.has(i)) { readings.push([i, i + 1]); i++; } else readings.push([i]);
    }
    const st = findHebrewDate(y, 'Tishri', 22);
    let d = addDaysUTC(st, ((6 - st.getUTCDay() + 7) % 7) || 7);
    const end = findHebrewDate(y + 1, 'Tishri', 15), map = new Map();
    let idx = 0;
    for (; d < end; d = addDaysUTC(d, 7)) {
      if (specialShabbat(parseHebrewParts(d))) continue;
      map.set(ymdKey(d), readings[idx++]);
    }
    sedraCache.set(y, map);
    return map;
  }
  function parashaForShabbat(sat) {
    const h = parseHebrewParts(sat), special = specialShabbat(h);
    if (special) return { shabbatDate: ymdKey(sat), hebrew: h, isHoliday: true, name: special };
    const y = (h.month === 'Tishri' && h.day <= 14) ? h.year - 1 : h.year;
    const r = scheduleForYear(y).get(ymdKey(sat)) || [];
    return { shabbatDate: ymdKey(sat), hebrew: h, isHoliday: false,
             nums: r.map((i) => i + 1), name: r.map((i) => PARSHIOT[i]).join('–') };
  }
  function getParasha(date, tz) {
    const civil = civilDateInTZ(date || new Date(), tz || 'Asia/Jerusalem');
    const sat = addDaysUTC(civil, (6 - civil.getUTCDay() + 7) % 7);
    const current = parashaForShabbat(sat);
    let nextRegular = current;
    for (let i = 1; nextRegular.isHoliday && i <= 3; i++) {
      nextRegular = parashaForShabbat(addDaysUTC(sat, 7 * i));
    }
    return Object.assign({}, current, { nextRegular });
  }

  // ---- דף יומי ----
  const TRACTATES = [['ברכות',63],['שבת',156],['עירובין',104],['פסחים',120],['שקלים',21],['יומא',87],['סוכה',55],['ביצה',39],['ראש השנה',34],['תענית',30],['מגילה',31],['מועד קטן',28],['חגיגה',26],['יבמות',121],['כתובות',111],['נדרים',90],['נזיר',65],['סוטה',48],['גיטין',89],['קידושין',81],['בבא קמא',118],['בבא מציעא',118],['בבא בתרא',175],['סנהדרין',112],['מכות',23],['שבועות',48],['עבודה זרה',75],['הוריות',13],['זבחים',119],['מנחות',109],['חולין',141],['בכורות',60],['ערכין',33],['תמורה',33],['כריתות',27],['מעילה',21],['קינים',3,23],['תמיד',8,26],['מידות',4,34],['נידה',72]];
  function getDafYomi(date, tz) {
    const civil = civilDateInTZ(date || new Date(), tz || 'Asia/Jerusalem');
    const days = Math.floor((Date.UTC(civil.getUTCFullYear(), civil.getUTCMonth(), civil.getUTCDate()) -
      Date.UTC(2020, 0, 5)) / 86400000);
    let idx = ((days % 2711) + 2711) % 2711;
    const dayInCycle = idx + 1, cycle = 14 + Math.floor(days / 2711);
    for (const entry of TRACTATES) {
      const tractate = entry[0], count = entry[1], start = entry[2] || 2;
      if (idx < count) {
        const daf = start + idx;
        return { cycle, dayInCycle, tractate, daf,
                 dafHe: numToHebrewYear(5000 + daf).replace('ה׳', ''),
                 label: tractate + ' ' + daf };
      }
      idx -= count;
    }
    return null;
  }

  // ---- מולד ----
  const MOLAD_MONTHS = ['Tishri','Heshvan','Kislev','Tevet','Shevat','Adar I','Adar II','Nisan','Iyar','Sivan','Tamuz','Av','Elul'];
  function moladOrder(year) {
    return isHebrewLeapYear(year) ? MOLAD_MONTHS
      : MOLAD_MONTHS.filter((m) => m !== 'Adar I').map((m) => m === 'Adar II' ? 'Adar' : m);
  }
  function moladFor(year, month) {
    const offset = moladOrder(year).indexOf(month);
    if (offset < 0) return null;
    const months = Math.floor((235 * year - 234) / 19) + offset;
    const parts = months * 765433 + (25920 + 5 * 1080 + 204);
    const weekday = Math.floor(parts / 25920) % 7, rem = parts % 25920;
    const hours = Math.floor(rem / 1080), ch = rem % 1080;
    const minutes = Math.floor(ch / 18), chalakim = ch % 18;
    return {
      year, month, monthHe: HEBREW_MONTH_LABELS[month], weekday,
      weekdayHe: WEEKDAYS_HE[weekday], hoursFrom18: hours, minutes, chalakim,
      civilWeekday: (weekday + (hours >= 6 ? 0 : 6)) % 7,
      civilTime: String((18 + hours) % 24).padStart(2, '0') + ':' + String(minutes).padStart(2, '0'),
      label: 'מולד ' + HEBREW_MONTH_LABELS[month] + ': ' + WEEKDAYS_HE[weekday] + ', ' +
        hours + ' שעות, ' + minutes + ' דקות ו־' + chalakim + ' חלקים (מ־18:00)'
    };
  }
  function getMoladim(date, tz) {
    const h = parseHebrewParts(civilDateInTZ(date || new Date(), tz || 'Asia/Jerusalem'));
    const order = moladOrder(h.year), i = order.indexOf(h.month);
    const next = i + 1 < order.length ? moladFor(h.year, order[i + 1]) : moladFor(h.year + 1, 'Tishri');
    return { current: moladFor(h.year, h.month), next };
  }

  // ---- הדלקת נרות והבדלה לשבת הקרובה ----
  function getShabbatTimes(date, loc, opts) {
    const location = loc || DEFAULT_LOCATION;
    const tz = location.tz || 'Asia/Jerusalem';
    const o = opts || {};
    const candleMinutes = o.candleMinutes != null ? o.candleMinutes : 18;
    const havdalahDegrees = o.havdalahDegrees != null ? o.havdalahDegrees : 8.5;
    const civil = civilDateInTZ(date || new Date(), tz);
    const sat = addDaysUTC(civil, (6 - civil.getUTCDay() + 7) % 7);
    const fri = addDaysUTC(sat, -1);
    const sea = Object.assign({}, location, { elev: 0 });
    const friZ = zmanimMap(fri, sea), satZ = zmanimMap(sat, sea);
    const sunset = friZ.sunset.instant;
    const candle = sunset
      ? new Date(Math.floor((sunset.getTime() - candleMinutes * 60000) / 60000) * 60000) : null;
    const havRaw = calcSunTimeUTCMinutes(
      new Date(sat.getUTCFullYear(), sat.getUTCMonth(), sat.getUTCDate(), 12),
      sea.lat, sea.lon, 90 + havdalahDegrees, false);
    const havInstant = instantFromUTCMinutes(sat, havRaw);
    const havdalah = havInstant
      ? new Date(Math.ceil(havInstant.getTime() / 60000) * 60000) : null;
    return {
      fridayDate: ymdKey(fri), shabbatDate: ymdKey(sat), candleMinutes, havdalahDegrees,
      sunset: formatInstant(sunset, tz), candleLighting: formatInstant(candle, tz),
      havdalah: formatInstant(havdalah, tz),
      candleInstant: candle, havdalahInstant: havdalah,
      parasha: parashaForShabbat(sat)
    };
  }

  // ---- זמני שבת לפי שני המקורות הרשמיים ----
  // כיול: הזמנים נבדקו מול הגיליונות של משכן שילה (גיליונות 1018, 1036, 1049, 1050 —
  // קיץ, סוכות, טבת ושמות) ומול טבלת הידברות (שבת שמות 2.1.2027), ארבע הערים המרכזיות.
  // משכן שילה (מהעלון עצמו): הדלקה = שקיעה − 20 דקות בכל הארץ (ויש נוהגים 40 בירושלים),
  //   יציאה = 7.083° (שלושה כוכבים קטנים), רבנו תם = 16.1°; השקיעה מחושבת בגובה העיר.
  // הידברות: הדלקה = שקיעה − 40 (ירושלים) / 30 (חיפה) / 18 (שאר הארץ), יציאה = 8.5°, רבנו תם = 16.1°.
  const SHABBAT_CITIES = [
    ['ירושלים', 31.7767, 35.2345, 800],
    ['תל אביב', 32.0853, 34.7818, 20],
    ['חיפה', 32.7940, 34.9896, 60],
    ['באר שבע', 31.2518, 34.7913, 280]
  ];
  const SHABBAT_SOURCES = {
    mishkan: {
      id: 'mishkan', label: 'משכן שילה',
      candle: { 'ירושלים': 20, 'תל אביב': 20, 'חיפה': 20, 'באר שבע': 20 },
      candle40: { 'ירושלים': 40 },
      exitDeg: 7.083, rtDeg: 16.1, showRt: false, useElev: true, safeBias: { candle: 2, exit: 2 },
      note: 'לפי הגיליון השבועי של משכן שילה: הדלקת נרות 20 דקות לפני השקיעה (בירושלים יש נוהגים 40 דקות), יציאה בשלושה כוכבים (7.083°), שקיעה בגובה העיר. עמודת רבנו תם שבגיליון אינה מוצגת: בחורף היא מוקדמת בכ‑15 דקות מזו ש‑16.1° נותן, ובקיץ היא מתאימה ל‑16.1° — לא מצאתי כלל אחד שמשחזר את שני המקרים, ולכן איני ממציא מספר.',
      links: [
        { label: 'ארכיון הגיליונות — משכן שילה', url: 'https://sites.google.com/view/mishkan-shilo/' },
        { label: 'עמותת משכן שילה', url: 'https://sites.google.com/view/mishkan-shilo/%D7%A2%D7%9E%D7%95%D7%AA%D7%AA-%D7%9E%D7%A9%D7%9B%D7%9F-%D7%A9%D7%99%D7%9C%D7%94' }
      ]
    },
    hidabroot: {
      id: 'hidabroot', label: 'הידברות',
      candle: { 'ירושלים': 40, 'תל אביב': 18, 'חיפה': 30, 'באר שבע': 18 },
      exitDeg: 8.5, rtDeg: 16.1, showRt: true, useElev: false,
      note: 'הדלקת נרות 40 דקות לפני השקיעה בירושלים, 30 בחיפה, 18 בשאר הארץ; יציאה 8.5°; רבנו תם 16.1°.',
      links: [
        { label: 'זמני שבת — הידברות', url: 'https://www.hidabroot.org/shabbat' }
      ]
    }
  };
  const shabbatCache = new Map();
  function getShabbatTable(date, tz) {
    const zone = tz || 'Asia/Jerusalem';
    const civil = civilDateInTZ(date || new Date(), zone);
    const sat = addDaysUTC(civil, (6 - civil.getUTCDay() + 7) % 7);
    const skey = ymdKey(sat) + '|' + zone;
    const hitS = shabbatCache.get(skey);
    if (hitS) return hitS;
    const fri = addDaysUTC(sat, -1);
    const base = (d) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
    const fmt = (d, m) => (m == null || Number.isNaN(m)) ? '--:--' : formatMinutesInTZ(d, m, zone);
    const bulletin = (typeof window !== 'undefined' && window.SHABBAT_BULLETIN &&
      window.SHABBAT_BULLETIN[ymdKey(sat)]) || null;
    const sources = Object.keys(SHABBAT_SOURCES).map((key) => {
      const src = SHABBAT_SOURCES[key];
      if (key === 'mishkan' && bulletin && bulletin.cities) {
        // ערכים מהגיליון עצמו — מדויקים, כולל עמודת רבנו תם
        const rows = SHABBAT_CITIES.map(([name]) => {
          const b = bulletin.cities[name] || {};
          return {
            city: name,
            candle: b.candle || '--:--',
            candle40: name === 'ירושלים' ? (bulletin.forty || null) : null,
            exit: b.exit || '--:--',
            rt: b.rt || '--:--'
          };
        });
        return {
          id: src.id, label: src.label, mode: 'bulletin', issue: bulletin.issue,
          note: 'הזמנים הם כפי שפורסמו בגיליון משכן שילה מספר ' + bulletin.issue + ' — לא חישוב של האתר.',
          modeLabel: 'מהגיליון עצמו · גיליון ' + bulletin.issue,
          showRt: true, links: src.links || [], rows
        };
      }
      const rows = SHABBAT_CITIES.map(([name, lat, lon, elev]) => {
        const adj = (src.useElev && elev) ? 0.0347 * Math.sqrt(elev) : 0;   // תיקון גובה לשקיעה (רק במקור שמחשב כך)
        const sun = (d, zen, rise) => calcSunTimeUTCMinutes(base(d), lat, lon, zen, rise);
        const ss = sun(fri, 90.833 + adj, false);
        const exitM = sun(sat, 90 + src.exitDeg + adj, false);
        const rtM = sun(sat, 90 + src.rtDeg + adj, false);
        const bias = src.safeBias || { candle: 0, exit: 0 };
        const candleM = ss == null ? null : ss - (src.candle[name] || 18) - bias.candle;
        const c40 = src.candle40 && src.candle40[name] && ss != null ? ss - src.candle40[name] - bias.candle : null;
        return {
          city: name,
          candle: fmt(fri, candleM == null ? null : Math.round(candleM)),
          candle40: fmt(fri, c40 == null ? null : Math.round(c40)),
          exit: fmt(sat, exitM == null ? null : Math.round(exitM + bias.exit)),
          rt: fmt(sat, rtM == null ? null : Math.round(rtM))
        };
      });
      const computedNote = src.id === 'mishkan'
        ? src.note + ' הגיליון לשבוע זה טרם פורסם, ולכן הערכים מחושבים: ההדלקה מוקדמת ב־2 דקות והכניסה ליציאה מאוחרת ב־2 דקות מהחישוב, כדי לא להקדים את הכניסה ולא להקדים את היציאה מול מה שהגיליון יפרסם.'
        : src.note;
      return { id: src.id, label: src.label, mode: 'computed', note: computedNote,
        modeLabel: src.id === 'mishkan' ? 'מחושב — הגיליון טרם פורסם' : '',
        showRt: src.showRt !== false, links: src.links || [], rows };
    });
    const result = { fridayDate: ymdKey(fri), shabbatDate: ymdKey(sat), sources };
    if (shabbatCache.size > 12) shabbatCache.clear();
    shabbatCache.set(skey, result);
    return result;
  }

  // תאריך לועזי לתצוגה — תמיד לפי התאריך האמיתי, גם כשמחשבים לפי היום העברי
  function gregLabel(instant, tz) {
    try {
      return (instant || new Date()).toLocaleDateString('he-IL', {
        timeZone: tz || 'Asia/Jerusalem', day: 'numeric', month: 'long', year: 'numeric'
      });
    } catch (e) {
      return (instant || new Date()).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
    }
  }

  // ---- שעון קיץ / חורף ----
  const tzOffsetCache = new Map();
  function tzOffsetMinutes(date, tz) {
    const key = Math.round(date.getTime() / 3600000) + '|' + tz;
    const hit = tzOffsetCache.get(key);
    if (hit !== undefined) return hit;
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(date)) p[x.type] = x.value;
    const off = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) -
      date.getTime()) / 60000);
    if (tzOffsetCache.size > 4000) tzOffsetCache.clear();
    tzOffsetCache.set(key, off);
    return off;
  }
  const dstCache = new Map();
  function getDstInfo(date, tz) {
    const zone = tz || 'Asia/Jerusalem';
    const dkey = ymdKey(civilDateInTZ(date || new Date(), zone)) + '|' + zone;
    if (dstCache.has(dkey)) return dstCache.get(dkey);
    const res = computeDstInfo(date, zone);
    if (dstCache.size > 400) dstCache.clear();
    dstCache.set(dkey, res);
    return res;
  }
  function computeDstInfo(date, zone) {
    const now = date || new Date();
    const y = now.getUTCFullYear(), offset = tzOffsetMinutes(now, zone);
    const standard = Math.min(
      tzOffsetMinutes(new Date(Date.UTC(y, 0, 15, 12)), zone),
      tzOffsetMinutes(new Date(Date.UTC(y, 6, 15, 12)), zone));
    let lo = now.getTime(), hi = null;
    for (let t = lo + 6 * 3600000; t < lo + 370 * 86400000; t += 6 * 3600000) {
      if (tzOffsetMinutes(new Date(t), zone) !== offset) { hi = t; break; }
      lo = t;
    }
    let nextTransition = null;
    if (hi) {
      while (hi - lo > 60000) {
        const mid = lo + Math.floor((hi - lo) / 120000) * 60000;
        if (tzOffsetMinutes(new Date(mid), zone) === offset) lo = mid; else hi = mid;
      }
      nextTransition = new Date(hi);
    }
    const isDST = offset > standard;
    return {
      tz: zone, offsetMinutes: offset, isDST,
      label: isDST ? 'שעון קיץ' : 'שעון חורף',
      nextTransition,
      nextLabel: nextTransition
        ? new Intl.DateTimeFormat('he-IL', { timeZone: zone, day: 'numeric', month: 'long',
            hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(nextTransition)
        : ''
    };
  }

  function stripNikud(text) {
    if (!text) return '';
    return text.replace(/[\u0591-\u05C7]/g, '');
  }

  global.SiddurCalendar = {
    DEFAULT_LOCATION,
    getHalachicInfo,
    calculateZmanim,
    zmanimMap,
    getParasha,
    getDafYomi,
    getMoladim,
    moladFor,
    getShabbatTimes,
    getShabbatTable,
    gregLabel,
    getDstInfo,
    civilDateInTZ,
    formatInstant,
    formatOmerText,
    stripNikud
  };
})(typeof window !== 'undefined' ? window : globalThis);
