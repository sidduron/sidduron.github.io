#!/usr/bin/env node
// מעדכן את js/shabbat-bulletin.js מהגיליון השבועי של משכן שילה.
// רץ ב-GitHub Action פעם בשבוע. אם הפענוח לא עומד בבדיקות — לא נוגע בקובץ (האתר ימשיך להציג ערכים מחושבים).
// שימוש: node tools/update-shabbat-bulletin.mjs [--pdf file.pdf] [--issue N] [--dry]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';

const ARCHIVE = 'https://sites.google.com/view/mishkan-shilo/';
const OUT = new URL('../js/shabbat-bulletin.js', import.meta.url).pathname;
const CITIES = { 'י-ם': 'ירושלים', 'ים': 'ירושלים', 'ירושלים': 'ירושלים', 'ת"א': 'תל אביב', 'תל אביב': 'תל אביב', 'חיפה': 'חיפה', 'ב"ש': 'באר שבע', 'באר שבע': 'באר שבע' };
const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DRY = args.includes('--dry');

const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function parseBulletin(pdf) {
  const txt = execFileSync('pdftotext', ['-layout', '-f', '1', '-l', '3', pdf, '-'], { maxBuffer: 64 * 1024 * 1024 })
    .toString('utf8').replace(BIDI, '');
  const fm = txt.match(/לנוהגים\s*40\s*דקות\s*-?\s*(\d{1,2}:\d{2})/);
  const forty = fm ? fm[1] : null;
  const rows = {};
  for (const line of txt.split('\n')) {
    const toks = line.replace(/\*/g, ' ').split(/\s+/).filter(Boolean);
    for (let i = 0; i < toks.length; i++) {
      const city = CITIES[toks[i]];
      if (!city || rows[city]) continue;
      const times = toks.slice(i + 1, i + 6).filter((t) => /^\d{1,2}:\d{2}$/.test(t));
      if (times.length < 3) continue;
      const [rt, exit, candle] = [times[0], times[1], times[times.length - 1]];
      try {
        if (!(toMin(candle) < toMin(exit) && toMin(exit) < toMin(rt))) continue;
        if (toMin(candle) < 15 * 60 || toMin(candle) > 20 * 60 + 30) continue;
        if (toMin(rt) - toMin(candle) > 180) continue;
      } catch { continue; }
      rows[city] = { candle, exit, rt };
    }
  }
  return { rows, forty };
}

function validate(rows, forty, isoDate, data) {
  const need = ['ירושלים', 'תל אביב', 'חיפה', 'באר שבע'];
  if (!forty) return 'אין שורת 40 דקות';
  if (need.some((c) => !rows[c])) return 'חסרים ערים: ' + need.filter((c) => !rows[c]).join(', ');
  if (Math.abs(toMin(rows['ירושלים'].candle) - (toMin(forty) + 20)) > 1) return 'ירושלים לא תואם את שורת 40 הדקות';
  // בדיקת שפיות מול הגיליון הקרוב בזמן: השקיעה משתנה בין שבועות סמוכים בכמה דקות בלבד
  const implied = toMin(rows['ירושלים'].candle) + 20;
  const near = Object.entries(data || {})
    .map(([d, r]) => ({ d, gap: Math.abs(Date.parse(d + 'T12:00:00Z') - Date.parse(isoDate + 'T12:00:00Z')),
      implied: r.cities && r.cities['ירושלים'] ? toMin(r.cities['ירושלים'].candle) + 20 : null }))
    .filter((x) => x.implied != null).sort((a, b) => a.gap - b.gap)[0];
  if (near) {
    const weeks = near.gap / (7 * 86400000);
    if (Math.abs(implied - near.implied) > 6 * Math.max(1, weeks)) {
      return `הזמנים לא מסתדרים עם הגיליון של ${near.d} (${fmt(near.implied)} מול ${fmt(implied)})`;
    }
  }
  for (const [c, r] of Object.entries(rows)) {
    if (!(toMin(r.candle) < toMin(r.exit) && toMin(r.exit) < toMin(r.rt))) return 'סדר זמנים שגוי ב' + c;
  }
  return null;
}

async function main() {
  const dataPath = OUT;
  let data = {};
  if (existsSync(dataPath)) {
    const src = readFileSync(dataPath, 'utf8');
    const m = src.match(/window\.SHABBAT_BULLETIN=([\s\S]*);\s*$/);
    if (m) { try { data = JSON.parse(m[1]); } catch { data = {}; } }
  }
  const known = Object.values(data).map((x) => x.issue).filter(Boolean);
  const lastIssue = known.length ? Math.max(...known) : 0;

  let issue = arg('--issue') ? Number(arg('--issue')) : null;
  let pdf = arg('--pdf');
  let tmp = false;
  if (!pdf) {
    const html = await (await fetch(ARCHIVE)).text();
    const found = [];
    for (const m of html.matchAll(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{20,})/g)) {
      const ctx = html.slice(Math.max(0, m.index - 3000), m.index + 3000);
      const t = ctx.match(/גיליון משכן שילה (\d{4})/);
      if (t) found.push({ issue: Number(t[1]), id: m[1] });
    }
    const newest = found.filter((f) => !issue || f.issue === issue).sort((a, b) => b.issue - a.issue)[0];
    if (!newest) { console.log('לא נמצא גיליון בארכיון'); return; }
    issue = newest.issue;
    if (Object.values(data).some((x) => x.issue === issue)) { console.log('הגיליון ' + issue + ' כבר בקובץ'); return; }
    pdf = `/tmp/bulletin-${issue}.pdf`; tmp = true;
    execFileSync('curl', ['-sL', '--max-time', '180', '-o', pdf,
      `https://drive.usercontent.google.com/download?id=${newest.id}&export=download&confirm=t`]);
  }

  const { rows, forty } = parseBulletin(pdf);
  // תאריך השבת: הגיליון יוצא לשבוע הקרוב — נלקח מהמפתח האחרון + 7 ימים לכל גיליון
  const lastEntry = Object.entries(data).sort((a, b) => (a[1].issue || 0) - (b[1].issue || 0)).pop();
  let iso;
  if (lastEntry) {
    const [lastIso, lastRec] = lastEntry;
    iso = new Date(Date.parse(lastIso + 'T12:00:00Z') + (issue - lastRec.issue) * 7 * 86400000).toISOString().slice(0, 10);
  } else {
    console.log('אין נתוני בסיס לקביעת התאריך — עצרתי'); return;
  }
  const err = validate(rows, forty, iso, data);
  if (err) { console.error('הפענוח לא עבר בדיקה: ' + err + ' — לא שיניתי את הקובץ'); if (tmp) unlinkSync(pdf); process.exitCode = 0; return; }
  if (data[iso]) { console.log('כבר קיים ' + iso); return; }

  data[iso] = { issue, forty, cities: rows };
  const out = '// זמני שבת כפי שפורסמו בגיליונות משכן שילה — ערכים מדויקים, לפי מספר גיליון.\n' +
    '// נוצר אוטומטית על ידי tools/update-shabbat-bulletin.mjs — אין לערוך ידנית.\n' +
    'window.SHABBAT_BULLETIN=' + JSON.stringify(data) + ';\n';
  if (DRY) { console.log('dry-run: ' + iso + ' גיליון ' + issue + ' ' + JSON.stringify(rows)); }
  else { writeFileSync(dataPath, out); console.log('עודכן ' + iso + ' (גיליון ' + issue + ')'); }
  if (tmp) unlinkSync(pdf);
}
main().catch((e) => { console.error(e); process.exit(1); });
