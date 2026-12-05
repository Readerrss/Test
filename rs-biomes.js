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
// LIVE CAR & ROAD SYNCED COSMIC COLOR PALETTE (ALL-IN-ONE & STANDARD SKINS)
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
// DETERMINISTIC DEEP-SPACE STARS, NEBULAE, PLASMA SWOOSHES & TUMBLING ROCKS
// =========================================================================
const COSMIC_FIELD_DATA = (() => {
    const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const bgStars = [], nebulae = [], plasmaRibbons = [], absorbedStars = [], rocks = [];

    for (let i = 0; i < 90; i++) {
        bgStars.push({
            x: 0.015 + hash(i * 3.1 + 1.1) * 0.97,
            y: 0.03 + hash(i * 7.7 + 2.3) * 0.91,
            r: 0.55 + Math.pow(hash(i * 11.3 + 4.7), 2.0) * 1.35,
            isGlint: i % 9 === 0,
            tone: i % 4,
            alpha: 0.45 + hash(i * 17.9 + 8.1) * 0.48,
            phase: hash(i * 21.1 + 3.3) * Math.PI * 2
        });
    }

    for (let i = 0; i < 8; i++) {
        nebulae.push({
            ox: (hash(i * 19.3 + 3.7) - 0.5) * 0.86,
            oy: 0.14 + hash(i * 29.1 + 6.1) * 0.68,
            rx: 0.18 + hash(i * 37.7 + 9.3) * 0.14,
            ry: 0.065 + hash(i * 43.1 + 2.9) * 0.065,
            rot: (hash(i * 53.3 + 7.1) - 0.5) * 0.50,
            tone: i % 3
        });
    }

    // Tapered calligraphic plasma swoosh ribbons orbiting smoothly inside the accretion plane (NOT concentric Saturn circles!)
    for (let i = 0; i < 18; i++) {
        const t = i / 17;
        plasmaRibbons.push({
            rMul: 1.16 + Math.pow(t, 1.15) * 2.48,
            flat: 0.145 + t * 0.035,
            phase: hash(i * 33.7 + 1.9) * Math.PI * 2,
            spd: 0.0024 / Math.pow(1.16 + t * 2.2, 1.15),
            span: 0.65 + hash(i * 47.1 + 4.3) * 0.72,
            thick: 0.055 + (1 - t) * 0.065,
            tone: i % 3
        });
    }

    for (let i = 0; i < 36; i++) {
        absorbedStars.push({
            phase: hash(i * 23.7 + 5.3),
            spd: 0.62 + hash(i * 31.1 + 9.7) * 0.58,
            angle0: hash(i * 41.9 + 1.3) * Math.PI * 2,
            swirl: 4.2 + hash(i * 59.3 + 7.9) * 2.6,
            flatY: 0.22 + hash(i * 67.7 + 3.1) * 0.26,
            sz: 0.90 + hash(i * 73.1 + 6.7) * 1.15,
            tone: i % 3
        });
    }

    // Clearly visible stylized multi-faceted space rocks / asteroids tumbling into Gargantua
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
            spd: 0.34 + hash(i * 97.1 + 4.9) * 0.32,
            angle0: (i / 16) * Math.PI * 2 + hash(i * 103.7) * 0.4,
            swirl: 4.8 + hash(i * 113.1) * 2.0,
            flatY: 0.18 + hash(i * 127.9) * 0.20,
            sz: 4.4 + hash(i * 139.3) * 4.4,
            rotSpd: (i % 2 === 0 ? 1 : -1) * (0.0018 + hash(i * 149.9) * 0.0022),
            verts
        });
    }

    return { bgStars, nebulae, plasmaRibbons, absorbedStars, rocks };
})();

// =========================================================================
// FULL-BUDGET STYLIZED COSMIC SINGULARITY (MATCHES GAME'S NEON VECTOR STYLE!)
// =========================================================================
function renderCosmicSingularityScene(W, H, horizonY, now, pal) {
    const gfx = RS.state.globalSettings.graphics;
    const isMob = RS.state.ui.isMobileHardware;
    const pScale = Math.max(0.25, Math.min(1.4, gfx.particles || 0.65));

    // Proportional Interstellar Gargantua framing: fits cleanly below top HUD & kisses road horizon
    const bhR = Math.min(W * 0.095, horizonY * 0.278);
    const cx = W * 0.5;
    const cy = horizonY - bhR * 1.58;
    const tilt = -0.13 + Math.sin(now * 0.00045) * 0.015;
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

    const { h1, h2, h3, core: cCore, primary: cPri, secondary: cSec, tertiary: cTert } = pal;
    const aPri = a => `hsla(${Math.round(h1)},100%,62%,${a})`;
    const aSec = a => `hsla(${Math.round(h2)},96%,60%,${a})`;
    const aTert = a => `hsla(${Math.round(h3)},94%,52%,${a})`;
    const aCore = a => `hsla(${Math.round(h1)},100%,90%,${a})`;

    // 1. Rich Stylized Deep-Space Nebula Clouds & Diagonal Star-Nursery Streams
    ctx.save();
    for (let i = 0; i < COSMIC_FIELD_DATA.nebulae.length; i++) {
        const nb = COSMIC_FIELD_DATA.nebulae[i];
        const nx = cx + nb.ox * W + Math.sin(now * 0.00028 + i) * 18;
        const ny = nb.oy * horizonY;
        const nrx = Math.max(24, nb.rx * W), nry = Math.max(12, nb.ry * horizonY);
        const c0 = nb.tone === 0 ? aPri(0.18) : (nb.tone === 1 ? aSec(0.16) : aTert(0.16));
        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate(nb.rot);
        const ng = ctx.createRadialGradient(0, 0, 2, 0, 0, nrx);
        ng.addColorStop(0, c0);
        ng.addColorStop(0.52, nb.tone === 0 ? aSec(0.06) : aTert(0.05));
        ng.addColorStop(1, 'transparent');
        ctx.fillStyle = ng;
        ctx.scale(1, nry / nrx);
        ctx.beginPath(); ctx.arc(0, 0, nrx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }
    ctx.restore();

    // 2. Crisp Deep-Space Starfield + Animated 4-Point Celestial Star-Glints
    const bgLimit = Math.min(COSMIC_FIELD_DATA.bgStars.length, Math.round((isMob ? 48 : 84) * Math.min(1.1, pScale)));
    ctx.save();
    for (let i = 0; i < bgLimit; i++) {
        const st = COSMIC_FIELD_DATA.bgStars[i];
        const sx = st.x * W, sy = st.y * horizonY;
        if (Math.hypot(sx - cx, sy - cy) < bhR * 1.18) continue;

        const twinkle = 0.78 + 0.22 * Math.sin(now * 0.0022 + st.phase);
        const col = st.tone === 0 ? '#ffffff' : (st.tone === 1 ? cCore : (st.tone === 2 ? cPri : cSec));
        ctx.globalAlpha = st.alpha * twinkle;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(sx, sy, st.r, 0, Math.PI * 2); ctx.fill();

        if (st.isGlint && gfx.bloom) {
            const gL = st.r * (3.2 + 0.8 * twinkle);
            ctx.strokeStyle = col;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(sx - gL, sy); ctx.lineTo(sx + gL, sy);
            ctx.moveTo(sx, sy - gL); ctx.lineTo(sx, sy + gL);
            ctx.stroke();
        }
    }
    ctx.restore();

    // 3. Ambient Relativistic Corona & Smooth Elliptical Horizon Glow
    ctx.save();
    const ambR = bhR * 4.5;
    const ambG = ctx.createRadialGradient(cx, cy, bhR * 0.6, cx, cy, ambR);
    ambG.addColorStop(0.0, aPri(0.28));
    ambG.addColorStop(0.36, aSec(0.14));
    ambG.addColorStop(0.70, aTert(0.05));
    ambG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = ambG;
    ctx.beginPath(); ctx.arc(cx, cy, ambR, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    const horRx = Math.max(40, W * 0.50);
    ctx.translate(cx, horizonY);
    ctx.scale(1, 0.26);
    const horG = ctx.createRadialGradient(0, 0, bhR * 0.15, 0, 0, horRx);
    horG.addColorStop(0.0, aPri(0.30));
    horG.addColorStop(0.48, aSec(0.11));
    horG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = horG;
    ctx.beginPath(); ctx.arc(0, 0, horRx, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();

    // Helper: Draw Stylized Captured Stars & Clearly Visible Faceted Tumbling Space Rocks
    const flowSpd = gfx.transitions ? 0.000105 : 0.00003;
    const maxCaptureR = bhR * 4.15;
    const minCaptureR = bhR * 1.02;

    const renderCapturedDebris = (frontPass) => {
        if (pScale <= 0.08) return;
        ctx.save();
        ctx.lineCap = 'round';

        // Captured Falling Stars & Energy Motes with Smooth Curved Tails
        const absCnt = Math.min(COSMIC_FIELD_DATA.absorbedStars.length, Math.round((isMob ? 16 : 28) * Math.min(1.15, pScale)));
        for (let i = 0; i < absCnt; i++) {
            const pObj = COSMIC_FIELD_DATA.absorbedStars[i];
            const prog = (now * flowSpd * pObj.spd + pObj.phase) % 1;
            const evalOrbit = p => {
                const rad = minCaptureR + Math.pow(1 - p, 1.65) * (maxCaptureR - minCaptureR);
                const ang = pObj.angle0 + Math.pow(p, 1.80) * pObj.swirl + now * flowSpd * 1.4;
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * pObj.flatY;
                return { x: cx + (lx * cosT - ly * sinT), y: cy + (lx * sinT + ly * cosT), sinA: Math.sin(ang) };
            };
            const cur = evalOrbit(prog);
            if ((cur.sinA >= 0) !== frontPass) continue;

            const alpha = Math.sin(prog * Math.PI) * (0.45 + 0.55 * prog);
            if (alpha <= 0.03) continue;

            const tailSpan = 0.010 + Math.pow(prog, 2.2) * 0.028;
            const prev = evalOrbit(Math.max(0, prog - tailSpan));
            const mid = evalOrbit(Math.max(0, prog - tailSpan * 0.5));
            const col = prog > 0.76 ? '#ffffff' : (pObj.tone === 0 ? cCore : (pObj.tone === 1 ? cPri : cSec));

            const tg = ctx.createLinearGradient(prev.x, prev.y, cur.x, cur.y);
            tg.addColorStop(0, 'transparent');
            tg.addColorStop(1, colorWithAlpha(col, alpha * 0.85));
            ctx.strokeStyle = tg;
            ctx.lineWidth = Math.max(0.8, pObj.sz * (1.05 - prog * 0.30));
            const qx = 2 * mid.x - 0.5 * (prev.x + cur.x), qy = 2 * mid.y - 0.5 * (prev.y + cur.y);
            ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.quadraticCurveTo(qx, qy, cur.x, cur.y); ctx.stroke();

            ctx.globalAlpha = alpha;
            ctx.fillStyle = prog > 0.65 ? '#ffffff' : col;
            ctx.beginPath(); ctx.arc(cur.x, cur.y, Math.max(0.5, pObj.sz * (1 - prog * 0.25)), 0, Math.PI * 2); ctx.fill();
        }

        // Clearly Visible Stylized Multi-Faceted Space Rocks / Asteroids Falling into the Singularity
        const rockCnt = Math.min(COSMIC_FIELD_DATA.rocks.length, Math.round((isMob ? 7 : 13) * Math.min(1.15, pScale)));
        for (let i = 0; i < rockCnt; i++) {
            const rk = COSMIC_FIELD_DATA.rocks[i];
            const prog = (now * flowSpd * rk.spd + rk.phase) % 1;
            const evalRock = p => {
                const rad = bhR * 1.04 + Math.pow(1 - p, 1.55) * (bhR * 4.05 - bhR * 1.04);
                const ang = rk.angle0 + Math.pow(p, 1.72) * rk.swirl + now * flowSpd * 1.1;
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * rk.flatY;
                return { x: cx + (lx * cosT - ly * sinT), y: cy + (lx * sinT + ly * cosT), sinA: Math.sin(ang) };
            };
            const cur = evalRock(prog);
            if ((cur.sinA >= 0) !== frontPass) continue;

            const alpha = Math.sin(prog * Math.PI);
            if (alpha <= 0.04) continue;

            const prev = evalRock(Math.max(0, prog - (0.016 + prog * 0.032)));
            const mid = evalRock(Math.max(0, prog - (0.008 + prog * 0.016)));
            const heatCol = prog > 0.72 ? '#ffffff' : (prog > 0.42 ? cCore : (prog > 0.20 ? cPri : cSec));

            // Glowing ionized wake & tiny trailing rock crumbs
            const wg = ctx.createLinearGradient(prev.x, prev.y, cur.x, cur.y);
            wg.addColorStop(0, 'transparent');
            wg.addColorStop(0.55, colorWithAlpha(cPri, alpha * (0.28 + prog * 0.35)));
            wg.addColorStop(1, colorWithAlpha(heatCol, alpha * (0.55 + prog * 0.40)));
            ctx.strokeStyle = wg;
            ctx.lineWidth = Math.max(1.0, rk.sz * (0.52 - prog * 0.22));
            const qx = 2 * mid.x - 0.5 * (prev.x + cur.x), qy = 2 * mid.y - 0.5 * (prev.y + cur.y);
            ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.quadraticCurveTo(qx, qy, cur.x, cur.y); ctx.stroke();

            // Crumbling glowing rock sparks trailing behind
            ctx.globalAlpha = alpha * 0.80;
            ctx.fillStyle = heatCol;
            ctx.beginPath();
            ctx.arc(mid.x + (i % 2 === 0 ? 2.5 : -2.5), mid.y - 1.5, Math.max(0.7, rk.sz * 0.16), 0, Math.PI * 2);
            ctx.fill();

            // Faceted stylized space rock body (stretches smoothly from tidal spaghettification right before absorption!)
            const sz = Math.max(1.5, rk.sz * (1 - prog * 0.45));
            const stretch = 1 + Math.pow(prog, 2.8) * 1.35;
            const tangentAng = Math.atan2(cur.y - prev.y, cur.x - prev.x);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(cur.x, cur.y);
            ctx.rotate(tangentAng);
            ctx.scale(stretch, 1 / Math.sqrt(stretch));
            ctx.rotate(now * rk.rotSpd);

            // Dark space-rock silhouette + bright heated rim + inner crystalline facet
            ctx.fillStyle = prog > 0.78 ? cCore : '#130e20';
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

            // Lit geometric crystal facet inside the rock
            ctx.fillStyle = colorWithAlpha(cPri, 0.34 + prog * 0.45);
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

    // Helper: Draw Tapered Calligraphic Plasma Swoosh Ribbons (Fluid Orbiting Streams, ZERO Saturn Rings!)
    const drawPlasmaSwooshPass = (frontPass) => {
        const ribCnt = isMob ? 10 : COSMIC_FIELD_DATA.plasmaRibbons.length;
        ctx.save();
        for (let i = 0; i < ribCnt; i++) {
            const rb = COSMIC_FIELD_DATA.plasmaRibbons[i];
            const headA = (rb.phase + now * rb.spd) % (Math.PI * 2);
            const midA = headA - rb.span * 0.5;
            const sinMid = Math.sin(midA);
            if ((sinMid >= 0) !== frontPass) continue;

            const rx = bhR * rb.rMul;
            const ry = rx * rb.flat;
            const yOff = frontPass ? (bhR * 0.085 * Math.pow(Math.max(0, 1 - (rb.rMul - 1.1) / 2.6), 1.4)) : (-bhR * 0.02);

            // Clip back-pass arcs smoothly outside the black void, front-pass arcs glide right across the front bridge!
            const tailA = headA - rb.span;
            const segs = 10;
            const ptsTop = [], ptsBot = [];
            for (let s = 0; s <= segs; s++) {
                const frac = s / segs; // 0 = sharp tail, 1 = glowing head
                const a = tailA + frac * rb.span;
                const px = Math.cos(a) * rx;
                const py = yOff + Math.sin(a) * ry;
                // Tapered calligraphic thickness (sharp at tail & tip, full in body)
                const taper = Math.sin(frac * Math.PI) * Math.pow(frac, 0.45);
                const w = bhR * rb.thick * taper * (px < 0 ? 1.18 : 0.84);
                const nx = Math.cos(a) * 0.25, ny = Math.sin(a);
                const nLen = Math.max(0.01, Math.hypot(nx, ny));
                ptsTop.push([px + (nx / nLen) * w * 0.5, py + (ny / nLen) * w * 0.5]);
                ptsBot.push([px - (nx / nLen) * w * 0.5, py - (ny / nLen) * w * 0.5]);
            }

            const hx = Math.cos(headA) * rx, hy = yOff + Math.sin(headA) * ry;
            const tx = Math.cos(tailA) * rx, ty = yOff + Math.sin(tailA) * ry;
            const rg = ctx.createLinearGradient(tx, ty, hx, hy);
            const colHead = rb.tone === 0 ? '#ffffff' : (rb.tone === 1 ? cCore : cPri);
            const colMid = rb.tone === 0 ? cCore : (rb.tone === 1 ? cPri : cSec);
            const alphaScale = (hx < 0 ? 0.72 : 0.48) * (1 - (rb.rMul - 1.15) / 3.4);

            rg.addColorStop(0.0, 'transparent');
            rg.addColorStop(0.45, colorWithAlpha(colMid, Math.max(0.05, alphaScale * 0.70)));
            rg.addColorStop(0.88, colorWithAlpha(colHead, Math.max(0.08, alphaScale)));
            rg.addColorStop(1.0, 'transparent');

            ctx.fillStyle = rg;
            ctx.beginPath();
            ptsTop.forEach(([x, y], k) => { if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
            for (let k = segs; k >= 0; k--) ctx.lineTo(ptsBot[k][0], ptsBot[k][1]);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    };

    // Pass 1: Back half of orbiting space rocks & captured stars (behind Gargantua)
    renderCapturedDebris(false);

    // Enter Gargantua's tilted stylized vector coordinate space
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // 4. Full-Budget Stylized Relativistic Quasar Polar Jets (Curved Magneto-Pinch + Helical Ribbons)
    if (gfx.pillars) {
        const jetPulse = 0.88 + 0.12 * Math.sin(now * 0.0028);
        const drawQuasarJet = (dir, len) => {
            const yPole = dir * bhR * 0.85;
            const yTip = dir * (bhR * 0.85 + len);
            const yMid = dir * (bhR * 0.85 + len * 0.42);

            const sheathG = ctx.createLinearGradient(0, yPole, 0, yTip);
            sheathG.addColorStop(0.0, 'transparent');
            sheathG.addColorStop(0.16, aPri(0.32 * jetPulse));
            sheathG.addColorStop(0.48, aSec(0.16 * jetPulse));
            sheathG.addColorStop(0.82, aTert(0.05 * jetPulse));
            sheathG.addColorStop(1.0, 'transparent');
            ctx.fillStyle = sheathG;
            ctx.beginPath();
            ctx.moveTo(0, yPole);
            ctx.quadraticCurveTo(-bhR * 0.14, yMid, -bhR * 0.44, yTip);
            ctx.lineTo(bhR * 0.44, yTip);
            ctx.quadraticCurveTo(bhR * 0.14, yMid, 0, yPole);
            ctx.closePath();
            ctx.fill();

            const coreG = ctx.createLinearGradient(0, yPole, 0, yTip);
            coreG.addColorStop(0.0, 'transparent');
            coreG.addColorStop(0.14, `rgba(255,255,255,${0.66 * jetPulse})`);
            coreG.addColorStop(0.34, aCore(0.42 * jetPulse));
            coreG.addColorStop(0.75, aPri(0.10 * jetPulse));
            coreG.addColorStop(1.0, 'transparent');
            ctx.fillStyle = coreG;
            ctx.beginPath();
            ctx.moveTo(0, yPole);
            ctx.quadraticCurveTo(-bhR * 0.042, yMid, -bhR * 0.11, yTip);
            ctx.lineTo(bhR * 0.11, yTip);
            ctx.quadraticCurveTo(bhR * 0.042, yMid, 0, yPole);
            ctx.closePath();
            ctx.fill();

            if (gfx.transitions) {
                ctx.save();
                ctx.lineCap = 'round';
                for (let strand = 0; strand < 2; strand++) {
                    const phaseOff = strand * Math.PI;
                    const helG = ctx.createLinearGradient(0, yPole, 0, yTip);
                    helG.addColorStop(0.0, 'transparent');
                    helG.addColorStop(0.18, strand === 0 ? aCore(0.60) : aPri(0.48));
                    helG.addColorStop(0.65, strand === 0 ? aPri(0.24) : aSec(0.22));
                    helG.addColorStop(1.0, 'transparent');
                    ctx.strokeStyle = helG;
                    ctx.lineWidth = Math.max(1.1, bhR * 0.019);
                    ctx.beginPath();
                    const steps = 16;
                    for (let s = 0; s <= steps; s++) {
                        const t = s / steps;
                        const y = yPole + dir * (t * len);
                        const amp = bhR * (0.015 + Math.pow(t, 1.35) * 0.17);
                        const x = Math.sin(t * 10.5 - now * 0.0046 + phaseOff) * amp;
                        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                }

                // Outward-traveling bow-shock plasma waves
                for (let k = 0; k < 2; k++) {
                    const kp = (now * 0.00052 + k * 0.5 + (dir > 0 ? 0.25 : 0)) % 1;
                    const ky = yPole + dir * (bhR * 0.22 + kp * (len - bhR * 0.28));
                    const ka = Math.sin(kp * Math.PI) * 0.52;
                    if (ka <= 0.03) continue;
                    const kw = Math.max(2.0, bhR * (0.06 + kp * 0.15));
                    ctx.globalAlpha = ka;
                    ctx.strokeStyle = cCore;
                    ctx.lineWidth = Math.max(1.2, bhR * 0.022 * (1 - kp * 0.4));
                    ctx.beginPath();
                    ctx.moveTo(-kw, ky);
                    ctx.quadraticCurveTo(0, ky + dir * bhR * 0.08, kw, ky);
                    ctx.stroke();
                }
                ctx.restore();
            }
        };

        drawQuasarJet(-1, bhR * 2.55);
        drawQuasarJet(1, bhR * 1.72);
    }

    // 5. Unified Smooth Stylized Gravitationally-Lensed Upper Dome & Lower Counter-Arch
    // Flared wide horizontally so it merges organically into the sweeping wings (zero waist pinch, zero Saturn bands!)
    // 5a. Upper Lensed Cathedral Dome
    ctx.save();
    const upDomeG = ctx.createRadialGradient(-bhR * 0.10, 0, bhR * 0.94, 0, 0, bhR * 1.62);
    upDomeG.addColorStop(0.0, 'transparent');
    upDomeG.addColorStop(0.06, '#ffffff');
    upDomeG.addColorStop(0.22, aCore(0.92));
    upDomeG.addColorStop(0.46, aPri(0.76));
    upDomeG.addColorStop(0.76, aSec(0.34));
    upDomeG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = upDomeG;
    ctx.beginPath();
    ctx.moveTo(-bhR * 2.20, bhR * 0.06);
    ctx.bezierCurveTo(-bhR * 1.88, -bhR * 1.05, -bhR * 1.05, -bhR * 1.62, 0, -bhR * 1.62);
    ctx.bezierCurveTo(bhR * 1.05, -bhR * 1.62, bhR * 1.88, -bhR * 1.05, bhR * 2.20, bhR * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 5b. Lower Lensed Counter-Arch
    ctx.save();
    const loDomeG = ctx.createRadialGradient(-bhR * 0.08, 0, bhR * 0.94, 0, 0, bhR * 1.44);
    loDomeG.addColorStop(0.0, 'transparent');
    loDomeG.addColorStop(0.06, aCore(0.90));
    loDomeG.addColorStop(0.26, aPri(0.72));
    loDomeG.addColorStop(0.62, aSec(0.32));
    loDomeG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = loDomeG;
    ctx.beginPath();
    ctx.moveTo(-bhR * 1.98, -bhR * 0.04);
    ctx.bezierCurveTo(-bhR * 1.68, bhR * 0.92, -bhR * 0.96, bhR * 1.42, 0, bhR * 1.42);
    ctx.bezierCurveTo(bhR * 0.96, bhR * 1.42, bhR * 1.68, bhR * 0.92, bhR * 1.98, -bhR * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 5c. Stylized Sweeping Relativistic Accretion Disk Wings (Single Smooth Doppler Plasma Sheet!)
    ctx.save();
    const diskRx = bhR * 3.92, diskRy = bhR * 0.56;
    ctx.scale(1.0, diskRy / diskRx);
    const wingBaseG = ctx.createRadialGradient(-bhR * 0.36, 0, bhR * 0.92, 0, 0, diskRx);
    wingBaseG.addColorStop(0.0, '#ffffff');
    wingBaseG.addColorStop(0.14, aCore(0.95));
    wingBaseG.addColorStop(0.34, aPri(0.84));
    wingBaseG.addColorStop(0.64, aSec(0.48));
    wingBaseG.addColorStop(0.86, aTert(0.18));
    wingBaseG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = wingBaseG;
    ctx.beginPath(); ctx.arc(0, 0, diskRx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Back-pass tapered plasma swoosh ribbons swirling behind the black hole
    drawPlasmaSwooshPass(false);

    // 6. Stylized 3D Kerr Event Horizon Void & Crisp Doppler Photon Rim
    // Outer soft photon bloom
    const phBloomG = ctx.createRadialGradient(-bhR * 0.08, 0, bhR * 0.92, 0, 0, bhR * 1.18);
    phBloomG.addColorStop(0.0, 'transparent');
    phBloomG.addColorStop(0.35, aCore(0.82));
    phBloomG.addColorStop(0.65, aPri(0.42));
    phBloomG.addColorStop(1.0, 'transparent');
    ctx.fillStyle = phBloomG;
    ctx.beginPath(); ctx.arc(0, 0, bhR * 1.18, 0, Math.PI * 2); ctx.fill();

    // Deep velvety-black 3D singularity sphere (subtle abyss shading, crisp vector silhouette!)
    const coreAbyssG = ctx.createRadialGradient(bhR * 0.14, -bhR * 0.10, bhR * 0.15, 0, 0, bhR);
    coreAbyssG.addColorStop(0.0, '#000002');
    coreAbyssG.addColorStop(0.78, '#020107');
    coreAbyssG.addColorStop(0.95, '#070314');
    coreAbyssG.addColorStop(1.0, aPri(0.45));
    ctx.fillStyle = coreAbyssG;
    ctx.beginPath();
    ctx.ellipse(bhR * 0.025, 0, bhR * 0.985, bhR * 0.995, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Doppler-Boosted Neon Einstein Photon Ring (Blazing White-Core on Left, Vibrant Primary/Secondary on Right)
    const phRingG = ctx.createLinearGradient(-bhR, 0, bhR, 0);
    phRingG.addColorStop(0.0, '#ffffff');
    phRingG.addColorStop(0.34, cCore);
    phRingG.addColorStop(0.72, cPri);
    phRingG.addColorStop(1.0, cSec);
    ctx.strokeStyle = phRingG;
    ctx.lineWidth = Math.max(2.0, bhR * 0.032);
    ctx.beginPath();
    ctx.ellipse(bhR * 0.025, 0, bhR * 0.992, bhR * 1.00, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting bright caustic glint arcs racing along the photon sphere rim
    if (gfx.transitions) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let c = 0; c < 2; c++) {
            const ca = (now * 0.0022 + c * Math.PI) % (Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.globalAlpha = 0.72;
            ctx.lineWidth = Math.max(1.6, bhR * 0.024);
            ctx.beginPath();
            ctx.ellipse(bhR * 0.025, 0, bhR * 1.00, bhR * 1.008, 0, ca, ca + 0.58);
            ctx.stroke();
        }
        ctx.restore();
    }

    // 7. Stylized 3D Foreground Accretion Disk Bridge (Curved Ribbon Passing IN FRONT of the Black Void!)
    // Leaves both the upper black void and lower black crescent unmistakably clear!
    const brLeftX = -bhR * 3.75, brRightX = bhR * 3.75;
    const brTopY = bhR * 0.14, brBotY = bhR * 0.44;

    // 7a. Soft Outer Colored Foreground Plasma Ribbon
    const brOuterG = ctx.createLinearGradient(brLeftX, 0, brRightX, 0);
    brOuterG.addColorStop(0.00, 'transparent');
    brOuterG.addColorStop(0.14, aTert(0.38));
    brOuterG.addColorStop(0.28, aSec(0.74));
    brOuterG.addColorStop(0.42, aPri(0.95));
    brOuterG.addColorStop(0.50, cCore);
    brOuterG.addColorStop(0.64, aPri(0.88));
    brOuterG.addColorStop(0.80, aSec(0.56));
    brOuterG.addColorStop(0.92, aTert(0.24));
    brOuterG.addColorStop(1.00, 'transparent');

    ctx.fillStyle = brOuterG;
    ctx.beginPath();
    ctx.moveTo(brLeftX, bhR * 0.02);
    ctx.quadraticCurveTo(0, brTopY - bhR * 0.04, brRightX, bhR * 0.02);
    ctx.quadraticCurveTo(0, brBotY + bhR * 0.06, brLeftX, bhR * 0.02);
    ctx.closePath();
    ctx.fill();

    // 7b. Incandescent White-Hot Inner ISCO Plasma Ribbon Gliding Across the Front
    const brCoreG = ctx.createLinearGradient(-bhR * 2.65, 0, bhR * 2.65, 0);
    brCoreG.addColorStop(0.00, 'transparent');
    brCoreG.addColorStop(0.22, aPri(0.80));
    brCoreG.addColorStop(0.38, '#ffffff');
    brCoreG.addColorStop(0.55, cCore);
    brCoreG.addColorStop(0.76, aPri(0.68));
    brCoreG.addColorStop(1.00, 'transparent');

    ctx.fillStyle = brCoreG;
    ctx.beginPath();
    ctx.moveTo(-bhR * 2.65, bhR * 0.04);
    ctx.quadraticCurveTo(0, brTopY + bhR * 0.02, bhR * 2.65, bhR * 0.04);
    ctx.quadraticCurveTo(0, brTopY + bhR * 0.20, -bhR * 2.65, bhR * 0.04);
    ctx.closePath();
    ctx.fill();

    // 7c. Razor-Crisp Animated Leading Plasma Highlight Across the Front Bridge
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = Math.max(1.5, bhR * 0.024);
    ctx.beginPath();
    ctx.moveTo(-bhR * 1.95, bhR * 0.06);
    ctx.quadraticCurveTo(-bhR * 0.15, brTopY + bhR * 0.08, bhR * 1.75, bhR * 0.06);
    ctx.stroke();

    // Front-pass calligraphic plasma swoosh ribbons racing across the front bridge!
    drawPlasmaSwooshPass(true);

    ctx.restore();

    // Pass 2: Front half of tumbling space rocks & falling stars crossing in front of Gargantua!
    renderCapturedDebris(true);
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
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.62, '#fce7f3'); g.addColorStop(1, '#f472b6');
        extra.moonDisc = g;
    } else if (hType === 'dune') {
        const r1 = u * 0.086, cx1 = cx + W * 0.13, cy1 = horizonY - H * 0.20;
        const g1 = ctx.createRadialGradient(cx1 - r1 * 0.15, cy1 - r1 * 0.18, r1 * 0.08, cx1, cy1, r1);
        g1.addColorStop(0, '#fffbeb'); g1.addColorStop(0.45, '#fde047'); g1.addColorStop(0.80, '#f97316'); g1.addColorStop(1, '#b45309');
        extra.duneSun1 = g1;
    }
    cachedBiomeGrads.extra = extra;
    return cachedBiomeGrads;
}

// =========================================================================
// ALL 14 FULL-BUDGET STYLIZED ANIMATED DIMENSIONS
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
        // 14. COSMIC SINGULARITY / EPOCH 250 — STYLIZED GARGANTUA + QUASAR + ROCKS
        // -----------------------------------------------------------------
        if (hType === 'cosmic250') {
            const pal = cosmicPalette || getLiveCosmicPalette(now);
            renderCosmicSingularityScene(W, H, horizonY, now, pal);
            return;
        }

        // -----------------------------------------------------------------
        // 1. CYBER VOID (Synthwave Megacity + Dual Nebula + Searchlights + Spinner Traffic)
        // -----------------------------------------------------------------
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

        // -----------------------------------------------------------------
        // 2. MONSOON GLARE (Rolling Storm Clouds + Forked Lightning + Searchlight Mega-Bridge)
        // -----------------------------------------------------------------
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

        // -----------------------------------------------------------------
        // 3. SOLAR OVERDRIVE (Elevated Star + Rotating Corona Rays + Erupting Prominences + Energy Packets)
        // -----------------------------------------------------------------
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

        // -----------------------------------------------------------------
        // 4. CRYO-SINGULARITY (Full-Budget Silky Flowing Aurora Ribbons + Floating Cryo-Monolith Relic + Crystal Spires + Alpine Range)
        // -----------------------------------------------------------------
        else if (hType === 'cryo') {
            stampGlow(cx, horizonY, W * 0.58, H * 0.17, 'cryo_hor', 'rgba(56,189,248,0.28)', 'rgba(14,165,233,0.07)');

            // 1. Silky Continuous Flowing Aurora Borealis Ribbons (Zero choppy bars!)
            if (showP) {
                const auroraBands = [
                    { baseY: horizonY * 0.25, h: horizonY * 0.24, cBot: 'rgba(0,245,212,0.34)',  cMid: 'rgba(56,189,248,0.16)',  spd: 0.0011, freq: 0.0042, amp: 20 },
                    { baseY: horizonY * 0.36, h: horizonY * 0.22, cBot: 'rgba(56,189,248,0.30)', cMid: 'rgba(167,139,250,0.16)', spd: -0.0009, freq: 0.0056, amp: 17 },
                    { baseY: horizonY * 0.45, h: horizonY * 0.18, cBot: 'rgba(125,211,252,0.24)', cMid: 'rgba(52,211,153,0.12)', spd: 0.0014, freq: 0.0036, amp: 14 }
                ];
                const stepX = Math.max(18, Math.round(W / 36));
                for (let b = 0; b < auroraBands.length; b++) {
                    const ab = auroraBands[b];
                    const ag = ctx.createLinearGradient(0, ab.baseY + ab.amp, 0, Math.max(0, ab.baseY - ab.h));
                    ag.addColorStop(0.0, 'transparent');
                    ag.addColorStop(0.14, ab.cBot);
                    ag.addColorStop(0.55, ab.cMid);
                    ag.addColorStop(1.0, 'transparent');
                    ctx.fillStyle = ag;
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    for (let x = 0; x <= W + stepX; x += stepX) {
                        const y = ab.baseY + Math.sin(x * ab.freq + now * ab.spd + b * 2.1) * ab.amp + Math.cos(x * ab.freq * 1.9 - now * ab.spd * 1.3) * (ab.amp * 0.35);
                        ctx.lineTo(x, y);
                    }
                    ctx.lineTo(W + stepX, 0);
                    ctx.closePath();
                    ctx.fill();

                    // Luminous silky lower rim edge of each aurora wave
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

            // 2. Distant Multi-Point Jagged Glacial Alpine Range
            ctx.fillStyle = 'rgba(10,44,82,0.72)';
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            const farPeaks = [
                [0.06, 0.12], [0.14, 0.19], [0.22, 0.10], [0.31, 0.17], [0.40, 0.08],
                [0.50, 0.13], [0.60, 0.08], [0.69, 0.18], [0.78, 0.11], [0.87, 0.20], [0.95, 0.11]
            ];
            farPeaks.forEach(([fx, fh]) => ctx.lineTo(W * fx, horizonY - H * fh));
            ctx.lineTo(W, horizonY);
            ctx.closePath();
            ctx.fill();

            // 3. Centerpiece: Grand Levitating Cryo-Crystal Monolith Relic + Tilted 3D Orbiting Ice-Shard Rings
            const monY = horizonY - H * 0.215 + Math.sin(now * 0.0022) * 5.5;
            const monH = u * 0.118, monW = u * 0.044;

            // Translucent frost-energy spire beam rising from valley into the relic
            if (showP) {
                const beamG = ctx.createLinearGradient(cx, horizonY, cx, 0);
                beamG.addColorStop(0.0, 'rgba(56,189,248,0.28)');
                beamG.addColorStop(0.45, 'rgba(186,230,253,0.18)');
                beamG.addColorStop(1.0, 'transparent');
                ctx.fillStyle = beamG;
                ctx.beginPath();
                ctx.moveTo(cx - monW * 0.65, horizonY);
                ctx.lineTo(cx - monW * 0.22, 0);
                ctx.lineTo(cx + monW * 0.22, 0);
                ctx.lineTo(cx + monW * 0.65, horizonY);
                ctx.closePath();
                ctx.fill();
            }

            stampGlow(cx, monY, monH * 1.9, monH * 1.5, 'cryo_c', 'rgba(186,230,253,0.44)', 'rgba(56,189,248,0.12)');

            // Helper: Orbiting 3D tilted crystal halo + sharp tumbling frost shards
            const drawCryoRings = (frontPass) => {
                ctx.save();
                ctx.translate(cx, monY);
                const rings = [
                    { rx: monH * 1.32, ry: monH * 0.34, rot: -0.22, spd: 0.0018, col: 'rgba(125,211,252,0.75)', cnt: 6 },
                    { rx: monH * 1.05, ry: monH * 0.28, rot:  0.24, spd: -0.0023, col: 'rgba(167,243,208,0.68)', cnt: 5 }
                ];
                rings.forEach((rg, ri) => {
                    ctx.save();
                    ctx.rotate(rg.rot);
                    ctx.strokeStyle = rg.col;
                    ctx.lineWidth = 1.45;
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

            // Sculpted Multi-Faceted Glowing Cryo-Monolith Crystal (Stylized Sci-Fi Ice Relic)
            ctx.save();
            ctx.translate(cx, monY);
            // Outer crystal body (left shadow facet + right bright sunlit facet)
            ctx.fillStyle = '#082f54';
            ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, -monH);
            ctx.lineTo(monW, -monH * 0.20);
            ctx.lineTo(monW * 0.72, monH * 0.52);
            ctx.lineTo(0, monH);
            ctx.lineTo(-monW * 0.72, monH * 0.52);
            ctx.lineTo(-monW, -monH * 0.20);
            ctx.closePath();
            ctx.fill(); ctx.stroke();

            // Lit crystal facet (right side)
            ctx.fillStyle = 'rgba(186,230,253,0.44)';
            ctx.beginPath();
            ctx.moveTo(0, -monH);
            ctx.lineTo(monW, -monH * 0.20);
            ctx.lineTo(monW * 0.72, monH * 0.52);
            ctx.lineTo(0, monH);
            ctx.lineTo(monW * 0.16, 0);
            ctx.closePath();
            ctx.fill();

            // Inner glowing cryogenic core diamond + central ridge line
            const corePulse = 0.85 + 0.15 * Math.sin(now * 0.005);
            ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.25;
            ctx.beginPath(); ctx.moveTo(0, -monH); ctx.lineTo(0, monH); ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(0, -monH * 0.34 * corePulse);
            ctx.lineTo(monW * 0.34 * corePulse, 0);
            ctx.lineTo(0, monH * 0.34 * corePulse);
            ctx.lineTo(-monW * 0.34 * corePulse, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            drawCryoRings(true);

            // 4. Flanking Translucent Faceted Ice-Crystal Cathedrals (Spire Clusters, NOT Plain Triangles!)
            const crystalClusters = [
                { ox: -0.39, h: 0.155, w: 0.032, tilt: -0.14 },
                { ox: -0.27, h: 0.125, w: 0.026, tilt:  0.10 },
                { ox: -0.17, h: 0.095, w: 0.022, tilt: -0.08 },
                { ox:  0.17, h: 0.095, w: 0.022, tilt:  0.08 },
                { ox:  0.27, h: 0.130, w: 0.026, tilt: -0.10 },
                { ox:  0.39, h: 0.160, w: 0.032, tilt:  0.14 }
            ];
            crystalClusters.forEach((cc, idx) => {
                const bx = cx + cc.ox * W, ch = H * cc.h, cw = W * cc.w;
                ctx.save();
                ctx.translate(bx, horizonY);
                ctx.rotate(cc.tilt);
                // Main crystal spire
                ctx.fillStyle = '#041a34'; ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(-cw, 0); ctx.lineTo(-cw * 0.72, -ch * 0.72); ctx.lineTo(0, -ch);
                ctx.lineTo(cw * 0.72, -ch * 0.72); ctx.lineTo(cw, 0); ctx.closePath();
                ctx.fill(); ctx.stroke();
                // Bright translucent refraction facet
                ctx.fillStyle = 'rgba(186,230,253,0.32)';
                ctx.beginPath();
                ctx.moveTo(0, -ch); ctx.lineTo(cw * 0.72, -ch * 0.72); ctx.lineTo(cw, 0); ctx.lineTo(cw * 0.08, 0); ctx.closePath();
                ctx.fill();
                // Secondary smaller side shard
                const sideDir = idx < 3 ? 1 : -1;
                ctx.fillStyle = '#072a4f'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(sideDir * cw * 0.55, 0); ctx.lineTo(sideDir * cw * 1.45, -ch * 0.56); ctx.lineTo(sideDir * cw * 1.55, 0); ctx.closePath();
                ctx.fill(); ctx.stroke();
                ctx.restore();
            });

            // 5. Drifting Translucent Arctic Mist Waves Gliding Across the Horizon Floor
            for (let m = 0; m < 4; m++) {
                const mx = ((now * (0.025 + m * 0.008) + m * W * 0.31) % (W + 320)) - 160;
                const my = horizonY - 8 - (m % 2) * 14;
                stampGlow(mx, my, W * 0.18, 22, 'cryo_mist', 'rgba(186,230,253,0.16)', 'rgba(56,189,248,0.04)');
            }
        }

        // -----------------------------------------------------------------
        // 5. BIO-LUMINESCENT (Sacred Bioluminescent World-Tree + Glowing Tendrils + Alien Flora — ZERO CIRCLES!)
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
            ctx.lineTo(W, horizonY);
            ctx.closePath();
            ctx.fill();

            for (let sp = 0; sp < 18; sp++) {
                const p = (now * (0.00024 + (sp % 3) * 0.00007) + sp * 0.055) % 1;
                const sx = cx + ((sp * 137) % Math.max(100, W * 0.82)) - W * 0.41 + Math.sin(now * 0.0026 + sp) * 16;
                const sy = horizonY - p * (horizonY * 0.88);
                const aSp = Math.sin(p * Math.PI) * 0.85;
                ctx.fillStyle = sp % 3 === 0 ? `rgba(167,243,208,${aSp})` : (sp % 2 === 0 ? `rgba(74,222,128,${aSp})` : `rgba(0,245,212,${aSp})`);
                ctx.beginPath(); ctx.arc(sx, sy, (1 - p * 0.35) * 2.1, 0, Math.PI * 2); ctx.fill();
            }

            const trunkW = u * 0.028;
            const crownY = treeTopY + treeH * 0.36;

            ctx.fillStyle = '#031e11';
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx - trunkW * 2.35, horizonY);
            ctx.quadraticCurveTo(cx - trunkW * 0.85, horizonY - treeH * 0.16, cx - trunkW * 0.62 + sway * 0.25, crownY + 12);
            ctx.quadraticCurveTo(cx - trunkW * 2.2 + sway * 0.55, crownY - 6, cx - u * 0.105 + sway * 0.75, crownY - 12);
            ctx.lineTo(cx - u * 0.065 + sway * 0.65, crownY - 22);
            ctx.quadraticCurveTo(cx + sway * 0.45, crownY - 10, cx + u * 0.065 + sway * 0.65, crownY - 22);
            ctx.lineTo(cx + u * 0.105 + sway * 0.75, crownY - 12);
            ctx.quadraticCurveTo(cx + trunkW * 2.2 + sway * 0.55, crownY - 6, cx + trunkW * 0.62 + sway * 0.25, crownY + 12);
            ctx.quadraticCurveTo(cx + trunkW * 0.85, horizonY - treeH * 0.16, cx + trunkW * 2.35, horizonY);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            for (let v = -1; v <= 1; v++) {
                const vx0 = cx + v * trunkW * 0.72;
                const vx1 = cx + v * trunkW * 0.32 + sway * 0.32;
                ctx.strokeStyle = v === 0 ? 'rgba(0,245,212,0.75)' : 'rgba(74,222,128,0.52)';
                ctx.lineWidth = v === 0 ? 1.6 : 1.15;
                ctx.beginPath();
                ctx.moveTo(vx0, horizonY - 2);
                ctx.quadraticCurveTo(cx + v * trunkW * 0.2, horizonY - treeH * 0.34, vx1, crownY);
                ctx.stroke();

                const pulseT = (now * 0.00052 + (v + 1) * 0.33) % 1;
                const px = vx0 + (vx1 - vx0) * pulseT;
                const py = (horizonY - 2) + (crownY - (horizonY - 2)) * pulseT;
                ctx.fillStyle = '#a7f3d0';
                ctx.beginPath(); ctx.arc(px, py, 2.0, 0, Math.PI * 2); ctx.fill();
            }

            const tendrilCnt = 16;
            const canopySpan = u * 0.22;
            for (let t = 0; t < tendrilCnt; t++) {
                const frac = (t / (tendrilCnt - 1)) * 2 - 1;
                const archLift = (1 - frac * frac) * (treeH * 0.24);
                const tx = cx + frac * canopySpan + sway * (0.75 + Math.abs(frac) * 0.2);
                const ty = crownY + 8 - archLift;
                const tLen = treeH * (0.28 + (1 - Math.abs(frac)) * 0.24) + Math.sin(now * 0.0028 + t * 1.4) * 5;
                const tipSway = Math.sin(now * 0.0026 + t * 0.85) * 7.5;

                const tg = ctx.createLinearGradient(tx, ty, tx + tipSway, ty + tLen);
                tg.addColorStop(0.0, 'rgba(74,222,128,0.58)');
                tg.addColorStop(0.65, 'rgba(0,245,212,0.75)');
                tg.addColorStop(1.0, 'rgba(167,243,208,0.12)');
                ctx.strokeStyle = tg;
                ctx.lineWidth = t % 3 === 0 ? 1.5 : 1.05;
                ctx.beginPath();
                ctx.moveTo(tx, ty);
                ctx.quadraticCurveTo(tx + tipSway * 0.45, ty + tLen * 0.55, tx + tipSway, ty + tLen);
                ctx.stroke();

                ctx.fillStyle = t % 2 === 0 ? '#5eead4' : '#bbf7d0';
                ctx.beginPath(); ctx.arc(tx + tipSway, ty + tLen, 1.45, 0, Math.PI * 2); ctx.fill();
            }

            const canopyClusters = [
                { ox: -0.145, oy: 0.01,   rx: 0.115, ry: 0.048, fill: '#042716', rim: '#22c55e' },
                { ox:  0.145, oy: 0.01,   rx: 0.115, ry: 0.048, fill: '#042716', rim: '#22c55e' },
                { ox: -0.078, oy: -0.048, rx: 0.128, ry: 0.056, fill: '#05351e', rim: '#4ade80' },
                { ox:  0.078, oy: -0.048, rx: 0.128, ry: 0.056, fill: '#05351e', rim: '#4ade80' },
                { ox:  0.000, oy: -0.088, rx: 0.148, ry: 0.064, fill: '#064527', rim: '#5eead4' }
            ];
            for (let c = 0; c < canopyClusters.length; c++) {
                const cl = canopyClusters[c];
                const clx = cx + cl.ox * u + sway * (0.85 + c * 0.05);
                const cly = crownY + cl.oy * u;
                const rx = cl.rx * u, ry = cl.ry * u;

                ctx.fillStyle = cl.fill;
                ctx.strokeStyle = cl.rim;
                ctx.lineWidth = 1.65;
                ctx.beginPath();
                ctx.moveTo(clx - rx, cly + ry * 0.25);
                ctx.quadraticCurveTo(clx - rx * 0.55, cly - ry * 1.15, clx, cly - ry * 1.25);
                ctx.quadraticCurveTo(clx + rx * 0.55, cly - ry * 1.15, clx + rx, cly + ry * 0.25);
                ctx.quadraticCurveTo(clx, cly - ry * 0.12, clx - rx, cly + ry * 0.25);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }

            [-0.38, -0.24, 0.24, 0.38].forEach((ox, i) => {
                const mSway = Math.sin(now * 0.0022 + i * 1.3) * 4.8;
                const baseX = cx + ox * W, mx = baseX + mSway;
                const stemH = H * (i % 2 === 0 ? 0.095 : 0.138);
                const capW = u * (i % 2 === 0 ? 0.048 : 0.064);
                const capH = capW * 0.52;
                const topY = horizonY - stemH;

                stampGlow(mx, topY + 2, capW * 1.5, capH * 1.6, 'bio_mush', 'rgba(0,245,212,0.22)', 'rgba(34,197,94,0.06)');

                ctx.fillStyle = '#041f12'; ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(baseX - 6.5, horizonY);
                ctx.quadraticCurveTo(mx - 2.5, horizonY - stemH * 0.5, mx - 3.6, topY + 2);
                ctx.lineTo(mx + 3.6, topY + 2);
                ctx.quadraticCurveTo(mx + 2.5, horizonY - stemH * 0.5, baseX + 6.5, horizonY);
                ctx.closePath(); ctx.fill(); ctx.stroke();

                const glowPulse = 0.5 + 0.5 * Math.sin(now * 0.0038 + i * 1.7);
                ctx.fillStyle = '#053920';
                ctx.strokeStyle = glowPulse > 0.5 ? '#5eead4' : '#4ade80';
                ctx.lineWidth = 1.85;
                ctx.beginPath();
                ctx.moveTo(mx - capW, topY + 4);
                ctx.quadraticCurveTo(mx - capW * 0.72, topY - capH * 1.15, mx, topY - capH * 1.22);
                ctx.quadraticCurveTo(mx + capW * 0.72, topY - capH * 1.15, mx + capW, topY + 4);
                ctx.quadraticCurveTo(mx, topY - 4, mx - capW, topY + 4);
                ctx.closePath();
                ctx.fill(); ctx.stroke();

                ctx.fillStyle = 'rgba(167,243,208,0.68)';
                ctx.beginPath();
                ctx.ellipse(mx - capW * 0.34, topY - capH * 0.45, capW * 0.11, capH * 0.11, -0.3, 0, Math.PI * 2);
                ctx.ellipse(mx + capW * 0.28, topY - capH * 0.56, capW * 0.09, capH * 0.09, 0.3, 0, Math.PI * 2);
                ctx.ellipse(mx, topY - capH * 0.78, capW * 0.08, capH * 0.07, 0, 0, Math.PI * 2);
                ctx.fill();

                for (let g = -2; g <= 2; g++) {
                    const fx = mx + g * (capW * 0.32);
                    const fLen = 11 + Math.sin(now * 0.0042 + i + g) * 4.5;
                    ctx.strokeStyle = 'rgba(0,245,212,0.58)'; ctx.lineWidth = 1.05;
                    ctx.beginPath(); ctx.moveTo(fx, topY + 2); ctx.lineTo(fx + mSway * 0.45, topY + 2 + fLen); ctx.stroke();
                }
            });
        }

        // -----------------------------------------------------------------
        // 6. CRIMSON ECLIPSE (Curved Coronal Streamers + Prominences + Anamorphic Diamond Ring + Obsidian Spires)
        // -----------------------------------------------------------------
        else if (hType === 'eclipse') {
            const r = u * 0.104, ecy = horizonY - r * 1.56;

            stampGlow(cx, horizonY, W * 0.56, H * 0.16, 'ecl_hor', 'rgba(225,29,72,0.30)', 'rgba(136,19,55,0.08)');
            stampGlow(cx, ecy, r * 3.4, r * 3.0, 'ecl_cor', 'rgba(244,63,94,0.48)', 'rgba(190,18,60,0.12)');

            ctx.save();
            ctx.translate(cx, ecy);
            const streamerCnt = 10;
            for (let s = 0; s < streamerCnt; s++) {
                const baseA = (s / streamerCnt) * Math.PI * 2 + now * 0.00028 * (s % 2 === 0 ? 1 : -0.7);
                const swayA = Math.sin(now * 0.0018 + s * 1.9) * 0.12;
                const len = r * (1.85 + (s % 3) * 0.42 + Math.sin(now * 0.0026 + s) * 0.18);
                const halfSpread = 0.20 + (s % 2) * 0.08;

                const aL = baseA - halfSpread, aR = baseA + halfSpread, aTip = baseA + swayA;
                const x1 = Math.cos(aL) * r * 0.94, y1 = Math.sin(aL) * r * 0.94;
                const x2 = Math.cos(aR) * r * 0.94, y2 = Math.sin(aR) * r * 0.94;
                const xt = Math.cos(aTip) * len, yt = Math.sin(aTip) * len;
                const xm = Math.cos(baseA + swayA * 0.45) * (r * 1.32), ym = Math.sin(baseA + swayA * 0.45) * (r * 1.32);

                const sg = ctx.createLinearGradient(xm * 0.72, ym * 0.72, xt, yt);
                sg.addColorStop(0.0, s % 2 === 0 ? 'rgba(253,164,175,0.46)' : 'rgba(244,63,94,0.38)');
                sg.addColorStop(0.45, 'rgba(225,29,72,0.18)');
                sg.addColorStop(1.0, 'transparent');
                ctx.fillStyle = sg;
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.quadraticCurveTo(xm, ym, xt, yt);
                ctx.quadraticCurveTo(xm, ym, x2, y2);
                ctx.closePath();
                ctx.fill();
            }

            for (let p = 0; p < 5; p++) {
                const pa = (p / 5) * Math.PI * 2 - now * 0.0005 + 0.4;
                const archR = r * (1.18 + Math.sin(now * 0.0038 + p * 2.2) * 0.07);
                const a1 = pa - 0.18, a2 = pa + 0.18;
                ctx.strokeStyle = p % 2 === 0 ? 'rgba(251,113,133,0.82)' : 'rgba(254,205,211,0.68)';
                ctx.lineWidth = 2.0;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a1) * r * 0.98, Math.sin(a1) * r * 0.98);
                ctx.quadraticCurveTo(Math.cos(pa) * archR, Math.sin(pa) * archR, Math.cos(a2) * r * 0.98, Math.sin(a2) * r * 0.98);
                ctx.stroke();
            }
            ctx.restore();

            const rimG = ctx.createRadialGradient(cx, ecy, r * 0.92, cx, ecy, r * 1.24);
            rimG.addColorStop(0.0, '#040002');
            rimG.addColorStop(0.32, '#ffe4e6');
            rimG.addColorStop(0.55, 'rgba(244,63,94,0.75)');
            rimG.addColorStop(1.0, 'transparent');
            ctx.fillStyle = rimG;
            ctx.beginPath(); ctx.arc(cx, ecy, r * 1.24, 0, Math.PI * 2); ctx.fill();

            ctx.fillStyle = '#040002';
            ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.arc(cx, ecy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

            const dAng = -0.78 + Math.sin(now * 0.0011) * 0.34;
            const dx = cx + Math.cos(dAng) * r, dy = ecy + Math.sin(dAng) * r;
            const flarePulse = 0.88 + 0.12 * Math.sin(now * 0.007);

            const streakW = r * 2.4 * flarePulse;
            const anamG = ctx.createLinearGradient(dx - streakW, dy, dx + streakW, dy);
            anamG.addColorStop(0.0, 'transparent');
            anamG.addColorStop(0.35, 'rgba(244,63,94,0.35)');
            anamG.addColorStop(0.50, 'rgba(255,255,255,0.92)');
            anamG.addColorStop(0.65, 'rgba(244,63,94,0.35)');
            anamG.addColorStop(1.0, 'transparent');
            ctx.fillStyle = anamG;
            ctx.fillRect(dx - streakW, dy - 1.5, streakW * 2, 3.0);

            stampGlow(dx, dy, 28 * flarePulse, 28 * flarePulse, 'ecl_dia', 'rgba(255,255,255,0.96)', 'rgba(251,113,133,0.40)');
            ctx.strokeStyle = '#fff1f2'; ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(dx - 20 * flarePulse, dy); ctx.lineTo(dx + 20 * flarePulse, dy);
            ctx.moveTo(dx, dy - 20 * flarePulse); ctx.lineTo(dx, dy + 20 * flarePulse);
            ctx.stroke();

            [-0.14, 0.14, -0.26].forEach((off, idx) => {
                const ba = dAng + off;
                const bx = cx + Math.cos(ba) * r, by = ecy + Math.sin(ba) * r;
                const bA = 0.55 + 0.45 * Math.sin(now * 0.011 + idx * 2.1);
                ctx.fillStyle = `rgba(255,241,242,${bA})`;
                ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, Math.PI * 2); ctx.fill();
            });

            ctx.fillStyle = '#140308';
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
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
                    const ex = sx + Math.sin(now * 0.004 + s + e * 3) * 6;
                    const ey = (horizonY - sh) - ep * 38;
                    ctx.fillStyle = `rgba(253,164,175,${(1 - ep) * 0.85})`;
                    ctx.beginPath(); ctx.arc(ex, ey, 1.8 * (1 - ep * 0.4), 0, Math.PI * 2); ctx.fill();
                }
            }
        }

        // -----------------------------------------------------------------
        // 7. TACHYON STORM (Volumetric Chronosphere + Segmented Tech Rings + Multi-Branch Plasma Lightning)
        // -----------------------------------------------------------------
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

        // -----------------------------------------------------------------
        // 8. DUNE MIRAGE 2077 (Full-Budget Binary Suns + 3-Layer Sunlit Dunes + 2077 Cyber-Arcology Mega-Pyramids + Hover-Skiff Squadron)
        // -----------------------------------------------------------------
        else if (hType === 'dune') {
            // Blazing golden desert horizon atmosphere & drifting sandstorm cloud bands
            stampGlow(cx, horizonY, W * 0.68, H * 0.22, 'dune_h', 'rgba(245,158,11,0.38)', 'rgba(180,83,9,0.09)');
            for (let cl = 0; cl < 4; cl++) {
                const clx = ((now * (0.014 + cl * 0.004) + cl * W * 0.34) % (W + 360)) - 180;
                const cly = horizonY * (0.20 + (cl % 3) * 0.14);
                stampGlow(clx, cly, W * 0.22, H * 0.045, 'dune_cld', 'rgba(251,146,60,0.16)', 'rgba(180,83,9,0.04)');
            }

            // Binary Desert Suns (Primary Shimmering Amber Sun + Orbiting White-Gold Companion)
            const orbitA = now * 0.00085;
            const sx1 = cx + W * 0.13, sy1 = horizonY - H * 0.20, r1 = u * 0.086;
            const sx2 = cx - W * 0.13 + Math.cos(orbitA) * 16, sy2 = horizonY - H * 0.26 + Math.sin(orbitA) * 7, r2 = u * 0.040;

            stampGlow(sx1, sy1, r1 * 3.1, r1 * 2.9, 'dune_s1', 'rgba(251,146,60,0.52)', 'rgba(245,158,11,0.14)');
            stampGlow(sx2, sy2, r2 * 3.0, r2 * 3.0, 'dune_s2', 'rgba(254,240,138,0.58)', 'rgba(251,191,36,0.15)');

            // Subtle solar atmospheric halo ring around Primary Sun
            ctx.strokeStyle = 'rgba(253,224,71,0.22)'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(sx1, sy1, r1 * 1.45, 0, Math.PI * 2); ctx.stroke();

            // Primary Sun with Subtle Animated Desert Heat-Mirage Shimmer Cuts
            ctx.save();
            ctx.beginPath(); ctx.arc(sx1, sy1, r1, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = extra.duneSun1 || '#f97316';
            ctx.fillRect(sx1 - r1, sy1 - r1, r1 * 2, r1 * 2);
            const heatShift = (now * 0.010) % (r1 * 0.20);
            ctx.fillStyle = 'rgba(70,32,9,0.58)';
            for (let s = 0; s < 4; s++) {
                const hy = sy1 + r1 * 0.22 + s * (r1 * 0.20) - heatShift * 0.5;
                ctx.fillRect(sx1 - r1, hy, r1 * 2, 1.5 + s * 0.5);
            }
            ctx.restore();

            ctx.fillStyle = '#fef9c3'; ctx.beginPath(); ctx.arc(sx2, sy2, r2, 0, Math.PI * 2); ctx.fill();

            // Far Layer Sculpted Desert Sand Dunes (Warm Sienna Silhouette)
            ctx.fillStyle = '#3c1806';
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            ctx.quadraticCurveTo(W * 0.16, horizonY - H * 0.088, W * 0.36, horizonY - H * 0.042);
            ctx.quadraticCurveTo(W * 0.58, horizonY - H * 0.095, W * 0.80, horizonY - H * 0.045);
            ctx.quadraticCurveTo(W * 0.92, horizonY - H * 0.072, W, horizonY - H * 0.032);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            // Mid Layer Sweeping Sand Dunes with Sunlit Golden Crest Rim
            ctx.fillStyle = '#250e03';
            ctx.beginPath();
            ctx.moveTo(0, horizonY - H * 0.015);
            ctx.quadraticCurveTo(W * 0.24, horizonY - H * 0.068, W * 0.48, horizonY - H * 0.025);
            ctx.quadraticCurveTo(W * 0.74, horizonY - H * 0.074, W, horizonY - H * 0.022);
            ctx.lineTo(W, horizonY); ctx.lineTo(0, horizonY); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(251,191,36,0.42)'; ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(0, horizonY - H * 0.015);
            ctx.quadraticCurveTo(W * 0.24, horizonY - H * 0.068, W * 0.48, horizonY - H * 0.025);
            ctx.quadraticCurveTo(W * 0.74, horizonY - H * 0.074, W, horizonY - H * 0.022);
            ctx.stroke();

            // Monumental 2077 Stepped Cyber-Arcology Mega-Pyramids (Left, Grand Center, Right)
            const pyramids = [
                { ox: -0.27, pwR: 0.115, phR: 0.115, isMain: false },
                { ox:  0.27, pwR: 0.115, phR: 0.115, isMain: false },
                { ox:  0.00, pwR: 0.175, phR: 0.172, isMain: true  }
            ];
            pyramids.forEach((py, idx) => {
                const px = cx + py.ox * W, pw = W * py.pwR, ph = H * py.phR;
                const hover = Math.sin(now * 0.0032 + idx * 1.4) * (py.isMain ? 5.5 : 4.0);
                const peakY = horizonY - ph;
                const capCutY = horizonY - ph * 0.80;

                // Subtle vertical atmospheric beacon rising from the levitating capstone
                if (showP) {
                    const bW = py.isMain ? 12 : 7;
                    const bg = ctx.createLinearGradient(px, capCutY, px, 0);
                    bg.addColorStop(0.0, py.isMain ? 'rgba(253,224,71,0.28)' : 'rgba(251,146,60,0.18)');
                    bg.addColorStop(0.5, 'rgba(245,158,11,0.06)');
                    bg.addColorStop(1.0, 'transparent');
                    ctx.fillStyle = bg;
                    ctx.beginPath(); ctx.moveTo(px - bW * 0.5, capCutY); ctx.lineTo(px - bW * 1.6, 0); ctx.lineTo(px + bW * 1.6, 0); ctx.lineTo(px + bW * 0.5, capCutY); ctx.closePath(); ctx.fill();
                }

                // Truncated main pyramid body (deep obsidian-bronze shadow face + sunlit copper-gold face)
                const topHalfW = pw * 0.20;
                ctx.fillStyle = '#140802'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.45;
                ctx.beginPath();
                ctx.moveTo(px - pw, horizonY);
                ctx.lineTo(px - topHalfW, capCutY);
                ctx.lineTo(px + topHalfW * 0.85, capCutY);
                ctx.lineTo(px + pw * 0.86, horizonY);
                ctx.closePath();
                ctx.fill(); ctx.stroke();

                // Sunlit right architectural face
                ctx.fillStyle = '#2d1404';
                ctx.beginPath();
                ctx.moveTo(px + pw * 0.06, horizonY);
                ctx.lineTo(px + topHalfW * 0.12, capCutY);
                ctx.lineTo(px + topHalfW * 0.85, capCutY);
                ctx.lineTo(px + pw * 0.86, horizonY);
                ctx.closePath();
                ctx.fill();

                // Glowing horizontal 2077 cyber-terrace strips & central energy conduit up the face
                const tiers = py.isMain ? 5 : 3;
                for (let t = 1; t <= tiers; t++) {
                    const frac = t / (tiers + 1);
                    const ty = horizonY - ph * 0.78 * frac;
                    const halfSpan = pw * (1 - frac * 0.78);
                    const litA = 0.32 + 0.28 * Math.sin(now * 0.004 + t * 0.9 + idx);
                    ctx.strokeStyle = `rgba(253,224,71,${litA})`;
                    ctx.lineWidth = py.isMain ? 1.5 : 1.1;
                    ctx.beginPath(); ctx.moveTo(px - halfSpan * 0.86, ty); ctx.lineTo(px + halfSpan * 0.74, ty); ctx.stroke();
                }
                // Central glowing energy conduit
                ctx.strokeStyle = 'rgba(0,245,212,0.52)'; ctx.lineWidth = py.isMain ? 2.0 : 1.2;
                ctx.beginPath(); ctx.moveTo(px + pw * 0.04, horizonY); ctx.lineTo(px + topHalfW * 0.10, capCutY); ctx.stroke();

                // Blazing glowing energy core floating in the gap beneath the levitating capstone
                stampGlow(px, capCutY - 3 - hover * 0.45, py.isMain ? 22 : 14, py.isMain ? 12 : 8, 'dune_cap', 'rgba(254,240,138,0.88)', 'rgba(249,115,22,0.22)');
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.ellipse(px, capCutY - 2 - hover * 0.35, topHalfW * 0.48, 2.4, 0, 0, Math.PI * 2); ctx.fill();

                // Levitating Golden Apex Capstone
                ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#fef9c3'; ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(px - topHalfW * 0.92, capCutY - 6 - hover);
                ctx.lineTo(px, peakY - 6 - hover);
                ctx.lineTo(px + topHalfW * 0.78, capCutY - 6 - hover);
                ctx.closePath();
                ctx.fill(); ctx.stroke();
            });

            // Foreground Dark Sand Crest Framing the Valley Floor
            ctx.fillStyle = '#140601';
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            ctx.quadraticCurveTo(W * 0.18, horizonY - H * 0.032, W * 0.38, horizonY - H * 0.008);
            ctx.lineTo(W * 0.62, horizonY - H * 0.008);
            ctx.quadraticCurveTo(W * 0.82, horizonY - H * 0.034, W, horizonY - H * 0.005);
            ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill();

            // Animated Desert Hover-Skiff Squadron Gliding in Formation with Turquoise-Gold Thrusters
            for (let d = 0; d < 4; d++) {
                const dir = d % 2 === 0 ? 1 : -1;
                const dx = ((now * (0.052 + d * 0.011) * dir + d * 290) % (W + 120) + (W + 120)) % (W + 120) - 60;
                const dy = horizonY - H * (0.065 + d * 0.028) + Math.sin(now * 0.0035 + d * 2.1) * 3.5;
                // Glowing plasma wake ribbon
                const wakeL = 28 * dir;
                const wg = ctx.createLinearGradient(dx, dy, dx - wakeL, dy);
                wg.addColorStop(0.0, 'rgba(254,240,138,0.82)');
                wg.addColorStop(0.45, 'rgba(0,245,212,0.42)');
                wg.addColorStop(1.0, 'transparent');
                ctx.strokeStyle = wg; ctx.lineWidth = 2.0;
                ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - wakeL, dy); ctx.stroke();
                // Sleek chevron skiff silhouette
                ctx.fillStyle = '#1f0b02'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(dx + 6 * dir, dy);
                ctx.lineTo(dx - 5 * dir, dy - 2.8);
                ctx.lineTo(dx - 3 * dir, dy);
                ctx.lineTo(dx - 5 * dir, dy + 2.8);
                ctx.closePath(); ctx.fill(); ctx.stroke();
            }

            // Sweeping Translucent Golden Sand-Wind Streams Gliding Over the Dunes
            for (let w = 0; w < 3; w++) {
                const wx = ((now * (0.095 + w * 0.025) + w * W * 0.42) % (W + 280)) - 140;
                const wy = horizonY - H * (0.02 + w * 0.022);
                const swG = ctx.createLinearGradient(wx - 90, wy, wx + 90, wy);
                swG.addColorStop(0, 'transparent');
                swG.addColorStop(0.5, 'rgba(253,224,71,0.22)');
                swG.addColorStop(1, 'transparent');
                ctx.strokeStyle = swG; ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.moveTo(wx - 90, wy);
                ctx.quadraticCurveTo(wx, wy - 7 + Math.sin(now * 0.004 + w) * 4, wx + 90, wy + 2);
                ctx.stroke();
            }
        }

        // -----------------------------------------------------------------
        // 9. NEO-TOKYO SAKURA (Moon + Cyber-Tokyo Skyline + Dual Shinkansen + Pagoda & Torii + Lush Sakura)
        // -----------------------------------------------------------------
        else if (hType === 'sakura') {
            const mr = u * 0.092, mcy = horizonY - H * 0.25;
            stampGlow(cx, horizonY, W * 0.58, H * 0.18, 'sak_hor', 'rgba(236,72,153,0.28)', 'rgba(134,25,143,0.08)');
            stampGlow(cx, mcy, mr * 3.1, mr * 3.0, 'sak_mn', 'rgba(251,207,232,0.42)', 'rgba(244,114,182,0.12)');

            ctx.strokeStyle = 'rgba(251,207,232,0.22)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(cx, mcy, mr * 1.42, 0, Math.PI * 2); ctx.stroke();

            ctx.fillStyle = extra.moonDisc || '#fdf2f8';
            ctx.beginPath(); ctx.arc(cx, mcy, mr, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(219,39,119,0.12)';
            ctx.beginPath();
            ctx.arc(cx - mr * 0.28, mcy - mr * 0.18, mr * 0.22, 0, Math.PI * 2);
            ctx.arc(cx + mr * 0.30, mcy + mr * 0.20, mr * 0.28, 0, Math.PI * 2);
            ctx.arc(cx + mr * 0.12, mcy - mr * 0.36, mr * 0.14, 0, Math.PI * 2);
            ctx.fill();

            for (let c = 0; c < 4; c++) {
                const clx = cx + Math.sin(now * (0.00038 + c * 0.00008) + c * 1.8) * (mr * 1.65);
                const cly = mcy + (c - 1.5) * (mr * 0.38);
                const clw = mr * (0.95 + (c % 2) * 0.40), clh = mr * 0.17;
                ctx.fillStyle = 'rgba(26,9,42,0.52)';
                ctx.beginPath(); ctx.ellipse(clx, cly, clw, clh, 0, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = 'rgba(251,207,232,0.44)'; ctx.lineWidth = 1.0;
                ctx.beginPath(); ctx.ellipse(clx, cly, clw, clh, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
            }

            const tokyoTowers = [-0.44, -0.37, -0.31, -0.22, 0.22, 0.31, 0.38, 0.44];
            tokyoTowers.forEach((ox, idx) => {
                const tx = cx + ox * W, tw = Math.max(12, W * 0.022), th = H * (0.065 + ((idx * 37) % 5) * 0.018);
                ctx.fillStyle = '#0e0518'; ctx.strokeStyle = 'rgba(244,114,182,0.34)'; ctx.lineWidth = 1;
                ctx.fillRect(tx - tw * 0.5, horizonY - th, tw, th);
                ctx.strokeRect(tx - tw * 0.5, horizonY - th, tw, th);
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
            for (let p = 0; p < W; p += 46) { ctx.fillStyle = '#12061c'; ctx.fillRect(p, viaY + 6, 3.5, 5); }

            const t1X = ((now * 0.165) % (W + 320)) - 160;
            const t1G = ctx.createLinearGradient(t1X - 115, viaY, t1X + 20, viaY);
            t1G.addColorStop(0, 'transparent'); t1G.addColorStop(0.55, 'rgba(244,114,182,0.80)'); t1G.addColorStop(1, '#ffffff');
            ctx.fillStyle = t1G; ctx.fillRect(t1X - 115, viaY - 0.5, 130, 3.0);
            for (let w = 0; w < 7; w++) { ctx.fillStyle = '#fef08a'; ctx.fillRect(t1X - 10 - w * 11, viaY + 0.3, 6.5, 1.4); }

            const t2X = W + 160 - ((now * 0.135 + 420) % (W + 320));
            const t2G = ctx.createLinearGradient(t2X + 100, viaY + 2, t2X - 18, viaY + 2);
            t2G.addColorStop(0, 'transparent'); t2G.addColorStop(0.55, 'rgba(56,189,248,0.75)'); t2G.addColorStop(1, '#ffffff');
            ctx.fillStyle = t2G; ctx.fillRect(t2X - 18, viaY + 1.5, 118, 2.5);

            for (let l = 0; l < 11; l++) {
                const p = (now * (0.00013 + (l % 3) * 0.00004) + l * 0.091) % 1;
                const lx = cx + Math.sin(now * 0.0011 + l * 1.9) * (W * 0.38);
                const ly = horizonY - 14 - p * (H * 0.31);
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
                ctx.beginPath();
                ctx.moveTo(px - tw * 0.85, ty - 2);
                ctx.quadraticCurveTo(px - tw * 0.45, ty + 2.5, px, ty);
                ctx.quadraticCurveTo(px + tw * 0.45, ty + 2.5, px + tw * 0.85, ty - 2);
                ctx.stroke();
                const winA = 0.58 + 0.42 * Math.sin(now * 0.0055 + t * 1.8);
                ctx.fillStyle = `rgba(254,240,138,${winA})`;
                ctx.fillRect(px - 3, ty + 2.2, 6, 3.6);
            }

            const tx = cx + W * 0.275;
            stampGlow(tx, horizonY - 18, 22, 22, 'sak_tor', 'rgba(244,114,182,0.46)', 'rgba(192,132,252,0.14)');
            ctx.fillStyle = '#ec4899';
            ctx.fillRect(tx - 15, horizonY - 35, 4.2, 35); ctx.fillRect(tx + 10.8, horizonY - 35, 4.2, 35);
            ctx.fillRect(tx - 18, horizonY - 24, 36, 3.2);
            ctx.beginPath();
            ctx.moveTo(tx - 25, horizonY - 38);
            ctx.quadraticCurveTo(tx, horizonY - 32, tx + 25, horizonY - 38);
            ctx.lineTo(tx + 23, horizonY - 33);
            ctx.quadraticCurveTo(tx, horizonY - 28, tx - 23, horizonY - 33);
            ctx.closePath(); ctx.fill();
            const lantSway = Math.sin(now * 0.0032) * 2.5;
            ctx.strokeStyle = '#f9a8d4'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(tx, horizonY - 24); ctx.lineTo(tx + lantSway, horizonY - 16); ctx.stroke();
            stampGlow(tx + lantSway, horizonY - 14, 9, 9, 'sak_tl', 'rgba(254,240,138,0.82)', 'rgba(244,114,182,0.22)');
            ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.roundRect(tx + lantSway - 2.4, horizonY - 17, 4.8, 6.2, 1.8); ctx.fill();

            [-1, 1].forEach(side => {
                const sway = Math.sin(now * 0.0022 + side) * 7.5;
                const bx = side < 0 ? W * 0.03 : W * 0.97;
                ctx.strokeStyle = '#240a33'; ctx.lineWidth = 4.0;
                ctx.beginPath();
                ctx.moveTo(bx, horizonY);
                ctx.quadraticCurveTo(bx - side * 14, horizonY - 40, bx - side * (48 + sway), horizonY - 72 + sway * 0.4);
                ctx.moveTo(bx - side * 18, horizonY - 44);
                ctx.quadraticCurveTo(bx - side * 38, horizonY - 48, bx - side * (64 + sway * 1.1), horizonY - 42 + sway * 0.3);
                ctx.stroke();

                const blooms = [
                    [20, 48, 13], [36, 62, 14], [52, 72, 12], [44, 46, 11], [62, 42, 10]
                ];
                blooms.forEach(([oxB, oyB, radB], b) => {
                    const cxB = bx - side * (oxB + sway * (0.4 + b * 0.14));
                    const cyB = horizonY - oyB + Math.cos(now * 0.0028 + b + side) * 3;
                    stampGlow(cxB, cyB, radB * 1.7, radB * 1.2, 'sak_blm', 'rgba(244,114,182,0.52)', 'rgba(251,207,232,0.16)');
                    ctx.fillStyle = b % 2 === 0 ? 'rgba(252,231,243,0.82)' : 'rgba(244,114,182,0.78)';
                    ctx.beginPath(); ctx.ellipse(cxB, cyB, radB, radB * 0.65, side * 0.18, 0, Math.PI * 2); ctx.fill();
                });
            });
        }

        // -----------------------------------------------------------------
        // 10. MATRIX KERNEL (Cascading Code Rain + 3D Rotating Hypercube Tesseract + Uplink Lasers)
        // -----------------------------------------------------------------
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

        // -----------------------------------------------------------------
        // 11. SATURN ORBIT (Volumetric Multi-Band Rings + Cassini Gap + Smooth Terminator)
        // -----------------------------------------------------------------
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

        // -----------------------------------------------------------------
        // 12. MAGMA CALDERA (Volcanic Ash Plumes + Churning Lava Fountain + Flowing Lava Pulses + Bombs)
        // -----------------------------------------------------------------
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

        // -----------------------------------------------------------------
        // 13. ASTRAL MONOLITH (Cohesive Platinum-Silver Armillary Sphere + Rising Rune Pulses)
        // -----------------------------------------------------------------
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
    } finally {
        ctx.restore();
    }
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
