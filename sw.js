// 오프라인 지원: 앱 파일은 저장본을 바로 보여 주고 뒤에서 새 버전을 받아 둔다.
// 앱 파일을 바꾸면 VERSION을 올린다.
const VERSION = 'v6';
const SHELL_CACHE = `shell-${VERSION}`;
const FONT_CACHE = 'fonts';
const OCR_CACHE = 'ocr'; // 글자 인식 도구: 주소에 버전이 박혀 있어 한 번 받으면 바뀌지 않는다

const SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/db.js',
  './js/schema.js',
  './js/seed.js',
  './js/ui.js',
  './js/form.js',
  './js/images.js',
  './js/backup.js',
  './js/icons.js',
  './js/capture.js',
  './js/recipe-parser.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' — 브라우저 HTTP 캐시에 남은 옛 파일 대신 서버의 새 파일을 받는다
  e.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function staleWhileRevalidate(request, cacheName, fallbackKey) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true }) || (fallbackKey && (await cache.match(fallbackKey)));
  // 뒤에서 새 버전을 받을 때도 HTTP 캐시를 건너뛴다
  // (페이지 이동 요청은 옵션을 붙일 수 없어 주소로 다시 요청한다)
  const network = fetch(request.mode === 'navigate' ? request.url : request, { cache: 'no-cache' })
    .then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || network;
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    const fallback = request.mode === 'navigate' ? './index.html' : null;
    e.respondWith(staleWhileRevalidate(request, SHELL_CACHE, fallback));
  } else if (url.hostname === 'cdn.jsdelivr.net' && /^\/npm\/(tesseract\.js@|tesseract\.js-core@|@tesseract\.js-data\/)/.test(url.pathname)) {
    e.respondWith(cacheFirst(request, OCR_CACHE));
  } else if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/pretendard'))
  ) {
    e.respondWith(staleWhileRevalidate(request, FONT_CACHE));
  }
});
