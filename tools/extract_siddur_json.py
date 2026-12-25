#!/usr/bin/env python3
"""
כלי עזר מקומי להמרת קובץ PDF / TXT פרטי לקובץ גיבוי JSON
המתאים לייבוא ישיר באפליקציית הסידור (דרך "הגדרות → ייבוא גיבוי").

שימוש:
    pip install pypdf
    python3 tools/extract_siddur_json.py "my-siddur.pdf" edot "output-backup.json"
"""
import json
import os
import sys

def extract_text(path: str) -> str:
    if path.lower().endswith(".pdf"):
        try:
            from pypdf import PdfReader
        except ImportError:
            print("יש להתקין pypdf: pip install pypdf")
            sys.exit(1)
        reader = PdfReader(path)
        pages = []
        for idx, page in enumerate(reader.pages, start=1):
            t = (page.extract_text() or "").strip()
            if t:
                pages.append(f"--- עמוד {idx} ---\n{t}")
        return "\n\n".join(pages)
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def main():
    if len(sys.argv) < 2:
        print("שימוש: python3 tools/extract_siddur_json.py <file.pdf|file.txt> [nusach] [out.json]")
        sys.exit(1)
    src = sys.argv[1]
    nusach = sys.argv[2] if len(sys.argv) >= 3 else "edot"
    out = sys.argv[3] if len(sys.argv) >= 4 else "siddur-import.json"
    if not os.path.exists(src):
        print(f"קובץ לא נמצא: {src}")
        sys.exit(1)
    text = extract_text(src)
    base = os.path.splitext(os.path.basename(src))[0]
    backup = {
        "nusach": nusach,
        "theme": "oled",
        "customPrayers": [
            {
                "id": "imported-" + nusach,
                "title": base,
                "desc": "יובא מקובץ מקומי",
                "text": text
            }
        ]
    }
    with open(out, "w", encoding="utf-8") as f:
        json.dump(backup, f, ensure_ascii=False, indent=2)
    print(f"נוצר קובץ גיבוי לייבוא: {out} ({len(text)} תווים)")

if __name__ == "__main__":
    main()
