#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
בונה את js/prayers-data.js ממקורות פתוחים, נוסח עדות המזרח בלבד.

מקורות:
- Sefaria-Export (bulk export רשמי): סידור עדות המזרח, מחזור ראש השנה עדות המזרח,
  מחזור יום כיפור עדות המזרח, סליחות עדות המזרח, תהילים וחמש מגילות.
  המהדורות מצוינות בכל קטע (תורת אמת 357 / ויקיטקסט / מקרא על פי המסורה).
- ויקיטקסט (CC-BY-SA): הגדה של פסח, קינות וסדר תשעה באב, אזהרות, תיקון הטל,
  תפילת הגשם, תיקון ליל הושענא רבה, בדיקת/ביעור חמץ ועוד השלמות.

שימוש:  python3 tools/build_prayers.py [--sources DIR]
ברירת מחדל: מוריד מקורות לתיקיית tools/.sources (מטמון) ובונה את קובץ הנתונים.
אין תלות בספריות חיצוניות.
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

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEFARIA_BASE = "https://storage.googleapis.com/sefaria-export/json/"
SEFARIA_BOOKS = {
    "siddur-edot": "Liturgy/Siddur/Siddur Edot HaMizrach/Hebrew/merged.json",
    "machzor-rh": "Liturgy/High Holidays/Machzor Rosh Hashanah Edot HaMizrach/Hebrew/merged.json",
    "machzor-yk": "Liturgy/High Holidays/Machzor Yom Kippur Edot HaMizrach/Hebrew/merged.json",
    "selichot-edot": "Liturgy/High Holidays/Selichot Edot HaMizrach/Hebrew/merged.json",
    "psalms": "Tanakh/Writings/Psalms/Hebrew/merged.json",
    "esther": "Tanakh/Writings/Esther/Hebrew/merged.json",
    "ruth": "Tanakh/Writings/Ruth/Hebrew/merged.json",
    "lamentations": "Tanakh/Writings/Lamentations/Hebrew/merged.json",
    "ecclesiastes": "Tanakh/Writings/Ecclesiastes/Hebrew/merged.json",
    "song": "Tanakh/Writings/Song of Songs/Hebrew/merged.json",
}
WIKI_PAGES = [
    "סידור/נוסח עדות המזרח/פסח/הגדה",
    "סידור/נוסח עדות המזרח/שבועות/אזהרות",
    "סידור/נוסח עדות המזרח/תשעה באב/ערבית",
    "סידור/נוסח עדות המזרח/תשעה באב/שחרית",
    "סידור/נוסח עדות המזרח/קינות לתשעה באב",
    "סידור/נוסח עדות המזרח/תשעה באב/מנחה",
    "סידור/נוסח עדות המזרח/סוכות/שחרית ליום א",
    "סידור/נוסח עדות המזרח/פסח/תיקון הטל",
    "סידור/נוסח עדות המזרח/מודעה וגילוי דעת",
    "סידור/נוסח עדות המזרח/פסח/סדר בדיקת חמץ",
    "סידור/נוסח עדות המזרח/פסח/סדר ביעור חמץ",
    "סידור/נוסח עדות המזרח/סוכות/תפילת הגשם",
    "סידור/נוסח עדות המזרח/סוכות/תיקון ליל הושענא רבה",
    "סידור/נוסח עדות המזרח/פסח/לימוד לליל שביעי של פסח",
    "סידור/נוסח עדות המזרח/ברכת המוציא לחם מן הארץ",
    "סידור/נוסח עדות המזרח/ברכה על נטילת ידיים",
    "סידור/נוסח עדות המזרח/ברכות הריח",
    "סידור/נוסח עדות המזרח/הדלקת נרות ליום טוב",
    "סידור/נוסח עדות המזרח/בורא נפשות",
    "סידור/נוסח עדות המזרח/סוכות/מוסף ליום טוב",
    "סידור/נוסח עדות המזרח/פסח/ערבית ליום א",
    "סידור/נוסח עדות המזרח/סוכות/ערבית ליום א",
    "סידור/נוסח עדות המזרח/שבועות/ערבית",
    "סידור/נוסח עדות המזרח/שמיני עצרת/ערבית",
    "הושענות/נוסח עדות המזרח",
]
SRC_SEFARIA_SIDDUR = "ספריא · סידור עדות המזרח (תורת אמת 357)"
SRC_SEFARIA_RH = "ספריא · מחזור ראש השנה עדות המזרח"
SRC_SEFARIA_YK = "ספריא · מחזור יום כיפור עדות המזרח (ויקיטקסט)"
SRC_SEFARIA_SELICHOT = "ספריא · סליחות עדות המזרח (תורת אמת)"
SRC_SEFARIA_TANAKH = "ספריא · מקרא על פי המסורה"
SRC_WIKI = "ויקיטקסט · סידור נוסח עדות המזרח (CC-BY-SA)"


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "SiddurAppBuilder/1.0 (personal project)"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()


def load_sources(srcdir):
    os.makedirs(srcdir, exist_ok=True)
    books = {}
    for name, path in SEFARIA_BOOKS.items():
        fn = os.path.join(srcdir, name + ".json")
        if not os.path.exists(fn):
            print("מוריד", name)
            open(fn, "wb").write(fetch(SEFARIA_BASE + urllib.parse.quote(path)))
        books[name] = json.load(open(fn, encoding="utf-8"))
    wiki = {}
    for title in WIKI_PAGES:
        fn = os.path.join(srcdir, "wiki-" + re.sub(r"[^\w]+", "_", title) + ".json")
        if not os.path.exists(fn):
            print("מוריד ויקיטקסט", title)
            url = "https://he.wikisource.org/w/api.php?" + urllib.parse.urlencode(
                {"action": "parse", "page": title, "prop": "text", "format": "json",
                 "formatversion": "2", "disableeditsection": "1"})
            data = json.loads(fetch(url))
            json.dump({"title": title, "html": data["parse"]["text"]},
                      open(fn, "w", encoding="utf-8"), ensure_ascii=False)
            time.sleep(0.3)
        wiki[title] = json.load(open(fn, encoding="utf-8"))["html"]
    return books, wiki


# ---------- ניקוי והמרה ל-HTML בטוח ----------
ALLOWED = {"b", "strong", "small", "big", "br", "i", "em"}


def sanitize(fragment):
    """משאיר רק תגיות הדגשה/הערה, בלי תכונות."""
    fragment = re.sub(r"<!--.*?-->", "", fragment, flags=re.S)
    fragment = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", fragment, flags=re.S | re.I)

    def repl(m):
        closing, tag = m.group(1), m.group(2).lower()
        if tag in ALLOWED:
            return f"</{tag}>" if closing else f"<{tag}>"
        return " "
    fragment = re.sub(r"<(/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>", repl, fragment)
    fragment = html_lib.unescape(fragment)
    fragment = fragment.replace("\u00a0", " ").replace("\t", " ")
    fragment = re.sub(r"[ ]{2,}", " ", fragment)
    return fragment.strip()


def plain(fragment):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html_lib.unescape(fragment))).strip()


def flatten(node):
    if isinstance(node, str):
        yield node
    elif isinstance(node, list):
        for x in node:
            yield from flatten(x)
    elif isinstance(node, dict):
        for x in node.values():
            yield from flatten(x)


def segments_to_html(segments):
    out = []
    for seg in segments:
        if not isinstance(seg, str):
            seg = " ".join(flatten(seg))
        text = plain(seg)
        if not text:
            continue
        clean = sanitize(seg)
        small_chars = sum(len(plain(m)) for m in re.findall(r"<small[^>]*>(.*?)</small>", seg, flags=re.S))
        if "<big>" in seg and len(text) <= 90:
            out.append(f'<p class="head">{clean}</p>')
        elif small_chars >= max(1, int(len(text) * 0.7)):
            out.append(f'<p class="ins">{clean}</p>')
        else:
            # שורות מרובות בתוך קטע אחד נשמרות כמעברי שורה
            clean = clean.replace("\n", "<br>")
            out.append(f"<p>{clean}</p>")
    return "\n".join(out)


def wiki_html_to_sections(page_html, default_title):
    """מפרק דף ויקיטקסט לקטעים לפי כותרות h2/h3, מחזיר [(title, html)]."""
    h = page_html
    h = re.sub(r"<!--.*?-->", "", h, flags=re.S)
    h = re.sub(r'<table[^>]*class="[^"]*navbox[^"]*"[^>]*>.*?</table>', "", h, flags=re.S)
    h = re.sub(r'<div[^>]*class="[^"]*(?:noprint|mw-editsection|printfooter)[^"]*"[^>]*>.*?</div>', "", h, flags=re.S)
    # כותרות -> סמן מיוחד
    h = re.sub(r"<h[23][^>]*>(.*?)</h[23]>", lambda m: "\n@@HEAD@@ " + plain(m.group(1)) + "\n", h, flags=re.S)
    h = re.sub(r"</(?:p|div|li|tr|blockquote)>", "\n", h)
    h = re.sub(r"<br\s*/?>", "\n", h)
    sections = []
    title = default_title
    buf = []

    def flush():
        lines = []
        for raw in buf:
            line = sanitize(raw)
            if plain(line):
                # שורת הוראה קצרה בלי ניקוד כמעט = הערה
                nikud = len(re.findall(r"[\u0591-\u05c7]", plain(line)))
                if len(plain(line)) <= 140 and nikud <= 2 and not plain(line).startswith("בָּרוּךְ"):
                    lines.append(f'<p class="ins">{line}</p>')
                else:
                    lines.append(f"<p>{line}</p>")
        if lines:
            sections.append((title, "\n".join(lines)))

    for line in h.split("\n"):
        line = line.strip()
        if line.startswith("@@HEAD@@"):
            flush()
            buf = []
            title = line.replace("@@HEAD@@", "").strip() or default_title
            # הסרת מספור תוכן עניינים וכותרות מטא
            if title in ("קישורים חיצוניים", "הערות שוליים", "ראו גם", "תוכן עניינים"):
                title = None
        elif title is not None and line:
            buf.append(line)
    flush()
    # סינון שאריות מטא של ויקיטקסט
    cleaned = []
    for t, body in sections:
        body = re.sub(r"<p[^>]*>[^<]*(?:התוכן בדף הזה|קטגוריה:|להשלים)[^<]*</p>", "", body)
        text = plain(body)
        if not text:
            continue
        if "תבנית:" in text:
            body = ('<p class="ins">הלל שלם — נוסחו המלא נמצא בתפילת ״הלל״ '
                    'שבקטגוריית מעגל השנה.</p>') if t == "הלל" else \
                   '<p class="ins">קטע זה מופיע בסידור המקורי כהפניה בלבד.</p>'
        elif text.endswith("/טעמים") or "/טעמים" in text:
            body = (f'<p class="ins">קוראים כאן {t} מתוך ספר תהילים — '
                    'הספר המלא, מנוקד, נמצא בקטגוריית ״תהילים ומגילות״.</p>')
        cleaned.append((t, body))
    # קטעים זעירים (כותרת/הפניה בלבד) מצורפים ככותרת לקטע הבא
    merged = []
    pending = ""
    for t, body in cleaned:
        if len(plain(body)) < 70:
            pending += f'<p class="head">{t}</p>' + body
            continue
        merged.append((t, pending + body))
        pending = ""
    if pending:
        if merged:
            t, body = merged[-1]
            merged[-1] = (t, body + pending)
        else:
            merged.append((default_title, pending))
    return merged


HEB_NUM = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט", "י", "י״א", "י״ב", "י״ג", "י״ד", "ט״ו",
           "ט״ז", "י״ז", "י״ח", "י״ט", "כ", "כ״א", "כ״ב", "כ״ג", "כ״ד", "כ״ה", "כ״ו", "כ״ז", "כ״ח", "כ״ט", "ל"]


def heb_num(n):
    if n <= 30:
        return HEB_NUM[n]
    tens = ["", "", "", "ל", "מ", "נ", "ס", "ע", "פ", "צ"]
    if n < 100:
        t, o = divmod(n, 10)
        if o == 0:
            return tens[t] + "׳"
        if n in (15, 16):
            return HEB_NUM[n]
        return tens[t] + "״" + HEB_NUM[o]
    hundreds = {100: "ק", 200: "ר", 300: "ש", 400: "ת"}
    h, rest = divmod(n, 100)
    base = hundreds.get(h * 100, "ק" * h)
    if rest == 0:
        return base + "׳"
    return base + "״" + heb_num(rest).replace("׳", "").replace("״", "")


def tanakh_sections(book, title_prefix, per_section_chapters=1):
    """פרקים -> קטעים, פסוק בכל פסקה עם מספר פסוק."""
    chapters = book["text"]
    sections = []
    for start in range(0, len(chapters), per_section_chapters):
        chunk = chapters[start:start + per_section_chapters]
        paras = []
        for ci, chapter in enumerate(chunk):
            ch_num = start + ci + 1
            if per_section_chapters > 1 or len(chapters) > 1:
                paras.append(f'<p class="head">{title_prefix} {heb_num(ch_num)}</p>')
            for vi, verse in enumerate(chapter):
                v = sanitize(verse)
                if plain(v):
                    paras.append(f'<p><small>{heb_num(vi + 1)}</small> {v}</p>')
        label = title_prefix + " " + heb_num(start + 1)
        if per_section_chapters > 1:
            label += "–" + heb_num(min(start + per_section_chapters, len(chapters)))
        sections.append((label, "\n".join(paras)))
    return sections


# ---------- בניית מבנה התפילות ----------
class Builder:
    def __init__(self, books, wiki):
        self.books = books
        self.wiki = wiki
        self.prayers = []
        self._sec_counter = {}

    def get(self, book, *path):
        node = self.books[book]["text"]
        for p in path:
            node = node[p]
        return node

    def sec(self, prayer_id, title, body_html, source, instruction=""):
        n = self._sec_counter.get(prayer_id, 0) + 1
        self._sec_counter[prayer_id] = n
        return {"id": f"{prayer_id}-{n}", "title": title, "instruction": instruction,
                "source": source, "text": body_html}

    def sef(self, prayer_id, title, book, path, source, instruction=""):
        node = self.get(book, *path)
        return self.sec(prayer_id, title, segments_to_html(list(flatten(node))), source, instruction)

    def wiki_secs(self, prayer_id, page_title, default_title, instruction=""):
        out = []
        for title, body in wiki_html_to_sections(self.wiki[page_title], default_title):
            out.append(self.sec(prayer_id, title, body, SRC_WIKI, instruction))
        return out

    def prayer(self, pid, category, title, desc, tag, sections):
        sections = [s for s in sections if plain(s["text"])]
        assert sections, pid
        self.prayers.append({"id": pid, "category": category, "title": title,
                             "desc": desc, "tag": tag, "sections": sections})


def build(books, wiki):
    b = Builder(books, wiki)
    S = "siddur-edot"
    RH = "machzor-rh"
    YK = "machzor-yk"

    # ===== יום־יום =====
    b.prayer("birkot-hashachar", "daily", "השכמת הבוקר וברכות השחר",
             "מודה אני, נטילת ידיים, אשר יצר, ברכות השחר וברכות התורה", "בוקר", [
                 b.sef("birkot-hashachar", "מודה אני והשכמת הבוקר", S, ["Preparatory Prayers", "Modeh Ani"], SRC_SEFARIA_SIDDUR),
                 b.sef("birkot-hashachar", "ברכות השחר", S, ["Preparatory Prayers", "Morning Blessings"], SRC_SEFARIA_SIDDUR),
                 b.sef("birkot-hashachar", "ברכות התורה", S, ["Preparatory Prayers", "Torah Blessings"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("shacharit", "daily", "שחרית של חול",
             "פתיחת אליהו, טלית ותפילין, קרבנות, פסוקי דזמרה, קריאת שמע, עמידה, תחנון וסיום", "שחרית", [
                 b.sef("shacharit", "פתיחת אליהו", S, ["Weekday Shacharit", "Petichat Eliyahu"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "סדר עטיפת ציצית", S, ["Weekday Shacharit", "Order of Talit"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "סדר הנחת תפילין", S, ["Weekday Shacharit", "Order of Tefillin"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "תפילת חנה", S, ["Weekday Shacharit", "Hanna's Prayer"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "קרבנות וסדר הבוקר", S, ["Weekday Shacharit", "Morning Prayer"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "פטום הקטורת", S, ["Weekday Shacharit", "Incense Offering"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "הודו", S, ["Weekday Shacharit", "Hodu"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "פסוקי דזמרה", S, ["Weekday Shacharit", "Pesukei D'Zimra"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "קריאת שמע וברכותיה", S, ["Weekday Shacharit", "The Shema"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "תפילת העמידה", S, ["Weekday Shacharit", "Amida"], SRC_SEFARIA_SIDDUR,
                       "כולל בתוכו את תוספות העונה: משיב הרוח/מוריד הטל, ותן טל ומטר/ברכנו, יעלה ויבוא, על הנסים, עננו ועשרת ימי תשובה — כמסומן בהערות."),
                 b.sef("shacharit", "וידוי ותחנון", S, ["Weekday Shacharit", "Vidui"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "הוצאת ספר תורה (שני וחמישי)", S, ["Weekday Shacharit", "Torah Reading"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "אשרי", S, ["Weekday Shacharit", "Ashrei"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "ובא לציון", S, ["Weekday Shacharit", "Uva LeSion"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "בית יעקב", S, ["Weekday Shacharit", "Beit Yaakov"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "שיר של יום", S, ["Weekday Shacharit", "Song of the Day"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "קוה וסיום", S, ["Weekday Shacharit", "Kaveh"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "עלינו לשבח וקדיש", S, ["Weekday Shacharit", "Alenu"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "י״ג עיקרים", S, ["Additions for Shacharit", "Thirteen Principles of Faith"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit", "עשר זכירות", S, ["Additions for Shacharit", "Ten Remembrances"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("mincha", "daily", "מנחה של חול", "קרבנות, אשרי, עמידה, וידוי ועלינו", "מנחה", [
        b.sef("mincha", "קרבנות ואשרי", S, ["Weekday Mincha", "Offerings"], SRC_SEFARIA_SIDDUR),
        b.sef("mincha", "תפילת העמידה", S, ["Weekday Mincha", "Amida"], SRC_SEFARIA_SIDDUR,
              "כולל יעלה ויבוא, על הנסים, עננו (בתענית) ונחם (בתשעה באב) כמסומן בהערות."),
        b.sef("mincha", "וידוי ותחנון", S, ["Weekday Mincha", "Vidui"], SRC_SEFARIA_SIDDUR),
        b.sef("mincha", "עלינו לשבח", S, ["Weekday Mincha", "Alenu"], SRC_SEFARIA_SIDDUR),
    ])
    b.prayer("arvit", "daily", "ערבית של חול", "ברכו, קריאת שמע וברכותיה, עמידה ועלינו", "ערבית", [
        b.sef("arvit", "ברכו ופתיחה", S, ["Weekday Arvit", "Barchu"], SRC_SEFARIA_SIDDUR),
        b.sef("arvit", "קריאת שמע וברכותיה", S, ["Weekday Arvit", "The Shema"], SRC_SEFARIA_SIDDUR),
        b.sef("arvit", "תפילת העמידה", S, ["Weekday Arvit", "Amidah"], SRC_SEFARIA_SIDDUR),
        b.sef("arvit", "עלינו לשבח", S, ["Weekday Arvit", "Alenu"], SRC_SEFARIA_SIDDUR),
    ])
    b.prayer("shema-hamita", "daily", "קריאת שמע שעל המיטה", "סדר הלילה לפני השינה", "לילה", [
        b.sef("shema-hamita", "קריאת שמע שעל המיטה", S, ["Bedtime Shema"], SRC_SEFARIA_SIDDUR),
    ])
    b.prayer("omer", "daily", "ספירת העומר", "הברכה, הספירה של היום וסדר הספירה המלא", "עומר", [
        b.sec("omer", "הספירה של היום",
              "<p class=\"ins\">בלילה, אחרי צאת הכוכבים. הספירה המוצגת כאן היא לפי התאריך שנבחר באפליקציה.</p>"
              "<p>{{OMER_COUNT}}</p>", "חישוב האפליקציה לפי התאריך העברי"),
        b.sef("omer", "סדר ספירת העומר המלא", S, ["Counting of the Omer"], SRC_SEFARIA_SIDDUR),
    ])
    b.prayer("kiddush-levana", "daily", "ברכת הלבנה", "קידוש לבנה במוצאי שבת ובימות החודש", "לבנה", [
        b.sef("kiddush-levana", "ברכת הלבנה", S, ["Blessing of the Moon"], SRC_SEFARIA_SIDDUR),
    ])
    b.prayer("tikkun-chatzot", "daily", "תיקון חצות", "לשם ייחוד, תיקון רחל ותיקון לאה", "חצות", [
        b.sef("tikkun-chatzot", "לשם ייחוד ופתיחה", S, ["The Midnight Rite", "LeShem Yichud"], SRC_SEFARIA_SIDDUR),
        b.sef("tikkun-chatzot", "תיקון רחל", S, ["The Midnight Rite", "Tikkun Rachel"], SRC_SEFARIA_SIDDUR),
        b.sef("tikkun-chatzot", "תיקון לאה", S, ["The Midnight Rite", "Tikkun Leah"], SRC_SEFARIA_SIDDUR),
    ])

    # ===== שבת =====
    b.prayer("erev-shabbat", "shabbat", "ערב שבת וקבלת שבת",
             "הדלקת נרות, שיר השירים וקבלת שבת (מנחה של ערב שבת — כמנחה של חול)", "ערב שבת", [
                 b.sef("erev-shabbat", "הדלקת נרות שבת", S, ["Shabbat Candle Lighting"], SRC_SEFARIA_SIDDUR),
                 b.sef("erev-shabbat", "שיר השירים", S, ["Song of Songs"], SRC_SEFARIA_SIDDUR),
                 b.sef("erev-shabbat", "קבלת שבת", S, ["Kabbalat Shabbat"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("arvit-shabbat", "shabbat", "ערבית של שבת וסעודת ליל שבת",
             "ערבית, מגן אבות, שלום עליכם, אשת חיל, קידוש וזמירות", "ליל שבת", [
                 b.sef("arvit-shabbat", "ברכו ופתיחה", S, ["Shabbat Arvit", "Barchu"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "קריאת שמע וברכותיה", S, ["Shabbat Arvit", "The Shema"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "עמידה ומגן אבות", S, ["Shabbat Arvit", "Magen Avot"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "עלינו וסיום", S, ["Shabbat Arvit", "Alenu"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "שלום עליכם", S, ["Shabbat Evening", "Shalom Alekhem"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "אשת חיל", S, ["Shabbat Evening", "Eshet Hayil"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "אתקינו סעודתא", S, ["Shabbat Evening", "Atkenu Seudata"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "קידוש ליל שבת", S, ["Shabbat Evening", "Kiddush"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "ברכת הבנים", S, ["Shabbat Evening", "Blessing of Children"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "סעודה ראשונה", S, ["Shabbat Evening", "First Meal"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "זוהר לסעודה ראשונה", S, ["Shabbat Evening", "Zohar"], SRC_SEFARIA_SIDDUR),
                 b.sef("arvit-shabbat", "זמירות ליל שבת", S, ["Shabbat Evening", "Songs for Shabbat"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("shacharit-shabbat", "shabbat", "שחרית של שבת",
             "מזמורי שבת, פסוקי דזמרה, נשמת, קריאת שמע, עמידה, סדר קריאת התורה וברכת החודש", "שחרית שבת", [
                 b.sef("shacharit-shabbat", "מזמורים לשבת", S, ["Shabbat Shacharit", "Psalms for Shabbat"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "פסוקי דזמרה ונשמת", S, ["Shabbat Shacharit", "Pesukei D'Zimra"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "קריאת שמע וברכותיה", S, ["Shabbat Shacharit", "The Shema"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "תפילת העמידה", S, ["Shabbat Shacharit", "Amidah"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "סדר קריאת התורה", S, ["Shabbat Shacharit", "Torah Reading"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "ברכת הגומל", S, ["Shabbat Shacharit", "HaGomel"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "זבד הבת", S, ["Shabbat Shacharit", "Zeved HaBat"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "שבת חתן", S, ["Shabbat Shacharit", "Shabbat Chatan"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "ברכות ההפטרה", S, ["Shabbat Shacharit", "Haftarah"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "ברכת החודש", S, ["Shabbat Shacharit", "Birkat HaChodesh"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "הכרזת תענית", S, ["Shabbat Shacharit", "Announcement of Fast"], SRC_SEFARIA_SIDDUR),
                 b.sef("shacharit-shabbat", "מי שברך לקהל", S, ["Shabbat Shacharit", "Mi Sheberach"], SRC_SEFARIA_SIDDUR,
                       "לרפואה שלמה: {{REFUAH_NAMES}}"),
                 b.sef("shacharit-shabbat", "אשרי וסיום", S, ["Shabbat Shacharit", "Ashrei"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("musaf-shabbat", "shabbat", "מוסף של שבת וסעודת היום",
             "מוסף, פטום הקטורת, עלינו, סעודה שנייה וקידוש היום", "מוסף שבת", [
                 b.sef("musaf-shabbat", "מוסף של שבת", S, ["Shabbat Mussaf", "Amida"], SRC_SEFARIA_SIDDUR),
                 b.sef("musaf-shabbat", "פטום הקטורת", S, ["Shabbat Mussaf", "Incense Offering"], SRC_SEFARIA_SIDDUR),
                 b.sef("musaf-shabbat", "עלינו לשבח", S, ["Shabbat Mussaf", "Alenu"], SRC_SEFARIA_SIDDUR),
                 b.sef("musaf-shabbat", "סדר סעודה שנייה", S, ["Daytime Meal", "Daytime Meal"], SRC_SEFARIA_SIDDUR),
                 b.sef("musaf-shabbat", "קידוש היום", S, ["Daytime Meal", "Kiddush"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("mincha-shabbat", "shabbat", "מנחה של שבת וסעודה שלישית",
             "קרבנות, ובא לציון, עמידה, צדקתך וסעודה שלישית", "מנחה שבת", [
                 b.sef("mincha-shabbat", "קרבנות ואשרי", S, ["Shabbat Mincha", "Offerings"], SRC_SEFARIA_SIDDUR),
                 b.sef("mincha-shabbat", "ובא לציון וקריאת התורה", S, ["Shabbat Mincha", "Uva LeSion"], SRC_SEFARIA_SIDDUR),
                 b.sef("mincha-shabbat", "תפילת העמידה", S, ["Shabbat Mincha", "Amida"], SRC_SEFARIA_SIDDUR),
                 b.sef("mincha-shabbat", "עלינו וצדקתך", S, ["Shabbat Mincha", "Alenu"], SRC_SEFARIA_SIDDUR),
                 b.sef("mincha-shabbat", "סעודה שלישית", S, ["Third Meal"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("motzei-shabbat", "shabbat", "מוצאי שבת והבדלה",
             "ויהי נועם, הבדלה, שירים למוצאי שבת, ויתן לך וסעודה רביעית", "מוצ״ש", [
                 b.sef("motzei-shabbat", "לפני ההבדלה", S, ["Havdalah", "Before Havdalah"], SRC_SEFARIA_SIDDUR),
                 b.sef("motzei-shabbat", "סדר הבדלה", S, ["Havdalah", "Havdala"], SRC_SEFARIA_SIDDUR),
                 b.sef("motzei-shabbat", "שירים למוצאי שבת", S, ["Havdalah", "Motzei Shabbat Songs"], SRC_SEFARIA_SIDDUR),
                 b.sef("motzei-shabbat", "ויתן לך", S, ["Havdalah", "Veyiten Lecha"], SRC_SEFARIA_SIDDUR),
                 b.sef("motzei-shabbat", "סעודה רביעית", S, ["Havdalah", "Fourth Meal"], SRC_SEFARIA_SIDDUR),
             ])
    avot = list(flatten(b.get(S, "Mishna Study for Shabbat", "Pirkei Avot")))
    b.prayer("pirkei-avot", "shabbat", "פרקי אבות ומשניות שבת",
             "משניות לסעודות שבת ופרקי אבות א–ו בשלמותם", "אבות", [
                 b.sef("pirkei-avot", "משניות לסעודה ראשונה", S, ["Mishna Study for Shabbat", "First Meal"], SRC_SEFARIA_SIDDUR),
                 b.sef("pirkei-avot", "משניות לסעודה שנייה", S, ["Mishna Study for Shabbat", "Second Meal"], SRC_SEFARIA_SIDDUR),
                 b.sef("pirkei-avot", "משניות לסעודה שלישית", S, ["Mishna Study for Shabbat", "Third Meal"], SRC_SEFARIA_SIDDUR),
                 b.sec("pirkei-avot", "פרקי אבות", segments_to_html(avot), SRC_SEFARIA_SIDDUR),
             ])

    # ===== ברכות ומצוות =====
    b.prayer("birkat-hamazon", "brachot", "ברכת המזון",
             "זימון, ברכת המזון בשלמותה עם יעלה ויבוא ועל הנסים, ומים אחרונים", "ברכת המזון",
             [b.sef("birkat-hamazon", "ברכת המזון", S, ["Post Meal Blessing"], SRC_SEFARIA_SIDDUR),
              b.sec("birkat-hamazon", "מים אחרונים",
                    "<p class=\"ins\">לפני ברכת המזון נוטלים את שני הפרקים של אצבעות הידיים ואת פרק האגודל כולו, כף היד כלפי מעלה, פעם ימין ופעם שמאל.</p>",
                    SRC_WIKI)])
    b.prayer("brachot-hanehenin", "brachot", "ברכות הנהנין וברכות אחרונות",
             "המוציא, מזונות, גפן, עץ, אדמה, שהכל, מעין שלוש, בורא נפשות, ריח ושהחיינו", "ברכות",
             b.wiki_secs("brachot-hanehenin", "סידור/נוסח עדות המזרח/ברכה על נטילת ידיים", "נטילת ידיים לסעודה")
             + b.wiki_secs("brachot-hanehenin", "סידור/נוסח עדות המזרח/ברכת המוציא לחם מן הארץ", "המוציא")
             + [b.sef("brachot-hanehenin", "ברכות הנהנין", S, ["Blessings on Enjoyments"], SRC_SEFARIA_SIDDUR),
                b.sef("brachot-hanehenin", "ברכת מעין שלוש (על המחיה)", S, ["Al Hamihya"], SRC_SEFARIA_SIDDUR)]
             + b.wiki_secs("brachot-hanehenin", "סידור/נוסח עדות המזרח/בורא נפשות", "בורא נפשות")
             + b.wiki_secs("brachot-hanehenin", "סידור/נוסח עדות המזרח/ברכות הריח", "ברכות הריח"))
    b.prayer("brachot-mitzvot", "brachot", "ברכות, מצוות ומעגל החיים",
             "אירוסין וחופה, שבע ברכות, ברית מילה, פדיון הבן, מזוזה, מעקה, חלה, טבילת כלים, תרומות ומעשרות, קשת, ברקים ורעמים, תרופה, תפילת הדרך והדלקת נרות יום טוב",
             "מצוות",
             [b.sef("brachot-mitzvot", "סדר אירוסין וחופה", S, ["Assorted Blessings and Prayers", "Marriage"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "שבע ברכות", S, ["Assorted Blessings and Prayers", "Sheva Berachot"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "סדר ברית מילה", S, ["Assorted Blessings and Prayers", "Brit Mila"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "סדר פדיון הבן", S, ["Assorted Blessings and Prayers", "Redeeming the First Born"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "ברכת המזוזה", S, ["Assorted Blessings and Prayers", "Mezuza"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "ברכת המעקה", S, ["Assorted Blessings and Prayers", "Building a Fence"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "הפרשת חלה", S, ["Assorted Blessings and Prayers", "Separating Hallah"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "טבילת כלים", S, ["Assorted Blessings and Prayers", "Tevillat Kelim"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "הפרשת תרומות ומעשרות", S, ["Assorted Blessings and Prayers", "Separating Tithes"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "ברכת הקשת", S, ["Assorted Blessings and Prayers", "Rainbow"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "ברקים ורעמים", S, ["Assorted Blessings and Prayers", "Blessings on Lighting and Thunder"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "תפילה לפני נטילת תרופה", S, ["Assorted Blessings and Prayers", "Prayer for Taking Medicine"], SRC_SEFARIA_SIDDUR),
              b.sef("brachot-mitzvot", "תפילת הדרך", S, ["Assorted Blessings and Prayers", "Traveler's Prayer"], SRC_SEFARIA_SIDDUR)]
             + b.wiki_secs("brachot-mitzvot", "סידור/נוסח עדות המזרח/הדלקת נרות ליום טוב", "הדלקת נרות יום טוב"))
    b.prayer("avelut", "brachot", "אבלות, השכבה ואזכרה",
             "קריעה ודיין האמת, צידוק הדין, ברכת המזון לאבלים, השכבה לאיש ולאשה וברכת בית העלמין", "אבלות", [
                 b.sef("avelut", "אבלות והשכבה", S, ["Fast Days and Mourning", "Mourning"], SRC_SEFARIA_SIDDUR,
                       "לעילוי נשמת: {{NISHMAT_NAMES}}"),
             ])
    return b


def build_year(b):
    S = "siddur-edot"
    RH = "machzor-rh"
    YK = "machzor-yk"

    # ===== מעגל השנה =====
    b.prayer("rosh-chodesh", "year", "ראש חודש",
             "סדר היום: שחרית עם יעלה ויבוא, הלל, קריאת התורה, מוסף, ברכי נפשי וסיום", "ראש חודש", [
                 b.sec("rosh-chodesh", "סדר היום בראש חודש",
                       "<p class=\"ins\">שחרית של חול עם יעלה ויבוא בעמידה ובברכת המזון, אחרי העמידה הלל (בדילוג כמנהג עדות המזרח), "
                       "קדיש תתקבל, הוצאת ספר תורה וקריאה לראש חודש, אשרי ובא לציון, מוסף של ראש חודש, שיר של יום, ברכי נפשי, קוה, פטום הקטורת ועלינו.</p>",
                       "סדר היום לפי הסידור"),
                 b.sef("rosh-chodesh", "סדר ראש חודש", S, ["Rosh Hodesh", "Rosh Hodesh"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "הלל לראש חודש ולמועדים", S, ["Rosh Hodesh", "Hallel"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "ובא לציון", S, ["Rosh Hodesh", "Uva LeSion"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "שיר של יום", S, ["Rosh Hodesh", "Song of the Day"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "מוסף של ראש חודש", S, ["Rosh Hodesh", "Mussaf"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "ברכי נפשי", S, ["Rosh Hodesh", "Barchi Nafshi"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "קוה", S, ["Rosh Hodesh", "Kaveh"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "פטום הקטורת", S, ["Rosh Hodesh", "Incense Offering"], SRC_SEFARIA_SIDDUR),
                 b.sef("rosh-chodesh", "עלינו לשבח", S, ["Rosh Hodesh", "Alenu"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("hallel", "year", "הלל", "הלל שלם למועדים וחנוכה, הלל בדילוג לראש חודש וחול המועד פסח", "הלל", [
        b.sef("hallel", "הלל", S, ["Rosh Hodesh", "Hallel"], SRC_SEFARIA_SIDDUR,
              "בראש חודש ובחול המועד פסח מדלגים כמסומן בסידור; במועדים ובחנוכה הלל שלם."),
    ])
    musaf_regalim = list(flatten(b.get(S, "Prayers for Three Festivals", "Mussaf")))
    chunk = (len(musaf_regalim) + 2) // 3
    b.prayer("regalim", "year", "שלוש רגלים — עמידה ומוסף",
             "עמידה לערבית, שחרית ומנחה של יום טוב, ומוסף לשלוש רגלים עם תפילת טל וגשם", "רגלים", [
                 b.sef("regalim", "תפילה לשלוש רגלים", S, ["Prayers for Three Festivals", "Prayers for Three Festivals"], SRC_SEFARIA_SIDDUR),
                 b.sef("regalim", "עמידה של יום טוב", S, ["Prayers for Three Festivals", "Amidah"], SRC_SEFARIA_SIDDUR,
                       "בפסח: חג המצות, בשבועות: חג השבועות, בסוכות: חג הסוכות — כמסומן בהערות."),
                 b.sec("regalim", "מוסף לשלוש רגלים (א)", segments_to_html(musaf_regalim[:chunk]), SRC_SEFARIA_SIDDUR),
                 b.sec("regalim", "מוסף לשלוש רגלים (ב)", segments_to_html(musaf_regalim[chunk:2 * chunk]), SRC_SEFARIA_SIDDUR),
                 b.sec("regalim", "מוסף לשלוש רגלים (ג)", segments_to_html(musaf_regalim[2 * chunk:]), SRC_SEFARIA_SIDDUR),
                 b.sef("regalim", "מזמור לפסח", S, ["Prayers for Three Festivals", "Song for Passover"], SRC_SEFARIA_SIDDUR),
                 b.sef("regalim", "מזמור לשבועות", S, ["Prayers for Three Festivals", "Song for Shavuot"], SRC_SEFARIA_SIDDUR),
                 b.sef("regalim", "מזמור לסוכות", S, ["Prayers for Three Festivals", "Song for Sukkot"], SRC_SEFARIA_SIDDUR),
                 b.sef("regalim", "מזמור לשמיני עצרת", S, ["Prayers for Three Festivals", "Song for Shemini Atzeret"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("pesach", "year", "פסח",
             "בדיקת וביעור חמץ, ערבית ליום טוב, הגדה של פסח בשלמותה, תיקון הטל ולימוד ליל שביעי", "פסח",
             b.wiki_secs("pesach", "סידור/נוסח עדות המזרח/פסח/סדר בדיקת חמץ", "סדר בדיקת חמץ")
             + b.wiki_secs("pesach", "סידור/נוסח עדות המזרח/פסח/סדר ביעור חמץ", "סדר ביעור חמץ")
             + b.wiki_secs("pesach", "סידור/נוסח עדות המזרח/פסח/ערבית ליום א", "ערבית ליום טוב של פסח")
             + b.wiki_secs("pesach", "סידור/נוסח עדות המזרח/פסח/הגדה", "הגדה של פסח")
             + b.wiki_secs("pesach", "סידור/נוסח עדות המזרח/פסח/תיקון הטל", "תיקון הטל")
             + b.wiki_secs("pesach", "סידור/נוסח עדות המזרח/פסח/לימוד לליל שביעי של פסח", "לימוד לליל שביעי של פסח"))
    b.prayer("shavuot", "year", "שבועות",
             "ערבית ליום טוב, מזמור לשבועות, אזהרות, מגילת רות וסדר תיקון ליל שבועות", "שבועות",
             b.wiki_secs("shavuot", "סידור/נוסח עדות המזרח/שבועות/ערבית", "ערבית ליום טוב של שבועות")
             + [b.sef("shavuot", "מזמור לשבועות", S, ["Prayers for Three Festivals", "Song for Shavuot"], SRC_SEFARIA_SIDDUR),
                b.sec("shavuot", "סדר תיקון ליל שבועות",
                      "<p class=\"ins\">מנהג ישראל מימי בית יוסף ללמוד כל ליל שבועות: שלושה פסוקים ראשונים ואחרונים מכל פרשה ומכל ספר בנ״ך עם קטעים נבחרים, "
                      "מניין תרי״ג המצוות לרמב״ם על סדר פסוקי התורה, מדרשים וזוהר על מתן תורה, והאידרא. "
                      "הנוסח המלא של התיקון אינו במאגר הפתוח שממנו נבנה הסידור — כאן הסדר, והאזהרות ומגילת רות בשלמותן.</p>",
                      SRC_WIKI)]
             + b.wiki_secs("shavuot", "סידור/נוסח עדות המזרח/שבועות/אזהרות", "אזהרות")
             + [b.sec("shavuot", t, body, SRC_SEFARIA_TANAKH) for t, body in tanakh_sections(books_ruth(b), "רות")])
    b.prayer("sukkot", "year", "סוכות והושענא רבה",
             "ערבית ושחרית ומוסף ליום טוב, מזמור לסוכות, מגילת קהלת, תפילת הגשם ותיקון ליל הושענא רבה", "סוכות",
             b.wiki_secs("sukkot", "סידור/נוסח עדות המזרח/סוכות/ערבית ליום א", "ערבית ליום טוב של סוכות")
             + b.wiki_secs("sukkot", "סידור/נוסח עדות המזרח/סוכות/שחרית ליום א", "שחרית ליום טוב של סוכות")
             + b.wiki_secs("sukkot", "סידור/נוסח עדות המזרח/סוכות/מוסף ליום טוב", "מוסף ליום טוב")
             + [b.sef("sukkot", "מזמור לסוכות", S, ["Prayers for Three Festivals", "Song for Sukkot"], SRC_SEFARIA_SIDDUR)]
             + [b.sec("sukkot", t, body, SRC_SEFARIA_TANAKH) for t, body in tanakh_sections(b.books["ecclesiastes"], "קהלת")]
             + [b.sec("sukkot", "ברכות סוכות וארבעת המינים",
                      "<p class=\"ins\">ביום הראשון מברכים על הלולב ושהחיינו, ובכל יום שאחריו על הלולב בלבד (בשבת אין נוטלים לולב). "
                      "על הישיבה בסוכה מברכים בכל סעודה שבה אוכלים פת.</p>"
                      "<p>בָּרוּךְ אַתָּה יְהֹוָה אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, אֲשֶׁר קִדְּשָׁנוּ בְּמִצְו‍ֹתָיו וְצִוָּנוּ עַל נְטִילַת לוּלָב.</p>"
                      "<p>בָּרוּךְ אַתָּה יְהֹוָה אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, שֶׁהֶחֱיָנוּ וְקִיְּמָנוּ וְהִגִּיעָנוּ לַזְּמַן הַזֶּה.</p>"
                      "<p>בָּרוּךְ אַתָּה יְהֹוָה אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם, אֲשֶׁר קִדְּשָׁנוּ בְּמִצְו‍ֹתָיו וְצִוָּנוּ לֵישֵׁב בַּסֻּכָּה.</p>"
                      "<p class=\"ins\">הושענות: בכל יום מחול המועד מקיפים את הבימה עם הלולב; בהושענא רבה שבע הקפות. הנוסח המלא מובא בהמשך.</p>",
                      "נוסח הברכות המסורתי"),
                b.sec("sukkot", "תפילת הגשם",
                      "<p class=\"ins\">נאמרת במוסף של שמיני עצרת, לפני חזרת הש״ץ. מאז מתחילים לומר משיב הרוח ומוריד הגשם בעמידה.</p>",
                      SRC_WIKI)]
             + b.wiki_secs("sukkot", "הושענות/נוסח עדות המזרח", "הושענות")
             + b.wiki_secs("sukkot", "סידור/נוסח עדות המזרח/סוכות/תפילת הגשם", "תפילת הגשם")
             + b.wiki_secs("sukkot", "סידור/נוסח עדות המזרח/סוכות/תיקון ליל הושענא רבה", "תיקון ליל הושענא רבה"))
    b.prayer("shemini-atzeret", "year", "שמיני עצרת ושמחת תורה",
             "ערבית ליום טוב ומזמור לשמיני עצרת (עמידה ומוסף — בשלוש רגלים)", "שמיני עצרת",
             b.wiki_secs("shemini-atzeret", "סידור/נוסח עדות המזרח/שמיני עצרת/ערבית",
    "הושענות/נוסח עדות המזרח", "ערבית לשמיני עצרת")
             + [b.sef("shemini-atzeret", "מזמור לשמיני עצרת", S, ["Prayers for Three Festivals", "Song for Shemini Atzeret"], SRC_SEFARIA_SIDDUR)])
    b.prayer("chanukah", "year", "חנוכה",
             "הדלקת נרות, שחרית לחנוכה, הלל שלם ועל הנסים", "חנוכה", [
                 b.sef("chanukah", "הדלקת נרות חנוכה", S, ["Hanukkah", "Menorah Lighting"], SRC_SEFARIA_SIDDUR),
                 b.sef("chanukah", "שחרית לחנוכה", S, ["Hanukkah", "Shacharit"], SRC_SEFARIA_SIDDUR),
                 b.sef("chanukah", "הלל שלם", S, ["Rosh Hodesh", "Hallel"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("purim", "year", "פורים",
             "שבת זכור, ברכות המגילה, מגילת אסתר בשלמותה וסדר יום פורים", "פורים",
             [b.sef("purim", "שבת זכור ופרשת זכור", S, ["Purim", "Shabbat Zachor"], SRC_SEFARIA_SIDDUR),
              b.sef("purim", "ברכות קריאת המגילה", S, ["Purim", "Megillah Reading"], SRC_SEFARIA_SIDDUR)]
             + [b.sec("purim", t, body, SRC_SEFARIA_TANAKH) for t, body in tanakh_sections(b.books["esther"], "אסתר")]
             + [b.sef("purim", "סדר יום פורים", S, ["Purim", "Purim Day"], SRC_SEFARIA_SIDDUR)])
    b.prayer("nissan", "year", "חודש ניסן",
             "ברכת האילנות וסדר לימוד לחודש ניסן", "ניסן", [
                 b.sef("nissan", "ברכת האילנות", S, ["Nissan", "Blessing of the Trees"], SRC_SEFARIA_SIDDUR),
                 b.sef("nissan", "סדר לימוד לחודש ניסן", S, ["Nissan", "Learning of the Day"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("fasts", "year", "תעניות ציבור",
             "סליחות לצום גדליה, עשרה בטבת, תענית אסתר ושבעה עשר בתמוז, וקריאת התורה לתענית", "תעניות", [
                 b.sef("fasts", "צום גדליה", S, ["Fast Days and Mourning", "Fast of Gedalya"], SRC_SEFARIA_SIDDUR),
                 b.sef("fasts", "עשרה בטבת", S, ["Fast Days and Mourning", "Tenth of Tevet"], SRC_SEFARIA_SIDDUR),
                 b.sef("fasts", "תענית אסתר", S, ["Fast Days and Mourning", "Fast of Esther"], SRC_SEFARIA_SIDDUR),
                 b.sef("fasts", "שבעה עשר בתמוז", S, ["Fast Days and Mourning", "Seventeenth of Tammuz"], SRC_SEFARIA_SIDDUR),
                 b.sef("fasts", "קריאת התורה לתענית ציבור", S, ["Fast Days and Mourning", "Torah Reading for Fast Days"], SRC_SEFARIA_SIDDUR),
             ])
    b.prayer("tisha-bav", "year", "תשעה באב",
             "ערבית, מגילת איכה, קינות ללילה וליום, שחרית ומנחה עם עננו ונחם", "ט׳ באב",
             b.wiki_secs("tisha-bav", "סידור/נוסח עדות המזרח/תשעה באב/ערבית", "ערבית לתשעה באב")
             + [b.sec("tisha-bav", t, body, SRC_SEFARIA_TANAKH) for t, body in tanakh_sections(b.books["lamentations"], "איכה")]
             + b.wiki_secs("tisha-bav", "סידור/נוסח עדות המזרח/קינות לתשעה באב", "קינות לתשעה באב")
             + b.wiki_secs("tisha-bav", "סידור/נוסח עדות המזרח/תשעה באב/שחרית", "שחרית וקינות ליום")
             + b.wiki_secs("tisha-bav", "סידור/נוסח עדות המזרח/תשעה באב/מנחה", "מנחה לתשעה באב"))

    # ===== ימים נוראים =====
    selichot = list(flatten(b.books["selichot-edot"]["text"]))
    chunk = (len(selichot) + 3) // 4
    b.prayer("selichot", "yamim", "סליחות",
             "סדר הסליחות לעדות המזרח לאלול, לעשרת ימי תשובה ולערב יום הכיפורים", "סליחות",
             [b.sec("selichot", f"סדר הסליחות ({heb_num(i + 1)})",
                    segments_to_html(selichot[i * chunk:(i + 1) * chunk]), SRC_SEFARIA_SELICHOT)
              for i in range(4)])
    b.prayer("hatarat-nedarim", "yamim", "התרת נדרים וערב ראש השנה",
             "התרת נדרים וקללות, מודעה וגילוי דעת, עירוב תבשילין והדלקת נרות", "ערב ר״ה",
             [b.sef("hatarat-nedarim", "התרת נדרים וקללות", RH, ["Annulment of Vows and Curses"], SRC_SEFARIA_RH)]
             + b.wiki_secs("hatarat-nedarim", "סידור/נוסח עדות המזרח/מודעה וגילוי דעת", "מודעה וגילוי דעת")
             + [b.sef("hatarat-nedarim", "עירוב תבשילין", RH, ["Eiruv Tavshilin"], SRC_SEFARIA_RH),
                b.sef("hatarat-nedarim", "הדלקת נרות", RH, ["Candle Lighting"], SRC_SEFARIA_RH)])
    b.prayer("rosh-hashana-arvit", "yamim", "ראש השנה — מנחה, ערבית וסדר הלילה",
             "מנחה לערב ראש השנה, קבלת שבת, ערבית, קידוש, סדר הסימנים ולימוד הלילה", "ר״ה ערבית", [
                 b.sef("rosh-hashana-arvit", "מנחה לערב ראש השנה — קרבנות", RH, ["Mincha for Erev Rosh Hashana", "Korbanot"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "מנחה — אשרי", RH, ["Mincha for Erev Rosh Hashana", "Ashrei"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "מנחה — עמידה", RH, ["Mincha for Erev Rosh Hashana", "Amidah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "מנחה — עלינו", RH, ["Mincha for Erev Rosh Hashana", "Aleinu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "קבלת שבת (כשחל בשבת)", RH, ["Kabbalat Shabbat"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "אחות קטנה", RH, ["Arvit", "Achot Ketannah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "ערבית — ברכו וקריאת שמע", RH, ["Arvit", "Barechu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "ערבית — עמידה", RH, ["Arvit", "Amidah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "ויכולו", RH, ["Arvit", "Vayechulu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "עלינו", RH, ["Arvit", "Aleinu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "קידוש ליל ראש השנה", RH, ["Nighttime Kiddush"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "סדר הסימנים", RH, ["Seder Rosh Hashana"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "מסכת ראש השנה", RH, ["Masekhet Rosh Hashana"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "לימוד זוהר לליל ראש השנה", RH, ["Zohar Study for Rosh Hashana Night"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-arvit", "ברכת המזון", RH, ["Birkat Hamazon"], SRC_SEFARIA_RH),
             ])
    b.prayer("rosh-hashana-shacharit", "yamim", "ראש השנה — שחרית וקריאת התורה",
             "השכמה, טלית, קרבנות, פסוקי דזמרה, קריאת שמע, עמידה, אבינו מלכנו, פתיחת ההיכל וקריאת התורה", "ר״ה שחרית", [
                 b.sef("rosh-hashana-shacharit", "השכמת הבוקר", RH, ["Shacharit", "Upon Arising in the Morning"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "עטיפת טלית", RH, ["Shacharit", "Putting On the Tallit"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "ברכות הבוקר", RH, ["Shacharit", "Morning Prayers"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "פרשת העקדה", RH, ["Shacharit", "Akeidah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "קרבנות", RH, ["Shacharit", "Korbanot"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "פטום הקטורת", RH, ["Shacharit", "Ketoret"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "קדיש דרבנן", RH, ["Shacharit", "Kaddish d'Rabanan"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "הודו", RH, ["Shacharit", "Hodu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "ברוך שאמר", RH, ["Shacharit", "Baruch She'amar"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "פסוקי דזמרה", RH, ["Shacharit", "Pesukei Dezimrah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "שירת הים", RH, ["Shacharit", "Shirat Hayam"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "נשמת", RH, ["Shacharit", "Nishmat"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "קריאת שמע וברכותיה", RH, ["Shacharit", "Shema and Blessings"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "תפילת העמידה", RH, ["Shacharit", "Amidah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "אבינו מלכנו", RH, ["Shacharit", "Avinu Malkenu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "פתיחת ההיכל", RH, ["Opening of the Ark"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "ברכת התורה", RH, ["Blessing on the Torah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "קריאת התורה ליום ראשון", RH, ["Reading of the Torah for the First Day"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "קריאת התורה ליום שני", RH, ["Reading of the Torah for the Second Day"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "מפטיר", RH, ["Maftir"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "הפטרה ליום ראשון", RH, ["Haftarah for the First Day of Rosh Hashana"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "הפטרה ליום שני", RH, ["Haftarah for the Second Day of Rosh Hashana"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-shacharit", "ברכות ההפטרה", RH, ["Blessing after the Haftarah"], SRC_SEFARIA_RH),
             ])
    b.prayer("rosh-hashana-musaf", "yamim", "ראש השנה — שופר, מוסף ותשליך",
             "תקיעת שופר, ונתנה תוקף, מוסף, קידוש היום, מנחה, תשליך ומוצאי ראש השנה", "ר״ה מוסף", [
                 b.sef("rosh-hashana-musaf", "תקיעת שופר", RH, ["Sounding of the Shofar"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "ונתנה תוקף", RH, ["Unetanneh Tokef"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "מוסף", RH, ["Musaf"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "קידוש היום", RH, ["Daytime Kiddush"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "מנחה — קרבנות", RH, ["Mincha", "Korbanot"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "מנחה — קריאת התורה לשבת", RH, ["Mincha", "Reading of the Torah for Shabbat"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "מנחה — עמידה", RH, ["Mincha", "Amidah"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "מנחה — אבינו מלכנו", RH, ["Mincha", "Avinu Malkenu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "מנחה — עלינו", RH, ["Mincha", "Aleinu"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "תשליך", RH, ["Tashlich"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "ערבית למוצאי ראש השנה", RH, ["Arvit for Motzei Rosh Hashana"], SRC_SEFARIA_RH),
                 b.sef("rosh-hashana-musaf", "הבדלה", RH, ["Havdalah"], SRC_SEFARIA_RH),
             ])
    b.prayer("yom-kippur-erev", "yamim", "ערב יום הכיפורים",
             "כפרות, מלקות, מנחה לערב יום הכיפורים, סעודה מפסקת, הדלקת נרות וברכת הבנים", "ערב יו״כ", [
                 b.sef("yom-kippur-erev", "כפרות", YK, ["Kapparot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "מלקות", YK, ["Lashes"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "מנחה — קרבנות", YK, ["Mincha for Yom Kippur Eve", "Korbanot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "מנחה — אשרי", YK, ["Mincha for Yom Kippur Eve", "Ashrei"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "מנחה — עמידה ווידוי", YK, ["Mincha for Yom Kippur Eve", "Amidah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "תפילה לפני הסעודה המפסקת", YK, ["Seudah HaMafseket", "Prayer Before the Meal"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "תפילה אחרי הסעודה", YK, ["Seudah HaMafseket", "Prayer After the Meal"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "הדלקת נרות", YK, ["Candle Lighting"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-erev", "ברכת הבנים", YK, ["Blessing the Children"], SRC_SEFARIA_YK),
             ])
    b.prayer("yom-kippur-arvit", "yamim", "יום הכיפורים — ערבית וכל נדרי",
             "לך אלי תשוקתי, כל נדרי, קריאת שמע, עמידה וסליחות", "יו״כ ערבית", [
                 b.sef("yom-kippur-arvit", "תפילה לפני התפילה", YK, ["Arvit", "Prayer Before the Service"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "לך אלי תשוקתי", YK, ["Arvit", "Lecha Eli Teshukati"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "כל נדרי", YK, ["Arvit", "Kol Nidrei"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "קבלת שבת (כשחל בשבת)", YK, ["Arvit", "Kabbalat Shabbat"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "תפילה לפני תפילות היום", YK, ["Arvit", "Prayer Before Yom Kippur Services"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "ברכו", YK, ["Arvit", "Barechu"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "קריאת שמע וברכותיה", YK, ["Arvit", "Shema and its Blessings"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "תפילת העמידה", YK, ["Arvit", "Amidah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "סליחות", YK, ["Arvit", "Slichot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-arvit", "סיום ערבית", YK, ["Arvit", "Arvit Finale"], SRC_SEFARIA_YK),
             ])
    b.prayer("yom-kippur-shacharit", "yamim", "יום הכיפורים — שחרית",
             "השכמה, קרבנות, פסוקי דזמרה, קריאת שמע, עמידה וחזרה, סליחות, קריאת התורה והפטרה", "יו״כ שחרית", [
                 b.sef("yom-kippur-shacharit", "מודה אני", YK, ["Shacharit", "Modeh Ani"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "ברכות השחר", YK, ["Shacharit", "Blessings Upon Arising"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "ברכות התורה", YK, ["Shacharit", "Blessings of the Torah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "פתח אליהו", YK, ["Shacharit", "Patach Eliyahu"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "עטיפת טלית", YK, ["Shacharit", "Putting On the Tallit"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "תפילת חנה", YK, ["Shacharit", "Chana's Prayer"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "פרשת העקדה", YK, ["Shacharit", "Akeidah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "קרבנות", YK, ["Shacharit", "Korbanot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "הודו", YK, ["Shacharit", "Hodu"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "פיוטים", YK, ["Shacharit", "Piyutim"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "פסוקי דזמרה", YK, ["Shacharit", "Pesukei Dezimrah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "קריאת שמע וברכותיה", YK, ["Shacharit", "Shema and its Blessings"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "תפילת העמידה", YK, ["Shacharit", "Amidah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "חזרת הש״ץ", YK, ["Shacharit", "Reader's Repetition"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "סליחות", YK, ["Shacharit", "Slichot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "פתיחת ההיכל", YK, ["Shacharit", "Opening of the Ark"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "קריאת התורה", YK, ["Shacharit", "Reading of the Torah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "הפטרה", YK, ["Shacharit", "Haftarah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-shacharit", "מי שברך", YK, ["Shacharit", "Mi Sheberach"], SRC_SEFARIA_YK),
             ])
    b.prayer("yom-kippur-musaf-neila", "yamim", "יום הכיפורים — מוסף, מנחה ונעילה",
             "מוסף עם סדר העבודה, מנחה, אל נורא עלילה, נעילה ומוצאי יום הכיפורים", "יו״כ מוסף", [
                 b.sef("yom-kippur-musaf-neila", "מוסף — אשרי", YK, ["Mussaf", "Ashrei"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מעשה רבי אמנון ממגנצא", YK, ["Mussaf", "Story of Rabbi Amnon of Mainz"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מוסף — עמידה", YK, ["Mussaf", "Amidah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מוסף — חזרת הש״ץ וסדר העבודה", YK, ["Mussaf", "Reader's Repetition"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מוסף — סליחות", YK, ["Mussaf", "Slichot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "סיום מוסף", YK, ["Mussaf", "Mussaf Finale"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מנחה — תפילת החיד״א", YK, ["Mincha", "Prayer of Rabbi Chaim Yosef David Azulai"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מנחה — אשרי", YK, ["Mincha", "Ashrei"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מנחה — קריאת התורה", YK, ["Mincha", "Reading of the Torah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מנחה — עמידה", YK, ["Mincha", "Amidah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מנחה — חזרת הש״ץ", YK, ["Mincha", "Reader's Repetition"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מנחה — סליחות", YK, ["Mincha", "Slichot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "אל נורא עלילה", YK, ["Neilah", "El Nora Alilah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "נעילה — אשרי", YK, ["Neilah", "Ashrei"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "נעילה — עמידה", YK, ["Neilah", "Amidah"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "נעילה — חזרת הש״ץ", YK, ["Neilah", "Reader's Repetition"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "נעילה — סליחות", YK, ["Neilah", "Slichot"], SRC_SEFARIA_YK),
                 b.sef("yom-kippur-musaf-neila", "מוצאי יום הכיפורים", YK, ["Motzei Yom Kippur"], SRC_SEFARIA_YK),
             ])

    # ===== תהילים ומגילות =====
    psalms = b.books["psalms"]["text"]
    tehillim_sections = []
    for start in range(0, 150, 10):
        paras = []
        for ci in range(start, start + 10):
            paras.append(f'<p class="head">מזמור {heb_num(ci + 1)}</p>')
            for vi, verse in enumerate(psalms[ci]):
                v = sanitize(verse)
                if plain(v):
                    paras.append(f'<p><small>{heb_num(vi + 1)}</small> {v}</p>')
        tehillim_sections.append(b.sec("tehillim", f"מזמורים {heb_num(start + 1)}–{heb_num(start + 10)}",
                                      "\n".join(paras), SRC_SEFARIA_TANAKH))
    b.prayer("tehillim", "tehillim", "ספר תהילים המלא",
             "כל ק״נ המזמורים, מנוקדים, עם מספרי פסוקים", "תהילים", tehillim_sections)
    for pid, title, book, prefix, desc in [
        ("megillat-esther", "מגילת אסתר", "esther", "אסתר", "לפורים, בשלמותה"),
        ("megillat-ruth", "מגילת רות", "ruth", "רות", "לשבועות, בשלמותה"),
        ("megillat-eicha", "מגילת איכה", "lamentations", "איכה", "לתשעה באב, בשלמותה"),
        ("megillat-kohelet", "מגילת קהלת", "ecclesiastes", "קהלת", "לסוכות, בשלמותה"),
        ("shir-hashirim", "שיר השירים", "song", "שיר השירים", "לערב שבת ולפסח, בשלמותו"),
    ]:
        b.prayer(pid, "tehillim", title, desc, "מגילה",
                 [b.sec(pid, t, body, SRC_SEFARIA_TANAKH)
                  for t, body in tanakh_sections(b.books[book], prefix)])
    return b


def books_ruth(b):
    return b.books["ruth"]


def find_segment(book_text, path, needle, start=0):
    node = book_text
    for p in path:
        node = node[p]
    for i in range(start, len(node)):
        if needle in plain(node[i]):
            return i, node[i]
    raise KeyError(needle)


def strip_prefix_until(segment, marker):
    text = plain(segment)
    idx = text.find(marker)
    return text[idx:] if idx >= 0 else text


def build_insertions(books):
    """תוספות העונה בנוסחן המלא, מחולצות מתוך העמידה שבסידור עצמו."""
    siddur = books["siddur-edot"]["text"]
    amida = ["Weekday Shacharit", "Amida"]
    _, yaaleh_main = find_segment(siddur, amida, "יַעֲלֶה וְיָבֹא")
    i, _ = find_segment(siddur, amida, "יַעֲלֶה וְיָבֹא")
    node = siddur
    for p in amida:
        node = node[p]
    yaaleh_tail = plain(node[i + 4])  # אחרי שלוש חלופות היום
    _, al_hanisim_open = find_segment(siddur, amida, "עַל הַנִּסִּים")
    j, _ = find_segment(siddur, amida, "עַל הַנִּסִּים")
    chanukah = plain(al_hanisim_open) + " " + strip_prefix_until(node[j + 1], "בִּימֵי")
    purim = plain(al_hanisim_open) + " " + strip_prefix_until(node[j + 2], "בִּימֵי")
    _, anenu = find_segment(siddur, amida, "בתענית אומר היחיד")
    _, anenu3 = find_segment(siddur, amida, "עֲנֵֽנוּ אָבִֽינוּ")
    mincha = ["Weekday Mincha", "Amida"]
    _, nachem = find_segment(siddur, mincha, "נַחֵם יְהֹוָה")
    return {
        "yaalehMain": plain(yaaleh_main),
        "yaalehTail": yaaleh_tail,
        "alHanisimChanukah": chanukah,
        "alHanisimPurim": purim,
        "anenu": strip_prefix_until(anenu, "עֲנֵנוּ"),
        "anenuThreeFasts": strip_prefix_until(anenu3, "עֲנֵֽנוּ"),
        "nachem": strip_prefix_until(nachem, "נַחֵם"),
    }


CATEGORIES = [
    {"id": "daily", "label": "יום־יום"},
    {"id": "shabbat", "label": "שבת"},
    {"id": "brachot", "label": "ברכות ומצוות"},
    {"id": "year", "label": "מעגל השנה"},
    {"id": "yamim", "label": "ימים נוראים"},
    {"id": "tehillim", "label": "תהילים ומגילות"},
]

JS_TEMPLATE = r"""(function (global) {
  'use strict';
  /* נוצר אוטומטית על ידי tools/build_prayers.py — לא לערוך ידנית.
     נוסח עדות המזרח בלבד. מקורות: ספריא (Sefaria-Export) וויקיטקסט, כמצוין בכל קטע. */
  const CATEGORIES = __CATEGORIES__;
  const PRAYERS = __PRAYERS__;
  const INSERTIONS = __INSERTIONS__;

  function getDynamicTokens(info, names) {
    const yaaleh = info.isYaalehVeYavo
      ? INSERTIONS.yaalehMain + ' ' + info.yaalehLabel + ' ' + INSERTIONS.yaalehTail
      : '';
    const alHanisim = info.isChanukah ? INSERTIONS.alHanisimChanukah
      : info.isPurim ? INSERTIONS.alHanisimPurim : '';
    const anenu = info.isTaanit
      ? (info.isThreeFasts ? INSERTIONS.anenuThreeFasts : INSERTIONS.anenu) : '';
    const nachem = info.isTishaBav ? INSERTIONS.nachem : '';
    const refuahList = (names && names.refuah && names.refuah.length)
      ? 'וּבִפְרָט: ' + names.refuah.join(', ') : '';
    const nishmatList = (names && names.nishmat && names.nishmat.length)
      ? 'לְעִלּוּי נִשְׁמַת: ' + names.nishmat.join(', ') : '';
    return {
      MASHIV_HARUACH: info.isWinterGashem ? 'מַשִּׁיב הָרוּחַ וּמוֹרִיד הַגֶּשֶׁם' : 'מוֹרִיד הַטָּל',
      TAL_UMATAR: info.isTalUMatarIsrael ? 'וְתֵן טַל וּמָטָר לִבְרָכָה' : 'וְתֵן בְּרָכָה',
      BARECHENU_INTRO: info.isTalUMatarIsrael ? 'בָּרֵךְ עָלֵינוּ' : 'בָּרְכֵנוּ',
      ZACHRENU: info.isAseretYemeiTeshuva
        ? 'זָכְרֵנוּ לְחַיִּים, מֶלֶךְ חָפֵץ בַּחַיִּים, וְכָתְבֵנוּ בְּסֵפֶר הַחַיִּים, לְמַעַנְךָ אֱלֹהִים חַיִּים.' : '',
      MI_CHAMOCHA: info.isAseretYemeiTeshuva
        ? 'מִי כָמוֹךָ אָב הָרַחֲמָן, זוֹכֵר יְצוּרָיו לְחַיִּים בְּרַחֲמִים.' : '',
      HAMELECH_HAKADOSH: info.isAseretYemeiTeshuva ? 'הַמֶּלֶךְ הַקָּדוֹשׁ' : 'הָאֵל הַקָּדוֹשׁ',
      HAMELECH_HAMISHPAT: info.isAseretYemeiTeshuva ? 'הַמֶּלֶךְ הַמִּשְׁפָּט' : 'מֶלֶךְ אוֹהֵב צְדָקָה וּמִשְׁפָּט',
      UCHETOV: info.isAseretYemeiTeshuva ? 'וּכְתֹב לְחַיִּים טוֹבִים כָּל בְּנֵי בְרִיתֶךָ.' : '',
      BESEFER_CHAIM: info.isAseretYemeiTeshuva
        ? 'וּבְסֵפֶר חַיִּים בְּרָכָה וְשָׁלוֹם, וּפַרְנָסָה טוֹבָה, נִזָּכֵר וְנִכָּתֵב לְפָנֶיךָ, אֲנַחְנוּ וְכָל עַמְּךָ בֵּית יִשְׂרָאֵל, לְחַיִּים טוֹבִים וּלְשָׁלוֹם.' : '',
      YAALEH_VEYAVO: yaaleh,
      AL_HANISIM: alHanisim,
      ANENU: anenu,
      NACHEM: nachem,
      REFUAH_NAMES: refuahList,
      NISHMAT_NAMES: nishmatList,
      OMER_COUNT: info.omerDay > 0 ? info.omerText
        : 'היום אינו מימי ספירת העומר (אפשר לבדוק דרך סימולטור התאריך בהגדרות).',
      DATE_LABEL: info.formattedHebrew
    };
  }

  global.SiddurDataSets = global.SiddurDataSets || {};
  global.SiddurData = global.SiddurDataSets.edot = {
    NUSACH_ID: 'edot',
    NUSACH_LABEL: 'עדות המזרח',
    CATEGORIES: CATEGORIES,
    PRAYERS: PRAYERS,
    INSERTIONS: INSERTIONS,
    getDynamicTokens: getDynamicTokens
  };
})(typeof window !== 'undefined' ? window : globalThis);
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sources", default=os.path.join(ROOT, "tools", ".sources"))
    args = ap.parse_args()
    books, wiki = load_sources(args.sources)
    b = build(books, wiki)
    b = build_year(b)
    insertions = build_insertions(books)
    for key, val in insertions.items():
        assert len(val) > 80, (key, val)
        assert "..." not in val and "…" not in val, key
    total_chars = sum(len(plain(s["text"])) for p in b.prayers for s in p["sections"])
    total_sections = sum(len(p["sections"]) for p in b.prayers)
    print(f"תפילות: {len(b.prayers)}  קטעים: {total_sections}  תווי טקסט: {total_chars:,}")
    for p in b.prayers:
        chars = sum(len(plain(s["text"])) for s in p["sections"])
        print(f"  {p['category']:9s} {p['id']:26s} קטעים={len(p['sections']):3d} תווים={chars:,}")
    js = (JS_TEMPLATE
          .replace("__CATEGORIES__", json.dumps(CATEGORIES, ensure_ascii=False))
          .replace("__PRAYERS__", json.dumps(b.prayers, ensure_ascii=False))
          .replace("__INSERTIONS__", json.dumps(insertions, ensure_ascii=False)))
    out = os.path.join(ROOT, "js", "prayers-data.js")
    open(out, "w", encoding="utf-8").write(js)
    print("נכתב", out, f"{os.path.getsize(out):,} bytes")


if __name__ == "__main__":
    main()
