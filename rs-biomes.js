(() => {
'use strict';

const RS = window.RS;
const { ctx, DEFAULT_VEHICLE_CUST } = RS;
const { colorWithAlpha, hexToHsl, getSkinChromaPalette } = RS.util;

let cachedBiomeGrads = { key: '', sky: null, extra: null };

// =========================================================================
// 1. CACHED RADIAL GLOW SPRITES & DOMAIN-WARPED FRACTAL CLOUD/NEBULA ENGINE
//    (Baked ONCE in ~6ms, ~200KB RAM — zero per-frame GPU texture churn!)
// =========================================================================
const glowSpriteCache = new Map();
function getGlowSprite(key, c0, c1, c2 = 'rgba(0,0,0,0)') {
    let spr = glowSpriteCache.get(key);
    if (spr) return spr;
    if (glowSpriteCache.size >= 64) {
        glowSpriteCache.delete(glowSpriteCache.keys().next().value);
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
    if (!(rx > 0) || !(ry > 0)) return;
    const spr = getGlowSprite(key, c0, c1);
    ctx.drawImage(spr, x - rx, y - ry, rx * 2, ry * 2);
}

let fractalCloudBases = null;
const tintedCloudCache = new Map();

function getFractalCloudBases() {
    if (fractalCloudBases) return fractalCloudBases;

    const hash2 = (ix, iy, seed) => {
        const s = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
        return s - Math.floor(s);
    };
    const vNoise = (x, y, seed) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        const fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
        const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const fbm = (x, y, seed) => {
        let v = 0, amp = 0.52, freq = 1.0;
        for (let o = 0; o < 4; o++) {
            v += vNoise(x * freq, y * freq, seed + o * 11.3) * amp;
            freq *= 2.04; amp *= 0.5;
        }
        return v;
    };

    const sz = 128, half = sz * 0.5;
    fractalCloudBases = [];
    for (let idx = 0; idx < 3; idx++) {
        const c = document.createElement('canvas');
        c.width = sz; c.height = sz;
        const sc = c.getContext('2d');
        const img = sc.createImageData(sz, sz);
        const data = img.data;
        const seed = 13.7 + idx * 41.9;

        for (let py = 0; py < sz; py++) {
            const ny = (py - half) / half;
            for (let px = 0; px < sz; px++) {
                const nx = (px - half) / half;
                const r = Math.hypot(nx, ny);
                if (r >= 0.99) continue;

                // Domain-warped fractal noise creates organic wispy cosmic gas & dust filaments
                const bx = nx * 2.4 + 4.1, by = ny * 2.4 + 2.7;
                const wx = fbm(bx, by, seed);
                const wy = fbm(bx + 3.2, by + 1.9, seed + 5.1);
                const n = fbm(bx + wx * 1.45, by + wy * 1.45, seed + 9.7);

                // Smooth radial envelope so edges dissolve invisibly into space
                const env = Math.pow(Math.max(0, 1 - r * r), 1.65);
                // Carve realistic dark dust pockets & bright wispy ridges
                const ridge = Math.pow(Math.max(0, (n - 0.24) / 0.72), 1.45);
                const alpha = Math.min(1, ridge * env * 1.55);

                if (alpha > 0.004) {
                    const o = (py * sz + px) * 4;
                    data[o] = 255; data[o + 1] = 255; data[o + 2] = 255;
                    data[o + 3] = Math.round(alpha * 255);
                }
            }
        }
        sc.putImageData(img, 0, 0);
        fractalCloudBases.push(c);
    }
    return fractalCloudBases;
}

function getTintedCloudSprite(key, baseIdx, fillStyle) {
    let spr = tintedCloudCache.get(key);
    if (spr) return spr;
    if (tintedCloudCache.size >= 40) {
        tintedCloudCache.delete(tintedCloudCache.keys().next().value);
    }
    const bases = getFractalCloudBases();
    const base = bases[baseIdx % bases.length];
    spr = document.createElement('canvas');
    spr.width = base.width; spr.height = base.height;
    const sc = spr.getContext('2d');
    sc.drawImage(base, 0, 0);
    sc.globalCompositeOperation = 'source-in';
    sc.fillStyle = fillStyle;
    sc.fillRect(0, 0, spr.width, spr.height);
    sc.globalCompositeOperation = 'source-over';
    tintedCloudCache.set(key, spr);
    return spr;
}

// Reusable dynamic textured nebula sky layer for Cosmic Singularity (updated smoothly ~20Hz, drawn in 1 drawImage at 144Hz!)
let cosmicNebulaCache = {
    can: null, ctx: null,
    tintCan: null, tintCtx: null,
    lastTs: -9999,
    lastH1: -999
};

function getCosmicNebulaSkyLayer(now, pal) {
    if (!cosmicNebulaCache.can) {
        const c = document.createElement('canvas'); c.width = 420; c.height = 180;
        const t = document.createElement('canvas'); t.width = 128; t.height = 128;
        cosmicNebulaCache.can = c; cosmicNebulaCache.ctx = c.getContext('2d');
        cosmicNebulaCache.tintCan = t; cosmicNebulaCache.tintCtx = t.getContext('2d');
    }

    // Smooth ~22 FPS nebula animation throttle cuts GPU work by 85% while keeping cloud drift buttery smooth
    if (now - cosmicNebulaCache.lastTs < 45 && Math.abs(pal.h1 - cosmicNebulaCache.lastH1) < 2) {
        return cosmicNebulaCache.can;
    }
    cosmicNebulaCache.lastTs = now;
    cosmicNebulaCache.lastH1 = pal.h1;

    const bases = getFractalCloudBases();
    const nCtx = cosmicNebulaCache.ctx, tCtx = cosmicNebulaCache.tintCtx;
    const nW = 420, nH = 180;
    const { h1, h2, h3 } = pal;

    nCtx.globalCompositeOperation = 'source-over';
    nCtx.globalAlpha = 1;
    nCtx.clearRect(0, 0, nW, nH);

    // Pre-tint the 3 fractal cloud sprites in the 3 live car/road hues using our tiny 128x128 scratch canvas
    const cols = [
        `hsl(${Math.round(h1)}, 100%, 62%)`,
        `hsl(${Math.round(h2)}, 96%, 60%)`,
        `hsl(${Math.round(h3)}, 94%, 52%)`
    ];

    // Layered billowing cosmic nebula clouds sweeping diagonally across deep space (ZERO worms!)
    for (let tone = 0; tone < 3; tone++) {
        tCtx.globalCompositeOperation = 'source-over';
        tCtx.clearRect(0, 0, 128, 128);
        tCtx.drawImage(bases[tone], 0, 0);
        tCtx.globalCompositeOperation = 'source-in';
        tCtx.fillStyle = cols[tone];
        tCtx.fillRect(0, 0, 128, 128);

        nCtx.globalCompositeOperation = tone === 0 ? 'source-over' : 'lighter';
        for (let k = 0; k < COSMIC_FIELD_DATA.nebulaClouds.length; k++) {
            const cl = COSMIC_FIELD_DATA.nebulaClouds[k];
            if (cl.tone !== tone) continue;
            const drift = ((cl.x0 + now * cl.driftSpd) % 1.45 + 1.45) % 1.45 - 0.225;
            const px = drift * nW;
            const py = cl.y0 * nH + Math.sin(now * cl.pulseSpd + cl.phase) * 7;
            const breath = 0.88 + 0.16 * Math.sin(now * cl.pulseSpd + cl.phase);
            const rw = cl.rx * nW * breath, rh = cl.ry * nH * breath;

            nCtx.save();
            nCtx.globalAlpha = cl.alpha * breath;
            nCtx.translate(px, py);
            nCtx.rotate(cl.rot + Math.sin(now * 0.00025 + k) * 0.10);
            nCtx.drawImage(cosmicNebulaCache.tintCan, -rw, -rh, rw * 2, rh * 2);
            nCtx.restore();
        }
    }

    nCtx.globalCompositeOperation = 'source-over';
    nCtx.globalAlpha = 1;
    return cosmicNebulaCache.can;
}

// =========================================================================
// 2. LIVE CAR & ROAD SYNCED COSMIC COLOR PALETTE
// =========================================================================
function getLiveCosmicPalette(now) {
    const cust = (RS.state.activeAccount && RS.state.activeAccount.custom) ? RS.state.activeAccount.custom : DEFAULT_VEHICLE_CUST;
    const skin = cust.nitroSkin || 'standard';
    const chroma = getSkinChromaPalette(skin, cust, now);

    let h1, h2, h3, s1 = 100, s2 = 96, s3 = 92, l1 = 62, l2 = 60, l3 = 52;

    if (skin === 'void_chroma') {
        h1 = (now * 0.14) % 360;
        h2 = (h1 + 118) % 360;
        h3 = (h1 + 235) % 360;
    } else if (skin === 'aether_helix') {
        const w = Math.sin(now * 0.0032);
        h1 = (186 + w * 34 + 360) % 360;
        h2 = (258 - w * 32 + 360) % 360;
        h3 = (218 + w * 26 + 360) % 360;
    } else if (skin === 'solar_crown') {
        const w = Math.sin(now * 0.0036);
        h1 = (38 + w * 18 + 360) % 360;
        h2 = (6 + (1 - w) * 14 + 360) % 360;
        h3 = (24 + w * 16 + 360) % 360;
    } else if (skin === 'chrono_arc') {
        const w = Math.sin(now * 0.0038);
        h1 = (152 + w * 24 + 360) % 360;
        h2 = (172 - w * 26 + 360) % 360;
        h3 = (134 + w * 20 + 360) % 360;
    } else {
        const c1 = hexToHsl(cust.bodySecondary || '#38bdf8');
        const c2 = hexToHsl(cust.boostColor || '#fbbf24');
        const c3 = hexToHsl(cust.empColor || '#38bdf8');
        const c4 = hexToHsl(cust.canopyColor || '#7dd3fc');
        const hues = [c1.h, c2.h, c3.h, c4.h];
        const phase = (now * 0.00055) % hues.length;
        const idx = Math.floor(phase);
        const frac = phase - idx;
        const smooth = frac * frac * (3 - 2 * frac);
        const lerpHue = (a, b, t) => {
            let d = ((b - a + 540) % 360) - 180;
            if (Math.abs(d) < 12) d = 36 * Math.sin(now * 0.0024);
            return (a + d * t + 360) % 360;
        };
        h1 = lerpHue(hues[idx], hues[(idx + 1) % hues.length], smooth);
        h2 = lerpHue(hues[(idx + 1) % hues.length], hues[(idx + 2) % hues.length], smooth);
        h3 = lerpHue(hues[(idx + 2) % hues.length], hues[(idx + 3) % hues.length], smooth);
        s1 = Math.max(85, c1.s);
        s2 = Math.max(85, c2.s);
        s3 = Math.max(82, c3.s);
    }

    return {
        h1, h2, h3,
        core: `hsl(${Math.round(h1)},100%,90%)`,
        primary: chroma.isAllInOne ? chroma.primaryGlow : `hsl(${Math.round(h1)},${s1}%,${l1}%)`,
        secondary: chroma.isAllInOne ? chroma.secondaryGlow : `hsl(${Math.round(h2)},${s2}%,${l2}%)`,
        tertiary: `hsl(${Math.round(h3)},${s3}%,${l3}%)`
    };
}

// =========================================================================
// 3. DETERMINISTIC COSMIC SINGULARITY DATA (STARS, FRACTAL NEBULAE, SWOOSHES, ROCKS)
// =========================================================================
const COSMIC_FIELD_DATA = (() => {
    const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const bgStars = [], nebulaClouds = [], plasmaRibbons = [], absorbedStars = [], rocks = [];

    for (let i = 0; i < 96; i++) {
        bgStars.push({
            x: 0.015 + hash(i * 3.1 + 1.1) * 0.97,
            y: 0.03 + hash(i * 7.7 + 2.3) * 0.91,
            r: 0.55 + Math.pow(hash(i * 11.3 + 4.7), 2.0) * 1.35,
            isGlint: i % 9 === 0,
            tone: i % 4,
            alpha: 0.48 + hash(i * 17.9 + 8.1) * 0.45,
            phase: hash(i * 21.1 + 3.3) * Math.PI * 2
        });
    }

    // 12 overlapping fractal space-cloud regions creating textured deep-space star nurseries
    for (let i = 0; i < 12; i++) {
        nebulaClouds.push({
            x0: hash(i * 19.3 + 3.7),
            y0: 0.14 + hash(i * 29.1 + 6.1) * 0.70,
            rx: 0.22 + hash(i * 37.7 + 9.3) * 0.16,
            ry: 0.24 + hash(i * 43.1 + 2.9) * 0.18,
            rot: (hash(i * 53.3 + 7.1) - 0.5) * 1.2,
            driftSpd: (i % 2 === 0 ? 1 : -1) * (0.000014 + hash(i * 61.7) * 0.000015),
            pulseSpd: 0.00065 + hash(i * 71.3) * 0.00055,
            phase: hash(i * 81.1) * Math.PI * 2,
            alpha: 0.22 + hash(i * 91.3) * 0.16,
            tone: i % 3
        });
    }

    // 16 smooth calligraphic plasma swoosh ribbons orbiting around the black hole (ZERO per-ribbon gradients!)
    for (let i = 0; i < 16; i++) {
        const t = i / 15;
        plasmaRibbons.push({
            rMul: 1.16 + Math.pow(t, 1.12) * 2.52,
            flat: 0.145 + t * 0.032,
            phase: hash(i * 33.7 + 1.9) * Math.PI * 2,
            spd: 0.0021 / Math.pow(1.16 + t * 2.2, 1.15),
            span: 0.72 + hash(i * 47.1 + 4.3) * 0.76,
            thick: 0.048 + (1 - t) * 0.058,
            tone: i % 3
        });
    }

    // Captured stars spiraling smoothly into the accretion disk plane & dissolving into the photon rim
    for (let i = 0; i < 36; i++) {
        absorbedStars.push({
            phase: hash(i * 23.7 + 5.3),
            spd: 0.58 + hash(i * 31.1 + 9.7) * 0.52,
            angle0: hash(i * 41.9 + 1.3) * Math.PI * 2,
            swirl: 4.4 + hash(i * 59.3 + 7.9) * 2.4,
            flatStart: 0.28 + hash(i * 67.7 + 3.1) * 0.26,
            sz: 0.90 + hash(i * 73.1 + 6.7) * 1.10,
            tone: i % 3
        });
    }

    // Clearly visible stylized multi-faceted space rocks smoothly flattening into the accretion plane & spaghettifying
    for (let i = 0; i < 16; i++) {
        const verts = [];
        const vCnt = 6 + (i % 2);
        for (let v = 0; v < vCnt; v++) {
            const va = (v / vCnt) * Math.PI * 2;
            const vr = 0.68 + hash(i * 19.1 + v * 7.3) * 0.42;
            verts.push([Math.cos(va) * vr, Math.sin(va) * vr]);
        }
        rocks.push({
            phase: (i / 16) + hash(i * 83.3 + 2.1) * 0.05,
            spd: 0.32 + hash(i * 97.1 + 4.9) * 0.28,
            angle0: (i / 16) * Math.PI * 2 + hash(i * 103.7) * 0.4,
            swirl: 5.0 + hash(i * 113.1) * 1.8,
            flatStart: 0.24 + hash(i * 127.9) * 0.22,
            sz: 4.5 + hash(i * 139.3) * 4.2,
            rotSpd: (i % 2 === 0 ? 1 : -1) * (0.0018 + hash(i * 149.9) * 0.0020),
            verts
        });
    }

    return { bgStars, nebulaClouds, plasmaRibbons, absorbedStars, rocks };
})();

// =========================================================================
// 4. ULTRA-SMOOTH, GPU-OPTIMIZED COSMIC SINGULARITY (TEXTURED NEBULA + GARGANTUA + QUASAR)
// =========================================================================
function renderCosmicSingularityScene(W, H, horizonY, now, pal) {
    const bhR = Math.max(14, Math.min(W * 0.095, horizonY * 0.278));
    const gfx = RS.state.globalSettings.graphics;
    const isMob = RS.state.ui.isMobileHardware;
    const pScale = Math.max(0.25, Math.min(1.4, gfx.particles || 0.65));

    const bhR = Math.min(W * 0.095, horizonY * 0.278);
    const cx = W * 0.5;
    const cy = horizonY - bhR * 1.58;
    const tilt = -0.13 + Math.sin(now * 0.00045) * 0.014;
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

    const { h1, h2, h3, core: cCore, primary: cPri, secondary: cSec, tertiary: cTert } = pal;
    const aPri = a => `hsla(${Math.round(h1)},100%,62%,${a})`;
    const aSec = a => `hsla(${Math.round(h2)},96%,60%,${a})`;
    const aTert = a => `hsla(${Math.round(h3)},94%,52%,${a})`;
    const aCore = a => `hsla(${Math.round(h1)},100%,90%,${a})`;

    // 1. Real Textured Moving Deep-Space Fractal Nebula (1 single drawImage — ZERO worms, ZERO GPU churn!)
    const nebLayer = getCosmicNebulaSkyLayer(now, pal);
    ctx.drawImage(nebLayer, 0, 0, W, horizonY);

    // 2. Batched Deep-Space Starfield (4 batched fills instead of 90+ draw calls!) + Subtle 4-Point Glints
    const bgLimit = Math.min(COSMIC_FIELD_DATA.bgStars.length, Math.round((isMob ? 48 : 88) * Math.min(1.1, pScale)));
    const starToneCols = ['#ffffff', cCore, cPri, cSec];
    ctx.save();
    for (let t = 0; t < 4; t++) {
        ctx.fillStyle = starToneCols[t];
        ctx.globalAlpha = t === 0 ? 0.84 : 0.72;
        ctx.beginPath();
        for (let i = t; i < bgLimit; i += 4) {
            const st = COSMIC_FIELD_DATA.bgStars[i];
            const sx = ((st.x + now * 0.000003 * (i % 2 === 0 ? 1 : -1)) % 1 + 1) % 1 * W;
            const sy = st.y * horizonY;
            if (Math.hypot(sx - cx, sy - cy) < bhR * 1.18) continue;
            ctx.moveTo(sx + st.r, sy);
            ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        }
        ctx.fill();
    }
    if (gfx.bloom) {
        ctx.lineWidth = 0.85;
        for (let i = 0; i < bgLimit; i += 9) {
            const st = COSMIC_FIELD_DATA.bgStars[i];
            const sx = ((st.x + now * 0.000003 * (i % 2 === 0 ? 1 : -1)) % 1 + 1) % 1 * W;
            const sy = st.y * horizonY;
            if (Math.hypot(sx - cx, sy - cy) < bhR * 1.24) continue;
            const twinkle = 0.68 + 0.32 * Math.sin(now * 0.0024 + st.phase);
            const gL = st.r * (3.0 + 1.1 * twinkle);
            ctx.globalAlpha = st.alpha * twinkle;
            ctx.strokeStyle = starToneCols[st.tone];
            ctx.beginPath();
            ctx.moveTo(sx - gL, sy); ctx.lineTo(sx + gL, sy);
            ctx.moveTo(sx, sy - gL); ctx.lineTo(sx, sy + gL);
            ctx.stroke();
        }
    }
    ctx.restore();

    // 3. Soft Ambient Relativistic Corona & Elliptical Horizon Blend (Only 2 lightweight gradients)
    ctx.save();
    const ambR = bhR * 4.5;
    const ambG = ctx.createRadialGradient(cx, cy, bhR * 0.55, cx, cy, ambR);
    ambG.addColorStop(0.0, aPri(0.26));
    ambG.addColorStop(0.38, aSec(0.12));
    ambG.addColorStop(0.74, aTert(0.04));
    ambG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = ambG;
    ctx.beginPath(); ctx.arc(cx, cy, ambR, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    const horRx = Math.max(40, W * 0.48);
    ctx.translate(cx, horizonY);
    ctx.scale(1, 0.25);
    const horG = ctx.createRadialGradient(0, 0, bhR * 0.15, 0, 0, horRx);
    horG.addColorStop(0.0, aPri(0.28));
    horG.addColorStop(0.48, aSec(0.10));
    horG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = horG;
    ctx.beginPath(); ctx.arc(0, 0, horRx, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();

    // Helper: Smooth Spiral Entry Physics for Captured Stars & Faceted Tumbling Space Rocks
    // ZERO gradient allocations inside loops! Everything smoothly flattens into the accretion plane & melts smoothly at absorption!
    const flowSpd = gfx.transitions ? 0.00010 : 0.00003;
    const maxCaptureR = bhR * 4.10;
    const minCaptureR = bhR * 0.96;

    const renderCapturedDebris = (frontPass) => {
        if (pScale <= 0.08) return;
        ctx.save();
        ctx.lineCap = 'round';

        // 4a. Captured Falling Stars (Smoothly Flatten into Accretion Plane & Dissolve into Photon Rim)
        const absCnt = Math.min(COSMIC_FIELD_DATA.absorbedStars.length, Math.round((isMob ? 16 : 28) * Math.min(1.15, pScale)));
        for (let i = 0; i < absCnt; i++) {
            const pObj = COSMIC_FIELD_DATA.absorbedStars[i];
            const prog = (now * flowSpd * pObj.spd + pObj.phase) % 1;
            const evalOrbit = p => {
                const rad = minCaptureR + Math.pow(1 - p, 1.70) * (maxCaptureR - minCaptureR);
                const ang = pObj.angle0 + Math.pow(p, 1.85) * pObj.swirl + now * flowSpd * 1.4;
                // Smoothly pulls orbital inclination flat into the exact accretion disk plane (0.155) as it nears the hole!
                const flatNow = pObj.flatStart * (1 - p * 0.72) + 0.155 * (p * 0.72);
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * flatNow;
                return { x: cx + (lx * cosT - ly * sinT), y: cy + (lx * sinT + ly * cosT), sinA: Math.sin(ang) };
            };
            const cur = evalOrbit(prog);
            if ((cur.sinA >= 0) !== frontPass) continue;

            // Smooth S-curve fade-in at outer edge & smooth melt-away right as it crosses the event horizon rim
            const fadeIn = prog < 0.15 ? (prog / 0.15) : 1.0;
            const fadeOut = prog > 0.84 ? Math.max(0, (1 - prog) / 0.16) : 1.0;
            const alpha = fadeIn * fadeIn * fadeOut * fadeOut * (0.45 + 0.55 * prog);
            if (alpha <= 0.03) continue;

            const tailSpan = 0.010 + Math.pow(prog, 2.3) * 0.030;
            const prev = evalOrbit(Math.max(0, prog - tailSpan));
            const mid = evalOrbit(Math.max(0, prog - tailSpan * 0.45));
            const col = prog > 0.74 ? '#ffffff' : (pObj.tone === 0 ? cCore : (pObj.tone === 1 ? cPri : cSec));

            // 2-segment zero-gradient tapered luminous trail (20x faster than createLinearGradient per star!)
            ctx.strokeStyle = col;
            ctx.globalAlpha = alpha * 0.28;
            ctx.lineWidth = Math.max(0.8, pObj.sz * 0.85);
            ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(mid.x, mid.y); ctx.stroke();

            ctx.globalAlpha = alpha * 0.76;
            ctx.lineWidth = Math.max(0.9, pObj.sz * (1.1 - prog * 0.25));
            ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.lineTo(cur.x, cur.y); ctx.stroke();

            ctx.globalAlpha = alpha;
            ctx.fillStyle = prog > 0.65 ? '#ffffff' : col;
            ctx.beginPath(); ctx.arc(cur.x, cur.y, Math.max(0.5, pObj.sz * (1 - prog * 0.28)), 0, Math.PI * 2); ctx.fill();
        }

        // 4b. Faceted Tumbling Space Rocks (Smoothly Spiral In, Flatten into Disk, Superheat & Melt into Plasma!)
        const rockCnt = Math.min(COSMIC_FIELD_DATA.rocks.length, Math.round((isMob ? 7 : 12) * Math.min(1.15, pScale)));
        for (let i = 0; i < rockCnt; i++) {
            const rk = COSMIC_FIELD_DATA.rocks[i];
            const prog = (now * flowSpd * rk.spd + rk.phase) % 1;
            const evalRock = p => {
                const rad = bhR * 0.98 + Math.pow(1 - p, 1.60) * (bhR * 4.00 - bhR * 0.98);
                const ang = rk.angle0 + Math.pow(p, 1.78) * rk.swirl + now * flowSpd * 1.1;
                const flatNow = rk.flatStart * (1 - p * 0.75) + 0.155 * (p * 0.75);
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * flatNow;
                return { x: cx + (lx * cosT - ly * sinT), y: cy + (lx * sinT + ly * cosT), sinA: Math.sin(ang) };
            };
            const cur = evalRock(prog);
            if ((cur.sinA >= 0) !== frontPass) continue;

            const fadeIn = prog < 0.14 ? (prog / 0.14) : 1.0;
            const fadeOut = prog > 0.82 ? Math.max(0, (1 - prog) / 0.18) : 1.0;
            const alpha = fadeIn * fadeIn * fadeOut * fadeOut;
            if (alpha <= 0.03) continue;

            const prev = evalRock(Math.max(0, prog - (0.016 + prog * 0.036)));
            const mid = evalRock(Math.max(0, prog - (0.008 + prog * 0.018)));
            const heatCol = prog > 0.70 ? '#ffffff' : (prog > 0.42 ? cCore : (prog > 0.18 ? cPri : cSec));

            // 2-segment zero-gradient ionized plasma wake
            ctx.strokeStyle = cPri;
            ctx.globalAlpha = alpha * (0.22 + prog * 0.25);
            ctx.lineWidth = Math.max(1.0, rk.sz * (0.48 - prog * 0.18));
            ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(mid.x, mid.y); ctx.stroke();

            ctx.strokeStyle = heatCol;
            ctx.globalAlpha = alpha * (0.50 + prog * 0.40);
            ctx.lineWidth = Math.max(1.1, rk.sz * (0.56 - prog * 0.20));
            ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.lineTo(cur.x, cur.y); ctx.stroke();

            // Crumbling glowing sparks trailing behind
            ctx.globalAlpha = alpha * 0.78;
            ctx.fillStyle = heatCol;
            ctx.beginPath();
            ctx.arc(mid.x + (i % 2 === 0 ? 2.4 : -2.4), mid.y - 1.4, Math.max(0.7, rk.sz * 0.15), 0, Math.PI * 2);
            ctx.fill();

            // Faceted tumbling rock stretching smoothly into incandescent plasma as it crosses the ISCO
            const sz = Math.max(1.4, rk.sz * (1 - prog * 0.46));
            const stretch = 1 + Math.pow(prog, 2.6) * 1.65;
            const tangentAng = Math.atan2(cur.y - prev.y, cur.x - prev.x);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(cur.x, cur.y);
            ctx.rotate(tangentAng);
            ctx.scale(stretch, 1 / Math.sqrt(stretch));
            ctx.rotate(now * rk.rotSpd * (1 - prog * 0.6));

            ctx.fillStyle = prog > 0.76 ? cCore : '#130e20';
            ctx.strokeStyle = heatCol;
            ctx.lineWidth = Math.max(1.1, 1.45 * (0.65 + prog * 0.55));
            ctx.beginPath();
            rk.verts.forEach(([vx, vy], vi) => {
                if (vi === 0) ctx.moveTo(vx * sz, vy * sz);
                else ctx.lineTo(vx * sz, vy * sz);
            });
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = colorWithAlpha(cPri, 0.36 + prog * 0.48);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(rk.verts[0][0] * sz, rk.verts[0][1] * sz);
            ctx.lineTo(rk.verts[1][0] * sz, rk.verts[1][1] * sz);
            ctx.lineTo(rk.verts[2][0] * sz, rk.verts[2][1] * sz);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        ctx.restore();
    };

    // Helper: Ultra-Smooth Zero-Gradient Calligraphic Plasma Swoosh Ribbons (22 segments, silky fluid orbit!)
    const drawPlasmaSwooshPass = (frontPass) => {
        const ribCnt = Math.min(COSMIC_FIELD_DATA.plasmaRibbons.length, isMob ? 10 : 16);
        const segs = isMob ? 14 : 22;
        ctx.save();
        for (let i = 0; i < ribCnt; i++) {
            const rb = COSMIC_FIELD_DATA.plasmaRibbons[i];
            const headA = (rb.phase + now * rb.spd) % (Math.PI * 2);
            const midA = headA - rb.span * 0.5;
            if ((Math.sin(midA) >= 0) !== frontPass) continue;

            const rx = bhR * rb.rMul;
            const ry = rx * rb.flat;
            const yOff = frontPass ? (bhR * 0.088 * Math.pow(Math.max(0, 1 - (rb.rMul - 1.1) / 2.6), 1.4)) : (-bhR * 0.02);

            const tailA = headA - rb.span;
            const ptsTop = [], ptsBot = [];
            for (let s = 0; s <= segs; s++) {
                const frac = s / segs;
                const a = tailA + frac * rb.span;
                const px = Math.cos(a) * rx;
                const py = yOff + Math.sin(a) * ry;
                const taper = Math.sin(frac * Math.PI) * Math.pow(frac, 0.38);
                const w = bhR * rb.thick * taper * (px < 0 ? 1.16 : 0.82);
                const nx = Math.cos(a) * 0.20, ny = Math.sin(a);
                const nLen = Math.max(0.01, Math.hypot(nx, ny));
                ptsTop.push([px + (nx / nLen) * w * 0.5, py + (ny / nLen) * w * 0.5]);
                ptsBot.push([px - (nx / nLen) * w * 0.5, py - (ny / nLen) * w * 0.5]);
            }

            const hx = Math.cos(headA) * rx;
            const dopplerA = (hx < 0 ? 0.52 : 0.30) * Math.max(0.15, 1 - (rb.rMul - 1.14) / 3.4);
            ctx.fillStyle = rb.tone === 0 ? cCore : (rb.tone === 1 ? cPri : cSec);
            ctx.globalAlpha = dopplerA;
            ctx.beginPath();
            ptsTop.forEach(([x, y], k) => { if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
            for (let k = segs; k >= 0; k--) ctx.lineTo(ptsBot[k][0], ptsBot[k][1]);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    };

    renderCapturedDebris(false);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // 4. Silky Relativistic Quasar Polar Jets (Curved Magneto-Pinch + Twisting Helical Plasma Ribbons)
    if (gfx.pillars) {
        const jetPulse = 0.88 + 0.12 * Math.sin(now * 0.0028);
        const drawQuasarJet = (dir, len) => {
            const yPole = dir * bhR * 0.86;
            const yTip = dir * (bhR * 0.86 + len);
            const yMid = dir * (bhR * 0.86 + len * 0.42);

            const sheathG = ctx.createLinearGradient(0, yPole, 0, yTip);
            sheathG.addColorStop(0.0, 'transparent');
            sheathG.addColorStop(0.18, aPri(0.26 * jetPulse));
            sheathG.addColorStop(0.52, aSec(0.12 * jetPulse));
            sheathG.addColorStop(1.0, 'transparent');
            ctx.fillStyle = sheathG;
            ctx.beginPath();
            ctx.moveTo(0, yPole);
            ctx.quadraticCurveTo(-bhR * 0.13, yMid, -bhR * 0.40, yTip);
            ctx.lineTo(bhR * 0.40, yTip);
            ctx.quadraticCurveTo(bhR * 0.13, yMid, 0, yPole);
            ctx.closePath();
            ctx.fill();

            const coreG = ctx.createLinearGradient(0, yPole, 0, yTip);
            coreG.addColorStop(0.0, 'transparent');
            coreG.addColorStop(0.16, `rgba(255,255,255,${0.56 * jetPulse})`);
            coreG.addColorStop(0.38, aCore(0.34 * jetPulse));
            coreG.addColorStop(1.0, 'transparent');
            ctx.fillStyle = coreG;
            ctx.beginPath();
            ctx.moveTo(0, yPole);
            ctx.quadraticCurveTo(-bhR * 0.038, yMid, -bhR * 0.10, yTip);
            ctx.lineTo(bhR * 0.10, yTip);
            ctx.quadraticCurveTo(bhR * 0.038, yMid, 0, yPole);
            ctx.closePath();
            ctx.fill();

            if (gfx.transitions) {
                ctx.save();
                ctx.lineCap = 'round';
                for (let strand = 0; strand < 2; strand++) {
                    const phaseOff = strand * Math.PI;
                    ctx.strokeStyle = strand === 0 ? cCore : cPri;
                    ctx.globalAlpha = strand === 0 ? 0.34 : 0.26;
                    ctx.lineWidth = Math.max(1.0, bhR * 0.017);
                    ctx.beginPath();
                    const steps = 16;
                    for (let s = 0; s <= steps; s++) {
                        const t = s / steps;
                        const y = yPole + dir * (t * len * 0.88);
                        const amp = bhR * (0.012 + Math.pow(t, 1.35) * 0.15);
                        const x = Math.sin(t * 10.0 - now * 0.0044 + phaseOff) * amp;
                        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                }

                for (let k = 0; k < 2; k++) {
                    const kp = (now * 0.00050 + k * 0.5 + (dir > 0 ? 0.25 : 0)) % 1;
                    const ky = yPole + dir * (bhR * 0.22 + kp * (len - bhR * 0.28));
                    const ka = Math.sin(kp * Math.PI) * 0.44;
                    if (ka <= 0.03) continue;
                    const kw = Math.max(2.0, bhR * (0.055 + kp * 0.14));
                    ctx.globalAlpha = ka;
                    ctx.strokeStyle = cCore;
                    ctx.lineWidth = Math.max(1.1, bhR * 0.020 * (1 - kp * 0.4));
                    ctx.beginPath();
                    ctx.moveTo(-kw, ky);
                    ctx.quadraticCurveTo(0, ky + dir * bhR * 0.075, kw, ky);
                    ctx.stroke();
                }
                ctx.restore();
            }
        };

        drawQuasarJet(-1, bhR * 2.45);
        drawQuasarJet(1, bhR * 1.65);
    }

    // 5. Cohesive Silky Gravitationally-Lensed Upper Dome & Lower Counter-Arch (Smooth 2-Tone Glow — No Harsh Bullseye!)
    ctx.save();
    const upDomeG = ctx.createRadialGradient(-bhR * 0.10, 0, bhR * 0.94, 0, 0, bhR * 1.68);
    upDomeG.addColorStop(0.00, 'transparent');
    upDomeG.addColorStop(0.05, aCore(0.95));
    upDomeG.addColorStop(0.24, aPri(0.76));
    upDomeG.addColorStop(0.56, aPri(0.32));
    upDomeG.addColorStop(0.82, aSec(0.11));
    upDomeG.addColorStop(1.00, 'transparent');
    ctx.fillStyle = upDomeG;
    ctx.beginPath();
    ctx.moveTo(-bhR * 2.30, bhR * 0.06);
    ctx.bezierCurveTo(-bhR * 1.94, -bhR * 1.06, -bhR * 1.10, -bhR * 1.68, 0, -bhR * 1.68);
    ctx.bezierCurveTo(bhR * 1.10, -bhR * 1.68, bhR * 1.94, -bhR * 1.06, bhR * 2.30, bhR * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    const loDomeG = ctx.createRadialGradient(-bhR * 0.08, 0, bhR * 0.94, 0, 0, bhR * 1.48);
    loDomeG.addColorStop(0.00, 'transparent');
    loDomeG.addColorStop(0.06, aCore(0.88));
    loDomeG.addColorStop(0.28, aPri(0.66));
    loDomeG.addColorStop(0.62, aSec(0.24));
    loDomeG.addColorStop(1.00, 'transparent');
    ctx.fillStyle = loDomeG;
    ctx.beginPath();
    ctx.moveTo(-bhR * 2.06, -bhR * 0.04);
    ctx.bezierCurveTo(-bhR * 1.74, bhR * 0.94, -bhR * 1.00, bhR * 1.48, 0, bhR * 1.48);
    ctx.bezierCurveTo(bhR * 1.00, bhR * 1.48, bhR * 1.74, bhR * 0.94, bhR * 2.06, -bhR * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Sweeping Wide Relativistic Accretion Plane (Silky Doppler Plasma Sheet)
    ctx.save();
    const diskRx = bhR * 4.05, diskRy = bhR * 0.56;
    ctx.scale(1.0, diskRy / diskRx);
    const wingBaseG = ctx.createRadialGradient(-bhR * 0.38, 0, bhR * 0.90, 0, 0, diskRx);
    wingBaseG.addColorStop(0.00, '#ffffff');
    wingBaseG.addColorStop(0.14, aCore(0.92));
    wingBaseG.addColorStop(0.36, aPri(0.80));
    wingBaseG.addColorStop(0.64, aSec(0.42));
    wingBaseG.addColorStop(0.86, aTert(0.14));
    wingBaseG.addColorStop(1.00, 'transparent');
    ctx.fillStyle = wingBaseG;
    ctx.beginPath(); ctx.arc(0, 0, diskRx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    drawPlasmaSwooshPass(false);

    // 6. Stylized 3D Kerr Event Horizon Void & Soft-Bloomed Doppler Photon Rim
    const phBloomG = ctx.createRadialGradient(-bhR * 0.08, 0, bhR * 0.92, 0, 0, bhR * 1.24);
    phBloomG.addColorStop(0.00, 'transparent');
    phBloomG.addColorStop(0.24, aCore(0.82));
    phBloomG.addColorStop(0.56, aPri(0.38));
    phBloomG.addColorStop(1.00, 'transparent');
    ctx.fillStyle = phBloomG;
    ctx.beginPath(); ctx.arc(0, 0, bhR * 1.24, 0, Math.PI * 2); ctx.fill();

    const coreAbyssG = ctx.createRadialGradient(bhR * 0.14, -bhR * 0.10, bhR * 0.12, 0, 0, bhR);
    coreAbyssG.addColorStop(0.00, '#000002');
    coreAbyssG.addColorStop(0.82, '#020107');
    coreAbyssG.addColorStop(0.95, '#070314');
    coreAbyssG.addColorStop(1.00, aPri(0.40));
    ctx.fillStyle = coreAbyssG;
    ctx.beginPath();
    ctx.ellipse(bhR * 0.025, 0, bhR * 0.985, bhR * 0.995, 0, 0, Math.PI * 2);
    ctx.fill();

    const phRingG = ctx.createLinearGradient(-bhR, 0, bhR, 0);
    phRingG.addColorStop(0.0, '#ffffff');
    phRingG.addColorStop(0.38, cCore);
    phRingG.addColorStop(0.74, cPri);
    phRingG.addColorStop(1.0, cSec);
    ctx.strokeStyle = phRingG;
    ctx.lineWidth = Math.max(1.7, bhR * 0.025);
    ctx.beginPath();
    ctx.ellipse(bhR * 0.025, 0, bhR * 0.992, bhR * 1.00, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (gfx.transitions) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let c = 0; c < 2; c++) {
            const ca = (now * 0.0020 + c * Math.PI) % (Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.globalAlpha = 0.62;
            ctx.lineWidth = Math.max(1.4, bhR * 0.020);
            ctx.beginPath();
            ctx.ellipse(bhR * 0.025, 0, bhR * 1.00, bhR * 1.008, 0, ca, ca + 0.56);
            ctx.stroke();
        }
        ctx.restore();
    }

    // 7. Silky Feathered Multi-Layer 3D Foreground Accretion Bridge (Zero Hard Cut Edges!)
    const brSpan = bhR * 3.88;
    const brMidTop = bhR * 0.14, brMidBot = bhR * 0.42;

    // 7a. Soft Outer Translucent Atmospheric Bridge Halo
    const brGlowG = ctx.createLinearGradient(-brSpan, 0, brSpan, 0);
    brGlowG.addColorStop(0.00, 'transparent');
    brGlowG.addColorStop(0.18, aSec(0.28));
    brGlowG.addColorStop(0.45, aPri(0.48));
    brGlowG.addColorStop(0.68, aSec(0.32));
    brGlowG.addColorStop(1.00, 'transparent');
    ctx.fillStyle = brGlowG;
    ctx.beginPath();
    ctx.moveTo(-brSpan, bhR * 0.00);
    ctx.bezierCurveTo(-brSpan * 0.52, brMidTop * 0.30, -bhR * 1.08, brMidTop - bhR * 0.05, 0, brMidTop - bhR * 0.05);
    ctx.bezierCurveTo(bhR * 1.08, brMidTop - bhR * 0.05, brSpan * 0.52, brMidTop * 0.30, brSpan, bhR * 0.00);
    ctx.bezierCurveTo(brSpan * 0.52, brMidBot * 0.72, bhR * 1.12, brMidBot + bhR * 0.08, 0, brMidBot + bhR * 0.08);
    ctx.bezierCurveTo(-bhR * 1.12, brMidBot + bhR * 0.08, -brSpan * 0.52, brMidBot * 0.72, -brSpan, bhR * 0.00);
    ctx.closePath();
    ctx.fill();

    // 7b. Main Vibrant Doppler Foreground Accretion Ribbon
    const brOuterG = ctx.createLinearGradient(-brSpan, 0, brSpan, 0);
    brOuterG.addColorStop(0.00, 'transparent');
    brOuterG.addColorStop(0.15, aTert(0.34));
    brOuterG.addColorStop(0.30, aSec(0.70));
    brOuterG.addColorStop(0.44, aPri(0.92));
    brOuterG.addColorStop(0.52, cCore);
    brOuterG.addColorStop(0.66, aPri(0.82));
    brOuterG.addColorStop(0.82, aSec(0.46));
    brOuterG.addColorStop(1.00, 'transparent');

    ctx.fillStyle = brOuterG;
    ctx.beginPath();
    ctx.moveTo(-brSpan, bhR * 0.02);
    ctx.bezierCurveTo(-brSpan * 0.52, brMidTop * 0.50, -bhR * 1.05, brMidTop, 0, brMidTop);
    ctx.bezierCurveTo(bhR * 1.05, brMidTop, brSpan * 0.52, brMidTop * 0.50, brSpan, bhR * 0.02);
    ctx.bezierCurveTo(brSpan * 0.52, brMidBot * 0.65, bhR * 1.08, brMidBot, 0, brMidBot);
    ctx.bezierCurveTo(-bhR * 1.08, brMidBot, -brSpan * 0.52, brMidBot * 0.65, -brSpan, bhR * 0.02);
    ctx.closePath();
    ctx.fill();

    // 7c. Silky Incandescent Inner ISCO Stream
    const brCoreSpan = bhR * 2.80;
    const brCoreG = ctx.createLinearGradient(-brCoreSpan, 0, brCoreSpan, 0);
    brCoreG.addColorStop(0.00, 'transparent');
    brCoreG.addColorStop(0.22, aPri(0.75));
    brCoreG.addColorStop(0.40, '#ffffff');
    brCoreG.addColorStop(0.58, cCore);
    brCoreG.addColorStop(0.78, aPri(0.58));
    brCoreG.addColorStop(1.00, 'transparent');

    ctx.fillStyle = brCoreG;
    ctx.beginPath();
    ctx.moveTo(-brCoreSpan, bhR * 0.04);
    ctx.bezierCurveTo(-brCoreSpan * 0.48, brMidTop * 0.72, -bhR * 0.95, brMidTop + bhR * 0.02, 0, brMidTop + bhR * 0.02);
    ctx.bezierCurveTo(bhR * 0.95, brMidTop + bhR * 0.02, brCoreSpan * 0.48, brMidTop * 0.72, brCoreSpan, bhR * 0.04);
    ctx.bezierCurveTo(brCoreSpan * 0.48, brMidTop + bhR * 0.14, bhR * 0.95, brMidTop + bhR * 0.18, 0, brMidTop + bhR * 0.18);
    ctx.bezierCurveTo(-bhR * 0.95, brMidTop + bhR * 0.18, -brCoreSpan * 0.48, brMidTop + bhR * 0.14, -brCoreSpan, bhR * 0.04);
    ctx.closePath();
    ctx.fill();

    drawPlasmaSwooshPass(true);

    ctx.restore();

    renderCapturedDebris(true);
}

// =========================================================================
// 5. PRE-CACHED BIOME GRADIENTS (ELIMINATES PER-FRAME GPU ALLOCATIONS!)
// =========================================================================
function invalidateBiomeCache() {
    cachedBiomeGrads.key = '';
    cachedBiomeGrads.sky = null;
    cachedBiomeGrads.extra = null;
    cosmicNebulaCache.lastTs = -9999;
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

    const cx = W * 0.5, u = Math.min(W, H), hType = theme.horizonType;
    const extra = {};

    if (hType === 'cyber') {
        const sunR = u * 0.132, cy = horizonY - sunR * 0.35;
        const g = ctx.createLinearGradient(cx, cy - sunR, cx, horizonY);
        g.addColorStop(0, '#e0f2fe'); g.addColorStop(0.25, '#00f5d4'); g.addColorStop(0.60, '#38bdf8'); g.addColorStop(1, '#ff007f');
        extra.sunBody = g;
        extra.beamL = ctx.createLinearGradient(0, horizonY, 0, 0);
        extra.beamL.addColorStop(0, 'rgba(0,245,212,0.18)'); extra.beamL.addColorStop(1, 'transparent');
        extra.beamR = ctx.createLinearGradient(0, horizonY, 0, 0);
        extra.beamR.addColorStop(0, 'rgba(244,114,182,0.18)'); extra.beamR.addColorStop(1, 'transparent');
    } else if (hType === 'monsoon') {
        extra.monBeam = ctx.createLinearGradient(0, horizonY * 0.55, 0, 0);
        extra.monBeam.addColorStop(0, 'rgba(52,211,153,0.16)'); extra.monBeam.addColorStop(1, 'transparent');
    } else if (hType === 'solar') {
        const r = u * 0.106, cy = horizonY - r * 1.54;
        const g = ctx.createRadialGradient(cx - r * 0.18, cy - r * 0.18, r * 0.06, cx, cy, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#fef08a'); g.addColorStop(0.76, '#fb923c'); g.addColorStop(1, '#ea580c');
        extra.solarDisc = g;
        // Cached radial plume gradient (reused for all 10 curved solar flares = ZERO per-frame allocations!)
        const pg = ctx.createRadialGradient(0, 0, r * 0.88, 0, 0, r * 2.15);
        pg.addColorStop(0.0, 'rgba(254,240,138,0.58)');
        pg.addColorStop(0.45, 'rgba(251,146,60,0.28)');
        pg.addColorStop(1.0, 'transparent');
        extra.solarPlume = pg;
        extra.pylonBeam = ctx.createLinearGradient(0, horizonY * 0.70, 0, 0);
        extra.pylonBeam.addColorStop(0, 'rgba(251,191,36,0.22)'); extra.pylonBeam.addColorStop(1, 'transparent');
    } else if (hType === 'cryo') {
        const bands = [
            { baseY: horizonY * 0.25, h: horizonY * 0.24, cBot: 'rgba(0,245,212,0.34)',   cMid: 'rgba(56,189,248,0.16)' },
            { baseY: horizonY * 0.36, h: horizonY * 0.22, cBot: 'rgba(56,189,248,0.30)',  cMid: 'rgba(167,139,250,0.16)' },
            { baseY: horizonY * 0.45, h: horizonY * 0.18, cBot: 'rgba(125,211,252,0.24)', cMid: 'rgba(52,211,153,0.12)' }
        ];
        extra.auroraGrads = bands.map(ab => {
            const ag = ctx.createLinearGradient(0, ab.baseY + 20, 0, Math.max(0, ab.baseY - ab.h));
            ag.addColorStop(0.0, 'transparent'); ag.addColorStop(0.14, ab.cBot); ag.addColorStop(0.55, ab.cMid); ag.addColorStop(1.0, 'transparent');
            return ag;
        });
        extra.cryoBeam = ctx.createLinearGradient(cx, horizonY, cx, 0);
        extra.cryoBeam.addColorStop(0.0, 'rgba(56,189,248,0.28)'); extra.cryoBeam.addColorStop(0.45, 'rgba(186,230,253,0.18)'); extra.cryoBeam.addColorStop(1.0, 'transparent');
    } else if (hType === 'bio') {
        const treeH = H * 0.255, crownY = horizonY - treeH * 0.64;
        extra.tendrilGrad = ctx.createLinearGradient(0, crownY - 24, 0, horizonY - 8);
        extra.tendrilGrad.addColorStop(0.0, 'rgba(74,222,128,0.58)');
        extra.tendrilGrad.addColorStop(0.68, 'rgba(0,245,212,0.75)');
        extra.tendrilGrad.addColorStop(1.0, 'rgba(167,243,208,0.14)');
    } else if (hType === 'eclipse') {
        const r = u * 0.104, ecy = horizonY - r * 1.56;
        // Cached radial corona streamer gradient (replaces 10 per-frame gradients!)
        const sg = ctx.createRadialGradient(0, 0, r * 0.90, 0, 0, r * 2.55);
        sg.addColorStop(0.0, 'rgba(253,164,175,0.48)');
        sg.addColorStop(0.45, 'rgba(244,63,94,0.20)');
        sg.addColorStop(1.0, 'transparent');
        extra.eclStreamer = sg;
        const rimG = ctx.createRadialGradient(cx, ecy, r * 0.92, cx, ecy, r * 1.24);
        rimG.addColorStop(0.0, '#040002'); rimG.addColorStop(0.32, '#ffe4e6'); rimG.addColorStop(0.55, 'rgba(244,63,94,0.75)'); rimG.addColorStop(1.0, 'transparent');
        extra.eclRim = rimG;
    } else if (hType === 'dune') {
        const r1 = u * 0.086, cx1 = cx + W * 0.13, cy1 = horizonY - H * 0.205;
        const g1 = ctx.createRadialGradient(cx1 - r1 * 0.16, cy1 - r1 * 0.18, r1 * 0.08, cx1, cy1, r1);
        g1.addColorStop(0, '#fffbeb'); g1.addColorStop(0.45, '#fde047'); g1.addColorStop(0.80, '#f97316'); g1.addColorStop(1, '#c2410c');
        extra.duneSun1 = g1;
        extra.duneSunMist = ctx.createLinearGradient(cx1, cy1, cx1, cy1 + r1);
        extra.duneSunMist.addColorStop(0.0, 'transparent'); extra.duneSunMist.addColorStop(0.65, 'rgba(217,119,6,0.18)'); extra.duneSunMist.addColorStop(1.0, 'rgba(92,38,10,0.55)');
        extra.duneBeacon = ctx.createLinearGradient(0, horizonY * 0.65, 0, 0);
        extra.duneBeacon.addColorStop(0.0, 'rgba(254,240,138,0.24)'); extra.duneBeacon.addColorStop(0.45, 'rgba(245,158,11,0.07)'); extra.duneBeacon.addColorStop(1.0, 'transparent');
        extra.pyrShadow = ctx.createLinearGradient(0, horizonY, 0, horizonY - H * 0.16);
        extra.pyrShadow.addColorStop(0.0, '#120601'); extra.pyrShadow.addColorStop(1.0, '#271004');
        extra.pyrLit = ctx.createLinearGradient(0, horizonY - H * 0.16, 0, horizonY);
        extra.pyrLit.addColorStop(0.0, '#6e320b'); extra.pyrLit.addColorStop(0.55, '#3b1905'); extra.pyrLit.addColorStop(1.0, '#1d0a02');
        extra.capGold = ctx.createLinearGradient(0, horizonY - H * 0.18, 0, horizonY - H * 0.08);
        extra.capGold.addColorStop(0.0, '#fffbeb'); extra.capGold.addColorStop(0.55, '#fde047'); extra.capGold.addColorStop(1.0, '#d97706');
    } else if (hType === 'sakura') {
        const mr = u * 0.092, mcy = horizonY - H * 0.25;
        const g = ctx.createRadialGradient(cx - mr * 0.22, mcy - mr * 0.22, mr * 0.08, cx, mcy, mr);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.62, '#fce7f3'); g.addColorStop(1, '#f472b6');
        extra.moonDisc = g;
    } else if (hType === 'saturn') {
        const r = u * 0.102, cy = horizonY - r * 1.54;
        const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.32, r * 0.06, cx, cy, r * 1.08);
        g.addColorStop(0, '#e0e7ff'); g.addColorStop(0.26, '#818cf8'); g.addColorStop(0.64, '#312e81'); g.addColorStop(1, '#09071a');
        extra.saturnGlobe = g;
        const sh = ctx.createRadialGradient(cx - r * 0.42, cy - r * 0.38, r * 0.35, cx + r * 0.25, cy + r * 0.25, r * 1.25);
        sh.addColorStop(0, 'rgba(2,3,10,0)'); sh.addColorStop(0.55, 'rgba(2,3,10,0.18)'); sh.addColorStop(1, 'rgba(2,3,10,0.88)');
        extra.saturnShadow = sh;
    }

    cachedBiomeGrads.extra = extra;
    return cachedBiomeGrads;
}

// =========================================================================
// 6. ALL 14 OPTIMIZED, FULL-BUDGET STYLIZED DIMENSIONS
// =========================================================================
function renderUniqueDimensionHorizon(W, H, horizonY, theme, now, dynamicWorldColor, cosmicHue, cosmicPalette = null) {
    const cx = W * 0.5, u = Math.min(W, H);
    const gs = RS.state.gameState, gfx = RS.state.globalSettings.graphics;
    const showP = gfx.pillars;
    const isEp250Active = Boolean(gs.running && gs.epoch === 250);
    const hType = isEp250Active ? 'cosmic250' : (theme.horizonType || 'cyber');
    const extra = cachedBiomeGrads.extra || {};

    ctx.save();
    try {
        ctx.beginPath();
        ctx.rect(0, 0, W, horizonY);
        ctx.clip();

        // -----------------------------------------------------------------
        // 14. COSMIC SINGULARITY / EPOCH 250
        // -----------------------------------------------------------------
        if (hType === 'cosmic250') {
            const pal = cosmicPalette || getLiveCosmicPalette(now);
            renderCosmicSingularityScene(W, H, horizonY, now, pal);
            return;
        }

        // -----------------------------------------------------------------
        // 1. CYBER VOID (Textured Dual Neon Nebula + Synthwave Sun + Batched Megacity + Spinners)
        // -----------------------------------------------------------------
        if (hType === 'cyber') {
            const sunR = u * 0.132, cy = horizonY - sunR * 0.35;
            const cybL = getTintedCloudSprite('cyb_nebL', 0, '#00f5d4');
            const cybR = getTintedCloudSprite('cyb_nebR', 1, '#ff007f');
            ctx.save();
            ctx.globalAlpha = 0.22;
            ctx.drawImage(cybL, cx - W * 0.52 + Math.sin(now * 0.0004) * 20, horizonY * 0.08, W * 0.55, horizonY * 0.72);
            ctx.drawImage(cybR, cx - W * 0.03 - Math.sin(now * 0.0004) * 20, horizonY * 0.06, W * 0.55, horizonY * 0.72);
            ctx.restore();
            stampGlow(cx, cy, sunR * 2.5, sunR * 2.2, 'cyb_sun', 'rgba(56,189,248,0.34)', 'rgba(236,72,153,0.12)');

            if (showP) {
                [-1, 1].forEach((s, i) => {
                    const bx = cx + s * W * 0.24, ang = Math.sin(now * 0.0012 + i * 1.7) * 0.34;
                    const tx = bx + Math.sin(ang) * horizonY * 1.1;
                    ctx.fillStyle = i === 0 ? (extra.beamL || 'rgba(0,245,212,0.12)') : (extra.beamR || 'rgba(244,114,182,0.12)');
                    ctx.beginPath(); ctx.moveTo(bx - 5, horizonY); ctx.lineTo(tx - 34, 0); ctx.lineTo(tx + 34, 0); ctx.lineTo(bx + 5, horizonY); ctx.closePath(); ctx.fill();
                });
            }

            ctx.save();
            ctx.beginPath(); ctx.arc(cx, cy, sunR, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = extra.sunBody || '#38bdf8';
            ctx.fillRect(cx - sunR, cy - sunR, sunR * 2, sunR * 2);
            const scanOff = (now * 0.014) % (sunR * 0.14);
            ctx.fillStyle = theme.skyBot;
            for (let s = 0; s < 6; s++) {
                const sy = horizonY - s * (sunR * 0.14) - scanOff;
                if (sy > cy - sunR * 0.15) ctx.fillRect(cx - sunR, sy, sunR * 2, 1.8 + (5 - s) * 0.55);
            }
            ctx.restore();

            // Batched far megacity silhouette
            const farCnt = 18, farW = W / farCnt;
            ctx.fillStyle = '#070f24';
            ctx.beginPath();
            for (let b = 0; b < farCnt; b++) {
                const bx = b * farW, distC = Math.abs((bx + farW * 0.5) - cx) / (W * 0.5);
                const bh = (22 + ((b * 53) % 44)) * (0.55 + distC * 0.72);
                ctx.rect(bx, horizonY - bh, farW + 1, bh);
            }
            ctx.fill();

            // Flying cyberpunk spinner traffic
            for (let f = 0; f < 6; f++) {
                const dir = f % 2 === 0 ? 1 : -1;
                const fx = ((now * (0.068 + f * 0.016) * dir + f * 240) % W + W) % W;
                const fy = horizonY - 46 - f * 14 + Math.sin(now * 0.003 + f) * 3.5;
                ctx.fillStyle = dir > 0 ? 'rgba(0,245,212,0.85)' : 'rgba(255,0,127,0.85)';
                ctx.fillRect(fx, fy, 16, 1.8);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(dir > 0 ? fx + 13.5 : fx, fy, 2.8, 1.8);
            }

            // Batched foreground megacity fills + neon accents
            const bCount = 24, bw = W / bCount;
            ctx.fillStyle = '#040711';
            ctx.beginPath();
            for (let b = 0; b < bCount; b++) {
                const bx = b * bw, distC = Math.abs((bx + bw * 0.5) - cx) / (W * 0.5);
                const bh = (16 + ((b * 41) % 42)) * (0.42 + distC * 0.78);
                ctx.rect(bx, horizonY - bh, bw + 1, bh);
            }
            ctx.fill();

            for (let b = 0; b < bCount; b++) {
                const bx = b * bw, distC = Math.abs((bx + bw * 0.5) - cx) / (W * 0.5);
                const bh = (16 + ((b * 41) % 42)) * (0.42 + distC * 0.78);
                ctx.strokeStyle = (b % 3 === 0 ? 'rgba(244,114,182,0.34)' : 'rgba(56,189,248,0.36)');
                ctx.lineWidth = 1; ctx.strokeRect(bx, horizonY - bh, bw, bh);
                const holoA = 0.35 + 0.35 * Math.sin(now * 0.004 + b * 1.7);
                ctx.fillStyle = (b & 1) ? `rgba(56,189,248,${holoA})` : `rgba(244,114,182,${holoA})`;
                ctx.fillRect(bx + 3, horizonY - bh + 4, Math.max(2, bw - 6), 2.2);
                const pulseY = horizonY - ((now * 0.034 + b * 19) % Math.max(8, bh - 6));
                ctx.fillStyle = (b & 1) ? '#00f5d4' : '#f472b6';
                ctx.fillRect(bx + bw * 0.5 - 1.2, pulseY, 2.4, 3.8);
                if (bh > 32) {
                    ctx.beginPath(); ctx.moveTo(bx + bw * 0.5, horizonY - bh); ctx.lineTo(bx + bw * 0.5, horizonY - bh - 11); ctx.stroke();
                    if (Math.sin(now * 0.0055 + b) > 0.2) { ctx.fillStyle = '#ff1e42'; ctx.beginPath(); ctx.arc(bx + bw * 0.5, horizonY - bh - 12, 1.7, 0, Math.PI * 2); ctx.fill(); }
                }
            }
        }

        // -----------------------------------------------------------------
        // 2. MONSOON GLARE (Textured Fractal Storm Clouds + Forked Lightning + Batched Mega-Bridge)
        // -----------------------------------------------------------------
        else if (hType === 'monsoon') {
            const flashPhase = Math.floor(now * 0.0085) % 13;
            const isLightning = flashPhase === 0;
            const lx = cx + Math.sin(Math.floor(now * 0.0012) * 3.7) * W * 0.24;

            const cloudSpr = getTintedCloudSprite(isLightning ? 'mon_cl_lit' : 'mon_cl_drk', 0, isLightning ? '#34d399' : '#0f363e');
            ctx.save();
            ctx.globalAlpha = isLightning ? 0.52 : 0.62;
            for (let c = 0; c < 6; c++) {
                const clx = ((c * W * 0.22 + now * (0.016 + (c % 2) * 0.006)) % (W + 320)) - 160;
                const cly = horizonY * (0.04 + (c % 3) * 0.10);
                ctx.drawImage(cloudSpr, clx - W * 0.18, cly, W * 0.36, horizonY * 0.44);
            }
            ctx.restore();
            stampGlow(cx, horizonY, W * 0.48, H * 0.15, 'mon_haze', 'rgba(16,185,129,0.24)', 'rgba(14,116,144,0.07)');

            if (isLightning) {
                stampGlow(lx, horizonY * 0.28, u * 0.30, u * 0.24, 'mon_bolt_gl', 'rgba(167,243,208,0.40)', 'rgba(16,185,129,0.12)');
                ctx.strokeStyle = '#ecfdf5'; ctx.lineWidth = 2.3;
                ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx - 16, horizonY * 0.34); ctx.lineTo(lx + 12, horizonY * 0.52); ctx.lineTo(lx - 18, horizonY); ctx.stroke();
                ctx.strokeStyle = 'rgba(52,211,153,0.70)'; ctx.lineWidth = 1.3;
                ctx.beginPath(); ctx.moveTo(lx - 16, horizonY * 0.34); ctx.lineTo(lx - 54, horizonY * 0.68); ctx.moveTo(lx + 12, horizonY * 0.52); ctx.lineTo(lx + 44, horizonY * 0.84); ctx.stroke();
            }

            const spanW = W * 0.26, towerH = H * 0.20, deckY = horizonY - H * 0.048;
            const waveX = cx - spanW + ((now * 0.18) % (spanW * 2));
            // Batched normal cables (1 stroke!) + lit wave cables (1 stroke!)
            ctx.strokeStyle = 'rgba(16,185,129,0.34)'; ctx.lineWidth = 1.1;
            ctx.beginPath();
            for (let x = cx - spanW; x <= cx + spanW; x += 16) {
                if (Math.abs(x - waveX) < 42) continue;
                const norm = (x - cx) / spanW;
                const cableY = (horizonY - towerH) + (1 - norm * norm) * (deckY - (horizonY - towerH) - 6);
                ctx.moveTo(x, cableY); ctx.lineTo(x, deckY);
            }
            ctx.stroke();

            ctx.strokeStyle = 'rgba(110,231,183,0.78)'; ctx.lineWidth = 1.65;
            ctx.beginPath();
            for (let x = cx - spanW; x <= cx + spanW; x += 16) {
                if (Math.abs(x - waveX) >= 42) continue;
                const norm = (x - cx) / spanW;
                const cableY = (horizonY - towerH) + (1 - norm * norm) * (deckY - (horizonY - towerH) - 6);
                ctx.moveTo(x, cableY); ctx.lineTo(x, deckY);
            }
            ctx.stroke();

            ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(cx - spanW, horizonY - towerH); ctx.quadraticCurveTo(cx, deckY - 6, cx + spanW, horizonY - towerH);
            ctx.moveTo(0, deckY); ctx.lineTo(cx - spanW, horizonY - towerH);
            ctx.moveTo(cx + spanW, horizonY - towerH); ctx.lineTo(W, deckY);
            ctx.stroke();
            ctx.fillStyle = '#041214'; ctx.fillRect(0, deckY, W, 4.5);

            for (let tr = 0; tr < 12; tr++) {
                const tx = ((now * (tr % 2 === 0 ? 0.088 : -0.078) + tr * 125) % W + W) % W;
                ctx.fillStyle = tr % 2 === 0 ? '#fef08a' : '#ff1e42';
                ctx.fillRect(tx, deckY - 2, 7.5, 1.8);
            }
            [-1, 1].forEach((s, idx) => {
                const tx = cx + s * spanW;
                if (showP) {
                    const beamA = Math.sin(now * 0.0014 + idx * 2.2) * 0.38;
                    const bx = tx + Math.sin(beamA) * horizonY;
                    ctx.fillStyle = extra.monBeam || 'rgba(52,211,153,0.14)';
                    ctx.beginPath(); ctx.moveTo(tx - 4, horizonY - towerH); ctx.lineTo(bx - 26, 0); ctx.lineTo(bx + 26, 0); ctx.lineTo(tx + 4, horizonY - towerH); ctx.closePath(); ctx.fill();
                }
                ctx.fillStyle = '#05191d'; ctx.strokeStyle = '#10b981'; ctx.lineWidth = 1.7;
                ctx.beginPath(); ctx.moveTo(tx - 12, horizonY); ctx.lineTo(tx - 6, horizonY - towerH); ctx.lineTo(tx + 6, horizonY - towerH); ctx.lineTo(tx + 12, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = 'rgba(16,185,129,0.5)'; ctx.fillRect(tx - 7, horizonY - towerH * 0.65, 14, 2.5); ctx.fillRect(tx - 9, horizonY - towerH * 0.35, 18, 2.5);
                const beaconR = 2.4 + Math.sin(now * 0.008 + idx * Math.PI) * 1.1;
                stampGlow(tx, horizonY - towerH - 3, 12, 12, 'mon_bcn', 'rgba(52,211,153,0.65)', 'rgba(16,185,129,0.18)');
                ctx.fillStyle = '#a7f3d0'; ctx.beginPath(); ctx.arc(tx, horizonY - towerH - 3, beaconR, 0, Math.PI * 2); ctx.fill();
            });
        }

        // -----------------------------------------------------------------
        // 3. SOLAR OVERDRIVE (Cached Plumes + 3D Dyson Collector Ring + Prominences + Siphon Monoliths)
        // -----------------------------------------------------------------
        else if (hType === 'solar') {
            const r = u * 0.106, cy = horizonY - r * 1.54;
            const dysonTilt = -0.20 + Math.sin(now * 0.0007) * 0.03;

            stampGlow(cx, horizonY, W * 0.64, H * 0.20, 'sol_hor', 'rgba(249,115,22,0.34)', 'rgba(190,18,60,0.09)');
            stampGlow(cx, cy, r * 3.6, r * 3.2, 'sol_cor', 'rgba(251,146,60,0.50)', 'rgba(234,88,12,0.14)');
            stampGlow(cx, cy, r * 1.8, r * 1.8, 'sol_in', 'rgba(254,240,138,0.60)', 'rgba(245,158,11,0.18)');

            ctx.save();
            ctx.translate(cx, cy);
            // 10 curved volumetric corona plumes sharing 1 pre-cached radial gradient (ZERO per-frame gradient allocations!)
            ctx.fillStyle = extra.solarPlume || 'rgba(251,146,60,0.38)';
            ctx.beginPath();
            for (let p = 0; p < 10; p++) {
                const baseA = (p / 10) * Math.PI * 2 + now * 0.00032 * (p % 2 === 0 ? 1 : -0.65);
                const curl = Math.sin(now * 0.0022 + p * 1.8) * 0.16;
                const len = r * (1.58 + (p % 3) * 0.26 + Math.sin(now * 0.0028 + p) * 0.14);
                const spread = 0.22 + (p % 2) * 0.06;
                const x1 = Math.cos(baseA - spread) * r * 0.92, y1 = Math.sin(baseA - spread) * r * 0.92;
                const x2 = Math.cos(baseA + spread) * r * 0.92, y2 = Math.sin(baseA + spread) * r * 0.92;
                const xm = Math.cos(baseA + curl * 0.45) * (r * 1.24), ym = Math.sin(baseA + curl * 0.45) * (r * 1.24);
                const xt = Math.cos(baseA + curl) * len, yt = Math.sin(baseA + curl) * len;
                ctx.moveTo(x1, y1); ctx.quadraticCurveTo(xm, ym, xt, yt); ctx.quadraticCurveTo(xm, ym, x2, y2); ctx.closePath();
            }
            ctx.fill();

            // Magnetic prominence loops + racing plasma beads
            for (let i = 0; i < 5; i++) {
                const baseA = (i / 5) * Math.PI * 2 + now * 0.00055;
                const spanA = 0.42 + (i % 2) * 0.12;
                const archH = r * (1.30 + Math.sin(now * 0.0034 + i * 2.1) * 0.11);
                const a1 = baseA - spanA * 0.5, a2 = baseA + spanA * 0.5;
                const p1x = Math.cos(a1) * r * 0.96, p1y = Math.sin(a1) * r * 0.96;
                const cpx = Math.cos(baseA) * archH, cpy = Math.sin(baseA) * archH;
                const p2x = Math.cos(a2) * r * 0.96, p2y = Math.sin(a2) * r * 0.96;

                ctx.strokeStyle = i % 2 === 0 ? 'rgba(251,146,60,0.82)' : 'rgba(254,240,138,0.72)';
                ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.quadraticCurveTo(cpx, cpy, p2x, p2y); ctx.stroke();

                const pt = (now * 0.0012 + i * 0.2) % 1, inv = 1 - pt;
                const kx = inv * inv * p1x + 2 * inv * pt * cpx + pt * pt * p2x;
                const ky = inv * inv * p1y + 2 * inv * pt * cpy + pt * pt * p2y;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(kx, ky, 2.4, 0, Math.PI * 2); ctx.fill();
            }

            // Back Pass of Tilted 3D Dyson Orbital Collector Ring
            ctx.save();
            ctx.rotate(dysonTilt);
            const dRx = r * 1.72, dRy = r * 0.36;
            ctx.strokeStyle = 'rgba(251,191,36,0.55)'; ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.ellipse(0, 0, dRx, dRy, 0, Math.PI, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(254,240,138,0.72)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.ellipse(0, 0, dRx * 1.07, dRy * 1.07, 0, Math.PI, Math.PI * 2); ctx.stroke();
            for (let n = 0; n < 8; n++) {
                const na = (n / 8) * Math.PI * 2 + now * 0.0011;
                if (Math.sin(na) >= 0) continue;
                ctx.fillStyle = '#fde68a';
                ctx.fillRect(Math.cos(na) * dRx - 2.5, Math.sin(na) * dRy - 2, 5, 4);
            }
            ctx.restore();
            ctx.restore();

            ctx.save();
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = extra.solarDisc || '#fff7ed';
            ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            for (let sw = 0; sw < 3; sw++) {
                const sx = cx + Math.sin(now * 0.0014 + sw * 2.1) * r * 0.45;
                const sy = cy + (sw - 1) * r * 0.34;
                ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2.4;
                ctx.beginPath(); ctx.ellipse(sx, sy, r * 0.48, r * 0.16, 0.25, 0, Math.PI); ctx.stroke();
            }
            ctx.restore();

            // Front Pass of Dyson Collector Ring
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(dysonTilt);
            const dRxF = r * 1.72, dRyF = r * 0.36;
            ctx.strokeStyle = '#24090e'; ctx.lineWidth = 5.4;
            ctx.beginPath(); ctx.ellipse(0, 0, dRxF, dRyF, 0, 0, Math.PI); ctx.stroke();
            ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.ellipse(0, 0, dRxF, dRyF, 0, 0, Math.PI); ctx.stroke();
            ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.ellipse(0, 0, dRxF * 1.07, dRyF * 1.07, 0, 0, Math.PI); ctx.stroke();
            for (let n = 0; n < 8; n++) {
                const na = (n / 8) * Math.PI * 2 + now * 0.0011;
                if (Math.sin(na) < 0) continue;
                const nx = Math.cos(na) * dRxF, ny = Math.sin(na) * dRyF;
                ctx.fillStyle = '#1d070c'; ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.2;
                ctx.fillRect(nx - 4.5, ny - 3, 9, 6); ctx.strokeRect(nx - 4.5, ny - 3, 9, 6);
                ctx.fillStyle = '#ffffff'; ctx.fillRect(nx - 1.5, ny - 1, 3, 2);
            }
            ctx.restore();

            ctx.fillStyle = '#1c060d';
            ctx.beginPath(); ctx.moveTo(0, horizonY);
            ctx.lineTo(W * 0.10, horizonY - H * 0.068); ctx.lineTo(W * 0.21, horizonY - H * 0.044);
            ctx.lineTo(W * 0.34, horizonY - H * 0.018); ctx.lineTo(W * 0.66, horizonY - H * 0.018);
            ctx.lineTo(W * 0.79, horizonY - H * 0.046); ctx.lineTo(W * 0.90, horizonY - H * 0.072);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            [-1, 1].forEach((s, idx) => {
                const bob = Math.sin(now * 0.0028 + s * 1.4) * 5.2;
                const px = cx + s * (W * 0.28), py = horizonY - H * 0.135 + bob;
                const ex = cx + s * r * 1.02;

                if (showP) {
                    ctx.fillStyle = extra.pylonBeam || 'rgba(251,191,36,0.16)';
                    ctx.fillRect(px - 3.5, 0, 7, py);
                }

                const cpx = (px + cx) * 0.5, cpy = cy - 26 + bob;
                for (let st = 0; st < 2; st++) {
                    const waveY = Math.sin(now * 0.0045 + st * Math.PI + idx) * 9;
                    ctx.strokeStyle = st === 0 ? 'rgba(254,240,138,0.65)' : 'rgba(249,115,22,0.52)';
                    ctx.lineWidth = st === 0 ? 2.0 : 1.35;
                    ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(cpx, cpy + waveY, ex, cy); ctx.stroke();
                }
                for (let p = 0; p < 3; p++) {
                    const t = (now * 0.00095 + p * 0.333) % 1, inv = 1 - t;
                    const kx = inv * inv * ex + 2 * inv * t * cpx + t * t * px;
                    const ky = inv * inv * cy + 2 * inv * t * cpy + t * t * py;
                    stampGlow(kx, ky, 8, 8, 'sol_pkt', 'rgba(255,255,255,0.9)', 'rgba(251,146,60,0.3)');
                    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(kx, ky, 2.3, 0, Math.PI * 2); ctx.fill();
                }

                ctx.fillStyle = '#17050a'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(px - 22, horizonY); ctx.lineTo(px - 14, py + 24); ctx.lineTo(px - 6, py + 32);
                ctx.lineTo(px + 6, py + 32); ctx.lineTo(px + 14, py + 24); ctx.lineTo(px + 22, horizonY);
                ctx.closePath(); ctx.fill(); ctx.stroke();

                stampGlow(px, py, 24, 24, 'sol_core', 'rgba(254,240,138,0.68)', 'rgba(249,115,22,0.18)');
                ctx.fillStyle = '#26080f'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
                ctx.beginPath(); ctx.moveTo(px, py - 24); ctx.lineTo(px + 16, py); ctx.lineTo(px, py + 24); ctx.lineTo(px - 16, py); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = 'rgba(251,191,36,0.34)';
                ctx.beginPath(); ctx.moveTo(px, py - 24); ctx.lineTo(px + 16, py); ctx.lineTo(px, py + 24); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, 3.8, 0, Math.PI * 2); ctx.fill();
            });
        }

        // -----------------------------------------------------------------
        // 4. CRYO-SINGULARITY (Cached Silky Aurora + Levitating Cryo-Monolith + Textured Arctic Mist)
        // -----------------------------------------------------------------
        else if (hType === 'cryo') {
            stampGlow(cx, horizonY, W * 0.58, H * 0.17, 'cryo_hor', 'rgba(56,189,248,0.28)', 'rgba(14,165,233,0.07)');

            if (showP && extra.auroraGrads) {
                const auroraMeta = [
                    { baseY: horizonY * 0.25, cBot: 'rgba(0,245,212,0.34)',   spd: 0.0011,  freq: 0.0042, amp: 20 },
                    { baseY: horizonY * 0.36, cBot: 'rgba(56,189,248,0.30)',  spd: -0.0009, freq: 0.0056, amp: 17 },
                    { baseY: horizonY * 0.45, cBot: 'rgba(125,211,252,0.24)', spd: 0.0014,  freq: 0.0036, amp: 14 }
                ];
                const stepX = Math.max(20, Math.round(W / 32));
                for (let b = 0; b < auroraMeta.length; b++) {
                    const ab = auroraMeta[b];
                    ctx.fillStyle = extra.auroraGrads[b];
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    for (let x = 0; x <= W + stepX; x += stepX) {
                        const y = ab.baseY + Math.sin(x * ab.freq + now * ab.spd + b * 2.1) * ab.amp + Math.cos(x * ab.freq * 1.9 - now * ab.spd * 1.3) * (ab.amp * 0.35);
                        ctx.lineTo(x, y);
                    }
                    ctx.lineTo(W + stepX, 0);
                    ctx.closePath();
                    ctx.fill();

                    ctx.strokeStyle = ab.cBot;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    for (let x = 0; x <= W + stepX; x += stepX) {
                        const y = ab.baseY + Math.sin(x * ab.freq + now * ab.spd + b * 2.1) * ab.amp + Math.cos(x * ab.freq * 1.9 - now * ab.spd * 1.3) * (ab.amp * 0.35);
                        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                }
            }

            ctx.fillStyle = 'rgba(10,44,82,0.72)';
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            [[0.06, 0.12], [0.14, 0.19], [0.22, 0.10], [0.31, 0.17], [0.40, 0.08], [0.50, 0.13], [0.60, 0.08], [0.69, 0.18], [0.78, 0.11], [0.87, 0.20], [0.95, 0.11]]
                .forEach(([fx, fh]) => ctx.lineTo(W * fx, horizonY - H * fh));
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            const monY = horizonY - H * 0.215 + Math.sin(now * 0.0022) * 5.5;
            const monH = u * 0.118, monW = u * 0.044;

            if (showP) {
                ctx.fillStyle = extra.cryoBeam || 'rgba(125,211,252,0.22)';
                ctx.beginPath();
                ctx.moveTo(cx - monW * 0.65, horizonY); ctx.lineTo(cx - monW * 0.22, 0);
                ctx.lineTo(cx + monW * 0.22, 0); ctx.lineTo(cx + monW * 0.65, horizonY);
                ctx.closePath(); ctx.fill();
            }

            stampGlow(cx, monY, monH * 1.9, monH * 1.5, 'cryo_c', 'rgba(186,230,253,0.44)', 'rgba(56,189,248,0.12)');

            const drawCryoRings = (frontPass) => {
                ctx.save();
                ctx.translate(cx, monY);
                const rings = [
                    { rx: monH * 1.32, ry: monH * 0.34, rot: -0.22, spd: 0.0018,  col: 'rgba(125,211,252,0.75)', cnt: 6 },
                    { rx: monH * 1.05, ry: monH * 0.28, rot:  0.24, spd: -0.0023, col: 'rgba(167,243,208,0.68)', cnt: 5 }
                ];
                rings.forEach(rg => {
                    ctx.save();
                    ctx.rotate(rg.rot);
                    ctx.strokeStyle = rg.col; ctx.lineWidth = 1.45;
                    ctx.beginPath();
                    if (frontPass) ctx.ellipse(0, 0, rg.rx, rg.ry, 0, 0, Math.PI);
                    else ctx.ellipse(0, 0, rg.rx, rg.ry, 0, Math.PI, Math.PI * 2);
                    ctx.stroke();

                    for (let s = 0; s < rg.cnt; s++) {
                        const sa = (s / rg.cnt) * Math.PI * 2 + now * rg.spd;
                        if ((Math.sin(sa) >= 0) !== frontPass) continue;
                        const sx = Math.cos(sa) * rg.rx, sy = Math.sin(sa) * rg.ry;
                        const sz = frontPass ? 5.2 : 3.6;
                        ctx.fillStyle = s % 2 === 0 ? '#ffffff' : '#7dd3fc';
                        ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 0.9;
                        ctx.beginPath();
                        ctx.moveTo(sx, sy - sz * 1.3); ctx.lineTo(sx + sz * 0.72, sy);
                        ctx.lineTo(sx, sy + sz * 1.3); ctx.lineTo(sx - sz * 0.72, sy);
                        ctx.closePath(); ctx.fill(); ctx.stroke();
                    }
                    ctx.restore();
                });
                ctx.restore();
            };

            drawCryoRings(false);

            ctx.save();
            ctx.translate(cx, monY);
            ctx.fillStyle = '#082f54'; ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, -monH); ctx.lineTo(monW, -monH * 0.20); ctx.lineTo(monW * 0.72, monH * 0.52);
            ctx.lineTo(0, monH); ctx.lineTo(-monW * 0.72, monH * 0.52); ctx.lineTo(-monW, -monH * 0.20);
            ctx.closePath(); ctx.fill(); ctx.stroke();

            ctx.fillStyle = 'rgba(186,230,253,0.44)';
            ctx.beginPath();
            ctx.moveTo(0, -monH); ctx.lineTo(monW, -monH * 0.20); ctx.lineTo(monW * 0.72, monH * 0.52);
            ctx.lineTo(0, monH); ctx.lineTo(monW * 0.16, 0); ctx.closePath(); ctx.fill();

            const corePulse = 0.85 + 0.15 * Math.sin(now * 0.005);
            ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.25;
            ctx.beginPath(); ctx.moveTo(0, -monH); ctx.lineTo(0, monH); ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(0, -monH * 0.34 * corePulse); ctx.lineTo(monW * 0.34 * corePulse, 0);
            ctx.lineTo(0, monH * 0.34 * corePulse); ctx.lineTo(-monW * 0.34 * corePulse, 0);
            ctx.closePath(); ctx.fill();
            ctx.restore();

            drawCryoRings(true);

            [
                { ox: -0.39, h: 0.155, w: 0.032, tilt: -0.14 },
                { ox: -0.27, h: 0.125, w: 0.026, tilt:  0.10 },
                { ox: -0.17, h: 0.095, w: 0.022, tilt: -0.08 },
                { ox:  0.17, h: 0.095, w: 0.022, tilt:  0.08 },
                { ox:  0.27, h: 0.130, w: 0.026, tilt: -0.10 },
                { ox:  0.39, h: 0.160, w: 0.032, tilt:  0.14 }
            ].forEach((cc, idx) => {
                const bx = cx + cc.ox * W, ch = H * cc.h, cw = W * cc.w;
                ctx.save();
                ctx.translate(bx, horizonY); ctx.rotate(cc.tilt);
                ctx.fillStyle = '#041a34'; ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.4;
                ctx.beginPath(); ctx.moveTo(-cw, 0); ctx.lineTo(-cw * 0.72, -ch * 0.72); ctx.lineTo(0, -ch); ctx.lineTo(cw * 0.72, -ch * 0.72); ctx.lineTo(cw, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = 'rgba(186,230,253,0.32)';
                ctx.beginPath(); ctx.moveTo(0, -ch); ctx.lineTo(cw * 0.72, -ch * 0.72); ctx.lineTo(cw, 0); ctx.lineTo(cw * 0.08, 0); ctx.closePath(); ctx.fill();
                const sideDir = idx < 3 ? 1 : -1;
                ctx.fillStyle = '#072a4f'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.1;
                ctx.beginPath(); ctx.moveTo(sideDir * cw * 0.55, 0); ctx.lineTo(sideDir * cw * 1.45, -ch * 0.56); ctx.lineTo(sideDir * cw * 1.55, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.restore();
            });

            // Textured drifting snow-mist clouds
            const mistSpr = getTintedCloudSprite('cryo_mst', 2, '#bae6fd');
            ctx.save(); ctx.globalAlpha = 0.20;
            for (let m = 0; m < 4; m++) {
                const mx = ((now * (0.025 + m * 0.008) + m * W * 0.31) % (W + 320)) - 160;
                ctx.drawImage(mistSpr, mx - W * 0.18, horizonY - 46 - (m % 2) * 14, W * 0.36, 62);
            }
            ctx.restore();
        }

        // -----------------------------------------------------------------
        // 5. BIO-LUMINESCENT (Sacred Bioluminescent World-Tree + Cached Tendrils + Batched Fireflies)
        // -----------------------------------------------------------------
        else if (hType === 'bio') {
            const treeH = H * 0.255, treeTopY = horizonY - treeH;
            const sway = Math.sin(now * 0.0017) * 5.2;

            stampGlow(cx, horizonY, W * 0.56, H * 0.17, 'bio_hor', 'rgba(16,185,129,0.26)', 'rgba(0,245,212,0.06)');
            stampGlow(cx + sway * 0.6, treeTopY + treeH * 0.28, u * 0.30, u * 0.17, 'bio_can', 'rgba(0,245,212,0.26)', 'rgba(34,197,94,0.08)');

            ctx.fillStyle = '#03170d';
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            ctx.quadraticCurveTo(W * 0.14, horizonY - H * 0.056, W * 0.28, horizonY - H * 0.024);
            ctx.quadraticCurveTo(W * 0.50, horizonY - H * 0.072, W * 0.72, horizonY - H * 0.026);
            ctx.quadraticCurveTo(W * 0.88, horizonY - H * 0.058, W, horizonY - H * 0.018);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            // Batched valley fireflies (2 draw calls instead of 18!)
            for (let pass = 0; pass < 2; pass++) {
                ctx.fillStyle = pass === 0 ? 'rgba(74,222,128,0.72)' : 'rgba(0,245,212,0.72)';
                ctx.beginPath();
                for (let sp = pass; sp < 18; sp += 2) {
                    const p = (now * (0.00024 + (sp % 3) * 0.00007) + sp * 0.055) % 1;
                    const sx = cx + ((sp * 137) % Math.max(100, W * 0.82)) - W * 0.41 + Math.sin(now * 0.0026 + sp) * 16;
                    const sy = horizonY - p * (horizonY * 0.88);
                    const rad = (1 - p * 0.35) * 2.1;
                    ctx.moveTo(sx + rad, sy); ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                }
                ctx.fill();
            }

            const trunkW = u * 0.028, crownY = treeTopY + treeH * 0.36;
            ctx.fillStyle = '#031e11'; ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx - trunkW * 2.35, horizonY);
            ctx.quadraticCurveTo(cx - trunkW * 0.85, horizonY - treeH * 0.16, cx - trunkW * 0.62 + sway * 0.25, crownY + 12);
            ctx.quadraticCurveTo(cx - trunkW * 2.2 + sway * 0.55, crownY - 6, cx - u * 0.105 + sway * 0.75, crownY - 12);
            ctx.lineTo(cx - u * 0.065 + sway * 0.65, crownY - 22);
            ctx.quadraticCurveTo(cx + sway * 0.45, crownY - 10, cx + u * 0.065 + sway * 0.65, crownY - 22);
            ctx.lineTo(cx + u * 0.105 + sway * 0.75, crownY - 12);
            ctx.quadraticCurveTo(cx + trunkW * 2.2 + sway * 0.55, crownY - 6, cx + trunkW * 0.62 + sway * 0.25, crownY + 12);
            ctx.quadraticCurveTo(cx + trunkW * 0.85, horizonY - treeH * 0.16, cx + trunkW * 2.35, horizonY);
            ctx.closePath(); ctx.fill(); ctx.stroke();

            for (let v = -1; v <= 1; v++) {
                const vx0 = cx + v * trunkW * 0.72, vx1 = cx + v * trunkW * 0.32 + sway * 0.32;
                ctx.strokeStyle = v === 0 ? 'rgba(0,245,212,0.75)' : 'rgba(74,222,128,0.52)';
                ctx.lineWidth = v === 0 ? 1.6 : 1.15;
                ctx.beginPath(); ctx.moveTo(vx0, horizonY - 2); ctx.quadraticCurveTo(cx + v * trunkW * 0.2, horizonY - treeH * 0.34, vx1, crownY); ctx.stroke();
                const pulseT = (now * 0.00052 + (v + 1) * 0.33) % 1;
                ctx.fillStyle = '#a7f3d0';
                ctx.beginPath(); ctx.arc(vx0 + (vx1 - vx0) * pulseT, (horizonY - 2) + (crownY - (horizonY - 2)) * pulseT, 2.0, 0, Math.PI * 2); ctx.fill();
            }

            // Batched willow tendrils sharing 1 pre-cached vertical gradient (ZERO per-tendril gradients!)
            const tendrilCnt = 16, canopySpan = u * 0.22;
            const tips = [];
            ctx.strokeStyle = extra.tendrilGrad || 'rgba(0,245,212,0.68)';
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            for (let t = 0; t < tendrilCnt; t++) {
                const frac = (t / (tendrilCnt - 1)) * 2 - 1;
                const archLift = (1 - frac * frac) * (treeH * 0.24);
                const tx = cx + frac * canopySpan + sway * (0.75 + Math.abs(frac) * 0.2);
                const ty = crownY + 8 - archLift;
                const tLen = treeH * (0.28 + (1 - Math.abs(frac)) * 0.24) + Math.sin(now * 0.0028 + t * 1.4) * 5;
                const tipSway = Math.sin(now * 0.0026 + t * 0.85) * 7.5;
                ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + tipSway * 0.45, ty + tLen * 0.55, tx + tipSway, ty + tLen);
                tips.push([tx + tipSway, ty + tLen]);
            }
            ctx.stroke();

            ctx.fillStyle = '#5eead4';
            ctx.beginPath();
            tips.forEach(([px, py]) => { ctx.moveTo(px + 1.5, py); ctx.arc(px, py, 1.5, 0, Math.PI * 2); });
            ctx.fill();

            [
                { ox: -0.145, oy: 0.01,   rx: 0.115, ry: 0.048, fill: '#042716', rim: '#22c55e' },
                { ox:  0.145, oy: 0.01,   rx: 0.115, ry: 0.048, fill: '#042716', rim: '#22c55e' },
                { ox: -0.078, oy: -0.048, rx: 0.128, ry: 0.056, fill: '#05351e', rim: '#4ade80' },
                { ox:  0.078, oy: -0.048, rx: 0.128, ry: 0.056, fill: '#05351e', rim: '#4ade80' },
                { ox:  0.000, oy: -0.088, rx: 0.148, ry: 0.064, fill: '#064527', rim: '#5eead4' }
            ].forEach((cl, c) => {
                const clx = cx + cl.ox * u + sway * (0.85 + c * 0.05), cly = crownY + cl.oy * u, rx = cl.rx * u, ry = cl.ry * u;
                ctx.fillStyle = cl.fill; ctx.strokeStyle = cl.rim; ctx.lineWidth = 1.65;
                ctx.beginPath();
                ctx.moveTo(clx - rx, cly + ry * 0.25);
                ctx.quadraticCurveTo(clx - rx * 0.55, cly - ry * 1.15, clx, cly - ry * 1.25);
                ctx.quadraticCurveTo(clx + rx * 0.55, cly - ry * 1.15, clx + rx, cly + ry * 0.25);
                ctx.quadraticCurveTo(clx, cly - ry * 0.12, clx - rx, cly + ry * 0.25);
                ctx.closePath(); ctx.fill(); ctx.stroke();
            });

            [-0.38, -0.24, 0.24, 0.38].forEach((ox, i) => {
                const mSway = Math.sin(now * 0.0022 + i * 1.3) * 4.8;
                const baseX = cx + ox * W, mx = baseX + mSway;
                const stemH = H * (i % 2 === 0 ? 0.095 : 0.138), capW = u * (i % 2 === 0 ? 0.048 : 0.064), capH = capW * 0.52, topY = horizonY - stemH;

                stampGlow(mx, topY + 2, capW * 1.5, capH * 1.6, 'bio_mush', 'rgba(0,245,212,0.22)', 'rgba(34,197,94,0.06)');
                ctx.fillStyle = '#041f12'; ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(baseX - 6.5, horizonY); ctx.quadraticCurveTo(mx - 2.5, horizonY - stemH * 0.5, mx - 3.6, topY + 2);
                ctx.lineTo(mx + 3.6, topY + 2); ctx.quadraticCurveTo(mx + 2.5, horizonY - stemH * 0.5, baseX + 6.5, horizonY);
                ctx.closePath(); ctx.fill(); ctx.stroke();

                const glowPulse = 0.5 + 0.5 * Math.sin(now * 0.0038 + i * 1.7);
                ctx.fillStyle = '#053920'; ctx.strokeStyle = glowPulse > 0.5 ? '#5eead4' : '#4ade80'; ctx.lineWidth = 1.85;
                ctx.beginPath();
                ctx.moveTo(mx - capW, topY + 4); ctx.quadraticCurveTo(mx - capW * 0.72, topY - capH * 1.15, mx, topY - capH * 1.22);
                ctx.quadraticCurveTo(mx + capW * 0.72, topY - capH * 1.15, mx + capW, topY + 4);
                ctx.quadraticCurveTo(mx, topY - 4, mx - capW, topY + 4);
                ctx.closePath(); ctx.fill(); ctx.stroke();

                ctx.fillStyle = 'rgba(167,243,208,0.68)';
                ctx.beginPath();
                ctx.ellipse(mx - capW * 0.34, topY - capH * 0.45, capW * 0.11, capH * 0.11, -0.3, 0, Math.PI * 2);
                ctx.ellipse(mx + capW * 0.28, topY - capH * 0.56, capW * 0.09, capH * 0.09, 0.3, 0, Math.PI * 2);
                ctx.ellipse(mx, topY - capH * 0.78, capW * 0.08, capH * 0.07, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = 'rgba(0,245,212,0.58)'; ctx.lineWidth = 1.05;
                ctx.beginPath();
                for (let g = -2; g <= 2; g++) {
                    const fx = mx + g * (capW * 0.32), fLen = 11 + Math.sin(now * 0.0042 + i + g) * 4.5;
                    ctx.moveTo(fx, topY + 2); ctx.lineTo(fx + mSway * 0.45, topY + 2 + fLen);
                }
                ctx.stroke();
            });
        }

        // -----------------------------------------------------------------
        // 6. CRIMSON ECLIPSE (Cached Radial Corona Streamers + Prominences + Diamond Ring + Obsidian Spires)
        // -----------------------------------------------------------------
        else if (hType === 'eclipse') {
            const r = u * 0.104, ecy = horizonY - r * 1.56;

            stampGlow(cx, horizonY, W * 0.56, H * 0.16, 'ecl_hor', 'rgba(225,29,72,0.30)', 'rgba(136,19,55,0.08)');
            stampGlow(cx, ecy, r * 3.4, r * 3.0, 'ecl_cor', 'rgba(244,63,94,0.48)', 'rgba(190,18,60,0.12)');

            ctx.save();
            ctx.translate(cx, ecy);
            // 10 curved volumetric coronal streamers sharing 1 pre-cached radial gradient!
            ctx.fillStyle = extra.eclStreamer || 'rgba(244,63,94,0.35)';
            ctx.beginPath();
            for (let s = 0; s < 10; s++) {
                const baseA = (s / 10) * Math.PI * 2 + now * 0.00028 * (s % 2 === 0 ? 1 : -0.7);
                const swayA = Math.sin(now * 0.0018 + s * 1.9) * 0.12;
                const len = r * (1.85 + (s % 3) * 0.42 + Math.sin(now * 0.0026 + s) * 0.18);
                const halfSpread = 0.20 + (s % 2) * 0.08;
                const x1 = Math.cos(baseA - halfSpread) * r * 0.94, y1 = Math.sin(baseA - halfSpread) * r * 0.94;
                const x2 = Math.cos(baseA + halfSpread) * r * 0.94, y2 = Math.sin(baseA + halfSpread) * r * 0.94;
                const xt = Math.cos(baseA + swayA) * len, yt = Math.sin(baseA + swayA) * len;
                const xm = Math.cos(baseA + swayA * 0.45) * (r * 1.32), ym = Math.sin(baseA + swayA * 0.45) * (r * 1.32);
                ctx.moveTo(x1, y1); ctx.quadraticCurveTo(xm, ym, xt, yt); ctx.quadraticCurveTo(xm, ym, x2, y2); ctx.closePath();
            }
            ctx.fill();

            ctx.strokeStyle = 'rgba(251,113,133,0.78)'; ctx.lineWidth = 2.0;
            ctx.beginPath();
            for (let p = 0; p < 5; p++) {
                const pa = (p / 5) * Math.PI * 2 - now * 0.0005 + 0.4;
                const archR = r * (1.18 + Math.sin(now * 0.0038 + p * 2.2) * 0.07);
                ctx.moveTo(Math.cos(pa - 0.18) * r * 0.98, Math.sin(pa - 0.18) * r * 0.98);
                ctx.quadraticCurveTo(Math.cos(pa) * archR, Math.sin(pa) * archR, Math.cos(pa + 0.18) * r * 0.98, Math.sin(pa + 0.18) * r * 0.98);
            }
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = extra.eclRim || 'rgba(244,63,94,0.65)';
            ctx.beginPath(); ctx.arc(cx, ecy, r * 1.24, 0, Math.PI * 2); ctx.fill();

            ctx.fillStyle = '#040002'; ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.arc(cx, ecy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

            const dAng = -0.78 + Math.sin(now * 0.0011) * 0.34;
            const dx = cx + Math.cos(dAng) * r, dy = ecy + Math.sin(dAng) * r;
            const flarePulse = 0.88 + 0.12 * Math.sin(now * 0.007);

            // Fast cached glow-sprite anamorphic lens streak (zero gradient allocation!)
            stampGlow(dx, dy, r * 2.3 * flarePulse, 2.2, 'ecl_anam', 'rgba(255,255,255,0.92)', 'rgba(244,63,94,0.38)');
            stampGlow(dx, dy, 28 * flarePulse, 28 * flarePulse, 'ecl_dia', 'rgba(255,255,255,0.96)', 'rgba(251,113,133,0.40)');
            ctx.strokeStyle = '#fff1f2'; ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(dx - 20 * flarePulse, dy); ctx.lineTo(dx + 20 * flarePulse, dy);
            ctx.moveTo(dx, dy - 20 * flarePulse); ctx.lineTo(dx, dy + 20 * flarePulse);
            ctx.stroke();

            [-0.14, 0.14, -0.26].forEach((off, idx) => {
                const ba = dAng + off;
                const bA = 0.55 + 0.45 * Math.sin(now * 0.011 + idx * 2.1);
                ctx.fillStyle = `rgba(255,241,242,${bA})`;
                ctx.beginPath(); ctx.arc(cx + Math.cos(ba) * r, ecy + Math.sin(ba) * r, 2.2, 0, Math.PI * 2); ctx.fill();
            });

            ctx.fillStyle = '#140308';
            ctx.beginPath(); ctx.moveTo(0, horizonY);
            ctx.lineTo(W * 0.14, horizonY - H * 0.075); ctx.lineTo(W * 0.28, horizonY - H * 0.032);
            ctx.lineTo(W * 0.42, horizonY - H * 0.052); ctx.lineTo(W * 0.58, horizonY - H * 0.048);
            ctx.lineTo(W * 0.74, horizonY - H * 0.034); ctx.lineTo(W * 0.88, horizonY - H * 0.080);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            for (let s = -5; s <= 5; s++) {
                if (s === 0) continue;
                const sx = cx + s * (W * 0.080), sh = H * (Math.abs(s) % 2 === 1 ? 0.148 : 0.098);
                ctx.fillStyle = '#0d0205'; ctx.strokeStyle = 'rgba(244,63,94,0.62)'; ctx.lineWidth = 1.25;
                ctx.beginPath(); ctx.moveTo(sx - 11, horizonY); ctx.lineTo(sx - 5.5, horizonY - sh * 0.56); ctx.lineTo(sx, horizonY - sh); ctx.lineTo(sx + 5.5, horizonY - sh * 0.56); ctx.lineTo(sx + 11, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = 'rgba(251,113,133,0.22)';
                ctx.beginPath(); ctx.moveTo(sx, horizonY - sh); ctx.lineTo(sx + 5.5, horizonY - sh * 0.56); ctx.lineTo(sx + 11, horizonY); ctx.lineTo(sx, horizonY); ctx.closePath(); ctx.fill();

                for (let e = 0; e < 2; e++) {
                    const ep = (now * (0.00055 + e * 0.00022) + Math.abs(s) * 0.17 + e * 0.5) % 1;
                    const ex = sx + Math.sin(now * 0.004 + s + e * 3) * 6, ey = (horizonY - sh) - ep * 38;
                    ctx.fillStyle = `rgba(253,164,175,${(1 - ep) * 0.85})`;
                    ctx.beginPath(); ctx.arc(ex, ey, 1.8 * (1 - ep * 0.4), 0, Math.PI * 2); ctx.fill();
                }
            }
        }

        // -----------------------------------------------------------------
        // 7. TACHYON STORM (Textured Rift Clouds + Chronosphere + Segmented Rings + Plasma Lightning)
        // -----------------------------------------------------------------
        else if (hType === 'tachyon') {
            const coreY = horizonY - H * 0.18, coreR = u * 0.054;
            const tSpr = getTintedCloudSprite('tach_cld_tex', 1, '#9333ea');
            ctx.save(); ctx.globalAlpha = 0.28;
            for (let c = 0; c < 4; c++) {
                const clx = ((now * (0.020 + c * 0.005) + c * W * 0.34) % (W + 340)) - 170;
                ctx.drawImage(tSpr, clx - W * 0.20, horizonY * (0.06 + (c % 3) * 0.12), W * 0.40, horizonY * 0.46);
            }
            ctx.restore();

            stampGlow(cx, coreY, coreR * 4.0, coreR * 3.4, 'tach_c', 'rgba(192,132,252,0.40)', 'rgba(234,179,8,0.14)');
            stampGlow(cx, horizonY, W * 0.48, H * 0.14, 'tach_h', 'rgba(139,92,246,0.24)', 'rgba(76,29,149,0.06)');

            for (let w = 0; w < 2; w++) {
                const p = (now * 0.0010 + w * 0.5) % 1;
                ctx.strokeStyle = `rgba(250,204,21,${(1 - p) * 0.45})`; ctx.lineWidth = 1.8 * (1 - p * 0.5);
                ctx.beginPath(); ctx.arc(cx, coreY, coreR * (1.15 + p * 2.1), 0, Math.PI * 2); ctx.stroke();
            }

            ctx.save(); ctx.translate(cx, coreY);
            for (let r = 0; r < 2; r++) {
                ctx.save(); ctx.rotate(now * (r === 0 ? 0.0022 : -0.0028));
                const rad = coreR * (1.34 + r * 0.28);
                ctx.strokeStyle = r === 0 ? 'rgba(253,224,71,0.82)' : 'rgba(216,180,254,0.72)';
                ctx.lineWidth = r === 0 ? 2.6 : 2.0;
                for (let seg = 0; seg < 4; seg++) {
                    const a0 = seg * Math.PI * 0.5 + 0.18;
                    ctx.beginPath(); ctx.arc(0, 0, rad, a0, a0 + Math.PI * 0.32); ctx.stroke();
                }
                ctx.restore();
            }
            stampGlow(0, 0, coreR * 1.4, coreR * 1.4, 'tach_in', 'rgba(254,240,138,0.95)', 'rgba(168,85,247,0.45)');
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, coreR * 0.48, 0, Math.PI * 2); ctx.fill();
            ctx.restore();

            [-1, 1].forEach(s => {
                const tx = cx + s * (W * 0.25), th = H * 0.175, sy = horizonY - th, ex = cx + s * coreR * 1.1;
                ctx.fillStyle = '#120726'; ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.moveTo(tx - 14, horizonY); ctx.lineTo(tx - 6, sy); ctx.lineTo(tx + 6, sy); ctx.lineTo(tx + 14, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
                for (let r = 1; r <= 3; r++) ctx.strokeRect(tx - 11, horizonY - th * (0.28 * r), 22, 3.8);
                stampGlow(tx, sy, 16, 16, 'tach_tip', 'rgba(253,224,71,0.75)', 'rgba(192,132,252,0.22)');

                for (let bolt = 0; bolt < 2; bolt++) {
                    ctx.strokeStyle = bolt === 0 ? '#fef08a' : 'rgba(216,180,254,0.78)';
                    ctx.lineWidth = bolt === 0 ? 2.1 : 1.3;
                    ctx.beginPath(); ctx.moveTo(tx, sy);
                    for (let seg = 1; seg <= 6; seg++) {
                        const t = seg / 7;
                        const arch = -Math.sin(t * Math.PI) * (18 + bolt * 10);
                        const jit = Math.sin(now * (0.038 + bolt * 0.015) + seg * 4.3 + s * 2) * (11 + bolt * 6);
                        ctx.lineTo(tx + (ex - tx) * t, sy + (coreY - sy) * t + arch + jit);
                    }
                    ctx.lineTo(ex, coreY); ctx.stroke();
                }
            });
        }

        // -----------------------------------------------------------------
        // 8. DUNE MIRAGE 2077 (Zero Harsh Lines, Zero Circle Ring, Textured Sandstorm + Animated Cyber-Pyramids + Cruisers)
        // -----------------------------------------------------------------
        else if (hType === 'dune') {
            stampGlow(cx, horizonY, W * 0.72, H * 0.24, 'dune_h', 'rgba(245,158,11,0.38)', 'rgba(180,83,9,0.08)');

            // Textured drifting golden sandstorm cloud veils (0 per-frame gradients!)
            const sandSpr = getTintedCloudSprite('dune_sand_tex', 2, '#f59e0b');
            ctx.save(); ctx.globalAlpha = 0.24;
            for (let cl = 0; cl < 5; cl++) {
                const clx = ((now * (0.026 + cl * 0.006) + cl * W * 0.28) % (W + 400)) - 200;
                const cly = horizonY * (0.06 + (cl % 3) * 0.16) + Math.sin(now * 0.001 + cl) * 6;
                ctx.drawImage(sandSpr, clx - W * 0.22, cly, W * 0.44, horizonY * 0.34);
            }
            ctx.restore();

            // Binary Desert Suns (ZERO wireframe circle ring, ZERO harsh black stripe bars!)
            const orbitA = now * 0.0009;
            const sx1 = cx + W * 0.13, sy1 = horizonY - H * 0.205, r1 = u * 0.086;
            const sx2 = cx - W * 0.13 + Math.cos(orbitA) * 18, sy2 = horizonY - H * 0.265 + Math.sin(orbitA) * 8, r2 = u * 0.040;
            const sunBreath = 1 + 0.06 * Math.sin(now * 0.0022);

            stampGlow(sx1, sy1, r1 * 3.4 * sunBreath, r1 * 3.0 * sunBreath, 'dune_s1', 'rgba(251,146,60,0.52)', 'rgba(245,158,11,0.12)');
            stampGlow(sx2, sy2, r2 * 3.2, r2 * 3.2, 'dune_s2', 'rgba(254,240,138,0.58)', 'rgba(251,191,36,0.14)');

            ctx.fillStyle = extra.duneSun1 || '#f97316';
            ctx.beginPath(); ctx.arc(sx1, sy1, r1, 0, Math.PI * 2); ctx.fill();
            if (extra.duneSunMist) {
                ctx.fillStyle = extra.duneSunMist;
                ctx.beginPath(); ctx.arc(sx1, sy1, r1, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = '#fef9c3';
            ctx.beginPath(); ctx.arc(sx2, sy2, r2, 0, Math.PI * 2); ctx.fill();

            // 2 Parallax Layers of Rolling Desert Sand Dunes
            ctx.fillStyle = '#381605';
            ctx.beginPath(); ctx.moveTo(0, horizonY);
            ctx.quadraticCurveTo(W * 0.16, horizonY - H * 0.088, W * 0.36, horizonY - H * 0.040);
            ctx.quadraticCurveTo(W * 0.58, horizonY - H * 0.094, W * 0.80, horizonY - H * 0.044);
            ctx.quadraticCurveTo(W * 0.92, horizonY - H * 0.072, W, horizonY - H * 0.032);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            ctx.fillStyle = '#240d03';
            ctx.beginPath(); ctx.moveTo(0, horizonY - H * 0.015);
            ctx.quadraticCurveTo(W * 0.24, horizonY - H * 0.068, W * 0.48, horizonY - H * 0.024);
            ctx.quadraticCurveTo(W * 0.74, horizonY - H * 0.072, W, horizonY - H * 0.022);
            ctx.lineTo(W, horizonY); ctx.lineTo(0, horizonY); ctx.closePath(); ctx.fill();

            // Smooth Monumental 2077 Cyber-Pyramids (Pre-cached gradients, ZERO harsh outlines or cyan stripes!)
            const pyramids = [
                { ox: -0.27, pwR: 0.115, phR: 0.115, isMain: false },
                { ox:  0.27, pwR: 0.115, phR: 0.115, isMain: false },
                { ox:  0.00, pwR: 0.175, phR: 0.172, isMain: true  }
            ];
            pyramids.forEach((py, idx) => {
                const px = cx + py.ox * W, pw = W * py.pwR, ph = H * py.phR;
                const hover = Math.sin(now * 0.0030 + idx * 1.5) * (py.isMain ? 6.0 : 4.2);
                const peakY = horizonY - ph, capCutY = horizonY - ph * 0.80, topHalfW = pw * 0.20;

                if (showP) {
                    const bPulse = 0.76 + 0.24 * Math.sin(now * 0.0032 + idx);
                    const bw = py.isMain ? 16 : 10;
                    ctx.save(); ctx.globalAlpha = (py.isMain ? 1.0 : 0.65) * bPulse;
                    ctx.fillStyle = extra.duneBeacon || 'rgba(254,240,138,0.18)';
                    ctx.beginPath();
                    ctx.moveTo(px - bw * 0.45, capCutY); ctx.quadraticCurveTo(px - bw, capCutY * 0.5, px - bw * 1.9, 0);
                    ctx.lineTo(px + bw * 1.9, 0); ctx.quadraticCurveTo(px + bw, capCutY * 0.5, px + bw * 0.45, capCutY);
                    ctx.closePath(); ctx.fill();
                    ctx.restore();
                }

                // Shadow Face (Left) & Warm Sunlit Bronze-Gold Face (Right)
                ctx.fillStyle = extra.pyrShadow || '#180902';
                ctx.beginPath();
                ctx.moveTo(px - pw, horizonY); ctx.lineTo(px - topHalfW, capCutY);
                ctx.lineTo(px + topHalfW * 0.12, capCutY); ctx.lineTo(px + pw * 0.06, horizonY);
                ctx.closePath(); ctx.fill();

                ctx.fillStyle = extra.pyrLit || '#482006';
                ctx.beginPath();
                ctx.moveTo(px + pw * 0.06, horizonY); ctx.lineTo(px + topHalfW * 0.12, capCutY);
                ctx.lineTo(px + topHalfW * 0.86, capCutY); ctx.lineTo(px + pw * 0.86, horizonY);
                ctx.closePath(); ctx.fill();

                // Soft warm backlit rim along sunlit edge
                ctx.strokeStyle = 'rgba(253,224,71,0.36)'; ctx.lineWidth = 1.25;
                ctx.beginPath(); ctx.moveTo(px + topHalfW * 0.86, capCutY); ctx.lineTo(px + pw * 0.86, horizonY); ctx.stroke();

                // Animated rising golden energy pulse gliding up the central ridge
                const pProg = (now * 0.00065 + idx * 0.33) % 1;
                const rX = (px + pw * 0.06) + (px + topHalfW * 0.12 - (px + pw * 0.06)) * pProg;
                const rY = horizonY + (capCutY - horizonY) * pProg;
                stampGlow(rX, rY, py.isMain ? 12 : 8, py.isMain ? 12 : 8, 'dune_p', 'rgba(254,240,138,0.85)', 'rgba(245,158,11,0.22)');

                // Soft shimmering golden terrace lights
                const tiers = py.isMain ? 4 : 3;
                for (let t = 1; t <= tiers; t++) {
                    const frac = t / (tiers + 1), ty = horizonY - ph * 0.76 * frac, halfSpan = pw * (1 - frac * 0.78);
                    const litA = 0.14 + 0.18 * Math.sin(now * 0.0036 - t * 1.1 + idx);
                    ctx.strokeStyle = `rgba(253,224,71,${litA})`; ctx.lineWidth = 1.4;
                    ctx.beginPath(); ctx.moveTo(px - halfSpan * 0.72, ty); ctx.lineTo(px + halfSpan * 0.64, ty); ctx.stroke();
                }

                stampGlow(px, capCutY - 3 - hover * 0.45, py.isMain ? 26 : 16, py.isMain ? 14 : 9, 'dune_cap', 'rgba(254,240,138,0.92)', 'rgba(249,115,22,0.24)');

                // Orbiting holographic golden desert-glyph diamonds around grand capstone
                if (py.isMain) {
                    for (let g = 0; g < 4; g++) {
                        const ga = now * 0.0020 + g * (Math.PI * 0.5);
                        const gx = px + Math.cos(ga) * (topHalfW * 1.65);
                        const gy = (capCutY - 12 - hover) + Math.sin(ga) * 6.5;
                        ctx.fillStyle = Math.sin(ga) >= 0 ? '#fef08a' : 'rgba(251,191,36,0.55)';
                        ctx.beginPath(); ctx.moveTo(gx, gy - 3.2); ctx.lineTo(gx + 2.4, gy); ctx.lineTo(gx, gy + 3.2); ctx.lineTo(gx - 2.4, gy); ctx.closePath(); ctx.fill();
                    }
                }

                // Smooth Golden Capstone
                ctx.fillStyle = extra.capGold || '#fde047';
                ctx.beginPath();
                ctx.moveTo(px - topHalfW * 0.90, capCutY - 6 - hover);
                ctx.lineTo(px, peakY - 6 - hover);
                ctx.lineTo(px + topHalfW * 0.78, capCutY - 6 - hover);
                ctx.closePath(); ctx.fill();
            });

            ctx.fillStyle = '#140601';
            ctx.beginPath(); ctx.moveTo(0, horizonY);
            ctx.quadraticCurveTo(W * 0.18, horizonY - H * 0.030, W * 0.38, horizonY - H * 0.006);
            ctx.lineTo(W * 0.62, horizonY - H * 0.006);
            ctx.quadraticCurveTo(W * 0.82, horizonY - H * 0.032, W, horizonY - H * 0.004);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            // Animated Banking Desert Hover-Cruiser Squadron (Zero per-skiff gradients!)
            for (let d = 0; d < 5; d++) {
                const dir = d % 2 === 0 ? 1 : -1;
                const dx = ((now * (0.068 + d * 0.014) * dir + d * 260) % (W + 180) + (W + 180)) % (W + 180) - 90;
                const dy = horizonY - H * (0.055 + d * 0.032) + Math.sin(now * 0.0032 + d * 1.9) * 6.5;
                const sz = 1.0 + (d % 3) * 0.32;

                ctx.strokeStyle = 'rgba(251,146,60,0.34)'; ctx.lineWidth = 2.6 * sz;
                ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 42 * sz * dir, dy); ctx.stroke();
                ctx.strokeStyle = 'rgba(254,240,138,0.82)'; ctx.lineWidth = 1.4 * sz;
                ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 18 * sz * dir, dy); ctx.stroke();

                ctx.fillStyle = '#1a0802'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(dx + 9 * sz * dir, dy); ctx.lineTo(dx - 6 * sz * dir, dy - 3.4 * sz);
                ctx.lineTo(dx - 3 * sz * dir, dy); ctx.lineTo(dx - 6 * sz * dir, dy + 3.4 * sz);
                ctx.closePath(); ctx.fill(); ctx.stroke();
            }

            // Sweeping Golden Sand-Wind Veils & Batched Rising Mirage Sparkles
            ctx.strokeStyle = 'rgba(253,224,71,0.16)'; ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let w = 0; w < 5; w++) {
                const wx = ((now * (0.115 + w * 0.024) + w * W * 0.27) % (W + 320)) - 160;
                const wy = horizonY - H * (0.018 + w * 0.026);
                ctx.moveTo(wx - 95, wy);
                ctx.quadraticCurveTo(wx, wy - 9 + Math.sin(now * 0.0045 + w) * 5, wx + 95, wy + 2);
            }
            ctx.stroke();

            ctx.fillStyle = 'rgba(254,240,138,0.62)';
            ctx.beginPath();
            for (let m = 0; m < 14; m++) {
                const mp = (now * (0.00032 + (m % 3) * 0.00010) + m * 0.071) % 1;
                const mx = ((m * 113 + now * 0.045) % W + W) % W, my = horizonY - mp * (horizonY * 0.65);
                ctx.moveTo(mx + 1.5, my); ctx.arc(mx, my, 1.5, 0, Math.PI * 2);
            }
            ctx.fill();
        }

        // -----------------------------------------------------------------
        // 9. NEO-TOKYO SAKURA (Moon + Textured Clouds + Cyber-Tokyo + Dual Shinkansen + Pagoda & Torii)
        // -----------------------------------------------------------------
        else if (hType === 'sakura') {
            const mr = u * 0.092, mcy = horizonY - H * 0.25;
            stampGlow(cx, horizonY, W * 0.58, H * 0.18, 'sak_hor', 'rgba(236,72,153,0.28)', 'rgba(134,25,143,0.08)');
            stampGlow(cx, mcy, mr * 3.1, mr * 3.0, 'sak_mn', 'rgba(251,207,232,0.42)', 'rgba(244,114,182,0.12)');

            ctx.fillStyle = extra.moonDisc || '#fdf2f8';
            ctx.beginPath(); ctx.arc(cx, mcy, mr, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(219,39,119,0.12)';
            ctx.beginPath();
            ctx.arc(cx - mr * 0.28, mcy - mr * 0.18, mr * 0.22, 0, Math.PI * 2);
            ctx.arc(cx + mr * 0.30, mcy + mr * 0.20, mr * 0.28, 0, Math.PI * 2);
            ctx.arc(cx + mr * 0.12, mcy - mr * 0.36, mr * 0.14, 0, Math.PI * 2);
            ctx.fill();

            // Textured twilight clouds drifting past the moon
            const sakCld = getTintedCloudSprite('sak_cld', 0, '#4a1259');
            ctx.save(); ctx.globalAlpha = 0.55;
            for (let c = 0; c < 3; c++) {
                const clx = cx + Math.sin(now * (0.00035 + c * 0.00008) + c * 2.0) * (mr * 1.75);
                const cly = mcy + (c - 1) * (mr * 0.42);
                ctx.drawImage(sakCld, clx - mr * 1.4, cly - mr * 0.36, mr * 2.8, mr * 0.72);
            }
            ctx.restore();

            const tokyoTowers = [-0.44, -0.37, -0.31, -0.22, 0.22, 0.31, 0.38, 0.44];
            tokyoTowers.forEach((ox, idx) => {
                const tx = cx + ox * W, tw = Math.max(12, W * 0.022), th = H * (0.065 + ((idx * 37) % 5) * 0.018);
                ctx.fillStyle = '#0e0518'; ctx.strokeStyle = 'rgba(244,114,182,0.34)'; ctx.lineWidth = 1;
                ctx.fillRect(tx - tw * 0.5, horizonY - th, tw, th); ctx.strokeRect(tx - tw * 0.5, horizonY - th, tw, th);
                const signA = 0.50 + 0.45 * Math.sin(now * 0.0045 + idx * 1.7);
                ctx.fillStyle = idx % 2 === 0 ? `rgba(244,114,182,${signA})` : `rgba(56,189,248,${signA})`;
                ctx.fillRect(tx - 1.8, horizonY - th + 6, 3.6, th * 0.45);
            });

            const fw = W * 0.25, fh = H * 0.162;
            ctx.fillStyle = '#12061c'; ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(cx - fw, horizonY); ctx.quadraticCurveTo(cx - fw * 0.35, horizonY - fh * 0.35, cx - fw * 0.14, horizonY - fh);
            ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.quadraticCurveTo(cx + fw * 0.35, horizonY - fh * 0.35, cx + fw, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fdf2f8';
            ctx.beginPath(); ctx.moveTo(cx - fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.22, horizonY - fh * 0.68); ctx.lineTo(cx, horizonY - fh * 0.76); ctx.lineTo(cx - fw * 0.22, horizonY - fh * 0.68); ctx.closePath(); ctx.fill();

            const viaY = horizonY - 8;
            ctx.fillStyle = '#190826'; ctx.fillRect(0, viaY + 3, W, 3.5);
            ctx.fillStyle = 'rgba(244,114,182,0.32)'; ctx.fillRect(0, viaY + 2.5, W, 1.2);
            ctx.fillStyle = '#12061c';
            for (let p = 0; p < W; p += 46) ctx.fillRect(p, viaY + 6, 3.5, 5);

            // Dual-track Shinkansen bullet trains (zero per-frame gradient allocations!)
            const t1X = ((now * 0.165) % (W + 320)) - 160;
            ctx.fillStyle = 'rgba(244,114,182,0.42)'; ctx.fillRect(t1X - 115, viaY - 0.5, 115, 2.8);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(t1X - 18, viaY - 0.5, 34, 2.8);
            ctx.fillStyle = '#fef08a';
            for (let w = 0; w < 6; w++) ctx.fillRect(t1X - 14 - w * 11, viaY + 0.3, 6, 1.4);

            const t2X = W + 160 - ((now * 0.135 + 420) % (W + 320));
            ctx.fillStyle = 'rgba(56,189,248,0.42)'; ctx.fillRect(t2X, viaY + 1.5, 105, 2.4);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(t2X - 18, viaY + 1.5, 30, 2.4);

            for (let l = 0; l < 10; l++) {
                const p = (now * (0.00013 + (l % 3) * 0.00004) + l * 0.10) % 1;
                const lx = cx + Math.sin(now * 0.0011 + l * 1.9) * (W * 0.38), ly = horizonY - 14 - p * (H * 0.31);
                const flicker = 0.82 + 0.18 * Math.sin(now * 0.015 + l * 3);
                stampGlow(lx, ly, 12 * flicker, 12 * flicker, 'sak_lnt', 'rgba(253,224,71,0.82)', 'rgba(244,114,182,0.22)');
                ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.roundRect(lx - 2.3, ly - 3.4, 4.6, 6.8, 1.6); ctx.fill();
                ctx.fillStyle = '#1a0826'; ctx.fillRect(lx - 2.1, ly - 3.8, 4.2, 1.0); ctx.fillRect(lx - 2.1, ly + 3.0, 4.2, 1.0);
            }

            const px = cx - W * 0.275;
            ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(px, horizonY - 62); ctx.lineTo(px, horizonY - 76); ctx.stroke();
            for (let t = 0; t < 5; t++) {
                const tw = 32 - t * 4.2, ty = horizonY - 12 - t * 11;
                ctx.fillStyle = '#190826'; ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1.25;
                ctx.fillRect(px - tw * 0.48, ty, tw * 0.96, 8);
                ctx.beginPath(); ctx.moveTo(px - tw * 0.85, ty - 2); ctx.quadraticCurveTo(px - tw * 0.45, ty + 2.5, px, ty); ctx.quadraticCurveTo(px + tw * 0.45, ty + 2.5, px + tw * 0.85, ty - 2); ctx.stroke();
                const winA = 0.58 + 0.42 * Math.sin(now * 0.0055 + t * 1.8);
                ctx.fillStyle = `rgba(254,240,138,${winA})`; ctx.fillRect(px - 3, ty + 2.2, 6, 3.6);
            }

            const tx = cx + W * 0.275;
            stampGlow(tx, horizonY - 18, 22, 22, 'sak_tor', 'rgba(244,114,182,0.46)', 'rgba(192,132,252,0.14)');
            ctx.fillStyle = '#ec4899';
            ctx.fillRect(tx - 15, horizonY - 35, 4.2, 35); ctx.fillRect(tx + 10.8, horizonY - 35, 4.2, 35);
            ctx.fillRect(tx - 18, horizonY - 24, 36, 3.2);
            ctx.beginPath(); ctx.moveTo(tx - 25, horizonY - 38); ctx.quadraticCurveTo(tx, horizonY - 32, tx + 25, horizonY - 38); ctx.lineTo(tx + 23, horizonY - 33); ctx.quadraticCurveTo(tx, horizonY - 28, tx - 23, horizonY - 33); ctx.closePath(); ctx.fill();
            const lantSway = Math.sin(now * 0.0032) * 2.5;
            ctx.strokeStyle = '#f9a8d4'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(tx, horizonY - 24); ctx.lineTo(tx + lantSway, horizonY - 16); ctx.stroke();
            stampGlow(tx + lantSway, horizonY - 14, 9, 9, 'sak_tl', 'rgba(254,240,138,0.82)', 'rgba(244,114,182,0.22)');
            ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.roundRect(tx + lantSway - 2.4, horizonY - 17, 4.8, 6.2, 1.8); ctx.fill();

            [-1, 1].forEach(side => {
                const sway = Math.sin(now * 0.0022 + side) * 7.5, bx = side < 0 ? W * 0.03 : W * 0.97;
                ctx.strokeStyle = '#240a33'; ctx.lineWidth = 4.0;
                ctx.beginPath();
                ctx.moveTo(bx, horizonY); ctx.quadraticCurveTo(bx - side * 14, horizonY - 40, bx - side * (48 + sway), horizonY - 72 + sway * 0.4);
                ctx.moveTo(bx - side * 18, horizonY - 44); ctx.quadraticCurveTo(bx - side * 38, horizonY - 48, bx - side * (64 + sway * 1.1), horizonY - 42 + sway * 0.3);
                ctx.stroke();
                [[20, 48, 13], [36, 62, 14], [52, 72, 12], [44, 46, 11], [62, 42, 10]].forEach(([oxB, oyB, radB], b) => {
                    const cxB = bx - side * (oxB + sway * (0.4 + b * 0.14)), cyB = horizonY - oyB + Math.cos(now * 0.0028 + b + side) * 3;
                    stampGlow(cxB, cyB, radB * 1.7, radB * 1.2, 'sak_blm', 'rgba(244,114,182,0.52)', 'rgba(251,207,232,0.16)');
                    ctx.fillStyle = b % 2 === 0 ? 'rgba(252,231,243,0.82)' : 'rgba(244,114,182,0.78)';
                    ctx.beginPath(); ctx.ellipse(cxB, cyB, radB, radB * 0.65, side * 0.18, 0, Math.PI * 2); ctx.fill();
                });
            });
        }

        // -----------------------------------------------------------------
        // 10. MATRIX KERNEL (Batched Code Rain + Server Monoliths + 3D Hypercube Tesseract)
        // -----------------------------------------------------------------
        else if (hType === 'matrix') {
            const mr = u * 0.095, cy = horizonY - mr * 1.50;
            stampGlow(cx, horizonY, W * 0.48, H * 0.14, 'mat_h', 'rgba(34,197,94,0.22)', 'rgba(16,185,129,0.06)');
            stampGlow(cx, cy, mr * 2.6, mr * 2.6, 'mat_c', 'rgba(74,222,128,0.32)', 'rgba(34,197,94,0.08)');

            // Batched code-rain curtains (2 fills instead of 56!)
            if (showP) {
                ctx.fillStyle = 'rgba(34,197,94,0.26)';
                ctx.beginPath();
                for (let c = 0; c < 28; c++) {
                    const mx = (c / 28) * W + 6, my = (now * (0.065 + (c % 4) * 0.022) + c * 59) % (horizonY - 8);
                    ctx.rect(mx, my - 22, 2.2, 22);
                }
                ctx.fill();

                ctx.fillStyle = '#bbf7d0';
                ctx.beginPath();
                for (let c = 0; c < 28; c++) {
                    const mx = (c / 28) * W + 6, my = (now * (0.065 + (c % 4) * 0.022) + c * 59) % (horizonY - 8);
                    ctx.rect(mx, my, 2.2, 3.5);
                }
                ctx.fill();
            }

            [-0.36, -0.25, 0.25, 0.36].forEach((ox, idx) => {
                const bx = cx + ox * W, bh = H * (idx % 2 === 0 ? 0.11 : 0.155);
                ctx.fillStyle = '#021206'; ctx.strokeStyle = 'rgba(34,197,94,0.48)'; ctx.lineWidth = 1.2;
                ctx.fillRect(bx - 12, horizonY - bh, 24, bh); ctx.strokeRect(bx - 12, horizonY - bh, 24, bh);
                for (let row = 0; row < 4; row++) {
                    ctx.fillStyle = ((Math.floor(now * 0.008) + idx + row) % 3) !== 0 ? '#4ade80' : 'rgba(34,197,94,0.2)';
                    ctx.fillRect(bx - 7, horizonY - bh + 7 + row * 8, 14, 2.2);
                }
                const pt = (now * 0.0008 + idx * 0.25) % 1;
                ctx.strokeStyle = 'rgba(74,222,128,0.18)'; ctx.lineWidth = 1.0;
                ctx.beginPath(); ctx.moveTo(bx, horizonY - bh); ctx.lineTo(cx, cy); ctx.stroke();
                ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(bx + (cx - bx) * pt, (horizonY - bh) + (cy - (horizonY - bh)) * pt, 2.0, 0, Math.PI * 2); ctx.fill();
            });

            ctx.save(); ctx.translate(cx, cy);
            const pulseProg = (now * 0.0009) % 1;
            ctx.strokeStyle = `rgba(74,222,128,${(1 - pulseProg) * 0.45})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(0, 0, mr * (1.1 + pulseProg * 0.95), 0, Math.PI * 2); ctx.stroke();

            const a1 = now * 0.0013, a2 = -now * 0.0019, rOut = mr * 0.92, rIn = mr * 0.50;
            const outPts = [], inPts = [];
            for (let i = 0; i < 4; i++) {
                outPts.push([Math.cos(a1 + i * Math.PI * 0.5) * rOut, Math.sin(a1 + i * Math.PI * 0.5) * rOut]);
                inPts.push([Math.cos(a2 + i * Math.PI * 0.5) * rIn, Math.sin(a2 + i * Math.PI * 0.5) * rIn]);
            }
            ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.8;
            ctx.beginPath(); outPts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.closePath(); ctx.stroke();
            ctx.strokeStyle = '#86efac'; ctx.lineWidth = 1.5;
            ctx.beginPath(); inPts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.closePath(); ctx.stroke();
            ctx.strokeStyle = 'rgba(74,222,128,0.55)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.moveTo(outPts[i][0], outPts[i][1]); ctx.lineTo(inPts[i][0], inPts[i][1]); } ctx.stroke();
            outPts.forEach(([x, y]) => { ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill(); });
            stampGlow(0, 0, mr * 0.45, mr * 0.45, 'mat_core', 'rgba(187,247,208,0.85)', 'rgba(34,197,94,0.22)');
            ctx.restore();
        }

        // -----------------------------------------------------------------
        // 11. SATURN ORBIT (Textured Deep-Space Milky Way Dust + Banded Saturn + Cassini Rings + Moons)
        // -----------------------------------------------------------------
        else if (hType === 'saturn') {
            const r = u * 0.102, cy = horizonY - r * 1.54;
            const tilt = -0.18 + Math.sin(now * 0.0009) * 0.035;
            const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

            // Textured Milky Way cosmic dust band behind Saturn
            const mwSpr = getTintedCloudSprite('sat_mw_tex', 0, '#6366f1');
            ctx.save(); ctx.translate(cx, horizonY * 0.44); ctx.rotate(-0.22); ctx.globalAlpha = 0.24;
            ctx.drawImage(mwSpr, -W * 0.46, -horizonY * 0.24, W * 0.92, horizonY * 0.48);
            ctx.restore();
            stampGlow(cx, cy, r * 2.3, r * 2.0, 'sat_halo', 'rgba(129,140,248,0.18)', 'rgba(79,70,229,0.04)');

            const moons = [
                { orbitRx: r * 2.82, orbitRy: r * 0.52, spd: 0.00095, phase: 0.4, sz: 5.2, col: '#fde68a', rim: '#f59e0b' },
                { orbitRx: r * 2.15, orbitRy: r * 0.39, spd: -0.0015, phase: 2.5, sz: 3.5, col: '#e0f2fe', rim: '#7dd3fc' },
                { orbitRx: r * 3.25, orbitRy: r * 0.60, spd: 0.00068, phase: 4.2, sz: 6.0, col: '#c7d2fe', rim: '#818cf8' }
            ];
            moons.forEach(m => {
                const a = now * m.spd + m.phase; if (Math.sin(a) >= 0) return;
                const lx = Math.cos(a) * m.orbitRx, ly = Math.sin(a) * m.orbitRy;
                const mx = cx + (lx * cosT - ly * sinT), my = cy + (lx * sinT + ly * cosT);
                stampGlow(mx, my, m.sz * 2.2, m.sz * 2.2, 'sat_mgl', 'rgba(199,210,254,0.35)', 'rgba(99,102,241,0.08)');
                ctx.fillStyle = m.col; ctx.beginPath(); ctx.arc(mx, my, m.sz * 0.85, 0, Math.PI * 2); ctx.fill();
            });

            const ringSubBands = [
                { rMul: 1.28, w: 2.2, col: 'rgba(129,140,248,0.18)' },
                { rMul: 1.35, w: 2.6, col: 'rgba(129,140,248,0.26)' },
                { rMul: 1.46, w: 3.8, col: 'rgba(165,180,252,0.52)' },
                { rMul: 1.54, w: 4.5, col: 'rgba(199,210,254,0.72)' },
                { rMul: 1.63, w: 5.0, col: 'rgba(224,231,255,0.86)' },
                { rMul: 1.72, w: 4.4, col: 'rgba(199,210,254,0.76)' },
                { rMul: 1.79, w: 2.8, col: 'rgba(165,180,252,0.54)' },
                { rMul: 1.94, w: 3.4, col: 'rgba(186,230,253,0.66)' },
                { rMul: 2.02, w: 3.6, col: 'rgba(165,180,252,0.58)' },
                { rMul: 2.10, w: 2.6, col: 'rgba(129,140,248,0.46)' },
                { rMul: 2.22, w: 1.4, col: 'rgba(165,180,252,0.34)' }
            ];

            ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
            ringSubBands.forEach(rb => {
                ctx.strokeStyle = rb.col; ctx.lineWidth = rb.w;
                ctx.beginPath(); ctx.ellipse(0, 0, r * rb.rMul, r * rb.rMul * 0.19, 0, Math.PI * 0.98, Math.PI * 1.64); ctx.stroke();
                ctx.save(); ctx.globalAlpha = 0.25;
                ctx.beginPath(); ctx.ellipse(0, 0, r * rb.rMul, r * rb.rMul * 0.19, 0, Math.PI * 1.64, Math.PI * 2.02); ctx.stroke();
                ctx.restore();
            });
            ctx.fillStyle = '#c7d2fe';
            ctx.beginPath();
            for (let p = 0; p < 24; p++) {
                const band = ringSubBands[p % ringSubBands.length];
                const a = (p / 24) * Math.PI * 2 + now * (0.0024 / Math.pow(band.rMul, 1.4));
                if (Math.sin(a) >= 0) continue;
                const px = Math.cos(a) * r * band.rMul, py = Math.sin(a) * r * band.rMul * 0.19;
                ctx.moveTo(px + 1.3, py); ctx.arc(px, py, 1.3, 0, Math.PI * 2);
            }
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = extra.saturnGlobe || '#1e1b4b';
            ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt * 0.55);
            const beltCols = ['rgba(224,231,255,0.18)', 'rgba(129,140,248,0.14)', 'rgba(254,240,138,0.11)', 'rgba(99,102,241,0.16)'];
            for (let b = -4; b <= 4; b++) {
                ctx.fillStyle = beltCols[Math.abs(b) % beltCols.length];
                ctx.fillRect(-r * 1.2, b * (r * 0.19), r * 2.4, r * 0.095);
            }
            const stormX = ((now * 0.018) % (r * 1.3)) - r * 0.65;
            ctx.fillStyle = 'rgba(224,242,254,0.42)';
            ctx.beginPath(); ctx.ellipse(stormX, -r * 0.14, r * 0.14, r * 0.055, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            if (extra.saturnShadow) { ctx.fillStyle = extra.saturnShadow; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
            ctx.restore();

            ctx.strokeStyle = 'rgba(199,210,254,0.58)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 1.82); ctx.stroke();

            ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
            ringSubBands.forEach(rb => {
                ctx.strokeStyle = rb.col; ctx.lineWidth = rb.w;
                ctx.beginPath(); ctx.ellipse(0, 0, r * rb.rMul, r * rb.rMul * 0.19, 0, -0.02, Math.PI + 0.02); ctx.stroke();
            });
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            for (let p = 0; p < 24; p++) {
                const band = ringSubBands[p % ringSubBands.length];
                const a = (p / 24) * Math.PI * 2 + now * (0.0024 / Math.pow(band.rMul, 1.4));
                if (Math.sin(a) < 0) continue;
                const px = Math.cos(a) * r * band.rMul, py = Math.sin(a) * r * band.rMul * 0.19;
                ctx.moveTo(px + 1.5, py); ctx.arc(px, py, 1.5, 0, Math.PI * 2);
            }
            ctx.fill();
            ctx.restore();

            moons.forEach(m => {
                const a = now * m.spd + m.phase; if (Math.sin(a) < 0) return;
                const lx = Math.cos(a) * m.orbitRx, ly = Math.sin(a) * m.orbitRy;
                const mx = cx + (lx * cosT - ly * sinT), my = cy + (lx * sinT + ly * cosT);
                stampGlow(mx, my, m.sz * 2.5, m.sz * 2.5, 'sat_mgl_f', 'rgba(224,231,255,0.45)', 'rgba(99,102,241,0.10)');
                ctx.fillStyle = m.col; ctx.strokeStyle = m.rim; ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.arc(mx, my, m.sz, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            });
        }

        // -----------------------------------------------------------------
        // 12. MAGMA CALDERA (Billowing Textured Volcanic Ash Plumes + Erupting Caldera + Lava Rivers)
        // -----------------------------------------------------------------
        else if (hType === 'magma') {
            const vh = H * 0.17, vw = W * 0.25;
            stampGlow(cx, horizonY - vh, vw * 1.18, vh * 1.28, 'mag_plume', 'rgba(239,68,68,0.38)', 'rgba(249,115,22,0.12)');
            stampGlow(cx, horizonY, W * 0.54, H * 0.14, 'mag_hor', 'rgba(234,88,12,0.26)', 'rgba(127,29,29,0.06)');

            // Textured rising volcanic ash & smoke plumes using our fractal cloud engine!
            const ashSpr = getTintedCloudSprite('mag_ash_tex', 1, '#7f1d1d');
            ctx.save();
            for (let a = 0; a < 6; a++) {
                const p = (now * 0.00036 + a * 0.166) % 1;
                const ax = cx + Math.sin(a * 2.3 + p * 4.2) * (18 + p * 48), ay = (horizonY - vh) - p * H * 0.25;
                const sz = 44 + p * 82;
                ctx.globalAlpha = Math.sin(p * Math.PI) * 0.55;
                ctx.drawImage(ashSpr, ax - sz, ay - sz * 0.7, sz * 2, sz * 1.4);
            }
            ctx.restore();

            for (let b = 0; b < 8; b++) {
                const p = (now * 0.0009 + b * 0.125) % 1, dir = (b % 2 === 0 ? 1 : -1) * (0.32 + (b % 4) * 0.22);
                const bx = cx + dir * p * (W * 0.17), by = (horizonY - vh) - (Math.sin(p * Math.PI) * H * 0.145) + p * p * H * 0.08;
                ctx.fillStyle = p < 0.42 ? '#fef08a' : '#ef4444';
                ctx.beginPath(); ctx.arc(bx, by, (1 - p * 0.4) * 3.1, 0, Math.PI * 2); ctx.fill();
            }

            ctx.fillStyle = '#150401'; ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(cx - vw, horizonY - vh * 0.42); ctx.lineTo(cx - vw * 0.22, horizonY - vh);
            ctx.lineTo(cx, horizonY - vh * 0.87); ctx.lineTo(cx + vw * 0.22, horizonY - vh); ctx.lineTo(cx + vw, horizonY - vh * 0.42); ctx.lineTo(W, horizonY); ctx.closePath();
            ctx.fill(); ctx.stroke();

            ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(cx, horizonY - vh, 13 + Math.sin(now * 0.012) * 3.8, Math.PI, 0, false); ctx.fill();
            ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(cx - 6, horizonY - vh * 0.9); ctx.quadraticCurveTo(cx - 24, horizonY - vh * 0.4, cx - 38, horizonY);
            ctx.moveTo(cx + 6, horizonY - vh * 0.9); ctx.quadraticCurveTo(cx + 20, horizonY - vh * 0.45, cx + 32, horizonY);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            for (let f = 0; f < 3; f++) {
                const t = (now * 0.0011 + f * 0.333) % 1;
                const lx = (cx - 6) + (-32) * t, ly = (horizonY - vh * 0.9) + (vh * 0.9) * t;
                const rx = (cx + 6) + (26) * t, ry = (horizonY - vh * 0.9) + (vh * 0.9) * t;
                ctx.moveTo(lx + 2, ly); ctx.arc(lx, ly, 2.0, 0, Math.PI * 2);
                ctx.moveTo(rx + 2, ry); ctx.arc(rx, ry, 2.0, 0, Math.PI * 2);
            }
            ctx.fill();
        }

        // -----------------------------------------------------------------
        // 13. ASTRAL MONOLITH (Textured Silver Star-Mist + Floating Obelisks + Platinum Armillary Sphere)
        // -----------------------------------------------------------------
        else if (hType === 'astral') {
            const cy = horizonY - H * 0.205, r = u * 0.082;

            const astSpr = getTintedCloudSprite('ast_mist_tex', 2, '#cbd5e1');
            ctx.save(); ctx.globalAlpha = 0.16;
            ctx.drawImage(astSpr, cx - W * 0.36 + Math.sin(now * 0.0003) * 20, cy - r * 2.2, W * 0.72, r * 4.4);
            ctx.restore();
            stampGlow(cx, cy, r * 2.9, r * 2.6, 'ast_mist', 'rgba(203,213,225,0.18)', 'rgba(148,163,184,0.05)');
            stampGlow(cx, horizonY, W * 0.46, H * 0.10, 'ast_hor', 'rgba(226,232,240,0.11)', 'rgba(148,163,184,0.03)');

            for (let m = -3; m <= 3; m++) {
                if (m === 0) continue;
                const mx = cx + m * (W * 0.115), mh = 35 - Math.abs(m) * 4, fy = horizonY - 16 - Math.sin(now * 0.0024 + m) * 6, topY = fy - mh - 8;
                if (Math.abs(m) <= 2) {
                    ctx.strokeStyle = 'rgba(226,232,240,0.18)'; ctx.lineWidth = 1.0;
                    ctx.beginPath(); ctx.moveTo(mx, topY); ctx.lineTo(cx, cy); ctx.stroke();
                    const pt = (now * 0.0007 + Math.abs(m) * 0.35) % 1;
                    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(mx + (cx - mx) * pt, topY + (cy - topY) * pt, 1.8, 0, Math.PI * 2); ctx.fill();
                }
                ctx.fillStyle = '#090d16'; ctx.strokeStyle = 'rgba(226,232,240,0.75)'; ctx.lineWidth = 1.3;
                ctx.beginPath(); ctx.moveTo(mx - 7.5, fy); ctx.lineTo(mx - 7.5, fy - mh); ctx.lineTo(mx, topY); ctx.lineTo(mx + 7.5, fy - mh); ctx.lineTo(mx + 7.5, fy); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = 'rgba(203,213,225,0.35)'; ctx.fillRect(mx - 1.3, fy - mh + 4, 2.6, mh - 10);
                const runeY = fy - 6 - ((now * 0.025 + Math.abs(m) * 11) % Math.max(8, mh - 12));
                ctx.fillStyle = '#ffffff'; ctx.fillRect(mx - 1.6, runeY, 3.2, 4.5);
            }

            ctx.save(); ctx.translate(cx, cy);
            ctx.strokeStyle = 'rgba(226,232,240,0.40)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
            for (let t = 0; t < 12; t++) {
                const ta = (t / 12) * Math.PI * 2 + now * 0.00045;
                ctx.moveTo(Math.cos(ta) * r * 1.18, Math.sin(ta) * r * 1.18); ctx.lineTo(Math.cos(ta) * r * 1.31, Math.sin(ta) * r * 1.31);
            }
            ctx.stroke();

            ctx.save(); ctx.rotate(now * 0.0011);
            ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.7;
            ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(226,232,240,0.72)'; ctx.lineWidth = 1.2;
            ctx.strokeRect(-r * 0.69, -r * 0.69, r * 1.38, r * 1.38);
            ctx.rotate(Math.PI * 0.25);
            ctx.strokeStyle = 'rgba(203,213,225,0.52)';
            ctx.strokeRect(-r * 0.69, -r * 0.69, r * 1.38, r * 1.38);
            ctx.restore();

            for (let g = 0; g < 2; g++) {
                ctx.save();
                ctx.rotate((g === 0 ? -1 : 1) * now * 0.0014 + g * 1.05);
                ctx.strokeStyle = g === 0 ? 'rgba(241,245,249,0.58)' : 'rgba(203,213,225,0.38)';
                ctx.lineWidth = g === 0 ? 1.4 : 1.1;
                ctx.beginPath(); ctx.ellipse(0, 0, r * 1.36, r * (0.36 + g * 0.10), 0, 0, Math.PI * 2); ctx.stroke();
                const satA = now * (0.0030 - g * 0.0007) + g * Math.PI;
                const sx = Math.cos(satA) * r * 1.36, sy = Math.sin(satA) * r * (0.36 + g * 0.10);
                stampGlow(sx, sy, 9, 9, 'ast_sat', 'rgba(255,255,255,0.85)', 'rgba(203,213,225,0.20)');
                ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, sy, 2.5, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }

            const starPulse = 1 + Math.sin(now * 0.004) * 0.18;
            stampGlow(0, 0, r * 0.52 * starPulse, r * 0.52 * starPulse, 'ast_core', 'rgba(255,255,255,0.92)', 'rgba(203,213,225,0.24)');
            ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.3;
            const spL = r * 0.28 * starPulse;
            ctx.beginPath(); ctx.moveTo(-spL, 0); ctx.lineTo(spL, 0); ctx.moveTo(0, -spL); ctx.lineTo(0, spL); ctx.stroke();
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 3.8, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
    } finally {
        ctx.restore();
    }
}

// =========================================================================
// 7. BATCHED BIOME WEATHER PASS (ZERO PER-PARTICLE STATE THRASHING!)
// =========================================================================
function renderBiomeWeather(W, H, theme, now, dynamicWorldColor) {
    const gfx = RS.state.globalSettings.graphics, isMob = RS.state.ui.isMobileHardware;
    if (theme.weather === 'none' || theme.weather === 'cosmic' || gfx.particles <= 0.05) return;
    const pCnt = Math.floor((isMob ? 20 : 36) * gfx.particles);

    if (theme.weather === 'petals') {
        for (let r = 0; r < pCnt; r++) {
            const spdX = 0.045 + (r % 4) * 0.015, spdY = 0.055 + (r % 3) * 0.018;
            const baseX = ((r * 131 + now * spdX) % (W + 40)) - 20;
            const baseY = ((r * 83 + now * spdY) % (H + 40)) - 20;
            const swayX = baseX + Math.sin(now * 0.0028 + r * 1.7) * 22;
            const swayY = baseY + Math.cos(now * 0.0022 + r * 2.3) * 8;
            const rot = now * (0.0025 + (r % 3) * 0.001) + r;
            const flip = 0.35 + 0.65 * Math.abs(Math.cos(now * 0.0034 + r));

            ctx.save();
            ctx.translate(swayX, swayY); ctx.rotate(rot); ctx.scale(1, flip);
            if (r % 4 === 0) {
                ctx.fillStyle = 'rgba(251,207,232,0.88)';
                for (let p = 0; p < 5; p++) {
                    ctx.save(); ctx.rotate((p * Math.PI * 2) / 5);
                    ctx.beginPath(); ctx.ellipse(0, -3.4, 1.9, 3.2, 0, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                }
                ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.arc(0, 0, 1.3, 0, Math.PI * 2); ctx.fill();
            } else {
                ctx.fillStyle = r % 2 === 0 ? 'rgba(244,114,182,0.86)' : 'rgba(252,231,243,0.88)';
                ctx.beginPath();
                ctx.moveTo(0, 4.2); ctx.quadraticCurveTo(3.8, 1.0, 2.4, -3.6);
                ctx.lineTo(0.8, -2.4); ctx.lineTo(0, -3.8); ctx.lineTo(-0.8, -2.4);
                ctx.lineTo(-2.4, -3.6); ctx.quadraticCurveTo(-3.8, 1.0, 0, 4.2);
                ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        }
        return;
    }

    if (theme.weather === 'rain') {
        ctx.strokeStyle = 'rgba(125,211,252,0.36)'; ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let r = 0; r < pCnt; r++) {
            const rxp = (r * 97 + now * 0.40) % W, ryp = (r * 61 + now * 1.02) % H;
            ctx.moveTo(rxp, ryp); ctx.lineTo(rxp - 6, ryp + 16);
        }
        ctx.stroke();
    } else if (theme.weather === 'matrix') {
        ctx.fillStyle = 'rgba(34,197,94,0.42)';
        ctx.beginPath();
        for (let r = 0; r < pCnt; r++) ctx.rect((r * 97 + now * 0.05) % W, (r * 61 + now * 1.02) % H, 2.2, 11);
        ctx.fill();
        ctx.fillStyle = '#bbf7d0';
        ctx.beginPath();
        for (let r = 0; r < pCnt; r++) ctx.rect((r * 97 + now * 0.05) % W, ((r * 61 + now * 1.02) % H) + 10, 2.2, 2.5);
        ctx.fill();
    } else if (theme.weather === 'spores') {
        ctx.fillStyle = colorWithAlpha(dynamicWorldColor, 0.65);
        ctx.beginPath();
        for (let r = 0; r < pCnt; r++) {
            const sx = ((r * 97 + now * 0.40) % W) + Math.sin(now * 0.0025 + r) * 16;
            const sy = H - ((r * 61 + now * 0.14) % H), rad = 1.8 + (r % 2) * 0.8;
            ctx.moveTo(sx + rad, sy); ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        }
        ctx.fill();
    } else if (theme.weather === 'embers') {
        for (let pass = 0; pass < 2; pass++) {
            ctx.fillStyle = pass === 0 ? 'rgba(254,240,138,0.85)' : 'rgba(251,146,60,0.82)';
            ctx.beginPath();
            for (let r = pass; r < pCnt; r += 2) {
                const sx = ((r * 97 + now * 0.40) % W) + Math.sin(now * 0.004 + r * 1.7) * 14;
                const sy = H - ((r * 61 + now * 0.24) % H), rad = 1.6 + (r % 2) * 0.7;
                ctx.moveTo(sx + rad, sy); ctx.arc(sx, sy, rad, 0, Math.PI * 2);
            }
            ctx.fill();
        }
    } else {
        ctx.fillStyle = 'rgba(241,245,249,0.80)';
        ctx.beginPath();
        for (let r = 0; r < pCnt; r++) {
            const sx = ((r * 97 + now * 0.40) % W) + Math.sin(now * 0.002 + r) * 12;
            const sy = (r * 61 + now * 0.14) % H, rad = 1.7 + (r % 2) * 0.7;
            ctx.moveTo(sx + rad, sy); ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        }
        ctx.fill();
    }
}

RS.biomes = {
    invalidateBiomeCache,
    ensureCachedBiomeGradients,
    getGlowSprite,
    stampGlow,
    getLiveCosmicPalette,
    renderUniqueDimensionHorizon,
    renderBiomeWeather
};
})();
