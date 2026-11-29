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

// =========================================================================
// 1. COLOR MATH UTILITIES (HEX <-> HSL FULL 0-100% RANGE, SAFE ALPHA)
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
// 2. ZERO-TRUST PURE FIREBASE RTDB CONFIG + TINY DEVICE-ONLY PREFERENCES
// =========================================================================
const FIREBASE_DB_URL = 'https://galaxy-racer-1a578-default-rtdb.asia-southeast1.firebasedatabase.app';
const FB_BASE_URL = FIREBASE_DB_URL.trim().replace(/\/+$/, '') + '/roadsense_v4';

const LS_ACTIVE_UID   = 'rs_v6_active_uid';
const LS_LAST_OUT_UID = 'rs_v6_last_out_uid';
const LS_DEVICE_CFG   = 'rs_v6_device_cfg';
const SONGS_IDB_NAME  = 'RoadSenseAudioTracks_v6';

const CANONICAL_DEV_UID       = '84729160538274195';
const CANONICAL_DEV_PUB_ID    = 'p_9c4e71b82f05a3';
const DEFAULT_DEV_NAME        = 'Unknown';
const DEFAULT_DEV_TAG         = '0000';
const CANONICAL_SEASON_ORIGIN = 1795896000000;
const CLIENT_ID               = 'c_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);

const SEASON_ACTIVE_MS = 3 * 24 * 60 * 60 * 1000;
const SEASON_GAP_MS    = 1 * 24 * 60 * 60 * 1000;
const SEASON_CYCLE_MS  = SEASON_ACTIVE_MS + SEASON_GAP_MS;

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
        const req = indexedDB.open(SONGS_IDB_NAME, 1);
        req.onupgradeneeded = e => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('songs')) db.createObjectStore('songs', { keyPath: 'uid' });
        };
        req.onsuccess = () => res(req.result);
        req.onerror = () => { songsIdbPromise = null; rej(req.error); };
    });
    return songsIdbPromise;
}

// =========================================================================
// 3. SKINS, BIOMES & VEHICLE PRESETS
// =========================================================================
const SEASON_FX_SKINS = [
    { id: 'standard',     name: 'Standard Overdrive', desc: 'Custom colors with Mach shock-ring plasma afterburner.', tier: 'permanent', allInOne: false, cardClass: '' },
    { id: 'void_chroma',  name: 'Void Prismatic FX',  desc: 'Full-spectrum chroma chassis, rails, EMP & Singularity afterburner.', tier: 'alltime1', allInOne: true, cardClass: 'skin-card-void' },
    { id: 'aether_helix', name: 'Aether Ribbon',      desc: 'Cryo-aurora chroma body, rails, EMP & twin-helix plasma streams.', tier: 'top5', allInOne: true, cardClass: 'skin-card-aether' },
    { id: 'solar_crown',  name: 'Solar Crown',        desc: 'Molten solar-gold chroma body, rails, EMP & shock-diamond flare.', tier: 'top5', allInOne: true, cardClass: 'skin-card-solar' },
    { id: 'chrono_arc',   name: 'Chrono Arc',         desc: 'Quantum-emerald chroma body, rails, EMP & ion warp rings.', tier: 'top5', allInOne: true, cardClass: 'skin-card-chrono' }
];
const SEASONAL_TOP5_SKIN_CYCLE = ['aether_helix', 'solar_crown', 'chrono_arc'];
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
            underglow: `hsla(${h1},100%,58%,0.48)`, radarDot: `hsl(${h1},100%,64%)`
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
            underglow: `hsla(${h1},95%,58%,0.42)`, radarDot: `hsl(${h1},100%,66%)`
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
            underglow: `hsla(${h1},100%,54%,0.42)`, radarDot: `hsl(${h1},100%,62%)`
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
            underglow: `hsla(${h1},95%,52%,0.42)`, radarDot: `hsl(${h1},100%,60%)`
        };
    }
    const sec = (cust && cust.bodySecondary) || '#38bdf8', emp = (cust && cust.empColor) || '#38bdf8', can = (cust && cust.canopyColor) || '#7dd3fc';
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

const BIOME_THEMES = [
    { label: '🌌 Cyber Void',         unlockEpoch: 1,   horizonType: 'cyber',     skyTop: '#03050a', skyBot: '#0d1b38', roadDark: '#0b0e17', roadLight: '#111624', curb: '#38bdf8', sun: '#38bdf8', weather: 'none' },
    { label: '🌧️ Monsoon Glare',      unlockEpoch: 10,  horizonType: 'monsoon',   skyTop: '#04080e', skyBot: '#132a2e', roadDark: '#080d12', roadLight: '#0e161f', curb: '#10b981', sun: '#10b981', weather: 'rain' },
    { label: '🔥 Solar Overdrive',    unlockEpoch: 20,  horizonType: 'solar',     skyTop: '#14040d', skyBot: '#3b0d24', roadDark: '#140914', roadLight: '#1d0e1e', curb: '#f59e0b', sun: '#f97316', weather: 'embers' },
    { label: '❄️ Cryo-Singularity',   unlockEpoch: 30,  horizonType: 'cryo',      skyTop: '#020b18', skyBot: '#0c3559', roadDark: '#0a1626', roadLight: '#102138', curb: '#7dd3fc', sun: '#e0f2fe', weather: 'snow' },
    { label: '☣️ Bio-Luminescent',    unlockEpoch: 40,  horizonType: 'bio',       skyTop: '#021008', skyBot: '#0a2e1c', roadDark: '#07140e', roadLight: '#0c2117', curb: '#4ade80', sun: '#22c55e', weather: 'spores' },
    { label: '🩸 Crimson Eclipse',    unlockEpoch: 50,  horizonType: 'eclipse',   skyTop: '#090204', skyBot: '#2d0610', roadDark: '#120508', roadLight: '#1c090e', curb: '#f43f5e', sun: '#e11d48', weather: 'embers' },
    { label: '⚡ Tachyon Storm',      unlockEpoch: 60,  horizonType: 'tachyon',   skyTop: '#090418', skyBot: '#261054', roadDark: '#0e081c', roadLight: '#160d2b', curb: '#c084fc', sun: '#eab308', weather: 'rain' },
    { label: '🏜️ Dune Mirage 2077',   unlockEpoch: 70,  horizonType: 'dune',      skyTop: '#1c0d02', skyBot: '#452108', roadDark: '#1a1109', roadLight: '#26190d', curb: '#fbbf24', sun: '#f59e0b', weather: 'spores' },
    { label: '🌸 Neo-Tokyo Sakura',   unlockEpoch: 80,  horizonType: 'sakura',    skyTop: '#0d0417', skyBot: '#2e0c38', roadDark: '#12091c', roadLight: '#1b0e29', curb: '#f472b6', sun: '#ec4899', weather: 'petals' },
    { label: '🟢 Matrix Kernel',      unlockEpoch: 90,  horizonType: 'matrix',    skyTop: '#000802', skyBot: '#03220a', roadDark: '#020d05', roadLight: '#05180a', curb: '#22c55e', sun: '#4ade80', weather: 'matrix' },
    { label: '🪐 Saturn Orbit',       unlockEpoch: 100, horizonType: 'saturn',    skyTop: '#020308', skyBot: '#111833', roadDark: '#080b14', roadLight: '#101526', curb: '#818cf8', sun: '#6366f1', weather: 'none' },
    { label: '🌋 Magma Caldera',      unlockEpoch: 110, horizonType: 'magma',     skyTop: '#140300', skyBot: '#3d0e02', roadDark: '#170704', roadLight: '#240c06', curb: '#fb923c', sun: '#ef4444', weather: 'embers' },
    { label: '⚪ Astral Monolith',    unlockEpoch: 120, horizonType: 'astral',    skyTop: '#090b10', skyBot: '#1e2433', roadDark: '#0e1117', roadLight: '#171b24', curb: '#e2e8f0', sun: '#f8fafc', weather: 'snow' },
    { label: '✨ Cosmic Singularity', unlockEpoch: 251, horizonType: 'cosmic250', isEpoch250Special: true, skyTop: '#02000a', skyBot: '#14042d', roadDark: '#070214', roadLight: '#12052c', curb: '#00f5d4', sun: '#ff007f', weather: 'cosmic' }
];
let biomeIdx = 0;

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

// =========================================================================
// 4. CANVAS, HARDWARE, SETTINGS & UI HELPERS
// =========================================================================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const radarCanvas = document.getElementById('miniRadarCanvas');
const rCtx = radarCanvas.getContext('2d');
const garageCanvas = document.getElementById('garagePreviewCanvas');
const gCtx = garageCanvas ? garageCanvas.getContext('2d') : null;

const LANES = [-2, -1, 0, 1, 2];
const LANE_WIDTH_M = 3.5;
const EGO_Z_REAR = 1.24, EGO_Z_CENTER = 1.48, EGO_Z_FRONT = 1.78, EGO_HALF_LANE_W = 0.33;
const EPOCH_250_INDEX = 13;
const EPOCH_250_LENGTH_M = 800;

let isMobileHardware = false, isHudHidden = false, isBootSplashDismissed = false;
let hasTrustedGesture = false, isPortalExiting = false, mainMenuSplashGuardUntil = 0;
let currentSettingsTab = 'game', currentLbTab = 'season', lbDevManageMode = false;
let devGodModeActive = false, awaitingRebindAction = null;
let garageNitroPreviewOn = true, garageEmpPreviewRadius = 0;
let activeGarageChannel = 'bodyPrimary';
let activeChannelHsl = hexToHsl(DEFAULT_VEHICLE_CUST.bodyPrimary);
let inboxTab = 'new';
let showNewUidBanner = false;
let menuCruiseDist = 0;
let colorSyncDebounceTimer = null;

const revealState = { menuTag: false, menuUid: false, prevTag: false, prevUid: false, profTag: false, profUid: false };

const domCache = {};
const domElRefCache = {};
function getElCached(id) {
    return domElRefCache[id] || (domElRefCache[id] = document.getElementById(id));
}
function setTextCached(id, val) {
    const s = String(val);
    if (domCache[id] === s) return;
    domCache[id] = s;
    const el = getElCached(id);
    if (el) el.innerText = s;
}
function setWidthCached(id, wStr) {
    const k = id + '_w';
    if (domCache[k] === wStr) return;
    domCache[k] = wStr;
    const el = getElCached(id);
    if (el) el.style.width = wStr;
}
function toggleClassCached(id, clsName, active) {
    const k = id + '_c_' + clsName;
    const b = Boolean(active);
    if (domCache[k] === b) return;
    domCache[k] = b;
    const el = getElCached(id);
    if (el) el.classList.toggle(clsName, b);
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

function copyUidDirect(uid, btnId) {
    if (!uid) { showToast('No UID to copy.', 'err'); return; }
    const btn = btnId ? document.getElementById(btnId) : null;
    const orig = btn ? btn.innerText : '';
    copyTextReliable(uid).then(ok => {
        if (ok) {
            if (btn) { btn.innerText = '✓ Copied'; setTimeout(() => { if (document.getElementById(btnId)) btn.innerText = orig; }, 1400); }
            showToast(`Copied UID: ${uid}`, 'ok'); playSfx('pickup');
        } else { showToast('Copy blocked by browser.', 'err'); playSfx('hit'); }
    });
}
function copyPubIdDirect(pubId) {
    if (!pubId) return;
    copyTextReliable(pubId).then(ok => {
        if (ok) { showToast(`Copied ID: ${pubId}`, 'ok'); playSfx('pickup'); }
    });
}
function copyCurrentAccountUid(btnId) { copyUidDirect(activeAccount ? activeAccount.uid : '', btnId); }
function copyPrevAccountUid(btnId) { copyUidDirect(lastLoggedOutUid || '', btnId); }
function dismissNewUidBanner() {
    showNewUidBanner = false;
    const b = document.getElementById('menuNewUidBanner');
    if (b) b.classList.add('hidden');
    playSfx('uiClick');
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
        syncCursorVisibility();
    });
}
function resolveConfirmModal(accepted) {
    document.getElementById('confirmModal').style.display = 'none';
    const r = confirmModalResolver;
    confirmModalResolver = null;
    syncCursorVisibility();
    if (r) r(Boolean(accepted));
}

function detectDeviceHardware() {
    const uaMob = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    isMobileHardware = Boolean(uaMob || coarse);
    document.body.classList.toggle('is-mobile', isMobileHardware);
    document.body.classList.toggle('is-pc', !isMobileHardware);
    const ch = document.getElementById('ctrlPlatformHeaderLabel');
    if (ch) ch.innerText = isMobileHardware ? '📲 MOBILE CONTROLS' : '⌨️ KEYBOARD CONTROLS';
}

const DIFFICULTY_PRESETS = {
    easy:   { label: 'Easy',     speedMul: 0.72, spawnMeters: 32.0, hitboxScale: 0.78, scoreMul: 1.0, nitroRegen: 6.8, empRegen: 4.8, pickupSpacing: 21.0, pickupScale: 1.00 },
    normal: { label: 'Normal',   speedMul: 0.84, spawnMeters: 26.5, hitboxScale: 0.84, scoreMul: 1.2, nitroRegen: 4.2, empRegen: 3.0, pickupSpacing: 25.0, pickupScale: 0.86 },
    hard:   { label: 'Hard',     speedMul: 0.95, spawnMeters: 22.5, hitboxScale: 0.89, scoreMul: 1.5, nitroRegen: 2.3, empRegen: 1.6, pickupSpacing: 29.0, pickupScale: 0.74 },
    void:   { label: 'Void Max', speedMul: 1.06, spawnMeters: 19.0, hitboxScale: 0.93, scoreMul: 2.0, nitroRegen: 1.1, empRegen: 0.7, pickupSpacing: 34.0, pickupScale: 0.62 }
};

// Classic 4 presets (exact match with prev.js) + 5th new Real 3D preset
const GRAPHICS_PRESETS = {
    low:    { title: 'Low',        resScale: 0.75, roadSlices: 18, particles: 0.25, bloom: false, shake: false, transitions: true, scanlines: false, pillars: false, reflections: false, speedLines: false, hudBoxes: true, legacyModels: false, real3d: false },
    medium: { title: 'Medium',     resScale: 1.00, roadSlices: 26, particles: 0.65, bloom: true,  shake: true,  transitions: true, scanlines: false, pillars: true,  reflections: false, speedLines: false, hudBoxes: true, legacyModels: false, real3d: false },
    high:   { title: 'High',       resScale: 1.25, roadSlices: 36, particles: 1.00, bloom: true,  shake: true,  transitions: true, scanlines: false, pillars: true,  reflections: true,  speedLines: true,  hudBoxes: true, legacyModels: false, real3d: false },
    ultra:  { title: 'Ultra',      resScale: 1.50, roadSlices: 48, particles: 1.50, bloom: true,  shake: true,  transitions: true, scanlines: false, pillars: true,  reflections: true,  speedLines: true,  hudBoxes: true, legacyModels: false, real3d: false },
    real3d: { title: '🧊 Real 3D', resScale: 1.35, roadSlices: 48, particles: 1.35, bloom: true,  shake: true,  transitions: true, scanlines: false, pillars: true,  reflections: true,  speedLines: true,  hudBoxes: true, legacyModels: false, real3d: true  }
};

const GFX_TOGGLE_META = [
    { k: 'real3d', lbl: '🧊 3D Models' },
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
            bloom: true, shake: true, transitions: true, scanlines: false, pillars: true, reflections: false, speedLines: false, hudBoxes: true, legacyModels: false, real3d: false
        }
    };
}

let globalSettings = (() => {
    const def = getDefaultGlobalSettings();
    const raw = lsGetJson(LS_DEVICE_CFG, null);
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
function saveGlobalSettings() { lsSet(LS_DEVICE_CFG, JSON.stringify(globalSettings)); }

// =========================================================================
// 5. ZERO-TRUST PURE FIREBASE RTDB STATE (ATOMIC MULTI-PATH PATCH ENGINE)
// =========================================================================
let rosterCache = {};
let lbAllCache = [];
let lbSeasonCache = {};
let revokedCache = {};
let resetsCache = {};
let globalResetVer = 1;
let hofMeta = { champPubId: '', champName: '', champScore: 0, champEpoch: 1, prevChampPubId: '', crownedAt: 0, resetVer: 1 };
let seasonStateCache = {
    originTs: CANONICAL_SEASON_ORIGIN,
    devOffsetMs: 0,
    anchorSeason: 1,
    anchorPhase: 'ACTIVE',
    phaseChangedAt: CANONICAL_SEASON_ORIGIN,
    seasonVer: 1,
    seasonResetVer: 1
};

let activeAccount = null;
let devNonce = 1;
let lastLoggedOutUid = lsGet(LS_LAST_OUT_UID, '') || '';
let lastLoggedOutPreview = null;

let rtEventSource = null, rtReconnectTimer = null, rtPollTimer = null;
let isSyncingFirebase = false, lastSeenPulsePid = '';
const seenPulseIds = new Set();
let knownNotifiedUnreadSigs = new Set();
let hasInitializedInboxAlerts = false;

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
        const res = await fetch(`${FB_BASE_URL}${path}.json`, opts);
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
    const pid = (CLIENT_ID + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e5).toString(36)).slice(0, 60);
    lastSeenPulsePid = pid;
    seenPulseIds.add(pid);
    if (seenPulseIds.size > 1500) seenPulseIds.clear();
    return { pid, op: String(op).slice(0, 24), pubId: String(pubId || '').slice(0, 32), sNum: Math.max(1, Number(sNum) || 1), ts: Date.now() };
}

async function fbRootPatch(patchMap, timeoutMs = 6500) {
    const keys = Object.keys(patchMap);
    const cleaned = {};
    for (let i = 0; i < keys.length; i++) {
        const k = keys[i].replace(/^\/+|\/+$/g, '');
        let hasParentNull = false;
        for (let j = 0; j < keys.length; j++) {
            if (i === j) continue;
            const other = keys[j].replace(/^\/+|\/+$/g, '');
            if (patchMap[keys[j]] === null && k.startsWith(other + '/')) {
                hasParentNull = true; break;
            }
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
            revokedCache[acc.pubId] = revRes.data;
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
    if (!activeAccount || !activeAccount.isDev) return { ok: false, status: 403 };
    const nRes = await fbRequest(`/da/${CANONICAL_DEV_UID}/n`, 'GET', null, 3500);
    if (nRes.ok && typeof nRes.data === 'number') devNonce = Math.max(devNonce, nRes.data);
    devNonce = Math.max(1, devNonce + 1);
    let patch = buildPatchFn(devNonce);
    patch[`da/${CANONICAL_DEV_UID}/n`] = devNonce;
    let res = await fbRootPatch(patch, 7500);
    if (!res.ok && (res.status === 401 || res.status === 403)) {
        const [nRes2, accNonceRes] = await Promise.all([
            fbRequest(`/da/${CANONICAL_DEV_UID}/n`, 'GET', null, 3500),
            fbRequest(`/accounts/${CANONICAL_DEV_UID}/opNonce`, 'GET', null, 3500)
        ]);
        if (nRes2.ok && typeof nRes2.data === 'number') devNonce = Math.max(devNonce, nRes2.data) + 1;
        else devNonce += 1;
        if (accNonceRes.ok && typeof accNonceRes.data === 'number') {
            activeAccount.opNonce = Math.max(activeAccount.opNonce || 1, accNonceRes.data);
        }
        patch = buildPatchFn(devNonce);
        patch[`da/${CANONICAL_DEV_UID}/n`] = devNonce;
        res = await fbRootPatch(patch, 7500);
    }
    return res;
}

function generateUniquePubId() {
    for (let attempt = 0; attempt < 200; attempt++) {
        let hex = '';
        if (window.crypto && window.crypto.getRandomValues) {
            const b = new Uint8Array(7);
            window.crypto.getRandomValues(b);
            for (let i = 0; i < 7; i++) hex += b[i].toString(16).padStart(2, '0');
        } else {
            for (let i = 0; i < 14; i++) hex += Math.floor(Math.random() * 16).toString(16);
        }
        const id = 'p_' + hex;
        if (id !== CANONICAL_DEV_PUB_ID && !rosterCache[id] && !revokedCache[id]) return id;
    }
    return 'p_' + Date.now().toString(16).padStart(14, '0').slice(-14);
}

function generateUnique17DigitUid() {
    let uid = String(1 + Math.floor(Math.random() * 9));
    if (window.crypto && window.crypto.getRandomValues) {
        const b = new Uint8Array(16);
        window.crypto.getRandomValues(b);
        for (let i = 0; i < 16; i++) uid += String(b[i] % 10);
    } else {
        for (let i = 0; i < 16; i++) uid += String(Math.floor(Math.random() * 10));
    }
    return uid === CANONICAL_DEV_UID ? generateUnique17DigitUid() : uid;
}

function normalizeAccount(acc, uidKey) {
    if (!acc || typeof acc !== 'object') return null;
    const uid = /^\d{17}$/.test(String(acc.uid || uidKey)) ? String(acc.uid || uidKey) : null;
    if (!uid) return null;
    const isDev = uid === CANONICAL_DEV_UID;
    const pubId = isDev ? CANONICAL_DEV_PUB_ID : (/^p_[0-9a-f]{14}$/.test(String(acc.pubId || '')) ? String(acc.pubId) : generateUniquePubId());
    const st = (acc.stats && typeof acc.stats === 'object') ? acc.stats : {};
    const cust = (acc.custom && typeof acc.custom === 'object') ? acc.custom : {};
    const seen = (acc.seen && typeof acc.seen === 'object') ? acc.seen : {};
    return {
        uid,
        pubId,
        name: isDev ? DEFAULT_DEV_NAME : (String(acc.name || 'Pilot').trim().slice(0, 28) || 'Pilot'),
        tag: isDev ? DEFAULT_DEV_TAG : (String(acc.tag || '0000').trim().slice(0, 10) || '0000'),
        isDev,
        createdAt: isDev ? (Number(acc.createdAt) || CANONICAL_SEASON_ORIGIN) : (Number(acc.createdAt) || Date.now()),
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
        seen: {
            live: String(seen.live || ''),
            res: String(seen.res || ''),
            gap: String(seen.gap || ''),
            hof: String(seen.hof || ''),
            exp: String(seen.exp || '')
        }
    };
}

function makeFreshAccount({ uid, pubId, name, tag, isDev = false, joinedSeason = 1, joinedPhase = 'ACTIVE' }) {
    const devFlag = uid === CANONICAL_DEV_UID || Boolean(isDev);
    const now = Date.now();
    return {
        uid,
        pubId: devFlag ? CANONICAL_DEV_PUB_ID : pubId,
        name: devFlag ? DEFAULT_DEV_NAME : name.trim().slice(0, 28),
        tag: devFlag ? DEFAULT_DEV_TAG : tag.trim().slice(0, 10),
        isDev: devFlag,
        createdAt: devFlag ? CANONICAL_SEASON_ORIGIN : now,
        joinedSeason: devFlag ? 1 : Math.max(1, Number(joinedSeason) || 1),
        joinedPhase: devFlag ? 'ACTIVE' : (joinedPhase === 'GAP' ? 'GAP' : 'ACTIVE'),
        opNonce: 1,
        resetAckVer: 0,
        globalResetAckVer: globalResetVer,
        seasonResetAckVer: Number(seasonStateCache.seasonResetVer) || 1,
        stats: { allTimeBest: 0, bestEpoch: 1, totalFlashes: 0, totalRuns: 0, completedEpoch250: devFlag, seasonScores: {} },
        custom: devFlag ? { ...DEV_DEFAULT_CUST } : { ...DEFAULT_VEHICLE_CUST },
        seasonalSkins: [],
        seen: { live: '', res: '', gap: '', hof: '', exp: '' }
    };
}

function packAccount(acc) {
    const curS = Math.max(1, Number(seasonStatusCache.seasonNum) || 1);
    const prunedSeasonScores = {};
    if (acc.stats && acc.stats.seasonScores && typeof acc.stats.seasonScores === 'object') {
        Object.entries(acc.stats.seasonScores).forEach(([k, v]) => {
            const n = Number(k);
            if (n >= Math.max(1, curS - 1) && Number(v) > 0) prunedSeasonScores[n] = Math.round(Number(v));
        });
    }
    const out = {
        uid: acc.uid,
        pubId: acc.isDev ? CANONICAL_DEV_PUB_ID : acc.pubId,
        name: acc.isDev ? DEFAULT_DEV_NAME : acc.name,
        tag: acc.isDev ? DEFAULT_DEV_TAG : acc.tag,
        isDev: acc.uid === CANONICAL_DEV_UID,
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
            live: String((acc.seen && acc.seen.live) || ''),
            res: String((acc.seen && acc.seen.res) || ''),
            gap: String((acc.seen && acc.seen.gap) || ''),
            hof: String((acc.seen && acc.seen.hof) || ''),
            exp: String((acc.seen && acc.seen.exp) || '')
        }
    };
    const skins = toArraySafe(acc.seasonalSkins).slice(-8);
    if (skins.length) out.seasonalSkins = skins;
    return out;
}

function buildRosterEntry(acc, seasonNumOverride = null) {
    const sNum = Math.max(1, Number(seasonNumOverride || seasonStatusCache.seasonNum) || 1);
    const sBest = Math.max(0, Number((acc.stats && acc.stats.seasonScores && acc.stats.seasonScores[sNum]) || 0));
    return {
        pubId: acc.isDev ? CANONICAL_DEV_PUB_ID : acc.pubId,
        name: acc.isDev ? DEFAULT_DEV_NAME : acc.name,
        isDev: acc.uid === CANONICAL_DEV_UID,
        accent: normalizeHexColor(acc.custom && acc.custom.bodySecondary, '#38bdf8'),
        createdAt: Number(acc.createdAt) || Date.now(),
        allTimeBest: Math.max(0, Number(acc.stats && acc.stats.allTimeBest) || 0),
        bestEpoch: Math.max(1, Number(acc.stats && acc.stats.bestEpoch) || 1),
        totalRuns: Math.max(0, Number(acc.stats && acc.stats.totalRuns) || 0),
        seasonNum: sNum,
        seasonBest: sBest
    };
}

function buildLeaderboardEntry(acc, scoreVal, epochVal, ts = Date.now()) {
    return {
        pubId: acc.isDev ? CANONICAL_DEV_PUB_ID : acc.pubId,
        name: acc.isDev ? DEFAULT_DEV_NAME : acc.name,
        isDev: acc.uid === CANONICAL_DEV_UID,
        score: Math.max(0, Math.min(1000000000, Math.round(Number(scoreVal) || 0))),
        epoch: Math.max(1, Math.min(999999, Math.round(Number(epochVal) || 1))),
        accent: normalizeHexColor(acc.custom && acc.custom.bodySecondary, '#38bdf8'),
        skinId: SEASON_FX_SKINS.some(s => s.id === (acc.custom && acc.custom.nitroSkin)) ? acc.custom.nitroSkin : 'standard',
        isPrism: Boolean(acc.custom && acc.custom.nitroSkin === 'void_chroma'),
        ts: Number(ts) || Date.now()
    };
}

function getSeasonLbFor(sNum) {
    const arr = Array.isArray(lbSeasonCache[sNum]) ? lbSeasonCache[sNum] : [];
    return arr.filter(e => e && e.pubId && Number(e.score) > 0 && rosterCache[e.pubId] && !revokedCache[e.pubId]).sort((a, b) => b.score - a.score);
}

let seasonStatusCache = computeSeasonStatus();
function computeSeasonStatus() {
    const origin = Number(seasonStateCache.originTs) || CANONICAL_SEASON_ORIGIN;
    const offset = Number(seasonStateCache.devOffsetMs) || 0;
    const nowMs = Date.now() + offset;
    const minAnchorElapsed = ((Math.max(1, Number(seasonStateCache.anchorSeason) || 1) - 1) * SEASON_CYCLE_MS) +
                             (seasonStateCache.anchorPhase === 'GAP' ? SEASON_ACTIVE_MS : 0);
    const elapsed = Math.max(minAnchorElapsed, Math.max(0, nowMs - origin));
    const seasonNum = Math.floor(elapsed / SEASON_CYCLE_MS) + 1;
    const within = elapsed % SEASON_CYCLE_MS;
    const isGap = within >= SEASON_ACTIVE_MS;
    const remainingMs = isGap ? (SEASON_CYCLE_MS - within) : (SEASON_ACTIVE_MS - within);

    const phaseStartElapsed = (seasonNum - 1) * SEASON_CYCLE_MS + (isGap ? SEASON_ACTIVE_MS : 0);
    const naturalPhaseStartTs = origin + phaseStartElapsed - offset;
    const onAnchor = (seasonNum === Number(seasonStateCache.anchorSeason) && (isGap ? 'GAP' : 'ACTIVE') === seasonStateCache.anchorPhase);
    const phaseStartTs = onAnchor ? (Number(seasonStateCache.phaseChangedAt) || naturalPhaseStartTs) : naturalPhaseStartTs;

    const endedSeason = isGap ? seasonNum : Math.max(0, seasonNum - 1);
    const endedSeasonEndElapsed = endedSeason > 0 ? ((endedSeason - 1) * SEASON_CYCLE_MS + SEASON_ACTIVE_MS) : 0;
    const endedSeasonEndTs = endedSeason > 0
        ? (isGap && onAnchor ? phaseStartTs : (origin + endedSeasonEndElapsed - offset))
        : 0;

    return {
        seasonNum, phase: isGap ? 'GAP' : 'ACTIVE', remainingMs,
        featuredSkin: getSeasonFeaturedSkin(seasonNum), nextSeasonNum: seasonNum + 1,
        endedSeason, phaseStartTs, endedSeasonEndTs
    };
}

function getAllTimeTop1Entry() {
    lbAllCache = lbAllCache.filter(e => e && e.pubId && Number(e.score) > 0 && rosterCache[e.pubId] && !revokedCache[e.pubId]);
    lbAllCache.sort((a, b) => b.score - a.score);
    return lbAllCache[0] || null;
}
function getAllTimeTop1PubId() { const top = getAllTimeTop1Entry(); return top ? top.pubId : null; }

function hasNitroSkinUnlocked(acc, skinId) {
    if (skinId === 'standard') return true;
    if (!acc) return false;
    if (acc.isDev) return true;
    if (skinId === 'void_chroma') { const top1 = getAllTimeTop1PubId(); return Boolean(top1 && top1 === acc.pubId); }
    const st = seasonStatusCache;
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
    const st = seasonStatusCache;
    const sk = (acc.seasonalSkins || []).find(x => x.skinId === skinId && x.claimed && !x.expired && ((st.phase === 'ACTIVE' && x.validForSeason === st.seasonNum) || (st.phase === 'GAP' && x.validForSeason === st.seasonNum + 1)));
    return sk ? `Active • Expires End of S${sk.validForSeason}` : 'Top 5 Season Reward';
}

function reconcileActiveAccountWithPublicState() {
    seasonStatusCache = computeSeasonStatus();
    if (!activeAccount) return false;

    const acc = activeAccount, st = seasonStatusCache;
    let dirtyPrivate = false;

    if (!acc.isDev && revokedCache[acc.pubId]) {
        handleActiveAccountRevoked();
        return false;
    }

    if (globalResetVer > (acc.globalResetAckVer || 0)) {
        acc.stats.allTimeBest = 0; acc.stats.bestEpoch = 1; acc.stats.totalFlashes = 0; acc.stats.seasonScores = {};
        if (!acc.isDev && acc.custom.nitroSkin === 'void_chroma') acc.custom.nitroSkin = 'standard';
        if (acc.seen) acc.seen.hof = '';
        acc.globalResetAckVer = globalResetVer;
        dirtyPrivate = true;
    }

    const myReset = resetsCache[acc.pubId];
    if (myReset && Number(myReset.ver) > (acc.resetAckVer || 0)) {
        acc.stats.allTimeBest = 0; acc.stats.bestEpoch = 1; acc.stats.totalFlashes = 0; acc.stats.seasonScores = {};
        if (!acc.isDev && acc.custom.nitroSkin === 'void_chroma') acc.custom.nitroSkin = 'standard';
        if (acc.seen) acc.seen.hof = '';
        acc.resetAckVer = Number(myReset.ver);
        dirtyPrivate = true;
    }

    const sResetVer = Number(seasonStateCache.seasonResetVer) || 1;
    if (sResetVer > (acc.seasonResetAckVer || 0)) {
        acc.joinedSeason = 1; acc.joinedPhase = 'ACTIVE'; acc.stats.seasonScores = {}; acc.seasonalSkins = [];
        if (!acc.isDev && acc.custom.nitroSkin !== 'standard' && acc.custom.nitroSkin !== 'void_chroma') acc.custom.nitroSkin = 'standard';
        if (acc.seen) { acc.seen.live = ''; acc.seen.res = ''; acc.seen.gap = ''; acc.seen.exp = ''; }
        acc.seasonResetAckVer = sResetVer;
        dirtyPrivate = true;
    }

    const targetFinalized = st.endedSeason;
    const allTop1PubId = getAllTimeTop1PubId();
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
            acc.seasonalSkins.push({
                skinId: feat.id, wonSeason: s, validForSeason: nextSeason,
                claimed: false, expired: nextSeason <= targetFinalized, rank: rIdx + 1
            });
        }
    }
    if (!acc.isDev && acc.custom.nitroSkin === 'void_chroma' && acc.pubId !== allTop1PubId) acc.custom.nitroSkin = 'standard';
    if (!acc.isDev && acc.custom.nitroSkin !== 'standard' && !hasNitroSkinUnlocked(acc, acc.custom.nitroSkin)) acc.custom.nitroSkin = 'standard';

    if (JSON.stringify(acc.seasonalSkins) !== prevSkinsJson || acc.custom.nitroSkin !== prevSkinEquip) dirtyPrivate = true;
    if (dirtyPrivate) fbPlayerAtomicPatch(acc, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
    return dirtyPrivate;
}

async function handleActiveAccountRevoked(customMsg = 'This account was removed.') {
    if (!activeAccount) return;
    const doomed = activeAccount;
    activeAccount = null; devGodModeActive = false; lbDevManageMode = false; showNewUidBanner = false;
    lsRemove(LS_ACTIVE_UID);
    if (lastLoggedOutUid === doomed.uid) { lastLoggedOutUid = ''; lastLoggedOutPreview = null; lsRemove(LS_LAST_OUT_UID); }
    resetAllRevealStates();
    document.getElementById('pauseSettingsModal').style.display = 'none';
    document.getElementById('inboxModal').style.display = 'none';
    document.getElementById('leaderboardModal').style.display = 'none';
    returnToMainMenu();
    showAuthFeedback(customMsg, false);
    showToast(customMsg, 'err');
    fbRootPatch({ [`accounts/${doomed.uid}`]: null, [`po/${doomed.pubId}`]: null });
}

function hydratePublicSnapshot(pubSnap) {
    const pub = (pubSnap && typeof pubSnap === 'object') ? pubSnap : {};
    if (pub.pulse && pub.pulse.pid) {
        lastSeenPulsePid = pub.pulse.pid;
        seenPulseIds.add(pub.pulse.pid);
    }

    revokedCache = (pub.revoked && typeof pub.revoked === 'object') ? { ...pub.revoked } : {};
    resetsCache = (pub.resets && typeof pub.resets === 'object') ? { ...pub.resets } : {};

    const meta = (pub.meta && typeof pub.meta === 'object') ? pub.meta : {};
    globalResetVer = Math.max(0, Number(meta.globalResetVer) || 1);
    if (meta.seasonState && typeof meta.seasonState === 'object') {
        const rs = meta.seasonState;
        seasonStateCache = {
            originTs: Number(rs.originTs) || CANONICAL_SEASON_ORIGIN,
            devOffsetMs: Number(rs.devOffsetMs) || 0,
            anchorSeason: Math.max(1, Number(rs.anchorSeason) || 1),
            anchorPhase: rs.anchorPhase === 'GAP' ? 'GAP' : 'ACTIVE',
            phaseChangedAt: Number(rs.phaseChangedAt) || Number(rs.originTs) || CANONICAL_SEASON_ORIGIN,
            seasonVer: Math.max(1, Number(rs.seasonVer) || 1),
            seasonResetVer: Math.max(1, Number(rs.seasonResetVer) || 1)
        };
    }
    if (meta.hof && typeof meta.hof === 'object') {
        hofMeta = {
            champPubId: String(meta.hof.champPubId || ''),
            champName: String(meta.hof.champName || ''),
            champScore: Number(meta.hof.champScore) || 0,
            champEpoch: Math.max(1, Number(meta.hof.champEpoch) || 1),
            prevChampPubId: String(meta.hof.prevChampPubId || ''),
            crownedAt: Number(meta.hof.crownedAt) || 0,
            resetVer: Math.max(1, Number(meta.hof.resetVer) || 1)
        };
    }

    const nextRoster = {};
    if (pub.roster && typeof pub.roster === 'object') {
        Object.entries(pub.roster).forEach(([pKey, val]) => {
            if (val && typeof val === 'object' && val.pubId && !revokedCache[val.pubId]) nextRoster[val.pubId] = val;
        });
    }
    rosterCache = nextRoster;

    const lbs = (pub.leaderboards && typeof pub.leaderboards === 'object') ? pub.leaderboards : {};
    const allList = [];
    if (lbs.alltime && typeof lbs.alltime === 'object') {
        Object.values(lbs.alltime).forEach(e => {
            if (e && e.pubId && Number(e.score) > 0 && rosterCache[e.pubId] && !revokedCache[e.pubId]) allList.push(e);
        });
    }
    allList.sort((a, b) => b.score - a.score);
    lbAllCache = allList.slice(0, 100);

    const seaMap = {};
    if (lbs.season && typeof lbs.season === 'object') {
        Object.entries(lbs.season).forEach(([sKey, sObj]) => {
            const sNum = Number(sKey);
            if (sNum > 0 && sObj && typeof sObj === 'object') {
                const arr = Object.values(sObj).filter(e => e && e.pubId && Number(e.score) > 0 && rosterCache[e.pubId] && !revokedCache[e.pubId]);
                arr.sort((a, b) => b.score - a.score);
                if (arr.length) seaMap[sNum] = arr.slice(0, 100);
            }
        });
    }
    lbSeasonCache = seaMap;

    reconcileActiveAccountWithPublicState();
}

async function pullPublicState(refreshPrivateToo = false) {
    if (isSyncingFirebase || isPortalExiting) return false;
    isSyncingFirebase = true;
    try {
        const reqs = [fbRequest('/public', 'GET', null, 6000)];
        if (refreshPrivateToo && activeAccount) {
            reqs.push(fbRequest(`/accounts/${activeAccount.uid}`, 'GET', null, 4500));
            if (activeAccount.isDev) reqs.push(fbRequest(`/da/${CANONICAL_DEV_UID}/n`, 'GET', null, 4500));
        }
        const results = await Promise.all(reqs);
        const pubRes = results[0];
        if (!pubRes.ok) { setRealtimeStatusUI('offline'); return false; }

        if (refreshPrivateToo && activeAccount && results[1] && results[1].ok) {
            if (results[1].data) {
                const norm = normalizeAccount(results[1].data, activeAccount.uid);
                if (norm) activeAccount = norm;
            } else if (!activeAccount.isDev) {
                activeAccount = null; lsRemove(LS_ACTIVE_UID);
                lastLoggedOutUid = ''; lastLoggedOutPreview = null; lsRemove(LS_LAST_OUT_UID);
                resetAllRevealStates();
                document.getElementById('pauseSettingsModal').style.display = 'none';
                returnToMainMenu();
                showAuthFeedback('Database was reset — please create a new pilot.', false);
            }
        }
        if (refreshPrivateToo && activeAccount && activeAccount.isDev && results[2] && results[2].ok && typeof results[2].data === 'number') {
            devNonce = Math.max(devNonce, results[2].data);
        }

        hydratePublicSnapshot(pubRes.data || {});
        setRealtimeStatusUI('live');
        refreshAllLiveViews(true);
        return true;
    } finally {
        isSyncingFirebase = false;
    }
}

async function handleFirebasePulse(pulse) {
    if (!pulse || !pulse.pid || pulse.pid === lastSeenPulsePid || seenPulseIds.has(pulse.pid)) return;
    lastSeenPulsePid = pulse.pid;
    seenPulseIds.add(pulse.pid);

    const op = pulse.op, pId = pulse.pubId;
    if (op === 'acc' && pId) {
        const reqs = [fbRequest(`/public/roster/${pId}`, 'GET', null, 3500)];
        const onAll = lbAllCache.some(e => e.pubId === pId);
        const curS = seasonStatusCache.seasonNum;
        const onSea = (lbSeasonCache[curS] || []).some(e => e.pubId === pId);
        if (onAll) reqs.push(fbRequest(`/public/leaderboards/alltime/${pId}`, 'GET', null, 3500));
        if (onSea) reqs.push(fbRequest(`/public/leaderboards/season/${curS}/${pId}`, 'GET', null, 3500));
        const resArr = await Promise.all(reqs);
        if (resArr[0].ok && resArr[0].data) rosterCache[pId] = resArr[0].data;
        let idxR = 1;
        if (onAll) { const r = resArr[idxR++]; if (r.ok && r.data) { const i = lbAllCache.findIndex(e => e.pubId === pId); if (i >= 0) lbAllCache[i] = r.data; } }
        if (onSea) { const r = resArr[idxR++]; if (r.ok && r.data) { const arr = lbSeasonCache[curS] || []; const i = arr.findIndex(e => e.pubId === pId); if (i >= 0) arr[i] = r.data; } }
        if (activeAccount && activeAccount.pubId === pId) {
            const accRes = await fbRequest(`/accounts/${activeAccount.uid}`, 'GET', null, 3500);
            if (accRes.ok && accRes.data) { const norm = normalizeAccount(accRes.data, activeAccount.uid); if (norm) activeAccount = norm; }
        }
        reconcileActiveAccountWithPublicState();
        refreshAllLiveViews(true);
    } else if (op === 'del_acc' && pId) {
        const existed = rosterCache[pId];
        delete rosterCache[pId];
        lbAllCache = lbAllCache.filter(e => e.pubId !== pId);
        Object.keys(lbSeasonCache).forEach(k => { lbSeasonCache[k] = (lbSeasonCache[k] || []).filter(e => e.pubId !== pId); });
        const [revRes, hofRes] = await Promise.all([
            fbRequest(`/public/revoked/${pId}`, 'GET', null, 3500),
            fbRequest('/public/meta/hof', 'GET', null, 3500)
        ]);
        if (revRes.ok && revRes.data) revokedCache[pId] = revRes.data;
        if (hofRes.ok && hofRes.data) hofMeta = { ...hofMeta, ...hofRes.data };
        if (activeAccount && activeAccount.pubId === pId && !activeAccount.isDev) {
            handleActiveAccountRevoked();
            return;
        } else if (existed && activeAccount && activeAccount.isDev) {
            showToast(`⚡ Removed "${existed.name}"`);
        }
        reconcileActiveAccountWithPublicState();
        refreshAllLiveViews(true);
    } else if (op === 'score' && pId) {
        const [rosRes, allRes, seaRes, hofRes] = await Promise.all([
            fbRequest(`/public/roster/${pId}`, 'GET', null, 3500),
            fbRequest(`/public/leaderboards/alltime/${pId}`, 'GET', null, 3500),
            pulse.sNum ? fbRequest(`/public/leaderboards/season/${pulse.sNum}/${pId}`, 'GET', null, 3500) : Promise.resolve({ ok: false }),
            fbRequest('/public/meta/hof', 'GET', null, 3500)
        ]);
        if (rosRes.ok && rosRes.data) rosterCache[pId] = rosRes.data;
        if (allRes.ok && allRes.data && Number(allRes.data.score) > 0) {
            const idx = lbAllCache.findIndex(e => e.pubId === pId);
            if (idx >= 0) lbAllCache[idx] = allRes.data; else lbAllCache.push(allRes.data);
            lbAllCache.sort((a, b) => b.score - a.score);
        }
        if (pulse.sNum && seaRes.ok && seaRes.data && Number(seaRes.data.score) > 0) {
            const arr = lbSeasonCache[pulse.sNum] || [];
            const idx = arr.findIndex(e => e.pubId === pId);
            if (idx >= 0) arr[idx] = seaRes.data; else arr.push(seaRes.data);
            arr.sort((a, b) => b.score - a.score);
            lbSeasonCache[pulse.sNum] = arr.slice(0, 100);
        }
        if (hofRes.ok && hofRes.data) hofMeta = { ...hofMeta, ...hofRes.data };
        reconcileActiveAccountWithPublicState();
        refreshAllLiveViews(true);
    } else {
        await pullPublicState(true);
        if (op === 'season') showToast(`🏆 Season ${seasonStatusCache.seasonNum} (${seasonStatusCache.phase})`, 'ok');
        else if (op === 'season_reset') showToast('↺ Seasons reset to Season 1', 'ok');
        else if (op === 'factory_purge') showToast('☢️ Database purged to Season 1', 'info');
    }
}

function connectRealtimeStream() {
    if (isPortalExiting) return;
    if (!rtPollTimer) {
        rtPollTimer = setInterval(async () => {
            if (isPortalExiting || document.hidden) return;
            const res = await fbRequest('/public/pulse', 'GET', null, 3000);
            if (res.ok && res.data && res.data.pid && res.data.pid !== lastSeenPulsePid) {
                await handleFirebasePulse(res.data);
            }
        }, 4000);
    }
    if (typeof EventSource === 'undefined') return;
    if (rtEventSource) { try { rtEventSource.close(); } catch (e) {} rtEventSource = null; }
    try {
        rtEventSource = new EventSource(`${FB_BASE_URL}/public/pulse.json`);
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
    pullPublicState(true).then(ok => {
        showToast(ok ? 'Synced live with Firebase.' : 'Firebase unreachable.', ok ? 'ok' : 'err');
    });
    playSfx('uiClick');
}

function refreshAllLiveViews(checkIncomingMailToast = false) {
    reconcileActiveAccountWithPublicState();
    refreshSeasonUI();
    updateTopLeaderBanner();
    refreshMenuAccountUI();
    refreshInboxBadgeUI(checkIncomingMailToast);
    buildBiomeSelectorGrid();
    if (document.getElementById('leaderboardModal').style.display === 'flex') renderLeaderboardList();
    if (document.getElementById('inboxModal').style.display === 'flex') renderStaticInboxSlots();
    if (document.getElementById('pauseSettingsModal').style.display === 'flex') {
        if (currentSettingsTab === 'dev') { renderDevAccountsList(); renderDevCustomSongsList(); }
        if (currentSettingsTab === 'garage') buildGarageUI();
    }
}

// =========================================================================
// 6. SMART INBOX (NEW PHONE = CURRENT & FUTURE ONLY, ZERO DB BLOAT)
// =========================================================================
function evaluateStaticInboxSlots(acc) {
    seasonStatusCache = computeSeasonStatus();
    const st = seasonStatusCache;
    const resetVer = Number(seasonStateCache.seasonResetVer) || 1;
    const phaseVer = Math.floor((st.phaseStartTs || 0) / 1000);
    const endedSeason = st.endedSeason;
    const seen = (acc && acc.seen) ? acc.seen : {};
    const accCreatedAt = (acc && Number(acc.createdAt)) || 0;
    const joinedS = (acc && Number(acc.joinedSeason)) || 1;
    const joinedP = (acc && acc.joinedPhase) || 'ACTIVE';

    let seasonResults = { exists: false, unread: false, visible: false, sig: '', claimable: false, eventTs: 0, label: '' };
    if (acc && endedSeason >= 1) {
        const sLb = getSeasonLbFor(endedSeason);
        const userRankIdx = sLb.findIndex(e => e.pubId === acc.pubId);
        const existedDuringEnded = Boolean(acc.isDev || joinedS < endedSeason || (joinedS === endedSeason && joinedP === 'ACTIVE') || userRankIdx >= 0);
        if (existedDuringEnded) {
            const feat = getSeasonFeaturedSkin(endedSeason), nextSeason = endedSeason + 1;
            const top5 = sLb.slice(0, 5), top1 = top5[0] || null;
            const rewardExpired = (st.phase === 'ACTIVE' && nextSeason < st.seasonNum) || (st.phase === 'GAP' && nextSeason <= st.seasonNum);
            const isEligible = Boolean(acc.isDev || top5.some(e => e.pubId === acc.pubId));
            const isClaimed = Boolean((acc.seasonalSkins || []).some(sk => sk && sk.skinId === feat.id && sk.validForSeason === nextSeason && sk.claimed));
            const claimable = Boolean(!rewardExpired && isEligible && !isClaimed);

            const sig = `res_S${endedSeason}_r${resetVer}_${top1 ? top1.pubId : 'none'}`;
            const isRead = claimable ? false : (seen.res === sig);
            const userPts = (acc.stats && acc.stats.seasonScores && acc.stats.seasonScores[endedSeason]) || (userRankIdx >= 0 ? sLb[userRankIdx].score : 0);
            const unread = claimable || !isRead;

            seasonResults = {
                exists: true, sig, endedSeason, nextSeason, feat, top1, top5,
                rewardExpired, isEligible, isClaimed, claimable, unread,
                visible: inboxTab === 'all' ? true : unread,
                eventTs: st.endedSeasonEndTs || Date.now(),
                userRankText: userRankIdx >= 0 ? `#${userRankIdx + 1} (${Number(userPts).toLocaleString()} pts)` : 'Unranked',
                label: `Season ${endedSeason} Results`
            };
        }
    }

    let seasonGap = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    if (acc && st.phase === 'GAP') {
        const sig = `gap_S${st.seasonNum}_r${resetVer}_p${phaseVer}`;
        const unread = seen.gap !== sig;
        seasonGap = {
            exists: true, sig, endedSeason: st.seasonNum, nextSeasonNum: st.nextSeasonNum,
            nextFeat: getSeasonFeaturedSkin(st.nextSeasonNum), remainingMs: st.remainingMs,
            unread, visible: inboxTab === 'all' ? true : unread,
            eventTs: st.phaseStartTs || Date.now(),
            label: `Off-Season Gap (S${st.nextSeasonNum} Inbound)`
        };
    }

    let seasonLive = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    if (acc && st.phase === 'ACTIVE') {
        const sig = `live_S${st.seasonNum}_r${resetVer}_p${phaseVer}`;
        const unread = seen.live !== sig;
        seasonLive = {
            exists: true, sig, seasonNum: st.seasonNum, nextSeasonNum: st.nextSeasonNum,
            feat: st.featuredSkin, remainingMs: st.remainingMs,
            unread, visible: inboxTab === 'all' ? true : unread,
            eventTs: st.phaseStartTs || Date.now(),
            label: `Season ${st.seasonNum} Live`
        };
    }

    let hofCrown = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    const allTop1 = getAllTimeTop1Entry();
    if (acc && allTop1) {
        const isSelf = acc.pubId === allTop1.pubId;
        const wasReplaced = Boolean(!isSelf && hofMeta.prevChampPubId && hofMeta.prevChampPubId === acc.pubId && hofMeta.champPubId === allTop1.pubId);
        const crownedTs = (hofMeta.champPubId === allTop1.pubId && hofMeta.crownedAt) ? hofMeta.crownedAt : (allTop1.ts || 0);
        const happenedAfterJoin = Boolean(acc.isDev || crownedTs > accCreatedAt);
        const mode = isSelf ? 'self' : (wasReplaced ? 'overtaken' : 'global');
        const sig = `hof_v${hofMeta.resetVer}_${mode}_${allTop1.pubId}_${Math.floor(crownedTs / 1000)}`;
        const unread = (isSelf || wasReplaced || happenedAfterJoin) && (seen.hof !== sig);

        hofCrown = {
            exists: true, sig, champ: allTop1, isSelf, wasReplaced, mode, happenedAfterJoin,
            alreadyEquipped: Boolean(acc.custom && acc.custom.nitroSkin === 'void_chroma'),
            unread, visible: inboxTab === 'all' ? true : unread,
            eventTs: crownedTs || Date.now(),
            label: isSelf ? 'All-Time #1 Crown Claimed!' : (wasReplaced ? 'Your #1 Crown Was Overtaken!' : `New #1 All-Time: ${allTop1.name}`)
        };
    }

    let skinExpired = { exists: false, unread: false, visible: false, sig: '', eventTs: 0, label: '' };
    if (acc && !acc.isDev && endedSeason >= 1 && Array.isArray(acc.seasonalSkins)) {
        const expSkin = acc.seasonalSkins.find(sk => sk && sk.expired && sk.validForSeason === endedSeason);
        if (expSkin) {
            const meta = SEASON_FX_SKINS.find(s => s.id === expSkin.skinId);
            const skinName = meta ? meta.name : expSkin.skinId;
            const sig = `exp_S${endedSeason}_r${resetVer}_${expSkin.skinId}`;
            const unread = seen.exp !== sig;
            skinExpired = {
                exists: true, sig, skinName, wonSeason: expSkin.wonSeason, validForSeason: expSkin.validForSeason,
                nextSeasonNum: st.phase === 'ACTIVE' ? st.seasonNum : st.nextSeasonNum,
                unread, visible: inboxTab === 'all' ? true : unread,
                eventTs: st.endedSeasonEndTs || Date.now(),
                label: `${skinName} Expired`
            };
        }
    }

    const unreadCount = (seasonResults.unread ? 1 : 0) + (seasonGap.unread ? 1 : 0) +
                        (seasonLive.unread ? 1 : 0) + (hofCrown.unread ? 1 : 0) + (skinExpired.unread ? 1 : 0);
    return { seasonResults, seasonGap, seasonLive, hofCrown, skinExpired, unreadCount };
}

function refreshInboxBadgeUI(notifyLiveIncoming = false) {
    if (!activeAccount) {
        const b = document.getElementById('menuInboxBadge');
        if (b) { b.innerText = '0'; b.classList.add('hidden'); }
        setTextCached('inboxUnreadCountBadge', '0 New');
        knownNotifiedUnreadSigs.clear(); hasInitializedInboxAlerts = false;
        return;
    }
    const slots = evaluateStaticInboxSlots(activeAccount);
    const b = document.getElementById('menuInboxBadge');
    if (b) { b.innerText = String(slots.unreadCount); b.classList.toggle('hidden', slots.unreadCount === 0); }
    setTextCached('inboxUnreadCountBadge', `${slots.unreadCount} New`);

    const currentUnread = [slots.seasonResults, slots.seasonGap, slots.seasonLive, slots.hofCrown, slots.skinExpired].filter(s => s.exists && s.unread);
    if (notifyLiveIncoming && hasInitializedInboxAlerts && !gameState.running) {
        const freshlyArrived = currentUnread.filter(s => s.sig && !knownNotifiedUnreadSigs.has(s.sig));
        if (freshlyArrived.length) { showToast(`📬 ${freshlyArrived[0].label}`, 'ok'); playSfx('pickup'); }
    }
    knownNotifiedUnreadSigs = new Set(currentUnread.map(s => s.sig).filter(Boolean));
    hasInitializedInboxAlerts = true;
}

function switchInboxTab(tab) {
    inboxTab = tab === 'all' ? 'all' : 'new';
    document.getElementById('inboxTabNew').classList.toggle('active', inboxTab === 'new');
    document.getElementById('inboxTabAll').classList.toggle('active', inboxTab === 'all');
    renderStaticInboxSlots();
    playSfx('uiClick');
}

function renderStaticInboxSlots() {
    if (!activeAccount) return;
    const slots = evaluateStaticInboxSlots(activeAccount);
    refreshInboxBadgeUI(false);

    document.getElementById('inboxTabNew').classList.toggle('active', inboxTab === 'new');
    document.getElementById('inboxTabAll').classList.toggle('active', inboxTab === 'all');
    document.getElementById('inboxTabNew').innerText = slots.unreadCount > 0 ? `📥 New (${slots.unreadCount})` : '📥 New';

    const markAllBtn = document.getElementById('inboxMarkAllBtn');
    if (markAllBtn) {
        const canMarkAny = slots.seasonGap.unread || slots.seasonLive.unread || slots.hofCrown.unread ||
                           slots.skinExpired.unread || (slots.seasonResults.unread && !slots.seasonResults.claimable);
        markAllBtn.disabled = !canMarkAny;
    }

    const orderList = [
        { id: 'mailSlot_seasonResults', s: slots.seasonResults, pin: slots.seasonResults.claimable ? 1 : 0 },
        { id: 'mailSlot_seasonGap',     s: slots.seasonGap,     pin: 0 },
        { id: 'mailSlot_seasonLive',    s: slots.seasonLive,    pin: 0 },
        { id: 'mailSlot_hofCrown',      s: slots.hofCrown,      pin: slots.hofCrown.wasReplaced ? 1 : 0 },
        { id: 'mailSlot_skinExpired',   s: slots.skinExpired,   pin: 0 }
    ].sort((a, b) => (b.pin - a.pin) || ((b.s.eventTs || 0) - (a.s.eventTs || 0)));
    orderList.forEach((item, idx) => { const el = document.getElementById(item.id); if (el) el.style.order = String(idx + 1); });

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
            document.getElementById('slotResNext').innerText = seasonStatusCache.phase === 'GAP' ? `Season ${r.nextSeason} in ${formatCountdown(seasonStatusCache.remainingMs)}` : `Season ${seasonStatusCache.seasonNum} LIVE`;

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
                equipBtn.innerText = h.alreadyEquipped ? '✓ Equipped' : '✨ Equip';
                equipBtn.disabled = h.alreadyEquipped;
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
    if (emptyEl) {
        emptyEl.classList.toggle('hidden', anyVisible);
        emptyEl.innerText = inboxTab === 'new' ? '✨ All caught up.' : '✨ No messages yet.';
    }
}

function acknowledgeStaticSlot(slotKey) {
    if (!activeAccount) return;
    const slots = evaluateStaticInboxSlots(activeAccount);
    if (!activeAccount.seen) activeAccount.seen = { live: '', res: '', gap: '', hof: '', exp: '' };

    if (slotKey === 'seasonResults') {
        if (!slots.seasonResults.exists) return;
        if (slots.seasonResults.claimable) { showToast('Tap ✨ Claim to unlock your Top 5 reward!', 'info'); return; }
        if (activeAccount.seen.res === slots.seasonResults.sig) return;
        activeAccount.seen.res = slots.seasonResults.sig;
    } else if (slotKey === 'seasonGap') {
        if (!slots.seasonGap.exists || activeAccount.seen.gap === slots.seasonGap.sig) return;
        activeAccount.seen.gap = slots.seasonGap.sig;
    } else if (slotKey === 'seasonLive') {
        if (!slots.seasonLive.exists || activeAccount.seen.live === slots.seasonLive.sig) return;
        activeAccount.seen.live = slots.seasonLive.sig;
    } else if (slotKey === 'hofCrown') {
        if (!slots.hofCrown.exists || !slots.hofCrown.unread || activeAccount.seen.hof === slots.hofCrown.sig) return;
        activeAccount.seen.hof = slots.hofCrown.sig;
    } else if (slotKey === 'skinExpired') {
        if (!slots.skinExpired.exists || activeAccount.seen.exp === slots.skinExpired.sig) return;
        activeAccount.seen.exp = slots.skinExpired.sig;
    } else return;

    renderStaticInboxSlots();
    fbPlayerAtomicPatch(activeAccount, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
    playSfx('uiClick');
}

function markAllInboxRead() {
    if (!activeAccount) return;
    const slots = evaluateStaticInboxSlots(activeAccount);
    if (!activeAccount.seen) activeAccount.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
    let changed = false;
    if (slots.seasonGap.exists && activeAccount.seen.gap !== slots.seasonGap.sig) { activeAccount.seen.gap = slots.seasonGap.sig; changed = true; }
    if (slots.seasonLive.exists && activeAccount.seen.live !== slots.seasonLive.sig) { activeAccount.seen.live = slots.seasonLive.sig; changed = true; }
    if (slots.hofCrown.exists && slots.hofCrown.unread && activeAccount.seen.hof !== slots.hofCrown.sig) { activeAccount.seen.hof = slots.hofCrown.sig; changed = true; }
    if (slots.skinExpired.exists && activeAccount.seen.exp !== slots.skinExpired.sig) { activeAccount.seen.exp = slots.skinExpired.sig; changed = true; }
    if (slots.seasonResults.exists && !slots.seasonResults.claimable && activeAccount.seen.res !== slots.seasonResults.sig) {
        activeAccount.seen.res = slots.seasonResults.sig; changed = true;
    }
    if (!changed) { if (slots.seasonResults.claimable) showToast('Claim your Top 5 reward first!', 'info'); return; }
    renderStaticInboxSlots();
    fbPlayerAtomicPatch(activeAccount, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
    playSfx('uiClick');
}

async function claimSeasonResultReward() {
    if (!activeAccount) return;
    const slots = evaluateStaticInboxSlots(activeAccount);
    const r = slots.seasonResults;
    if (!r.exists || !r.claimable) return;

    if (!Array.isArray(activeAccount.seasonalSkins)) activeAccount.seasonalSkins = [];
    const sk = activeAccount.seasonalSkins.find(s => s.skinId === r.feat.id && s.validForSeason === r.nextSeason);
    if (sk) sk.claimed = true;
    else {
        const rankIdx = r.top5.findIndex(e => e.pubId === activeAccount.pubId);
        activeAccount.seasonalSkins.push({
            skinId: r.feat.id, wonSeason: r.endedSeason, validForSeason: r.nextSeason,
            claimed: true, expired: false, rank: rankIdx >= 0 ? rankIdx + 1 : 1
        });
    }
    activeAccount.custom.nitroSkin = r.feat.id;
    if (!activeAccount.seen) activeAccount.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
    activeAccount.seen.res = r.sig;

    playSfx('pickup'); renderStaticInboxSlots(); buildGarageUI(); refreshMenuAccountUI();
    showToast(`Claimed & equipped ${r.feat.name}!`, 'ok');
    await saveAccountCustomizationAtomic(activeAccount);
}

async function equipVoidFromInbox() {
    if (!activeAccount || !hasNitroSkinUnlocked(activeAccount, 'void_chroma')) return;
    const slots = evaluateStaticInboxSlots(activeAccount);
    activeAccount.custom.nitroSkin = 'void_chroma';
    if (!activeAccount.seen) activeAccount.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
    if (slots.hofCrown.exists) activeAccount.seen.hof = slots.hofCrown.sig;
    playSfx('pickup'); renderStaticInboxSlots(); buildGarageUI(); refreshMenuAccountUI();
    showToast('Equipped Void Prismatic FX!', 'ok');
    await saveAccountCustomizationAtomic(activeAccount);
}

function openInboxModal() {
    if (!activeAccount) { showToast('Sign in or create an account first.', 'err'); return; }
    reconcileActiveAccountWithPublicState();
    inboxTab = 'new'; renderStaticInboxSlots();
    document.getElementById('inboxModal').style.display = 'flex';
    syncCursorVisibility();
}
function closeInboxModal() {
    inboxTab = 'new'; document.getElementById('inboxModal').style.display = 'none';
    refreshInboxBadgeUI(false); syncCursorVisibility();
}

// =========================================================================
// 7. ATOMIC ACCOUNT & LEADERBOARD RECORDING
// =========================================================================
function formatCountdown(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h`;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    return `${m}m ${String(s).padStart(2, '0')}s`;
}

async function saveAccountCustomizationAtomic(acc) {
    if (!acc) return false;
    const curS = seasonStatusCache.seasonNum;
    const rosterEntry = buildRosterEntry(acc, curS);
    rosterCache[acc.pubId] = rosterEntry;

    const ai = lbAllCache.findIndex(e => e.pubId === acc.pubId);
    const updatedAll = (ai >= 0 && lbAllCache[ai].score > 0)
        ? buildLeaderboardEntry(acc, lbAllCache[ai].score, lbAllCache[ai].epoch, lbAllCache[ai].ts)
        : null;
    if (updatedAll) lbAllCache[ai] = updatedAll;

    const seaArr = lbSeasonCache[curS] || [];
    const si = seaArr.findIndex(e => e.pubId === acc.pubId);
    const updatedSea = si >= 0 ? buildLeaderboardEntry(acc, seaArr[si].score, seaArr[si].epoch, seaArr[si].ts) : null;
    if (updatedSea) seaArr[si] = updatedSea;

    const res = await fbPlayerAtomicPatch(acc, a => {
        const patch = {
            [`accounts/${a.uid}`]: packAccount(a),
            [`public/roster/${a.pubId}`]: rosterEntry,
            'public/pulse': makePulsePayload('acc', a.pubId, curS)
        };
        if (updatedAll) patch[`public/leaderboards/alltime/${a.pubId}`] = updatedAll;
        if (updatedSea) patch[`public/leaderboards/season/${curS}/${a.pubId}`] = updatedSea;
        return patch;
    });
    return res.ok;
}

async function recordScoreToFirebase(acc, scoreVal, epochVal) {
    if (!acc || scoreVal <= 0) return;
    seasonStatusCache = computeSeasonStatus();
    const st = seasonStatusCache, nowTs = Date.now(), curS = st.seasonNum;

    const allBest = Math.max(acc.stats.allTimeBest || 0, scoreVal);
    const bestEp = Math.max(acc.stats.bestEpoch || 1, epochVal);
    const allEntry = buildLeaderboardEntry(acc, allBest, bestEp, nowTs);
    const rosterEntry = buildRosterEntry(acc, curS);

    rosterCache[acc.pubId] = rosterEntry;
    const ai = lbAllCache.findIndex(e => e.pubId === acc.pubId);
    if (ai >= 0) lbAllCache[ai] = allEntry; else lbAllCache.push(allEntry);
    lbAllCache.sort((a, b) => b.score - a.score);

    let sNum = 0, seasonEntry = null;
    if (st.phase === 'ACTIVE') {
        sNum = curS;
        const sBest = Math.max((acc.stats.seasonScores && acc.stats.seasonScores[sNum]) || 0, scoreVal);
        seasonEntry = buildLeaderboardEntry(acc, sBest, bestEp, nowTs);
        const arr = lbSeasonCache[sNum] || [];
        const si = arr.findIndex(e => e.pubId === acc.pubId);
        if (si >= 0) arr[si] = seasonEntry; else arr.push(seasonEntry);
        arr.sort((a, b) => b.score - a.score);
        lbSeasonCache[sNum] = arr.slice(0, 100);
    }

    const buildHofCandidate = () => {
        const curChampActive = Boolean(hofMeta.champPubId && rosterCache[hofMeta.champPubId] && !revokedCache[hofMeta.champPubId]);
        const curChampScore = curChampActive ? (Number(hofMeta.champScore) || 0) : 0;
        const isTakingNewCrown = allBest > curChampScore && hofMeta.champPubId !== acc.pubId;
        const isExtendingOwnCrown = hofMeta.champPubId === acc.pubId && allBest >= curChampScore;
        const isClaimingEmptyCrown = (!hofMeta.champPubId || !curChampActive) && allBest > 0;
        if (!isTakingNewCrown && !isExtendingOwnCrown && !isClaimingEmptyCrown) return null;
        return {
            champPubId: acc.pubId, champName: acc.name, champScore: allBest, champEpoch: bestEp,
            prevChampPubId: (hofMeta.champPubId && hofMeta.champPubId !== acc.pubId) ? hofMeta.champPubId : (hofMeta.prevChampPubId || ''),
            crownedAt: (hofMeta.champPubId !== acc.pubId || !hofMeta.crownedAt) ? nowTs : hofMeta.crownedAt,
            resetVer: Math.max(1, Number(hofMeta.resetVer) || 1)
        };
    };

    let nextHof = buildHofCandidate();
    if (nextHof) hofMeta = nextHof;

    reconcileActiveAccountWithPublicState();
    updateTopLeaderBanner();
    refreshInboxBadgeUI(false);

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
        if (hofRes.ok && hofRes.data) hofMeta = { ...hofMeta, ...hofRes.data };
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
// 8. AUDIO ENGINE & LOCAL AUDIO-ONLY INDEXEDDB
// =========================================================================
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
    if (globalSettings.audio.ostMode === 'mitadru') {
        globalSettings.audio.ostMode = 'synth'; syncOstButtonsUI(); saveGlobalSettings();
        showToast('Mitadru.m4a not found — using Cyber-Synth.');
    }
});

const customAudio = new Audio(); customAudio.loop = true;
let customSongObjUrl = null;

function isAppAudible() { return document.visibilityState !== 'hidden' && !document.hidden && !isPortalExiting; }
function safeGain(v) { return Number.isFinite(v) ? Math.max(0.0005, Math.min(1.5, v)) : 0.0005; }
function safeFreq(f) { return Number.isFinite(f) ? Math.max(20, Math.min(18000, f)) : 220; }
function bindAutoDisconnect(sourceNode, ...nodes) {
    sourceNode.onended = () => {
        try { sourceNode.disconnect(); } catch (e) {}
        nodes.forEach(n => { try { if (n) n.disconnect(); } catch (e) {} });
    };
}

function ensureAudioEngine() {
    if (!hasTrustedGesture || isPortalExiting) return null;
    try {
        if (!audioCtx) {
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
            masterGain.gain.setValueAtTime(Math.max(0.0001, globalSettings.audio.master), audioCtx.currentTime);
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
        if (isAppAudible() && audioCtx.state !== 'running') {
            audioCtx.resume().then(() => {
                if (!audioCtx) return;
                nextGameNoteT = audioCtx.currentTime + 0.02; nextMenuNoteT = audioCtx.currentTime + 0.02;
                tickMusicScheduler();
            }).catch(() => {});
        }
        return audioCtx;
    } catch (e) { return null; }
}

function updateEnginePitch() {
    if (!audioCtx || audioCtx.state !== 'running' || !engineGain) return;
    try {
        const now = audioCtx.currentTime, vol = globalSettings.audio.engine;
        if (!gameState.running || gameState.paused || !isAppAudible() || globalSettings.audio.master <= 0.01 || vol <= 0.01) {
            engineGain.gain.setTargetAtTime(0.0001, now, 0.04); engineTurboGain.gain.setTargetAtTime(0.0001, now, 0.04); return;
        }
        const r = Math.max(0.75, Math.min(2.4, (Number(gameState.speedMps) || 24) / 24));
        const hz = safeFreq(78 * r + (gameState.boosting ? 46 : (gameState.braking ? -18 : 0)));
        engineOsc1.frequency.setTargetAtTime(hz, now, 0.04);
        engineOsc2.frequency.setTargetAtTime(safeFreq(hz * 1.498), now, 0.04);
        engineSub.frequency.setTargetAtTime(safeFreq(hz * 0.5), now, 0.04);
        engineLfo.frequency.setTargetAtTime(gameState.boosting ? 44 : 26 * r, now, 0.05);
        engineFilter.frequency.setTargetAtTime(gameState.boosting ? 2400 : (gameState.braking ? 480 : 780 * r), now, 0.05);
        engineFilter.Q.setTargetAtTime(gameState.boosting ? 4.2 : 2.6, now, 0.05);
        engineGain.gain.setTargetAtTime(safeGain(vol * (gameState.boosting ? 0.38 : (gameState.braking ? 0.18 : 0.25))), now, 0.05);
        engineTurbo.frequency.setTargetAtTime(safeFreq(gameState.boosting ? (560 + r * 220) : (280 + r * 90)), now, 0.06);
        engineTurboGain.gain.setTargetAtTime(safeGain(vol * (gameState.boosting ? 0.20 : 0.02)), now, 0.06);
    } catch (e) {}
}

function scheduleMenuNote(t) {
    const v = globalSettings.audio.menuMusic;
    if (!audioCtx || audioCtx.state !== 'running' || globalSettings.audio.master <= 0.01 || v <= 0.01) return;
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
    const v = globalSettings.audio.music;
    if (!audioCtx || audioCtx.state !== 'running' || globalSettings.audio.ostMode !== 'synth' || globalSettings.audio.master <= 0.01 || v <= 0.01) return;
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
    if (!isAppAudible() || !hasTrustedGesture || !isBootSplashDismissed || globalSettings.audio.master <= 0.01) return;
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    if (!gameState.running || gameState.paused) {
        if (nextMenuNoteT < now - 0.05 || nextMenuNoteT > now + 1.0) nextMenuNoteT = now + 0.02;
        let g = 0; while (nextMenuNoteT < now + 0.22 && g++ < 4) { scheduleMenuNote(nextMenuNoteT); nextMenuNoteT += 0.135; }
        nextGameNoteT = 0;
    } else if (globalSettings.audio.ostMode === 'synth') {
        if (nextGameNoteT < now - 0.05 || nextGameNoteT > now + 1.0) nextGameNoteT = now + 0.02;
        let g = 0; while (nextGameNoteT < now + 0.22 && g++ < 4) { scheduleGameNote(nextGameNoteT); nextGameNoteT += 0.1171875; }
        nextMenuNoteT = 0;
    }
}

function startMusicScheduler() {
    if (musicSchedId) clearInterval(musicSchedId);
    musicSchedId = setInterval(tickMusicScheduler, 32);
}

function syncExternalTracks() {
    const play = gameState.running && !gameState.paused && isAppAudible();
    const vol = Math.max(0, Math.min(1, globalSettings.audio.master * globalSettings.audio.music));
    mitadruAudio.volume = vol; customAudio.volume = vol;
    if (!play) { mitadruAudio.pause(); customAudio.pause(); return; }
    if (globalSettings.audio.ostMode === 'mitadru') {
        customAudio.pause();
        if (!mitadruAudio.src || mitadruAudio.src === window.location.href) mitadruAudio.src = 'Mitadru.m4a';
        mitadruAudio.play().catch(() => {});
    } else if (globalSettings.audio.ostMode === 'custom') {
        mitadruAudio.pause();
        if (customAudio.src) customAudio.play().catch(() => {});
    } else { mitadruAudio.pause(); customAudio.pause(); }
}

function playSfx(type) {
    if (globalSettings.audio.master <= 0.01 || !isAppAudible() || !hasTrustedGesture || !isBootSplashDismissed) return;
    const np = performance.now();
    if (lastSfxTs[type] && np - lastSfxTs[type] < 50) return;
    lastSfxTs[type] = np;
    const actx = ensureAudioEngine();
    if (!actx || actx.state !== 'running') return;
    try {
        const now = actx.currentTime, sv = globalSettings.audio.sfx, cv = globalSettings.audio.uiClick;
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
    if (!isAppAudible() || !isBootSplashDismissed) return;
    if (hasTrustedGesture) ensureAudioEngine();
    syncExternalTracks(); updateEnginePitch(); updateEqVisuals(gameState.running && !gameState.paused);
}
function updateEqVisuals(playing) {
    const on = playing && globalSettings.audio.master > 0.01 && globalSettings.audio.music > 0.01;
    document.querySelectorAll('.eq-bar').forEach(b => b.classList.toggle('eq-paused', !on));
}

function unlockAudioFromUserGesture(e) {
    if (e && e.isTrusted) {
        hasTrustedGesture = true;
        if (isBootSplashDismissed) {
            const actx = ensureAudioEngine();
            if (actx && actx.state === 'running') tickMusicScheduler();
        }
    }
}
['click', 'touchend', 'keydown'].forEach(evt => window.addEventListener(evt, unlockAudioFromUserGesture, { capture: true, passive: true }));

async function handleCustomSongUpload(files) {
    if (!activeAccount || !files || !files[0]) return;
    const f = files[0], inp = document.getElementById('customSongFileInput');
    if (inp) inp.value = '';
    if (f.size > 20 * 1024 * 1024) { setTextCached('customSongStatusText', '✕ Exceeds 20 MB'); showToast('Track exceeds 20 MB limit.', 'err'); playSfx('hit'); return; }
    try {
        const arrayBuf = await f.arrayBuffer();
        const db = await openSongsIDB();
        await new Promise((res, rej) => {
            const tx = db.transaction('songs', 'readwrite');
            tx.objectStore('songs').put({
                uid: activeAccount.uid, pilotName: activeAccount.name,
                fileName: f.name, sizeBytes: f.size, mimeType: f.type || 'audio/mpeg', buffer: arrayBuf, ts: Date.now()
            });
            tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
        });
        await loadCustomSongForActiveAccount();
        selectOstMode('custom');
        showToast(`Loaded: ${f.name}`, 'ok'); playSfx('pickup');
    } catch (e) { setTextCached('customSongStatusText', '✕ Upload failed'); showToast('Track upload failed.', 'err'); }
}

async function loadCustomSongForActiveAccount() {
    const stEl = document.getElementById('customSongStatusText'), subEl = document.getElementById('customOstBtnSub'), rmBtn = document.getElementById('removeMyCustomSongBtn');
    if (customSongObjUrl) { URL.revokeObjectURL(customSongObjUrl); customSongObjUrl = null; }
    if (!activeAccount) {
        customAudio.pause(); customAudio.removeAttribute('src');
        if (stEl) stEl.innerText = 'Custom Track (≤ 20 MB)'; if (subEl) subEl.innerText = 'None'; if (rmBtn) rmBtn.classList.add('hidden');
        return;
    }
    try {
        const db = await openSongsIDB();
        const rec = await new Promise(res => { const req = db.transaction('songs', 'readonly').objectStore('songs').get(activeAccount.uid); req.onsuccess = () => res(req.result || null); req.onerror = () => res(null); });
        if (rec && rec.buffer) {
            customSongObjUrl = URL.createObjectURL(new Blob([rec.buffer], { type: rec.mimeType || 'audio/mpeg' }));
            customAudio.src = customSongObjUrl; customAudio.loop = true;
            if (stEl) stEl.innerText = `✓ ${rec.fileName} (${(rec.sizeBytes / 1048576).toFixed(1)} MB)`;
            if (subEl) subEl.innerText = rec.fileName; if (rmBtn) rmBtn.classList.remove('hidden');
        } else {
            customAudio.pause(); customAudio.removeAttribute('src');
            if (stEl) stEl.innerText = 'Custom Track (≤ 20 MB)'; if (subEl) subEl.innerText = 'None'; if (rmBtn) rmBtn.classList.add('hidden');
            if (globalSettings.audio.ostMode === 'custom') selectOstMode('synth');
        }
        renderDevCustomSongsList();
    } catch (e) {}
}

async function clearAllLocalSongsStore() {
    if (customSongObjUrl) { URL.revokeObjectURL(customSongObjUrl); customSongObjUrl = null; }
    customAudio.pause(); customAudio.removeAttribute('src');
    try {
        const db = await openSongsIDB();
        await new Promise(res => { const tx = db.transaction('songs', 'readwrite'); tx.objectStore('songs').clear(); tx.oncomplete = () => res(); tx.onerror = () => res(); });
    } catch (e) {}
    const stEl = document.getElementById('customSongStatusText'), subEl = document.getElementById('customOstBtnSub'), rmBtn = document.getElementById('removeMyCustomSongBtn');
    if (stEl) stEl.innerText = 'Custom Track (≤ 20 MB)'; if (subEl) subEl.innerText = 'None'; if (rmBtn) rmBtn.classList.add('hidden');
    if (globalSettings.audio.ostMode === 'custom') selectOstMode('synth');
}

async function removeCurrentPilotCustomSong() { if (activeAccount) { await deleteCustomSongByUid(activeAccount.uid); showToast('Custom track removed.'); playSfx('uiClick'); } }
async function deleteCustomSongByUid(uid) {
    if (!uid) return;
    try {
        const db = await openSongsIDB();
        await new Promise(res => { const tx = db.transaction('songs', 'readwrite'); tx.objectStore('songs').delete(uid); tx.oncomplete = () => res(); tx.onerror = () => res(); });
    } catch (e) {}
    if (activeAccount && activeAccount.uid === uid) await loadCustomSongForActiveAccount();
    else renderDevCustomSongsList();
}
async function renderDevCustomSongsList() {
    const el = document.getElementById('devCustomSongsList');
    if (!el || !activeAccount || !activeAccount.isDev) return;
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

// =========================================================================
// 9. PRO MODULAR GARAGE COLOR STUDIO (FULL 0-100% HSL ON PC & MOBILE)
// =========================================================================
function toggleGarageNitroPreview() {
    garageNitroPreviewOn = !garageNitroPreviewOn;
    const b = document.getElementById('garageNitroPreviewBtn');
    if (b) { b.innerText = garageNitroPreviewOn ? '🔥 Nitro: ON' : '🔥 Nitro: OFF'; b.className = garageNitroPreviewOn ? 'btn btn-xs btn-amber' : 'btn btn-xs'; }
    playSfx(garageNitroPreviewOn ? 'nitro' : 'uiClick');
}
function triggerGarageEmpPreview() { garageEmpPreviewRadius = 10; playSfx('emp'); }

function selectGarageColorChannel(channelKey) {
    if (!COLOR_CHANNEL_META[channelKey]) return;
    activeGarageChannel = channelKey;
    const cust = activeAccount ? activeAccount.custom : DEFAULT_VEHICLE_CUST;
    activeChannelHsl = hexToHsl(cust[channelKey] || DEFAULT_VEHICLE_CUST[channelKey]);
    syncGarageColorStudioUI(true);
    playSfx('uiClick');
}

function syncGarageColorStudioUI(rebuildSwatches = false) {
    const cust = activeAccount ? activeAccount.custom : DEFAULT_VEHICLE_CUST;
    const ch = activeGarageChannel;
    const meta = COLOR_CHANNEL_META[ch] || COLOR_CHANNEL_META.bodyPrimary;
    const hex = normalizeHexColor(cust[ch], DEFAULT_VEHICLE_CUST[ch]);
    const { h, s, l } = activeChannelHsl;

    Object.keys(COLOR_CHANNEL_META).forEach(k => {
        const tab = document.getElementById(`chanTab_${k}`);
        if (tab) tab.classList.toggle('active', k === ch);
        const dot = document.getElementById(`chanDot_${k}`);
        if (dot) dot.style.background = normalizeHexColor(cust[k], DEFAULT_VEHICLE_CUST[k]);
    });

    const lbl = document.getElementById('colorActiveLabel');
    if (lbl) lbl.innerText = meta.label;
    const prev = document.getElementById('colorActiveSwatch');
    if (prev) prev.style.background = hex;
    const hexInp = document.getElementById('colorHexInput');
    if (hexInp && document.activeElement !== hexInp) hexInp.value = hex.toUpperCase();

    const tS = document.getElementById('colorTrack_s');
    const tL = document.getElementById('colorTrack_l');
    if (tS) tS.style.background = `linear-gradient(90deg, hsl(${h},0%,${l}%), hsl(${h},100%,${l}%))`;
    if (tL) tL.style.background = `linear-gradient(90deg, #000000 0%, hsl(${h},${s}%,50%) 50%, #ffffff 100%)`;

    const thH = document.getElementById('colorThumb_h');
    const thS = document.getElementById('colorThumb_s');
    const thL = document.getElementById('colorThumb_l');
    if (thH) { thH.style.left = `${(h / 359) * 100}%`; thH.style.background = `hsl(${h},100%,50%)`; }
    if (thS) { thS.style.left = `${s}%`; thS.style.background = hex; }
    if (thL) { thL.style.left = `${l}%`; thL.style.background = hex; }

    setTextCached('colorVal_h', `${h}°`);
    setTextCached('colorVal_s', `${s}%`);
    setTextCached('colorVal_l', `${l}%`);

    const swBox = document.getElementById('garageSwatchesGrid');
    if (swBox) {
        if (rebuildSwatches || !swBox.children.length) {
            swBox.innerHTML = meta.swatches.map(swHex =>
                `<button type="button" class="swatch-btn ${swHex.toLowerCase() === hex ? 'active' : ''}" data-hex="${swHex.toLowerCase()}" style="background:${swHex};" onclick="pickGarageSwatch('${swHex}')"></button>`
            ).join('');
        } else {
            Array.from(swBox.children).forEach(btn => {
                btn.classList.toggle('active', btn.dataset.hex === hex);
            });
        }
    }
}

function commitActiveColorChange(syncImmediately = false) {
    if (!activeAccount) return;
    refreshMenuAccountUI();
    if (colorSyncDebounceTimer) { clearTimeout(colorSyncDebounceTimer); colorSyncDebounceTimer = null; }
    const doSave = () => { if (activeAccount) saveAccountCustomizationAtomic(activeAccount); };
    if (syncImmediately) doSave();
    else colorSyncDebounceTimer = setTimeout(() => { colorSyncDebounceTimer = null; doSave(); }, 550);
}

function applyLiveHslToActiveChannel(h, s, l, isFinalRelease = false) {
    if (!activeAccount) return;
    activeChannelHsl = {
        h: Math.max(0, Math.min(359, Math.round(h))),
        s: Math.max(0, Math.min(100, Math.round(s))),
        l: Math.max(0, Math.min(100, Math.round(l)))
    };
    const hex = hslToHex(activeChannelHsl.h, activeChannelHsl.s, activeChannelHsl.l);
    activeAccount.custom[activeGarageChannel] = hex;
    syncGarageColorStudioUI(false);
    if (isFinalRelease) commitActiveColorChange(true);
    else {
        if (colorSyncDebounceTimer) clearTimeout(colorSyncDebounceTimer);
        colorSyncDebounceTimer = setTimeout(() => commitActiveColorChange(false), 450);
    }
}

function pickGarageSwatch(hex) {
    if (!activeAccount) return;
    const clean = normalizeHexColor(hex, DEFAULT_VEHICLE_CUST[activeGarageChannel]);
    activeAccount.custom[activeGarageChannel] = clean;
    activeChannelHsl = hexToHsl(clean);
    syncGarageColorStudioUI(false);
    commitActiveColorChange(true);
    playSfx('uiClick');
}

function handleColorHexInput(rawVal) {
    if (!activeAccount) return;
    const val = String(rawVal || '').trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(val)) {
        const clean = normalizeHexColor(val);
        activeAccount.custom[activeGarageChannel] = clean;
        activeChannelHsl = hexToHsl(clean);
        syncGarageColorStudioUI(false);
        commitActiveColorChange(false);
    }
}

(function bindProColorStudioTracks() {
    let activeTrack = null;

    function computeRatioFromPointer(trackEl, e) {
        const r = trackEl.getBoundingClientRect();
        const rotated = Boolean(isMobileHardware && window.innerHeight > window.innerWidth);
        const ratio = rotated
            ? (e.clientY - r.top) / Math.max(1, r.height)
            : (e.clientX - r.left) / Math.max(1, r.width);
        return Math.max(0, Math.min(1, ratio));
    }

    function applyTrackPointer(trackEl, axis, e, isFinal) {
        const ratio = computeRatioFromPointer(trackEl, e);
        let { h, s, l } = activeChannelHsl;
        if (axis === 'h') h = Math.round(ratio * 359);
        else if (axis === 's') s = Math.round(ratio * 100);
        else if (axis === 'l') l = Math.round(ratio * 100);
        applyLiveHslToActiveChannel(h, s, l, isFinal);
    }

    ['h', 's', 'l'].forEach(axis => {
        const el = document.getElementById(`colorTrack_${axis}`);
        if (!el) return;
        el.addEventListener('pointerdown', e => {
            if (!activeAccount) return;
            e.preventDefault(); e.stopPropagation();
            activeTrack = el;
            if (el.setPointerCapture) { try { el.setPointerCapture(e.pointerId); } catch (err) {} }
            applyTrackPointer(el, axis, e, false);
        });
        el.addEventListener('pointermove', e => {
            if (activeTrack !== el) return;
            e.preventDefault(); e.stopPropagation();
            applyTrackPointer(el, axis, e, false);
        });
        const endDrag = e => {
            if (activeTrack !== el) return;
            e.preventDefault(); e.stopPropagation();
            applyTrackPointer(el, axis, e, true);
            activeTrack = null;
        };
        el.addEventListener('pointerup', endDrag);
        el.addEventListener('pointercancel', endDrag);
    });
})();

function buildGarageUI() {
    const cust = activeAccount ? activeAccount.custom : DEFAULT_VEHICLE_CUST;
    const nb = document.getElementById('garageNitroPreviewBtn');
    if (nb) { nb.innerText = garageNitroPreviewOn ? '🔥 Nitro: ON' : '🔥 Nitro: OFF'; nb.className = garageNitroPreviewOn ? 'btn btn-xs btn-amber' : 'btn btn-xs'; }

    activeChannelHsl = hexToHsl(cust[activeGarageChannel] || DEFAULT_VEHICLE_CUST[activeGarageChannel]);
    syncGarageColorStudioUI(true);

    const grid = document.getElementById('nitroSkinSelectorGrid');
    if (grid) {
        grid.innerHTML = SEASON_FX_SKINS.map(sk => {
            const unl = hasNitroSkinUnlocked(activeAccount, sk.id), eq = (cust.nitroSkin || 'standard') === sk.id, statusLbl = getSkinStatusLabel(activeAccount, sk.id);
            const tierBadge = sk.tier === 'alltime1' ? '<span class="badge badge-violet mono" style="font-size:8px;">ALL-TIME #1</span>' : (sk.tier === 'top5' ? '<span class="badge badge-amber mono" style="font-size:8px;">TOP 5</span>' : '');
            if (!unl) return `<div class="recessed-well ${sk.cardClass}" style="padding:8px 10px;opacity:0.56;"><div class="row-between"><span class="mono" style="font-size:10.5px;font-weight:700;color:#cbd5e1;">🔒 ${sk.name}</span>${tierBadge}</div><div style="font-size:9.5px;color:var(--text-muted);margin-top:3px;line-height:1.35;">${sk.desc}</div><div class="mono" style="font-size:8.5px;color:#fcd34d;margin-top:4px;">${statusLbl}</div></div>`;
            return `<button type="button" class="recessed-well ${sk.cardClass}" style="padding:8px 10px;text-align:left;cursor:pointer;border-width:${eq ? '1.8px' : '1px'};box-shadow:${eq ? '0 0 0 1px rgba(56,189,248,0.6)' : 'none'};" onclick="selectNitroSkin('${sk.id}')"><div class="row-between"><strong style="font-size:11px;color:#fff;">${sk.name}</strong><div class="row" style="gap:4px;">${tierBadge}${eq ? '<span class="badge badge-sky mono" style="font-size:8px;">ON</span>' : ''}</div></div><div style="font-size:9.5px;color:#cbd5e1;margin-top:3px;line-height:1.35;">${sk.desc}</div><div class="mono" style="font-size:8.5px;color:#34d399;margin-top:4px;">${statusLbl}</div></button>`;
        }).join('');
    }
    setTextCached('nitroSkinAccessHint', activeAccount && activeAccount.isDev ? 'Dev: All Unlocked' : 'All-Time #1 & Top 5');
}

function applyGaragePreset(k) {
    if (!activeAccount || !GARAGE_PRESETS[k]) return;
    activeAccount.custom = { ...activeAccount.custom, ...GARAGE_PRESETS[k] };
    activeChannelHsl = hexToHsl(activeAccount.custom[activeGarageChannel]);
    syncGarageColorStudioUI(false);
    commitActiveColorChange(true);
    playSfx('uiClick');
}
function selectNitroSkin(id) {
    if (!activeAccount || !hasNitroSkinUnlocked(activeAccount, id)) return;
    activeAccount.custom.nitroSkin = id;
    buildGarageUI(); refreshQuickLoadoutStrip();
    commitActiveColorChange(true);
    const sk = SEASON_FX_SKINS.find(s => s.id === id);
    if (sk) showToast(`Equipped ${sk.name}`, 'ok'); playSfx('pickup');
}
function resetVehicleCustomization() {
    if (!activeAccount) return;
    activeAccount.custom = { ...DEFAULT_VEHICLE_CUST };
    activeChannelHsl = hexToHsl(activeAccount.custom[activeGarageChannel]);
    buildGarageUI();
    commitActiveColorChange(true);
    showToast('Vehicle colors reset.');
}

// =========================================================================
// 10. GAME STATE, PHYSICS & FAIR SPAWNER
// =========================================================================
const gameState = {
    running: false, paused: false, score: 0, epoch: 1, combo: 1.0, nearMisses: 0,
    armor: 100, nitroFuel: 100, empCharge: 100, distanceM: 0, speedMps: 25,
    targetLane: 0, egoLaneX: 0, egoRoll: 0, boosting: false, braking: false,
    slowMoTimer: 0, invulnTimer: 0, hitFlashTimer: 0, launchGraceTimer: 0,
    pbStartBest: 0, pbBeatNotified: false,
    empWaveRadius: 0, empFlashAlpha: 0, screenShake: 0,
    ep250WarnTriggered: false, ep250WarnTimer: 0,
    viewW: window.innerWidth, viewH: window.innerHeight,
    hazards: [], pickups: [], FloatingTexts: [], empFX: [], sparkFX: [], ringFX: [], stars: []
};

const STAR_COLORS = ['#ffffff', '#7dd3fc', '#f472b6', '#c084fc', '#fde68a', '#00f5d4'];
for (let i = 0; i < 85; i++) gameState.stars.push({ x: Math.random(), y: Math.random() * 0.41, s: Math.random() * 1.8 + 0.6, sp: Math.random() * 0.25 + 0.06, col: STAR_COLORS[i % STAR_COLORS.length] });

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

const REAL_LIFE_HAZARD_DIMS = { 0: { w: 20, h: 22 }, 1: { w: 28, h: 29 }, 2: { w: 24, h: 21 }, 3: { w: 13, h: 21 }, 4: { w: 13, h: 22 }, 5: { w: 18, h: 17 }, 6: { w: 22, h: 10 }, 7: { w: 26, h: 9 } };
const CLASS_SCALE_STOPPERS = {
    0: { laneFrac: 0.38, zStop: 2.25, unitW: 20 }, 1: { laneFrac: 0.48, zStop: 2.35, unitW: 28 },
    2: { laneFrac: 0.44, zStop: 2.20, unitW: 24 }, 3: { laneFrac: 0.26, zStop: 2.30, unitW: 13 },
    4: { laneFrac: 0.24, zStop: 2.35, unitW: 13 }, 5: { laneFrac: 0.27, zStop: 2.40, unitW: 18 },
    6: { laneFrac: 0.46, zStop: 2.20, unitW: 22 }, 7: { laneFrac: 0.56, zStop: 2.15, unitW: 26 },
    pickup: { laneFrac: 0.22, zStop: 2.30, unitW: 12 }
};

let spawnAccum = 0, pickupAccum = 0, radarAngle = Math.PI, lastHudTs = 0;
let fairBag = [], variantCounters = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
let cachedGradients = { key: '', sky: null, sun: null };

function getNextFairHazardClass() {
    if (!fairBag.length) {
        fairBag = [0, 1, 2, 3, 4, 5, 6, 7];
        for (let i = fairBag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = fairBag[i]; fairBag[i] = fairBag[j]; fairBag[j] = t; }
    }
    return IDD_HAZARD_CLASSES[fairBag.pop()];
}

function initHazardVariant(hz) {
    const cid = hz.cls.id, vCount = (variantCounters[cid] = (variantCounters[cid] || 0) + 1), rngBit = vCount + (Math.random() < 0.35 ? 1 : 0);
    if (cid === 0) {
        hz.variantIdx = rngBit % 2;
        hz.palette = hz.variantIdx === 0
            ? { roof: '#fde047', roofSide: '#ca8a04', bodyTop: '#facc15', bodyBot: '#111827', side: '#eab308', trim: '#f59e0b', glass: '#7dd3fc' }
            : { roof: '#fde047', roofSide: '#ca8a04', bodyTop: '#0ea5e9', bodyBot: '#0c4a6e', side: '#0369a1', trim: '#38bdf8', glass: '#e0f2fe' };
    } else if (cid === 1) {
        hz.subType = (rngBit % 2 === 0) ? 'bus' : 'truck';
        hz.variantIdx = hz.subType === 'bus' ? ((vCount >> 1) % 2) : ((vCount >> 1) % 3);
        hz.palette = hz.subType === 'bus'
            ? (hz.variantIdx === 0
                ? { top: '#3b82f6', body: '#1d4ed8', bot: '#0f172a', side: '#1e3a8a', stripe: '#38bdf8', trim: '#93c5fd' }
                : { top: '#f43f5e', body: '#dc2626', bot: '#1f080c', side: '#881337', stripe: '#facc15', trim: '#fda4af' })
            : [
                { cab: '#f97316', cabSide: '#9a3412', cargo: '#c2410c', cargoSide: '#7c2d12', cargoTop: '#fdba74', trim: '#facc15' },
                { cab: '#10b981', cabSide: '#065f46', cargo: '#047857', cargoSide: '#022c22', cargoTop: '#6ee7b7', trim: '#6ee7b7' },
                { cab: '#38bdf8', cabSide: '#0369a1', cargo: '#1d4ed8', cargoSide: '#172554', cargoTop: '#93c5fd', trim: '#bae6fd' }
              ][hz.variantIdx];
    } else if (cid === 2) {
        hz.variantIdx = vCount % 5;
        hz.palette = [
            { top: '#0ea5e9', bot: '#0c4a6e', side: '#0369a1', trim: '#38bdf8', canopy: '#bae6fd' },
            { top: '#ef4444', bot: '#7f1d1d', side: '#991b1b', trim: '#fda4af', canopy: '#fecdd3' },
            { top: '#f59e0b', bot: '#78350f', side: '#b45309', trim: '#fde047', canopy: '#fef08a' },
            { top: '#10b981', bot: '#064e3b', side: '#047857', trim: '#6ee7b7', canopy: '#a7f3d0' },
            { top: '#a855f7', bot: '#4c1d95', side: '#6b21a8', trim: '#d8b4fe', canopy: '#f3e8ff' }
        ][hz.variantIdx];
    } else if (cid === 3) {
        hz.variantIdx = vCount % 3;
        hz.palette = [
            { main: '#22c55e', dark: '#14532d', trim: '#86efac', visor: '#00f5d4' },
            { main: '#ef4444', dark: '#7f1d1d', trim: '#fca5a5', visor: '#fde047' },
            { main: '#3b82f6', dark: '#1e3a8a', trim: '#c084fc', visor: '#38bdf8' }
        ][hz.variantIdx];
    } else if (cid === 4) {
        hz.subType = (rngBit % 2 === 0) ? 'boy' : 'girl';
        hz.variantIdx = (vCount >> 1) % 2;
        hz.palette = hz.subType === 'boy'
            ? (hz.variantIdx === 0
                ? { top: '#0ea5e9', dark: '#0369a1', trim: '#7dd3fc', hair: '#0f172a', skin: '#fed7aa' }
                : { top: '#ef4444', dark: '#991b1b', trim: '#fca5a5', hair: '#1c1917', skin: '#fdba74' })
            : (hz.variantIdx === 0
                ? { top: '#ec4899', dark: '#9d174d', trim: '#f9a8d4', hair: '#1c1917', skin: '#fed7aa' }
                : { top: '#a855f7', dark: '#6b21a8', trim: '#d8b4fe', hair: '#27170e', skin: '#fdba74' });
    } else if (cid === 5) {
        hz.subType = (rngBit % 2 === 0) ? 'dog' : 'cat';
        hz.variantIdx = (vCount >> 1) % 2;
        hz.palette = hz.subType === 'dog'
            ? (hz.variantIdx === 0
                ? { coat: '#f59e0b', dark: '#b45309', belly: '#fef3c7', collar: '#ef4444', outline: '#fde68a' }
                : { coat: '#d97706', dark: '#78350f', belly: '#ffedd5', collar: '#00f5d4', outline: '#fed7aa' })
            : (hz.variantIdx === 0
                ? { coat: '#fb923c', dark: '#c2410c', belly: '#ffedd5', eye: '#4ade80', outline: '#fed7aa' }
                : { coat: '#cbd5e1', dark: '#475569', belly: '#ffffff', eye: '#facc15', outline: '#f8fafc' });
    } else if (cid === 7) hz.variantIdx = rngBit % 2;
}

function getDistanceForEpoch(ep) { const e = Math.max(1, Math.floor(ep)); return e <= 250 ? (e - 1) * 70 : 249 * 70 + EPOCH_250_LENGTH_M + (e - 251) * 70; }
function getEpochFromDistance(distM) { const s = 249 * 70, e = s + EPOCH_250_LENGTH_M; if (distM < s) return 1 + Math.floor(distM / 70); if (distM < e) return 250; return 251 + Math.floor((distM - e) / 70); }
function getEpochProgressRatio(distM) {
    const s = 249 * 70, e = s + EPOCH_250_LENGTH_M;
    if (distM < s) return (distM % 70) / 70;
    if (distM < e) return (distM - s) / EPOCH_250_LENGTH_M;
    return ((distM - e) % 70) / 70;
}

function isBiomeUnlockedForAccount(idx) {
    if (activeAccount && activeAccount.isDev) return true;
    const b = BIOME_THEMES[idx]; if (!b) return false;
    const maxEp = Math.max((activeAccount && activeAccount.stats.bestEpoch) || 1, gameState.epoch || 1);
    if (b.isEpoch250Special) return Boolean((activeAccount && activeAccount.stats.completedEpoch250) || maxEp >= 251);
    return maxEp >= (b.unlockEpoch || 1);
}

function projectX(laneOffset, zSafe, W, H, roadCurve = 0) {
    const scale = (H * 0.85) / zSafe, zNorm = zSafe * 0.0181818;
    return W * 0.5 + ((laneOffset - gameState.egoLaneX * 0.82) * LANE_WIDTH_M) * scale * 0.24 + roadCurve * (zNorm * zNorm) * (W * 0.22);
}
function projectY(zSafe, yMeters, H) { return (H * 0.42) + (1.72 - yMeters) * ((H * 0.85) / zSafe) * 0.36; }

function getRigidPerspectiveScale(zSafe, W, H, key) {
    const st = CLASS_SCALE_STOPPERS[key] || CLASS_SCALE_STOPPERS.pickup;
    if (globalSettings.graphics.real3d) {
        const zC = Math.max(0.80, Math.min(60.0, zSafe));
        const sAt = (LANE_WIDTH_M * ((H * 0.85) / st.zStop) * 0.24 * st.laneFrac) / st.unitW;
        return sAt * Math.pow(st.zStop / zC, 0.80);
    }
    const zC = Math.max(1.25, Math.min(60.0, zSafe));
    const sAt = (LANE_WIDTH_M * ((H * 0.85) / st.zStop) * 0.24 * st.laneFrac) / st.unitW;
    return zC >= st.zStop ? sAt * Math.pow(st.zStop / zC, 0.85) : sAt * Math.pow(st.zStop / zC, 0.22);
}

function spawnFloat(text, color, oy = -42) {
    if (!globalSettings.graphics.transitions) return;
    if (gameState.FloatingTexts.length > 4) gameState.FloatingTexts.shift();
    const s = String(text);
    gameState.FloatingTexts.push({ text: s, pillW: Math.round(s.length * 7.6 + 18), color, x: gameState.viewW * 0.5, y: gameState.viewH * 0.42 + oy, life: 1.0 });
}

function spawnKineticBurst(lane, z, color, count = 10, spread = 95) {
    if (!globalSettings.graphics.transitions || !globalSettings.graphics.real3d) return;
    const cap = isMobileHardware ? 18 : 30;
    const n = isMobileHardware ? Math.max(4, Math.floor(count * 0.55)) : count;
    for (let i = 0; i < n; i++) {
        if (gameState.sparkFX.length >= cap) gameState.sparkFX.shift();
        const ang = (i / n) * Math.PI * 2 + Math.random() * 0.45;
        const spd = spread * (0.45 + Math.random() * 0.65);
        gameState.sparkFX.push({
            lane, z: Math.max(0.85, z),
            ox: 0, oy: 0,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd * 0.65 - 28,
            sz: 2.2 + Math.random() * 2.2,
            col: i % 3 === 0 ? '#ffffff' : color,
            life: 1.0
        });
    }
}

function spawnKineticRing(lane, z, color, maxRadius = 72) {
    if (!globalSettings.graphics.transitions || !globalSettings.graphics.real3d) return;
    if (gameState.ringFX.length >= 5) gameState.ringFX.shift();
    gameState.ringFX.push({ lane, z: Math.max(0.95, z), color, maxRadius, life: 1.0 });
}

function syncEpoch250Banners() {
    const alertEl = document.getElementById('epoch250Alert'), banEl = document.getElementById('singularityBanner');
    if (!gameState.running) { if (alertEl) alertEl.style.display = 'none'; if (banEl) banEl.style.display = 'none'; return; }
    if (gameState.ep250WarnTimer > 0) { if (alertEl) alertEl.style.display = 'flex'; if (banEl) banEl.style.display = 'none'; }
    else { if (alertEl) alertEl.style.display = 'none'; if (banEl) banEl.style.display = (gameState.epoch === 250) ? 'flex' : 'none'; }
}

function triggerEpoch250Warning() { gameState.ep250WarnTriggered = true; gameState.ep250WarnTimer = 2.8; syncEpoch250Banners(); playSfx('siren250'); }

function syncBiomeForEpoch(isInit = false) {
    if (gameState.epoch === 250) {
        biomeIdx = EPOCH_250_INDEX; cachedGradients.key = '';
        if (!gameState.ep250WarnTriggered) triggerEpoch250Warning(); else syncEpoch250Banners();
    } else {
        syncEpoch250Banners();
        if (gameState.epoch === 251 && !isInit) {
            if (activeAccount) {
                activeAccount.stats.completedEpoch250 = true;
                fbPlayerAtomicPatch(activeAccount, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
            }
            spawnFloat('🏆 EPOCH 250 SURVIVED! COSMIC SINGULARITY UNLOCKED!', '#fbbf24', -58);
        }
        if (globalSettings.autoCycleBiomes) {
            const pool = isBiomeUnlockedForAccount(EPOCH_250_INDEX) ? 14 : 13, nextIdx = Math.floor((gameState.epoch - 1) / 10) % pool;
            if (nextIdx !== biomeIdx || isInit) { biomeIdx = nextIdx; cachedGradients.key = ''; if (!isInit) spawnFloat(`🌍 ${BIOME_THEMES[biomeIdx].label.toUpperCase()}`, '#38bdf8', -48); }
        } else { biomeIdx = isBiomeUnlockedForAccount(globalSettings.selectedBiomeIdx) ? globalSettings.selectedBiomeIdx : 0; cachedGradients.key = ''; }
    }
    setTextCached('hudBiomeName', BIOME_THEMES[biomeIdx].label);
}

function checkPhantomFlash(prevLane) {
    for (let i = 0; i < gameState.hazards.length; i++) {
        const h = gameState.hazards[i];
        if (!h.nearMissed && Math.abs(h.lane - prevLane) < 0.72 && h.z > EGO_Z_REAR && h.z < 10.5) {
            h.nearMissed = true; gameState.nearMisses++;
            gameState.combo = Math.min(8.0, +(gameState.combo + 0.5).toFixed(1));
            const bonus = Math.round(250 * gameState.combo);
            gameState.score += bonus; gameState.nitroFuel = Math.min(100, gameState.nitroFuel + 18); gameState.empCharge = Math.min(100, gameState.empCharge + 14);
            if (!globalSettings.graphics.real3d && globalSettings.graphics.transitions) gameState.slowMoTimer = 0.42;
            playSfx('phantom');
            spawnKineticRing(h.lane, h.z, '#00f5d4', 82);
            spawnKineticBurst(h.lane, h.z, '#00f5d4', 9, 105);
            spawnFloat(`⚡ PHANTOM FLASH +${bonus}`, '#00f5d4', -45); break;
        }
    }
}

function setDiscreteTargetLane(laneInt) {
    const c = Math.max(-2, Math.min(2, Math.round(laneInt))), prev = Math.round(gameState.targetLane);
    if (c !== prev) { gameState.targetLane = c; gameState.egoRoll = (c > prev ? 1 : -1) * 0.14; playSfx('steer'); checkPhantomFlash(prev); }
}
function steerLane(dir) { if (gameState.running && !gameState.paused) setDiscreteTargetLane(Math.round(gameState.targetLane) + dir); }
function setBoosting(active) { const next = Boolean(active && gameState.nitroFuel > 2); if (next && !gameState.boosting && gameState.running && !gameState.paused) playSfx('nitro'); gameState.boosting = next; }
function setBraking(active) { gameState.braking = Boolean(active); }

function triggerNeuralEmp() {
    if (!gameState.running || gameState.paused) return;
    const god = Boolean(devGodModeActive && activeAccount && activeAccount.isDev);
    if (!god && gameState.empCharge < 100) { spawnFloat('⚡ EMP CHARGING...', '#94a3b8', -20); return; }
    if (!god) gameState.empCharge = 0;
    gameState.empWaveRadius = 1; gameState.empFlashAlpha = 0.45;
    if (globalSettings.graphics.shake) gameState.screenShake = 10;
    playSfx('emp');

    const cust = activeAccount ? activeAccount.custom : DEFAULT_VEHICLE_CUST, chroma = getSkinChromaPalette(cust.nitroSkin, cust, performance.now());
    const empCol = chroma.empPrimary, empSec = chroma.empSecondary;

    for (let i = 0; i < gameState.hazards.length; i++) {
        const h = gameState.hazards[i], shards = [], cnt = isMobileHardware ? 10 : 16;
        const mainCol = (h.palette && (h.palette.top || h.palette.main || h.palette.coat || h.palette.bodyTop)) || h.cls.color || '#38bdf8';
        for (let s = 0; s < cnt; s++) {
            const ang = (s / cnt) * Math.PI * 2 + Math.random() * 0.35, spd = 24 + Math.random() * 50;
            shards.push({ vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 22, sz: 2 + Math.random() * 2.4, col: s % 3 === 0 ? '#ffffff' : (s % 2 === 0 ? empCol : (chroma.isAllInOne ? empSec : mainCol)) });
        }
        gameState.empFX.push({ lane: h.lane, z: Math.max(0.9, h.z), cls: h.cls, mainCol, empCol, empSec, life: 1.0, shards });
    }
    const cleared = gameState.hazards.length, bonus = cleared * Math.round(160 * gameState.combo);
    gameState.score += bonus; gameState.hazards = [];
    spawnFloat(`⚡ EMP VAPORIZED ${cleared} HAZARDS! +${bonus}`, empCol, -60);
    updateHudDOM(true);
}

function updateGamePhysics(dt, now) {
    if (!gameState.running) {
        menuCruiseDist += dt * 18;
        const swayTarget = Math.sin(now * 0.00055) * 0.85;
        gameState.egoLaneX += (swayTarget - gameState.egoLaneX) * (1 - Math.exp(-3.5 * dt));
        gameState.egoRoll = Math.cos(now * 0.00055) * 0.06;
        return;
    }
    if (gameState.paused) return;

    const god = Boolean(devGodModeActive && activeAccount && activeAccount.isDev);
    if (god) { gameState.armor = 100; gameState.nitroFuel = 100; gameState.empCharge = 100; }

    if (gameState.launchGraceTimer > 0) gameState.launchGraceTimer = Math.max(0, gameState.launchGraceTimer - dt);
    if (gameState.ep250WarnTimer > 0) { gameState.ep250WarnTimer = Math.max(0, gameState.ep250WarnTimer - dt); if (gameState.ep250WarnTimer <= 0) syncEpoch250Banners(); }
    if (gameState.invulnTimer > 0) gameState.invulnTimer = Math.max(0, gameState.invulnTimer - dt);
    if (gameState.hitFlashTimer > 0) { gameState.hitFlashTimer = Math.max(0, gameState.hitFlashTimer - dt); if (gameState.hitFlashTimer <= 0) document.getElementById('atmosphereOverlay').classList.remove('hit-flash'); }

    const activeDiffKey = (gameState.epoch === 250) ? 'void' : globalSettings.difficulty;
    const diff = DIFFICULTY_PRESETS[activeDiffKey] || DIFFICULTY_PRESETS.easy;
    let timeScale = 1.0;
    if (!globalSettings.graphics.real3d && gameState.slowMoTimer > 0) {
        gameState.slowMoTimer = Math.max(0, gameState.slowMoTimer - dt);
        timeScale = 0.50;
    } else gameState.slowMoTimer = 0;
    const effDt = dt * timeScale;

    const distTo250 = (249 * 70) - gameState.distanceM;
    if (!gameState.ep250WarnTriggered && distTo250 > 0 && distTo250 <= gameState.speedMps * 3.1) triggerEpoch250Warning();

    const prevEp = gameState.epoch;
    gameState.epoch = getEpochFromDistance(gameState.distanceM);
    if (gameState.epoch !== prevEp) syncBiomeForEpoch(false);

    const lvlScale = Math.max(0.55, 1.0 - Math.min(0.45, (gameState.epoch - 1) * 0.0025));
    if (!god) {
        if (gameState.boosting) { gameState.nitroFuel = Math.max(0, gameState.nitroFuel - dt * 24); if (gameState.nitroFuel <= 0) gameState.boosting = false; }
        else gameState.nitroFuel = Math.min(100, gameState.nitroFuel + dt * diff.nitroRegen * lvlScale);
        gameState.empCharge = Math.min(100, gameState.empCharge + dt * diff.empRegen * lvlScale);
    }

    const endlessBonus = Math.min(15, Math.log2(1 + gameState.epoch) * 2.1), baseCruise = (24 + endlessBonus) * diff.speedMul;
    const targetSpd = gameState.boosting ? baseCruise * 1.44 : (gameState.braking ? baseCruise * 0.52 : baseCruise);
    gameState.speedMps += (targetSpd - gameState.speedMps) * (1 - Math.exp(-8 * dt));
    gameState.distanceM += gameState.speedMps * effDt;
    gameState.score += Math.round(gameState.speedMps * effDt * gameState.combo * diff.scoreMul * 1.35);

    if (!gameState.pbBeatNotified && gameState.pbStartBest > 0 && gameState.score > gameState.pbStartBest) {
        gameState.pbBeatNotified = true; playSfx('pickup'); spawnKineticRing(gameState.egoLaneX, EGO_Z_CENTER, '#fcd34d', 94); spawnFloat('👑 NEW PERSONAL BEST!', '#fcd34d', -64);
    }
    updateEnginePitch();

    const laneDiff = gameState.targetLane - gameState.egoLaneX;
    if (Math.abs(laneDiff) < 0.003) { gameState.egoLaneX = gameState.targetLane; gameState.egoRoll *= Math.exp(-16 * dt); }
    else { gameState.egoLaneX += laneDiff * (1 - Math.exp(-18 * dt)); gameState.egoRoll += (Math.max(-0.16, Math.min(0.16, laneDiff * 0.14)) - gameState.egoRoll) * (1 - Math.exp(-16 * dt)); }

    if (gameState.screenShake > 0) gameState.screenShake = Math.max(0, gameState.screenShake - dt * 28);
    if (gameState.empWaveRadius > 0) {
        const maxEmpR = Math.hypot(gameState.viewW, gameState.viewH) * 0.95;
        gameState.empWaveRadius += dt * (maxEmpR * 2.2);
        if (gameState.empWaveRadius > maxEmpR) gameState.empWaveRadius = 0;
    }
    if (gameState.empFlashAlpha > 0) gameState.empFlashAlpha = Math.max(0, gameState.empFlashAlpha - dt * 1.35);

    if (gameState.launchGraceTimer <= 0) {
        spawnAccum += gameState.speedMps * effDt;
        const spawnInt = Math.max(17.0, diff.spawnMeters - Math.min(8.5, Math.log2(1 + gameState.epoch) * 1.25));
        if (spawnAccum >= spawnInt) {
            spawnAccum = 0;
            const occ = new Set();
            for (let i = 0; i < gameState.hazards.length; i++) if (gameState.hazards[i].z > 46) occ.add(Math.round(gameState.hazards[i].lane));
            const free = LANES.filter(l => !occ.has(l));
            if (free.length >= 2) {
                const cls = getNextFairHazardClass(), lane = free[Math.floor(Math.random() * free.length)];
                const hz = { cls, lane, z: 60.0, speedMps: cls.speedMul * baseCruise * 0.52, dgi: +(Math.random() * 0.18 + 0.02).toFixed(2), phase: Math.random() * Math.PI * 2, nearMissed: false };
                initHazardVariant(hz); gameState.hazards.push(hz);
            }
        }
    }

    pickupAccum += gameState.speedMps * effDt;
    if (pickupAccum >= (diff.pickupSpacing / lvlScale) && gameState.pickups.length < 2) {
        pickupAccum = 0; const r = Math.random();
        gameState.pickups.push({ lane: LANES[Math.floor(Math.random() * LANES.length)], z: 58.0, type: r < 0.3333 ? 'nitro' : (r < 0.6667 ? 'emp' : 'hull'), spin: 0 });
    }

    const hitThresh = 0.56 + (diff.hitboxScale - 0.75) * 0.50;
    const minRelSpd = globalSettings.graphics.real3d ? 6 : 4;
    for (let i = gameState.hazards.length - 1; i >= 0; i--) {
        const h = gameState.hazards[i];
        h.z -= Math.max(minRelSpd, gameState.speedMps - h.speedMps) * effDt;
        if (h.z <= EGO_Z_FRONT + 0.35 && h.z >= EGO_Z_REAR - 0.22) {
            const lat = Math.min(Math.abs(h.lane - gameState.egoLaneX), Math.abs(h.lane - gameState.targetLane));
            if (lat < hitThresh) {
                gameState.hazards.splice(i, 1);
                if (gameState.invulnTimer <= 0) {
                    playSfx('hit');
                    spawnKineticBurst(gameState.egoLaneX, EGO_Z_FRONT, '#f97316', 12, 135);
                    spawnKineticRing(gameState.egoLaneX, EGO_Z_FRONT, '#ef4444', 72);
                    if (globalSettings.graphics.shake) gameState.screenShake = 9;
                    if (!god) {
                        gameState.combo = 1.0;
                        const dmg = Math.round((h.cls.flat ? 12 : 19) * diff.hitboxScale);
                        gameState.armor = Math.max(0, gameState.armor - dmg);
                        gameState.invulnTimer = 0.36; gameState.hitFlashTimer = 0.22;
                        document.getElementById('atmosphereOverlay').classList.add('hit-flash');
                        spawnFloat(`💥 IMPACT: ${h.cls.name.toUpperCase()} (-${dmg}% HULL)`, '#ef4444', -26);
                    }
                    updateHudDOM(true);
                    if (gameState.armor <= 0 && !god) { triggerGameOver(); return; }
                }
                continue;
            }
        }
        if (h.z < 0.70) { gameState.score += Math.round(h.cls.points * gameState.combo * diff.scoreMul); gameState.hazards.splice(i, 1); }
    }

    const fillMul = diff.pickupScale * lvlScale;
    for (let i = gameState.pickups.length - 1; i >= 0; i--) {
        const p = gameState.pickups[i]; p.z -= gameState.speedMps * effDt; p.spin += dt * 4.5;
        if (p.z <= EGO_Z_FRONT + 0.8 && p.z >= EGO_Z_REAR - 0.35 && Math.abs(p.lane - gameState.egoLaneX) < 0.68) {
            playSfx('pickup');
            const pkCol = p.type === 'nitro' ? '#fbbf24' : (p.type === 'emp' ? '#38bdf8' : '#10b981');
            spawnKineticBurst(gameState.egoLaneX, EGO_Z_CENTER, pkCol, 10, 105);
            spawnKineticRing(gameState.egoLaneX, EGO_Z_CENTER, pkCol, 64);
            if (p.type === 'nitro') { const g = Math.max(15, Math.round(42 * fillMul)); gameState.nitroFuel = Math.min(100, gameState.nitroFuel + g); gameState.score += Math.round(280 * gameState.combo); spawnFloat(`🟨 NITRO +${g}%`, '#fbbf24', -34); }
            else if (p.type === 'emp') { const g = Math.max(14, Math.round(38 * fillMul)); gameState.empCharge = Math.min(100, gameState.empCharge + g); gameState.score += Math.round(280 * gameState.combo); spawnFloat(`🟦 EMP +${g}%`, '#38bdf8', -34); }
            else { const g = Math.max(10, Math.round(26 * fillMul)); gameState.armor = Math.min(100, gameState.armor + g); gameState.score += Math.round(280 * gameState.combo); spawnFloat(`🟩 HULL +${g}%`, '#10b981', -34); }
            gameState.pickups.splice(i, 1); updateHudDOM(true); continue;
        }
        if (p.z < 0.70) gameState.pickups.splice(i, 1);
    }

    for (let i = gameState.FloatingTexts.length - 1; i >= 0; i--) {
        const ft = gameState.FloatingTexts[i]; ft.y -= dt * 42; ft.life -= dt * 1.15;
        if (ft.life <= 0) gameState.FloatingTexts.splice(i, 1);
    }

    if (now - lastHudTs >= 100) { lastHudTs = now; updateHudDOM(false); if (!isHudHidden) renderMiniRadar(now); }
}

function triggerGameOver() {
    gameState.running = false; gameState.ep250WarnTimer = 0; gameState.hitFlashTimer = 0; gameState.boosting = false; gameState.braking = false;
    nextGameNoteT = 0; nextMenuNoteT = 0;
    document.getElementById('atmosphereOverlay').classList.remove('hit-flash');
    syncEpoch250Banners(); syncExternalTracks(); updateEnginePitch(); updateEqVisuals(false);

    const score = Math.max(0, Math.round(gameState.score)), ep = Math.max(1, Math.round(gameState.epoch)), st = seasonStatusCache;
    const isNewRecord = Boolean(activeAccount && score > 0 && score > (gameState.pbStartBest || 0));
    if (activeAccount) {
        activeAccount.stats.allTimeBest = Math.max(activeAccount.stats.allTimeBest || 0, score);
        activeAccount.stats.bestEpoch = Math.max(activeAccount.stats.bestEpoch || 1, ep);
        activeAccount.stats.totalFlashes = (activeAccount.stats.totalFlashes || 0) + gameState.nearMisses;
        activeAccount.stats.totalRuns = (activeAccount.stats.totalRuns || 0) + 1;
        if (ep > 250) activeAccount.stats.completedEpoch250 = true;
        if (!activeAccount.stats.seasonScores) activeAccount.stats.seasonScores = {};
        if (st.phase === 'ACTIVE') activeAccount.stats.seasonScores[st.seasonNum] = Math.max(activeAccount.stats.seasonScores[st.seasonNum] || 0, score);
        recordScoreToFirebase(activeAccount, score, ep);
    }

    const recBadge = document.getElementById('gameOverNewRecordBadge');
    if (recBadge) recBadge.classList.toggle('hidden', !isNewRecord);

    const sBest = (activeAccount && activeAccount.stats.seasonScores[st.seasonNum]) || 0;
    const aBest = (activeAccount && activeAccount.stats.allTimeBest) || score;
    document.getElementById('finalScoreVal').innerText = score.toLocaleString();
    document.getElementById('finalBestVal').innerText = st.phase === 'ACTIVE' ? `S${st.seasonNum}: ${sBest.toLocaleString()} / All: ${aBest.toLocaleString()}` : aBest.toLocaleString();
    document.getElementById('finalEpochVal').innerText = `Ep ${ep} • ${BIOME_THEMES[biomeIdx].label}`;
    document.getElementById('finalNearMissVal').innerText = String(gameState.nearMisses);
    document.getElementById('gameOverSeasonNote').innerText = st.phase === 'ACTIVE' ? `🏆 Season ${st.seasonNum} Ranked` : '⏳ Off-Season (All-Time Recorded)';

    refreshMenuAccountUI(); refreshInboxBadgeUI(false);
    document.getElementById('gameOverModal').style.display = 'flex';
    syncCursorVisibility();
}

// =========================================================================
// 11. RENDERER (PREV.JS CLASSIC PRESETS + EVOLVED REAL 3D PRESET)
// =========================================================================
function ensureCachedBiomeGradients(W, H, horizonY, theme) {
    const is3d = Boolean(globalSettings.graphics.real3d);
    const key = `${W}_${H}_${biomeIdx}_${is3d ? '3d' : '2d'}`;
    if (cachedGradients.key === key) return;
    cachedGradients.key = key;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, theme.skyTop);
    if (is3d) {
        skyGrad.addColorStop(0.24, colorWithAlpha(theme.skyBot, 0.92));
        skyGrad.addColorStop(0.415, theme.skyBot);
        skyGrad.addColorStop(0.425, theme.roadDark);
    } else {
        skyGrad.addColorStop(0.42, theme.skyBot);
        skyGrad.addColorStop(0.43, theme.roadDark);
    }
    skyGrad.addColorStop(1, theme.roadDark);
    cachedGradients.sky = skyGrad;

    const sunGrad = ctx.createRadialGradient(W * 0.5, horizonY - 16, 6, W * 0.5, horizonY - 16, H * (is3d ? 0.39 : 0.34));
    sunGrad.addColorStop(0, '#ffffff');
    sunGrad.addColorStop(0.26, theme.sun);
    if (is3d) sunGrad.addColorStop(0.58, colorWithAlpha(theme.curb, 0.22));
    sunGrad.addColorStop(1, 'transparent');
    cachedGradients.sun = sunGrad;
}

function renderUniqueDimensionHorizon(W, H, horizonY, theme, now, dynamicWorldColor, cosmicHue) {
    const cx = W * 0.5, hType = theme.horizonType || 'cyber', u = Math.min(W, H), showP = globalSettings.graphics.pillars;
    const is3D = Boolean(globalSettings.graphics.real3d);

    // Evolved Real 3D atmospheric depth mountains & god-rays behind the horizon
    if (is3D && hType !== 'cosmic250' && gameState.epoch !== 250) {
        const hazeGrad = ctx.createLinearGradient(0, horizonY - H * 0.14, 0, horizonY + 4);
        hazeGrad.addColorStop(0, 'transparent');
        hazeGrad.addColorStop(0.75, colorWithAlpha(theme.sun, 0.16));
        hazeGrad.addColorStop(1, colorWithAlpha(dynamicWorldColor, 0.28));
        ctx.fillStyle = hazeGrad;
        ctx.fillRect(0, horizonY - H * 0.14, W, H * 0.14 + 4);

        if (showP) {
            ctx.save();
            ctx.globalAlpha = 0.13;
            for (let ray = -2; ray <= 2; ray++) {
                const rxTop = cx + ray * W * 0.18 + Math.sin(now * 0.0007 + ray) * 28;
                ctx.fillStyle = theme.sun;
                ctx.beginPath();
                ctx.moveTo(cx - 14, horizonY);
                ctx.lineTo(rxTop - 36, 0);
                ctx.lineTo(rxTop + 36, 0);
                ctx.lineTo(cx + 14, horizonY);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
    }

    if (hType === 'cosmic250' || gameState.epoch === 250) {
        const cy = horizonY - 22, bhR = u * 0.115;
        if (showP) {
            const jetW = bhR * 0.44; ctx.fillStyle = `hsla(${cosmicHue},95%,65%,0.22)`;
            ctx.beginPath(); ctx.moveTo(cx - jetW * 0.2, cy); ctx.lineTo(cx - jetW * 1.45, 0); ctx.lineTo(cx + jetW * 1.45, 0); ctx.lineTo(cx + jetW * 0.2, cy); ctx.fill();
            for (let p = -2; p <= 2; p++) { if (p === 0) continue; const px = cx + p * (W * 0.185); ctx.fillStyle = `hsla(${(cosmicHue + p * 55 + 360) % 360},95%,62%,0.15)`; ctx.fillRect(px - 8, 0, 16, horizonY); }
        }
        ctx.fillStyle = cachedGradients.sun; ctx.beginPath(); ctx.arc(cx, cy, bhR * 2.75, 0, Math.PI * 2); ctx.fill();
        if (showP) {
            ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.14 + Math.sin(now * 0.0008) * 0.04);
            for (let r = 0; r < (is3D ? 5 : 3); r++) {
                ctx.strokeStyle = `hsla(${(cosmicHue + r * 52) % 360},95%,65%,${0.82 - r * 0.14})`;
                ctx.lineWidth = (is3D ? 3.6 : 3) - r * 0.55;
                ctx.beginPath(); ctx.ellipse(0, 0, bhR * (1.45 + r * 0.32), bhR * (0.30 + r * 0.07), 0, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.restore();
        }
        ctx.fillStyle = '#010006'; ctx.beginPath(); ctx.arc(cx, cy, bhR * 0.88, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = dynamicWorldColor; ctx.lineWidth = is3D ? 3.4 : 2.8; ctx.beginPath(); ctx.arc(cx, cy, bhR * 0.90, 0, Math.PI * 2); ctx.stroke();
        return;
    }

    ctx.fillStyle = cachedGradients.sun; ctx.beginPath(); ctx.arc(cx, horizonY - 10, H * 0.28, Math.PI, 0, false); ctx.fill();

    if (hType === 'cyber') {
        const sunR = u * 0.135;
        if (showP) { [-1, 1].forEach((s, i) => { const ang = Math.sin(now * 0.0012 + i) * 0.28; ctx.fillStyle = 'rgba(56,189,248,0.10)'; ctx.beginPath(); ctx.moveTo(cx + s * W * 0.22, horizonY); ctx.lineTo(cx + s * W * 0.22 + Math.sin(ang) * 140 - 28, 0); ctx.lineTo(cx + s * W * 0.22 + Math.sin(ang) * 140 + 28, 0); ctx.closePath(); ctx.fill(); }); }
        ctx.save(); ctx.beginPath(); ctx.arc(cx, horizonY - 2, sunR, Math.PI, 0, false); ctx.clip();
        const sg = ctx.createLinearGradient(cx, horizonY - sunR, cx, horizonY);
        sg.addColorStop(0, '#00f5d4'); sg.addColorStop(0.55, '#38bdf8'); sg.addColorStop(1, '#ec4899');
        ctx.fillStyle = sg; ctx.fillRect(cx - sunR, horizonY - sunR - 2, sunR * 2, sunR + 2);
        ctx.fillStyle = theme.skyBot; for (let s = 0; s < 7; s++) ctx.fillRect(cx - sunR, horizonY - s * (sunR * 0.13) - 3, sunR * 2, 1.8 + s * 0.65);
        ctx.restore();
        const bCount = 24, bw = W / bCount;
        for (let b = 0; b < bCount; b++) {
            const bx = b * bw, distC = Math.abs((bx + bw * 0.5) - cx) / (W * 0.5), bh = (18 + ((b * 41) % 46)) * (0.45 + distC * 0.75);
            if (is3D) {
                const sideW = Math.max(4, bw * 0.28), dir = (bx + bw * 0.5) < cx ? 1 : -1;
                ctx.fillStyle = '#091224';
                ctx.beginPath();
                ctx.moveTo(dir > 0 ? bx + bw : bx, horizonY);
                ctx.lineTo((dir > 0 ? bx + bw : bx) + dir * sideW, horizonY);
                ctx.lineTo((dir > 0 ? bx + bw : bx) + dir * sideW, horizonY - bh * 0.92);
                ctx.lineTo(dir > 0 ? bx + bw : bx, horizonY - bh);
                ctx.closePath(); ctx.fill();
            }
            ctx.fillStyle = '#040710'; ctx.fillRect(bx, horizonY - bh, bw + 1, bh);
            ctx.strokeStyle = 'rgba(56,189,248,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(bx, horizonY - bh, bw, bh);
            ctx.fillStyle = (b & 1) ? '#38bdf888' : '#f472b688'; ctx.fillRect(bx + 3, horizonY - bh + 4, Math.max(2, bw - 6), 2);
            if (is3D && bh > 24) {
                for (let wy = 10; wy < bh - 4; wy += 6) {
                    ctx.fillStyle = ((b + wy) & 2) ? 'rgba(56,189,248,0.35)' : 'rgba(244,114,182,0.28)';
                    ctx.fillRect(bx + 4, horizonY - bh + wy, Math.max(2, bw - 8), 2);
                }
            }
            if (bh > 34) { ctx.beginPath(); ctx.moveTo(bx + bw * 0.5, horizonY - bh); ctx.lineTo(bx + bw * 0.5, horizonY - bh - 12); ctx.stroke(); }
        }
    } else if (hType === 'monsoon') {
        if ((Math.floor(now * 0.009) % 11) === 0) { ctx.strokeStyle = '#a7f3d0'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(cx + W * 0.12, 0); ctx.lineTo(cx + W * 0.09, horizonY * 0.38); ctx.lineTo(cx + W * 0.13, horizonY * 0.52); ctx.lineTo(cx + W * 0.07, horizonY); ctx.stroke(); }
        const spanW = W * 0.26, towerH = H * 0.19, deckY = horizonY - H * 0.045;
        ctx.strokeStyle = 'rgba(16,185,129,0.42)'; ctx.lineWidth = 1.2;
        for (let x = cx - spanW; x <= cx + spanW; x += 18) { const norm = (x - cx) / spanW, cableY = (horizonY - towerH) + (1 - norm * norm) * (deckY - (horizonY - towerH) - 6); ctx.beginPath(); ctx.moveTo(x, cableY); ctx.lineTo(x, deckY); ctx.stroke(); }
        ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(cx - spanW, horizonY - towerH); ctx.quadraticCurveTo(cx, deckY - 6, cx + spanW, horizonY - towerH); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, deckY); ctx.lineTo(cx - spanW, horizonY - towerH); ctx.moveTo(cx + spanW, horizonY - towerH); ctx.lineTo(W, deckY); ctx.stroke();
        ctx.fillStyle = '#041214'; ctx.fillRect(0, deckY, W, is3D ? 6 : 4);
        [-1, 1].forEach(s => {
            const tx = cx + s * spanW;
            if (is3D) {
                ctx.fillStyle = '#031012';
                ctx.beginPath(); ctx.moveTo(tx + 12, horizonY); ctx.lineTo(tx + 20, horizonY); ctx.lineTo(tx + 12, horizonY - towerH + 4); ctx.lineTo(tx + 6, horizonY - towerH); ctx.closePath(); ctx.fill();
            }
            ctx.fillStyle = '#061a1e'; ctx.strokeStyle = '#10b981'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(tx - 12, horizonY); ctx.lineTo(tx - 6, horizonY - towerH); ctx.lineTo(tx + 6, horizonY - towerH); ctx.lineTo(tx + 12, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.arc(tx, horizonY - towerH - 3, 3, 0, Math.PI * 2); ctx.fill();
        });
    } else if (hType === 'solar') {
        const r = u * 0.125, cy = horizonY - r * 0.55;
        ctx.fillStyle = '#fff7ed'; ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.92, Math.PI * 0.08, false); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(251,146,60,0.65)'; ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) { const a = Math.PI + (i / 5) * Math.PI + Math.sin(now * 0.002 + i) * 0.08; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.24, 0, Math.PI * 2); ctx.stroke(); }
        [-1, 1].forEach(s => {
            const px = cx + s * (W * 0.27), py = horizonY - H * 0.11;
            if (showP) { ctx.fillStyle = 'rgba(245,158,11,0.16)'; ctx.fillRect(px - 5, 0, 10, horizonY); }
            ctx.fillStyle = '#1c080d'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(px, py - 26); ctx.lineTo(px + 22, py); ctx.lineTo(px, py + 26); ctx.lineTo(px - 22, py); ctx.closePath(); ctx.fill(); ctx.stroke();
            if (is3D) {
                ctx.fillStyle = 'rgba(251,191,36,0.28)';
                ctx.beginPath(); ctx.moveTo(px, py - 26); ctx.lineTo(px + 22, py); ctx.lineTo(px, py + 26); ctx.closePath(); ctx.fill();
            }
            ctx.beginPath(); ctx.moveTo(px - 18, horizonY); ctx.lineTo(px, py + 26); ctx.lineTo(px + 18, horizonY); ctx.stroke();
        });
    } else if (hType === 'cryo') {
        if (showP) { for (let band = 0; band < 3; band++) { ctx.strokeStyle = band === 0 ? 'rgba(56,189,248,0.34)' : (band === 1 ? 'rgba(52,211,153,0.28)' : 'rgba(192,132,252,0.22)'); ctx.lineWidth = 12 - band * 3; ctx.beginPath(); for (let x = 0; x <= W; x += 32) { const y = horizonY * (0.22 + band * 0.12) + Math.sin(x * 0.011 + now * 0.0016 + band) * 14; if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); } }
        [[-0.38, 0.11], [-0.22, 0.18], [-0.08, 0.13], [0, 0.22], [0.11, 0.14], [0.25, 0.19], [0.39, 0.12]].forEach(([ox, oh]) => {
            const px = cx + ox * W, pw = W * 0.13, ph = H * oh;
            ctx.fillStyle = '#041529'; ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = is3D ? 'rgba(186,230,253,0.38)' : 'rgba(224,242,254,0.25)';
            ctx.beginPath(); ctx.moveTo(px, horizonY - ph); ctx.lineTo(px + pw, horizonY); ctx.lineTo(px + pw * 0.15, horizonY); ctx.closePath(); ctx.fill();
        });
    } else if (hType === 'bio') {
        const mr = u * 0.095, mcy = horizonY - mr * 1.25, pulse = 1 + Math.sin(now * 0.0035) * 0.08;
        if (showP) { for (let b = -2; b <= 2; b++) { if (b === 0) continue; const bx = cx + b * (W * 0.18) + Math.sin(now * 0.0015 + b) * 10; ctx.fillStyle = 'rgba(74,222,128,0.11)'; ctx.fillRect(bx - 5, 0, 10, horizonY); } }
        ctx.save(); ctx.translate(cx, mcy); ctx.fillStyle = '#032211'; ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 0, mr * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(34,197,94,0.38)'; ctx.beginPath(); ctx.arc(0, 0, mr * 0.58 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#bbf7d0'; ctx.beginPath(); ctx.arc(0, 0, mr * 0.24 * pulse, 0, Math.PI * 2); ctx.fill();
        for (let r = 0; r < 2; r++) { ctx.save(); ctx.rotate(now * (r === 0 ? 0.0012 : -0.0015) + r * 1.1); ctx.strokeStyle = r === 0 ? '#4ade80' : '#00f5d4'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.ellipse(0, 0, mr * 1.48, mr * 0.38, 0, 0, Math.PI * 2); ctx.stroke(); for (let n = 0; n < 6; n++) { const a = (n / 6) * Math.PI * 2; ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(Math.cos(a) * mr * 1.48, Math.sin(a) * mr * 0.38, 2.5, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
        ctx.restore();
        [-0.35, -0.20, 0.20, 0.35].forEach((ox, i) => { const sway = Math.sin(now * 0.0022 + i) * 6, mx = cx + ox * W + sway, stemH = H * (i % 2 === 0 ? 0.10 : 0.145), capR = u * (i % 2 === 0 ? 0.052 : 0.072), topY = horizonY - stemH; ctx.fillStyle = '#041f11'; ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx + ox * W - 6, horizonY); ctx.quadraticCurveTo(mx - 2, horizonY - stemH * 0.5, mx - 4, topY); ctx.lineTo(mx + 4, topY); ctx.quadraticCurveTo(mx + 2, horizonY - stemH * 0.5, cx + ox * W + 6, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#06371c'; ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(mx, topY, capR, capR * 0.44, 0, Math.PI, 0, false); ctx.closePath(); ctx.fill(); ctx.stroke(); for (let g = -2; g <= 2; g++) { const tendrilH = 10 + Math.sin(now * 0.004 + i + g) * 5; ctx.strokeStyle = 'rgba(0,245,212,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx + g * (capR * 0.32), topY); ctx.lineTo(mx + g * (capR * 0.32) + sway * 0.4, topY + tendrilH); ctx.stroke(); } });
    } else if (hType === 'eclipse') {
        const r = u * 0.105, ecy = horizonY - r * 1.12; ctx.strokeStyle = 'rgba(244,63,94,0.35)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(cx, ecy, r * 1.14, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = '#040002'; ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, ecy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx + r * 0.72, ecy - r * 0.68, 5 + Math.sin(now * 0.005) * 1.5, 0, Math.PI * 2); ctx.fill();
        for (let s = -5; s <= 5; s++) { if (s === 0) continue; const sx = cx + s * (W * 0.075), sh = H * (Math.abs(s) % 2 === 1 ? 0.15 : 0.10); ctx.fillStyle = '#120307'; ctx.strokeStyle = '#f43f5e88'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sx - 10, horizonY); ctx.lineTo(sx - 6, horizonY - sh * 0.55); ctx.lineTo(sx, horizonY - sh); ctx.lineTo(sx + 6, horizonY - sh * 0.55); ctx.lineTo(sx + 10, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    } else if (hType === 'tachyon') {
        const coreY = horizonY - H * 0.13, coreR = u * 0.055; ctx.fillStyle = '#1e0b3b'; ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(cx, coreY, coreR, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.ellipse(cx, coreY, coreR * 1.65, coreR * 0.45, now * 0.002, 0, Math.PI * 2); ctx.stroke();
        [-1, 1].forEach(s => { const tx = cx + s * (W * 0.24), th = H * 0.17; ctx.fillStyle = '#120726'; ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(tx - 14, horizonY); ctx.lineTo(tx - 6, horizonY - th); ctx.lineTo(tx + 6, horizonY - th); ctx.lineTo(tx + 14, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke(); for (let r = 1; r <= 3; r++) ctx.strokeRect(tx - 11, horizonY - th * (0.28 * r), 22, 4); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, horizonY - th); ctx.quadraticCurveTo((tx + cx) * 0.5, coreY - 18 + Math.sin(now * 0.018 + s) * 12, cx + s * coreR, coreY); ctx.stroke(); });
    } else if (hType === 'dune') {
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(cx - W * 0.09, horizonY - H * 0.15, u * 0.038, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(cx + W * 0.10, horizonY - H * 0.10, u * 0.068, 0, Math.PI * 2); ctx.fill();
        [[-0.23, 0.11, 0.10], [0, 0.16, 0.15], [0.23, 0.11, 0.10]].forEach(([ox, pwR, phR]) => { const px = cx + ox * W, pw = W * pwR, ph = H * phR; ctx.fillStyle = '#120902'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px - pw, horizonY); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw * 0.85, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#291505'; ctx.beginPath(); ctx.moveTo(px, horizonY - ph); ctx.lineTo(px + pw * 0.85, horizonY); ctx.lineTo(px + pw * 0.1, horizonY); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.moveTo(px - pw * 0.18, horizonY - ph * 0.82); ctx.lineTo(px, horizonY - ph); ctx.lineTo(px + pw * 0.15, horizonY - ph * 0.82); ctx.closePath(); ctx.fill(); });
    } else if (hType === 'sakura') {
        const mr = u * 0.125; ctx.fillStyle = 'rgba(251,207,232,0.88)'; ctx.beginPath(); ctx.arc(cx, horizonY - mr * 0.55, mr, Math.PI, 0, false); ctx.fill();
        const fw = W * 0.26, fh = H * 0.16; ctx.fillStyle = '#12061c'; ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx - fw, horizonY); ctx.quadraticCurveTo(cx - fw * 0.35, horizonY - fh * 0.35, cx - fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.quadraticCurveTo(cx + fw * 0.35, horizonY - fh * 0.35, cx + fw, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fdf2f8'; ctx.beginPath(); ctx.moveTo(cx - fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.14, horizonY - fh); ctx.lineTo(cx + fw * 0.22, horizonY - fh * 0.68); ctx.lineTo(cx, horizonY - fh * 0.76); ctx.lineTo(cx - fw * 0.22, horizonY - fh * 0.68); ctx.closePath(); ctx.fill();
        const px = cx - W * 0.29; for (let t = 0; t < 4; t++) { const tw = 26 - t * 4, ty = horizonY - 10 - t * 11; ctx.fillStyle = '#1a0826'; ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 1.2; ctx.fillRect(px - tw * 0.5, ty, tw, 8); ctx.beginPath(); ctx.moveTo(px - tw * 0.75, ty); ctx.lineTo(px + tw * 0.75, ty); ctx.stroke(); }
        const tx = cx + W * 0.29; ctx.fillStyle = '#ec4899'; ctx.fillRect(tx - 14, horizonY - 32, 4, 32); ctx.fillRect(tx + 10, horizonY - 32, 4, 32); ctx.fillRect(tx - 22, horizonY - 34, 44, 4); ctx.fillRect(tx - 17, horizonY - 23, 34, 3);
    } else if (hType === 'matrix') {
        if (showP) { ctx.fillStyle = 'rgba(34,197,94,0.28)'; for (let c = 0; c < 22; c++) { const mx = (c / 22) * W, my = (now * 0.09 + c * 53) % (horizonY - 14); ctx.fillRect(mx, my, 2.5, 14); ctx.fillStyle = '#bbf7d0'; ctx.fillRect(mx, my + 12, 2.5, 3); ctx.fillStyle = 'rgba(34,197,94,0.28)'; } }
        const mr = u * 0.105, cy = horizonY - mr * 1.08; ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, mr * 1.18, 0, Math.PI * 2); ctx.stroke();
        if (is3D) {
            const cOff = mr * 0.26;
            ctx.fillStyle = '#021407';
            ctx.fillRect(-mr * 0.55, -mr * 0.55, mr * 1.1, mr * 1.1);
            ctx.strokeRect(-mr * 0.55, -mr * 0.55, mr * 1.1, mr * 1.1);
            ctx.strokeRect(-mr * 0.55 + cOff, -mr * 0.55 - cOff, mr * 1.1, mr * 1.1);
            ctx.beginPath();
            ctx.moveTo(-mr * 0.55, -mr * 0.55); ctx.lineTo(-mr * 0.55 + cOff, -mr * 0.55 - cOff);
            ctx.moveTo(mr * 0.55, -mr * 0.55); ctx.lineTo(mr * 0.55 + cOff, -mr * 0.55 - cOff);
            ctx.moveTo(mr * 0.55, mr * 0.55); ctx.lineTo(mr * 0.55 + cOff, mr * 0.55 - cOff);
            ctx.moveTo(-mr * 0.55, mr * 0.55); ctx.lineTo(-mr * 0.55 + cOff, mr * 0.55 - cOff);
            ctx.stroke();
        } else {
            ctx.rotate(now * 0.0008); ctx.fillStyle = '#021407'; ctx.beginPath(); ctx.moveTo(0, -mr); ctx.lineTo(mr, 0); ctx.lineTo(0, mr); ctx.lineTo(-mr, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeRect(-mr * 0.55, -mr * 0.55, mr * 1.1, mr * 1.1);
        }
        ctx.restore();
    } else if (hType === 'saturn') {
        const r = u * 0.105, cy = horizonY - r * 1.02; ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = '#1e1b4b'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); ctx.fillStyle = 'rgba(129,140,248,0.28)'; for (let b = -3; b <= 3; b++) ctx.fillRect(cx - r, cy + b * (r * 0.24), r * 2, r * 0.11); ctx.restore();
        ctx.strokeStyle = '#818cf8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.18 + Math.sin(now * 0.0005) * 0.03); for (let ring = 0; ring < 3; ring++) { ctx.strokeStyle = ring === 1 ? 'rgba(199,210,254,0.85)' : 'rgba(129,140,248,0.55)'; ctx.lineWidth = ring === 1 ? 3.5 : 1.8; ctx.beginPath(); ctx.ellipse(0, 0, r * (1.65 + ring * 0.35), r * (0.28 + ring * 0.07), 0, 0, Math.PI * 2); ctx.stroke(); } ctx.restore();
        ctx.fillStyle = '#c7d2fe'; ctx.beginPath(); ctx.arc(cx - r * 2.4, cy - r * 0.5, 5, 0, Math.PI * 2); ctx.arc(cx + r * 2.3, cy + r * 0.3, 7, 0, Math.PI * 2); ctx.fill();
    } else if (hType === 'magma') {
        const vh = H * 0.17, vw = W * 0.24; ctx.fillStyle = '#170401'; ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(cx - vw, horizonY - vh * 0.42); ctx.lineTo(cx - vw * 0.22, horizonY - vh); ctx.lineTo(cx, horizonY - vh * 0.86); ctx.lineTo(cx + vw * 0.22, horizonY - vh); ctx.lineTo(cx + vw, horizonY - vh * 0.42); ctx.lineTo(W, horizonY); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(cx, horizonY - vh, 14 + Math.sin(now * 0.012) * 4, Math.PI, 0, false); ctx.fill();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(cx - 6, horizonY - vh * 0.9); ctx.quadraticCurveTo(cx - 24, horizonY - vh * 0.4, cx - 38, horizonY); ctx.moveTo(cx + 6, horizonY - vh * 0.9); ctx.quadraticCurveTo(cx + 20, horizonY - vh * 0.45, cx + 32, horizonY); ctx.stroke();
    } else if (hType === 'astral') {
        const cy = horizonY - H * 0.12, r = u * 0.075; ctx.save(); ctx.translate(cx, cy); ctx.rotate(now * 0.0008); ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4); ctx.restore();
        for (let m = -3; m <= 3; m++) {
            if (m === 0) continue;
            const mx = cx + m * (W * 0.105), mh = 34 - Math.abs(m) * 4, fy = horizonY - 18 - Math.sin(now * 0.0022 + m) * 6;
            if (is3D) {
                ctx.fillStyle = '#06080f';
                ctx.beginPath(); ctx.moveTo(mx + 8, fy); ctx.lineTo(mx + 14, fy - 4); ctx.lineTo(mx + 14, fy - mh - 2); ctx.lineTo(mx + 8, fy - mh); ctx.closePath(); ctx.fill();
            }
            ctx.fillStyle = '#0b0f19'; ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(mx - 8, fy); ctx.lineTo(mx - 8, fy - mh); ctx.lineTo(mx, fy - mh - 8); ctx.lineTo(mx + 8, fy - mh); ctx.lineTo(mx + 8, fy); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#38bdf8'; ctx.fillRect(mx - 1.5, fy - mh + 4, 3, mh - 10);
        }
    }
}

// UPRIGHT 3D SQUARE TEXTURE PICKUP (Never rotates into a diamond shape!)
function renderHighTexturePickup(pk, W, H, roadCurve, now) {
    const zSafe = Math.max(0.55, pk.z), px = projectX(pk.lane, zSafe, W, H, roadCurve), roadY = projectY(zSafe, 0, H);
    const s = getRigidPerspectiveScale(zSafe, W, H, 'pickup'), r = 6.2 * s;
    const mainCol = pk.type === 'nitro' ? '#fbbf24' : (pk.type === 'emp' ? '#38bdf8' : '#10b981');
    const coreCol = pk.type === 'nitro' ? '#fef08a' : (pk.type === 'emp' ? '#e0f2fe' : '#a7f3d0');
    const darkCol = pk.type === 'nitro' ? '#78350f' : (pk.type === 'emp' ? '#0c4a6e' : '#064e3b');
    const sideCol = pk.type === 'nitro' ? '#b45309' : (pk.type === 'emp' ? '#0284c7' : '#047857');
    const is3D = Boolean(globalSettings.graphics.real3d);

    // Upright square legacy model (never tilted into a diamond)
    if (globalSettings.graphics.legacyModels) {
        ctx.save();
        ctx.translate(px, roadY - r * 1.4);
        ctx.fillStyle = mainCol; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.1, 1.4 * s);
        ctx.fillRect(-r, -r, r * 2, r * 2); ctx.strokeRect(-r, -r, r * 2, r * 2);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 0.35, -r * 0.35, r * 0.7, r * 0.7);
        ctx.restore();
        return;
    }

    const bob = globalSettings.graphics.transitions ? Math.sin(now * 0.0065 + pk.spin) * 1.7 * s : 0;
    const py = roadY - r * 1.48 + bob;
    const pulse = 1 + Math.sin(now * 0.009 + pk.spin) * 0.08;
    const hiDet = is3D || globalSettings.graphics.preset === 'high' || globalSettings.graphics.preset === 'ultra';

    // Ground contact shadow + colored ground light pool
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.beginPath(); ctx.ellipse(px, roadY + 1.2 * s, r * 1.05, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    if (is3D) {
        ctx.fillStyle = colorWithAlpha(mainCol, 0.24);
        ctx.beginPath(); ctx.ellipse(px, roadY + 1.0 * s, r * 1.38 * pulse, r * 0.36 * pulse, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.save();
    ctx.translate(px, py);

    // 3D depth extrusion (top face + side face based on perspective lane offset)
    const pDir = Math.max(-1, Math.min(1, (gameState.egoLaneX - pk.lane) * 0.55));
    const dx = (is3D ? (pDir * 3.8 + (pDir === 0 ? 2.4 : 0)) : 2.2) * s;
    const dy = -(is3D ? 3.2 : 2.0) * s;

    // Top 3D face of the upright square cube
    ctx.fillStyle = coreCol;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(0.85, 1.05 * s);
    ctx.beginPath();
    ctx.moveTo(-r, -r);
    ctx.lineTo(-r + dx, -r + dy);
    ctx.lineTo(r + dx, -r + dy);
    ctx.lineTo(r, -r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Side 3D face of the upright square cube
    if (dx >= 0) {
        ctx.fillStyle = sideCol;
        ctx.beginPath();
        ctx.moveTo(r, -r);
        ctx.lineTo(r + dx, -r + dy);
        ctx.lineTo(r + dx, r + dy);
        ctx.lineTo(r, r);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.fillStyle = sideCol;
        ctx.beginPath();
        ctx.moveTo(-r, -r);
        ctx.lineTo(-r + dx, -r + dy);
        ctx.lineTo(-r + dx, r + dy);
        ctx.lineTo(-r, r);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    // Upright outer square energy telemetry frame (NO diamond rotation!)
    if (hiDet) {
        ctx.strokeStyle = colorWithAlpha(mainCol, 0.58);
        ctx.lineWidth = Math.max(0.9, 1.15 * s);
        const ro = r * 1.22 * pulse;
        ctx.strokeRect(-ro, -ro, ro * 2, ro * 2);
    }

    // Front upright Square Face
    if (globalSettings.graphics.bloom && !isMobileHardware) { ctx.shadowBlur = is3D ? 14 : 10; ctx.shadowColor = mainCol; }
    const fg = ctx.createLinearGradient(-r, -r, r, r);
    fg.addColorStop(0, coreCol);
    fg.addColorStop(0.35, mainCol);
    fg.addColorStop(1, sideCol);
    ctx.fillStyle = fg;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.15, 1.45 * s);
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.shadowBlur = 0;

    // Inner recessed dark square well
    const ri = r * 0.68;
    ctx.fillStyle = darkCol;
    ctx.fillRect(-ri, -ri, ri * 2, ri * 2);
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = Math.max(0.85, 1.0 * s);
    ctx.strokeRect(-ri, -ri, ri * 2, ri * 2);

    // Specular glass corner reflection on square face
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(-ri * 0.9, -ri * 0.9);
    ctx.lineTo(ri * 0.4, -ri * 0.9);
    ctx.lineTo(-ri * 0.9, ri * 0.4);
    ctx.closePath();
    ctx.fill();

    // Crisp glowing inner square core + tech corner brackets
    const rc = r * 0.36 * pulse;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-rc, -rc, rc * 2, rc * 2);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = Math.max(0.8, 0.95 * s);
    ctx.strokeRect(-rc * 0.65, -rc * 0.65, rc * 1.3, rc * 1.3);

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

// Offscreen 3D Sprite Cache for the Real 3D preset
const hazardSpriteCache = new Map();
const SPR_U_LEFT = 22, SPR_U_TOP = 38, SPR_U_W = 44, SPR_U_H = 42, SPR_SCALE = 2.5;

function getHazard3DSprite(hz, pBucket, animFrame) {
    const cid = hz.cls.id;
    const sub = hz.subType || '';
    const vIdx = hz.variantIdx || 0;
    const key = `${cid}_${sub}_${vIdx}_${pBucket}_${animFrame}`;
    let can = hazardSpriteCache.get(key);
    if (can) return can;

    can = document.createElement('canvas');
    can.width = Math.round(SPR_U_W * SPR_SCALE);
    can.height = Math.round(SPR_U_H * SPR_SCALE);
    const sCtx = can.getContext('2d');
    sCtx.scale(SPR_SCALE, SPR_SCALE);
    sCtx.translate(SPR_U_LEFT, SPR_U_TOP);

    const pal = hz.palette || {};
    const pDir = pBucket * 0.55;

    if (cid === 0) {
        // 3D FRONT-FACING AUTO-RICKSHAW
        const ex = pDir * 3.8, ey = 2.8;
        if (pBucket !== 0) {
            const sd = pBucket > 0 ? 1 : -1;
            const xN = sd * 10.0, xF = sd * 9.0 + ex;
            sCtx.fillStyle = pal.side || pal.bodyTop; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.05;
            sCtx.beginPath(); sCtx.moveTo(xN, -2.4); sCtx.lineTo(xF, -2.4 - ey); sCtx.lineTo(xF, -14.2 - ey); sCtx.lineTo(xN, -14.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = '#070b14';
            sCtx.beginPath(); sCtx.moveTo(xN, -14.2); sCtx.lineTo(xF, -14.2 - ey); sCtx.lineTo(sd * 7.8 + ex, -21.2 - ey); sCtx.lineTo(sd * 8.8, -21.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
        }
        sCtx.fillStyle = pal.roofSide || '#ca8a04'; sCtx.strokeStyle = '#fde047'; sCtx.lineWidth = 1.1;
        sCtx.beginPath(); sCtx.moveTo(-8.8, -21.4); sCtx.lineTo(-7.8 + ex, -21.2 - ey); sCtx.quadraticCurveTo(ex, -25.4 - ey, 7.8 + ex, -21.2 - ey); sCtx.lineTo(8.8, -21.4); sCtx.quadraticCurveTo(0, -25.6, -8.8, -21.4); sCtx.closePath(); sCtx.fill(); sCtx.stroke();

        sCtx.fillStyle = '#05070b';
        sCtx.fillRect(-10.6, -6.2, 3.2, 6.2); sCtx.fillRect(7.4, -6.2, 3.2, 6.2); sCtx.fillRect(-1.8, -5.2, 3.6, 5.4);

        const bg = sCtx.createLinearGradient(-10, -14.6, 10, -2.4);
        bg.addColorStop(0, pal.bodyTop); bg.addColorStop(0.45, pal.bodyBot); bg.addColorStop(1, '#060911');
        sCtx.fillStyle = bg; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.5;
        sCtx.beginPath(); sCtx.roundRect(-10.0, -14.6, 20.0, 12.2, 2.2); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = pal.bodyTop; sCtx.fillRect(-9.2, -14.0, 18.4, 5.2);
        sCtx.fillStyle = 'rgba(255,255,255,0.28)'; sCtx.fillRect(-8.8, -13.8, 17.6, 1.2);

        sCtx.fillStyle = pal.roof; sCtx.strokeStyle = '#fde047'; sCtx.lineWidth = 1.35;
        sCtx.beginPath(); sCtx.moveTo(-10.0, -14.0); sCtx.lineTo(-8.8, -21.5); sCtx.quadraticCurveTo(0, -26.0, 8.8, -21.5); sCtx.lineTo(10.0, -14.0); sCtx.closePath(); sCtx.fill(); sCtx.stroke();

        const gg = sCtx.createLinearGradient(0, -20.8, 0, -14.6);
        gg.addColorStop(0, pal.glass); gg.addColorStop(1, '#0c4a6e');
        sCtx.fillStyle = gg; sCtx.strokeStyle = '#0f172a'; sCtx.lineWidth = 1.0;
        sCtx.beginPath(); sCtx.roundRect(-7.6, -20.8, 15.2, 6.2, 1.5); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = 'rgba(255,255,255,0.45)';
        sCtx.beginPath(); sCtx.moveTo(-6.2, -20.2); sCtx.lineTo(-3.4, -20.2); sCtx.lineTo(-5.6, -15.2); sCtx.lineTo(-7.0, -15.2); sCtx.closePath(); sCtx.fill();
        sCtx.beginPath(); sCtx.moveTo(0, -20.8); sCtx.lineTo(0, -14.6); sCtx.stroke();

        sCtx.fillStyle = '#94a3b8'; sCtx.fillRect(-8.4, -3.8, 16.8, 1.3);
        sCtx.fillStyle = 'rgba(254,240,138,0.34)'; sCtx.beginPath(); sCtx.arc(0, -8.5, 3.8, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = '#ffffff'; sCtx.beginPath(); sCtx.arc(0, -8.5, 2.2, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = '#fbbf24'; sCtx.fillRect(-8.6, -9.0, 2.8, 2.1); sCtx.fillRect(5.8, -9.0, 2.8, 2.1);

    } else if (cid === 1) {
        const ex = pDir * 5.6, ey = 3.8;
        if (sub === 'bus') {
            // 3D FRONT-FACING EXPRESS BUS
            if (pBucket !== 0) {
                const sd = pBucket > 0 ? 1 : -1;
                sCtx.fillStyle = '#04060a'; sCtx.fillRect(sd * 11.4 + ex * 0.78 - 1.8, -5.8 - ey * 0.75, 3.6, 5.8);
                const xN = sd * 15.5, xF = sd * 14.3 + ex;
                sCtx.fillStyle = pal.side || pal.bot; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.15;
                sCtx.beginPath(); sCtx.moveTo(xN, -2.4); sCtx.lineTo(xF, -2.4 - ey); sCtx.lineTo(xF, -31.8 - ey); sCtx.lineTo(xN, -32.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
                sCtx.fillStyle = '#0c4a6e';
                sCtx.beginPath(); sCtx.moveTo(xN, -15.8); sCtx.lineTo(xF, -15.8 - ey); sCtx.lineTo(xF, -25.6 - ey); sCtx.lineTo(xN, -25.8); sCtx.closePath(); sCtx.fill();
                sCtx.strokeStyle = pal.stripe; sCtx.lineWidth = 1.8;
                sCtx.beginPath(); sCtx.moveTo(xN, -13.6); sCtx.lineTo(xF, -13.6 - ey); sCtx.stroke();
            }
            sCtx.fillStyle = pal.top; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.15;
            sCtx.beginPath(); sCtx.moveTo(-14.6, -32.4); sCtx.lineTo(-13.6 + ex, -31.8 - ey); sCtx.lineTo(13.6 + ex, -31.8 - ey); sCtx.lineTo(14.6, -32.4); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = '#cbd5e1'; sCtx.fillRect(-5.5 + ex * 0.45, -33.8 - ey * 0.45, 11.0, 2.0);

            sCtx.fillStyle = '#05070b'; sCtx.fillRect(-15.6, -7.0, 4.3, 7.0); sCtx.fillRect(11.3, -7.0, 4.3, 7.0);

            const bg = sCtx.createLinearGradient(0, -32.5, 0, -2.0);
            bg.addColorStop(0, pal.top); bg.addColorStop(0.32, pal.body); bg.addColorStop(1, pal.bot);
            sCtx.fillStyle = bg; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.65;
            sCtx.beginPath(); sCtx.roundRect(-15.5, -32.5, 31.0, 30.5, 3.4); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = '#090d16'; sCtx.fillRect(-17.4, -22.5, 1.8, 5.2); sCtx.fillRect(15.6, -22.5, 1.8, 5.2);

            sCtx.fillStyle = '#050811'; sCtx.fillRect(-11.4, -30.5, 22.8, 3.4);
            sCtx.fillStyle = '#fde047'; sCtx.fillRect(-8.4, -29.4, 16.8, 1.4);

            const wg = sCtx.createLinearGradient(0, -26.0, 0, -15.4);
            wg.addColorStop(0, '#7dd3fc'); wg.addColorStop(0.55, '#0284c7'); wg.addColorStop(1, '#0c4a6e');
            sCtx.fillStyle = wg; sCtx.beginPath(); sCtx.roundRect(-13.5, -26.0, 27.0, 10.6, 2.0); sCtx.fill();
            sCtx.fillStyle = 'rgba(224,242,254,0.55)';
            sCtx.beginPath(); sCtx.moveTo(-11.8, -25.4); sCtx.lineTo(-6.8, -25.4); sCtx.lineTo(-10.5, -16.0); sCtx.lineTo(-12.6, -16.0); sCtx.closePath(); sCtx.fill();

            sCtx.fillStyle = pal.stripe; sCtx.fillRect(-14.8, -14.0, 29.6, 2.4);
            sCtx.fillStyle = '#090d16'; sCtx.fillRect(-8.6, -10.2, 17.2, 5.2);
            sCtx.fillStyle = '#475569'; sCtx.fillRect(-7.6, -9.0, 15.2, 1.0); sCtx.fillRect(-7.6, -6.8, 15.2, 1.0);
            sCtx.fillStyle = 'rgba(254,249,195,0.32)';
            sCtx.beginPath(); sCtx.arc(-11.8, -7.6, 3.6, 0, Math.PI * 2); sCtx.arc(11.8, -7.6, 3.6, 0, Math.PI * 2); sCtx.fill();
            sCtx.fillStyle = '#ffffff'; sCtx.fillRect(-13.8, -9.0, 4.0, 2.8); sCtx.fillRect(9.8, -9.0, 4.0, 2.8);
            sCtx.fillStyle = '#fbbf24'; sCtx.fillRect(-13.8, -5.5, 3.2, 1.9); sCtx.fillRect(10.6, -5.5, 3.2, 1.9);
        } else {
            // 3D FRONT-FACING SEMI-TRUCK
            if (pBucket !== 0) {
                const sd = pBucket > 0 ? 1 : -1;
                const xN = sd * 16.4, xF = sd * 15.0 + ex;
                sCtx.fillStyle = pal.cargoSide || '#7c2d12'; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.1;
                sCtx.beginPath(); sCtx.moveTo(xN, -15.0); sCtx.lineTo(xF, -15.0 - ey); sCtx.lineTo(xF, -33.4 - ey); sCtx.lineTo(xN, -34.0); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
                sCtx.fillStyle = '#04060a'; sCtx.fillRect(sd * 11.8 + ex * 0.75 - 2.0, -6.2 - ey * 0.72, 4.0, 6.2);
            }
            sCtx.fillStyle = pal.cargoTop || pal.cab; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.05;
            sCtx.beginPath(); sCtx.moveTo(-16.2, -34.0); sCtx.lineTo(-15.0 + ex, -33.4 - ey); sCtx.lineTo(15.0 + ex, -33.4 - ey); sCtx.lineTo(16.2, -34.0); sCtx.closePath(); sCtx.fill(); sCtx.stroke();

            sCtx.fillStyle = pal.cargo; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.45;
            sCtx.beginPath(); sCtx.roundRect(-16.4, -34.0, 32.8, 19.2, 2.0); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = '#fde047';
            [-10, -5, 0, 5, 10].forEach(lx => sCtx.fillRect(lx - 1.1, -33.0, 2.2, 1.7));

            sCtx.fillStyle = '#cbd5e1'; sCtx.fillRect(-15.4, -30.5, 1.8, 6.5); sCtx.fillRect(13.6, -30.5, 1.8, 6.5);
            sCtx.fillStyle = '#05070b'; sCtx.fillRect(-15.8, -7.5, 4.6, 7.5); sCtx.fillRect(11.2, -7.5, 4.6, 7.5);

            if (pBucket !== 0) {
                const sd = pBucket > 0 ? 1 : -1;
                const cxN = sd * 14.0, cxF = sd * 14.0 + ex * 0.42;
                sCtx.fillStyle = pal.cabSide || pal.cargo; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.05;
                sCtx.beginPath(); sCtx.moveTo(cxN, -2.4); sCtx.lineTo(cxF, -2.4 - ey * 0.42); sCtx.lineTo(cxF, -25.8 - ey * 0.42); sCtx.lineTo(cxN, -26.0); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
            }

            const cg = sCtx.createLinearGradient(0, -26.0, 0, -2.0);
            cg.addColorStop(0, pal.cab); cg.addColorStop(1, pal.cabSide || pal.cargo);
            sCtx.fillStyle = cg; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.6;
            sCtx.beginPath(); sCtx.roundRect(-14.0, -26.0, 28.0, 24.0, 3.0); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = '#090d16'; sCtx.fillRect(-13.2, -25.2, 26.4, 1.8);
            sCtx.fillRect(-16.4, -22.2, 2.0, 5.4); sCtx.fillRect(14.4, -22.2, 2.0, 5.4);

            sCtx.fillStyle = '#7dd3fc'; sCtx.fillRect(-12.0, -23.0, 11.2, 7.0); sCtx.fillRect(0.8, -23.0, 11.2, 7.0);
            sCtx.fillStyle = '#0c4a6e'; sCtx.fillRect(-12.0, -18.8, 11.2, 2.8); sCtx.fillRect(0.8, -18.8, 11.2, 2.8);

            sCtx.fillStyle = '#0f172a'; sCtx.strokeStyle = '#f8fafc'; sCtx.lineWidth = 1.3;
            sCtx.beginPath(); sCtx.roundRect(-8.0, -14.5, 16.0, 9.5, 1.5); sCtx.fill(); sCtx.stroke();
            sCtx.strokeStyle = '#e2e8f0'; sCtx.lineWidth = 1.05;
            sCtx.beginPath();
            for (let g = -5; g <= 5; g += 2.5) { sCtx.moveTo(g, -14.0); sCtx.lineTo(g, -5.5); }
            sCtx.stroke();

            sCtx.fillStyle = '#94a3b8'; sCtx.fillRect(-14.6, -4.0, 29.2, 2.0);
            sCtx.fillStyle = 'rgba(254,240,138,0.32)';
            sCtx.beginPath(); sCtx.arc(-11.1, -9.9, 3.6, 0, Math.PI * 2); sCtx.arc(11.1, -9.9, 3.6, 0, Math.PI * 2); sCtx.fill();
            sCtx.fillStyle = '#fef08a'; sCtx.fillRect(-13.0, -11.5, 3.8, 3.2); sCtx.fillRect(9.2, -11.5, 3.8, 3.2);
        }

    } else if (cid === 2) {
        // 3D SCULPTED CYBER SPORTS CAR
        const ex = pDir * 4.4, ey = 3.0;
        if (pBucket !== 0) {
            const sd = pBucket > 0 ? 1 : -1;
            sCtx.fillStyle = '#04060a'; sCtx.fillRect(sd * 10.2 + ex * 0.78 - 1.7, -4.8 - ey * 0.76, 3.4, 4.8);
            const xN = sd * 13.0, xF = sd * 11.4 + ex;
            sCtx.fillStyle = pal.side || pal.bot; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.15;
            sCtx.beginPath(); sCtx.moveTo(xN, -2.4); sCtx.lineTo(xF, -2.4 - ey); sCtx.lineTo(xF - sd * 0.6, -12.6 - ey); sCtx.lineTo(sd * 12.2, -13.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = '#071426';
            sCtx.beginPath(); sCtx.moveTo(sd * 12.0, -13.2); sCtx.lineTo(xF - sd * 0.8, -12.6 - ey); sCtx.lineTo(sd * 7.4 + ex * 0.85, -20.8 - ey * 0.85); sCtx.lineTo(sd * 8.0, -21.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
        }
        sCtx.fillStyle = pal.top; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.1;
        sCtx.beginPath(); sCtx.moveTo(-8.0, -21.2); sCtx.lineTo(-7.0 + ex * 0.82, -20.8 - ey * 0.82); sCtx.quadraticCurveTo(ex * 0.82, -22.8 - ey * 0.82, 7.0 + ex * 0.82, -20.8 - ey * 0.82); sCtx.lineTo(8.0, -21.2); sCtx.quadraticCurveTo(0, -23.0, -8.0, -21.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();

        sCtx.fillStyle = '#05070b';
        sCtx.beginPath(); sCtx.roundRect(-14.2, -6.8, 4.2, 6.8, 1.5); sCtx.roundRect(10.0, -6.8, 4.2, 6.8, 1.5); sCtx.fill();

        const cg = sCtx.createLinearGradient(-13, -22, 13, -2);
        cg.addColorStop(0, pal.top); cg.addColorStop(0.55, pal.bot); cg.addColorStop(1, '#060911');
        sCtx.fillStyle = cg; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.65;
        sCtx.beginPath(); sCtx.moveTo(-13.2, -2.2); sCtx.quadraticCurveTo(-14.8, -8.6, -12.2, -13.4); sCtx.lineTo(-8.0, -21.4); sCtx.quadraticCurveTo(0, -23.4, 8.0, -21.4); sCtx.lineTo(12.2, -13.4); sCtx.quadraticCurveTo(14.8, -8.6, 13.2, -2.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = pal.bot; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 0.95;
        sCtx.beginPath(); sCtx.moveTo(-10.8, -15.0); sCtx.lineTo(-13.2, -15.6); sCtx.lineTo(-11.8, -13.6); sCtx.closePath(); sCtx.moveTo(10.8, -15.0); sCtx.lineTo(13.2, -15.6); sCtx.lineTo(11.8, -13.6); sCtx.closePath(); sCtx.fill(); sCtx.stroke();

        const gg = sCtx.createLinearGradient(0, -21.4, 0, -12.0);
        gg.addColorStop(0, pal.canopy); gg.addColorStop(0.55, '#0f172a'); gg.addColorStop(1, '#050811');
        sCtx.fillStyle = gg;
        sCtx.beginPath(); sCtx.moveTo(-6.8, -20.0); sCtx.quadraticCurveTo(0, -21.4, 6.8, -20.0); sCtx.lineTo(9.4, -13.2); sCtx.quadraticCurveTo(0, -12.0, -9.4, -13.2); sCtx.closePath(); sCtx.fill();

        sCtx.fillStyle = '#070b14'; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.2;
        sCtx.beginPath(); sCtx.moveTo(-11.4, -12.6); sCtx.quadraticCurveTo(0, -13.6, 11.4, -12.6); sCtx.lineTo(10.4, -11.1); sCtx.quadraticCurveTo(0, -12.0, -10.4, -11.1); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = '#05070c'; sCtx.beginPath(); sCtx.roundRect(-11.2, -7.8, 22.4, 5.2, 2.0); sCtx.fill();
        sCtx.fillStyle = 'rgba(255,30,66,0.28)'; sCtx.fillRect(-11.2, -8.0, 22.4, 4.4);
        sCtx.fillStyle = '#ff1e42'; sCtx.fillRect(-10.4, -6.8, 6.4, 2.4); sCtx.fillRect(4.0, -6.8, 6.4, 2.4);
        sCtx.fillStyle = pal.trim; sCtx.fillRect(-2.6, -6.2, 5.2, 1.5);

    } else if (cid === 3) {
        // 3D FRONT-FACING CYBER SUPERBIKE & RIDER
        sCtx.save(); sCtx.rotate(pDir * 0.09);
        sCtx.fillStyle = '#05070b'; sCtx.strokeStyle = '#475569'; sCtx.lineWidth = 1.0;
        sCtx.beginPath(); sCtx.roundRect(-2.9, -10.2, 5.8, 10.2, 2.1); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = '#0f172a'; sCtx.fillRect(-7.0, -15.2, 3.0, 7.2); sCtx.fillRect(4.0, -15.2, 3.0, 7.2);

        sCtx.fillStyle = pal.main; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.45;
        sCtx.beginPath(); sCtx.moveTo(0, -4.5); sCtx.lineTo(-6.4, -13.5); sCtx.lineTo(-4.6, -20.4); sCtx.lineTo(4.6, -20.4); sCtx.lineTo(6.4, -13.5); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = pal.dark || '#0f172a';
        sCtx.beginPath(); sCtx.moveTo(0, -4.5); sCtx.lineTo(pDir >= 0 ? 6.2 : -6.2, -13.5); sCtx.lineTo(pDir >= 0 ? 4.4 : -4.4, -20.2); sCtx.lineTo(0, -20.2); sCtx.closePath(); sCtx.fill();

        sCtx.fillStyle = '#38bdf8';
        sCtx.beginPath(); sCtx.moveTo(-3.4, -19.8); sCtx.lineTo(3.4, -19.8); sCtx.lineTo(2.4, -22.2); sCtx.lineTo(-2.4, -22.2); sCtx.closePath(); sCtx.fill();
        sCtx.strokeStyle = '#e2e8f0'; sCtx.lineWidth = 1.55;
        sCtx.beginPath(); sCtx.moveTo(-8.8, -18.5); sCtx.lineTo(8.8, -18.5); sCtx.stroke();

        sCtx.fillStyle = '#0f172a'; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.3;
        sCtx.beginPath(); sCtx.arc(0, -22.8, 4.3, 0, Math.PI * 2); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = 'rgba(255,255,255,0.45)'; sCtx.beginPath(); sCtx.ellipse(-1.4, -24.8, 1.4, 0.7, -0.35, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = pal.visor; sCtx.fillRect(-2.9, -23.5, 5.8, 2.1);

        sCtx.fillStyle = 'rgba(254,240,138,0.32)'; sCtx.beginPath(); sCtx.arc(0, -12.4, 5.0, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = '#fef08a'; sCtx.fillRect(-4.3, -13.5, 2.7, 2.2); sCtx.fillRect(1.6, -13.5, 2.7, 2.2);
        sCtx.restore();

    } else if (cid === 4) {
        // 3D FRONT-FACING ANIMATED RUNNER
        const runCycle = (animFrame / 8) * Math.PI * 2, swing = Math.sin(runCycle), bob = Math.abs(Math.cos(runCycle)) * 1.6;
        sCtx.translate(0, -bob);
        const ll = swing > 0 ? swing * 4.0 : swing * 1.2, rl = swing < 0 ? -swing * 4.0 : -swing * 1.2;

        sCtx.lineCap = 'round'; sCtx.lineWidth = 2.8;
        sCtx.strokeStyle = swing > 0 ? '#94a3b8' : '#e2e8f0';
        sCtx.beginPath(); sCtx.moveTo(2.5, -10); sCtx.lineTo(3.0, -2.2 - rl); sCtx.stroke();
        sCtx.strokeStyle = swing > 0 ? '#e2e8f0' : '#94a3b8';
        sCtx.beginPath(); sCtx.moveTo(-2.5, -10); sCtx.lineTo(-3.0, -2.2 - ll); sCtx.stroke();
        sCtx.fillStyle = pal.trim;
        sCtx.beginPath(); sCtx.arc(-3.0, -1.6 - ll, 1.75, 0, Math.PI * 2); sCtx.arc(3.0, -1.6 - rl, 1.75, 0, Math.PI * 2); sCtx.fill();

        const laY = -13 + swing * 3.0, raY = -13 - swing * 3.0;
        sCtx.strokeStyle = pal.top; sCtx.lineWidth = 2.4;
        sCtx.beginPath(); sCtx.moveTo(-4.4, -18.5); sCtx.lineTo(-7.0, laY); sCtx.moveTo(4.4, -18.5); sCtx.lineTo(7.0, raY); sCtx.stroke();
        sCtx.fillStyle = pal.skin;
        sCtx.beginPath(); sCtx.arc(-7.0, laY, 1.3, 0, Math.PI * 2); sCtx.arc(7.0, raY, 1.3, 0, Math.PI * 2); sCtx.fill();

        sCtx.fillStyle = pal.top; sCtx.strokeStyle = pal.trim; sCtx.lineWidth = 1.3;
        if (sub === 'girl') {
            sCtx.beginPath(); sCtx.moveTo(-4.2, -19.5); sCtx.lineTo(4.2, -19.5); sCtx.lineTo(3.5, -13); sCtx.lineTo(-3.5, -13); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = pal.trim; sCtx.beginPath(); sCtx.moveTo(-3.8, -13.2); sCtx.lineTo(3.8, -13.2); sCtx.lineTo(5.8, -8.8); sCtx.lineTo(-5.8, -8.8); sCtx.closePath(); sCtx.fill();
        } else {
            sCtx.beginPath(); sCtx.roundRect(-4.8, -19.5, 9.6, 9.8, 2.0); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = pal.dark || pal.top; sCtx.fillRect(0.6, -19.2, 3.8, 9.2);
            sCtx.fillStyle = pal.trim; sCtx.fillRect(-4.2, -16.2, 8.4, 1.8);
        }

        sCtx.fillStyle = pal.skin; sCtx.beginPath(); sCtx.arc(0, -23.5, 3.8, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = pal.hair;
        if (sub === 'girl') {
            sCtx.beginPath(); sCtx.ellipse(3.5 + swing * 0.9, -23.8, 3.0, 1.6, 0.35, 0, Math.PI * 2); sCtx.fill();
            sCtx.beginPath(); sCtx.arc(0, -24.6, 3.9, Math.PI * 0.95, Math.PI * 0.05, false); sCtx.fill();
        } else {
            sCtx.beginPath(); sCtx.arc(0, -24.8, 4.0, Math.PI, 0, false); sCtx.lineTo(3.2, -27.6); sCtx.lineTo(0, -26.5); sCtx.lineTo(-3.2, -27.6); sCtx.closePath(); sCtx.fill();
        }
        sCtx.fillStyle = '#0f172a'; sCtx.fillRect(-1.8, -23.8, 1.1, 1.3); sCtx.fillRect(0.7, -23.8, 1.1, 1.3);

    } else if (cid === 5) {
        // 3D FRONT-FACING GALLOPING ANIMAL
        const runCycle = (animFrame / 8) * Math.PI * 2, stride = Math.sin(runCycle), bounce = Math.abs(Math.cos(runCycle)) * 1.4;
        sCtx.translate(0, -bounce);

        const tailSway = Math.sin(runCycle * 2) * 4.2;
        sCtx.strokeStyle = pal.coat; sCtx.lineCap = 'round'; sCtx.lineWidth = sub === 'cat' ? 2.2 : 2.8;
        sCtx.beginPath(); sCtx.moveTo(0, -15.5); sCtx.quadraticCurveTo(tailSway * 0.6, -20, tailSway, -23.2); sCtx.stroke();
        sCtx.fillStyle = pal.dark; sCtx.strokeStyle = pal.outline; sCtx.lineWidth = 1.0;
        sCtx.beginPath(); sCtx.ellipse(0, -13.2, 6.8, 4.2, 0, 0, Math.PI * 2); sCtx.fill(); sCtx.stroke();

        const hl = stride < 0 ? -stride * 3.6 : 0, hr = stride > 0 ? stride * 3.6 : 0;
        sCtx.strokeStyle = pal.dark; sCtx.lineWidth = 2.6;
        sCtx.beginPath(); sCtx.moveTo(-6.2, -11.5); sCtx.lineTo(-6.6, -3.2 - hl); sCtx.moveTo(6.2, -11.5); sCtx.lineTo(6.6, -3.2 - hr); sCtx.stroke();

        sCtx.fillStyle = pal.coat; sCtx.strokeStyle = pal.outline; sCtx.lineWidth = 1.2;
        sCtx.beginPath(); sCtx.ellipse(0, -9.8, 5.8, 4.6, 0, 0, Math.PI * 2); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = pal.belly; sCtx.beginPath(); sCtx.ellipse(0, -9.2, 3.4, 3.0, 0, 0, Math.PI * 2); sCtx.fill();
        const fl = stride > 0 ? stride * 3.8 : 0, fr = stride < 0 ? -stride * 3.8 : 0;
        sCtx.strokeStyle = pal.coat; sCtx.lineWidth = 2.7;
        sCtx.beginPath(); sCtx.moveTo(-3.1, -8.0); sCtx.lineTo(-3.2, -1.0 - fl); sCtx.moveTo(3.1, -8.0); sCtx.lineTo(3.2, -1.0 - fr); sCtx.stroke();

        if (sub === 'dog') {
            sCtx.strokeStyle = pal.collar; sCtx.lineWidth = 2.1;
            sCtx.beginPath(); sCtx.moveTo(-4.4, -12.6); sCtx.quadraticCurveTo(0, -11.0, 4.4, -12.6); sCtx.stroke();
            sCtx.fillStyle = pal.dark; sCtx.beginPath(); sCtx.ellipse(-4.8, -16.8 + stride * 0.6, 2.0, 3.6, 0.32, 0, Math.PI * 2); sCtx.ellipse(4.8, -16.8 - stride * 0.6, 2.0, 3.6, -0.32, 0, Math.PI * 2); sCtx.fill();
            sCtx.fillStyle = pal.coat; sCtx.strokeStyle = pal.outline; sCtx.lineWidth = 1.1;
            sCtx.beginPath(); sCtx.arc(0, -16.5, 4.6, 0, Math.PI * 2); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = pal.belly; sCtx.beginPath(); sCtx.ellipse(0, -14.8, 2.6, 2.0, 0, 0, Math.PI * 2); sCtx.fill();
            sCtx.fillStyle = '#090d16'; sCtx.beginPath(); sCtx.arc(0, -15.4, 1.2, 0, Math.PI * 2); sCtx.fill();
            sCtx.fillStyle = '#ffffff'; sCtx.beginPath(); sCtx.arc(-1.8, -17.5, 1.05, 0, Math.PI * 2); sCtx.arc(1.8, -17.5, 1.05, 0, Math.PI * 2); sCtx.fill();
            sCtx.fillStyle = '#090d16'; sCtx.beginPath(); sCtx.arc(-1.8, -17.5, 0.5, 0, Math.PI * 2); sCtx.arc(1.8, -17.5, 0.5, 0, Math.PI * 2); sCtx.fill();
        } else {
            sCtx.fillStyle = pal.coat; sCtx.strokeStyle = pal.outline; sCtx.lineWidth = 1.1;
            sCtx.beginPath(); sCtx.moveTo(-4.4, -17.8); sCtx.lineTo(-5.4, -22.6); sCtx.lineTo(-1.4, -19.8); sCtx.moveTo(4.4, -17.8); sCtx.lineTo(5.4, -22.6); sCtx.lineTo(1.4, -19.8); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = '#f472b6';
            sCtx.beginPath(); sCtx.moveTo(-3.9, -18.2); sCtx.lineTo(-4.6, -21.4); sCtx.lineTo(-2.0, -19.5); sCtx.moveTo(3.9, -18.2); sCtx.lineTo(4.6, -21.4); sCtx.lineTo(2.0, -19.5); sCtx.closePath(); sCtx.fill();
            sCtx.fillStyle = pal.coat; sCtx.beginPath(); sCtx.arc(0, -16.4, 4.3, 0, Math.PI * 2); sCtx.fill(); sCtx.stroke();
            sCtx.fillStyle = pal.eye; sCtx.beginPath(); sCtx.ellipse(-1.8, -17.0, 1.15, 0.85, -0.18, 0, Math.PI * 2); sCtx.ellipse(1.8, -17.0, 1.15, 0.85, 0.18, 0, Math.PI * 2); sCtx.fill();
            sCtx.fillStyle = '#fb7185'; sCtx.beginPath(); sCtx.arc(0, -15.2, 0.85, 0, Math.PI * 2); sCtx.fill();
        }

    } else if (cid === 6) {
        // 3D POTHOLE CRATER + CONES
        sCtx.fillStyle = '#475569'; sCtx.strokeStyle = '#cbd5e1'; sCtx.lineWidth = 1.45;
        sCtx.beginPath(); sCtx.moveTo(-12.8, -5.0); sCtx.lineTo(-9.2, -10.0); sCtx.lineTo(-2.0, -11.2); sCtx.lineTo(6.8, -10.2); sCtx.lineTo(12.8, -6.0); sCtx.lineTo(10.0, -1.2); sCtx.lineTo(1.5, -0.3); sCtx.lineTo(-8.6, -1.0); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = '#1e293b'; sCtx.beginPath(); sCtx.ellipse(0, -5.6, 9.6, 3.7, 0, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = '#020617'; sCtx.beginPath(); sCtx.ellipse(0, -5.0, 8.8, 3.0, 0, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = '#38bdf8'; sCtx.beginPath(); sCtx.ellipse(-1.0, -4.6, 5.4, 1.45, 0, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = '#e0f2fe'; sCtx.beginPath(); sCtx.ellipse(-2.4, -4.8, 2.2, 0.5, 0, 0, Math.PI * 2); sCtx.fill();
        sCtx.fillStyle = '#f97316';
        sCtx.beginPath(); sCtx.moveTo(-13.4, -8.8); sCtx.lineTo(-11.4, -13.6); sCtx.lineTo(-9.4, -8.8); sCtx.moveTo(9.4, -8.8); sCtx.lineTo(11.4, -13.6); sCtx.lineTo(13.4, -8.8); sCtx.closePath(); sCtx.fill();
        sCtx.fillStyle = '#ffffff'; sCtx.fillRect(-12.3, -11.4, 1.8, 1.1); sCtx.fillRect(10.5, -11.4, 1.8, 1.1);

    } else {
        // 3D ARCHED SPEED BUMP
        const isY = vIdx === 0;
        sCtx.fillStyle = isY ? '#090d16' : '#334155'; sCtx.strokeStyle = isY ? '#fde047' : '#cbd5e1'; sCtx.lineWidth = 1.5;
        sCtx.beginPath(); sCtx.moveTo(-15.5, -1.2); sCtx.quadraticCurveTo(-14, -9.8, -11, -9.8); sCtx.lineTo(11, -9.8); sCtx.quadraticCurveTo(14, -9.8, 15.5, -1.2); sCtx.closePath(); sCtx.fill(); sCtx.stroke();
        sCtx.fillStyle = 'rgba(255,255,255,0.22)'; sCtx.fillRect(-11.0, -9.2, 22.0, 1.6);
        sCtx.fillStyle = isY ? '#facc15' : '#ffffff';
        for (let c = -2; c <= 2; c++) { const sx = c * 5.2; sCtx.beginPath(); sCtx.moveTo(sx - 1.8, -1.8); sCtx.lineTo(sx - 0.2, -9.0); sCtx.lineTo(sx + 2.2, -9.0); sCtx.lineTo(sx + 0.6, -1.8); sCtx.closePath(); sCtx.fill(); }
        sCtx.fillStyle = '#ef4444'; sCtx.fillRect(-13.5, -4.5, 2.5, 1.8); sCtx.fillRect(11, -4.5, 2.5, 1.8);
        sCtx.fillStyle = '#fde047'; sCtx.fillRect(-5.6, -4.4, 1.6, 1.3); sCtx.fillRect(4.0, -4.4, 1.6, 1.3);
    }

    hazardSpriteCache.set(key, can);
    return can;
}

function renderHighTextureDistinctHazard(hz, zSafe, W, H, roadCurve, dynamicWorldColor, isCosmic250, cosmicHue, now) {
    const bx = projectX(hz.lane, zSafe, W, H, roadCurve), by = projectY(zSafe, 0, H);
    const cid = hz.cls.id, s = getRigidPerspectiveScale(zSafe, W, H, cid);
    const dims = globalSettings.graphics.legacyModels ? { w: 25, h: 23 } : (REAL_LIFE_HAZARD_DIMS[cid] || { w: 24, h: 21 });
    const boxW = dims.w * s, boxH = dims.h * s, x1 = bx - boxW * 0.5, y2 = by, y1 = y2 - boxH;
    const tierCol = hz.rFinal >= 0.85 ? '#ef4444' : (hz.rFinal >= 0.65 ? '#f97316' : (hz.rFinal >= 0.35 ? '#f59e0b' : dynamicWorldColor));
    const is3D = Boolean(globalSettings.graphics.real3d);

    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.beginPath(); ctx.ellipse(bx, y2 + 1.8 * s, boxW * 0.50, 3.0 * s, 0, 0, Math.PI * 2); ctx.fill();

    if (globalSettings.graphics.legacyModels) {
        renderLegacyHazardModel(hz, bx, by, s * 0.84, boxW, boxH, isCosmic250 ? `hsl(${(cosmicHue + cid * 45) % 360},90%,58%)` : hz.cls.color);
    } else if (is3D) {
        // REAL 3D PRESET ENEMY RENDERING (3D perspective-extruded sprite + road light pool)
        if (cid <= 3) {
            ctx.fillStyle = cid === 2 ? 'rgba(255,30,66,0.20)' : 'rgba(254,240,138,0.18)';
            ctx.beginPath(); ctx.ellipse(bx, y2 + 2.8 * s, boxW * 0.54, 3.8 * s, 0, 0, Math.PI * 2); ctx.fill();
        }
        const laneDiff = gameState.egoLaneX - hz.lane;
        const ms = s * 0.84;
        const pBucket = cid <= 3 ? (laneDiff > 0.35 ? 1 : (laneDiff < -0.35 ? -1 : 0)) : 0;
        const animFrame = (cid === 4 || cid === 5) ? (Math.floor((now * (cid === 4 ? 0.015 : 0.020) + (hz.phase || 0)) / (Math.PI * 2) * 8) & 7) : 0;
        const spr = getHazard3DSprite(hz, pBucket, animFrame);
        ctx.drawImage(spr, bx - SPR_U_LEFT * ms, y2 - SPR_U_TOP * ms, SPR_U_W * ms, SPR_U_H * ms);
    } else {
        // PREV.JS CLASSIC PRESET ENEMY RENDERING (Low / Medium / High / Ultra)
        const highDetail = globalSettings.graphics.preset === 'high' || globalSettings.graphics.preset === 'ultra', ms = s * 0.84, pal = hz.palette || {};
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

    if (globalSettings.graphics.hudBoxes) {
        ctx.strokeStyle = tierCol; ctx.lineWidth = hz.rFinal >= 0.65 ? 1.8 : 1.2; ctx.strokeRect(x1 - 2, y1 - 2, boxW + 4, boxH + 4);
        if (hz.z < 34) { const label = `${hz.cls.name} ${hz.z.toFixed(1)}m | DGI ${hz.dgi}`, ew = label.length * 6.0 + 8; ctx.fillStyle = 'rgba(9,11,16,0.88)'; ctx.fillRect(bx - ew * 0.5, y1 - 17, ew, 13); ctx.fillStyle = tierCol; ctx.fillText(label, bx - ew * 0.5 + 4, y1 - 7); }
    }
}

// 1:1 Garage-Normalized Roadster Renderer (With Real 3D Chassis, Wheel Arches & 3D Volumetric Afterburner when Real 3D preset is active)
function drawRoadsterVehicle(tCtx, carCenterX, rearY, halfW, carH, hoodLeadX, cust, isBoosting, isBraking, now, allowBloom, rollRad = 0) {
    const u = Math.max(0.4, halfW / 54);
    const L_HW = 54;
    const L_CH = 52;
    const lHoodX = Math.max(-5.5, Math.min(5.5, hoodLeadX / u));
    const is3D = Boolean(globalSettings.graphics.real3d);

    const skin = cust.nitroSkin || 'standard';
    const chroma = getSkinChromaPalette(skin, cust, now);
    const borderGlowCol = chroma.primaryGlow, secGlowCol = chroma.secondaryGlow, tertGlowCol = chroma.tertiaryGlow || secGlowCol;
    const primary = cust.bodyPrimary || '#1e293b';
    const boostCol = cust.boostColor || '#fbbf24';
    const voidHue = (now * 0.16) % 360;

    const ringPulse = 1.0 + Math.sin(now * (isBoosting ? 0.018 : 0.007)) * (isBoosting ? 0.15 : 0.075);
    const ringR = L_HW * (isBoosting ? 1.64 : 1.38) * ringPulse;
    const ringRY = Math.max(7.5, L_HW * (isBoosting ? 0.28 : 0.235)) * ringPulse;
    const ringPrimaryCol = chroma.isAllInOne ? chroma.empPrimary : boostCol;
    const ringSecCol = chroma.isAllInOne ? secGlowCol : borderGlowCol;

    tCtx.save();
    tCtx.translate(carCenterX, rearY);
    tCtx.scale(u, u);

    const ugR = Math.max(10, L_HW * (isBoosting ? 1.68 : 1.40));
    const ug = tCtx.createRadialGradient(0, 3, 3, 0, 3, ugR);
    ug.addColorStop(0, chroma.underglow);
    ug.addColorStop(0.65, colorWithAlpha(isBoosting ? ringPrimaryCol : ringSecCol, isBoosting ? 0.28 : 0.15));
    ug.addColorStop(1, 'transparent');
    tCtx.fillStyle = ug;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ugR, Math.max(9, L_HW * (isBoosting ? 0.29 : 0.24)), 0, 0, Math.PI * 2); tCtx.fill();

    tCtx.save();
    if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = (isBoosting ? 20 : 12) * u; tCtx.shadowColor = ringPrimaryCol; }
    tCtx.strokeStyle = ringPrimaryCol; tCtx.globalAlpha = isBoosting ? 0.94 : 0.72; tCtx.lineWidth = isBoosting ? 2.8 : 2.0;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ringR, ringRY, 0, 0, Math.PI * 2); tCtx.stroke();

    if (isBoosting) {
        tCtx.strokeStyle = chroma.isAllInOne ? tertGlowCol : '#ffffff'; tCtx.globalAlpha = 0.62; tCtx.lineWidth = 1.6;
        tCtx.beginPath(); tCtx.ellipse(0, 3, ringR * 1.15, ringRY * 1.15, 0, 0, Math.PI * 2); tCtx.stroke();
    }

    const arcSpeed = isBoosting ? 0.015 : 0.0065, arcStart1 = now * arcSpeed, arcStart2 = -now * (arcSpeed * 0.85) + Math.PI;
    tCtx.shadowBlur = 0;
    tCtx.strokeStyle = chroma.isAllInOne ? secGlowCol : '#ffffff'; tCtx.globalAlpha = isBoosting ? 0.88 : 0.64; tCtx.lineWidth = isBoosting ? 2.1 : 1.5;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ringR * 0.85, ringRY * 0.85, 0, arcStart1, arcStart1 + 2.05); tCtx.stroke();

    tCtx.strokeStyle = chroma.isAllInOne ? tertGlowCol : ringSecCol; tCtx.globalAlpha = isBoosting ? 0.82 : 0.55; tCtx.lineWidth = isBoosting ? 1.8 : 1.3;
    tCtx.beginPath(); tCtx.ellipse(0, 3, ringR * 0.68, ringRY * 0.68, 0, arcStart2, arcStart2 + 2.25); tCtx.stroke();

    const nodeCount = isBoosting ? 4 : 2;
    for (let n = 0; n < nodeCount; n++) {
        const na = arcStart1 * 1.15 + (n / nodeCount) * Math.PI * 2;
        tCtx.fillStyle = n % 2 === 0 ? '#ffffff' : ringPrimaryCol; tCtx.globalAlpha = isBoosting ? 0.95 : 0.78;
        const nSz = isBoosting ? 2.6 : 1.9;
        tCtx.fillRect(Math.cos(na) * ringR - nSz, 3 + Math.sin(na) * ringRY - nSz, nSz * 2, nSz * 2);
    }
    tCtx.restore();

    tCtx.fillStyle = 'rgba(0,0,0,0.82)';
    tCtx.beginPath(); tCtx.ellipse(0, 3, L_HW * 0.98, 6, 0, 0, Math.PI * 2); tCtx.fill();

    const vibX = isBoosting ? (Math.sin(now * 0.135) * 2.45 + Math.cos(now * 0.188) * 1.55) : 0;
    const vibY = isBoosting ? (Math.sin(now * 0.028) * 2.35 + Math.cos(now * 0.148) * 1.75) : 0;
    const vibRoll = isBoosting ? (Math.sin(now * 0.095) * 0.022) : 0;

    tCtx.save();
    tCtx.translate(vibX, vibY);
    tCtx.rotate((rollRad * 0.45) + vibRoll);

    const diffuserBotY = 0, fasciaTopY = -Math.round(L_CH * 0.34), shoulderY = -Math.round(L_CH * 0.56), roofTopY = -L_CH;
    const shoulderHalfW = Math.round(L_HW * 0.96), roofHalfW = Math.round(L_HW * 0.56), hoodHalfW = Math.round(L_HW * 0.44);

    // 3D Tires with tread & rim glow
    const tireW = Math.max(9, Math.round(L_HW * 0.26)), tireH = Math.max(13, Math.round(L_CH * 0.36));
    tCtx.fillStyle = '#04060a'; tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.53); tCtx.lineWidth = 1.3;
    tCtx.beginPath(); tCtx.roundRect(-L_HW - 2, diffuserBotY - tireH + 3, tireW, tireH, 3); tCtx.roundRect(L_HW - tireW + 2, diffuserBotY - tireH + 3, tireW, tireH, 3); tCtx.fill(); tCtx.stroke();
    if (is3D) {
        tCtx.strokeStyle = 'rgba(148,163,184,0.28)'; tCtx.lineWidth = 0.9;
        for (let ty = diffuserBotY - tireH + 6; ty < diffuserBotY; ty += 3.5) {
            tCtx.beginPath();
            tCtx.moveTo(-L_HW - 1, ty); tCtx.lineTo(-L_HW + tireW - 3, ty);
            tCtx.moveTo(L_HW - tireW + 3, ty); tCtx.lineTo(L_HW + 1, ty);
            tCtx.stroke();
        }
    }

    if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = (skin === 'void_chroma' ? 20 : 15) * u; tCtx.shadowColor = borderGlowCol; }

    const bodyGrad = tCtx.createLinearGradient(-L_HW * 0.5, roofTopY, L_HW * 0.5, diffuserBotY);
    if (chroma.isAllInOne) { bodyGrad.addColorStop(0, '#0a0f1c'); bodyGrad.addColorStop(0.32, chroma.bodyTint); bodyGrad.addColorStop(0.66, chroma.bodyMidTint); bodyGrad.addColorStop(1, '#070a12'); }
    else { bodyGrad.addColorStop(0, primary); bodyGrad.addColorStop(0.45, chroma.bodyTint); bodyGrad.addColorStop(1, '#080c15'); }
    tCtx.fillStyle = bodyGrad; tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = chroma.isAllInOne ? 2.4 : 2.25;
    tCtx.beginPath();
    tCtx.moveTo(-L_HW + 2, diffuserBotY - 3);
    tCtx.quadraticCurveTo(-L_HW - 4, fasciaTopY + 4, -shoulderHalfW, shoulderY);
    tCtx.quadraticCurveTo(lHoodX * 0.5 - roofHalfW * 1.12, roofTopY + Math.round(L_CH * 0.18), lHoodX - hoodHalfW, roofTopY + 3);
    tCtx.quadraticCurveTo(lHoodX, roofTopY - 3, lHoodX + hoodHalfW, roofTopY + 3);
    tCtx.quadraticCurveTo(lHoodX * 0.5 + roofHalfW * 1.12, roofTopY + Math.round(L_CH * 0.18), shoulderHalfW, shoulderY);
    tCtx.quadraticCurveTo(L_HW + 4, fasciaTopY + 4, L_HW - 2, diffuserBotY - 3);
    tCtx.closePath(); tCtx.fill(); tCtx.stroke(); tCtx.shadowBlur = 0;

    // Real 3D sculpted side haunches & engine louver deck
    if (is3D) {
        const haunchL = tCtx.createLinearGradient(-shoulderHalfW, shoulderY, -roofHalfW * 0.5, fasciaTopY);
        haunchL.addColorStop(0, 'rgba(255,255,255,0.22)'); haunchL.addColorStop(1, 'transparent');
        tCtx.fillStyle = haunchL;
        tCtx.beginPath();
        tCtx.moveTo(-shoulderHalfW + 2, shoulderY + 1);
        tCtx.lineTo(-roofHalfW * 0.78, shoulderY + 2);
        tCtx.lineTo(-L_HW * 0.52, fasciaTopY - 1);
        tCtx.lineTo(-L_HW + 3, fasciaTopY - 1);
        tCtx.closePath(); tCtx.fill();

        const haunchR = tCtx.createLinearGradient(shoulderHalfW, shoulderY, roofHalfW * 0.5, fasciaTopY);
        haunchR.addColorStop(0, 'rgba(255,255,255,0.22)'); haunchR.addColorStop(1, 'transparent');
        tCtx.fillStyle = haunchR;
        tCtx.beginPath();
        tCtx.moveTo(shoulderHalfW - 2, shoulderY + 1);
        tCtx.lineTo(roofHalfW * 0.78, shoulderY + 2);
        tCtx.lineTo(L_HW * 0.52, fasciaTopY - 1);
        tCtx.lineTo(L_HW - 3, fasciaTopY - 1);
        tCtx.closePath(); tCtx.fill();
    }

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
        const sheenA = 0.24 + Math.abs(Math.sin(now * 0.003)) * 0.32;
        tCtx.save(); tCtx.globalAlpha = sheenA; tCtx.strokeStyle = secGlowCol; tCtx.lineWidth = 1.2;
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

    if (is3D) {
        // 3D rear engine deck louvers & cockpit headrest silhouette
        tCtx.strokeStyle = 'rgba(15,23,42,0.85)'; tCtx.lineWidth = 1.3;
        for (let lv = 0; lv < 3; lv++) {
            const ly = shoulderY - 3 - lv * 3.6;
            const lw = (roofHalfW * 0.55) * (1 - lv * 0.14);
            tCtx.beginPath(); tCtx.moveTo(lHoodX * 0.3 - lw, ly); tCtx.lineTo(lHoodX * 0.3 + lw, ly); tCtx.stroke();
        }
    }

    tCtx.strokeStyle = 'rgba(255,255,255,0.36)'; tCtx.lineWidth = 1.1;
    tCtx.beginPath(); tCtx.moveTo(lHoodX * 0.55 - roofHalfW * 0.68, roofTopY + Math.round(L_CH * 0.18)); tCtx.quadraticCurveTo(lHoodX * 0.55, roofTopY + Math.round(L_CH * 0.15), lHoodX * 0.55 + roofHalfW * 0.68, roofTopY + Math.round(L_CH * 0.18)); tCtx.stroke();

    tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.73); tCtx.lineWidth = 1.3;
    tCtx.beginPath(); tCtx.moveTo(-shoulderHalfW + 2, shoulderY); tCtx.quadraticCurveTo(-L_HW * 0.68, fasciaTopY - 4, -L_HW * 0.42, fasciaTopY); tCtx.moveTo(shoulderHalfW - 2, shoulderY); tCtx.quadraticCurveTo(L_HW * 0.68, fasciaTopY - 4, L_HW * 0.42, fasciaTopY); tCtx.stroke();

    const wingLift = isBraking ? 6 : (isBoosting ? 4.5 : 0.8), wingY = fasciaTopY - 2 - wingLift, wingW = Math.round(shoulderHalfW * 0.94);
    if (is3D) {
        // 3D twin aero wing pylons + endplates
        tCtx.fillStyle = '#0f172a'; tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 1.1;
        tCtx.fillRect(-wingW * 0.38 - 1.5, wingY + 3, 3, fasciaTopY - wingY);
        tCtx.fillRect(wingW * 0.38 - 1.5, wingY + 3, 3, fasciaTopY - wingY);
    }
    tCtx.fillStyle = '#070b14'; tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 1.6;
    tCtx.beginPath(); tCtx.moveTo(-wingW, wingY + 2); tCtx.quadraticCurveTo(0, wingY - 2, wingW, wingY + 2); tCtx.lineTo(wingW - 3, wingY + 5); tCtx.quadraticCurveTo(0, wingY + 2, -wingW + 3, wingY + 5); tCtx.closePath(); tCtx.fill(); tCtx.stroke();

    const fasciaW = Math.round(L_HW * 0.90), fasciaH = Math.max(10, diffuserBotY - fasciaTopY - 3);
    tCtx.fillStyle = '#05070e'; tCtx.strokeStyle = chroma.isAllInOne ? secGlowCol : '#1e293b'; tCtx.lineWidth = 1.25;
    tCtx.beginPath(); tCtx.roundRect(-fasciaW, fasciaTopY, fasciaW * 2, fasciaH, 4); tCtx.fill(); tCtx.stroke();

    const tailCol = isBraking ? '#ff1e42' : chroma.tailColor;
    if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = (isBraking ? 18 : 11) * u; tCtx.shadowColor = tailCol; }
    tCtx.fillStyle = tailCol;
    const bladeW = Math.round(fasciaW * 0.42), bladeY = fasciaTopY + 2;
    tCtx.beginPath(); tCtx.roundRect(-fasciaW + 3, bladeY, bladeW, 3.5, 2); tCtx.roundRect(fasciaW - bladeW - 3, bladeY, bladeW, 3.5, 2); tCtx.roundRect(-4, bladeY + 0.5, 8, 2.5, 1); tCtx.fill(); tCtx.shadowBlur = 0;

    const diffY = diffuserBotY - 8;
    tCtx.strokeStyle = chroma.isAllInOne ? borderGlowCol : colorWithAlpha(borderGlowCol, 0.53); tCtx.lineWidth = 1.25;
    tCtx.beginPath(); [-0.55, -0.25, 0.25, 0.55].forEach(r => { const sx = Math.round(fasciaW * r); tCtx.moveTo(sx, diffY); tCtx.lineTo(sx, diffuserBotY - 2); }); tCtx.stroke();

    const leftNozX = Math.round(-fasciaW * 0.36), rightNozX = Math.round(fasciaW * 0.36);
    tCtx.fillStyle = '#090d16'; tCtx.strokeStyle = isBoosting ? (chroma.isAllInOne ? borderGlowCol : boostCol) : borderGlowCol; tCtx.lineWidth = 1.45;
    tCtx.beginPath(); tCtx.roundRect(leftNozX - 6, diffY + 1, 12, 4.5, 2); tCtx.roundRect(rightNozX - 6, diffY + 1, 12, 4.5, 2); tCtx.roundRect(-8, diffY + 1, 16, 5, 2); tCtx.fill(); tCtx.stroke();

    if (!isBoosting) {
        const idlePulse = 0.65 + Math.sin(now * 0.03) * 0.25;
        tCtx.save(); tCtx.globalAlpha = idlePulse; tCtx.fillStyle = ringPrimaryCol;
        tCtx.beginPath(); tCtx.ellipse(leftNozX, diffY + 3.5, 3.5, 1.4, 0, 0, Math.PI * 2); tCtx.ellipse(rightNozX, diffY + 3.5, 3.5, 1.4, 0, 0, Math.PI * 2); tCtx.ellipse(0, diffY + 3.6, 5.0, 1.6, 0, 0, Math.PI * 2); tCtx.fill(); tCtx.restore();
    } else {
        const pulse = Math.sin(now * 0.042);
        const flameLen = 19 + pulse * 4.2 + Math.random() * 6.5;

        // Real 3D volumetric Mach-cone heat distortion aura behind exhaust plumes
        if (is3D) {
            const coneG = tCtx.createRadialGradient(0, diffuserBotY + 6, 2, 0, diffuserBotY + flameLen * 0.85, L_HW * 0.72);
            coneG.addColorStop(0, 'rgba(255,255,255,0.45)');
            coneG.addColorStop(0.45, colorWithAlpha(ringPrimaryCol, 0.32));
            coneG.addColorStop(1, 'transparent');
            tCtx.fillStyle = coneG;
            tCtx.beginPath(); tCtx.ellipse(0, diffuserBotY + flameLen * 0.7, L_HW * 0.68, flameLen * 0.92, 0, 0, Math.PI * 2); tCtx.fill();
        }

        if (skin === 'void_chroma') {
            const c1 = `hsl(${voidHue},100%,60%)`, c2 = `hsl(${(voidHue + 95) % 360},100%,64%)`, c3 = `hsl(${(voidHue + 205) % 360},100%,66%)`, c4 = `hsl(${(voidHue + 300) % 360},100%,72%)`;
            for (let r = 0; r < 3; r++) {
                const prog = (now * 0.0048 + r * 0.333) % 1;
                const ry = diffuserBotY + 3 + prog * flameLen * 1.65, rx = (9 + prog * 16) * (1 - prog * 0.25);
                tCtx.save(); tCtx.globalAlpha = (1 - prog) * 0.85; tCtx.strokeStyle = `hsl(${(voidHue + r * 110) % 360},100%,66%)`; tCtx.lineWidth = 2.2 - prog * 1.1;
                tCtx.beginPath(); tCtx.ellipse(0, ry, rx, rx * 0.26, 0, 0, Math.PI * 2); tCtx.stroke(); tCtx.restore();
            }
            if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = 20 * u; tCtx.shadowColor = c1; }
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
                tCtx.fillRect(-dw * 0.7, dy - 1.8, dw * 1.4, 3.6);
            }
            tCtx.save(); tCtx.translate(0, diffuserBotY + 3);
            tCtx.fillStyle = '#03000a'; tCtx.beginPath(); tCtx.ellipse(0, 0, 6.8, 3.0, 0, 0, Math.PI * 2); tCtx.fill();
            for (let arc = 0; arc < 2; arc++) { const a0 = now * 0.014 + arc * Math.PI; tCtx.strokeStyle = arc === 0 ? c1 : c2; tCtx.lineWidth = 2.0; tCtx.beginPath(); tCtx.ellipse(0, 0, 10, 4.1, 0, a0, a0 + 2.1); tCtx.stroke(); }
            tCtx.restore();
            tCtx.strokeStyle = '#ffffff'; tCtx.lineWidth = 1.35;
            for (let w = -1; w <= 1; w += 2) {
                tCtx.beginPath(); tCtx.moveTo(w * 9, diffuserBotY);
                tCtx.lineTo(w * 13 + Math.sin(now * 0.055 + w * 3) * 6, diffuserBotY + flameLen * 0.48);
                tCtx.lineTo(w * 5 + Math.cos(now * 0.048 + w * 5) * 7, diffuserBotY + flameLen * 1.08); tCtx.stroke();
            }
            for (let sp = 0; sp < 6; sp++) {
                const p = (now * 0.0052 + sp * 0.166) % 1, sx = Math.sin(sp * 2.4 + now * 0.01) * (5 + p * 15), sy = diffuserBotY + 3 + p * flameLen * 1.7;
                tCtx.fillStyle = `hsl(${(voidHue + sp * 60) % 360},100%,76%)`; tCtx.fillRect(sx - 1.6, sy - 1.6, 3.2 * (1 - p * 0.45), 3.2 * (1 - p * 0.45));
            }
            tCtx.shadowBlur = 0;
        } else if (skin === 'aether_helix') {
            if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = 18 * u; tCtx.shadowColor = borderGlowCol; }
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
            // Upright 3D square/cube particles (no diamond shapes!)
            for (let c = 0; c < 5; c++) {
                const p = (now * 0.0046 + c * 0.2) % 1, cxp = Math.cos(c * 2.1 + now * 0.012) * (9 + p * 8), cyp = diffuserBotY + 3 + p * flameLen * 1.45, sz = 3.2 * (1 - p * 0.45);
                tCtx.fillStyle = c % 2 === 0 ? '#e0f2fe' : secGlowCol;
                tCtx.fillRect(cxp - sz * 0.5, cyp - sz * 0.5, sz, sz);
            }
            tCtx.shadowBlur = 0;
        } else if (skin === 'solar_crown') {
            if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = 18 * u; tCtx.shadowColor = borderGlowCol; }
            for (let side = -1; side <= 1; side += 2) {
                tCtx.strokeStyle = borderGlowCol; tCtx.lineWidth = 2.3; tCtx.beginPath(); tCtx.moveTo(side * 6, diffuserBotY); tCtx.quadraticCurveTo(side * (fasciaW * 0.72), diffuserBotY + flameLen * 0.45, side * (fasciaW * 0.46), diffuserBotY + flameLen * 1.18); tCtx.stroke();
                const nx = side < 0 ? leftNozX : rightNozX, gS = tCtx.createLinearGradient(nx, diffuserBotY - 2, nx, diffuserBotY + flameLen * 1.25);
                gS.addColorStop(0, '#fef9c3'); gS.addColorStop(0.4, borderGlowCol); gS.addColorStop(1, 'transparent');
                tCtx.fillStyle = gS; tCtx.beginPath(); tCtx.moveTo(nx - 5.5, diffuserBotY - 2); tCtx.lineTo(nx, diffuserBotY + flameLen * 1.25); tCtx.lineTo(nx + 5.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            }
            const gC = tCtx.createLinearGradient(0, diffuserBotY - 2, 0, diffuserBotY + flameLen * 1.62);
            gC.addColorStop(0, '#ffffff'); gC.addColorStop(0.35, borderGlowCol); gC.addColorStop(0.75, secGlowCol); gC.addColorStop(1, 'transparent');
            tCtx.fillStyle = gC; tCtx.beginPath(); tCtx.moveTo(-8.5, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.62); tCtx.lineTo(8.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            for (let d = 0; d < 4; d++) {
                const dy = diffuserBotY + 3 + d * (flameLen * 0.34), dw = 7.2 - d * 1.45;
                tCtx.fillStyle = d === 0 ? '#ffffff' : (d === 1 ? '#fef08a' : (d === 2 ? borderGlowCol : secGlowCol));
                tCtx.fillRect(-dw * 0.7, dy - 1.8, dw * 1.4, 3.6);
            }
            for (let e = 0; e < 5; e++) {
                const p = (now * 0.005 + e * 0.2) % 1, sz = 3.2 * (1 - p * 0.45);
                tCtx.fillStyle = e % 2 === 0 ? '#fef08a' : '#f97316';
                tCtx.fillRect(Math.sin(e * 3.1 + now * 0.015) * (13 * p + 4) - sz * 0.5, diffuserBotY + 3 + p * flameLen * 1.5 - sz * 0.5, sz, sz);
            }
            tCtx.shadowBlur = 0;
        } else if (skin === 'chrono_arc') {
            if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = 18 * u; tCtx.shadowColor = borderGlowCol; }
            const gCh = tCtx.createLinearGradient(0, diffuserBotY - 2, 0, diffuserBotY + flameLen * 1.55);
            gCh.addColorStop(0, '#ecfdf5'); gCh.addColorStop(0.32, borderGlowCol); gCh.addColorStop(0.72, secGlowCol); gCh.addColorStop(1, 'transparent');
            tCtx.fillStyle = gCh; tCtx.beginPath(); tCtx.moveTo(-7.5, diffuserBotY - 2); tCtx.lineTo(0, diffuserBotY + flameLen * 1.55); tCtx.lineTo(7.5, diffuserBotY - 2); tCtx.closePath(); tCtx.fill();
            for (const nx of [leftNozX, rightNozX]) { tCtx.fillStyle = secGlowCol; tCtx.beginPath(); tCtx.moveTo(nx - 4.2, diffuserBotY - 2); tCtx.lineTo(nx, diffuserBotY + flameLen * 1.05); tCtx.lineTo(nx + 4.2, diffuserBotY - 2); tCtx.closePath(); tCtx.fill(); }
            for (let r = 0; r < 4; r++) {
                const prog = (now * 0.0052 + r * 0.25) % 1, ry = diffuserBotY + 3 + prog * flameLen * 1.48, rx = 11 * (1 - prog * 0.38);
                tCtx.save(); tCtx.globalAlpha = 1 - prog * 0.78; tCtx.strokeStyle = r % 2 === 0 ? '#a7f3d0' : borderGlowCol; tCtx.lineWidth = 1.8;
                tCtx.beginPath(); tCtx.ellipse(0, ry, rx, 2.7, 0, 0, Math.PI * 2); tCtx.stroke();
                const tickA = now * 0.012 + r * 1.4; tCtx.fillStyle = '#ffffff';
                tCtx.fillRect(Math.cos(tickA) * rx - 1.5, ry + Math.sin(tickA) * 2.7 - 1.5, 3, 3);
                tCtx.restore();
            }
            tCtx.strokeStyle = '#d1fae5'; tCtx.lineWidth = 1.4;
            tCtx.beginPath(); tCtx.moveTo(leftNozX, diffuserBotY + 4); tCtx.lineTo(leftNozX * 0.5, diffuserBotY + 8 + Math.sin(now * 0.06) * 4); tCtx.lineTo(0, diffuserBotY + 6); tCtx.lineTo(rightNozX * 0.5, diffuserBotY + 8 + Math.cos(now * 0.06) * 4); tCtx.lineTo(rightNozX, diffuserBotY + 4); tCtx.stroke();
            tCtx.shadowBlur = 0;
        } else {
            if (allowBloom && !isMobileHardware) { tCtx.shadowBlur = 18 * u; tCtx.shadowColor = boostCol; }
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
                const sz = 2.8 * (1 - p * 0.4);
                tCtx.fillStyle = sp % 2 === 0 ? '#ffffff' : boostCol;
                tCtx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
            }
            tCtx.shadowBlur = 0;
        }
    }

    tCtx.restore();
    tCtx.restore();
}

let lastRenderNow = performance.now();
function renderSceneFrame(now) {
    const dtRender = Math.min(0.05, Math.max(0.001, (now - lastRenderNow) / 1000));
    lastRenderNow = now;

    const W = gameState.viewW, H = gameState.viewH, theme = BIOME_THEMES[biomeIdx] || BIOME_THEMES[0];
    const isCosmic250 = Boolean(theme.isEpoch250Special || gameState.epoch === 250), horizonY = H * 0.42;
    const cust = activeAccount ? activeAccount.custom : DEFAULT_VEHICLE_CUST;
    const chroma = getSkinChromaPalette(cust.nitroSkin, cust, now);
    const activeDist = gameState.running ? gameState.distanceM : menuCruiseDist;
    const is3D = Boolean(globalSettings.graphics.real3d);

    ensureCachedBiomeGradients(W, H, horizonY, theme);
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    if (gameState.screenShake > 0 && globalSettings.graphics.shake) ctx.translate((Math.random() - 0.5) * gameState.screenShake, (Math.random() - 0.5) * gameState.screenShake);

    ctx.fillStyle = cachedGradients.sky; ctx.fillRect(0, 0, W, H);
    const cosmicHue = (now * 0.08) % 360, dynamicWorldColor = isCosmic250 ? `hsl(${cosmicHue},95%,62%)` : theme.curb;

    const starCount = Math.min(gameState.stars.length, Math.floor((isMobileHardware ? 42 : 65) * globalSettings.graphics.particles));
    const streakLen = (globalSettings.graphics.speedLines || isCosmic250 || gameState.boosting) ? 5.8 : 1.5;
    for (let i = 0; i < starCount; i++) {
        const st = gameState.stars[i], sx = ((st.x * W - activeDist * st.sp) % W + W) % W;
        ctx.fillStyle = isCosmic250 ? st.col : (i % 3 === 0 ? theme.curb : '#e2e8f0');
        ctx.fillRect(sx, st.y * H, st.s * streakLen, st.s * 0.95);
    }

    renderUniqueDimensionHorizon(W, H, horizonY, theme, now, dynamicWorldColor, cosmicHue);
    ctx.fillStyle = theme.roadDark; ctx.fillRect(0, horizonY, W, H - horizonY);

    const roadCurve = Math.sin(activeDist * 0.012) * 0.65;
    const totalSlices = globalSettings.graphics.roadSlices || (isMobileHardware ? 26 : 36);

    if (is3D) {
        // REAL 3D PRESET ROAD: Perspective-distributed slices + 3D raised curb walls
        for (let i = totalSlices; i >= 1; i--) {
            const t1 = Math.pow((i - 1) / totalSlices, 1.72), t2 = Math.pow(i / totalSlices, 1.72);
            const zN = 0.55 + t1 * 55.0, zF = 0.55 + t2 * 55.0;
            const yN = projectY(zN, 0, H), yF = i === totalSlices ? horizonY : projectY(zF, 0, H);
            const xNL = projectX(-2.6, zN, W, H, roadCurve), xNR = projectX(2.6, zN, W, H, roadCurve);
            const xFL = projectX(-2.6, zF, W, H, roadCurve), xFR = projectX(2.6, zF, W, H, roadCurve);
            const isAlt = (Math.floor((activeDist + zN) / 3.2) & 1) === 0;
            ctx.fillStyle = isAlt ? theme.roadLight : theme.roadDark;
            ctx.beginPath(); ctx.moveTo(xFL, yF); ctx.lineTo(xFR, yF); ctx.lineTo(xNR, yN); ctx.lineTo(xNL, yN); ctx.closePath(); ctx.fill();

            // 3D Raised Outer Shoulder Curbs
            const xNLOut = projectX(-2.82, zN, W, H, roadCurve), xNROut = projectX(2.82, zN, W, H, roadCurve);
            const xFLOut = projectX(-2.82, zF, W, H, roadCurve), xFROut = projectX(2.82, zF, W, H, roadCurve);
            const curbH_N = Math.max(1.2, (H * 0.018) / zN), curbH_F = Math.max(0.5, (H * 0.018) / zF);
            ctx.fillStyle = isAlt ? dynamicWorldColor : '#0f172a';
            ctx.beginPath();
            ctx.moveTo(xFLOut, yF - curbH_F); ctx.lineTo(xFL, yF - curbH_F); ctx.lineTo(xNL, yN - curbH_N); ctx.lineTo(xNLOut, yN - curbH_N);
            ctx.moveTo(xFR, yF - curbH_F); ctx.lineTo(xFROut, yF - curbH_F); ctx.lineTo(xNROut, yN - curbH_N); ctx.lineTo(xNR, yN - curbH_N);
            ctx.fill();
        }
    } else {
        // PREV.JS CLASSIC ROAD SLICES
        const sliceStep = 55.0 / totalSlices;
        for (let i = totalSlices; i >= 1; i--) {
            const zN = 0.55 + (i - 1) * sliceStep, zF = 0.55 + i * sliceStep;
            const yN = projectY(zN, 0, H), yF = i === totalSlices ? horizonY : projectY(zF, 0, H);
            const xNL = projectX(-2.6, zN, W, H, roadCurve), xNR = projectX(2.6, zN, W, H, roadCurve);
            const xFL = projectX(-2.6, zF, W, H, roadCurve), xFR = projectX(2.6, zF, W, H, roadCurve);
            const isAlt = (Math.floor((activeDist + zN) / 3.2) & 1) === 0;
            ctx.fillStyle = isAlt ? theme.roadLight : theme.roadDark;
            ctx.beginPath(); ctx.moveTo(xFL, yF); ctx.lineTo(xFR, yF); ctx.lineTo(xNR, yN); ctx.lineTo(xNL, yN); ctx.closePath(); ctx.fill();
            if (isAlt) { ctx.strokeStyle = dynamicWorldColor; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xFL, yF); ctx.lineTo(xNL, yN); ctx.moveTo(xFR, yF); ctx.lineTo(xNR, yN); ctx.stroke(); }
        }
    }

    ctx.strokeStyle = colorWithAlpha(dynamicWorldColor, 0.53); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, horizonY); ctx.lineTo(W, horizonY); ctx.stroke();
    if (globalSettings.graphics.reflections) {
        ctx.fillStyle = colorWithAlpha(dynamicWorldColor, is3D ? 0.11 : 0.07);
        ctx.beginPath(); ctx.moveTo(W * 0.46, horizonY); ctx.lineTo(W * 0.54, horizonY); ctx.lineTo(W * 0.64, H); ctx.lineTo(W * 0.36, H); ctx.closePath(); ctx.fill();
    }

    if (is3D) {
        // REAL 3D scrolling perspective lane dividers + cat's-eye reflectors
        ctx.strokeStyle = colorWithAlpha(dynamicWorldColor, 0.38); ctx.lineWidth = 1.35; ctx.beginPath();
        const divSteps = isMobileHardware ? 16 : 22;
        for (let s = 1; s <= divSteps; s++) {
            const zN = 0.60 + Math.pow((s - 1) / divSteps, 1.68) * 48.0;
            const zF = 0.60 + Math.pow(s / divSteps, 1.68) * 48.0;
            if ((Math.floor((activeDist + zN) / 2.6) & 1) !== 0) continue;
            const y1 = projectY(zN, 0, H), y2 = projectY(zF, 0, H);
            for (let l = 0; l < 4; l++) {
                const dl = -1.5 + l;
                ctx.moveTo(projectX(dl, zN, W, H, roadCurve), y1);
                ctx.lineTo(projectX(dl, zF, W, H, roadCurve), y2);
            }
        }
        ctx.stroke();
    } else {
        // PREV.JS CLASSIC LANE DIVIDERS
        ctx.strokeStyle = colorWithAlpha(dynamicWorldColor, 0.34); ctx.lineWidth = 1.2; ctx.beginPath();
        const divSteps = isMobileHardware ? 14 : 18, divStepM = 48.0 / divSteps;
        for (let l = 0; l < 4; l++) {
            const dl = -1.5 + l;
            for (let s = 0; s < divSteps; s += 2) { const z1 = 0.65 + s * divStepM, z2 = z1 + divStepM * 0.75; ctx.moveTo(projectX(dl, z1, W, H, roadCurve), projectY(z1, 0, H)); ctx.lineTo(projectX(dl, z2, W, H, roadCurve), projectY(z2, 0, H)); }
        }
        ctx.stroke();
    }

    const cSteps = isMobileHardware ? 14 : 20, cStepM = 42.0 / cSteps;
    ctx.fillStyle = chroma.railFill; ctx.beginPath();
    for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xL = projectX(gameState.egoLaneX - 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xL, y); else ctx.lineTo(xL, y); }
    for (let s = cSteps; s >= 0; s--) { const z = 0.58 + s * cStepM; ctx.lineTo(projectX(gameState.egoLaneX + 0.46, z, W, H, roadCurve), projectY(z, 0, H)); }
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = chroma.railColor; ctx.lineWidth = chroma.isAllInOne ? 2.4 : 2.1; ctx.beginPath();
    for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xL = projectX(gameState.egoLaneX - 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xL, y); else ctx.lineTo(xL, y); }
    for (let s = 0; s <= cSteps; s++) { const z = 0.58 + s * cStepM, xR = projectX(gameState.egoLaneX + 0.46, z, W, H, roadCurve), y = projectY(z, 0, H); if (s === 0) ctx.moveTo(xR, y); else ctx.lineTo(xR, y); }
    ctx.stroke();

    // Real 3D volumetric dual headlight beams illuminating the road ahead
    if (is3D) {
        const zN = 1.92, zF = gameState.boosting ? 16.5 : 12.0;
        const yN = projectY(zN, 0, H), yF = projectY(zF, 0, H);
        ctx.fillStyle = chroma.isAllInOne ? colorWithAlpha(chroma.primaryGlow, 0.085) : 'rgba(224,242,254,0.08)';
        ctx.beginPath();
        ctx.moveTo(projectX(gameState.egoLaneX - 0.30, zN, W, H, roadCurve), yN);
        ctx.lineTo(projectX(gameState.egoLaneX - 0.62, zF, W, H, roadCurve), yF);
        ctx.lineTo(projectX(gameState.egoLaneX + 0.62, zF, W, H, roadCurve), yF);
        ctx.lineTo(projectX(gameState.egoLaneX + 0.30, zN, W, H, roadCurve), yN);
        ctx.closePath(); ctx.fill();
    }

    if (gameState.running) {
        for (let i = gameState.pickups.length - 1; i >= 0; i--) renderHighTexturePickup(gameState.pickups[i], W, H, roadCurve, now);
        gameState.hazards.sort((a, b) => b.z - a.z);
        ctx.font = "bold 10px 'JetBrains Mono',monospace";
        for (let i = 0; i < gameState.hazards.length; i++) renderHighTextureDistinctHazard(gameState.hazards[i], Math.max(0.55, gameState.hazards[i].z), W, H, roadCurve, dynamicWorldColor, isCosmic250, cosmicHue, now);
    }

    for (let i = gameState.empFX.length - 1; i >= 0; i--) {
        const fx = gameState.empFX[i]; fx.life -= dtRender * 1.65;
        if (fx.life <= 0) { gameState.empFX.splice(i, 1); continue; }
        const prog = 1 - fx.life, bx = projectX(fx.lane, fx.z, W, H, roadCurve), by = projectY(fx.z, 0, H) - prog * 18;
        const s = getRigidPerspectiveScale(fx.z, W, H, fx.cls.id), dims = globalSettings.graphics.legacyModels ? { w: 25, h: 23 } : (REAL_LIFE_HAZARD_DIMS[fx.cls.id] || { w: 24, h: 21 });
        const boxW = dims.w * s * (1 + prog * 0.35), boxH = dims.h * s * (1 - prog * 0.25);

        ctx.save(); ctx.globalAlpha = Math.max(0, fx.life * 0.32); ctx.fillStyle = fx.empCol;
        const beamW = Math.max(2.5, boxW * 0.32 * fx.life); ctx.fillRect(bx - beamW * 0.5, by - boxH * 2.2, beamW, boxH * 2.2);
        ctx.globalAlpha = Math.max(0, fx.life); ctx.strokeStyle = prog < 0.35 ? '#ffffff' : fx.empCol; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(bx, by - boxH * 0.35, boxW * (0.55 + prog * 0.95), boxH * (0.32 + prog * 0.55), 0, 0, Math.PI * 2); ctx.stroke();
        const slCnt = isMobileHardware ? 4 : 6, slH = boxH / slCnt;
        for (let sl = 0; sl < slCnt; sl++) { const jit = (sl % 2 === 0 ? 1 : -1) * prog * 13 * s; ctx.fillStyle = sl % 2 === 0 ? fx.empCol : (fx.empSec || fx.mainCol || chroma.railColor); ctx.fillRect(bx - boxW * 0.46 + jit, by - boxH + sl * slH, boxW * 0.92, slH * 0.58); }
        for (let k = 0; k < fx.shards.length; k++) {
            const sh = fx.shards[k], sz = sh.sz * s * fx.life;
            const sxp = bx + sh.vx * prog * s - sz * 0.5, syp = (by - boxH * 0.5) + sh.vy * prog * s - sz * 0.5;
            ctx.fillStyle = sh.col;
            ctx.fillRect(sxp, syp, sz, sz);
            if (is3D) {
                ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(0.5, 0.4 * s);
                ctx.strokeRect(sxp, syp, sz, sz);
            }
        }
        ctx.restore();
    }

    for (let i = gameState.ringFX.length - 1; i >= 0; i--) {
        const rg = gameState.ringFX[i];
        rg.life -= dtRender * 2.3;
        if (rg.life <= 0) { gameState.ringFX.splice(i, 1); continue; }
        const prog = 1 - rg.life;
        const rxp = projectX(rg.lane, rg.z, W, H, roadCurve), ryp = projectY(rg.z, 0, H) - 10;
        const rad = 12 + prog * rg.maxRadius;
        ctx.save(); ctx.globalAlpha = Math.max(0, rg.life * 0.82);
        ctx.strokeStyle = rg.color; ctx.lineWidth = 2.4 * rg.life;
        ctx.beginPath(); ctx.ellipse(rxp, ryp, rad, rad * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
    }

    const zR = 1.34, rx = projectX(gameState.egoLaneX, zR, W, H, roadCurve);
    const halfW = Math.round(((H * 0.85) / zR) * EGO_HALF_LANE_W * LANE_WIDTH_M * 0.24 * 0.86);
    const carH = Math.round(halfW * (52 / 54));
    const u = Math.max(0.4, halfW / 54);
    const sway = Math.sin(now * 0.0024) * 7;
    const carCenterX = Math.round(rx + sway * 0.45 * u);
    const rearY = Math.round(projectY(zR, 0, H));
    const hoodLeadPx = (-sway * 0.4 - gameState.egoRoll * 18) * u;
    const rollTotal = gameState.egoRoll - sway * 0.012;
    const invulnFlicker = gameState.invulnTimer > 0 && Math.floor(now / 60) % 2 === 0;
    const isCarBoosting = Boolean(gameState.running && gameState.boosting);

    ctx.save();
    if (invulnFlicker) ctx.globalAlpha = 0.55;
    drawRoadsterVehicle(ctx, carCenterX, rearY, halfW, carH, hoodLeadPx, cust, isCarBoosting, gameState.running && gameState.braking, now, globalSettings.graphics.bloom, rollTotal);
    ctx.restore();

    for (let i = gameState.sparkFX.length - 1; i >= 0; i--) {
        const sp = gameState.sparkFX[i];
        sp.life -= dtRender * 2.2;
        if (sp.life <= 0) { gameState.sparkFX.splice(i, 1); continue; }
        sp.ox += sp.vx * dtRender; sp.oy += sp.vy * dtRender; sp.vy += 190 * dtRender;
        const bx = projectX(sp.lane, sp.z, W, H, roadCurve) + sp.ox;
        const by = projectY(sp.z, 0, H) - 18 + sp.oy;
        const sz = sp.sz * sp.life;
        // 3D Square/Cube Spark Particle
        ctx.fillStyle = sp.col;
        ctx.fillRect(bx - sz * 0.5, by - sz * 0.5, sz, sz);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx - sz * 0.25, by - sz * 0.25, sz * 0.5, sz * 0.5);
    }

    if (isCarBoosting && globalSettings.graphics.speedLines) {
        ctx.save(); ctx.strokeStyle = chroma.primaryGlow; ctx.globalAlpha = is3D ? 0.36 : 0.28; ctx.lineWidth = is3D ? 2.0 : 1.6;
        const lineCnt = isMobileHardware ? 8 : 14;
        for (let i = 0; i < lineCnt; i++) { const ang = (i / lineCnt) * Math.PI * 2 + (now * 0.0015), rIn = Math.min(W, H) * (0.34 + ((now * 0.003 + i * 0.17) % 0.14)), rOut = Math.max(W, H) * 0.72; ctx.beginPath(); ctx.moveTo(W * 0.5 + Math.cos(ang) * rIn, H * 0.45 + Math.sin(ang) * rIn); ctx.lineTo(W * 0.5 + Math.cos(ang) * rOut, H * 0.45 + Math.sin(ang) * rOut); ctx.stroke(); }
        ctx.restore();
    }

    if (gameState.empWaveRadius > 0) {
        const maxEmpR = Math.hypot(W, H) * 0.95;
        const ox = carCenterX, oy = rearY - carH * 0.45, r1 = gameState.empWaveRadius, fade = Math.max(0.12, 1 - (r1 / maxEmpR));
        const anim = globalSettings.graphics.transitions ? 1 : 0.25;
        ctx.save(); ctx.globalAlpha = fade;
        if (gameState.empFlashAlpha > 0) { ctx.fillStyle = chroma.empFlash; if (!chroma.isAllInOne) ctx.globalAlpha = gameState.empFlashAlpha * 0.22; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = fade; }
        if (is3D) {
            const empDome = ctx.createRadialGradient(ox, oy, r1 * 0.1, ox, oy, r1);
            empDome.addColorStop(0, 'transparent');
            empDome.addColorStop(0.72, colorWithAlpha(chroma.empPrimary, 0.18));
            empDome.addColorStop(1, colorWithAlpha(chroma.empSecondary, 0.35));
            ctx.fillStyle = empDome;
            ctx.beginPath(); ctx.ellipse(ox, oy, r1, r1 * 0.44, 0, 0, Math.PI * 2); ctx.fill();
        }
        if (globalSettings.graphics.bloom) { ctx.shadowBlur = 18; ctx.shadowColor = chroma.empPrimary; }
        ctx.strokeStyle = chroma.empPrimary; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(ox, oy, r1, r1 * 0.44, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.ellipse(ox, oy, r1 * 0.72, r1 * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = chroma.empSecondary; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(ox, oy, r1 * 0.85, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
        const arcCount = isMobileHardware ? 6 : 10; ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.8; ctx.beginPath();
        for (let a = 0; a < arcCount; a++) { const ba = (a / arcCount) * Math.PI * 2 + now * 0.008 * anim, j1 = Math.sin(now * 0.03 * anim + a * 4.1) * 0.14, j2 = Math.cos(now * 0.04 * anim + a * 2.7) * 0.14; ctx.moveTo(ox + Math.cos(ba) * r1 * 0.25, oy + Math.sin(ba) * r1 * 0.25 * 0.48); ctx.lineTo(ox + Math.cos(ba + j1) * r1 * 0.62, oy + Math.sin(ba + j1) * r1 * 0.62 * 0.48); ctx.lineTo(ox + Math.cos(ba + j2) * r1 * 0.96, oy + Math.sin(ba + j2) * r1 * 0.96 * 0.48); }
        ctx.stroke(); ctx.restore();
    }

    if (theme.weather !== 'none' && globalSettings.graphics.particles > 0.05) {
        if (theme.weather === 'cosmic') {
            const pScale = globalSettings.graphics.particles;
            const bhX = W * 0.5, bhY = horizonY - 22, uMin = Math.min(W, H);
            const bhR = uMin * 0.115, eventR = bhR * 0.92;
            const maxR = Math.hypot(W * 0.56, horizonY * 1.12);
            const flowSpd = globalSettings.graphics.transitions ? 0.00014 : 0.000038;
            const tilt = -0.14 + Math.sin(now * 0.0008) * 0.04;
            const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
            const nebHues = [272, 318, 192, 236, 294, 336];
            const hash = n => { const v = Math.sin(n) * 43758.5453; return v - Math.floor(v); };

            ctx.save();
            ctx.beginPath(); ctx.rect(0, 0, W, horizonY); ctx.clip();
            ctx.lineCap = 'round';
            if (globalSettings.graphics.bloom) ctx.globalCompositeOperation = 'lighter';

            const cloudCnt = Math.max(4, Math.round((isMobileHardware ? 6 : 12) * Math.min(1.25, pScale)));
            for (let c = 0; c < cloudCnt; c++) {
                const u1 = hash(c * 127.1 + 19.3), u2 = hash(c * 269.5 + 73.7), u3 = hash(c * 419.2 + 41.1);
                const prog = (now * flowSpd * (0.55 + u3 * 0.45) + (c / cloudCnt) + u1 * 0.18) % 1;
                const rad = eventR * 1.15 + Math.pow(1 - prog, 1.45) * (maxR * 0.92 - eventR * 1.15);
                const ang = (c / cloudCnt) * Math.PI * 2 + u2 * 0.95 + Math.pow(prog, 1.55) * 1.55 + now * flowSpd * 0.25;
                const flatY = 0.58 + u3 * 0.28;
                const lx = Math.cos(ang) * rad, ly = Math.sin(ang) * rad * flatY;
                const nx = bhX + (lx * cosT - ly * sinT), ny = bhY + (lx * sinT + ly * cosT);

                const nebA = Math.sin(prog * Math.PI) * (globalSettings.graphics.bloom ? 0.22 : 0.15);
                if (nebA <= 0.008) continue;

                const hue = (nebHues[c % nebHues.length] + cosmicHue * 0.20) % 360;
                const cr = Math.max(24, uMin * (0.14 + u3 * 0.14) * (1 - prog * 0.42));

                ctx.save();
                ctx.translate(nx, ny);
                ctx.rotate(Math.atan2(bhY - ny, bhX - nx));
                ctx.scale(1.65 + prog * 1.05, 0.46 - prog * 0.10);
                const ng = ctx.createRadialGradient(0, 0, 0, 0, 0, cr);
                ng.addColorStop(0, `hsla(${hue},92%,62%,${nebA})`);
                ng.addColorStop(0.45, `hsla(${(hue + 28) % 360},86%,44%,${nebA * 0.48})`);
                ng.addColorStop(1, 'transparent');
                ctx.fillStyle = ng;
                ctx.beginPath(); ctx.arc(0, 0, cr, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }

            const wispCnt = Math.max(4, Math.round((isMobileHardware ? 8 : 16) * pScale));
            const lenMul = globalSettings.graphics.speedLines ? 1.42 : 1.0;
            for (let w = 0; w < wispCnt; w++) {
                const u1 = hash(w * 151.7 + 91.3), u2 = hash(w * 311.3 + 27.9), u3 = hash(w * 523.1 + 61.7);
                const prog = (now * flowSpd * (0.85 + u3 * 0.65) + u1) % 1;
                const baseAng = u2 * Math.PI * 2, swirl = 1.85 + u3 * 1.25, flatY = 0.46 + u3 * 0.34;
                const span = (0.11 + u3 * 0.07) * lenMul;

                const pM = Math.max(0, prog - span * 0.5), p0 = Math.max(0, prog - span);
                const evalPt = p => {
                    const rr = eventR + Math.pow(1 - p, 1.7) * (maxR - eventR);
                    const aa = baseAng + Math.pow(p, 1.85) * swirl + now * flowSpd * 0.35;
                    const lx = Math.cos(aa) * rr, ly = Math.sin(aa) * rr * flatY;
                    return [bhX + (lx * cosT - ly * sinT), bhY + (lx * sinT + ly * cosT)];
                };
                const [x1, y1] = evalPt(prog), [xm, ym] = evalPt(pM), [x0, y0] = evalPt(p0);
                const wA = Math.sin(prog * Math.PI) * (globalSettings.graphics.bloom ? 0.38 : 0.28);
                if (wA <= 0.01 || Math.hypot(x1 - x0, y1 - y0) < 2) continue;

                const hue = (nebHues[w % nebHues.length] + cosmicHue * 0.22 + prog * 30) % 360;
                const wg = ctx.createLinearGradient(x0, y0, x1, y1);
                wg.addColorStop(0, 'transparent');
                wg.addColorStop(0.50, `hsla(${hue},92%,62%,${wA})`);
                wg.addColorStop(0.88, `hsla(${(hue + 34) % 360},100%,78%,${wA * 1.15})`);
                wg.addColorStop(1, 'transparent');

                const cx = 2 * xm - 0.5 * (x0 + x1), cy = 2 * ym - 0.5 * (y0 + y1);
                const lw = (1.5 + u3 * 2.0) * (1 - prog * 0.3);
                if (globalSettings.graphics.bloom && !isMobileHardware) {
                    ctx.globalAlpha = 0.28; ctx.strokeStyle = wg; ctx.lineWidth = lw * 2.8;
                    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
                }
                ctx.globalAlpha = 1; ctx.strokeStyle = wg; ctx.lineWidth = lw;
                ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
            }

            const dustCnt = Math.max(12, Math.round((isMobileHardware ? 32 : 72) * pScale));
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
                    const lag = (0.012 + Math.pow(prog, 1.7) * 0.036) * lenMul;
                    const p0 = Math.max(0, prog - lag);
                    const rad0 = eventR + Math.pow(1 - p0, 1.85) * (maxR * 1.06 - eventR);
                    const ang0 = baseAng + Math.pow(p0, 1.9) * swirl + now * flowSpd * 0.35;
                    const lx0 = Math.cos(ang0) * rad0, ly0 = Math.sin(ang0) * rad0 * flatY;
                    const x0 = bhX + (lx0 * cosT - ly0 * sinT), y0 = bhY + (lx0 * sinT + ly0 * cosT);
                    ctx.globalAlpha = dA * 0.48;
                    ctx.strokeStyle = dCol; ctx.lineWidth = Math.max(0.7, dSz * 0.85);
                    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
                }

                ctx.globalAlpha = dA;
                ctx.fillStyle = dCol;
                ctx.beginPath(); ctx.arc(x1, y1, dSz, 0, Math.PI * 2); ctx.fill();
            }

            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#010006';
            ctx.beginPath(); ctx.arc(bhX, bhY, bhR * 0.88, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = dynamicWorldColor; ctx.lineWidth = 2.8;
            ctx.beginPath(); ctx.arc(bhX, bhY, bhR * 0.90, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        } else {
            const pCnt = Math.floor((isMobileHardware ? 18 : 32) * globalSettings.graphics.particles);
            for (let r = 0; r < pCnt; r++) {
                const depthLayer = is3D ? (0.65 + (r % 3) * 0.35) : 1.0;
                const rxp = (r * 97 + now * (theme.weather === 'matrix' ? 0.06 : 0.42) * depthLayer) % W;
                const ryp = (r * 61 + now * (theme.weather === 'snow' || theme.weather === 'petals' ? 0.58 : 1.05) * depthLayer) % H;
                if (theme.weather === 'rain') {
                    ctx.strokeStyle = is3D ? `rgba(125,211,252,${0.25 + depthLayer * 0.22})` : 'rgba(125,211,252,0.36)';
                    ctx.lineWidth = 1.2 * depthLayer;
                    ctx.beginPath(); ctx.moveTo(rxp, ryp); ctx.lineTo(rxp - 6 * depthLayer, ryp + 16 * depthLayer); ctx.stroke();
                    if (is3D && ryp > horizonY && (r & 1) === 0) {
                        ctx.strokeStyle = 'rgba(125,211,252,0.24)'; ctx.lineWidth = 0.8;
                        ctx.beginPath(); ctx.ellipse(rxp - 6 * depthLayer, ryp + 16 * depthLayer, 3.5 * depthLayer, 1.1 * depthLayer, 0, 0, Math.PI * 2); ctx.stroke();
                    }
                } else if (theme.weather === 'matrix') {
                    ctx.fillStyle = 'rgba(34,197,94,0.42)'; ctx.fillRect(rxp, ryp, 2.2 * depthLayer, 10 * depthLayer);
                    ctx.fillStyle = '#bbf7d0'; ctx.fillRect(rxp, ryp + 9 * depthLayer, 2.2 * depthLayer, 2.4 * depthLayer);
                } else if (theme.weather === 'petals') {
                    const swayX = rxp + Math.sin(now * 0.004 + r) * 14;
                    ctx.fillStyle = r % 2 === 0 ? 'rgba(244,114,182,0.82)' : 'rgba(251,207,232,0.82)';
                    ctx.beginPath(); ctx.ellipse(swayX, ryp, 3.6 * depthLayer, 1.8 * depthLayer, (now * 0.003 + r) % Math.PI, 0, Math.PI * 2); ctx.fill();
                } else {
                    const sz = 2.8 * depthLayer;
                    const py = theme.weather === 'embers' ? H - ryp : ryp;
                    ctx.fillStyle = theme.weather === 'snow' ? 'rgba(241,245,249,0.82)' : (theme.weather === 'embers' ? 'rgba(251,146,60,0.85)' : dynamicWorldColor);
                    ctx.fillRect(rxp, py, sz, sz);
                    if (is3D) {
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(rxp + sz * 0.2, py + sz * 0.2, sz * 0.45, sz * 0.45);
                    }
                }
            }
        }
    }

    if (gameState.FloatingTexts.length) {
        if (is3D) {
            ctx.font = "800 12.5px 'JetBrains Mono',monospace";
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (let i = 0; i < gameState.FloatingTexts.length; i++) {
                const ft = gameState.FloatingTexts[i];
                const pw = ft.pillW || 140, ph = 22;
                ctx.save();
                ctx.globalAlpha = Math.max(0, Math.min(1, ft.life * 1.15));
                ctx.fillStyle = 'rgba(7,10,18,0.82)';
                ctx.strokeStyle = ft.color;
                ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.roundRect(ft.x - pw * 0.5, ft.y - ph * 0.5, pw, ph, 7); ctx.fill(); ctx.stroke();
                ctx.fillStyle = ft.color;
                ctx.fillText(ft.text, ft.x, ft.y + 0.5);
                ctx.restore();
            }
        } else {
            for (let i = 0; i < gameState.FloatingTexts.length; i++) {
                const ft = gameState.FloatingTexts[i]; ctx.save(); ctx.globalAlpha = Math.max(0, ft.life);
                ctx.font = "800 13px 'JetBrains Mono',monospace"; ctx.textAlign = 'center'; ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y); ctx.restore();
            }
        }
    }
    ctx.restore();

    if (gCtx && document.getElementById('pauseSettingsModal').style.display === 'flex' && currentSettingsTab === 'garage') renderGaragePreview(now, dtRender, cust);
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
    const W = garageCanvas._cssW || 560, H = garageCanvas._cssH || 168;
    gCtx.fillStyle = '#050810'; gCtx.fillRect(0, 0, W, H);
    const chroma = getSkinChromaPalette(cust.nitroSkin, cust, now), scrollOff = (now * 0.08) % 20;
    gCtx.strokeStyle = chroma.isAllInOne ? chroma.railFill : colorWithAlpha(chroma.railColor, 0.20); gCtx.lineWidth = 1;
    for (let x = 20; x < W; x += 28) { gCtx.beginPath(); gCtx.moveTo(W * 0.5 + (x - W * 0.5) * 0.30, 22); gCtx.lineTo(x, H); gCtx.stroke(); }
    for (let y = 28 + scrollOff; y < H; y += 20) { gCtx.beginPath(); gCtx.moveTo(0, y); gCtx.lineTo(W, y); gCtx.stroke(); }

    gCtx.fillStyle = chroma.railFill; gCtx.beginPath(); gCtx.moveTo(W * 0.5 - 38, 22); gCtx.lineTo(W * 0.5 + 38, 22); gCtx.lineTo(W * 0.5 + 112, H); gCtx.lineTo(W * 0.5 - 112, H); gCtx.closePath(); gCtx.fill();
    gCtx.strokeStyle = chroma.railColor; gCtx.lineWidth = 2; gCtx.beginPath(); gCtx.moveTo(W * 0.5 - 38, 22); gCtx.lineTo(W * 0.5 - 112, H); gCtx.moveTo(W * 0.5 + 38, 22); gCtx.lineTo(W * 0.5 + 112, H); gCtx.stroke();

    const sway = Math.sin(now * 0.0024) * 7, carScale = Math.min(1, H / 160);
    drawRoadsterVehicle(gCtx, W * 0.5 + sway, H * 0.68, Math.round(54 * carScale), Math.round(52 * carScale), -sway * 0.4 * carScale, cust, garageNitroPreviewOn, false, now, true, -sway * 0.012);

    if (garageEmpPreviewRadius > 0) {
        garageEmpPreviewRadius += dtRender * 420; const fade = Math.max(0, 1 - garageEmpPreviewRadius / 280);
        if (fade <= 0) garageEmpPreviewRadius = 0;
        else {
            gCtx.save(); gCtx.globalAlpha = fade;
            gCtx.strokeStyle = chroma.empPrimary; gCtx.lineWidth = 4; gCtx.beginPath(); gCtx.ellipse(W * 0.5, H * 0.58, garageEmpPreviewRadius, garageEmpPreviewRadius * 0.44, 0, 0, Math.PI * 2); gCtx.stroke();
            gCtx.strokeStyle = '#ffffff'; gCtx.lineWidth = 2; gCtx.beginPath(); gCtx.ellipse(W * 0.5, H * 0.58, garageEmpPreviewRadius * 0.72, garageEmpPreviewRadius * 0.32, 0, 0, Math.PI * 2); gCtx.stroke();
            gCtx.strokeStyle = chroma.empSecondary; gCtx.lineWidth = 2.2; gCtx.beginPath(); gCtx.arc(W * 0.5, H * 0.58, garageEmpPreviewRadius * 0.85, 0, Math.PI * 2); gCtx.stroke();
            gCtx.restore();
        }
    }
}

function updateHudDOM(force = false) {
    if (isHudHidden && !force) return;
    setTextCached('hudScore', String(gameState.score).padStart(6, '0'));
    setTextCached('hudEpoch', `EP ${gameState.epoch}`);
    setWidthCached('hudEpochProgFill', `${Math.round(getEpochProgressRatio(gameState.distanceM) * 100)}%`);
    if (gameState.epoch === 250) {
        const remM = Math.max(0, Math.ceil((249 * 70 + EPOCH_250_LENGTH_M) - gameState.distanceM));
        setTextCached('singularityDistText', `🌌 EPOCH 250 SINGULARITY — ${remM}M REMAINING`);
    }
    setTextCached('hudCombo', `${gameState.combo.toFixed(1)}x`);
    setTextCached('hudSpeedKmh', `${Math.round(gameState.speedMps * 3.6)} km/h`);
    setWidthCached('hudArmorBar', `${gameState.armor}%`);
    setTextCached('hudArmorPct', `${gameState.armor}%`);

    const armCol = gameState.armor <= 25 ? '#ef4444' : (gameState.armor <= 55 ? '#f59e0b' : '#34d399');
    if (domCache.armCol !== armCol) {
        domCache.armCol = armCol;
        const armBar = getElCached('hudArmorBar');
        if (armBar) armBar.style.background = armCol;
    }
    toggleClassCached('hudHullChip', 'hull-low-alert', gameState.armor <= 25);

    const nP = Math.max(0, Math.min(100, Math.floor(gameState.nitroFuel))), eP = Math.max(0, Math.min(100, Math.floor(gameState.empCharge)));
    setTextCached('hudNitroPct', `${nP}%`); setWidthCached('hudNitroBar', `${nP}%`);
    setTextCached('hudEmpPct', eP >= 100 ? 'READY!' : `${eP}%`); setWidthCached('hudEmpBar', `${eP}%`);
    toggleClassCached('hudEmpMeterBox', 'emp-ready-pulse', eP >= 100);
    toggleClassCached('mobileEmpPaddle', 'emp-ready-pulse', eP >= 100);

    let lead = null, maxRisk = 0;
    for (let i = 0; i < gameState.hazards.length; i++) {
        const h = gameState.hazards[i];
        const dR = Math.max(0, Math.min(1, 1 - (h.z - 2) / 50)), ov = Math.max(0, 1 - Math.abs(h.lane - gameState.egoLaneX) / 1.2);
        const ttc = h.z / Math.max(1, gameState.speedMps - h.speedMps), tR = ttc <= 1.8 ? 1.0 : Math.max(0, (6.0 - ttc) / 4.2);
        h.rFinal = Math.min(1, 0.35 * dR + 0.35 * tR + 0.30 * ov); h.ttc = ttc;
        if (h.rFinal > maxRisk) { maxRisk = h.rFinal; lead = h; }
    }
    const rP = Math.round(maxRisk * 100), tier = rP >= 85 ? 'CRITICAL' : (rP >= 65 ? 'WARNING' : (rP >= 35 ? 'CAUTION' : 'CLEAR'));
    if (domCache.warnTier !== tier) {
        domCache.warnTier = tier;
        const wb = getElCached('hudWarningBadge');
        if (wb) { wb.innerText = tier; wb.className = tier === 'CRITICAL' ? 'badge badge-red' : (tier === 'WARNING' || tier === 'CAUTION' ? 'badge badge-amber' : 'badge badge-emerald'); }
    }
    if (lead) { setTextCached('hudLeadName', `${lead.cls.name.toUpperCase()} (${lead.z.toFixed(1)}m)`); setTextCached('hudLeadTtc', `${lead.ttc.toFixed(1)}s`); setTextCached('hudLeadDgi', String(lead.dgi)); }
    else { setTextCached('hudLeadName', 'CLEAR'); setTextCached('hudLeadTtc', 'STABLE'); setTextCached('hudLeadDgi', '0.00'); }
}

function renderMiniRadar(now = performance.now()) {
    const w = radarCanvas.width, h = radarCanvas.height, cx = w * 0.5, cy = h - 7;
    rCtx.clearRect(0, 0, w, h); rCtx.strokeStyle = '#1e2638'; rCtx.lineWidth = 1;
    rCtx.beginPath(); rCtx.arc(cx, cy, 20, Math.PI, 0, false); rCtx.arc(cx, cy, 40, Math.PI, 0, false); rCtx.arc(cx, cy, 60, Math.PI, 0, false); rCtx.stroke();
    const cust = activeAccount ? activeAccount.custom : DEFAULT_VEHICLE_CUST, chroma = getSkinChromaPalette(cust.nitroSkin, cust, now);
    rCtx.fillStyle = chroma.radarDot; rCtx.fillRect(cx - 3, cy - 5, 6, 5);
    radarAngle += 0.25; if (radarAngle > Math.PI * 2) radarAngle = Math.PI;
    rCtx.beginPath(); rCtx.moveTo(cx, cy); rCtx.lineTo(cx + Math.cos(radarAngle) * 65, cy + Math.sin(radarAngle) * 65); rCtx.strokeStyle = 'rgba(56,189,248,0.35)'; rCtx.stroke();
    for (let i = 0; i < gameState.hazards.length; i++) {
        const hz = gameState.hazards[i]; if (hz.z > 55) continue;
        const bx = cx + (hz.lane - gameState.egoLaneX) * 9, by = cy - hz.z * 1.18;
        if (by > 2 && by < h) { rCtx.fillStyle = hz.rFinal >= 0.85 ? '#ef4444' : (hz.rFinal >= 0.65 ? '#f97316' : (hz.rFinal >= 0.35 ? '#f59e0b' : '#38bdf8')); rCtx.fillRect(bx - 2, by - 2, 4, 4); }
    }
}

// =========================================================================
// 12. ZERO-TRUST AUTH, SIGN-IN & BULLETPROOF OWNER ACCOUNT DELETION
// =========================================================================
function resetAllRevealStates() { Object.keys(revealState).forEach(k => { revealState[k] = false; }); }
function toggleRevealField(key) { if (!(key in revealState)) return; revealState[key] = !revealState[key]; refreshMenuAccountUI(); playSfx('uiClick'); }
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

let isAuthBusy = false;

async function createNewPilotAccount() {
    if (isAuthBusy) return;
    const nameEl = document.getElementById('regNameInput'), tagEl = document.getElementById('regTagInput');
    const name = (nameEl.value || '').trim(), tag = (tagEl.value || '').trim();
    if (!name || name.length < 2) { showAuthFeedback('Enter a name (min 2 chars).', false); playSfx('hit'); return; }
    if (!tag) { showAuthFeedback('Enter an ID / Tag.', false); playSfx('hit'); return; }

    isAuthBusy = true;
    showAuthFeedback('Creating pilot...', true);
    try {
        await pullPublicState(false);
        seasonStatusCache = computeSeasonStatus();

        let uid = generateUnique17DigitUid();
        const chk = await fbRequest(`/accounts/${uid}`, 'GET', null, 3500);
        if (chk.ok && chk.data) uid = generateUnique17DigitUid();

        const pubId = generateUniquePubId();
        const acc = makeFreshAccount({
            uid, pubId, name, tag, isDev: false,
            joinedSeason: seasonStatusCache.seasonNum,
            joinedPhase: seasonStatusCache.phase
        });
        const rosterEntry = buildRosterEntry(acc, seasonStatusCache.seasonNum);
        const pulseObj = makePulsePayload('acc', pubId, seasonStatusCache.seasonNum);

        const res = await fbRootPatch({
            [`accounts/${uid}`]: packAccount(acc),
            [`po/${pubId}`]: uid,
            [`public/roster/${pubId}`]: rosterEntry,
            'public/pulse': pulseObj
        });

        if (!res.ok) { showAuthFeedback('Could not create pilot. Check connection or DB rules.', false); playSfx('hit'); return; }
        rosterCache[pubId] = rosterEntry;
        nameEl.value = ''; tagEl.value = '';
        showNewUidBanner = true;
        activateAccountSession(acc);
        showToast(`Pilot created: ${acc.name}`, 'ok');
        playSfx('pickup');
    } finally { isAuthBusy = false; }
}

async function signInWithUid() {
    if (isAuthBusy) return;
    const inp = document.getElementById('loginUidInput'), uid = (inp.value || '').replace(/\D+/g, '');
    if (!/^\d{17}$/.test(uid)) { showAuthFeedback('Enter a valid 17-digit UID.', false); playSfx('hit'); return; }

    isAuthBusy = true;
    showAuthFeedback('Signing in...', true);
    try {
        const reqs = [
            fbRequest('/public', 'GET', null, 5500),
            fbRequest(`/accounts/${uid}`, 'GET', null, 4500)
        ];
        if (uid === CANONICAL_DEV_UID) reqs.push(fbRequest(`/da/${CANONICAL_DEV_UID}/n`, 'GET', null, 4500));

        const [pubRes, accRes, daRes] = await Promise.all(reqs);
        if (!pubRes.ok || !accRes.ok) { showAuthFeedback('Firebase unreachable.', false); playSfx('hit'); return; }
        hydratePublicSnapshot(pubRes.data || {});
        if (daRes && daRes.ok && typeof daRes.data === 'number') devNonce = Math.max(devNonce, daRes.data);

        const norm = accRes.data ? normalizeAccount(accRes.data, uid) : null;
        if (!norm) { showAuthFeedback('UID not found.', false); playSfx('hit'); return; }
        if (!norm.isDev && revokedCache[norm.pubId]) {
            fbRootPatch({ [`accounts/${norm.uid}`]: null, [`po/${norm.pubId}`]: null });
            if (lastLoggedOutUid === norm.uid) { lastLoggedOutUid = ''; lastLoggedOutPreview = null; lsRemove(LS_LAST_OUT_UID); }
            showAuthFeedback('This account was deleted.', false); playSfx('hit'); return;
        }

        if (!rosterCache[norm.pubId]) {
            const rEntry = buildRosterEntry(norm, seasonStatusCache.seasonNum);
            rosterCache[norm.pubId] = rEntry;
            fbPlayerAtomicPatch(norm, a => ({ [`accounts/${a.uid}`]: packAccount(a), [`public/roster/${a.pubId}`]: rEntry }));
        }

        inp.value = ''; showNewUidBanner = false;
        activateAccountSession(norm);
        showToast(`Signed in: ${activeAccount.name}`, 'ok');
        playSfx('pickup');
    } finally { isAuthBusy = false; }
}

function activateAccountSession(acc) {
    if (!acc) return;
    activeAccount = acc; lsSet(LS_ACTIVE_UID, acc.uid); resetAllRevealStates();
    knownNotifiedUnreadSigs.clear(); hasInitializedInboxAlerts = false;
    if (!acc.isDev) { devGodModeActive = false; lbDevManageMode = false; }
    reconcileActiveAccountWithPublicState();
    if (!isBiomeUnlockedForAccount(biomeIdx)) { biomeIdx = 0; cachedGradients.key = ''; }
    if (globalSettings.audio.ostMode === 'mitadru' && !acc.isDev) selectOstMode('synth');
    document.getElementById('authFeedback').style.display = 'none';
    refreshAllLiveViews(false);
    loadCustomSongForActiveAccount();
    syncOstButtonsUI();
    syncDevUiVisibility();
}

function logoutActiveAccount() {
    if (!activeAccount) return;
    lastLoggedOutUid = activeAccount.uid;
    lastLoggedOutPreview = { uid: activeAccount.uid, pubId: activeAccount.pubId, name: activeAccount.name, tag: activeAccount.tag, accent: activeAccount.custom.bodySecondary };
    lsSet(LS_LAST_OUT_UID, lastLoggedOutUid);
    activeAccount = null; devGodModeActive = false; lbDevManageMode = false; showNewUidBanner = false;
    lsRemove(LS_ACTIVE_UID); resetAllRevealStates();
    if (globalSettings.audio.ostMode === 'mitadru') selectOstMode('synth');
    loadCustomSongForActiveAccount(); syncDevUiVisibility(); switchAuthSubTab('login');
    refreshMenuAccountUI(); refreshInboxBadgeUI(false);
    showToast('Logged out.'); playSfx('uiClick');
}
function logoutFromProfile() { document.getElementById('pauseSettingsModal').style.display = 'none'; returnToMainMenu(); logoutActiveAccount(); }

async function loadLastLoggedOutPreview() {
    if (!lastLoggedOutUid || !/^\d{17}$/.test(lastLoggedOutUid)) { lastLoggedOutPreview = null; return; }
    const res = await fbRequest(`/accounts/${lastLoggedOutUid}`, 'GET', null, 3500);
    if (res.ok && res.data) {
        const norm = normalizeAccount(res.data, lastLoggedOutUid);
        if (norm && (norm.isDev || !revokedCache[norm.pubId])) {
            lastLoggedOutPreview = { uid: norm.uid, pubId: norm.pubId, name: norm.name, tag: norm.tag, accent: norm.custom.bodySecondary };
            return;
        }
    }
    lastLoggedOutPreview = null; lastLoggedOutUid = ''; lsRemove(LS_LAST_OUT_UID);
}

function syncMenuButtonsLockState(isLoggedIn) {
    ['engageLaunchBtn', 'menuMailBtn', 'menuRanksBtn', 'menuGarageBtn', 'menuSettingsBtn', 'menuExitBtn'].forEach(id => {
        const b = document.getElementById(id);
        if (!b) return;
        b.disabled = !isLoggedIn;
    });
    const hint = document.getElementById('menuLockedHint');
    if (hint) hint.classList.toggle('hidden', isLoggedIn);
}

function refreshQuickLoadoutStrip() {
    const diffObj = DIFFICULTY_PRESETS[globalSettings.difficulty] || DIFFICULTY_PRESETS.easy;
    setTextCached('menuQuickDiff', diffObj.label);
    const bObj = BIOME_THEMES[biomeIdx] || BIOME_THEMES[0];
    setTextCached('menuQuickBiome', bObj.label.replace(/^[^\w]+/, '').trim());
    const skinId = (activeAccount && activeAccount.custom && activeAccount.custom.nitroSkin) || 'standard';
    const skObj = SEASON_FX_SKINS.find(s => s.id === skinId) || SEASON_FX_SKINS[0];
    setTextCached('menuQuickSkin', skObj.name);
}

function refreshMenuAccountUI() {
    const acc = activeAccount, launchBtn = document.getElementById('engageLaunchBtn'), st = seasonStatusCache;
    const activeCard = document.getElementById('menuAccountActiveCard'), prevCard = document.getElementById('menuPrevAccountCard'), authCard = document.getElementById('menuAuthCard');

    syncMenuButtonsLockState(Boolean(acc));
    refreshQuickLoadoutStrip();

    if (!acc) {
        activeCard.classList.add('hidden'); authCard.classList.remove('hidden');
        const prevAcc = lastLoggedOutPreview && !revokedCache[lastLoggedOutPreview.pubId] ? lastLoggedOutPreview : null;
        if (prevAcc) {
            prevCard.classList.remove('hidden');
            document.getElementById('prevPilotColorDot').style.background = prevAcc.accent || '#38bdf8';
            document.getElementById('prevPilotName').innerText = prevAcc.name;
            renderRevealButton('prevPilotTagRevealBtn', revealState.prevTag, '#••••', `#${prevAcc.tag}`);
            renderRevealButton('prevPilotUidRevealBtn', revealState.prevUid, 'UID: •••• •••• •••• •••••', `UID: ${formatUidSpaced(prevAcc.uid)}`);
            document.getElementById('prevCopyUidBtn').classList.toggle('hidden', !revealState.prevUid);
        } else prevCard.classList.add('hidden');

        if (launchBtn) launchBtn.innerText = '🔒 SIGN IN TO PLAY';
        setTextCached('menuStatSeasonBest', '0'); setTextCached('menuStatAllBest', '0'); setTextCached('menuStatBestEpoch', 'Ep 1'); setTextCached('menuStatFlashes', '0');
        return;
    }

    activeCard.classList.remove('hidden'); prevCard.classList.add('hidden'); authCard.classList.add('hidden');
    const uidBan = document.getElementById('menuNewUidBanner');
    if (uidBan) uidBan.classList.toggle('hidden', !showNewUidBanner);

    if (launchBtn) launchBtn.innerText = '▶ PLAY';
    document.getElementById('menuPilotName').innerText = acc.name;
    document.getElementById('menuPilotColorDot').style.background = acc.custom.bodySecondary;
    renderRevealButton('menuPilotTagRevealBtn', revealState.menuTag, '#••••', `#${acc.tag}`);
    renderRevealButton('menuPilotUidRevealBtn', revealState.menuUid, 'UID: •••• •••• •••• •••••', `UID: ${formatUidSpaced(acc.uid)}`);
    document.getElementById('menuCopyUidBtn').classList.toggle('hidden', !revealState.menuUid);

    const rBadge = document.getElementById('menuPilotRoleBadge');
    rBadge.className = acc.isDev ? 'badge badge-cyan mono' : 'badge hidden';
    rBadge.innerText = acc.isDev ? 'DEV' : '';

    const sBest = (acc.stats.seasonScores && acc.stats.seasonScores[st.seasonNum]) || 0;
    setTextCached('menuStatSeasonBest', sBest.toLocaleString());
    setTextCached('menuStatAllBest', (acc.stats.allTimeBest || 0).toLocaleString());
    setTextCached('menuStatBestEpoch', `Ep ${acc.stats.bestEpoch || 1}`);
    setTextCached('menuStatFlashes', (acc.stats.totalFlashes || 0).toLocaleString());

    setTextCached('hudPilotCallsign', acc.name.toUpperCase());
    document.getElementById('hudPilotDot').style.background = acc.custom.bodySecondary;

    const profDot = document.getElementById('profColorDot');
    if (profDot) profDot.style.background = acc.custom.bodySecondary;
    setTextCached('profNameDisplay', acc.name);
    renderRevealButton('profTagRevealBtn', revealState.profTag, 'ID: #••••', `ID: #${acc.tag}`);
    renderRevealButton('profUidRevealBtn', revealState.profUid, '•••• •••• •••• •••••', formatUidSpaced(acc.uid));
    document.getElementById('copyUidBtn').classList.toggle('hidden', !revealState.profUid);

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
    if (!activeAccount || activeAccount.isDev) return;
    const acc = activeAccount;
    if (colorSyncDebounceTimer) { clearTimeout(colorSyncDebounceTimer); colorSyncDebounceTimer = null; }
    const ok = await askConfirm({
        title: 'Delete Account?',
        body: `Permanently delete "${acc.name}" and all scores?`,
        okLabel: 'Delete'
    });
    if (!ok) return;

    const curS = Math.max(1, Number(seasonStatusCache.seasonNum) || 1);

    await fbPlayerAtomicPatch(acc, a => ({
        [`accounts/${a.uid}`]: packAccount(a),
        'public/pulse': makePulsePayload('del_acc', a.pubId, curS)
    }));

    const delPatch = {
        [`accounts/${acc.uid}`]: null,
        [`po/${acc.pubId}`]: null,
        [`public/roster/${acc.pubId}`]: null,
        [`public/leaderboards/alltime/${acc.pubId}`]: null
    };
    const seasonKeys = new Set([curS, Math.max(1, curS - 1), ...Object.keys(lbSeasonCache).map(Number)]);
    seasonKeys.forEach(sKey => {
        if (sKey > 0) delPatch[`public/leaderboards/season/${sKey}/${acc.pubId}`] = null;
    });

    let res = await fbRootPatch(delPatch);
    if (!res.ok) {
        const r1 = await fbRequest(`/accounts/${acc.uid}`, 'DELETE');
        const subPatch = { ...delPatch };
        delete subPatch[`accounts/${acc.uid}`];
        await fbRootPatch(subPatch);
        res = r1;
    }

    if (!res.ok) { showToast('Delete failed — check connection.', 'err'); playSfx('hit'); return; }

    delete rosterCache[acc.pubId];
    lbAllCache = lbAllCache.filter(e => e.pubId !== acc.pubId);
    Object.keys(lbSeasonCache).forEach(k => { lbSeasonCache[k] = (lbSeasonCache[k] || []).filter(e => e.pubId !== acc.pubId); });
    deleteCustomSongByUid(acc.uid);

    if (lastLoggedOutUid === acc.uid) { lastLoggedOutUid = ''; lastLoggedOutPreview = null; lsRemove(LS_LAST_OUT_UID); }
    activeAccount = null; showNewUidBanner = false; lsRemove(LS_ACTIVE_UID); resetAllRevealStates();
    document.getElementById('pauseSettingsModal').style.display = 'none';
    returnToMainMenu();
    showToast(`Deleted "${acc.name}".`, 'ok'); playSfx('pickup');
}

function refreshSeasonUI() {
    seasonStatusCache = computeSeasonStatus();
    const st = seasonStatusCache, cd = formatCountdown(st.remainingMs);
    const pill = document.getElementById('menuSeasonPill'), stTxt = document.getElementById('menuSeasonStatusText'), lbSub = document.getElementById('lbSeasonHeaderSub'), devSsn = document.getElementById('devSeasonStateLabel');
    if (st.phase === 'ACTIVE') {
        if (pill) { pill.className = 'badge badge-amber mono'; pill.innerText = `🏆 S${st.seasonNum} • ${cd}`; }
        if (stTxt) stTxt.innerText = `🏆 SEASON ${st.seasonNum} • ${cd} LEFT`;
        if (lbSub) lbSub.innerText = currentLbTab === 'season' ? `Season ${st.seasonNum} • ${cd} left` : 'All-Time Hall of Fame';
        if (devSsn) { devSsn.className = 'badge badge-amber mono'; devSsn.innerText = `S${st.seasonNum} • ACTIVE (${cd})`; }
    } else {
        if (pill) { pill.className = 'badge badge-sky mono'; pill.innerText = `⏳ GAP • S${st.nextSeasonNum} in ${cd}`; }
        if (stTxt) stTxt.innerText = `⏳ OFF-SEASON (S${st.nextSeasonNum} in ${cd})`;
        if (lbSub) lbSub.innerText = currentLbTab === 'season' ? `Off-Season • S${st.nextSeasonNum} in ${cd}` : 'All-Time Hall of Fame';
        if (devSsn) { devSsn.className = 'badge badge-sky mono'; devSsn.innerText = `S${st.seasonNum} • GAP (${cd})`; }
    }
    updateTopLeaderBanner();
}

function updateTopLeaderBanner() {
    const top = getAllTimeTop1Entry() || getSeasonLbFor(seasonStatusCache.seasonNum)[0] || null;
    if (top && top.score > 0) {
        setTextCached('menuTopLeaderName', top.name); setTextCached('menuTopLeaderScore', `(${Number(top.score).toLocaleString()})`);
        setTextCached('hudLeaderMini', `${top.name.split(' ')[0]} (${Number(top.score).toLocaleString()})`);
    } else { setTextCached('menuTopLeaderName', 'Unclaimed'); setTextCached('menuTopLeaderScore', ''); setTextCached('hudLeaderMini', 'Unclaimed'); }
}

// =========================================================================
// 13. LEADERBOARD, SETTINGS HUB & ZERO-TRUST DEV CONSOLE
// =========================================================================
function openLeaderboardModal() {
    if (!activeAccount) { showToast('Sign in or create an account first.', 'err'); return; }
    refreshSeasonUI();
    document.getElementById('lbDevManageBtn').classList.toggle('hidden', !(activeAccount && activeAccount.isDev));
    renderLeaderboardList();
    document.getElementById('leaderboardModal').style.display = 'flex'; syncCursorVisibility();
}
function closeLeaderboardModal() { document.getElementById('leaderboardModal').style.display = 'none'; syncCursorVisibility(); }
function switchLeaderboardTab(tab) {
    currentLbTab = tab;
    document.getElementById('lbTabSeason').classList.toggle('active', tab === 'season');
    document.getElementById('lbTabAllTime').classList.toggle('active', tab === 'alltime');
    refreshSeasonUI(); renderLeaderboardList();
}
function toggleLbDevManage() {
    if (!activeAccount || !activeAccount.isDev) return;
    lbDevManageMode = !lbDevManageMode;
    document.getElementById('lbDevManageBtn').innerText = lbDevManageMode ? '✓ Done' : '🛠️ Manage';
    renderLeaderboardList();
}
function renderLeaderboardList() {
    const el = document.getElementById('leaderboardListContainer'); if (!el) return;
    const list = currentLbTab === 'season' ? getSeasonLbFor(seasonStatusCache.seasonNum) : lbAllCache.filter(e => e && rosterCache[e.pubId] && !revokedCache[e.pubId]);
    if (!list.length) { el.innerHTML = '<div class="recessed-well" style="padding:24px;text-align:center;color:var(--text-muted);">🏁 No runs recorded yet.</div>'; return; }
    const medals = ['🥇 #1', '🥈 #2', '🥉 #3'];
    el.innerHTML = list.map((e, i) => {
        const isSelf = activeAccount && activeAccount.pubId === e.pubId, isTop = i === 0;
        const cls = ['lb-card', e.isPrism ? 'lb-card-prism' : (isTop ? 'lb-card-top5' : ''), isSelf ? 'lb-card-self' : ''].join(' ');
        const devActions = (activeAccount && activeAccount.isDev && lbDevManageMode)
            ? `<div class="row-wrap" style="gap:4px;"><button type="button" class="btn btn-xs btn-amber" onclick="devResetSpecificScore('${escapeHtml(e.pubId)}')">Reset</button>${e.pubId === CANONICAL_DEV_PUB_ID ? '' : `<button type="button" class="btn btn-xs btn-danger" onclick="deleteAccountByPubId('${escapeHtml(e.pubId)}')">Del</button>`}</div>` : '';
        const pubSub = (activeAccount && activeAccount.isDev && lbDevManageMode) ? ` &bull; ${escapeHtml(e.pubId)}` : '';
        return `<div class="${cls}"><div class="row" style="min-width:0;flex:1 1 180px;"><span class="badge mono" style="color:#fff;min-width:44px;justify-content:center;">${medals[i] || '#' + (i + 1)}</span><div style="min-width:0;flex:1;"><div class="row-wrap" style="gap:5px;"><span style="width:8px;height:8px;border-radius:50%;background:${escapeHtml(e.accent || '#38bdf8')};"></span><strong class="truncate" style="font-size:12px;color:#fff;">${escapeHtml(e.name)}</strong>${e.isDev ? '<span class="badge badge-cyan mono">DEV</span>' : ''}${isSelf ? '<span class="badge badge-emerald mono">YOU</span>' : ''}</div><div class="mono truncate" style="font-size:9px;color:var(--text-dim);">Ep ${e.epoch || 1}${pubSub}</div></div></div><div class="row-wrap" style="flex-shrink:0;"><span class="mono" style="font-size:14px;font-weight:800;color:#34d399;">${Number(e.score).toLocaleString()}</span>${devActions}</div></div>`;
    }).join('');
}

function openSettingsModal(tab = 'game') {
    if (!activeAccount) { showToast('Sign in or create an account first.', 'err'); return; }
    ensureAudioEngine();
    if (gameState.running && !gameState.paused) { gameState.paused = true; gameState.boosting = false; gameState.braking = false; nextGameNoteT = 0; nextMenuNoteT = 0; syncExternalTracks(); updateEnginePitch(); updateEqVisuals(false); }
    setTextCached('settingsModalTitle', gameState.running ? '⏸ PAUSED' : '⚙️ SETTINGS');
    document.getElementById('resumeOrCloseSettingsBtn').innerText = gameState.running ? '▶ Resume' : '← Back';
    document.getElementById('inGameRestartBtn').classList.toggle('hidden', !gameState.running);
    document.getElementById('inGameMenuBtn').classList.toggle('hidden', !gameState.running);
    syncDevUiVisibility(); switchSettingsTab(tab);
    buildBiomeSelectorGrid(); buildGarageUI(); buildGraphicsUI(); syncOstButtonsUI(); syncMobileControlTogglesUI(); refreshKeybindLabels(); refreshMenuAccountUI(); refreshSeasonUI(); renderDevAccountsList(); renderDevCustomSongsList();
    document.getElementById('pauseSettingsModal').style.display = 'flex';
    if (tab === 'garage') setTimeout(syncGarageCanvasResolution, 30);
    syncCursorVisibility();
}
function resumeFromSettings() {
    ensureAudioEngine();
    if (awaitingRebindAction) { awaitingRebindAction = null; refreshKeybindLabels(); }
    if (colorSyncDebounceTimer) commitActiveColorChange(true);
    document.getElementById('pauseSettingsModal').style.display = 'none';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (gameState.running) {
        if (isMobileHardware) requestMobileFullscreenSafe();
        if (globalSettings.controls.mobileMode === 'tilt') calibrateTiltSensor(true);
        gameState.paused = false; nextGameNoteT = 0; nextMenuNoteT = 0;
        syncExternalTracks(); updateEnginePitch(); updateEqVisuals(true);
    }
    syncCursorVisibility();
}
function switchSettingsTab(tab) {
    if (tab === 'dev' && !(activeAccount && activeAccount.isDev)) tab = 'game';
    if (awaitingRebindAction) { awaitingRebindAction = null; refreshKeybindLabels(); }
    currentSettingsTab = tab;
    if (tab !== 'profile') { revealState.profTag = false; revealState.profUid = false; }
    ['game', 'garage', 'profile', 'sounds', 'controls', 'graphics', 'dev'].forEach(t => {
        const p = document.getElementById(`setTab_${t}`), b = document.getElementById(`setTabBtn_${t}`);
        if (p) p.classList.toggle('hidden', t !== tab);
        if (b) b.classList.toggle('active', t === tab);
    });
    if (tab === 'garage') setTimeout(() => { syncGarageCanvasResolution(); buildGarageUI(); }, 20);
    if (tab === 'profile') refreshMenuAccountUI();
    if (tab === 'controls') { syncMobileControlTogglesUI(); refreshKeybindLabels(); }
    if (tab === 'dev') { refreshSeasonUI(); renderDevAccountsList(); renderDevCustomSongsList(); }
}
function syncDevUiVisibility() {
    const isDev = Boolean(activeAccount && activeAccount.isDev);
    document.getElementById('setTabBtn_dev').classList.toggle('hidden', !isDev);
    document.getElementById('hudDevRefillBtn').classList.toggle('hidden', !isDev);
    const gm = document.getElementById('devGodModeBtn');
    if (gm) { gm.innerText = (devGodModeActive && isDev) ? '⚡ God: ON' : '🛡️ God: OFF'; gm.className = (devGodModeActive && isDev) ? 'btn btn-xs btn-god-active' : 'btn btn-xs btn-sky'; }
}

function setDifficulty(key) {
    globalSettings.difficulty = DIFFICULTY_PRESETS[key] ? key : 'easy';
    setTextCached('diffCurrentLabel', DIFFICULTY_PRESETS[globalSettings.difficulty].label);
    ['easy', 'normal', 'hard', 'void'].forEach(k => { const b = document.getElementById(`diffBtn_${k}`); if (b) b.className = k === globalSettings.difficulty ? 'btn btn-sm btn-emerald active' : 'btn btn-sm'; });
    refreshQuickLoadoutStrip(); saveGlobalSettings();
}
function buildBiomeSelectorGrid() {
    const el = document.getElementById('biomeGridSelector'), ab = document.getElementById('autoBiomeToggleBtn');
    if (ab) { ab.innerText = globalSettings.autoCycleBiomes ? '🔄 Auto-Cycle: ON' : '🔄 Auto-Cycle: OFF'; ab.className = globalSettings.autoCycleBiomes ? 'btn btn-xs btn-emerald' : 'btn btn-xs'; }
    if (!el) return;
    el.innerHTML = BIOME_THEMES.map((b, i) => {
        const unl = isBiomeUnlockedForAccount(i);
        if (!unl) return `<button type="button" disabled class="btn btn-xs" style="justify-content:flex-start;opacity:0.45;">🔒 ${b.isEpoch250Special ? 'Ep 250' : 'Ep ' + b.unlockEpoch} • ${b.label}</button>`;
        return `<button type="button" class="btn btn-xs ${i === biomeIdx ? 'btn-sky active' : ''}" style="justify-content:flex-start;" onclick="selectManualBiome(${i})">${b.label}</button>`;
    }).join('');
}
function selectManualBiome(i) { if (!isBiomeUnlockedForAccount(i)) return; biomeIdx = i; globalSettings.selectedBiomeIdx = i; globalSettings.autoCycleBiomes = false; cachedGradients.key = ''; setTextCached('hudBiomeName', BIOME_THEMES[biomeIdx].label); buildBiomeSelectorGrid(); refreshQuickLoadoutStrip(); saveGlobalSettings(); }
function toggleAutoBiomeCycle() { globalSettings.autoCycleBiomes = !globalSettings.autoCycleBiomes; buildBiomeSelectorGrid(); saveGlobalSettings(); }
function resetGameSettingsOnly() { setDifficulty('easy'); globalSettings.autoCycleBiomes = true; globalSettings.selectedBiomeIdx = 0; biomeIdx = 0; cachedGradients.key = ''; setTextCached('hudBiomeName', BIOME_THEMES[0].label); buildBiomeSelectorGrid(); refreshQuickLoadoutStrip(); saveGlobalSettings(); }

function buildVolumeSlidersUI() {
    const sl = [{ k: 'master', l: '🔊 Master' }, { k: 'music', l: '🎵 Game OST' }, { k: 'menuMusic', l: '🎹 Menu Music' }, { k: 'engine', l: '🏎️ Engine' }, { k: 'sfx', l: '⚡ SFX & EMP' }, { k: 'uiClick', l: '🖱️ UI Clicks' }];
    document.getElementById('volumeSlidersGrid').innerHTML = sl.map(s => { const p = Math.round((globalSettings.audio[s.k] || 0) * 100); domCache[`volLbl_${s.k}`] = `${p}%`; return `<div><div class="row-between" style="font-size:10px;"><span style="color:var(--text-muted);">${s.l}</span><span id="volLbl_${s.k}" style="color:#7dd3fc;">${p}%</span></div><input type="range" id="volSld_${s.k}" min="0" max="100" value="${p}" oninput="updateVolumeSetting('${s.k}',this.value)"></div>`; }).join('');
}
function updateVolumeSetting(ch, val) {
    const n = Math.max(0, Math.min(100, parseInt(val, 10) || 0)) / 100;
    globalSettings.audio[ch] = n; setTextCached(`volLbl_${ch}`, `${Math.round(n * 100)}%`);
    const s = document.getElementById(`volSld_${ch}`); if (s && String(s.value) !== String(Math.round(n * 100))) s.value = Math.round(n * 100);
    if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(Math.max(0.0001, globalSettings.audio.master), audioCtx.currentTime, 0.03);
    syncExternalTracks(); updateEnginePitch(); saveGlobalSettings();
}
function syncOstButtonsUI() {
    const canMix = Boolean(activeAccount && activeAccount.isDev);
    document.getElementById('ostBtn_mitadru').classList.toggle('hidden', !canMix);
    document.getElementById('ostButtonsGrid').className = canMix ? 'grid-3' : 'grid-2';
    const cur = globalSettings.audio.ostMode;
    ['synth', 'mitadru', 'custom'].forEach(m => { const b = document.getElementById(`ostBtn_${m}`); if (!b) return; b.style.borderColor = m === cur ? '#38bdf8' : '#1b202b'; b.style.background = m === cur ? 'rgba(56,189,248,0.16)' : '#0b0d13'; });
    setTextCached('hudOstShortLabel', cur === 'mitadru' ? 'MIXTAPE' : (cur === 'custom' ? 'CUSTOM' : 'SYNTH'));
    setTextCached('ostLockStatus', cur === 'mitadru' ? 'Mixtape' : (cur === 'custom' ? 'Custom' : 'Cyber-Synth'));
}
function selectOstMode(mode) { if (mode === 'mitadru' && !(activeAccount && activeAccount.isDev)) mode = 'synth'; if (mode === 'custom' && !customSongObjUrl) { setTextCached('customSongStatusText', 'Upload a song first.'); return; } globalSettings.audio.ostMode = mode; syncOstButtonsUI(); syncExternalTracks(); saveGlobalSettings(); }
function resetSoundSettingsOnly() { const def = getDefaultGlobalSettings().audio; Object.keys(def).forEach(k => { if (k !== 'ostMode') updateVolumeSetting(k, Math.round(def[k] * 100)); }); selectOstMode('synth'); }

function buildGraphicsUI() {
    document.getElementById('gfxPresetButtonsGrid').innerHTML = ['low', 'medium', 'high', 'ultra', 'real3d'].map(k => `<button type="button" class="btn btn-sm ${globalSettings.graphics.preset === k ? 'btn-sky active' : ''}" onclick="applyGraphicsPreset('${k}')">${GRAPHICS_PRESETS[k].title}</button>`).join('');
    document.getElementById('gfxTogglesGrid').innerHTML = GFX_TOGGLE_META.map(t => `<button type="button" class="btn btn-xs ${globalSettings.graphics[t.k] ? 'btn-emerald' : ''}" onclick="toggleGfxOption('${t.k}')">${t.lbl}: ${globalSettings.graphics[t.k] ? 'ON' : 'OFF'}</button>`).join('');
    document.getElementById('gfxFilterButtonsGrid').innerHTML = OPTIC_FILTER_META.map(f => `<button type="button" id="fltBtn_${f.k}" class="btn btn-xs ${globalSettings.graphics.filter === f.k ? 'btn-sky active' : ''}" onclick="setVisualFilter('${f.k}')">${f.lbl}</button>`).join('');
    syncGfxSlidersDOM(); setVisualFilter(globalSettings.graphics.filter, false);
}
function syncGfxSlidersDOM() {
    const g = globalSettings.graphics;
    const pMeta = GRAPHICS_PRESETS[g.preset] || GRAPHICS_PRESETS.medium;
    setTextCached('gfxPresetActiveLabel', (pMeta.title || 'MEDIUM').toUpperCase());
    setTextCached('gfxResLabel', `${g.resScale.toFixed(2)}x`); setTextCached('gfxSlicesLabel', `${g.roadSlices} Seg`); setTextCached('gfxParticleLabel', `${Math.round(g.particles * 100)}%`);
    document.getElementById('gfxResSlider').value = Math.round(g.resScale * 100);
    document.getElementById('gfxSlicesSlider').value = g.roadSlices;
    document.getElementById('gfxParticleSlider').value = Math.round(g.particles * 100);
}
function applyGraphicsPreset(k) {
    Object.assign(globalSettings.graphics, { preset: k, ...(GRAPHICS_PRESETS[k] || GRAPHICS_PRESETS.medium) });
    cachedGradients.key = '';
    document.getElementById('atmosphereOverlay').classList.toggle('scanlines-active', globalSettings.graphics.scanlines);
    buildGraphicsUI(); resizeGameCanvas(); saveGlobalSettings();
}
function updateGfxResolution(v) { globalSettings.graphics.resScale = Math.max(60, Math.min(150, parseInt(v, 10) || 100)) / 100; syncGfxSlidersDOM(); resizeGameCanvas(); saveGlobalSettings(); }
function updateGfxDrawSlices(v) { globalSettings.graphics.roadSlices = Math.max(16, Math.min(48, parseInt(v, 10) || 26)); syncGfxSlidersDOM(); saveGlobalSettings(); }
function updateGfxParticles(v) { const p = parseInt(v, 10); globalSettings.graphics.particles = Math.max(0, Math.min(150, Number.isNaN(p) ? 65 : p)) / 100; syncGfxSlidersDOM(); saveGlobalSettings(); }
function toggleGfxOption(opt) {
    globalSettings.graphics[opt] = !globalSettings.graphics[opt];
    if (opt === 'real3d') cachedGradients.key = '';
    if (opt === 'scanlines') document.getElementById('atmosphereOverlay').classList.toggle('scanlines-active', globalSettings.graphics.scanlines);
    buildGraphicsUI(); saveGlobalSettings();
}
function setVisualFilter(fc, save = true) {
    const safe = VALID_FILTERS.has(fc) ? fc : 'filter-standard';
    globalSettings.graphics.filter = safe; canvas.className = safe;
    const ov = document.getElementById('atmosphereOverlay');
    OPTIC_FILTER_META.forEach(f => { if (f.atmo) ov.classList.remove(f.atmo); });
    const meta = OPTIC_FILTER_META.find(f => f.k === safe);
    if (meta && meta.atmo) ov.classList.add(meta.atmo);
    OPTIC_FILTER_META.forEach(f => { const b = document.getElementById(`fltBtn_${f.k}`); if (b) b.className = f.k === safe ? 'btn btn-xs btn-sky active' : 'btn btn-xs'; });
    document.getElementById('deactivateOpticFilterBtn').classList.toggle('hidden', safe === 'filter-standard');
    if (save) saveGlobalSettings();
}
function resetGraphicsSettingsOnly() { globalSettings.graphics = getDefaultGlobalSettings().graphics; applyGraphicsPreset('medium'); setVisualFilter('filter-standard'); }

async function clearLocalDeviceCache() {
    const ok = await askConfirm({
        title: 'Clear Local Cache?',
        body: 'Resets local settings and clears local custom tracks.\nCloud account & scores are not affected.',
        okLabel: 'Clear Cache'
    });
    if (!ok) return;
    lsRemove(LS_DEVICE_CFG); lsRemove(LS_LAST_OUT_UID);
    lastLoggedOutUid = ''; lastLoggedOutPreview = null;
    await clearAllLocalSongsStore();
    awaitingRebindAction = null;
    globalSettings = getDefaultGlobalSettings();
    biomeIdx = 0; cachedGradients.key = '';
    setTextCached('hudBiomeName', BIOME_THEMES[0].label);
    setDifficulty(globalSettings.difficulty);
    buildBiomeSelectorGrid();
    buildVolumeSlidersUI();
    buildKeybindGridUI();
    setMobileControlMode(globalSettings.controls.mobileMode);
    updateGyroSpeedSetting(Math.round(globalSettings.controls.gyroSensitivity * 100));
    syncMobileControlTogglesUI();
    buildGraphicsUI(); applyGraphicsPreset('medium'); setVisualFilter('filter-standard');
    refreshQuickLoadoutStrip();
    saveGlobalSettings();
    showToast('Local cache cleared.', 'ok'); playSfx('pickup');
}

function buildKeybindGridUI() {
    const it = [{ k: 'left', l: '◀ LEFT' }, { k: 'right', l: '▶ RIGHT' }, { k: 'nitro', l: '🔥 NITRO' }, { k: 'brake', l: '🛑 BRAKE' }, { k: 'emp', l: '⚡ EMP' }, { k: 'hideui', l: '👁️ HUD' }];
    it.forEach(x => { delete domCache[`bindVal_${x.k}`]; });
    document.getElementById('pcKeybindGrid').innerHTML = it.map(x => `<button type="button" class="recessed-well" style="padding:7px 9px;text-align:left;cursor:pointer;" onclick="startKeyRebind('${x.k}')"><div style="font-size:8.5px;color:var(--text-dim);">${x.l}</div><div id="bindVal_${x.k}" style="font-size:11px;font-weight:700;color:#7dd3fc;margin-top:2px;"></div></button>`).join('');
    refreshKeybindLabels();
}
function startKeyRebind(act) { awaitingRebindAction = act; setTextCached(`bindVal_${act}`, 'PRESS KEY...'); }
function refreshKeybindLabels() {
    Object.entries(globalSettings.controls.binds).forEach(([a, ks]) => {
        const txt = ks.map(k => k === ' ' ? 'SPACE' : k.toUpperCase()).join(' / ');
        domCache[`bindVal_${a}`] = txt;
        const el = document.getElementById(`bindVal_${a}`);
        if (el) el.innerText = txt;
    });
    const k0 = (globalSettings.controls.binds.hideui && globalSettings.controls.binds.hideui[0]) || 'h';
    setTextCached('pcHideUiHintBadge', `[${k0 === ' ' ? 'SPACE' : k0.toUpperCase()}] UI • [ESC] Pause`);
}

let tiltCenterOffset = 0, lastRawTilt = 0, smoothedGyro = 0, needsGyroZero = true, hasGyroVal = false, lastTapTs = 0, dtBoostTimer = null;

function syncMobileControlTogglesUI() {
    const invBtn = document.getElementById('invertGyroBtn');
    if (invBtn) invBtn.innerText = `⇄ Flip: ${globalSettings.controls.invertGyro ? 'ON' : 'OFF'}`;
    const dtBtn = document.getElementById('doubleTapNitroBtn');
    if (dtBtn) {
        dtBtn.innerText = globalSettings.controls.doubleTapNitro ? 'ON' : 'OFF';
        dtBtn.className = globalSettings.controls.doubleTapNitro ? 'btn btn-xs btn-emerald' : 'btn btn-xs';
    }
}

function setMobileControlMode(mode) {
    globalSettings.controls.mobileMode = mode;
    ['buttons', 'drag', 'tilt'].forEach(m => { const b = document.getElementById(`mobCtrl_${m}`); if (b) b.className = m === mode ? 'btn btn-sm btn-sky active' : 'btn btn-sm'; });
    const leftGrp = document.getElementById('mobileLeftTouchGroup');
    if (leftGrp) leftGrp.style.display = mode === 'buttons' ? 'flex' : 'none';
    const gb = document.getElementById('gyroCalibrationBox');
    gb.style.opacity = mode === 'tilt' ? '1' : '0.4'; gb.style.pointerEvents = mode === 'tilt' ? 'auto' : 'none';
    if (mode === 'tilt') { calibrateTiltSensor(true); if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') DeviceOrientationEvent.requestPermission().catch(() => {}); }
    saveGlobalSettings();
}
function toggleInvertGyro() { globalSettings.controls.invertGyro = !globalSettings.controls.invertGyro; needsGyroZero = true; syncMobileControlTogglesUI(); saveGlobalSettings(); }
function calibrateTiltSensor(silent = true) { if (hasGyroVal) { tiltCenterOffset = lastRawTilt; smoothedGyro = 0; needsGyroZero = false; } else needsGyroZero = true; setTextCached('gyroLiveAngleLabel', '0.0°'); if (!silent) playSfx('pickup'); }
function updateGyroSpeedSetting(val) { const p = Math.max(20, Math.min(100, parseInt(val, 10) || 65)); globalSettings.controls.gyroSensitivity = p / 100; setTextCached('gyroSpeedLabel', `${p}%`); document.getElementById('gyroSpeedSlider').value = p; saveGlobalSettings(); }
function toggleDoubleTapNitro() { globalSettings.controls.doubleTapNitro = !globalSettings.controls.doubleTapNitro; syncMobileControlTogglesUI(); saveGlobalSettings(); }
function resetControlSettingsOnly() {
    awaitingRebindAction = null;
    globalSettings.controls = getDefaultGlobalSettings().controls;
    needsGyroZero = true;
    setMobileControlMode('buttons');
    updateGyroSpeedSetting(65);
    syncMobileControlTogglesUI();
    refreshKeybindLabels();
    saveGlobalSettings();
}

// =========================================================================
// DEV CONSOLE (ZERO-TRUST ATOMIC ADMIN + OFFLINE-SAFE STAGING + PURGE DB)
// =========================================================================
function showDevFeedback(msg) { const el = document.getElementById('devConsoleFeedback'); if (el) { el.innerText = msg; el.classList.remove('hidden'); } }
function toggleDevGodMode() { if (!activeAccount || !activeAccount.isDev) return; devGodModeActive = !devGodModeActive; if (devGodModeActive) { gameState.armor = 100; gameState.nitroFuel = 100; gameState.empCharge = 100; updateHudDOM(true); } syncDevUiVisibility(); playSfx('pickup'); showDevFeedback(devGodModeActive ? '⚡ God Mode ON' : 'God Mode OFF'); }
function devRefillAllSystems() { if (!activeAccount || !activeAccount.isDev) return; gameState.armor = 100; gameState.nitroFuel = 100; gameState.empCharge = 100; updateHudDOM(true); spawnFloat('⚡ MAX ALL SYSTEMS', '#00f5d4', -45); playSfx('pickup'); }
function devStartAtCustomEpoch() { if (!activeAccount || !activeAccount.isDev) return; startGameSession(Math.max(1, Math.min(99999, parseInt(document.getElementById('devEpochInput').value, 10) || 250))); }

function computeRebuiltHofFromCache(bumpResetVer = false, excludePubIds = null) {
    const ex = excludePubIds instanceof Set ? excludePubIds : null;
    const candidates = lbAllCache.filter(e => e && e.pubId && Number(e.score) > 0 && rosterCache[e.pubId] && !revokedCache[e.pubId] && (!ex || !ex.has(e.pubId))).sort((a, b) => b.score - a.score);
    const top = candidates[0] || null;
    const nextResetVer = Math.max(1, Number(hofMeta.resetVer) || 1) + (bumpResetVer ? 1 : 0);
    if (!top) return { champPubId: '', champName: '', champScore: 0, champEpoch: 1, prevChampPubId: '', crownedAt: 0, resetVer: nextResetVer };
    const oldChampStillValid = Boolean(hofMeta.champPubId && hofMeta.champPubId !== top.pubId && rosterCache[hofMeta.champPubId] && !revokedCache[hofMeta.champPubId] && (!ex || !ex.has(hofMeta.champPubId)));
    return {
        champPubId: top.pubId, champName: top.name, champScore: top.score, champEpoch: top.epoch || 1,
        prevChampPubId: oldChampStillValid ? hofMeta.champPubId : '',
        crownedAt: (hofMeta.champPubId === top.pubId && hofMeta.crownedAt) ? hofMeta.crownedAt : (top.ts || Date.now()),
        resetVer: nextResetVer
    };
}

function buildShiftedSeasonState(targetSeasonNum, targetPhase) {
    const sNum = Math.max(1, Math.floor(targetSeasonNum));
    const phase = targetPhase === 'GAP' ? 'GAP' : 'ACTIVE';
    const now = Date.now();
    const targetElapsed = (sNum - 1) * SEASON_CYCLE_MS + (phase === 'GAP' ? SEASON_ACTIVE_MS : 0) + 1500;
    const origin = Number(seasonStateCache.originTs) || CANONICAL_SEASON_ORIGIN;
    return {
        ...seasonStateCache,
        devOffsetMs: (origin + targetElapsed) - now,
        anchorSeason: sNum,
        anchorPhase: phase,
        phaseChangedAt: now,
        seasonVer: Math.max(1, Number(seasonStateCache.seasonVer) || 1) + 1
    };
}

async function devCommitSeasonClockChange(targetSeasonNum, targetPhase, labelMsg) {
    const stagedSeasonState = buildShiftedSeasonState(targetSeasonNum, targetPhase);
    const minKeep = Math.max(1, targetSeasonNum - 1);
    const oldSeasonKeys = Object.keys(lbSeasonCache).map(Number).filter(s => s > 0 && s < minKeep);
    const nextSeaLb = getSeasonLbFor(targetSeasonNum);

    const res = await fbDevAtomicPatch(() => {
        const patch = {
            'public/meta/seasonState': { ...stagedSeasonState },
            'public/pulse': makePulsePayload('season', activeAccount.pubId, targetSeasonNum)
        };
        oldSeasonKeys.forEach(sk => { patch[`public/leaderboards/season/${sk}`] = null; });
        Object.values(rosterCache).forEach(r => {
            if (!r || !r.pubId || revokedCache[r.pubId]) return;
            const sEntry = nextSeaLb.find(e => e.pubId === r.pubId);
            patch[`public/roster/${r.pubId}`] = { ...r, seasonNum: targetSeasonNum, seasonBest: sEntry ? sEntry.score : 0 };
        });
        return patch;
    });

    if (!res.ok) { showToast('Season update failed.', 'err'); playSfx('hit'); return; }
    seasonStateCache = stagedSeasonState;
    oldSeasonKeys.forEach(sk => delete lbSeasonCache[sk]);
    Object.values(rosterCache).forEach(r => {
        if (!r || !r.pubId) return;
        const sEntry = nextSeaLb.find(e => e.pubId === r.pubId);
        r.seasonNum = targetSeasonNum; r.seasonBest = sEntry ? sEntry.score : 0;
    });
    reconcileActiveAccountWithPublicState();
    refreshAllLiveViews(false);
    showDevFeedback(labelMsg);
    showToast(`🏆 Season ${seasonStatusCache.seasonNum} (${seasonStatusCache.phase})`, 'ok'); playSfx('pickup');
}

async function devStepSeasonPhase(dir) {
    if (!activeAccount || !activeAccount.isDev) return;
    await pullPublicState(true);
    seasonStatusCache = computeSeasonStatus();
    const curS = seasonStatusCache.seasonNum, curP = seasonStatusCache.phase;
    let nextS = curS, nextP = curP;
    if (dir >= 0) { if (curP === 'ACTIVE') { nextS = curS; nextP = 'GAP'; } else { nextS = curS + 1; nextP = 'ACTIVE'; } }
    else {
        if (curS <= 1 && curP === 'ACTIVE') { showToast('Already at Season 1.', 'info'); return; }
        if (curP === 'GAP') { nextS = curS; nextP = 'ACTIVE'; } else { nextS = Math.max(1, curS - 1); nextP = 'GAP'; }
    }
    await devCommitSeasonClockChange(nextS, nextP, `${dir >= 0 ? '⏩' : '⏪'} Season ${nextS} (${nextP}) live.`);
}

async function devShiftSeason(delta) {
    if (!activeAccount || !activeAccount.isDev) return;
    await pullPublicState(true);
    seasonStatusCache = computeSeasonStatus();
    const curS = seasonStatusCache.seasonNum, curP = seasonStatusCache.phase, targetS = Math.max(1, curS + delta);
    if (delta < 0 && curS <= 1 && curP === 'ACTIVE') { showToast('Already at Season 1.', 'info'); return; }
    await devCommitSeasonClockChange(targetS, 'ACTIVE', `⏪ Season ${targetS} (ACTIVE) live.`);
}

async function devSyncNaturalSeasonRollover() {
    if (!activeAccount || !activeAccount.isDev) return;
    const st = computeSeasonStatus();
    if (st.seasonNum === Number(seasonStateCache.anchorSeason) && st.phase === seasonStateCache.anchorPhase) return;
    const stagedState = {
        ...seasonStateCache,
        anchorSeason: st.seasonNum,
        anchorPhase: st.phase,
        phaseChangedAt: st.phaseStartTs
    };
    const minKeep = Math.max(1, st.seasonNum - 1);
    const oldKeys = Object.keys(lbSeasonCache).map(Number).filter(s => s > 0 && s < minKeep);
    const curSeaLb = getSeasonLbFor(st.seasonNum);
    const res = await fbDevAtomicPatch(() => {
        const patch = { 'public/meta/seasonState': { ...stagedState } };
        oldKeys.forEach(sk => { patch[`public/leaderboards/season/${sk}`] = null; });
        Object.values(rosterCache).forEach(r => {
            if (!r || !r.pubId || revokedCache[r.pubId]) return;
            const sEntry = curSeaLb.find(e => e.pubId === r.pubId);
            patch[`public/roster/${r.pubId}`] = { ...r, seasonNum: st.seasonNum, seasonBest: sEntry ? sEntry.score : 0 };
        });
        return patch;
    });
    if (res.ok) {
        seasonStateCache = stagedState;
        oldKeys.forEach(sk => delete lbSeasonCache[sk]);
    }
}

async function devResetSeasons() {
    if (!activeAccount || !activeAccount.isDev) return;
    const ok = await askConfirm({
        title: 'Reset Seasons to S1?',
        body: 'Resets season timer to Season 1 (Active) & clears seasonal leaderboards.\nAll-Time scores are preserved.',
        okLabel: 'Reset S1'
    });
    if (!ok) return;

    const now = Date.now();
    const nextSeasonState = {
        originTs: now, devOffsetMs: 0, anchorSeason: 1, anchorPhase: 'ACTIVE', phaseChangedAt: now,
        seasonVer: Math.max(1, Number(seasonStateCache.seasonVer) || 1) + 1,
        seasonResetVer: Math.max(1, Number(seasonStateCache.seasonResetVer) || 1) + 1
    };

    let stagedDev = null;
    const res = await fbDevAtomicPatch(() => {
        stagedDev = {
            ...activeAccount,
            opNonce: Math.max(1, (Number(activeAccount.opNonce) || 1) + 1),
            joinedSeason: 1,
            joinedPhase: 'ACTIVE',
            seasonResetAckVer: nextSeasonState.seasonResetVer,
            stats: { ...activeAccount.stats, seasonScores: {} },
            seasonalSkins: [],
            seen: { ...(activeAccount.seen || {}), live: '', res: '', gap: '', exp: '' }
        };

        const patch = {
            'public/leaderboards/season': null,
            'public/meta/seasonState': nextSeasonState,
            [`accounts/${activeAccount.uid}`]: packAccount(stagedDev),
            'public/pulse': makePulsePayload('season_reset', activeAccount.pubId, 1)
        };
        Object.values(rosterCache).forEach(r => {
            if (!r || !r.pubId || revokedCache[r.pubId]) return;
            patch[`public/roster/${r.pubId}`] = { ...r, seasonNum: 1, seasonBest: 0 };
        });
        return patch;
    });

    if (!res.ok) { showToast('Season reset failed.', 'err'); playSfx('hit'); return; }
    if (stagedDev) activeAccount = stagedDev;
    seasonStateCache = nextSeasonState; lbSeasonCache = {};
    Object.values(rosterCache).forEach(r => { if (r) { r.seasonNum = 1; r.seasonBest = 0; } });
    refreshAllLiveViews(false);
    showDevFeedback('↺ Seasons reset to S1 (Active).'); showToast('Seasons reset to S1.', 'ok'); playSfx('pickup');
}

async function devResetAllCustomSongs() {
    if (!activeAccount || !activeAccount.isDev) return;
    const ok = await askConfirm({ title: 'Clear Local Tracks?', body: 'Delete all custom songs stored on this device?', okLabel: 'Clear' });
    if (!ok) return;
    await clearAllLocalSongsStore(); renderDevCustomSongsList();
    showDevFeedback('✓ Local tracks cleared.'); showToast('Local tracks cleared.', 'ok'); playSfx('pickup');
}

async function devResetSpecificScore(pubId) {
    if (!activeAccount || !activeAccount.isDev || !pubId) return;
    const target = rosterCache[pubId];
    const ok = await askConfirm({ title: 'Reset Score?', body: `Reset Season & All-Time scores for "${target ? target.name : pubId}"?`, okLabel: 'Reset' });
    if (!ok) return;

    const now = Date.now(), prevVer = (resetsCache[pubId] && Number(resetsCache[pubId].ver)) || 0;
    const nextResetObj = { ver: prevVer + 1, ts: now };
    const nextHof = computeRebuiltHofFromCache(false, new Set([pubId]));

    let stagedDev = null;
    const res = await fbDevAtomicPatch(() => {
        const patch = {
            [`public/resets/${pubId}`]: nextResetObj,
            [`public/leaderboards/alltime/${pubId}`]: null,
            'public/meta/hof': nextHof,
            'public/pulse': makePulsePayload('reset_score', pubId, seasonStatusCache.seasonNum)
        };
        Object.keys(lbSeasonCache).forEach(sKey => { patch[`public/leaderboards/season/${sKey}/${pubId}`] = null; });
        if (target) patch[`public/roster/${pubId}`] = { ...target, allTimeBest: 0, bestEpoch: 1, seasonBest: 0 };
        if (pubId === activeAccount.pubId) {
            stagedDev = {
                ...activeAccount,
                opNonce: Math.max(1, (Number(activeAccount.opNonce) || 1) + 1),
                resetAckVer: nextResetObj.ver,
                stats: { ...activeAccount.stats, allTimeBest: 0, bestEpoch: 1, totalFlashes: 0, seasonScores: {} },
                seen: { ...(activeAccount.seen || {}), hof: '' }
            };
            patch[`accounts/${activeAccount.uid}`] = packAccount(stagedDev);
        }
        return patch;
    });

    if (!res.ok) { showToast('Reset failed.', 'err'); playSfx('hit'); return; }
    if (stagedDev) activeAccount = stagedDev;
    lbAllCache = lbAllCache.filter(e => e.pubId !== pubId);
    Object.keys(lbSeasonCache).forEach(k => { lbSeasonCache[k] = (lbSeasonCache[k] || []).filter(e => e.pubId !== pubId); });
    resetsCache[pubId] = nextResetObj; hofMeta = nextHof;
    if (target) { target.allTimeBest = 0; target.bestEpoch = 1; target.seasonBest = 0; }
    refreshAllLiveViews(false);
    showDevFeedback(`✓ Score reset for ${target ? target.name : pubId}.`); showToast('Score reset.', 'ok'); playSfx('pickup');
}

async function devResetAllScores() {
    if (!activeAccount || !activeAccount.isDev) return;
    const ok = await askConfirm({ title: 'Reset ALL Scores?', body: 'Wipe all Season & All-Time leaderboards and Hall of Fame?', okLabel: 'Reset All' });
    if (!ok) return;

    const nextGlobalVer = Math.max(1, globalResetVer) + 1;
    const nextHof = { champPubId: '', champName: '', champScore: 0, champEpoch: 1, prevChampPubId: '', crownedAt: 0, resetVer: Math.max(1, Number(hofMeta.resetVer) || 1) + 1 };

    let stagedDev = null;
    const res = await fbDevAtomicPatch(() => {
        stagedDev = {
            ...activeAccount,
            opNonce: Math.max(1, (Number(activeAccount.opNonce) || 1) + 1),
            globalResetAckVer: nextGlobalVer,
            stats: { ...activeAccount.stats, allTimeBest: 0, bestEpoch: 1, totalFlashes: 0, seasonScores: {} },
            seen: { ...(activeAccount.seen || {}), hof: '' }
        };

        const patch = {
            'public/leaderboards': null,
            'public/resets': null,
            'public/meta/hof': nextHof,
            'public/meta/globalResetVer': nextGlobalVer,
            [`accounts/${activeAccount.uid}`]: packAccount(stagedDev),
            'public/pulse': makePulsePayload('reset_all', activeAccount.pubId, seasonStatusCache.seasonNum)
        };
        Object.values(rosterCache).forEach(r => {
            if (!r || !r.pubId || revokedCache[r.pubId]) return;
            patch[`public/roster/${r.pubId}`] = { ...r, allTimeBest: 0, bestEpoch: 1, seasonBest: 0 };
        });
        return patch;
    });

    if (!res.ok) { showToast('Reset failed.', 'err'); playSfx('hit'); return; }
    if (stagedDev) activeAccount = stagedDev;
    globalResetVer = nextGlobalVer; lbAllCache = []; lbSeasonCache = {}; resetsCache = {}; hofMeta = nextHof;
    Object.values(rosterCache).forEach(r => { if (r) { r.allTimeBest = 0; r.bestEpoch = 1; r.seasonBest = 0; } });
    refreshAllLiveViews(false);
    showDevFeedback('✓ All scores wiped.'); showToast('All scores wiped.', 'ok'); playSfx('pickup');
}

async function deleteAccountByPubId(pubId) {
    if (!activeAccount || !activeAccount.isDev || !pubId || pubId === CANONICAL_DEV_PUB_ID) return;
    const target = rosterCache[pubId];
    if (!target || target.isDev) return;
    const ok = await askConfirm({ title: 'Delete Pilot?', body: `Remove "${target.name}" (${pubId}) and wipe their scores?`, okLabel: 'Delete' });
    if (!ok) return;

    const now = Date.now();
    const nextHof = computeRebuiltHofFromCache(false, new Set([pubId]));

    const res = await fbDevAtomicPatch(() => {
        const patch = {
            [`public/revoked/${pubId}`]: { ts: now },
            [`public/resets/${pubId}`]: null,
            [`public/roster/${pubId}`]: null,
            [`public/leaderboards/alltime/${pubId}`]: null,
            'public/meta/hof': nextHof,
            'public/pulse': makePulsePayload('del_acc', pubId, seasonStatusCache.seasonNum)
        };
        Object.keys(lbSeasonCache).forEach(sKey => { patch[`public/leaderboards/season/${sKey}/${pubId}`] = null; });
        return patch;
    });

    if (!res.ok) { showToast('Delete failed.', 'err'); playSfx('hit'); return; }
    delete rosterCache[pubId]; revokedCache[pubId] = { ts: now }; delete resetsCache[pubId];
    lbAllCache = lbAllCache.filter(e => e.pubId !== pubId);
    Object.keys(lbSeasonCache).forEach(k => { lbSeasonCache[k] = (lbSeasonCache[k] || []).filter(e => e.pubId !== pubId); });
    hofMeta = nextHof; refreshAllLiveViews(false);
    showDevFeedback(`✓ Removed "${target.name}".`); showToast(`Removed "${target.name}".`, 'ok'); playSfx('pickup');
}

async function devDeleteAllNonDevAccounts() {
    if (!activeAccount || !activeAccount.isDev) return;
    const victims = Object.values(rosterCache).filter(r => r && !r.isDev && r.pubId !== CANONICAL_DEV_PUB_ID);
    if (!victims.length) { showDevFeedback('No player accounts.'); showToast('No player accounts exist.'); return; }
    const ok = await askConfirm({ title: 'Delete ALL Players?', body: `Remove all ${victims.length} player account(s) & scores?\nDev account is protected.`, okLabel: `Delete ${victims.length}` });
    if (!ok) return;

    const now = Date.now(), victimSet = new Set(victims.map(v => v.pubId));
    const nextHof = computeRebuiltHofFromCache(true, victimSet);

    const res = await fbDevAtomicPatch(() => {
        const patch = {
            'public/meta/hof': nextHof,
            'public/pulse': makePulsePayload('reset_all', activeAccount.pubId, seasonStatusCache.seasonNum)
        };
        victims.forEach(v => {
            patch[`public/revoked/${v.pubId}`] = { ts: now };
            patch[`public/resets/${v.pubId}`] = null;
            patch[`public/roster/${v.pubId}`] = null;
            patch[`public/leaderboards/alltime/${v.pubId}`] = null;
            Object.keys(lbSeasonCache).forEach(sKey => { patch[`public/leaderboards/season/${sKey}/${v.pubId}`] = null; });
        });
        return patch;
    });

    if (!res.ok) { showToast('Bulk delete failed.', 'err'); playSfx('hit'); return; }
    victims.forEach(v => { delete rosterCache[v.pubId]; revokedCache[v.pubId] = { ts: now }; delete resetsCache[v.pubId]; });
    lbAllCache = lbAllCache.filter(e => !victimSet.has(e.pubId));
    Object.keys(lbSeasonCache).forEach(k => { lbSeasonCache[k] = (lbSeasonCache[k] || []).filter(e => !victimSet.has(e.pubId)); });
    hofMeta = nextHof; refreshAllLiveViews(false);
    showDevFeedback(`✓ Deleted ${victims.length} players.`); showToast(`Deleted ${victims.length} players.`, 'ok'); playSfx('pickup');
}

async function devFactoryPurgeDatabase() {
    if (!activeAccount || !activeAccount.isDev) return;
    const ok = await askConfirm({
        title: '☢️ FACTORY PURGE ENTIRE DB?',
        body: 'Deletes EVERY player account, login mapping, leaderboard, Hall of Fame record, and tombstone from Firebase, and resets Season 1 to a spotless data.json slate.\n\nOnly your Dev account survives (scores reset to 0).',
        okLabel: '☢️ PURGE ALL'
    });
    if (!ok) return;

    const now = Date.now();
    const nextGlobalVer = Math.max(1, globalResetVer) + 1;
    const nextSeasonResetVer = Math.max(1, Number(seasonStateCache.seasonResetVer) || 1) + 1;
    const nextHofResetVer = Math.max(1, Number(hofMeta.resetVer) || 1) + 1;

    const cleanSeasonState = {
        originTs: now, devOffsetMs: 0, anchorSeason: 1, anchorPhase: 'ACTIVE',
        phaseChangedAt: now, seasonVer: 1, seasonResetVer: nextSeasonResetVer
    };
    const cleanHof = {
        champPubId: '', champName: '', champScore: 0, champEpoch: 1,
        prevChampPubId: '', crownedAt: 0, resetVer: nextHofResetVer
    };

    const cleanDevRoster = () => ({
        pubId: CANONICAL_DEV_PUB_ID,
        name: DEFAULT_DEV_NAME,
        isDev: true,
        accent: DEV_DEFAULT_CUST.bodySecondary,
        createdAt: Number(activeAccount.createdAt) || CANONICAL_SEASON_ORIGIN,
        allTimeBest: 0, bestEpoch: 1, totalRuns: 0, seasonNum: 1, seasonBest: 0
    });

    let stagedDev = null;
    const res = await fbDevAtomicPatch(() => {
        stagedDev = {
            ...activeAccount,
            opNonce: Math.max(1, (Number(activeAccount.opNonce) || 1) + 1),
            joinedSeason: 1,
            joinedPhase: 'ACTIVE',
            resetAckVer: 0,
            globalResetAckVer: nextGlobalVer,
            seasonResetAckVer: nextSeasonResetVer,
            stats: { allTimeBest: 0, bestEpoch: 1, totalFlashes: 0, totalRuns: 0, completedEpoch250: true, seasonScores: {} },
            custom: { ...DEV_DEFAULT_CUST },
            seasonalSkins: [],
            seen: { live: '', res: '', gap: '', hof: '', exp: '' }
        };
        return {
            'accounts': { [CANONICAL_DEV_UID]: packAccount(stagedDev) },
            'po': { [CANONICAL_DEV_PUB_ID]: CANONICAL_DEV_UID },
            'public/roster': { [CANONICAL_DEV_PUB_ID]: cleanDevRoster() },
            'public/leaderboards': null,
            'public/revoked': null,
            'public/resets': null,
            'public/meta/seasonState': cleanSeasonState,
            'public/meta/hof': cleanHof,
            'public/meta/globalResetVer': nextGlobalVer,
            'public/pulse': makePulsePayload('factory_purge', CANONICAL_DEV_PUB_ID, 1)
        };
    });

    if (!res.ok) {
        showDevFeedback('⚠️ Publish latest database.rules.json to enable full DB purge!');
        showToast('Publish latest Firebase rules first!', 'err');
        playSfx('hit');
        return;
    }

    if (stagedDev) activeAccount = stagedDev;
    rosterCache = { [CANONICAL_DEV_PUB_ID]: cleanDevRoster() };
    lbAllCache = []; lbSeasonCache = {}; revokedCache = {}; resetsCache = {};
    seasonStateCache = cleanSeasonState; hofMeta = cleanHof; globalResetVer = nextGlobalVer;
    lastLoggedOutUid = ''; lastLoggedOutPreview = null; lsRemove(LS_LAST_OUT_UID);
    knownNotifiedUnreadSigs.clear(); hasInitializedInboxAlerts = false;
    refreshAllLiveViews(false);
    buildGarageUI();
    showDevFeedback('☢️ Full Firebase DB purged cleanly to fresh Season 1.');
    showToast('☢️ Database purged cleanly!', 'ok');
    playSfx('pickup');
}

function renderDevAccountsList() {
    const el = document.getElementById('devAccountsList'); if (!el || !activeAccount || !activeAccount.isDev) return;
    const q = ((document.getElementById('devAccSearchInput') || {}).value || '').trim().toLowerCase();
    const all = Object.values(rosterCache).filter(r => r && r.pubId && !revokedCache[r.pubId]);
    all.sort((a, b) => (b.isDev ? 1 : 0) - (a.isDev ? 1 : 0) || (b.allTimeBest || 0) - (a.allTimeBest || 0));
    setTextCached('devAccCountBadge', String(all.length));
    const st = seasonStatusCache, curSeaLb = getSeasonLbFor(st.seasonNum);
    const filtered = q ? all.filter(a => (a.name || '').toLowerCase().includes(q) || (a.pubId || '').toLowerCase().includes(q)) : all;
    if (!filtered.length) { el.innerHTML = '<div style="padding:8px;text-align:center;color:var(--text-dim);font-size:10px;">No matching pilots.</div>'; return; }
    el.innerHTML = filtered.map(a => {
        const lbEntry = curSeaLb.find(e => e.pubId === a.pubId);
        const sScore = lbEntry ? lbEntry.score : (a.seasonNum === st.seasonNum ? (a.seasonBest || 0) : 0);
        const aScore = a.allTimeBest || 0;
        return `<div class="recessed-well" style="padding:6px 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;"><div style="min-width:0;flex:1;"><div class="row-wrap" style="gap:5px;"><span style="width:7px;height:7px;border-radius:50%;background:${escapeHtml(a.accent || '#38bdf8')};"></span><strong style="font-size:11px;color:#fff;">${escapeHtml(a.name)}</strong>${a.isDev ? '<span class="badge badge-cyan mono" style="font-size:8px;">DEV</span>' : ''}<span class="badge mono" style="font-size:8.5px;">${escapeHtml(a.pubId)}</span><button type="button" class="btn btn-xs" style="padding:1px 5px;font-size:9px;" onclick="copyPubIdDirect('${escapeHtml(a.pubId)}')">📋</button></div><div class="mono" style="font-size:9px;color:var(--text-dim);margin-top:2px;">All: <span style="color:#34d399;">${aScore.toLocaleString()}</span> &bull; S${st.seasonNum}: <span style="color:#fcd34d;">${sScore.toLocaleString()}</span> &bull; Runs: ${a.totalRuns || 0}</div></div><div class="row" style="gap:4px;flex-shrink:0;"><button type="button" class="btn btn-xs btn-amber" onclick="devResetSpecificScore('${escapeHtml(a.pubId)}')">Reset</button>${a.isDev ? '' : `<button type="button" class="btn btn-xs btn-danger" onclick="deleteAccountByPubId('${escapeHtml(a.pubId)}')">Del</button>`}</div></div>`;
    }).join('');
}

// =========================================================================
// 14. SESSION, VIEWPORT, MOBILE FULLSCREEN & INPUT CONTROLLER
// =========================================================================
function syncCursorVisibility() {
    const open = ['bootSplashModal', 'startModal', 'gameOverModal', 'inboxModal', 'leaderboardModal', 'pauseSettingsModal', 'confirmModal'].some(id => document.getElementById(id).style.display === 'flex');
    document.body.classList.toggle('gameplay-active', gameState.running && !gameState.paused && !open);
}
function toggleGameHudVisibility() { isHudHidden = !isHudHidden; document.getElementById('gameViewportWrapper').classList.toggle('hud-hidden', isHudHidden); }

function startGameSession(startEp = 1) {
    if (isPortalExiting) return;
    if (!activeAccount) { showToast('Sign in or create an account first.', 'err'); playSfx('hit'); return; }
    hasTrustedGesture = true; isBootSplashDismissed = true;
    document.getElementById('bootSplashModal').style.display = 'none';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    ensureAudioEngine(); reconcileActiveAccountWithPublicState();
    if (isMobileHardware) requestMobileFullscreenSafe();
    resizeGameCanvas();
    if (globalSettings.controls.mobileMode === 'tilt') calibrateTiltSensor(true);

    ['startModal', 'pauseSettingsModal', 'leaderboardModal', 'inboxModal', 'gameOverModal', 'confirmModal'].forEach(id => { document.getElementById(id).style.display = 'none'; });
    document.getElementById('atmosphereOverlay').classList.remove('hit-flash');

    const ep = Math.max(1, Math.floor(startEp || 1));
    const prevBest = (activeAccount && activeAccount.stats && activeAccount.stats.allTimeBest) || 0;
    Object.assign(gameState, {
        running: true, paused: false, score: 0, epoch: ep, combo: 1.0, nearMisses: 0,
        armor: 100, nitroFuel: 100, empCharge: 100, distanceM: getDistanceForEpoch(ep),
        speedMps: 25, targetLane: 0, egoLaneX: 0, egoRoll: 0, boosting: false, braking: false,
        slowMoTimer: 0, invulnTimer: 0, hitFlashTimer: 0, launchGraceTimer: 1.15,
        pbStartBest: prevBest, pbBeatNotified: false,
        empWaveRadius: 0, empFlashAlpha: 0, screenShake: 0,
        ep250WarnTriggered: ep > 250, ep250WarnTimer: 0,
        hazards: [], pickups: [], FloatingTexts: [], empFX: [], sparkFX: [], ringFX: []
    });
    spawnAccum = 0; pickupAccum = 0; nextMenuNoteT = 0; nextGameNoteT = 0;
    syncBiomeForEpoch(true);
    if (ep === 249) triggerEpoch250Warning();
    else if (ep !== 250) { syncEpoch250Banners(); spawnFloat('⚡ OVERDRIVE ENGAGED', '#00f5d4', -45); }
    syncExternalTracks(); updateEnginePitch(); updateEqVisuals(true); updateHudDOM(true); renderMiniRadar(); syncCursorVisibility();
}

function returnToMainMenu() {
    gameState.running = false; gameState.paused = false; gameState.ep250WarnTimer = 0; gameState.hitFlashTimer = 0; gameState.boosting = false; gameState.braking = false;
    nextGameNoteT = 0; nextMenuNoteT = 0;
    document.getElementById('atmosphereOverlay').classList.remove('hit-flash');
    syncEpoch250Banners(); syncExternalTracks(); updateEnginePitch(); updateEqVisuals(false);
    ['pauseSettingsModal', 'gameOverModal', 'leaderboardModal', 'inboxModal', 'confirmModal'].forEach(id => { document.getElementById(id).style.display = 'none'; });
    document.getElementById('startModal').style.display = 'flex';
    refreshAllLiveViews(false); syncCursorVisibility();
}

function cleanupAllResources() {
    if (colorSyncDebounceTimer) commitActiveColorChange(true);
    if (musicSchedId) { clearInterval(musicSchedId); musicSchedId = null; }
    if (rtPollTimer) { clearInterval(rtPollTimer); rtPollTimer = null; }
    if (rtReconnectTimer) { clearTimeout(rtReconnectTimer); rtReconnectTimer = null; }
    if (rtEventSource) { try { rtEventSource.close(); } catch (e) {} rtEventSource = null; }
    if (customSongObjUrl) { URL.revokeObjectURL(customSongObjUrl); customSongObjUrl = null; }
}

function exitGamePortal() {
    if (!activeAccount) { showToast('Sign in or create an account first.', 'err'); return; }
    isPortalExiting = true; gameState.running = false; gameState.paused = true;
    cleanupAllResources(); silenceAllAudio();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    try { window.open('', '_self', ''); window.close(); } catch (e) {}
    setTimeout(() => { document.body.innerHTML = '<div style="position:fixed;inset:0;background:#05070b;color:#94a3b8;display:flex;align-items:center;justify-content:center;font-family:monospace;">SESSION CLOSED</div>'; }, 80);
}

window.addEventListener('pagehide', () => {
    if (colorSyncDebounceTimer) commitActiveColorChange(true);
    if (rtEventSource) { try { rtEventSource.close(); } catch (e) {} rtEventSource = null; }
});
window.addEventListener('online', () => { pullPublicState(true); connectRealtimeStream(); });

function resizeGameCanvas() {
    detectDeviceHardware();
    const wrap = document.getElementById('gameViewportWrapper'), vv = window.visualViewport;
    const winW = Math.round(vv ? vv.width : window.innerWidth), winH = Math.round(vv ? vv.height : window.innerHeight);
    let w = winW, h = winH;
    const isRotatedPortrait = Boolean(isMobileHardware && winH > winW);
    wrap.classList.toggle('is-rotated-portrait', isRotatedPortrait);
    if (isRotatedPortrait) {
        w = winH; h = winW;
        wrap.style.left = `${winW}px`; wrap.style.width = `${winH}px`; wrap.style.height = `${winW}px`;
        wrap.style.transformOrigin = 'top left'; wrap.style.transform = 'rotate(90deg)';
    } else {
        wrap.style.left = '0px'; wrap.style.width = `${winW}px`; wrap.style.height = `${winH}px`;
        wrap.style.transformOrigin = ''; wrap.style.transform = 'none';
    }
    const baseDpr = Math.min(window.devicePixelRatio || 1, isMobileHardware ? 1.15 : 1.45);
    const effDpr = Math.max(0.6, Math.min(2.0, baseDpr * (globalSettings.graphics.resScale || 1.0)));
    canvas.width = Math.max(1, Math.floor(w * effDpr)); canvas.height = Math.max(1, Math.floor(h * effDpr));
    ctx.setTransform(effDpr, 0, 0, effDpr, 0, 0);
    gameState.viewW = w; gameState.viewH = h; cachedGradients.key = '';
    if (document.getElementById('pauseSettingsModal').style.display === 'flex' && currentSettingsTab === 'garage') syncGarageCanvasResolution();
}

function requestMobileFullscreenSafe() {
    if (!isMobileHardware || isPortalExiting) return;
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' }).then(() => {
            if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
            setTimeout(resizeGameCanvas, 120);
        }).catch(() => resizeGameCanvas());
    }
}

function enterFromBootSplash() {
    if (isBootSplashDismissed) return;
    isBootSplashDismissed = true; hasTrustedGesture = true;
    mainMenuSplashGuardUntil = performance.now() + 340;
    document.getElementById('bootSplashModal').style.display = 'none';
    document.getElementById('startModal').style.display = 'flex';
    if (isMobileHardware) requestMobileFullscreenSafe();
    const actx = ensureAudioEngine();
    nextMenuNoteT = 0;
    if (actx && actx.state === 'running') tickMusicScheduler();
    playSfx('pickup'); syncCursorVisibility();
}

['pointerdown', 'click'].forEach(evt => document.getElementById('startModal').addEventListener(evt, e => { if (performance.now() < mainMenuSplashGuardUntil) { e.preventDefault(); e.stopPropagation(); } }, true));
document.getElementById('bootSplashModal').addEventListener('click', () => enterFromBootSplash());
document.getElementById('bootEnterBtn').addEventListener('click', e => { e.stopPropagation(); enterFromBootSplash(); });

canvas.addEventListener('pointerdown', e => {
    if (e.isTrusted) hasTrustedGesture = true;
    if (!gameState.running || gameState.paused || !isMobileHardware) return;
    const now = performance.now(), dtTap = now - lastTapTs;
    if (globalSettings.controls.doubleTapNitro && dtTap > 40 && dtTap < 260) {
        setBoosting(true); if (dtBoostTimer) clearTimeout(dtBoostTimer); dtBoostTimer = setTimeout(() => setBoosting(false), 1100);
    }
    lastTapTs = now;
    if (globalSettings.controls.mobileMode === 'drag') {
        const rot = isMobileHardware && window.innerHeight > window.innerWidth;
        const x = rot ? e.clientY : e.clientX, y = rot ? (window.innerWidth - e.clientX) : e.clientY;
        const W = gameState.viewW, H = gameState.viewH, hY = H * 0.42, rc = Math.sin(gameState.distanceM * 0.012) * 0.65;
        let zTap = EGO_Z_CENTER;
        if (y > hY + 12) zTap = Math.max(1.1, Math.min(18, (H * 0.85) / Math.max(1, (y - hY) / (1.72 * 0.36))));
        let best = Math.round(gameState.targetLane), minD = Infinity;
        for (const l of LANES) { const d = Math.abs(x - projectX(l, zTap, W, H, rc)); if (d < minD) { minD = d; best = l; } }
        setDiscreteTargetLane(best);
    }
});

(function bindMobileTouchSlidersAndScroll() {
    let activeSld = null, activeScr = null, lastX = 0, lastY = 0, dragDist = 0, isDrag = false, suppressUntil = 0, vel = 0, lastTs = 0, rafId = 0;
    const stopMom = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } vel = 0; };
    const findScr = el => { let c = el; while (c && c !== document.body) { if (c.classList && c.classList.contains('modal-scroll') && c.scrollHeight > c.clientHeight + 1) return c; c = c.parentElement; } return null; };
    const setSld = (cx, cy, sld) => {
        const r = sld.getBoundingClientRect(), rot = isMobileHardware && window.innerHeight > window.innerWidth;
        const ratio = Math.max(0, Math.min(1, rot ? (cy - r.top) / Math.max(1, r.height) : (cx - r.left) / Math.max(1, r.width)));
        const mn = parseFloat(sld.min) || 0, mx = parseFloat(sld.max) || 100, st = parseFloat(sld.step) || 1;
        const v = Math.max(mn, Math.min(mx, Math.round((mn + ratio * (mx - mn) - mn) / st) * st + mn));
        if (String(sld.value) !== String(v)) { sld.value = v; sld.dispatchEvent(new Event('input', { bubbles: true })); }
    };
    ['click', 'pointerup'].forEach(ev => document.addEventListener(ev, e => { if (performance.now() < suppressUntil) { e.preventDefault(); e.stopPropagation(); } }, true));
    document.addEventListener('touchstart', e => {
        if (!isMobileHardware || !e.touches[0]) return;
        if (e.target && e.target.closest && e.target.closest('.color-track')) return;
        stopMom(); const t = e.touches[0]; lastX = t.clientX; lastY = t.clientY; dragDist = 0; isDrag = false; lastTs = performance.now();
        const sld = e.target.closest ? e.target.closest('input[type="range"]') : null;
        if (sld) { activeSld = sld; activeScr = null; if (e.cancelable) e.preventDefault(); setSld(t.clientX, t.clientY, sld); return; }
        activeSld = null;
        const rot = window.innerHeight > window.innerWidth;
        activeScr = rot ? findScr(e.target) : null;
    }, { capture: true, passive: false });
    document.addEventListener('touchmove', e => {
        if (!isMobileHardware || !e.touches[0]) return;
        const t = e.touches[0], now = performance.now(), dt = Math.max(4, now - lastTs); lastTs = now;
        if (activeSld) { if (e.cancelable) e.preventDefault(); setSld(t.clientX, t.clientY, activeSld); return; }
        if (activeScr) {
            const dx = t.clientX - lastX, dy = t.clientY - lastY;
            lastX = t.clientX; lastY = t.clientY; dragDist += Math.hypot(dx, dy);
            if (dragDist > 6) isDrag = true;
            if (isDrag) { if (e.cancelable) e.preventDefault(); activeScr.scrollTop += dx; vel = vel * 0.45 + (dx / dt) * 0.55; }
        }
    }, { capture: true, passive: false });
    document.addEventListener('touchend', () => {
        if (isDrag && activeScr) {
            suppressUntil = performance.now() + 300;
            const scr = activeScr; let v = vel * 16;
            const step = () => { if (Math.abs(v) < 0.6) { rafId = 0; return; } scr.scrollTop += v; v *= 0.91; rafId = requestAnimationFrame(step); };
            if (Math.abs(v) > 1.2) rafId = requestAnimationFrame(step);
        }
        activeSld = null; activeScr = null; isDrag = false;
    }, { capture: true, passive: true });
})();

window.addEventListener('deviceorientation', e => {
    if (e.beta === null && e.gamma === null) return;
    const ang = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : 0;
    let raw = ang === 90 ? (e.beta || 0) : (ang === 270 || ang === -90 ? -(e.beta || 0) : (window.innerHeight > window.innerWidth ? (e.beta || 0) : (e.gamma || 0)));
    if (globalSettings.controls.invertGyro) raw = -raw;
    lastRawTilt = raw; hasGyroVal = true;
    if (needsGyroZero) { tiltCenterOffset = raw; smoothedGyro = 0; needsGyroZero = false; }
    const rd = raw - tiltCenterOffset, dz = Math.abs(rd) < 1.1 ? 0 : (rd > 0 ? rd - 1.1 : rd + 1.1);
    smoothedGyro += (dz - smoothedGyro) * 0.42;
    if (globalSettings.controls.mobileMode === 'tilt') setTextCached('gyroLiveAngleLabel', `${smoothedGyro > 0.2 ? '+' : ''}${smoothedGyro.toFixed(1)}°`);
    if (!gameState.running || gameState.paused || globalSettings.controls.mobileMode !== 'tilt') return;
    const maxDeg = 18.0 - globalSettings.controls.gyroSensitivity * 11.0;
    const targetF = Math.max(-2, Math.min(2, (smoothedGyro / Math.max(4.5, maxDeg)) * 2.25));
    if (Math.abs(targetF - Math.round(gameState.targetLane)) >= 0.42) setDiscreteTargetLane(Math.round(targetF));
});

window.addEventListener('keydown', e => {
    if (e.isTrusted) hasTrustedGesture = true;
    if (!isBootSplashDismissed && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); enterFromBootSplash(); return; }
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
    }
    if (!activeAccount) return;
    ensureAudioEngine();
    const k = e.key.toLowerCase();
    if (awaitingRebindAction) { e.preventDefault(); if (k !== 'escape') globalSettings.controls.binds[awaitingRebindAction] = [k]; awaitingRebindAction = null; refreshKeybindLabels(); saveGlobalSettings(); return; }
    if (e.key === 'Escape') {
        e.preventDefault();
        if (document.getElementById('confirmModal').style.display === 'flex') { resolveConfirmModal(false); return; }
        if (document.getElementById('leaderboardModal').style.display === 'flex') { closeLeaderboardModal(); return; }
        if (document.getElementById('inboxModal').style.display === 'flex') { closeInboxModal(); return; }
        if (document.getElementById('pauseSettingsModal').style.display === 'flex') { resumeFromSettings(); return; }
        if (gameState.running) openSettingsModal('game');
        return;
    }
    if (!gameState.running || gameState.paused) return;
    if (k === 'r' && activeAccount && activeAccount.isDev && !e.repeat) { e.preventDefault(); devRefillAllSystems(); return; }
    const b = globalSettings.controls.binds;
    if (b.hideui.includes(k) && !e.repeat) { e.preventDefault(); toggleGameHudVisibility(); return; }
    if (b.left.includes(k)) { if (!e.repeat) steerLane(-1); }
    else if (b.right.includes(k)) { if (!e.repeat) steerLane(1); }
    else if (b.nitro.includes(k)) setBoosting(true);
    else if (b.brake.includes(k)) setBraking(true);
    else if (b.emp.includes(k)) { e.preventDefault(); if (!e.repeat) triggerNeuralEmp(); }
});
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(), b = globalSettings.controls.binds; if (b.nitro.includes(k)) setBoosting(false); else if (b.brake.includes(k)) setBraking(false); });
document.addEventListener('click', e => { if (e.isTrusted) hasTrustedGesture = true; const btn = e.target.closest('button'); if (btn && !btn.disabled && !btn.classList.contains('touch-paddle')) playSfx('uiClick'); }, { passive: true });

window.addEventListener('resize', resizeGameCanvas);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeGameCanvas);
window.addEventListener('orientationchange', () => { setTimeout(resizeGameCanvas, 70); setTimeout(resizeGameCanvas, 220); });
window.addEventListener('blur', () => { gameState.boosting = false; gameState.braking = false; if (gameState.running && !gameState.paused && !isPortalExiting) openSettingsModal('game'); });
window.addEventListener('focus', () => { resizeGameCanvas(); resumeAudioForeground(); pullPublicState(true); });
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        gameState.boosting = false; gameState.braking = false;
        if (colorSyncDebounceTimer) commitActiveColorChange(true);
        if (gameState.running && !gameState.paused) openSettingsModal('game');
        silenceAllAudio();
    } else {
        resizeGameCanvas(); resumeAudioForeground(); pullPublicState(true);
    }
});

Object.assign(window, {
    switchAuthSubTab, createNewPilotAccount, signInWithUid,
    logoutActiveAccount, logoutFromProfile,
    toggleRevealField, copyCurrentAccountUid, copyPrevAccountUid, copyUidDirect, copyPubIdDirect, dismissNewUidBanner,
    deleteActiveAccountSelf, deleteAccountByPubId,
    resolveConfirmModal, forceManualCloudSync,
    startGameSession, returnToMainMenu, exitGamePortal, toggleGameHudVisibility,
    openInboxModal, closeInboxModal, switchInboxTab, acknowledgeStaticSlot, markAllInboxRead, claimSeasonResultReward, equipVoidFromInbox,
    openLeaderboardModal, closeLeaderboardModal, switchLeaderboardTab, toggleLbDevManage,
    openSettingsModal, resumeFromSettings, switchSettingsTab,
    setDifficulty, selectManualBiome, toggleAutoBiomeCycle, resetGameSettingsOnly,
    selectGarageColorChannel, pickGarageSwatch, handleColorHexInput, applyGaragePreset, selectNitroSkin, resetVehicleCustomization,
    toggleGarageNitroPreview, triggerGarageEmpPreview,
    selectOstMode, updateVolumeSetting, handleCustomSongUpload, removeCurrentPilotCustomSong, deleteCustomSongByUid, resetSoundSettingsOnly,
    setMobileControlMode, toggleInvertGyro, calibrateTiltSensor, updateGyroSpeedSetting, toggleDoubleTapNitro, startKeyRebind, resetControlSettingsOnly,
    applyGraphicsPreset, updateGfxResolution, updateGfxDrawSlices, updateGfxParticles, toggleGfxOption, setVisualFilter, resetGraphicsSettingsOnly, clearLocalDeviceCache,
    toggleDevGodMode, devRefillAllSystems, devStartAtCustomEpoch,
    devShiftSeason, devStepSeasonPhase, devResetSeasons, devResetAllCustomSongs,
    devResetSpecificScore, devResetAllScores, devDeleteAllNonDevAccounts, devFactoryPurgeDatabase, renderDevAccountsList,
    steerLane, setBoosting, setBraking, triggerNeuralEmp
});

// =========================================================================
// 15. ZERO-TRUST PURE FIREBASE BOOT & 60/120FPS LOOP
// =========================================================================
async function bootEngine() {
    detectDeviceHardware();
    setDifficulty(globalSettings.difficulty);
    buildVolumeSlidersUI();
    buildKeybindGridUI();
    setMobileControlMode(globalSettings.controls.mobileMode);
    updateGyroSpeedSetting(Math.round(globalSettings.controls.gyroSensitivity * 100));
    syncMobileControlTogglesUI();
    buildGraphicsUI();
    document.getElementById('atmosphereOverlay').classList.toggle('scanlines-active', globalSettings.graphics.scanlines);

    resizeGameCanvas();
    refreshSeasonUI();
    renderMiniRadar();
    startMusicScheduler();

    const savedUid = lsGet(LS_ACTIVE_UID, '');
    const reqs = [fbRequest('/public', 'GET', null, 6000)];
    const hasSavedUid = /^\d{17}$/.test(savedUid);
    if (hasSavedUid) {
        reqs.push(fbRequest(`/accounts/${savedUid}`, 'GET', null, 5000));
        if (savedUid === CANONICAL_DEV_UID) reqs.push(fbRequest(`/da/${CANONICAL_DEV_UID}/n`, 'GET', null, 5000));
    }

    const [pubRes, accRes, daRes] = await Promise.all(reqs);
    if (pubRes && pubRes.ok) { hydratePublicSnapshot(pubRes.data || {}); setRealtimeStatusUI('live'); }
    else setRealtimeStatusUI('offline');

    if (daRes && daRes.ok && typeof daRes.data === 'number') devNonce = Math.max(devNonce, daRes.data);

    let signedInAcc = null;
    if (hasSavedUid && accRes && accRes.ok && accRes.data) {
        const norm = normalizeAccount(accRes.data, savedUid);
        if (norm && (norm.isDev || !revokedCache[norm.pubId])) signedInAcc = norm;
        else if (norm && revokedCache[norm.pubId]) {
            lsRemove(LS_ACTIVE_UID);
            fbRootPatch({ [`accounts/${norm.uid}`]: null, [`po/${norm.pubId}`]: null });
        }
    } else if (hasSavedUid && accRes && accRes.ok && !accRes.data) {
        lsRemove(LS_ACTIVE_UID);
    }

    if (signedInAcc) {
        activateAccountSession(signedInAcc);
    } else {
        await loadLastLoggedOutPreview();
        refreshAllLiveViews(false);
        syncOstButtonsUI();
        syncDevUiVisibility();
    }

    connectRealtimeStream();
}

bootEngine();

setInterval(() => {
    const prevS = seasonStatusCache.seasonNum, prevP = seasonStatusCache.phase;
    seasonStatusCache = computeSeasonStatus();
    if (seasonStatusCache.seasonNum !== prevS || seasonStatusCache.phase !== prevP) {
        reconcileActiveAccountWithPublicState();
        refreshAllLiveViews(true);
        if (activeAccount && activeAccount.isDev) devSyncNaturalSeasonRollover();
    } else if (!gameState.running) {
        refreshSeasonUI();
        if (document.getElementById('inboxModal').style.display === 'flex') renderStaticInboxSlots();
    }
}, 1000);

let lastLoopTs = performance.now(), smoothedDt = 1 / 60;
function mainLoop(now) {
    requestAnimationFrame(mainLoop);
    try {
        const rawDt = Math.min(0.05, Math.max(0.001, (now - lastLoopTs) / 1000));
        lastLoopTs = now;
        if (globalSettings.graphics.real3d) {
            smoothedDt += (rawDt - smoothedDt) * 0.35;
            updateGamePhysics(smoothedDt, now);
        } else {
            updateGamePhysics(rawDt, now);
        }
        renderSceneFrame(now);
    } catch (err) {
        console.error('Frame error:', err);
    }
}
requestAnimationFrame(mainLoop);

})();
