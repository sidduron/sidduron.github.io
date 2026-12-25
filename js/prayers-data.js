/**
 * סידורון חכם — מבנה סדר היום, נוסחים, חריצי תוספות ומיפוי למאגר Sefaria הפתוח.
 *
 * כל תפילה כוללת:
 *  - נוסח פתיחה תמציתי ומבנה לפי ארבעת הנוסחים (עדות המזרח, אשכנז, ספרד, תימני).
 *  - קישור ישיר ל-API של Sefaria לטעינת הנוסח המלא והמנוקד בלחיצת כפתור (ושמירה אוטומטית באופליין).
 *  - חריצי תוספות דינמיים ({{...}}) המוזרקים אוטומטית לפי מנוע הלוח העברי והשקיעה.
 */
(function (global) {
  'use strict';

  const NUSACHIM = [
    { id: 'edot', label: 'עדות המזרח', short: 'ע"מ', sefariaPrefix: 'Siddur Edot HaMizrach', desc: 'נוסח ספרדי / עדות המזרח' },
    { id: 'ashkenaz', label: 'אשכנז', short: 'אשכנז', sefariaPrefix: 'Siddur Ashkenaz', desc: 'נוסח אשכנז' },
    { id: 'sefard', label: 'ספרד', short: 'ספרד', sefariaPrefix: 'Siddur Sefard', desc: 'נוסח ספרד (חסידי / אר"י)' },
    { id: 'yemenite', label: 'תימני', short: 'תימני', sefariaPrefix: 'Siddur Edot HaMizrach', desc: 'נוסח תימני (בלדי / שאמי) — ניתן לערוך ולהתאים כל קטע' }
  ];

  // תוספות דינמיות הניתנות לעריכה מלאה על ידי המשתמש
  const ADDITIONS = {
    wind: {
      edot: 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם',
      ashkenaz: 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם',
      sefard: 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם',
      yemenite: 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם'
    },
    dew: {
      edot: 'מוֹרִיד הַטָּל',
      ashkenaz: '',
      sefard: 'מוֹרִיד הַטָּל',
      yemenite: 'מוֹרִיד הַטָּל'
    },
    rainReq: {
      edot: 'בָּרֵךְ עָלֵינוּ... וְתֵן טַל וּמָטָר לִבְרָכָה',
      ashkenaz: 'וְתֵן טַל וּמָטָר לִבְרָכָה',
      sefard: 'וְתֵן טַל וּמָטָר לִבְרָכָה',
      yemenite: 'בָּרֵךְ עָלֵינוּ... וְתֵן טַל וּמָטָר לִבְרָכָה'
    },
    summerReq: {
      edot: 'בָּרְכֵנוּ... וְתֵן בְּרָכָה',
      ashkenaz: 'וְתֵן בְּרָכָה',
      sefard: 'וְתֵן בְּרָכָה',
      yemenite: 'בָּרְכֵנוּ... וְתֵן בְּרָכָה'
    },
    yaalehLabel: 'יַעֲלֶה וְיָבֹא (לראש חודש / חול המועד — מופיע אוטומטית ברצה ובברכת המזון)',
    alHanisimChanukah: 'עַל הַנִּסִּים — חנוכה (בימי מתתיהו...)',
    alHanisimPurim: 'עַל הַנִּסִּים — פורים (בימי מרדכי ואסתר...)',
    anenu: 'עֲנֵנוּ בְּיוֹם צוֹם תַּעֲנִיתֵנוּ (שמע קולנו / חזרת הש״ץ)',
    aytNote: 'תוספות עשרת ימי תשובה: זָכְרֵנוּ לְחַיִּים • מִי כָמוֹךָ • הַמֶּלֶךְ הַקָּדוֹשׁ • הַמֶּלֶךְ הַמִּשְׁפָּט • וּכְתֹב לְחַיִּים • בְּסֵפֶר חַיִּים'
  };

  // שיר של יום (הפניה לפרקי תהילים)
  const SHIR_SHEL_YOM = [
    { day: 'יום ראשון', ref: 'Psalms 24', label: 'תהילים כ״ד (לְדָוִד מִזְמוֹר, לַה׳ הָאָרֶץ וּמְלוֹאָהּ)' },
    { day: 'יום שני', ref: 'Psalms 48', label: 'תהילים מ״ח (גָּדוֹל ה׳ וּמְהֻלָּל מְאֹד)' },
    { day: 'יום שלישי', ref: 'Psalms 82', label: 'תהילים פ״ב (אֱלֹהִים נִצָּב בַּעֲדַת אֵל)' },
    { day: 'יום רביעי', ref: 'Psalms 94', label: 'תהילים צ״ד (אֵל נְקָמוֹת ה׳)' },
    { day: 'יום חמישי', ref: 'Psalms 81', label: 'תהילים פ״א (הַרְנִינוּ לֵאלֹהִים עוּזֵּנוּ)' },
    { day: 'יום שישי', ref: 'Psalms 93', label: 'תהילים צ״ג (ה׳ מָלָךְ גֵּאוּת לָבֵשׁ)' },
    { day: 'יום שבת', ref: 'Psalms 92', label: 'תהילים צ״ב (מִזְמוֹר שִׁיר לְיוֹם הַשַּׁבָּת)' }
  ];

  // קטגוריות סדר היום
  const CATEGORIES = [
    { id: 'morning', label: 'השכמה וברכות', icon: '🌅' },
    { id: 'shacharit', label: 'שחרית', icon: '☀️' },
    { id: 'mincha', label: 'מנחה', icon: '🌤️' },
    { id: 'arvit', label: 'ערבית', icon: '🌙' },
    { id: 'berachot', label: 'ברכות היום', icon: '🍞' },
    { id: 'special', label: 'מועדים ותוספות', icon: '✨' },
    { id: 'custom', label: 'תפילות אישיות', icon: '📝' }
  ];

  // רשימת התפילות המסודרת לפי סדר היום
  const PRAYERS = [
    // ===== השכמה וברכות =====
    {
      id: 'modeh_ani',
      category: 'morning',
      title: 'מודה אני',
      subtitle: 'עם הקיצה בבוקר',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Preparatory Prayers, Modeh Ani',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Modeh Ani',
        sefard: 'Siddur Sefard, Upon Arising, Modeh Ani',
        yemenite: 'Siddur Edot HaMizrach, Preparatory Prayers, Modeh Ani'
      },
      content: {
        edot: 'מוֹדֶה אֲנִי לְפָנֶיךָ מֶלֶךְ חַי וְקַיָּם, שֶׁהֶחֱזַרְתָּ בִּי נִשְׁמָתִי בְּחֶמְלָה, רַבָּה אֱמוּנָתֶךָ.\n\n[לחץ על "טען טקסט מלא" לטעינה אוטומטית מהמאגר או ערוך לפי נוסח עדות המזרח שלך]',
        ashkenaz: 'מוֹדֶה אֲנִי לְפָנֶיךָ מֶלֶךְ חַי וְקַיָּם, שֶׁהֶחֱזַרְתָּ בִּי נִשְׁמָתִי בְּחֶמְלָה, רַבָּה אֱמוּנָתֶךָ.\n\n[ניתן לטעון את הנוסח המלא מ-Sefaria או לערוך ישירות בעורך]',
        sefard: 'מוֹדֶה אֲנִי לְפָנֶיךָ מֶלֶךְ חַי וְקַיָּם, שֶׁהֶחֱזַרְתָּ בִּי נִשְׁמָתִי בְּחֶמְלָה, רַבָּה אֱמוּנָתֶךָ.\n\n[ניתן לטעון את הנוסח המלא מ-Sefaria או לערוך ישירות בעורך]',
        yemenite: 'מוֹדֶה אֲנִי לְפָנֶיךָ מֶלֶךְ חַי וְקַיָּם, שֶׁהֶחֱזַרְתָּ בִּי נִשְׁמָתִי בְּחֶמְלָה, רַבָּה אֱמוּנָתֶךָ.\n\n[נוסח תימני: ניתן לערוך ולהתאים בלדי / שאמי בעורך הפנימי]'
      }
    },
    {
      id: 'birkot_hashachar',
      category: 'morning',
      title: 'ברכות השחר',
      subtitle: 'נטילת ידיים, אשר יצר, אלהי נשמה וברכות השחר',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Preparatory Prayers, Morning Blessings',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Morning Blessings',
        sefard: 'Siddur Sefard, Weekday Shacharit, Morning Blessings',
        yemenite: 'Siddur Edot HaMizrach, Preparatory Prayers, Morning Blessings'
      },
      content: {
        edot: 'סדר ברכות השחר (נוסח עדות המזרח):\n• על נטילת ידיים\n• אשר יצר\n• אלהי נשמה\n• ברכות השחר\n• ברכות התורה ופרשת ברכת כהנים\n\n[לחץ על "טען טקסט מלא" להצגת הטקסט המנוקד המלא מ-Sefaria]',
        ashkenaz: 'סדר ברכות השחר (נוסח אשכנז):\n• על נטילת ידיים\n• אשר יצר\n• אלהי נשמה\n• ברכות השחר\n• ברכות התורה\n\n[לחץ על "טען טקסט מלא" להצגת הטקסט המנוקד המלא מ-Sefaria]',
        sefard: 'סדר ברכות השחר (נוסח ספרד):\n• על נטילת ידיים\n• אשר יצר\n• אלהי נשמה\n• ברכות השחר\n• ברכות התורה\n\n[לחץ על "טען טקסט מלא" להצגת הטקסט המנוקד המלא מ-Sefaria]',
        yemenite: 'סדר ברכות השחר (נוסח תימני — בלדי / שאמי):\n• על נטילת ידיים\n• אשר יצר\n• אלהי נשמה\n• ברכות השחר וברכות התורה\n\n[לחץ על "טען טקסט מלא" או הדבק את נוסח התכלאל בעורך]'
      }
    },
    {
      id: 'birkot_hatorah',
      category: 'morning',
      title: 'ברכות התורה',
      subtitle: 'קודם לימוד תורה בבוקר',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Preparatory Prayers, Torah Blessings',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Torah Blessings',
        sefard: 'Siddur Sefard, Weekday Shacharit, Blessings on Torah',
        yemenite: 'Siddur Edot HaMizrach, Preparatory Prayers, Torah Blessings'
      },
      content: {
        edot: 'ברכות התורה ופרשת ברכת כהנים.\n[לחץ על "טען טקסט מלא" להצגת הנוסח המלא והמנוקד]',
        ashkenaz: 'ברכות התורה ופרשת ברכת כהנים.\n[לחץ על "טען טקסט מלא" להצגת הנוסח המלא והמנוקד]',
        sefard: 'ברכות התורה ופרשת ברכת כהנים.\n[לחץ על "טען טקסט מלא" להצגת הנוסח המלא והמנוקד]',
        yemenite: 'ברכות התורה.\n[לחץ על "טען טקסט מלא" או ערוך לנוסח תימני מדויק]'
      }
    },

    // ===== שחרית =====
    {
      id: 'shacharit_pesukei',
      category: 'shacharit',
      title: 'פסוקי דזמרה',
      subtitle: 'הודו, ברוך שאמר, אשרי וישתבח',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Weekday Shacharit, Pesukei D\'Zimra',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Pesukei D\'Zimra',
        sefard: 'Siddur Sefard, Weekday Shacharit, Hodu',
        yemenite: 'Siddur Edot HaMizrach, Weekday Shacharit, Pesukei D\'Zimra'
      },
      content: {
        edot: 'סדר פסוקי דזמרה (עדות המזרח):\n1. הוֹדוּ לַה׳ קִרְאוּ בִשְׁמוֹ\n2. בָּרוּךְ שֶׁאָמַר\n3. מִזְמוֹר לְתוֹדָה • אַשְׁרֵי (תהילים קמ״ה)\n4. הַלְלוּיָהּ (קמ״ו–ק״נ)\n5. וַיְבָרֶךְ דָּוִיד • אָז יָשִׁיר\n6. יִשְׁתַּבַּח\n\n[לחץ על "טען טקסט מלא" להצגת כל המזמורים מנוקדים מ-Sefaria]',
        ashkenaz: 'סדר פסוקי דזמרה (אשכנז):\n1. בָּרוּךְ שֶׁאָמַר\n2. הוֹדוּ לַה׳\n3. מִזְמוֹר לְתוֹדָה • אַשְׁרֵי\n4. הַלְלוּיָהּ (קמ״ו–ק״נ)\n5. וַיְבָרֶךְ דָּוִיד • אָז יָשִׁיר\n6. יִשְׁתַּבַּח\n\n[לחץ על "טען טקסט מלא" להצגת הטקסט המלא מ-Sefaria]',
        sefard: 'סדר פסוקי דזמרה (ספרד):\n1. הוֹדוּ לַה׳\n2. בָּרוּךְ שֶׁאָמַר\n3. מִזְמוֹר לְתוֹדָה • אַשְׁרֵי\n4. הַלְלוּיָהּ (קמ״ו–ק״נ)\n5. וַיְבָרֶךְ דָּוִיד • אָז יָשִׁיר\n6. יִשְׁתַּבַּח\n\n[לחץ על "טען טקסט מלא" להצגת הטקסט המלא מ-Sefaria]',
        yemenite: 'סדר פסוקי דזמרה (תימני):\n• בָּרוּךְ שֶׁאָמַר\n• אַשְׁרֵי וּמִזְמוֹרֵי הַלֵּל\n• אָז יָשִׁיר וְיִשְׁתַּבַּח\n\n[לחץ על "טען טקסט מלא" או ערוך לפי נוסח בלדי / שאמי]'
      }
    },
    {
      id: 'shacharit_shema',
      category: 'shacharit',
      title: 'ברכות וקריאת שמע',
      subtitle: 'יוצר אור, אהבת עולם / אהבה רבה וג׳ פרשיות',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Weekday Shacharit, The Shema',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Blessings of the Shema',
        sefard: 'Siddur Sefard, Weekday Shacharit, The Shema',
        yemenite: 'Siddur Edot HaMizrach, Weekday Shacharit, The Shema'
      },
      content: {
        edot: 'סדר ברכות וקריאת שמע (שחרית):\n• בָּרְכוּ אֶת ה׳ הַמְבֹרָךְ\n• יוֹצֵר אוֹר (וקדושת יוצר)\n• אַהֲבַת עוֹלָם\n• שְׁמַע יִשְׂרָאֵל (ג׳ פרשיות)\n• אֱמֶת וְיַצִּיב • גָּאַל יִשְׂרָאֵל\n\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המנוקד המלא]',
        ashkenaz: 'סדר ברכות וקריאת שמע (שחרית — אשכנז):\n• בָּרְכוּ אֶת ה׳ הַמְבֹרָךְ\n• יוֹצֵר אוֹר\n• אַהֲבָה רַבָּה\n• שְׁמַע יִשְׂרָאֵל (ג׳ פרשיות)\n• אֱמֶת וְיַצִּיב • גָּאַל יִשְׂרָאֵל\n\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המנוקד המלא]',
        sefard: 'סדר ברכות וקריאת שמע (שחרית — ספרד):\n• בָּרְכוּ אֶת ה׳ הַמְבֹרָךְ\n• יוֹצֵר אוֹר\n• אַהֲבַת עוֹלָם\n• שְׁמַע יִשְׂרָאֵל (ג׳ פרשיות)\n• אֱמֶת וְיַצִּיב • גָּאַל יִשְׂרָאֵל\n\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המנוקד המלא]',
        yemenite: 'סדר ברכות וקריאת שמע (שחרית — תימני):\n• בָּרְכוּ • יוֹצֵר אוֹר • אַהֲבַת עוֹלָם • שְׁמַע • אֱמֶת וְיַצִּיב\n\n[לחץ על "טען טקסט מלא" או ערוך לנוסח תימני]'
      }
    },
    {
      id: 'shacharit_amidah',
      category: 'shacharit',
      title: 'תפילת עמידה (שחרית)',
      subtitle: 'שמונה עשרה — כולל כל התוספות הדינמיות של היום',
      hasDynamicTags: true,
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Weekday Shacharit, Amida',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Amidah',
        sefard: 'Siddur Sefard, Weekday Shacharit, Amidah',
        yemenite: 'Siddur Edot HaMizrach, Weekday Shacharit, Amida'
      },
      content: {
        edot: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nמבנה י״ט הברכות (עמידת שחרית — עדות המזרח):\n1. אָבוֹת {{AYT_ZACHRENU}}\n2. גְּבוּרוֹת — {{SEASON_WIND_DEW}} {{AYT_MI_CHAMOCHA}}\n3. קְדֻשַּׁת הַשֵּׁם — {{AYT_HAMELECH_HAKADOSH}}\n4. בִּינָה • 5. תְּשׁוּבָה • 6. סְלִיחָה • 7. גְּאֻלָּה • 8. רְפוּאָה\n9. בִּרְכַּת הַשָּׁנִים — {{SEASON_RAIN}}\n10. קִבּוּץ גָּלֻיּוֹת • 11. דִּין {{AYT_HAMELECH_HAMISHPAT}} • 12. בִּרְכַּת הַמִּינִים • 13. צַדִּיקִים • 14. בִּנְיַן יְרוּשָׁלַיִם • 15. מַלְכוּת בֵּית דָּוִד\n16. שְׁמַע קוֹלֵנוּ {{FAST_ANENU}}\n17. רְצֵה {{YAALEH_VEYAVO}}\n18. מוֹדִים {{AL_HANISIM}} {{AYT_UCHTOV}}\n19. שִׂים שָׁלוֹם {{AYT_BESEFER}}\n\n[לחץ על "טען טקסט מלא" להורדת הנוסח המנוקד המלא מ-Sefaria ושמירה באופליין]',
        ashkenaz: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nמבנה י״ט הברכות (עמידת שחרית — אשכנז):\n1. אָבוֹת {{AYT_ZACHRENU}}\n2. גְּבוּרוֹת — {{SEASON_WIND_DEW}} {{AYT_MI_CHAMOCHA}}\n3. קְדֻשַּׁת הַשֵּׁם — {{AYT_HAMELECH_HAKADOSH}}\n4–8. בִּינָה • תְּשׁוּבָה • סְלִיחָה • גְּאֻלָּה • רְפוּאָה\n9. בָּרֵךְ עָלֵינוּ — {{SEASON_RAIN}}\n10–15. קִבּוּץ גָּלֻיּוֹת • הָשִׁיבָה {{AYT_HAMELECH_HAMISHPAT}} • וְלַמַּלְשִׁינִים • צַדִּיקִים • יְרוּשָׁלַיִם • אֶת צֶמַח דָּוִד\n16. שְׁמַע קוֹלֵנוּ {{FAST_ANENU}}\n17. רְצֵה {{YAALEH_VEYAVO}}\n18. מוֹדִים {{AL_HANISIM}} {{AYT_UCHTOV}}\n19. שִׂים שָׁלוֹם {{AYT_BESEFER}}\n\n[לחץ על "טען טקסט מלא" להורדת הנוסח המנוקד המלא מ-Sefaria]',
        sefard: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nמבנה י״ט הברכות (עמידת שחרית — ספרד):\n1. אָבוֹת {{AYT_ZACHRENU}}\n2. גְּבוּרוֹת — {{SEASON_WIND_DEW}} {{AYT_MI_CHAMOCHA}}\n3. קְדֻשַּׁת הַשֵּׁם — {{AYT_HAMELECH_HAKADOSH}}\n4–8. בִּינָה • תְּשׁוּבָה • סְלִיחָה • גְּאֻלָּה • רְפוּאָה\n9. בָּרֵךְ עָלֵינוּ — {{SEASON_RAIN}}\n10–15. קִבּוּץ גָּלֻיּוֹת • דִּין {{AYT_HAMELECH_HAMISHPAT}} • וְלַמַּלְשִׁינִים • צַדִּיקִים • יְרוּשָׁלַיִם • בֵּית דָּוִד\n16. שְׁמַע קוֹלֵנוּ {{FAST_ANENU}}\n17. רְצֵה {{YAALEH_VEYAVO}}\n18. מוֹדִים {{AL_HANISIM}} {{AYT_UCHTOV}}\n19. שִׂים שָׁלוֹם {{AYT_BESEFER}}\n\n[לחץ על "טען טקסט מלא" להורדת הנוסח המנוקד המלא מ-Sefaria]',
        yemenite: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nמבנה י״ט הברכות (עמידת שחרית — תימני):\n1. אָבוֹת {{AYT_ZACHRENU}}\n2. גְּבוּרוֹת — {{SEASON_WIND_DEW}} {{AYT_MI_CHAMOCHA}}\n3. קְדֻשַּׁת הַשֵּׁם — {{AYT_HAMELECH_HAKADOSH}}\n9. בִּרְכַּת הַשָּׁנִים — {{SEASON_RAIN}}\n16. שְׁמַע קוֹלֵנוּ {{FAST_ANENU}}\n17. רְצֵה {{YAALEH_VEYAVO}}\n18. מוֹדִים {{AL_HANISIM}} {{AYT_UCHTOV}}\n19. שִׂים שָׁלוֹם {{AYT_BESEFER}}\n\n[ניתן לערוך או להדביק נוסח תכלאל בלדי/שאמי בעורך]'
      }
    },
    {
      id: 'shacharit_tachanun',
      category: 'shacharit',
      title: 'וידוי ותחנון',
      subtitle: 'נפילת אפיים (מדולג אוטומטית בימים ללא תחנון)',
      hasDynamicTags: true,
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Weekday Shacharit, Vidui',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Tachanun',
        sefard: 'Siddur Sefard, Weekday Shacharit, Tachanun',
        yemenite: 'Siddur Edot HaMizrach, Weekday Shacharit, Vidui'
      },
      content: {
        edot: '{{TACHANUN_STATUS}}\n\n[לחץ על "טען טקסט מלא" לטעינת נוסח הווידוי והתחנון המלא מ-Sefaria]',
        ashkenaz: '{{TACHANUN_STATUS}}\n\n[לחץ על "טען טקסט מלא" לטעינת נוסח התחנון המלא מ-Sefaria]',
        sefard: '{{TACHANUN_STATUS}}\n\n[לחץ על "טען טקסט מלא" לטעינת נוסח התחנון המלא מ-Sefaria]',
        yemenite: '{{TACHANUN_STATUS}}\n\n[ניתן לערוך לנוסח תימני מלא]'
      }
    },
    {
      id: 'shacharit_ending',
      category: 'shacharit',
      title: 'אשרי, ובא לציון, שיר של יום ועלינו',
      subtitle: 'סיום שחרית — כולל זיהוי אוטומטי של שיר של יום',
      hasDynamicTags: true,
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Weekday Shacharit, Alenu',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Shacharit, Concluding Prayers, Aleinu',
        sefard: 'Siddur Sefard, Weekday Shacharit, Aleinu',
        yemenite: 'Siddur Edot HaMizrach, Weekday Shacharit, Alenu'
      },
      content: {
        edot: '• אַשְׁרֵי יוֹשְׁבֵי בֵיתֶךָ\n• וּבָא לְצִיּוֹן גּוֹאֵל\n• שִׁיר שֶׁל יוֹם: {{SHIR_SHEL_YOM}}\n• {{LDAVID_NOTE}}\n• עָלֵינוּ לְשַׁבֵּחַ\n\n[לחץ על "טען טקסט מלא" להצגת עלינו לשבח מנוקד]',
        ashkenaz: '• אַשְׁרֵי • וּבָא לְצִיּוֹן\n• שִׁיר שֶׁל יוֹם: {{SHIR_SHEL_YOM}}\n• {{LDAVID_NOTE}}\n• עָלֵינוּ לְשַׁבֵּחַ\n\n[לחץ על "טען טקסט מלא" להצגת עלינו לשבח מנוקד]',
        sefard: '• אַשְׁרֵי • וּבָא לְצִיּוֹן\n• שִׁיר שֶׁל יוֹם: {{SHIR_SHEL_YOM}}\n• {{LDAVID_NOTE}}\n• עָלֵינוּ לְשַׁבֵּחַ\n\n[לחץ על "טען טקסט מלא" להצגת עלינו לשבח מנוקד]',
        yemenite: '• שִׁיר שֶׁל יוֹם: {{SHIR_SHEL_YOM}}\n• {{LDAVID_NOTE}}\n• עָלֵינוּ לְשַׁבֵּחַ'
      }
    },

    // ===== מנחה =====
    {
      id: 'mincha_amidah',
      category: 'mincha',
      title: 'תפילת מנחה',
      subtitle: 'אשרי, עמידה, תחנון ועלינו (עם תוספות אוטומטיות)',
      hasDynamicTags: true,
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Weekday Mincha, Amida',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Minchah, Amidah',
        sefard: 'Siddur Sefard, Weekday Mincha, Amidah',
        yemenite: 'Siddur Edot HaMizrach, Weekday Mincha, Amida'
      },
      content: {
        edot: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת מנחה (עדות המזרח):\n• פִּטּוּם הַקְּטֹרֶת / אַשְׁרֵי\n• עֲמִידַת מִנְחָה — {{SEASON_WIND_DEW}} | {{SEASON_RAIN}} {{FAST_ANENU}} {{YAALEH_VEYAVO}} {{AL_HANISIM}}\n• {{TACHANUN_STATUS}}\n• עָלֵינוּ לְשַׁבֵּחַ\n\n[לחץ על "טען טקסט מלא" להורדת עמידת מנחה מנוקדת מ-Sefaria]',
        ashkenaz: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת מנחה (אשכנז):\n• אַשְׁרֵי\n• עֲמִידַת מִנְחָה — {{SEASON_WIND_DEW}} | {{SEASON_RAIN}} {{FAST_ANENU}} {{YAALEH_VEYAVO}} {{AL_HANISIM}}\n• {{TACHANUN_STATUS}}\n• עָלֵינוּ לְשַׁבֵּחַ',
        sefard: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת מנחה (ספרד):\n• אַשְׁרֵי\n• עֲמִידַת מִנְחָה — {{SEASON_WIND_DEW}} | {{SEASON_RAIN}} {{FAST_ANENU}} {{YAALEH_VEYAVO}} {{AL_HANISIM}}\n• {{TACHANUN_STATUS}}\n• עָלֵינוּ לְשַׁבֵּחַ',
        yemenite: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת מנחה (תימני):\n• אַשְׁרֵי • עֲמִידַת מִנְחָה — {{SEASON_WIND_DEW}} | {{SEASON_RAIN}} {{FAST_ANENU}} {{YAALEH_VEYAVO}} {{AL_HANISIM}} • עָלֵינוּ'
      }
    },

    // ===== ערבית =====
    {
      id: 'arvit_full',
      category: 'arvit',
      title: 'תפילת ערבית',
      subtitle: 'ברכו, קריאת שמע, עמידה, ספירת העומר ועלינו',
      hasDynamicTags: true,
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Weekday Arvit, Amidah',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Maariv, Amidah',
        sefard: 'Siddur Sefard, Weekday Maariv, Amidah',
        yemenite: 'Siddur Edot HaMizrach, Weekday Arvit, Amidah'
      },
      content: {
        edot: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת ערבית (עדות המזרח):\n• שִׁיר לַמַּעֲלוֹת • וְהוּא רַחוּם • בָּרְכוּ\n• בִּרְכוֹת קְרִיאַת שְׁמַע וְג׳ פָּרָשִׁיּוֹת\n• עֲמִידַת עַרְבִית — {{SEASON_WIND_DEW}} | {{SEASON_RAIN}} {{YAALEH_VEYAVO}} {{AL_HANISIM}}\n• {{OMER_BLOCK}}\n• עָלֵינוּ לְשַׁבֵּחַ\n\n[לחץ על "טען טקסט מלא" להורדת עמידת ערבית מ-Sefaria]',
        ashkenaz: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת ערבית (אשכנז):\n• וְהוּא רַחוּם • בָּרְכוּ\n• בִּרְכוֹת קְרִיאַת שְׁמַע וְג׳ פָּרָשִׁיּוֹת\n• עֲמִידַת עַרְבִית — {{SEASON_WIND_DEW}} | {{SEASON_RAIN}} {{YAALEH_VEYAVO}} {{AL_HANISIM}}\n• {{OMER_BLOCK}}\n• עָלֵינוּ לְשַׁבֵּחַ',
        sefard: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת ערבית (ספרד):\n• וְהוּא רַחוּם • בָּרְכוּ\n• בִּרְכוֹת קְרִיאַת שְׁמַע וְג׳ פָּרָשִׁיּוֹת\n• עֲמִידַת עַרְבִית — {{SEASON_WIND_DEW}} | {{SEASON_RAIN}} {{YAALEH_VEYAVO}} {{AL_HANISIM}}\n• {{OMER_BLOCK}}\n• עָלֵינוּ לְשַׁבֵּחַ',
        yemenite: '{{DYNAMIC_AMIDAH_SUMMARY}}\n\nסדר תפילת ערבית (תימני):\n• בָּרְכוּ • בִּרְכוֹת קְרִיאַת שְׁמַע • עֲמִידָה\n• {{OMER_BLOCK}}\n• עָלֵינוּ לְשַׁבֵּחַ'
      }
    },

    // ===== ברכות היום =====
    {
      id: 'birkat_hamazon',
      category: 'berachot',
      title: 'ברכת המזון',
      subtitle: 'כולל תוספות יעלה ויבוא ועל הניסים בהתאם ליום',
      hasDynamicTags: true,
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Post Meal Blessing',
        ashkenaz: 'Siddur Ashkenaz, Berachot, Birkat HaMazon',
        sefard: 'Siddur Sefard, Birchat HaMazon, Birchat HaMazon',
        yemenite: 'Siddur Edot HaMizrach, Post Meal Blessing'
      },
      content: {
        edot: 'סדר ברכת המזון (עדות המזרח):\n1. שִׁיר הַמַּעֲלוֹת (בשוב ה׳) / עַל נַהֲרוֹת בָּבֶל\n2. זִמּוּן\n3. בִּרְכַּת הַזָּן • נוֹדֶה לְךָ {{AL_HANISIM}}\n4. רַחֵם (בונה ירושלים) {{YAALEH_VEYAVO}}\n5. הַטּוֹב וְהַמֵּטִיב • הָרַחֲמָן\n\n[לחץ על "טען טקסט מלא" לטעינת ברכת המזון המלאה והמנוקדת מ-Sefaria]',
        ashkenaz: 'סדר ברכת המזון (אשכנז):\n1. שִׁיר הַמַּעֲלוֹת • זִמּוּן\n2. הַזָּן • נוֹדֶה לְךָ {{AL_HANISIM}}\n3. רַחֵם {{YAALEH_VEYAVO}}\n4. הַטּוֹב וְהַמֵּטִיב • הָרַחֲמָן',
        sefard: 'סדר ברכת המזון (ספרד):\n1. שִׁיר הַמַּעֲלוֹת • זִמּוּן\n2. הַזָּן • נוֹדֶה לְךָ {{AL_HANISIM}}\n3. רַחֵם {{YAALEH_VEYAVO}}\n4. הַטּוֹב וְהַמֵּטִיב • הָרַחֲמָן',
        yemenite: 'סדר ברכת המזון (תימני):\n• {{AL_HANISIM}} {{YAALEH_VEYAVO}}\n[לחץ על "טען טקסט מלא" או הדבק את נוסח התימנים בעורך]'
      }
    },
    {
      id: 'meein_shalosh',
      category: 'berachot',
      title: 'ברכת מעין שלוש',
      subtitle: 'על המחיה, על הגפן ועל העץ',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Al Hamihya',
        ashkenaz: 'Siddur Ashkenaz, Berachot, Birkat Hanehenin, Al HaMichya',
        sefard: 'Siddur Sefard, Blessings, Me\'ein Shalosh',
        yemenite: 'Siddur Edot HaMizrach, Al Hamihya'
      },
      content: {
        edot: 'ברכת מעין שלוש (על המחיה / על הגפן / על העץ).\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        ashkenaz: 'ברכת מעין שלוש.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        sefard: 'ברכת מעין שלוש.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        yemenite: 'ברכת מעין שלוש.'
      }
    },
    {
      id: 'tefillat_haderech',
      category: 'berachot',
      title: 'תפילת הדרך',
      subtitle: 'ליציאה לדרך בינעירונית',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Assorted Blessings and Prayers, Traveler\'s Prayer',
        ashkenaz: 'Siddur Ashkenaz, Berachot, Tefillat HaDerech',
        sefard: 'Siddur Sefard, Blessings, Traveler\'s Prayer',
        yemenite: 'Siddur Edot HaMizrach, Assorted Blessings and Prayers, Traveler\'s Prayer'
      },
      content: {
        edot: 'יְהִי רָצוֹן מִלְּפָנֶיךָ ה׳ אֱלֹהֵינוּ וֵאלֹהֵי אֲבוֹתֵינוּ שֶׁתּוֹלִיכֵנוּ לְשָׁלוֹם...\n[לחץ על "טען טקסט מלא" לטעינת תפילת הדרך המלאה מ-Sefaria]',
        ashkenaz: 'יְהִי רָצוֹן מִלְּפָנֶיךָ ה׳ אֱלֹהֵינוּ וֵאלֹהֵי אֲבוֹתֵינוּ שֶׁתּוֹלִיכֵנוּ לְשָׁלוֹם...',
        sefard: 'יְהִי רָצוֹן מִלְּפָנֶיךָ ה׳ אֱלֹהֵינוּ וֵאלֹהֵי אֲבוֹתֵינוּ שֶׁתּוֹלִיכֵנוּ לְשָׁלוֹם...',
        yemenite: 'יְהִי רָצוֹן מִלְּפָנֶיךָ ה׳ אֱלֹהֵינוּ וֵאלֹהֵי אֲבוֹתֵינוּ שֶׁתּוֹלִיכֵנוּ לְשָׁלוֹם...'
      }
    },
    {
      id: 'shema_al_hamita',
      category: 'berachot',
      title: 'קריאת שמע שעל המיטה',
      subtitle: 'המפיל, קריאת שמע ותפילות שמירה ללילה',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Bedtime Shema',
        ashkenaz: 'Siddur Ashkenaz, Weekday, Maariv, Bedtime Shema',
        sefard: 'Siddur Sefard, Bedtime Shema',
        yemenite: 'Siddur Edot HaMizrach, Bedtime Shema'
      },
      content: {
        edot: 'סדר קריאת שמע שעל המיטה.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        ashkenaz: 'סדר קריאת שמע שעל המיטה.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        sefard: 'סדר קריאת שמע שעל המיטה.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        yemenite: 'סדר קריאת שמע שעל המיטה.'
      }
    },

    // ===== מועדים ותוספות =====
    {
      id: 'hallel',
      category: 'special',
      title: 'הלל (ראש חודש ומועדים)',
      subtitle: 'הלל שלם או חצי הלל לראש חודש וחנוכה',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Rosh Hodesh, Hallel',
        ashkenaz: 'Siddur Ashkenaz, Festivals, Rosh Chodesh, Hallel',
        sefard: 'Siddur Sefard, Rosh Chodesh, Hallel',
        yemenite: 'Siddur Edot HaMizrach, Rosh Hodesh, Hallel'
      },
      content: {
        edot: 'סדר הלל (תהילים קי״ג–קי״ח).\n[לחץ על "טען טקסט מלא" לטעינת ההלל המנוקד מ-Sefaria]',
        ashkenaz: 'סדר הלל (תהילים קי״ג–קי״ח).\n[לחץ על "טען טקסט מלא" לטעינת ההלל המנוקד מ-Sefaria]',
        sefard: 'סדר הלל (תהילים קי״ג–קי״ח).\n[לחץ על "טען טקסט מלא" לטעינת ההלל המנוקד מ-Sefaria]',
        yemenite: 'סדר הלל (תהילים קי״ג–קי״ח).'
      }
    },
    {
      id: 'chanukah_candles',
      category: 'special',
      title: 'סדר הדלקת נרות חנוכה',
      subtitle: 'ברכות ההדלקה והנרות הללו',
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Hanukkah, Menorah Lighting',
        ashkenaz: 'Siddur Ashkenaz, Festivals, Chanukah, Candle Lighting',
        sefard: 'Siddur Sefard, Chanukah, Menorah Lighting',
        yemenite: 'Siddur Edot HaMizrach, Hanukkah, Menorah Lighting'
      },
      content: {
        edot: 'סדר הדלקת נרות חנוכה: להדליק נר של חנוכה • שעשה נסים • (שהחיינו בלילה הראשון) • הנרות הללו.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        ashkenaz: 'סדר הדלקת נרות חנוכה.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        sefard: 'סדר הדלקת נרות חנוכה.\n[לחץ על "טען טקסט מלא" לטעינת הנוסח המלא מ-Sefaria]',
        yemenite: 'סדר הדלקת נרות חנוכה.'
      }
    },
    {
      id: 'sefirat_haomer',
      category: 'special',
      title: 'ספירת העומר',
      subtitle: 'חישוב אוטומטי של יום הספירה השבועות והימים',
      hasDynamicTags: true,
      sefariaRefs: {
        edot: 'Siddur Edot HaMizrach, Counting of the Omer',
        ashkenaz: 'Siddur Ashkenaz, Festivals, Sefirat HaOmer',
        sefard: 'Siddur Sefard, Weekday Maariv, Sefirat HaOmer',
        yemenite: 'Siddur Edot HaMizrach, Counting of the Omer'
      },
      content: {
        edot: '{{OMER_BLOCK}}\n\n[לחץ על "טען טקסט מלא" לטעינת סדר ספירת העומר המלא מ-Sefaria]',
        ashkenaz: '{{OMER_BLOCK}}',
        sefard: '{{OMER_BLOCK}}',
        yemenite: '{{OMER_BLOCK}}'
      }
    },
    {
      id: 'special_additions_ref',
      category: 'special',
      title: 'ריכוז כל התוספות (יעלה ויבוא, על הניסים, עננו)',
      subtitle: 'דף מרוכז ועריך של תוספות השנה',
      hasDynamicTags: true,
      content: {
        edot: '• חורף / קיץ: {{SEASON_WIND_DEW}} | {{SEASON_RAIN}}\n• יעלה ויבוא: {{YAALEH_VEYAVO}}\n• על הניסים: {{AL_HANISIM}}\n• ימי צום (עננו): {{FAST_ANENU}}\n• עשרת ימי תשובה: {{AYT_ZACHRENU}} {{AYT_MI_CHAMOCHA}} {{AYT_UCHTOV}} {{AYT_BESEFER}}\n• ספירת העומר: {{OMER_BLOCK}}\n• לדוד ה׳ אורי: {{LDAVID_NOTE}}\n\n[כאן תוכל להוסיף ולערוך את הנוסחים המלאים שלך — הם יוזרקו אוטומטית בכל התפילות!]',
        ashkenaz: '• חורף / קיץ: {{SEASON_WIND_DEW}} | {{SEASON_RAIN}}\n• יעלה ויבוא: {{YAALEH_VEYAVO}}\n• על הניסים: {{AL_HANISIM}}\n• ימי צום (עננו): {{FAST_ANENU}}\n• ספירת העומר: {{OMER_BLOCK}}',
        sefard: '• חורף / קיץ: {{SEASON_WIND_DEW}} | {{SEASON_RAIN}}\n• יעלה ויבוא: {{YAALEH_VEYAVO}}\n• על הניסים: {{AL_HANISIM}}\n• ימי צום (עננו): {{FAST_ANENU}}\n• ספירת העומר: {{OMER_BLOCK}}',
        yemenite: '• חורף / קיץ: {{SEASON_WIND_DEW}} | {{SEASON_RAIN}}\n• יעלה ויבוא: {{YAALEH_VEYAVO}}\n• על הניסים: {{AL_HANISIM}}\n• ימי צום (עננו): {{FAST_ANENU}}\n• ספירת העומר: {{OMER_BLOCK}}'
      }
    }
  ];

  global.SiddurData = {
    NUSACHIM,
    ADDITIONS,
    SHIR_SHEL_YOM,
    CATEGORIES,
    PRAYERS
  };
})(window);
