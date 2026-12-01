const CACHE_NAME = 'roadsense-static-v3';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

// Ensures redirected responses never crash Android WebAPK navigation
function cleanRedirectResponse(res) {
    if (!res || !res.redirected) return Promise.resolve(res);
    return res.blob().then(body => new Response(body, {
        status: res.status || 200,
        statusText: res.statusText,
        headers: res.headers
    }));
}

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

    // 1. Fonts & Icons: Cache-First (immutable assets)
    if (url.hostname === 'fonts.gstatic.com' || url.pathname.endsWith('.png')) {
        e.respondWith(
            caches.match(req).then(hit => hit || fetch(req).then(res => {
                if (res && res.status === 200) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
                }
                return res;
            }).catch(() => hit || new Response('', { status: 504 })))
        );
        return;
    }

    // 2. HTML Navigation: Safe redirect-following Network-First with offline fallback
    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(req.url, { credentials: 'same-origin' })
                .then(cleanRedirectResponse)
                .then(res => {
                    if (res && res.status === 200) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
                    }
                    return res;
                })
                .catch(() =>
                    caches.match(req)
                        .then(hit => hit || caches.match('./index.html') || caches.match('./'))
                        .then(hit => hit ? cleanRedirectResponse(hit) : new Response('Offline', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain;charset=UTF-8' }
                        }))
                )
        );
        return;
    }

    // 3. JS / CSS / Manifest: Network-First with Cache Fallback (always loads latest code updates)
    e.respondWith(
        caches.open(CACHE_NAME).then(cache =>
            fetch(req).then(res => {
                if (res && res.status === 200) cache.put(req, res.clone()).catch(() => {});
                return res;
            }).catch(() =>
                cache.match(req, { ignoreSearch: true })
                    .then(cached => cached || cache.match(req))
                    .then(cached => cached || new Response('', { status: 503 }))
            )
        )
    );
});
