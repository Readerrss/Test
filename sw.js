const CACHE_NAME = 'roadsense-static-v4';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './style.css?v=10',
    './script.js?v=10',
    './icon-192.png',
    './icon-512.png'
];

self.addEventListener('install', e => {
    // Opt out of Chrome 143+ ServiceWorkerAutoPreload cold-start black-screen regression
    if (typeof e.addRoutes === 'function' && typeof URLPattern === 'function') {
        try {
            e.addRoutes({
                condition: { urlPattern: new URLPattern({}) },
                source: 'fetch-event'
            });
        } catch (err) {}
    }

    e.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => Promise.allSettled(APP_SHELL.map(u => cache.add(u))))
            .catch(() => {})
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', e => {
    e.waitUntil(
        Promise.all([
            caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))),
            (self.registration && self.registration.navigationPreload && self.registration.navigationPreload.disable)
                ? self.registration.navigationPreload.disable().catch(() => {})
                : Promise.resolve()
        ]).then(() => self.clients.claim())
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

    // 2. HTML Navigation: Network-First, preserving redirects safely for Android WebAPK
    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(req, { cache: 'no-cache' })
                .then(res => {
                    if (res && res.redirected && res.url) {
                        return Response.redirect(res.url, 302);
                    }
                    if (res && res.status === 200) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then(c => {
                            c.put(req, copy).catch(() => {});
                            c.put('./index.html', res.clone()).catch(() => {});
                        }).catch(() => {});
                    }
                    return res;
                })
                .catch(() =>
                    caches.match(req)
                        .then(hit => hit || caches.match('./index.html') || caches.match('./'))
                        .then(hit => hit || new Response('Offline — please reconnect and reopen RoadSense.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain;charset=UTF-8' }
                        }))
                )
        );
        return;
    }

    // 3. JS / CSS / Manifest: Network-First with Cache Fallback
    e.respondWith(
        caches.open(CACHE_NAME).then(cache =>
            fetch(req).then(res => {
                if (res && res.status === 200) cache.put(req, res.clone()).catch(() => {});
                return res;
            }).catch(() =>
                cache.match(req)
                    .then(cached => cached || cache.match(req, { ignoreSearch: true }))
                    .then(cached => cached || new Response('', { status: 503 }))
            )
        )
    );
});
