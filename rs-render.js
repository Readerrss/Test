Here is a complete breakdown of every root cause found across your screenshots, Windows Event Viewer log, Android WebAPK issue, and codebase — followed by the **fully modularized JS architecture (6 clean files connected to `script.js`)**, plus the fixed `index.html`, `manifest.json`, and `sw.js`.

---

### 1. Root Causes Found & Fixed

#### A. Visual & Car Headlight Issues (from your screenshots)
1. **Hard Blue/White Semi-Circle Dome in Saturn, Astral Monolith, Solar Overdrive, etc.**:
   - The old code drew a single generic `cachedGradients.sun` radial gradient (`radius = H * 0.34`, center `#ffffff`) clipped inside a smaller semicircle (`radius = H * 0.28`). Clipping a gradient before it reaches `transparent` created that sharp semi-circle dome and blinding white bottom hotspot behind Saturn and Astral Monolith.
   - **Fixed**: Removed the generic clipped dome completely. All **14 dimensions** have been individually overhauled in `rs-biomes.js` with tailored skies, seamless radial falloffs, elevated **Solar Overdrive** sun cleanly above the horizon with curved magnetic plasma prominences, true **3D Saturn** with Cassini division & planetary ring shadow (no blue dome), refined **Astral Monolith** celestial astrolabe (no white washout), and upgraded **Epoch 250 Cosmic Singularity** with gravitational lensing.
2. **Abnormal Car Headlights (Garage & In-Game)**:
   - The old code drew two vertical beams straight up from the roof inside the car's 2D sprite frame (`roofTopY - 102 * u`), causing them to shoot past the horizon into the sun/Saturn and straight off the top border of the Garage preview.
   - **Fixed**: Replaced with true **3D road-projected LED Matrix headlight beams** (`drawRoadProjectedHeadlights` in `rs-render.js`) that project forward onto the curving asphalt road surface using `projectX`/`projectY`, stay strictly below `horizonY`, follow steering and road curves naturally, and cast clean low-angle floor cones inside the Garage preview.

#### B. PC Instant Shutdown / Reboot (`Kernel-Power 41 (63)`) on RTX 4090 + Intel i9-14th Gen
A website cannot directly execute a Windows shutdown — notice your Event Viewer shows `Kernel-Power 41` entries going back to **April–May 2024**. However, **this site aggressively poked a known Chromium + RTX 4090 + Intel 14th-Gen instability trigger** that heavy full-load games like *Cyberpunk 2077* do not trigger (because *Cyberpunk* holds steady GPU P0 voltage, whereas bursty 2D Canvas apps rapidly bounce between idle P8 and boost P0 clocks, especially right when closing a tab)[[1](https://www.google.com/url?sa=E&q=https%3A%2F%2Fvertexaisearch.cloud.google.com%2Fgrounding-api-redirect%2FAUZIYQEPNDDJHoLsLCvUD6UV0Wmn3ONFLBtNY6vpEw9STeeA4lfjBf2Ft0MwRygRlp6gfrSDNKH_S7MrnO5Gal-el3Wzf8OxsALYG_mRZ2ZdQE2z5S8Fw53EeLmOvIwSRpm3Pxx1nXEb6r_OFoBr52n0E-VLXwLh_qYTwr8SE8k0C8T7QGeOghjH6L8EtJerMM68X9Ej_5OKPrtAfNfqF6DaWm9xnK82oJacGw6vlHSzfiq4qvdT30jX)][[2](https://www.google.com/url?sa=E&q=https%3A%2F%2Fvertexaisearch.cloud.google.com%2Fgrounding-api-redirect%2FAUZIYQETF0w7oa4u67e-9x0fwHyXLepEdg5coYX-Nn3KpoYZu5LZXHTJbWX1r2UCBEzHIUY2c9Q35NSkYLJiUNYkZSfoimRZVybnyq0VY2KHZ1-6dhu9wAYr6zyGQBiNsMOt72XqeZfq6Ny8ZPCoUPXP-9cues_P-SgFxtouNVSfRRHIZfJuDReOdKw5Et6n-ruGy_hvW7yQABBUDPviBNYCQoFW8jvev6O9YZH3N8TXyuncTeY%3D)]:
- **What our old code was doing wrong (now 100% fixed)**:
  1. **Zombie GPU loop on Close / Exit / Hidden Tab**: `mainLoop` never cancelled `requestAnimationFrame`, and `exitGamePortal()` wiped `document.body.innerHTML` while the rAF loop was still submitting Canvas GPU commands to a detached surface.
  2. **Unclean WebAudio Teardown on Close**: `AudioContext` ran 5 continuous oscillators and was only suspended, never closed on exit/unload.
  3. **Heavy per-frame GPU FBO & Gradient Thrashing**: Calling `ctx.shadowBlur` (`18–24 * u`) multiple times per frame forces Chromium Skia/D3D11 to allocate temporary offscreen Gaussian-blur FBOs hundreds of times per second; `cosmic250` also allocated 12+ radial gradients every single frame; and on 4K displays `Ultra` (`1.5x`) could allocate an accidental **8K backing buffer** (`~7680×4320`).
- **Zero-Compromise Optimizations Implemented**:
  - Replaced all per-frame `ctx.shadowBlur` FBO passes with **multi-pass neon halo strokes** (actually *sharper and brighter* with **0 GPU blur FBOs**).
  - Pre-baked cached offscreen radial glow sprites for Cosmic 250 nebulas & stars (0 per-frame `createRadialGradient` allocations).
  - Capped physical backing resolution safely at 4K max pixels (full native sharpness, never accidental 8K VRAM spikes).
  - Properly halts `requestAnimationFrame`, closes `AudioContext`, and closes SSE cleanly on `exitGamePortal`, `visibilitychange` (hidden), and `pagehide`; throttles idle menu rendering smoothly to 60fps while gameplay stays uncapped.
- **Recommended PC-Side Checks for your i9-14th Gen + RTX 4090** (to permanently prevent `Kernel-Power 41` in browsers):
  1. Update your motherboard BIOS to the latest **Intel 0x129 / 0x12B / 0x12F microcode** (fixes 13th/14th-gen light-load/single-core voltage crash spikes).
  2. In **NVIDIA Control Panel → Manage 3D Settings → Program Settings → Chrome/Edge**, set **Power Management Mode** to **Prefer Maximum Performance** (prevents RTX 4090 P8↔P0 clock-drop black screens in Chromium)[[1](https://www.google.com/url?sa=E&q=https%3A%2F%2Fvertexaisearch.cloud.google.com%2Fgrounding-api-redirect%2FAUZIYQEPNDDJHoLsLCvUD6UV0Wmn3ONFLBtNY6vpEw9STeeA4lfjBf2Ft0MwRygRlp6gfrSDNKH_S7MrnO5Gal-el3Wzf8OxsALYG_mRZ2ZdQE2z5S8Fw53EeLmOvIwSRpm3Pxx1nXEb6r_OFoBr52n0E-VLXwLh_qYTwr8SE8k0C8T7QGeOghjH6L8EtJerMM68X9Ej_5OKPrtAfNfqF6DaWm9xnK82oJacGw6vlHSzfiq4qvdT30jX)][[2](https://www.google.com/url?sa=E&q=https%3A%2F%2Fvertexaisearch.cloud.google.com%2Fgrounding-api-redirect%2FAUZIYQETF0w7oa4u67e-9x0fwHyXLepEdg5coYX-Nn3KpoYZu5LZXHTJbWX1r2UCBEzHIUY2c9Q35NSkYLJiUNYkZSfoimRZVybnyq0VY2KHZ1-6dhu9wAYr6zyGQBiNsMOt72XqeZfq6Ny8ZPCoUPXP-9cues_P-SgFxtouNVSfRRHIZfJuDReOdKw5Et6n-ruGy_hvW7yQABBUDPviBNYCQoFW8jvev6O9YZH3N8TXyuncTeY%3D)], or test `chrome://flags/#use-angle` set to **D3D11on12** or **OpenGL**.
  3. Verify the RTX 4090 **12VHPWR** power connector is seated completely flush with no sharp bend.

#### C. Android Installed PWA (WebAPK) Black Screen & Closing on Some Phones
1. **Corrupted `manifest.json`**: In your latest paste, `sw.js` was accidentally pasted inside the middle of `manifest.json`, breaking JSON parsing.
2. **Android Chrome 143+ Cold-Start Blank Screen + `0×0` Viewport Race**: On some Android phones, WebAPK launches with `0×0` `visualViewport` for the first frame, locking `#gameViewportWrapper` to `0px × 0px` black[[3](https://www.google.com/url?sa=E&q=https%3A%2F%2Fvertexaisearch.cloud.google.com%2Fgrounding-api-redirect%2FAUZIYQEfzGYH-hJ4skhUSdmqMFwy_xHXcwJXHOWn0124jrNsVZAsXVD5aEADJPAtH3VU9NhXUKFn54Oes19jpV4kP3i-mqxAbUWxdwqIhVRANBrtbjn-sCPsmnxt8ZTeasH5tWKk8Q%3D%3D)], and calling `document.documentElement.requestFullscreen()` inside a `standalone` WebAPK triggers SurfaceView crashes/minimize loops on Xiaomi/Samsung/Vivo/Oppo devices.
3. **Destructive Exit + `focus-existing`**: Previously, `exitGamePortal()` wiped `body.innerHTML`, so reopening the installed app via `focus-existing` returned to a dead black screen.
- **Fixed**: Valid `manifest.json`, Chrome 143+ `ServiceWorkerAutoPreload` opt-out + clean redirect handling in `sw.js`, guarded non-zero viewport fallbacks + delayed layout repaints on `pageshow`/`visibilitychange`, skipping redundant `requestFullscreen()` when already in `display-mode: standalone`, and non-destructive `#sessionClosedModal` with instant `reopenGamePortal()`.

#### D. Hidden Gameplay Bugs Fixed
- Hazard risk colors (`hz.rFinal`, `hz.ttc`) previously stopped updating whenever HUD was hidden (`[H]` / 👁️) because risk math ran inside `updateHudDOM()`. Now decoupled into physics every tick.
- Dying on Epoch 250 and returning to the Main Menu previously kept forcing Cosmic Singularity on the menu even when selecting other dimensions. Fixed.
- Pausing gameplay no longer keeps shaking the car chassis.
- `Exit` button is now always clickable even when logged out.

---

### 2. Modular File Layout (Place All Files in the Same Folder)

```text
index.html
style.css        (keep your v10 Paste CSS — zero backdrop-filter stalls)
manifest.json
sw.js
rs-core.js       (1. Shared state, color math, constants, DOM/modal/PWA helpers)
rs-audio.js      (2. WebAudio synth, engine/SFX, custom track IDB, clean teardown)
rs-cloud.js      (3. Zero-Trust Firebase RTDB, SSE sync, Seasons, Inbox, Auth, Dev)
rs-biomes.js     (4. All 14 completely overhauled dimensions + glow sprite cache)
rs-render.js     (5. Road-projected headlights, zero-FBO neon roadster, hazards, HUD)
script.js        (6. Main orchestrator: physics, garage studio, controls, loop, boot)
icon-192.png
icon-512.png
```

---

### File 1: `manifest.json`
```json
{
  "id": "./",
  "name": "RoadSense: Overdrive",
  "short_name": "RoadSense",
  "description": "Neural Highway Racer",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "display_override": ["standalone", "minimal-ui"],
  "orientation": "any",
  "launch_handler": {
    "client_mode": "focus-existing"
  },
  "background_color": "#05070b",
  "theme_color": "#05070b",
  "categories": ["games", "entertainment"],
  "icons": [
    {
      "src": "./icon-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "./icon-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "maskable"
    },
    {
      "src": "./icon-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "./icon-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ]
}
```

---

### File 2: `sw.js`
```js
const CACHE_NAME = 'roadsense-static-v5';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './style.css?v=11',
    './rs-core.js?v=11',
    './rs-audio.js?v=11',
    './rs-cloud.js?v=11',
    './rs-biomes.js?v=11',
    './rs-render.js?v=11',
    './script.js?v=11',
    './icon-192.png',
    './icon-512.png'
];

self.addEventListener('install', e => {
    if (typeof e.addRoutes === 'function' && typeof URLPattern === 'function') {
        try {
            e.addRoutes({ condition: { urlPattern: new URLPattern({}) }, source: 'fetch-event' });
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

function cleanRedirectResponse(res) {
    if (!res || !res.redirected) return Promise.resolve(res);
    return res.blob().then(body => new Response(body, {
        status: res.status || 200,
        statusText: res.statusText || 'OK',
        headers: res.headers
    }));
}

self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET' || req.headers.has('range')) return;

    const url = new URL(req.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    if (url.pathname.endsWith('/sw.js')) return;

    if (
        url.hostname.includes('firebasedatabase.app') ||
        url.hostname.includes('firebaseio.com') ||
        (req.headers.get('accept') || '').includes('text/event-stream')
    ) return;

    const isSameOrigin = url.origin === self.location.origin;
    const isGoogleFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
    if (!isSameOrigin && !isGoogleFont) return;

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

    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(req.url, { credentials: 'same-origin', cache: 'no-cache' })
                .then(cleanRedirectResponse)
                .then(res => {
                    if (res && res.status === 200) {
                        const c1 = res.clone(), c2 = res.clone();
                        caches.open(CACHE_NAME).then(c => {
                            c.put(req, c1).catch(() => {});
                            c.put('./index.html', c2).catch(() => {});
                        }).catch(() => {});
                    }
                    return res;
                })
                .catch(() =>
                    caches.match(req)
                        .then(hit => hit || caches.match('./index.html') || caches.match('./'))
                        .then(hit => hit ? cleanRedirectResponse(hit) : new Response('Offline — please reconnect and reopen RoadSense.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain;charset=UTF-8' }
                        }))
                )
        );
        return;
    }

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
```

---

### File 3: `index.html` (Update these two small sections in your v10 `index.html`)
In `<head>`, replace the stylesheet & script tags with the modular bundle:
```html
<link rel="stylesheet" href="style.css?v=11">
<script src="rs-core.js?v=11" defer></script>
<script src="rs-audio.js?v=11" defer></script>
<script src="rs-cloud.js?v=11" defer></script>
<script src="rs-biomes.js?v=11" defer></script>
<script src="rs-render.js?v=11" defer></script>
<script src="script.js?v=11" defer></script>
```
And on `#sessionReopenBtn` inside `#sessionClosedModal`, change `onclick="location.reload()"` to:
```html
<button type="button" id="sessionReopenBtn" class="btn btn-launch boot-enter-btn" onclick="reopenGamePortal()">↻ REOPEN GAME</button>
```
*(Everything else in your v10 `index.html` and v10 `style.css` stays 100% compatible!)*

---

### File 4: `rs-core.js` (Shared Constants, Color Math, State & Helpers)
```js
(() => {
'use strict';

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
        const rad = Math.min(Array.isArray(r) ? r[0] : (r || 0), Math.abs(w) * 0.5, Math.abs(h) * 0.5);
        this.moveTo(x + rad, y);
        this.arcTo(x + w, y, x + w, y + h, rad);
        this.arcTo(x + w, y + h, x, y + h, rad);
        this.arcTo(x, y + h, x, y, rad);
        this.arcTo(x, y, x + w, y, rad);
        this.closePath();
        return this;
    };
}

const RS = (window.RS = window.RS || {});

// =========================================================================
// 1. COLOR MATH UTILITIES
// =========================================================================
function normalizeHexColor(val, fallback = '#38bdf8') {
    let s = String(val || '').trim();
    if (!s.startsWith('#')) s = '#' + s;
    if (/^#[0-9a-fA-F]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

function hexToHsl(hex) {
    const clean = normalizeHexColor(hex, '#38bdf8').slice(1);
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) * 0.5;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h /= 6;
    }
    return { h: Math.round(h * 360) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h, s, l) {
    const H = ((Number(h) % 360) + 360) % 360;
    const S = Math.max(0, Math.min(100, Number(s))) / 100;
    const L = Math.max(0, Math.min(100, Number(l))) / 100;
    const c = (1 - Math.abs(2 * L - 1)) * S;
    const x = c * (1 - Math.abs(((H / 60) % 2) - 1));
    const m = L - c * 0.5;
    let r = 0, g = 0, b = 0;
    if (H < 60) { r = c; g = x; }
    else if (H < 120) { r = x; g = c; }
    else if (H < 180) { g = c; b = x; }
    else if (H < 240) { g = x; b = c; }
    else if (H < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const to2 = v => Math.round(Math.max(0, Math.min(255, (v + m) * 255))).toString(16).padStart(2, '0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
}

function colorWithAlpha(col, alpha) {
    const s = String(col || '#38bdf8').trim();
    const a = Math.max(0, Math.min(1, Number(alpha) || 0));
    if (s.startsWith('#')) {
        const hex = normalizeHexColor(s).slice(1);
        const r = parseInt(hex.slice(0, 2), 16) || 0;
        const g = parseInt(hex.slice(2, 4), 16) || 0;
        const b = parseInt(hex.slice(4, 6), 16) || 0;
        return `rgba(${r},${g},${b},${a})`;
    }
    if (s.startsWith('hsl(')) return s.replace(/^hsl\(/, 'hsla(').replace(/\)$/, `,${a})`);
    if (s.startsWith('hsla(')) return s.replace(/,[^,]+\)$/, `,${a})`);
    if (s.startsWith('rgb(')) return s.replace(/^rgb\(/, 'rgba(').replace(/\)$/, `,${a})`);
    if (s.startsWith('rgba(')) return s.replace(/,[^,]+\)$/, `,${a})`);
    return `rgba(56,189,248,${a})`;
}

// =========================================================================
// 2. CONSTANTS, STORAGE & CONFIG
// =========================================================================
const C = {
    FIREBASE_DB_URL: 'https://galaxy-racer-1a578-default-rtdb.asia-southeast1.firebasedatabase.app',
    FB_BASE_URL: 'https://galaxy-racer-1a578-default-rtdb.asia-southeast1.firebasedatabase.app/roadsense_v4',
    LS_ACTIVE_UID: 'rs_v6_active_uid',
    LS_LAST_OUT_UID: 'rs_v6_last_out_uid',
    LS_DEVICE_CFG: 'rs_v6_device_cfg',
    SONGS_IDB_NAME: 'RoadSenseAudioTracks_v6',
    CANONICAL_DEV_UID: '84729160538274195',
    CANONICAL_DEV_PUB_ID: 'p_9c4e71b82f05a3',
    DEFAULT_DEV_NAME: 'Unknown',
    DEFAULT_DEV_TAG: '0000',
    CANONICAL_SEASON_ORIGIN: 1795896000000,
    CLIENT_ID: 'c_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36),
    SEASON_ACTIVE_MS: 3 * 24 * 60 * 60 * 1000,
    SEASON_GAP_MS: 1 * 24 * 60 * 60 * 1000,
    SEASON_CYCLE_MS: 4 * 24 * 60 * 60 * 1000,
    LANES: [-2, -1, 0, 1, 2],
    LANE_WIDTH_M: 3.5,
    EGO_Z_REAR: 1.24,
    EGO_Z_CENTER: 1.48,
    EGO_Z_FRONT: 1.78,
    EGO_HALF_LANE_W: 0.33,
    EPOCH_250_INDEX: 13,
    EPOCH_250_LENGTH_M: 800
};

const SEASON_FX_SKINS = [
    { id: 'standard',     name: 'Standard Overdrive', desc: 'Custom colors with Mach shock-ring plasma afterburner.', tier: 'permanent', allInOne: false, cardClass: '' },
    { id: 'void_chroma',  name: 'Void Prismatic FX',  desc: 'Full-spectrum chroma chassis, rails, EMP & Singularity afterburner.', tier: 'alltime1', allInOne: true, cardClass: 'skin-card-void' },
    { id: 'aether_helix', name: 'Aether Ribbon',      desc: 'Cryo-aurora chroma body, rails, EMP & twin-helix plasma streams.', tier: 'top5', allInOne: true, cardClass: 'skin-card-aether' },
    { id: 'solar_crown',  name: 'Solar Crown',        desc: 'Molten solar-gold chroma body, rails, EMP & shock-diamond flare.', tier: 'top5', allInOne: true, cardClass: 'skin-card-solar' },
    { id: 'chrono_arc',   name: 'Chrono Arc',         desc: 'Quantum-emerald chroma body, rails, EMP & ion warp rings.', tier: 'top5', allInOne: true, cardClass: 'skin-card-chrono' }
];
const SEASONAL_TOP5_SKIN_CYCLE = ['aether_helix', 'solar_crown', 'chrono_arc'];

const BIOME_THEMES = [
    { label: '🌌 Cyber Void',         unlockEpoch: 1,   horizonType: 'cyber',     skyTop: '#03050c', skyBot: '#0e1b3c', roadDark: '#090d16', roadLight: '#101626', curb: '#38bdf8', sun: '#38bdf8', weather: 'none' },
    { label: '🌧️ Monsoon Glare',      unlockEpoch: 10,  horizonType: 'monsoon',   skyTop: '#03080e', skyBot: '#0f2930', roadDark: '#070c12', roadLight: '#0d1721', curb: '#10b981', sun: '#10b981', weather: 'rain' },
    { label: '🔥 Solar Overdrive',    unlockEpoch: 20,  horizonType: 'solar',     skyTop: '#11040c', skyBot: '#38101c', roadDark: '#120810', roadLight: '#1d0d1a', curb: '#f59e0b', sun: '#f97316', weather: 'embers' },
    { label: '❄️ Cryo-Singularity',   unlockEpoch: 30,  horizonType: 'cryo',      skyTop: '#020916', skyBot: '#0a2e52', roadDark: '#081322', roadLight: '#0f2036', curb: '#7dd3fc', sun: '#bae6fd', weather: 'snow' },
    { label: '☣️ Bio-Luminescent',    unlockEpoch: 40,  horizonType: 'bio',       skyTop: '#020d08', skyBot: '#082a1c', roadDark: '#06120d', roadLight: '#0b1e16', curb: '#4ade80', sun: '#22c55e', weather: 'spores' },
    { label: '🩸 Crimson Eclipse',    unlockEpoch: 50,  horizonType: 'eclipse',   skyTop: '#080205', skyBot: '#290612', roadDark: '#100408', roadLight: '#1b080e', curb: '#f43f5e', sun: '#e11d48', weather: 'embers' },
    { label: '⚡ Tachyon Storm',      unlockEpoch: 60,  horizonType: 'tachyon',   skyTop: '#070316', skyBot: '#220e4d', roadDark: '#0c071a', roadLight: '#150d2a', curb: '#c084fc', sun: '#eab308', weather: 'rain' },
    { label: '🏜️ Dune Mirage 2077',   unlockEpoch: 70,  horizonType: 'dune',      skyTop: '#180a03', skyBot: '#462009', roadDark: '#160e07', roadLight: '#23170c', curb: '#fbbf24', sun: '#f59e0b', weather: 'spores' },
    { label: '🌸 Neo-Tokyo Sakura',   unlockEpoch: 80,  horizonType: 'sakura',    skyTop: '#0a0416', skyBot: '#290d38', roadDark: '#10081a', roadLight: '#190d27', curb: '#f472b6', sun: '#ec4899', weather: 'petals' },
    { label: '🟢 Matrix Kernel',      unlockEpoch: 90,  horizonType: 'matrix',    skyTop: '#000802', skyBot: '#04220c', roadDark: '#020c05', roadLight: '#05170a', curb: '#22c55e', sun: '#4ade80', weather: 'matrix' },
    { label: '🪐 Saturn Orbit',       unlockEpoch: 100, horizonType: 'saturn',    skyTop: '#020309', skyBot: '#0b1128', roadDark: '#070a14', roadLight: '#0e1424', curb: '#818cf8', sun: '#6366f1', weather: 'none' },
    { label: '🌋 Magma Caldera',      unlockEpoch: 110, horizonType: 'magma',     skyTop: '#120301', skyBot: '#380d04', roadDark: '#140604', roadLight: '#210b06', curb: '#fb923c', sun: '#ef4444', weather: 'embers' },
    { label: '⚪ Astral Monolith',    unlockEpoch: 120, horizonType: 'astral',    skyTop: '#060810', skyBot: '#151c2c', roadDark: '#0b0e16', roadLight: '#131824', curb: '#cbd5e1', sun: '#94a3b8', weather: 'snow' },
    { label: '✨ Cosmic Singularity', unlockEpoch: 251, horizonType: 'cosmic250', isEpoch250Special: true, skyTop: '#02000a', skyBot: '#13042b', roadDark: '#060212', roadLight: '#110529', curb: '#00f5d4', sun: '#ff007f', weather: 'cosmic' }
];

const DEFAULT_VEHICLE_CUST = {
    bodyPrimary: '#475569', bodySecondary: '#38bdf8', canopyColor: '#7dd3fc',
    empColor: '#38bdf8', boostColor: '#fbbf24', nitroSkin: 'standard'
};
const DEV_DEFAULT_CUST = {
    bodyPrimary: '#1a2236', bodySecondary: '#00f5d4', canopyColor: '#c77dff',
    empColor: '#00f5d4', boostColor: '#ff007f', nitroSkin: 'void_chroma'
};
const GARAGE_PRESETS = {
    steel:    { bodyPrimary: '#1e293b', bodySecondary: '#38bdf8', canopyColor: '#7dd3fc', empColor: '#38bdf8', boostColor: '#fbbf24' },
    cobalt:   { bodyPrimary: '#0f2544', bodySecondary: '#38bdf8', canopyColor: '#bae6fd', empColor: '#00f5d4', boostColor: '#38bdf8' },
    crimson:  { bodyPrimary: '#360f18', bodySecondary: '#f43f5e', canopyColor: '#fda4af', empColor: '#ef4444', boostColor: '#fb923c' },
    emerald:  { bodyPrimary: '#0b3024', bodySecondary: '#10b981', canopyColor: '#a7f3d0', empColor: '#10b981', boostColor: '#34d399' },
    solar:    { bodyPrimary: '#33220a', bodySecondary: '#f59e0b', canopyColor: '#fde68a', empColor: '#f59e0b', boostColor: '#f97316' },
    amethyst: { bodyPrimary: '#271242', bodySecondary: '#c084fc', canopyColor: '#e9d5ff', empColor: '#a855f7', boostColor: '#c084fc' }
};
const COLOR_CHANNEL_META = {
    bodyPrimary:   { label: '🎨 BODY PAINT',        swatches: ['#000000', '#0f172a', '#1e293b', '#0f2544', '#360f18', '#0b3024', '#33220a', '#271242', '#334155', '#4c1d95', '#7f1d1d', '#ffffff'] },
    bodySecondary: { label: '✨ TRIM & AERO',        swatches: ['#38bdf8', '#00f5d4', '#10b981', '#f59e0b', '#f43f5e', '#c084fc', '#e2e8f0', '#fb923c', '#22d3ee', '#a3e635', '#ec4899', '#facc15'] },
    canopyColor:   { label: '🪟 CANOPY GLASS',       swatches: ['#7dd3fc', '#bae6fd', '#c77dff', '#a7f3d0', '#fde68a', '#fda4af', '#e9d5ff', '#000000', '#67e8f9', '#fb7185', '#fef08a', '#ffffff'] },
    empColor:      { label: '⚡ EMP & LANE RAIL',    swatches: ['#38bdf8', '#00f5d4', '#10b981', '#c084fc', '#f59e0b', '#f43f5e', '#ffffff', '#60a5fa', '#2dd4bf', '#a855f7', '#facc15', '#fb7185'] },
    boostColor:    { label: '🔥 NITRO & UNDER-RING', swatches: ['#fbbf24', '#f97316', '#38bdf8', '#00f5d4', '#10b981', '#f43f5e', '#c084fc', '#ffffff', '#ef4444', '#eab308', '#ec4899', '#22c55e'] }
};

const DIFFICULTY_PRESETS = {
    easy:   { label: 'Easy',     speedMul: 0.72, spawnMeters: 32.0, hitboxScale: 0.78, scoreMul: 1.0, nitroRegen: 6.8, empRegen: 4.8, pickupSpacing: 21.0, pickupScale: 1.00 },
    normal: { label: 'Normal',   speedMul: 0.84, spawnMeters: 26.5, hitboxScale: 0.84, scoreMul: 1.2, nitroRegen: 4.2, empRegen: 3.0, pickupSpacing: 25.0, pickupScale: 0.86 },
    hard:   { label: 'Hard',     speedMul: 0.95, spawnMeters: 22.5, hitboxScale: 0.89, scoreMul: 1.5, nitroRegen: 2.3, empRegen: 1.6, pickupSpacing: 29.0, pickupScale: 0.74 },
    void:   { label: 'Void Max', speedMul: 1.06, spawnMeters: 19.0, hitboxScale: 0.93, scoreMul: 2.0, nitroRegen: 1.1, empRegen: 0.7, pickupSpacing: 34.0, pickupScale: 0.62 }
};

const GRAPHICS_PRESETS = {
    low:    { title: 'Low',    resScale: 0.75, roadSlices: 18, particles: 0.25, bloom: false, shake: false, transitions: true, scanlines: false, pillars: false, reflections: false, speedLines: false, hudBoxes: true, legacyModels: false },
    medium: { title: 'Medium', resScale: 1.00, roadSlices: 26, particles: 0.65, bloom: true,  shake: true,  transitions: true, scanlines: false, pillars: true,  reflections: false, speedLines: false, hudBoxes: true, legacyModels: false },
    high:   { title: 'High',   resScale: 1.25, roadSlices: 36, particles: 1.00, bloom: true,  shake: true,  transitions: true, scanlines: false, pillars: true,  reflections: true,  speedLines: true,  hudBoxes: true, legacyModels: false },
    ultra:  { title: 'Ultra',  resScale: 1.50, roadSlices: 48, particles: 1.50, bloom: true,  shake: true,  transitions: true, scanlines: false, pillars: true,  reflections: true,  speedLines: true,  hudBoxes: true, legacyModels: false }
};

const GFX_TOGGLE_META = [
    { k: 'bloom', lbl: '💡 Glow' }, { k: 'shake', lbl: '📳 Shake' }, { k: 'transitions', lbl: '🌀 FX Anim' },
    { k: 'scanlines', lbl: '📺 Scanline' }, { k: 'pillars', lbl: '🏛️ Sky Art' }, { k: 'reflections', lbl: '✨ Road Sheen' },
    { k: 'speedLines', lbl: '💨 Warp Lines' }, { k: 'hudBoxes', lbl: '📦 YOLO Boxes' }, { k: 'legacyModels', lbl: '👾 Legacy' }
];

const OPTIC_FILTER_META = [
    { k: 'filter-standard',  lbl: 'Standard',     atmo: '' },
    { k: 'filter-bw',        lbl: 'B&W Noir',     atmo: '' },
    { k: 'filter-negative',  lbl: 'Negative',     atmo: '' },
    { k: 'filter-warm',      lbl: 'Warm',         atmo: 'atmo-warm' },
    { k: 'filter-vintage',   lbl: 'Vintage',      atmo: 'atmo-vintage' },
    { k: 'filter-cinematic', lbl: 'Cinematic',    atmo: 'atmo-cinematic' },
    { k: 'filter-nightvis',  lbl: 'Night Vision', atmo: 'atmo-nightvis' },
    { k: 'filter-blueprint', lbl: 'Blueprint',    atmo: 'atmo-blueprint' }
];
const VALID_FILTERS = new Set(OPTIC_FILTER_META.map(f => f.k));

const IDD_HAZARD_CLASSES = [
    { id: 0, name: 'auto_rickshaw', speedMul: 0.55, color: '#f59e0b', roof: '#1e293b', points: 120 },
    { id: 1, name: 'bus_truck',     speedMul: 0.45, color: '#ef4444', roof: '#450a0a', points: 180 },
    { id: 2, name: 'car',           speedMul: 0.65, color: '#38bdf8', roof: '#0c4a6e', points: 140 },
    { id: 3, name: 'two_wheeler',   speedMul: 0.75, color: '#a855f7', roof: '#3b0764', points: 160 },
    { id: 4, name: 'pedestrian',    speedMul: 0.12, color: '#fb7185', roof: '#881337', points: 200 },
    { id: 5, name: 'stray_animal',  speedMul: 0.08, color: '#fbbf24', roof: '#78350f', points: 190 },
    { id: 6, name: 'pothole',       speedMul: 0.00, color: '#64748b', roof: '#0f172a', points: 100, flat: true },
    { id: 7, name: 'speed_bump',    speedMul: 0.00, color: '#eab308', roof: '#422006', points: 90,  flat: true }
];

const REAL_LIFE_HAZARD_DIMS = {
    0: { w: 20, h: 22 }, 1: { w: 28, h: 29 }, 2: { w: 24, h: 21 }, 3: { w: 13, h: 21 },
    4: { w: 13, h: 22 }, 5: { w: 18, h: 17 }, 6: { w: 22, h: 10 }, 7: { w: 26, h: 9 }
};
const CLASS_SCALE_STOPPERS = {
    0: { laneFrac: 0.38, zStop: 2.25, unitW: 20 }, 1: { laneFrac: 0.48, zStop: 2.35, unitW: 28 },
    2: { laneFrac: 0.44, zStop: 2.20, unitW: 24 }, 3: { laneFrac: 0.26, zStop: 2.30, unitW: 13 },
    4: { laneFrac: 0.24, zStop: 2.35, unitW: 13 }, 5: { laneFrac: 0.27, zStop: 2.40, unitW: 18 },
    6: { laneFrac: 0.46, zStop: 2.20, unitW: 22 }, 7: { laneFrac: 0.56, zStop: 2.15, unitW: 26 },
    pickup: { laneFrac: 0.22, zStop: 2.30, unitW: 12 }
};

// =========================================================================
// 3. SAFE STORAGE, IDB & DOM UTILITIES
// =========================================================================
function toArraySafe(val) {
    if (Array.isArray(val)) return val.filter(Boolean);
    if (val && typeof val === 'object') return Object.values(val).filter(Boolean);
    return [];
}
function lsGet(k, fb = '') { try { const v = localStorage.getItem(k); return v === null ? fb : v; } catch (e) { return fb; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function lsRemove(k) { try { localStorage.removeItem(k); } catch (e) {} }
function lsGetJson(k, fb) { try { const r = localStorage.getItem(k); return r ? (JSON.parse(r) ?? fb) : fb; } catch (e) { return fb; } }

(function purgeLegacyLocalCachesOnce() {
    try {
        Object.keys(localStorage).forEach(k => {
            if (k.startsWith('roadsense_v3_') || k.startsWith('roadsense_v4_') || k.startsWith('rs_v5_')) {
                try { localStorage.removeItem(k); } catch (e) {}
            }
        });
        if ('indexedDB' in window && indexedDB.deleteDatabase) {
            indexedDB.deleteDatabase('RoadSenseCustomSongsDB_v3');
            indexedDB.deleteDatabase('RoadSenseLocalDB_v4');
            indexedDB.deleteDatabase('RoadSenseAudioTracks_v5');
        }
    } catch (e) {}
})();

let songsIdbPromise = null;
function openSongsIDB() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB unavailable'));
    if (songsIdbPromise) return songsIdbPromise;
    songsIdbPromise = new Promise((res, rej) => {
        const req = indexedDB.open(C.SONGS_IDB_NAME, 1);
        req.onupgradeneeded = e => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('songs')) db.createObjectStore('songs', { keyPath: 'uid' });
        };
        req.onsuccess = () => res(req.result);
        req.onerror = () => { songsIdbPromise = null; rej(req.error); };
    });
    return songsIdbPromise;
}

function getSeasonFeaturedSkin(sNum) {
    const id = SEASONAL_TOP5_SKIN_CYCLE[(Math.max(1, sNum) - 1) % SEASONAL_TOP5_SKIN_CYCLE.length];
    return SEASON_FX_SKINS.find(s => s.id === id) || SEASON_FX_SKINS[2];
}

function getSkinChromaPalette(skinId, cust, now) {
    if (skinId === 'void_chroma') {
        const h1 = (now * 0.14) % 360, h2 = (h1 + 118) % 360, h3 = (h1 + 235) % 360;
        return {
            isAllInOne: true,
            primaryGlow: `hsl(${h1},100%,60%)`, secondaryGlow: `hsl(${h2},100%,64%)`, tertiaryGlow: `hsl(${h3},100%,68%)`,
            bodyTint: `hsla(${h1},95%,54%,0.48)`, bodyMidTint: `hsla(${h3},95%,50%,0.38)`,
            canopyTop: `hsl(${h2},96%,72%)`, canopyMid: `hsla(${h3},85%,24%,0.92)`,
            tailColor: `hsl(${h3},100%,62%)`, railColor: `hsl(${h3},100%,62%)`, railFill: `hsla(${h3},95%,58%,0.15)`,
            empPrimary: `hsl(${h1},100%,60%)`, empSecondary: `hsl(${h2},100%,66%)`, empFlash: `hsla(${h2},95%,58%,0.30)`,
            underglow: `hsla(${h1},100%,58%,0.46)`, radarDot: `hsl(${h1},100%,64%)`
        };
    }
    if (skinId === 'aether_helix') {
        const w = Math.sin(now * 0.0032), h1 = 186 + w * 34, h2 = 258 - w * 32;
        return {
            isAllInOne: true,
            primaryGlow: `hsl(${h1},98%,62%)`, secondaryGlow: `hsl(${h2},96%,70%)`, tertiaryGlow: '#e0f2fe',
            bodyTint: `hsla(${h1},90%,48%,0.40)`, bodyMidTint: `hsla(${h2},86%,44%,0.32)`,
            canopyTop: `hsl(${h1},100%,78%)`, canopyMid: `hsla(${h2},75%,22%,0.92)`,
            tailColor: `hsl(${h2},100%,68%)`, railColor: `hsl(${h1},98%,62%)`, railFill: `hsla(${h1},92%,56%,0.13)`,
            empPrimary: `hsl(${h1},100%,62%)`, empSecondary: `hsl(${h2},98%,72%)`, empFlash: `hsla(${h1},95%,60%,0.26)`,
            underglow: `hsla(${h1},95%,58%,0.40)`, radarDot: `hsl(${h1},100%,66%)`
        };
    }
    if (skinId === 'solar_crown') {
        const w = Math.sin(now * 0.0036), h1 = 38 + w * 18, h2 = 6 + (1 - w) * 14;
        return {
            isAllInOne: true,
            primaryGlow: `hsl(${h1},100%,58%)`, secondaryGlow: `hsl(${h2},100%,58%)`, tertiaryGlow: '#fef9c3',
            bodyTint: `hsla(${h1},96%,48%,0.42)`, bodyMidTint: `hsla(${h2},92%,40%,0.32)`,
            canopyTop: `hsl(${h1},100%,76%)`, canopyMid: `hsla(${h2},82%,20%,0.92)`,
            tailColor: `hsl(${h2},100%,56%)`, railColor: `hsl(${h1},100%,58%)`, railFill: `hsla(${h1},96%,54%,0.13)`,
            empPrimary: `hsl(${h1},100%,58%)`, empSecondary: `hsl(${h2},100%,60%)`, empFlash: `hsla(${h1},100%,56%,0.25)`,
            underglow: `hsla(${h1},100%,54%,0.40)`, radarDot: `hsl(${h1},100%,62%)`
        };
    }
    if (skinId === 'chrono_arc') {
        const w = Math.sin(now * 0.0038), h1 = 152 + w * 24, h2 = 172 - w * 26;
        return {
            isAllInOne: true,
            primaryGlow: `hsl(${h1},96%,54%)`, secondaryGlow: `hsl(${h2},100%,64%)`, tertiaryGlow: '#d1fae5',
            bodyTint: `hsla(${h1},92%,42%,0.40)`, bodyMidTint: `hsla(${h2},88%,38%,0.30)`,
            canopyTop: `hsl(${h2},100%,74%)`, canopyMid: `hsla(${h1},78%,16%,0.92)`,
            tailColor: `hsl(${h1},100%,56%)`, railColor: `hsl(${h1},96%,54%)`, railFill: `hsla(${h1},94%,50%,0.13)`,
            empPrimary: `hsl(${h1},98%,55%)`, empSecondary: `hsl(${h2},100%,68%)`, empFlash: `hsla(${h1},95%,52%,0.25)`,
            underglow: `hsla(${h1},95%,52%,0.40)`, radarDot: `hsl(${h1},100%,60%)`
        };
    }
    const sec = (cust && cust.bodySecondary) || '#38bdf8';
    const emp = (cust && cust.empColor) || '#38bdf8';
    const can = (cust && cust.canopyColor) || '#7dd3fc';
    return {
        isAllInOne: false,
        primaryGlow: sec, secondaryGlow: emp, tertiaryGlow: '#e0f2fe',
        bodyTint: colorWithAlpha(sec, 0.28), bodyMidTint: '#090d16',
        canopyTop: can, canopyMid: '#0f172a',
        tailColor: '#f43f5e', railColor: emp, railFill: colorWithAlpha(emp, 0.12),
        empPrimary: emp, empSecondary: '#e0f2fe', empFlash: emp,
        underglow: colorWithAlpha(sec, 0.34), radarDot: sec
    };
}

function getDefaultGlobalSettings() {
    return {
        difficulty: 'easy', autoCycleBiomes: true, selectedBiomeIdx: 0,
        audio: { master: 0.95, music: 0.90, menuMusic: 0.85, engine: 0.80, sfx: 0.92, uiClick: 0.85, ostMode: 'synth' },
        controls: {
            mobileMode: 'buttons', doubleTapNitro: true, invertGyro: false, gyroSensitivity: 0.65,
            binds: { left: ['a', 'arrowleft'], right: ['d', 'arrowright'], nitro: ['shift', 'w', 'arrowup'], brake: ['s', 'arrowdown'], emp: [' ', 'e'], hideui: ['h'] }
        },
        graphics: {
            preset: 'medium', filter: 'filter-standard', resScale: 1.00, roadSlices: 26, particles: 0.65,
            bloom: true, shake: true, transitions: true, scanlines: false, pillars: true, reflections: false, speedLines: false, hudBoxes: true, legacyModels: false
        }
    };
}

const globalSettings = (() => {
    const def = getDefaultGlobalSettings();
    const raw = lsGetJson(C.LS_DEVICE_CFG, null);
    if (!raw || typeof raw !== 'object') return def;
    return {
        difficulty: DIFFICULTY_PRESETS[raw.difficulty] ? raw.difficulty : def.difficulty,
        autoCycleBiomes: raw.autoCycleBiomes !== undefined ? Boolean(raw.autoCycleBiomes) : true,
        selectedBiomeIdx: Math.max(0, Math.min(13, parseInt(raw.selectedBiomeIdx, 10) || 0)),
        audio: { ...def.audio, ...(raw.audio || {}) },
        controls: { ...def.controls, ...(raw.controls || {}), binds: { ...def.controls.binds, ...((raw.controls && raw.controls.binds) || {}) } },
        graphics: { ...def.graphics, ...(raw.graphics || {}) }
    };
})();
function saveGlobalSettings() { lsSet(C.LS_DEVICE_CFG, JSON.stringify(RS.state.globalSettings)); }

// =========================================================================
// 4. SHARED RUNTIME STATE & CANVAS REFERENCES
// =========================================================================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: false });
const radarCanvas = document.getElementById('miniRadarCanvas');
const rCtx = radarCanvas.getContext('2d');
const garageCanvas = document.getElementById('garagePreviewCanvas');
const gCtx = garageCanvas ? garageCanvas.getContext('2d') : null;

const STAR_COLORS = ['#ffffff', '#7dd3fc', '#f472b6', '#c084fc', '#fde68a', '#00f5d4'];
const initialStars = [];
for (let i = 0; i < 90; i++) {
    initialStars.push({ x: Math.random(), y: Math.random() * 0.405, s: Math.random() * 1.7 + 0.55, sp: Math.random() * 0.24 + 0.05, col: STAR_COLORS[i % STAR_COLORS.length] });
}

const domCache = {};
function setTextCached(id, val) {
    const s = String(val);
    if (domCache[id] === s) return;
    domCache[id] = s;
    const el = document.getElementById(id);
    if (el) el.innerText = s;
}
function setWidthCached(id, wStr) {
    const k = id + '_w';
    if (domCache[k] === wStr) return;
    domCache[k] = wStr;
    const el = document.getElementById(id);
    if (el) el.style.width = wStr;
}
function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function formatUidSpaced(uid) {
    const s = String(uid || '').replace(/\D/g, '');
    return s.length !== 17 ? s : `${s.slice(0, 4)} ${s.slice(4, 8)} ${s.slice(8, 12)} ${s.slice(12)}`;
}
function formatRelativeTime(ts) {
    const t = Number(ts) || 0;
    if (!t) return 'Live';
    const diff = Math.max(0, Date.now() - t);
    if (diff < 45000) return 'Just now';
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 14) return `${days}d ago`;
    return new Date(t).toLocaleDateString();
}
function formatCountdown(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h`;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    return `${m}m ${String(s).padStart(2, '0')}s`;
}
function showToast(msg, tone = 'info') {
    const box = document.getElementById('toastContainer');
    if (!box) return;
    const el = document.createElement('div');
    el.className = `toast-pill mono ${tone === 'ok' ? 'toast-ok' : (tone === 'err' ? 'toast-err' : '')}`;
    el.innerText = msg;
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s ease'; setTimeout(() => el.remove(), 260); }, 2800);
}

function copyTextReliable(text) {
    const str = String(text || '');
    if (!str) return Promise.resolve(false);
    const execFallback = () => {
        try {
            const ta = document.createElement('textarea');
            ta.value = str; ta.setAttribute('readonly', '');
            ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '0';
            ta.style.opacity = '0'; ta.style.pointerEvents = 'none';
            document.body.appendChild(ta);
            ta.focus(); ta.select(); ta.setSelectionRange(0, str.length);
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return Boolean(ok);
        } catch (e) { return false; }
    };
    if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(str).then(() => true).catch(() => execFallback());
    }
    return Promise.resolve(execFallback());
}

let confirmModalResolver = null;
function askConfirm({ title, body, okLabel = 'Confirm', danger = true }) {
    return new Promise(resolve => {
        confirmModalResolver = resolve;
        document.getElementById('confirmModalTitle').innerText = title || 'Confirm';
        document.getElementById('confirmModalBody').innerText = body || '';
        const okBtn = document.getElementById('confirmModalOkBtn');
        okBtn.innerText = okLabel;
        okBtn.className = danger ? 'btn btn-sm btn-danger' : 'btn btn-sm btn-sky active';
        document.getElementById('confirmModal').style.display = 'flex';
        if (RS.syncCursorVisibility) RS.syncCursorVisibility();
    });
}
function resolveConfirmModal(accepted) {
    document.getElementById('confirmModal').style.display = 'none';
    const r = confirmModalResolver;
    confirmModalResolver = null;
    if (RS.syncCursorVisibility) RS.syncCursorVisibility();
    if (r) r(Boolean(accepted));
}

function isStandalonePwa() {
    try {
        return Boolean(
            (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) ||
            window.navigator.standalone === true
        );
    } catch (e) { return false; }
}

function detectDeviceHardware() {
    const uaMob = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    RS.state.ui.isMobileHardware = Boolean(uaMob || coarse);
    RS.state.ui.isStandalonePwa = isStandalonePwa();
    document.body.classList.toggle('is-mobile', RS.state.ui.isMobileHardware);
    document.body.classList.toggle('is-pc', !RS.state.ui.isMobileHardware);
    const ch = document.getElementById('ctrlPlatformHeaderLabel');
    if (ch) ch.innerText = RS.state.ui.isMobileHardware ? '📲 MOBILE CONTROLS' : '⌨️ KEYBOARD CONTROLS';
}

// =========================================================================
// 5. EPOCH & 3D PROJECTION MATH
// =========================================================================
function getDistanceForEpoch(ep) {
    const e = Math.max(1, Math.floor(ep));
    return e <= 250 ? (e - 1) * 70 : 249 * 70 + C.EPOCH_250_LENGTH_M + (e - 251) * 70;
}
function getEpochFromDistance(distM) {
    const s = 249 * 70, e = s + C.EPOCH_250_LENGTH_M;
    if (distM < s) return 1 + Math.floor(distM / 70);
    if (distM < e) return 250;
    return 251 + Math.floor((distM - e) / 70);
}
function getEpochProgressRatio(distM) {
    const s = 249 * 70, e = s + C.EPOCH_250_LENGTH_M;
    if (distM < s) return (distM % 70) / 70;
    if (distM < e) return (distM - s) / C.EPOCH_250_LENGTH_M;
    return ((distM - e) % 70) / 70;
}
function projectX(laneOffset, zSafe, W, H, roadCurve = 0) {
    const scale = (H * 0.85) / zSafe, zNorm = zSafe * 0.0181818;
    return W * 0.5 + ((laneOffset - RS.state.gameState.egoLaneX * 0.82) * C.LANE_WIDTH_M) * scale * 0.24 + roadCurve * (zNorm * zNorm) * (W * 0.22);
}
function projectY(zSafe, yMeters, H) {
    return (H * 0.42) + (1.72 - yMeters) * ((H * 0.85) / zSafe) * 0.36;
}
function getRigidPerspectiveScale(zSafe, W, H, key) {
    const st = CLASS_SCALE_STOPPERS[key] || CLASS_SCALE_STOPPERS.pickup;
    const zC = Math.max(1.25, Math.min(60.0, zSafe));
    const sAt = (C.LANE_WIDTH_M * ((H * 0.85) / st.zStop) * 0.24 * st.laneFrac) / st.unitW;
    return zC >= st.zStop ? sAt * Math.pow(st.zStop / zC, 0.85) : sAt * Math.pow(st.zStop / zC, 0.22);
}

RS.C = C;
RS.SEASON_FX_SKINS = SEASON_FX_SKINS;
RS.BIOME_THEMES = BIOME_THEMES;
RS.DEFAULT_VEHICLE_CUST = DEFAULT_VEHICLE_CUST;
RS.DEV_DEFAULT_CUST = DEV_DEFAULT_CUST;
RS.GARAGE_PRESETS = GARAGE_PRESETS;
RS.COLOR_CHANNEL_META = COLOR_CHANNEL_META;
RS.DIFFICULTY_PRESETS = DIFFICULTY_PRESETS;
RS.GRAPHICS_PRESETS = GRAPHICS_PRESETS;
RS.GFX_TOGGLE_META = GFX_TOGGLE_META;
RS.OPTIC_FILTER_META = OPTIC_FILTER_META;
RS.VALID_FILTERS = VALID_FILTERS;
RS.IDD_HAZARD_CLASSES = IDD_HAZARD_CLASSES;
RS.REAL_LIFE_HAZARD_DIMS = REAL_LIFE_HAZARD_DIMS;
RS.CLASS_SCALE_STOPPERS = CLASS_SCALE_STOPPERS;

RS.canvas = canvas;
RS.ctx = ctx;
RS.radarCanvas = radarCanvas;
RS.rCtx = rCtx;
RS.garageCanvas = garageCanvas;
RS.gCtx = gCtx;
RS.domCache = domCache;

RS.state = {
    activeAccount: null,
    biomeIdx: 0,
    globalSettings,
    gameState: {
        running: false, paused: false, score: 0, epoch: 1, combo: 1.0, nearMisses: 0,
        armor: 100, nitroFuel: 100, empCharge: 100, distanceM: 0, speedMps: 25,
        targetLane: 0, egoLaneX: 0, egoRoll: 0, boosting: false, braking: false,
        slowMoTimer: 0, invulnTimer: 0, hitFlashTimer: 0, launchGraceTimer: 0,
        pbStartBest: 0, pbBeatNotified: false,
        empWaveRadius: 0, empFlashAlpha: 0, screenShake: 0,
        ep250WarnTriggered: false, ep250WarnTimer: 0,
        viewW: Math.max(320, window.innerWidth || 1280),
        viewH: Math.max(240, window.innerHeight || 720),
        hazards: [], pickups: [], FloatingTexts: [], empFX: [], stars: initialStars,
        leadHazard: null, maxRiskPct: 0
    },
    cloud: {
        rosterCache: {}, lbAllCache: [], lbSeasonCache: {}, revokedCache: {}, resetsCache: {},
        globalResetVer: 1,
        hofMeta: { champPubId: '', champName: '', champScore: 0, champEpoch: 1, prevChampPubId: '', crownedAt: 0, resetVer: 1 },
        seasonStateCache: { originTs: C.CANONICAL_SEASON_ORIGIN, devOffsetMs: 0, anchorSeason: 1, anchorPhase: 'ACTIVE', phaseChangedAt: C.CANONICAL_SEASON_ORIGIN, seasonVer: 1, seasonResetVer: 1 },
        seasonStatusCache: null,
        devNonce: 1,
        lastLoggedOutUid: lsGet(C.LS_LAST_OUT_UID, '') || '',
        lastLoggedOutPreview: null,
        isSyncingFirebase: false,
        lastSeenPulsePid: '',
        seenPulseIds: new Set(),
        knownNotifiedUnreadSigs: new Set(),
        hasInitializedInboxAlerts: false
    },
    ui: {
        isMobileHardware: false, isStandalonePwa: false, isHudHidden: false,
        isBootSplashDismissed: false, hasTrustedGesture: false, isPortalExiting: false,
        mainMenuSplashGuardUntil: 0, currentSettingsTab: 'game', currentLbTab: 'season',
        lbDevManageMode: false, devGodModeActive: false, awaitingRebindAction: null,
        garageNitroPreviewOn: true, garageEmpPreviewRadius: 0,
        activeGarageChannel: 'bodyPrimary',
        activeChannelHsl: hexToHsl(DEFAULT_VEHICLE_CUST.bodyPrimary),
        inboxTab: 'new', showNewUidBanner: false, menuCruiseDist: 0,
        colorSyncDebounceTimer: null, renderFrozenNow: 0
    },
    revealState: { menuTag: false, menuUid: false, prevTag: false, prevUid: false, profTag: false, profUid: false }
};

RS.util = {
    normalizeHexColor, hexToHsl, hslToHex, colorWithAlpha,
    toArraySafe, lsGet, lsSet, lsRemove, lsGetJson, openSongsIDB,
    getSeasonFeaturedSkin, getSkinChromaPalette,
    getDefaultGlobalSettings, saveGlobalSettings,
    setTextCached, setWidthCached, escapeHtml, formatUidSpaced, formatRelativeTime, formatCountdown,
    showToast, copyTextReliable, askConfirm, resolveConfirmModal,
    isStandalonePwa, detectDeviceHardware,
    getDistanceForEpoch, getEpochFromDistance, getEpochProgressRatio,
    projectX, projectY, getRigidPerspectiveScale
};
})();
```

---

### File 5: `rs-audio.js` (WebAudio Synthesizer, Engine, Custom Track IDB & Clean Teardown)
```js
(() => {
'use strict';

const RS = window.RS;
const { openSongsIDB, setTextCached, escapeHtml, showToast, saveGlobalSettings } = RS.util;

let audioCtx = null, crashNoiseBuf = null, compressorNode = null, masterGain = null, musicBus = null, sfxBus = null;
let engineOsc1 = null, engineOsc2 = null, engineSub = null, engineTurbo = null, engineFilter = null, engineGain = null, engineTurboGain = null, engineLfo = null, engineLfoGain = null;
let musicSchedId = null, synthStep = 0, menuStep = 0, nextGameNoteT = 0, nextMenuNoteT = 0;
const lastSfxTs = {};

const MENU_ARP  = [293.66, 349.23, 440.00, 587.33, 523.25, 440.00, 349.23, 293.66, 261.63, 349.23, 440.00, 523.25, 440.00, 349.23, 329.63, 293.66];
const MENU_BASS = [73.42, 73.42, 87.31, 87.31, 65.41, 65.41, 110.00, 98.00];
const GAME_BASS = [73.42, 73.42, 146.83, 73.42, 87.31, 87.31, 98.00, 110.00, 73.42, 73.42, 146.83, 73.42, 116.54, 116.54, 110.00, 98.00];
const GAME_ARP  = [293.66, 349.23, 440.00, 587.33, 523.25, 440.00, 349.23, 440.00, 293.66, 349.23, 466.16, 587.33, 659.25, 587.33, 440.00, 349.23];

const mitadruAudio = new Audio();
mitadruAudio.preload = 'none'; mitadruAudio.loop = true;
mitadruAudio.addEventListener('error', () => {
    if (RS.state.globalSettings.audio.ostMode === 'mitadru') {
        RS.state.globalSettings.audio.ostMode = 'synth';
        if (RS.syncOstButtonsUI) RS.syncOstButtonsUI();
        saveGlobalSettings();
        showToast('Mitadru.m4a not found — using Cyber-Synth.');
    }
});

const customAudio = new Audio();
customAudio.loop = true;
let customSongObjUrl = null;

function isAppAudible() { return document.visibilityState !== 'hidden' && !document.hidden && !RS.state.ui.isPortalExiting; }
function safeGain(v) { return Number.isFinite(v) ? Math.max(0.0005, Math.min(1.5, v)) : 0.0005; }
function safeFreq(f) { return Number.isFinite(f) ? Math.max(20, Math.min(18000, f)) : 220; }
function bindAutoDisconnect(sourceNode, ...nodes) {
    sourceNode.onended = () => {
        try { sourceNode.disconnect(); } catch (e) {}
        nodes.forEach(n => { try { if (n) n.disconnect(); } catch (e) {} });
    };
}

function resetMusicTimings() { nextGameNoteT = 0; nextMenuNoteT = 0; }

function ensureAudioEngine() {
    const ui = RS.state.ui, gs = RS.state.globalSettings;
    if (!ui.hasTrustedGesture || ui.isPortalExiting) return null;
    try {
        if (!audioCtx || audioCtx.state === 'closed') {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            audioCtx = new AC();
            crashNoiseBuf = null;
            compressorNode = audioCtx.createDynamicsCompressor();
            compressorNode.threshold.setValueAtTime(-12, audioCtx.currentTime);
            compressorNode.knee.setValueAtTime(18, audioCtx.currentTime);
            compressorNode.ratio.setValueAtTime(6, audioCtx.currentTime);
            compressorNode.attack.setValueAtTime(0.003, audioCtx.currentTime);
            compressorNode.release.setValueAtTime(0.15, audioCtx.currentTime);

            masterGain = audioCtx.createGain();
            masterGain.gain.setValueAtTime(Math.max(0.0001, gs.audio.master), audioCtx.currentTime);
            musicBus = audioCtx.createGain(); musicBus.gain.setValueAtTime(0.75, audioCtx.currentTime);
            sfxBus = audioCtx.createGain(); sfxBus.gain.setValueAtTime(0.80, audioCtx.currentTime);
            musicBus.connect(compressorNode); sfxBus.connect(compressorNode);
            compressorNode.connect(masterGain); masterGain.connect(audioCtx.destination);

            engineOsc1 = audioCtx.createOscillator(); engineOsc2 = audioCtx.createOscillator();
            engineSub = audioCtx.createOscillator(); engineTurbo = audioCtx.createOscillator();
            engineLfo = audioCtx.createOscillator(); engineFilter = audioCtx.createBiquadFilter();
            engineGain = audioCtx.createGain(); engineTurboGain = audioCtx.createGain(); engineLfoGain = audioCtx.createGain();

            engineOsc1.type = 'sawtooth'; engineOsc2.type = 'sawtooth'; engineSub.type = 'square';
            engineTurbo.type = 'triangle'; engineLfo.type = 'sine';
            const t0 = audioCtx.currentTime;
            engineOsc1.frequency.setValueAtTime(85, t0); engineOsc2.frequency.setValueAtTime(127.5, t0);
            engineSub.frequency.setValueAtTime(42.5, t0); engineTurbo.frequency.setValueAtTime(420, t0);
            engineLfo.frequency.setValueAtTime(28, t0); engineLfoGain.gain.setValueAtTime(14, t0);

            engineLfo.connect(engineLfoGain); engineLfoGain.connect(engineOsc1.frequency); engineLfoGain.connect(engineOsc2.frequency);
            engineFilter.type = 'lowpass'; engineFilter.frequency.setValueAtTime(720, t0); engineFilter.Q.setValueAtTime(2.8, t0);
            engineGain.gain.setValueAtTime(0.0001, t0); engineTurboGain.gain.setValueAtTime(0.0001, t0);

            engineOsc1.connect(engineFilter); engineOsc2.connect(engineFilter); engineSub.connect(engineFilter);
            engineFilter.connect(engineGain); engineGain.connect(sfxBus);
            engineTurbo.connect(engineTurboGain); engineTurboGain.connect(sfxBus);
            engineOsc1.start(t0); engineOsc2.start(t0); engineSub.start(t0); engineTurbo.start(t0); engineLfo.start(t0);
        }
        if (isAppAudible() && audioCtx.state === 'suspended') {
            audioCtx.resume().then(() => {
                if (!audioCtx || audioCtx.state !== 'running') return;
                nextGameNoteT = audioCtx.currentTime + 0.02;
                nextMenuNoteT = audioCtx.currentTime + 0.02;
                tickMusicScheduler();
            }).catch(() => {});
        }
        return audioCtx;
    } catch (e) { return null; }
}

// Graceful hardware audio teardown (stops oscillators & closes AudioContext cleanly on exit/close)
function disposeAudioEngine() {
    stopMusicScheduler();
    mitadruAudio.pause();
    customAudio.pause();
    updateEqVisuals(false);
    if (!audioCtx) return;
    const oldCtx = audioCtx;
    const oscs = [engineOsc1, engineOsc2, engineSub, engineTurbo, engineLfo];
    try {
        if (masterGain && oldCtx.state === 'running') {
            masterGain.gain.cancelScheduledValues(oldCtx.currentTime);
            masterGain.gain.setTargetAtTime(0.0001, oldCtx.currentTime, 0.01);
        }
    } catch (e) {}
    oscs.forEach(o => { try { if (o) { o.stop(); o.disconnect(); } } catch (e) {} });
    [engineFilter, engineGain, engineTurboGain, engineLfoGain, musicBus, sfxBus, compressorNode, masterGain].forEach(n => {
        try { if (n) n.disconnect(); } catch (e) {}
    });
    engineOsc1 = engineOsc2 = engineSub = engineTurbo = engineLfo = null;
    engineFilter = engineGain = engineTurboGain = engineLfoGain = null;
    musicBus = sfxBus = compressorNode = masterGain = crashNoiseBuf = null;
    audioCtx = null;
    resetMusicTimings();
    try { if (oldCtx.state !== 'closed') oldCtx.close().catch(() => {}); } catch (e) {}
}

function setMasterVolumeGain(val) {
    if (masterGain && audioCtx && audioCtx.state === 'running') {
        masterGain.gain.setTargetAtTime(Math.max(0.0001, val), audioCtx.currentTime, 0.03);
    }
}

function updateEnginePitch() {
    const gs = RS.state.gameState, aud = RS.state.globalSettings.audio;
    if (!audioCtx || audioCtx.state !== 'running' || !engineGain) return;
    try {
        const now = audioCtx.currentTime, vol = aud.engine;
        if (!gs.running || gs.paused || !isAppAudible() || aud.master <= 0.01 || vol <= 0.01) {
            engineGain.gain.setTargetAtTime(0.0001, now, 0.04);
            engineTurboGain.gain.setTargetAtTime(0.0001, now, 0.04);
            return;
        }
        const r = Math.max(0.75, Math.min(2.4, (Number(gs.speedMps) || 24) / 24));
        const hz = safeFreq(78 * r + (gs.boosting ? 46 : (gs.braking ? -18 : 0)));
        engineOsc1.frequency.setTargetAtTime(hz, now, 0.04);
        engineOsc2.frequency.setTargetAtTime(safeFreq(hz * 1.498), now, 0.04);
        engineSub.frequency.setTargetAtTime(safeFreq(hz * 0.5), now, 0.04);
        engineLfo.frequency.setTargetAtTime(gs.boosting ? 44 : 26 * r, now, 0.05);
        engineFilter.frequency.setTargetAtTime(gs.boosting ? 2400 : (gs.braking ? 480 : 780 * r), now, 0.05);
        engineFilter.Q.setTargetAtTime(gs.boosting ? 4.2 : 2.6, now, 0.05);
        engineGain.gain.setTargetAtTime(safeGain(vol * (gs.boosting ? 0.38 : (gs.braking ? 0.18 : 0.25))), now, 0.05);
        engineTurbo.frequency.setTargetAtTime(safeFreq(gs.boosting ? (560 + r * 220) : (280 + r * 90)), now, 0.06);
        engineTurboGain.gain.setTargetAtTime(safeGain(vol * (gs.boosting ? 0.20 : 0.02)), now, 0.06);
    } catch (e) {}
}

function scheduleMenuNote(t) {
    const aud = RS.state.globalSettings.audio, v = aud.menuMusic;
    if (!audioCtx || audioCtx.state !== 'running' || aud.master <= 0.01 || v <= 0.01) return;
    try {
        const i = menuStep % 16, n = MENU_ARP[i];
        const o1 = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), g = audioCtx.createGain();
        o1.type = 'triangle'; o2.type = 'sine'; o1.frequency.setValueAtTime(n, t); o2.frequency.setValueAtTime(n * 0.5, t);
        g.gain.setValueAtTime(0.0005, t); g.gain.linearRampToValueAtTime(safeGain(0.22 * v), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.195);
        o1.connect(g); o2.connect(g); g.connect(musicBus); bindAutoDisconnect(o2, o1, g);
        o1.start(t); o2.start(t); o1.stop(t + 0.205); o2.stop(t + 0.205);
        if (i % 2 === 0) {
            const b = audioCtx.createOscillator(), f = audioCtx.createBiquadFilter(), bg = audioCtx.createGain();
            b.type = 'sawtooth'; b.frequency.setValueAtTime(MENU_BASS[(i >> 1) % MENU_BASS.length], t); f.type = 'lowpass'; f.frequency.setValueAtTime(380, t);
            bg.gain.setValueAtTime(0.0005, t); bg.gain.linearRampToValueAtTime(safeGain(0.18 * v), t + 0.008); bg.gain.exponentialRampToValueAtTime(0.0005, t + 0.205);
            b.connect(f); f.connect(bg); bg.connect(musicBus); bindAutoDisconnect(b, f, bg);
            b.start(t); b.stop(t + 0.215);
        }
        menuStep++;
    } catch (e) {}
}

function scheduleGameNote(t) {
    const aud = RS.state.globalSettings.audio, v = aud.music;
    if (!audioCtx || audioCtx.state !== 'running' || aud.ostMode !== 'synth' || aud.master <= 0.01 || v <= 0.01) return;
    try {
        const i = synthStep % 16;
        if (i % 4 === 0) {
            const k = audioCtx.createOscillator(), kg = audioCtx.createGain();
            k.type = 'sine'; k.frequency.setValueAtTime(146.83, t); k.frequency.exponentialRampToValueAtTime(36.71, t + 0.13);
            kg.gain.setValueAtTime(0.0005, t); kg.gain.linearRampToValueAtTime(safeGain(0.42 * v), t + 0.005); kg.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
            k.connect(kg); kg.connect(musicBus); bindAutoDisconnect(k, kg);
            k.start(t); k.stop(t + 0.145);
        } else if (i % 4 === 2) {
            const s = audioCtx.createOscillator(), sg = audioCtx.createGain();
            s.type = 'triangle'; s.frequency.setValueAtTime(220, t); s.frequency.exponentialRampToValueAtTime(73.42, t + 0.085);
            sg.gain.setValueAtTime(0.0005, t); sg.gain.linearRampToValueAtTime(safeGain(0.20 * v), t + 0.005); sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
            s.connect(sg); sg.connect(musicBus); bindAutoDisconnect(s, sg);
            s.start(t); s.stop(t + 0.095);
        }
        const b = audioCtx.createOscillator(), bf = audioCtx.createBiquadFilter(), bg = audioCtx.createGain();
        b.type = 'sawtooth'; b.frequency.setValueAtTime(GAME_BASS[i], t); bf.type = 'lowpass'; bf.frequency.setValueAtTime(680, t);
        bg.gain.setValueAtTime(0.0005, t); bg.gain.linearRampToValueAtTime(safeGain(0.28 * v), t + 0.006); bg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        b.connect(bf); bf.connect(bg); bg.connect(musicBus); bindAutoDisconnect(b, bf, bg);
        b.start(t); b.stop(t + 0.115);

        const l1 = audioCtx.createOscillator(), l2 = audioCtx.createOscillator(), lg = audioCtx.createGain();
        l1.type = 'sawtooth'; l2.type = 'triangle'; l1.frequency.setValueAtTime(GAME_ARP[i], t); l2.frequency.setValueAtTime(GAME_ARP[i] * 1.004, t);
        lg.gain.setValueAtTime(0.0005, t); lg.gain.linearRampToValueAtTime(safeGain(0.20 * v), t + 0.006); lg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        l1.connect(lg); l2.connect(lg); lg.connect(musicBus); bindAutoDisconnect(l2, l1, lg);
        l1.start(t); l2.start(t); l1.stop(t + 0.135); l2.stop(t + 0.135);
        synthStep++;
    } catch (e) {}
}

function tickMusicScheduler() {
    const ui = RS.state.ui, aud = RS.state.globalSettings.audio, gs = RS.state.gameState;
    if (!isAppAudible() || !ui.hasTrustedGesture || !ui.isBootSplashDismissed || aud.master <= 0.01) return;
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    if (!gs.running || gs.paused) {
        if (nextMenuNoteT < now - 0.05 || nextMenuNoteT > now + 1.0) nextMenuNoteT = now + 0.02;
        let g = 0; while (nextMenuNoteT < now + 0.22 && g++ < 4) { scheduleMenuNote(nextMenuNoteT); nextMenuNoteT += 0.135; }
        nextGameNoteT = 0;
    } else if (aud.ostMode === 'synth') {
        if (nextGameNoteT < now - 0.05 || nextGameNoteT > now + 1.0) nextGameNoteT = now + 0.02;
        let g = 0; while (nextGameNoteT < now + 0.22 && g++ < 4) { scheduleGameNote(nextGameNoteT); nextGameNoteT += 0.1171875; }
        nextMenuNoteT = 0;
    }
}

function startMusicScheduler() {
    stopMusicScheduler();
    musicSchedId = setInterval(tickMusicScheduler, 36);
}
function stopMusicScheduler() {
    if (musicSchedId) { clearInterval(musicSchedId); musicSchedId = null; }
}

function syncExternalTracks() {
    const gs = RS.state.gameState, aud = RS.state.globalSettings.audio;
    const play = gs.running && !gs.paused && isAppAudible();
    const vol = Math.max(0, Math.min(1, aud.master * aud.music));
    mitadruAudio.volume = vol; customAudio.volume = vol;
    if (!play) { mitadruAudio.pause(); customAudio.pause(); return; }
    if (aud.ostMode === 'mitadru') {
        customAudio.pause();
        if (!mitadruAudio.src || mitadruAudio.src === window.location.href) mitadruAudio.src = 'Mitadru.m4a';
        mitadruAudio.play().catch(() => {});
    } else if (aud.ostMode === 'custom') {
        mitadruAudio.pause();
        if (customAudio.src) customAudio.play().catch(() => {});
    } else { mitadruAudio.pause(); customAudio.pause(); }
}

function playSfx(type) {
    const ui = RS.state.ui, aud = RS.state.globalSettings.audio;
    if (aud.master <= 0.01 || !isAppAudible() || !ui.hasTrustedGesture || !ui.isBootSplashDismissed) return;
    const np = performance.now();
    if (lastSfxTs[type] && np - lastSfxTs[type] < 50) return;
    lastSfxTs[type] = np;
    const actx = ensureAudioEngine();
    if (!actx || actx.state !== 'running') return;
    try {
        const now = actx.currentTime, sv = aud.sfx, cv = aud.uiClick;
        if (type === 'uiClick') {
            if (cv <= 0.01) return;
            const o = actx.createOscillator(), g = actx.createGain();
            o.type = 'sine'; o.frequency.setValueAtTime(587.33, now); o.frequency.exponentialRampToValueAtTime(880, now + 0.045);
            g.gain.setValueAtTime(0.0005, now); g.gain.linearRampToValueAtTime(safeGain(0.11 * cv), now + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.05);
            o.connect(g); g.connect(sfxBus); bindAutoDisconnect(o, g); o.start(now); o.stop(now + 0.055);
            return;
        }
        if (sv <= 0.01) return;
        if (type === 'steer') {
            const o = actx.createOscillator(), g = actx.createGain();
            o.type = 'sine'; o.frequency.setValueAtTime(349.23, now); o.frequency.exponentialRampToValueAtTime(587.33, now + 0.05);
            g.gain.setValueAtTime(0.0005, now); g.gain.linearRampToValueAtTime(safeGain(0.11 * sv), now + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
            o.connect(g); g.connect(sfxBus); bindAutoDisconnect(o, g); o.start(now); o.stop(now + 0.06);
        } else if (type === 'nitro') {
            const r1 = actx.createOscillator(), r2 = actx.createOscillator(), rf = actx.createBiquadFilter(), rg = actx.createGain();
            r1.type = 'sawtooth'; r2.type = 'square'; r1.frequency.setValueAtTime(95, now); r1.frequency.exponentialRampToValueAtTime(240, now + 0.34);
            r2.frequency.setValueAtTime(48, now); r2.frequency.exponentialRampToValueAtTime(120, now + 0.34);
            rf.type = 'lowpass'; rf.frequency.setValueAtTime(450, now); rf.frequency.exponentialRampToValueAtTime(2600, now + 0.28); rf.Q.setValueAtTime(3.5, now);
            rg.gain.setValueAtTime(0.0005, now); rg.gain.linearRampToValueAtTime(safeGain(0.28 * sv), now + 0.015); rg.gain.exponentialRampToValueAtTime(0.0005, now + 0.38);
            r1.connect(rf); r2.connect(rf); rf.connect(rg); rg.connect(sfxBus); bindAutoDisconnect(r2, r1, rf, rg); r1.start(now); r2.start(now); r1.stop(now + 0.39); r2.stop(now + 0.39);
            const sp = actx.createOscillator(), sg = actx.createGain();
            sp.type = 'triangle'; sp.frequency.setValueAtTime(320, now); sp.frequency.exponentialRampToValueAtTime(980, now + 0.32);
            sg.gain.setValueAtTime(0.0005, now); sg.gain.linearRampToValueAtTime(safeGain(0.16 * sv), now + 0.02); sg.gain.exponentialRampToValueAtTime(0.0005, now + 0.35);
            sp.connect(sg); sg.connect(sfxBus); bindAutoDisconnect(sp, sg); sp.start(now); sp.stop(now + 0.36);
        } else if (type === 'pickup') {
            [587.33, 880, 1174.66].forEach((f, idx) => { const o = actx.createOscillator(), g = actx.createGain(), st = now + idx * 0.035; o.type = 'sine'; o.frequency.setValueAtTime(f, st); g.gain.setValueAtTime(0.0005, st); g.gain.linearRampToValueAtTime(safeGain(0.15 * sv), st + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, st + 0.14); o.connect(g); g.connect(sfxBus); bindAutoDisconnect(o, g); o.start(st); o.stop(st + 0.145); });
        } else if (type === 'phantom') {
            [587.33, 698.46, 880, 1174.66].forEach((f, idx) => { const o = actx.createOscillator(), g = actx.createGain(), st = now + idx * 0.03; o.type = 'triangle'; o.frequency.setValueAtTime(f, st); g.gain.setValueAtTime(0.0005, st); g.gain.linearRampToValueAtTime(safeGain(0.15 * sv), st + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, st + 0.22); o.connect(g); g.connect(sfxBus); bindAutoDisconnect(o, g); o.start(st); o.stop(st + 0.225); });
        } else if (type === 'emp') {
            const o1 = actx.createOscillator(), o2 = actx.createOscillator(), g = actx.createGain();
            o1.type = 'sawtooth'; o2.type = 'triangle'; o1.frequency.setValueAtTime(880, now); o1.frequency.exponentialRampToValueAtTime(73.42, now + 0.52);
            o2.frequency.setValueAtTime(1174.66, now); o2.frequency.exponentialRampToValueAtTime(146.83, now + 0.52);
            g.gain.setValueAtTime(0.0005, now); g.gain.linearRampToValueAtTime(safeGain(0.20 * sv), now + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.55);
            o1.connect(g); o2.connect(g); g.connect(sfxBus); bindAutoDisconnect(o2, o1, g); o1.start(now); o2.start(now); o1.stop(now + 0.56); o2.stop(now + 0.56);
        } else if (type === 'siren250') {
            for (let c = 0; c < 6; c++) { const st = now + c * 0.5, o = actx.createOscillator(), g = actx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(440, st); o.frequency.linearRampToValueAtTime(880, st + 0.25); o.frequency.linearRampToValueAtTime(440, st + 0.48); g.gain.setValueAtTime(0.0005, st); g.gain.linearRampToValueAtTime(safeGain(0.20 * sv), st + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, st + 0.49); o.connect(g); g.connect(sfxBus); bindAutoDisconnect(o, g); o.start(st); o.stop(st + 0.495); }
        } else if (type === 'hit') {
            if (!crashNoiseBuf) { const len = Math.floor(actx.sampleRate * 0.45), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.tanh((Math.random() * 2 - 1) * 2.2) * Math.pow(1 - i / len, 0.55); crashNoiseBuf = buf; }
            const n1 = actx.createBufferSource(); n1.buffer = crashNoiseBuf;
            const f1 = actx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.setValueAtTime(1850, now); f1.frequency.exponentialRampToValueAtTime(320, now + 0.32); f1.Q.setValueAtTime(1.4, now);
            const g1 = actx.createGain(); g1.gain.setValueAtTime(safeGain(0.46 * sv), now); g1.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
            n1.connect(f1); f1.connect(g1); g1.connect(sfxBus); bindAutoDisconnect(n1, f1, g1); n1.start(now); n1.stop(now + 0.35);

            const n2 = actx.createBufferSource(); n2.buffer = crashNoiseBuf;
            const f2 = actx.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.setValueAtTime(3200, now);
            const g2 = actx.createGain(); g2.gain.setValueAtTime(safeGain(0.26 * sv), now); g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.11);
            n2.connect(f2); f2.connect(g2); g2.connect(sfxBus); bindAutoDisconnect(n2, f2, g2); n2.start(now); n2.stop(now + 0.12);

            const p = actx.createOscillator(), pg = actx.createGain();
            p.type = 'sine'; p.frequency.setValueAtTime(165, now); p.frequency.exponentialRampToValueAtTime(28, now + 0.26);
            pg.gain.setValueAtTime(safeGain(0.50 * sv), now); pg.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);
            p.connect(pg); pg.connect(sfxBus); bindAutoDisconnect(p, pg); p.start(now); p.stop(now + 0.29);
        }
    } catch (e) {}
}

function silenceAllAudio() {
    mitadruAudio.pause(); customAudio.pause();
    if (audioCtx && audioCtx.state === 'running') audioCtx.suspend().catch(() => {});
    updateEqVisuals(false);
}
function resumeAudioForeground() {
    const ui = RS.state.ui, gs = RS.state.gameState;
    if (!isAppAudible() || !ui.isBootSplashDismissed) return;
    if (ui.hasTrustedGesture) ensureAudioEngine();
    syncExternalTracks(); updateEnginePitch(); updateEqVisuals(gs.running && !gs.paused);
}
function updateEqVisuals(playing) {
    const aud = RS.state.globalSettings.audio;
    const on = playing && aud.master > 0.01 && aud.music > 0.01;
    document.querySelectorAll('.eq-bar').forEach(b => b.classList.toggle('eq-paused', !on));
}
function unlockAudioFromUserGesture(e) {
    const ui = RS.state.ui;
    if (e && e.isTrusted) {
        ui.hasTrustedGesture = true;
        if (ui.isBootSplashDismissed && !ui.isPortalExiting) {
            const actx = ensureAudioEngine();
            if (actx && actx.state === 'running') tickMusicScheduler();
        }
    }
}
['click', 'touchend', 'keydown'].forEach(evt => window.addEventListener(evt, unlockAudioFromUserGesture, { capture: true, passive: true }));

function hasCustomSongLoaded() { return Boolean(customSongObjUrl); }
function revokeCustomSongUrl() { if (customSongObjUrl) { URL.revokeObjectURL(customSongObjUrl); customSongObjUrl = null; } }

async function handleCustomSongUpload(files) {
    const acc = RS.state.activeAccount;
    if (!acc || !files || !files[0]) return;
    const f = files[0], inp = document.getElementById('customSongFileInput');
    if (inp) inp.value = '';
    if (f.size > 20 * 1024 * 1024) { setTextCached('customSongStatusText', '✕ Exceeds 20 MB'); showToast('Track exceeds 20 MB limit.', 'err'); playSfx('hit'); return; }
    try {
        const arrayBuf = await f.arrayBuffer();
        const db = await openSongsIDB();
        await new Promise((res, rej) => {
            const tx = db.transaction('songs', 'readwrite');
            tx.objectStore('songs').put({
                uid: acc.uid, pilotName: acc.name,
                fileName: f.name, sizeBytes: f.size, mimeType: f.type || 'audio/mpeg', buffer: arrayBuf, ts: Date.now()
            });
            tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
        });
        await loadCustomSongForActiveAccount();
        if (RS.selectOstMode) RS.selectOstMode('custom');
        showToast(`Loaded: ${f.name}`, 'ok'); playSfx('pickup');
    } catch (e) { setTextCached('customSongStatusText', '✕ Upload failed'); showToast('Track upload failed.', 'err'); }
}

async function loadCustomSongForActiveAccount() {
    const acc = RS.state.activeAccount;
    const stEl = document.getElementById('customSongStatusText'), subEl = document.getElementById('customOstBtnSub'), rmBtn = document.getElementById('removeMyCustomSongBtn');
    revokeCustomSongUrl();
    if (!acc) {
        customAudio.pause(); customAudio.removeAttribute('src');
        if (stEl) stEl.innerText = 'Custom Track (≤ 20 MB)'; if (subEl) subEl.innerText = 'None'; if (rmBtn) rmBtn.classList.add('hidden');
        return;
    }
    try {
        const db = await openSongsIDB();
        const rec = await new Promise(res => { const req = db.transaction('songs', 'readonly').objectStore('songs').get(acc.uid); req.onsuccess = () => res(req.result || null); req.onerror = () => res(null); });
        if (rec && rec.buffer) {
            customSongObjUrl = URL.createObjectURL(new Blob([rec.buffer], { type: rec.mimeType || 'audio/mpeg' }));
            customAudio.src = customSongObjUrl; customAudio.loop = true;
            if (stEl) stEl.innerText = `✓ ${rec.fileName} (${(rec.sizeBytes / 1048576).toFixed(1)} MB)`;
            if (subEl) subEl.innerText = rec.fileName; if (rmBtn) rmBtn.classList.remove('hidden');
        } else {
            customAudio.pause(); customAudio.removeAttribute('src');
            if (stEl) stEl.innerText = 'Custom Track (≤ 20 MB)'; if (subEl) subEl.innerText = 'None'; if (rmBtn) rmBtn.classList.add('hidden');
            if (RS.state.globalSettings.audio.ostMode === 'custom' && RS.selectOstMode) RS.selectOstMode('synth');
        }
        renderDevCustomSongsList();
    } catch (e) {}
}

async function clearAllLocalSongsStore() {
    revokeCustomSongUrl();
    customAudio.pause(); customAudio.removeAttribute('src');
    try {
        const db = await openSongsIDB();
        await new Promise(res => { const tx = db.transaction('songs', 'readwrite'); tx.objectStore('songs').clear(); tx.oncomplete = () => res(); tx.onerror = () => res(); });
    } catch (e) {}
    const stEl = document.getElementById('customSongStatusText'), subEl = document.getElementById('customOstBtnSub'), rmBtn = document.getElementById('removeMyCustomSongBtn');
    if (stEl) stEl.innerText = 'Custom Track (≤ 20 MB)'; if (subEl) subEl.innerText = 'None'; if (rmBtn) rmBtn.classList.add('hidden');
    if (RS.state.globalSettings.audio.ostMode === 'custom' && RS.selectOstMode) RS.selectOstMode('synth');
}

async function removeCurrentPilotCustomSong() { if (RS.state.activeAccount) { await deleteCustomSongByUid(RS.state.activeAccount.uid); showToast('Custom track removed.'); playSfx('uiClick'); } }
async function deleteCustomSongByUid(uid) {
    if (!uid) return;
    try {
        const db = await openSongsIDB();
        await new Promise(res => { const tx = db.transaction('songs', 'readwrite'); tx.objectStore('songs').delete(uid); tx.oncomplete = () => res(); tx.onerror = () => res(); });
    } catch (e) {}
    if (RS.state.activeAccount && RS.state.activeAccount.uid === uid) await loadCustomSongForActiveAccount();
    else renderDevCustomSongsList();
}

async function renderDevCustomSongsList() {
    const el = document.getElementById('devCustomSongsList'), acc = RS.state.activeAccount;
    if (!el || !acc || !acc.isDev) return;
    try {
        const db = await openSongsIDB();
        const list = await new Promise(res => { const req = db.transaction('songs', 'readonly').objectStore('songs').getAll(); req.onsuccess = () => res(req.result || []); req.onerror = () => res([]); });
        if (!list.length) { el.innerHTML = '<div style="color:var(--text-dim);">None</div>'; return; }
        el.innerHTML = list.map(r => {
            const mb = r.sizeBytes ? ` (${(r.sizeBytes / 1048576).toFixed(1)} MB)` : '';
            return `<div class="row-between recessed-well" style="padding:4px 8px;"><span class="truncate mono">${escapeHtml(r.pilotName || 'Pilot')}: <strong>${escapeHtml(r.fileName || 'Track')}</strong>${mb}</span><button type="button" class="btn btn-xs btn-danger" onclick="deleteCustomSongByUid('${escapeHtml(r.uid)}')">✕</button></div>`;
        }).join('');
    } catch (e) {}
}

RS.audio = {
    ensureAudioEngine, disposeAudioEngine, setMasterVolumeGain, resetMusicTimings,
    updateEnginePitch, tickMusicScheduler, startMusicScheduler, stopMusicScheduler,
    syncExternalTracks, playSfx, silenceAllAudio, resumeAudioForeground, updateEqVisuals,
    hasCustomSongLoaded, revokeCustomSongUrl,
    handleCustomSongUpload, loadCustomSongForActiveAccount, clearAllLocalSongsStore,
    removeCurrentPilotCustomSong, deleteCustomSongByUid, renderDevCustomSongsList
};
})();
```

---

### File 6: `rs-cloud.js` (Zero-Trust Firebase RTDB, SSE Sync, Seasons, Inbox, Auth, Leaderboard & Dev Console)
```js
(() => {
'use strict';

const RS = window.RS;
const { C, SEASON_FX_SKINS, BIOME_THEMES, DEFAULT_VEHICLE_CUST, DEV_DEFAULT_CUST, DIFFICULTY_PRESETS } = RS;
const {
    normalizeHexColor, toArraySafe, lsSet, lsRemove, getSeasonFeaturedSkin,
    setTextCached, escapeHtml, formatUidSpaced, formatRelativeTime, formatCountdown,
    showToast, copyTextReliable, askConfirm
} = RS.util;

const cl = RS.state.cloud;
let rtEventSource = null, rtReconnectTimer = null, rtPollTimer = null;
let isAuthBusy = false, lastPrivateSyncSig = '';

function setRealtimeStatusUI(state) {
    const text = state === 'live' ? '🔒 LIVE' : (state === 'syncing' ? '🟡 SYNC' : '🔴 OFFLINE');
    const cls = state === 'live' ? 'badge badge-emerald mono' : (state === 'syncing' ? 'badge badge-amber mono' : 'badge badge-red mono');
    ['rtSyncStatusBadge', 'devRtBadge'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.innerText = text; el.className = cls; }
    });
}

async function fbRequest(path, method = 'GET', bodyObj = null, timeoutMs = 5500) {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const opts = { method, signal: ctrl.signal, cache: 'no-store' };
        if (bodyObj !== null) {
            opts.headers = { 'Content-Type': 'application/json' };
            opts.body = JSON.stringify(bodyObj);
        }
        const res = await fetch(`${C.FB_BASE_URL}${path}.json`, opts);
        if (!res.ok) return { ok: false, status: res.status, data: null };
        const data = await res.json();
        return { ok: true, status: res.status, data };
    } catch (e) {
        return { ok: false, status: 0, data: null };
    } finally {
        clearTimeout(tid);
    }
}

function makePulsePayload(op, pubId, sNum = 1) {
    const pid = (C.CLIENT_ID + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e5).toString(36)).slice(0, 60);
    cl.lastSeenPulsePid = pid;
    cl.seenPulseIds.add(pid);
    if (cl.seenPulseIds.size > 1500) cl.seenPulseIds.clear();
    return { pid, op: String(op).slice(0, 24), pubId: String(pubId || '').slice(0, 32), sNum: Math.max(1, Number(sNum) || 1), ts: Date.now() };
}

async function fbRootPatch(patchMap, timeoutMs = 6500) {
    const keys = Object.keys(patchMap), cleaned = {};
    for (let i = 0; i < keys.length; i++) {
        const k = keys[i].replace(/^\/+|\/+$/g, '');
        let hasParentNull = false;
        for (let j = 0; j < keys.length; j++) {
            if (i === j) continue;
            const other = keys[j].replace(/^\/+|\/+$/g, '');
            if (patchMap[keys[j]] === null && k.startsWith(other + '/')) { hasParentNull = true; break; }
        }
        if (!hasParentNull && k) cleaned[k] = patchMap[keys[i]];
    }
    const res = await fbRequest('', 'PATCH', cleaned, timeoutMs);
    if (res.ok) setRealtimeStatusUI('live');
    else if (res.status === 0) setRealtimeStatusUI('offline');
    return res;
}

async function fbPlayerAtomicPatch(acc, buildPatchFn) {
    if (!acc || !acc.uid) return { ok: false, status: 0 };
    acc.opNonce = Math.max(1, (Number(acc.opNonce) || 0) + 1);
    let patch = buildPatchFn(acc);
    let res = await fbRootPatch(patch);
    if (!res.ok && (res.status === 401 || res.status === 403)) {
        const [nonceRes, revRes] = await Promise.all([
            fbRequest(`/accounts/${acc.uid}/opNonce`, 'GET', null, 3500),
            fbRequest(`/public/revoked/${acc.pubId}`, 'GET', null, 3500)
        ]);
        if (revRes.ok && revRes.data) {
            cl.revokedCache[acc.pubId] = revRes.data;
            handleActiveAccountRevoked();
            return { ok: false, status: 403, revoked: true };
        }
        if (nonceRes.ok && typeof nonceRes.data === 'number') {
            acc.opNonce = Math.max(acc.opNonce, nonceRes.data) + 1;
            patch = buildPatchFn(acc);
            res = await fbRootPatch(patch);
        }
    }
    return res;
}

async function fbDevAtomicPatch(buildPatchFn) {
    const acc = RS.state.activeAccount;
    if (!acc || !acc.isDev) return { ok: false, status: 403 };
    const nRes = await fbRequest(`/da/${C.CANONICAL_DEV_UID}/n`, 'GET', null, 3500);
    if (nRes.ok && typeof nRes.data === 'number') cl.devNonce = Math.max(cl.devNonce, nRes.data);
    cl.devNonce = Math.max(1, cl.devNonce + 1);
    let patch = buildPatchFn(cl.devNonce);
    patch[`da/${C.CANONICAL_DEV_UID}/n`] = cl.devNonce;
    let res = await fbRootPatch(patch, 7500);
    if (!res.ok && (res.status === 401 || res.status === 403)) {
        const [nRes2, accNonceRes] = await Promise.all([
            fbRequest(`/da/${C.CANONICAL_DEV_UID}/n`, 'GET', null, 3500),
            fbRequest(`/accounts/${C.CANONICAL_DEV_UID}/opNonce`, 'GET', null, 3500)
        ]);
        if (nRes2.ok && typeof nRes2.data === 'number') cl.devNonce = Math.max(cl.devNonce, nRes2.data) + 1;
        else cl.devNonce += 1;
        if (accNonceRes.ok && typeof accNonceRes.data === 'number') acc.opNonce = Math.max(acc.opNonce || 1, accNonceRes.data);
        patch = buildPatchFn(cl.devNonce);
        patch[`da/${C.CANONICAL_DEV_UID}/n`] = cl.devNonce;
        res = await fbRootPatch(patch, 7500);
    }
    return res;
}

function generateUniquePubId() {
    for (let attempt = 0; attempt < 200; attempt++) {
        let hex = '';
        if (window.crypto && window.crypto.getRandomValues) {
            const b = new Uint8Array(7); window.crypto.getRandomValues(b);
            for (let i = 0; i < 7; i++) hex += b[i].toString(16).padStart(2, '0');
        } else {
            for (let i = 0; i < 14; i++) hex += Math.floor(Math.random() * 16).toString(16);
        }
        const id = 'p_' + hex;
        if (id !== C.CANONICAL_DEV_PUB_ID && !cl.rosterCache[id] && !cl.revokedCache[id]) return id;
    }
    return 'p_' + Date.now().toString(16).padStart(14, '0').slice(-14);
}

function generateUnique17DigitUid() {
    let uid = String(1 + Math.floor(Math.random() * 9));
    if (window.crypto && window.crypto.getRandomValues) {
        const b = new Uint8Array(16); window.crypto.getRandomValues(b);
        for (let i = 0; i < 16; i++) uid += String(b[i] % 10);
    } else {
        for (let i = 0; i < 16; i++) uid += String(Math.floor(Math.random() * 10));
    }
    return uid === C.CANONICAL_DEV_UID ? generateUnique17DigitUid() : uid;
}

function normalizeAccount(acc, uidKey) {
    if (!acc || typeof acc !== 'object') return null;
    const uid = /^\d{17}$/.test(String(acc.uid || uidKey)) ? String(acc.uid || uidKey) : null;
    if (!uid) return null;
    const isDev = uid === C.CANONICAL_DEV_UID;
    const pubId = isDev ? C.CANONICAL_DEV_PUB_ID : (/^p_[0-9a-f]{14}$/.test(String(acc.pubId || '')) ? String(acc.pubId) : generateUniquePubId());
    const st = (acc.stats && typeof acc.stats === 'object') ? acc.stats : {};
    const cust = (acc.custom && typeof acc.custom === 'object') ? acc.custom : {};
    const seen = (acc.seen && typeof acc.seen === 'object') ? acc.seen : {};
    return {
        uid, pubId,
        name: isDev ? C.DEFAULT_DEV_NAME : (String(acc.name || 'Pilot').trim().slice(0, 28) || 'Pilot'),
        tag: isDev ? C.DEFAULT_DEV_TAG : (String(acc.tag || '0000').trim().slice(0, 10) || '0000'),
        isDev,
        createdAt: isDev ? (Number(acc.createdAt) || C.CANONICAL_SEASON_ORIGIN) : (Number(acc.createdAt) || Date.now()),
        joinedSeason: isDev ? 1 : Math.max(1, Number(acc.joinedSeason) || 1),
        joinedPhase: isDev ? 'ACTIVE' : (acc.joinedPhase === 'GAP' ? 'GAP' : 'ACTIVE'),
        opNonce: Math.max(1, Number(acc.opNonce) || 1),
        resetAckVer: Math.max(0, Number(acc.resetAckVer) || 0),
        globalResetAckVer: Math.max(0, Number(acc.globalResetAckVer) || 0),
        seasonResetAckVer: Math.max(0, Number(acc.seasonResetAckVer) || 0),
        stats: {
            allTimeBest: Math.max(0, Number(st.allTimeBest) || 0),
            bestEpoch: Math.max(1, Number(st.bestEpoch) || 1),
            totalFlashes: Math.max(0, Number(st.totalFlashes) || 0),
            totalRuns: Math.max(0, Number(st.totalRuns) || 0),
            completedEpoch250: isDev ? true : Boolean(st.completedEpoch250),
            seasonScores: (st.seasonScores && typeof st.seasonScores === 'object') ? { ...st.seasonScores } : {}
        },
        custom: {
            bodyPrimary: normalizeHexColor(cust.bodyPrimary, DEFAULT_VEHICLE_CUST.bodyPrimary),
            bodySecondary: normalizeHexColor(cust.bodySecondary, DEFAULT_VEHICLE_CUST.bodySecondary),
            canopyColor: normalizeHexColor(cust.canopyColor, DEFAULT_VEHICLE_CUST.canopyColor),
            empColor: normalizeHexColor(cust.empColor, DEFAULT_VEHICLE_CUST.empColor),
            boostColor: normalizeHexColor(cust.boostColor, DEFAULT_VEHICLE_CUST.boostColor),
            nitroSkin: SEASON_FX_SKINS.some(s => s.id === cust.nitroSkin) ? cust.nitroSkin : 'standard'
        },
        seasonalSkins: toArraySafe(acc.seasonalSkins),
        seen: { live: String(seen.live || ''), res: String(seen.res || ''), gap: String(seen.gap || ''), hof: String(seen.hof || ''), exp: String(seen.exp || '') }
    };
}

function makeFreshAccount({ uid, pubId, name, tag, isDev = false, joinedSeason = 1, joinedPhase = 'ACTIVE' }) {
    const devFlag = uid === C.CANONICAL_DEV_UID || Boolean(isDev);
    return {
        uid,
        pubId: devFlag ? C.CANONICAL_DEV_PUB_ID : pubId,
        name: devFlag ? C.DEFAULT_DEV_NAME : name.trim().slice(0, 28),
        tag: devFlag ? C.DEFAULT_DEV_TAG : tag.trim().slice(0, 10),
        isDev: devFlag,
        createdAt: devFlag ? C.CANONICAL_SEASON_ORIGIN : Date.now(),
        joinedSeason: devFlag ? 1 : Math.max(1, Number(joinedSeason) || 1),
        joinedPhase: devFlag ? 'ACTIVE' : (joinedPhase === 'GAP' ? 'GAP' : 'ACTIVE'),
        opNonce: 1, resetAckVer: 0, globalResetAckVer: cl.globalResetVer,
        seasonResetAckVer: Number(cl.seasonStateCache.seasonResetVer) || 1,
        stats: { allTimeBest: 0, bestEpoch: 1, totalFlashes: 0, totalRuns: 0, completedEpoch250: devFlag, seasonScores: {} },
        custom: devFlag ? { ...DEV_DEFAULT_CUST } : { ...DEFAULT_VEHICLE_CUST },
        seasonalSkins: [],
        seen: { live: '', res: '', gap: '', hof: '', exp: '' }
    };
}

function computeSeasonStatus() {
    const ss = cl.seasonStateCache;
    const origin = Number(ss.originTs) || C.CANONICAL_SEASON_ORIGIN;
    const offset = Number(ss.devOffsetMs) || 0;
    const nowMs = Date.now() + offset;
    const minAnchorElapsed = ((Math.max(1, Number(ss.anchorSeason) || 1) - 1) * C.SEASON_CYCLE_MS) + (ss.anchorPhase === 'GAP' ? C.SEASON_ACTIVE_MS : 0);
    const elapsed = Math.max(minAnchorElapsed, Math.max(0, nowMs - origin));
    const seasonNum = Math.floor(elapsed / C.SEASON_CYCLE_MS) + 1;
    const within = elapsed % C.SEASON_CYCLE_MS;
    const isGap = within >= C.SEASON_ACTIVE_MS;
    const remainingMs = isGap ? (C.SEASON_CYCLE_MS - within) : (C.SEASON_ACTIVE_MS - within);

    const phaseStartElapsed = (seasonNum - 1) * C.SEASON_CYCLE_MS + (isGap ? C.SEASON_ACTIVE_MS : 0);
    const naturalPhaseStartTs = origin + phaseStartElapsed - offset;
    const onAnchor = (seasonNum === Number(ss.anchorSeason) && (isGap ? 'GAP' : 'ACTIVE') === ss.anchorPhase);
    const phaseStartTs = onAnchor ? (Number(ss.phaseChangedAt) || naturalPhaseStartTs) : naturalPhaseStartTs;

    const endedSeason = isGap ? seasonNum : Math.max(0, seasonNum - 1);
    const endedSeasonEndElapsed = endedSeason > 0 ? ((endedSeason - 1) * C.SEASON_CYCLE_MS + C.SEASON_ACTIVE_MS) : 0;
    const endedSeasonEndTs = endedSeason > 0 ? (isGap && onAnchor ? phaseStartTs : (origin + endedSeasonEndElapsed - offset)) : 0;

    return {
        seasonNum, phase: isGap ? 'GAP' : 'ACTIVE', remainingMs,
        featuredSkin: getSeasonFeaturedSkin(seasonNum), nextSeasonNum: seasonNum + 1,
        endedSeason, phaseStartTs, endedSeasonEndTs
    };
}
cl.seasonStatusCache = computeSeasonStatus();

function packAccount(acc) {
    const curS = Math.max(1, Number(cl.seasonStatusCache.seasonNum) || 1);
    const prunedSeasonScores = {};
    if (acc.stats && acc.stats.seasonScores && typeof acc.stats.seasonScores === 'object') {
        Object.entries(acc.stats.seasonScores).forEach(([k, v]) => {
            const n = Number(k);
            if (n >= Math.max(1, curS - 1) && Number(v) > 0) prunedSeasonScores[n] = Math.round(Number(v));
        });
    }
    const out = {
        uid: acc.uid,
        pubId: acc.isDev ? C.CANONICAL_DEV_PUB_ID : acc.pubId,
        name: acc.isDev ? C.DEFAULT_DEV_NAME : acc.name,
        tag: acc.isDev ? C.DEFAULT_DEV_TAG : acc.tag,
        isDev: acc.uid === C.CANONICAL_DEV_UID,
        createdAt: Number(acc.createdAt) || Date.now(),
        joinedSeason: Math.max(1, Number(acc.joinedSeason) || 1),
        joinedPhase: acc.joinedPhase === 'GAP' ? 'GAP' : 'ACTIVE',
        opNonce: Math.max(1, Number(acc.opNonce) || 1),
        resetAckVer: Math.max(0, Number(acc.resetAckVer) || 0),
        globalResetAckVer: Math.max(0, Number(acc.globalResetAckVer) || 0),
        seasonResetAckVer: Math.max(0, Number(acc.seasonResetAckVer) || 0),
        stats: {
            allTimeBest: Math.max(0, Number(acc.stats.allTimeBest) || 0),
            bestEpoch: Math.max(1, Number(acc.stats.bestEpoch) || 1),
            totalFlashes: Math.max(0, Number(acc.stats.totalFlashes) || 0),
            totalRuns: Math.max(0, Number(acc.stats.totalRuns) || 0),
            completedEpoch250: Boolean(acc.stats.completedEpoch250),
            seasonScores: prunedSeasonScores
        },
        custom: {
            bodyPrimary: normalizeHexColor(acc.custom.bodyPrimary, DEFAULT_VEHICLE_CUST.bodyPrimary),
            bodySecondary: normalizeHexColor(acc.custom.bodySecondary, DEFAULT_VEHICLE_CUST.bodySecondary),
            canopyColor: normalizeHexColor(acc.custom.canopyColor, DEFAULT_VEHICLE_CUST.canopyColor),
            empColor: normalizeHexColor(acc.custom.empColor, DEFAULT_VEHICLE_CUST.empColor),
            boostColor: normalizeHexColor(acc.custom.boostColor, DEFAULT_VEHICLE_CUST.boostColor),
            nitroSkin: SEASON_FX_SKINS.some(s => s.id === acc.custom.nitroSkin) ? acc.custom.nitroSkin : 'standard'
        },
        seen: {
            live: String((acc.seen && acc.seen.live) || ''), res: String((acc.seen && acc.seen.res) || ''),
            gap: String((acc.seen && acc.seen.gap) || ''), hof: String((acc.seen && acc.seen.hof) || ''),
            exp: String((acc.seen && acc.seen.exp) || '')
        }
    };
    const skins = toArraySafe(acc.seasonalSkins).slice(-8);
    if (skins.length) out.seasonalSkins = skins;
    return out;
}

function buildRosterEntry(acc, seasonNumOverride = null) {
    const sNum = Math.max(1, Number(seasonNumOverride || cl.seasonStatusCache.seasonNum) || 1);
    const sBest = Math.max(0, Number((acc.stats && acc.stats.seasonScores && acc.stats.seasonScores[sNum]) || 0));
    return {
        pubId: acc.isDev ? C.CANONICAL_DEV_PUB_ID : acc.pubId,
        name: acc.isDev ? C.DEFAULT_DEV_NAME : acc.name,
        isDev: acc.uid === C.CANONICAL_DEV_UID,
        accent: normalizeHexColor(acc.custom && acc.custom.bodySecondary, '#38bdf8'),
        createdAt: Number(acc.createdAt) || Date.now(),
        allTimeBest: Math.max(0, Number(acc.stats && acc.stats.allTimeBest) || 0),
        bestEpoch: Math.max(1, Number(acc.stats && acc.stats.bestEpoch) || 1),
        totalRuns: Math.max(0, Number(acc.stats && acc.stats.totalRuns) || 0),
        seasonNum: sNum, seasonBest: sBest
    };
}

function buildLeaderboardEntry(acc, scoreVal, epochVal, ts = Date.now()) {
    return {
        pubId: acc.isDev ? C.CANONICAL_DEV_PUB_ID : acc.pubId,
        name: acc.isDev ? C.DEFAULT_DEV_NAME : acc.name,
        isDev: acc.uid === C.CANONICAL_DEV_UID,
        score: Math.max(0, Math.min(1000000000, Math.round(Number(scoreVal) || 0))),
        epoch: Math.max(1, Math.min(999999, Math.round(Number(epochVal) || 1))),
        accent: normalizeHexColor(acc.custom && acc.custom.bodySecondary, '#38bdf8'),
        skinId: SEASON_FX_SKINS.some(s => s.id === (acc.custom && acc.custom.nitroSkin)) ? acc.custom.nitroSkin : 'standard',
        isPrism: Boolean(acc.custom && acc.custom.nitroSkin === 'void_chroma'),
        ts: Number(ts) || Date.now()
    };
}

function getSeasonLbFor(sNum) {
    const arr = Array.isArray(cl.lbSeasonCache[sNum]) ? cl.lbSeasonCache[sNum] : [];
    return arr.filter(e => e && e.pubId && Number(e.score) > 0 && cl.rosterCache[e.pubId] && !cl.revokedCache[e.pubId]).sort((a, b) => b.score - a.score);
}
function getAllTimeTop1Entry() {
    cl.lbAllCache = cl.lbAllCache.filter(e => e && e.pubId && Number(e.score) > 0 && cl.rosterCache[e.pubId] && !cl.revokedCache[e.pubId]);
    cl.lbAllCache.sort((a, b) => b.score - a.score);
    return cl.lbAllCache[0] || null;
}
function getAllTimeTop1PubId() { const top = getAllTimeTop1Entry(); return top ? top.pubId : null; }

function hasNitroSkinUnlocked(acc, skinId) {
    if (skinId === 'standard') return true;
    if (!acc) return false;
    if (acc.isDev) return true;
    if (skinId === 'void_chroma') { const top1 = getAllTimeTop1PubId(); return Boolean(top1 && top1 === acc.pubId); }
    const st = cl.seasonStatusCache;
    return (acc.seasonalSkins || []).some(sk =>
        sk.skinId === skinId && sk.claimed && !sk.expired &&
        ((st.phase === 'ACTIVE' && sk.validForSeason === st.seasonNum) || (st.phase === 'GAP' && sk.validForSeason === st.seasonNum + 1))
    );
}

function getSkinStatusLabel(acc, skinId) {
    if (skinId === 'standard') return 'Permanent';
    if (acc && acc.isDev) return 'Dev Unlimited';
    if (skinId === 'void_chroma') return hasNitroSkinUnlocked(acc, 'void_chroma') ? '👑 All-Time #1 Active' : 'All-Time #1 Exclusive';
    if (!acc) return 'Top 5 Season Reward';
    const st = cl.seasonStatusCache;
    const sk = (acc.seasonalSkins || []).find(x => x.skinId === skinId && x.claimed && !x.expired && ((st.phase === 'ACTIVE' && x.validForSeason === st.seasonNum) || (st.phase === 'GAP' && x.validForSeason === st.seasonNum + 1)));
    return sk ? `Active • Expires End of S${sk.validForSeason}` : 'Top 5 Season Reward';
}

function reconcileActiveAccountWithPublicState() {
    cl.seasonStatusCache = computeSeasonStatus();
    const acc = RS.state.activeAccount;
    if (!acc) return false;

    const st = cl.seasonStatusCache;
    let dirtyPrivate = false;

    if (!acc.isDev && cl.revokedCache[acc.pubId]) {
        handleActiveAccountRevoked();
        return false;
    }

    if (cl.globalResetVer > (acc.globalResetAckVer || 0)) {
        acc.stats.allTimeBest = 0; acc.stats.bestEpoch = 1; acc.stats.totalFlashes = 0; acc.stats.seasonScores = {};
        if (!acc.isDev && acc.custom.nitroSkin === 'void_chroma') acc.custom.nitroSkin = 'standard';
        if (acc.seen) acc.seen.hof = '';
        acc.globalResetAckVer = cl.globalResetVer;
        dirtyPrivate = true;
    }

    const myReset = cl.resetsCache[acc.pubId];
    if (myReset && Number(myReset.ver) > (acc.resetAckVer || 0)) {
        acc.stats.allTimeBest = 0; acc.stats.bestEpoch = 1; acc.stats.totalFlashes = 0; acc.stats.seasonScores = {};
        if (!acc.isDev && acc.custom.nitroSkin === 'void_chroma') acc.custom.nitroSkin = 'standard';
        if (acc.seen) acc.seen.hof = '';
        acc.resetAckVer = Number(myReset.ver);
        dirtyPrivate = true;
    }

    const sResetVer = Number(cl.seasonStateCache.seasonResetVer) || 1;
    if (sResetVer > (acc.seasonResetAckVer || 0)) {
        acc.joinedSeason = 1; acc.joinedPhase = 'ACTIVE'; acc.stats.seasonScores = {}; acc.seasonalSkins = [];
        if (!acc.isDev && acc.custom.nitroSkin !== 'standard' && acc.custom.nitroSkin !== 'void_chroma') acc.custom.nitroSkin = 'standard';
        if (acc.seen) { acc.seen.live = ''; acc.seen.res = ''; acc.seen.gap = ''; acc.seen.exp = ''; }
        acc.seasonResetAckVer = sResetVer;
        dirtyPrivate = true;
    }

    const targetFinalized = st.endedSeason, allTop1PubId = getAllTimeTop1PubId();
    if (!Array.isArray(acc.seasonalSkins)) acc.seasonalSkins = [];
    const prevSkinsJson = JSON.stringify(acc.seasonalSkins), prevSkinEquip = acc.custom.nitroSkin;

    acc.seasonalSkins = acc.seasonalSkins.filter(sk => sk && (Number(sk.wonSeason) || 0) <= targetFinalized);
    for (let s = Math.max(1, targetFinalized - 1); s <= targetFinalized; s++) {
        const feat = getSeasonFeaturedSkin(s), nextSeason = s + 1, top5 = getSeasonLbFor(s).slice(0, 5);
        if (!acc.isDev) {
            acc.seasonalSkins.forEach(sk => {
                if (sk && !sk.expired && sk.validForSeason <= s) sk.expired = true;
                else if (sk && sk.expired && sk.validForSeason > targetFinalized) sk.expired = false;
            });
        }
        const rIdx = top5.findIndex(e => e.pubId === acc.pubId);
        if (rIdx >= 0 && !acc.seasonalSkins.some(sk => sk.skinId === feat.id && sk.validForSeason === nextSeason)) {
            acc.seasonalSkins.push({ skinId: feat.id, wonSeason: s, validForSeason: nextSeason, claimed: false, expired: nextSeason <= targetFinalized, rank: rIdx + 1 });
        }
    }
    if (!acc.isDev && acc.custom.nitroSkin === 'void_chroma' && acc.pubId !== allTop1PubId) acc.custom.nitroSkin = 'standard';
    if (!acc.isDev && acc.custom.nitroSkin !== 'standard' && !hasNitroSkinUnlocked(acc, acc.custom.nitroSkin)) acc.custom.nitroSkin = 'standard';

    if (JSON.stringify(acc.seasonalSkins) !== prevSkinsJson || acc.custom.nitroSkin !== prevSkinEquip) dirtyPrivate = true;
    if (dirtyPrivate) {
        const sig = `${acc.uid}_${acc.globalResetAckVer}_${acc.resetAckVer}_${acc.seasonResetAckVer}_${acc.custom.nitroSkin}_${acc.seasonalSkins.length}`;
        if (sig !== lastPrivateSyncSig) {
            lastPrivateSyncSig = sig;
            fbPlayerAtomicPatch(acc, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
        }
    }
    return dirtyPrivate;
}

async function handleActiveAccountRevoked(customMsg = 'This account was removed.') {
    const doomed = RS.state.activeAccount;
    if (!doomed) return;
    RS.state.activeAccount = null;
    RS.state.ui.devGodModeActive = false; RS.state.ui.lbDevManageMode = false; RS.state.ui.showNewUidBanner = false;
    lsRemove(C.LS_ACTIVE_UID);
    if (cl.lastLoggedOutUid === doomed.uid) { cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID); }
    resetAllRevealStates();
    document.getElementById('pauseSettingsModal').style.display = 'none';
    document.getElementById('inboxModal').style.display = 'none';
    document.getElementById('leaderboardModal').style.display = 'none';
    if (RS.returnToMainMenu) RS.returnToMainMenu();
    showAuthFeedback(customMsg, false);
    showToast(customMsg, 'err');
    fbRootPatch({ [`accounts/${doomed.uid}`]: null, [`po/${doomed.pubId}`]: null });
}

function hydratePublicSnapshot(pubSnap) {
    const pub = (pubSnap && typeof pubSnap === 'object') ? pubSnap : {};
    if (pub.pulse && pub.pulse.pid) { cl.lastSeenPulsePid = pub.pulse.pid; cl.seenPulseIds.add(pub.pulse.pid); }
    cl.revokedCache = (pub.revoked && typeof pub.revoked === 'object') ? { ...pub.revoked } : {};
    cl.resetsCache = (pub.resets && typeof pub.resets === 'object') ? { ...pub.resets } : {};

    const meta = (pub.meta && typeof pub.meta === 'object') ? pub.meta : {};
    cl.globalResetVer = Math.max(0, Number(meta.globalResetVer) || 1);
    if (meta.seasonState && typeof meta.seasonState === 'object') {
        const rs = meta.seasonState;
        cl.seasonStateCache = {
            originTs: Number(rs.originTs) || C.CANONICAL_SEASON_ORIGIN,
            devOffsetMs: Number(rs.devOffsetMs) || 0,
            anchorSeason: Math.max(1, Number(rs.anchorSeason) || 1),
            anchorPhase: rs.anchorPhase === 'GAP' ? 'GAP' : 'ACTIVE',
            phaseChangedAt: Number(rs.phaseChangedAt) || Number(rs.originTs) || C.CANONICAL_SEASON_ORIGIN,
            seasonVer: Math.max(1, Number(rs.seasonVer) || 1),
            seasonResetVer: Math.max(1, Number(rs.seasonResetVer) || 1)
        };
    }
    if (meta.hof && typeof meta.hof === 'object') {
        cl.hofMeta = {
            champPubId: String(meta.hof.champPubId || ''), champName: String(meta.hof.champName || ''),
            champScore: Number(meta.hof.champScore) || 0, champEpoch: Math.max(1, Number(meta.hof.champEpoch) || 1),
            prevChampPubId: String(meta.hof.prevChampPubId || ''), crownedAt: Number(meta.hof.crownedAt) || 0,
            resetVer: Math.max(1, Number(meta.hof.resetVer) || 1)
        };
    }

    const nextRoster = {};
    if (pub.roster && typeof pub.roster === 'object') {
        Object.values(pub.roster).forEach(val => {
            if (val && typeof val === 'object' && val.pubId && !cl.revokedCache[val.pubId]) nextRoster[val.pubId] = val;
        });
    }
    cl.rosterCache = nextRoster;

    const lbs = (pub.leaderboards && typeof pub.leaderboards === 'object') ? pub.leaderboards : {};
    const allList = [];
    if (lbs.alltime && typeof lbs.alltime === 'object') {
        Object.values(lbs.alltime).forEach(e => {
            if (e && e.pubId && Number(e.score) > 0 && cl.rosterCache[e.pubId] && !cl.revokedCache[e.pubId]) allList.push(e);
        });
    }
    allList.sort((a, b) => b.score - a.score);
    cl.lbAllCache = allList.slice(0, 100);

    const seaMap = {};
    if (lbs.season && typeof lbs.season === 'object') {
        Object.entries(lbs.season).forEach(([sKey, sObj]) => {
            const sNum = Number(sKey);
            if (sNum > 0 && sObj && typeof sObj === 'object') {
                const arr = Object.values(sObj).filter(e => e && e.pubId && Number(e.score) > 0 && cl.rosterCache[e.pubId] && !cl.revokedCache[e.pubId]);
                arr.sort((a, b) => b.score - a.score);
                if (arr.length) seaMap[sNum] = arr.slice(0, 100);
            }
        });
    }
    cl.lbSeasonCache = seaMap;
    reconcileActiveAccountWithPublicState();
}

async function pullPublicState(refreshPrivateToo = false) {
    if (cl.isSyncingFirebase || RS.state.ui.isPortalExiting) return false;
    cl.isSyncingFirebase = true;
    try {
        const acc = RS.state.activeAccount;
        const reqs = [fbRequest('/public', 'GET', null, 6000)];
        if (refreshPrivateToo && acc) {
            reqs.push(fbRequest(`/accounts/${acc.uid}`, 'GET', null, 4500));
            if (acc.isDev) reqs.push(fbRequest(`/da/${C.CANONICAL_DEV_UID}/n`, 'GET', null, 4500));
        }
        const results = await Promise.all(reqs);
        const pubRes = results[0];
        if (!pubRes.ok) { setRealtimeStatusUI('offline'); return false; }

        if (refreshPrivateToo && acc && results[1] && results[1].ok) {
            if (results[1].data) {
                const norm = normalizeAccount(results[1].data, acc.uid);
                if (norm) RS.state.activeAccount = norm;
            } else if (!acc.isDev) {
                RS.state.activeAccount = null; lsRemove(C.LS_ACTIVE_UID);
                cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID);
                resetAllRevealStates();
                document.getElementById('pauseSettingsModal').style.display = 'none';
                if (RS.returnToMainMenu) RS.returnToMainMenu();
                showAuthFeedback('Database was reset — please create a new pilot.', false);
            }
        }
        if (refreshPrivateToo && acc && acc.isDev && results[2] && results[2].ok && typeof results[2].data === 'number') {
            cl.devNonce = Math.max(cl.devNonce, results[2].data);
        }

        hydratePublicSnapshot(pubRes.data || {});
        setRealtimeStatusUI('live');
        refreshAllLiveViews(true);
        return true;
    } finally {
        cl.isSyncingFirebase = false;
    }
}

async function handleFirebasePulse(pulse) {
    if (!pulse || !pulse.pid || pulse.pid === cl.lastSeenPulsePid || cl.seenPulseIds.has(pulse.pid)) return;
    cl.lastSeenPulsePid = pulse.pid;
    cl.seenPulseIds.add(pulse.pid);

    const op = pulse.op, pId = pulse.pubId, acc = RS.state.activeAccount;
    if (op === 'acc' && pId) {
        const curS = cl.seasonStatusCache.seasonNum;
        const onAll = cl.lbAllCache.some(e => e.pubId === pId);
        const onSea = (cl.lbSeasonCache[curS] || []).some(e => e.pubId === pId);
        const reqs = [fbRequest(`/public/roster/${pId}`, 'GET', null, 3500)];
        if (onAll) reqs.push(fbRequest(`/public/leaderboards/alltime/${pId}`, 'GET', null, 3500));
        if (onSea) reqs.push(fbRequest(`/public/leaderboards/season/${curS}/${pId}`, 'GET', null, 3500));
        const resArr = await Promise.all(reqs);
        if (resArr[0].ok && resArr[0].data) cl.rosterCache[pId] = resArr[0].data;
        let idxR = 1;
        if (onAll) { const r = resArr[idxR++]; if (r.ok && r.data) { const i = cl.lbAllCache.findIndex(e => e.pubId === pId); if (i >= 0) cl.lbAllCache[i] = r.data; } }
        if (onSea) { const r = resArr[idxR++]; if (r.ok && r.data) { const arr = cl.lbSeasonCache[curS] || []; const i = arr.findIndex(e => e.pubId === pId); if (i >= 0) arr[i] = r.data; } }
        if (acc && acc.pubId === pId) {
            const accRes = await fbRequest(`/accounts/${acc.uid}`, 'GET', null, 3500);
            if (accRes.ok && accRes.data) { const norm = normalizeAccount(accRes.data, acc.uid); if (norm) RS.state.activeAccount = norm; }
        }
        reconcileActiveAccountWithPublicState();
        refreshAllLiveViews(true);
    } else if (op === 'del_acc' && pId) {
        const existed = cl.rosterCache[pId];
        delete cl.rosterCache[pId];
        cl.lbAllCache = cl.lbAllCache.filter(e => e.pubId !== pId);
        Object.keys(cl.lbSeasonCache).forEach(k => { cl.lbSeasonCache[k] = (cl.lbSeasonCache[k] || []).filter(e => e.pubId !== pId); });
        const [revRes, hofRes] = await Promise.all([
            fbRequest(`/public/revoked/${pId}`, 'GET', null, 3500),
            fbRequest('/public/meta/hof', 'GET', null, 3500)
        ]);
        if (revRes.ok && revRes.data) cl.revokedCache[pId] = revRes.data;
        if (hofRes.ok && hofRes.data) cl.hofMeta = { ...cl.hofMeta, ...hofRes.data };
        if (acc && acc.pubId === pId && !acc.isDev) { handleActiveAccountRevoked(); return; }
        else if (existed && acc && acc.isDev) showToast(`⚡ Removed "${existed.name}"`);
        reconcileActiveAccountWithPublicState();
        refreshAllLiveViews(true);
    } else if (op === 'score' && pId) {
        const [rosRes, allRes, seaRes, hofRes] = await Promise.all([
            fbRequest(`/public/roster/${pId}`, 'GET', null, 3500),
            fbRequest(`/public/leaderboards/alltime/${pId}`, 'GET', null, 3500),
            pulse.sNum ? fbRequest(`/public/leaderboards/season/${pulse.sNum}/${pId}`, 'GET', null, 3500) : Promise.resolve({ ok: false }),
            fbRequest('/public/meta/hof', 'GET', null, 3500)
        ]);
        if (rosRes.ok && rosRes.data) cl.rosterCache[pId] = rosRes.data;
        if (allRes.ok && allRes.data && Number(allRes.data.score) > 0) {
            const idx = cl.lbAllCache.findIndex(e => e.pubId === pId);
            if (idx >= 0) cl.lbAllCache[idx] = allRes.data; else cl.lbAllCache.push(allRes.data);
            cl.lbAllCache.sort((a, b) => b.score - a.score);
        }
        if (pulse.sNum && seaRes.ok && seaRes.data && Number(seaRes.data.score) > 0) {
            const arr = cl.lbSeasonCache[pulse.sNum] || [];
            const idx = arr.findIndex(e => e.pubId === pId);
            if (idx >= 0) arr[idx] = seaRes.data; else arr.push(seaRes.data);
            arr.sort((a, b) => b.score - a.score);
            cl.lbSeasonCache[pulse.sNum] = arr.slice(0, 100);
        }
        if (hofRes.ok && hofRes.data) cl.hofMeta = { ...cl.hofMeta, ...hofRes.data };
        reconcileActiveAccountWithPublicState();
        refreshAllLiveViews(true);
    } else {
        await pullPublicState(true);
        if (op === 'season') showToast(`🏆 Season ${cl.seasonStatusCache.seasonNum} (${cl.seasonStatusCache.phase})`, 'ok');
        else if (op === 'season_reset') showToast('↺ Seasons reset to Season 1', 'ok');
        else if (op === 'factory_purge') showToast('☢️ Database purged to Season 1', 'info');
    }
}

function disconnectRealtimeStream() {
    if (rtPollTimer) { clearInterval(rtPollTimer); rtPollTimer = null; }
    if (rtReconnectTimer) { clearTimeout(rtReconnectTimer); rtReconnectTimer = null; }
    if (rtEventSource) { try { rtEventSource.close(); } catch (e) {} rtEventSource = null; }
}

function connectRealtimeStream() {
    if (RS.state.ui.isPortalExiting) return;
    if (!rtPollTimer) {
        rtPollTimer = setInterval(async () => {
            if (RS.state.ui.isPortalExiting || document.hidden) return;
            const res = await fbRequest('/public/pulse', 'GET', null, 3000);
            if (res.ok && res.data && res.data.pid && res.data.pid !== cl.lastSeenPulsePid) await handleFirebasePulse(res.data);
        }, 4500);
    }
    if (typeof EventSource === 'undefined') return;
    if (rtEventSource) { try { rtEventSource.close(); } catch (e) {} rtEventSource = null; }
    try {
        rtEventSource = new EventSource(`${C.FB_BASE_URL}/public/pulse.json`);
        rtEventSource.onopen = () => setRealtimeStatusUI('live');
        rtEventSource.addEventListener('put', ev => {
            try {
                const payload = JSON.parse(ev.data);
                if (payload && payload.data && payload.data.pid) handleFirebasePulse(payload.data);
            } catch (e) {}
        });
        rtEventSource.onerror = () => {
            try { rtEventSource.close(); } catch (e) {}
            rtEventSource = null;
            if (rtReconnectTimer) clearTimeout(rtReconnectTimer);
            rtReconnectTimer = setTimeout(connectRealtimeStream, 5000);
        };
    } catch (e) {}
}

function forceManualCloudSync() {
    pullPublicState(true).then(ok => showToast(ok ? 'Synced live with Firebase.' : 'Firebase unreachable.', ok ? 'ok' : 'err'));
    RS.audio.playSfx('uiClick');
}

function refreshAllLiveViews(checkIncomingMailToast = false) {
    reconcileActiveAccountWithPublicState();
    refreshSeasonUI();
    updateTopLeaderBanner();
    refreshMenuAccountUI();
    refreshInboxBadgeUI(checkIncomingMailToast);
    if (RS.buildBiomeSelectorGrid) RS.buildBiomeSelectorGrid();
    if (document.getElementById('leaderboardModal').style.display === 'flex') renderLeaderboardList();
    if (document.getElementById('inboxModal').style.display === 'flex') renderStaticInboxSlots();
    if (document.getElementById('pauseSettingsModal').style.display === 'flex') {
        if (RS.state.ui.currentSettingsTab === 'dev') { renderDevAccountsList(); RS.audio.renderDevCustomSongsList(); }
        if (RS.state.ui.currentSettingsTab === 'garage' && RS.buildGarageUI) RS.buildGarageUI();
    }
}

// =========================================================================
// SMART INBOX
// =========================================================================
function evaluateStaticInboxSlots(acc) {
    cl.seasonStatusCache = computeSeasonStatus();
    const st = cl.seasonStatusCache, resetVer = Number(cl.seasonStateCache.seasonResetVer) || 1;
    const phaseVer = Math.floor((st.phaseStartTs || 0) / 1000), endedSeason = st.endedSeason;
    const seen = (acc && acc.seen) ? acc.seen : {}, accCreatedAt = (acc && Number(acc.createdAt)) || 0;
    const joinedS = (acc && Number(acc.joinedSeason)) || 1, joinedP = (acc && acc.joinedPhase) || 'ACTIVE';
    const inboxTab = RS.state.ui.inboxTab;

    let seasonResults = { exists: false, unread: false, visible: false, sig: '', claimable: false, eventTs: 0, label: '' };
    if (acc && endedSeason >= 1) {
        const sLb = getSeasonLbFor(endedSeason), userRankIdx = sLb.findIndex(e => e.pubId === acc.pubId);
        const existedDuringEnded = Boolean(acc.isDev || joinedS < endedSeason || (joinedS === endedSeason && joinedP === 'ACTIVE') || userRankIdx >= 0);
        if (existedDuringEnded) {
            const feat = getSeasonFeaturedSkin(endedSeason), nextSeason = endedSeason + 1, top5 = sLb.slice(0, 5), top1 = top5[0] || null;
            const rewardExpired = (st.phase === 'ACTIVE' && nextSeason < st.seasonNum) || (st.phase === 'GAP' && nextSeason <= st.seasonNum);
            const isEligible = Boolean(acc.isDev || top5.some(e => e.pubId === acc.pubId));
            const isClaimed = Boolean((acc.seasonalSkins || []).some(sk => sk && sk.skinId === feat.id && sk.validForSeason === nextSeason && sk.claimed));
            const claimable = Boolean(!rewardExpired && isEligible && !isClaimed);
            const sig = `res_S${endedSeason}_r${resetVer}_${top1 ? top1.pubId : 'none'}`;
            const isRead = claimable ? false : (seen.res === sig);
            const userPts = (acc.stats && acc.stats.seasonScores && acc.stats.seasonScores[endedSeason]) || (userRankIdx >= 0 ? sLb[userRankIdx].score : 0);
            const unread = claimable || !isRead;
            seasonResults = {
                exists: true, sig, endedSeason, nextSeason, feat, top1, top5, rewardExpired, isEligible, isClaimed, claimable, unread,
                visible: inboxTab === 'all' ? true : unread, eventTs: st.endedSeasonEndTs || Date.now(),
                userRankText: userRankIdx >= 0 ? `#${userRankIdx + 1} (${Number(userPts).toLocaleString()} pts)` : 'Unranked',
                label: `Season ${endedSeason} Results`
            };
        }
    }

    let seasonGap = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    if (acc && st.phase === 'GAP') {
        const sig = `gap_S${st.seasonNum}_r${resetVer}_p${phaseVer}`, unread = seen.gap !== sig;
        seasonGap = {
            exists: true, sig, endedSeason: st.seasonNum, nextSeasonNum: st.nextSeasonNum,
            nextFeat: getSeasonFeaturedSkin(st.nextSeasonNum), remainingMs: st.remainingMs,
            unread, visible: inboxTab === 'all' ? true : unread, eventTs: st.phaseStartTs || Date.now(),
            label: `Off-Season Gap (S${st.nextSeasonNum} Inbound)`
        };
    }

    let seasonLive = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    if (acc && st.phase === 'ACTIVE') {
        const sig = `live_S${st.seasonNum}_r${resetVer}_p${phaseVer}`, unread = seen.live !== sig;
        seasonLive = {
            exists: true, sig, seasonNum: st.seasonNum, nextSeasonNum: st.nextSeasonNum,
            feat: st.featuredSkin, remainingMs: st.remainingMs,
            unread, visible: inboxTab === 'all' ? true : unread, eventTs: st.phaseStartTs || Date.now(),
            label: `Season ${st.seasonNum} Live`
        };
    }

    let hofCrown = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    const allTop1 = getAllTimeTop1Entry();
    if (acc && allTop1) {
        const isSelf = acc.pubId === allTop1.pubId;
        const wasReplaced = Boolean(!isSelf && cl.hofMeta.prevChampPubId && cl.hofMeta.prevChampPubId === acc.pubId && cl.hofMeta.champPubId === allTop1.pubId);
        const crownedTs = (cl.hofMeta.champPubId === allTop1.pubId && cl.hofMeta.crownedAt) ? cl.hofMeta.crownedAt : (allTop1.ts || 0);
        const happenedAfterJoin = Boolean(acc.isDev || crownedTs > accCreatedAt);
        const mode = isSelf ? 'self' : (wasReplaced ? 'overtaken' : 'global');
        const sig = `hof_v${cl.hofMeta.resetVer}_${mode}_${allTop1.pubId}_${Math.floor(crownedTs / 1000)}`;
        const unread = (isSelf || wasReplaced || happenedAfterJoin) && (seen.hof !== sig);
        hofCrown = {
            exists: true, sig, champ: allTop1, isSelf, wasReplaced, mode, happenedAfterJoin,
            alreadyEquipped: Boolean(acc.custom && acc.custom.nitroSkin === 'void_chroma'),
            unread, visible: inboxTab === 'all' ? true : unread, eventTs: crownedTs || Date.now(),
            label: isSelf ? 'All-Time #1 Crown Claimed!' : (wasReplaced ? 'Your #1 Crown Was Overtaken!' : `New #1 All-Time: ${allTop1.name}`)
        };
    }

    let skinExpired = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    if (acc && !acc.isDev && endedSeason >= 1 && Array.isArray(acc.seasonalSkins)) {
        const expSkin = acc.seasonalSkins.find(sk => sk && sk.expired && sk.validForSeason === endedSeason);
        if (expSkin) {
            const meta = SEASON_FX_SKINS.find(s => s.id === expSkin.skinId), skinName = meta ? meta.name : expSkin.skinId;
            const sig = `exp_S${endedSeason}_r${resetVer}_${expSkin.skinId}`, unread = seen.exp !== sig;
            skinExpired = {
                exists: true, sig, skinName, wonSeason: expSkin.wonSeason, validForSeason: expSkin.validForSeason,
                nextSeasonNum: st.phase === 'ACTIVE' ? st.seasonNum : st.nextSeasonNum,
                unread, visible: inboxTab === 'all' ? true : unread, eventTs: st.endedSeasonEndTs || Date.now(),
                label: `${skinName} Expired`
            };
        }
    }

    const unreadCount = (seasonResults.unread ? 1 : 0) + (seasonGap.unread ? 1 : 0) + (seasonLive.unread ? 1 : 0) + (hofCrown.unread ? 1 : 0) + (skinExpired.unread ? 1 : 0);
    return { seasonResults, seasonGap, seasonLive, hofCrown, skinExpired, unreadCount };
}

function refreshInboxBadgeUI(notifyLiveIncoming = false) {
    const acc = RS.state.activeAccount;
    if (!acc) {
        const b = document.getElementById('menuInboxBadge');
        if (b) { b.innerText = '0'; b.classList.add('hidden'); }
        setTextCached('inboxUnreadCountBadge', '0 New');
        cl.knownNotifiedUnreadSigs.clear(); cl.hasInitializedInboxAlerts = false;
        return;
    }
    const slots = evaluateStaticInboxSlots(acc);
    const b = document.getElementById('menuInboxBadge');
    if (b) { b.innerText = String(slots.unreadCount); b.classList.toggle('hidden', slots.unreadCount === 0); }
    setTextCached('inboxUnreadCountBadge', `${slots.unreadCount} New`);

    const currentUnread = [slots.seasonResults, slots.seasonGap, slots.seasonLive, slots.hofCrown, slots.skinExpired].filter(s => s.exists && s.unread);
    if (notifyLiveIncoming && cl.hasInitializedInboxAlerts && !RS.state.gameState.running) {
        const freshlyArrived = currentUnread.filter(s => s.sig && !cl.knownNotifiedUnreadSigs.has(s.sig));
        if (freshlyArrived.length) { showToast(`📬 ${freshlyArrived[0].label}`, 'ok'); RS.audio.playSfx('pickup'); }
    }
    cl.knownNotifiedUnreadSigs = new Set(currentUnread.map(s => s.sig).filter(Boolean));
    cl.hasInitializedInboxAlerts = true;
}

function switchInboxTab(tab) {
    RS.state.ui.inboxTab = tab === 'all' ? 'all' : 'new';
    document.getElementById('inboxTabNew').classList.toggle('active', RS.state.ui.inboxTab === 'new');
    document.getElementById('inboxTabAll').classList.toggle('active', RS.state.ui.inboxTab === 'all');
    renderStaticInboxSlots(); RS.audio.playSfx('uiClick');
}

function renderStaticInboxSlots() {
    const acc = RS.state.activeAccount;
    if (!acc) return;
    const slots = evaluateStaticInboxSlots(acc), tab = RS.state.ui.inboxTab;
    refreshInboxBadgeUI(false);

    document.getElementById('inboxTabNew').classList.toggle('active', tab === 'new');
    document.getElementById('inboxTabAll').classList.toggle('active', tab === 'all');
    document.getElementById('inboxTabNew').innerText = slots.unreadCount > 0 ? `📥 New (${slots.unreadCount})` : '📥 New';

    const markAllBtn = document.getElementById('inboxMarkAllBtn');
    if (markAllBtn) markAllBtn.disabled = !(slots.seasonGap.unread || slots.seasonLive.unread || slots.hofCrown.unread || slots.skinExpired.unread || (slots.seasonResults.unread && !slots.seasonResults.claimable));

    [
        { id: 'mailSlot_seasonResults', s: slots.seasonResults, pin: slots.seasonResults.claimable ? 1 : 0 },
        { id: 'mailSlot_seasonGap',     s: slots.seasonGap,     pin: 0 },
        { id: 'mailSlot_seasonLive',    s: slots.seasonLive,    pin: 0 },
        { id: 'mailSlot_hofCrown',      s: slots.hofCrown,      pin: slots.hofCrown.wasReplaced ? 1 : 0 },
        { id: 'mailSlot_skinExpired',   s: slots.skinExpired,   pin: 0 }
    ].sort((a, b) => (b.pin - a.pin) || ((b.s.eventTs || 0) - (a.s.eventTs || 0)))
     .forEach((item, idx) => { const el = document.getElementById(item.id); if (el) el.style.order = String(idx + 1); });

    const resEl = document.getElementById('mailSlot_seasonResults');
    if (resEl) {
        const r = slots.seasonResults;
        resEl.classList.toggle('hidden', !r.visible);
        if (r.exists) {
            resEl.classList.toggle('unread', r.unread); resEl.classList.toggle('is-seen', !r.unread);
            document.getElementById('slotResTime').innerText = formatRelativeTime(r.eventTs);
            document.getElementById('slotResTitle').innerText = r.top1 ? `Season ${r.endedSeason} — 👑 ${r.top1.name}` : `Season ${r.endedSeason} Results`;
            document.getElementById('slotResChamp').innerText = r.top1 ? `👑 ${r.top1.name} (${Number(r.top1.score).toLocaleString()} pts)` : 'Unclaimed';
            document.getElementById('slotResTop5').innerText = r.top5.length ? r.top5.map((e, i) => `#${i + 1} ${e.name} (${Number(e.score).toLocaleString()})`).join(' • ') : 'No ranked runs';
            document.getElementById('slotResYourRank').innerText = r.userRankText;
            document.getElementById('slotResNext').innerText = cl.seasonStatusCache.phase === 'GAP' ? `Season ${r.nextSeason} in ${formatCountdown(cl.seasonStatusCache.remainingMs)}` : `Season ${cl.seasonStatusCache.seasonNum} LIVE`;
            const stBadge = document.getElementById('slotResStateBadge');
            if (r.claimable) { stBadge.className = 'badge badge-amber mono'; stBadge.innerText = '🎁 CLAIM'; }
            else if (r.unread) { stBadge.className = 'badge badge-sky mono'; stBadge.innerText = 'NEW'; }
            else { stBadge.className = 'badge mono'; stBadge.innerText = r.isClaimed ? '✓ CLAIMED' : '✓ READ'; }
            const rwBar = document.getElementById('slotResRewardBar'), rwLbl = document.getElementById('slotResRewardLabel'), rwAct = document.getElementById('slotResRewardAction');
            rwLbl.innerText = `🎁 ${r.feat.name} (S${r.nextSeason})`;
            if (r.rewardExpired) { rwBar.style.borderColor = '#1c2230'; rwLbl.style.color = 'var(--text-dim)'; rwAct.innerHTML = '<span class="badge mono">EXPIRED</span>'; }
            else if (r.isEligible) {
                if (r.isClaimed) { rwBar.style.borderColor = 'rgba(16,185,129,0.38)'; rwLbl.style.color = '#34d399'; rwAct.innerHTML = '<span class="badge badge-emerald mono">✓ CLAIMED</span>'; }
                else { rwBar.style.borderColor = 'rgba(245,158,11,0.52)'; rwLbl.style.color = '#fcd34d'; rwAct.innerHTML = `<button type="button" class="btn btn-xs btn-amber" onclick="event.stopPropagation();claimSeasonResultReward()">✨ Claim</button>`; }
            } else { rwBar.style.borderColor = '#1c2230'; rwLbl.style.color = 'var(--text-dim)'; rwAct.innerHTML = '<span class="badge mono">🔒 TOP 5</span>'; }
        }
    }

    const gapEl = document.getElementById('mailSlot_seasonGap');
    if (gapEl) {
        const g = slots.seasonGap;
        gapEl.classList.toggle('hidden', !g.visible);
        if (g.exists) {
            gapEl.classList.toggle('unread', g.unread); gapEl.classList.toggle('is-seen', !g.unread);
            document.getElementById('slotGapTime').innerText = formatRelativeTime(g.eventTs);
            document.getElementById('slotGapTitle').innerText = `Off-Season — Season ${g.nextSeasonNum} Inbound`;
            document.getElementById('slotGapTimer').innerText = `${formatCountdown(g.remainingMs)} remaining`;
            document.getElementById('slotGapNextReward').innerText = `${g.nextFeat.name} (S${g.nextSeasonNum} Top 5)`;
            const b = document.getElementById('slotGapStateBadge');
            b.className = g.unread ? 'badge badge-sky mono' : 'badge mono'; b.innerText = g.unread ? 'NEW' : '✓ READ';
        }
    }

    const liveEl = document.getElementById('mailSlot_seasonLive');
    if (liveEl) {
        const l = slots.seasonLive;
        liveEl.classList.toggle('hidden', !l.visible);
        if (l.exists) {
            liveEl.classList.toggle('unread', l.unread); liveEl.classList.toggle('is-seen', !l.unread);
            document.getElementById('slotLiveTime').innerText = formatRelativeTime(l.eventTs);
            document.getElementById('slotLiveTitle').innerText = `Season ${l.seasonNum} — LIVE`;
            document.getElementById('slotLiveStatus').innerText = `${formatCountdown(l.remainingMs)} left`;
            document.getElementById('slotLiveReward').innerText = `${l.feat.name} (for S${l.nextSeasonNum})`;
            document.getElementById('slotLiveNext').innerText = `24h Off-Season Gap`;
            const b = document.getElementById('slotLiveStateBadge');
            b.className = l.unread ? 'badge badge-sky mono' : 'badge mono'; b.innerText = l.unread ? 'NEW' : '✓ READ';
        }
    }

    const hofEl = document.getElementById('mailSlot_hofCrown');
    if (hofEl) {
        const h = slots.hofCrown;
        hofEl.classList.toggle('hidden', !h.visible);
        if (h.exists) {
            hofEl.classList.toggle('unread', h.unread); hofEl.classList.toggle('is-seen', !h.unread);
            hofEl.classList.toggle('alert-overtaken', h.wasReplaced);
            document.getElementById('slotHofTime').innerText = formatRelativeTime(h.eventTs);
            const kindBadge = document.getElementById('slotHofKindBadge'), actionBar = document.getElementById('slotHofActionBar'), equipBtn = document.getElementById('slotHofEquipBtn');
            if (h.isSelf) {
                kindBadge.className = 'badge badge-cyan mono'; kindBadge.innerText = '👑 #1 ALL-TIME';
                document.getElementById('slotHofTitle').innerText = 'All-Time #1 Crown Claimed!';
                document.getElementById('slotHofChamp').innerText = `👑 ${h.champ.name} — ${Number(h.champ.score).toLocaleString()} pts (Ep ${h.champ.epoch || 1})`;
                document.getElementById('slotHofReward').innerText = 'Void Prismatic FX unlocked while you hold #1.';
                actionBar.classList.remove('hidden');
                equipBtn.innerText = h.alreadyEquipped ? '✓ Equipped' : '✨ Equip'; equipBtn.disabled = h.alreadyEquipped;
            } else if (h.wasReplaced) {
                kindBadge.className = 'badge badge-red mono'; kindBadge.innerText = '⚠️ OVERTAKEN';
                document.getElementById('slotHofTitle').innerText = 'Your #1 Crown Was Replaced!';
                document.getElementById('slotHofChamp').innerText = `👑 ${h.champ.name} — ${Number(h.champ.score).toLocaleString()} pts`;
                document.getElementById('slotHofReward').innerText = `Beat ${Number(h.champ.score).toLocaleString()} pts to reclaim Void Prismatic FX.`;
                actionBar.classList.add('hidden');
            } else {
                kindBadge.className = 'badge badge-violet mono'; kindBadge.innerText = '👑 HALL OF FAME';
                document.getElementById('slotHofTitle').innerText = `All-Time #1 — ${h.champ.name}`;
                document.getElementById('slotHofChamp').innerText = `👑 ${h.champ.name} — ${Number(h.champ.score).toLocaleString()} pts (Ep ${h.champ.epoch || 1})`;
                document.getElementById('slotHofReward').innerText = 'Beat #1 All-Time to unlock Void Prismatic FX.';
                actionBar.classList.add('hidden');
            }
            const b = document.getElementById('slotHofStateBadge');
            if (h.unread) { b.className = 'badge badge-sky mono'; b.innerText = 'NEW'; }
            else { b.className = 'badge mono'; b.innerText = (!h.happenedAfterJoin && !h.isSelf && !h.wasReplaced) ? 'RECORD' : '✓ READ'; }
        }
    }

    const expEl = document.getElementById('mailSlot_skinExpired');
    if (expEl) {
        const e = slots.skinExpired;
        expEl.classList.toggle('hidden', !e.visible);
        if (e.exists) {
            expEl.classList.toggle('unread', e.unread); expEl.classList.toggle('is-seen', !e.unread);
            document.getElementById('slotExpTime').innerText = formatRelativeTime(e.eventTs);
            document.getElementById('slotExpTitle').innerText = `${e.skinName} Expired`;
            document.getElementById('slotExpDesc').innerText = `${e.skinName} (S${e.wonSeason} Top 5) ended with Season ${e.validForSeason}.`;
            document.getElementById('slotExpTip').innerText = `Reach Top 5 in Season ${e.nextSeasonNum} for the next Chroma FX.`;
            const b = document.getElementById('slotExpStateBadge');
            b.className = e.unread ? 'badge badge-sky mono' : 'badge mono'; b.innerText = e.unread ? 'NEW' : '✓ READ';
        }
    }

    const anyVisible = slots.seasonResults.visible || slots.seasonGap.visible || slots.seasonLive.visible || slots.hofCrown.visible || slots.skinExpired.visible;
    const emptyEl = document.getElementById('inboxEmptyState');
    if (emptyEl) { emptyEl.classList.toggle('hidden', anyVisible); emptyEl.innerText = tab === 'new' ? '✨ All caught up.' : '✨ No messages yet.'; }
}

function acknowledgeStaticSlot(slotKey) {
    const acc = RS.state.activeAccount; if (!acc) return;
    const slots = evaluateStaticInboxSlots(acc);
    if (!acc.seen) acc.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
    if (slotKey === 'seasonResults') {
        if (!slots.seasonResults.exists) return;
        if (slots.seasonResults.claimable) { showToast('Tap ✨ Claim to unlock your Top 5 reward!', 'info'); return; }
        if (acc.seen.res === slots.seasonResults.sig) return;
        acc.seen.res = slots.seasonResults.sig;
    } else if (slotKey === 'seasonGap') {
        if (!slots.seasonGap.exists || acc.seen.gap === slots.seasonGap.sig) return;
        acc.seen.gap = slots.seasonGap.sig;
    } else if (slotKey === 'seasonLive') {
        if (!slots.seasonLive.exists || acc.seen.live === slots.seasonLive.sig) return;
        acc.seen.live = slots.seasonLive.sig;
    } else if (slotKey === 'hofCrown') {
        if (!slots.hofCrown.exists || !slots.hofCrown.unread || acc.seen.hof === slots.hofCrown.sig) return;
        acc.seen.hof = slots.hofCrown.sig;
    } else if (slotKey === 'skinExpired') {
        if (!slots.skinExpired.exists || acc.seen.exp === slots.skinExpired.sig) return;
        acc.seen.exp = slots.skinExpired.sig;
    } else return;
    renderStaticInboxSlots();
    fbPlayerAtomicPatch(acc, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
    RS.audio.playSfx('uiClick');
}

function markAllInboxRead() {
    const acc = RS.state.activeAccount; if (!acc) return;
    const slots = evaluateStaticInboxSlots(acc);
    if (!acc.seen) acc.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
    let changed = false;
    if (slots.seasonGap.exists && acc.seen.gap !== slots.seasonGap.sig) { acc.seen.gap = slots.seasonGap.sig; changed = true; }
    if (slots.seasonLive.exists && acc.seen.live !== slots.seasonLive.sig) { acc.seen.live = slots.seasonLive.sig; changed = true; }
    if (slots.hofCrown.exists && slots.hofCrown.unread && acc.seen.hof !== slots.hofCrown.sig) { acc.seen.hof = slots.hofCrown.sig; changed = true; }
    if (slots.skinExpired.exists && acc.seen.exp !== slots.skinExpired.sig) { acc.seen.exp = slots.skinExpired.sig; changed = true; }
    if (slots.seasonResults.exists && !slots.seasonResults.claimable && acc.seen.res !== slots.seasonResults.sig) { acc.seen.res = slots.seasonResults.sig; changed = true; }
    if (!changed) { if (slots.seasonResults.claimable) showToast('Claim your Top 5 reward first!', 'info'); return; }
    renderStaticInboxSlots();
    fbPlayerAtomicPatch(acc, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
    RS.audio.playSfx('uiClick');
}

async function claimSeasonResultReward() {
    const acc = RS.state.activeAccount; if (!acc) return;
    const r = evaluateStaticInboxSlots(acc).seasonResults;
    if (!r.exists || !r.claimable) return;
    if (!Array.isArray(acc.seasonalSkins)) acc.seasonalSkins = [];
    const sk = acc.seasonalSkins.find(s => s.skinId === r.feat.id && s.validForSeason === r.nextSeason);
    if (sk) sk.claimed = true;
    else {
        const rankIdx = r.top5.findIndex(e => e.pubId === acc.pubId);
        acc.seasonalSkins.push({ skinId: r.feat.id, wonSeason: r.endedSeason, validForSeason: r.nextSeason, claimed: true, expired: false, rank: rankIdx >= 0 ? rankIdx + 1 : 1 });
    }
    acc.custom.nitroSkin = r.feat.id;
    if (!acc.seen) acc.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
    acc.seen.res = r.sig;
    RS.audio.playSfx('pickup'); renderStaticInboxSlots();
    if (RS.buildGarageUI) RS.buildGarageUI();
    refreshMenuAccountUI(); showToast(`Claimed & equipped ${r.feat.name}!`, 'ok');
    await saveAccountCustomizationAtomic(acc);
}

async function equipVoidFromInbox() {
    const acc = RS.state.activeAccount;
    if (!acc || !hasNitroSkinUnlocked(acc, 'void_chroma')) return;
    const slots = evaluateStaticInboxSlots(acc);
    acc.custom.nitroSkin = 'void_chroma';
    if (!acc.seen) acc.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
    if (slots.hofCrown.exists) acc.seen.hof = slots.hofCrown.sig;
    RS.audio.playSfx('pickup'); renderStaticInboxSlots();
    if (RS.buildGarageUI) RS.buildGarageUI();
    refreshMenuAccountUI(); showToast('Equipped Void Prismatic FX!', 'ok');
    await saveAccountCustomizationAtomic(acc);
}

function openInboxModal() {
    if (!RS.state.activeAccount) { showToast('Sign in or create an account first.', 'err'); return; }
    reconcileActiveAccountWithPublicState();
    RS.state.ui.inboxTab = 'new'; renderStaticInboxSlots();
    document.getElementById('inboxModal').style.display = 'flex';
    if (RS.syncCursorVisibility) RS.syncCursorVisibility();
}
function closeInboxModal() {
    RS.state.ui.inboxTab = 'new'; document.getElementById('inboxModal').style.display = 'none';
    refreshInboxBadgeUI(false); if (RS.syncCursorVisibility) RS.syncCursorVisibility();
}

// =========================================================================
// ATOMIC SCORE & CUSTOMIZATION PERSISTENCE
// =========================================================================
async function saveAccountCustomizationAtomic(acc) {
    if (!acc) return false;
    const curS = cl.seasonStatusCache.seasonNum;
    const rosterEntry = buildRosterEntry(acc, curS);
    cl.rosterCache[acc.pubId] = rosterEntry;

    const ai = cl.lbAllCache.findIndex(e => e.pubId === acc.pubId);
    const updatedAll = ai >= 0 ? buildLeaderboardEntry(acc, cl.lbAllCache[ai].score, cl.lbAllCache[ai].epoch, cl.lbAllCache[ai].ts) : null;
    if (updatedAll) cl.lbAllCache[ai] = updatedAll;

    const seaArr = cl.lbSeasonCache[curS] || [];
    const si = seaArr.findIndex(e => e.pubId === acc.pubId);
    const updatedSea = si >= 0 ? buildLeaderboardEntry(acc, seaArr[si].score, seaArr[si].epoch, seaArr[si].ts) : null;
    if (updatedSea) seaArr[si] = updatedSea;

    const res = await fbPlayerAtomicPatch(acc, a => {
        const patch = { [`accounts/${a.uid}`]: packAccount(a), [`public/roster/${a.pubId}`]: rosterEntry, 'public/pulse': makePulsePayload('acc', a.pubId, curS) };
        if (updatedAll) patch[`public/leaderboards/alltime/${a.pubId}`] = updatedAll;
        if (updatedSea) patch[`public/leaderboards/season/${curS}/${a.pubId}`] = updatedSea;
        return patch;
    });
    return res.ok;
}

async function recordScoreToFirebase(acc, scoreVal, epochVal) {
    if (!acc || scoreVal <= 0) return;
    cl.seasonStatusCache = computeSeasonStatus();
    const st = cl.seasonStatusCache, nowTs = Date.now(), curS = st.seasonNum;
    const allBest = Math.max(acc.stats.allTimeBest || 0, scoreVal), bestEp = Math.max(acc.stats.bestEpoch || 1, epochVal);
    const allEntry = buildLeaderboardEntry(acc, allBest, bestEp, nowTs), rosterEntry = buildRosterEntry(acc, curS);

    cl.rosterCache[acc.pubId] = rosterEntry;
    const ai = cl.lbAllCache.findIndex(e => e.pubId === acc.pubId);
    if (ai >= 0) cl.lbAllCache[ai] = allEntry; else cl.lbAllCache.push(allEntry);
    cl.lbAllCache.sort((a, b) => b.score - a.score);

    let sNum = 0, seasonEntry = null;
    if (st.phase === 'ACTIVE') {
        sNum = curS;
        const sBest = Math.max((acc.stats.seasonScores && acc.stats.seasonScores[sNum]) || 0, scoreVal);
        seasonEntry = buildLeaderboardEntry(acc, sBest, bestEp, nowTs);
        const arr = cl.lbSeasonCache[sNum] || [];
        const si = arr.findIndex(e => e.pubId === acc.pubId);
        if (si >= 0) arr[si] = seasonEntry; else arr.push(seasonEntry);
        arr.sort((a, b) => b.score - a.score);
        cl.lbSeasonCache[sNum] = arr.slice(0, 100);
    }

    const buildHofCandidate = () => {
        const hm = cl.hofMeta;
        const curChampActive = Boolean(hm.champPubId && cl.rosterCache[hm.champPubId] && !cl.revokedCache[hm.champPubId]);
        const curChampScore = curChampActive ? (Number(hm.champScore) || 0) : 0;
        const taking = allBest > curChampScore && hm.champPubId !== acc.pubId;
        const extending = hm.champPubId === acc.pubId && allBest >= curChampScore;
        const claimingEmpty = (!hm.champPubId || !curChampActive) && allBest > 0;
        if (!taking && !extending && !claimingEmpty) return null;
        return {
            champPubId: acc.pubId, champName: acc.name, champScore: allBest, champEpoch: bestEp,
            prevChampPubId: (hm.champPubId && hm.champPubId !== acc.pubId) ? hm.champPubId : (hm.prevChampPubId || ''),
            crownedAt: (hm.champPubId !== acc.pubId || !hm.crownedAt) ? nowTs : hm.crownedAt,
            resetVer: Math.max(1, Number(hm.resetVer) || 1)
        };
    };

    let nextHof = buildHofCandidate();
    if (nextHof) cl.hofMeta = nextHof;
    reconcileActiveAccountWithPublicState(); updateTopLeaderBanner(); refreshInboxBadgeUI(false);

    let res = await fbPlayerAtomicPatch(acc, a => {
        const patch = {
            [`accounts/${a.uid}`]: packAccount(a),
            [`public/roster/${a.pubId}`]: rosterEntry,
            [`public/leaderboards/alltime/${a.pubId}`]: allEntry,
            'public/pulse': makePulsePayload('score', a.pubId, sNum || curS)
        };
        if (sNum && seasonEntry) patch[`public/leaderboards/season/${sNum}/${a.pubId}`] = seasonEntry;
        if (nextHof) patch['public/meta/hof'] = nextHof;
        return patch;
    });

    if (!res.ok && !res.revoked && nextHof) {
        const hofRes = await fbRequest('/public/meta/hof', 'GET', null, 3500);
        if (hofRes.ok && hofRes.data) cl.hofMeta = { ...cl.hofMeta, ...hofRes.data };
        nextHof = buildHofCandidate();
        await fbPlayerAtomicPatch(acc, a => {
            const patch = {
                [`accounts/${a.uid}`]: packAccount(a),
                [`public/roster/${a.pubId}`]: rosterEntry,
                [`public/leaderboards/alltime/${a.pubId}`]: allEntry,
                'public/pulse': makePulsePayload('score', a.pubId, sNum || curS)
            };
            if (sNum && seasonEntry) patch[`public/leaderboards/season/${sNum}/${a.pubId}`] = seasonEntry;
            if (nextHof) patch['public/meta/hof'] = nextHof;
            return patch;
        });
    }
    refreshAllLiveViews(false);
}

// =========================================================================
// AUTH, MENU ACCOUNT UI & LEADERBOARD
// =========================================================================
function copyUidDirect(uid, btnId) {
    if (!uid) { showToast('No UID to copy.', 'err'); return; }
    const btn = btnId ? document.getElementById(btnId) : null, orig = btn ? btn.innerText : '';
    copyTextReliable(uid).then(ok => {
        if (ok) {
            if (btn) { btn.innerText = '✓ Copied'; setTimeout(() => { if (document.getElementById(btnId)) btn.innerText = orig; }, 1400); }
            showToast(`Copied UID: ${uid}`, 'ok'); RS.audio.playSfx('pickup');
        } else { showToast('Copy blocked by browser.', 'err'); RS.audio.playSfx('hit'); }
    });
}
function copyPubIdDirect(pubId) { if (pubId) copyTextReliable(pubId).then(ok => { if (ok) { showToast(`Copied ID: ${pubId}`, 'ok'); RS.audio.playSfx('pickup'); } }); }
function copyCurrentAccountUid(btnId) { copyUidDirect(RS.state.activeAccount ? RS.state.activeAccount.uid : '', btnId); }
function copyPrevAccountUid(btnId) { copyUidDirect(cl.lastLoggedOutUid || '', btnId); }
function dismissNewUidBanner() { RS.state.ui.showNewUidBanner = false; const b = document.getElementById('menuNewUidBanner'); if (b) b.classList.add('hidden'); RS.audio.playSfx('uiClick'); }

function resetAllRevealStates() { Object.keys(RS.state.revealState).forEach(k => { RS.state.revealState[k] = false; }); }
function toggleRevealField(key) { if (!(key in RS.state.revealState)) return; RS.state.revealState[key] = !RS.state.revealState[key]; refreshMenuAccountUI(); RS.audio.playSfx('uiClick'); }
function renderRevealButton(btnId, isRevealed, maskedText, plainText) {
    const el = document.getElementById(btnId); if (!el) return;
    el.classList.toggle('revealed', isRevealed);
    el.innerText = isRevealed ? `${plainText} 🙈` : `${maskedText} 👁`;
}
function showAuthFeedback(msg, ok = true) { const el = document.getElementById('authFeedback'); if (!el) return; el.className = ok ? 'mono badge-emerald auth-feedback' : 'mono badge-red auth-feedback'; el.style.display = 'block'; el.innerText = msg; }
function switchAuthSubTab(mode) {
    document.getElementById('authCreatePane').classList.toggle('hidden', mode !== 'create');
    document.getElementById('authLoginPane').classList.toggle('hidden', mode !== 'login');
    document.getElementById('authTabCreate').className = mode === 'create' ? 'btn btn-xs btn-sky active' : 'btn btn-xs';
    document.getElementById('authTabLogin').className = mode === 'login' ? 'btn btn-xs btn-sky active' : 'btn btn-xs';
}

async function createNewPilotAccount() {
    if (isAuthBusy) return;
    const nameEl = document.getElementById('regNameInput'), tagEl = document.getElementById('regTagInput');
    const name = (nameEl.value || '').trim(), tag = (tagEl.value || '').trim();
    if (!name || name.length < 2) { showAuthFeedback('Enter a name (min 2 chars).', false); RS.audio.playSfx('hit'); return; }
    if (!tag) { showAuthFeedback('Enter an ID / Tag.', false); RS.audio.playSfx('hit'); return; }
    isAuthBusy = true; showAuthFeedback('Creating pilot...', true);
    try {
        await pullPublicState(false);
        cl.seasonStatusCache = computeSeasonStatus();
        let uid = generateUnique17DigitUid();
        const chk = await fbRequest(`/accounts/${uid}`, 'GET', null, 3500);
        if (chk.ok && chk.data) uid = generateUnique17DigitUid();
        const pubId = generateUniquePubId();
        const acc = makeFreshAccount({ uid, pubId, name, tag, isDev: false, joinedSeason: cl.seasonStatusCache.seasonNum, joinedPhase: cl.seasonStatusCache.phase });
        const rosterEntry = buildRosterEntry(acc, cl.seasonStatusCache.seasonNum);
        const res = await fbRootPatch({
            [`accounts/${uid}`]: packAccount(acc), [`po/${pubId}`]: uid,
            [`public/roster/${pubId}`]: rosterEntry, 'public/pulse': makePulsePayload('acc', pubId, cl.seasonStatusCache.seasonNum)
        });
        if (!res.ok) { showAuthFeedback('Could not create pilot. Check connection or DB rules.', false); RS.audio.playSfx('hit'); return; }
        cl.rosterCache[pubId] = rosterEntry;
        nameEl.value = ''; tagEl.value = ''; RS.state.ui.showNewUidBanner = true;
        activateAccountSession(acc); showToast(`Pilot created: ${acc.name}`, 'ok'); RS.audio.playSfx('pickup');
    } finally { isAuthBusy = false; }
}

async function signInWithUid() {
    if (isAuthBusy) return;
    const inp = document.getElementById('loginUidInput'), uid = (inp.value || '').replace(/\D+/g, '');
    if (!/^\d{17}$/.test(uid)) { showAuthFeedback('Enter a valid 17-digit UID.', false); RS.audio.playSfx('hit'); return; }
    isAuthBusy = true; showAuthFeedback('Signing in...', true);
    try {
        const reqs = [fbRequest('/public', 'GET', null, 5500), fbRequest(`/accounts/${uid}`, 'GET', null, 4500)];
        if (uid === C.CANONICAL_DEV_UID) reqs.push(fbRequest(`/da/${C.CANONICAL_DEV_UID}/n`, 'GET', null, 4500));
        const [pubRes, accRes, daRes] = await Promise.all(reqs);
        if (!pubRes.ok || !accRes.ok) { showAuthFeedback('Firebase unreachable.', false); RS.audio.playSfx('hit'); return; }
        hydratePublicSnapshot(pubRes.data || {});
        if (daRes && daRes.ok && typeof daRes.data === 'number') cl.devNonce = Math.max(cl.devNonce, daRes.data);
        const norm = accRes.data ? normalizeAccount(accRes.data, uid) : null;
        if (!norm) { showAuthFeedback('UID not found.', false); RS.audio.playSfx('hit'); return; }
        if (!norm.isDev && cl.revokedCache[norm.pubId]) {
            fbRootPatch({ [`accounts/${norm.uid}`]: null, [`po/${norm.pubId}`]: null });
            if (cl.lastLoggedOutUid === norm.uid) { cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID); }
            showAuthFeedback('This account was deleted.', false); RS.audio.playSfx('hit'); return;
        }
        if (!cl.rosterCache[norm.pubId]) {
            const rEntry = buildRosterEntry(norm, cl.seasonStatusCache.seasonNum);
            cl.rosterCache[norm.pubId] = rEntry;
            fbPlayerAtomicPatch(norm, a => ({ [`accounts/${a.uid}`]: packAccount(a), [`public/roster/${a.pubId}`]: rEntry }));
        }
        inp.value = ''; RS.state.ui.showNewUidBanner = false;
        activateAccountSession(norm); showToast(`Signed in: ${norm.name}`, 'ok'); RS.audio.playSfx('pickup');
    } finally { isAuthBusy = false; }
}

function activateAccountSession(acc) {
    if (!acc) return;
    RS.state.activeAccount = acc; lsSet(C.LS_ACTIVE_UID, acc.uid); resetAllRevealStates();
    cl.knownNotifiedUnreadSigs.clear(); cl.hasInitializedInboxAlerts = false; lastPrivateSyncSig = '';
    if (!acc.isDev) { RS.state.ui.devGodModeActive = false; RS.state.ui.lbDevManageMode = false; }
    reconcileActiveAccountWithPublicState();
    if (RS.isBiomeUnlockedForAccount && !RS.isBiomeUnlockedForAccount(RS.state.biomeIdx)) {
        RS.state.biomeIdx = 0; if (RS.biomes) RS.biomes.invalidateBiomeCache();
    }
    if (RS.state.globalSettings.audio.ostMode === 'mitadru' && !acc.isDev && RS.selectOstMode) RS.selectOstMode('synth');
    document.getElementById('authFeedback').style.display = 'none';
    refreshAllLiveViews(false);
    RS.audio.loadCustomSongForActiveAccount();
    if (RS.syncOstButtonsUI) RS.syncOstButtonsUI();
    if (RS.syncDevUiVisibility) RS.syncDevUiVisibility();
}

function logoutActiveAccount() {
    const acc = RS.state.activeAccount; if (!acc) return;
    cl.lastLoggedOutUid = acc.uid;
    cl.lastLoggedOutPreview = { uid: acc.uid, pubId: acc.pubId, name: acc.name, tag: acc.tag, accent: acc.custom.bodySecondary };
    lsSet(C.LS_LAST_OUT_UID, cl.lastLoggedOutUid);
    RS.state.activeAccount = null; RS.state.ui.devGodModeActive = false; RS.state.ui.lbDevManageMode = false; RS.state.ui.showNewUidBanner = false;
    lsRemove(C.LS_ACTIVE_UID); resetAllRevealStates();
    if (RS.state.globalSettings.audio.ostMode === 'mitadru' && RS.selectOstMode) RS.selectOstMode('synth');
    RS.audio.loadCustomSongForActiveAccount();
    if (RS.syncDevUiVisibility) RS.syncDevUiVisibility();
    switchAuthSubTab('login'); refreshMenuAccountUI(); refreshInboxBadgeUI(false);
    showToast('Logged out.'); RS.audio.playSfx('uiClick');
}
function logoutFromProfile() { document.getElementById('pauseSettingsModal').style.display = 'none'; if (RS.returnToMainMenu) RS.returnToMainMenu(); logoutActiveAccount(); }

async function loadLastLoggedOutPreview() {
    if (!cl.lastLoggedOutUid || !/^\d{17}$/.test(cl.lastLoggedOutUid)) { cl.lastLoggedOutPreview = null; return; }
    const res = await fbRequest(`/accounts/${cl.lastLoggedOutUid}`, 'GET', null, 3500);
    if (res.ok && res.data) {
        const norm = normalizeAccount(res.data, cl.lastLoggedOutUid);
        if (norm && (norm.isDev || !cl.revokedCache[norm.pubId])) {
            cl.lastLoggedOutPreview = { uid: norm.uid, pubId: norm.pubId, name: norm.name, tag: norm.tag, accent: norm.custom.bodySecondary };
            return;
        }
    }
    cl.lastLoggedOutPreview = null; cl.lastLoggedOutUid = ''; lsRemove(C.LS_LAST_OUT_UID);
}

function syncMenuButtonsLockState(isLoggedIn) {
    // Exit button stays always accessible even when logged out
    ['engageLaunchBtn', 'menuMailBtn', 'menuRanksBtn', 'menuGarageBtn', 'menuSettingsBtn'].forEach(id => {
        const b = document.getElementById(id); if (b) b.disabled = !isLoggedIn;
    });
    const ex = document.getElementById('menuExitBtn'); if (ex) ex.disabled = false;
    const hint = document.getElementById('menuLockedHint'); if (hint) hint.classList.toggle('hidden', isLoggedIn);
}

function refreshQuickLoadoutStrip() {
    const diffObj = DIFFICULTY_PRESETS[RS.state.globalSettings.difficulty] || DIFFICULTY_PRESETS.easy;
    setTextCached('menuQuickDiff', diffObj.label);
    const bObj = BIOME_THEMES[RS.state.biomeIdx] || BIOME_THEMES[0];
    setTextCached('menuQuickBiome', bObj.label.replace(/^[^\w]+/, '').trim());
    const acc = RS.state.activeAccount;
    const skinId = (acc && acc.custom && acc.custom.nitroSkin) || 'standard';
    const skObj = SEASON_FX_SKINS.find(s => s.id === skinId) || SEASON_FX_SKINS[0];
    setTextCached('menuQuickSkin', skObj.name);
}

function refreshMenuAccountUI() {
    const acc = RS.state.activeAccount, rev = RS.state.revealState, launchBtn = document.getElementById('engageLaunchBtn'), st = cl.seasonStatusCache;
    const activeCard = document.getElementById('menuAccountActiveCard'), prevCard = document.getElementById('menuPrevAccountCard'), authCard = document.getElementById('menuAuthCard');
    syncMenuButtonsLockState(Boolean(acc)); refreshQuickLoadoutStrip();

    if (!acc) {
        activeCard.classList.add('hidden'); authCard.classList.remove('hidden');
        const prevAcc = cl.lastLoggedOutPreview && !cl.revokedCache[cl.lastLoggedOutPreview.pubId] ? cl.lastLoggedOutPreview : null;
        if (prevAcc) {
            prevCard.classList.remove('hidden');
            document.getElementById('prevPilotColorDot').style.background = prevAcc.accent || '#38bdf8';
            document.getElementById('prevPilotName').innerText = prevAcc.name;
            renderRevealButton('prevPilotTagRevealBtn', rev.prevTag, '#••••', `#${prevAcc.tag}`);
            renderRevealButton('prevPilotUidRevealBtn', rev.prevUid, 'UID: •••• •••• •••• •••••', `UID: ${formatUidSpaced(prevAcc.uid)}`);
            document.getElementById('prevCopyUidBtn').classList.toggle('hidden', !rev.prevUid);
        } else prevCard.classList.add('hidden');
        if (launchBtn) launchBtn.innerText = '🔒 SIGN IN TO PLAY';
        setTextCached('menuStatSeasonBest', '0'); setTextCached('menuStatAllBest', '0'); setTextCached('menuStatBestEpoch', 'Ep 1'); setTextCached('menuStatFlashes', '0');
        return;
    }

    activeCard.classList.remove('hidden'); prevCard.classList.add('hidden'); authCard.classList.add('hidden');
    const uidBan = document.getElementById('menuNewUidBanner'); if (uidBan) uidBan.classList.toggle('hidden', !RS.state.ui.showNewUidBanner);
    if (launchBtn) launchBtn.innerText = '▶ PLAY';
    document.getElementById('menuPilotName').innerText = acc.name;
    document.getElementById('menuPilotColorDot').style.background = acc.custom.bodySecondary;
    renderRevealButton('menuPilotTagRevealBtn', rev.menuTag, '#••••', `#${acc.tag}`);
    renderRevealButton('menuPilotUidRevealBtn', rev.menuUid, 'UID: •••• •••• •••• •••••', `UID: ${formatUidSpaced(acc.uid)}`);
    document.getElementById('menuCopyUidBtn').classList.toggle('hidden', !rev.menuUid);

    const rBadge = document.getElementById('menuPilotRoleBadge');
    rBadge.className = acc.isDev ? 'badge badge-cyan mono' : 'badge hidden'; rBadge.innerText = acc.isDev ? 'DEV' : '';

    const sBest = (acc.stats.seasonScores && acc.stats.seasonScores[st.seasonNum]) || 0;
    setTextCached('menuStatSeasonBest', sBest.toLocaleString());
    setTextCached('menuStatAllBest', (acc.stats.allTimeBest || 0).toLocaleString());
    setTextCached('menuStatBestEpoch', `Ep ${acc.stats.bestEpoch || 1}`);
    setTextCached('menuStatFlashes', (acc.stats.totalFlashes || 0).toLocaleString());
    setTextCached('hudPilotCallsign', acc.name.toUpperCase());
    document.getElementById('hudPilotDot').style.background = acc.custom.bodySecondary;

    const profDot = document.getElementById('profColorDot'); if (profDot) profDot.style.background = acc.custom.bodySecondary;
    setTextCached('profNameDisplay', acc.name);
    renderRevealButton('profTagRevealBtn', rev.profTag, 'ID: #••••', `ID: #${acc.tag}`);
    renderRevealButton('profUidRevealBtn', rev.profUid, '•••• •••• •••• •••••', formatUidSpaced(acc.uid));
    document.getElementById('copyUidBtn').classList.toggle('hidden', !rev.profUid);

    const pr = document.getElementById('profRoleDisplay');
    pr.innerText = acc.isDev ? 'DEV' : 'PILOT'; pr.className = acc.isDev ? 'badge badge-cyan mono' : 'badge mono';
    setTextCached('profPubIdDisplay', acc.pubId);
    setTextCached('profCreatedDisplay', new Date(acc.createdAt || Date.now()).toLocaleDateString());
    setTextCached('profRunsDisplay', String(acc.stats.totalRuns || 0));
    const owned = SEASON_FX_SKINS.filter(sk => sk.id !== 'standard' && hasNitroSkinUnlocked(acc, sk.id));
    setTextCached('profRewardsDisplay', acc.isDev ? 'All Unlocked' : (owned.length ? owned.map(s => s.name).join(', ') : 'None'));
    document.getElementById('profDeleteSection').classList.toggle('hidden', Boolean(acc.isDev));
}

async function deleteActiveAccountSelf() {
    const acc = RS.state.activeAccount; if (!acc || acc.isDev) return;
    if (RS.state.ui.colorSyncDebounceTimer) { clearTimeout(RS.state.ui.colorSyncDebounceTimer); RS.state.ui.colorSyncDebounceTimer = null; }
    const ok = await askConfirm({ title: 'Delete Account?', body: `Permanently delete "${acc.name}" and all scores?`, okLabel: 'Delete' });
    if (!ok) return;

    const curS = Math.max(1, Number(cl.seasonStatusCache.seasonNum) || 1);
    await fbPlayerAtomicPatch(acc, a => ({ [`accounts/${a.uid}`]: packAccount(a), 'public/pulse': makePulsePayload('del_acc', a.pubId, curS) }));
    const delPatch = { [`accounts/${acc.uid}`]: null, [`po/${acc.pubId}`]: null, [`public/roster/${acc.pubId}`]: null, [`public/leaderboards/alltime/${acc.pubId}`]: null };
    new Set([curS, Math.max(1, curS - 1), ...Object.keys(cl.lbSeasonCache).map(Number)]).forEach(sKey => { if (sKey > 0) delPatch[`public/leaderboards/season/${sKey}/${acc.pubId}`] = null; });

    let res = await fbRootPatch(delPatch);
    if (!res.ok) {
        const r1 = await fbRequest(`/accounts/${acc.uid}`, 'DELETE');
        const subPatch = { ...delPatch }; delete subPatch[`accounts/${acc.uid}`];
        await fbRootPatch(subPatch); res = r1;
    }
    if (!res.ok) { showToast('Delete failed — check connection.', 'err'); RS.audio.playSfx('hit'); return; }

    delete cl.rosterCache[acc.pubId];
    cl.lbAllCache = cl.lbAllCache.filter(e => e.pubId !== acc.pubId);
    Object.keys(cl.lbSeasonCache).forEach(k => { cl.lbSeasonCache[k] = (cl.lbSeasonCache[k] || []).filter(e => e.pubId !== acc.pubId); });
    RS.audio.deleteCustomSongByUid(acc.uid);
    if (cl.lastLoggedOutUid === acc.uid) { cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID); }
    RS.state.activeAccount = null; RS.state.ui.showNewUidBanner = false; lsRemove(C.LS_ACTIVE_UID); resetAllRevealStates();
    document.getElementById('pauseSettingsModal').style.display = 'none';
    if (RS.returnToMainMenu) RS.returnToMainMenu();
    showToast(`Deleted "${acc.name}".`, 'ok'); RS.audio.playSfx('pickup');
}

function refreshSeasonUI() {
    cl.seasonStatusCache = computeSeasonStatus();
    const st = cl.seasonStatusCache, cd = formatCountdown(st.remainingMs), lbTab = RS.state.ui.currentLbTab;
    const pill = document.getElementById('menuSeasonPill'), stTxt = document.getElementById('menuSeasonStatusText'), lbSub = document.getElementById('lbSeasonHeaderSub'), devSsn = document.getElementById('devSeasonStateLabel');
    if (st.phase === 'ACTIVE') {
        if (pill) { pill.className = 'badge badge-amber mono'; pill.innerText = `🏆 S${st.seasonNum} • ${cd}`; }
        if (stTxt) stTxt.innerText = `🏆 SEASON ${st.seasonNum} • ${cd} LEFT`;
        if (lbSub) lbSub.innerText = lbTab === 'season' ? `Season ${st.seasonNum} • ${cd} left` : 'All-Time Hall of Fame';
        if (devSsn) { devSsn.className = 'badge badge-amber mono'; devSsn.innerText = `S${st.seasonNum} • ACTIVE (${cd})`; }
    } else {
        if (pill) { pill.className = 'badge badge-sky mono'; pill.innerText = `⏳ GAP • S${st.nextSeasonNum} in ${cd}`; }
        if (stTxt) stTxt.innerText = `⏳ OFF-SEASON (S${st.nextSeasonNum} in ${cd})`;
        if (lbSub) lbSub.innerText = lbTab === 'season' ? `Off-Season • S${st.nextSeasonNum} in ${cd}` : 'All-Time Hall of Fame';
        if (devSsn) { devSsn.className = 'badge badge-sky mono'; devSsn.innerText = `S${st.seasonNum} • GAP (${cd})`; }
    }
    updateTopLeaderBanner();
}

function updateTopLeaderBanner() {
    const top = getAllTimeTop1Entry() || getSeasonLbFor(cl.seasonStatusCache.seasonNum)[0] || null;
    if (top && top.score > 0) {
        setTextCached('menuTopLeaderName', top.name); setTextCached('menuTopLeaderScore', `(${Number(top.score).toLocaleString()})`);
        setTextCached('hudLeaderMini', `${top.name.split(' ')[0]} (${Number(top.score).toLocaleString()})`);
    } else { setTextCached('menuTopLeaderName', 'Unclaimed'); setTextCached('menuTopLeaderScore', ''); setTextCached('hudLeaderMini', 'Unclaimed'); }
}

function openLeaderboardModal() {
    if (!RS.state.activeAccount) { showToast('Sign in or create an account first.', 'err'); return; }
    refreshSeasonUI();
    document.getElementById('lbDevManageBtn').classList.toggle('hidden', !RS.state.activeAccount.isDev);
    renderLeaderboardList();
    document.getElementById('leaderboardModal').style.display = 'flex';
    if (RS.syncCursorVisibility) RS.syncCursorVisibility();
}
function closeLeaderboardModal() { document.getElementById('leaderboardModal').style.display = 'none'; if (RS.syncCursorVisibility) RS.syncCursorVisibility(); }
function switchLeaderboardTab(tab) {
    RS.state.ui.currentLbTab = tab;
    document.getElementById('lbTabSeason').classList.toggle('active', tab === 'season');
    document.getElementById('lbTabAllTime').classList.toggle('active', tab === 'alltime');
    refreshSeasonUI(); renderLeaderboardList();
}
function toggleLbDevManage() {
    if (!RS.state.activeAccount || !RS.state.activeAccount.isDev) return;
    RS.state.ui.lbDevManageMode = !RS.state.ui.lbDevManageMode;
    document.getElementById('lbDevManageBtn').innerText = RS.state.ui.lbDevManageMode ? '✓ Done' : '🛠️ Manage';
    renderLeaderboardList();
}
function renderLeaderboardList() {
    const el = document.getElementById('leaderboardListContainer'); if (!el) return;
    const acc = RS.state.activeAccount, manage = Boolean(acc && acc.isDev && RS.state.ui.lbDevManageMode);
    const list = RS.state.ui.currentLbTab === 'season' ? getSeasonLbFor(cl.seasonStatusCache.seasonNum) : cl.lbAllCache.filter(e => e && cl.rosterCache[e.pubId] && !cl.revokedCache[e.pubId]);
    if (!list.length) { el.innerHTML = '<div class="recessed-well" style="padding:24px;text-align:center;color:var(--text-muted);">🏁 No runs recorded yet.</div>'; return; }
    const medals = ['🥇 #1', '🥈 #2', '🥉 #3'];
    el.innerHTML = list.map((e, i) => {
        const isSelf = acc && acc.pubId === e.pubId;
        const cls = ['lb-card', e.isPrism ? 'lb-card-prism' : (i === 0 ? 'lb-card-top5' : ''), isSelf ? 'lb-card-self' : ''].join(' ');
        const devActions = manage ? `<div class="row-wrap" style="gap:4px;"><button type="button" class="btn btn-xs btn-amber" onclick="devResetSpecificScore('${escapeHtml(e.pubId)}')">Reset</button>${e.pubId === C.CANONICAL_DEV_PUB_ID ? '' : `<button type="button" class="btn btn-xs btn-danger" onclick="deleteAccountByPubId('${escapeHtml(e.pubId)}')">Del</button>`}</div>` : '';
        const pubSub = manage ? ` &bull; ${escapeHtml(e.pubId)}` : '';
        return `<div class="${cls}"><div class="row" style="min-width:0;flex:1 1 180px;"><span class="badge mono" style="color:#fff;min-width:44px;justify-content:center;">${medals[i] || '#' + (i + 1)}</span><div style="min-width:0;flex:1;"><div class="row-wrap" style="gap:5px;"><span style="width:8px;height:8px;border-radius:50%;background:${escapeHtml(e.accent || '#38bdf8')};"></span><strong class="truncate" style="font-size:12px;color:#fff;">${escapeHtml(e.name)}</strong>${e.isDev ? '<span class="badge badge-cyan mono">DEV</span>' : ''}${isSelf ? '<span class="badge badge-emerald mono">YOU</span>' : ''}</div><div class="mono truncate" style="font-size:9px;color:var(--text-dim);">Ep ${e.epoch || 1}${pubSub}</div></div></div><div class="row-wrap" style="flex-shrink:0;"><span class="mono" style="font-size:14px;font-weight:800;color:#34d399;">${Number(e.score).toLocaleString()}</span>${devActions}</div></div>`;
    }).join('');
}

// =========================================================================
// DEV CONSOLE
// =========================================================================
function showDevFeedback(msg) { const el = document.getElementById('devConsoleFeedback'); if (el) { el.innerText = msg; el.classList.remove('hidden'); } }
function toggleDevGodMode() {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev) return;
    RS.state.ui.devGodModeActive = !RS.state.ui.devGodModeActive;
    if (RS.state.ui.devGodModeActive) { const g = RS.state.gameState; g.armor = 100; g.nitroFuel = 100; g.empCharge = 100; if (RS.render) RS.render.updateHudDOM(true); }
    if (RS.syncDevUiVisibility) RS.syncDevUiVisibility();
    RS.audio.playSfx('pickup'); showDevFeedback(RS.state.ui.devGodModeActive ? '⚡ God Mode ON' : 'God Mode OFF');
}
function devRefillAllSystems() {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev) return;
    const g = RS.state.gameState; g.armor = 100; g.nitroFuel = 100; g.empCharge = 100;
    if (RS.render) RS.render.updateHudDOM(true);
    if (RS.spawnFloat) RS.spawnFloat('⚡ MAX ALL SYSTEMS', '#00f5d4', -45);
    RS.audio.playSfx('pickup');
}
function devStartAtCustomEpoch() {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev) return;
    if (RS.startGameSession) RS.startGameSession(Math.max(1, Math.min(99999, parseInt(document.getElementById('devEpochInput').value, 10) || 250)));
}

function computeRebuiltHofFromCache(bumpResetVer = false) {
    const top = getAllTimeTop1Entry(), hm = cl.hofMeta;
    const nextResetVer = Math.max(1, Number(hm.resetVer) || 1) + (bumpResetVer ? 1 : 0);
    if (!top) return { champPubId: '', champName: '', champScore: 0, champEpoch: 1, prevChampPubId: '', crownedAt: 0, resetVer: nextResetVer };
    return {
        champPubId: top.pubId, champName: top.name, champScore: top.score, champEpoch: top.epoch || 1,
        prevChampPubId: (hm.champPubId && hm.champPubId !== top.pubId && cl.rosterCache[hm.champPubId] && !cl.revokedCache[hm.champPubId]) ? hm.champPubId : '',
        crownedAt: (hm.champPubId === top.pubId && hm.crownedAt) ? hm.crownedAt : (top.ts || Date.now()),
        resetVer: nextResetVer
    };
}

function setSeasonClockTo(targetSeasonNum, targetPhase) {
    const sNum = Math.max(1, Math.floor(targetSeasonNum)), phase = targetPhase === 'GAP' ? 'GAP' : 'ACTIVE', now = Date.now();
    const targetElapsed = (sNum - 1) * C.SEASON_CYCLE_MS + (phase === 'GAP' ? C.SEASON_ACTIVE_MS : 0) + 1500;
    const origin = Number(cl.seasonStateCache.originTs) || C.CANONICAL_SEASON_ORIGIN;
    cl.seasonStateCache.devOffsetMs = (origin + targetElapsed) - now;
    cl.seasonStateCache.anchorSeason = sNum; cl.seasonStateCache.anchorPhase = phase;
    cl.seasonStateCache.phaseChangedAt = now;
    cl.seasonStateCache.seasonVer = Math.max(1, Number(cl.seasonStateCache.seasonVer) || 1) + 1;
}

async function devCommitSeasonClockChange(targetSeasonNum, targetPhase, labelMsg) {
    const acc = RS.state.activeAccount;
    setSeasonClockTo(targetSeasonNum, targetPhase);
    const minKeep = Math.max(1, targetSeasonNum - 1);
    const oldSeasonKeys = Object.keys(cl.lbSeasonCache).map(Number).filter(s => s > 0 && s < minKeep);
    const nextSeaLb = getSeasonLbFor(targetSeasonNum);
    const res = await fbDevAtomicPatch(() => {
        const patch = { 'public/meta/seasonState': { ...cl.seasonStateCache }, 'public/pulse': makePulsePayload('season', acc.pubId, targetSeasonNum) };
        oldSeasonKeys.forEach(sk => { patch[`public/leaderboards/season/${sk}`] = null; });
        Object.values(cl.rosterCache).forEach(r => {
            if (!r || !r.pubId || cl.revokedCache[r.pubId]) return;
            const sEntry = nextSeaLb.find(e => e.pubId === r.pubId);
            patch[`public/roster/${r.pubId}`] = { ...r, seasonNum: targetSeasonNum, seasonBest: sEntry ? sEntry.score : 0 };
        });
        return patch;
    });
    if (!res.ok) { showToast('Season update failed.', 'err'); RS.audio.playSfx('hit'); return; }
    oldSeasonKeys.forEach(sk => delete cl.lbSeasonCache[sk]);
    Object.values(cl.rosterCache).forEach(r => { if (r && r.pubId) { const sEntry = nextSeaLb.find(e => e.pubId === r.pubId); r.seasonNum = targetSeasonNum; r.seasonBest = sEntry ? sEntry.score : 0; } });
    reconcileActiveAccountWithPublicState(); refreshAllLiveViews(false);
    showDevFeedback(labelMsg); showToast(`🏆 Season ${cl.seasonStatusCache.seasonNum} (${cl.seasonStatusCache.phase})`, 'ok'); RS.audio.playSfx('pickup');
}

async function devStepSeasonPhase(dir) {
    if (!RS.state.activeAccount || !RS.state.activeAccount.isDev) return;
    await pullPublicState(true); cl.seasonStatusCache = computeSeasonStatus();
    const curS = cl.seasonStatusCache.seasonNum, curP = cl.seasonStatusCache.phase;
    let nextS = curS, nextP = curP;
    if (dir >= 0) { if (curP === 'ACTIVE') nextP = 'GAP'; else { nextS = curS + 1; nextP = 'ACTIVE'; } }
    else { if (curS <= 1 && curP === 'ACTIVE') { showToast('Already at Season 1.', 'info'); return; } if (curP === 'GAP') nextP = 'ACTIVE'; else { nextS = Math.max(1, curS - 1); nextP = 'GAP'; } }
    await devCommitSeasonClockChange(nextS, nextP, `${dir >= 0 ? '⏩' : '⏪'} Season ${nextS} (${nextP}) live.`);
}

async function devShiftSeason(delta) {
    if (!RS.state.activeAccount || !RS.state.activeAccount.isDev) return;
    await pullPublicState(true); cl.seasonStatusCache = computeSeasonStatus();
    const curS = cl.seasonStatusCache.seasonNum, curP = cl.seasonStatusCache.phase, targetS = Math.max(1, curS + delta);
    if (delta < 0 && curS <= 1 && curP === 'ACTIVE') { showToast('Already at Season 1.', 'info'); return; }
    await devCommitSeasonClockChange(targetS, 'ACTIVE', `⏪ Season ${targetS} (ACTIVE) live.`);
}

async function devSyncNaturalSeasonRollover() {
    if (!RS.state.activeAccount || !RS.state.activeAccount.isDev) return;
    const st = computeSeasonStatus();
    if (st.seasonNum === Number(cl.seasonStateCache.anchorSeason) && st.phase === cl.seasonStateCache.anchorPhase) return;
    cl.seasonStateCache.anchorSeason = st.seasonNum; cl.seasonStateCache.anchorPhase = st.phase; cl.seasonStateCache.phaseChangedAt = st.phaseStartTs;
    const minKeep = Math.max(1, st.seasonNum - 1);
    const oldKeys = Object.keys(cl.lbSeasonCache).map(Number).filter(s => s > 0 && s < minKeep);
    const curSeaLb = getSeasonLbFor(st.seasonNum);
    await fbDevAtomicPatch(() => {
        const patch = { 'public/meta/seasonState': { ...cl.seasonStateCache } };
        oldKeys.forEach(sk => { patch[`public/leaderboards/season/${sk}`] = null; });
        Object.values(cl.rosterCache).forEach(r => { if (r && r.pubId && !cl.revokedCache[r.pubId]) { const sEntry = curSeaLb.find(e => e.pubId === r.pubId); patch[`public/roster/${r.pubId}`] = { ...r, seasonNum: st.seasonNum, seasonBest: sEntry ? sEntry.score : 0 }; } });
        return patch;
    });
    oldKeys.forEach(sk => delete cl.lbSeasonCache[sk]);
}

async function devResetSeasons() {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev) return;
    const ok = await askConfirm({ title: 'Reset Seasons to S1?', body: 'Resets season timer to Season 1 (Active) & clears seasonal leaderboards.\nAll-Time scores are preserved.', okLabel: 'Reset S1' });
    if (!ok) return;
    const now = Date.now();
    const nextSeasonState = { originTs: now, devOffsetMs: 0, anchorSeason: 1, anchorPhase: 'ACTIVE', phaseChangedAt: now, seasonVer: Math.max(1, Number(cl.seasonStateCache.seasonVer) || 1) + 1, seasonResetVer: Math.max(1, Number(cl.seasonStateCache.seasonResetVer) || 1) + 1 };
    const res = await fbDevAtomicPatch(() => {
        acc.opNonce = Math.max(1, (Number(acc.opNonce) || 1) + 1); acc.joinedSeason = 1; acc.joinedPhase = 'ACTIVE';
        acc.stats.seasonScores = {}; acc.seasonalSkins = []; acc.seasonResetAckVer = nextSeasonState.seasonResetVer;
        if (acc.seen) { acc.seen.live = ''; acc.seen.res = ''; acc.seen.gap = ''; acc.seen.exp = ''; }
        const patch = { 'public/leaderboards/season': null, 'public/meta/seasonState': nextSeasonState, [`accounts/${acc.uid}`]: packAccount(acc), 'public/pulse': makePulsePayload('season_reset', acc.pubId, 1) };
        Object.values(cl.rosterCache).forEach(r => { if (r && r.pubId && !cl.revokedCache[r.pubId]) patch[`public/roster/${r.pubId}`] = { ...r, seasonNum: 1, seasonBest: 0 }; });
        return patch;
    });
    if (!res.ok) { showToast('Season reset failed.', 'err'); RS.audio.playSfx('hit'); return; }
    cl.seasonStateCache = nextSeasonState; cl.lbSeasonCache = {};
    Object.values(cl.rosterCache).forEach(r => { if (r) { r.seasonNum = 1; r.seasonBest = 0; } });
    refreshAllLiveViews(false); showDevFeedback('↺ Seasons reset to S1 (Active).'); showToast('Seasons reset to S1.', 'ok'); RS.audio.playSfx('pickup');
}

async function devResetAllCustomSongs() {
    if (!RS.state.activeAccount || !RS.state.activeAccount.isDev) return;
    const ok = await askConfirm({ title: 'Clear Local Tracks?', body: 'Delete all custom songs stored on this device?', okLabel: 'Clear' });
    if (!ok) return;
    await RS.audio.clearAllLocalSongsStore(); RS.audio.renderDevCustomSongsList();
    showDevFeedback('✓ Local tracks cleared.'); showToast('Local tracks cleared.', 'ok'); RS.audio.playSfx('pickup');
}

async function devResetSpecificScore(pubId) {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev || !pubId) return;
    const target = cl.rosterCache[pubId];
    const ok = await askConfirm({ title: 'Reset Score?', body: `Reset Season & All-Time scores for "${target ? target.name : pubId}"?`, okLabel: 'Reset' });
    if (!ok) return;
    const now = Date.now(), prevVer = (cl.resetsCache[pubId] && Number(cl.resetsCache[pubId].ver)) || 0, nextResetObj = { ver: prevVer + 1, ts: now };
    cl.lbAllCache = cl.lbAllCache.filter(e => e.pubId !== pubId);
    Object.keys(cl.lbSeasonCache).forEach(k => { cl.lbSeasonCache[k] = (cl.lbSeasonCache[k] || []).filter(e => e.pubId !== pubId); });
    const nextHof = computeRebuiltHofFromCache(false);
    const res = await fbDevAtomicPatch(() => {
        const patch = { [`public/resets/${pubId}`]: nextResetObj, [`public/leaderboards/alltime/${pubId}`]: null, 'public/meta/hof': nextHof, 'public/pulse': makePulsePayload('reset_score', pubId, cl.seasonStatusCache.seasonNum) };
        Object.keys(cl.lbSeasonCache).forEach(sKey => { patch[`public/leaderboards/season/${sKey}/${pubId}`] = null; });
        if (target) patch[`public/roster/${pubId}`] = { ...target, allTimeBest: 0, bestEpoch: 1, seasonBest: 0 };
        if (pubId === acc.pubId) {
            acc.opNonce = Math.max(1, (Number(acc.opNonce) || 1) + 1); acc.stats.allTimeBest = 0; acc.stats.bestEpoch = 1;
            acc.stats.totalFlashes = 0; acc.stats.seasonScores = {}; acc.resetAckVer = nextResetObj.ver; if (acc.seen) acc.seen.hof = '';
            patch[`accounts/${acc.uid}`] = packAccount(acc);
        }
        return patch;
    });
    if (!res.ok) { showToast('Reset failed.', 'err'); RS.audio.playSfx('hit'); return; }
    cl.resetsCache[pubId] = nextResetObj; cl.hofMeta = nextHof;
    if (target) { target.allTimeBest = 0; target.bestEpoch = 1; target.seasonBest = 0; }
    refreshAllLiveViews(false); showDevFeedback(`✓ Score reset for ${target ? target.name : pubId}.`); showToast('Score reset.', 'ok'); RS.audio.playSfx('pickup');
}

async function devResetAllScores() {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev) return;
    const ok = await askConfirm({ title: 'Reset ALL Scores?', body: 'Wipe all Season & All-Time leaderboards and Hall of Fame?', okLabel: 'Reset All' });
    if (!ok) return;
    const nextGlobalVer = Math.max(1, cl.globalResetVer) + 1;
    const nextHof = { champPubId: '', champName: '', champScore: 0, champEpoch: 1, prevChampPubId: '', crownedAt: 0, resetVer: Math.max(1, Number(cl.hofMeta.resetVer) || 1) + 1 };
    const res = await fbDevAtomicPatch(() => {
        acc.opNonce = Math.max(1, (Number(acc.opNonce) || 1) + 1); acc.stats.allTimeBest = 0; acc.stats.bestEpoch = 1;
        acc.stats.totalFlashes = 0; acc.stats.seasonScores = {}; acc.globalResetAckVer = nextGlobalVer; if (acc.seen) acc.seen.hof = '';
        const patch = { 'public/leaderboards': null, 'public/resets': null, 'public/meta/hof': nextHof, 'public/meta/globalResetVer': nextGlobalVer, [`accounts/${acc.uid}`]: packAccount(acc), 'public/pulse': makePulsePayload('reset_all', acc.pubId, cl.seasonStatusCache.seasonNum) };
        Object.values(cl.rosterCache).forEach(r => { if (r && r.pubId && !cl.revokedCache[r.pubId]) patch[`public/roster/${r.pubId}`] = { ...r, allTimeBest: 0, bestEpoch: 1, seasonBest: 0 }; });
        return patch;
    });
    if (!res.ok) { showToast('Reset failed.', 'err'); RS.audio.playSfx('hit'); return; }
    cl.globalResetVer = nextGlobalVer; cl.lbAllCache = []; cl.lbSeasonCache = {}; cl.resetsCache = {}; cl.hofMeta = nextHof;
    Object.values(cl.rosterCache).forEach(r => { if (r) { r.allTimeBest = 0; r.bestEpoch = 1; r.seasonBest = 0; } });
    refreshAllLiveViews(false); showDevFeedback('✓ All scores wiped.'); showToast('All scores wiped.', 'ok'); RS.audio.playSfx('pickup');
}

async function deleteAccountByPubId(pubId) {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev || !pubId || pubId === C.CANONICAL_DEV_PUB_ID) return;
    const target = cl.rosterCache[pubId]; if (!target || target.isDev) return;
    const ok = await askConfirm({ title: 'Delete Pilot?', body: `Remove "${target.name}" (${pubId}) and wipe their scores?`, okLabel: 'Delete' });
    if (!ok) return;
    const now = Date.now();
    delete cl.rosterCache[pubId]; cl.revokedCache[pubId] = { ts: now }; delete cl.resetsCache[pubId];
    cl.lbAllCache = cl.lbAllCache.filter(e => e.pubId !== pubId);
    Object.keys(cl.lbSeasonCache).forEach(k => { cl.lbSeasonCache[k] = (cl.lbSeasonCache[k] || []).filter(e => e.pubId !== pubId); });
    const nextHof = computeRebuiltHofFromCache(false);
    const res = await fbDevAtomicPatch(() => {
        const patch = { [`public/revoked/${pubId}`]: { ts: now }, [`public/resets/${pubId}`]: null, [`public/roster/${pubId}`]: null, [`public/leaderboards/alltime/${pubId}`]: null, 'public/meta/hof': nextHof, 'public/pulse': makePulsePayload('del_acc', pubId, cl.seasonStatusCache.seasonNum) };
        Object.keys(cl.lbSeasonCache).forEach(sKey => { patch[`public/leaderboards/season/${sKey}/${pubId}`] = null; });
        return patch;
    });
    if (!res.ok) { showToast('Delete failed.', 'err'); RS.audio.playSfx('hit'); await pullPublicState(false); return; }
    cl.hofMeta = nextHof; refreshAllLiveViews(false);
    showDevFeedback(`✓ Removed "${target.name}".`); showToast(`Removed "${target.name}".`, 'ok'); RS.audio.playSfx('pickup');
}

async function devDeleteAllNonDevAccounts() {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev) return;
    const victims = Object.values(cl.rosterCache).filter(r => r && !r.isDev && r.pubId !== C.CANONICAL_DEV_PUB_ID);
    if (!victims.length) { showDevFeedback('No player accounts.'); showToast('No player accounts exist.'); return; }
    const ok = await askConfirm({ title: 'Delete ALL Players?', body: `Remove all ${victims.length} player account(s) & scores?\nDev account is protected.`, okLabel: `Delete ${victims.length}` });
    if (!ok) return;
    const now = Date.now(), victimSet = new Set(victims.map(v => v.pubId));
    victims.forEach(v => { delete cl.rosterCache[v.pubId]; cl.revokedCache[v.pubId] = { ts: now }; delete cl.resetsCache[v.pubId]; });
    cl.lbAllCache = cl.lbAllCache.filter(e => !victimSet.has(e.pubId));
    Object.keys(cl.lbSeasonCache).forEach(k => { cl.lbSeasonCache[k] = (cl.lbSeasonCache[k] || []).filter(e => !victimSet.has(e.pubId)); });
    const nextHof = computeRebuiltHofFromCache(true);
    const res = await fbDevAtomicPatch(() => {
        const patch = { 'public/meta/hof': nextHof, 'public/pulse': makePulsePayload('reset_all', acc.pubId, cl.seasonStatusCache.seasonNum) };
        victims.forEach(v => {
            patch[`public/revoked/${v.pubId}`] = { ts: now }; patch[`public/resets/${v.pubId}`] = null;
            patch[`public/roster/${v.pubId}`] = null; patch[`public/leaderboards/alltime/${v.pubId}`] = null;
            Object.keys(cl.lbSeasonCache).forEach(sKey => { patch[`public/leaderboards/season/${sKey}/${v.pubId}`] = null; });
        });
        return patch;
    });
    if (!res.ok) { showToast('Bulk delete failed.', 'err'); RS.audio.playSfx('hit'); await pullPublicState(false); return; }
    cl.hofMeta = nextHof; refreshAllLiveViews(false);
    showDevFeedback(`✓ Deleted ${victims.length} players.`); showToast(`Deleted ${victims.length} players.`, 'ok'); RS.audio.playSfx('pickup');
}

async function devFactoryPurgeDatabase() {
    const acc = RS.state.activeAccount; if (!acc || !acc.isDev) return;
    const ok = await askConfirm({ title: '☢️ FACTORY PURGE ENTIRE DB?', body: 'Deletes EVERY player account, login mapping, leaderboard, Hall of Fame record, and tombstone from Firebase, and resets Season 1 to a spotless slate.\n\nOnly your Dev account survives (scores reset to 0).', okLabel: '☢️ PURGE ALL' });
    if (!ok) return;
    const now = Date.now();
    const nextGlobalVer = Math.max(1, cl.globalResetVer) + 1;
    const nextSeasonResetVer = Math.max(1, Number(cl.seasonStateCache.seasonResetVer) || 1) + 1;
    const nextHofResetVer = Math.max(1, Number(cl.hofMeta.resetVer) || 1) + 1;
    const cleanSeasonState = { originTs: now, devOffsetMs: 0, anchorSeason: 1, anchorPhase: 'ACTIVE', phaseChangedAt: now, seasonVer: 1, seasonResetVer: nextSeasonResetVer };
    const cleanHof = { champPubId: '', champName: '', champScore: 0, champEpoch: 1, prevChampPubId: '', crownedAt: 0, resetVer: nextHofResetVer };
    const buildCleanDevAccount = () => {
        acc.opNonce = Math.max(1, (Number(acc.opNonce) || 1) + 1); acc.joinedSeason = 1; acc.joinedPhase = 'ACTIVE';
        acc.resetAckVer = 0; acc.globalResetAckVer = nextGlobalVer; acc.seasonResetAckVer = nextSeasonResetVer;
        acc.stats = { allTimeBest: 0, bestEpoch: 1, totalFlashes: 0, totalRuns: 0, completedEpoch250: true, seasonScores: {} };
        acc.custom = { ...DEV_DEFAULT_CUST }; acc.seasonalSkins = []; acc.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
        return packAccount(acc);
    };
    const cleanDevRoster = () => ({ pubId: C.CANONICAL_DEV_PUB_ID, name: C.DEFAULT_DEV_NAME, isDev: true, accent: DEV_DEFAULT_CUST.bodySecondary, createdAt: Number(acc.createdAt) || C.CANONICAL_SEASON_ORIGIN, allTimeBest: 0, bestEpoch: 1, totalRuns: 0, seasonNum: 1, seasonBest: 0 });

    const res = await fbDevAtomicPatch(() => ({
        'accounts': { [C.CANONICAL_DEV_UID]: buildCleanDevAccount() },
        'po': { [C.CANONICAL_DEV_PUB_ID]: C.CANONICAL_DEV_UID },
        'public/roster': { [C.CANONICAL_DEV_PUB_ID]: cleanDevRoster() },
        'public/leaderboards': null, 'public/revoked': null, 'public/resets': null,
        'public/meta/seasonState': cleanSeasonState, 'public/meta/hof': cleanHof,
        'public/meta/globalResetVer': nextGlobalVer, 'public/pulse': makePulsePayload('factory_purge', C.CANONICAL_DEV_PUB_ID, 1)
    }));
    if (!res.ok) { showDevFeedback('⚠️ Publish latest database.rules.json to enable full DB purge!'); showToast('Publish latest Firebase rules first!', 'err'); RS.audio.playSfx('hit'); return; }
    cl.rosterCache = { [C.CANONICAL_DEV_PUB_ID]: cleanDevRoster() };
    cl.lbAllCache = []; cl.lbSeasonCache = {}; cl.revokedCache = {}; cl.resetsCache = {};
    cl.seasonStateCache = cleanSeasonState; cl.hofMeta = cleanHof; cl.globalResetVer = nextGlobalVer;
    cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID);
    cl.knownNotifiedUnreadSigs.clear(); cl.hasInitializedInboxAlerts = false;
    refreshAllLiveViews(false); if (RS.buildGarageUI) RS.buildGarageUI();
    showDevFeedback('☢️ Full Firebase DB purged cleanly to fresh Season 1.'); showToast('☢️ Database purged cleanly!', 'ok'); RS.audio.playSfx('pickup');
}

function renderDevAccountsList() {
    const el = document.getElementById('devAccountsList'), acc = RS.state.activeAccount;
    if (!el || !acc || !acc.isDev) return;
    const q = ((document.getElementById('devAccSearchInput') || {}).value || '').trim().toLowerCase();
    const all = Object.values(cl.rosterCache).filter(r => r && r.pubId && !cl.revokedCache[r.pubId]);
    all.sort((a, b) => (b.isDev ? 1 : 0) - (a.isDev ? 1 : 0) || (b.allTimeBest || 0) - (a.allTimeBest || 0));
    setTextCached('devAccCountBadge', String(all.length));
    const st = cl.seasonStatusCache, curSeaLb = getSeasonLbFor(st.seasonNum);
    const filtered = q ? all.filter(a => (a.name || '').toLowerCase().includes(q) || (a.pubId || '').toLowerCase().includes(q)) : all;
    if (!filtered.length) { el.innerHTML = '<div style="padding:8px;text-align:center;color:var(--text-dim);font-size:10px;">No matching pilots.</div>'; return; }
    el.innerHTML = filtered.map(a => {
        const lbEntry = curSeaLb.find(e => e.pubId === a.pubId);
        const sScore = lbEntry ? lbEntry.score : (a.seasonNum === st.seasonNum ? (a.seasonBest || 0) : 0);
        const aScore = a.allTimeBest || 0;
        return `<div class="recessed-well" style="padding:6px 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;"><div style="min-width:0;flex:1;"><div class="row-wrap" style="gap:5px;"><span style="width:7px;height:7px;border-radius:50%;background:${escapeHtml(a.accent || '#38bdf8')};"></span><strong style="font-size:11px;color:#fff;">${escapeHtml(a.name)}</strong>${a.isDev ? '<span class="badge badge-cyan mono" style="font-size:8px;">DEV</span>' : ''}<span class="badge mono" style="font-size:8.5px;">${escapeHtml(a.pubId)}</span><button type="button" class="btn btn-xs" style="padding:1px 5px;font-size:9px;" onclick="copyPubIdDirect('${escapeHtml(a.pubId)}')">📋</button></div><div class="mono" style="font-size:9px;color:var(--text-dim);margin-top:2px;">All: <span style="color:#34d399;">${aScore.toLocaleString()}</span> &bull; S${st.seasonNum}: <span style="color:#fcd34d;">${sScore.toLocaleString()}</span> &bull; Runs: ${a.totalRuns || 0}</div></div><div class="row" style="gap:4px;flex-shrink:0;"><button type="button" class="btn btn-xs btn-amber" onclick="devResetSpecificScore('${escapeHtml(a.pubId)}')">Reset</button>${a.isDev ? '' : `<button type="button" class="btn btn-xs btn-danger" onclick="deleteAccountByPubId('${escapeHtml(a.pubId)}')">Del</button>`}</div></div>`;
    }).join('');
}

RS.cloud = {
    setRealtimeStatusUI, fbRequest, fbRootPatch, fbPlayerAtomicPatch, fbDevAtomicPatch,
    normalizeAccount, packAccount, computeSeasonStatus, hasNitroSkinUnlocked, getSkinStatusLabel,
    reconcileActiveAccountWithPublicState, hydratePublicSnapshot, pullPublicState,
    connectRealtimeStream, disconnectRealtimeStream, forceManualCloudSync, refreshAllLiveViews,
    refreshInboxBadgeUI, switchInboxTab, renderStaticInboxSlots, acknowledgeStaticSlot, markAllInboxRead,
    claimSeasonResultReward, equipVoidFromInbox, openInboxModal, closeInboxModal,
    saveAccountCustomizationAtomic, recordScoreToFirebase,
    copyUidDirect, copyPubIdDirect, copyCurrentAccountUid, copyPrevAccountUid, dismissNewUidBanner,
    resetAllRevealStates, toggleRevealField, showAuthFeedback, switchAuthSubTab,
    createNewPilotAccount, signInWithUid, activateAccountSession, logoutActiveAccount, logoutFromProfile,
    loadLastLoggedOutPreview, refreshQuickLoadoutStrip, refreshMenuAccountUI, deleteActiveAccountSelf,
    refreshSeasonUI, updateTopLeaderBanner,
    openLeaderboardModal, closeLeaderboardModal, switchLeaderboardTab, toggleLbDevManage, renderLeaderboardList,
    showDevFeedback, toggleDevGodMode, devRefillAllSystems, devStartAtCustomEpoch,
    devStepSeasonPhase, devShiftSeason, devSyncNaturalSeasonRollover, devResetSeasons,
    devResetAllCustomSongs, devResetSpecificScore, devResetAllScores,
    deleteAccountByPubId, devDeleteAllNonDevAccounts, devFactoryPurgeDatabase, renderDevAccountsList
};
})();
```

---

### File 7: `rs-biomes.js` (All 14 Completely Overhauled Dimensions + Zero-Churn Glow Sprite Cache)
```js
(() => {
'use strict';

const RS = window.RS;
const { ctx } = RS;

let cachedBiomeGrads = { key: '', sky: null, extra: null };

// Pre-rendered 64x64 radial glow sprites (zero per-frame GPU radial gradient texture allocations)
const glowSpriteCache = new Map();
function getGlowSprite(key, c0, c1, c2 = 'rgba(0,0,0,0)') {
    let spr = glowSpriteCache.get(key);
    if (spr) return spr;
    if (glowSpriteCache.size >= 48) {
        const firstKey = glowSpriteCache.keys().next().value;
        glowSpriteCache.delete(firstKey);
    }
    spr = document.createElement('canvas');
    spr.width = 64; spr.height = 64;
    const sc = spr.getContext('2d');
    const g = sc.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, c0);
    g.addColorStop(0.45, c1);
    g.addColorStop(1, c2);
    sc.fillStyle = g;
    sc.fillRect(0, 0, 64, 64);
    glowSpriteCache.set(key, spr);
    return spr;
}

function stampGlow(x, y, rx, ry, key, c0, c1) {
    const spr = getGlowSprite(key, c0, c1);
    ctx.drawImage(spr, x - rx, y - ry, rx * 2, ry * 2);
}

function invalidateBiomeCache() {
    cachedBiomeGrads.key = '';
    cachedBiomeGrads.sky = null;
    cachedBiomeGrads.extra = null;
}

function ensureCachedBiomeGradients(W, H, horizonY, theme) {
    const key = `${W}_${H}_${RS.state.biomeIdx}`;
    if (cachedBiomeGrads.key === key) return cachedBiomeGrads;
    cachedBiomeGrads.key = key;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(0.415, theme.skyBot);
    skyGrad.addColorStop(0.422, theme.roadDark);
    skyGrad.addColorStop(1, theme.roadDark);
    cachedBiomeGrads.sky = skyGrad;

    // Cache biome-specific hero gradients (sun / planet / sky accents) once per resize/biome change
    const cx = W * 0.5, u = Math.min(W, H), hType = theme.horizonType;
    const extra = {};
    if (hType === 'cyber') {
        const sunR = u * 0.132, cy = horizonY - sunR * 0.32;
        const g = ctx.createLinearGradient(cx, cy - sunR, cx, horizonY);
        g.addColorStop(0, '#a5f3fc'); g.addColorStop(0.28, '#00f5d4'); g.addColorStop(0.62, '#38bdf8'); g.addColorStop(1, '#ff007f');
        extra.sunBody = g;
    } else if (hType === 'solar') {
        const r = u * 0.104, cy = horizonY - r * 1.48;
        const g = ctx.createRadialGradient(cx - r * 0.14, cy - r * 0.14, r * 0.08, cx, cy, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#fef08a'); g.addColorStop(0.78, '#fb923c'); g.addColorStop(1, '#ea580c');
        extra.solarDisc = g;
    } else if (hType === 'saturn') {
        const r = u * 0.102, cy = horizonY - r * 1.54;
        const g = ctx.createRadialGradient(cx - r * 0.36, cy - r * 0.32, r * 0.08, cx, cy, r * 1.12);
        g.addColorStop(0, '#c7d2fe'); g.addColorStop(0.28, '#6366f1'); g.addColorStop(0.68, '#1e1b4b'); g.addColorStop(1, '#070618');
        extra.saturnGlobe = g;
    } else if (hType === 'sakura') {
        const mr = u * 0.088, mcy = horizonY - H * 0.25;
        const g = ctx.createRadialGradient(cx - mr * 0.25, mcy - mr * 0.25, mr * 0.1, cx, mcy, mr);
        g.addColorStop(0, '#fff5f7'); g.addColorStop(0.72, '#fbcfe8'); g.addColorStop(1, '#f472b6');
        extra.moonDisc = g;
    } else if (hType === 'dune') {
        const r1 = u * 0.070, cx1 = cx + W * 0.11, cy1 = horizonY - H * 0.195;
        const g1 = ctx.createRadialGradient(cx1, cy1, r1 * 0.1, cx1, cy1, r1);
        g1.addColorStop(0, '#fef3c7'); g1.addColorStop(0.55, '#fb923c'); g1.addColorStop(1, '#c2410c');
        extra.duneSun1 = g1;
    }
    cachedBiomeGrads.extra = extra;
    return cachedBiomeGrads;
}

// =========================================================================
// ALL 14 OVERHAULED DIMENSIONS (ZERO HARD SEMI-CIRCLE CLIPPING ARTIFACTS!)
// =========================================================================
function renderUniqueDimensionHorizon(W, H, horizonY, theme, now, dynamicWorldColor, cosmicHue) {
    const cx = W * 0.5, u = Math.min(W, H);
    const gs = RS.state.gameState, gfx = RS.state.globalSettings.graphics;
    const isMob = RS.state.ui.isMobileHardware, showP = gfx.pillars;
    const isEp250Active = Boolean(gs.running && gs.epoch === 250);
    const hType = isEp250Active ? 'cosmic250' : (theme.horizonType || 'cyber');
    const extra = cachedBiomeGrads.extra || {};

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, horizonY);
    ctx.clip();

    // ---------------------------------------------------------------------
    // 14. COSMIC SINGULARITY / EPOCH 250 SUPERMASSIVE BLACK HOLE
    // ---------------------------------------------------------------------
    if (hType === 'cosmic250') {
        const bhR = u * 0.102;
        const cy = horizonY - bhR * 1.40;
        const tilt = -0.14 + Math.sin(now * 0.0008) * 0.04;
        const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

        // Soft full-sky deep cosmic nebula haze (zero hard edge)
        stampGlow(cx, cy, bhR * 3.4, bhR * 2.8, 'cos_bg', 'rgba(139,92,246,0.22)', 'rgba(236,72,153,0.08)');
        stampGlow(cx - W * 0.22, horizonY * 0.48, u * 0.34, u * 0.22, 'cos_l', 'rgba(0,245,212,0.12)', 'rgba(56,189,248,0.04)');
        stampGlow(cx + W * 0.24, horizonY * 0.44, u * 0.34, u * 0.22, 'cos_r', 'rgba(255,0,127,0.12)', 'rgba(168,85,247,0.04)');

        // Subtle tapered relativistic polar jet
        if (showP) {
            const jetW = bhR * 0.38;
            const jetG = ctx.createLinearGradient(cx, cy, cx, 0);
            jetG.addColorStop(0, `hsla(${cosmicHue},95%,65%,0.24)`);
            jetG.addColorStop(0.55, `hsla(${(cosmicHue + 60) % 360},95%,60%,0.08)`);
            jetG.addColorStop(1, 'transparent');
            ctx.fillStyle = jetG;
            ctx.beginPath();
            ctx.moveTo(cx - jetW * 0.16, cy); ctx.lineTo(cx - jetW * 1.25, 0);
            ctx.lineTo(cx + jetW * 1.25, 0); ctx.lineTo(cx + jetW * 0.16, cy);
            ctx.closePath(); ctx.fill();
        }

        // Gravitational-lensing Einstein Halo arching cleanly over top & bottom of shadow
        if (showP) {
            ctx.strokeStyle = `hsla(${(cosmicHue + 20) % 360},100%,72%,0.42)`;
            ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.arc(cx, cy, bhR * 1.07, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
            ctx.strokeStyle = `hsla(${(cosmicHue + 170) % 360},100%,68%,0.30)`;
            ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.arc(cx, cy, bhR * 1.06, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();

            // Back half of tilted accretion disk
            ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
            for (let r = 0; r < 3; r++) {
                ctx.strokeStyle = `hsla(${(cosmicHue + r * 65) % 360},95%,65%,${0.75 - r * 0.17})`;
                ctx.lineWidth = 3.0 - r * 0.65;
                ctx.beginPath(); ctx.ellipse(0, 0, bhR * (1.58 + r * 0.38), bhR * (0.31 + r * 0.08), 0, Math.PI, Math.PI * 2); ctx.stroke();
            }
            ctx.restore();
        }

        // Spiraling Nebula Clouds (cached sprites -> 0 per-frame GPU radial gradient allocs!), Gas Wisps & Space Dust pulled into Event Horizon
        const pScale = gfx.particles;
        if (pScale > 0.05) {
            const bhX = cx, bhY = cy, eventR = bhR * 0.90;
            const maxR = Math.hypot(W * 0.56, horizonY * 1.12);
            const flowSpd = gfx.transitions ? 0.00014 : 0.000038;
            const nebHues = [272, 318, 192, 236, 294, 336];
            const nebSprites = [
                getGlowSprite('neb0', 'rgba(168,85,247,0.45)', 'rgba(139,92,246,0.16)'),
                getGlowSprite('neb1', 'rgba(244,114,182,0.45)', 'rgba(219,39,119,0.15)'),
                getGlowSprite('neb2', 'rgba(0,245,212,0.42)',   'rgba(56,189,248,0.15)'),
                getGlowSprite('neb3', 'rgba(99,102,241,0.45)',  'rgba(79,70,229,0.15)')
            ];
            const hash = n => { const v = Math.sin(n) * 43758.5453; return v - Math.floor(v); };

            ctx.save();
            ctx.lineCap = 'round';
            if (gfx.bloom) ctx.globalCompositeOperation = 'lighter';

            // 1. Swirling volumetric nebula clouds using cached glow sprites
            const cloudCnt = Math.max(4, Math.round((isMob ? 6 : 11) * Math.min(1.25, pScale)));
            for (let c = 0; c < cloudCnt; c++) {
                const u1 = hash(c * 127.1 + 19.3), u2 = hash(c * 269.5 + 73.7), u3 = hash(c * 419.2 + 41.1);
                const prog = (now * flowSpd * (0.55 + u3 * 0.45) + (c / cloudCnt) + u1 * 0.18) % 1;
                const rad = eventR * 1.12 + Math.pow(1 - prog, 1.45) * (maxR * 0.92 - eventR * 1.12);
                const ang = (c / cloudCnt) * Math.PI * 2 + u2 * 0.95 + Math.pow(prog, 1.55) * 1.55 + now * flowSpd * 0.25;
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * (0.56 + u3 * 0.28);
                const nx = bhX + (lx * cosT - ly * sinT), ny = bhY + (lx * sinT + ly * cosT);
                const nebA = Math.sin(prog * Math.PI) * (gfx.bloom ? 0.36 : 0.26);
                if (nebA <= 0.015) continue;
                const cr = Math.max(22, u * (0.13 + u3 * 0.13) * (1 - prog * 0.40));
                ctx.save();
                ctx.globalAlpha = nebA;
                ctx.translate(nx, ny);
                ctx.rotate(Math.atan2(bhY - ny, bhX - nx));
                ctx.scale(1.65 + prog * 1.0, 0.44 - prog * 0.09);
                ctx.drawImage(nebSprites[c % nebSprites.length], -cr, -cr, cr * 2, cr * 2);
                ctx.restore();
            }

            // 2. Curved gas filaments spiraling into the accretion plane
            const wispCnt = Math.max(4, Math.round((isMob ? 7 : 14) * pScale));
            const lenMul = gfx.speedLines ? 1.4 : 1.0;
            for (let w = 0; w < wispCnt; w++) {
                const u1 = hash(w * 151.7 + 91.3), u2 = hash(w * 311.3 + 27.9), u3 = hash(w * 523.1 + 61.7);
                const prog = (now * flowSpd * (0.85 + u3 * 0.65) + u1) % 1;
                const baseAng = u2 * Math.PI * 2, swirl = 1.85 + u3 * 1.25, flatY = 0.46 + u3 * 0.34;
                const span = (0.11 + u3 * 0.07) * lenMul;
                const evalPt = p => {
                    const rr = eventR + Math.pow(1 - p, 1.7) * (maxR - eventR);
                    const aa = baseAng + Math.pow(p, 1.85) * swirl + now * flowSpd * 0.35;
                    const lx = Math.cos(aa) * rr, ly = Math.sin(aa) * rr * flatY;
                    return [bhX + (lx * cosT - ly * sinT), bhY + (lx * sinT + ly * cosT)];
                };
                const [x1, y1] = evalPt(prog), [xm, ym] = evalPt(Math.max(0, prog - span * 0.5)), [x0, y0] = evalPt(Math.max(0, prog - span));
                const wA = Math.sin(prog * Math.PI) * (gfx.bloom ? 0.36 : 0.26);
                if (wA <= 0.015 || Math.hypot(x1 - x0, y1 - y0) < 2) continue;
                const hue = (nebHues[w % nebHues.length] + cosmicHue * 0.22 + prog * 30) % 360;
                const qx = 2 * xm - 0.5 * (x0 + x1), qy = 2 * ym - 0.5 * (y0 + y1);
                const lw = (1.5 + u3 * 1.9) * (1 - prog * 0.3);
                ctx.strokeStyle = `hsla(${hue},94%,66%,${wA})`;
                ctx.lineWidth = lw;
                ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(qx, qy, x1, y1); ctx.stroke();
            }

            // 3. Drifting cosmic space dust motes pulled straight inside the black hole
            const dustCnt = Math.max(12, Math.round((isMob ? 30 : 66) * pScale));
            const dustCols = ['#ffffff', '#e0f2fe', '#e9d5ff', '#fbcfe8', '#a5f3fc', '#fde68a'];
            for (let d = 0; d < dustCnt; d++) {
                const u1 = hash(d * 73.1 + 11.7), u2 = hash(d * 197.3 + 53.9), u3 = hash(d * 389.7 + 89.1);
                const prog = (now * flowSpd * (0.95 + u3 * 0.85) + u1) % 1;
                const baseAng = u2 * Math.PI * 2, swirl = 1.55 + u3 * 1.45, flatY = 0.54 + u3 * 0.38;
                const rad1 = eventR + Math.pow(1 - prog, 1.85) * (maxR * 1.06 - eventR);
                const ang1 = baseAng + Math.pow(prog, 1.9) * swirl + now * flowSpd * 0.35;
                const lx1 = Math.cos(ang1) * rad1, ly1 = Math.sin(ang1) * rad1 * flatY;
                const x1 = bhX + (lx1 * cosT - ly1 * sinT), y1 = bhY + (lx1 * sinT + ly1 * cosT);
                const twinkle = 0.6 + 0.4 * Math.sin(now * 0.0055 + d * 3.7);
                const dA = Math.sin(prog * Math.PI) * twinkle * 0.88;
                if (dA <= 0.03) continue;
                const dCol = prog > 0.82 ? '#ffffff' : dustCols[d % dustCols.length];
                const dSz = (0.75 + u3 * 1.35) * (1 - prog * 0.3);
                if (prog > 0.25) {
                    const p0 = Math.max(0, prog - (0.012 + Math.pow(prog, 1.7) * 0.036) * lenMul);
                    const rad0 = eventR + Math.pow(1 - p0, 1.85) * (maxR * 1.06 - eventR);
                    const ang0 = baseAng + Math.pow(p0, 1.9) * swirl + now * flowSpd * 0.35;
                    const lx0 = Math.cos(ang0) * rad0, ly0 = Math.sin(ang0) * rad0 * flatY;
                    ctx.globalAlpha = dA * 0.45; ctx.strokeStyle = dCol; ctx.lineWidth = Math.max(0.7, dSz * 0.82);
                    ctx.beginPath(); ctx.moveTo(bhX + (lx0 * cosT - ly0 * sinT), bhY + (lx0 * sinT + ly0 * cosT)); ctx.lineTo(x1, y1); ctx.stroke();
                }
                ctx.globalAlpha = dA; ctx.fillStyle = dCol;
                ctx.beginPath(); ctx.arc(x1, y1, dSz, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }

        // Pitch-black Event Horizon Shadow + Razor Photon Ring + Front Accretion Arc
        ctx.fillStyle = '#010006';
        ctx.beginPath(); ctx.arc(cx, cy, bhR * 0.88, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(cx, cy, bhR * 0.89, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = dynamicWorldColor; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(cx, cy, bhR * 0.92, 0, Math.PI * 2); ctx.stroke();

        if (showP) {
            ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
            for (let r = 0; r < 3; r++) {
                ctx.strokeStyle = `hsla(${(cosmicHue + r * 65) % 360},100%,68%,${0.90 - r * 0.18})`;
                ctx.lineWidth = 3.2 - r * 0.65;
                ctx.beginPath(); ctx.ellipse(0, 0, bhR * (1.58 + r * 0.38), bhR * (0.31 + r * 0.08), 0, 0, Math.PI); ctx.stroke();
            }
            ctx.restore();
        }
        ctx.restore();
        return;
    }

    // ---------------------------------------------------------------------
    // 1. CYBER VOID (Synthwave Megacity + Dual Nebula + Volumetric Searchlights)
    // ---------------------------------------------------------------------
    if (hType === 'cyber') {
        const sunR = u * 0.132, cy = horizonY - sunR * 0.32;
        stampGlow(cx - W * 0.25, horizonY * 0.58, u * 0.36, u * 0.26, 'cyb_l', 'rgba(0,245,212,0.16)', 'rgba(56,189,248,0.05)');
        stampGlow(cx + W * 0.25, horizonY * 0.56, u * 0.36, u * 0.26, 'cyb_r', 'rgba(255,0,127,0.16)', 'rgba(168,85,247,0.05)');
        stampGlow(cx, cy, sunR * 2.5, sunR * 2.2, 'cyb_sun', 'rgba(56,189,248,0.34)', 'rgba(236,72,153,0.12)');

        if (showP) {
            [-1, 1].forEach((s, i) => {
                const bx = cx + s * W * 0.24, ang = Math.sin(now * 0.0012 + i * 1.7) * 0.34;
                const tx = bx + Math.sin(ang) * horizonY * 1.1;
                const bg = ctx.createLinearGradient(bx, horizonY, tx, 0);
                bg.addColorStop(0, i === 0 ? 'rgba(0,245,212,0.16)' : 'rgba(244,114,182,0.16)');
                bg.addColorStop(1, 'transparent');
                ctx.fillStyle = bg;
                ctx.beginPath(); ctx.moveTo(bx - 5, horizonY); ctx.lineTo(tx - 34, 0); ctx.lineTo(tx + 34, 0); ctx.lineTo(bx + 5, horizonY); ctx.closePath(); ctx.fill();
            });
        }

        // Synth Sun with animated retro scan-slices
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, sunR, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = extra.sunBody || '#38bdf8';
        ctx.fillRect(cx - sunR, cy - sunR, sunR * 2, sunR * 2);
        const scanOff = (now * 0.012) % (sunR * 0.14);
        ctx.fillStyle = theme.skyBot;
        for (let s = 0; s < 6; s++) {
            const sy = horizonY - s * (sunR * 0.14) - scanOff;
            if (sy > cy - sunR * 0.15) ctx.fillRect(cx - sunR, sy, sunR * 2, 1.8 + (5 - s) * 0.55);
        }
        ctx.restore();

        // Distant skyline parallax layer
        const farCnt = 18, farW = W / farCnt;
        ctx.fillStyle = '#070f24';
        for (let b = 0; b < farCnt; b++) {
            const bx = b * farW, distC = Math.abs((bx + farW * 0.5) - cx) / (W * 0.5);
            const bh = (22 + ((b * 53) % 44)) * (0.55 + distC * 0.72);
            ctx.fillRect(bx, horizonY - bh, farW + 1, bh);
        }

        // Flying cyber-spinner traffic streaks
        for (let f = 0; f < 5; f++) {
            const dir = f % 2 === 0 ? 1 : -1;
            const fx = ((now * (0.065 + f * 0.016) * dir + f * 260) % W + W) % W;
            const fy = horizonY - 48 - f * 15 + Math.sin(now * 0.0028 + f) * 3.5;
            ctx.fillStyle = dir > 0 ? 'rgba(0,245,212,0.85)' : 'rgba(255,0,127,0.85)';
            ctx.fillRect(fx, fy, 14, 1.8);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(dir > 0 ? fx + 12 : fx, fy, 2.5, 1.8);
        }

        // Foreground obsidian megacity skyline
        const bCount = 24, bw = W / bCount;
        for (let b = 0; b < bCount; b++) {
            const bx = b * bw, distC = Math.abs((bx + bw * 0.5) - cx) / (W * 0.5);
            const bh = (16 + ((b * 41) % 42)) * (0.42 + distC * 0.78);
            ctx.fillStyle = '#040711'; ctx.fillRect(bx, horizonY - bh, bw + 1, bh);
            ctx.strokeStyle = (b % 3 === 0 ? 'rgba(244,114,182,0.42)' : 'rgba(56,189,248,0.44)');
            ctx.lineWidth = 1; ctx.strokeRect(bx, horizonY - bh, bw, bh);
            ctx.fillStyle = (b & 1) ? 'rgba(56,189,248,0.55)' : 'rgba(244,114,182,0.55)';
            ctx.fillRect(bx + 3, horizonY - bh + 4, Math.max(2, bw - 6), 2);
            const pulseY = horizonY - ((now * 0.032 + b * 19) % Math.max(8, bh - 6));
            ctx.fillStyle = (b & 1) ? '#00f5d4' : '#f472b6';
            ctx.fillRect(bx + bw * 0.5 - 1.2, pulseY, 2.4, 3.6);
            if (bh > 32) {
                ctx.beginPath(); ctx.moveTo(bx + bw * 0.5, horizonY - bh); ctx.lineTo(bx + bw * 0.5, horizonY - bh - 11); ctx.stroke();
                if (Math.sin(now * 0.0055 + b) > 0.25) { ctx.fillStyle = '#ff1e42'; ctx.beginPath(); ctx.arc(bx + bw * 0.5, horizonY - bh - 12, 1.6, 0, Math.PI * 2); ctx.fill(); }
            }
        }
    }

    // ---------------------------------------------------------------------
    // 2. MONSOON GLARE (Storm Clouds + Branching Lightning + Illuminated Mega-Bridge)
    // ---------------------------------------------------------------------
    else if (hType === 'monsoon') {
        const flashPhase = Math.floor(now * 0.008) % 13;
        const isLightning = flashPhase === 0;
        const lx = cx + Math.sin(Math.floor(now * 0.0012) * 3.7) * W * 0.24;

        // Storm cloud deck
        for (let c = 0; c < 6; c++) {
            const clx = ((c * W * 0.21 + now * 0.012) % (W + 220)) - 110;
            const cly = horizonY * (0.20 + (c % 2) * 0.14);
            stampGlow(clx, cly, u * 0.28, u * 0.11, isLightning ? 'mon_cl_lit' : 'mon_cl',
                isLightning ? 'rgba(52,211,153,0.22)' : 'rgba(15,41,48,0.42)', 'rgba(6,24,30,0.12)');
        }
        stampGlow(cx, horizonY, W * 0.45, H * 0.14, 'mon_haze', 'rgba(16,185,129,0.22)', 'rgba(14,116,144,0.07)');

        if (isLightning) {
            stampGlow(lx, horizonY * 0.28, u * 0.28, u * 0.22, 'mon_bolt_gl', 'rgba(167,243,208,0.34)', 'rgba(16,185,129,0.10)');
            ctx.strokeStyle = '#ecfdf5'; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx - 16, horizonY * 0.34); ctx.lineTo(lx + 12, horizonY * 0.52); ctx.lineTo(lx - 18, horizonY); ctx.stroke();
            ctx.strokeStyle = 'rgba(52,211,153,0.65)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(lx - 16, horizonY * 0.34); ctx.lineTo(lx - 52, horizonY * 0.66); ctx.moveTo(lx + 12, horizonY * 0.52); ctx.lineTo(lx + 42, horizonY * 0.82); ctx.stroke();
        }

        // Grand suspension mega-bridge
        const spanW = W * 0.26, towerH = H * 0.20, deckY = horizonY - H * 0.048;
        ctx.strokeStyle = 'rgba(16,185,129,0.36)'; ctx.lineWidth = 1.1;
        for (let x = cx - spanW; x <= cx + spanW; x += 18) {
            const norm = (x - cx) / spanW;
            const cableY = (horizonY - towerH) + (1 - norm * norm) * (deckY - (horizonY - towerH) - 6);
            ctx.beginPath(); ctx.moveTo(x, cableY); ctx.lineTo(x, deckY); ctx.stroke();
        }
        ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(cx - spanW, horizonY - towerH); ctx.quadraticCurveTo(cx, deckY - 6, cx + spanW, horizonY - towerH); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, deckY); ctx.lineTo(cx - spanW, horizonY - towerH); ctx.moveTo(cx + spanW, horizonY - towerH); ctx.lineTo(W, deckY); ctx.stroke();
        ctx.fillStyle = '#041214'; ctx.fillRect(0, deckY, W, 4.5);

        for (let tr = 0; tr < 10; tr++) {
            const tx = ((now * (tr % 2 === 0 ? 0.085 : -0.075) + tr * 135) % W + W) % W;
            ctx.fillStyle = tr % 2 === 0 ? '#fef08a' : '#ff1e42';
            ctx.fillRect(tx, deckY - 2, 7, 1.8);
        }
        [-1, 1].forEach((s, idx) => {
            const tx = cx + s * spanW;
            ctx.fillStyle = '#05191d'; ctx.strokeStyle = '#10b981'; ctx.lineWidth = 1.7;
            ctx.beginPath(); ctx.moveTo(tx - 12, horizonY); ctx.lineTo(tx - 6, horizonY - towerH); ctx.lineTo(tx + 6, horizonY - towerH); ctx.lineTo(tx + 12, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = 'rgba(16,185,129,0.5)'; ctx.fillRect(tx - 7, horizonY - towerH * 0.65, 14, 2.5); ctx.fillRect(tx - 9, horizonY - towerH * 0.35, 18, 2.5);
            const beaconR = 2.4 + Math.sin(now * 0.008 + idx * Math.PI) * 1.1;
            stampGlow(tx, horizonY - towerH - 3, 12, 12, 'mon_bcn', 'rgba(52,211,153,0.65)', 'rgba(16,185,129,0.18)');
            ctx.fillStyle = '#a7f3d0'; ctx.beginPath(); ctx.arc(tx, horizonY - towerH - 3, beaconR, 0, Math.PI * 2); ctx.fill();
        });
    }

    // ---------------------------------------------------------------------
    // 3. SOLAR OVERDRIVE (Fully Elevated Sun + Curved Magnetic Plasma Prominences + Solar Sanctuaries)
    // ---------------------------------------------------------------------
    else if (hType === 'solar') {
        const r = u * 0.104, cy = horizonY - r * 1.48; // Fully elevated cleanly above the horizon!

        // Warm horizon sunset band & seamless full-circle solar corona (ZERO hard semi-circle!)
        stampGlow(cx, horizonY, W * 0.55, H * 0.16, 'sol_hor', 'rgba(249,115,22,0.28)', 'rgba(190,18,60,0.08)');
        stampGlow(cx, cy, r * 3.1, r * 3.1, 'sol_cor', 'rgba(251,146,60,0.46)', 'rgba(234,88,12,0.14)');
        stampGlow(cx, cy, r * 1.65, r * 1.65, 'sol_in', 'rgba(254,240,138,0.55)', 'rgba(245,158,11,0.18)');

        // Graceful curved magnetic plasma prominence loops arching smoothly back into the photosphere
        ctx.save(); ctx.translate(cx, cy);
        for (let i = 0; i < 6; i++) {
            const baseA = (i / 6) * Math.PI * 2 + now * 0.00055;
            const spanA = 0.42 + (i % 2) * 0.14;
            const archH = r * (1.24 + Math.sin(now * 0.0032 + i * 2.1) * 0.10);
            const a1 = baseA - spanA * 0.5, a2 = baseA + spanA * 0.5;
            ctx.strokeStyle = i % 2 === 0 ? 'rgba(251,146,60,0.72)' : 'rgba(254,240,138,0.62)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a1) * r * 0.96, Math.sin(a1) * r * 0.96);
            ctx.quadraticCurveTo(Math.cos(baseA) * archH, Math.sin(baseA) * archH, Math.cos(a2) * r * 0.96, Math.sin(a2) * r * 0.96);
            ctx.stroke();
        }
        ctx.restore();

        // Radiant Photosphere Disc
        ctx.fillStyle = extra.solarDisc || '#fff7ed';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(254,215,170,0.85)'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

        // Distant sculpted canyon / solar ridge silhouette
        ctx.fillStyle = '#18060c';
        ctx.beginPath(); ctx.moveTo(0, horizonY);
        ctx.lineTo(W * 0.12, horizonY - H * 0.055); ctx.lineTo(W * 0.24, horizonY - H * 0.035);
        ctx.lineTo(W * 0.36, horizonY - H * 0.015); ctx.lineTo(W * 0.64, horizonY - H * 0.015);
        ctx.lineTo(W * 0.76, horizonY - H * 0.038); ctx.lineTo(W * 0.89, horizonY - H * 0.058);
        ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

        // Twin Floating Gilded Solar-Collector Obelisk Sanctuaries
        [-1, 1].forEach(s => {
            const bob = Math.sin(now * 0.0028 + s) * 5.5;
            const px = cx + s * (W * 0.28), py = horizonY - H * 0.125 + bob;
            if (showP) {
                const bg = ctx.createLinearGradient(px, py, px, 0);
                bg.addColorStop(0, 'rgba(251,191,36,0.18)'); bg.addColorStop(1, 'transparent');
                ctx.fillStyle = bg; ctx.fillRect(px - 3, 0, 6, py);
            }
            // Flowing solar energy conduit arcing gently into the elevated sun
            ctx.strokeStyle = 'rgba(251,191,36,0.48)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo((px + cx) * 0.5, cy - 22 + bob, cx + s * r * 1.02, cy); ctx.stroke();

            // Grounded collector tripod base
            ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(px - 17, horizonY); ctx.lineTo(px, py + 24); ctx.lineTo(px + 17, horizonY); ctx.stroke();
            // Floating diamond collector crystal
            ctx.fillStyle = '#22080d'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(px, py - 24); ctx.lineTo(px + 18, py); ctx.lineTo(px, py + 24); ctx.lineTo(px - 18, py); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
        });
    }

    // ---------------------------------------------------------------------
    // 4. CRYO-SINGULARITY (Translucent Aurora Curtains + Layered Glacier Peaks + Cryo Prism)
    // ---------------------------------------------------------------------
    else if (hType === 'cryo') {
        stampGlow(cx, horizonY, W * 0.5, H * 0.15, 'cryo_hor', 'rgba(56,189,248,0.22)', 'rgba(14,165,233,0.06)');

        // Silky translucent Aurora Borealis curtains (vertical gradient fade, zero chunky strokes!)
        if (showP) {
            const cols = ['rgba(56,189,248,0.26)', 'rgba(52,211,153,0.22)', 'rgba(167,139,250,0.18)'];
            for (let band = 0; band < 3; band++) {
                const baseY = horizonY * (0.24 + band * 0.12), ribbonH = H * 0.10;
                const ag = ctx.createLinearGradient(0, baseY - ribbonH, 0, baseY + 20);
                ag.addColorStop(0, 'transparent'); ag.addColorStop(0.7, cols[band]); ag.addColorStop(1, 'transparent');
                ctx.fillStyle = ag;
                ctx.beginPath();
                ctx.moveTo(0, baseY - ribbonH);
                for (let x = 0; x <= W; x += 36) ctx.lineTo(x, baseY + Math.sin(x * 0.009 + now * 0.0018 + band * 1.4) * 14);
                ctx.lineTo(W, baseY - ribbonH); ctx.closePath(); ctx.fill();
            }
        }

        // Elevated Cryo-Singularity Crystal Core
        const cryY = horizonY - H * 0.24 + Math.sin(now * 0.0028) * 5, cryR = u * 0.048;
        stampGlow(cx, cryY, cryR * 3.0, cryR * 3.0, 'cryo_c', 'rgba(186,230,253,0.40)', 'rgba(56,189,248,0.12)');
        ctx.save(); ctx.translate(cx, cryY);
        ctx.strokeStyle = 'rgba(186,230,253,0.48)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(0, 0, cryR * 1.85, cryR * 0.44, Math.sin(now * 0.0015) * 0.2, 0, Math.PI * 2); ctx.stroke();
        ctx.rotate(now * 0.0012);
        ctx.strokeStyle = '#7dd3fc'; ctx.fillStyle = 'rgba(12,53,89,0.82)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(0, -cryR * 1.32); ctx.lineTo(cryR * 0.92, 0); ctx.lineTo(0, cryR * 1.32); ctx.lineTo(-cryR * 0.92, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.rotate(-now * 0.0024); ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.3;
        ctx.strokeRect(-cryR * 0.52, -cryR * 0.52, cryR * 1.04, cryR * 1.04);
        ctx.restore();

        // Far misty glacier range + sharp near crystalline peaks
        [[-0.32, 0.16], [-0.14, 0.19], [0.06, 0.17], [0.24, 0.21], [0.42, 0.14]].forEach(([ox, oh]) => {
            const px = cx + ox * W, pw = W * 0.16, ph = H * oh;
            ctx.fillStyle = 'rgba(12,48,84,0.65)';
            ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.closePath(); ctx.fill();
        });
        [[-0.38, 0.11], [-0.22, 0.16], [-0.07, 0.11], [0.09, 0.13], [0.25, 0.17], [0.40, 0.11]].forEach(([ox, oh]) => {
            const px = cx + ox * W, pw = W * 0.125, ph = H * oh;
            ctx.fillStyle = '#041428'; ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = 'rgba(224,242,254,0.22)';
            ctx.beginPath(); ctx.moveTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.lineTo(px + pw * 0.12, horizonY); ctx.closePath(); ctx.fill();
        });
    }

    // ---------------------------------------------------------------------
    // 5. BIO-LUMINESCENT (Elevated World-Spore Nucleus + 3D Orbital Rings + Alien Flora)
    // ---------------------------------------------------------------------
    else if (hType === 'bio') {
        const mr = u * 0.088, mcy = horizonY - mr * 1.55, pulse = 1 + Math.sin(now * 0.0036) * 0.08;
        stampGlow(cx, horizonY, W * 0.5, H * 0.16, 'bio_hor', 'rgba(34,197,94,0.22)', 'rgba(0,245,212,0.06)');
        stampGlow(cx, mcy, mr * 2.8, mr * 2.8, 'bio_orb', 'rgba(74,222,128,0.36)', 'rgba(16,185,129,0.10)');

        if (showP) {
            for (let b = -2; b <= 2; b++) {
                if (b === 0) continue;
                const bx = cx + b * (W * 0.19) + Math.sin(now * 0.0016 + b) * 10;
                const bg = ctx.createLinearGradient(bx, horizonY, bx, 0);
                bg.addColorStop(0, 'rgba(74,222,128,0.13)'); bg.addColorStop(1, 'transparent');
                ctx.fillStyle = bg; ctx.fillRect(bx - 5, 0, 10, horizonY);
            }
        }

        ctx.save(); ctx.translate(cx, mcy);
        for (let r = 0; r < 2; r++) {
            ctx.save(); ctx.rotate(now * (r === 0 ? 0.0013 : -0.0017) + r * 1.1);
            ctx.strokeStyle = r === 0 ? 'rgba(74,222,128,0.52)' : 'rgba(0,245,212,0.50)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.ellipse(0, 0, mr * 1.56, mr * 0.38, 0, Math.PI, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }
        ctx.fillStyle = '#032211'; ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2.1;
        ctx.beginPath(); ctx.arc(0, 0, mr * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(34,197,94,0.44)'; ctx.beginPath(); ctx.arc(0, 0, mr * 0.58 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(0, 0, mr * 0.24 * pulse, 0, Math.PI * 2); ctx.fill();
        for (let r = 0; r < 2; r++) {
            ctx.save(); ctx.rotate(now * (r === 0 ? 0.0013 : -0.0017) + r * 1.1);
            ctx.strokeStyle = r === 0 ? '#4ade80' : '#00f5d4'; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.ellipse(0, 0, mr * 1.56, mr * 0.38, 0, 0, Math.PI); ctx.stroke();
            for (let n = 0; n < 6; n++) {
                const a = (n / 6) * Math.PI * 2 + now * 0.0024;
                if (Math.sin(a) < -0.15) continue;
                ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(Math.cos(a) * mr * 1.56, Math.sin(a) * mr * 0.38, 2.4, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }
        ctx.restore();

        [-0.36, -0.21, 0.21, 0.36].forEach((ox, i) => {
            const sway = Math.sin(now * 0.0022 + i) * 6, mx = cx + ox * W + sway;
            const stemH = H * (i % 2 === 0 ? 0.095 : 0.14), capR = u * (i % 2 === 0 ? 0.050 : 0.068), topY = horizonY - stemH;
            ctx.fillStyle = '#041f11'; ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(cx + ox * W - 6, horizonY); ctx.quadraticCurveTo(mx - 2, horizonY - stemH * 0.5, mx - 4, topY);
            ctx.lineTo(mx + 4, topY); ctx.quadraticCurveTo(mx + 2, horizonY - stemH * 0.5, cx + ox * W + 6, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#06371c'; ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.9;
            ctx.beginPath(); ctx.ellipse(mx, topY, capR, capR * 0.44, 0, Math.PI, 0, false); ctx.closePath(); ctx.fill(); ctx.stroke();
            for (let g = -2; g <= 2; g++) {
                const tH = 9 + Math.sin(now * 0.004 + i + g) * 4.5;
                ctx.strokeStyle = 'rgba(0,245,212,0.52)'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(mx + g * (capR * 0.32), topY); ctx.lineTo(mx + g * (capR * 0.32) + sway * 0.4, topY + tH); ctx.stroke();
            }
        });
    }

    // ---------------------------------------------------------------------
    // 6. CRIMSON ECLIPSE (Elevated Total Eclipse + Coronal Streamers + Diamond Ring + Obsidian Spires)
    // ---------------------------------------------------------------------
    else if (hType === 'eclipse') {
        const r = u * 0.100, ecy = horizonY - r * 1.54;
        stampGlow(cx, horizonY, W * 0.5, H * 0.14, 'ecl_hor', 'rgba(225,29,72,0.24)', 'rgba(136,19,55,0.06)');
        stampGlow(cx, ecy, r * 2.8, r * 2.8, 'ecl_cor', 'rgba(244,63,94,0.44)', 'rgba(190,18,60,0.12)');

        // Wispy radial coronal plasma plumes
        for (let c = 0; c < 14; c++) {
            const ang = (c / 14) * Math.PI * 2 + now * 0.0007;
            const len = r * (1.28 + Math.sin(now * 0.0036 + c * 2.1) * 0.22);
            ctx.strokeStyle = c % 2 === 0 ? 'rgba(251,113,133,0.42)' : 'rgba(244,63,94,0.26)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * r * 0.96, ecy + Math.sin(ang) * r * 0.96);
            ctx.lineTo(cx + Math.cos(ang) * len, ecy + Math.sin(ang) * len);
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(244,63,94,0.34)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, ecy, r * 1.08, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#040002'; ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(cx, ecy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // Diamond-ring flare gliding along rim
        const dAng = -0.78 + Math.sin(now * 0.0014) * 0.24;
        const dx = cx + Math.cos(dAng) * r, dy = ecy + Math.sin(dAng) * r;
        stampGlow(dx, dy, 22, 22, 'ecl_dia', 'rgba(255,255,255,0.92)', 'rgba(251,113,133,0.34)');
        ctx.strokeStyle = '#ffe4e6'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(dx - 16, dy); ctx.lineTo(dx + 16, dy); ctx.moveTo(dx, dy - 16); ctx.lineTo(dx, dy + 16); ctx.stroke();

        for (let s = -5; s <= 5; s++) {
            if (s === 0) continue;
            const sx = cx + s * (W * 0.078), sh = H * (Math.abs(s) % 2 === 1 ? 0.145 : 0.095);
            ctx.fillStyle = '#110307'; ctx.strokeStyle = 'rgba(244,63,94,0.52)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(sx - 10, horizonY); ctx.lineTo(sx - 5.5, horizonY - sh * 0.56); ctx.lineTo(sx, horizonY - sh); ctx.lineTo(sx + 5.5, horizonY - sh * 0.56); ctx.lineTo(sx + 10, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
    }

    // ---------------------------------------------------------------------
    // 7. TACHYON STORM (3-Axis Gyro-Accelerator + Dual Tesla Towers + Jagged Arcs)
    // ---------------------------------------------------------------------
    else if (hType === 'tachyon') {
        const coreY = horizonY - H * 0.175, coreR = u * 0.052;
        stampGlow(cx, coreY, coreR * 3.8, coreR * 3.2, 'tach_c', 'rgba(192,132,252,0.34)', 'rgba(234,179,8,0.12)');
        stampGlow(cx, horizonY, W * 0.45, H * 0.14, 'tach_h', 'rgba(139,92,246,0.22)', 'rgba(76,29,149,0.06)');

        const pulseProg = (now * 0.0011) % 1;
        ctx.strokeStyle = `rgba(234,179,8,${(1 - pulseProg) * 0.52})`; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(cx, coreY, coreR * (1.2 + pulseProg * 2.1), 0, Math.PI * 2); ctx.stroke();

        const gTilt = now * 0.0022;
        // Back gyro arcs
        ctx.strokeStyle = 'rgba(192,132,252,0.55)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(cx, coreY, coreR * 1.78, coreR * 0.48, gTilt, Math.PI, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(56,189,248,0.48)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(cx, coreY, coreR * 1.55, coreR * 0.42, -gTilt * 1.2 + 0.8, Math.PI, Math.PI * 2); ctx.stroke();

        // Singularity Core
        ctx.fillStyle = '#1e0b3b'; ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2.3;
        ctx.beginPath(); ctx.arc(cx, coreY, coreR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(cx, coreY, coreR * 0.40, 0, Math.PI * 2); ctx.fill();

        // Front gyro arcs
        ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2.1;
        ctx.beginPath(); ctx.ellipse(cx, coreY, coreR * 1.78, coreR * 0.48, gTilt, 0, Math.PI); ctx.stroke();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(cx, coreY, coreR * 1.55, coreR * 0.42, -gTilt * 1.2 + 0.8, 0, Math.PI); ctx.stroke();

        [-1, 1].forEach(s => {
            const tx = cx + s * (W * 0.25), th = H * 0.175;
            ctx.fillStyle = '#120726'; ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(tx - 14, horizonY); ctx.lineTo(tx - 6, horizonY - th); ctx.lineTo(tx + 6, horizonY - th); ctx.lineTo(tx + 14, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            for (let r = 1; r <= 3; r++) ctx.strokeRect(tx - 11, horizonY - th * (0.28 * r), 22, 3.8);
            // Multi-segment jagged Tesla lightning bolt
            ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.0;
            const sy = horizonY - th, ex = cx + s * coreR;
            ctx.beginPath(); ctx.moveTo(tx, sy);
            for (let seg = 1; seg <= 4; seg++) {
                const t = seg / 5;
                const mx = tx + (ex - tx) * t, my = sy + (coreY - sy) * t + Math.sin(now * 0.028 + seg * 3.1 + s) * 10 - Math.sin(t * Math.PI) * 14;
                ctx.lineTo(mx, my);
            }
            ctx.lineTo(ex, coreY); ctx.stroke();
        });
    }

    // ---------------------------------------------------------------------
    // 8. DUNE MIRAGE 2077 (Binary Suns + Layered Sand Dunes + Hover-Capstone Mega-Pyramids)
    // ---------------------------------------------------------------------
    else if (hType === 'dune') {
        stampGlow(cx, horizonY, W * 0.60, H * 0.18, 'dune_h', 'rgba(245,158,11,0.30)', 'rgba(180,83,9,0.08)');
        const orbitA = now * 0.0010;
        const sx2 = cx - W * 0.10 + Math.cos(orbitA) * 12, sy2 = horizonY - H * 0.24 + Math.sin(orbitA) * 5;
        const sx1 = cx + W * 0.11, sy1 = horizonY - H * 0.195, r1 = u * 0.070, r2 = u * 0.036;

        stampGlow(sx1, sy1, r1 * 2.8, r1 * 2.8, 'dune_s1', 'rgba(251,146,60,0.45)', 'rgba(245,158,11,0.12)');
        stampGlow(sx2, sy2, r2 * 2.8, r2 * 2.8, 'dune_s2', 'rgba(254,240,138,0.52)', 'rgba(251,191,36,0.14)');
        ctx.fillStyle = extra.duneSun1 || '#f97316'; ctx.beginPath(); ctx.arc(sx1, sy1, r1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef9c3'; ctx.beginPath(); ctx.arc(sx2, sy2, r2, 0, Math.PI * 2); ctx.fill();

        // Sweeping far sand dunes
        ctx.fillStyle = '#2a1204';
        ctx.beginPath(); ctx.moveTo(0, horizonY);
        ctx.quadraticCurveTo(W * 0.22, horizonY - H * 0.065, W * 0.48, horizonY - H * 0.025);
        ctx.quadraticCurveTo(W * 0.76, horizonY - H * 0.070, W, horizonY - H * 0.020);
        ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

        [[-0.24, 0.11, 0.10], [0, 0.16, 0.145], [0.24, 0.11, 0.10]].forEach(([ox, pwR, phR], idx) => {
            const px = cx + ox * W, pw = W * pwR, ph = H * phR, hover = Math.sin(now * 0.0032 + idx) * 3.5;
            ctx.fillStyle = '#120802'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw * 0.85, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#291405'; ctx.beginPath(); ctx.moveTo(px, horizonY - ph); ctx.lineTo(px + pw * 0.85, horizonY); ctx.lineTo(px + pw * 0.10, horizonY); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.moveTo(px - pw * 0.17, horizonY - ph * 0.83 - hover); ctx.lineTo(px, horizonY - ph - hover - 3); ctx.lineTo(px + pw * 0.14, horizonY - ph * 0.83 - hover); ctx.closePath(); ctx.fill();
        });
    }

    // ---------------------------------------------------------------------
    // 9. NEO-TOKYO SAKURA (Elevated Rose Full Moon + Mt. Fuji + Pagoda + Torii + Sky Lanterns)
    // ---------------------------------------------------------------------
    else if (hType === 'sakura') {
        const mr = u * 0.088, mcy = horizonY - H * 0.25;
        stampGlow(cx, horizonY, W * 0.5, H * 0.15, 'sak_hor', 'rgba(236,72,153,0.22)', 'rgba(134,25,143,0.06)');
        stampGlow(cx, mcy, mr * 2.6, mr * 2.6, 'sak_mn', 'rgba(251,207,232,0.34)', 'rgba(244,114,182,0.10)');

        ctx.fillStyle = extra.moonDisc || '#fdf2f8';
        ctx.beginPath(); ctx.arc(cx, mcy, mr, 0, Math.PI * 2); ctx.fill();

        const fw = W * 0.26, fh = H * 0.155;
        ctx.fillStyle = '#12061c'; ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx - fw, horizonY); ctx.quadraticCurveTo(cx - fw * 0.35, horizonY - fh * 0.35, cx - fw * 0.14, horizonY - fh);
        ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.quadraticCurveTo(cx + fw * 0.35, horizonY - fh * 0.35, cx + fw, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fdf2f8';
        ctx.beginPath(); ctx.moveTo(cx - fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.22, horizonY - fh * 0.68); ctx.lineTo(cx, horizonY - fh * 0.76); ctx.lineTo(cx - fw * 0.22, horizonY - fh * 0.68); ctx.closePath(); ctx.fill();

        for (let l = 0; l < 7; l++) {
            const lx = cx + Math.sin(now * 0.0009 + l * 2.1) * (W * 0.37);
            const ly = horizonY - 14 - ((now * 0.016 + l * 28) % (H * 0.25));
            stampGlow(lx, ly, 7, 7, 'sak_lnt', 'rgba(253,224,71,0.75)', 'rgba(251,146,60,0.18)');
            ctx.fillStyle = '#fef9c3'; ctx.fillRect(lx - 1.5, ly - 2, 3, 4);
        }
        const px = cx - W * 0.29;
        for (let t = 0; t < 4; t++) {
            const tw = 26 - t * 4, ty = horizonY - 10 - t * 11;
            ctx.fillStyle = '#1a0826'; ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1.2;
            ctx.fillRect(px - tw * 0.5, ty, tw, 8);
            ctx.beginPath(); ctx.moveTo(px - tw * 0.76, ty); ctx.lineTo(px + tw * 0.76, ty); ctx.stroke();
        }
        const tx = cx + W * 0.29;
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(tx - 14, horizonY - 32, 4, 32); ctx.fillRect(tx + 10, horizonY - 32, 4, 32);
        ctx.fillRect(tx - 22, horizonY - 34, 44, 4); ctx.fillRect(tx - 17, horizonY - 23, 34, 3);
    }

    // ---------------------------------------------------------------------
    // 10. MATRIX KERNEL (Cascading Code Rain + Rotating Holographic Hyper-Kernel + Mainframes)
    // ---------------------------------------------------------------------
    else if (hType === 'matrix') {
        const mr = u * 0.095, cy = horizonY - mr * 1.48;
        stampGlow(cx, horizonY, W * 0.48, H * 0.14, 'mat_h', 'rgba(34,197,94,0.22)', 'rgba(16,185,129,0.06)');
        stampGlow(cx, cy, mr * 2.5, mr * 2.5, 'mat_c', 'rgba(74,222,128,0.28)', 'rgba(34,197,94,0.08)');

        if (showP) {
            for (let c = 0; c < 24; c++) {
                const mx = (c / 24) * W + 8, my = (now * (0.075 + (c % 3) * 0.02) + c * 53) % (horizonY - 10);
                ctx.fillStyle = 'rgba(34,197,94,0.24)'; ctx.fillRect(mx, my - 18, 2.2, 18);
                ctx.fillStyle = '#bbf7d0'; ctx.fillRect(mx, my, 2.2, 3);
            }
        }

        // Flanking minimalist data-server monoliths
        [-0.36, -0.26, 0.26, 0.36].forEach((ox, idx) => {
            const bx = cx + ox * W, bh = H * (idx % 2 === 0 ? 0.11 : 0.15);
            ctx.fillStyle = '#021206'; ctx.strokeStyle = 'rgba(34,197,94,0.45)'; ctx.lineWidth = 1.2;
            ctx.fillRect(bx - 12, horizonY - bh, 24, bh); ctx.strokeRect(bx - 12, horizonY - bh, 24, bh);
            const ledY = horizonY - bh + 8 + ((Math.floor(now * 0.008 + idx * 3) % 5) * 8);
            ctx.fillStyle = '#4ade80'; ctx.fillRect(bx - 6, ledY, 12, 2);
        });

        ctx.save(); ctx.translate(cx, cy);
        const pulseProg = (now * 0.0009) % 1;
        ctx.strokeStyle = `rgba(74,222,128,${(1 - pulseProg) * 0.45})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, mr * (1.15 + pulseProg * 0.95), 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, mr * 1.18, 0, Math.PI * 2); ctx.stroke();
        ctx.rotate(now * 0.0012); ctx.fillStyle = 'rgba(2,20,7,0.86)';
        ctx.beginPath(); ctx.moveTo(0, -mr); ctx.lineTo(mr, 0); ctx.lineTo(0, mr); ctx.lineTo(-mr, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.rotate(-now * 0.0024); ctx.strokeStyle = '#86efac'; ctx.lineWidth = 1.5;
        ctx.strokeRect(-mr * 0.54, -mr * 0.54, mr * 1.08, mr * 1.08);
        ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    // ---------------------------------------------------------------------
    // 11. SATURN ORBIT (ZERO Blue Semi-Circle Dome! True 3D Saturn + Cassini Division + Shadows + Moons)
    // ---------------------------------------------------------------------
    else if (hType === 'saturn') {
        const r = u * 0.102, cy = horizonY - r * 1.54;
        const tilt = -0.18 + Math.sin(now * 0.0010) * 0.04;
        const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

        // Subtle diagonal Milky Way stardust mist band (soft full-ellipse glow sprites, ZERO semi-circle dome!)
        ctx.save(); ctx.translate(cx, horizonY * 0.48); ctx.rotate(-0.22);
        stampGlow(0, 0, W * 0.46, u * 0.14, 'sat_mw', 'rgba(99,102,241,0.12)', 'rgba(56,189,248,0.03)');
        ctx.restore();
        stampGlow(cx, cy, r * 2.2, r * 2.0, 'sat_halo', 'rgba(129,140,248,0.18)', 'rgba(79,70,229,0.04)');

        const moons = [
            { orbitRx: r * 2.75, orbitRy: r * 0.50, spd: 0.0010, phase: 0.4, sz: 5.0, col: '#fde68a', rim: '#f59e0b' },
            { orbitRx: r * 2.12, orbitRy: r * 0.38, spd: -0.0016, phase: 2.5, sz: 3.4, col: '#e0f2fe', rim: '#38bdf8' },
            { orbitRx: r * 3.18, orbitRy: r * 0.58, spd: 0.00072, phase: 4.2, sz: 6.0, col: '#c7d2fe', rim: '#818cf8' }
        ];
        // Back-pass moons
        moons.forEach(m => {
            const a = now * m.spd + m.phase; if (Math.sin(a) >= 0) return;
            const lx = Math.cos(a) * m.orbitRx, ly = Math.sin(a) * m.orbitRy;
            ctx.fillStyle = m.col; ctx.beginPath(); ctx.arc(cx + (lx * cosT - ly * sinT), cy + (lx * sinT + ly * cosT), m.sz * 0.84, 0, Math.PI * 2); ctx.fill();
        });

        // 1. Back half of Saturn's multi-band ring system (C-ring, B-ring, dark Cassini Gap, A-ring)
        const ringBands = [
            { rMul: 1.38, w: 2.0, col: 'rgba(99,102,241,0.34)' },  // Dusky C-ring
            { rMul: 1.62, w: 4.8, col: 'rgba(199,210,254,0.72)' }, // Bright B-ring
            { rMul: 1.98, w: 2.6, col: 'rgba(125,211,252,0.58)' }, // Outer A-ring past Cassini gap
            { rMul: 2.22, w: 1.4, col: 'rgba(129,140,248,0.40)' }  // Faint F-ring
        ];
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
        ringBands.forEach(rb => {
            ctx.strokeStyle = rb.col; ctx.lineWidth = rb.w;
            ctx.beginPath(); ctx.ellipse(0, 0, r * rb.rMul, r * rb.rMul * 0.185, 0, Math.PI, Math.PI * 2); ctx.stroke();
        });
        // Planet shadow cast onto back-right quadrant of rings
        ctx.strokeStyle = 'rgba(2,4,12,0.78)'; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.78, r * 1.78 * 0.185, 0, Math.PI * 1.56, Math.PI * 1.92); ctx.stroke();
        for (let p = 0; p < 16; p++) {
            const a = (p / 16) * Math.PI * 2 + now * (0.0020 + (p % 3) * 0.0004); if (Math.sin(a) >= 0) continue;
            const bm = ringBands[p % 4].rMul;
            ctx.fillStyle = p % 2 === 0 ? '#e0f2fe' : '#c7d2fe';
            ctx.beginPath(); ctx.arc(Math.cos(a) * r * bm, Math.sin(a) * r * bm * 0.185, 1.3, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        // 2. 3D Shaded Saturn Sphere (occludes back rings cleanly)
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = extra.saturnGlobe || '#1e1b4b';
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt * 0.45);
        for (let b = -3; b <= 3; b++) {
            ctx.fillStyle = b % 2 === 0 ? 'rgba(199,210,254,0.16)' : 'rgba(56,189,248,0.12)';
            ctx.fillRect(-r * 1.2, b * (r * 0.22), r * 2.4, r * 0.10);
        }
        const stormX = ((now * 0.020) % (r * 1.4)) - r * 0.7;
        ctx.fillStyle = 'rgba(224,242,254,0.52)';
        ctx.beginPath(); ctx.ellipse(stormX, -r * 0.12, r * 0.16, r * 0.07, 0, 0, Math.PI * 2); ctx.fill();
        // Soft night-side crescent shadow on bottom-right
        ctx.fillStyle = 'rgba(2,4,12,0.52)';
        ctx.beginPath(); ctx.arc(r * 0.34, r * 0.32, r * 1.04, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.restore();

        // Sunlit atmospheric limb rim + subtle cyan polar aurora
        ctx.strokeStyle = 'rgba(165,180,252,0.68)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.72, Math.PI * 1.92); ctx.stroke();
        if (showP) {
            ctx.strokeStyle = 'rgba(0,245,212,0.50)'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.ellipse(cx - Math.sin(tilt) * r * 0.84, cy - Math.cos(tilt) * r * 0.84, r * 0.30, r * 0.085, tilt, 0, Math.PI * 2); ctx.stroke();
        }

        // 3. Front half of Saturn's rings crossing cleanly in front of globe
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
        ringBands.forEach((rb, idx) => {
            ctx.strokeStyle = idx === 1 ? 'rgba(224,231,255,0.92)' : (idx === 2 ? 'rgba(125,211,252,0.76)' : rb.col);
            ctx.lineWidth = rb.w;
            ctx.beginPath(); ctx.ellipse(0, 0, r * rb.rMul, r * rb.rMul * 0.185, 0, 0, Math.PI); ctx.stroke();
        });
        for (let p = 0; p < 16; p++) {
            const a = (p / 16) * Math.PI * 2 + now * (0.0020 + (p % 3) * 0.0004); if (Math.sin(a) < 0) continue;
            const bm = ringBands[p % 4].rMul;
            ctx.fillStyle = p % 2 === 0 ? '#ffffff' : '#7dd3fc';
            ctx.beginPath(); ctx.arc(Math.cos(a) * r * bm, Math.sin(a) * r * bm * 0.185, 1.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        // Front-pass moons
        moons.forEach(m => {
            const a = now * m.spd + m.phase; if (Math.sin(a) < 0) return;
            const lx = Math.cos(a) * m.orbitRx, ly = Math.sin(a) * m.orbitRy;
            const mx = cx + (lx * cosT - ly * sinT), my = cy + (lx * sinT + ly * cosT);
            ctx.fillStyle = m.col; ctx.strokeStyle = m.rim; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(mx, my, m.sz, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });
    }

    // ---------------------------------------------------------------------
    // 12. MAGMA CALDERA (Volcanic Ash Plumes + Glowing Crater Rim + Molten Rivers + Lava Bombs)
    // ---------------------------------------------------------------------
    else if (hType === 'magma') {
        const vh = H * 0.17, vw = W * 0.25;
        stampGlow(cx, horizonY - vh, vw * 1.15, vh * 1.25, 'mag_plume', 'rgba(239,68,68,0.34)', 'rgba(249,115,22,0.10)');
        stampGlow(cx, horizonY, W * 0.52, H * 0.14, 'mag_hor', 'rgba(234,88,12,0.24)', 'rgba(127,29,29,0.06)');

        // Rising ash-plume clouds illuminated from below
        for (let a = 0; a < 4; a++) {
            const p = (now * 0.00035 + a * 0.25) % 1;
            const ax = cx + Math.sin(a * 2.3 + p * 4) * (24 + p * 36), ay = (horizonY - vh) - p * H * 0.22;
            stampGlow(ax, ay, 28 + p * 34, 18 + p * 20, 'mag_ash', 'rgba(127,29,29,0.26)', 'rgba(28,10,8,0.08)');
        }

        // Erupting parabolic magma bombs
        for (let b = 0; b < 7; b++) {
            const p = (now * 0.00085 + b * 0.143) % 1, dir = (b % 2 === 0 ? 1 : -1) * (0.35 + (b % 3) * 0.28);
            const bx = cx + dir * p * (W * 0.16), by = (horizonY - vh) - (Math.sin(p * Math.PI) * H * 0.14) + p * p * H * 0.08;
            ctx.fillStyle = p < 0.4 ? '#fef08a' : '#ef4444';
            ctx.beginPath(); ctx.arc(bx, by, (1 - p * 0.4) * 3.0, 0, Math.PI * 2); ctx.fill();
        }

        ctx.fillStyle = '#150401'; ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(cx - vw, horizonY - vh * 0.42); ctx.lineTo(cx - vw * 0.22, horizonY - vh);
        ctx.lineTo(cx, horizonY - vh * 0.87); ctx.lineTo(cx + vw * 0.22, horizonY - vh); ctx.lineTo(cx + vw, horizonY - vh * 0.42); ctx.lineTo(W, horizonY); ctx.closePath();
        ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(cx, horizonY - vh, 13 + Math.sin(now * 0.011) * 3.5, Math.PI, 0, false); ctx.fill();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx - 6, horizonY - vh * 0.9); ctx.quadraticCurveTo(cx - 24, horizonY - vh * 0.4, cx - 38, horizonY);
        ctx.moveTo(cx + 6, horizonY - vh * 0.9); ctx.quadraticCurveTo(cx + 20, horizonY - vh * 0.45, cx + 32, horizonY);
        ctx.stroke();
    }

    // ---------------------------------------------------------------------
    // 13. ASTRAL MONOLITH (ZERO White Semi-Circle Dome! Refined Celestial Astrolabe + Obsidian Obelisks)
    // ---------------------------------------------------------------------
    else if (hType === 'astral') {
        const cy = horizonY - H * 0.205, r = u * 0.080;

        // Delicate high-contrast starlight mist centered on the Astrolabe (NEVER blinding or clipped!)
        stampGlow(cx, cy, r * 2.8, r * 2.6, 'ast_mist', 'rgba(148,163,184,0.18)', 'rgba(56,189,248,0.05)');
        stampGlow(cx, horizonY, W * 0.45, H * 0.10, 'ast_hor', 'rgba(203,213,225,0.10)', 'rgba(56,189,248,0.03)');

        // Subtle astronomical star-chart arcs in deep sky
        if (showP) {
            ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(cx, horizonY + H * 0.12, u * 0.44, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
            ctx.beginPath(); ctx.arc(cx, horizonY + H * 0.12, u * 0.56, Math.PI * 1.20, Math.PI * 1.80); ctx.stroke();
        }

        // Flanking Floating Obsidian Monoliths + Delicate Constellation Ley-Lines
        for (let m = -3; m <= 3; m++) {
            if (m === 0) continue;
            const mx = cx + m * (W * 0.115), mh = 34 - Math.abs(m) * 4, fy = horizonY - 16 - Math.sin(now * 0.0024 + m) * 6;
            if (Math.abs(m) <= 2) {
                ctx.strokeStyle = 'rgba(125,211,252,0.22)'; ctx.lineWidth = 1.0;
                ctx.beginPath(); ctx.moveTo(mx, fy - mh - 7); ctx.lineTo(cx, cy); ctx.stroke();
            }
            ctx.fillStyle = '#090d16'; ctx.strokeStyle = 'rgba(226,232,240,0.72)'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(mx - 7.5, fy); ctx.lineTo(mx - 7.5, fy - mh); ctx.lineTo(mx, fy - mh - 8); ctx.lineTo(mx + 7.5, fy - mh); ctx.lineTo(mx + 7.5, fy); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#7dd3fc'; ctx.fillRect(mx - 1.3, fy - mh + 4, 2.6, mh - 10);
        }

        // Precision Sacred Celestial Astrolabe
        ctx.save(); ctx.translate(cx, cy);
        // Outer graduated degree ring
        ctx.strokeStyle = 'rgba(226,232,240,0.42)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2); ctx.stroke();
        for (let t = 0; t < 12; t++) {
            const ta = (t / 12) * Math.PI * 2 + now * 0.0004;
            ctx.beginPath(); ctx.moveTo(Math.cos(ta) * r * 1.17, Math.sin(ta) * r * 1.17); ctx.lineTo(Math.cos(ta) * r * 1.30, Math.sin(ta) * r * 1.30); ctx.stroke();
        }
        // Main silver armillary ring + inscribed star-squares
        ctx.save(); ctx.rotate(now * 0.0011);
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(226,232,240,0.78)'; ctx.lineWidth = 1.25;
        ctx.strokeRect(-r * 0.69, -r * 0.69, r * 1.38, r * 1.38);
        ctx.rotate(Math.PI * 0.25);
        ctx.strokeStyle = 'rgba(125,211,252,0.55)';
        ctx.strokeRect(-r * 0.69, -r * 0.69, r * 1.38, r * 1.38);
        ctx.restore();

        // Counter-rotating tilted celestial orbit + satellite pearls
        ctx.save(); ctx.rotate(-now * 0.0018);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.38, r * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
        const satA = now * 0.0032;
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(Math.cos(satA) * r * 1.38, Math.sin(satA) * r * 0.38, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.arc(Math.cos(satA + Math.PI) * r * 1.38, Math.sin(satA + Math.PI) * r * 0.38, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // Crisp luminous central star-pearl
        stampGlow(0, 0, r * 0.45, r * 0.45, 'ast_core', 'rgba(248,250,252,0.85)', 'rgba(125,211,252,0.22)');
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    ctx.restore();
}

function renderBiomeWeather(W, H, theme, now, dynamicWorldColor) {
    const gfx = RS.state.globalSettings.graphics, isMob = RS.state.ui.isMobileHardware;
    if (theme.weather === 'none' || theme.weather === 'cosmic' || gfx.particles <= 0.05) return;
    const pCnt = Math.floor((isMob ? 18 : 32) * gfx.particles);
    for (let r = 0; r < pCnt; r++) {
        const rxp = (r * 97 + now * (theme.weather === 'matrix' ? 0.06 : 0.42)) % W;
        const ryp = (r * 61 + now * (theme.weather === 'snow' || theme.weather === 'petals' ? 0.58 : 1.05)) % H;
        if (theme.weather === 'rain') {
            ctx.strokeStyle = 'rgba(125,211,252,0.36)'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(rxp, ryp); ctx.lineTo(rxp - 6, ryp + 16); ctx.stroke();
        } else if (theme.weather === 'matrix') {
            ctx.fillStyle = 'rgba(34,197,94,0.42)'; ctx.fillRect(rxp, ryp, 2.2, 10);
            ctx.fillStyle = '#bbf7d0'; ctx.fillRect(rxp, ryp + 9, 2.2, 2.4);
        } else if (theme.weather === 'petals') {
            const swayX = rxp + Math.sin(now * 0.004 + r) * 14;
            ctx.fillStyle = r % 2 === 0 ? 'rgba(244,114,182,0.82)' : 'rgba(251,207,232,0.82)';
            ctx.beginPath(); ctx.ellipse(swayX, ryp, 3.6, 1.8, (now * 0.003 + r) % Math.PI, 0, Math.PI * 2); ctx.fill();
        } else {
            ctx.fillStyle = theme.weather === 'snow' ? 'rgba(241,245,249,0.78)' : (theme.weather === 'embers' ? 'rgba(251,146,60,0.80)' : dynamicWorldColor);
            ctx.fillRect(rxp, theme.weather === 'embers' ? H - ryp : ryp, 2.8, 2.8);
        }
    }
}

RS.biomes = {
    invalidateBiomeCache,
    ensureCachedBiomeGradients,
    getGlowSprite,
    stampGlow,
    renderUniqueDimensionHorizon,
    renderBiomeWeather
};
})();
```

---

### File 8: `rs-render.js` (Road-Projected 3D Headlights, Zero-FBO Neon Roadster, Hazards, Garage, Radar & HUD)
```js
(() => {
'use strict';

const RS = window.RS;
const { C, BIOME_THEMES, DEFAULT_VEHICLE_CUST, REAL_LIFE_HAZARD_DIMS, ctx, rCtx, radarCanvas, garageCanvas, gCtx } = RS;
const { colorWithAlpha, getSkinChromaPalette, getEpochProgressRatio, projectX, projectY, getRigidPerspectiveScale, setTextCached, setWidthCached } = RS.util;

let radarAngle = Math.PI, lastRenderNow = performance.now();

// Multi-pass neon stroke (0 Skia GPU shadowBlur FBO allocations -> sharper neon & zero 4090 driver churn)
function strokeNeon(tCtx, color, coreWidth, bloomOn) {
    if (bloomOn) {
        tCtx.save();
        tCtx.strokeStyle = colorWithAlpha(color, 0.16);
        tCtx.lineWidth = coreWidth + 6.5;
        tCtx.stroke();
        tCtx.strokeStyle = colorWithAlpha(color, 0.34);
        tCtx.lineWidth = coreWidth + 2.8;
        tCtx.stroke();
        tCtx.restore();
    }
    tCtx.strokeStyle = color;
    tCtx.lineWidth = coreWidth;
    tCtx.stroke();
}

// =========================================================================
// TRUE 3D ASPHALT-PROJECTED HEADLIGHT CONES (FOLLOWS STEERING & ROAD CURVE, NEVER ENTERS SKY!)
// =========================================================================
function drawRoadProjectedHeadlights(W, H, horizonY, roadCurve, cust, chroma, isBoosting, now) {
    const gs = RS.state.gameState, gfx = RS.state.globalSettings.graphics;
    const zStart = 1.90;
    const zEnd = isBoosting ? 14.8 : 10.6;
    const steps = 6;
    const sheenBoost = gfx.reflections ? 1.25 : 1.0;
    const accent = chroma.isAllInOne ? chroma.primaryGlow : (cust.empColor || cust.bodySecondary || '#38bdf8');
    const aimBias = gs.egoRoll * 0.42;

    const y0 = Math.max(horizonY + 2, projectY(zStart, 0, H));
    const y1 = Math.max(horizonY + 2, projectY(zEnd, 0, H));
    if (y0 <= y1 + 2) return;

    ctx.save();
    ctx.beginPath(); ctx.rect(0, horizonY + 1, W, H - horizonY); ctx.clip();

    const drawBeamCone = (sideOffset, isCore) => {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        if (isCore) {
            g.addColorStop(0, `rgba(255,255,255,${Math.min(0.46, (isBoosting ? 0.34 : 0.26) * sheenBoost)})`);
            g.addColorStop(0.45, colorWithAlpha(accent, (isBoosting ? 0.14 : 0.09) * sheenBoost));
            g.addColorStop(1, 'transparent');
        } else {
            g.addColorStop(0, `rgba(248,250,252,${Math.min(0.32, (isBoosting ? 0.24 : 0.18) * sheenBoost)})`);
            g.addColorStop(0.32, colorWithAlpha(accent, (isBoosting ? 0.15 : 0.10) * sheenBoost));
            g.addColorStop(0.74, colorWithAlpha(accent, (isBoosting ? 0.05 : 0.03) * sheenBoost));
            g.addColorStop(1, 'transparent');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        const wNear = isCore ? 0.055 : 0.105;
        const wFar  = isCore ? 0.19  : 0.44;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps, z = zStart + (zEnd - zStart) * t;
            const halfW = wNear + (wFar - wNear) * Math.pow(t, 0.85);
            const laneC = gs.egoLaneX + sideOffset + aimBias * t;
            const x = projectX(laneC - halfW, z, W, H, roadCurve), y = Math.max(horizonY + 1, projectY(z, 0, H));
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let i = steps; i >= 0; i--) {
            const t = i / steps, z = zStart + (zEnd - zStart) * t;
            const halfW = wNear + (wFar - wNear) * Math.pow(t, 0.85);
            const laneC = gs.egoLaneX + sideOffset + aimBias * t;
            ctx.lineTo(projectX(laneC + halfW, z, W, H, roadCurve), Math.max(horizonY + 1, projectY(z, 0, H)));
        }
        ctx.closePath();
        ctx.fill();
    };

    drawBeamCone(-0.27, false);
    drawBeamCone(0.27, false);
    drawBeamCone(-0.27, true);
    drawBeamCone(0.27, true);
    ctx.restore();
}

// Garage Studio Floor-Projected Headlight Cones (stays cleanly inside the studio floor below y=26!)
function drawGarageFloorHeadlights(W, H, carCenterX, rearY, carScale, sway, cust, chroma, isBoosting) {
    const accent = chroma.isAllInOne ? chroma.primaryGlow : (cust.empColor || cust.bodySecondary || '#38bdf8');
    const originY = rearY - Math.round(48 * carScale);
    const farY = Math.max(26, originY - Math.round((isBoosting ? 58 : 48) * carScale));
    const offsetX = Math.round(21 * carScale), aimX = sway * 0.45 * carScale;

    gCtx.save();
    gCtx.beginPath(); gCtx.rect(0, 23, W, H - 23); gCtx.clip();
    [-1, 1].forEach(side => {
        const bx = carCenterX + side * offsetX;
        const g = gCtx.createLinearGradient(bx, originY, bx + aimX, farY);
        g.addColorStop(0, 'rgba(255,255,255,0.42)');
        g.addColorStop(0.32, colorWithAlpha(accent, 0.18));
        g.addColorStop(1, 'transparent');
        gCtx.fillStyle = g;
        gCtx.beginPath();
        gCtx.moveTo(bx - 3.5 * carScale, originY);
        gCtx.lineTo(bx + aimX + (side < 0 ? -15 : -8) * carScale, farY);
        gCtx.lineTo(bx + aimX + (side < 0 ? 8 : 15) * carScale, farY);
        gCtx.lineTo(bx + 3.5 * carScale, originY);
        gCtx.closePath();
        gCtx.fill();
    });
    gCtx.restore();
}

// =========================================================================
// PICKUPS & HIGH-TEXTURE HAZARDS
// =========================================================================
function renderHighTexturePickup(pk, W, H, roadCurve, now) {
    const gfx = RS.state.globalSettings.graphics;
    const zSafe = Math.max(0.55, pk.z), px = projectX(pk.lane, zSafe, W, H, roadCurve), roadY = projectY(zSafe, 0, H);
    const s = getRigidPerspectiveScale(zSafe, W, H, 'pickup'), r = 6.0 * s;
    const mainCol = pk.type === 'nitro' ? '#fbbf24' : (pk.type === 'emp' ? '#38bdf8' : '#10b981');
    if (gfx.legacyModels) {
        ctx.save(); ctx.translate(px, roadY - r * 1.4); ctx.rotate(pk.spin);
        ctx.fillStyle = mainCol; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.1, 1.4 * s);
        ctx.fillRect(-r, -r, r * 2, r * 2); ctx.strokeRect(-r, -r, r * 2, r * 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 0.35, -r * 0.35, r * 0.7, r * 0.7);
        ctx.restore(); return;
    }
    const py = roadY - r * 1.45 + (gfx.transitions ? Math.sin(now * 0.0065 + pk.spin) * 1.6 * s : 0);
    const coreCol = pk.type === 'nitro' ? '#fef08a' : (pk.type === 'emp' ? '#e0f2fe' : '#a7f3d0');
    const darkCol = pk.type === 'nitro' ? '#78350f' : (pk.type === 'emp' ? '#0c4a6e' : '#064e3b');
    const hiDet = gfx.preset === 'high' || gfx.preset === 'ultra';
    ctx.fillStyle = 'rgba(0,0,0,0.52)'; ctx.beginPath(); ctx.ellipse(px, roadY + 1.2 * s, r * 0.92, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(px, py);
    if (gfx.bloom) {
        ctx.fillStyle = colorWithAlpha(mainCol, 0.24);
        ctx.beginPath(); ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2); ctx.fill();
    }
    if (hiDet) {
        ctx.save(); ctx.rotate(-pk.spin * 0.65); ctx.strokeStyle = colorWithAlpha(mainCol, 0.53); ctx.lineWidth = Math.max(0.9, 1.05 * s);
        const ro = r * 1.14; ctx.strokeRect(-ro, -ro, ro * 2, ro * 2); ctx.restore();
    }
    ctx.rotate(pk.spin);
    ctx.fillStyle = mainCol; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.1, 1.4 * s);
    ctx.fillRect(-r, -r, r * 2, r * 2); ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = darkCol; ctx.fillRect(-r * 0.66, -r * 0.66, r * 1.32, r * 1.32);
    ctx.strokeStyle = coreCol; ctx.lineWidth = Math.max(0.8, 0.95 * s); ctx.strokeRect(-r * 0.66, -r * 0.66, r * 1.32, r * 1.32);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 0.35, -r * 0.35, r * 0.70, r * 0.70);
    ctx.restore();
}

function renderLegacyHazardModel(hz, bx, by, s, boxW, boxH, primaryCol) {
    const x1 = bx - boxW * 0.5, y2 = by, y1 = y2 - boxH, cid = hz.cls.id;
    if (cid === 0) {
        ctx.fillStyle = '#05070b'; ctx.fillRect(x1 + 1 * s, y2 - 6 * s, 4 * s, 6 * s); ctx.fillRect(x1 + boxW - 5 * s, y2 - 6 * s, 4 * s, 6 * s);
        ctx.fillStyle = '#111827'; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x1 + 2 * s, y2 - 3 * s); ctx.lineTo(x1 + 3 * s, y1 + boxH * 0.36); ctx.quadraticCurveTo(bx, y1 - 3 * s, x1 + boxW - 3 * s, y1 + boxH * 0.36); ctx.lineTo(x1 + boxW - 2 * s, y2 - 3 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = primaryCol; ctx.fillRect(x1 + 3 * s, y1 + boxH * 0.48, boxW - 6 * s, boxH * 0.40); ctx.fillStyle = '#ff1e42'; ctx.fillRect(x1 + 4 * s, y2 - 7 * s, 5 * s, 3 * s); ctx.fillRect(x1 + boxW - 9 * s, y2 - 7 * s, 5 * s, 3 * s);
    } else if (cid === 1) {
        ctx.fillStyle = '#05070b'; ctx.fillRect(x1, y2 - 7 * s, 5 * s, 7 * s); ctx.fillRect(x1 + boxW - 5 * s, y2 - 7 * s, 5 * s, 7 * s);
        ctx.fillStyle = hz.cls.roof; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x1 + 1 * s, y2 - 2 * s); ctx.lineTo(x1 + 1 * s, y1 + 3 * s); ctx.lineTo(x1 + 4 * s, y1); ctx.lineTo(x1 + boxW - 4 * s, y1); ctx.lineTo(x1 + boxW - 1 * s, y1 + 3 * s); ctx.lineTo(x1 + boxW - 1 * s, y2 - 2 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = primaryCol; ctx.fillRect(x1 + 3 * s, y1 + boxH * 0.22, boxW - 6 * s, boxH * 0.62); ctx.fillStyle = '#09101d'; ctx.fillRect(x1 + 4 * s, y1 + boxH * 0.26, boxW - 8 * s, boxH * 0.22); ctx.fillStyle = '#ff1e42'; ctx.fillRect(x1 + 3 * s, y2 - 6 * s, 6 * s, 3 * s); ctx.fillRect(x1 + boxW - 9 * s, y2 - 6 * s, 6 * s, 3 * s);
    } else if (cid === 2) {
        ctx.fillStyle = '#05070b'; ctx.fillRect(x1, y2 - 6 * s, 4.5 * s, 6 * s); ctx.fillRect(x1 + boxW - 4.5 * s, y2 - 6 * s, 4.5 * s, 6 * s);
        ctx.fillStyle = hz.cls.roof; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx, y1); ctx.quadraticCurveTo(x1 + 4 * s, y1 + 2 * s, x1 + 2 * s, y1 + boxH * 0.36); ctx.lineTo(x1, y2 - 2 * s); ctx.lineTo(x1 + boxW, y2 - 2 * s); ctx.lineTo(x1 + boxW - 2 * s, y1 + boxH * 0.36); ctx.quadraticCurveTo(x1 + boxW - 4 * s, y1 + 2 * s, bx, y1); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.moveTo(bx, y1 + 5 * s); ctx.lineTo(x1 + 5 * s, y1 + boxH * 0.44); ctx.lineTo(x1 + boxW - 5 * s, y1 + boxH * 0.44); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff1e42'; ctx.fillRect(x1 + 3.5 * s, y2 - 7.5 * s, 7 * s, 3 * s); ctx.fillRect(x1 + boxW - 10.5 * s, y2 - 7.5 * s, 7 * s, 3 * s);
    } else if (cid === 3) {
        ctx.fillStyle = '#05070b'; ctx.fillRect(bx - 3 * s, y2 - 9 * s, 6 * s, 9 * s); ctx.fillStyle = hz.cls.roof; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx - 6 * s, y2 - 3 * s); ctx.lineTo(bx - 7 * s, y1 + boxH * 0.44); ctx.lineTo(bx, y1 + 2 * s); ctx.lineTo(bx + 7 * s, y1 + boxH * 0.44); ctx.lineTo(bx + 6 * s, y2 - 3 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(bx, y1 + 6 * s, 4.2 * s, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff1e42'; ctx.fillRect(bx - 3 * s, y2 - 8 * s, 6 * s, 3 * s);
    } else if (cid === 4) {
        ctx.fillStyle = '#0f172a'; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, y1 + 4.5 * s, 4.2 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = primaryCol; ctx.fillRect(bx - 5 * s, y1 + 9.5 * s, 10 * s, 9.5 * s); ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(bx - 2.5 * s, y1 + 19 * s); ctx.lineTo(bx - 3.5 * s, y2); ctx.moveTo(bx + 2.5 * s, y1 + 19 * s); ctx.lineTo(bx + 3.5 * s, y2); ctx.stroke();
    } else if (cid === 5) {
        ctx.fillStyle = hz.cls.roof; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.5; ctx.fillRect(x1 + 4 * s, y1 + 9 * s, boxW - 8 * s, 9 * s); ctx.strokeRect(x1 + 4 * s, y1 + 9 * s, boxW - 8 * s, 9 * s); ctx.fillStyle = primaryCol; ctx.fillRect(x1 + 4 * s, y1 + 18 * s, 3 * s, 7 * s); ctx.fillRect(x1 + boxW - 7 * s, y1 + 18 * s, 3 * s, 7 * s);
    } else if (cid === 6) {
        ctx.fillStyle = '#05070c'; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(bx, y2 - 6 * s, boxW * 0.45, 5 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
        ctx.fillStyle = hz.cls.roof; ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.5; ctx.fillRect(x1, y2 - 11 * s, boxW, 9 * s); ctx.strokeRect(x1, y2 - 11 * s, boxW, 9 * s);
    }
}

function renderHighTextureDistinctHazard(hz, zSafe, W, H, roadCurve, dynamicWorldColor, isCosmic250, cosmicHue, now) {
    const gfx = RS.state.globalSettings.graphics;
    const bx = projectX(hz.lane, zSafe, W, H, roadCurve), by = projectY(zSafe, 0, H);
    const cid = hz.cls.id, s = getRigidPerspectiveScale(zSafe, W, H, cid);
    const dims = gfx.legacyModels ? { w: 25, h: 23 } : (REAL_LIFE_HAZARD_DIMS[cid] || { w: 24, h: 21 });
    const boxW = dims.w * s, boxH = dims.h * s, x1 = bx - boxW * 0.5, y2 = by, y1 = y2 - boxH;
    const tierCol = hz.rFinal >= 0.85 ? '#ef4444' : (hz.rFinal >= 0.65 ? '#f97316' : (hz.rFinal >= 0.35 ? '#f59e0b' : dynamicWorldColor));
    ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.beginPath(); ctx.ellipse(bx, y2 + 1.8 * s, boxW * 0.50, 3.0 * s, 0, 0, Math.PI * 2); ctx.fill();

    if (gfx.legacyModels) {
        renderLegacyHazardModel(hz, bx, by, s * 0.84, boxW, boxH, isCosmic250 ? `hsl(${(cosmicHue + cid * 45) % 360},90%,58%)` : hz.cls.color);
    } else {
        const highDetail = gfx.preset === 'high' || gfx.preset === 'ultra', ms = s * 0.84, pal = hz.palette || {};
        ctx.save(); ctx.translate(bx, y2); ctx.scale(ms, ms);
        if (cid === 0) {
            ctx.fillStyle = '#05070b'; ctx.fillRect(-10.5, -6, 3.2, 6); ctx.fillRect(7.3, -6, 3.2, 6); ctx.fillRect(-1.8, -5, 3.6, 5.5);
            ctx.fillStyle = pal.bodyBot; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-10, -14.5, 20, 12.5, 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = pal.bodyTop; ctx.fillRect(-9.2, -14, 18.4, 5.5);
            ctx.fillStyle = pal.roof; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(-8.8, -21.5); ctx.quadraticCurveTo(0, -26, 8.8, -21.5); ctx.lineTo(10, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = pal.glass; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(-7.6, -20.8, 15.2, 6.2, 1.5); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, -20.8); ctx.lineTo(0, -14.6); ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -8.5, 2.2, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ff1e42'; ctx.fillRect(-8.5, -9, 3, 2.2); ctx.fillRect(5.5, -9, 3, 2.2);
        } else if (cid === 1) {
            if (hz.subType === 'bus') {
                ctx.fillStyle = '#05070b'; ctx.fillRect(-15.5, -7, 4.2, 7); ctx.fillRect(11.3, -7, 4.2, 7);
                ctx.fillStyle = pal.body; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.roundRect(-15.5, -32.5, 31, 30.5, 3.5); ctx.fill(); ctx.stroke();
                if (highDetail) { ctx.fillStyle = pal.top; ctx.fillRect(-14.5, -31.5, 29, 6); }
                ctx.fillStyle = '#050811'; ctx.fillRect(-11.5, -30.5, 23, 3.5); ctx.fillStyle = '#fde047'; ctx.fillRect(-8.5, -29.4, 17, 1.4);
                ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.roundRect(-13.5, -26, 27, 10.5, 2); ctx.fill();
                if (highDetail) { ctx.fillStyle = '#e0f2fe'; ctx.fillRect(-12.5, -25.2, 25, 2.2); }
                ctx.fillStyle = pal.stripe; ctx.fillRect(-14.8, -14, 29.6, 2.5); ctx.fillStyle = '#090d16'; ctx.fillRect(-8.5, -10, 17, 5);
                ctx.fillStyle = '#ffffff'; ctx.fillRect(-13.8, -9, 4, 2.8); ctx.fillRect(9.8, -9, 4, 2.8); ctx.fillStyle = '#fbbf24'; ctx.fillRect(-13.8, -5.5, 3, 2); ctx.fillRect(10.8, -5.5, 3, 2);
            } else {
                ctx.fillStyle = '#05070b'; ctx.fillRect(-16, -7.5, 4.5, 7.5); ctx.fillRect(11.5, -7.5, 4.5, 7.5);
                ctx.fillStyle = pal.cargo; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-16.5, -34, 33, 19, 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#fde047'; [-10, -5, 0, 5, 10].forEach(lx => ctx.fillRect(lx - 1.1, -33, 2.2, 1.8));
                ctx.fillStyle = pal.cab; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(-14, -26, 28, 24, 3); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#7dd3fc'; ctx.fillRect(-12, -23.5, 11, 7); ctx.fillRect(1, -23.5, 11, 7);
                ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.roundRect(-8, -14.5, 16, 9.5, 1.5); ctx.fill(); ctx.stroke();
                for (let g = -5; g <= 5; g += 2.5) { ctx.beginPath(); ctx.moveTo(g, -14); ctx.lineTo(g, -5.5); ctx.stroke(); }
                ctx.fillStyle = '#fef08a'; ctx.fillRect(-13, -11.5, 3.8, 3.2); ctx.fillRect(9.2, -11.5, 3.8, 3.2);
            }
        } else if (cid === 2) {
            ctx.fillStyle = '#05070b'; ctx.beginPath(); ctx.roundRect(-14, -6.5, 4, 6.5, 1.5); ctx.roundRect(10, -6.5, 4, 6.5, 1.5); ctx.fill();
            ctx.fillStyle = pal.top; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(-13, -2); ctx.quadraticCurveTo(-14.5, -8.5, -12, -13.5); ctx.lineTo(-8, -21.5); ctx.quadraticCurveTo(0, -23.5, 8, -21.5); ctx.lineTo(12, -13.5); ctx.quadraticCurveTo(14.5, -8.5, 13, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = pal.bot; ctx.fillRect(-12.2, -11, 24.4, 8); ctx.fillStyle = pal.canopy; ctx.beginPath(); ctx.moveTo(-6.8, -20); ctx.quadraticCurveTo(0, -21.4, 6.8, -20); ctx.lineTo(9.4, -13.2); ctx.quadraticCurveTo(0, -12, -9.4, -13.2); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#05070c'; ctx.beginPath(); ctx.roundRect(-11, -7.2, 22, 4.8, 2); ctx.fill(); ctx.fillStyle = '#ff1e42'; ctx.fillRect(-10.2, -6.5, 6.2, 2.5); ctx.fillRect(4, -6.5, 6.2, 2.5); ctx.fillStyle = pal.trim; ctx.fillRect(-2.4, -6, 4.8, 1.6);
        } else if (cid === 3) {
            ctx.fillStyle = '#05070b'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(-2.8, -10, 5.6, 10, 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#0f172a'; ctx.fillRect(-6.8, -15, 3, 7); ctx.fillRect(3.8, -15, 3, 7); ctx.fillStyle = pal.main; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -4.5); ctx.lineTo(-6.2, -13.5); ctx.lineTo(-4.4, -20.5); ctx.lineTo(4.4, -20.5); ctx.lineTo(6.2, -13.5); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-8.5, -18.5); ctx.lineTo(8.5, -18.5); ctx.stroke(); ctx.fillStyle = '#0f172a'; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, -22.5, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = pal.visor; ctx.fillRect(-2.8, -23.4, 5.6, 2.2); ctx.fillStyle = '#fef08a'; ctx.fillRect(-4.2, -13.5, 2.6, 2.2); ctx.fillRect(1.6, -13.5, 2.6, 2.2);
        } else if (cid === 4) {
            const runCycle = now * 0.015 + (hz.phase || 0), swing = Math.sin(runCycle), bob = Math.abs(Math.cos(runCycle)) * 1.6; ctx.translate(0, -bob);
            const ll = swing > 0 ? swing * 4.0 : swing * 1.2, rl = swing < 0 ? -swing * 4.0 : -swing * 1.2;
            ctx.lineCap = 'round'; ctx.lineWidth = 2.8; ctx.strokeStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(-2.5, -10); ctx.lineTo(-3.0, -2.2 - ll); ctx.moveTo(2.5, -10); ctx.lineTo(3.0, -2.2 - rl); ctx.stroke();
            ctx.fillStyle = pal.trim; ctx.beginPath(); ctx.arc(-3.0, -1.6 - ll, 1.7, 0, Math.PI * 2); ctx.arc(3.0, -1.6 - rl, 1.7, 0, Math.PI * 2); ctx.fill();
            const laY = -13 + swing * 3.0, raY = -13 - swing * 3.0; ctx.strokeStyle = pal.top; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-4.4, -18.5); ctx.lineTo(-7.0, laY); ctx.moveTo(4.4, -18.5); ctx.lineTo(7.0, raY); ctx.stroke();
            ctx.fillStyle = pal.skin; ctx.beginPath(); ctx.arc(-7.0, laY, 1.3, 0, Math.PI * 2); ctx.arc(7.0, raY, 1.3, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = pal.top; ctx.strokeStyle = pal.trim; ctx.lineWidth = 1.3;
            if (hz.subType === 'girl') { ctx.beginPath(); ctx.moveTo(-4.2, -19.5); ctx.lineTo(4.2, -19.5); ctx.lineTo(3.5, -13); ctx.lineTo(-3.5, -13); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = pal.trim; ctx.beginPath(); ctx.moveTo(-3.8, -13.2); ctx.lineTo(3.8, -13.2); ctx.lineTo(5.8, -8.8); ctx.lineTo(-5.8, -8.8); ctx.closePath(); ctx.fill(); }
            else { ctx.beginPath(); ctx.roundRect(-4.8, -19.5, 9.6, 9.8, 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = pal.trim; ctx.fillRect(-4.2, -16.2, 8.4, 1.8); }
            ctx.fillStyle = pal.skin; ctx.beginPath(); ctx.arc(0, -23.5, 3.8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = pal.hair;
            if (hz.subType === 'girl') { ctx.beginPath(); ctx.ellipse(3.5 + swing * 0.9, -23.8, 3.0, 1.6, 0.35, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(0, -24.6, 3.9, Math.PI * 0.95, Math.PI * 0.05, false); ctx.fill(); }
            else { ctx.beginPath(); ctx.arc(0, -24.8, 4.0, Math.PI, 0, false); ctx.lineTo(3.2, -27.6); ctx.lineTo(0, -26.5); ctx.lineTo(-3.2, -27.6); ctx.closePath(); ctx.fill(); }
            ctx.fillStyle = '#0f172a'; ctx.fillRect(-1.8, -23.8, 1.1, 1.3); ctx.fillRect(0.7, -23.8, 1.1, 1.3);
        } else if (cid === 5) {
            const runCycle = now * 0.020 + (hz.phase || 0), stride = Math.sin(runCycle), bounce = Math.abs(Math.cos(runCycle)) * 1.4; ctx.translate(0, -bounce);
            const tailSway = Math.sin(runCycle * 1.6) * 4.2; ctx.strokeStyle = pal.coat; ctx.lineCap = 'round'; ctx.lineWidth = hz.subType === 'cat' ? 2.2 : 2.8; ctx.beginPath(); ctx.moveTo(0, -15.5); ctx.quadraticCurveTo(tailSway * 0.6, -20, tailSway, -23.2); ctx.stroke();
            ctx.fillStyle = pal.dark; ctx.strokeStyle = pal.outline; ctx.lineWidth = 1.0; ctx.beginPath(); ctx.ellipse(0, -13.2, 6.8, 4.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            const hl = stride < 0 ? -stride * 3.6 : 0, hr = stride > 0 ? stride * 3.6 : 0; ctx.strokeStyle = pal.dark; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-6.2, -11.5); ctx.lineTo(-6.6, -3.2 - hl); ctx.moveTo(6.2, -11.5); ctx.lineTo(6.6, -3.2 - hr); ctx.stroke();
            ctx.fillStyle = pal.coat; ctx.strokeStyle = pal.outline; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, -9.8, 5.8, 4.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = pal.belly; ctx.beginPath(); ctx.ellipse(0, -9.2, 3.4, 3.0, 0, 0, Math.PI * 2); ctx.fill();
            const fl = stride > 0 ? stride * 3.8 : 0, fr = stride < 0 ? -stride * 3.8 : 0; ctx.strokeStyle = pal.coat; ctx.lineWidth = 2.7; ctx.beginPath(); ctx.moveTo(-3.1, -8.0); ctx.lineTo(-3.2, -1.0 - fl); ctx.moveTo(3.1, -8.0); ctx.lineTo(3.2, -1.0 - fr); ctx.stroke();
            if (hz.subType === 'dog') {
                ctx.strokeStyle = pal.collar; ctx.lineWidth = 2.1; ctx.beginPath(); ctx.moveTo(-4.4, -12.6); ctx.quadraticCurveTo(0, -11.0, 4.4, -12.6); ctx.stroke();
                ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.ellipse(-4.8, -16.8 + stride * 0.6, 2.0, 3.6, 0.32, 0, Math.PI * 2); ctx.ellipse(4.8, -16.8 - stride * 0.6, 2.0, 3.6, -0.32, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = pal.coat; ctx.strokeStyle = pal.outline; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(0, -16.5, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = pal.belly; ctx.beginPath(); ctx.ellipse(0, -14.8, 2.6, 2.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(0, -15.4, 1.2, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-1.8, -17.5, 1.05, 0, Math.PI * 2); ctx.arc(1.8, -17.5, 1.05, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#090d16'; ctx.beginPath(); ctx.arc(-1.8, -17.5, 0.5, 0, Math.PI * 2); ctx.arc(1.8, -17.5, 0.5, 0, Math.PI * 2); ctx.fill();
            } else {
                ctx.fillStyle = pal.coat; ctx.strokeStyle = pal.outline; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-4.4, -17.8); ctx.lineTo(-5.4, -22.6); ctx.lineTo(-1.4, -19.8); ctx.moveTo(4.4, -17.8); ctx.lineTo(5.4, -22.6); ctx.lineTo(1.4, -19.8); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.moveTo(-3.9, -18.2); ctx.lineTo(-4.6, -21.4); ctx.lineTo(-2.0, -19.5); ctx.moveTo(3.9, -18.2); ctx.lineTo(4.6, -21.4); ctx.lineTo(2.0, -19.5); ctx.closePath(); ctx.fill();
                ctx.fillStyle = pal.coat; ctx.beginPath(); ctx.arc(0, -16.4, 4.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = pal.eye; ctx.beginPath(); ctx.ellipse(-1.8, -17.0, 1.15, 0.85, -0.18, 0, Math.PI * 2); ctx.ellipse(1.8, -17.0, 1.15, 0.85, 0.18, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(0, -15.2, 0.85, 0, Math.PI * 2); ctx.fill();
            }
        } else if (cid === 6) {
            ctx.fillStyle = '#334155'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-12.5, -5); ctx.lineTo(-9, -9.8); ctx.lineTo(-2, -11); ctx.lineTo(6.5, -10.2); ctx.lineTo(12.5, -6); ctx.lineTo(10, -1.2); ctx.lineTo(1.5, -0.4); ctx.lineTo(-8.5, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#020617'; ctx.beginPath(); ctx.ellipse(0, -5.2, 9.2, 3.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.ellipse(-1, -4.8, 5.5, 1.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#f97316'; ctx.fillRect(-11.5, -11.5, 3.2, 2.2); ctx.fillRect(8.3, -11.5, 3.2, 2.2);
        } else {
            const isY = hz.variantIdx === 0; ctx.fillStyle = isY ? '#090d16' : '#334155'; ctx.strokeStyle = isY ? '#fde047' : '#cbd5e1'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(-15.5, -1.2); ctx.quadraticCurveTo(-14, -9.8, -11, -9.8); ctx.lineTo(11, -9.8); ctx.quadraticCurveTo(14, -9.8, 15.5, -1.2); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = isY ? '#facc15' : '#ffffff'; for (let c = -2; c <= 2; c++) { const sx = c * 5.2; ctx.beginPath(); ctx.moveTo(sx - 1.8, -1.8); ctx.lineTo(sx - 0.2, -9.0); ctx.lineTo(sx + 2.2, -9.0); ctx.lineTo(sx + 0.6, -1.8); ctx.closePath(); ctx.fill(); }
            ctx.fillStyle = '#ef4444'; ctx.fillRect(-13.5, -4.5, 2.5, 1.8); ctx.fillRect(11, -4.5, 2.5, 1.8);
        }
        ctx.restore();
    }

    if (gfx.hudBoxes) {
        ctx.strokeStyle = tierCol; ctx.lineWidth = hz.rFinal >= 0.65 ? 1.8 : 1.2; ctx.strokeRect(x1 - 2, y1 - 2, boxW + 4, boxH + 4);
        if (hz.z < 34) {
            const label = `${hz.cls.name} ${hz.z.toFixed(1)}m | DGI ${hz.dgi}`, ew = label.length * 6.0 + 8;
            ctx.fillStyle = 'rgba(9,11,16,0.88)'; ctx.fillRect(bx - ew * 0.5, y1 - 17, ew, 13);
            ctx.fillStyle = tierCol; ctx.fillText(label, bx - ew * 0.5 + 4, y1 - 7);
        }
    }
}

// =========================================================================
// HYPER-ROADSTER CHASSIS (ZERO shadowBlur FBOs — CRISP MULTI-PASS NEON + COMPACT LED EMITTERS)
// =========================================================================
function drawRoadsterVehicle(tCtx, carCenterX, rearY, halfW, carH, hoodLeadX, cust, isBoosting, isBraking, now, allowBloom, rollRad = 0, isGarageMode = false) {
    const gs = RS.state.gameState, gfx = RS.state.globalSettings.graphics;
    const u = Math.max(0.4, halfW / 54), L_HW = 54, L_CH = 52;
    const lHoodX = Math.max(-6.5, Math.min(6.5, hoodLeadX / u));
    const skin = cust.nitroSkin || 'standard', chroma = getSkinChromaPalette(skin, cust, now);
    const borderGlowCol = chroma.primaryGlow, secGlowCol = chroma.secondaryGlow, tertGlowCol = chroma.tertiaryGlow || secGlowCol;
    const primary = cust.bodyPrimary || '#1e293b', boostCol = cust.boostColor || '#fbbf24', voidHue = (now * 0.16) % 360;

    const ringPulse = 1.0 + Math.sin(now * (isBoosting ? 0.018 : 0.007)) * (isBoosting ? 0.15 : 0.075);
    const ringR = L_HW * (isBoosting ? 1.64 : 1.38) * ringPulse;
    const ringRY = Math.max(7.5, L_HW * (isBoosting ? 0.28 : 0.235)) * ringPulse;
    const ringPrimaryCol = chroma.isAllInOne ? chroma.empPrimary : boostCol;
    const ringSecCol = chroma.isAllInOne ? secGlowCol : borderGlowCol;

    tCtx.save();
    tCtx.translate(carCenterX, rearY);
    tCtx.scale(u, u);

    if (!isGarageMode && gs.running && gs.slowMoTimer > 0) {
        const pProg = 1 - (gs.slowMoTimer / 0.42), pR = L_HW * (1.2 + pProg * 1.45);
        tCtx.save(); tCtx.globalAlpha = Math.max(0, 1 - pProg) * 0.85; tCtx.strokeStyle = '#00f5d4'; tCtx.lineWidth = 3.0 * (1 - pProg * 0.5);
        tCtx.beginPath(); tCtx.ellipse(0, -L_CH * 0.35, pR, pR * 0.38, 0, 0, Math.PI * 2); tCtx.stroke(); tCtx.restore();
    }

    const ugR = Math.max(10, L_HW * (isBoosting ? 1.68 : 1.40));
    const ug = tCtx.createRadialGradient(0, 3, 3, 0, 3, ugR);
    ug.addColorStop(0, chroma.underglow);
    ug.addColorStop(0.65, colorWithAlpha(isBoosting ? ringPrimaryCol : ringSecCol, isBoosting ? 0.28 : 0.15));
    ug.addColorStop(1, 'transparent');
    tCtx.fillStyle = ug;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ugR, Math.max(9, L_HW * (isBoosting ? 0.29 : 0.24)), 0, 0, Math.PI * 2); tCtx.fill();

    if (gfx.reflections) {
        tCtx.save();
        tCtx.globalAlpha = isBraking ? 0.36 : (isBoosting ? 0.42 : 0.22);
        tCtx.fillStyle = isBraking ? '#ff1e42' : (isBoosting ? ringPrimaryCol : chroma.tailColor);
        tCtx.beginPath(); tCtx.ellipse(-L_HW * 0.46, 6, 15, 4.5, 0, 0, Math.PI * 2); tCtx.ellipse(L_HW * 0.46, 6, 15, 4.5, 0, 0, Math.PI * 2); tCtx.fill();
        tCtx.restore();
    }

    // Overdrive Chassis Halo Rings (Multi-pass zero-FBO glow)
    tCtx.save();
    tCtx.globalAlpha = isBoosting ? 0.94 : 0.72;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ringR, ringRY, 0, 0, Math.PI * 2);
    strokeNeon(tCtx, ringPrimaryCol, isBoosting ? 2.6 : 1.9, allowBloom);

    if (isBoosting) {
        tCtx.strokeStyle = chroma.isAllInOne ? tertGlowCol : '#ffffff'; tCtx.globalAlpha = 0.62; tCtx.lineWidth = 1.6;
        tCtx.beginPath(); tCtx.ellipse(0, 3, ringR * 1.15, ringRY * 1.15, 0, 0, Math.PI * 2); tCtx.stroke();
    }
    const arcSpeed = isBoosting ? 0.015 : 0.0065, arcStart1 = now * arcSpeed, arcStart2 = -now * (arcSpeed * 0.85) + Math.PI;
    tCtx.strokeStyle = chroma.isAllInOne ? secGlowCol : '#ffffff'; tCtx.globalAlpha = isBoosting ? 0.88 : 0.64; tCtx.lineWidth = isBoosting ? 2.1 : 1.5;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ringR * 0.85, ringRY * 0.85, 0, arcStart1, arcStart1 + 2.05); tCtx.stroke();
    tCtx.strokeStyle = chroma.isAllInOne ? tertGlowCol : ringSecCol; tCtx.globalAlpha = isBoosting ? 0.82 : 0.55; tCtx.lineWidth = isBoosting ? 1.8 : 1.3;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ringR * 0.68, ringRY * 0.68, 0, arcStart2, arcStart2 + 2.25); tCtx.stroke();
    const nodeCount = isBoosting ? 4 : 2;
    for (let n = 0; n < nodeCount; n++) {
        const na = arcStart1 * 1.15 + (n / nodeCount) * Math.PI * 2;
        tCtx.fillStyle = n % 2 === 0 ? '#ffffff' : ringPrimaryCol; tCtx.globalAlpha = isBoosting ? 0.95 : 0.78;
        tCtx.beginPath(); tCtx.arc(Math.cos(na) * ringR, 3 + Math.sin(na) * ringRY, isBoosting ? 2.6 : 1.9, 0, Math.PI * 2); tCtx.fill();
    }
    tCtx.restore();

    tCtx.fillStyle = 'rgba(0,0,0,0.80)';
    tCtx.beginPath(); tCtx.ellipse(0, 3, L_HW * 0.98, 6, 0, 0, Math.PI * 2); tCtx.fill();

    const vibActive = isBoosting && (isGarageMode || !gs.paused);
    const vibX = vibActive ? (Math.sin(now * 0.135) * 2.2 + Math.cos(now * 0.188) * 1.35) : 0;
    const vibY = vibActive ? (Math.sin(now * 0.028) * 2.0 + Math.cos(now * 0.148) * 1.45) : 0;
    const vibRoll = vibActive ? (Math.sin(now * 0.095) * 0.020) : 0;

    tCtx.save();
    tCtx.translate(vibX, vibY);
    tCtx.rotate((rollRad * 0.45) + vibRoll);

    const diffuserBotY = 0, fasciaTopY = -Math.round(L_CH * 0.34), shoulderY = -Math.round(L_CH * 0.56), roofTopY = -L_CH;
    const shoulderHalfW = Math.round(L_HW * 0.96), roofHalfW = Math.round(L_HW * 0.56), hoodHalfW = Math.round(L_HW * 0.44);

    // Wide rear slick tires
    const tireW = Math.max(9, Math.round(L_HW * 0.26)), tireH = Math.max(13, Math.round(L_CH * 0.36));
    tCtx.fillStyle = '#04060a'; tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.53); tCtx.lineWidth = 1.3;
    tCtx.beginPath(); tCtx.roundRect(-L_HW - 2, diffuserBotY - tireH + 3, tireW, tireH, 3); tCtx.roundRect(L_HW - tireW + 2, diffuserBotY - tireH + 3, tireW, tireH, 3); tCtx.fill(); tCtx.stroke();

    // Sculpted Widebody Chassis (Multi-pass crisp neon edge — zero shadowBlur FBOs!)
    const bodyGrad = tCtx.createLinearGradient(-L_HW * 0.5, roofTopY, L_HW * 0.5, diffuserBotY);
    if (chroma.isAllInOne) { bodyGrad.addColorStop(0, '#0a0f1c'); bodyGrad.addColorStop(0.32, chroma.bodyTint); bodyGrad.addColorStop(0.66, chroma.bodyMidTint); bodyGrad.addColorStop(1, '#070a12'); }
    else { bodyGrad.addColorStop(0, primary); bodyGrad.addColorStop(0.45, chroma.bodyTint); bodyGrad.addColorStop(1, '#080c15'); }
    tCtx.fillStyle = bodyGrad;
    tCtx.beginPath();
    tCtx.moveTo(-L_HW + 2, diffuserBotY - 3);
    tCtx.quadraticCurveTo(-L_HW - 4, fasciaTopY + 4, -shoulderHalfW, shoulderY);
    tCtx.quadraticCurveTo(lHoodX * 0.5 - roofHalfW * 1.12, roofTopY + Math.round(L_CH * 0.18), lHoodX - hoodHalfW, roofTopY + 3);
    tCtx.quadraticCurveTo(lHoodX, roofTopY - 3, lHoodX + hoodHalfW, roofTopY + 3);
    tCtx.quadraticCurveTo(lHoodX * 0.5 + roofHalfW * 1.12, roofTopY + Math.round(L_CH * 0.18), shoulderHalfW, shoulderY);
    tCtx.quadraticCurveTo(L_HW + 4, fasciaTopY + 4, L_HW - 2, diffuserBotY - 3);
    tCtx.closePath();
    tCtx.fill();
    strokeNeon(tCtx, borderGlowCol, chroma.isAllInOne ? 2.3 : 2.15, allowBloom);

    // Compact Front Fender LED Headlight Projector Lenses (matching the 3D road-projected beams!)
    const beamTint = chroma.isAllInOne ? chroma.primaryGlow : (cust.empColor || cust.bodySecondary || '#38bdf8');
    tCtx.save();
    tCtx.fillStyle = '#ffffff'; tCtx.strokeStyle = beamTint; tCtx.lineWidth = 1.1;
    tCtx.beginPath();
    tCtx.moveTo(lHoodX - hoodHalfW + 0.8, roofTopY + 4.2); tCtx.lineTo(lHoodX - hoodHalfW + 8.5, roofTopY + 1.5); tCtx.lineTo(lHoodX - hoodHalfW + 7.2, roofTopY + 4.8); tCtx.closePath();
    tCtx.moveTo(lHoodX + hoodHalfW - 0.8, roofTopY + 4.2); tCtx.lineTo(lHoodX + hoodHalfW - 8.5, roofTopY + 1.5); tCtx.lineTo(lHoodX + hoodHalfW - 7.2, roofTopY + 4.8); tCtx.closePath();
    tCtx.fill(); tCtx.stroke();
    tCtx.restore();

    if (skin === 'void_chroma') {
        tCtx.save(); tCtx.strokeStyle = `hsla(${(voidHue + 180) % 360},100%,70%,0.62)`; tCtx.lineWidth = 1.45;
        tCtx.beginPath(); tCtx.ellipse(0, shoulderY + 4, L_HW * 1.06, L_CH * 0.40, Math.sin(now * 0.0025) * 0.08, 0, Math.PI * 2); tCtx.stroke(); tCtx.restore();
    } else if (skin === 'aether_helix') {
        tCtx.strokeStyle = secGlowCol; tCtx.lineWidth = 1.35;
        tCtx.beginPath(); tCtx.moveTo(-shoulderHalfW * 0.88, shoulderY + 1); tCtx.lineTo(lHoodX * 0.5 - roofHalfW * 0.72, roofTopY + 10); tCtx.moveTo(shoulderHalfW * 0.88, shoulderY + 1); tCtx.lineTo(lHoodX * 0.5 + roofHalfW * 0.72, roofTopY + 10); tCtx.stroke();
    } else if (skin === 'solar_crown') {
        tCtx.strokeStyle = '#fef08a'; tCtx.lineWidth = 1.35;
        tCtx.beginPath(); tCtx.moveTo(-L_HW * 0.74, fasciaTopY - 2); tCtx.lineTo(0, shoulderY - 3); tCtx.lineTo(L_HW * 0.74, fasciaTopY - 2); tCtx.stroke();
    } else if (skin === 'chrono_arc') {
        tCtx.strokeStyle = secGlowCol; tCtx.lineWidth = 1.3; const px = Math.sin(now * 0.007) * 3;
        tCtx.beginPath(); tCtx.moveTo(-shoulderHalfW * 0.72, shoulderY + 2); tCtx.lineTo(-L_HW * 0.35 + px, fasciaTopY - 1); tCtx.moveTo(shoulderHalfW * 0.72, shoulderY + 2); tCtx.lineTo(L_HW * 0.35 - px, fasciaTopY - 1); tCtx.stroke();
    } else {
        tCtx.save(); tCtx.globalAlpha = 0.24 + Math.abs(Math.sin(now * 0.003)) * 0.32; tCtx.strokeStyle = secGlowCol; tCtx.lineWidth = 1.2;
        tCtx.beginPath(); tCtx.moveTo(-shoulderHalfW * 0.78, shoulderY + 2); tCtx.lineTo(lHoodX * 0.35, roofTopY + L_CH * 0.26); tCtx.lineTo(shoulderHalfW * 0.78, shoulderY + 2); tCtx.stroke(); tCtx.restore();
    }

    // Aero mirrors
    tCtx.fillStyle = primary; tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 1.25;
    const mirrorY = shoulderY - Math.round(L_CH * 0.16), mCX = Math.round(lHoodX * 0.45);
    tCtx.beginPath();
    tCtx.moveTo(mCX - roofHalfW * 1.10, mirrorY); tCtx.lineTo(mCX - roofHalfW * 1.28, mirrorY - 2); tCtx.lineTo(mCX - roofHalfW * 1.18, mirrorY + 3); tCtx.closePath();
    tCtx.moveTo(mCX + roofHalfW * 1.10, mirrorY); tCtx.lineTo(mCX + roofHalfW * 1.28, mirrorY - 2); tCtx.lineTo(mCX + roofHalfW * 1.18, mirrorY + 3); tCtx.closePath();
    tCtx.fill(); tCtx.stroke();

    // Panoramic Cockpit Canopy
    const glassGrad = tCtx.createLinearGradient(0, roofTopY + 2, 0, shoulderY + 4);
    glassGrad.addColorStop(0, chroma.canopyTop); glassGrad.addColorStop(0.55, chroma.canopyMid); glassGrad.addColorStop(1, '#060911');
    tCtx.fillStyle = glassGrad; tCtx.strokeStyle = chroma.isAllInOne ? secGlowCol : colorWithAlpha(borderGlowCol, 0.67); tCtx.lineWidth = 1.35;
    tCtx.beginPath();
    tCtx.moveTo(lHoodX - hoodHalfW * 0.82, roofTopY + 4); tCtx.quadraticCurveTo(lHoodX, roofTopY + 1, lHoodX + hoodHalfW * 0.82, roofTopY + 4);
    tCtx.lineTo(roofHalfW * 0.76, shoulderY + 2); tCtx.quadraticCurveTo(0, shoulderY + 5, -roofHalfW * 0.76, shoulderY + 2); tCtx.closePath(); tCtx.fill(); tCtx.stroke();

    tCtx.strokeStyle = 'rgba(255,255,255,0.36)'; tCtx.lineWidth = 1.1;
    tCtx.beginPath(); tCtx.moveTo(lHoodX * 0.55 - roofHalfW * 0.68, roofTopY + Math.round(L_CH * 0.18)); tCtx.quadraticCurveTo(lHoodX * 0.55, roofTopY + Math.round(L_CH * 0.15), lHoodX * 0.55 + roofHalfW * 0.68, roofTopY + Math.round(L_CH * 0.18)); tCtx.stroke();

    // Shoulder Creases & Active Aero Rear Wing
    tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.73); tCtx.lineWidth = 1.3;
    tCtx.beginPath(); tCtx.moveTo(-shoulderHalfW + 2, shoulderY); tCtx.quadraticCurveTo(-L_HW * 0.68, fasciaTopY - 4, -L_HW * 0.42, fasciaTopY); tCtx.moveTo(shoulderHalfW - 2, shoulderY); tCtx.quadraticCurveTo(L_HW * 0.68, fasciaTopY - 4, L_HW * 0.42, fasciaTopY); tCtx.stroke();

    const wingLift = isBraking ? 6 : (isBoosting ? 4.5 : 0.8), wingY = fasciaTopY - 2 - wingLift, wingW = Math.round(shoulderHalfW * 0.94);
    tCtx.fillStyle = '#070b14'; tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 1.6;
    tCtx.beginPath(); tCtx.moveTo(-wingW, wingY + 2); tCtx.quadraticCurveTo(0, wingY - 2, wingW, wingY + 2); tCtx.lineTo(wingW - 3, wingY + 5); tCtx.quadraticCurveTo(0, wingY + 2, -wingW + 3, wingY + 5); tCtx.closePath(); tCtx.fill(); tCtx.stroke();

    // Carbon Rear Fascia + Blazing Taillight Blades (multi-pass halo — 0 shadowBlur FBO!)
    const fasciaW = Math.round(L_HW * 0.90), fasciaH = Math.max(10, diffuserBotY - fasciaTopY - 3);
    tCtx.fillStyle = '#05070e'; tCtx.strokeStyle = chroma.isAllInOne ? secGlowCol : '#1e293b'; tCtx.lineWidth = 1.25;
    tCtx.beginPath(); tCtx.roundRect(-fasciaW, fasciaTopY, fasciaW * 2, fasciaH, 4); tCtx.fill(); tCtx.stroke();

    const tailCol = isBraking ? '#ff1e42' : chroma.tailColor, bladeW = Math.round(fasciaW * 0.42), bladeY = fasciaTopY + 2;
    if (allowBloom) {
        tCtx.fillStyle = colorWithAlpha(tailCol, isBraking ? 0.36 : 0.24);
        tCtx.beginPath(); tCtx.roundRect(-fasciaW + 1, bladeY - 2.2, bladeW + 4, 8, 3); tCtx.roundRect(fasciaW - bladeW - 5, bladeY - 2.2, bladeW + 4, 8, 3); tCtx.fill();
    }
    tCtx.fillStyle = tailCol;
    tCtx.beginPath(); tCtx.roundRect(-fasciaW + 3, bladeY, bladeW, 3.5, 2); tCtx.roundRect(fasciaW - bladeW - 3, bladeY, bladeW, 3.5, 2); tCtx.roundRect(-4, bladeY + 0.5, 8, 2.5, 1); tCtx.fill();

    const diffY = diffuserBotY - 8;
    tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.53); tCtx.lineWidth = 1.25;
    tCtx.beginPath(); [-0.55, -0.25, 0.25, 0.55].forEach(r => { const sx = Math.round(fasciaW * r); tCtx.moveTo(sx, diffY); tCtx.lineTo(sx, diffuserBotY - 2); }); tCtx.stroke();

    const leftNozX = Math.round(-fasciaW * 0.36), rightNozX = Math.round(fasciaW * 0.36);
    tCtx.fillStyle = '#090d16'; tCtx.strokeStyle = isBoosting ? (chroma.isAllInOne ? borderGlowCol : boostCol) : borderGlowCol; tCtx.lineWidth = 1.45;
    tCtx.beginPath(); tCtx.roundRect(leftNozX - 6, diffY + 1, 12, 4.5, 2); tCtx.roundRect(rightNozX - 6, diffY + 1, 12, 4.5, 2); tCtx.roundRect(-8, diffY + 1, 16, 5, 2); tCtx.fill(); tCtx.stroke();

    // Exhaust Idle vs 5 Signature Afterburners
    if (!isBoosting) {
        tCtx.save(); tCtx.globalAlpha = 0.65 + Math.sin(now * 0.03) * 0.25; tCtx.fillStyle = ringPrimaryCol;
        tCtx.beginPath(); tCtx.ellipse(leftNozX, diffY + 3.5, 3.5, 1.4, 0, 0, Math.PI * 2); tCtx.ellipse(rightNozX, diffY + 3.5, 3.5, 1.4, 0, 0, Math.PI * 2); tCtx.ellipse(0, diffY + 3.6, 5.0, 1.6, 0, 0, Math.PI * 2); tCtx.fill(); tCtx.restore();
    } else {
        const pulse = Math.sin(now * 0.042);
        const flameLen = 20 + pulse * 4.2 + (vibActive ? Math.sin(now * 0.19) * 3.0 : 0);

        if (skin === 'void_chroma') {
            const c1 = `hsl(${voidHue},100%,60%)`, c2 = `hsl(${(voidHue + 95) % 360},100%,64%)`, c3 = `hsl(${(voidHue + 205) % 360},100%,66%)`, c4 = `hsl(${(voidHue + 300) % 360},100%,72%)`;
            for (let r = 0; r < 3; r++) {
                const prog = (now * 0.0048 + r * 0.333) % 1, ry = diffuserBotY + 3 + prog * flameLen * 1.65, rx = (9 + prog * 16) * (1 - prog * 0.25);
                tCtx.save(); tCtx.globalAlpha = (1 - prog) * 0.85; tCtx.strokeStyle = `hsl(${(voidHue + r * 110) % 360},100%,66%)`; tCtx.lineWidth = 2.2 - prog * 1.1;
                tCtx.beginPath(); tCtx.ellipse(0, ry, rx, rx * 0.26, 0, 0, Math.PI * 2); tCtx.stroke(); tCtx.restore();
            }
            for (let side = -1; side <= 1; side += 2) {
                const nx = side < 0 ? leftNozX : rightNozX, gOut = tCtx.createLinearGradient(nx, diffuserBotY - 2, nx, diffuserBotY + flameLen * 1.38);
                gOut.addColorStop(0, '#ffffff'); gOut.addColorStop(0.28, side < 0 ? c1 : c3); gOut.addColorStop(0.70, c2); gOut.addColorStop(1, 'transparent');
                tCtx.fillStyle = gOut; const sway = Math.sin(now * 0.032 + side) * 3.0;
                tCtx.beginPath(); tCtx.moveTo(nx - 6, diffuserBotY - 2); tCtx.quadraticCurveTo(nx - 2 + sway, diffuserBotY + flameLen * 0.65, nx + sway * 1.4, diffuserBotY + flameLen * 1.35); tCtx.quadraticCurveTo(nx + 4 + sway, diffuserBotY + flameLen * 0.65, nx + 6, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            }
            const gMid = tCtx.createLinearGradient(0, diffuserBotY - 2, 0, diffuserBotY + flameLen * 1.85);
            gMid.addColorStop(0, '#ffffff'); gMid.addColorStop(0.20, c4); gMid.addColorStop(0.55, c1); gMid.addColorStop(0.85, c3); gMid.addColorStop(1, 'transparent');
            tCtx.fillStyle = gMid;
            tCtx.beginPath(); tCtx.moveTo(-11, diffuserBotY - 2); tCtx.quadraticCurveTo(-12.5, diffuserBotY + flameLen * 0.55, 0, diffuserBotY + flameLen * 1.85); tCtx.quadraticCurveTo(12.5, diffuserBotY + flameLen * 0.55, 11, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            tCtx.fillStyle = '#ffffff'; tCtx.beginPath(); tCtx.moveTo(-5, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.22); tCtx.lineTo(5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            for (let d = 0; d < 4; d++) {
                const dy = diffuserBotY + 4 + d * (flameLen * 0.34), dw = 7.2 - d * 1.35;
                tCtx.fillStyle = d === 0 ? '#ffffff' : `hsl(${(voidHue + d * 80) % 360},100%,74%)`;
                tCtx.beginPath(); tCtx.moveTo(0, dy - 3.2); tCtx.lineTo(dw, dy); tCtx.lineTo(0, dy + 4.5); tCtx.lineTo(-dw, dy); tCtx.closePath(); tCtx.fill();
            }
            tCtx.save(); tCtx.translate(0, diffuserBotY + 3);
            tCtx.fillStyle = '#03000a'; tCtx.beginPath(); tCtx.ellipse(0, 0, 6.8, 3.0, 0, 0, Math.PI * 2); tCtx.fill();
            for (let arc = 0; arc < 2; arc++) { const a0 = now * 0.014 + arc * Math.PI; tCtx.strokeStyle = arc === 0 ? c1 : c2; tCtx.lineWidth = 2.0; tCtx.beginPath(); tCtx.ellipse(0, 0, 10, 4.1, 0, a0, a0 + 2.1); tCtx.stroke(); }
            tCtx.restore();
            tCtx.strokeStyle = '#ffffff'; tCtx.lineWidth = 1.35;
            for (let w = -1; w <= 1; w += 2) {
                tCtx.beginPath(); tCtx.moveTo(w * 9, diffuserBotY); tCtx.lineTo(w * 13 + Math.sin(now * 0.055 + w * 3) * 6, diffuserBotY + flameLen * 0.48); tCtx.lineTo(w * 5 + Math.cos(now * 0.048 + w * 5) * 7, diffuserBotY + flameLen * 1.08); tCtx.stroke();
            }
            for (let sp = 0; sp < 6; sp++) {
                const p = (now * 0.0052 + sp * 0.166) % 1, sx = Math.sin(sp * 2.4 + now * 0.01) * (5 + p * 15), sy = diffuserBotY + 3 + p * flameLen * 1.7;
                tCtx.fillStyle = `hsl(${(voidHue + sp * 60) % 360},100%,76%)`; tCtx.fillRect(sx - 1.5, sy - 1.5, 3 * (1 - p * 0.5), 5 * (1 - p * 0.4));
            }
        } else if (skin === 'aether_helix') {
            for (const nx of [leftNozX, rightNozX]) {
                for (let strand = 0; strand < 2; strand++) {
                    tCtx.strokeStyle = strand === 0 ? borderGlowCol : secGlowCol; tCtx.lineWidth = 2.3; tCtx.beginPath();
                    for (let t = 0; t <= 1; t += 0.14) { const y = diffuserBotY - 1 + t * flameLen * 1.42, x = nx + Math.sin(now * 0.030 + t * 9.5 + strand * Math.PI) * (5.0 * (1 - t * 0.42)); if (t === 0) tCtx.moveTo(x, y); else tCtx.lineTo(x, y); }
                    tCtx.stroke();
                }
            }
            const gA = tCtx.createLinearGradient(0, diffuserBotY - 2, 0, diffuserBotY + flameLen * 1.55);
            gA.addColorStop(0, '#ffffff'); gA.addColorStop(0.35, borderGlowCol); gA.addColorStop(0.75, secGlowCol); gA.addColorStop(1, 'transparent');
            tCtx.fillStyle = gA; tCtx.beginPath(); tCtx.moveTo(-7.5, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.58); tCtx.lineTo(7.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            tCtx.fillStyle = '#ffffff'; tCtx.beginPath(); tCtx.moveTo(-3.4, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.05); tCtx.lineTo(3.4, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            for (let c = 0; c < 5; c++) { const p = (now * 0.0046 + c * 0.2) % 1, cxp = Math.cos(c * 2.1 + now * 0.012) * (9 + p * 8), cyp = diffuserBotY + 3 + p * flameLen * 1.45, sz = 3.0 * (1 - p * 0.5); tCtx.fillStyle = c % 2 === 0 ? '#e0f2fe' : secGlowCol; tCtx.beginPath(); tCtx.moveTo(cxp, cyp - sz); tCtx.lineTo(cxp + sz, cyp); tCtx.lineTo(cxp, cyp + sz); tCtx.lineTo(cxp - sz, cyp); tCtx.closePath(); tCtx.fill(); }
        } else if (skin === 'solar_crown') {
            for (let side = -1; side <= 1; side += 2) {
                tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 2.3; tCtx.beginPath(); tCtx.moveTo(side * 6, diffuserBotY); tCtx.quadraticCurveTo(side * (fasciaW * 0.72), diffuserBotY + flameLen * 0.45, side * (fasciaW * 0.46), diffuserBotY + flameLen * 1.18); tCtx.stroke();
                const nx = side < 0 ? leftNozX : rightNozX, gS = tCtx.createLinearGradient(nx, diffuserBotY - 2, nx, diffuserBotY + flameLen * 1.25);
                gS.addColorStop(0, '#fef9c3'); gS.addColorStop(0.4, borderGlowCol); gS.addColorStop(1, 'transparent');
                tCtx.fillStyle = gS; tCtx.beginPath(); tCtx.moveTo(nx - 5.5, diffuserBotY - 2); tCtx.lineTo(nx, diffuserBotY + flameLen * 1.25); tCtx.lineTo(nx + 5.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            }
            const gC = tCtx.createLinearGradient(0, diffuserBotY - 2, 0, diffuserBotY + flameLen * 1.62);
            gC.addColorStop(0, '#ffffff'); gC.addColorStop(0.35, borderGlowCol); gC.addColorStop(0.75, secGlowCol); gC.addColorStop(1, 'transparent');
            tCtx.fillStyle = gC; tCtx.beginPath(); tCtx.moveTo(-8.5, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.62); tCtx.lineTo(8.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            for (let d = 0; d < 4; d++) { const dy = diffuserBotY + 3 + d * (flameLen * 0.34), dw = 7.2 - d * 1.45; tCtx.fillStyle = d === 0 ? '#ffffff' : (d === 1 ? '#fef08a' : (d === 2 ? borderGlowCol : secGlowCol)); tCtx.beginPath(); tCtx.moveTo(0, dy - 3.3); tCtx.lineTo(dw, dy); tCtx.lineTo(0, dy + 4.3); tCtx.lineTo(-dw, dy); tCtx.closePath(); tCtx.fill(); }
            for (let e = 0; e < 5; e++) { const p = (now * 0.005 + e * 0.2) % 1; tCtx.fillStyle = e % 2 === 0 ? '#fef08a' : '#f97316'; tCtx.beginPath(); tCtx.arc(Math.sin(e * 3.1 + now * 0.015) * (13 * p + 4), diffuserBotY + 3 + p * flameLen * 1.5, 2.0 * (1 - p * 0.5), 0, Math.PI * 2); tCtx.fill(); }
        } else if (skin === 'chrono_arc') {
            const gCh = tCtx.createLinearGradient(0, diffuserBotY - 2, 0, diffuserBotY + flameLen * 1.55);
            gCh.addColorStop(0, '#ecfdf5'); gCh.addColorStop(0.32, borderGlowCol); gCh.addColorStop(0.72, secGlowCol); gCh.addColorStop(1, 'transparent');
            tCtx.fillStyle = gCh; tCtx.beginPath(); tCtx.moveTo(-7.5, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.55); tCtx.lineTo(7.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            for (const nx of [leftNozX, rightNozX]) { tCtx.fillStyle = secGlowCol; tCtx.beginPath(); tCtx.moveTo(nx - 4.2, diffuserBotY - 2); tCtx.lineTo(nx, diffuserBotY + flameLen * 1.05); tCtx.lineTo(nx + 4.2, diffuserBotY - 2); tCtx.closePath(); tCtx.fill(); }
            for (let r = 0; r < 4; r++) {
                const prog = (now * 0.0052 + r * 0.25) % 1, ry = diffuserBotY + 3 + prog * flameLen * 1.48, rx = 11 * (1 - prog * 0.38);
                tCtx.save(); tCtx.globalAlpha = 1 - prog * 0.78; tCtx.strokeStyle = r % 2 === 0 ? '#a7f3d0' : borderGlowCol; tCtx.lineWidth = 1.8;
                tCtx.beginPath(); tCtx.ellipse(0, ry, rx, 2.7, 0, 0, Math.PI * 2); tCtx.stroke();
                const tickA = now * 0.012 + r * 1.4; tCtx.fillStyle = '#ffffff'; tCtx.beginPath(); tCtx.arc(Math.cos(tickA) * rx, ry + Math.sin(tickA) * 2.7, 1.7, 0, Math.PI * 2); tCtx.fill(); tCtx.restore();
            }
            tCtx.strokeStyle = '#d1fae5'; tCtx.lineWidth = 1.4;
            tCtx.beginPath(); tCtx.moveTo(leftNozX, diffuserBotY + 4); tCtx.lineTo(leftNozX * 0.5, diffuserBotY + 8 + Math.sin(now * 0.06) * 4); tCtx.lineTo(0, diffuserBotY + 6); tCtx.lineTo(rightNozX * 0.5, diffuserBotY + 8 + Math.cos(now * 0.06) * 4); tCtx.lineTo(rightNozX, diffuserBotY + 4); tCtx.stroke();
        } else {
            for (const nx of [leftNozX, rightNozX]) {
                const gSide = tCtx.createLinearGradient(nx, diffuserBotY - 2, nx, diffuserBotY + flameLen * 1.18);
                gSide.addColorStop(0, '#ffffff'); gSide.addColorStop(0.30, boostCol); gSide.addColorStop(0.78, borderGlowCol); gSide.addColorStop(1, 'transparent');
                tCtx.fillStyle = gSide;
                tCtx.beginPath(); tCtx.moveTo(nx - 5.5, diffuserBotY - 2); tCtx.quadraticCurveTo(nx - 4, diffuserBotY + flameLen * 0.5, nx, diffuserBotY + flameLen * 1.18); tCtx.quadraticCurveTo(nx + 4, diffuserBotY + flameLen * 0.5, nx + 5.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            }
            const gBase = tCtx.createLinearGradient(0, diffuserBotY - 2, 0, diffuserBotY + flameLen * 1.52);
            gBase.addColorStop(0, '#ffffff'); gBase.addColorStop(0.28, boostCol); gBase.addColorStop(0.72, borderGlowCol); gBase.addColorStop(1, 'transparent');
            tCtx.fillStyle = gBase;
            tCtx.beginPath(); tCtx.moveTo(-8.5, diffuserBotY - 2); tCtx.quadraticCurveTo(-9, diffuserBotY + flameLen * 0.5, 0, diffuserBotY + flameLen * 1.52); tCtx.quadraticCurveTo(9, diffuserBotY + flameLen * 0.5, 8.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            tCtx.fillStyle = '#f0f9ff';
            tCtx.beginPath(); tCtx.moveTo(-4.2, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.02); tCtx.lineTo(4.2, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            for (let r = 0; r < 3; r++) {
                const prog = (now * 0.005 + r * 0.333) % 1, ry = diffuserBotY + 3 + prog * flameLen * 1.38, rx = 9.5 * (1 - prog * 0.38);
                tCtx.save(); tCtx.globalAlpha = (1 - prog) * 0.78; tCtx.strokeStyle = r === 0 ? '#ffffff' : boostCol; tCtx.lineWidth = 1.6;
                tCtx.beginPath(); tCtx.ellipse(0, ry, rx, 2.3, 0, 0, Math.PI * 2); tCtx.stroke(); tCtx.restore();
            }
            for (let sp = 0; sp < 5; sp++) {
                const p = (now * 0.0052 + sp * 0.2) % 1, sx = Math.sin(sp * 2.9 + now * 0.012) * (6 + p * 12), sy = diffuserBotY + 3 + p * flameLen * 1.48;
                tCtx.fillStyle = sp % 2 === 0 ? '#ffffff' : boostCol; tCtx.fillRect(sx - 1.2, sy - 1.2, 2.4 * (1 - p * 0.4), 4.2 * (1 - p * 0.4));
            }
        }
    }

    tCtx.restore();
    tCtx.restore();
}

// =========================================================================
// MAIN SCENE RENDERER, GARAGE PREVIEW, HUD & RADAR
// =========================================================================
function renderSceneFrame(now) {
    const dtRender = Math.min(0.05, Math.max(0.001, (now - lastRenderNow) / 1000));
    lastRenderNow = now;

    const gs = RS.state.gameState, ui = RS.state.ui, gfx = RS.state.globalSettings.graphics;
    const isMob = ui.isMobileHardware;
    const W = gs.viewW, H = gs.viewH;
    const theme = BIOME_THEMES[RS.state.biomeIdx] || BIOME_THEMES[0];
    const isCosmic250 = Boolean(theme.isEpoch250Special || (gs.running && gs.epoch === 250));
    const horizonY = H * 0.42;
    const cust = RS.state.activeAccount ? RS.state.activeAccount.custom : DEFAULT_VEHICLE_CUST;

    // Freeze scene visual time smoothly while game is paused (garage still animates live!)
    const sceneNow = (gs.running && gs.paused) ? (ui.renderFrozenNow || now) : (ui.renderFrozenNow = now);
    const chroma = getSkinChromaPalette(cust.nitroSkin, cust, sceneNow);
    const activeDist = gs.running ? gs.distanceM : ui.menuCruiseDist;

    const grads = RS.biomes.ensureCachedBiomeGradients(W, H, horizonY, theme);
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    if (gs.screenShake > 0 && gfx.shake && !gs.paused) ctx.translate((Math.random() - 0.5) * gs.screenShake, (Math.random() - 0.5) * gs.screenShake);

    ctx.fillStyle = grads.sky; ctx.fillRect(0, 0, W, H);
    const cosmicHue = (sceneNow * 0.08) % 360, dynamicWorldColor = isCosmic250 ? `hsl(${cosmicHue},95%,62%)` : theme.curb;

    const starCount = Math.min(gs.stars.length, Math.floor((isMob ? 42 : 68) * gfx.particles));
    const streakLen = (gfx.speedLines || isCosmic250 || (gs.running && gs.boosting)) ? 5.2 : 1.5;
    for (let i = 0; i < starCount; i++) {
        const st = gs.stars[i], sx = ((st.x * W - activeDist * st.sp) % W + W) % W;
        ctx.fillStyle = isCosmic250 ? st.col : (i % 3 === 0 ? theme.curb : '#e2e8f0');
        ctx.fillRect(sx, st.y * H, st.s * streakLen, st.s * 0.95);
    }

    RS.biomes.renderUniqueDimensionHorizon(W, H, horizonY, theme, sceneNow, dynamicWorldColor, cosmicHue);
    ctx.fillStyle = theme.roadDark; ctx.fillRect(0, horizonY, W, H - horizonY);

    const roadCurve = Math.sin(activeDist * 0.012) * 0.65;
    const totalSlices = gfx.roadSlices || (isMob ? 26 : 36), sliceStep = 55.0 / totalSlices;

    ctx.fillStyle = theme.roadLight;
    ctx.beginPath();
    for (let i = totalSlices; i >= 1; i--) {
        const zN = 0.55 + (i - 1) * sliceStep, zF = 0.55 + i * sliceStep;
        if ((Math.floor((activeDist + zN) / 3.2) & 1) !== 0) continue;
        const yN = projectY(zN, 0, H), yF = i === totalSlices ? horizonY : projectY(zF, 0, H);
        ctx.moveTo(projectX(-2.6, zF, W, H, roadCurve), yF); ctx.lineTo(projectX(2.6, zF, W, H, roadCurve), yF);
        ctx.lineTo(projectX(2.6, zN, W, H, roadCurve), yN); ctx.lineTo(projectX(-2.6, zN, W, H, roadCurve), yN);
        ctx.closePath();
    }
    ctx.fill();

    ctx.strokeStyle = dynamicWorldColor; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = totalSlices; i >= 1; i--) {
        const zN = 0.55 + (i - 1) * sliceStep, zF = 0.55 + i * sliceStep;
        if ((Math.floor((activeDist + zN) / 3.2) & 1) !== 0) continue;
        const yN = projectY(zN, 0, H), yF = i === totalSlices ? horizonY : projectY(zF, 0, H);
        ctx.moveTo(projectX(-2.6, zF, W, H, roadCurve), yF); ctx.lineTo(projectX(-2.6, zN, W, H, roadCurve), yN);
        ctx.moveTo(projectX(2.6, zF, W, H, roadCurve), yF); ctx.lineTo(projectX(2.6, zN, W, H, roadCurve), yN);
    }
    ctx.stroke();

    ctx.strokeStyle = colorWithAlpha(dynamicWorldColor, 0.53); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(W, horizonY); ctx.stroke();

    ctx.strokeStyle = colorWithAlpha(dynamicWorldColor, 0.34); ctx.lineWidth = 1.2; ctx.beginPath();
    const divSteps = isMob ? 14 : 18, divStepM = 48.0 / divSteps;
    for (let l = 0; l < 4; l++) {
        const dl = -1.5 + l;
        for (let s = 0; s < divSteps; s += 2) { const z1 = 0.65 + s * divStepM, z2 = z1 + divStepM * 0.75; ctx.moveTo(projectX(dl, z1, W, H, roadCurve), projectY(z1, 0, H)); ctx.lineTo(projectX(dl, z2, W, H, roadCurve), projectY(z2, 0, H)); }
    }
    ctx.stroke();

    const cSteps = isMob ? 14 : 20, cStepM = 42.0 / cSteps;
    ctx.fillStyle = chroma.railFill; ctx.beginPath();
    for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xL = projectX(gs.egoLaneX - 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xL, y); else ctx.lineTo(xL, y); }
    for (let s = cSteps; s >= 0; s--) { const z = 0.58 + s * cStepM; ctx.lineTo(projectX(gs.egoLaneX + 0.46, z, W, H, roadCurve), projectY(z, 0, H)); }
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = chroma.railColor; ctx.lineWidth = chroma.isAllInOne ? 2.4 : 2.1; ctx.beginPath();
    for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xL = projectX(gs.egoLaneX - 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xL, y); else ctx.lineTo(xL, y); }
    for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xR = projectX(gs.egoLaneX + 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xR, y); else ctx.lineTo(xR, y); }
    ctx.stroke();

    // True 3D road-projected LED Matrix headlight beams ON the asphalt ahead of the car (never entering the sky!)
    const isCarBoosting = Boolean(gs.running && gs.boosting);
    drawRoadProjectedHeadlights(W, H, horizonY, roadCurve, cust, chroma, isCarBoosting, sceneNow);

    if (gs.running) {
        for (let i = gs.pickups.length - 1; i >= 0; i--) renderHighTexturePickup(gs.pickups[i], W, H, roadCurve, sceneNow);
        gs.hazards.sort((a, b) => b.z - a.z);
        ctx.font = "bold 10px 'JetBrains Mono',monospace";
        for (let i = 0; i < gs.hazards.length; i++) renderHighTextureDistinctHazard(gs.hazards[i], Math.max(0.55, gs.hazards[i].z), W, H, roadCurve, dynamicWorldColor, isCosmic250, cosmicHue, sceneNow);
    }

    for (let i = gs.empFX.length - 1; i >= 0; i--) {
        const fx = gs.empFX[i];
        if (!gs.paused) fx.life -= dtRender * 1.65;
        if (fx.life <= 0) { gs.empFX.splice(i, 1); continue; }
        const prog = 1 - fx.life, bx = projectX(fx.lane, fx.z, W, H, roadCurve), by = projectY(fx.z, 0, H) - prog * 18;
        const s = getRigidPerspectiveScale(fx.z, W, H, fx.cls.id), dims = gfx.legacyModels ? { w: 25, h: 23 } : (REAL_LIFE_HAZARD_DIMS[fx.cls.id] || { w: 24, h: 21 });
        const boxW = dims.w * s * (1 + prog * 0.35), boxH = dims.h * s * (1 - prog * 0.25);

        ctx.save(); ctx.globalAlpha = Math.max(0, fx.life * 0.32); ctx.fillStyle = fx.empCol;
        const beamW = Math.max(2.5, boxW * 0.32 * fx.life); ctx.fillRect(bx - beamW * 0.5, by - boxH * 2.2, beamW, boxH * 2.2);
        ctx.globalAlpha = Math.max(0, fx.life); ctx.strokeStyle = prog < 0.35 ? '#ffffff' : fx.empCol; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(bx, by - boxH * 0.35, boxW * (0.55 + prog * 0.95), boxH * (0.32 + prog * 0.55), 0, 0, Math.PI * 2); ctx.stroke();
        const slCnt = isMob ? 4 : 6, slH = boxH / slCnt;
        for (let sl = 0; sl < slCnt; sl++) { const jit = (sl % 2 === 0 ? 1 : -1) * prog * 13 * s; ctx.fillStyle = sl % 2 === 0 ? fx.empCol : (fx.empSec || fx.mainCol || chroma.railColor); ctx.fillRect(bx - boxW * 0.46 + jit, by - boxH + sl * slH, boxW * 0.92, slH * 0.58); }
        for (let k = 0; k < fx.shards.length; k++) { const sh = fx.shards[k], sz = sh.sz * s * fx.life; ctx.fillStyle = sh.col; ctx.fillRect(bx + sh.vx * prog * s - sz * 0.5, (by - boxH * 0.5) + sh.vy * prog * s - sz * 0.5, sz, sz); }
        ctx.restore();
    }

    const zR = 1.34, rx = projectX(gs.egoLaneX, zR, W, H, roadCurve), fx = projectX(gs.egoLaneX, 2.25, W, H, roadCurve);
    const halfW = Math.round(((H * 0.85) / zR) * C.EGO_HALF_LANE_W * C.LANE_WIDTH_M * 0.24 * 0.86);
    const carH = Math.round(halfW * (52 / 54)), u = Math.max(0.4, halfW / 54);
    const sway = Math.sin(sceneNow * 0.0024) * 7;
    const carCenterX = Math.round(rx + sway * 0.45 * u), rearY = Math.round(projectY(zR, 0, H));
    const hoodLeadPx = (fx - rx) * 0.22 + (gs.egoRoll * 16 + sway * 0.20) * u;
    const rollTotal = gs.egoRoll + sway * 0.008;
    const invulnFlicker = gs.invulnTimer > 0 && Math.floor(sceneNow / 60) % 2 === 0;

    ctx.save();
    if (invulnFlicker) ctx.globalAlpha = 0.55;
    drawRoadsterVehicle(ctx, carCenterX, rearY, halfW, carH, hoodLeadPx, cust, isCarBoosting, gs.running && gs.braking, sceneNow, gfx.bloom, rollTotal, false);
    ctx.restore();

    if (isCarBoosting && gfx.speedLines) {
        ctx.save(); ctx.strokeStyle = chroma.primaryGlow; ctx.globalAlpha = 0.28; ctx.lineWidth = 1.6;
        const lineCnt = isMob ? 8 : 14;
        for (let i = 0; i < lineCnt; i++) {
            const ang = (i / lineCnt) * Math.PI * 2 + (sceneNow * 0.0015);
            const rIn = Math.min(W, H) * (0.34 + ((sceneNow * 0.003 + i * 0.17) % 0.14)), rOut = Math.max(W, H) * 0.72;
            ctx.beginPath(); ctx.moveTo(W * 0.5 + Math.cos(ang) * rIn, H * 0.45 + Math.sin(ang) * rIn); ctx.lineTo(W * 0.5 + Math.cos(ang) * rOut, H * 0.45 + Math.sin(ang) * rOut); ctx.stroke();
        }
        ctx.restore();
    }

    if (gs.empWaveRadius > 0) {
        const maxEmpR = Math.hypot(W, H) * 0.95, ox = carCenterX, oy = rearY - carH * 0.45, r1 = gs.empWaveRadius, fade = Math.max(0.12, 1 - (r1 / maxEmpR));
        const anim = gfx.transitions ? 1 : 0.25;
        ctx.save(); ctx.globalAlpha = fade;
        if (gs.empFlashAlpha > 0) { ctx.fillStyle = chroma.empFlash; if (!chroma.isAllInOne) ctx.globalAlpha = gs.empFlashAlpha * 0.22; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = fade; }
        ctx.beginPath(); ctx.ellipse(ox, oy, r1, r1 * 0.44, 0, 0, Math.PI * 2); strokeNeon(ctx, chroma.empPrimary, 5.2, gfx.bloom);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.ellipse(ox, oy, r1 * 0.72, r1 * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = chroma.empSecondary; ctx.lineWidth = 3.0; ctx.beginPath(); ctx.arc(ox, oy, r1 * 0.85, 0, Math.PI * 2); ctx.stroke();
        const arcCount = isMob ? 6 : 10; ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.8; ctx.beginPath();
        for (let a = 0; a < arcCount; a++) {
            const ba = (a / arcCount) * Math.PI * 2 + sceneNow * 0.008 * anim, j1 = Math.sin(sceneNow * 0.03 * anim + a * 4.1) * 0.14, j2 = Math.cos(sceneNow * 0.04 * anim + a * 2.7) * 0.14;
            ctx.moveTo(ox + Math.cos(ba) * r1 * 0.25, oy + Math.sin(ba) * r1 * 0.25 * 0.48); ctx.lineTo(ox + Math.cos(ba + j1) * r1 * 0.62, oy + Math.sin(ba + j1) * r1 * 0.62 * 0.48); ctx.lineTo(ox + Math.cos(ba + j2) * r1 * 0.96, oy + Math.sin(ba + j2) * r1 * 0.96 * 0.48);
        }
        ctx.stroke(); ctx.restore();
    }

    RS.biomes.renderBiomeWeather(W, H, theme, sceneNow, dynamicWorldColor);

    for (let i = 0; i < gs.FloatingTexts.length; i++) {
        const ft = gs.FloatingTexts[i]; ctx.save(); ctx.globalAlpha = Math.max(0, ft.life);
        ctx.font = "800 13px 'JetBrains Mono',monospace"; ctx.textAlign = 'center'; ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y); ctx.restore();
    }
    ctx.restore();

    if (gCtx && document.getElementById('pauseSettingsModal').style.display === 'flex' && ui.currentSettingsTab === 'garage') renderGaragePreview(now, dtRender, cust);
}

function syncGarageCanvasResolution() {
    if (!garageCanvas || !gCtx) return;
    const rect = garageCanvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.round(rect.width || 560)), cssH = Math.max(100, Math.round(rect.height || 168));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetW = Math.round(cssW * dpr), targetH = Math.round(cssH * dpr);
    if (garageCanvas.width !== targetW || garageCanvas.height !== targetH) { garageCanvas.width = targetW; garageCanvas.height = targetH; }
    gCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    garageCanvas._cssW = cssW; garageCanvas._cssH = cssH;
}

function renderGaragePreview(now, dtRender, cust) {
    syncGarageCanvasResolution();
    const ui = RS.state.ui, W = garageCanvas._cssW || 560, H = garageCanvas._cssH || 168;
    gCtx.fillStyle = '#050810'; gCtx.fillRect(0, 0, W, H);
    const chroma = getSkinChromaPalette(cust.nitroSkin, cust, now), scrollOff = (now * 0.08) % 20;
    gCtx.strokeStyle = chroma.isAllInOne ? chroma.railFill : colorWithAlpha(chroma.railColor, 0.20); gCtx.lineWidth = 1;
    for (let x = 20; x < W; x += 28) { gCtx.beginPath(); gCtx.moveTo(W * 0.5 + (x - W * 0.5) * 0.30, 22); gCtx.lineTo(x, H); gCtx.stroke(); }
    for (let y = 28 + scrollOff; y < H; y += 20) { gCtx.beginPath(); gCtx.moveTo(0, y); gCtx.lineTo(W, y); gCtx.stroke(); }

    gCtx.fillStyle = chroma.railFill; gCtx.beginPath(); gCtx.moveTo(W * 0.5 - 38, 22); gCtx.lineTo(W * 0.5 + 38, 22); gCtx.lineTo(W * 0.5 + 112, H); gCtx.lineTo(W * 0.5 - 112, H); gCtx.closePath(); gCtx.fill();
    gCtx.strokeStyle = chroma.railColor; gCtx.lineWidth = 2; gCtx.beginPath(); gCtx.moveTo(W * 0.5 - 38, 22); gCtx.lineTo(W * 0.5 - 112, H); gCtx.moveTo(W * 0.5 + 38, 22); gCtx.lineTo(W * 0.5 + 112, H); gCtx.stroke();

    const sway = Math.sin(now * 0.0024) * 7, carScale = Math.min(1, H / 160), carCenterX = W * 0.5 + sway, rearY = H * 0.68;
    drawGarageFloorHeadlights(W, H, carCenterX, rearY, carScale, sway, cust, chroma, ui.garageNitroPreviewOn);
    drawRoadsterVehicle(gCtx, carCenterX, rearY, Math.round(54 * carScale), Math.round(52 * carScale), sway * 0.35 * carScale, cust, ui.garageNitroPreviewOn, false, now, true, sway * 0.010, true);

    if (ui.garageEmpPreviewRadius > 0) {
        ui.garageEmpPreviewRadius += dtRender * 420; const fade = Math.max(0, 1 - ui.garageEmpPreviewRadius / 280);
        if (fade <= 0) ui.garageEmpPreviewRadius = 0;
        else {
            gCtx.save(); gCtx.globalAlpha = fade;
            gCtx.beginPath(); gCtx.ellipse(W * 0.5, H * 0.58, ui.garageEmpPreviewRadius, ui.garageEmpPreviewRadius * 0.44, 0, 0, Math.PI * 2); strokeNeon(gCtx, chroma.empPrimary, 3.6, true);
            gCtx.strokeStyle = '#ffffff'; gCtx.lineWidth = 2; gCtx.beginPath(); gCtx.ellipse(W * 0.5, H * 0.58, ui.garageEmpPreviewRadius * 0.72, ui.garageEmpPreviewRadius * 0.32, 0, 0, Math.PI * 2); gCtx.stroke();
            gCtx.strokeStyle = chroma.empSecondary; gCtx.lineWidth = 2.2; gCtx.beginPath(); gCtx.arc(W * 0.5, H * 0.58, ui.garageEmpPreviewRadius * 0.85, 0, Math.PI * 2); gCtx.stroke();
            gCtx.restore();
        }
    }
}

function updateHudDOM(force = false) {
    const gs = RS.state.gameState, ui = RS.state.ui;
    if (ui.isHudHidden && !force) return;
    setTextCached('hudScore', String(gs.score).padStart(6, '0'));
    setTextCached('hudEpoch', `EP ${gs.epoch}`);
    setWidthCached('hudEpochProgFill', `${Math.round(getEpochProgressRatio(gs.distanceM) * 100)}%`);
    if (gs.epoch === 250) {
        const remM = Math.max(0, Math.ceil((249 * 70 + C.EPOCH_250_LENGTH_M) - gs.distanceM));
        setTextCached('singularityDistText', `🌌 EPOCH 250 SINGULARITY — ${remM}M REMAINING`);
    }
    setTextCached('hudCombo', `${gs.combo.toFixed(1)}x`);
    setTextCached('hudSpeedKmh', `${Math.round(gs.speedMps * 3.6)} km/h`);
    setWidthCached('hudArmorBar', `${gs.armor}%`); setTextCached('hudArmorPct', `${gs.armor}%`);
    const armBar = document.getElementById('hudArmorBar');
    if (armBar) armBar.style.background = gs.armor <= 25 ? '#ef4444' : (gs.armor <= 55 ? '#f59e0b' : '#34d399');
    const hullChip = document.getElementById('hudHullChip');
    if (hullChip) hullChip.classList.toggle('hull-low-alert', gs.armor <= 25);

    const nP = Math.max(0, Math.min(100, Math.floor(gs.nitroFuel))), eP = Math.max(0, Math.min(100, Math.floor(gs.empCharge)));
    setTextCached('hudNitroPct', `${nP}%`); setWidthCached('hudNitroBar', `${nP}%`);
    setTextCached('hudEmpPct', eP >= 100 ? 'READY!' : `${eP}%`); setWidthCached('hudEmpBar', `${eP}%`);
    const empBox = document.getElementById('hudEmpMeterBox'); if (empBox) empBox.classList.toggle('emp-ready-pulse', eP >= 100);
    const mobEmp = document.getElementById('mobileEmpPaddle'); if (mobEmp) mobEmp.classList.toggle('emp-ready-pulse', eP >= 100);

    const rP = gs.maxRiskPct || 0, lead = gs.leadHazard;
    const tier = rP >= 85 ? 'CRITICAL' : (rP >= 65 ? 'WARNING' : (rP >= 35 ? 'CAUTION' : 'CLEAR'));
    if (RS.domCache.warnTier !== tier) {
        RS.domCache.warnTier = tier;
        const wb = document.getElementById('hudWarningBadge');
        if (wb) { wb.innerText = tier; wb.className = tier === 'CRITICAL' ? 'badge badge-red' : (tier === 'WARNING' || tier === 'CAUTION' ? 'badge badge-amber' : 'badge badge-emerald'); }
    }
    if (lead) { setTextCached('hudLeadName', `${lead.cls.name.toUpperCase()} (${lead.z.toFixed(1)}m)`); setTextCached('hudLeadTtc', `${lead.ttc.toFixed(1)}s`); setTextCached('hudLeadDgi', String(lead.dgi)); }
    else { setTextCached('hudLeadName', 'CLEAR'); setTextCached('hudLeadTtc', 'STABLE'); setTextCached('hudLeadDgi', '0.00'); }
}

function renderMiniRadar(now = performance.now()) {
    const gs = RS.state.gameState, w = radarCanvas.width, h = radarCanvas.height, cx = w * 0.5, cy = h - 7;
    rCtx.clearRect(0, 0, w, h); rCtx.strokeStyle = '#1e2638'; rCtx.lineWidth = 1;
    rCtx.beginPath(); rCtx.arc(cx, cy, 20, Math.PI, 0, false); rCtx.arc(cx, cy, 40, Math.PI, 0, false); rCtx.arc(cx, cy, 60, Math.PI, 0, false); rCtx.stroke();
    const cust = RS.state.activeAccount ? RS.state.activeAccount.custom : DEFAULT_VEHICLE_CUST, chroma = getSkinChromaPalette(cust.nitroSkin, cust, now);
    rCtx.fillStyle = chroma.radarDot; rCtx.fillRect(cx - 3, cy - 5, 6, 5);
    radarAngle += 0.25; if (radarAngle > Math.PI * 2) radarAngle = Math.PI;
    rCtx.beginPath(); rCtx.moveTo(cx, cy); rCtx.lineTo(cx + Math.cos(radarAngle) * 65, cy + Math.sin(radarAngle) * 65); rCtx.strokeStyle = 'rgba(56,189,248,0.35)'; rCtx.stroke();
    for (let i = 0; i < gs.hazards.length; i++) {
        const hz = gs.hazards[i]; if (hz.z > 55) continue;
        const bx = cx + (hz.lane - gs.egoLaneX) * 9, by = cy - hz.z * 1.18;
        if (by > 2 && by < h) { rCtx.fillStyle = hz.rFinal >= 0.85 ? '#ef4444' : (hz.rFinal >= 0.65 ? '#f97316' : (hz.rFinal >= 0.35 ? '#f59e0b' : '#38bdf8')); rCtx.fillRect(bx - 2, by - 2, 4, 4); }
    }
}

RS.render = {
    renderSceneFrame,
    syncGarageCanvasResolution,
    renderGaragePreview,
    updateHudDOM,
    renderMiniRadar
};
})();
