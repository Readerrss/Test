const CACHE_NAME = 'roadsense-static-v2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET' || req.headers.has('range')) return;

    const url = new URL(req.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    if (url.pathname.endsWith('/sw.js')) return;

    // 100% BYPASS Firebase RTDB & live EventSource streams
    if (
        url.hostname.includes('firebasedatabase.app') ||
        url.hostname.includes('firebaseio.com') ||
        (req.headers.get('accept') || '').includes('text/event-stream')
    ) {
        return;
    }

    const isSameOrigin = url.origin === self.location.origin;
    const isGoogleFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
    if (!isSameOrigin && !isGoogleFont) return;

    // Fonts: Cache-First with safe fallback
    if (url.hostname === 'fonts.gstatic.com') {
        e.respondWith(
            caches.match(req).then(hit => hit || fetch(req).then(res => {
                if (res && res.status === 200) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
                }
                return res;
            }).catch(() => new Response('', { status: 504 })))
        );
        return;
    }

    // HTML Navigation: Network-First so installed PWAs never load mismatched HTML/JS versions
    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(req).then(res => {
                if (res && res.status === 200) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
                }
                return res;
            }).catch(() =>
                caches.match(req)
                    .then(hit => hit || caches.match('./index.html') || caches.match('./'))
                    .then(hit => hit || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } }))
            )
        );
        return;
    }

    // CSS / JS / Icons: Instant from cache + silent background refresh (never resolves to undefined)
    e.respondWith(
        caches.open(CACHE_NAME).then(cache =>
            cache.match(req).then(cached => {
                const netFetch = fetch(req).then(res => {
                    if (res && res.status === 200) cache.put(req, res.clone()).catch(() => {});
                    return res;
                }).catch(() => cached || new Response('', { status: 503 }));
                return cached || netFetch;
            })
        )
    );
});
