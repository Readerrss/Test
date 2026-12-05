(() => {
'use strict';

const RS = window.RS;
const { C, BIOME_THEMES, DEFAULT_VEHICLE_CUST, REAL_LIFE_HAZARD_DIMS, ctx, rCtx, radarCanvas, garageCanvas, gCtx } = RS;
const { colorWithAlpha, getSkinChromaPalette, getEpochProgressRatio, projectX, projectY, getRigidPerspectiveScale, setTextCached, setWidthCached } = RS.util;

let radarAngle = Math.PI, lastRenderNow = performance.now();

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
// HYPER-ROADSTER CHASSIS (1:1 GARAGE & IN-GAME TWIN VOLUMETRIC FENDER HEADLIGHTS!)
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

    // Bottom Ground Under-Ring ("down circle ok")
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

    // TWIN 3D VOLUMETRIC FENDER HEADLIGHT BEAMS (1:1 identical shader in Garage & In-Game!)
    const hlX = lHoodX - hoodHalfW + 4.5;
    const hrX = lHoodX + hoodHalfW - 4.5;
    const hlY = roofTopY + 3.2;
    const beamLen = isGarageMode ? (isBoosting ? 46 : 40) : (isBoosting ? 66 : 54);
    const beamFarY = roofTopY - beamLen;
    const beamAimX = lHoodX * 2.2;
    const beamTint = chroma.isAllInOne ? chroma.primaryGlow : (cust.empColor || cust.bodySecondary || '#38bdf8');
    const sheenBoost = gfx.reflections ? 1.22 : 1.0;

    tCtx.save();
    const beamGrad = tCtx.createLinearGradient(lHoodX, hlY, lHoodX + beamAimX, beamFarY);
    beamGrad.addColorStop(0, colorWithAlpha('#ffffff', Math.min(0.62, (isBoosting ? 0.46 : 0.36) * sheenBoost)));
    beamGrad.addColorStop(0.26, colorWithAlpha(beamTint, Math.min(0.42, (isBoosting ? 0.28 : 0.20) * sheenBoost)));
    beamGrad.addColorStop(0.68, colorWithAlpha(beamTint, (isBoosting ? 0.09 : 0.06) * sheenBoost));
    beamGrad.addColorStop(1, 'transparent');
    tCtx.fillStyle = beamGrad;
    tCtx.beginPath();
    tCtx.moveTo(hlX - 3.0, hlY); tCtx.lineTo(hlX - 13 + beamAimX, beamFarY); tCtx.lineTo(hlX + 7 + beamAimX, beamFarY); tCtx.lineTo(hlX + 3.4, hlY); tCtx.closePath();
    tCtx.moveTo(hrX - 3.4, hlY); tCtx.lineTo(hrX - 7 + beamAimX, beamFarY); tCtx.lineTo(hrX + 13 + beamAimX, beamFarY); tCtx.lineTo(hrX + 3.0, hlY); tCtx.closePath();
    tCtx.fill();

    const coreGrad = tCtx.createLinearGradient(lHoodX, hlY, lHoodX + beamAimX * 0.68, roofTopY - beamLen * 0.68);
    coreGrad.addColorStop(0, 'rgba(255,255,255,0.72)');
    coreGrad.addColorStop(0.38, colorWithAlpha(beamTint, 0.25));
    coreGrad.addColorStop(1, 'transparent');
    tCtx.fillStyle = coreGrad;
    tCtx.beginPath();
    tCtx.moveTo(hlX - 1.5, hlY); tCtx.lineTo(hlX - 4.5 + beamAimX * 0.68, roofTopY - beamLen * 0.68); tCtx.lineTo(hlX + 2.8 + beamAimX * 0.68, roofTopY - beamLen * 0.68); tCtx.lineTo(hlX + 1.6, hlY); tCtx.closePath();
    tCtx.moveTo(hrX - 1.6, hlY); tCtx.lineTo(hrX - 2.8 + beamAimX * 0.68, roofTopY - beamLen * 0.68); tCtx.lineTo(hrX + 4.5 + beamAimX * 0.68, roofTopY - beamLen * 0.68); tCtx.lineTo(hrX + 1.5, hlY); tCtx.closePath();
    tCtx.fill();
    tCtx.restore();

    const tireW = Math.max(9, Math.round(L_HW * 0.26)), tireH = Math.max(13, Math.round(L_CH * 0.36));
    tCtx.fillStyle = '#04060a'; tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.53); tCtx.lineWidth = 1.3;
    tCtx.beginPath(); tCtx.roundRect(-L_HW - 2, diffuserBotY - tireH + 3, tireW, tireH, 3); tCtx.roundRect(L_HW - tireW + 2, diffuserBotY - tireH + 3, tireW, tireH, 3); tCtx.fill(); tCtx.stroke();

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

    tCtx.save();
    tCtx.fillStyle = '#ffffff'; tCtx.strokeStyle = beamTint; tCtx.lineWidth = 1.1;
    tCtx.beginPath();
    tCtx.moveTo(lHoodX - hoodHalfW + 0.8, roofTopY + 4.2); tCtx.lineTo(lHoodX - hoodHalfW + 8.5, roofTopY + 1.5); tCtx.lineTo(lHoodX - hoodHalfW + 7.2, roofTopY + 4.8); tCtx.closePath();
    tCtx.moveTo(lHoodX + hoodHalfW - 0.8, roofTopY + 4.2); tCtx.lineTo(lHoodX + hoodHalfW - 8.5, roofTopY + 1.5); tCtx.lineTo(lHoodX + hoodHalfW - 7.2, roofTopY + 4.8); tCtx.closePath();
    tCtx.fill(); tCtx.stroke();
    tCtx.restore();

    // Sleek Chassis Aero Lines (No extra floating top circle on void_chroma in-game or garage!)
    if (skin === 'void_chroma') {
        tCtx.strokeStyle = secGlowCol; tCtx.lineWidth = 1.4;
        tCtx.beginPath();
        tCtx.moveTo(-shoulderHalfW * 0.88, shoulderY + 1); tCtx.lineTo(lHoodX * 0.5 - roofHalfW * 0.72, roofTopY + 10);
        tCtx.moveTo(shoulderHalfW * 0.88, shoulderY + 1); tCtx.lineTo(lHoodX * 0.5 + roofHalfW * 0.72, roofTopY + 10);
        tCtx.stroke();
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

    tCtx.fillStyle = primary; tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 1.25;
    const mirrorY = shoulderY - Math.round(L_CH * 0.16), mCX = Math.round(lHoodX * 0.45);
    tCtx.beginPath();
    tCtx.moveTo(mCX - roofHalfW * 1.10, mirrorY); tCtx.lineTo(mCX - roofHalfW * 1.28, mirrorY - 2); tCtx.lineTo(mCX - roofHalfW * 1.18, mirrorY + 3); tCtx.closePath();
    tCtx.moveTo(mCX + roofHalfW * 1.10, mirrorY); tCtx.lineTo(mCX + roofHalfW * 1.28, mirrorY - 2); tCtx.lineTo(mCX + roofHalfW * 1.18, mirrorY + 3); tCtx.closePath();
    tCtx.fill(); tCtx.stroke();

    const glassGrad = tCtx.createLinearGradient(0, roofTopY + 2, 0, shoulderY + 4);
    glassGrad.addColorStop(0, chroma.canopyTop); glassGrad.addColorStop(0.55, chroma.canopyMid); glassGrad.addColorStop(1, '#060911');
    tCtx.fillStyle = glassGrad; tCtx.strokeStyle = chroma.isAllInOne ? secGlowCol : colorWithAlpha(borderGlowCol, 0.67); tCtx.lineWidth = 1.35;
    tCtx.beginPath();
    tCtx.moveTo(lHoodX - hoodHalfW * 0.82, roofTopY + 4); tCtx.quadraticCurveTo(lHoodX, roofTopY + 1, lHoodX + hoodHalfW * 0.82, roofTopY + 4);
    tCtx.lineTo(roofHalfW * 0.76, shoulderY + 2); tCtx.quadraticCurveTo(0, shoulderY + 5, -roofHalfW * 0.76, shoulderY + 2); tCtx.closePath(); tCtx.fill(); tCtx.stroke();

    tCtx.strokeStyle = 'rgba(255,255,255,0.36)'; tCtx.lineWidth = 1.1;
    tCtx.beginPath(); tCtx.moveTo(lHoodX * 0.55 - roofHalfW * 0.68, roofTopY + Math.round(L_CH * 0.18)); tCtx.quadraticCurveTo(lHoodX * 0.55, roofTopY + Math.round(L_CH * 0.15), lHoodX * 0.55 + roofHalfW * 0.68, roofTopY + Math.round(L_CH * 0.18)); tCtx.stroke();

    tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.73); tCtx.lineWidth = 1.3;
    tCtx.beginPath(); tCtx.moveTo(-shoulderHalfW + 2, shoulderY); tCtx.quadraticCurveTo(-L_HW * 0.68, fasciaTopY - 4, -L_HW * 0.42, fasciaTopY); tCtx.moveTo(shoulderHalfW - 2, shoulderY); tCtx.quadraticCurveTo(L_HW * 0.68, fasciaTopY - 4, L_HW * 0.42, fasciaTopY); tCtx.stroke();

    const wingLift = isBraking ? 6 : (isBoosting ? 4.5 : 0.8), wingY = fasciaTopY - 2 - wingLift, wingW = Math.round(shoulderHalfW * 0.94);
    tCtx.fillStyle = '#070b14'; tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 1.6;
    tCtx.beginPath(); tCtx.moveTo(-wingW, wingY + 2); tCtx.quadraticCurveTo(0, wingY - 2, wingW, wingY + 2); tCtx.lineTo(wingW - 3, wingY + 5); tCtx.quadraticCurveTo(0, wingY + 2, -wingW + 3, wingY + 5); tCtx.closePath(); tCtx.fill(); tCtx.stroke();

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

    const sceneNow = (gs.running && gs.paused) ? (ui.renderFrozenNow || now) : (ui.renderFrozenNow = now);
    const chroma = getSkinChromaPalette(cust.nitroSkin, cust, sceneNow);
    const activeDist = gs.running ? gs.distanceM : ui.menuCruiseDist;

    // Live Car-Synced Cosmic Palette (Road, Black Hole, Quasar, Lights & Car shift colors together!)
    const cosmicPal = isCosmic250 && RS.biomes.getLiveCosmicPalette ? RS.biomes.getLiveCosmicPalette(sceneNow) : null;
    const cosmicHue = cosmicPal ? cosmicPal.h1 : ((sceneNow * 0.14) % 360);
    const dynamicWorldColor = isCosmic250 ? (cosmicPal ? cosmicPal.primary : chroma.primaryGlow) : theme.curb;

    const grads = RS.biomes.ensureCachedBiomeGradients(W, H, horizonY, theme);

    ctx.save();
    try {
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        if (gs.screenShake > 0 && gfx.shake && !gs.paused) ctx.translate((Math.random() - 0.5) * gs.screenShake, (Math.random() - 0.5) * gs.screenShake);

        ctx.fillStyle = grads.sky; ctx.fillRect(0, 0, W, H);

        // Non-cosmic biomes render their scrolling background stars; Cosmic Singularity renders its own nebula, stars & absorbed asteroids
        if (!isCosmic250) {
            const starCount = Math.min(gs.stars.length, Math.floor((isMob ? 42 : 68) * gfx.particles));
            const isPinpointSpaceBiome = theme.horizonType === 'saturn' || theme.horizonType === 'astral';
            const streakLen = isPinpointSpaceBiome ? 1.15 : ((gfx.speedLines || (gs.running && gs.boosting)) ? 4.8 : 1.5);
            for (let pass = 0; pass < 2; pass++) {
                ctx.fillStyle = pass === 0 ? theme.curb : '#e2e8f0';
                ctx.beginPath();
                for (let i = 0; i < starCount; i++) {
                    if ((i % 3 === 0) !== (pass === 0)) continue;
                    const st = gs.stars[i], sx = ((st.x * W - activeDist * st.sp) % W + W) % W, sy = st.y * H;
                    if (isPinpointSpaceBiome) {
                        const rad = st.s * 0.65;
                        ctx.moveTo(sx + rad, sy); ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                    } else {
                        ctx.rect(sx, sy, st.s * streakLen, st.s * 0.95);
                    }
                }
                ctx.fill();
            }
        }

        RS.biomes.renderUniqueDimensionHorizon(W, H, horizonY, theme, sceneNow, dynamicWorldColor, cosmicHue, cosmicPal);

        // Road surface base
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

        // Seamless Gargantua light reflection cast onto the upper road surface below horizonY
        if (isCosmic250 && cosmicPal) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, horizonY, W, H - horizonY);
            ctx.clip();
            const reflRx = Math.max(40, W * 0.44);
            ctx.translate(W * 0.5, horizonY);
            ctx.scale(1, 0.24);
            const rGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, reflRx);
            rGrad.addColorStop(0.0, colorWithAlpha(cosmicPal.primary, 0.26));
            rGrad.addColorStop(0.45, colorWithAlpha(cosmicPal.secondary, 0.11));
            rGrad.addColorStop(1.0, 'transparent');
            ctx.fillStyle = rGrad;
            ctx.beginPath();
            ctx.arc(0, 0, reflRx, 0, Math.PI);
            ctx.fill();
            ctx.restore();
        }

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

        // Soft glowing horizon line (with bright center highlight beneath Gargantua)
        ctx.strokeStyle = colorWithAlpha(dynamicWorldColor, 0.62); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(W, horizonY); ctx.stroke();
        if (isCosmic250 && cosmicPal) {
            const hlGrad = ctx.createLinearGradient(W * 0.22, horizonY, W * 0.78, horizonY);
            hlGrad.addColorStop(0.0, 'transparent');
            hlGrad.addColorStop(0.5, colorWithAlpha(cosmicPal.core, 0.75));
            hlGrad.addColorStop(1.0, 'transparent');
            ctx.strokeStyle = hlGrad; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.moveTo(W * 0.22, horizonY); ctx.lineTo(W * 0.78, horizonY); ctx.stroke();
        }

        ctx.strokeStyle = colorWithAlpha(dynamicWorldColor, 0.38); ctx.lineWidth = 1.2; ctx.beginPath();
        const divSteps = isMob ? 14 : 18, divStepM = 48.0 / divSteps;
        for (let l = 0; l < 4; l++) {
            const dl = -1.5 + l;
            for (let s = 0; s < divSteps; s += 2) { const z1 = 0.65 + s * divStepM, z2 = z1 + divStepM * 0.75; ctx.moveTo(projectX(dl, z1, W, H, roadCurve), projectY(z1, 0, H)); ctx.lineTo(projectX(dl, z2, W, H, roadCurve), projectY(z2, 0, H)); }
        }
        ctx.stroke();

        const activeRailCol = isCosmic250 && cosmicPal ? cosmicPal.secondary : chroma.railColor;
        const activeRailFill = isCosmic250 && cosmicPal ? colorWithAlpha(cosmicPal.secondary, 0.14) : chroma.railFill;
        const cSteps = isMob ? 14 : 20, cStepM = 42.0 / cSteps;
        ctx.fillStyle = activeRailFill; ctx.beginPath();
        for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xL = projectX(gs.egoLaneX - 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xL, y); else ctx.lineTo(xL, y); }
        for (let s = cSteps; s >= 0; s--) { const z = 0.58 + s * cStepM; ctx.lineTo(projectX(gs.egoLaneX + 0.46, z, W, H, roadCurve), projectY(z, 0, H)); }
        ctx.closePath(); ctx.fill();

        ctx.strokeStyle = activeRailCol; ctx.lineWidth = chroma.isAllInOne ? 2.4 : 2.1; ctx.beginPath();
        for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xL = projectX(gs.egoLaneX - 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xL, y); else ctx.lineTo(xL, y); }
        for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xR = projectX(gs.egoLaneX + 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xR, y); else ctx.lineTo(xR, y); }
        ctx.stroke();

        const isCarBoosting = Boolean(gs.running && gs.boosting);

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
            ctx.save(); ctx.strokeStyle = dynamicWorldColor; ctx.globalAlpha = 0.28; ctx.lineWidth = 1.6;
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
    } finally {
        ctx.restore();
    }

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
