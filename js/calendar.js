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

  function parseHebrewParts(date) {
    const fmt = new Intl.DateTimeFormat('en-US-u-ca-hebrew', {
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
      const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset);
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
        const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset);
        const p = parseHebrewParts(d);
        if (p.month === 'Kislev' && p.day === 25) return true;
      }
    }
    return false;
  }

  function getHalachicInfo(inputDate) {
    const date = inputDate ? new Date(inputDate.getFullYear(), inputDate.getMonth(), inputDate.getDate(), 12, 0, 0) : new Date();
    const h = parseHebrewParts(date);
    const dow = date.getDay(); // 0=Sun..6=Sat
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

    // Mashiv HaRuach (Winter: Shmini Atzeret 22 Tishri .. 15 Nisan)
    const isWinterGashem =
      (h.month === 'Tishri' && h.day >= 22) ||
      h.month === 'Heshvan' || h.month === 'Kislev' || h.month === 'Tevet' ||
      h.month === 'Shevat' || h.month === 'Adar' || h.month === 'Adar I' || h.month === 'Adar II' ||
      (h.month === 'Nisan' && h.day < 15);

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
      h.month === 'Nisan' || (h.month === 'Iyar' && h.day === 14) || (h.month === 'Iyar' && h.day === 18) ||
      (h.month === 'Sivan' && h.day <= 12) || isTishaBav || (h.month === 'Av' && h.day === 15) ||
      (h.month === 'Tishri' && h.day >= 9) || (h.month === 'Shevat' && h.day === 15) ||
      (h.month === 'Elul' && h.day === 29) || isPurimKatan || isLagBaOmer || isTuBiShvat || isPesachSheni || isErevYomKippur;

    const badges = [];
    badges.push({ label: isWinterGashem ? 'משיב הרוח ומוריד הגשם' : 'מוריד הטל', highlight: false });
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
      hebrew: h,
      formattedHebrew: `${WEEKDAYS_HE[dow]}, ${h.dayHe} ב${h.monthHe} ${h.yearHe}`,
      formattedGreg: date.toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' }),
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
      isPurim,
      isShushanPurim,
      isTaanit,
      isTishaBav,
      fastName,
      isWinterGashem,
      isTalUMatarIsrael,
      isYaalehVeYavo,
      yaalehLabel,
      omerDay,
      omerText: formatOmerText(omerDay),
      isHallelFull,
      isHallelHalf,
      isBirkatHalevana,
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

  function calculateZmanim(date, loc) {
    const location = loc || DEFAULT_LOCATION;
    const d = date || new Date();
    const tz = location.tz || 'Asia/Jerusalem';
    // Slight elevation adjustment for sunrise/sunset zenith
    const elevAdj = location.elev ? 0.0347 * Math.sqrt(Math.max(0, location.elev)) : 0;
    const sunrise = calcSunTimeUTCMinutes(d, location.lat, location.lon, 90.833 + elevAdj, true);
    const sunset = calcSunTimeUTCMinutes(d, location.lat, location.lon, 90.833 + elevAdj, false);
    const alos = calcSunTimeUTCMinutes(d, location.lat, location.lon, 106.1, true); // 16.1 deg
    const tzais = calcSunTimeUTCMinutes(d, location.lat, location.lon, 98.5, false); // 8.5 deg
    const shaah = (sunrise != null && sunset != null) ? (sunset - sunrise) / 12 : 60;
    const sofShemaGra = sunrise != null ? sunrise + shaah * 3 : null;
    const sofTefilaGra = sunrise != null ? sunrise + shaah * 4 : null;
    const chatzot = sunrise != null ? sunrise + shaah * 6 : null;
    const minchaGedola = sunrise != null ? sunrise + shaah * 6.5 : null;
    const plag = sunrise != null ? sunrise + shaah * 10.75 : null;

    return [
      { id: 'alos', name: 'עלות השחר', time: formatMinutesInTZ(d, alos, tz) },
      { id: 'sunrise', name: 'הנץ החמה', time: formatMinutesInTZ(d, sunrise, tz) },
      { id: 'shema', name: 'סוף ק"ש גר"א', time: formatMinutesInTZ(d, sofShemaGra, tz) },
      { id: 'tefila', name: 'סוף תפילה', time: formatMinutesInTZ(d, sofTefilaGra, tz) },
      { id: 'chatzot', name: 'חצות היום', time: formatMinutesInTZ(d, chatzot, tz) },
      { id: 'mincha', name: 'מנחה גדולה', time: formatMinutesInTZ(d, minchaGedola, tz) },
      { id: 'plag', name: 'פלג המנחה', time: formatMinutesInTZ(d, plag, tz) },
      { id: 'sunset', name: 'שקיעה', time: formatMinutesInTZ(d, sunset, tz) },
      { id: 'tzais', name: 'צאת הכוכבים', time: formatMinutesInTZ(d, tzais, tz) }
    ];
  }

  function stripNikud(text) {
    if (!text) return '';
    return text.replace(/[\u0591-\u05C7]/g, '');
  }

  global.SiddurCalendar = {
    DEFAULT_LOCATION,
    getHalachicInfo,
    calculateZmanim,
    formatOmerText,
    stripNikud
  };
})(typeof window !== 'undefined' ? window : globalThis);
