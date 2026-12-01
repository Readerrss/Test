(() => {
'use strict';

const RS = window.RS;
const { ctx, DEFAULT_VEHICLE_CUST } = RS;
const { colorWithAlpha, hexToHsl, getSkinChromaPalette } = RS.util;

let cachedBiomeGrads = { key: '', sky: null, extra: null };

// Pre-rendered 64x64 radial glow sprites (fast volumetric lighting with zero per-frame texture churn)
const glowSpriteCache = new Map();
function getGlowSprite(key, c0, c1, c2 = 'rgba(0,0,0,0)') {
    let spr = glowSpriteCache.get(key);
    if (spr) return spr;
    if (glowSpriteCache.size >= 64) {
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
    if (!(rx > 0) || !(ry > 0)) return;
    const spr = getGlowSprite(key, c0, c1);
    ctx.drawImage(spr, x - rx, y - ry, rx * 2, ry * 2);
}

// =========================================================================
// LIVE CAR-SYNCED COSMIC COLOR PALETTE (WORKS FOR ALL-IN-ONE & STANDARD SKINS)
// =========================================================================
function getLiveCosmicPalette(now) {
    const cust = (RS.state.activeAccount && RS.state.activeAccount.custom) ? RS.state.activeAccount.custom : DEFAULT_VEHICLE_CUST;
    const skin = cust.nitroSkin || 'standard';
    const chroma = getSkinChromaPalette(skin, cust, now);

    let h1, h2, h3, s1 = 100, s2 = 96, s3 = 94, l1 = 62, l2 = 64, l3 = 56;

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
        // Standard Overdrive: smoothly cycle & oscillate through the car's custom color channels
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
            if (Math.abs(d) < 12) d = 38 * Math.sin(now * 0.0024);
            return (a + d * t + 360) % 360;
        };
        h1 = lerpHue(hues[idx], hues[(idx + 1) % hues.length], smooth);
        h2 = lerpHue(hues[(idx + 1) % hues.length], hues[(idx + 2) % hues.length], smooth);
        h3 = lerpHue(hues[(idx + 2) % hues.length], hues[(idx + 3) % hues.length], smooth);
        s1 = Math.max(82, c1.s);
        s2 = Math.max(82, c2.s);
        s3 = Math.max(80, c3.s);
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
// DETERMINISTIC PROPORTIONAL DEEP-SPACE STARFIELD (NO INWARD LINES OR PULSARS)
// =========================================================================
const COSMIC_DEEP_STARS = (() => {
    const arr = [];
    const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < 64; i++) {
        const u1 = hash(i * 3.1 + 1.7), u2 = hash(i * 7.3 + 5.9), u3 = hash(i * 13.7 + 9.1);
        arr.push({
            x: 0.02 + u1 * 0.96,
            y: 0.03 + u2 * 0.90,
            r: 0.55 + Math.pow(u3, 2.2) * 1.35,
            isGlint: i % 9 === 0,
            tone: i % 4,
            alpha: 0.48 + u3 * 0.44
        });
    }
    return arr;
})();

// =========================================================================
// INTERSTELLAR GARGANTUA RELATIVISTIC BLACK HOLE RENDERER
// =========================================================================
function renderGargantuaSingularity(W, H, horizonY, now, pal) {
    const gfx = RS.state.globalSettings.graphics;
    const isMob = RS.state.ui.isMobileHardware;
    const cx = W * 0.5;

    // Massive, proportional Gargantua scale commanding the horizon
    const bhR = Math.min(W * 0.128, horizonY * 0.365);
    const cy = horizonY - bhR * 1.44;
    const tilt = -0.115 + Math.sin(now * 0.00045) * 0.015;

    const { h1, h2, h3, core: cCore, primary: cPri, secondary: cSec, tertiary: cTert } = pal;
    const aPri = a => `hsla(${Math.round(h1)},100%,62%,${a})`;
    const aSec = a => `hsla(${Math.round(h2)},96%,64%,${a})`;
    const aTert = a => `hsla(${Math.round(h3)},94%,54%,${a})`;
    const aCore = a => `hsla(${Math.round(h1)},100%,90%,${a})`;

    // 1. Calm, Proportional Deep-Space Starfield & Celestial Glints (Synced to Car/Road Colors)
    const pScale = Math.max(0.25, Math.min(1.35, gfx.particles || 0.65));
    const starLimit = Math.round((isMob ? 38 : 64) * Math.min(1, pScale));
    const avoidR = bhR * 1.55;

    ctx.save();
    for (let i = 0; i < starLimit; i++) {
        const st = COSMIC_DEEP_STARS[i];
        const sx = st.x * W, sy = st.y * horizonY;
        const dx = sx - cx, dy = sy - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < avoidR) continue;

        const col = st.tone === 0 ? '#ffffff' : (st.tone === 1 ? cCore : (st.tone === 2 ? cPri : cSec));
        ctx.globalAlpha = st.alpha;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        ctx.fill();

        if (st.isGlint && gfx.bloom) {
            const gLen = st.r * 3.4;
            ctx.strokeStyle = col;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(sx - gLen, sy); ctx.lineTo(sx + gLen, sy);
            ctx.moveTo(sx, sy - gLen); ctx.lineTo(sx, sy + gLen);
            ctx.stroke();
        }
    }
    ctx.restore();

    // 2. Massive Ambient Relativistic Corona & Horizon Glow
    ctx.save();
    const ambGrad = ctx.createRadialGradient(cx, cy, bhR * 0.6, cx, cy, bhR * 4.2);
    ambGrad.addColorStop(0, aPri(0.32));
    ambGrad.addColorStop(0.35, aSec(0.16));
    ambGrad.addColorStop(0.70, aTert(0.06));
    ambGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = ambGrad;
    ctx.fillRect(0, 0, W, horizonY);

    const horGlow = ctx.createRadialGradient(cx, horizonY, bhR * 0.2, cx, horizonY, W * 0.48);
    horGlow.addColorStop(0, aPri(0.30));
    horGlow.addColorStop(0.45, aSec(0.12));
    horGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = horGlow;
    ctx.fillRect(0, horizonY - bhR * 1.4, W, bhR * 1.4);
    ctx.restore();

    // Enter Gargantua tilted relativistic coordinate frame
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // 3. Subtle Einstein Gravitational-Lensing Starlight Arcs (Tangential around outer field)
    if (gfx.pillars) {
        ctx.save();
        ctx.lineCap = 'round';
        const lensArcs = [
            { rx: bhR * 1.98, ry: bhR * 1.66, a0: -2.25, a1: -1.72, w: 1.1, al: 0.32, c: cCore },
            { rx: bhR * 2.12, ry: bhR * 1.76, a0: -1.42, a1: -0.95, w: 0.9, al: 0.25, c: cPri },
            { rx: bhR * 1.88, ry: bhR * 1.54, a0: 1.05,  a1: 1.52,  w: 1.0, al: 0.24, c: cSec },
            { rx: bhR * 2.02, ry: bhR * 1.62, a0: 1.78,  a1: 2.22,  w: 0.85, al: 0.20, c: cCore }
        ];
        for (let i = 0; i < lensArcs.length; i++) {
            const la = lensArcs[i];
            ctx.globalAlpha = la.al;
            ctx.strokeStyle = la.c;
            ctx.lineWidth = la.w;
            ctx.beginPath();
            ctx.ellipse(0, 0, la.rx, la.ry, 0, la.a0, la.a1);
            ctx.stroke();
        }
        ctx.restore();
    }

    // 4. Gravitationally-Lensed Upper Dome & Lower Counter-Arch
    // Wide horizontal radii (rx > 1.85 * bhR) flare smoothly outward into the equatorial disk so there is ZERO waist pinch!
    // 4a. Upper Lensed Dome (y <= 0)
    ctx.save();
    const upRx = bhR * 1.94, upRy = bhR * 1.54;
    ctx.scale(upRx / bhR, upRy / bhR);
    const upGrad = ctx.createRadialGradient(0, 0, bhR * 0.50, 0, 0, bhR * 1.02);
    upGrad.addColorStop(0.0, 'transparent');
    upGrad.addColorStop(0.50, aCore(0.95));
    upGrad.addColorStop(0.64, aPri(0.88));
    upGrad.addColorStop(0.82, aSec(0.46));
    upGrad.addColorStop(0.94, aTert(0.16));
    upGrad.addColorStop(1.0, 'transparent');
    ctx.fillStyle = upGrad;
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.02, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 4b. Lower Lensed Counter-Arch (y >= 0)
    ctx.save();
    const loRx = bhR * 1.82, loRy = bhR * 1.38;
    ctx.scale(loRx / bhR, loRy / bhR);
    const loGrad = ctx.createRadialGradient(0, 0, bhR * 0.54, 0, 0, bhR * 1.02);
    loGrad.addColorStop(0.0, 'transparent');
    loGrad.addColorStop(0.54, aCore(0.86));
    loGrad.addColorStop(0.68, aPri(0.76));
    loGrad.addColorStop(0.84, aSec(0.38));
    loGrad.addColorStop(0.95, aTert(0.12));
    loGrad.addColorStop(1.0, 'transparent');
    ctx.fillStyle = loGrad;
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.02, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 4c. Smooth Lensed Plasma Striations across Upper & Lower Domes
    const domeBands = [
        { rx: bhR * 1.24, ry: bhR * 1.13, w: bhR * 0.08, c: aCore(0.70), top: true },
        { rx: bhR * 1.44, ry: bhR * 1.26, w: bhR * 0.10, c: aPri(0.55),  top: true },
        { rx: bhR * 1.66, ry: bhR * 1.38, w: bhR * 0.09, c: aSec(0.35),  top: true },
        { rx: bhR * 1.22, ry: bhR * 1.09, w: bhR * 0.07, c: aCore(0.60), top: false },
        { rx: bhR * 1.42, ry: bhR * 1.21, w: bhR * 0.09, c: aPri(0.45),  top: false }
    ];
    for (let i = 0; i < domeBands.length; i++) {
        const db = domeBands[i];
        ctx.strokeStyle = db.c;
        ctx.lineWidth = db.w;
        ctx.beginPath();
        if (db.top) ctx.ellipse(0, 0, db.rx, db.ry, 0, Math.PI * 1.04, Math.PI * 1.96);
        else ctx.ellipse(0, 0, db.rx, db.ry, 0, Math.PI * 0.05, Math.PI * 0.95);
        ctx.stroke();
    }

    // 5. Massive Sweeping Equatorial Accretion Disk (Back Half & Wide Lateral Wings)
    const diskRx = bhR * 3.88;
    const diskSquash = 0.145;

    // 5a. Volumetric Base Accretion Sheet (Full Width Wings)
    ctx.save();
    ctx.scale(1, diskSquash);
    const wingGrad = ctx.createRadialGradient(-bhR * 0.22, 0, bhR * 0.95, 0, 0, diskRx * 1.04);
    wingGrad.addColorStop(0.0, '#ffffff');
    wingGrad.addColorStop(0.12, aCore(0.96));
    wingGrad.addColorStop(0.32, aPri(0.88));
    wingGrad.addColorStop(0.62, aSec(0.58));
    wingGrad.addColorStop(0.84, aTert(0.24));
    wingGrad.addColorStop(1.0, 'transparent');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.arc(0, 0, diskRx * 1.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5b. Overlapping Relativistic Plasma Bands (Back Half + Outer Wing Tips)
    const bandSteps = isMob ? 12 : 16;
    for (let i = bandSteps - 1; i >= 0; i--) {
        const t = i / (bandSteps - 1); // 0 = inner ISCO, 1 = outer wing edge
        const rMul = 1.06 + t * 2.76;
        const rx = bhR * rMul;
        const ry = rx * (0.125 + t * 0.032);
        const alpha = Math.pow(1 - t * 0.82, 1.35) * 0.62;
        const col = t < 0.20 ? aCore(alpha * 1.25) : (t < 0.55 ? aPri(alpha) : (t < 0.82 ? aSec(alpha * 0.85) : aTert(alpha * 0.65)));

        ctx.strokeStyle = col;
        ctx.lineWidth = bhR * (0.13 + (1 - t) * 0.08);
        ctx.beginPath();
        ctx.ellipse(0, -bhR * 0.03 * (1 - t), rx, ry, 0, Math.PI - 0.18, Math.PI * 2 + 0.18);
        ctx.stroke();
    }

    // 6. Pitch-Black Event Horizon Void & Razor-Sharp Photon Sphere
    // 6a. Outer Photon Sphere Glow
    ctx.save();
    const phGlow = ctx.createRadialGradient(-bhR * 0.08, 0, bhR * 0.88, 0, 0, bhR * 1.16);
    phGlow.addColorStop(0.0, '#000000');
    phGlow.addColorStop(0.76, '#020106');
    phGlow.addColorStop(0.86, '#ffffff');
    phGlow.addColorStop(0.92, aCore(0.92));
    phGlow.addColorStop(0.97, aPri(0.55));
    phGlow.addColorStop(1.0, 'transparent');
    ctx.fillStyle = phGlow;
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.16, 0, Math.PI * 2);
    ctx.fill();

    // 6b. Pure Black Event Horizon Shadow Core
    ctx.fillStyle = '#010103';
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 0.992, 0, Math.PI * 2);
    ctx.fill();

    // 6c. Incandescent Doppler-Beamed Photon Ring (r = 1.002 * bhR)
    const phRingGrad = ctx.createLinearGradient(-bhR, 0, bhR, 0);
    phRingGrad.addColorStop(0.0, '#ffffff');
    phRingGrad.addColorStop(0.35, cCore);
    phRingGrad.addColorStop(0.75, cPri);
    phRingGrad.addColorStop(1.0, cSec);
    ctx.strokeStyle = phRingGrad;
    ctx.lineWidth = Math.max(1.8, bhR * 0.026);
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.002, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 7. Foreground Accretion Disk Bridge (Passing Continuously IN FRONT of the Event Horizon!)
    // 7a. Subtle Dark Relativistic Inner Gap right above the front bridge for 3D depth
    ctx.strokeStyle = 'rgba(1, 1, 4, 0.86)';
    ctx.lineWidth = bhR * 0.075;
    ctx.beginPath();
    ctx.ellipse(0, bhR * 0.055, bhR * 1.05, bhR * 0.145, 0, 0.04, Math.PI - 0.04);
    ctx.stroke();

    // 7b. Seamless Volumetric Front Accretion Bridge & Wings
    for (let i = bandSteps - 1; i >= 0; i--) {
        const t = i / (bandSteps - 1);
        const rMul = 1.08 + t * 2.74;
        const rx = bhR * rMul;
        const ry = rx * (0.128 + t * 0.032);
        const yOff = bhR * 0.075 * Math.pow(1 - t, 1.5);
        const alpha = Math.pow(1 - t * 0.78, 1.25) * 0.72;
        const col = t < 0.22 ? aCore(Math.min(1, alpha * 1.32)) : (t < 0.56 ? aPri(alpha) : (t < 0.84 ? aSec(alpha * 0.88) : aTert(alpha * 0.68)));

        ctx.strokeStyle = col;
        ctx.lineWidth = bhR * (0.12 + (1 - t) * 0.075);
        ctx.beginPath();
        ctx.ellipse(0, yOff, rx, ry, 0, -0.05, Math.PI + 0.05);
        ctx.stroke();
    }

    // 7c. White-Hot Inner ISCO Bridge Core & Doppler Left-Wing Hotspot
    const bridgeCoreGrad = ctx.createLinearGradient(-bhR * 2.4, 0, bhR * 2.4, 0);
    bridgeCoreGrad.addColorStop(0.0, aPri(0.45));
    bridgeCoreGrad.addColorStop(0.22, '#ffffff');
    bridgeCoreGrad.addColorStop(0.48, cCore);
    bridgeCoreGrad.addColorStop(0.76, cPri);
    bridgeCoreGrad.addColorStop(1.0, aSec(0.38));

    ctx.strokeStyle = bridgeCoreGrad;
    ctx.lineWidth = bhR * 0.095;
    ctx.beginPath();
    ctx.ellipse(0, bhR * 0.068, bhR * 1.18, bhR * 0.155, 0, -0.04, Math.PI + 0.04);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = bhR * 0.038;
    ctx.beginPath();
    ctx.ellipse(0, bhR * 0.072, bhR * 1.12, bhR * 0.145, 0, 0.02, Math.PI - 0.02);
    ctx.stroke();

    // 7d. Smooth Keplerian Orbiting Plasma Filaments Gliding Along the Disk
    if (gfx.transitions) {
        ctx.save();
        ctx.lineCap = 'round';
        const streamCnt = isMob ? 6 : 10;
        for (let s = 0; s < streamCnt; s++) {
            const t = (s + 0.5) / streamCnt;
            const rMul = 1.18 + t * 2.35;
            const rx = bhR * rMul;
            const ry = rx * (0.13 + t * 0.03);
            const yOff = bhR * 0.07 * Math.pow(1 - t, 1.5);
            const keplerSpd = (0.0018 / Math.pow(rMul, 1.35)) * (s % 2 === 0 ? 1 : 0.85);
            const a0 = (now * keplerSpd + s * 1.95) % (Math.PI * 2);
            const span = 0.42 + (1 - t) * 0.35;

            // Only render filament on the front bridge or outer wings (never cutting across the upper black void)
            const midA = a0 + span * 0.5;
            if (Math.sin(midA) < 0.02 && Math.abs(Math.cos(midA)) < 0.62) continue;

            ctx.strokeStyle = s % 3 === 0 ? '#ffffff' : (s % 2 === 0 ? cCore : cPri);
            ctx.globalAlpha = (1 - t * 0.55) * 0.48;
            ctx.lineWidth = Math.max(1.2, bhR * (0.028 - t * 0.014));
            ctx.beginPath();
            ctx.ellipse(0, yOff, rx, ry, 0, a0, a0 + span);
            ctx.stroke();
        }
        ctx.restore();
    }

    ctx.restore();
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

    const cx = W * 0.5, u = Math.min(W, H), hType = theme.horizonType;
    const extra = {};
    if (hType === 'cyber') {
        const sunR = u * 0.132, cy = horizonY - sunR * 0.35;
        const g = ctx.createLinearGradient(cx, cy - sunR, cx, horizonY);
        g.addColorStop(0, '#e0f2fe'); g.addColorStop(0.25, '#00f5d4'); g.addColorStop(0.60, '#38bdf8'); g.addColorStop(1, '#ff007f');
        extra.sunBody = g;
    } else if (hType === 'solar') {
        const r = u * 0.104, cy = horizonY - r * 1.50;
        const g = ctx.createRadialGradient(cx - r * 0.15, cy - r * 0.15, r * 0.05, cx, cy, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#fef08a'); g.addColorStop(0.78, '#fb923c'); g.addColorStop(1, '#ea580c');
        extra.solarDisc = g;
    } else if (hType === 'saturn') {
        const r = u * 0.102, cy = horizonY - r * 1.54;
        const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.32, r * 0.06, cx, cy, r * 1.08);
        g.addColorStop(0, '#e0e7ff'); g.addColorStop(0.26, '#818cf8'); g.addColorStop(0.64, '#312e81'); g.addColorStop(1, '#09071a');
        extra.saturnGlobe = g;
        const sh = ctx.createRadialGradient(cx - r * 0.42, cy - r * 0.38, r * 0.35, cx + r * 0.25, cy + r * 0.25, r * 1.25);
        sh.addColorStop(0, 'rgba(2,3,10,0)');
        sh.addColorStop(0.55, 'rgba(2,3,10,0.18)');
        sh.addColorStop(1, 'rgba(2,3,10,0.88)');
        extra.saturnShadow = sh;
    } else if (hType === 'sakura') {
        const mr = u * 0.090, mcy = horizonY - H * 0.25;
        const g = ctx.createRadialGradient(cx - mr * 0.22, mcy - mr * 0.22, mr * 0.08, cx, mcy, mr);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.65, '#fce7f3'); g.addColorStop(1, '#f9a8d4');
        extra.moonDisc = g;
    } else if (hType === 'dune') {
        const r1 = u * 0.072, cx1 = cx + W * 0.11, cy1 = horizonY - H * 0.195;
        const g1 = ctx.createRadialGradient(cx1, cy1, r1 * 0.08, cx1, cy1, r1);
        g1.addColorStop(0, '#fffbeb'); g1.addColorStop(0.52, '#fb923c'); g1.addColorStop(1, '#c2410c');
        extra.duneSun1 = g1;
    }
    cachedBiomeGrads.extra = extra;
    return cachedBiomeGrads;
}

// =========================================================================
// ALL 14 REVAMPED & ANIMATED DIMENSIONS
// =========================================================================
function renderUniqueDimensionHorizon(W, H, horizonY, theme, now, dynamicWorldColor, cosmicHue, cosmicPalette = null) {
    const cx = W * 0.5, u = Math.min(W, H);
    const gs = RS.state.gameState, gfx = RS.state.globalSettings.graphics;
    const showP = gfx.pillars;
    const isEp250Active = Boolean(gs.running && gs.epoch === 250);
    const hType = isEp250Active ? 'cosmic250' : (theme.horizonType || 'cyber');
    const extra = cachedBiomeGrads.extra || {};

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, horizonY);
    ctx.clip();

    // ---------------------------------------------------------------------
    // 14. COSMIC SINGULARITY / EPOCH 250 — MASSIVE COLOR-SYNCED GARGANTUA
    // ---------------------------------------------------------------------
    if (hType === 'cosmic250') {
        const pal = cosmicPalette || getLiveCosmicPalette(now);
        renderGargantuaSingularity(W, H, horizonY, now, pal);
        ctx.restore();
        return;
    }

    // ---------------------------------------------------------------------
    // 1. CYBER VOID (Synthwave Megacity + Dual Nebula + Searchlights + Spinner Traffic)
    // ---------------------------------------------------------------------
    if (hType === 'cyber') {
        const sunR = u * 0.132, cy = horizonY - sunR * 0.35;
        stampGlow(cx - W * 0.25, horizonY * 0.58, u * 0.36, u * 0.26, 'cyb_l', 'rgba(0,245,212,0.16)', 'rgba(56,189,248,0.05)');
        stampGlow(cx + W * 0.25, horizonY * 0.56, u * 0.36, u * 0.26, 'cyb_r', 'rgba(255,0,127,0.16)', 'rgba(168,85,247,0.05)');
        stampGlow(cx, cy, sunR * 2.5, sunR * 2.2, 'cyb_sun', 'rgba(56,189,248,0.34)', 'rgba(236,72,153,0.12)');

        if (showP) {
            [-1, 1].forEach((s, i) => {
                const bx = cx + s * W * 0.24, ang = Math.sin(now * 0.0012 + i * 1.7) * 0.34;
                const tx = bx + Math.sin(ang) * horizonY * 1.1;
                const bg = ctx.createLinearGradient(bx, horizonY, tx, 0);
                bg.addColorStop(0, i === 0 ? 'rgba(0,245,212,0.18)' : 'rgba(244,114,182,0.18)');
                bg.addColorStop(1, 'transparent');
                ctx.fillStyle = bg;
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
        for (let b = 0; b < farCnt; b++) {
            const bx = b * farW, distC = Math.abs((bx + farW * 0.5) - cx) / (W * 0.5);
            const bh = (22 + ((b * 53) % 44)) * (0.55 + distC * 0.72);
            ctx.fillRect(bx, horizonY - bh, farW + 1, bh);
        }

        for (let f = 0; f < 6; f++) {
            const dir = f % 2 === 0 ? 1 : -1;
            const fx = ((now * (0.068 + f * 0.016) * dir + f * 240) % W + W) % W;
            const fy = horizonY - 46 - f * 14 + Math.sin(now * 0.003 + f) * 3.5;
            ctx.fillStyle = dir > 0 ? 'rgba(0,245,212,0.85)' : 'rgba(255,0,127,0.85)';
            ctx.fillRect(fx, fy, 16, 1.8);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(dir > 0 ? fx + 13.5 : fx, fy, 2.8, 1.8);
        }

        const bCount = 24, bw = W / bCount;
        for (let b = 0; b < bCount; b++) {
            const bx = b * bw, distC = Math.abs((bx + bw * 0.5) - cx) / (W * 0.5);
            const bh = (16 + ((b * 41) % 42)) * (0.42 + distC * 0.78);
            ctx.fillStyle = '#040711'; ctx.fillRect(bx, horizonY - bh, bw + 1, bh);
            ctx.strokeStyle = (b % 3 === 0 ? 'rgba(244,114,182,0.42)' : 'rgba(56,189,248,0.44)');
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

    // ---------------------------------------------------------------------
    // 2. MONSOON GLARE (Rolling Storm Clouds + Forked Lightning + Searchlight Mega-Bridge)
    // ---------------------------------------------------------------------
    else if (hType === 'monsoon') {
        const flashPhase = Math.floor(now * 0.0085) % 13;
        const isLightning = flashPhase === 0;
        const lx = cx + Math.sin(Math.floor(now * 0.0012) * 3.7) * W * 0.24;

        for (let c = 0; c < 7; c++) {
            const clx = ((c * W * 0.19 + now * (0.014 + (c % 2) * 0.006)) % (W + 240)) - 120;
            const cly = horizonY * (0.18 + (c % 3) * 0.11);
            stampGlow(clx, cly, u * 0.28, u * 0.11, isLightning ? 'mon_cl_lit' : 'mon_cl',
                isLightning ? 'rgba(52,211,153,0.24)' : 'rgba(15,41,48,0.44)', 'rgba(6,24,30,0.12)');
        }
        stampGlow(cx, horizonY, W * 0.48, H * 0.15, 'mon_haze', 'rgba(16,185,129,0.24)', 'rgba(14,116,144,0.07)');

        if (isLightning) {
            stampGlow(lx, horizonY * 0.28, u * 0.30, u * 0.24, 'mon_bolt_gl', 'rgba(167,243,208,0.38)', 'rgba(16,185,129,0.12)');
            ctx.strokeStyle = '#ecfdf5'; ctx.lineWidth = 2.3;
            ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx - 16, horizonY * 0.34); ctx.lineTo(lx + 12, horizonY * 0.52); ctx.lineTo(lx - 18, horizonY); ctx.stroke();
            ctx.strokeStyle = 'rgba(52,211,153,0.70)'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(lx - 16, horizonY * 0.34); ctx.lineTo(lx - 54, horizonY * 0.68); ctx.moveTo(lx + 12, horizonY * 0.52); ctx.lineTo(lx + 44, horizonY * 0.84); ctx.stroke();
        }

        const spanW = W * 0.26, towerH = H * 0.20, deckY = horizonY - H * 0.048;
        const waveX = cx - spanW + ((now * 0.18) % (spanW * 2));
        for (let x = cx - spanW; x <= cx + spanW; x += 16) {
            const norm = (x - cx) / spanW;
            const cableY = (horizonY - towerH) + (1 - norm * norm) * (deckY - (horizonY - towerH) - 6);
            const nearWave = Math.max(0, 1 - Math.abs(x - waveX) / 48);
            ctx.strokeStyle = nearWave > 0.1 ? `rgba(110,231,183,${0.4 + nearWave * 0.45})` : 'rgba(16,185,129,0.34)';
            ctx.lineWidth = 1.1 + nearWave * 0.7;
            ctx.beginPath(); ctx.moveTo(x, cableY); ctx.lineTo(x, deckY); ctx.stroke();
        }
        ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(cx - spanW, horizonY - towerH); ctx.quadraticCurveTo(cx, deckY - 6, cx + spanW, horizonY - towerH); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, deckY); ctx.lineTo(cx - spanW, horizonY - towerH); ctx.moveTo(cx + spanW, horizonY - towerH); ctx.lineTo(W, deckY); ctx.stroke();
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
                const bg = ctx.createLinearGradient(tx, horizonY - towerH, bx, 0);
                bg.addColorStop(0, 'rgba(52,211,153,0.16)'); bg.addColorStop(1, 'transparent');
                ctx.fillStyle = bg;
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

    // ---------------------------------------------------------------------
    // 3. SOLAR OVERDRIVE (Elevated Star + Rotating Corona Rays + Erupting Prominences + Energy Packets)
    // ---------------------------------------------------------------------
    else if (hType === 'solar') {
        const r = u * 0.104, cy = horizonY - r * 1.50;

        stampGlow(cx, horizonY, W * 0.55, H * 0.16, 'sol_hor', 'rgba(249,115,22,0.28)', 'rgba(190,18,60,0.08)');
        stampGlow(cx, cy, r * 3.2, r * 3.2, 'sol_cor', 'rgba(251,146,60,0.48)', 'rgba(234,88,12,0.14)');
        stampGlow(cx, cy, r * 1.68, r * 1.68, 'sol_in', 'rgba(254,240,138,0.58)', 'rgba(245,158,11,0.18)');

        ctx.save(); ctx.translate(cx, cy);
        for (let ray = 0; ray < 12; ray++) {
            const ra = (ray / 12) * Math.PI * 2 - now * 0.0004;
            const rLen = r * (1.35 + 0.18 * Math.sin(now * 0.003 + ray * 1.7));
            ctx.strokeStyle = ray % 2 === 0 ? 'rgba(253,224,71,0.28)' : 'rgba(251,146,60,0.22)';
            ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.moveTo(Math.cos(ra) * r * 0.95, Math.sin(ra) * r * 0.95); ctx.lineTo(Math.cos(ra) * rLen, Math.sin(ra) * rLen); ctx.stroke();
        }
        for (let i = 0; i < 6; i++) {
            const baseA = (i / 6) * Math.PI * 2 + now * 0.0006;
            const spanA = 0.44 + (i % 2) * 0.14;
            const archH = r * (1.26 + Math.sin(now * 0.0036 + i * 2.1) * 0.12);
            const a1 = baseA - spanA * 0.5, a2 = baseA + spanA * 0.5;
            ctx.strokeStyle = i % 2 === 0 ? 'rgba(251,146,60,0.78)' : 'rgba(254,240,138,0.68)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a1) * r * 0.96, Math.sin(a1) * r * 0.96);
            ctx.quadraticCurveTo(Math.cos(baseA) * archH, Math.sin(baseA) * archH, Math.cos(a2) * r * 0.96, Math.sin(a2) * r * 0.96);
            ctx.stroke();
        }
        ctx.restore();

        ctx.fillStyle = extra.solarDisc || '#fff7ed';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(254,215,170,0.88)'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

        ctx.fillStyle = '#18060c';
        ctx.beginPath(); ctx.moveTo(0, horizonY);
        ctx.lineTo(W * 0.12, horizonY - H * 0.055); ctx.lineTo(W * 0.24, horizonY - H * 0.035);
        ctx.lineTo(W * 0.36, horizonY - H * 0.015); ctx.lineTo(W * 0.64, horizonY - H * 0.015);
        ctx.lineTo(W * 0.76, horizonY - H * 0.038); ctx.lineTo(W * 0.89, horizonY - H * 0.058);
        ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

        [-1, 1].forEach(s => {
            const bob = Math.sin(now * 0.0028 + s) * 5.5;
            const px = cx + s * (W * 0.28), py = horizonY - H * 0.125 + bob;
            if (showP) {
                const bg = ctx.createLinearGradient(px, py, px, 0);
                bg.addColorStop(0, 'rgba(251,191,36,0.20)'); bg.addColorStop(1, 'transparent');
                ctx.fillStyle = bg; ctx.fillRect(px - 3, 0, 6, py);
            }
            const cpx = (px + cx) * 0.5, cpy = cy - 22 + bob, ex = cx + s * r * 1.02;
            ctx.strokeStyle = 'rgba(251,191,36,0.50)'; ctx.lineWidth = 1.7;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(cpx, cpy, ex, cy); ctx.stroke();
            for (let p = 0; p < 3; p++) {
                const t = (now * 0.0009 + p * 0.333) % 1, inv = 1 - t;
                const kx = inv * inv * px + 2 * inv * t * cpx + t * t * ex;
                const ky = inv * inv * py + 2 * inv * t * cpy + t * t * cy;
                ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(kx, ky, 2.2, 0, Math.PI * 2); ctx.fill();
            }

            ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(px - 17, horizonY); ctx.lineTo(px, py + 24); ctx.lineTo(px + 17, horizonY); ctx.stroke();
            ctx.fillStyle = '#22080d'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(px, py - 24); ctx.lineTo(px + 18, py); ctx.lineTo(px, py + 24); ctx.lineTo(px - 18, py); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();
        });
    }

    // ---------------------------------------------------------------------
    // 4. CRYO-SINGULARITY (Shivering Aurora Pillars + 3D Cryo-Tesseract + Orbiting Ice Shards)
    // ---------------------------------------------------------------------
    else if (hType === 'cryo') {
        stampGlow(cx, horizonY, W * 0.5, H * 0.15, 'cryo_hor', 'rgba(56,189,248,0.22)', 'rgba(14,165,233,0.06)');

        if (showP) {
            const cols = ['rgba(56,189,248,0.26)', 'rgba(52,211,153,0.22)', 'rgba(167,139,250,0.18)'];
            for (let band = 0; band < 3; band++) {
                const baseY = horizonY * (0.24 + band * 0.12), ribbonH = H * 0.10;
                const ag = ctx.createLinearGradient(0, baseY - ribbonH, 0, baseY + 22);
                ag.addColorStop(0, 'transparent'); ag.addColorStop(0.65, cols[band]); ag.addColorStop(1, 'transparent');
                ctx.fillStyle = ag;
                ctx.beginPath();
                ctx.moveTo(0, baseY - ribbonH);
                for (let x = 0; x <= W; x += 32) ctx.lineTo(x, baseY + Math.sin(x * 0.009 + now * 0.0020 + band * 1.4) * 15);
                ctx.lineTo(W, baseY - ribbonH); ctx.closePath(); ctx.fill();
            }
        }

        const cryY = horizonY - H * 0.24 + Math.sin(now * 0.0028) * 5, cryR = u * 0.048;
        stampGlow(cx, cryY, cryR * 3.2, cryR * 3.2, 'cryo_c', 'rgba(186,230,253,0.44)', 'rgba(56,189,248,0.12)');
        ctx.save(); ctx.translate(cx, cryY);
        for (let sh = 0; sh < 6; sh++) {
            const sa = (sh / 6) * Math.PI * 2 + now * 0.0018;
            const sx = Math.cos(sa) * cryR * 1.85, sy = Math.sin(sa) * cryR * 0.55;
            ctx.fillStyle = sh % 2 === 0 ? '#e0f2fe' : '#7dd3fc';
            ctx.beginPath(); ctx.moveTo(sx, sy - 3.5); ctx.lineTo(sx + 2.5, sy); ctx.lineTo(sx, sy + 3.5); ctx.lineTo(sx - 2.5, sy); ctx.closePath(); ctx.fill();
        }
        ctx.rotate(now * 0.0012);
        ctx.strokeStyle = '#bae6fd'; ctx.fillStyle = 'rgba(12,53,89,0.82)'; ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.moveTo(0, -cryR * 1.32); ctx.lineTo(cryR * 0.92, 0); ctx.lineTo(0, cryR * 1.32); ctx.lineTo(-cryR * 0.92, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.rotate(-now * 0.0024); ctx.strokeStyle = '#f0f9ff'; ctx.lineWidth = 1.3;
        ctx.strokeRect(-cryR * 0.52, -cryR * 0.52, cryR * 1.04, cryR * 1.04);
        ctx.restore();

        [[-0.32, 0.16], [-0.14, 0.19], [0.06, 0.17], [0.24, 0.21], [0.42, 0.14]].forEach(([ox, oh]) => {
            const px = cx + ox * W, pw = W * 0.16, ph = H * oh;
            ctx.fillStyle = 'rgba(12,48,84,0.65)';
            ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.closePath(); ctx.fill();
        });
        [[-0.38, 0.11], [-0.22, 0.16], [-0.07, 0.11], [0.09, 0.13], [0.25, 0.17], [0.40, 0.11]].forEach(([ox, oh], idx) => {
            const px = cx + ox * W, pw = W * 0.125, ph = H * oh;
            ctx.fillStyle = '#041428'; ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = 'rgba(224,242,254,0.24)';
            ctx.beginPath(); ctx.moveTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.lineTo(px + pw * 0.12, horizonY); ctx.closePath(); ctx.fill();
            const driftLen = 18 + Math.sin(now * 0.004 + idx) * 8;
            ctx.strokeStyle = 'rgba(224,242,254,0.35)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(px, horizonY - ph); ctx.quadraticCurveTo(px + driftLen * 0.6, horizonY - ph - 3, px + driftLen, horizonY - ph + 4); ctx.stroke();
        });
    }

    // ---------------------------------------------------------------------
    // 5. BIO-LUMINESCENT (Cellular World-Nucleus + Rising Spore Bubbles + Swaying Alien Flora)
    // ---------------------------------------------------------------------
    else if (hType === 'bio') {
        const mr = u * 0.088, mcy = horizonY - mr * 1.55, pulse = 1 + Math.sin(now * 0.0036) * 0.08;
        stampGlow(cx, horizonY, W * 0.5, H * 0.16, 'bio_hor', 'rgba(34,197,94,0.22)', 'rgba(0,245,212,0.06)');
        stampGlow(cx, mcy, mr * 2.8, mr * 2.8, 'bio_orb', 'rgba(74,222,128,0.38)', 'rgba(16,185,129,0.10)');

        for (let sp = 0; sp < 14; sp++) {
            const p = (now * (0.00028 + (sp % 3) * 0.00008) + sp * 0.071) % 1;
            const sx = cx + ((sp * 137) % Math.max(100, W * 0.8)) - W * 0.4 + Math.sin(now * 0.003 + sp) * 14;
            const sy = horizonY - p * (horizonY * 0.85);
            ctx.fillStyle = sp % 2 === 0 ? `rgba(74,222,128,${(1 - p) * 0.75})` : `rgba(0,245,212,${(1 - p) * 0.75})`;
            ctx.beginPath(); ctx.arc(sx, sy, (1 - p * 0.4) * 2.4, 0, Math.PI * 2); ctx.fill();
        }

        ctx.save(); ctx.translate(cx, mcy);
        ctx.fillStyle = '#032211'; ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2.1;
        ctx.beginPath(); ctx.arc(0, 0, mr * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(34,197,94,0.44)'; ctx.beginPath(); ctx.arc(0, 0, mr * 0.58 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(0, 0, mr * 0.24 * pulse, 0, Math.PI * 2); ctx.fill();
        for (let n = 0; n < 10; n++) {
            const a = (n / 10) * Math.PI * 2 + now * 0.0022;
            const rx = Math.cos(a) * mr * 1.52, ry = Math.sin(a) * mr * 0.42;
            ctx.fillStyle = n % 2 === 0 ? '#fef08a' : '#5eead4';
            ctx.beginPath(); ctx.arc(rx, ry, 2.3, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        [-0.36, -0.21, 0.21, 0.36].forEach((ox, i) => {
            const sway = Math.sin(now * 0.0024 + i) * 6.5, mx = cx + ox * W + sway;
            const stemH = H * (i % 2 === 0 ? 0.095 : 0.14), capR = u * (i % 2 === 0 ? 0.050 : 0.068), topY = horizonY - stemH;
            ctx.fillStyle = '#041f11'; ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(cx + ox * W - 6, horizonY); ctx.quadraticCurveTo(mx - 2, horizonY - stemH * 0.5, mx - 4, topY);
            ctx.lineTo(mx + 4, topY); ctx.quadraticCurveTo(mx + 2, horizonY - stemH * 0.5, cx + ox * W + 6, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            const capGlow = 0.5 + 0.5 * Math.sin(now * 0.004 + i * 1.5);
            ctx.fillStyle = '#06371c'; ctx.strokeStyle = capGlow > 0.5 ? '#5eead4' : '#4ade80'; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.ellipse(mx, topY, capR, capR * 0.44, 0, Math.PI, 0, false); ctx.closePath(); ctx.fill(); ctx.stroke();
            for (let g = -2; g <= 2; g++) {
                const tH = 10 + Math.sin(now * 0.0045 + i + g) * 4.5;
                ctx.strokeStyle = 'rgba(0,245,212,0.58)'; ctx.lineWidth = 1.1;
                ctx.beginPath(); ctx.moveTo(mx + g * (capR * 0.32), topY); ctx.lineTo(mx + g * (capR * 0.32) + sway * 0.45, topY + tH); ctx.stroke();
            }
        });
    }

    // ---------------------------------------------------------------------
    // 6. CRIMSON ECLIPSE (Total Solar Eclipse + Waving Coronal Plumes + Diamond Ring + Rising Ash)
    // ---------------------------------------------------------------------
    else if (hType === 'eclipse') {
        const r = u * 0.100, ecy = horizonY - r * 1.54;
        stampGlow(cx, horizonY, W * 0.5, H * 0.14, 'ecl_hor', 'rgba(225,29,72,0.24)', 'rgba(136,19,55,0.06)');
        stampGlow(cx, ecy, r * 2.9, r * 2.9, 'ecl_cor', 'rgba(244,63,94,0.46)', 'rgba(190,18,60,0.12)');

        for (let c = 0; c < 16; c++) {
            const ang = (c / 16) * Math.PI * 2 + now * 0.00075;
            const len = r * (1.30 + Math.sin(now * 0.0038 + c * 2.1) * 0.24);
            ctx.strokeStyle = c % 2 === 0 ? 'rgba(251,113,133,0.44)' : 'rgba(244,63,94,0.28)';
            ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r * 0.96, ecy + Math.sin(ang) * r * 0.96); ctx.lineTo(cx + Math.cos(ang) * len, ecy + Math.sin(ang) * len); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(244,63,94,0.36)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, ecy, r * 1.07, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#040002'; ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(cx, ecy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        const dAng = -0.78 + Math.sin(now * 0.0014) * 0.25;
        const dx = cx + Math.cos(dAng) * r, dy = ecy + Math.sin(dAng) * r;
        stampGlow(dx, dy, 24, 24, 'ecl_dia', 'rgba(255,255,255,0.94)', 'rgba(251,113,133,0.36)');
        ctx.strokeStyle = '#ffe4e6'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(dx - 17, dy); ctx.lineTo(dx + 17, dy); ctx.moveTo(dx, dy - 17); ctx.lineTo(dx, dy + 17); ctx.stroke();

        for (let s = -5; s <= 5; s++) {
            if (s === 0) continue;
            const sx = cx + s * (W * 0.078), sh = H * (Math.abs(s) % 2 === 1 ? 0.145 : 0.095);
            ctx.fillStyle = '#110307'; ctx.strokeStyle = 'rgba(244,63,94,0.55)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(sx - 10, horizonY); ctx.lineTo(sx - 5.5, horizonY - sh * 0.56); ctx.lineTo(sx, horizonY - sh); ctx.lineTo(sx + 5.5, horizonY - sh * 0.56); ctx.lineTo(sx + 10, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            const ey = horizonY - sh - 4 - ((now * 0.025 + Math.abs(s) * 11) % 28);
            ctx.fillStyle = '#fda4af'; ctx.beginPath(); ctx.arc(sx, ey, 1.6, 0, Math.PI * 2); ctx.fill();
        }
    }

    // ---------------------------------------------------------------------
    // 7. TACHYON STORM (Volumetric Chronosphere + Segmented Tech Rings + Multi-Branch Plasma Lightning)
    // ---------------------------------------------------------------------
    else if (hType === 'tachyon') {
        const coreY = horizonY - H * 0.18, coreR = u * 0.054;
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
                    const mx = tx + (ex - tx) * t, my = sy + (coreY - sy) * t + arch + jit;
                    ctx.lineTo(mx, my);
                }
                ctx.lineTo(ex, coreY); ctx.stroke();
            }
        });
    }

    // ---------------------------------------------------------------------
    // 8. DUNE MIRAGE 2077 (Binary Suns + Hover-Capstone Mega-Pyramids + Patrol Drones)
    // ---------------------------------------------------------------------
    else if (hType === 'dune') {
        stampGlow(cx, horizonY, W * 0.60, H * 0.18, 'dune_h', 'rgba(245,158,11,0.32)', 'rgba(180,83,9,0.08)');
        const orbitA = now * 0.0010;
        const sx2 = cx - W * 0.10 + Math.cos(orbitA) * 14, sy2 = horizonY - H * 0.24 + Math.sin(orbitA) * 6;
        const sx1 = cx + W * 0.11, sy1 = horizonY - H * 0.195, r1 = u * 0.072, r2 = u * 0.036;

        stampGlow(sx1, sy1, r1 * 2.8, r1 * 2.8, 'dune_s1', 'rgba(251,146,60,0.46)', 'rgba(245,158,11,0.12)');
        stampGlow(sx2, sy2, r2 * 2.8, r2 * 2.8, 'dune_s2', 'rgba(254,240,138,0.54)', 'rgba(251,191,36,0.14)');
        ctx.fillStyle = extra.duneSun1 || '#f97316'; ctx.beginPath(); ctx.arc(sx1, sy1, r1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef9c3'; ctx.beginPath(); ctx.arc(sx2, sy2, r2, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#2a1204';
        ctx.beginPath(); ctx.moveTo(0, horizonY);
        ctx.quadraticCurveTo(W * 0.22, horizonY - H * 0.065, W * 0.48, horizonY - H * 0.025);
        ctx.quadraticCurveTo(W * 0.76, horizonY - H * 0.070, W, horizonY - H * 0.020);
        ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

        [[-0.24, 0.11, 0.10], [0, 0.16, 0.145], [0.24, 0.11, 0.10]].forEach(([ox, pwR, phR], idx) => {
            const px = cx + ox * W, pw = W * pwR, ph = H * phR, hover = Math.sin(now * 0.0034 + idx) * 4.5;
            ctx.fillStyle = '#120802'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw * 0.85, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#291405'; ctx.beginPath(); ctx.moveTo(px, horizonY - ph); ctx.lineTo(px + pw * 0.85, horizonY); ctx.lineTo(px + pw * 0.10, horizonY); ctx.closePath(); ctx.fill();
            stampGlow(px, horizonY - ph - hover * 0.5, 14, 8, 'dune_cap', 'rgba(253,224,71,0.65)', 'rgba(245,158,11,0.15)');
            ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.moveTo(px - pw * 0.17, horizonY - ph * 0.83 - hover); ctx.lineTo(px, horizonY - ph - hover - 4); ctx.lineTo(px + pw * 0.14, horizonY - ph * 0.83 - hover); ctx.closePath(); ctx.fill();
        });

        for (let d = 0; d < 3; d++) {
            const dx = ((now * (0.045 + d * 0.012) + d * 320) % W + W) % W;
            const dy = horizonY - H * (0.08 + d * 0.035) + Math.sin(now * 0.004 + d) * 3;
            ctx.fillStyle = '#fef08a'; ctx.fillRect(dx, dy, 8, 2);
            ctx.fillStyle = 'rgba(251,146,60,0.45)'; ctx.fillRect(dx - 14, dy + 0.3, 14, 1.4);
        }
    }

    // ---------------------------------------------------------------------
    // 9. NEO-TOKYO SAKURA (Moon Clouds + Shinkansen Bullet Train + Swaying Sakura Branches + Chochin Lanterns)
    // ---------------------------------------------------------------------
    else if (hType === 'sakura') {
        const mr = u * 0.090, mcy = horizonY - H * 0.245;
        stampGlow(cx, horizonY, W * 0.54, H * 0.16, 'sak_hor', 'rgba(236,72,153,0.25)', 'rgba(134,25,143,0.07)');
        stampGlow(cx, mcy, mr * 2.8, mr * 2.8, 'sak_mn', 'rgba(251,207,232,0.38)', 'rgba(244,114,182,0.12)');

        ctx.fillStyle = extra.moonDisc || '#fdf2f8';
        ctx.beginPath(); ctx.arc(cx, mcy, mr, 0, Math.PI * 2); ctx.fill();

        for (let c = 0; c < 3; c++) {
            const clx = cx + Math.sin(now * 0.00045 + c * 2.1) * (mr * 1.35);
            const cly = mcy + (c - 1) * (mr * 0.42);
            const clw = mr * (0.95 + (c % 2) * 0.35), clh = mr * 0.18;
            ctx.fillStyle = 'rgba(28,10,42,0.58)';
            ctx.beginPath(); ctx.ellipse(clx, cly, clw, clh, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(251,207,232,0.42)'; ctx.lineWidth = 1.0;
            ctx.beginPath(); ctx.ellipse(clx, cly, clw, clh, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        }

        const fw = W * 0.26, fh = H * 0.158;
        ctx.fillStyle = '#12061c'; ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx - fw, horizonY); ctx.quadraticCurveTo(cx - fw * 0.35, horizonY - fh * 0.35, cx - fw * 0.14, horizonY - fh);
        ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.quadraticCurveTo(cx + fw * 0.35, horizonY - fh * 0.35, cx + fw, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fdf2f8';
        ctx.beginPath(); ctx.moveTo(cx - fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.22, horizonY - fh * 0.68); ctx.lineTo(cx, horizonY - fh * 0.76); ctx.lineTo(cx - fw * 0.22, horizonY - fh * 0.68); ctx.closePath(); ctx.fill();

        const trainY = horizonY - 5.5;
        ctx.fillStyle = 'rgba(236,72,153,0.22)'; ctx.fillRect(0, trainY + 2.5, W, 1.5);
        const trainX = ((now * 0.14) % (W + 260)) - 130;
        const tGrad = ctx.createLinearGradient(trainX - 95, trainY, trainX + 20, trainY);
        tGrad.addColorStop(0, 'transparent'); tGrad.addColorStop(0.55, 'rgba(244,114,182,0.75)'); tGrad.addColorStop(1, '#ffffff');
        ctx.fillStyle = tGrad; ctx.fillRect(trainX - 95, trainY, 110, 2.6);
        for (let w = 0; w < 6; w++) {
            ctx.fillStyle = '#fef08a'; ctx.fillRect(trainX - 10 - w * 11, trainY + 0.4, 6, 1.5);
        }

        for (let l = 0; l < 9; l++) {
            const p = (now * (0.00014 + (l % 3) * 0.00004) + l * 0.111) % 1;
            const lx = cx + Math.sin(now * 0.0012 + l * 1.9) * (W * 0.36);
            const ly = horizonY - 12 - p * (H * 0.30);
            const flicker = 0.8 + 0.2 * Math.sin(now * 0.015 + l * 3);
            stampGlow(lx, ly, 11 * flicker, 11 * flicker, 'sak_lnt', 'rgba(253,224,71,0.78)', 'rgba(244,114,182,0.20)');
            ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.roundRect(lx - 2.2, ly - 3.2, 4.4, 6.4, 1.5); ctx.fill();
            ctx.fillStyle = '#1a0826'; ctx.fillRect(lx - 2.0, ly - 3.6, 4.0, 1.0); ctx.fillRect(lx - 2.0, ly + 2.8, 4.0, 1.0);
        }

        const px = cx - W * 0.27;
        for (let t = 0; t < 5; t++) {
            const tw = 28 - t * 3.8, ty = horizonY - 9 - t * 10.5;
            ctx.fillStyle = '#1a0826'; ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1.2;
            ctx.fillRect(px - tw * 0.5, ty, tw, 7.5);
            ctx.beginPath(); ctx.moveTo(px - tw * 0.78, ty); ctx.quadraticCurveTo(px, ty + 2.5, px + tw * 0.78, ty); ctx.stroke();
            const winA = 0.55 + 0.45 * Math.sin(now * 0.006 + t * 1.8);
            ctx.fillStyle = `rgba(254,240,138,${winA})`;
            ctx.fillRect(px - 2.5, ty + 2, 5, 3.2);
        }

        const tx = cx + W * 0.27;
        stampGlow(tx, horizonY - 16, 18, 18, 'sak_tor', 'rgba(244,114,182,0.42)', 'rgba(192,132,252,0.12)');
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(tx - 14, horizonY - 32, 4, 32); ctx.fillRect(tx + 10, horizonY - 32, 4, 32);
        ctx.fillRect(tx - 22, horizonY - 34, 44, 4); ctx.fillRect(tx - 17, horizonY - 23, 34, 3);

        [-1, 1].forEach(side => {
            const sway = Math.sin(now * 0.0022 + side) * 7;
            const bx = side < 0 ? W * 0.05 : W * 0.95;
            ctx.strokeStyle = '#1f092b'; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.moveTo(bx, horizonY); ctx.quadraticCurveTo(bx - side * 12, horizonY - 36, bx - side * (36 + sway), horizonY - 62 + sway * 0.4); ctx.stroke();
            for (let b = 0; b < 4; b++) {
                const cxB = bx - side * (16 + b * 11 + sway * (0.4 + b * 0.2));
                const cyB = horizonY - 44 - (b % 2) * 16 + Math.cos(now * 0.003 + b) * 3;
                stampGlow(cxB, cyB, 18, 12, 'sak_blm', 'rgba(244,114,182,0.48)', 'rgba(251,207,232,0.15)');
                ctx.fillStyle = b % 2 === 0 ? 'rgba(251,207,232,0.75)' : 'rgba(244,114,182,0.72)';
                ctx.beginPath(); ctx.ellipse(cxB, cyB, 11, 7, side * 0.2, 0, Math.PI * 2); ctx.fill();
            }
        });
    }

    // ---------------------------------------------------------------------
    // 10. MATRIX KERNEL (Cascading Code Rain + 3D Rotating Hypercube Tesseract + Uplink Lasers)
    // ---------------------------------------------------------------------
    else if (hType === 'matrix') {
        const mr = u * 0.095, cy = horizonY - mr * 1.50;
        stampGlow(cx, horizonY, W * 0.48, H * 0.14, 'mat_h', 'rgba(34,197,94,0.22)', 'rgba(16,185,129,0.06)');
        stampGlow(cx, cy, mr * 2.6, mr * 2.6, 'mat_c', 'rgba(74,222,128,0.32)', 'rgba(34,197,94,0.08)');

        if (showP) {
            for (let c = 0; c < 28; c++) {
                const mx = (c / 28) * W + 6, spd = 0.065 + (c % 4) * 0.022;
                const my = (now * spd + c * 59) % (horizonY - 8);
                ctx.fillStyle = 'rgba(34,197,94,0.26)'; ctx.fillRect(mx, my - 22, 2.2, 22);
                ctx.fillStyle = '#bbf7d0'; ctx.fillRect(mx, my, 2.2, 3.5);
            }
        }

        [-0.36, -0.25, 0.25, 0.36].forEach((ox, idx) => {
            const bx = cx + ox * W, bh = H * (idx % 2 === 0 ? 0.11 : 0.155);
            ctx.fillStyle = '#021206'; ctx.strokeStyle = 'rgba(34,197,94,0.48)'; ctx.lineWidth = 1.2;
            ctx.fillRect(bx - 12, horizonY - bh, 24, bh); ctx.strokeRect(bx - 12, horizonY - bh, 24, bh);
            for (let row = 0; row < 4; row++) {
                const on = ((Math.floor(now * 0.008) + idx + row) % 3) !== 0;
                ctx.fillStyle = on ? '#4ade80' : 'rgba(34,197,94,0.2)';
                ctx.fillRect(bx - 7, horizonY - bh + 7 + row * 8, 14, 2.2);
            }
            const pt = (now * 0.0008 + idx * 0.25) % 1;
            const px = bx + (cx - bx) * pt, py = (horizonY - bh) + (cy - (horizonY - bh)) * pt;
            ctx.strokeStyle = 'rgba(74,222,128,0.18)'; ctx.lineWidth = 1.0;
            ctx.beginPath(); ctx.moveTo(bx, horizonY - bh); ctx.lineTo(cx, cy); ctx.stroke();
            ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(px, py, 2.0, 0, Math.PI * 2); ctx.fill();
        });

        ctx.save(); ctx.translate(cx, cy);
        const pulseProg = (now * 0.0009) % 1;
        ctx.strokeStyle = `rgba(74,222,128,${(1 - pulseProg) * 0.45})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, mr * (1.1 + pulseProg * 0.95), 0, Math.PI * 2); ctx.stroke();

        const a1 = now * 0.0013, a2 = -now * 0.0019;
        const rOut = mr * 0.92, rIn = mr * 0.50;
        const outPts = [], inPts = [];
        for (let i = 0; i < 4; i++) {
            const th1 = a1 + i * Math.PI * 0.5, th2 = a2 + i * Math.PI * 0.5;
            outPts.push([Math.cos(th1) * rOut, Math.sin(th1) * rOut]);
            inPts.push([Math.cos(th2) * rIn, Math.sin(th2) * rIn]);
        }
        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.8;
        ctx.beginPath();
        outPts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.closePath(); ctx.stroke();
        ctx.strokeStyle = '#86efac'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        inPts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.closePath(); ctx.stroke();
        ctx.strokeStyle = 'rgba(74,222,128,0.55)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) { ctx.moveTo(outPts[i][0], outPts[i][1]); ctx.lineTo(inPts[i][0], inPts[i][1]); }
        ctx.stroke();
        outPts.forEach(([x, y]) => { ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill(); });
        stampGlow(0, 0, mr * 0.45, mr * 0.45, 'mat_core', 'rgba(187,247,208,0.85)', 'rgba(34,197,94,0.22)');
        ctx.restore();
    }

    // ---------------------------------------------------------------------
    // 11. SATURN ORBIT (Volumetric Multi-Band Rings + Cassini Gap + Smooth Terminator)
    // ---------------------------------------------------------------------
    else if (hType === 'saturn') {
        const r = u * 0.102, cy = horizonY - r * 1.54;
        const tilt = -0.18 + Math.sin(now * 0.0009) * 0.035;
        const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

        ctx.save(); ctx.translate(cx, horizonY * 0.48); ctx.rotate(-0.22);
        stampGlow(0, 0, W * 0.46, u * 0.14, 'sat_mw', 'rgba(99,102,241,0.12)', 'rgba(56,189,248,0.03)');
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
        for (let p = 0; p < 24; p++) {
            const band = ringSubBands[p % ringSubBands.length];
            const spd = 0.0024 / Math.pow(band.rMul, 1.4);
            const a = (p / 24) * Math.PI * 2 + now * spd; if (Math.sin(a) >= 0) continue;
            ctx.fillStyle = p % 2 === 0 ? '#e0f2fe' : '#c7d2fe';
            ctx.beginPath(); ctx.arc(Math.cos(a) * r * band.rMul, Math.sin(a) * r * band.rMul * 0.19, 1.3, 0, Math.PI * 2); ctx.fill();
        }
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
        if (extra.saturnShadow) {
            ctx.fillStyle = extra.saturnShadow;
            ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
        ctx.restore();

        ctx.strokeStyle = 'rgba(199,210,254,0.58)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 1.82); ctx.stroke();

        ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
        ringSubBands.forEach(rb => {
            ctx.strokeStyle = rb.col; ctx.lineWidth = rb.w;
            ctx.beginPath(); ctx.ellipse(0, 0, r * rb.rMul, r * rb.rMul * 0.19, 0, -0.02, Math.PI + 0.02); ctx.stroke();
        });
        for (let p = 0; p < 24; p++) {
            const band = ringSubBands[p % ringSubBands.length];
            const spd = 0.0024 / Math.pow(band.rMul, 1.4);
            const a = (p / 24) * Math.PI * 2 + now * spd; if (Math.sin(a) < 0) continue;
            ctx.fillStyle = p % 2 === 0 ? '#ffffff' : '#bae6fd';
            ctx.beginPath(); ctx.arc(Math.cos(a) * r * band.rMul, Math.sin(a) * r * band.rMul * 0.19, 1.5, 0, Math.PI * 2); ctx.fill();
        }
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

    // ---------------------------------------------------------------------
    // 12. MAGMA CALDERA (Volcanic Ash Plumes + Churning Lava Fountain + Flowing Lava Pulses + Bombs)
    // ---------------------------------------------------------------------
    else if (hType === 'magma') {
        const vh = H * 0.17, vw = W * 0.25;
        stampGlow(cx, horizonY - vh, vw * 1.18, vh * 1.28, 'mag_plume', 'rgba(239,68,68,0.38)', 'rgba(249,115,22,0.12)');
        stampGlow(cx, horizonY, W * 0.54, H * 0.14, 'mag_hor', 'rgba(234,88,12,0.26)', 'rgba(127,29,29,0.06)');

        for (let a = 0; a < 5; a++) {
            const p = (now * 0.00038 + a * 0.20) % 1;
            const ax = cx + Math.sin(a * 2.3 + p * 4.5) * (22 + p * 40), ay = (horizonY - vh) - p * H * 0.23;
            stampGlow(ax, ay, 28 + p * 36, 18 + p * 22, 'mag_ash', 'rgba(153,27,27,0.28)', 'rgba(28,10,8,0.08)');
        }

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
        for (let f = 0; f < 3; f++) {
            const t = (now * 0.0011 + f * 0.333) % 1;
            const lx = (cx - 6) + (-32) * t, ly = (horizonY - vh * 0.9) + (vh * 0.9) * t;
            const rx = (cx + 6) + (26) * t, ry = (horizonY - vh * 0.9) + (vh * 0.9) * t;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(lx, ly, 2.0, 0, Math.PI * 2); ctx.arc(rx, ry, 2.0, 0, Math.PI * 2); ctx.fill();
        }
    }

    // ---------------------------------------------------------------------
    // 13. ASTRAL MONOLITH (Cohesive Platinum-Silver Armillary Sphere + Rising Rune Pulses)
    // ---------------------------------------------------------------------
    else if (hType === 'astral') {
        const cy = horizonY - H * 0.205, r = u * 0.082;

        stampGlow(cx, cy, r * 2.9, r * 2.6, 'ast_mist', 'rgba(203,213,225,0.18)', 'rgba(148,163,184,0.05)');
        stampGlow(cx, horizonY, W * 0.46, H * 0.10, 'ast_hor', 'rgba(226,232,240,0.11)', 'rgba(148,163,184,0.03)');

        for (let m = -3; m <= 3; m++) {
            if (m === 0) continue;
            const mx = cx + m * (W * 0.115), mh = 35 - Math.abs(m) * 4, fy = horizonY - 16 - Math.sin(now * 0.0024 + m) * 6;
            const topY = fy - mh - 8;
            if (Math.abs(m) <= 2) {
                ctx.strokeStyle = 'rgba(226,232,240,0.18)'; ctx.lineWidth = 1.0;
                ctx.beginPath(); ctx.moveTo(mx, topY); ctx.lineTo(cx, cy); ctx.stroke();
                const pt = (now * 0.0007 + Math.abs(m) * 0.35) % 1;
                const px = mx + (cx - mx) * pt, py = topY + (cy - topY) * pt;
                ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(px, py, 1.8, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = '#090d16'; ctx.strokeStyle = 'rgba(226,232,240,0.75)'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(mx - 7.5, fy); ctx.lineTo(mx - 7.5, fy - mh); ctx.lineTo(mx, topY); ctx.lineTo(mx + 7.5, fy - mh); ctx.lineTo(mx + 7.5, fy); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = 'rgba(203,213,225,0.35)'; ctx.fillRect(mx - 1.3, fy - mh + 4, 2.6, mh - 10);
            const runeY = fy - 6 - ((now * 0.025 + Math.abs(m) * 11) % Math.max(8, mh - 12));
            ctx.fillStyle = '#ffffff'; ctx.fillRect(mx - 1.6, runeY, 3.2, 4.5);
        }

        ctx.save(); ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(226,232,240,0.40)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2); ctx.stroke();
        for (let t = 0; t < 12; t++) {
            const ta = (t / 12) * Math.PI * 2 + now * 0.00045;
            ctx.beginPath(); ctx.moveTo(Math.cos(ta) * r * 1.18, Math.sin(ta) * r * 1.18); ctx.lineTo(Math.cos(ta) * r * 1.31, Math.sin(ta) * r * 1.31); ctx.stroke();
        }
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

    ctx.restore();
}

// =========================================================================
// BIOME WEATHER PASS (Including 3D Tumbling 5-Petal Sakura Blossoms!)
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
            ctx.translate(swayX, swayY);
            ctx.rotate(rot);
            ctx.scale(1, flip);
            if (r % 4 === 0) {
                ctx.fillStyle = 'rgba(251,207,232,0.88)';
                for (let p = 0; p < 5; p++) {
                    ctx.save();
                    ctx.rotate((p * Math.PI * 2) / 5);
                    ctx.beginPath(); ctx.ellipse(0, -3.4, 1.9, 3.2, 0, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                }
                ctx.fillStyle = '#f472b6';
                ctx.beginPath(); ctx.arc(0, 0, 1.3, 0, Math.PI * 2); ctx.fill();
            } else {
                ctx.fillStyle = r % 2 === 0 ? 'rgba(244,114,182,0.86)' : 'rgba(252,231,243,0.88)';
                ctx.beginPath();
                ctx.moveTo(0, 4.2);
                ctx.quadraticCurveTo(3.8, 1.0, 2.4, -3.6);
                ctx.lineTo(0.8, -2.4);
                ctx.lineTo(0, -3.8);
                ctx.lineTo(-0.8, -2.4);
                ctx.lineTo(-2.4, -3.6);
                ctx.quadraticCurveTo(-3.8, 1.0, 0, 4.2);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
        return;
    }

    for (let r = 0; r < pCnt; r++) {
        const rxp = (r * 97 + now * (theme.weather === 'matrix' ? 0.05 : 0.40)) % W;
        const ryp = (r * 61 + now * (theme.weather === 'snow' || theme.weather === 'spores' ? 0.14 : 1.02)) % H;
        if (theme.weather === 'rain') {
            ctx.strokeStyle = 'rgba(125,211,252,0.36)'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(rxp, ryp); ctx.lineTo(rxp - 6, ryp + 16); ctx.stroke();
        } else if (theme.weather === 'matrix') {
            ctx.fillStyle = 'rgba(34,197,94,0.42)'; ctx.fillRect(rxp, ryp, 2.2, 11);
            ctx.fillStyle = '#bbf7d0'; ctx.fillRect(rxp, ryp + 10, 2.2, 2.5);
        } else if (theme.weather === 'spores') {
            const sx = rxp + Math.sin(now * 0.0025 + r) * 16;
            const sy = H - ryp;
            ctx.fillStyle = colorWithAlpha(dynamicWorldColor, 0.65);
            ctx.beginPath(); ctx.arc(sx, sy, 1.8 + (r % 2) * 0.8, 0, Math.PI * 2); ctx.fill();
        } else if (theme.weather === 'embers') {
            const sx = rxp + Math.sin(now * 0.004 + r * 1.7) * 14;
            const sy = H - ((r * 61 + now * 0.24) % H);
            ctx.fillStyle = r % 2 === 0 ? 'rgba(254,240,138,0.85)' : 'rgba(251,146,60,0.82)';
            ctx.beginPath(); ctx.arc(sx, sy, 1.6 + (r % 2) * 0.7, 0, Math.PI * 2); ctx.fill();
        } else {
            const sx = rxp + Math.sin(now * 0.002 + r) * 12;
            ctx.fillStyle = 'rgba(241,245,249,0.80)';
            ctx.beginPath(); ctx.arc(sx, ryp, 1.7 + (r % 2) * 0.7, 0, Math.PI * 2); ctx.fill();
        }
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

