const CACHE_NAME = 'sidduron-v83';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/calendar.js',
  './js/prayers-index.js',
  './js/shabbat-bulletin.js',
  './js/torah-readings.js',
  './js/data-ashkenaz.js',
  './js/data-sefard.js',
  './js/data-teman.js',
  './js/app.js',
  './js/text/arvit-shabbat.js',
  './js/text/arvit.js',
  './js/text/avelut.js',
  './js/text/birkat-hamazon.js',
  './js/text/birkot-hashachar.js',
  './js/text/brachot-hanehenin.js',
  './js/text/brachot-mitzvot.js',
  './js/text/chanukah.js',
  './js/text/erev-shabbat.js',
  './js/text/fasts.js',
  './js/text/hallel.js',
  './js/text/hatarat-nedarim.js',
  './js/text/kiddush-levana.js',
  './js/text/megillat-eicha.js',
  './js/text/megillat-esther.js',
  './js/text/megillat-kohelet.js',
  './js/text/megillat-ruth.js',
  './js/text/mincha-shabbat.js',
  './js/text/mincha.js',
  './js/text/motzei-shabbat.js',
  './js/text/musaf-shabbat.js',
  './js/text/nissan.js',
  './js/text/omer.js',
  './js/text/pesach.js',
  './js/text/pirkei-avot.js',
  './js/text/purim.js',
  './js/text/regalim.js',
  './js/text/rosh-chodesh.js',
  './js/text/rosh-hashana-arvit.js',
  './js/text/rosh-hashana-musaf.js',
  './js/text/rosh-hashana-shacharit.js',
  './js/text/selichot.js',
  './js/text/shacharit-shabbat.js',
  './js/text/shacharit.js',
  './js/text/shavuot.js',
  './js/text/shema-hamita.js',
  './js/text/shemini-atzeret.js',
  './js/text/shir-hashirim.js',
  './js/text/sukkot.js',
  './js/text/tehillim.js',
  './js/text/tikkun-chatzot.js',
  './js/text/tisha-bav.js',
  './js/text/yom-kippur-arvit.js',
  './js/text/yom-kippur-erev.js',
  './js/text/yom-kippur-musaf-neila.js',
  './js/text/yom-kippur-shacharit.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-64.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-First for HTML/JS/CSS/JSON so GitHub Pages updates appear immediately
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const isCodeOrDoc =
    event.request.mode === 'navigate' ||
    /\.(html|js|css|json)$/i.test(url.pathname) ||
    url.pathname.endsWith('/');

  // קוד ומסמכים: קודם רשת (כדי שעדכון באתר ייכנס מיד), ואם אין רשת — מהמטמון
  if (isCodeOrDoc) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }).then((c) => {
          if (c) return c;
          if (event.request.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'offline' });
        }))
    );
    return;
  }

  // קבצים סטטיים: קודם מטמון (עם התעלמות מ-?v=), ואם אין — מהרשת
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});

// הודעה מהדף: להפעיל את הגרסה החדשה מיד
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
