/**
 * סידורון חכם — מנוע לוח עברי, תוספות הלכתיות וזמני היום (Offline-First)
 * פועל במלואו בדפדפן ללא צורך בשרת או חיבור אינטרנט.
 */
(function (global) {
  'use strict';

  const CITIES = [
    { id: 'jerusalem', name: 'ירושלים', lat: 31.7683, lng: 35.2137, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'mukafim' },
    { id: 'telaviv', name: 'תל אביב - יפו', lat: 32.0853, lng: 34.7818, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'prazim' },
    { id: 'haifa', name: 'חיפה', lat: 32.7940, lng: 34.9896, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'prazim' },
    { id: 'beersheva', name: 'באר שבע', lat: 31.2529, lng: 34.7915, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'prazim' },
    { id: 'ashdod', name: 'אשדוד', lat: 31.8044, lng: 34.6553, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'prazim' },
    { id: 'netanya', name: 'נתניה', lat: 32.3215, lng: 34.8532, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'prazim' },
    { id: 'eilat', name: 'אילת', lat: 29.5577, lng: 34.9519, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'prazim' },
    { id: 'tzfat', name: 'צפת', lat: 32.9646, lng: 35.4960, tz: 'Asia/Jerusalem', isIsrael: true, purimDefault: 'prazim' },
    { id: 'ny', name: 'ניו יורק', lat: 40.7128, lng: -74.0060, tz: 'America/New_York', isIsrael: false, purimDefault: 'prazim' },
    { id: 'london', name: 'לונדון', lat: 51.5072, lng: -0.1276, tz: 'Europe/London', isIsrael: false, purimDefault: 'prazim' },
    { id: 'paris', name: 'פריז', lat: 48.8566, lng: 2.3522, tz: 'Europe/Paris', isIsrael: false, purimDefault: 'prazim' },
    { id: 'la', name: 'לוס אנג\'לס', lat: 34.0522, lng: -118.2437, tz: 'America/Los_Angeles', isIsrael: false, purimDefault: 'prazim' }
  ];

  const MONTH_HE_MAP = {
    'Tishrei': 'תשרי',
    'Heshvan': 'חשוון',
    'Kislev': 'כסלו',
    'Tevet': 'טבת',
    'Shevat': 'שבט',
    'Adar': 'אדר',
    'Adar I': 'אדר א׳',
    'Adar II': 'אדר ב׳',
    'Nisan': 'ניסן',
    'Iyar': 'אייר',
    'Sivan': 'סיוון',
    'Tamuz': 'תמוז',
    'Av': 'אב',
    'Elul': 'אלול'
  };

  const WEEKDAYS_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  // המרת מספר לגימטריה עברית (1-9999)
  function toGematriya(num) {
    if (!num || num <= 0) return '';
    let n = num;
    if (n >= 5000) n -= 5000;
    const hundreds = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];
    const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
    const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];

    let res = '';
    if (n >= 100) {
      res += hundreds[Math.floor(n / 100)];
      n %= 100;
    }
    if (n === 15) {
      res += 'טו';
    } else if (n === 16) {
      res += 'טז';
    } else {
      if (n >= 10) {
        res += tens[Math.floor(n / 10)];
        n %= 10;
      }
      res += ones[n];
    }

    if (res.length === 1) return res + '׳';
    if (res.length >= 2) return res.slice(0, -1) + '״' + res.slice(-1);
    return res;
  }

  // חישוב זמני זריחה ושקיעה לפי אלגוריתם NOAA
  function deg2rad(d) { return (d * Math.PI) / 180; }
  function rad2deg(r) { return (r * 180) / Math.PI; }

  function calcSunTimeUTC(date, lat, lng, isSunrise, zenithDeg) {
    const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const doy = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start.getTime()) / 86400000) + 1;
    const lngHour = lng / 15;
    const t = isSunrise ? doy + ((6 - lngHour) / 24) : doy + ((18 - lngHour) / 24);
    const M = (0.9856 * t) - 3.289;
    let L = M + (1.916 * Math.sin(deg2rad(M))) + (0.020 * Math.sin(deg2rad(2 * M))) + 282.634;
    L = ((L % 360) + 360) % 360;
    let RA = rad2deg(Math.atan(0.91764 * Math.tan(deg2rad(L))));
    RA = ((RA % 360) + 360) % 360;
    const Lquad = Math.floor(L / 90) * 90;
    const RAquad = Math.floor(RA / 90) * 90;
    RA = (RA + (Lquad - RAquad)) / 15;
    const sinDec = 0.39782 * Math.sin(deg2rad(L));
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH = (Math.cos(deg2rad(zenithDeg)) - (sinDec * Math.sin(deg2rad(lat)))) / (cosDec * Math.cos(deg2rad(lat)));
    if (cosH > 1 || cosH < -1) return null;
    let H = isSunrise ? 360 - rad2deg(Math.acos(cosH)) : rad2deg(Math.acos(cosH));
    H /= 15;
    const T = H + RA - (0.06571 * t) - 6.622;
    let UT = ((T - lngHour) % 24 + 24) % 24;
    const hours = Math.floor(UT);
    const minutes = Math.round((UT - hours) * 60);
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, 0));
  }

  function formatTimeInTZ(dateObj, tz) {
    if (!dateObj) return '--:--';
    try {
      return new Intl.DateTimeFormat('he-IL', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: tz
      }).format(dateObj);
    } catch {
      return dateObj.toTimeString().slice(0, 5);
    }
  }

  function getZmanim(date, city) {
    const c = city || CITIES[0];
    const sunrise = calcSunTimeUTC(date, c.lat, c.lng, true, 90.833);
    const sunset = calcSunTimeUTC(date, c.lat, c.lng, false, 90.833);
    const alot = calcSunTimeUTC(date, c.lat, c.lng, true, 106.1); // 16.1°
    const misheyakir = calcSunTimeUTC(date, c.lat, c.lng, true, 101.0); // 11°
    const tzeit = calcSunTimeUTC(date, c.lat, c.lng, false, 98.5); // 8.5°

    let shaahZmanit = 60 * 60 * 1000;
    let chatzot = null;
    let sofShemaGra = null;
    let sofTefilaGra = null;
    let minchaGedola = null;
    let minchaKetana = null;
    let plag = null;

    if (sunrise && sunset) {
      const dayLen = sunset.getTime() - sunrise.getTime();
      shaahZmanit = dayLen / 12;
      chatzot = new Date(sunrise.getTime() + dayLen / 2);
      sofShemaGra = new Date(sunrise.getTime() + shaahZmanit * 3);
      sofTefilaGra = new Date(sunrise.getTime() + shaahZmanit * 4);
      minchaGedola = new Date(sunrise.getTime() + shaahZmanit * 6.5);
      minchaKetana = new Date(sunrise.getTime() + shaahZmanit * 9.5);
      plag = new Date(sunrise.getTime() + shaahZmanit * 10.75);
    }

    return {
      city: c,
      raw: { alot, misheyakir, sunrise, sofShemaGra, sofTefilaGra, chatzot, minchaGedola, minchaKetana, plag, sunset, tzeit },
      formatted: {
        alot: formatTimeInTZ(alot, c.tz),
        misheyakir: formatTimeInTZ(misheyakir, c.tz),
        sunrise: formatTimeInTZ(sunrise, c.tz),
        sofShemaGra: formatTimeInTZ(sofShemaGra, c.tz),
        sofTefilaGra: formatTimeInTZ(sofTefilaGra, c.tz),
        chatzot: formatTimeInTZ(chatzot, c.tz),
        minchaGedola: formatTimeInTZ(minchaGedola, c.tz),
        minchaKetana: formatTimeInTZ(minchaKetana, c.tz),
        plag: formatTimeInTZ(plag, c.tz),
        sunset: formatTimeInTZ(sunset, c.tz),
        tzeit: formatTimeInTZ(tzeit, c.tz)
      }
    };
  }

  // חילוץ תאריך עברי באמצעות Intl המובנה בדפדפן
  function getHebrewDateParts(date) {
    try {
      const fmt = new Intl.DateTimeFormat('en-u-ca-hebrew', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      const parts = fmt.formatToParts(date);
      const day = parseInt(parts.find(p => p.type === 'day')?.value || '1', 10);
      const monthRaw = parts.find(p => p.type === 'month')?.value || 'Tishrei';
      const year = parseInt(parts.find(p => p.type === 'year')?.value || '5787', 10);
      return {
        day,
        monthRaw,
        monthHe: MONTH_HE_MAP[monthRaw] || monthRaw,
        year,
        weekdayIndex: date.getDay(),
        weekdayHe: WEEKDAYS_HE[date.getDay()],
        formatted: `${toGematriya(day)} ב${MONTH_HE_MAP[monthRaw] || monthRaw} ${toGematriya(year)}`
      };
    } catch {
      return {
        day: 1,
        monthRaw: 'Tishrei',
        monthHe: 'תשרי',
        year: 5787,
        weekdayIndex: date.getDay(),
        weekdayHe: WEEKDAYS_HE[date.getDay()],
        formatted: 'א׳ בתשרי תשפ״ז'
      };
    }
  }

  // בדיקה האם יש ימי כסלו 29 או 30 כדי לזהות סיום חנוכה
  function getDaysInHebrewMonth(year, monthRaw, refDate) {
    // מחפשים את א' בחודש הנוכחי ומוסיפים 29 יום כדי לבדוק אם עדיין באותו חודש
    const d = new Date(refDate.getTime());
    const current = getHebrewDateParts(d);
    const diffTo30 = 30 - current.day;
    const testDate = new Date(d.getTime() + diffTo30 * 86400000);
    const testParts = getHebrewDateParts(testDate);
    return testParts.monthRaw === monthRaw ? 30 : 29;
  }

  function isLeapYear(year) {
    return ((7 * year + 1) % 19) < 7;
  }

  // חישוב מספר ספירת העומר
  function getOmerDay(hebrewParts) {
    const { monthRaw, day } = hebrewParts;
    if (monthRaw === 'Nisan' && day >= 16) {
      return day - 15; // 1..15
    }
    if (monthRaw === 'Iyar') {
      return 15 + day; // 16..44
    }
    if (monthRaw === 'Sivan' && day <= 5) {
      return 44 + day; // 45..49
    }
    return 0;
  }

  function formatOmerText(dayNum) {
    if (dayNum < 1 || dayNum > 49) return '';
    const weeks = Math.floor(dayNum / 7);
    const rem = dayNum % 7;
    let text = `הַיּוֹם ${dayNum} יוֹם`;
    if (dayNum === 1) text = 'הַיּוֹם יוֹם אֶחָד לָעֹמֶר';
    else if (dayNum <= 6) text = `הַיּוֹם ${dayNum} יָמִים לָעֹמֶר`;
    else if (dayNum === 7) text = 'הַיּוֹם שִׁבְעָה יָמִים, שֶׁהֵם שָׁבוּעַ אֶחָד לָעֹמֶר';
    else {
      const weeksTxt = weeks === 1 ? 'שָׁבוּעַ אֶחָד' : `${weeks} שָׁבוּעוֹת`;
      if (rem === 0) text = `הַיּוֹם ${dayNum} יוֹם, שֶׁהֵם ${weeksTxt} לָעֹמֶר`;
      else if (rem === 1) text = `הַיּוֹם ${dayNum} יוֹם, שֶׁהֵם ${weeksTxt} וְיוֹם אֶחָד לָעֹמֶר`;
      else text = `הַיּוֹם ${dayNum} יוֹם, שֶׁהֵם ${weeksTxt} וּ${rem} יָמִים לָעֹמֶר`;
    }
    return text;
  }

  /**
   * ניתוח כל התוספות ההלכתיות ליום נתון
   * options: { useSunset, cityId, purimMode, overrideDay, date }
   */
  function getHalachicContext(options) {
    const opts = options || {};
    const city = CITIES.find(c => c.id === opts.cityId) || CITIES[0];
    const now = opts.date ? new Date(opts.date) : new Date();
    const zmanim = getZmanim(now, city);

    let effectiveDate = new Date(now);
    let afterSunset = false;
    if (opts.useSunset !== false && zmanim.raw.sunset && now.getTime() >= zmanim.raw.sunset.getTime()) {
      effectiveDate = new Date(now.getTime() + 86400000);
      afterSunset = true;
    }

    const h = getHebrewDateParts(effectiveDate);
    const wd = h.weekdayIndex; // 0=ראשון, 6=שבת
    const { monthRaw, day, year } = h;
    const leap = isLeapYear(year);
    const kislevDays = monthRaw === 'Tevet' || monthRaw === 'Kislev' ? getDaysInHebrewMonth(year, 'Kislev', effectiveDate) : 30;
    const isAdarPurimMonth = leap ? monthRaw === 'Adar II' : monthRaw === 'Adar';

    // דגלי תוספות בסיסיים
    let isShabbat = wd === 6;
    let isRoshChodesh = (day === 1 || day === 30);
    let isChanukah = false;
    if (monthRaw === 'Kislev' && day >= 25) isChanukah = true;
    if (monthRaw === 'Tevet' && ((kislevDays === 30 && day <= 2) || (kislevDays === 29 && day <= 3))) isChanukah = true;

    const purimMode = opts.purimMode || city.purimDefault || 'prazim';
    let isPurim = false;
    if (isAdarPurimMonth) {
      if (purimMode === 'prazim' && day === 14) isPurim = true;
      else if (purimMode === 'mukafim' && day === 15) isPurim = true;
      else if (purimMode === 'both' && (day === 14 || day === 15)) isPurim = true;
    }

    let isFastDay = false;
    let fastName = '';
    if (monthRaw === 'Tishrei' && ((day === 3 && wd !== 6) || (day === 4 && wd === 0))) { isFastDay = true; fastName = 'צום גדליה'; }
    else if (monthRaw === 'Tevet' && day === 10) { isFastDay = true; fastName = 'עשרה בטבת'; }
    else if (isAdarPurimMonth && ((day === 13 && wd !== 6) || (day === 11 && wd === 4))) { isFastDay = true; fastName = 'תענית אסתר'; }
    else if (monthRaw === 'Tamuz' && ((day === 17 && wd !== 6) || (day === 18 && wd === 0))) { isFastDay = true; fastName = 'י״ז בתמוז'; }
    else if (monthRaw === 'Av' && ((day === 9 && wd !== 6) || (day === 10 && wd === 0))) { isFastDay = true; fastName = 'ט׳ באב'; }

    let isAseretYemeiTeshuva = (monthRaw === 'Tishrei' && day >= 3 && day <= 10);
    let isCholHaMoedPesach = (monthRaw === 'Nisan' && day >= 16 && day <= 20);
    let isCholHaMoedSukkot = (monthRaw === 'Tishrei' && day >= 16 && day <= 21);

    // גשם / טל
    let isMashivHaruach = false;
    if (monthRaw === 'Tishrei' && day >= 22) isMashivHaruach = true;
    else if (['Heshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Adar I', 'Adar II'].includes(monthRaw)) isMashivHaruach = true;
    else if (monthRaw === 'Nisan' && day <= 14) isMashivHaruach = true;

    let isTalUMatar = false;
    if (city.isIsrael) {
      if ((monthRaw === 'Heshvan' && day >= 7) || ['Kislev', 'Tevet', 'Shevat', 'Adar', 'Adar I', 'Adar II'].includes(monthRaw) || (monthRaw === 'Nisan' && day <= 14)) {
        isTalUMatar = true;
      }
    } else {
      const m = effectiveDate.getMonth() + 1;
      const d = effectiveDate.getDate();
      if ((m === 12 && d >= 5) || m === 1 || m === 2 || m === 3 || (monthRaw === 'Nisan' && day <= 14)) {
        isTalUMatar = true;
      }
    }

    let isLDavid = (monthRaw === 'Elul') || (monthRaw === 'Tishrei' && day <= 22);
    let omerDay = getOmerDay(h);

    // דריסה ידנית (תצוגה מקדימה)
    const ov = opts.overrideDay || 'auto';
    if (ov !== 'auto') {
      isShabbat = false;
      isRoshChodesh = false;
      isChanukah = false;
      isPurim = false;
      isFastDay = false;
      fastName = '';
      isAseretYemeiTeshuva = false;
      isCholHaMoedPesach = false;
      isCholHaMoedSukkot = false;

      if (ov === 'rosh_chodesh') isRoshChodesh = true;
      else if (ov === 'fast') { isFastDay = true; fastName = 'יום צום'; }
      else if (ov === 'chanukah') isChanukah = true;
      else if (ov === 'purim') isPurim = true;
      else if (ov === 'teshuva') { isAseretYemeiTeshuva = true; isMashivHaruach = false; isTalUMatar = false; }
      else if (ov === 'pesach_ch') { isCholHaMoedPesach = true; isMashivHaruach = false; isTalUMatar = false; }
      else if (ov === 'sukkot_ch') { isCholHaMoedSukkot = true; isMashivHaruach = false; isTalUMatar = false; }
      else if (ov === 'winter') { isMashivHaruach = true; isTalUMatar = true; }
      else if (ov === 'summer') { isMashivHaruach = false; isTalUMatar = false; }
    }

    const isYaalehVeyavo = isRoshChodesh || isCholHaMoedPesach || isCholHaMoedSukkot;
    const yaalehHolidayLabel = isCholHaMoedPesach
      ? 'חַג הַמַּצּוֹת'
      : isCholHaMoedSukkot
        ? 'חַג הַסֻּכּוֹת'
        : 'רֹאשׁ הַחֹדֶשׁ';

    const skipTachanun = isShabbat || isRoshChodesh || isChanukah || isPurim || isCholHaMoedPesach || isCholHaMoedSukkot || monthRaw === 'Nisan';

    const badges = [];
    if (isRoshChodesh) badges.push({ key: 'rc', label: 'ראש חודש — יעלה ויבוא + הלל', color: 'gold' });
    if (isCholHaMoedPesach) badges.push({ key: 'chp', label: 'חול המועד פסח — יעלה ויבוא', color: 'gold' });
    if (isCholHaMoedSukkot) badges.push({ key: 'chs', label: 'חול המועד סוכות — יעלה ויבוא', color: 'gold' });
    if (isChanukah) badges.push({ key: 'ch', label: 'חנוכה — על הניסים + הלל', color: 'blue' });
    if (isPurim) badges.push({ key: 'pu', label: 'פורים — על הניסים', color: 'purple' });
    if (isFastDay) badges.push({ key: 'fast', label: `${fastName} — עננו`, color: 'red' });
    if (isAseretYemeiTeshuva) badges.push({ key: 'ayt', label: 'עשרת ימי תשובה — זכרנו / המלך הקדוש', color: 'amber' });
    if (isMashivHaruach) badges.push({ key: 'wind', label: 'משיב הרוח ומוריד הגשם', color: 'teal' });
    else badges.push({ key: 'dew', label: 'מוריד הטל', color: 'teal' });
    if (isTalUMatar) badges.push({ key: 'rain', label: 'ברך עלינו (טל ומטר)', color: 'teal' });
    else badges.push({ key: 'berach', label: 'ברכנו (קיץ)', color: 'teal' });
    if (omerDay > 0) badges.push({ key: 'omer', label: `ספירת העומר: יום ${omerDay}`, color: 'green' });
    if (isLDavid) badges.push({ key: 'ldavid', label: 'לדוד ה׳ אורי וישעי', color: 'slate' });
    if (skipTachanun) badges.push({ key: 'notach', label: 'ללא תחנון', color: 'slate' });

    return {
      now,
      effectiveDate,
      afterSunset,
      city,
      zmanim,
      hebrew: h,
      isShabbat,
      isRoshChodesh,
      isChanukah,
      isPurim,
      isFastDay,
      fastName,
      isAseretYemeiTeshuva,
      isCholHaMoedPesach,
      isCholHaMoedSukkot,
      isYaalehVeyavo,
      yaalehHolidayLabel,
      isMashivHaruach,
      isTalUMatar,
      isLDavid,
      omerDay,
      omerText: formatOmerText(omerDay),
      skipTachanun,
      overrideDay: ov,
      badges
    };
  }

  global.SiddurCalendar = {
    CITIES,
    toGematriya,
    getZmanim,
    getHebrewDateParts,
    getHalachicContext,
    formatOmerText
  };
})(window);
