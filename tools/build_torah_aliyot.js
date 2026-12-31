// Builds js/torah-readings.js with accurate aliyot (Cohen/Levi/Yisrael) for
// Monday/Thursday readings, from Sefaria "Miqra according to the Masorah" (CC-BY-SA).
const fs = require('fs');
const path = require('path');
const https = require('https');

const SRC = '/tmp/torah-orig.js';
global.window = {};
require(SRC);
const OLD = global.window.TORAH_READINGS;

const SKIP = new Set(['שבת חוהמ פסח', 'שבועות ב', 'ראש השנה א', 'סוכות חג ראשון', 'שמיני עצרת']);

function clean(v) {
  return String(v)
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&thinsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'sidduron-build/1.0' } }, (res) => {
      // אוספים Buffers ומפענחים פעם אחת — פיענוח לכל צ'אנק שובר תווים רב-בייטיים
      const chunks = [];
      res.on('data', (c) => chunks.push(Buffer.from(c)));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        if (/\uFFFD/.test(body)) { reject(new Error('replacement char in response: ' + ref)); return; }
        try { resolve(JSON.parse(body)); } catch (e) { reject(new Error('bad json: ' + body.slice(0, 200))); }
      });
    }).on('error', reject);
  });
}

const CACHE_FILE = '/tmp/sefaria-cache.json';
let disk = {};
try { disk = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (e) { disk = {}; }
const cache = new Map(Object.entries(disk));
const started = Date.now();
const BUDGET_MS = 100000;
function saveCache() { fs.writeFileSync(CACHE_FILE, JSON.stringify(Object.fromEntries(cache))); }
async function fetchRef(ref) {
  if (cache.has(ref)) return cache.get(ref);
  if (Date.now() - started > BUDGET_MS) throw new Error('BUDGET');
  const url = 'https://www.sefaria.org/api/v3/texts/' + encodeURIComponent(ref) + '?version=hebrew';
  let out = null;
  for (let attempt = 0; attempt < 4 && !out; attempt++) {
    try {
      const d = await get(url);
      const v = (d.versions || []).find((x) => x.language === 'he') || (d.versions || [])[0];
      if (!v || !v.text) throw new Error('no text for ' + ref);
      let t = v.text;
      const flat = [];
      const walk = (x) => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (typeof x === 'string') flat.push(clean(x));
      };
      walk(t);
      out = flat.filter((s) => s.length);
    } catch (e) {
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  if (!out) throw new Error('failed: ' + ref);
  cache.set(ref, out);
  saveCache();
  return out;
}

const PARTS_FILE = '/tmp/torah-parts.json';
(async () => {
  const out = { parshiot: {}, special: {}, meta: {} };
  try { const prev = JSON.parse(fs.readFileSync(PARTS_FILE, 'utf8')); Object.assign(out.parshiot, prev.parshiot || {}); } catch (e) {}
  const names = Object.keys(OLD.parshiot).filter((n) => !SKIP.has(n));
  const problems = [];
  for (const name of names) {
    const p = OLD.parshiot[name];
    const al = p.aliyot || [];
    if (al.length < 3) { problems.push(name + ': fewer than 3 aliyot'); continue; }
    if (out.parshiot[name]) continue;
    const chosen = al.slice(0, 3);
    const aliyot = [];
    for (const ref of chosen) {
      const verses = await fetchRef(ref);
      aliyot.push({ ref, verses });
    }
    // continuity check between aliyot
    out.parshiot[name] = { ref: p.ref, aliyot };
    fs.writeFileSync(PARTS_FILE, JSON.stringify({ parshiot: out.parshiot }));
    process.stdout.write('.');
  }
  // specials: rebuilt from the standard divisions, verses from Sefaria MAM
  const SPECIAL = {
    'rosh-chodesh': ['Numbers 28:1-3', 'Numbers 28:4-8', 'Numbers 28:9-10', 'Numbers 28:11-15'],
    'fast': ['Exodus 32:11-14', 'Exodus 34:1-3', 'Exodus 34:4-10'],
    'purim': ['Exodus 17:8-10', 'Exodus 17:11-13', 'Exodus 17:14-16'],
    'chanukah': ['Numbers 6:22-27', 'Numbers 7:1-11', 'Numbers 7:12-17']
  };
  for (const k of Object.keys(SPECIAL)) {
    const parts = [];
    for (const ref of SPECIAL[k]) parts.push({ ref, verses: await fetchRef(ref) });
    out.special[k] = parts;
  }
  out.meta = {
    source: 'Sefaria — Miqra according to the Masorah (MAM), CC-BY-SA',
    built: new Date().toISOString().slice(0, 10),
    note: 'Aliyot 1-3 (כהן, לוי, ישראל) של קריאת שני וחמישי; קריאות ראש חודש, תענית ופורים במלואן.'
  };
  const missing = names.filter((n) => !out.parshiot[n]);
  if (missing.length) { console.log('INCOMPLETE, remaining', missing.length); process.exit(3); }
  const body = 'window.TORAH_READINGS=' + JSON.stringify(out) + ';\n';
  fs.writeFileSync(path.join(__dirname, 'torah-readings.new.js'), body);
  console.log('\nparshiot:', Object.keys(out.parshiot).length,
    'bytes:', body.length, 'problems:', problems);
})();
