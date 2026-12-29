#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
בונה קבצי נתונים לנוסחי אשכנז, ספרד (אשכנז) ותימן בלדי ממקורות פתוחים.
הנוסח עדות המזרח נבנה בנפרד על ידי build_prayers.py.

מקורות:
- Sefaria-Export: Siddur Ashkenaz, Siddur Sefard, Machzor Rosh Hashanah/Yom Kippur
  Ashkenaz & Sefard, Selichot Nusach Ashkenaz Lita & Polin, Pesach Haggadah,
  Kinnot for Tisha B'Av (Ashkenaz), Yizkor, Psalms and the five megillot.
- Wikisource (CC-BY-SA): השלמות אשכנז למועדים/פורים/ראש חודש, ותימן בלדי
  (סידור נוסח תימן בלדי, תכלאל עץ חיים, ברכת המזון בלדי, הושענות תימן).

שימוש: python3 tools/build_nusachim.py [--sources DIR]
"""
import argparse
import html as html_lib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_prayers as bp

ROOT = bp.ROOT
SEFARIA_BASE = bp.SEFARIA_BASE

BOOKS = {
    "siddur-ashkenaz": "Liturgy/Siddur/Siddur Ashkenaz/Hebrew/merged.json",
    "siddur-sefard": "Liturgy/Siddur/Siddur Sefard/Hebrew/merged.json",
    "machzor-rh-ashkenaz": "Liturgy/High Holidays/Machzor Rosh Hashanah Ashkenaz/Hebrew/merged.json",
    "machzor-yk-ashkenaz": "Liturgy/High Holidays/Machzor Yom Kippur Ashkenaz/Hebrew/merged.json",
    "machzor-rh-sefard": "Liturgy/High Holidays/Machzor Rosh Hashanah Sefard/Hebrew/merged.json",
    "machzor-yk-sefard": "Liturgy/High Holidays/Machzor Yom Kippur Sefard/Hebrew/merged.json",
    "selichot-lita": "Liturgy/High Holidays/Selichot Nusach Ashkenaz Lita/Hebrew/merged.json",
    "selichot-polin": "Liturgy/High Holidays/Selichot Nusach Polin/Hebrew/merged.json",
    "haggadah": "Liturgy/Haggadah/Pesach Haggadah/Hebrew/merged.json",
    "kinnot-ashkenaz": "Liturgy/Other Liturgy Works/Kinnot for Tisha B'Av (Ashkenaz)/Hebrew/merged.json",
    "yizkor": "Liturgy/Other Liturgy Works/Yizkor/Hebrew/merged.json",
    "psalms": "Tanakh/Writings/Psalms/Hebrew/merged.json",
    "esther": "Tanakh/Writings/Esther/Hebrew/merged.json",
    "ruth": "Tanakh/Writings/Ruth/Hebrew/merged.json",
    "lamentations": "Tanakh/Writings/Lamentations/Hebrew/merged.json",
    "ecclesiastes": "Tanakh/Writings/Ecclesiastes/Hebrew/merged.json",
    "song": "Tanakh/Writings/Song of Songs/Hebrew/merged.json",
}

WIKI_PAGES = [
    # אשכנז — השלמות
    "סידור/נוסח אשכנז/פסח/בדיקת חמץ",
    "סידור/נוסח אשכנז/פסח/ביעור חמץ",
    "סידור/נוסח אשכנז/פסח/ערבית ליל א",
    "סידור/נוסח אשכנז/פסח/שחרית יום א",
    "סידור/נוסח אשכנז/פסח/מוסף יום א",
    "סידור/נוסח אשכנז/פסח/תפילת טל",
    "סידור/נוסח אשכנז/שבועות/ערבית ליל א",
    "סידור/נוסח אשכנז/שבועות/שחרית יום א",
    "סידור/נוסח אשכנז/שבועות/מוסף יום א",
    "סידור/נוסח אשכנז/שבועות/תיקון ליל שבועות",
    "סידור/נוסח אשכנז/סוכות/ערבית ליל א",
    "סידור/נוסח אשכנז/סוכות/שחרית יום א",
    "סידור/נוסח אשכנז/מחזור לחג הסוכות/ערבית שמיני עצרת (מזרחי)",
    "סידור/נוסח אשכנז/מחזור לחג הסוכות/מוסף לשמיני עצרת",
    "סידור/נוסח אשכנז/מחזור לחג הסוכות/ערבית שמחת תורה",
    "סידור/נוסח אשכנז/מחזור לחג הסוכות/הקפות לשמחת תורה",
    "סידור/נוסח אשכנז/הושענות (מזרחי)",
    "סידור/נוסח אשכנז/ראש חודש/שחרית ומוסף",
    "סידור/נוסח אשכנז/פורים/קריאת המגילה",
    "סידור/נוסח אשכנז/פורים/שחרית",
    "סידור/נוסח אשכנז/הדלקת נר חנוכה",
    "סידור/נוסח אשכנז/ברכת הלבנה",
    "סידור/נוסח אשכנז/קריאת שמע שעל המיטה",
    "סידור/נוסח אשכנז/מגילת אנטיוכוס",
    "סידור/נוסח ספרד/סליחות לעשרה בטבת",
    "סידור/נוסח ספרד/סליחות לתענית אסתר",
    "סידור/נוסח ספרד/סליחות לשבעה עשר בתמוז",
    "סידור/נוסח ספרד/סדר יום כיפור קטן",
    # תימן בלדי
    "סידור/נוסח תימן בלדי/ברכות השחר",
    "סידור/נוסח תימן בלדי/ברכות",
    "סידור/נוסח תימן בלדי/שחרית לחול",
    "סידור/נוסח תימן בלדי/שחרית לחול/תפילת עמידה",
    "סידור/נוסח תימן בלדי/מנחה לחול",
    "סידור/נוסח תימן בלדי/ערבית לחול",
    "סידור/נוסח תימן בלדי/קריאת שמע שחרית",
    "סידור/נוסח תימן בלדי/קריאת שמע ערבית",
    "סידור/נוסח תימן בלדי/קריאת שמע שעל המיטה",
    "סידור/נוסח תימן בלדי/קבלת שבת",
    "סידור/נוסח תימן בלדי/שחרית לשבת",
    "סידור/נוסח תימן בלדי/זמירות",
    "סידור/נוסח תימן בלדי/ברכת הלבנה",
    "סידור/נוסח תימן בלדי/הדלקת נרות חנוכה",
    "סידור/נוסח תימן בלדי/קריאת המגילה",
    "סידור/נוסח תימן בלדי/תקון פורים",
    "סידור/נוסח תימן בלדי/אשמורות",
    "סידור/נוסח תימן בלדי/קדיש",
    "סידור/נוסח תימן בלדי/קינות לתשעה באב",
    "סידור/נוסח תימן בלדי/מספדות והצדקת הדין",
    "ברכת המזון/בלדי",
    "הושענות/נוסח תימן",
    "תכלאל עץ חיים/סדר הנהגת הבוקר",
    "תכלאל עץ חיים/קריאת שמע שעל המטה",
    "תכלאל עץ חיים/היתר ערב ראש השנה",
    "תכלאל עץ חיים/תפילת ערבית ראש השנה",
    "תכלאל עץ חיים/קדוש של ראש השנה",
    "תכלאל עץ חיים/תפילת שחרית ראש השנה",
    "תכלאל עץ חיים/מוסף ראש השנה",
    "תכלאל עץ חיים/תפילת מנחה והיחיד ראש השנה",
    "תכלאל עץ חיים/תפילת יום שני ראש השנה",
    "תכלאל עץ חיים/ערבית תשעה באב",
    "תכלאל עץ חיים/שחרית תשעה באב",
    "תכלאל עץ חיים/מנחה לתשעה באב",
]

# כותרות עבריות לצמתי ספריא (השאר נשאר באנגלית כבמקור)
HE_TITLES = {
    "Weekday": "חול", "Shabbat": "שבת", "Festivals": "מועדים", "Berachot": "ברכות",
    "Kaddish": "קדיש", "Shacharit": "שחרית", "Minchah": "מנחה", "Mincha": "מנחה",
    "Maariv": "ערבית", "Arvit": "ערבית", "Preparatory Prayers": "הכנה לתפילה",
    "Modeh Ani": "מודה אני", "Netilat Yadayim": "נטילת ידיים", "Asher Yatzar": "אשר יצר",
    "Elokai Neshama": "אלוקי נשמה", "Tzitzit": "ציצית", "Tallit": "טלית", "Tefillin": "תפילין",
    "Torah Blessings": "ברכות התורה", "Torah Study": "לימוד תורה", "Ma Tovu": "מה טובו",
    "Adon Olam": "אדון עולם", "Yigdal": "יגדל", "Morning Blessings": "ברכות השחר",
    "Blessings Upon Arising": "ברכות השחר", "Upon Arising in the Morning": "השכמת הבוקר",
    "Putting On the Tallis": "עטיפת טלית", "Putting On the Tallit": "עטיפת טלית",
    "Akedah": "פרשת העקדה", "Akeidah": "פרשת העקדה",
    "Akeidah (The Binding of Yitzchak)": "פרשת העקדה",
    "Korbanot": "קרבנות", "Korbanos (Sacrificial Offerings)": "קרבנות",
    "Korban Tamid (Daily Offering)": "קרבן תמיד", "Ketores (Incense Offering)": "פטום הקטורת",
    "Ketoret": "פטום הקטורת", "Kaddish DeRabbanan": "קדיש דרבנן", "Kaddish d'Rabanan": "קדיש דרבנן",
    "Pesukei Dezimra": "פסוקי דזמרה", "Pesukei D'Zimra": "פסוקי דזמרה",
    "Barukh She'amar": "ברוך שאמר", "Baruch She'amar": "ברוך שאמר", "Hodu": "הודו",
    "Yehi Kevod": "יהי כבוד", "Ashrei": "אשרי", "Shiras Hayam": "שירת הים",
    "Shirat Hayam": "שירת הים", "Nishmas": "נשמת", "Nishmat": "נשמת",
    "Yishtabach": "ישתבח", "Half Kaddish": "חצי קדיש", "Barchu": "ברכו", "Borechu": "ברכו",
    "Barechu": "ברכו", "Blessings of the Shema": "ברכות קריאת שמע",
    "The Shema": "קריאת שמע", "Shema": "קריאת שמע", "Recitation of Shema": "קריאת שמע",
    "Amidah": "תפילת העמידה", "Amida": "תפילת העמידה", "Shemoneh Esrei": "שמונה עשרה",
    "Patriarchs": "אבות", "Avot": "אבות", "Divine Might": "גבורות", "Gevurot": "גבורות",
    "Holiness of God": "קדושת השם", "Kedushah": "קדושה", "Kedusha": "קדושה",
    "Knowledge": "חונן הדעת", "Repentance": "השיבנו", "Forgiveness": "סלח לנו",
    "Redemption": "גאולה", "Healing": "רפאנו", "Prosperity": "ברכת השנים",
    "Gathering the Exiles": "קיבוץ גלויות", "Justice": "השיבה שופטינו",
    "Against Enemies": "ולמלשינים", "The Righteous": "על הצדיקים",
    "Rebuilding Jerusalem": "בונה ירושלים", "Kingdom of David": "את צמח דוד",
    "Response to Prayer": "שומע תפילה", "Temple Service": "רצה", "Avodah": "רצה",
    "Thanksgiving": "מודים", "Modim": "מודים", "Birkat Kohanim": "ברכת כהנים",
    "Priestly Blessing": "ברכת כהנים", "Peace": "שים שלום",
    "Concluding Passage": "אלוקי נצור", "Post Amidah": "אחרי העמידה",
    "Vidui and 13 Middot": "וידוי וי״ג מידות", "Vidui": "וידוי",
    "Avinu Malkenu": "אבינו מלכנו", "Avinu Malkeinu": "אבינו מלכנו",
    "Tachanun": "תחנון", "Torah Reading": "קריאת התורה",
    "Removing the Torah from Ark": "הוצאת ספר תורה",
    "Removing the Torah from the Ark": "הוצאת ספר תורה",
    "Reading from Sefer": "קריאה בספר תורה",
    "Returning Sefer to Aron": "הכנסת ספר תורה",
    "Returning Sefer Torah": "הכנסת ספר תורה",
    "Concluding Prayers": "סיום התפילה", "Uva Letzion": "ובא לציון",
    "Uva L'Tziyon": "ובא לציון", "Ashrei Uva L'Tziyon": "אשרי ובא לציון",
    "Kaddish Shalem": "קדיש תתקבל", "Alenu": "עלינו לשבח", "Aleinu": "עלינו לשבח",
    "Mourner's Kaddish": "קדיש יתום", "Song of the Day": "שיר של יום",
    "Barchi Nafshi": "ברכי נפשי", "LeDavid": "לדוד ה׳ אורי", "L'David Hashem": "לדוד ה׳ אורי",
    "Kaveh": "קוה", "Post Service": "אחרי התפילה",
    "Six Remembrances": "שש זכירות", "Six Rememberances": "שש זכירות",
    "Thirteen Principles": "י״ג עיקרים", "Ten Commandments": "עשרת הדיברות",
    "Vehu Rachum": "והוא רחום", "Sefirat HaOmer": "ספירת העומר",
    "Birkat HaLevana": "ברכת הלבנה", "Kiddush Levanah": "קידוש לבנה",
    "Keri'at Shema al Hamita": "קריאת שמע שעל המיטה", "Bedtime Shema": "קריאת שמע שעל המיטה",
    "Kabbalat Shabbat": "קבלת שבת", "Kabbalas Shabbos": "קבלת שבת",
    "Shabbat Evening": "סעודת ליל שבת", "Shabbat Eve Maariv": "ערבית של שבת",
    "Blessing the Children": "ברכת הבנים", "Blessing of Children": "ברכת הבנים",
    "Shalom Aleichem": "שלום עליכם", "Eshet Chayil": "אשת חיל", "Kiddush": "קידוש",
    "Zemirot": "זמירות", "Musaf LeShabbat": "מוסף של שבת", "Musaf": "מוסף",
    "Mussaf": "מוסף", "Daytime Meal": "סעודת היום", "Shabbat Day Meal": "סעודת היום",
    "Third Meal": "סעודה שלישית", "Havdalah": "הבדלה", "Havdala": "הבדלה",
    "Motzaei Shabbat": "מוצאי שבת", "Motzei Shabbat": "מוצאי שבת",
    "Rosh Chodesh": "ראש חודש", "Hallel": "הלל", "Shalosh Regalim": "שלוש רגלים",
    "Prayer for Dew": "תפילת טל", "Prayer for Rain": "תפילת גשם",
    "Sukkot": "סוכות", "Chanukah": "חנוכה", "Selichot": "סליחות",
    "Birkat HaMazon": "ברכת המזון", "Birchat HaMazon": "ברכת המזון",
    "Birkat Hanehenin": "ברכות הנהנין", "Birkhot Hamitzvot": "ברכות המצוות",
    "Tefillat HaDerech": "תפילת הדרך", "Traveler's Prayer": "תפילת הדרך",
    "Havinenu": "הביננו", "Upon Arising": "השכמת הבוקר",
    "Introductory Prayers": "תפילות פתיחה", "Upon Entering Synagogue": "בכניסה לבית הכנסת",
    "Weekday Shacharit": "שחרית של חול", "Weekday Mincha": "מנחה של חול",
    "Weekday Maariv": "ערבית של חול", "Additional Prayers": "תוספות",
    "Various Blessings": "ברכות שונות", "Mealtime Blessings": "ברכות הסעודה",
    "Blessings": "ברכות", "Eruv Tavshilin": "עירוב תבשילין",
    "Shabbat Candle Lighting": "הדלקת נרות שבת", "Shabbat Eve Mincha": "מנחה של ערב שבת",
    "Shabbat Morning Services": "שחרית של שבת", "Shabbat Mincha": "מנחה של שבת",
    "Shaking Lulav": "נטילת לולב", "Holidays": "יום טוב", "Nissan": "חודש ניסן",
    "Pesach Haggadah": "הגדה של פסח", "Simchat Torah": "שמחת תורה",
    "Shavuot": "שבועות", "Yotzerot": "יוצרות", "Purim": "פורים",
    "Fast Days": "תעניות", "Torah Readings": "קריאות התורה",
    "Various Prayers & Segulot": "תפילות וסגולות",
    "Annullment of Vows": "התרת נדרים", "Annulment of Vows": "התרת נדרים",
    "Lighting the Candles": "הדלקת נרות", "Candle Lighting": "הדלקת נרות",
    "Mincha for Erev Rosh Hashana": "מנחה לערב ראש השנה",
    "Mincha for Erev Rosh Hashanah": "מנחה לערב ראש השנה",
    "The Morning Prayers": "שחרית", "Reading of the Torah": "קריאת התורה",
    "Sounding of the Shofar": "תקיעת שופר", "Tashlich": "תשליך",
    "Kaporos": "כפרות", "Kapparot": "כפרות", "Kol Nidrei": "כל נדרי",
    "Before Kol Nidrei": "לפני כל נדרי",
    "Mincha Service for Erev Yom Kippur": "מנחה לערב יום הכיפורים",
    "Maariv Service for Yom Kippur Eve": "ערבית של יום הכיפורים",
    "Customs of Yom Kippur Night": "מנהגי ליל יום הכיפורים",
    "Memorial Services": "יזכור", "Musaf for Yom Kippur": "מוסף של יום הכיפורים",
    "Musaf Service": "מוסף", "Mincha Service": "מנחה",
    "Neilah; Concluding Service": "נעילה", "Neilah Service": "נעילה",
    "Motzei Yom Kippur": "מוצאי יום הכיפורים",
    "Maariv Service for Motzei Yom Kippur": "ערבית למוצאי יום הכיפורים",
    "First Day": "יום ראשון", "Second Day": "יום שני", "Third Day": "יום שלישי",
    "Fourth Day": "יום רביעי", "Fifth Day": "יום חמישי", "Sixth Day": "יום שישי",
    "Seventh Day": "יום שביעי", "Erev Rosh Hashana": "ערב ראש השנה",
    "Fast of Gedaliah": "צום גדליה", "Yom Kippur Eve": "ערב יום הכיפורים",
    "Kadesh": "קדש", "Urchatz": "ורחץ", "Karpas": "כרפס", "Yachatz": "יחץ",
    "Magid": "מגיד", "Maggid": "מגיד", "Rachtzah": "רחצה", "Rochtzoh": "רחצה",
    "Motzi Matzah": "מוציא מצה", "Motzi, Matzah": "מוציא מצה", "Maror": "מרור",
    "Korech": "כורך", "Shulchan Orech": "שולחן עורך", "Tzafun": "צפון",
    "Barech": "ברך", "Nirtzah": "נרצה",
    "Kinot for Tisha B'Av Night": "קינות לליל תשעה באב",
    "Kinot for Tisha B'Av Day": "קינות ליום תשעה באב",
    "Hineni": "הנני", "Reader's Repetition": "חזרת הש״ץ",
    "Reader's Repetition of the Amidah": "חזרת הש״ץ",
    "The Avodah Service": "סדר העבודה", "Avodah Service": "סדר העבודה",
    "The Ten Martyrs": "עשרה הרוגי מלכות", "Yekum Purkon": "יקום פורקן",
    "Yekum Purkan": "יקום פורקן", "Mi Sheberach": "מי שברך",
    "Haftarah": "הפטרה", "Haftarah Blessings": "ברכות ההפטרה",
    "Berachos for the Haftarah": "ברכות ההפטרה",
    "Blessings for the Haftarah": "ברכות ההפטרה",
    "First Day of Rosh Hashana": "יום ראשון של ראש השנה",
    "Second Day of Rosh Hashana": "יום שני של ראש השנה",
    "Achot Ketannah": "אחות קטנה", "Vayechulu": "ויכולו", "Vay'chulu": "ויכולו",
    "Magein Avos": "מגן אבות", "Magen Avot": "מגן אבות",
    "Laws of Erev Rosh Hashanah": "דיני ערב ראש השנה",
    "Rosh Hashanah Customs": "מנהגי ראש השנה",
    "Laws of Rosh Hashanah Day": "דיני יום ראש השנה",
    "Eiruv Chatzerot": "עירוב חצרות", "Eiruv Techumin": "עירוב תחומין",
    "Yesod HaTeshuva of Rabbeinu Yonah": "יסוד התשובה לרבנו יונה",
    "Lag BaOmer Songs": "שירי ל״ג בעומר", "Marriage Blessings": "ברכות אירוסין ונישואין",
    "Sheva Berachot": "שבע ברכות", "Circumcision": "ברית מילה",
    "Redeeming Firstborn": "פדיון הבן", "Me'ein Shalosh": "מעין שלוש",
    "Borei Nefashot": "בורא נפשות", "Shehecheyanu": "שהחיינו",
    "Lightning & Thunder": "ברקים ורעמים", "Seeing Rainbow": "ברכת הקשת",
    "Immersing Utensils": "טבילת כלים", "Mezuzah": "מזוזה",
    "Separating Challah": "הפרשת חלה", "Separating Terumot & Maasrot": "הפרשת תרומות ומעשרות",
    "Search for Hametz": "בדיקת חמץ", "Burning Hametz": "ביעור חמץ",
    "Order of Hoshanot": "סדר הושענות", "Hoshana Rabba": "הושענא רבה",
    "Hakafot": "הקפות", "Menorah Lighting": "הדלקת נרות חנוכה",
    "Megillah Reading": "קריאת המגילה", "Order of Purim Day": "סדר יום פורים",
    "Parashat Zachor": "פרשת זכור", "Yom Kippur Katan": "יום כיפור קטן",
    "El Maleh Prayer": "אל מלא רחמים", "Priestly Blessing": "ברכת כהנים",
    "Yizkor": "יזכור", "Prayer Upon Entering Sukkah": "ברכת לישב בסוכה",
    "Yom Tov Eve Kiddush": "קידוש ליל יום טוב",
    "Yom Tov Daytime Kiddush": "קידוש יום טוב",
    "Maariv, Shacharit & Mincha Amidah": "עמידה ליום טוב",
    "Yom Tov Musaf Amidah": "מוסף ליום טוב",
    "Blessing of New Month": "ברכת החודש", "Av HaRachamim": "אב הרחמים",
    "Pirkei Avot": "פרקי אבות", "Atkinu": "אתקינו סעודתא",
    "Atkinu Seudata": "אתקינו סעודתא", "Hamavdil": "המבדיל",
    "Melava Malka Zemirot": "זמירות מלווה מלכה",
    "Shabbat Day Kiddush": "קידוש היום", "Shabbat Eve Kiddush": "קידוש ליל שבת",
    "Song of Songs": "שיר השירים", "Shir HaShirim": "שיר השירים",
    "Additional Prayers ": "תוספות", "Motzaei Shabbat ": "מוצאי שבת",
    "Second Day of the Ten Days of Penitence": "יום שני של עשרת ימי תשובה",
    "Third Day of the Ten Days of Penitence": "יום שלישי של עשרת ימי תשובה",
    "Fourth Day of the Ten Days of Penitence": "יום רביעי של עשרת ימי תשובה",
    "Fifth Day of the Ten Days of Penitence": "יום חמישי של עשרת ימי תשובה",
}

CATEGORIES = bp.CATEGORIES


def he_title(name):
    return HE_TITLES.get(name, name)


def node_html(node, depth=0):
    """עץ ספריא -> HTML עם כותרות פנימיות."""
    if isinstance(node, str):
        return bp.segments_to_html([node])
    if isinstance(node, list):
        parts = []
        for item in node:
            if isinstance(item, str):
                parts.append(bp.segments_to_html([item]))
            else:
                parts.append(node_html(item, depth + 1))
        return "\n".join(p for p in parts if p)
    if isinstance(node, dict):
        parts = []
        for key, val in node.items():
            body = node_html(val, depth + 1)
            if bp.plain(body):
                parts.append(f'<p class="head">{html_lib.escape(he_title(key))}</p>\n{body}')
        return "\n".join(parts)
    return ""


def slug(text):
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s or "section"


class NusachBuilder:
    def __init__(self, books, wiki, nusach_id, nusach_label):
        self.books = books
        self.wiki = wiki
        self.nusach_id = nusach_id
        self.nusach_label = nusach_label
        self.prayers = []
        self._counter = {}

    def sec(self, prayer_id, title, body_html, source, instruction=""):
        n = self._counter.get(prayer_id, 0) + 1
        self._counter[prayer_id] = n
        return {"id": f"{prayer_id}-{n}", "title": title, "instruction": instruction,
                "source": source, "text": body_html}

    def get(self, book, *path):
        node = self.books[book]["text"]
        for p in path:
            node = node[p]
        return node

    def node_sections(self, prayer_id, node, source):
        """כל מפתח ברמה הראשונה = קטע; רשימה = קטע אחד לכל פריט גדול."""
        out = []
        if isinstance(node, dict):
            for key, val in node.items():
                body = node_html(val)
                if bp.plain(body):
                    out.append(self.sec(prayer_id, he_title(key), body, source))
        elif isinstance(node, list):
            # רשימת קטעים: מחלקים לקבוצות של עד ~40 קטעים לניווט נוח
            flat = list(bp.flatten(node))
            chunk = 40
            for i in range(0, len(flat), chunk):
                body = bp.segments_to_html(flat[i:i + chunk])
                if bp.plain(body):
                    label = f"חלק {bp.heb_num(i // chunk + 1)}" if len(flat) > chunk else "הנוסח"
                    out.append(self.sec(prayer_id, label, body, source))
        elif isinstance(node, str):
            out.append(self.sec(prayer_id, "הנוסח", bp.segments_to_html([node]), source))
        return out

    def prayer(self, pid, category, title, desc, tag, sections):
        sections = [s for s in sections if bp.plain(s["text"])]
        if not sections:
            print("  ! ריק, דילוג:", pid)
            return
        if any(p["id"] == pid for p in self.prayers):
            pid = pid + "-" + str(len(self.prayers))
            for s in sections:
                s["id"] = pid + s["id"][s["id"].rfind("-"):]
        self.prayers.append({"id": pid, "category": category, "title": title,
                             "desc": desc, "tag": tag, "sections": sections})

    def prayer_from_node(self, pid, category, title, desc, tag, book, path, source):
        try:
            node = self.get(book, *path)
        except (KeyError, TypeError):
            print("  ! חסר נתיב:", book, path)
            return
        self.prayer(pid, category, title, desc, tag, self.node_sections(pid, node, source))

    def wiki_prayer(self, pid, category, title, desc, tag, pages, source):
        sections = []
        for page, default_title in pages:
            if page not in self.wiki:
                print("  ! חסר דף ויקי:", page)
                continue
            for t, body in bp.wiki_html_to_sections(self.wiki[page], default_title):
                sections.append(self.sec(pid, t, body, source))
        self.prayer(pid, category, title, desc, tag, sections)

    def add_common_tehillim(self):
        psalms = self.books["psalms"]["text"]
        sections = []
        for start in range(0, 150, 10):
            paras = []
            for ci in range(start, start + 10):
                paras.append(f'<p class="head">מזמור {bp.heb_num(ci + 1)}</p>')
                for vi, verse in enumerate(psalms[ci]):
                    v = bp.sanitize(verse)
                    if bp.plain(v):
                        paras.append(f'<p><small>{bp.heb_num(vi + 1)}</small> {v}</p>')
            sections.append(self.sec(
                "tehillim", f"מזמורים {bp.heb_num(start + 1)}–{bp.heb_num(start + 10)}",
                "\n".join(paras), "ספריא · מקרא על פי המסורה"))
        self.prayer("tehillim", "tehillim", "ספר תהילים המלא",
                    "כל ק״נ המזמורים, מנוקדים, עם מספרי פסוקים", "תהילים", sections)
        for pid, title, book, prefix, desc in [
            ("megillat-esther", "מגילת אסתר", "esther", "אסתר", "לפורים, בשלמותה"),
            ("megillat-ruth", "מגילת רות", "ruth", "רות", "לשבועות, בשלמותה"),
            ("megillat-eicha", "מגילת איכה", "lamentations", "איכה", "לתשעה באב, בשלמותה"),
            ("megillat-kohelet", "מגילת קהלת", "ecclesiastes", "קהלת", "לסוכות, בשלמותה"),
            ("shir-hashirim", "שיר השירים", "song", "שיר השירים", "לערב שבת ולפסח, בשלמותו"),
        ]:
            secs = [self.sec(pid, t, body, "ספריא · מקרא על פי המסורה")
                    for t, body in bp.tanakh_sections(self.books[book], prefix)]
            self.prayer(pid, "tehillim", title, desc, "מגילה", secs)

    def omer_prayer(self, source, extra_sections=None):
        sections = [self.sec(
            "omer", "הספירה של היום",
            '<p class="ins">בלילה, אחרי צאת הכוכבים. הספירה המוצגת כאן היא לפי התאריך שנבחר באפליקציה.</p>'
            "<p>{{OMER_COUNT}}</p>", "חישוב האפליקציה לפי התאריך העברי")]
        sections += extra_sections or []
        self.prayer("omer", "daily", "ספירת העומר",
                    "הברכה והספירה של היום", "עומר", sections)


def load_sources(srcdir):
    os.makedirs(srcdir, exist_ok=True)
    books = {}
    for name, path in BOOKS.items():
        fn = os.path.join(srcdir, name + ".json")
        if not os.path.exists(fn):
            print("מוריד", name)
            open(fn, "wb").write(bp.fetch(SEFARIA_BASE + urllib.parse.quote(path)))
        books[name] = json.load(open(fn, encoding="utf-8"))
    wiki = {}
    for title in WIKI_PAGES:
        fn = os.path.join(srcdir, "wiki-" + re.sub(r"[^\w]+", "_", title) + ".json")
        if not os.path.exists(fn):
            print("מוריד ויקיטקסט", title)
            url = "https://he.wikisource.org/w/api.php?" + urllib.parse.urlencode(
                {"action": "parse", "page": title, "prop": "text", "format": "json",
                 "formatversion": "2", "disableeditsection": "1"})
            try:
                data = json.loads(bp.fetch(url))
                html = data["parse"]["text"]
            except Exception as e:
                print("  ! נכשל:", title, e)
                html = ""
            json.dump({"title": title, "html": html},
                      open(fn, "w", encoding="utf-8"), ensure_ascii=False)
            time.sleep(0.25)
        wiki[title] = json.load(open(fn, encoding="utf-8"))["html"]
    return books, wiki


# נוסחי תוספות לפי נוסח (הטקסט המסורתי; יעלה ויבוא מורכב עם שם היום)
INSERTIONS = {
    "ashkenaz": {
        "yaalehMain": "אֱלֹהֵינוּ וֵאלֹהֵי אֲבוֹתֵינוּ, יַעֲלֶה וְיָבֹא וְיַגִּיעַ וְיֵרָאֶה וְיֵרָצֶה וְיִשָּׁמַע וְיִפָּקֵד וְיִזָּכֵר זִכְרוֹנֵנוּ וּפִקְדוֹנֵנוּ וְזִכְרוֹן אֲבוֹתֵינוּ, וְזִכְרוֹן מָשִׁיחַ בֶּן דָּוִד עַבְדֶּךָ, וְזִכְרוֹן יְרוּשָׁלַיִם עִיר קָדְשֶׁךָ, וְזִכְרוֹן כָּל עַמְּךָ בֵּית יִשְׂרָאֵל לְפָנֶיךָ, לִפְלֵיטָה לְטוֹבָה לְחֵן וּלְחֶסֶד וּלְרַחֲמִים לְחַיִּים וּלְשָׁלוֹם בְּיוֹם",
        "yaalehTail": "זָכְרֵנוּ יְהֹוָה אֱלֹהֵינוּ בוֹ לְטוֹבָה, וּפָקְדֵנוּ בוֹ לִבְרָכָה, וְהוֹשִׁיעֵנוּ בוֹ לְחַיִּים. וּבִדְבַר יְשׁוּעָה וְרַחֲמִים חוּס וְחָנֵּנוּ וְרַחֵם עָלֵינוּ וְהוֹשִׁיעֵנוּ, כִּי אֵלֶיךָ עֵינֵינוּ, כִּי אֵל מֶלֶךְ חַנּוּן וְרַחוּם אָתָּה.",
        "alHanisimChanukah": "עַל הַנִּסִּים וְעַל הַפֻּרְקָן וְעַל הַגְּבוּרוֹת וְעַל הַתְּשׁוּעוֹת וְעַל הַמִּלְחָמוֹת שֶׁעָשִׂיתָ לַאֲבוֹתֵינוּ בַּיָּמִים הָהֵם בַּזְּמַן הַזֶּה. בִּימֵי מַתִּתְיָהוּ בֶּן יוֹחָנָן כֹּהֵן גָּדוֹל חַשְׁמוֹנַאי וּבָנָיו, כְּשֶׁעָמְדָה מַלְכוּת יָוָן הָרְשָׁעָה עַל עַמְּךָ יִשְׂרָאֵל לְהַשְׁכִּיחָם תּוֹרָתֶךָ וּלְהַעֲבִירָם מֵחֻקֵּי רְצוֹנֶךָ. וְאַתָּה בְּרַחֲמֶיךָ הָרַבִּים עָמַדְתָּ לָהֶם בְּעֵת צָרָתָם, רַבְתָּ אֶת רִיבָם, דַּנְתָּ אֶת דִּינָם, נָקַמְתָּ אֶת נִקְמָתָם. מָסַרְתָּ גִּבּוֹרִים בְּיַד חַלָּשִׁים, וְרַבִּים בְּיַד מְעַטִּים, וּטְמֵאִים בְּיַד טְהוֹרִים, וּרְשָׁעִים בְּיַד צַדִּיקִים, וְזֵדִים בְּיַד עוֹסְקֵי תוֹרָתֶךָ. וּלְךָ עָשִׂיתָ שֵׁם גָּדוֹל וְקָדוֹשׁ בְּעוֹלָמֶךָ, וּלְעַמְּךָ יִשְׂרָאֵל עָשִׂיתָ תְּשׁוּעָה גְדוֹלָה וּפֻרְקָן כְּהַיּוֹם הַזֶּה. וְאַחַר כֵּן בָּאוּ בָנֶיךָ לִדְבִיר בֵּיתֶךָ, וּפִנּוּ אֶת הֵיכָלֶךָ, וְטִהֲרוּ אֶת מִקְדָּשֶׁךָ, וְהִדְלִיקוּ נֵרוֹת בְּחַצְרוֹת קָדְשֶׁךָ, וְקָבְעוּ שְׁמֹנַת יְמֵי חֲנֻכָּה אֵלּוּ לְהוֹדוֹת וּלְהַלֵּל לְשִׁמְךָ הַגָּדוֹל.",
        "alHanisimPurim": "עַל הַנִּסִּים וְעַל הַפֻּרְקָן וְעַל הַגְּבוּרוֹת וְעַל הַתְּשׁוּעוֹת וְעַל הַמִּלְחָמוֹת שֶׁעָשִׂיתָ לַאֲבוֹתֵינוּ בַּיָּמִים הָהֵם בַּזְּמַן הַזֶּה. בִּימֵי מָרְדֳּכַי וְאֶסְתֵּר בְּשׁוּשַׁן הַבִּירָה, כְּשֶׁעָמַד עֲלֵיהֶם הָמָן הָרָשָׁע, בִּקֵּשׁ לְהַשְׁמִיד לַהֲרוֹג וּלְאַבֵּד אֶת כָּל הַיְּהוּדִים מִנַּעַר וְעַד זָקֵן טַף וְנָשִׁים בְּיוֹם אֶחָד, בִּשְׁלֹשָׁה עָשָׂר לְחֹדֶשׁ שְׁנֵים עָשָׂר הוּא חֹדֶשׁ אֲדָר, וּשְׁלָלָם לָבוֹז. וְאַתָּה בְּרַחֲמֶיךָ הָרַבִּים הֵפַרְתָּ אֶת עֲצָתוֹ וְקִלְקַלְתָּ אֶת מַחֲשַׁבְתּוֹ, וַהֲשֵׁבוֹתָ לוֹ גְּמוּלוֹ בְּרֹאשׁוֹ, וְתָלוּ אוֹתוֹ וְאֶת בָּנָיו עַל הָעֵץ.",
        "anenu": "עֲנֵנוּ יְהֹוָה עֲנֵנוּ בְּיוֹם צוֹם הַתַּעֲנִית הַזֶּה, כִּי בְצָרָה גְדוֹלָה אֲנַחְנוּ. אַל תֵּפֶן אֶל רִשְׁעֵנוּ, וְאַל תַּסְתֵּר פָּנֶיךָ מִמֶּנּוּ, וְאַל תִּתְעַלַּם מִתְּחִנָּתֵנוּ. הֱיֵה נָא קָרוֹב לְשַׁוְעָתֵנוּ, טֶרֶם נִקְרָא אֵלֶיךָ עֲנֵנוּ, כַּדָּבָר שֶׁנֶּאֱמַר: וְהָיָה טֶרֶם יִקְרָאוּ וַאֲנִי אֶעֱנֶה, עוֹד הֵם מְדַבְּרִים וַאֲנִי אֶשְׁמָע. כִּי אַתָּה יְהֹוָה פּוֹדֶה וּמַצִּיל וְעוֹנֶה וּמְרַחֵם בְּכָל עֵת צָרָה וְצוּקָה.",
        "anenuThreeFasts": "עֲנֵנוּ יְהֹוָה עֲנֵנוּ בְּיוֹם צוֹם הַתַּעֲנִית הַזֶּה, כִּי בְצָרָה גְדוֹלָה אֲנַחְנוּ. אַל תֵּפֶן אֶל רִשְׁעֵנוּ, וְאַל תַּסְתֵּר פָּנֶיךָ מִמֶּנּוּ, וְאַל תִּתְעַלַּם מִתְּחִנָּתֵנוּ. הֱיֵה נָא קָרוֹב לְשַׁוְעָתֵנוּ, טֶרֶם נִקְרָא אֵלֶיךָ עֲנֵנוּ, כַּדָּבָר שֶׁנֶּאֱמַר: וְהָיָה טֶרֶם יִקְרָאוּ וַאֲנִי אֶעֱנֶה, עוֹד הֵם מְדַבְּרִים וַאֲנִי אֶשְׁמָע. כִּי אַתָּה יְהֹוָה פּוֹדֶה וּמַצִּיל וְעוֹנֶה וּמְרַחֵם בְּכָל עֵת צָרָה וְצוּקָה.",
        "nachem": "נַחֵם יְהֹוָה אֱלֹהֵינוּ אֶת אֲבֵלֵי צִיּוֹן וְאֶת אֲבֵלֵי יְרוּשָׁלַיִם, וְאֶת הָעִיר הָאֲבֵלָה וְהַחֲרֵבָה וְהַבְּזוּיָה וְהַשּׁוֹמֵמָה, הָאֲבֵלָה מִבְּלִי בָנֶיהָ, וְהַחֲרֵבָה מִמְּעוֹנוֹתֶיהָ, וְהַבְּזוּיָה מִכְּבוֹדָהּ, וְהַשּׁוֹמֵמָה מֵאֵין יוֹשֵׁב. וְהִיא יוֹשֶׁבֶת וְרֹאשָׁהּ חָפוּי כְּאִשָּׁה עֲקָרָה שֶׁלֹּא יָלָדָה. וַיִּבְלָעֶהָ לֶגְיוֹנוֹת, וַיִּירָשׁוּהָ עוֹבְדֵי פְסִילִים, וַיַּהַרְגוּ אֶת חֲסִידֵי עֶלְיוֹן, וַיִּשְׁפְּכוּ אֶת דַּם קְדוֹשֶׁיךָ. עַל כֵּן צִיּוֹן בְּמַר תִּבְכֶּה, וִירוּשָׁלַיִם תִּתֵּן קוֹלָהּ. לִבִּי לִבִּי עַל חַלְלֵיהֶם, מֵעַי מֵעַי עַל הֲרוּגֵיהֶם. כִּי אַתָּה יְהֹוָה בָּאֵשׁ הִצַּתָּהּ, וּבָאֵשׁ אַתָּה עָתִיד לִבְנוֹתָהּ, כַּכָּתוּב: וַאֲנִי אֶהְיֶה לָּהּ נְאֻם יְהֹוָה חוֹמַת אֵשׁ סָבִיב, וּלְכָבוֹד אֶהְיֶה בְתוֹכָהּ. בָּרוּךְ אַתָּה יְהֹוָה, מְנַחֵם צִיּוֹן וּבוֹנֵה יְרוּשָׁלָיִם.",
    },
}
INSERTIONS["sefard"] = dict(INSERTIONS["ashkenaz"])
INSERTIONS["sefard"]["alHanisimChanukah"] = INSERTIONS["ashkenaz"]["alHanisimChanukah"].replace(
    "עַל הַנִּסִּים", "וְעַל הַנִּסִּים", 1).replace(
    "וְעַל הַמִּלְחָמוֹת", "וְעַל הַנִּפְלָאוֹת וְעַל הַנֶּחָמוֹת וְעַל הַמִּלְחָמוֹת", 1)
INSERTIONS["sefard"]["alHanisimPurim"] = INSERTIONS["ashkenaz"]["alHanisimPurim"].replace(
    "עַל הַנִּסִּים", "וְעַל הַנִּסִּים", 1).replace(
    "וְעַל הַמִּלְחָמוֹת", "וְעַל הַנִּפְלָאוֹת וְעַל הַנֶּחָמוֹת וְעַל הַמִּלְחָמוֹת", 1)
INSERTIONS["teman"] = dict(INSERTIONS["ashkenaz"])

JS_TEMPLATE = r"""(function (global) {
  'use strict';
  /* נוצר אוטומטית על ידי tools/build_nusachim.py — לא לערוך ידנית. */
  const INSERTIONS = __INSERTIONS__;
  function getDynamicTokens(info, names) {
    const yaaleh = info.isYaalehVeYavo
      ? INSERTIONS.yaalehMain + ' ' + info.yaalehLabel + ' ' + INSERTIONS.yaalehTail : '';
    const alHanisim = info.isChanukah ? INSERTIONS.alHanisimChanukah
      : info.isPurim ? INSERTIONS.alHanisimPurim : '';
    const anenu = info.isTaanit ? INSERTIONS.anenu : '';
    const nachem = info.isTishaBav ? INSERTIONS.nachem : '';
    return {
      MASHIV_HARUACH: info.isWinterGashem ? 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם' : 'מוֹרִיד הַטָּל',
      TAL_UMATAR: info.isTalUMatarIsrael ? 'וְתֵן טַל וּמָטָר לִבְרָכָה' : 'וְתֵן בְּרָכָה',
      BARECHENU_INTRO: info.isTalUMatarIsrael ? 'בָּרֵךְ עָלֵינוּ' : 'בָּרְכֵנוּ',
      ZACHRENU: info.isAseretYemeiTeshuva ? 'זָכְרֵנוּ לְחַיִּים, מֶלֶךְ חָפֵץ בַּחַיִּים, וְכָתְבֵנוּ בְּסֵפֶר הַחַיִּים, לְמַעַנְךָ אֱלֹהִים חַיִּים.' : '',
      MI_CHAMOCHA: info.isAseretYemeiTeshuva ? 'מִי כָמוֹךָ אָב הָרַחֲמָן, זוֹכֵר יְצוּרָיו לְחַיִּים בְּרַחֲמִים.' : '',
      HAMELECH_HAKADOSH: info.isAseretYemeiTeshuva ? 'הַמֶּלֶךְ הַקָּדוֹשׁ' : 'הָאֵל הַקָּדוֹשׁ',
      HAMELECH_HAMISHPAT: info.isAseretYemeiTeshuva ? 'הַמֶּלֶךְ הַמִּשְׁפָּט' : 'מֶלֶךְ אוֹהֵב צְדָקָה וּמִשְׁפָּט',
      UCHETOV: info.isAseretYemeiTeshuva ? 'וּכְתֹב לְחַיִּים טוֹבִים כָּל בְּנֵי בְרִיתֶךָ.' : '',
      BESEFER_CHAIM: info.isAseretYemeiTeshuva ? 'בְּסֵפֶר חַיִּים בְּרָכָה וְשָׁלוֹם וּפַרְנָסָה טוֹבָה נִזָּכֵר וְנִכָּתֵב לְפָנֶיךָ, אֲנַחְנוּ וְכָל עַמְּךָ בֵּית יִשְׂרָאֵל, לְחַיִּים טוֹבִים וּלְשָׁלוֹם.' : '',
      YAALEH_VEYAVO: yaaleh,
      AL_HANISIM: alHanisim,
      ANENU: anenu,
      NACHEM: nachem,
      REFUAH_NAMES: names && names.refuah && names.refuah.length ? 'וּבִפְרָט: ' + names.refuah.join(', ') : '',
      NISHMAT_NAMES: names && names.nishmat && names.nishmat.length ? 'לְעִלּוּי נִשְׁמַת: ' + names.nishmat.join(', ') : '',
      OMER_COUNT: info.omerDay > 0 ? info.omerText : 'היום אינו מימי ספירת העומר (אפשר לבדוק דרך סימולטור התאריך בהגדרות).',
      DATE_LABEL: info.formattedHebrew
    };
  }
  global.SiddurDataSets = global.SiddurDataSets || {};
  global.SiddurDataSets[__NUSACH_ID__] = {
    NUSACH_ID: __NUSACH_ID__,
    NUSACH_LABEL: __NUSACH_LABEL__,
    CATEGORIES: __CATEGORIES__,
    PRAYERS: __PRAYERS__,
    INSERTIONS: INSERTIONS,
    getDynamicTokens: getDynamicTokens
  };
})(typeof window !== 'undefined' ? window : globalThis);
"""


def write_dataset(builder, filename):
    js = (JS_TEMPLATE
          .replace("__NUSACH_ID__", json.dumps(builder.nusach_id))
          .replace("__NUSACH_LABEL__", json.dumps(builder.nusach_label, ensure_ascii=False))
          .replace("__CATEGORIES__", json.dumps(CATEGORIES, ensure_ascii=False))
          .replace("__PRAYERS__", json.dumps(builder.prayers, ensure_ascii=False))
          .replace("__INSERTIONS__", json.dumps(INSERTIONS[builder.nusach_id], ensure_ascii=False)))
    out = os.path.join(ROOT, "js", filename)
    open(out, "w", encoding="utf-8").write(js)
    total = sum(len(bp.plain(s["text"])) for p in builder.prayers for s in p["sections"])
    sections = sum(len(p["sections"]) for p in builder.prayers)
    print(f"{builder.nusach_label}: תפילות={len(builder.prayers)} קטעים={sections} "
          f"תווים={total:,} קובץ={os.path.getsize(out):,} bytes")
    for p in builder.prayers:
        chars = sum(len(bp.plain(s["text"])) for s in p["sections"])
        print(f"  {p['category']:9s} {p['id']:28s} קטעים={len(p['sections']):3d} תווים={chars:,}")


def build_ashkenaz(books, wiki):
    b = NusachBuilder(books, wiki, "ashkenaz", "אשכנז")
    S = "ספריא · סידור אשכנז"
    RH = "ספריא · מחזור ראש השנה אשכנז"
    YK = "ספריא · מחזור יום כיפור אשכנז"
    W = "ויקיטקסט · סידור נוסח אשכנז (CC-BY-SA)"
    b.prayer_from_node("birkot-hashachar", "daily", "השכמת הבוקר וברכות השחר",
                       "מודה אני, נטילת ידיים, ברכות השחר והתורה, טלית ותפילין", "בוקר",
                       "siddur-ashkenaz", ["Weekday", "Shacharit", "Preparatory Prayers"], S)
    b.prayer_from_node("shacharit", "daily", "שחרית של חול",
                       "פסוקי דזמרה, קריאת שמע, עמידה, תחנון, קריאת התורה וסיום", "שחרית",
                       "siddur-ashkenaz", ["Weekday", "Shacharit"], S)
    b.prayer_from_node("mincha", "daily", "מנחה של חול", "אשרי, עמידה, תחנון ועלינו", "מנחה",
                       "siddur-ashkenaz", ["Weekday", "Minchah"], S)
    b.prayer_from_node("arvit", "daily", "ערבית של חול", "והוא רחום, קריאת שמע, עמידה ועלינו", "ערבית",
                       "siddur-ashkenaz", ["Weekday", "Maariv"], S)
    b.wiki_prayer("shema-hamita", "daily", "קריאת שמע שעל המיטה", "סדר הלילה לפני השינה", "לילה",
                  [("סידור/נוסח אשכנז/קריאת שמע שעל המיטה", "קריאת שמע שעל המיטה")], W)
    b.omer_prayer(S, b.node_sections("omer", b.get("siddur-ashkenaz", "Weekday", "Maariv", "Sefirat HaOmer"), S))
    b.prayer_from_node("kiddush-levana", "daily", "ברכת הלבנה", "קידוש לבנה", "לבנה",
                       "siddur-ashkenaz", ["Weekday", "Maariv", "Birkat HaLevana"], S)
    b.prayer_from_node("erev-shabbat", "shabbat", "קבלת שבת", "לכה דודי, מזמורי שבת ובמה מדליקין", "ערב שבת",
                       "siddur-ashkenaz", ["Shabbat", "Kabbalat Shabbat"], S)
    b.prayer_from_node("arvit-shabbat", "shabbat", "ערבית של שבת וסעודת ליל שבת",
                       "ערבית, שלום עליכם, אשת חיל, קידוש וזמירות", "ליל שבת",
                       "siddur-ashkenaz", ["Shabbat", "Maariv"], S)
    # סעודת ליל שבת כקטעים נוספים באותה תפילה
    extra = b.node_sections("arvit-shabbat", b.get("siddur-ashkenaz", "Shabbat", "Shabbat Evening"), S)
    b.prayers[-1]["sections"] += extra
    b.prayer_from_node("shacharit-shabbat", "shabbat", "שחרית של שבת",
                       "פסוקי דזמרה, נשמת, קריאת שמע, עמידה וקריאת התורה", "שחרית שבת",
                       "siddur-ashkenaz", ["Shabbat", "Shacharit"], S)
    b.prayer_from_node("musaf-shabbat", "shabbat", "מוסף של שבת וסעודת היום",
                       "מוסף, אין כאלוקינו, קידושא רבא וזמירות", "מוסף שבת",
                       "siddur-ashkenaz", ["Shabbat", "Musaf LeShabbat"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "musaf-shabbat", b.get("siddur-ashkenaz", "Shabbat", "Daytime Meal"), S)
    b.prayer_from_node("mincha-shabbat", "shabbat", "מנחה של שבת וסעודה שלישית",
                       "אשרי, קריאת התורה, עמידה, צדקתך וסעודה שלישית", "מנחה שבת",
                       "siddur-ashkenaz", ["Shabbat", "Minchah"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "mincha-shabbat", b.get("siddur-ashkenaz", "Shabbat", "Third Meal"), S)
    b.prayer_from_node("motzei-shabbat", "shabbat", "מוצאי שבת והבדלה",
                       "הבדלה וסדר מוצאי שבת", "מוצ״ש",
                       "siddur-ashkenaz", ["Shabbat", "Havdalah"], S)
    b.prayer_from_node("birkat-hamazon", "brachot", "ברכת המזון",
                       "זימון וברכת המזון בשלמותה", "ברכת המזון",
                       "siddur-ashkenaz", ["Berachot", "Birkat HaMazon"], S)
    b.prayer_from_node("brachot-hanehenin", "brachot", "ברכות הנהנין וברכות אחרונות",
                       "ברכות ראשונות, מעין שלוש, בורא נפשות וברכות הראייה", "ברכות",
                       "siddur-ashkenaz", ["Berachot", "Birkat Hanehenin"], S)
    b.prayer_from_node("brachot-mitzvot", "brachot", "ברכות המצוות ותפילת הדרך",
                       "ברכות המצוות, תפילת הדרך והביננו", "מצוות",
                       "siddur-ashkenaz", ["Berachot"], S)
    b.prayer_from_node("kaddish", "brachot", "קדיש", "חצי קדיש, קדיש יתום, קדיש תתקבל וקדיש דרבנן", "קדיש",
                       "siddur-ashkenaz", ["Kaddish"], S)
    b.prayer_from_node("avelut", "brachot", "יזכור ואזכרת נשמות", "סדר יזכור", "יזכור",
                       "yizkor", [], "ספריא · יזכור")
    b.wiki_prayer("rosh-chodesh", "year", "ראש חודש",
                  "שחרית ומוסף של ראש חודש, הלל וקריאת התורה", "ראש חודש",
                  [("סידור/נוסח אשכנז/ראש חודש/שחרית ומוסף", "שחרית ומוסף")], W)
    b.prayers[-1]["sections"] += b.node_sections(
        "rosh-chodesh", b.get("siddur-ashkenaz", "Festivals", "Rosh Chodesh"), S)
    b.prayer_from_node("hallel", "year", "הלל", "הלל לראש חודש ולמועדים", "הלל",
                       "siddur-ashkenaz", ["Festivals", "Rosh Chodesh", "Hallel"], S)
    b.prayer_from_node("regalim", "year", "שלוש רגלים — עמידה ומוסף",
                       "עמידה ומוסף לשלוש רגלים, תפילת טל ותפילת גשם", "רגלים",
                       "siddur-ashkenaz", ["Festivals", "Shalosh Regalim"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "regalim", {"Prayer for Dew": b.get("siddur-ashkenaz", "Festivals", "Prayer for Dew"),
                    "Prayer for Rain": b.get("siddur-ashkenaz", "Festivals", "Prayer for Rain")}, S)
    b.wiki_prayer("pesach", "year", "פסח",
                  "בדיקת וביעור חמץ, ערבית ושחרית ומוסף ליום טוב, הגדה ותפילת טל", "פסח",
                  [("סידור/נוסח אשכנז/פסח/בדיקת חמץ", "בדיקת חמץ"),
                   ("סידור/נוסח אשכנז/פסח/ביעור חמץ", "ביעור חמץ"),
                   ("סידור/נוסח אשכנז/פסח/ערבית ליל א", "ערבית ליל יום טוב"),
                   ("סידור/נוסח אשכנז/פסח/שחרית יום א", "שחרית ליום טוב"),
                   ("סידור/נוסח אשכנז/פסח/מוסף יום א", "מוסף ליום טוב")], W)
    b.prayers[-1]["sections"] += b.node_sections(
        "pesach", b.get("haggadah"), "ספריא · הגדה של פסח")
    b.wiki_prayer("shavuot", "year", "שבועות",
                  "ערבית, שחרית ומוסף, תיקון ליל שבועות ומגילת רות", "שבועות",
                  [("סידור/נוסח אשכנז/שבועות/ערבית ליל א", "ערבית ליל יום טוב"),
                   ("סידור/נוסח אשכנז/שבועות/שחרית יום א", "שחרית ליום טוב"),
                   ("סידור/נוסח אשכנז/שבועות/מוסף יום א", "מוסף ליום טוב"),
                   ("סידור/נוסח אשכנז/שבועות/תיקון ליל שבועות", "תיקון ליל שבועות")], W)
    b.prayers[-1]["sections"] += [b.sec("shavuot", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["ruth"], "רות")]
    b.wiki_prayer("sukkot", "year", "סוכות והושענא רבה",
                  "ערבית ושחרית ליום טוב, הושענות, ברכות לולב וסוכה ומגילת קהלת", "סוכות",
                  [("סידור/נוסח אשכנז/סוכות/ערבית ליל א", "ערבית ליל יום טוב"),
                   ("סידור/נוסח אשכנז/סוכות/שחרית יום א", "שחרית ליום טוב"),
                   ("סידור/נוסח אשכנז/הושענות (מזרחי)", "הושענות")], W)
    b.prayers[-1]["sections"] += b.node_sections(
        "sukkot", b.get("siddur-ashkenaz", "Festivals", "Sukkot"), S)
    b.prayers[-1]["sections"] += [b.sec("sukkot", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["ecclesiastes"], "קהלת")]
    b.wiki_prayer("shemini-atzeret", "year", "שמיני עצרת ושמחת תורה",
                  "ערבית ומוסף לשמיני עצרת, הקפות לשמחת תורה", "שמיני עצרת",
                  [("סידור/נוסח אשכנז/מחזור לחג הסוכות/ערבית שמיני עצרת (מזרחי)", "ערבית לשמיני עצרת"),
                   ("סידור/נוסח אשכנז/מחזור לחג הסוכות/מוסף לשמיני עצרת", "מוסף לשמיני עצרת"),
                   ("סידור/נוסח אשכנז/מחזור לחג הסוכות/ערבית שמחת תורה", "ערבית לשמחת תורה"),
                   ("סידור/נוסח אשכנז/מחזור לחג הסוכות/הקפות לשמחת תורה", "הקפות")], W)
    b.prayer_from_node("chanukah", "year", "חנוכה", "הדלקת נרות, הנרות הללו, מעוז צור ומגילת אנטיוכוס", "חנוכה",
                       "siddur-ashkenaz", ["Festivals", "Chanukah"], S)
    for t, body in bp.wiki_html_to_sections(wiki["סידור/נוסח אשכנז/מגילת אנטיוכוס"], "מגילת אנטיוכוס"):
        b.prayers[-1]["sections"].append(b.sec("chanukah", t, body, W))
    b.wiki_prayer("purim", "year", "פורים",
                  "קריאת המגילה, שחרית לפורים ומגילת אסתר בשלמותה", "פורים",
                  [("סידור/נוסח אשכנז/פורים/קריאת המגילה", "קריאת המגילה"),
                   ("סידור/נוסח אשכנז/פורים/שחרית", "שחרית לפורים")], W)
    b.prayers[-1]["sections"] += [b.sec("purim", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["esther"], "אסתר")]
    b.prayer_from_node("fasts", "year", "תעניות ציבור וסליחות",
                       "סליחות לצום גדליה, עשרה בטבת, תענית אסתר, שבעה עשר בתמוז ויום כיפור קטן", "תעניות",
                       "siddur-ashkenaz", ["Festivals", "Selichot"], S)
    b.prayer("tisha-bav", "year", "תשעה באב",
             "מגילת איכה וקינות ללילה וליום", "ט׳ באב",
             [b.sec("tisha-bav", t, body, "ספריא · מקרא על פי המסורה")
              for t, body in bp.tanakh_sections(books["lamentations"], "איכה")]
             + b.node_sections("tisha-bav", b.get("kinnot-ashkenaz"),
                               "ספריא · קינות לתשעה באב (אשכנז)"))
    b.prayer_from_node("selichot", "yamim", "סליחות (אשכנז ליטא)",
                       "סליחות לימי אלול, ערב ראש השנה, צום גדליה ועשרת ימי תשובה", "סליחות",
                       "selichot-lita", [], "ספריא · סליחות נוסח אשכנז ליטא")
    b.prayer_from_node("selichot-polin", "yamim", "סליחות (פולין)",
                       "סליחות כמנהג פולין לימי אלול ועשרת ימי תשובה", "סליחות",
                       "selichot-polin", [], "ספריא · סליחות נוסח פולין")
    b.prayer_from_node("hatarat-nedarim", "yamim", "התרת נדרים וערב ראש השנה",
                       "התרת נדרים, עירוב תבשילין, הדלקת נרות ומנחה לערב ראש השנה", "ערב ר״ה",
                       "machzor-rh-ashkenaz", ["Annullment of Vows"], RH)
    for key in ["Eiruv Tavshilin", "Lighting the Candles", "Mincha for Erev Rosh Hashana"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "hatarat-nedarim", {key: b.get("machzor-rh-ashkenaz", key)}, RH)
    b.prayer_from_node("rosh-hashana-arvit", "yamim", "ראש השנה — ערבית וקידוש",
                       "קבלת שבת, ערבית, קידוש ואדון עולם", "ר״ה ערבית",
                       "machzor-rh-ashkenaz", ["Maariv"], RH)
    b.prayers[-1]["sections"] += b.node_sections(
        "rosh-hashana-arvit", {"Kiddush": b.get("machzor-rh-ashkenaz", "Kiddush")}, RH)
    b.prayer_from_node("rosh-hashana-shacharit", "yamim", "ראש השנה — שחרית וקריאת התורה",
                       "שחרית, פיוטים, קריאת התורה והפטרות לשני הימים", "ר״ה שחרית",
                       "machzor-rh-ashkenaz", ["The Morning Prayers"], RH)
    b.prayers[-1]["sections"] += b.node_sections(
        "rosh-hashana-shacharit", b.get("machzor-rh-ashkenaz", "Reading of the Torah"), RH)
    b.prayer_from_node("rosh-hashana-musaf", "yamim", "ראש השנה — שופר, מוסף, מנחה ותשליך",
                       "תקיעת שופר, מוסף לשני הימים, מנחה ותשליך", "ר״ה מוסף",
                       "machzor-rh-ashkenaz", ["Sounding of the Shofar"], RH)
    for key in ["Musaf", "Mincha", "Tashlich"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "rosh-hashana-musaf", {key: b.get("machzor-rh-ashkenaz", key)}, RH)
    b.prayer_from_node("yom-kippur-erev", "yamim", "ערב יום הכיפורים",
                       "כפרות, מנחה, ברכת הבנים והדלקת נרות", "ערב יו״כ",
                       "machzor-yk-ashkenaz", ["Kaporos"], YK)
    for key in ["Mincha Service for Erev Yom Kippur", "Blessing the Children", "Candle Lighting"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-erev", {key: b.get("machzor-yk-ashkenaz", key)}, YK)
    b.prayer_from_node("yom-kippur-arvit", "yamim", "יום הכיפורים — כל נדרי וערבית",
                       "כל נדרי, ערבית, אבינו מלכנו ומנהגי הלילה", "יו״כ ערבית",
                       "machzor-yk-ashkenaz", ["Kol Nidrei"], YK)
    for key in ["Maariv Service for Yom Kippur Eve", "Customs of Yom Kippur Night"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-arvit", {key: b.get("machzor-yk-ashkenaz", key)}, YK)
    b.prayer_from_node("yom-kippur-shacharit", "yamim", "יום הכיפורים — שחרית וקריאת התורה",
                       "שחרית, חזרה וסליחות, קריאת התורה, הפטרה ויזכור", "יו״כ שחרית",
                       "machzor-yk-ashkenaz", ["The Morning Prayers"], YK)
    for key in ["Reading of the Torah", "Memorial Services"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-shacharit", {key: b.get("machzor-yk-ashkenaz", key)}, YK)
    b.prayer_from_node("yom-kippur-musaf-neila", "yamim", "יום הכיפורים — מוסף, מנחה ונעילה",
                       "מוסף וסדר העבודה, עשרה הרוגי מלכות, מנחה, נעילה ומוצאי יום הכיפורים", "יו״כ מוסף",
                       "machzor-yk-ashkenaz", ["Musaf for Yom Kippur"], YK)
    for key in ["Mincha", "Neilah; Concluding Service", "Motzei Yom Kippur"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-musaf-neila", {key: b.get("machzor-yk-ashkenaz", key)}, YK)
    b.add_common_tehillim()
    return b


def build_sefard(books, wiki):
    b = NusachBuilder(books, wiki, "sefard", "ספרד (אשכנז)")
    S = "ספריא · סידור ספרד"
    RH = "ספריא · מחזור ראש השנה ספרד"
    YK = "ספריא · מחזור יום כיפור ספרד"
    b.prayer_from_node("birkot-hashachar", "daily", "השכמת הבוקר וברכות השחר",
                       "מודה אני, טלית ותפילין, ברכות השחר והתורה", "בוקר",
                       "siddur-sefard", ["Upon Arising"], S)
    b.prayer_from_node("shacharit", "daily", "שחרית של חול",
                       "קרבנות, פסוקי דזמרה, קריאת שמע, עמידה, תחנון, קריאת התורה וסיום", "שחרית",
                       "siddur-sefard", ["Weekday Shacharit"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "shacharit", b.get("siddur-sefard", "Additional Prayers "), S)
    b.prayer_from_node("mincha", "daily", "מנחה של חול", "קרבנות, עמידה, תחנון ואבינו מלכנו", "מנחה",
                       "siddur-sefard", ["Weekday Mincha"], S)
    b.prayer_from_node("arvit", "daily", "ערבית של חול", "קריאת שמע, עמידה וספירת העומר", "ערבית",
                       "siddur-sefard", ["Weekday Maariv"], S)
    b.prayer_from_node("shema-hamita", "daily", "קריאת שמע שעל המיטה", "סדר הלילה לפני השינה", "לילה",
                       "siddur-sefard", ["Bedtime Shema"], S)
    b.omer_prayer(S, b.node_sections(
        "omer", b.get("siddur-sefard", "Weekday Maariv", "Sefirat HaOmer"), S))
    b.prayer_from_node("kiddush-levana", "daily", "ברכת הלבנה", "קידוש לבנה", "לבנה",
                       "siddur-sefard", ["Kiddush Levanah"], S)
    b.prayer_from_node("erev-shabbat", "shabbat", "ערב שבת וקבלת שבת",
                       "הדלקת נרות, שיר השירים, מנחה וקבלת שבת", "ערב שבת",
                       "siddur-sefard", ["Shabbat Candle Lighting"], S)
    for key in ["Shabbat Eve Mincha", "Kabbalat Shabbat"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "erev-shabbat", {key: b.get("siddur-sefard", key)}, S)
    b.prayer_from_node("arvit-shabbat", "shabbat", "ערבית של שבת וסעודת ליל שבת",
                       "ערבית, שלום עליכם, אשת חיל, קידוש וזמירות", "ליל שבת",
                       "siddur-sefard", ["Shabbat Eve Maariv"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "arvit-shabbat", b.get("siddur-sefard", "Shabbat Evening Meal"), S)
    b.prayer_from_node("shacharit-shabbat", "shabbat", "שחרית של שבת",
                       "פסוקי דזמרה, קריאת שמע, עמידה, קריאת התורה וברכת החודש", "שחרית שבת",
                       "siddur-sefard", ["Shabbat Morning Services"], S)
    b.prayer_from_node("musaf-shabbat", "shabbat", "מוסף של שבת וסעודת היום",
                       "מוסף, קידוש היום וזמירות", "מוסף שבת",
                       "siddur-sefard", ["Musaf"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "musaf-shabbat", b.get("siddur-sefard", "Shabbat Day Meal"), S)
    b.prayer_from_node("mincha-shabbat", "shabbat", "מנחה של שבת, פרקי אבות וסעודה שלישית",
                       "קרבנות, עמידה, פרקי אבות וזמירות סעודה שלישית", "מנחה שבת",
                       "siddur-sefard", ["Shabbat Mincha"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "mincha-shabbat", b.get("siddur-sefard", "Third Meal"), S)
    b.prayer_from_node("motzei-shabbat", "shabbat", "מוצאי שבת והבדלה",
                       "הבדלה, המבדיל וזמירות מלווה מלכה", "מוצ״ש",
                       "siddur-sefard", ["Motzaei Shabbat "], S)
    b.prayer_from_node("birkat-hamazon", "brachot", "ברכת המזון",
                       "זימון, ברכת המזון וברכות אחרונות", "ברכת המזון",
                       "siddur-sefard", ["Birchat HaMazon"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "birkat-hamazon", {"Mealtime Blessings": b.get("siddur-sefard", "Mealtime Blessings")}, S)
    b.prayer_from_node("brachot-hanehenin", "brachot", "ברכות הנהנין וברכות אחרונות",
                       "מעין שלוש, בורא נפשות, ריח, שהחיינו וברכות הראייה", "ברכות",
                       "siddur-sefard", ["Blessings"], S)
    b.prayer_from_node("brachot-mitzvot", "brachot", "ברכות, מצוות ומעגל החיים",
                       "אירוסין ונישואין, שבע ברכות, ברית מילה, פדיון הבן ועירוב תבשילין", "מצוות",
                       "siddur-sefard", ["Various Blessings"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "brachot-mitzvot", {"Eruv Tavshilin": b.get("siddur-sefard", "Eruv Tavshilin")}, S)
    b.prayer_from_node("avelut", "brachot", "יזכור ואזכרת נשמות", "סדר יזכור ואל מלא רחמים", "יזכור",
                       "yizkor", [], "ספריא · יזכור")
    b.prayer_from_node("rosh-chodesh", "year", "ראש חודש",
                       "הלל, שיר של יום, ברכי נפשי, קריאת התורה ומוסף", "ראש חודש",
                       "siddur-sefard", ["Rosh Chodesh"], S)
    b.prayer_from_node("hallel", "year", "הלל", "הלל לראש חודש ולמועדים", "הלל",
                       "siddur-sefard", ["Rosh Chodesh", "Hallel"], S)
    b.prayer_from_node("regalim", "year", "שלוש רגלים — עמידה, מוסף וקידוש",
                       "קידוש, עמידה ומוסף ליום טוב, יזכור, תפילת טל וגשם", "רגלים",
                       "siddur-sefard", ["Holidays"], S)
    b.prayer_from_node("pesach", "year", "פסח והגדה של פסח",
                       "חודש ניסן, בדיקת וביעור חמץ והגדה בשלמותה", "פסח",
                       "siddur-sefard", ["Nissan"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "pesach", b.get("siddur-sefard", "Pesach Haggadah"), S)
    b.prayer_from_node("shavuot", "year", "שבועות",
                       "סדר שבועות ומגילת רות", "שבועות",
                       "siddur-sefard", ["Shavuot"], S)
    b.prayers[-1]["sections"] += [b.sec("shavuot", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["ruth"], "רות")]
    b.prayer_from_node("sukkot", "year", "סוכות והושענא רבה",
                       "נטילת לולב, הושענות לכל הימים ומגילת קהלת", "סוכות",
                       "siddur-sefard", ["Shaking Lulav"], S)
    b.prayers[-1]["sections"] += b.node_sections(
        "sukkot", b.get("siddur-sefard", "Sukkot"), S)
    b.prayers[-1]["sections"] += [b.sec("sukkot", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["ecclesiastes"], "קהלת")]
    b.prayer_from_node("shemini-atzeret", "year", "שמחת תורה",
                       "הקפות וקריאת התורה לליל שמחת תורה", "שמחת תורה",
                       "siddur-sefard", ["Simchat Torah"], S)
    b.prayer_from_node("chanukah", "year", "חנוכה",
                       "הדלקת נרות, קריאת התורה ושיר לשבת חנוכה", "חנוכה",
                       "siddur-sefard", ["Chanukah"], S)
    b.prayer_from_node("purim", "year", "פורים",
                       "פרשת זכור, קריאת המגילה, קרובץ ומגילת אסתר בשלמותה", "פורים",
                       "siddur-sefard", ["Purim"], S)
    b.prayers[-1]["sections"] += [b.sec("purim", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["esther"], "אסתר")]
    b.prayer_from_node("fasts", "year", "תעניות וסליחות",
                       "יום כיפור קטן, בה״ב, עשרה בטבת, תענית אסתר, שבעה עשר בתמוז ואל מלא", "תעניות",
                       "siddur-sefard", ["Fast Days"], S)
    for page, title in [("סידור/נוסח ספרד/סליחות לעשרה בטבת", "סליחות לעשרה בטבת"),
                        ("סידור/נוסח ספרד/סליחות לתענית אסתר", "סליחות לתענית אסתר"),
                        ("סידור/נוסח ספרד/סליחות לשבעה עשר בתמוז", "סליחות לשבעה עשר בתמוז"),
                        ("סידור/נוסח ספרד/סדר יום כיפור קטן", "סדר יום כיפור קטן")]:
        for t, body in bp.wiki_html_to_sections(wiki[page], title):
            b.prayers[-1]["sections"].append(
                b.sec("fasts", t, body, "ויקיטקסט · סידור נוסח ספרד (CC-BY-SA)"))
    b.prayer("tisha-bav", "year", "תשעה באב",
             "מגילת איכה וקינות (נוסח אשכנז מהמקור הפתוח)", "ט׳ באב",
             [b.sec("tisha-bav", t, body, "ספריא · מקרא על פי המסורה")
              for t, body in bp.tanakh_sections(books["lamentations"], "איכה")]
             + b.node_sections("tisha-bav", b.get("kinnot-ashkenaz"),
                               "ספריא · קינות לתשעה באב (אשכנז)"))
    b.prayer_from_node("yotzerot", "year", "יוצרות לארבע פרשיות ושבת הגדול",
                       "שקלים, זכור, פרה, החודש ושבת הגדול", "יוצרות",
                       "siddur-sefard", ["Yotzerot"], S)
    b.prayer_from_node("lag-baomer", "year", "שירי ל״ג בעומר", "בר יוחאי ושירי ל״ג בעומר", "ל״ג בעומר",
                       "siddur-sefard", ["Lag BaOmer Songs"], S)
    b.prayer_from_node("selichot", "yamim", "סליחות (פולין)",
                       "סליחות לימי אלול, ערב ראש השנה ועשרת ימי תשובה כמנהג פולין", "סליחות",
                       "selichot-polin", [], "ספריא · סליחות נוסח פולין")
    b.prayer_from_node("selichot-lita", "yamim", "סליחות (אשכנז ליטא)",
                       "סליחות לימי אלול ועשרת ימי תשובה כמנהג ליטא", "סליחות",
                       "selichot-lita", [], "ספריא · סליחות נוסח אשכנז ליטא")
    b.prayer_from_node("hatarat-nedarim", "yamim", "התרת נדרים וערב ראש השנה",
                       "דיני ערב ראש השנה, התרת נדרים, עירובין, הדלקת נרות ומנחה", "ערב ר״ה",
                       "machzor-rh-sefard", ["Laws of Erev Rosh Hashanah"], RH)
    for key in ["Annullment of Vows", "Yesod HaTeshuva of Rabbeinu Yonah", "Eiruv Chatzerot",
                "Eiruv Tavshilin", "Eiruv Techumin", "Lighting the Candles",
                "Mincha for Erev Rosh Hashanah"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "hatarat-nedarim", {key: b.get("machzor-rh-sefard", key)}, RH)
    b.prayer_from_node("rosh-hashana-arvit", "yamim", "ראש השנה — ערבית, קידוש ומנהגים",
                       "אחות קטנה, קבלת שבת, ערבית, קידוש ומנהגי ראש השנה", "ר״ה ערבית",
                       "machzor-rh-sefard", ["Maariv"], RH)
    for key in ["Kiddush", "Rosh Hashanah Customs"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "rosh-hashana-arvit", {key: b.get("machzor-rh-sefard", key)}, RH)
    b.prayer_from_node("rosh-hashana-shacharit", "yamim", "ראש השנה — שחרית וקריאת התורה",
                       "שחרית, קריאת התורה והפטרות לשני הימים", "ר״ה שחרית",
                       "machzor-rh-sefard", ["The Morning Prayers"], RH)
    b.prayers[-1]["sections"] += b.node_sections(
        "rosh-hashana-shacharit", b.get("machzor-rh-sefard", "Reading of the Torah"), RH)
    b.prayer_from_node("rosh-hashana-musaf", "yamim", "ראש השנה — שופר, מוסף, מנחה ותשליך",
                       "דיני שופר ותקיעות, מוסף, מנחה ותשליך", "ר״ה מוסף",
                       "machzor-rh-sefard", ["Sounding of the Shofar"], RH)
    for key in ["Musaf", "Laws of Rosh Hashanah Day", "Mincha", "Tashlich"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "rosh-hashana-musaf", {key: b.get("machzor-rh-sefard", key)}, RH)
    b.prayer_from_node("yom-kippur-erev", "yamim", "ערב יום הכיפורים",
                       "כפרות, מנחה, הדלקת נרות וברכת הבנים", "ערב יו״כ",
                       "machzor-yk-sefard", ["Kapparot"], YK)
    for key in ["Mincha Service for Erev Yom Kippur", "Candle Lighting", "Blessing the Children"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-erev", {key: b.get("machzor-yk-sefard", key)}, YK)
    b.prayer_from_node("yom-kippur-arvit", "yamim", "יום הכיפורים — כל נדרי וערבית",
                       "לפני כל נדרי, כל נדרי, ערבית ומנהגי הלילה", "יו״כ ערבית",
                       "machzor-yk-sefard", ["Before Kol Nidrei"], YK)
    for key in ["Kol Nidrei", "Maariv Service for Yom Kippur Eve", "Customs of Yom Kippur Night"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-arvit", {key: b.get("machzor-yk-sefard", key)}, YK)
    b.prayer_from_node("yom-kippur-shacharit", "yamim", "יום הכיפורים — שחרית וקריאת התורה",
                       "שחרית, חזרה, קריאת התורה, הפטרה ויזכור", "יו״כ שחרית",
                       "machzor-yk-sefard", ["The Morning Prayers"], YK)
    for key in ["Reading of the Torah", "Memorial Services"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-shacharit", {key: b.get("machzor-yk-sefard", key)}, YK)
    b.prayer_from_node("yom-kippur-musaf-neila", "yamim", "יום הכיפורים — מוסף, מנחה ונעילה",
                       "מוסף וסדר העבודה, מנחה, נעילה, מוצאי יום הכיפורים והבדלה", "יו״כ מוסף",
                       "machzor-yk-sefard", ["Musaf Service"], YK)
    for key in ["Mincha Service", "Neilah Service", "Maariv Service for Motzei Yom Kippur",
                "On Motzei Shabbat", "Kiddush Levanah", "Havdalah"]:
        b.prayers[-1]["sections"] += b.node_sections(
            "yom-kippur-musaf-neila", {key: b.get("machzor-yk-sefard", key)}, YK)
    b.prayer_from_node("segulot", "brachot", "תפילות וסגולות",
                       "נגד עין הרע, אגרת הרמב״ן, תפילת השל״ה, פרשת המן ועוד", "סגולות",
                       "siddur-sefard", ["Various Prayers & Segulot"], S)
    b.add_common_tehillim()
    return b


def build_teman(books, wiki):
    b = NusachBuilder(books, wiki, "teman", "תימן בלדי")
    W = "ויקיטקסט · סידור נוסח תימן בלדי (CC-BY-SA)"
    T = "ויקיטקסט · תכלאל עץ חיים (CC-BY-SA)"
    b.wiki_prayer("birkot-hashachar", "daily", "השכמת הבוקר וברכות השחר",
                  "סדר הנהגת הבוקר וברכות השחר", "בוקר",
                  [("תכלאל עץ חיים/סדר הנהגת הבוקר", "סדר הנהגת הבוקר"),
                   ("סידור/נוסח תימן בלדי/ברכות השחר", "ברכות השחר")], W)
    b.wiki_prayer("shacharit", "daily", "שחרית של חול",
                  "שחרית לחול ותפילת העמידה בנוסח בלדי", "שחרית",
                  [("סידור/נוסח תימן בלדי/שחרית לחול", "שחרית לחול"),
                   ("סידור/נוסח תימן בלדי/שחרית לחול/תפילת עמידה", "תפילת העמידה"),
                   ("סידור/נוסח תימן בלדי/קריאת שמע שחרית", "קריאת שמע שחרית")], W)
    b.wiki_prayer("mincha", "daily", "מנחה של חול", "מנחה לחול בנוסח בלדי", "מנחה",
                  [("סידור/נוסח תימן בלדי/מנחה לחול", "מנחה לחול")], W)
    b.wiki_prayer("arvit", "daily", "ערבית של חול", "ערבית לחול וקריאת שמע ערבית", "ערבית",
                  [("סידור/נוסח תימן בלדי/ערבית לחול", "ערבית לחול"),
                   ("סידור/נוסח תימן בלדי/קריאת שמע ערבית", "קריאת שמע ערבית")], W)
    b.wiki_prayer("shema-hamita", "daily", "קריאת שמע שעל המיטה", "סדר הלילה לפני השינה", "לילה",
                  [("סידור/נוסח תימן בלדי/קריאת שמע שעל המיטה", "קריאת שמע שעל המיטה"),
                   ("תכלאל עץ חיים/קריאת שמע שעל המטה", "קריאת שמע שעל המטה (תכלאל)")], W)
    b.omer_prayer(W)
    b.wiki_prayer("kiddush-levana", "daily", "ברכת הלבנה", "קידוש לבנה", "לבנה",
                  [("סידור/נוסח תימן בלדי/ברכת הלבנה", "ברכת הלבנה")], W)
    b.wiki_prayer("ashmorot", "daily", "אשמורות", "סליחות ובקשות לאשמורת הבוקר", "אשמורות",
                  [("סידור/נוסח תימן בלדי/אשמורות", "אשמורות")], W)
    b.wiki_prayer("erev-shabbat", "shabbat", "קבלת שבת", "קבלת שבת בנוסח בלדי", "ערב שבת",
                  [("סידור/נוסח תימן בלדי/קבלת שבת", "קבלת שבת")], W)
    b.wiki_prayer("shacharit-shabbat", "shabbat", "שחרית של שבת וזמירות",
                  "שחרית לשבת וזמירות", "שחרית שבת",
                  [("סידור/נוסח תימן בלדי/שחרית לשבת", "שחרית לשבת"),
                   ("סידור/נוסח תימן בלדי/זמירות", "זמירות")], W)
    b.wiki_prayer("birkat-hamazon", "brachot", "ברכת המזון (בלדי)",
                  "זימון וברכת המזון בנוסח בלדי בשלמותה", "ברכת המזון",
                  [("ברכת המזון/בלדי", "ברכת המזון")], W)
    b.wiki_prayer("brachot-mitzvot", "brachot", "ברכות וקדיש",
                  "ברכות וסדר הקדיש בנוסח בלדי", "ברכות",
                  [("סידור/נוסח תימן בלדי/ברכות", "ברכות"),
                   ("סידור/נוסח תימן בלדי/קדיש", "קדיש")], W)
    b.wiki_prayer("avelut", "brachot", "מספדות והצדקת הדין",
                  "סדר אבלות והצדקת הדין", "אבלות",
                  [("סידור/נוסח תימן בלדי/מספדות והצדקת הדין", "מספדות והצדקת הדין")], W)
    b.wiki_prayer("sukkot", "year", "סוכות — הושענות תימן",
                  "הושענות בנוסח תימן ומגילת קהלת", "סוכות",
                  [("הושענות/נוסח תימן", "הושענות")], W)
    b.prayers[-1]["sections"] += [b.sec("sukkot", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["ecclesiastes"], "קהלת")]
    b.wiki_prayer("chanukah", "year", "חנוכה", "הדלקת נרות חנוכה", "חנוכה",
                  [("סידור/נוסח תימן בלדי/הדלקת נרות חנוכה", "הדלקת נרות חנוכה")], W)
    b.wiki_prayer("purim", "year", "פורים",
                  "קריאת המגילה, תיקון פורים ומגילת אסתר בשלמותה", "פורים",
                  [("סידור/נוסח תימן בלדי/קריאת המגילה", "קריאת המגילה"),
                   ("סידור/נוסח תימן בלדי/תקון פורים", "תיקון פורים")], W)
    b.prayers[-1]["sections"] += [b.sec("purim", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["esther"], "אסתר")]
    b.wiki_prayer("tisha-bav", "year", "תשעה באב",
                  "ערבית, שחרית ומנחה מתכלאל עץ חיים, קינות ומגילת איכה", "ט׳ באב",
                  [("תכלאל עץ חיים/ערבית תשעה באב", "ערבית לתשעה באב"),
                   ("תכלאל עץ חיים/שחרית תשעה באב", "שחרית לתשעה באב"),
                   ("סידור/נוסח תימן בלדי/קינות לתשעה באב", "קינות לתשעה באב"),
                   ("תכלאל עץ חיים/מנחה לתשעה באב", "מנחה לתשעה באב")], T)
    b.prayers[-1]["sections"] += [b.sec("tisha-bav", t, body, "ספריא · מקרא על פי המסורה")
                                  for t, body in bp.tanakh_sections(books["lamentations"], "איכה")]
    b.wiki_prayer("hatarat-nedarim", "yamim", "ערב ראש השנה — היתר נדרים",
                  "היתר ערב ראש השנה מתכלאל עץ חיים", "ערב ר״ה",
                  [("תכלאל עץ חיים/היתר ערב ראש השנה", "היתר ערב ראש השנה")], T)
    b.wiki_prayer("rosh-hashana-arvit", "yamim", "ראש השנה — ערבית וקידוש",
                  "ערבית וקידוש של ראש השנה מתכלאל עץ חיים", "ר״ה ערבית",
                  [("תכלאל עץ חיים/תפילת ערבית ראש השנה", "ערבית ראש השנה"),
                   ("תכלאל עץ חיים/קדוש של ראש השנה", "קידוש ראש השנה")], T)
    b.wiki_prayer("rosh-hashana-shacharit", "yamim", "ראש השנה — שחרית",
                  "שחרית ראש השנה מתכלאל עץ חיים", "ר״ה שחרית",
                  [("תכלאל עץ חיים/תפילת שחרית ראש השנה", "שחרית ראש השנה")], T)
    b.wiki_prayer("rosh-hashana-musaf", "yamim", "ראש השנה — מוסף ומנחה",
                  "מוסף ומנחה לראש השנה ויום שני מתכלאל עץ חיים", "ר״ה מוסף",
                  [("תכלאל עץ חיים/מוסף ראש השנה", "מוסף ראש השנה"),
                   ("תכלאל עץ חיים/תפילת מנחה והיחיד ראש השנה", "מנחה ראש השנה"),
                   ("תכלאל עץ חיים/תפילת יום שני ראש השנה", "יום שני של ראש השנה")], T)
    b.add_common_tehillim()
    return b


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sources", default=os.path.join(ROOT, "tools", ".sources"))
    args = ap.parse_args()
    books, wiki = load_sources(args.sources)
    write_dataset(build_ashkenaz(books, wiki), "data-ashkenaz.js")
    write_dataset(build_sefard(books, wiki), "data-sefard.js")
    write_dataset(build_teman(books, wiki), "data-teman.js")


if __name__ == "__main__":
    main()
