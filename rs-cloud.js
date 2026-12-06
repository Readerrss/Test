(() => {
'use strict';

const RS = window.RS;
const { C, SEASON_FX_SKINS, BIOME_THEMES, DEFAULT_VEHICLE_CUST, DEV_DEFAULT_CUST, DIFFICULTY_PRESETS } = RS;
const {
    normalizeHexColor, toArraySafe, lsSet, lsRemove, lsGetJson, getSeasonFeaturedSkin,
    getDefaultGlobalSettings, sanitizeGlobalSettings,
    loadAccountSettingsLocal, saveAccountSettingsLocal, removeAccountSettingsLocal,
    setTextCached, escapeHtml, formatUidSpaced, formatRelativeTime, formatCountdown,
    showToast, copyTextReliable, askConfirm
} = RS.util;

const cl = RS.state.cloud;
let rtEventSource = null, rtReconnectTimer = null, rtPollTimer = null;
let isAuthBusy = false, lastPrivateSyncSig = '', cloudSettingsSupported = true;
let writeQueue = Promise.resolve();

function enqueueWrite(taskFn) {
    const next = writeQueue.then(taskFn, taskFn);
    writeQueue = next.catch(() => {});
    return next;
}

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

function fbPlayerAtomicPatch(acc, buildPatchFn) {
    if (!acc || !acc.uid) return Promise.resolve({ ok: false, status: 0 });
    return enqueueWrite(async () => {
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
            if (!res.ok && (res.status === 401 || res.status === 403) && cloudSettingsSupported) {
                const prevFlag = cloudSettingsSupported;
                cloudSettingsSupported = false;
                acc.opNonce = Math.max(1, (Number(acc.opNonce) || 0) + 1);
                patch = buildPatchFn(acc);
                res = await fbRootPatch(patch);
                // Restore flag if stripping settings did not solve the 401/403 (e.g., HOF race)
                if (!res.ok) cloudSettingsSupported = prevFlag;
            }
        }
        return res;
    });
}

function fbDevAtomicPatch(buildPatchFn) {
    return enqueueWrite(async () => {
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
            if (!res.ok && (res.status === 401 || res.status === 403) && cloudSettingsSupported) {
                const prevFlag = cloudSettingsSupported;
                cloudSettingsSupported = false;
                cl.devNonce += 1;
                patch = buildPatchFn(cl.devNonce);
                patch[`da/${C.CANONICAL_DEV_UID}/n`] = cl.devNonce;
                res = await fbRootPatch(patch, 7500);
                if (!res.ok) cloudSettingsSupported = prevFlag;
            }
        }
        return res;
    });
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
    const hasCloudSettings = Boolean(acc.settings && typeof acc.settings === 'object');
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
        settings: hasCloudSettings ? sanitizeGlobalSettings(acc.settings, isDev) : null,
        seasonalSkins: toArraySafe(acc.seasonalSkins),
        seen: { live: String(seen.live || ''), res: String(seen.res || ''), gap: String(seen.gap || ''), hof: String(seen.hof || ''), exp: String(seen.exp || '') }
    };
}

function makeFreshAccount({ uid, pubId, name, tag, isDev = false, joinedSeason = 1, joinedPhase = 'ACTIVE' }) {
    const devFlag = uid === C.CANONICAL_DEV_UID || Boolean(isDev);
    const freshSettings = sanitizeGlobalSettings({ ...getDefaultGlobalSettings(), updatedAt: Date.now() }, devFlag);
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
        settings: freshSettings,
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

function packAccount(acc, includeSettings = cloudSettingsSupported) {
    const curS = Math.max(1, Number(cl.seasonStatusCache.seasonNum) || 1);
    const prunedSeasonScores = {};
    if (acc.stats && acc.stats.seasonScores && typeof acc.stats.seasonScores === 'object') {
        Object.entries(acc.stats.seasonScores).forEach(([k, v]) => {
            const n = Number(k);
            if (n >= Math.max(1, curS - 1) && Number(v) > 0) prunedSeasonScores[n] = Math.round(Number(v));
        });
    }
    const isDev = acc.uid === C.CANONICAL_DEV_UID;
    const out = {
        uid: acc.uid,
        pubId: isDev ? C.CANONICAL_DEV_PUB_ID : acc.pubId,
        name: isDev ? C.DEFAULT_DEV_NAME : acc.name,
        tag: isDev ? C.DEFAULT_DEV_TAG : acc.tag,
        isDev,
        createdAt: Number(acc.createdAt) || Date.now(),
        joinedSeason: Math.max(1, Number(acc.joinedSeason) || 1),
        joinedPhase: acc.joinedPhase === 'GAP' ? 'GAP' : 'ACTIVE',
        opNonce: Math.max(1, Number(acc.opNonce) || 1),
        resetAckVer: Math.max(0, Number(acc.resetAckVer) || 0),
        globalResetAckVer: Math.max(0, Number(acc.globalResetAckVer) || 0),
        seasonResetAckVer: Math.max(0, Number(acc.seasonResetAckVer) || 0),
        stats: {
            allTimeBest: Math.max(0, Math.min(1000000000, Math.round(Number(acc.stats.allTimeBest) || 0))),
            bestEpoch: Math.max(1, Math.min(999999, Math.round(Number(acc.stats.bestEpoch) || 1))),
            totalFlashes: Math.max(0, Math.min(1000000000, Math.round(Number(acc.stats.totalFlashes) || 0))),
            totalRuns: Math.max(0, Math.min(100000000, Math.round(Number(acc.stats.totalRuns) || 0))),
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
            live: String((acc.seen && acc.seen.live) || '').slice(0, 96),
            res: String((acc.seen && acc.seen.res) || '').slice(0, 96),
            gap: String((acc.seen && acc.seen.gap) || '').slice(0, 96),
            hof: String((acc.seen && acc.seen.hof) || '').slice(0, 96),
            exp: String((acc.seen && acc.seen.exp) || '').slice(0, 96)
        }
    };
    if (includeSettings && acc.settings && typeof acc.settings === 'object') {
        out.settings = sanitizeGlobalSettings(acc.settings, isDev);
    }
    const skins = toArraySafe(acc.seasonalSkins)
        .filter(sk => sk && typeof sk === 'object' && sk.skinId)
        .slice(-8)
        .map(sk => ({
            skinId: String(sk.skinId).slice(0, 32),
            wonSeason: Math.max(1, Math.min(99999, Math.round(Number(sk.wonSeason) || 1))),
            validForSeason: Math.max(1, Math.min(99999, Math.round(Number(sk.validForSeason) || 2))),
            claimed: Boolean(sk.claimed),
            expired: Boolean(sk.expired),
            rank: Math.max(1, Math.min(5, Math.round(Number(sk.rank) || 1)))
        }));
    if (skins.length) out.seasonalSkins = skins;
    return out;
}

function packRosterRaw(r, overrides = {}) {
    const m = { ...r, ...overrides };
    const isDev = m.pubId === C.CANONICAL_DEV_PUB_ID;
    return {
        pubId: String(m.pubId || ''),
        name: isDev ? C.DEFAULT_DEV_NAME : String(m.name || 'Pilot').slice(0, 28),
        isDev,
        accent: normalizeHexColor(m.accent, '#38bdf8'),
        createdAt: Number(m.createdAt) || Date.now(),
        allTimeBest: Math.max(0, Math.round(Number(m.allTimeBest) || 0)),
        bestEpoch: Math.max(1, Math.round(Number(m.bestEpoch) || 1)),
        totalRuns: Math.max(0, Math.round(Number(m.totalRuns) || 0)),
        seasonNum: Math.max(1, Math.round(Number(m.seasonNum) || 1)),
        seasonBest: Math.max(0, Math.round(Number(m.seasonBest) || 0))
    };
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
        allTimeBest: Math.max(0, Math.round(Number(acc.stats && acc.stats.allTimeBest) || 0)),
        bestEpoch: Math.max(1, Math.round(Number(acc.stats && acc.stats.bestEpoch) || 1)),
        totalRuns: Math.max(0, Math.round(Number(acc.stats && acc.stats.totalRuns) || 0)),
        seasonNum: sNum, seasonBest: Math.round(sBest)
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

// =========================================================================
// PER-ACCOUNT SETTINGS SYNC (DEBOUNCED CLOUD + INSTANT LOCAL)
// =========================================================================
function resolveEffectiveAccountSettings(acc) {
    if (!acc) return sanitizeGlobalSettings(lsGetJson(C.LS_DEVICE_CFG, null), false);
    const localCfg = loadAccountSettingsLocal(acc.uid, acc.isDev);
    const cloudCfg = acc.settings ? sanitizeGlobalSettings(acc.settings, acc.isDev) : null;
    if (cloudCfg && localCfg) {
        return (localCfg.updatedAt || 0) > (cloudCfg.updatedAt || 0) ? localCfg : cloudCfg;
    }
    if (cloudCfg) return cloudCfg;
    if (localCfg) return localCfg;
    return sanitizeGlobalSettings(getDefaultGlobalSettings(), acc.isDev);
}

function scheduleAccountSettingsSync() {
    const ui = RS.state.ui;
    if (!RS.state.activeAccount) return;
    if (ui.settingsSyncDebounceTimer) clearTimeout(ui.settingsSyncDebounceTimer);
    ui.settingsSyncDebounceTimer = setTimeout(() => {
        ui.settingsSyncDebounceTimer = null;
        const acc = RS.state.activeAccount;
        if (!acc || RS.state.ui.isPortalExiting) return;
        fbPlayerAtomicPatch(acc, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
    }, 650);
}

function flushAccountSettingsSync(targetAcc = RS.state.activeAccount) {
    const ui = RS.state.ui;
    if (!ui.settingsSyncDebounceTimer) return;
    clearTimeout(ui.settingsSyncDebounceTimer);
    ui.settingsSyncDebounceTimer = null;
    if (!targetAcc) return;
    fbPlayerAtomicPatch(targetAcc, a => ({ [`accounts/${a.uid}`]: packAccount(a) }));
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
        const skinSig = acc.seasonalSkins.map(s => `${s.skinId}:${s.validForSeason}:${s.claimed ? 1 : 0}:${s.expired ? 1 : 0}`).join(',');
        const sig = `${acc.uid}_${acc.globalResetAckVer}_${acc.resetAckVer}_${acc.seasonResetAckVer}_${acc.custom.nitroSkin}_${skinSig}`;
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
    if (RS.state.ui.settingsSyncDebounceTimer) { clearTimeout(RS.state.ui.settingsSyncDebounceTimer); RS.state.ui.settingsSyncDebounceTimer = null; }
    if (RS.state.ui.colorSyncDebounceTimer) { clearTimeout(RS.state.ui.colorSyncDebounceTimer); RS.state.ui.colorSyncDebounceTimer = null; }
    removeAccountSettingsLocal(doomed.uid);
    RS.state.activeAccount = null;
    RS.state.ui.devGodModeActive = false; RS.state.ui.lbDevManageMode = false; RS.state.ui.showNewUidBanner = false;
    lsRemove(C.LS_ACTIVE_UID);
    if (cl.lastLoggedOutUid === doomed.uid) { cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID); }
    RS.state.globalSettings = sanitizeGlobalSettings(lsGetJson(C.LS_DEVICE_CFG, null), false);
    if (RS.applyGlobalSettingsToRuntime) RS.applyGlobalSettingsToRuntime();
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

function mergePulledAccountIntoSession(norm) {
    if (!norm) return;
    const prevSettingsTs = (RS.state.globalSettings && Number(RS.state.globalSettings.updatedAt)) || 0;
    const cloudSettingsTs = (norm.settings && Number(norm.settings.updatedAt)) || 0;
    RS.state.activeAccount = norm;
    if (cloudSettingsTs > prevSettingsTs) {
        const clean = sanitizeGlobalSettings(norm.settings, norm.isDev);
        RS.state.globalSettings = clean;
        RS.state.activeAccount.settings = clean;
        saveAccountSettingsLocal(norm.uid, clean, norm.isDev);
        if (RS.applyGlobalSettingsToRuntime) RS.applyGlobalSettingsToRuntime();
    } else {
        RS.state.activeAccount.settings = sanitizeGlobalSettings(RS.state.globalSettings, norm.isDev);
    }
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
                if (norm) mergePulledAccountIntoSession(norm);
            } else if (!acc.isDev) {
                removeAccountSettingsLocal(acc.uid);
                RS.state.activeAccount = null; lsRemove(C.LS_ACTIVE_UID);
                cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID);
                RS.state.globalSettings = sanitizeGlobalSettings(lsGetJson(C.LS_DEVICE_CFG, null), false);
                if (RS.applyGlobalSettingsToRuntime) RS.applyGlobalSettingsToRuntime();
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
            if (accRes.ok && accRes.data) {
                const norm = normalizeAccount(accRes.data, acc.uid);
                if (norm) mergePulledAccountIntoSession(norm);
            }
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
    const res = await fbPlayerAtomicPatch(acc, a => {
        const curS = cl.seasonStatusCache.seasonNum;
        const ai = cl.lbAllCache.findIndex(e => e.pubId === a.pubId);
        if (ai >= 0) {
            a.stats.allTimeBest = Math.max(a.stats.allTimeBest || 0, Number(cl.lbAllCache[ai].score) || 0);
            a.stats.bestEpoch = Math.max(a.stats.bestEpoch || 1, Number(cl.lbAllCache[ai].epoch) || 1);
        }
        const rosterEntry = buildRosterEntry(a, curS);
        cl.rosterCache[a.pubId] = rosterEntry;

        const updatedAll = ai >= 0 ? buildLeaderboardEntry(a, rosterEntry.allTimeBest, rosterEntry.bestEpoch, cl.lbAllCache[ai].ts) : null;
        if (updatedAll) cl.lbAllCache[ai] = updatedAll;

        const seaArr = cl.lbSeasonCache[curS] || [];
        const si = seaArr.findIndex(e => e.pubId === a.pubId);
        const updatedSea = si >= 0 ? buildLeaderboardEntry(a, seaArr[si].score, Math.max(rosterEntry.bestEpoch, Number(seaArr[si].epoch) || 1), seaArr[si].ts) : null;
        if (updatedSea) seaArr[si] = updatedSea;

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
    cl.seasonStatusCache = computeSeasonStatus();
    const st = cl.seasonStatusCache, nowTs = Date.now(), curS = st.seasonNum;

    // Guard against multi-tab stale-cache downgrades
    const prevAll = cl.lbAllCache.find(e => e.pubId === acc.pubId);
    const prevRos = cl.rosterCache[acc.pubId];
    const allBest = Math.max(acc.stats.allTimeBest || 0, (prevAll && Number(prevAll.score)) || 0, (prevRos && Number(prevRos.allTimeBest)) || 0, Math.round(scoreVal));
    const bestEp = Math.max(acc.stats.bestEpoch || 1, (prevAll && Number(prevAll.epoch)) || 1, (prevRos && Number(prevRos.bestEpoch)) || 1, Math.round(epochVal));
    acc.stats.allTimeBest = allBest;
    acc.stats.bestEpoch = bestEp;

    const allEntry = buildLeaderboardEntry(acc, allBest, bestEp, nowTs), rosterEntry = buildRosterEntry(acc, curS);
    cl.rosterCache[acc.pubId] = rosterEntry;
    const ai = cl.lbAllCache.findIndex(e => e.pubId === acc.pubId);
    if (ai >= 0) cl.lbAllCache[ai] = allEntry; else cl.lbAllCache.push(allEntry);
    cl.lbAllCache.sort((a, b) => b.score - a.score);

    let sNum = 0, seasonEntry = null;
    if (st.phase === 'ACTIVE') {
        sNum = curS;
        const arr = cl.lbSeasonCache[sNum] || [];
        const prevSea = arr.find(e => e.pubId === acc.pubId);
        const sBest = Math.max((acc.stats.seasonScores && acc.stats.seasonScores[sNum]) || 0, (prevSea && Number(prevSea.score)) || 0, Math.round(scoreVal));
        if (!acc.stats.seasonScores) acc.stats.seasonScores = {};
        acc.stats.seasonScores[sNum] = sBest;
        rosterEntry.seasonBest = sBest;
        seasonEntry = buildLeaderboardEntry(acc, sBest, bestEp, nowTs);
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
        let res = await fbRootPatch({
            [`accounts/${uid}`]: packAccount(acc, cloudSettingsSupported), [`po/${pubId}`]: uid,
            [`public/roster/${pubId}`]: rosterEntry, 'public/pulse': makePulsePayload('acc', pubId, cl.seasonStatusCache.seasonNum)
        });
        if (!res.ok && (res.status === 401 || res.status === 403) && cloudSettingsSupported) {
            const prevFlag = cloudSettingsSupported;
            cloudSettingsSupported = false;
            res = await fbRootPatch({
                [`accounts/${uid}`]: packAccount(acc, false), [`po/${pubId}`]: uid,
                [`public/roster/${pubId}`]: rosterEntry, 'public/pulse': makePulsePayload('acc', pubId, cl.seasonStatusCache.seasonNum)
            });
            if (!res.ok) cloudSettingsSupported = prevFlag;
        }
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
    if (RS.state.ui.settingsSyncDebounceTimer) { clearTimeout(RS.state.ui.settingsSyncDebounceTimer); RS.state.ui.settingsSyncDebounceTimer = null; }
    if (RS.state.ui.colorSyncDebounceTimer) { clearTimeout(RS.state.ui.colorSyncDebounceTimer); RS.state.ui.colorSyncDebounceTimer = null; }

    RS.state.activeAccount = acc; lsSet(C.LS_ACTIVE_UID, acc.uid); resetAllRevealStates();
    cl.knownNotifiedUnreadSigs.clear(); cl.hasInitializedInboxAlerts = false; lastPrivateSyncSig = '';
    if (!acc.isDev) { RS.state.ui.devGodModeActive = false; RS.state.ui.lbDevManageMode = false; }
    reconcileActiveAccountWithPublicState();

    const cloudTs = (acc.settings && Number(acc.settings.updatedAt)) || 0;
    const effectiveSettings = resolveEffectiveAccountSettings(acc);
    acc.settings = effectiveSettings;
    RS.state.globalSettings = effectiveSettings;
    saveAccountSettingsLocal(acc.uid, effectiveSettings, acc.isDev);
    if ((effectiveSettings.updatedAt || 0) > cloudTs) scheduleAccountSettingsSync();

    document.getElementById('authFeedback').style.display = 'none';
    if (RS.applyGlobalSettingsToRuntime) RS.applyGlobalSettingsToRuntime();
    refreshAllLiveViews(false);
    RS.audio.loadCustomSongForActiveAccount();
    if (RS.syncDevUiVisibility) RS.syncDevUiVisibility();
}

function logoutActiveAccount() {
    const acc = RS.state.activeAccount; if (!acc) return;
    flushAccountSettingsSync(acc);
    if (RS.state.ui.colorSyncDebounceTimer) {
        clearTimeout(RS.state.ui.colorSyncDebounceTimer);
        RS.state.ui.colorSyncDebounceTimer = null;
        saveAccountCustomizationAtomic(acc);
    }

    cl.lastLoggedOutUid = acc.uid;
    cl.lastLoggedOutPreview = { uid: acc.uid, pubId: acc.pubId, name: acc.name, tag: acc.tag, accent: acc.custom.bodySecondary };
    lsSet(C.LS_LAST_OUT_UID, cl.lastLoggedOutUid);
    RS.state.activeAccount = null; RS.state.ui.devGodModeActive = false; RS.state.ui.lbDevManageMode = false; RS.state.ui.showNewUidBanner = false;
    lsRemove(C.LS_ACTIVE_UID); resetAllRevealStates();

    RS.state.globalSettings = sanitizeGlobalSettings(lsGetJson(C.LS_DEVICE_CFG, null), false);
    if (RS.applyGlobalSettingsToRuntime) RS.applyGlobalSettingsToRuntime();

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
    ['engageLaunchBtn', 'menuMailBtn', 'menuRanksBtn', 'menuGarageBtn', 'menuSettingsBtn'].forEach(id => {
        const b = document.getElementById(id); if (b) b.disabled = !isLoggedIn;
    });
    const ex = document.getElementById('menuExitBtn'); if (ex) ex.disabled = false;
    const hint = document.getElementById('menuLockedHint'); if (hint) hint.classList.toggle('hidden', isLoggedIn);
}

function refreshQuickLoadoutStrip() {
    const gSet = RS.state.globalSettings;
    const diffObj = DIFFICULTY_PRESETS[gSet.difficulty] || DIFFICULTY_PRESETS.easy;
    setTextCached('menuQuickDiff', diffObj.label);
    const bObj = BIOME_THEMES[RS.state.biomeIdx] || BIOME_THEMES[0];
    const cleanBiome = bObj.label.replace(/^[^\w]+/, '').trim();
    setTextCached('menuQuickBiome', gSet.autoCycleBiomes ? `Auto (${cleanBiome})` : cleanBiome);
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
    if (RS.state.ui.settingsSyncDebounceTimer) { clearTimeout(RS.state.ui.settingsSyncDebounceTimer); RS.state.ui.settingsSyncDebounceTimer = null; }
    const ok = await askConfirm({ title: 'Delete Account?', body: `Permanently delete "${acc.name}" and all scores?`, okLabel: 'Delete' });
    if (!ok) return;

    // Queue atomically behind any in-flight patches & emit del_acc pulse IN the same atomic delete commit
    const res = await enqueueWrite(async () => {
        const curS = Math.max(1, Number(cl.seasonStatusCache.seasonNum) || 1);
        const delPatch = {
            [`accounts/${acc.uid}`]: null,
            [`po/${acc.pubId}`]: null,
            [`public/roster/${acc.pubId}`]: null,
            [`public/leaderboards/alltime/${acc.pubId}`]: null,
            'public/pulse': makePulsePayload('del_acc', acc.pubId, curS)
        };
        new Set([curS, Math.max(1, curS - 1), ...Object.keys(cl.lbSeasonCache).map(Number)]).forEach(sKey => {
            if (sKey > 0) delPatch[`public/leaderboards/season/${sKey}/${acc.pubId}`] = null;
        });
        let r = await fbRootPatch(delPatch);
        if (!r.ok) {
            const r1 = await fbRequest(`/accounts/${acc.uid}`, 'DELETE');
            const subPatch = { ...delPatch }; delete subPatch[`accounts/${acc.uid}`];
            await fbRootPatch(subPatch);
            r = r1;
        }
        return r;
    });
    if (!res.ok) { showToast('Delete failed — check connection.', 'err'); RS.audio.playSfx('hit'); return; }

    delete cl.rosterCache[acc.pubId];
    cl.lbAllCache = cl.lbAllCache.filter(e => e.pubId !== acc.pubId);
    Object.keys(cl.lbSeasonCache).forEach(k => { cl.lbSeasonCache[k] = (cl.lbSeasonCache[k] || []).filter(e => e.pubId !== acc.pubId); });
    RS.audio.deleteCustomSongByUid(acc.uid);
    removeAccountSettingsLocal(acc.uid);
    if (cl.lastLoggedOutUid === acc.uid) { cl.lastLoggedOutUid = ''; cl.lastLoggedOutPreview = null; lsRemove(C.LS_LAST_OUT_UID); }
    RS.state.activeAccount = null; RS.state.ui.showNewUidBanner = false; lsRemove(C.LS_ACTIVE_UID); resetAllRevealStates();
    RS.state.globalSettings = sanitizeGlobalSettings(lsGetJson(C.LS_DEVICE_CFG, null), false);
    if (RS.applyGlobalSettingsToRuntime) RS.applyGlobalSettingsToRuntime();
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
            patch[`public/roster/${r.pubId}`] = packRosterRaw(r, { seasonNum: targetSeasonNum, seasonBest: sEntry ? sEntry.score : 0 });
        });
        return patch;
    });
    if (!res.ok) { showToast('Season update failed.', 'err'); RS.audio.playSfx('hit'); await pullPublicState(false); return; }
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
        Object.values(cl.rosterCache).forEach(r => { if (r && r.pubId && !cl.revokedCache[r.pubId]) { const sEntry = curSeaLb.find(e => e.pubId === r.pubId); patch[`public/roster/${r.pubId}`] = packRosterRaw(r, { seasonNum: st.seasonNum, seasonBest: sEntry ? sEntry.score : 0 }); } });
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
        Object.values(cl.rosterCache).forEach(r => { if (r && r.pubId && !cl.revokedCache[r.pubId]) patch[`public/roster/${r.pubId}`] = packRosterRaw(r, { seasonNum: 1, seasonBest: 0 }); });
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
        if (target) patch[`public/roster/${pubId}`] = packRosterRaw(target, { allTimeBest: 0, bestEpoch: 1, seasonBest: 0 });
        if (pubId === acc.pubId) {
            acc.opNonce = Math.max(1, (Number(acc.opNonce) || 1) + 1); acc.stats.allTimeBest = 0; acc.stats.bestEpoch = 1;
            acc.stats.totalFlashes = 0; acc.stats.seasonScores = {}; acc.resetAckVer = nextResetObj.ver; if (acc.seen) acc.seen.hof = '';
            patch[`accounts/${acc.uid}`] = packAccount(acc);
        }
        return patch;
    });
    if (!res.ok) { showToast('Reset failed.', 'err'); RS.audio.playSfx('hit'); await pullPublicState(false); return; }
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
        Object.values(cl.rosterCache).forEach(r => { if (r && r.pubId && !cl.revokedCache[r.pubId]) patch[`public/roster/${r.pubId}`] = packRosterRaw(r, { allTimeBest: 0, bestEpoch: 1, seasonBest: 0 }); });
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
    const cleanSettings = sanitizeGlobalSettings({ ...getDefaultGlobalSettings(), updatedAt: now }, true);
    const buildCleanDevAccount = () => {
        acc.opNonce = Math.max(1, (Number(acc.opNonce) || 1) + 1); acc.joinedSeason = 1; acc.joinedPhase = 'ACTIVE';
        acc.resetAckVer = 0; acc.globalResetAckVer = nextGlobalVer; acc.seasonResetAckVer = nextSeasonResetVer;
        acc.stats = { allTimeBest: 0, bestEpoch: 1, totalFlashes: 0, totalRuns: 0, completedEpoch250: true, seasonScores: {} };
        acc.custom = { ...DEV_DEFAULT_CUST }; acc.settings = cleanSettings; acc.seasonalSkins = []; acc.seen = { live: '', res: '', gap: '', hof: '', exp: '' };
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
    RS.state.globalSettings = cleanSettings;
    saveAccountSettingsLocal(acc.uid, cleanSettings, true);
    if (RS.applyGlobalSettingsToRuntime) RS.applyGlobalSettingsToRuntime();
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
    scheduleAccountSettingsSync, flushAccountSettingsSync,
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
