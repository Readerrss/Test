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
