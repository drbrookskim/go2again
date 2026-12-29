// Go2Again 고고맛집 PWA Service Worker.
// 인증·API(/api/*, /login) 요청은 절대 캐시하지 않고 네트워크 우선(network-first)으로 안전하게 처리한다.
const CACHE_NAME = 'g2a-static-v1';
const STATIC_ASSETS = ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // API·인증·동적 데이터는 항상 네트워크 직접 호출
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/login')) return;

  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request)),
    );
    return;
  }

  // 페이지 네비게이션은 네트워크 우선(설치 가능성 충족, 최신 상태 유지)
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request));
  }
});
