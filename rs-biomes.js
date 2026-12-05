
1. rs-biomes.js

(() => {
'use strict';

const RS = window.RS;
const { ctx, DEFAULT_VEHICLE_CUST } = RS;
const { colorWithAlpha, hexToHsl, getSkinChromaPalette } = RS.util;

let cachedBiomeGrads = { key: '', sky: null, extra: null };

// =========================================================================
// 1. CACHED RADIAL GLOW SPRITES, FRACTAL NEBULAE, CONCENTRIC DISK & PETAL SPRITES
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

function hash2Noise(ix, iy, seed) {
    const s = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
}
function valueNoise2D(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash2Noise(ix, iy, seed), b = hash2Noise(ix + 1, iy, seed);
    const c = hash2Noise(ix, iy + 1, seed), d = hash2Noise(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm2D(x, y, seed, octaves = 4) {
    let v = 0, amp = 0.52, freq = 1.0;
    for (let o = 0; o < octaves; o++) {
        v += valueNoise2D(x * freq, y * freq, seed + o * 11.3) * amp;
        freq *= 2.04; amp *= 0.5;
    }
    return v;
}

let fractalCloudBases = null;
const tintedCloudCache = new Map();

function getFractalCloudBases() {
    if (fractalCloudBases) return fractalCloudBases;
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

                const bx = nx * 2.4 + 4.1, by = ny * 2.4 + 2.7;
                const wx = fbm2D(bx, by, seed, 4);
                const wy = fbm2D(bx + 3.2, by + 1.9, seed + 5.1, 4);
                const n = fbm2D(bx + wx * 1.45, by + wy * 1.45, seed + 9.7, 4);

                const env = Math.pow(Math.max(0, 1 - r * r), 1.65);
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

// Pre-baked 24x24 Sakura flower & petal sprites (eliminates ~100 save/restore/ellipse calls per frame!)
let petalSprites = null;
function getPetalSprites() {
    if (petalSprites) return petalSprites;
    const make = drawFn => {
        const c = document.createElement('canvas'); c.width = 24; c.height = 24;
        const g = c.getContext('2d'); g.translate(12, 12); drawFn(g); return c;
    };
    const blossom = make(g => {
        g.fillStyle = 'rgba(251,207,232,0.90)';
        for (let p = 0; p < 5; p++) {
            g.save(); g.rotate((p * Math.PI * 2) / 5);
            g.beginPath(); g.ellipse(0, -4.4, 2.5, 4.2, 0, 0, Math.PI * 2); g.fill();
            g.restore();
        }
        g.fillStyle = '#f472b6'; g.beginPath(); g.arc(0, 0, 1.8, 0, Math.PI * 2); g.fill();
    });
    const makePetal = col => make(g => {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(0, 5.8); g.quadraticCurveTo(5.0, 1.4, 3.2, -4.8);
        g.lineTo(1.0, -3.2); g.lineTo(0, -5.0); g.lineTo(-1.0, -3.2);
        g.lineTo(-3.2, -4.8); g.quadraticCurveTo(-5.0, 1.4, 0, 5.8);
        g.closePath(); g.fill();
    });
    petalSprites = { blossom, p1: makePetal('rgba(244,114,182,0.88)'), p2: makePetal('rgba(252,231,243,0.90)') };
    return petalSprites;
}

// PURE CONCENTRIC CIRCULAR ORBITING ACCRETION DISK MAPS (ZERO SPIRAL TWIST = ZERO SHRINKING ILLUSION!)
let accretionDiskMaps = null;
function getAccretionDiskMaps() {
    if (accretionDiskMaps) return accretionDiskMaps;
    const sz = 256, half = sz * 0.5;
    const outerCan = document.createElement('canvas'); outerCan.width = sz; outerCan.height = sz;
    const innerCan = document.createElement('canvas'); innerCan.width = sz; innerCan.height = sz;
    const oCtx = outerCan.getContext('2d'), iCtx = innerCan.getContext('2d');
    const oImg = oCtx.createImageData(sz, sz), iImg = iCtx.createImageData(sz, sz);
    const od = oImg.data, id = iImg.data;

    // 5 strictly circular concentric orbital plasma tracks (constant radius = pure circular flow!)
    const tracks = [
        { r: 0.305, w: 0.042, k: 2, ph: 0.4,  amp: 1.00 },
        { r: 0.385, w: 0.052, k: 3, ph: 1.8,  amp: 0.88 },
        { r: 0.495, w: 0.062, k: 2, ph: 3.1,  amp: 0.74 },
        { r: 0.630, w: 0.074, k: 3, ph: 4.5,  amp: 0.54 },
        { r: 0.775, w: 0.082, k: 2, ph: 5.4,  amp: 0.36 }
    ];

    for (let py = 0; py < sz; py++) {
        const ny = (py + 0.5 - half) / half;
        for (let px = 0; px < sz; px++) {
            const nx = (px + 0.5 - half) / half;
            const r = Math.hypot(nx, ny);
            if (r <= 0.238 || r >= 0.985) continue;

            const theta = Math.atan2(ny, nx);
            const cT = Math.cos(theta), sT = Math.sin(theta);

            // Smooth inner & outer Gaussian/cosine envelopes (exact 0 at edges!)
            const tIn = Math.max(0, Math.min(1, (r - 0.240) / 0.072));
            const inEnv = tIn * tIn * (3 - 2 * tIn);
            const tOut = Math.max(0, Math.min(1, (0.985 - r) / 0.720));
            const outEnv = Math.pow(tOut, 1.75);

            // Layer 0: Smooth concentric circular gas rings + soft tangential cloud variation (ZERO spiral!)
            const ring1 = 0.62 + 0.38 * Math.sin(r * 34.0 + 0.8);
            const ring2 = 0.72 + 0.28 * Math.cos(r * 62.0 - 1.4);
            const bandProfile = 0.50 + 0.50 * ring1 * ring2;

            // Pure circular angular noise (does NOT shift theta with r => ZERO spiral shrinking!)
            const nA1 = fbm2D(cT * 1.75 + 3.4, sT * 1.75 + 2.9, 17.3, 3);
            const nA2 = fbm2D(Math.cos(theta * 2.0) * 1.35 + 6.8, Math.sin(theta * 2.0) * 1.35 + 4.2, 41.7, 3);
            const rBlend = Math.max(0, Math.min(1, (r - 0.25) / 0.70));
            const cloud = nA1 * (1.0 - rBlend * 0.45) + nA2 * (0.30 + rBlend * 0.45);
            const aOuter = Math.min(1, (0.32 + 0.88 * cloud) * bandProfile * inEnv * outEnv * 1.12);

            const off = (py * sz + px) * 4;
            if (aOuter > 0.003) {
                od[off] = 255; od[off + 1] = 255; od[off + 2] = 255;
                od[off + 3] = Math.round(aOuter * 255);
            }

            // Layer 1: Luminous stylized circular orbital energy arcs (Gaussian radial cross-section, zero hard edges!)
            let arcSum = 0;
            for (let t = 0; t < tracks.length; t++) {
                const tr = tracks[t];
                const dr = (r - tr.r) / tr.w;
                if (dr * dr > 7.5) continue;
                const radG = Math.exp(-dr * dr);
                const angWave = 0.24 + 0.76 * Math.pow(0.5 + 0.5 * Math.cos(theta * tr.k + tr.ph), 1.9);
                arcSum += radG * angWave * tr.amp;
            }
            const aInner = Math.min(1, arcSum * inEnv * outEnv);
            if (aInner > 0.003) {
                id[off] = 255; id[off + 1] = 255; id[off + 2] = 255;
                id[off + 3] = Math.round(aInner * 255);
            }
        }
    }
    oCtx.putImageData(oImg, 0, 0);
    iCtx.putImageData(iImg, 0, 0);
    accretionDiskMaps = { outer: outerCan, inner: innerCan };
    return accretionDiskMaps;
}

// Reusable dynamic textured nebula sky layer (~22 Hz throttle)
let cosmicNebulaCache = {
    can: null, ctx: null,
    tintCan: null, tintCtx: null,
    lastTs: -9999,
    lastH1: -999
};

function getCosmicNebulaSkyLayer(now, pal, animOn) {
    if (!cosmicNebulaCache.can) {
        const c = document.createElement('canvas'); c.width = 420; c.height = 180;
        const t = document.createElement('canvas'); t.width = 128; t.height = 128;
        cosmicNebulaCache.can = c; cosmicNebulaCache.ctx = c.getContext('2d');
        cosmicNebulaCache.tintCan = t; cosmicNebulaCache.tintCtx = t.getContext('2d');
    }

    if (now - cosmicNebulaCache.lastTs < 45 && Math.abs(pal.h1 - cosmicNebulaCache.lastH1) < 2) {
        return cosmicNebulaCache.can;
    }
    cosmicNebulaCache.lastTs = now;
    cosmicNebulaCache.lastH1 = pal.h1;

    const bases = getFractalCloudBases();
    const nCtx = cosmicNebulaCache.ctx, tCtx = cosmicNebulaCache.tintCtx;
    const nW = 420, nH = 180;
    const tNow = animOn ? now : 12000;
    const cols = [pal.primary, pal.secondary, pal.tertiary];

    nCtx.globalCompositeOperation = 'source-over';
    nCtx.globalAlpha = 1;
    nCtx.clearRect(0, 0, nW, nH);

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
            const drift = ((cl.x0 + tNow * cl.driftSpd) % 1.45 + 1.45) % 1.45 - 0.225;
            const px = drift * nW;
            const py = cl.y0 * nH + Math.sin(tNow * cl.pulseSpd + cl.phase) * 7;
            const breath = 0.88 + 0.16 * Math.sin(tNow * cl.pulseSpd + cl.phase);
            const rw = cl.rx * nW * breath, rh = cl.ry * nH * breath;

            nCtx.save();
            nCtx.globalAlpha = cl.alpha * breath;
            nCtx.translate(px, py);
            nCtx.rotate(cl.rot + Math.sin(tNow * 0.00025 + k) * 0.10);
            nCtx.drawImage(cosmicNebulaCache.tintCan, -rw, -rh, rw * 2, rh * 2);
            nCtx.restore();
        }
    }

    nCtx.globalCompositeOperation = 'source-over';
    nCtx.globalAlpha = 1;
    return cosmicNebulaCache.can;
}

// Live 256x256 pure-concentric differentially-orbiting accretion disk composite (~45–60 Hz smooth, <0.25ms!)
let cosmicDiskCache = {
    can: null, ctx: null,
    scratch: null, sCtx: null,
    lastTs: -9999,
    lastKey: ''
};

function getCosmicAccretionDiskCanvas(now, pal, animOn, bloomOn) {
    if (!cosmicDiskCache.can) {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256;
        const s = document.createElement('canvas'); s.width = 256; s.height = 256;
        cosmicDiskCache.can = c; cosmicDiskCache.ctx = c.getContext('2d');
        cosmicDiskCache.scratch = s; cosmicDiskCache.sCtx = s.getContext('2d');
    }

    const palKey = `${Math.round(pal.h1)}_${Math.round(pal.h2)}_${pal.s1}_${bloomOn ? 1 : 0}_${animOn ? 1 : 0}`;
    if (now - cosmicDiskCache.lastTs < 18 && cosmicDiskCache.lastKey === palKey) {
        return cosmicDiskCache.can;
    }
    cosmicDiskCache.lastTs = now;
    cosmicDiskCache.lastKey = palKey;

    const maps = getAccretionDiskMaps();
    const dCtx = cosmicDiskCache.ctx, sCtx = cosmicDiskCache.sCtx;
    const sz = 256, mid = 128;
    // Negative rotation makes front half (y>0) smoothly stream LEFT-to-RIGHT!
    const angOuter = animOn ? (-now * 0.00052) : -0.4;
    const angInner = animOn ? (-now * 0.00125) : -1.1;

    // 1. Rotate concentric gas bands & tint with vibrant stylized multi-tone radial palette
    dCtx.globalCompositeOperation = 'source-over';
    dCtx.globalAlpha = 1;
    dCtx.clearRect(0, 0, sz, sz);
    dCtx.save();
    dCtx.translate(mid, mid);
    dCtx.rotate(angOuter);
    dCtx.drawImage(maps.outer, -mid, -mid);
    dCtx.restore();

    dCtx.globalCompositeOperation = 'source-in';
    const outerGrad = dCtx.createRadialGradient(mid - 14, mid, mid * 0.24, mid, mid, mid * 0.98);
    outerGrad.addColorStop(0.00, '#ffffff');
    outerGrad.addColorStop(0.16, pal.core);
    outerGrad.addColorStop(0.42, pal.primary);
    outerGrad.addColorStop(0.72, pal.secondary);
    outerGrad.addColorStop(0.92, pal.tertiary);
    outerGrad.addColorStop(1.00, 'rgba(0,0,0,0)');
    dCtx.fillStyle = outerGrad;
    dCtx.fillRect(0, 0, sz, sz);

    // 2. Smooth continuous stylized plasma body sheet (lush, glowing, zero gaps)
    dCtx.globalCompositeOperation = 'lighter';
    dCtx.globalAlpha = bloomOn ? 0.52 : 0.36;
    const baseSheet = dCtx.createRadialGradient(mid - 14, mid, mid * 0.242, mid, mid, mid * 0.97);
    baseSheet.addColorStop(0.00, 'rgba(0,0,0,0)');
    baseSheet.addColorStop(0.08, pal.aCore(0.90));
    baseSheet.addColorStop(0.28, pal.aPri(0.72));
    baseSheet.addColorStop(0.58, pal.aSec(0.36));
    baseSheet.addColorStop(0.84, pal.aTert(0.11));
    baseSheet.addColorStop(1.00, 'rgba(0,0,0,0)');
    dCtx.fillStyle = baseSheet;
    dCtx.beginPath(); dCtx.arc(mid, mid, mid * 0.98, 0, Math.PI * 2); dCtx.fill();

    // 3. Faster orbiting concentric luminous stylized plasma energy arcs
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.globalAlpha = 1;
    sCtx.clearRect(0, 0, sz, sz);
    sCtx.save();
    sCtx.translate(mid, mid);
    sCtx.rotate(angInner);
    sCtx.drawImage(maps.inner, -mid, -mid);
    sCtx.restore();

    sCtx.globalCompositeOperation = 'source-in';
    const arcGrad = sCtx.createRadialGradient(mid - 10, mid, mid * 0.24, mid, mid, mid * 0.92);
    arcGrad.addColorStop(0.00, '#ffffff');
    arcGrad.addColorStop(0.24, pal.core);
    arcGrad.addColorStop(0.54, pal.primary);
    arcGrad.addColorStop(0.82, pal.secondary);
    arcGrad.addColorStop(1.00, 'rgba(0,0,0,0)');
    sCtx.fillStyle = arcGrad;
    sCtx.fillRect(0, 0, sz, sz);

    dCtx.globalCompositeOperation = 'lighter';
    dCtx.globalAlpha = bloomOn ? 0.86 : 0.66;
    dCtx.drawImage(cosmicDiskCache.scratch, 0, 0);

    // 4. Relativistic Doppler approaching-side glow (stationary left highlight — never spins!)
    dCtx.globalCompositeOperation = 'lighter';
    dCtx.globalAlpha = bloomOn ? 0.30 : 0.18;
    const dopplerL = dCtx.createRadialGradient(mid - 46, mid, 6, mid - 46, mid, 78);
    dopplerL.addColorStop(0.00, '#ffffff');
    dopplerL.addColorStop(0.45, pal.aCore(0.44));
    dopplerL.addColorStop(1.00, 'rgba(0,0,0,0)');
    dCtx.fillStyle = dopplerL;
    dCtx.beginPath(); dCtx.arc(mid - 46, mid, 78, 0, Math.PI * 2); dCtx.fill();

    // 5. Clean radial zero-alpha inner & outer masks (prevents any border seam!)
    dCtx.globalCompositeOperation = 'destination-in';
    dCtx.globalAlpha = 1;
    const softMask = dCtx.createRadialGradient(mid, mid, mid * 0.242, mid, mid, mid * 0.985);
    softMask.addColorStop(0.00, 'rgba(255,255,255,0)');
    softMask.addColorStop(0.05, 'rgba(255,255,255,1)');
    softMask.addColorStop(0.75, 'rgba(255,255,255,1)');
    softMask.addColorStop(1.00, 'rgba(255,255,255,0)');
    dCtx.fillStyle = softMask;
    dCtx.fillRect(0, 0, sz, sz);

    dCtx.globalCompositeOperation = 'source-over';
    dCtx.globalAlpha = 1;
    return cosmicDiskCache.can;
}

// =========================================================================
// 2. LIVE CAR & ROAD SYNCED COSMIC COLOR PALETTE
// =========================================================================
function getLiveCosmicPalette(now) {
    const cust = (RS.state.activeAccount && RS.state.activeAccount.custom) ? RS.state.activeAccount.custom : DEFAULT_VEHICLE_CUST;
    const skin = cust.nitroSkin || 'standard';
    const chroma = getSkinChromaPalette(skin, cust, now);

    let h1, h2, h3, s1 = 100, s2 = 96, s3 = 92, l1 = 62, l2 = 58, l3 = 50;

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
        const maxSat = Math.max(c1.s, c2.s, c3.s, c4.s);
        if (maxSat < 12) {
            h1 = 205; h2 = 36; h3 = 220;
            s1 = 24; s2 = 30; s3 = 22;
            l1 = 78; l2 = 68; l3 = 56;
        } else {
            const pickH = (c, fb) => (c.s < 12 ? fb : c.h);
            const baseH = c1.s >= 12 ? c1.h : (c2.s >= 12 ? c2.h : (c3.s >= 12 ? c3.h : c4.h));
            const hues = [pickH(c1, baseH), pickH(c2, (baseH + 42) % 360), pickH(c3, (baseH + 90) % 360), pickH(c4, (baseH + 140) % 360)];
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
            s1 = Math.max(80, c1.s);
            s2 = Math.max(80, c2.s);
            s3 = Math.max(76, c3.s);
        }
    }

    const rH1 = Math.round(h1), rH2 = Math.round(h2), rH3 = Math.round(h3);
    return {
        h1, h2, h3, s1, s2, s3,
        core: `hsl(${rH1},${Math.min(100, s1)}%,92%)`,
        primary: chroma.isAllInOne ? chroma.primaryGlow : `hsl(${rH1},${s1}%,${l1}%)`,
        secondary: chroma.isAllInOne ? chroma.secondaryGlow : `hsl(${rH2},${s2}%,${l2}%)`,
        tertiary: `hsl(${rH3},${s3}%,${l3}%)`,
        aCore: a => `hsla(${rH1},${Math.min(100, s1)}%,92%,${a})`,
        aPri:  a => `hsla(${rH1},${s1}%,${l1}%,${a})`,
        aSec:  a => `hsla(${rH2},${s2}%,${l2}%,${a})`,
        aTert: a => `hsla(${rH3},${s3}%,${l3}%,${a})`
    };
}

// =========================================================================
// 3. DETERMINISTIC COSMIC SINGULARITY DATA
// =========================================================================
const COSMIC_FIELD_DATA = (() => {
    const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const bgStars = [], nebulaClouds = [], absorbedStars = [], rocks = [];

    for (let i = 0; i < 96; i++) {
        bgStars.push({
            x: 0.015 + hash(i * 3.1 + 1.1) * 0.97,
            y: 0.03 + hash(i * 7.7 + 2.3) * 0.91,
            r: 0.55 + Math.pow(hash(i * 11.3 + 4.7), 2.0) * 1.35,
            tone: i % 4,
            alpha: 0.48 + hash(i * 17.9 + 8.1) * 0.45,
            phase: hash(i * 21.1 + 3.3) * Math.PI * 2
        });
    }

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

    for (let i = 0; i < 34; i++) {
        absorbedStars.push({
            phase: hash(i * 23.7 + 5.3),
            spd: 0.52 + hash(i * 31.1 + 9.7) * 0.46,
            angle0: hash(i * 41.9 + 1.3) * Math.PI * 2,
            swirl: 4.0 + hash(i * 59.3 + 7.9) * 2.0,
            flatStart: 0.22 + hash(i * 67.7 + 3.1) * 0.20,
            sz: 0.95 + hash(i * 73.1 + 6.7) * 0.95,
            tone: i % 3
        });
    }

    for (let i = 0; i < 14; i++) {
        const verts = [];
        const vCnt = 6 + (i % 2);
        for (let v = 0; v < vCnt; v++) {
            const va = (v / vCnt) * Math.PI * 2;
            const vr = 0.66 + hash(i * 19.1 + v * 7.3) * 0.40;
            verts.push([Math.cos(va) * vr, Math.sin(va) * vr]);
        }
        rocks.push({
            phase: (i / 14) + hash(i * 83.3 + 2.1) * 0.05,
            spd: 0.28 + hash(i * 97.1 + 4.9) * 0.22,
            angle0: (i / 14) * Math.PI * 2 + hash(i * 103.7) * 0.4,
            swirl: 4.5 + hash(i * 113.1) * 1.5,
            flatStart: 0.20 + hash(i * 127.9) * 0.16,
            sz: 3.8 + hash(i * 139.3) * 3.4,
            rotSpd: (i % 2 === 0 ? 1 : -1) * (0.0015 + hash(i * 149.9) * 0.0018),
            verts
        });
    }

    return { bgStars, nebulaClouds, absorbedStars, rocks };
})();

// =========================================================================
// 4. HYBRID STYLIZED GARGANTUA BLACK HOLE (PURE CONCENTRIC ORBIT + NO SPINNING HALO!)
// =========================================================================
function renderCosmicSingularityScene(W, H, horizonY, now, pal) {
    const gfx = RS.state.globalSettings.graphics;
    const isMob = RS.state.ui.isMobileHardware;
    const pScale = Math.max(0, Math.min(1.5, Number.isFinite(gfx.particles) ? gfx.particles : 0.65));
    const animOn = Boolean(gfx.transitions);
    const bloomOn = Boolean(gfx.bloom);

    const bhR = Math.max(18, Math.min(W * 0.088, horizonY * 0.272));
    const cx = W * 0.5;
    const cy = horizonY - bhR * 1.58;
    const tilt = -0.13 + (animOn ? Math.sin(now * 0.00045) * 0.012 : 0);
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

    const { core: cCore, primary: cPri, secondary: cSec, aPri, aSec, aTert, aCore } = pal;

    // 1. Textured Deep-Space Fractal Nebula Sky (1 drawImage)
    const nebLayer = getCosmicNebulaSkyLayer(now, pal, animOn);
    ctx.drawImage(nebLayer, 0, 0, W, horizonY);

    // 2. Batched Deep-Space Starfield (respects gfx.particles & gfx.bloom)
    const bgLimit = Math.min(COSMIC_FIELD_DATA.bgStars.length, Math.round((isMob ? 48 : 88) * Math.max(0.15, Math.min(1.15, pScale))));
    const starToneCols = ['#ffffff', cCore, cPri, cSec];
    const starDriftT = animOn ? now : 0;
    ctx.save();
    for (let t = 0; t < 4; t++) {
        ctx.fillStyle = starToneCols[t];
        ctx.globalAlpha = t === 0 ? 0.86 : 0.72;
        ctx.beginPath();
        for (let i = t; i < bgLimit; i += 4) {
            const st = COSMIC_FIELD_DATA.bgStars[i];
            const sx = ((st.x + starDriftT * 0.000003 * (i % 2 === 0 ? 1 : -1)) % 1 + 1) % 1 * W;
            const sy = st.y * horizonY;
            if (Math.hypot(sx - cx, sy - cy) < bhR * 1.24) continue;
            ctx.moveTo(sx + st.r, sy);
            ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        }
        ctx.fill();
    }
    if (bloomOn && bgLimit > 0) {
        ctx.lineWidth = 0.85;
        for (let i = 0; i < bgLimit; i += 9) {
            const st = COSMIC_FIELD_DATA.bgStars[i];
            const sx = ((st.x + starDriftT * 0.000003 * (i % 2 === 0 ? 1 : -1)) % 1 + 1) % 1 * W;
            const sy = st.y * horizonY;
            if (Math.hypot(sx - cx, sy - cy) < bhR * 1.30) continue;
            const twinkle = animOn ? (0.68 + 0.32 * Math.sin(now * 0.0024 + st.phase)) : 0.85;
            const gL = st.r * (2.8 + 1.0 * twinkle);
            ctx.globalAlpha = st.alpha * twinkle;
            ctx.strokeStyle = starToneCols[st.tone];
            ctx.beginPath();
            ctx.moveTo(sx - gL, sy); ctx.lineTo(sx + gL, sy);
            ctx.moveTo(sx, sy - gL); ctx.lineTo(sx, sy + gL);
            ctx.stroke();
        }
    }
    ctx.restore();

    // 3. Soft Atmospheric Relativistic Corona & Horizon Glow
    ctx.save();
    const ambR = bhR * (bloomOn ? 4.8 : 3.6);
    const ambG = ctx.createRadialGradient(cx, cy, bhR * 0.65, cx, cy, ambR);
    ambG.addColorStop(0.0, aPri(bloomOn ? 0.22 : 0.12));
    ambG.addColorStop(0.40, aSec(bloomOn ? 0.10 : 0.05));
    ambG.addColorStop(0.76, aTert(0.03));
    ambG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = ambG;
    ctx.beginPath(); ctx.arc(cx, cy, ambR, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    const horRx = Math.max(40, W * 0.48);
    ctx.translate(cx, horizonY);
    ctx.scale(1, 0.25);
    const horG = ctx.createRadialGradient(0, 0, bhR * 0.15, 0, 0, horRx);
    horG.addColorStop(0.0, aPri(bloomOn ? 0.24 : 0.14));
    horG.addColorStop(0.48, aSec(0.08));
    horG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = horG;
    ctx.beginPath(); ctx.arc(0, 0, horRx, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();

    // Helper: Stylized Vibrant Captured Stars & Faceted Space Rocks with Curved Orbital Trails
    const flowSpd = animOn ? 0.000090 : 0.000010;
    const maxCaptureR = bhR * 4.20;
    const minCaptureR = bhR * 1.06;

    const renderCapturedDebris = (frontPass) => {
        if (pScale <= 0.02) return;
        ctx.save();
        ctx.lineCap = 'round';

        // 4a. Stylized Luminous Orbital Star Wisps (curved along orbit — zero stiff pins!)
        const absCnt = Math.min(COSMIC_FIELD_DATA.absorbedStars.length, Math.round((isMob ? 14 : 26) * Math.min(1.2, pScale)));
        for (let i = 0; i < absCnt; i++) {
            const pObj = COSMIC_FIELD_DATA.absorbedStars[i];
            const prog = (now * flowSpd * pObj.spd + pObj.phase) % 1;
            const evalOrbit = p => {
                const rad = minCaptureR + Math.pow(1 - p, 1.65) * (maxCaptureR - minCaptureR);
                const ang = pObj.angle0 - Math.pow(p, 1.75) * pObj.swirl - now * flowSpd * 1.25;
                const flatNow = pObj.flatStart * (1 - p * 0.72) + 0.138 * (p * 0.72);
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * flatNow;
                return { x: cx + (lx * cosT - ly * sinT), y: cy + (lx * sinT + ly * cosT), sinA: Math.sin(ang) };
            };
            const cur = evalOrbit(prog);
            if ((cur.sinA >= 0) !== frontPass) continue;

            const fadeIn = prog < 0.16 ? (prog / 0.16) : 1.0;
            const fadeOut = prog > 0.78 ? Math.max(0, (1 - prog) / 0.22) : 1.0;
            const alpha = fadeIn * fadeIn * fadeOut * fadeOut * (0.42 + 0.50 * prog);
            if (alpha <= 0.025) continue;

            const span = 0.018 + Math.pow(prog, 2.0) * 0.036;
            const p0 = evalOrbit(Math.max(0, prog - span));
            const p1 = evalOrbit(Math.max(0, prog - span * 0.45));
            const col = prog > 0.65 ? '#ffffff' : (pObj.tone === 0 ? cCore : (pObj.tone === 1 ? cPri : cSec));

            ctx.strokeStyle = col;
            ctx.globalAlpha = alpha * 0.34;
            ctx.lineWidth = Math.max(0.8, pObj.sz * 0.95);
            ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.quadraticCurveTo(p1.x, p1.y, cur.x, cur.y); ctx.stroke();

            ctx.strokeStyle = prog > 0.50 ? '#ffffff' : col;
            ctx.globalAlpha = alpha * 0.85;
            ctx.lineWidth = Math.max(0.75, pObj.sz * 0.68);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(cur.x, cur.y); ctx.stroke();

            // Delicate crisp spark tip
            ctx.globalAlpha = alpha * 0.95;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(cur.x, cur.y, Math.max(0.65, pObj.sz * 0.62 * (1 - prog * 0.25)), 0, Math.PI * 2); ctx.fill();
        }

        // 4b. Stylized Neon-Lit Faceted Space Rocks (vibrant faceted sci-fi look + curved plasma wake!)
        const rockCnt = Math.min(COSMIC_FIELD_DATA.rocks.length, Math.round((isMob ? 6 : 11) * Math.min(1.15, pScale)));
        for (let i = 0; i < rockCnt; i++) {
            const rk = COSMIC_FIELD_DATA.rocks[i];
            const prog = (now * flowSpd * rk.spd + rk.phase) % 1;
            const evalRock = p => {
                const rad = bhR * 1.14 + Math.pow(1 - p, 1.55) * (bhR * 4.15 - bhR * 1.14);
                const ang = rk.angle0 - Math.pow(p, 1.70) * rk.swirl - now * flowSpd * 1.0;
                const flatNow = rk.flatStart * (1 - p * 0.72) + 0.138 * (p * 0.72);
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * flatNow;
                return { x: cx + (lx * cosT - ly * sinT), y: cy + (lx * sinT + ly * cosT), sinA: Math.sin(ang) };
            };
            const cur = evalRock(prog);
            if ((cur.sinA >= 0) !== frontPass) continue;

            const fadeIn = prog < 0.16 ? (prog / 0.16) : 1.0;
            const fadeOut = prog > 0.74 ? Math.max(0, (1 - prog) / 0.26) : 1.0;
            const alpha = fadeIn * fadeIn * fadeOut * fadeOut;
            if (alpha <= 0.03) continue;

            const span = 0.018 + prog * 0.032;
            const p0 = evalRock(Math.max(0, prog - span));
            const p1 = evalRock(Math.max(0, prog - span * 0.45));
            const heatCol = prog > 0.65 ? '#ffffff' : (prog > 0.35 ? cCore : (i % 2 === 0 ? cPri : cSec));

            // Curved glowing ionization wake (follows elliptical arc smoothly)
            ctx.strokeStyle = cPri;
            ctx.globalAlpha = alpha * (0.20 + prog * 0.24);
            ctx.lineWidth = Math.max(0.9, rk.sz * (0.44 - prog * 0.16));
            ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.quadraticCurveTo(p1.x, p1.y, cur.x, cur.y); ctx.stroke();

            ctx.strokeStyle = heatCol;
            ctx.globalAlpha = alpha * (0.42 + prog * 0.32);
            ctx.lineWidth = Math.max(0.75, rk.sz * (0.28 - prog * 0.10));
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(cur.x, cur.y); ctx.stroke();

            const sz = Math.max(1.4, rk.sz * (1 - prog * 0.45));
            const stretch = 1 + Math.pow(prog, 2.3) * 1.35;
            const tangentAng = Math.atan2(cur.y - p1.y, cur.x - p1.x);

            ctx.save();
            ctx.globalAlpha = alpha * 0.96;
            ctx.translate(cur.x, cur.y);
            ctx.rotate(tangentAng);
            ctx.scale(stretch, 1 / Math.sqrt(stretch));
            ctx.rotate((animOn ? now * rk.rotSpd : i) * (1 - prog * 0.55));

            ctx.fillStyle = prog > 0.72 ? aCore(0.88) : '#120d22';
            ctx.strokeStyle = heatCol;
            ctx.lineWidth = Math.max(0.95, 1.25 * (0.7 + prog * 0.4));
            ctx.beginPath();
            rk.verts.forEach(([vx, vy], vi) => {
                if (vi === 0) ctx.moveTo(vx * sz, vy * sz);
                else ctx.lineTo(vx * sz, vy * sz);
            });
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Lit stylized facet highlight
            ctx.fillStyle = colorWithAlpha(cPri, 0.34 + prog * 0.40);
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

    // Pass 0: Back-side particles & rocks
    renderCapturedDebris(false);

    // Fetch live 256x256 pure-concentric orbiting disk (ZERO spiral!)
    const diskCan = getCosmicAccretionDiskCanvas(now, pal, animOn, bloomOn);
    const diskRx = bhR * 4.12;
    const diskRy = bhR * 0.57;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // 5. Soft Gaussian-Feathered Relativistic Quasar Polar Jets (Toggled by Sky Art)
    if (gfx.pillars) {
        const jetPulse = animOn ? (0.88 + 0.12 * Math.sin(now * 0.0026)) : 0.95;
        const drawFeatheredJet = (dir, len) => {
            const yStart = dir * bhR * 0.90;
            const yEnd = dir * (bhR * 0.90 + len);
            const yMid = dir * (bhR * 0.90 + len * 0.44);

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const layers = [
                { wBase: bhR * 0.13, wTip: bhR * 0.52, a0: 0.14 * jetPulse, col: aSec },
                { wBase: bhR * 0.065, wTip: bhR * 0.25, a0: 0.22 * jetPulse, col: aPri },
                { wBase: bhR * 0.022, wTip: bhR * 0.08, a0: 0.34 * jetPulse, col: aCore }
            ];
            for (let l = 0; l < layers.length; l++) {
                const ly = layers[l];
                const jg = ctx.createLinearGradient(0, yStart, 0, yEnd);
                jg.addColorStop(0.00, 'rgba(0,0,0,0)');
                jg.addColorStop(0.16, ly.col(ly.a0));
                jg.addColorStop(0.55, ly.col(ly.a0 * 0.40));
                jg.addColorStop(1.00, 'rgba(0,0,0,0)');
                ctx.fillStyle = jg;
                ctx.beginPath();
                ctx.moveTo(-ly.wBase, yStart);
                ctx.quadraticCurveTo(-ly.wTip * 0.42, yMid, -ly.wTip, yEnd);
                ctx.lineTo(ly.wTip, yEnd);
                ctx.quadraticCurveTo(ly.wTip * 0.42, yMid, ly.wBase, yStart);
                ctx.closePath();
                ctx.fill();
            }

            if (animOn) {
                ctx.lineCap = 'round';
                for (let strand = 0; strand < 2; strand++) {
                    const phaseOff = strand * Math.PI;
                    const sg = ctx.createLinearGradient(0, yStart, 0, yEnd);
                    sg.addColorStop(0.00, 'rgba(0,0,0,0)');
                    sg.addColorStop(0.20, strand === 0 ? aCore(0.28) : aPri(0.22));
                    sg.addColorStop(0.75, strand === 0 ? aPri(0.10) : aSec(0.08));
                    sg.addColorStop(1.00, 'rgba(0,0,0,0)');
                    ctx.strokeStyle = sg;
                    ctx.lineWidth = Math.max(0.9, bhR * 0.015);
                    ctx.beginPath();
                    for (let s = 0; s <= 12; s++) {
                        const t = s / 12;
                        const y = yStart + dir * (t * len * 0.92);
                        const amp = bhR * (0.014 + Math.pow(t, 1.35) * 0.13);
                        const x = Math.sin(t * 9.0 - now * 0.0040 + phaseOff) * amp;
                        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                }
            }
            ctx.restore();
        };
        drawFeatheredJet(-1, bhR * 2.40);
        drawFeatheredJet(1, bhR * 1.50);
    }

    // 6. SCULPTED GARGANTUA GRAVITATIONAL-LENSING ARCHES (STATIONARY ORIENTATION = ZERO SPINNING HALO!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const breathe = animOn ? (0.94 + 0.06 * Math.sin(now * 0.0022)) : 1.0;

    // 6a. Sculpted Upper Lensed Disk Arch (gently wider toward disk wings, seamlessly feathered to 0!)
    ctx.save();
    ctx.translate(0, -bhR * 0.08);
    ctx.scale(1.16, 1.00);
    const upR = bhR * 1.62;
    const upG = ctx.createRadialGradient(-bhR * 0.10, bhR * 0.06, bhR * 0.88, 0, 0, upR);
    upG.addColorStop(0.00, 'rgba(0,0,0,0)');
    upG.addColorStop(0.08, aCore((bloomOn ? 0.68 : 0.48) * breathe));
    upG.addColorStop(0.28, aPri((bloomOn ? 0.44 : 0.28) * breathe));
    upG.addColorStop(0.60, aSec((bloomOn ? 0.18 : 0.10) * breathe));
    upG.addColorStop(0.86, aTert(0.04));
    upG.addColorStop(1.00, 'rgba(0,0,0,0)');
    ctx.fillStyle = upG;
    ctx.beginPath(); ctx.arc(0, 0, upR, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 6b. Subtle Lower Counter-Arch (tighter sleek glow beneath the event horizon)
    ctx.save();
    ctx.translate(0, bhR * 0.10);
    ctx.scale(1.10, 0.94);
    const loR = bhR * 1.44;
    const loG = ctx.createRadialGradient(-bhR * 0.08, -bhR * 0.05, bhR * 0.90, 0, 0, loR);
    loG.addColorStop(0.00, 'rgba(0,0,0,0)');
    loG.addColorStop(0.08, aCore((bloomOn ? 0.56 : 0.38) * breathe));
    loG.addColorStop(0.32, aPri((bloomOn ? 0.34 : 0.20) * breathe));
    loG.addColorStop(0.68, aSec(0.11 * breathe));
    loG.addColorStop(1.00, 'rgba(0,0,0,0)');
    ctx.fillStyle = loG;
    ctx.beginPath(); ctx.arc(0, 0, loR, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 6c. Gentle horizontal Doppler light-flow shimmer gliding left-to-right across the upper lensed arch (NOT circular spin!)
    if (animOn && bloomOn) {
        const shimP = (now * 0.00038) % 1;
        const sx = (-1.15 + shimP * 2.30) * bhR;
        const archY = -Math.sqrt(Math.max(0.01, 1.38 * 1.38 - (sx / bhR) * (sx / bhR) * 0.45)) * bhR * 0.92;
        const sAlpha = Math.sin(shimP * Math.PI) * 0.34;
        if (sAlpha > 0.02) {
            ctx.save();
            ctx.translate(sx, archY);
            ctx.scale(1.8, 0.55);
            const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, bhR * 0.46);
            sg.addColorStop(0.0, aCore(sAlpha));
            sg.addColorStop(0.5, aPri(sAlpha * 0.45));
            sg.addColorStop(1.0, 'rgba(0,0,0,0)');
            ctx.fillStyle = sg;
            ctx.beginPath(); ctx.arc(0, 0, bhR * 0.46, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
    }
    ctx.restore();

    // 7. BACK HALF of the Pure-Concentric Orbiting Accretion Disk (y <= 0 — pixel-exact split at srcY=128!)
    ctx.drawImage(diskCan, 0, 0, 256, 128, -diskRx, -diskRy, diskRx * 2, diskRy);

    // 8. Pitch-Black Kerr Event Horizon Void & Razor-Clean Asymmetric Photon Rim
    const abyssG = ctx.createRadialGradient(bhR * 0.08, -bhR * 0.06, bhR * 0.10, 0, 0, bhR * 1.015);
    abyssG.addColorStop(0.00, '#000000');
    abyssG.addColorStop(0.93, '#010004');
    abyssG.addColorStop(0.985, '#03010a');
    abyssG.addColorStop(1.00, 'rgba(3,1,10,0)');
    ctx.fillStyle = abyssG;
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.015, 0, Math.PI * 2);
    ctx.fill();

    // Tight delicate photon-sphere bloom + sleek razor-crisp Doppler photon ring (NO thick neon donut!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const phHalo = ctx.createRadialGradient(-bhR * 0.08, 0, bhR * 0.96, 0, 0, bhR * 1.15);
    phHalo.addColorStop(0.00, 'rgba(0,0,0,0)');
    phHalo.addColorStop(0.22, aCore(bloomOn ? 0.62 : 0.40));
    phHalo.addColorStop(0.56, aPri(bloomOn ? 0.24 : 0.14));
    phHalo.addColorStop(1.00, 'rgba(0,0,0,0)');
    ctx.fillStyle = phHalo;
    ctx.beginPath(); ctx.arc(0, 0, bhR * 1.15, 0, Math.PI * 2); ctx.fill();

    const phRingG = ctx.createLinearGradient(-bhR, 0, bhR, 0);
    phRingG.addColorStop(0.00, '#ffffff');
    phRingG.addColorStop(0.30, cCore);
    phRingG.addColorStop(0.68, aPri(0.84));
    phRingG.addColorStop(1.00, aSec(0.55));
    ctx.strokeStyle = phRingG;
    ctx.lineWidth = Math.max(1.3, bhR * 0.022);
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.002, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 9. FRONT HALF of the Pure-Concentric Orbiting Accretion Disk (y >= 0 — joins Back Half seamlessly at y=0!)
    ctx.drawImage(diskCan, 0, 128, 256, 128, -diskRx, 0, diskRx * 2, diskRy);

    // 9b. Ultra-soft feathered incandescent equatorial front glow (fades smoothly to 0 in BOTH X & Y!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(-bhR * 0.12, bhR * 0.16);
    ctx.scale(1, 0.105);
    const eqR = bhR * 3.35;
    const eqG = ctx.createRadialGradient(-bhR * 0.24, 0, bhR * 0.08, 0, 0, eqR);
    eqG.addColorStop(0.00, aCore(bloomOn ? 0.56 : 0.36));
    eqG.addColorStop(0.34, aPri(bloomOn ? 0.30 : 0.18));
    eqG.addColorStop(0.70, aSec(0.10));
    eqG.addColorStop(1.00, 'rgba(0,0,0,0)');
    ctx.fillStyle = eqG;
    ctx.beginPath(); ctx.arc(0, 0, eqR, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.restore();

    // Pass 10: Front-side vibrant stylized particles & rocks
    renderCapturedDebris(true);
}

// =========================================================================
// 5. PRE-CACHED BIOME GRADIENTS & HARD-RESET RECOVERY
// =========================================================================
function invalidateBiomeCache(hardReset = false) {
    cachedBiomeGrads.key = '';
    cachedBiomeGrads.sky = null;
    cachedBiomeGrads.extra = null;
    cosmicNebulaCache.lastTs = -9999;
    cosmicDiskCache.lastTs = -9999;
    if (hardReset) {
        glowSpriteCache.clear();
        tintedCloudCache.clear();
        fractalCloudBases = null;
        accretionDiskMaps = null;
        petalSprites = null;
        cosmicNebulaCache = { can: null, ctx: null, tintCan: null, tintCtx: null, lastTs: -9999, lastH1: -999 };
        cosmicDiskCache = { can: null, ctx: null, scratch: null, sCtx: null, lastTs: -9999, lastKey: '' };
    }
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
// 6. ALL 14 OPTIMIZED, BATCHED, FULL-BEAUTY DIMENSIONS (ZERO LAG!)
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

        if (hType === 'cosmic250') {
            const pal = cosmicPalette || getLiveCosmicPalette(now);
            renderCosmicSingularityScene(W, H, horizonY, now, pal);
            return;
        }

        // 1. CYBER VOID (Fully batched skyline — ~100 calls -> 9 batched calls!)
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

            const farCnt = 18, farW = W / farCnt;
            ctx.fillStyle = '#070f24';
            ctx.beginPath();
            for (let b = 0; b < farCnt; b++) {
                const bx = b * farW, distC = Math.abs((bx + farW * 0.5) - cx) / (W * 0.5);
                const bh = (22 + ((b * 53) % 44)) * (0.55 + distC * 0.72);
                ctx.rect(bx, horizonY - bh, farW + 1, bh);
            }
            ctx.fill();

            // Batched spinners
            for (let pass = 0; pass < 3; pass++) {
                ctx.fillStyle = pass === 0 ? 'rgba(0,245,212,0.85)' : (pass === 1 ? 'rgba(255,0,127,0.85)' : '#ffffff');
                ctx.beginPath();
                for (let f = 0; f < 6; f++) {
                    const dir = f % 2 === 0 ? 1 : -1;
                    if (pass === 0 && dir < 0) continue;
                    if (pass === 1 && dir > 0) continue;
                    const fx = ((now * (0.068 + f * 0.016) * dir + f * 240) % W + W) % W;
                    const fy = horizonY - 46 - f * 14 + Math.sin(now * 0.003 + f) * 3.5;
                    if (pass < 2) ctx.rect(fx, fy, 16, 1.8);
                    else ctx.rect(dir > 0 ? fx + 13.5 : fx, fy, 2.8, 1.8);
                }
                ctx.fill();
            }

            // Batched foreground megacity bodies, outlines, window strips, data pulses & beacons
            const bCount = 24, bw = W / bCount;
            const bHeights = new Float32Array(bCount);
            ctx.fillStyle = '#040711';
            ctx.beginPath();
            for (let b = 0; b < bCount; b++) {
                const bx = b * bw, distC = Math.abs((bx + bw * 0.5) - cx) / (W * 0.5);
                const bh = (16 + ((b * 41) % 42)) * (0.42 + distC * 0.78);
                bHeights[b] = bh;
                ctx.rect(bx, horizonY - bh, bw + 1, bh);
            }
            ctx.fill();

            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(56,189,248,0.36)';
            ctx.beginPath();
            for (let b = 0; b < bCount; b++) {
                if (b % 3 === 0) continue;
                const bx = b * bw, bh = bHeights[b];
                ctx.rect(bx, horizonY - bh, bw, bh);
                if (bh > 32) { ctx.moveTo(bx + bw * 0.5, horizonY - bh); ctx.lineTo(bx + bw * 0.5, horizonY - bh - 11); }
            }
            ctx.stroke();

            ctx.strokeStyle = 'rgba(244,114,182,0.34)';
            ctx.beginPath();
            for (let b = 0; b < bCount; b += 3) {
                const bx = b * bw, bh = bHeights[b];
                ctx.rect(bx, horizonY - bh, bw, bh);
                if (bh > 32) { ctx.moveTo(bx + bw * 0.5, horizonY - bh); ctx.lineTo(bx + bw * 0.5, horizonY - bh - 11); }
            }
            ctx.stroke();

            const holoA = 0.48 + 0.24 * Math.sin(now * 0.004);
            ctx.fillStyle = `rgba(56,189,248,${holoA})`;
            ctx.beginPath();
            for (let b = 1; b < bCount; b += 2) ctx.rect(b * bw + 3, horizonY - bHeights[b] + 4, Math.max(2, bw - 6), 2.2);
            ctx.fill();

            ctx.fillStyle = `rgba(244,114,182,${holoA})`;
            ctx.beginPath();
            for (let b = 0; b < bCount; b += 2) ctx.rect(b * bw + 3, horizonY - bHeights[b] + 4, Math.max(2, bw - 6), 2.2);
            ctx.fill();

            ctx.fillStyle = '#00f5d4';
            ctx.beginPath();
            for (let b = 1; b < bCount; b += 2) {
                const bh = bHeights[b], pulseY = horizonY - ((now * 0.034 + b * 19) % Math.max(8, bh - 6));
                ctx.rect(b * bw + bw * 0.5 - 1.2, pulseY, 2.4, 3.8);
            }
            ctx.fill();

            ctx.fillStyle = '#f472b6';
            ctx.beginPath();
            for (let b = 0; b < bCount; b += 2) {
                const bh = bHeights[b], pulseY = horizonY - ((now * 0.034 + b * 19) % Math.max(8, bh - 6));
                ctx.rect(b * bw + bw * 0.5 - 1.2, pulseY, 2.4, 3.8);
            }
            ctx.fill();

            ctx.fillStyle = '#ff1e42';
            ctx.beginPath();
            for (let b = 0; b < bCount; b++) {
                const bh = bHeights[b];
                if (bh > 32 && Math.sin(now * 0.0055 + b) > 0.2) {
                    const ax = b * bw + bw * 0.5, ay = horizonY - bh - 12;
                    ctx.moveTo(ax + 1.7, ay); ctx.arc(ax, ay, 1.7, 0, Math.PI * 2);
                }
            }
            ctx.fill();
        }
        // 2. MONSOON GLARE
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

            // Batched bridge traffic (2 fills instead of 12)
            for (let p = 0; p < 2; p++) {
                ctx.fillStyle = p === 0 ? '#fef08a' : '#ff1e42';
                ctx.beginPath();
                for (let tr = p; tr < 12; tr += 2) {
                    const tx = ((now * (p === 0 ? 0.088 : -0.078) + tr * 125) % W + W) % W;
                    ctx.rect(tx, deckY - 2, 7.5, 1.8);
                }
                ctx.fill();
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
        // 3. SOLAR OVERDRIVE (Batched prominences & Dyson nodes)
        else if (hType === 'solar') {
            const r = u * 0.106, cy = horizonY - r * 1.54;
            const dysonTilt = -0.20 + Math.sin(now * 0.0007) * 0.03;

            stampGlow(cx, horizonY, W * 0.64, H * 0.20, 'sol_hor', 'rgba(249,115,22,0.34)', 'rgba(190,18,60,0.09)');
            stampGlow(cx, cy, r * 3.6, r * 3.2, 'sol_cor', 'rgba(251,146,60,0.50)', 'rgba(234,88,12,0.14)');
            stampGlow(cx, cy, r * 1.8, r * 1.8, 'sol_in', 'rgba(254,240,138,0.60)', 'rgba(245,158,11,0.18)');

            ctx.save();
            ctx.translate(cx, cy);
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

            const beadPts = [];
            ctx.lineWidth = 2.2;
            for (let pass = 0; pass < 2; pass++) {
                ctx.strokeStyle = pass === 0 ? 'rgba(251,146,60,0.82)' : 'rgba(254,240,138,0.72)';
                ctx.beginPath();
                for (let i = pass; i < 5; i += 2) {
                    const baseA = (i / 5) * Math.PI * 2 + now * 0.00055;
                    const spanA = 0.42 + (i % 2) * 0.12;
                    const archH = r * (1.30 + Math.sin(now * 0.0034 + i * 2.1) * 0.11);
                    const a1 = baseA - spanA * 0.5, a2 = baseA + spanA * 0.5;
                    const p1x = Math.cos(a1) * r * 0.96, p1y = Math.sin(a1) * r * 0.96;
                    const cpx = Math.cos(baseA) * archH, cpy = Math.sin(baseA) * archH;
                    const p2x = Math.cos(a2) * r * 0.96, p2y = Math.sin(a2) * r * 0.96;
                    ctx.moveTo(p1x, p1y); ctx.quadraticCurveTo(cpx, cpy, p2x, p2y);
                    const pt = (now * 0.0012 + i * 0.2) % 1, inv = 1 - pt;
                    beadPts.push([inv * inv * p1x + 2 * inv * pt * cpx + pt * pt * p2x, inv * inv * p1y + 2 * inv * pt * cpy + pt * pt * p2y]);
                }
                ctx.stroke();
            }
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            beadPts.forEach(([kx, ky]) => { ctx.moveTo(kx + 2.4, ky); ctx.arc(kx, ky, 2.4, 0, Math.PI * 2); });
            ctx.fill();

            ctx.save();
            ctx.rotate(dysonTilt);
            const dRx = r * 1.72, dRy = r * 0.36;
            ctx.strokeStyle = 'rgba(251,191,36,0.55)'; ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.ellipse(0, 0, dRx, dRy, 0, Math.PI, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(254,240,138,0.72)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.ellipse(0, 0, dRx * 1.07, dRy * 1.07, 0, Math.PI, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = '#fde68a';
            ctx.beginPath();
            for (let n = 0; n < 8; n++) {
                const na = (n / 8) * Math.PI * 2 + now * 0.0011;
                if (Math.sin(na) >= 0) continue;
                ctx.rect(Math.cos(na) * dRx - 2.5, Math.sin(na) * dRy - 2, 5, 4);
            }
            ctx.fill();
            ctx.restore();
            ctx.restore();

            ctx.save();
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = extra.solarDisc || '#fff7ed';
            ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let sw = 0; sw < 3; sw++) {
                const sx = cx + Math.sin(now * 0.0014 + sw * 2.1) * r * 0.45, sy = cy + (sw - 1) * r * 0.34;
                ctx.ellipse(sx, sy, r * 0.48, r * 0.16, 0.25, 0, Math.PI);
            }
            ctx.stroke();
            ctx.restore();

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

            ctx.fillStyle = '#1d070c'; ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.2;
            ctx.beginPath();
            const fNodes = [];
            for (let n = 0; n < 8; n++) {
                const na = (n / 8) * Math.PI * 2 + now * 0.0011;
                if (Math.sin(na) < 0) continue;
                const nx = Math.cos(na) * dRxF, ny = Math.sin(na) * dRyF;
                ctx.rect(nx - 4.5, ny - 3, 9, 6); fNodes.push([nx, ny]);
            }
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            fNodes.forEach(([nx, ny]) => ctx.rect(nx - 1.5, ny - 1, 3, 2));
            ctx.fill();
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
        // 4. CRYO-SINGULARITY (Single-pass computed aurora curves + batched ring crystals)
        else if (hType === 'cryo') {
            stampGlow(cx, horizonY, W * 0.58, H * 0.17, 'cryo_hor', 'rgba(56,189,248,0.28)', 'rgba(14,165,233,0.07)');

            if (showP && extra.auroraGrads) {
                const auroraMeta = [
                    { baseY: horizonY * 0.25, cBot: 'rgba(0,245,212,0.34)',   spd: 0.0011,  freq: 0.0042, amp: 20 },
                    { baseY: horizonY * 0.36, cBot: 'rgba(56,189,248,0.30)',  spd: -0.0009, freq: 0.0056, amp: 17 },
                    { baseY: horizonY * 0.45, cBot: 'rgba(125,211,252,0.24)', spd: 0.0014,  freq: 0.0036, amp: 14 }
                ];
                const stepX = Math.max(24, Math.round(W / 28));
                for (let b = 0; b < auroraMeta.length; b++) {
                    const ab = auroraMeta[b], pts = [];
                    for (let x = 0; x <= W + stepX; x += stepX) {
                        const y = ab.baseY + Math.sin(x * ab.freq + now * ab.spd + b * 2.1) * ab.amp + Math.cos(x * ab.freq * 1.9 - now * ab.spd * 1.3) * (ab.amp * 0.35);
                        pts.push(x, y);
                    }
                    ctx.fillStyle = extra.auroraGrads[b];
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    for (let p = 0; p < pts.length; p += 2) ctx.lineTo(pts[p], pts[p + 1]);
                    ctx.lineTo(W + stepX, 0); ctx.closePath(); ctx.fill();

                    ctx.strokeStyle = ab.cBot; ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    for (let p = 0; p < pts.length; p += 2) { if (p === 0) ctx.moveTo(pts[p], pts[p + 1]); else ctx.lineTo(pts[p], pts[p + 1]); }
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

                    const sz = frontPass ? 5.2 : 3.6;
                    ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 0.9;
                    for (let pass = 0; pass < 2; pass++) {
                        ctx.fillStyle = pass === 0 ? '#ffffff' : '#7dd3fc';
                        ctx.beginPath();
                        for (let s = pass; s < rg.cnt; s += 2) {
                            const sa = (s / rg.cnt) * Math.PI * 2 + now * rg.spd;
                            if ((Math.sin(sa) >= 0) !== frontPass) continue;
                            const sx = Math.cos(sa) * rg.rx, sy = Math.sin(sa) * rg.ry;
                            ctx.moveTo(sx, sy - sz * 1.3); ctx.lineTo(sx + sz * 0.72, sy);
                            ctx.lineTo(sx, sy + sz * 1.3); ctx.lineTo(sx - sz * 0.72, sy); ctx.closePath();
                        }
                        ctx.fill(); ctx.stroke();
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

            const mistSpr = getTintedCloudSprite('cryo_mst', 2, '#bae6fd');
            ctx.save(); ctx.globalAlpha = 0.20;
            for (let m = 0; m < 4; m++) {
                const mx = ((now * (0.025 + m * 0.008) + m * W * 0.31) % (W + 320)) - 160;
                ctx.drawImage(mistSpr, mx - W * 0.18, horizonY - 46 - (m % 2) * 14, W * 0.36, 62);
            }
            ctx.restore();
        }
        // 5. BIO-LUMINESCENT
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
        // 6. CRIMSON ECLIPSE (Batched obsidian spires & embers — 50 calls -> 4 calls!)
        else if (hType === 'eclipse') {
            const r = u * 0.104, ecy = horizonY - r * 1.56;

            stampGlow(cx, horizonY, W * 0.56, H * 0.16, 'ecl_hor', 'rgba(225,29,72,0.30)', 'rgba(136,19,55,0.08)');
            stampGlow(cx, ecy, r * 3.4, r * 3.0, 'ecl_cor', 'rgba(244,63,94,0.48)', 'rgba(190,18,60,0.12)');

            ctx.save();
            ctx.translate(cx, ecy);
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

            stampGlow(dx, dy, r * 2.3 * flarePulse, 2.2, 'ecl_anam', 'rgba(255,255,255,0.92)', 'rgba(244,63,94,0.38)');
            stampGlow(dx, dy, 28 * flarePulse, 28 * flarePulse, 'ecl_dia', 'rgba(255,255,255,0.96)', 'rgba(251,113,133,0.40)');
            ctx.strokeStyle = '#fff1f2'; ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(dx - 20 * flarePulse, dy); ctx.lineTo(dx + 20 * flarePulse, dy);
            ctx.moveTo(dx, dy - 20 * flarePulse); ctx.lineTo(dx, dy + 20 * flarePulse);
            ctx.stroke();

            ctx.fillStyle = 'rgba(255,241,242,0.85)';
            ctx.beginPath();
            [-0.14, 0.14, -0.26].forEach(off => {
                const ba = dAng + off, bx = cx + Math.cos(ba) * r, by = ecy + Math.sin(ba) * r;
                ctx.moveTo(bx + 2.2, by); ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
            });
            ctx.fill();

            ctx.fillStyle = '#140308';
            ctx.beginPath(); ctx.moveTo(0, horizonY);
            ctx.lineTo(W * 0.14, horizonY - H * 0.075); ctx.lineTo(W * 0.28, horizonY - H * 0.032);
            ctx.lineTo(W * 0.42, horizonY - H * 0.052); ctx.lineTo(W * 0.58, horizonY - H * 0.048);
            ctx.lineTo(W * 0.74, horizonY - H * 0.034); ctx.lineTo(W * 0.88, horizonY - H * 0.080);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            ctx.fillStyle = '#0d0205'; ctx.strokeStyle = 'rgba(244,63,94,0.62)'; ctx.lineWidth = 1.25;
            ctx.beginPath();
            for (let s = -5; s <= 5; s++) {
                if (s === 0) continue;
                const sx = cx + s * (W * 0.080), sh = H * (Math.abs(s) % 2 === 1 ? 0.148 : 0.098);
                ctx.moveTo(sx - 11, horizonY); ctx.lineTo(sx - 5.5, horizonY - sh * 0.56); ctx.lineTo(sx, horizonY - sh); ctx.lineTo(sx + 5.5, horizonY - sh * 0.56); ctx.lineTo(sx + 11, horizonY); ctx.closePath();
            }
            ctx.fill(); ctx.stroke();

            ctx.fillStyle = 'rgba(251,113,133,0.22)';
            ctx.beginPath();
            for (let s = -5; s <= 5; s++) {
                if (s === 0) continue;
                const sx = cx + s * (W * 0.080), sh = H * (Math.abs(s) % 2 === 1 ? 0.148 : 0.098);
                ctx.moveTo(sx, horizonY - sh); ctx.lineTo(sx + 5.5, horizonY - sh * 0.56); ctx.lineTo(sx + 11, horizonY); ctx.lineTo(sx, horizonY); ctx.closePath();
            }
            ctx.fill();

            ctx.fillStyle = 'rgba(253,164,175,0.68)';
            ctx.beginPath();
            for (let s = -5; s <= 5; s++) {
                if (s === 0) continue;
                const sx = cx + s * (W * 0.080), sh = H * (Math.abs(s) % 2 === 1 ? 0.148 : 0.098);
                for (let e = 0; e < 2; e++) {
                    const ep = (now * (0.00055 + e * 0.00022) + Math.abs(s) * 0.17 + e * 0.5) % 1;
                    const ex = sx + Math.sin(now * 0.004 + s + e * 3) * 6, ey = (horizonY - sh) - ep * 38, er = 1.8 * (1 - ep * 0.4);
                    ctx.moveTo(ex + er, ey); ctx.arc(ex, ey, er, 0, Math.PI * 2);
                }
            }
            ctx.fill();
        }
        // 7. TACHYON STORM (Batched ring arcs & plasma bolts)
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
                ctx.beginPath();
                for (let seg = 0; seg < 4; seg++) {
                    const a0 = seg * Math.PI * 0.5 + 0.18;
                    ctx.moveTo(Math.cos(a0) * rad, Math.sin(a0) * rad);
                    ctx.arc(0, 0, rad, a0, a0 + Math.PI * 0.32);
                }
                ctx.stroke();
                ctx.restore();
            }
            stampGlow(0, 0, coreR * 1.4, coreR * 1.4, 'tach_in', 'rgba(254,240,138,0.95)', 'rgba(168,85,247,0.45)');
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, coreR * 0.48, 0, Math.PI * 2); ctx.fill();
            ctx.restore();

            [-1, 1].forEach(s => {
                const tx = cx + s * (W * 0.25), th = H * 0.175, sy = horizonY - th;
                ctx.fillStyle = '#120726'; ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.moveTo(tx - 14, horizonY); ctx.lineTo(tx - 6, sy); ctx.lineTo(tx + 6, sy); ctx.lineTo(tx + 14, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.beginPath();
                for (let r = 1; r <= 3; r++) ctx.rect(tx - 11, horizonY - th * (0.28 * r), 22, 3.8);
                ctx.stroke();
                stampGlow(tx, sy, 16, 16, 'tach_tip', 'rgba(253,224,71,0.75)', 'rgba(192,132,252,0.22)');
            });

            for (let bolt = 0; bolt < 2; bolt++) {
                ctx.strokeStyle = bolt === 0 ? '#fef08a' : 'rgba(216,180,254,0.78)';
                ctx.lineWidth = bolt === 0 ? 2.1 : 1.3;
                ctx.beginPath();
                for (let s = -1; s <= 1; s += 2) {
                    const tx = cx + s * (W * 0.25), sy = horizonY - H * 0.175, ex = cx + s * coreR * 1.1;
                    ctx.moveTo(tx, sy);
                    for (let seg = 1; seg <= 6; seg++) {
                        const t = seg / 7;
                        const arch = -Math.sin(t * Math.PI) * (18 + bolt * 10);
                        const jit = Math.sin(now * (0.038 + bolt * 0.015) + seg * 4.3 + s * 2) * (11 + bolt * 6);
                        ctx.lineTo(tx + (ex - tx) * t, sy + (coreY - sy) * t + arch + jit);
                    }
                    ctx.lineTo(ex, coreY);
                }
                ctx.stroke();
            }
        }
        // 8. DUNE MIRAGE 2077 (Batched cruiser squadron)
        else if (hType === 'dune') {
            stampGlow(cx, horizonY, W * 0.72, H * 0.24, 'dune_h', 'rgba(245,158,11,0.38)', 'rgba(180,83,9,0.08)');

            const sandSpr = getTintedCloudSprite('dune_sand_tex', 2, '#f59e0b');
            ctx.save(); ctx.globalAlpha = 0.24;
            for (let cl = 0; cl < 5; cl++) {
                const clx = ((now * (0.026 + cl * 0.006) + cl * W * 0.28) % (W + 400)) - 200;
                const cly = horizonY * (0.06 + (cl % 3) * 0.16) + Math.sin(now * 0.001 + cl) * 6;
                ctx.drawImage(sandSpr, clx - W * 0.22, cly, W * 0.44, horizonY * 0.34);
            }
            ctx.restore();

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

                ctx.strokeStyle = 'rgba(253,224,71,0.36)'; ctx.lineWidth = 1.25;
                ctx.beginPath(); ctx.moveTo(px + topHalfW * 0.86, capCutY); ctx.lineTo(px + pw * 0.86, horizonY); ctx.stroke();

                const pProg = (now * 0.00065 + idx * 0.33) % 1;
                const rX = (px + pw * 0.06) + (px + topHalfW * 0.12 - (px + pw * 0.06)) * pProg;
                const rY = horizonY + (capCutY - horizonY) * pProg;
                stampGlow(rX, rY, py.isMain ? 12 : 8, py.isMain ? 12 : 8, 'dune_p', 'rgba(254,240,138,0.85)', 'rgba(245,158,11,0.22)');

                const tiers = py.isMain ? 4 : 3;
                ctx.strokeStyle = 'rgba(253,224,71,0.24)'; ctx.lineWidth = 1.4;
                ctx.beginPath();
                for (let t = 1; t <= tiers; t++) {
                    const frac = t / (tiers + 1), ty = horizonY - ph * 0.76 * frac, halfSpan = pw * (1 - frac * 0.78);
                    ctx.moveTo(px - halfSpan * 0.72, ty); ctx.lineTo(px + halfSpan * 0.64, ty);
                }
                ctx.stroke();

                stampGlow(px, capCutY - 3 - hover * 0.45, py.isMain ? 26 : 16, py.isMain ? 14 : 9, 'dune_cap', 'rgba(254,240,138,0.92)', 'rgba(249,115,22,0.24)');

                if (py.isMain) {
                    ctx.fillStyle = '#fef08a';
                    ctx.beginPath();
                    for (let g = 0; g < 4; g++) {
                        const ga = now * 0.0020 + g * (Math.PI * 0.5);
                        const gx = px + Math.cos(ga) * (topHalfW * 1.65), gy = (capCutY - 12 - hover) + Math.sin(ga) * 6.5;
                        ctx.moveTo(gx, gy - 3.2); ctx.lineTo(gx + 2.4, gy); ctx.lineTo(gx, gy + 3.2); ctx.lineTo(gx - 2.4, gy); ctx.closePath();
                    }
                    ctx.fill();
                }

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

            // Batched cruiser trails & hulls (4 calls instead of 20)
            const cruisers = [];
            for (let d = 0; d < 5; d++) {
                const dir = d % 2 === 0 ? 1 : -1;
                cruisers.push({
                    dir,
                    dx: ((now * (0.068 + d * 0.014) * dir + d * 260) % (W + 180) + (W + 180)) % (W + 180) - 90,
                    dy: horizonY - H * (0.055 + d * 0.032) + Math.sin(now * 0.0032 + d * 1.9) * 6.5,
                    sz: 1.0 + (d % 3) * 0.32
                });
            }
            ctx.strokeStyle = 'rgba(251,146,60,0.34)'; ctx.lineWidth = 3.0;
            ctx.beginPath(); cruisers.forEach(c => { ctx.moveTo(c.dx, c.dy); ctx.lineTo(c.dx - 42 * c.sz * c.dir, c.dy); }); ctx.stroke();
            ctx.strokeStyle = 'rgba(254,240,138,0.82)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); cruisers.forEach(c => { ctx.moveTo(c.dx, c.dy); ctx.lineTo(c.dx - 18 * c.sz * c.dir, c.dy); }); ctx.stroke();
            ctx.fillStyle = '#1a0802'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2;
            ctx.beginPath();
            cruisers.forEach(c => {
                ctx.moveTo(c.dx + 9 * c.sz * c.dir, c.dy); ctx.lineTo(c.dx - 6 * c.sz * c.dir, c.dy - 3.4 * c.sz);
                ctx.lineTo(c.dx - 3 * c.sz * c.dir, c.dy); ctx.lineTo(c.dx - 6 * c.sz * c.dir, c.dy + 3.4 * c.sz); ctx.closePath();
            });
            ctx.fill(); ctx.stroke();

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
        // 9. NEO-TOKYO SAKURA (Batched towers, viaduct pillars & Shinkansen windows)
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

            const sakCld = getTintedCloudSprite('sak_cld', 0, '#4a1259');
            ctx.save(); ctx.globalAlpha = 0.55;
            for (let c = 0; c < 3; c++) {
                const clx = cx + Math.sin(now * (0.00035 + c * 0.00008) + c * 2.0) * (mr * 1.75);
                const cly = mcy + (c - 1) * (mr * 0.42);
                ctx.drawImage(sakCld, clx - mr * 1.4, cly - mr * 0.36, mr * 2.8, mr * 0.72);
            }
            ctx.restore();

            const tokyoTowers = [-0.44, -0.37, -0.31, -0.22, 0.22, 0.31, 0.38, 0.44];
            const tw = Math.max(12, W * 0.022);
            ctx.fillStyle = '#0e0518'; ctx.strokeStyle = 'rgba(244,114,182,0.34)'; ctx.lineWidth = 1;
            ctx.beginPath();
            tokyoTowers.forEach((ox, idx) => { const tx = cx + ox * W, th = H * (0.065 + ((idx * 37) % 5) * 0.018); ctx.rect(tx - tw * 0.5, horizonY - th, tw, th); });
            ctx.fill(); ctx.stroke();

            const signA = 0.55 + 0.38 * Math.sin(now * 0.0045);
            for (let pass = 0; pass < 2; pass++) {
                ctx.fillStyle = pass === 0 ? `rgba(244,114,182,${signA})` : `rgba(56,189,248,${signA})`;
                ctx.beginPath();
                tokyoTowers.forEach((ox, idx) => {
                    if (idx % 2 !== pass) return;
                    const tx = cx + ox * W, th = H * (0.065 + ((idx * 37) % 5) * 0.018);
                    ctx.rect(tx - 1.8, horizonY - th + 6, 3.6, th * 0.45);
                });
                ctx.fill();
            }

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
            ctx.beginPath();
            for (let p = 0; p < W; p += 46) ctx.rect(p, viaY + 6, 3.5, 5);
            ctx.fill();

            const t1X = ((now * 0.165) % (W + 320)) - 160;
            ctx.fillStyle = 'rgba(244,114,182,0.42)'; ctx.fillRect(t1X - 115, viaY - 0.5, 115, 2.8);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(t1X - 18, viaY - 0.5, 34, 2.8);
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            for (let w = 0; w < 6; w++) ctx.rect(t1X - 14 - w * 11, viaY + 0.3, 6, 1.4);
            ctx.fill();

            const t2X = W + 160 - ((now * 0.135 + 420) % (W + 320));
            ctx.fillStyle = 'rgba(56,189,248,0.42)'; ctx.fillRect(t2X, viaY + 1.5, 105, 2.4);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(t2X - 18, viaY + 1.5, 30, 2.4);

            for (let l = 0; l < 10; l++) {
                const p = (now * (0.00013 + (l % 3) * 0.00004) + l * 0.10) % 1;
                const lx = cx + Math.sin(now * 0.0011 + l * 1.9) * (W * 0.38), ly = horizonY - 14 - p * (H * 0.31);
                const flicker = 0.82 + 0.18 * Math.sin(now * 0.015 + l * 3);
                stampGlow(lx, ly, 12 * flicker, 12 * flicker, 'sak_lnt', 'rgba(253,224,71,0.82)', 'rgba(244,114,182,0.22)');
                ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.roundRect(lx - 2.3, ly - 3.4, 4.6, 6.8, 1.6); ctx.fill();
            }

            const px = cx - W * 0.275;
            ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(px, horizonY - 62); ctx.lineTo(px, horizonY - 76); ctx.stroke();
            for (let t = 0; t < 5; t++) {
                const twP = 32 - t * 4.2, ty = horizonY - 12 - t * 11;
                ctx.fillStyle = '#190826'; ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1.25;
                ctx.fillRect(px - twP * 0.48, ty, twP * 0.96, 8);
                ctx.beginPath(); ctx.moveTo(px - twP * 0.85, ty - 2); ctx.quadraticCurveTo(px - twP * 0.45, ty + 2.5, px, ty); ctx.quadraticCurveTo(px + twP * 0.45, ty + 2.5, px + twP * 0.85, ty - 2); ctx.stroke();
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
        // 10. MATRIX KERNEL (Batched server monoliths & LEDs)
        else if (hType === 'matrix') {
            const mr = u * 0.095, cy = horizonY - mr * 1.50;
            stampGlow(cx, horizonY, W * 0.48, H * 0.14, 'mat_h', 'rgba(34,197,94,0.22)', 'rgba(16,185,129,0.06)');
            stampGlow(cx, cy, mr * 2.6, mr * 2.6, 'mat_c', 'rgba(74,222,128,0.32)', 'rgba(34,197,94,0.08)');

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

            const racks = [-0.36, -0.25, 0.25, 0.36];
            ctx.fillStyle = '#021206'; ctx.strokeStyle = 'rgba(34,197,94,0.48)'; ctx.lineWidth = 1.2;
            ctx.beginPath();
            racks.forEach((ox, idx) => { const bx = cx + ox * W, bh = H * (idx % 2 === 0 ? 0.11 : 0.155); ctx.rect(bx - 12, horizonY - bh, 24, bh); });
            ctx.fill(); ctx.stroke();

            ctx.strokeStyle = 'rgba(74,222,128,0.18)'; ctx.lineWidth = 1.0;
            ctx.beginPath();
            racks.forEach((ox, idx) => { const bx = cx + ox * W, bh = H * (idx % 2 === 0 ? 0.11 : 0.155); ctx.moveTo(bx, horizonY - bh); ctx.lineTo(cx, cy); });
            ctx.stroke();

            const ledTick = Math.floor(now * 0.008);
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            racks.forEach((ox, idx) => {
                const bx = cx + ox * W, bh = H * (idx % 2 === 0 ? 0.11 : 0.155);
                for (let row = 0; row < 4; row++) { if (((ledTick + idx + row) % 3) !== 0) ctx.rect(bx - 7, horizonY - bh + 7 + row * 8, 14, 2.2); }
            });
            ctx.fill();

            ctx.fillStyle = '#bbf7d0';
            ctx.beginPath();
            racks.forEach((ox, idx) => {
                const bx = cx + ox * W, bh = H * (idx % 2 === 0 ? 0.11 : 0.155), pt = (now * 0.0008 + idx * 0.25) % 1;
                const px = bx + (cx - bx) * pt, py = (horizonY - bh) + (cy - (horizonY - bh)) * pt;
                ctx.moveTo(px + 2, py); ctx.arc(px, py, 2.0, 0, Math.PI * 2);
            });
            ctx.fill();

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
            ctx.fillStyle = '#bbf7d0';
            ctx.beginPath(); outPts.forEach(([x, y]) => { ctx.moveTo(x + 2.5, y); ctx.arc(x, y, 2.5, 0, Math.PI * 2); }); ctx.fill();
            stampGlow(0, 0, mr * 0.45, mr * 0.45, 'mat_core', 'rgba(187,247,208,0.85)', 'rgba(34,197,94,0.22)');
            ctx.restore();
        }
        // 11. SATURN ORBIT
        else if (hType === 'saturn') {
            const r = u * 0.102, cy = horizonY - r * 1.54;
            const tilt = -0.18 + Math.sin(now * 0.0009) * 0.035;
            const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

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
        // 12. MAGMA CALDERA (Batched volcanic bombs)
        else if (hType === 'magma') {
            const vh = H * 0.17, vw = W * 0.25;
            stampGlow(cx, horizonY - vh, vw * 1.18, vh * 1.28, 'mag_plume', 'rgba(239,68,68,0.38)', 'rgba(249,115,22,0.12)');
            stampGlow(cx, horizonY, W * 0.54, H * 0.14, 'mag_hor', 'rgba(234,88,12,0.26)', 'rgba(127,29,29,0.06)');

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

            for (let pass = 0; pass < 2; pass++) {
                ctx.fillStyle = pass === 0 ? '#fef08a' : '#ef4444';
                ctx.beginPath();
                for (let b = 0; b < 8; b++) {
                    const p = (now * 0.0009 + b * 0.125) % 1;
                    if ((p < 0.42) !== (pass === 0)) continue;
                    const dir = (b % 2 === 0 ? 1 : -1) * (0.32 + (b % 4) * 0.22);
                    const bx = cx + dir * p * (W * 0.17), by = (horizonY - vh) - (Math.sin(p * Math.PI) * H * 0.145) + p * p * H * 0.08, br = (1 - p * 0.4) * 3.1;
                    ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, Math.PI * 2);
                }
                ctx.fill();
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
        // 13. ASTRAL MONOLITH (Batched floating obelisks & runes)
        else if (hType === 'astral') {
            const cy = horizonY - H * 0.205, r = u * 0.082;

            const astSpr = getTintedCloudSprite('ast_mist_tex', 2, '#cbd5e1');
            ctx.save(); ctx.globalAlpha = 0.16;
            ctx.drawImage(astSpr, cx - W * 0.36 + Math.sin(now * 0.0003) * 20, cy - r * 2.2, W * 0.72, r * 4.4);
            ctx.restore();
            stampGlow(cx, cy, r * 2.9, r * 2.6, 'ast_mist', 'rgba(203,213,225,0.18)', 'rgba(148,163,184,0.05)');
            stampGlow(cx, horizonY, W * 0.46, H * 0.10, 'ast_hor', 'rgba(226,232,240,0.11)', 'rgba(148,163,184,0.03)');

            const obs = [];
            for (let m = -3; m <= 3; m++) {
                if (m === 0) continue;
                const mx = cx + m * (W * 0.115), mh = 35 - Math.abs(m) * 4, fy = horizonY - 16 - Math.sin(now * 0.0024 + m) * 6;
                obs.push({ m, mx, mh, fy, topY: fy - mh - 8 });
            }

            ctx.strokeStyle = 'rgba(226,232,240,0.18)'; ctx.lineWidth = 1.0;
            ctx.beginPath();
            obs.forEach(o => { if (Math.abs(o.m) <= 2) { ctx.moveTo(o.mx, o.topY); ctx.lineTo(cx, cy); } });
            ctx.stroke();

            ctx.fillStyle = '#090d16'; ctx.strokeStyle = 'rgba(226,232,240,0.75)'; ctx.lineWidth = 1.3;
            ctx.beginPath();
            obs.forEach(o => {
                ctx.moveTo(o.mx - 7.5, o.fy); ctx.lineTo(o.mx - 7.5, o.fy - o.mh); ctx.lineTo(o.mx, o.topY);
                ctx.lineTo(o.mx + 7.5, o.fy - o.mh); ctx.lineTo(o.mx + 7.5, o.fy); ctx.closePath();
            });
            ctx.fill(); ctx.stroke();

            ctx.fillStyle = 'rgba(203,213,225,0.35)';
            ctx.beginPath();
            obs.forEach(o => ctx.rect(o.mx - 1.3, o.fy - o.mh + 4, 2.6, o.mh - 10));
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            obs.forEach(o => {
                const runeY = o.fy - 6 - ((now * 0.025 + Math.abs(o.m) * 11) % Math.max(8, o.mh - 12));
                ctx.rect(o.mx - 1.6, runeY, 3.2, 4.5);
                if (Math.abs(o.m) <= 2) {
                    const pt = (now * 0.0007 + Math.abs(o.m) * 0.35) % 1;
                    const px = o.mx + (cx - o.mx) * pt, py = o.topY + (cy - o.topY) * pt;
                    ctx.moveTo(px + 1.8, py); ctx.arc(px, py, 1.8, 0, Math.PI * 2);
                }
            });
            ctx.fill();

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
// 7. BATCHED & PRE-BAKED SPRITE WEATHER PASS (80% FASTER SAKURA!)
// =========================================================================
function renderBiomeWeather(W, H, theme, now, dynamicWorldColor) {
    const gfx = RS.state.globalSettings.graphics, isMob = RS.state.ui.isMobileHardware;
    if (theme.weather === 'none' || theme.weather === 'cosmic' || gfx.particles <= 0.02) return;
    const pCnt = Math.floor((isMob ? 20 : 36) * gfx.particles);

    if (theme.weather === 'petals') {
        const sprs = getPetalSprites();
        for (let r = 0; r < pCnt; r++) {
            const spdX = 0.045 + (r % 4) * 0.015, spdY = 0.055 + (r % 3) * 0.018;
            const baseX = ((r * 131 + now * spdX) % (W + 40)) - 20;
            const baseY = ((r * 83 + now * spdY) % (H + 40)) - 20;
            const swayX = baseX + Math.sin(now * 0.0028 + r * 1.7) * 22;
            const swayY = baseY + Math.cos(now * 0.0022 + r * 2.3) * 8;
            const rot = now * (0.0025 + (r % 3) * 0.001) + r;
            const flip = 0.35 + 0.65 * Math.abs(Math.cos(now * 0.0034 + r));
            const spr = (r % 4 === 0) ? sprs.blossom : ((r % 2 === 0) ? sprs.p1 : sprs.p2);

            ctx.save();
            ctx.translate(swayX, swayY);
            ctx.rotate(rot);
            ctx.scale(1, flip);
            ctx.drawImage(spr, -10, -10, 20, 20);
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
