// js/cloud.js — Partida en la nube (Firebase: inicio de sesión con Google + Realtime Database)
//
// · Cada jugador entra con su cuenta de Google y su partida se guarda en /partidas/{uid}
// · Solo un dispositivo a la vez: /sesiones/{uid} dice cuál tiene la partida abierta
// · Se guarda solo unos segundos después de cada cambio (solo las partes que cambian)
// · Sin cuenta se sigue jugando como siempre, solo en este navegador

const FB_VERSION = '13.4.0';
const FB = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;

const firebaseConfig = {
    apiKey: 'AIzaSyBSc88UzeyEUheUIK-mU-JoIzYNwbF3YY0',
    authDomain: 'pokevault-4b6b0.firebaseapp.com',
    databaseURL: 'https://pokevault-4b6b0-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'pokevault-4b6b0',
    storageBucket: 'pokevault-4b6b0.firebasestorage.app',
    messagingSenderId: '554447892827',
    appId: '1:554447892827:web:4f41b5a7cc2d150cdeaa7e'
};

// Lo que forma la partida (el resto —colecciones descargadas, volumen…— es de cada dispositivo)
export const SYNC_KEYS = ['pokesim_data', 'pokesim_shop', 'pokesim_boxes', 'pokesim_clients', 'pokesim_last_set', 'pokesim_tour_done', 'pokesim_logros'];
const META_KEY = 'pokesim_cloud_meta';     // { uid, rev } de la última sincronización en este dispositivo
const DIRTY_KEY = 'pokesim_cloud_dirty';   // hay cambios sin subir
const DEVICE_KEY = 'pokesim_device';
const BEAT_MS = 30000, ALIVE_MS = 80000, DEBOUNCE_MS = 4000, MAX_WAIT_MS = 20000;

let hooks = { toast: () => {} };
let fb = null, sdkPromise = null;
let user = null, armed = false, online = true, uploading = false, again = false;
let timer = null, firstDirtyAt = 0, lastSent = {}, beatTimer = null, sessUnsub = null;
const state = { status: 'off', user: null, lastSync: 0, msg: '' };
const listeners = new Set();

// ── utilidades ───────────────────────────────────────────────────────
const raw = { set: Storage.prototype.setItem, remove: Storage.prototype.removeItem };
const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const lsSet = (k, v) => { try { raw.set.call(localStorage, k, v); } catch (_) {} };
const lsDel = k => { try { raw.remove.call(localStorage, k); } catch (_) {} };
const getMeta = () => { try { return JSON.parse(lsGet(META_KEY) || '{}') || {}; } catch (_) { return {}; } };
const setMeta = m => lsSet(META_KEY, JSON.stringify(m));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DEVICE = lsGet(DEVICE_KEY) || (() => { const id = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); lsSet(DEVICE_KEY, id); return id; })();
function deviceName() {
    const ua = navigator.userAgent;
    const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'PC' : /Macintosh/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Ordenador';
    const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    const app = window.matchMedia?.('(display-mode: standalone)').matches ? ' (app)' : '';
    return `${os}${br ? ' · ' + br : ''}${app}`;
}
function setStatus(s, msg = '') { state.status = s; state.msg = msg; emit(); }
function emit() {
    listeners.forEach(f => { try { f(state); } catch (_) {} });
    const v = { synced: 'ok', saving: 'busy', pending: 'busy', syncing: 'busy', offline: 'warn', locked: 'warn', paused: 'warn', error: 'warn' }[state.status] || '';
    // El puntito de sincronización va en el engranaje de Ajustes (y en el antiguo botón «Tu partida»)
    ['game-btn', 'settings-btn'].forEach(id => { const b = document.getElementById(id); if (b) b.dataset.cloud = v; });
    document.querySelectorAll('.set-row-game').forEach(r => { r.dataset.cloud = v; });
}
export function onCloudChange(f) { listeners.add(f); f(state); return () => listeners.delete(f); }

const localData = () => Object.fromEntries(SYNC_KEYS.map(k => [k, lsGet(k)]));
function summary(d) {
    let inv = {};
    try { inv = JSON.parse(d?.pokesim_data || '{}') || {}; } catch (_) {}
    const owned = inv.owned_cards || {};
    const cards = Object.values(owned).reduce((a, c) => a + (c?.quantity || 0), 0);
    return { wallet: Number(inv.wallet) || 0, cards, distinct: Object.keys(owned).filter(k => owned[k]?.quantity > 0).length, slabs: (inv.psa_cards || []).length };
}
function hasProgress(d) {
    const s = summary(d);
    return !!d?.pokesim_data && (s.cards > 0 || s.slabs > 0 || Math.abs(s.wallet - 50) > 0.01);
}

// ── cambios locales → guardado automático ───────────────────────────
Storage.prototype.setItem = function (k, v) { raw.set.call(this, k, v); if (this === localStorage && SYNC_KEYS.includes(k)) localChanged(); };
Storage.prototype.removeItem = function (k) { raw.remove.call(this, k); if (this === localStorage && SYNC_KEYS.includes(k)) localChanged(); };
function localChanged() {
    if (!armed) return;
    lsSet(DIRTY_KEY, '1');
    schedule();
}
function schedule() {
    if (!armed) return;
    const now = Date.now();
    if (!firstDirtyAt) firstDirtyAt = now;
    clearTimeout(timer);
    timer = setTimeout(() => upload(), Math.max(0, Math.min(DEBOUNCE_MS, firstDirtyAt + MAX_WAIT_MS - now)));
    if (state.status !== 'saving') setStatus(online ? 'pending' : 'offline');
}
window.addEventListener('pagehide', () => { if (armed && lsGet(DIRTY_KEY) === '1') upload(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && armed && lsGet(DIRTY_KEY) === '1') upload(); });

// ── Firebase ─────────────────────────────────────────────────────────
function loadSdk() {
    if (sdkPromise) return sdkPromise;
    setStatus(state.status === 'off' ? 'loading' : state.status);
    sdkPromise = Promise.all([
        import(`${FB}/firebase-app.js`), import(`${FB}/firebase-auth.js`), import(`${FB}/firebase-database.js`)
    ]).then(([A, U, D]) => {
        const app = A.initializeApp(firebaseConfig);
        fb = { A, U, D, app, auth: U.getAuth(app), db: D.getDatabase(app) };
        try { U.useDeviceLanguage?.(fb.auth); } catch (_) {}
        D.onValue(D.ref(fb.db, '.info/connected'), s => {
            online = !!s.val();
            if (!user) return;
            if (!online) { if (armed) setStatus('offline'); return; }
            if (armed && lsGet(DIRTY_KEY) === '1') schedule();
            else if (armed && state.status === 'offline') setStatus('synced');
        });
        U.onAuthStateChanged(fb.auth, u => { if (u) startSession(u); else signedOut(); });
        return fb;
    }).catch(e => {
        console.warn('No se pudo cargar Firebase:', e);
        sdkPromise = null;
        setStatus('error', 'No se pudo conectar con la nube');
        throw e;
    });
    return sdkPromise;
}

export async function signIn() {
    try {
        const { U, auth } = await loadSdk();
        const provider = new U.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        try {
            await U.signInWithPopup(auth, provider);
        } catch (e) {
            if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
                await U.signInWithRedirect(auth, provider);
            } else throw e;
        }
    } catch (e) {
        if (e?.code === 'auth/popup-closed-by-user') return;
        console.warn('Error al iniciar sesión:', e);
        const why = e?.code === 'auth/unauthorized-domain' ? 'este dominio no está autorizado en Firebase'
            : e?.code === 'auth/network-request-failed' ? 'no hay conexión' : (e?.code || 'error desconocido');
        hooks.toast(`No se pudo iniciar sesión: ${why}`, 'warning', 5000);
    }
}

export async function signOutCloud() {
    if (armed && lsGet(DIRTY_KEY) === '1') { try { await upload(); } catch (_) {} }
    stopSession(true);
    setMeta({});
    lsDel(DIRTY_KEY);
    lastSent = {};
    try { await fb?.U.signOut(fb.auth); } catch (_) {}
    hooks.toast('Sesión cerrada. La partida sigue guardada en este dispositivo.', 'info', 4000);
}

function signedOut() {
    stopSession(false);
    user = null;
    state.user = null;
    setStatus('signedout');
}

function stopSession(removeMine) {
    armed = false;
    clearTimeout(timer); timer = null; firstDirtyAt = 0;
    clearInterval(beatTimer); beatTimer = null;
    if (sessUnsub) { sessUnsub(); sessUnsub = null; }
    if (removeMine && fb && user) {
        const { D, db } = fb;
        const r = D.ref(db, `sesiones/${user.uid}`);
        D.get(r).then(s => { if (s.val()?.device === DEVICE) D.remove(r); }).catch(() => {});
    }
    document.querySelector('.cloud-lock')?.remove();
}

async function startSession(u) {
    user = u;
    state.user = { name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' };
    setStatus('syncing');
    const { D, db } = fb;
    let sess;
    try {
        sess = (await D.get(D.ref(db, `sesiones/${u.uid}`))).val();
    } catch (e) {
        // Sin conexión: se juega y se marca para subir cuando vuelva
        armed = true;
        setStatus('offline');
        return;
    }
    if (sess && sess.device !== DEVICE && Date.now() - (sess.beat || 0) < ALIVE_MS) {
        const ok = await askTakeover(sess.deviceName || 'otro dispositivo');
        if (!ok) { armed = false; setStatus('paused', sess.deviceName || ''); return; }
    }
    await claim();
    await reconcile();
}

async function claim() {
    const { D, db } = fb;
    const r = D.ref(db, `sesiones/${user.uid}`);
    const me = { device: DEVICE, deviceName: deviceName(), since: Date.now(), beat: Date.now() };
    await D.set(r, me);
    D.onDisconnect(r).remove();
    clearInterval(beatTimer);
    beatTimer = setInterval(() => { D.update(r, { beat: Date.now() }).catch(() => {}); }, BEAT_MS);
    if (sessUnsub) sessUnsub();
    sessUnsub = D.onValue(r, s => {
        const v = s.val();
        if (v && v.device !== DEVICE) lockHere(v.deviceName || 'otro dispositivo');
    });
}

async function reconcile() {
    const { D, db } = fb;
    setStatus('syncing');
    let cloud;
    try { cloud = (await D.get(D.ref(db, `partidas/${user.uid}`))).val(); }
    catch (e) { armed = true; setStatus('offline'); return; }
    const m = getMeta();
    const dirty = lsGet(DIRTY_KEY) === '1';
    const local = localData();
    const uid = user.uid;

    if (!cloud || !cloud.meta) {                         // la nube está vacía → se sube lo de aquí
        setMeta({ uid, rev: 0 });
        armed = true; lastSent = {};
        return upload(true);
    }
    const cRev = cloud.meta.rev || 0;
    if (m.uid === uid) {
        if (cRev === m.rev) {                           // al día
            armed = true;
            lastSent = Object.fromEntries(SYNC_KEYS.map(k => [k, cloud.data?.[k] ?? null]));
            if (dirty) return upload();
            state.lastSync = cloud.meta.updatedAt || Date.now();
            return setStatus('synced');
        }
        if (cRev > (m.rev || 0) && !dirty) return applyCloud(cloud);   // otro dispositivo avanzó
        return chooseSave(cloud);                                      // los dos cambiaron
    }
    // Primera vez con esta cuenta en este dispositivo
    if (!hasProgress(local)) return applyCloud(cloud);
    const same = SYNC_KEYS.every(k => (cloud.data?.[k] ?? null) === (local[k] ?? null));
    if (same) { setMeta({ uid, rev: cRev }); armed = true; lastSent = { ...local }; state.lastSync = Date.now(); return setStatus('synced'); }
    return chooseSave(cloud);
}

function applyCloud(cloud) {
    SYNC_KEYS.forEach(k => { const v = cloud.data?.[k]; if (v == null) lsDel(k); else lsSet(k, v); });
    setMeta({ uid: user.uid, rev: cloud.meta.rev || 0 });
    lsDel(DIRTY_KEY);
    try { sessionStorage.setItem('pokesim_cloud_loaded', '1'); } catch (_) {}
    location.reload();
}

async function upload(force = false) {
    if (!armed || !fb || !user) return;
    if (uploading) { again = true; return; }
    if (!online) { setStatus('offline'); return; }
    uploading = true; again = false;
    clearTimeout(timer); timer = null;
    setStatus('saving');
    const { D, db } = fb;
    const m = getMeta();
    const now = localData();
    const changed = SYNC_KEYS.filter(k => force || !(k in lastSent) || lastSent[k] !== now[k]);
    try {
        const tx = await D.runTransaction(D.ref(db, `partidas/${user.uid}/meta`), cur => {
            if (cur && (cur.rev || 0) !== (m.rev || 0)) return;          // otro dispositivo guardó antes
            return { rev: (m.rev || 0) + 1, updatedAt: Date.now(), device: DEVICE, deviceName: deviceName() };
        });
        if (!tx.committed) { uploading = false; return reconcile(); }
        const rev = tx.snapshot.val().rev;
        if (changed.length) {
            const upd = {};
            changed.forEach(k => { upd[k] = now[k] ?? null; });
            await D.update(D.ref(db, `partidas/${user.uid}/data`), upd);
        }
        setMeta({ uid: user.uid, rev });
        lastSent = { ...now };
        const still = SYNC_KEYS.some(k => lsGet(k) !== now[k]);
        if (!still) { lsDel(DIRTY_KEY); firstDirtyAt = 0; }
        state.lastSync = Date.now();
        uploading = false;
        setStatus('synced');
        if (again || still) schedule();
    } catch (e) {
        uploading = false;
        console.warn('Error al guardar en la nube:', e);
        setStatus(online ? 'error' : 'offline', 'No se pudo guardar; se reintentará');
        clearTimeout(timer);
        timer = setTimeout(() => upload(), 15000);
    }
}

export async function forceSave() { if (armed) { lsSet(DIRTY_KEY, '1'); return upload(); } }

// ── Ventanas (estilo papel) ─────────────────────────────────────────
function sheet(html, cls = '') {
    document.querySelector('.cloud-overlay')?.remove();
    const ov = document.createElement('div');
    ov.className = `ship-overlay cloud-overlay ${cls}`;
    ov.innerHTML = `<div class="game-sheet cloud-sheet" role="dialog" aria-modal="true"><span class="game-tape" aria-hidden="true"></span>${html}</div>`;
    document.body.appendChild(ov);
    return ov;
}
function sumHtml(s) {
    return `<div class="game-rows"><div><span>Caja</span><b>$${s.wallet.toFixed(2)}</b></div>
        <div><span>Cartas</span><b>${s.cards} <small>(${s.distinct} distintas)</small></b></div>
        <div><span>Slabs PSA</span><b>${s.slabs}</b></div></div>`;
}
function ago(ts) {
    if (!ts) return '';
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return `hace ${s} s`;
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
    return `hace ${Math.round(s / 86400)} días`;
}

function askTakeover(name) {
    return new Promise(res => {
        const ov = sheet(`<span class="game-k">Partida en la nube</span><h2>Ya está abierta</h2>
            <p>Tu partida está abierta ahora mismo en <b>${esc(name)}</b>. Solo puede jugarse en un sitio a la vez.</p>
            <p class="game-note">Si sigues aquí, en el otro dispositivo se pausará y te avisará.</p>
            <button type="button" class="game-close c-yes">Seguir aquí</button>
            <button type="button" class="game-new c-no">Ahora no (jugar sin sincronizar)</button>`);
        ov.querySelector('.c-yes').onclick = () => { ov.remove(); res(true); };
        ov.querySelector('.c-no').onclick = () => { ov.remove(); res(false); };
    });
}

function chooseSave(cloud) {
    const local = summary(localData());
    let remote = summary(cloud.data || {});
    const when = ago(cloud.meta?.updatedAt);
    const ov = sheet(`<span class="game-k">Partida en la nube</span><h2>¿Qué partida quieres?</h2>
        <p>Hay una partida en este dispositivo y otra distinta guardada en tu cuenta. Elige cuál conservar; la otra se sustituirá.</p>
        <div class="cloud-choice">
          <button type="button" class="cloud-opt c-cloud"><span class="cloud-opt-k">En la nube</span><small>${esc(cloud.meta?.deviceName || '')}${when ? ' · ' + when : ''}</small>${sumHtml(remote)}</button>
          <button type="button" class="cloud-opt c-local"><span class="cloud-opt-k">En este dispositivo</span><small>${esc(deviceName())}</small>${sumHtml(local)}</button>
        </div>`, 'cloud-choose');
    ov.querySelector('.c-cloud').onclick = () => { ov.remove(); applyCloud(cloud); };
    ov.querySelector('.c-local').onclick = () => {
        ov.remove();
        setMeta({ uid: user.uid, rev: cloud.meta.rev || 0 });
        armed = true; lastSent = {};
        upload(true);
    };
}

function lockHere(name) {
    armed = false;
    clearTimeout(timer); timer = null;
    clearInterval(beatTimer); beatTimer = null;
    if (sessUnsub) { sessUnsub(); sessUnsub = null; }
    setStatus('locked', name);
    document.querySelector('.cloud-lock')?.remove();
    const ov = document.createElement('div');
    ov.className = 'ship-overlay cloud-overlay cloud-lock';
    ov.innerHTML = `<div class="game-sheet cloud-sheet" role="dialog" aria-modal="true"><span class="game-tape" aria-hidden="true"></span>
        <span class="game-stamp" aria-hidden="true">En pausa</span>
        <h2>Partida abierta en otro sitio</h2>
        <p>Has abierto tu partida en <b>${esc(name)}</b>. Aquí queda en pausa para que no se mezclen los cambios.</p>
        <button type="button" class="game-close c-take">Jugar aquí</button>
        <p class="game-note">Al pulsar, se cargará la última partida guardada y el otro dispositivo pasará a pausa.</p></div>`;
    document.body.appendChild(ov);
    ov.querySelector('.c-take').onclick = async () => {
        ov.querySelector('.c-take').disabled = true;
        try { await claim(); await reconcile(); ov.remove(); }
        catch (_) { ov.querySelector('.c-take').disabled = false; hooks.toast('No hay conexión, inténtalo de nuevo', 'warning'); }
    };
}

// ── Bloque «Partida en la nube» dentro de Tu partida ────────────────
export function renderCloudBlock(el) {
    if (!el) return;
    if (!sdkPromise) loadSdk().catch(() => {});
    const paint = s => {
        if (!el.isConnected) return unsub();
        if (!s.user) {
            const busy = s.status === 'loading' || s.status === 'syncing';
            el.innerHTML = `<div class="cloud-box">
                <span class="cloud-k">Partida en la nube</span>
                <p>Entra con tu cuenta de Google para tener la <b>misma partida</b> en el móvil y en el ordenador.</p>
                <button type="button" class="cloud-google" ${busy ? 'disabled' : ''}>
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                  ${busy ? 'Conectando…' : 'Entrar con Google'}</button>
                ${s.status === 'error' ? `<p class="cloud-err">${esc(s.msg || 'No se pudo conectar con la nube')}</p>` : ''}
              </div>`;
            el.querySelector('.cloud-google').onclick = () => signIn();
            return;
        }
        const txt = {
            synced: `Guardado en la nube ${ago(s.lastSync)} ✓`, saving: 'Guardando…', pending: 'Cambios pendientes de guardar…',
            syncing: 'Sincronizando…', offline: 'Sin conexión · se guardará al volver', error: s.msg || 'Error al guardar',
            paused: `En pausa · abierta en ${s.msg || 'otro dispositivo'}`, locked: `En pausa · abierta en ${s.msg || 'otro dispositivo'}`, loading: 'Conectando…'
        }[s.status] || '';
        const dot = { synced: 'ok', saving: 'busy', pending: 'busy', syncing: 'busy', loading: 'busy' }[s.status] || 'warn';
        el.innerHTML = `<div class="cloud-box is-in">
            <div class="cloud-user">${s.user.photo ? `<img src="${esc(s.user.photo)}" alt="" referrerpolicy="no-referrer">` : ''}<div><b>${esc(s.user.name || 'Tu cuenta')}</b><small>${esc(s.user.email)}</small></div></div>
            <div class="cloud-status"><span class="cloud-dot ${dot}"></span><span>${esc(txt)}</span></div>
            <div class="cloud-actions">
              <button type="button" class="cloud-out">Cerrar sesión</button>
              ${s.status === 'paused' ? '<button type="button" class="cloud-take">Jugar aquí</button>' : ''}
              ${['pending', 'error', 'offline'].includes(s.status) ? '<button type="button" class="cloud-save">Guardar ahora</button>' : ''}
            </div></div>`;
        // Siempre se pregunta antes: el botón puede quedar bajo el dedo justo cuando termina de guardar
        el.querySelector('.cloud-out').onclick = async () => {
            const pending = lsGet(DIRTY_KEY) === '1';
            const ok = hooks.ask ? await hooks.ask({
                k: 'Partida en la nube', title: '¿Cerrar sesión?',
                text: (pending ? 'Antes de salir se intentará guardar en la nube lo que falta. ' : '') +
                    'Tu partida se queda en este dispositivo y en tu cuenta. Para volver a sincronizar tendrás que entrar otra vez con Google.',
                ok: 'Sí, cerrar sesión', cancel: 'No, seguir conectado', danger: true,
            }) : true;
            if (ok) signOutCloud();
        };
        el.querySelector('.cloud-save')?.addEventListener('click', () => forceSave());
        el.querySelector('.cloud-take')?.addEventListener('click', async () => { await claim(); await reconcile(); });
    };
    const unsub = onCloudChange(paint);
    const tick = setInterval(() => { if (!el.isConnected) { clearInterval(tick); unsub(); } else if (state.status === 'synced') paint(state); }, 10000);
}

// ── Arranque ─────────────────────────────────────────────────────────
export function initCloud(h = {}) {
    hooks = { ...hooks, ...h };
    // Si ya se entró alguna vez en este dispositivo, se conecta solo al abrir la web
    if (getMeta().uid) loadSdk().catch(() => {});
    else setStatus('signedout');
    try {
        if (sessionStorage.getItem('pokesim_cloud_loaded')) {
            sessionStorage.removeItem('pokesim_cloud_loaded');
            setTimeout(() => hooks.toast('Partida cargada desde la nube', 'success', 3500), 1200);
        }
    } catch (_) {}
}
