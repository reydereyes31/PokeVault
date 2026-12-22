// js/main.js

window.onerror = function(msg, url, lineNo, columnNo, error) {
    console.error('ERROR GLOBAL:', msg, 'en línea:', lineNo);
    return false;
};

import { PRECIOS_VG } from './data/precios-vg.js';
import { setGodPriceFn, packSizeOf, setOfCardId, getPackPrice, generatePack, getPackOdds, boxAvailable, getBoxPrice, generateBoosterBox, getBoxGuarantees, packMeets, cardTier, BOX_PACKS, BOX_DISCOUNT } from './data/pack-prices.js';
import { FRASES } from './frases.js';
import { fixedPrice, fetchSetData, fetchAllSets, fetchPromoSets, fetchCardById, fetchTcgdexPrice, getCachedExternalPrice, resolveCardPrice, getBestPrice, ensurePrices, refreshCardPrices } from './api.js';
import { openBooster } from './booster.js';
import { initCloud, renderCloudBlock } from './cloud.js';
import { updateWallet, addCardToInventory as invAddCard, getInventoryData, sellCard as invSellCard, saveInventoryData, gradeCard } from './inventory.js';
import { initLogros, achEvent, achPack, achCheck, openLogros, recentLogros, logrosGot, LOGROS_TOTAL } from './logros.js';
setGodPriceFn(c => getBestPrice(c));   // 1.72.2 · el God Pack son las cartas más caras de la colección
// Todo lo que entra y sale del álbum pasa por aquí para que cuente en el Libro de logros
function addCardToInventory(cardId, price) {
    invAddCard(cardId, price);
    // Colección protegida: la primera copia de una carta nueva se bloquea sola
    try {
        const d = getInventoryData();
        const it = d.owned_cards?.[cardId];
        if (it && !it.locked && (it.quantity || 0) === 1 && d.protected_sets?.[setOfCardId(cardId)]) { it.locked = true; saveInventoryData(d); }
    } catch (_) {}
    try { achEvent('card', { id: cardId }); } catch (_) {}
}
// ── Candado ──
// Cartas del álbum: el candado protege 1 copia (las repetidas se pueden vender o gradear).
// Slabs VG: cada slab se bloquea por separado (no se subasta; regradear sí se puede).
const LOCK_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
function lockedCopies(id) { return getInventoryData().owned_cards?.[id]?.locked ? 1 : 0; }
// El mejor slab que tienes de una carta (la nota más alta; a igual nota, el Black Label)
function psaBestOf(id) {
    let best = null;
    (getInventoryData().psa_cards || []).forEach(sl => {
        if (sl?.cardId !== id) return;
        const black = !!(sl.black && sl.grade >= 10);
        if (!best || sl.grade > best.grade || (sl.grade === best.grade && black && !best.black)) best = { grade: sl.grade, black };
    });
    return best;
}
function freeCopies(id) {
    const it = getInventoryData().owned_cards?.[id];
    return it ? Math.max(0, (it.quantity || 0) - (it.locked ? 1 : 0)) : 0;
}
// 1.91.1 · Vender al momento (álbum, venta rápida, repetidas…) es venderle al mayorista: paga el 60 % del mercado.
// Para cobrar el precio entero (o más), la vitrina de la tienda o un cliente en el mostrador.
var WS_PCT = 0.6;
function ws(p) { return Math.round((Number(p) || 0) * WS_PCT * 100) / 100; }
function sellCard(cardId, price, qty = 1) {
    if (qty > freeCopies(cardId)) { showToast('🔒 Esa carta está bloqueada: desbloquéala para venderla', 'warning', 3500); return false; }
    const ok = invSellCard(cardId, price, qty);
    if (ok) { try { achEvent('sale', { id: cardId, price, qty, left: getInventoryData().owned_cards?.[cardId]?.quantity || 0 }); } catch (_) {} }
    return ok;
}

// ── Versión de la app ── súbela en cada cambio publicado, en los 3 sitios a la vez:
//    aquí, en index.html (#app-version, data-version y texto) y en sw.js (CACHE).
var APP_VERSION = '1.94.9';
(function showAppVersion() {
    const el = document.getElementById('app-version');
    if (!el) return;
    el.textContent = 'v' + APP_VERSION;
    // Si la página y el código no son de la misma versión, el navegador ha mezclado
    // archivos viejos y nuevos: lo marcamos en rojo para saber que hay que recargar.
    if (el.dataset.version && el.dataset.version !== APP_VERSION) {
        el.classList.add('is-stale');
        el.title = `Versión mezclada (página ${el.dataset.version}, código ${APP_VERSION}): recarga la página`;
    } else {
        el.title = `PokeVault versión ${APP_VERSION}`;
    }
})();

const packContainer = document.getElementById('pack-container');
const openBtn = document.getElementById('open-button');
const setSelector = document.getElementById('set-selector');

const balanceDisplay = document.getElementById('balance');
const modalOverlay = document.getElementById('modal-overlay');
const zoomedCard   = document.getElementById('zoomed-card');
const shopScreen   = document.getElementById('shop-screen');

let currentPackPrice = 5.00;
let currentSetData = null;
let currentSetInfo = null;   // datos del set elegido (nombre, logo) para la pantalla de espera
// Álbum: puede enseñar una colección distinta de la del Expositor (elegida en la Estantería)
let albumSetId = null;        // null = sigue a la colección del Expositor
let albumSetCards = null;
let albumMode = 'binder';     // 'binder' (carpeta por páginas) | 'grid' (cuadrícula con filtros)
try { albumMode = localStorage.getItem('pokesim_album_mode') || 'binder'; } catch (e) {}
let binderSpread = 0;         // página (o doble página) de la carpeta
let shelfShowAll = false;     // Estantería: solo empezadas / todas
let shelfState = { sort: 'pct', hideDone: false, era: 'all', q: '' };   // filtros de la Estantería
try { Object.assign(shelfState, JSON.parse(localStorage.getItem('pokesim_shelf') || '{}')); } catch (e) {}
let psaGradeFilter = 'all';   // Cámara de gradeos: filtro por nota
const getAlbumCards = () => {
    const src = albumSetId ? albumSetCards : currentSetData;
    if (!src) return null;
    return Array.isArray(src) ? src : (src.data || []);
};
// «Ver más valiosas»: la Carpeta enseña tus 50 cartas más caras (de todas las colecciones)
// en vez de la colección abierta, hasta que vuelvas a la colección o abras otra.
let albumTop = false;
let albumShow = 'all';
let albumSort = 'number';   // orden de la cuadrícula: number | price-desc | price-asc | name | rarity   // filtro de la carpeta: all | owned | missing | dupes
let albumGlobal = null;   // { term, cards } — resultados de la búsqueda Mundial
// albumTop: false | 'top' (50 más valiosas) | 'recent' (últimas que entraron) | 'promos' (todas las promos)
function topValuableCards() {
    const owned = getInventoryData().owned_cards || {};
    const byId = new Map();
    if (albumTop === 'promos') {
        const addP = c => { if (c?.id && !byId.has(c.id) && isPromoCard(c)) byId.set(c.id, c); };
        Object.keys(localStorage).forEach(key => { if (key.startsWith('set_cache_')) try { (JSON.parse(localStorage.getItem(key)) || []).forEach(addP); } catch (_) {} });
        return [...byId.values()];
    }
    const add = c => { if (c?.id && (owned[c.id]?.quantity || 0) > 0 && !byId.has(c.id)) byId.set(c.id, c); };
    [currentSetData, albumSetCards].forEach(src => { if (src) (Array.isArray(src) ? src : (src.data || [])).forEach(add); });
    Object.keys(localStorage).forEach(key => {
        if (!key.startsWith('set_cache_')) return;
        try { (JSON.parse(localStorage.getItem(key)) || []).forEach(add); } catch (_) {}
    });
    if (albumTop === 'recent') {
        // Por orden de entrada: la hora de la última copia (desde la 1.93.4) y, si no la hay, el orden en que entró
        const pos = new Map(Object.keys(owned).map((id, i) => [id, i]));
        return [...byId.values()]
            .sort((a, b) => ((owned[b.id]?.at || 0) - (owned[a.id]?.at || 0)) || ((pos.get(b.id) || 0) - (pos.get(a.id) || 0)))
            .slice(0, 50);
    }
    return [...byId.values()]
        .sort((a, b) => (owned[b.id]?.lastPrice || 0) - (owned[a.id]?.lastPrice || 0))
        .slice(0, 50);
}
const getViewCards = () => (albumTop ? topValuableCards() : albumGlobal ? albumGlobal.cards : getAlbumCards());
const inSpecialView = () => albumTop || !!albumGlobal;
var ALB_SPECIAL_BTNS = [['view-valuable-btn', 'top', 'Top 50 cartas más valiosas'], ['view-recent-btn', 'recent', 'Últimas 50 que entraron'], ['view-promos-btn', 'promos', '★ Promos (no salen en sobres)']];
function syncValuableBtn() {
    ALB_SPECIAL_BTNS.forEach(([id, mode, label]) => {
        const b = document.getElementById(id);
        if (!b) return;
        const on = mode === 'top' ? (albumTop === 'top' || !!albumGlobal) : albumTop === mode;
        b.classList.toggle('is-on', on);
        const t = b.querySelector('span') || b;
        t.textContent = on ? '← Volver a la colección' : label;
    });
}
// ═══════════════════════════════════════════════════════════════════
//  IMÁGENES SIN «SALTOS»: precarga + espera corta + recuerdo entre sesiones
// ═══════════════════════════════════════════════════════════════════
// Una imagen está «lista» cuando ya se ha descargado y decodificado: así al pintarla
// aparece de golpe y entera, sin pasar antes por el icono.
const _imgOk = new Set();
const _imgWait = new Map();
function preloadImg(url) {
    if (!url) return Promise.resolve(false);
    if (_imgOk.has(url)) return Promise.resolve(true);
    if (_imgWait.has(url)) return _imgWait.get(url);
    const p = new Promise(res => {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => Promise.resolve(im.decode ? im.decode().catch(() => {}) : null).then(() => { _imgOk.add(url); res(true); });
        im.onerror = () => { _imgWait.delete(url); res(false); };
        im.src = url;
    });
    _imgWait.set(url, p);
    return p;
}
// Espera como mucho `ms`; si no llega, devuelve `fallback` (el juego nunca se queda colgado)
const raceMs = (p, ms, fallback = null) => Promise.race([p, new Promise(r => setTimeout(() => r(fallback), ms))]);
const ART_WAIT_MS = 2000;

// ── Portadas de los sobres (assets/img/sobres/<id>.webp, <id>-2.webp… hasta 6) ──────
// La lista de portadas de cada colección se recuerda (localStorage) para no tener que
// buscarlas cada vez; se vuelve a comprobar por detrás una vez por sesión.
const ART_KEY = 'pokesim_art_v1';
let _artLS = {};
try { _artLS = JSON.parse(localStorage.getItem(ART_KEY) || '{}') || {}; } catch (_) { _artLS = {}; }
const _artMem = new Map();        // id → [urls] ya comprobado en esta sesión
const _artProbe = new Map();      // id → Promise de la comprobación en curso
function probePackArt(setId) {
    if (_artProbe.has(setId)) return _artProbe.get(setId);
    const p = (async () => {
        // Se preguntan TODAS las portadas a la vez (antes era una detrás de otra)
        const names = Array.from({ length: 6 }, (_, i) => `assets/img/sobres/${i ? `${setId}-${i + 1}` : setId}`);
        const tries = await Promise.all(names.map(async n => {
            const webp = `${n}.webp`, png = `${n}.png`;
            const [w, pg] = await Promise.all([preloadImg(webp), preloadImg(png)]);
            return w ? webp : pg ? png : null;
        }));
        const urls = [];
        for (const u of tries) { if (!u) break; urls.push(u); }   // hasta el primer hueco
        _artMem.set(setId, urls);
        _artLS[setId] = urls;
        try { localStorage.setItem(ART_KEY, JSON.stringify(_artLS)); } catch (_) {}
        return urls;
    })();
    _artProbe.set(setId, p);
    return p;
}
// Lista de portadas: la recordada (al instante) o la comprobada
function packArtList(setId) {
    if (!setId) return Promise.resolve([]);
    if (_artMem.has(setId)) return Promise.resolve(_artMem.get(setId));
    const remembered = _artLS[setId];
    const fresh = probePackArt(setId);   // por detrás: así se notan las portadas nuevas que subas
    return Array.isArray(remembered) ? Promise.resolve(remembered) : fresh;
}
const packArtKnown = setId => (_artMem.has(setId) ? _artMem.get(setId) : (Array.isArray(_artLS[setId]) ? _artLS[setId] : null));
// Deja descargadas por adelantado las portadas de una colección
function warmPackArt(setId) { packArtList(setId).then(l => l.forEach(preloadImg)).catch(() => {}); }

// ── Imágenes de las cajas (assets/img/cajas/<id>.webp = tapa; -frente / -lado opcionales) ──
// Del dibujo de la tapa se saca su color principal para pintar el interior y los lados.
const BOXART_KEY = 'pokesim_boxart_v1';
let _boxLS = {};
try { _boxLS = JSON.parse(localStorage.getItem(BOXART_KEY) || '{}') || {}; } catch (_) { _boxLS = {}; }
const _boxMem = new Map(), _boxProbe = new Map();
async function _firstOk(base) {
    const [w, p] = await Promise.all([preloadImg(`${base}.webp`), preloadImg(`${base}.png`)]);
    return w ? `${base}.webp` : p ? `${base}.png` : null;
}
function _artColor(url) {
    return new Promise(res => {
        const im = new Image();
        im.onload = () => {
            try {
                const c = document.createElement('canvas'); c.width = 24; c.height = 24;
                const g = c.getContext('2d'); g.drawImage(im, 0, 0, 24, 24);
                const d = g.getImageData(0, 0, 24, 24).data;
                // Media ponderada por saturación: así gana el color «de la caja», no el gris o el blanco
                let r = 0, gg = 0, b = 0, w = 0;
                for (let i = 0; i < d.length; i += 4) {
                    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
                    const k = 0.15 + (mx - mn) / 255;
                    r += d[i] * k; gg += d[i + 1] * k; b += d[i + 2] * k; w += k;
                }
                res([Math.round(r / w), Math.round(gg / w), Math.round(b / w)]);
            } catch (_) { res(null); }
        };
        im.onerror = () => res(null);
        im.src = url;
    });
}
function probeBoxArt(setId) {
    if (_boxProbe.has(setId)) return _boxProbe.get(setId);
    const p = (async () => {
        const base = `assets/img/cajas/${setId}`;
        const [top, front, side] = await Promise.all([_firstOk(base), _firstOk(`${base}-frente`), _firstOk(`${base}-lado`)]);
        const art = top ? { top, front, side, color: await _artColor(top) } : null;
        _boxMem.set(setId, art);
        _boxLS[setId] = art;
        try { localStorage.setItem(BOXART_KEY, JSON.stringify(_boxLS)); } catch (_) {}
        return art;
    })();
    _boxProbe.set(setId, p);
    return p;
}
function boxArtFor(setId) {
    if (!setId) return Promise.resolve(null);
    if (_boxMem.has(setId)) return Promise.resolve(_boxMem.get(setId));
    const fresh = probeBoxArt(setId);
    return setId in _boxLS ? Promise.resolve(_boxLS[setId]) : fresh;
}
// Pone en un elemento las variables de color de la caja (--bxc: color · --bxd: oscuro · --bxl: claro)
function applyBoxColor(el, rgb) {
    if (!el || !rgb) return;
    const [r, g, b] = rgb, f = (k) => rgb.map(v => Math.round(v * k));
    el.style.setProperty('--bxc', `rgb(${r},${g},${b})`);
    el.style.setProperty('--bxd', `rgb(${f(0.42).join(',')})`);
    el.style.setProperty('--bxm', `rgb(${f(0.8).join(',')})`);
    el.style.setProperty('--bxl', `rgb(${rgb.map(v => Math.round(v + (255 - v) * 0.35)).join(',')})`);
}
// Espera la imagen de la caja sin «saltos» (como las portadas de los sobres)
function withBoxArt(el, setId, apply) {
    const run = art => { if (art) apply(art); el.classList.remove('art-pending'); };
    const fromMem = _boxMem.has(setId);
    const known = fromMem ? _boxMem.get(setId) : (setId in _boxLS ? _boxLS[setId] : undefined);
    // Lo recordado de otra visita se usa al momento, pero se comprueba por detrás: si has añadido
    // o cambiado imágenes (p. ej. el frente), se ponen en cuanto se confirman.
    if (!fromMem && known !== undefined) {
        probeBoxArt(setId).then(async fresh => {
            if (!fresh || JSON.stringify(fresh) === JSON.stringify(known) || !el.isConnected) return;
            await Promise.all([fresh.top, fresh.front, fresh.side].filter(Boolean).map(preloadImg));
            if (el.isConnected) apply(fresh);
        }).catch(() => {});
    }
    if (known === null) return;
    if (known && _imgOk.has(known.top)) { apply(known); return; }
    el.classList.add('art-pending');
    raceMs((async () => { const a = known || await boxArtFor(setId); if (!a) return null; await Promise.all([a.top, a.front, a.side].filter(Boolean).map(preloadImg)); return a; })(), ART_WAIT_MS + 500, null).then(run);
}

// Portada que debe usar el próximo sobre abierto (la del sobre que pulsaste en la caja)
let forcedPackArt = null;
// Número «aleatorio» fijo para un texto (así cada sobre de la caja conserva su portada)
const strHash = t => { let h = 2166136261; for (const ch of String(t)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const pickOf = list => list[Math.floor(Math.random() * list.length)];

// Pone la portada en un sobre SIN que se vea el icono antes:
//  · si ya está descargada → se pinta al momento;
//  · si no → el sobre se queda en «Preparando sobre…» hasta que llega (máx. 2 s);
//  · si no hay portada o tarda demasiado → se enseña el logo de siempre, y ya no cambia.
function addPackArt(el, setId, { forced = null, apply = null } = {}) {
    if (!el || !setId) return;
    const put = apply || (url => {
        const im = new Image();
        im.className = 'pack-art';
        im.alt = '';
        im.src = url;
        el.classList.add('has-art');
        el.prepend(im);
    });
    const known = packArtKnown(setId);
    if (known && !known.length && !forced) return;                     // sin portada: logo, sin esperas
    if (known && known.length) {
        const url = forced || pickOf(known);
        if (_imgOk.has(url)) { put(url); return; }
    }
    el.classList.add('art-pending');
    raceMs((async () => {
        const list = forced ? [forced] : (known || await packArtList(setId));
        if (!list.length) return null;
        const url = forced || pickOf(list);
        return (await preloadImg(url)) ? url : null;
    })(), ART_WAIT_MS, null).then(url => {
        if (url) put(url);
        el.classList.remove('art-pending');
    });
}
let currentPackProfit = 0;
// Cartas que trae un sobre de la colección abierta (11, 10, 9… o 2-7 en los especiales)
const packN = () => packSizeOf(currentSetInfo?.id || localStorage.getItem('pokesim_last_set') || '');
const cartasTxt = n => `${n} carta${n === 1 ? '' : 's'}`;
let packHistory = []; // historial de los últimos sobres abiertos

// --- AUTO-REVEAL & SPACEBAR ---
let autoRevealActive = false;   // toggle del botón
let autoRevealTimeout = null;   // referencia al timeout actual para cancelarlo
let flipNextCard = null;        // función que expone renderPack al exterior

// --- SELECCIÓN MÚLTIPLE ---
let multiSelectMode   = null;  // 'grade' | 'auction' | null
let selectedCardIds   = new Set(); // IDs de cartas normales seleccionadas para gradear
let selectedSellIds   = new Set(); // IDs de cartas normales seleccionadas para vender
let sellKeepOne       = false;     // venta múltiple: quedarse con 1 copia de cada
let selectedPSAIdxs   = new Set(); // índices de slabs VG seleccionadas para subasta
let selectedRegradeIdxs = new Set(); // índices de slabs VG para regrade múltiple

// Elementos del Álbum
const viewAlbumBtn = document.getElementById('view-album-btn');
const backToGameBtn = document.getElementById('back-to-game');
const albumScreen = document.getElementById('album-screen');
const albumGrid = document.getElementById('album-grid');
const collectionProgress = document.getElementById('collection-progress');
const viewValuableBtn = document.getElementById('view-valuable-btn'); // Botón Top 50

const orderSelector = document.getElementById('order-selector'); // Nuevo
const albumSearch = document.getElementById('album-search');
const globalSearchBtn = document.getElementById('global-search-btn');

const globalSearchCache = new Map();   // término → cartas (durante la sesión)
let globalSearchSeq = 0;
const gsForm = document.getElementById('alb-gs');
const gsInput = document.getElementById('alb-gs-input');
gsForm?.addEventListener('submit', e => e.preventDefault());
document.getElementById('alb-gs-toggle')?.addEventListener('click', () => {
    gsForm.hidden = !gsForm.hidden;
    document.getElementById('alb-gs-toggle').classList.toggle('is-on', !gsForm.hidden);
    if (!gsForm.hidden) gsInput.focus();
});
globalSearchBtn.addEventListener('click', async e => {
    e.preventDefault();
    const term = (gsInput?.value || '').trim();
    if (term.length < 3) {
        showToast('Escribe al menos 3 letras para buscar en todas las colecciones.', 'warning');
        return;
    }

    albumTop = false;
    albumGlobal = null;
    syncValuableBtn();
    document.getElementById('binder-wrap')?.remove();
    albumGrid.innerHTML = '<p class="global-search-hint" style="grid-column: 1/-1; text-align: center;">Buscando en todas las colecciones…</p>';

    const key = term.toLowerCase();
    if (globalSearchCache.has(key)) { renderGlobalResults(globalSearchCache.get(key)); return; }
    const mySearch = ++globalSearchSeq;
    globalSearchBtn.disabled = true;
    try {
        // La API de cartas falla a menudo a la primera (error 500 al azar): se reintenta
        // varias veces con una pequeña espera antes de dar la búsqueda por perdida.
        const url = `https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(`name:"${term.replace(/"/g, '')}"`)}&orderBy=releaseDate`;
        const MAX_TRIES = 8;
        let cards = null, lastErr = null;
        for (let i = 0; i < MAX_TRIES && !cards; i++) {
            if (mySearch !== globalSearchSeq) return;   // empezó otra búsqueda
            if (i > 0) {
                const hint = albumGrid.querySelector('.global-search-hint');
                if (hint) hint.textContent = `La base de datos va lenta… reintentando (${i + 1}/${MAX_TRIES})`;
                await new Promise(r => setTimeout(r, 400 * i));
            }
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 25000);
            try {
                const res = await fetch(url, {
                    headers: { 'X-Api-Key': '87c51e43d0ad030821add2c09bc0768628d9747e94c04ce419eea3d2a4741532' },
                    signal: ctrl.signal,
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const json = await res.json();
                cards = Array.isArray(json?.data) ? json.data : [];
            } catch (err) {
                lastErr = err;
            } finally {
                clearTimeout(timer);
            }
        }
        if (mySearch !== globalSearchSeq) return;
        if (!cards) throw lastErr || new Error('sin respuesta');
        globalSearchCache.set(key, cards);
        renderGlobalResults(cards);
    } catch (error) {
        console.error("Error en búsqueda global:", error);
        albumGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center;">La base de datos de cartas no responde ahora mismo. Prueba otra vez en un minuto.</p>';
    } finally {
        if (mySearch === globalSearchSeq) globalSearchBtn.disabled = false;
    }
});

// Resultados «Mundial»: se ven en la Carpeta como una colección más (Páginas o Cuadrícula,
// selección para VG, vender duplicados…) hasta que vuelvas a la colección.
function renderGlobalResults(cards) {
    albumGlobal = { term: (gsInput?.value || '').trim(), cards: cards || [] };
    albumTop = false;
    activeAlbum = 'normal';
    binderSpread = 0;
    multiSelectMode = null; selectedCardIds.clear();
    document.getElementById('multi-grade-panel')?.remove();
    renderAlbum();
}

// ── Volumen (se guarda en el navegador) ──
var AUDIO_KEY = 'pokesim_audio';
var audioPrefs = (() => {
    const d = { sfx: 0.7, music: 0.35, sfxMute: false, musicMute: false };
    try { return Object.assign(d, JSON.parse(localStorage.getItem(AUDIO_KEY) || '{}')); } catch (_) { return d; }
})();
function saveAudioPrefs() { try { localStorage.setItem(AUDIO_KEY, JSON.stringify(audioPrefs)); } catch (_) {} }
function sfxVol() { return audioPrefs.sfxMute ? 0 : audioPrefs.sfx; }
function musicVol() { return audioPrefs.musicMute ? 0 : audioPrefs.music; }

const sfx = {
    flip:  new Audio('assets/sounds/flip.mp3'),
    hit:   new Audio('assets/sounds/hit.mp3'),
    rare:  new Audio('assets/sounds/rare_hit.mp3'),
    epic:  new Audio('assets/sounds/legendary_hit.mp3'),
    place: new Audio('assets/sounds/place.mp3'),

    // Desbloquea el contexto de audio con la primera interacción del usuario.
    // Los navegadores modernos bloquean audio hasta que hay un gesto humano.
    _unlocked: false,
    unlock() {
        if (this._unlocked) return;
        // Reproducimos todos los audios en volumen 0 para "despertar" el contexto
        Object.values(this).forEach(v => {
            if (v instanceof Audio) {
                const s = v.cloneNode();
                s.volume = 0;
                s.play().catch(() => {});
            }
        });
        this._unlocked = true;
    },

    // «Ring ring» de teléfono antiguo (dos ráfagas de dos tonos; se genera, no es un mp3)
    playRing() {
        if (!sfxVol()) return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            this._ctx = this._ctx || new Ctx();
            const ctx = this._ctx;
            if (ctx.state === 'suspended') ctx.resume();
            const t0 = ctx.currentTime, vol = 0.07 * sfxVol();
            [0, 0.55].forEach(st => {
                [440, 480].forEach(f => {
                    const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
                    o.type = 'sine'; o.frequency.value = f;
                    lfo.frequency.value = 22; lg.gain.value = vol * 0.6;
                    lfo.connect(lg); lg.connect(g.gain);
                    g.gain.setValueAtTime(0, t0 + st);
                    g.gain.linearRampToValueAtTime(vol, t0 + st + 0.02);
                    g.gain.setValueAtTime(vol, t0 + st + 0.38);
                    g.gain.linearRampToValueAtTime(0, t0 + st + 0.42);
                    o.connect(g); g.connect(ctx.destination);
                    o.start(t0 + st); lfo.start(t0 + st); o.stop(t0 + st + 0.45); lfo.stop(t0 + st + 0.45);
                });
            });
        } catch (_) {}
    },
    // «Tilín» suave de dos notas para una carta NUEVA sin valor (se genera, no es un mp3)
    _ctx: null,
    playNew() {
        if (!sfxVol()) return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            this._ctx = this._ctx || new Ctx();
            const ctx = this._ctx;
            if (ctx.state === 'suspended') ctx.resume();
            const t0 = ctx.currentTime;
            [[1318.5, 0], [1975.5, 0.09]].forEach(([f, d]) => {
                const o = ctx.createOscillator(), g = ctx.createGain();
                o.type = 'sine';
                o.frequency.value = f;
                g.gain.setValueAtTime(0, t0 + d);
                g.gain.linearRampToValueAtTime(0.1 * sfxVol() + 0.0001, t0 + d + 0.015);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.45);
                o.connect(g).connect(ctx.destination);
                o.start(t0 + d);
                o.stop(t0 + d + 0.5);
            });
        } catch (_) {}
    },

    play(sound) {
        const v = sfxVol();
        if (this[sound] && v > 0) {
            const s = this[sound].cloneNode();
            s.volume = Math.min(1, 0.85 * v);
            s.play().catch(e => console.warn("Audio bloqueado:", e));
        }
    }
};

// ── Música de fondo ──
// Pon tus canciones en assets/music/ con estos nombres: musica-1.mp3, musica-2.mp3, musica-3.mp3…
// Suenan en orden ALEATORIO (como un mazo barajado: no se repite ninguna hasta que suenan todas,
// y al empezar no repite la última que sonó). Si no hay ninguna, no pasa nada.
var music = {
    el: null, n: 1, found: 0, missing: false, started: false, count: 0, deck: [],
    src(n) { return `assets/music/musica-${n}.mp3`; },
    _ls(k, v) { try { if (v === undefined) return +localStorage.getItem(k) || 0; localStorage.setItem(k, String(v)); } catch (_) { return 0; } },
    // Cuenta las pistas que hay (musica-1, musica-2… hasta que falte una)
    async probe() {
        let n = 0;
        try {
            for (let i = 1; i <= 60; i++) {
                const r = await fetch(this.src(i), { method: 'HEAD', cache: 'no-store' });
                if (!r.ok) break;
                n = i;
            }
        } catch (_) { return -1; }
        return n;
    },
    shuffle() {
        const a = Array.from({ length: this.count }, (_, i) => i + 1);
        for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
        const last = this.n || this._ls('pv_music_last');
        if (a.length > 1 && a[0] === last) { const k = 1 + Math.floor(Math.random() * (a.length - 1)); [a[0], a[k]] = [a[k], a[0]]; }
        this.deck = a;
    },
    next() {
        if (this.count <= 0) return this.load(this.n + 1);   // no sabemos cuántas hay: en orden
        if (!this.deck.length) this.shuffle();
        this.load(this.deck.shift());
    },
    load(n) {
        this.n = n;
        if (!this.el) {
            this.el = new Audio();
            this.el.preload = 'auto';
            this.el.addEventListener('ended', () => this.next());
            this.el.addEventListener('error', () => {
                if (this.count > 0) {
                    // Esa pista ya no está: la quitamos de la cuenta y seguimos con otra
                    this.deck = this.deck.filter(x => x < this.n);
                    this.count = Math.min(this.count, this.n - 1);
                    this._ls('pv_music_count', this.count);
                    if (this.count > 0) return this.next();
                }
                if (this.n === 1) { this.missing = true; updateSoundUI(); return; }
                this.load(1);
            });
            this.el.addEventListener('playing', () => { this.found = Math.max(this.found, this.n); this.missing = false; this._ls('pv_music_last', this.n); updateSoundUI(); });
        }
        this.el.src = this.src(n);
        this.el.volume = musicVol();
        if (musicVol() > 0 && !document.hidden) this.el.play().catch(() => {});
    },
    start() {
        if (this.started || musicVol() <= 0) return;
        this.started = true;
        this.n = 0;
        const known = this._ls('pv_music_count');
        if (known > 0) { this.count = known; this.next(); }
        // Recontamos en segundo plano por si has añadido o quitado canciones
        this.probe().then(c => {
            if (c < 0) { if (!known) this.load(1); return; }
            if (c === 0) { this.count = 0; this._ls('pv_music_count', 0); if (!known) { this.missing = true; updateSoundUI(); } return; }
            if (c !== this.count) { this.count = c; this._ls('pv_music_count', c); this.deck = this.deck.filter(x => x <= c); }
            if (!known) this.next();
        });
    },
    apply() {
        if (!this.el) { if (musicVol() > 0 && sfx._unlocked) this.start(); return; }
        this.el.volume = musicVol();
        if (musicVol() <= 0) this.el.pause();
        else if (this.el.paused && !this.missing && !document.hidden) this.el.play().catch(() => {});
    }
};
document.addEventListener('visibilitychange', () => {
    if (!music.el) return;
    if (document.hidden) music.el.pause(); else music.apply();
});

// Desbloquear audio con el primer click en cualquier parte de la página
document.addEventListener('click', () => { sfx.unlock(); music.start(); }, { once: true });

// --- NAVEGACIÓN ---

// Marca la pestaña activa de la barra (Mostrador / Álbum / Trastienda)
function setActiveNav(id) {
    document.querySelectorAll('.hdr-nav .nav-link').forEach(b => b.classList.toggle('is-active', b.id === id));
    // La barra de colección + comprar/abrir solo se ve en la Tienda
    document.body.classList.toggle('on-store', id === 'nav-store');
    document.body.classList.toggle('on-counter', id === 'nav-counter');
    // Cualquier otra pantalla oculta la Tienda
    if (id !== 'nav-store') { const st = document.getElementById('store-screen'); if (st) st.style.display = 'none'; }
    if (id !== 'nav-home') { const hm = document.getElementById('home-screen'); if (hm) hm.style.display = 'none'; }
    document.body.classList.toggle('on-home', id === 'nav-home');
}
const isStoreVisible = () => document.getElementById('store-screen')?.style.display === 'block';
function showCounter() {
    pvHeal();
    // 2.0 · O · El Mostrador ya no es un sitio: si no hay nada sobre el tapete, vuelves a la tienda
    if (!packSessionActive && !packOpenInProgress && !packContainer.querySelector('.pv-open, .mo, .bxc-view, .idle-preparing')) { showHome(); return; }
    albumScreen.style.display = 'none';
    shopScreen.style.display  = 'none';
    packContainer.style.display = 'flex';
    setActiveNav('nav-counter');
}
document.getElementById('nav-counter')?.addEventListener('click', showCounter);

viewAlbumBtn.addEventListener('click', () => {
    setActiveNav('view-album-btn');
    if (activeAlbum === 'normal' && !getAlbumCards()) activeAlbum = 'shelf';
    packContainer.style.display = 'none';
    shopScreen.style.display    = 'none';
    albumScreen.style.display   = 'block';
    renderAlbum();
});

backToGameBtn.addEventListener('click', showCounter);

// Botón Mercado Negro — inyectado junto a "Ver Álbum"
const shopBtn = document.createElement('button');
shopBtn.id = 'view-shop-btn';
shopBtn.innerText = 'Callejón';
shopBtn.title = 'El Callejón: Trastienda, Casino…';
shopBtn.className = 'nav-link';
shopBtn.type = 'button';
shopBtn.addEventListener('click', () => showAlley('alley'));
viewAlbumBtn.insertAdjacentElement('afterend', shopBtn);

if (viewValuableBtn) {
    viewValuableBtn.addEventListener('click', () => {
        if (albumTop === 'top' || albumGlobal) { exitTopView(); return; }
        renderTopValuableCards('top');
    });
}
document.getElementById('view-recent-btn')?.addEventListener('click', () => {
    if (albumTop === 'recent') { exitTopView(); return; }
    renderTopValuableCards('recent');
});
document.getElementById('view-promos-btn')?.addEventListener('click', async () => {
    if (albumTop === 'promos') { exitTopView(); return; }
    renderTopValuableCards('promos');
    // Se traen las colecciones de promos que falten (una vez; luego quedan guardadas)
    let ps = [];
    try { ps = await fetchPromoSets(); } catch (_) {}
    const have = new Set(Object.keys(localStorage).filter(k => k.startsWith('set_cache_')).map(k => k.slice(10)));
    const miss = ps.filter(s => !have.has(s.id));
    for (let i = 0; i < miss.length; i++) {
        if (albumTop !== 'promos') return;
        const st = document.getElementById('collection-progress')?.querySelectorAll('span')[1];
        if (st) st.textContent = `Trayendo promos… ${i + 1} de ${miss.length}`;
        try { await fetchSetData(miss[i].id); } catch (_) {}
    }
    if (miss.length && albumTop === 'promos') { _soIdx = null; renderAlbum(); }
});
function exitTopView() {
    if (!inSpecialView()) return;
    albumTop = false;
    albumGlobal = null;
    multiSelectMode = null; selectedCardIds.clear();
    document.getElementById('multi-grade-panel')?.remove();
    binderSpread = 0;
    syncValuableBtn();
    renderAlbum();
}

async function initSet() {
    const setId = setSelector.value;
    if (!setId) return;

    // Bloqueamos AMBOS controles mientras carga para evitar condición de carrera
    openBtn.disabled = true;
    openBtn.innerHTML = `Cargando...`;
    // x5 / x10 tampoco se pueden usar hasta que la colección cargue bien
    currentSetData = null;
    setMultiButtonsEnabled(false);
    setSelector.disabled = true;
    orderSelector.disabled = true;

    // Mostrar spinner en el tapete mientras carga
    packContainer.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;gap:16px;color:#aaa;">
            <div class="loader" style="width:36px;height:36px;border-width:4px;"></div>
            <div style="font-size:0.9rem;">Cargando colección...</div>
        </div>
    `;
    // Si se elige desde la Tienda (o el catálogo), se carga en segundo plano sin cambiar de pantalla
    if (!isStoreVisible() && !homeVisible()) {
        packContainer.style.display = 'flex';
        albumScreen.style.display = 'none';
        setActiveNav('nav-counter');
    }

    try {
        const response = await fetchSetData(setId);

        if (setSelector.value !== setId) {
            console.warn("initSet: set cambiado durante la carga, abortando.");
            renderIdle('choose');
            return;
        }

        const cards = Array.isArray(response) ? response : (response?.data || []);
        if (cards.length === 0) throw new Error('La API no devuelve cartas de esta colección');
        currentSetData = cards;

        // Obtenemos todos los sets para calcular precio
        const allSetsRaw = await fetchAllSets();
        const allSets = Array.isArray(allSetsRaw) ? allSetsRaw : (allSetsRaw?.data || []);
        const setDetails = allSets.find(s => s.id === setId);

        if (setDetails) {
            currentPackPrice = getPackPrice(setDetails);
        } else {
            currentPackPrice = getPackPrice(cards[0]?.set || {});
        }

        // Persistencia
        localStorage.setItem('pokesim_last_set', setId);

        openBtn.disabled = false;
        openBtn.innerText = `Comprar y abrir · $${currentPackPrice.toFixed(2)}`;

        const costDisplay = document.getElementById('current-pack-cost');
        if (costDisplay) costDisplay.innerText = `$${currentPackPrice.toFixed(2)}`;

        // Aplicar tema de color del header según la era del set
        applySetTheme(setDetails || {});

        // Limpiar el spinner y dejar el tapete listo (sin sacarte de la Trastienda/Álbum si estás allí)
        currentSetInfo = setDetails || cards[0]?.set || null;
        updateSetChip();
        albumSetId = null; albumSetCards = null;   // el álbum vuelve a seguir al Expositor
        binderSpread = 0;
        renderIdle('ready');

        // Actualizar botones multi con el precio correcto
        updateOpenButton();

        if (albumScreen.style.display === 'block') renderAlbum();
        refreshUI();

    } catch (error) {
        console.error("Error en initSet:", error);
        const motivo = error?.message || 'error desconocido';
        // Sin datos válidos de este set NO dejamos abrir sobres (antes el botón
        // quedaba activo con los datos del set anterior y daba sobres vacíos)
        currentSetData = null;
        openBtn.innerText = "Error al cargar — elige otra colección";
        openBtn.disabled = true;
        const p = document.createElement('p');
        p.className = 'placeholder-text';
        p.textContent = `No se pudo cargar la colección: ${motivo}. La API a veces falla un momento; pulsa reintentar.`;
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'idle-btn retry-btn';
        retry.textContent = 'Reintentar';
        retry.onclick = () => initSet();
        p.appendChild(document.createElement('br'));
        p.appendChild(retry);
        packContainer.innerHTML = '';
        packContainer.appendChild(p);
        showToast(`❌ ${motivo}`, 'warning');
    } finally {
        setSelector.disabled = false;
        orderSelector.disabled = false;
    }

    refreshUI();
}

// ── Tema de color del header según la era/serie del set ──────
function applySetTheme(setDetails) {
    const series = (setDetails?.series || '').toLowerCase();
    const name   = (setDetails?.name   || '').toLowerCase();

    let bg1 = '#252525', bg2 = '#1a1a1a';
    let accentColor = '#ffcb05', btnText = '#1a1a1a';

    if (series.includes('scarlet') || series.includes('violet')) {
        bg1 = '#4a0a2a'; bg2 = '#2a0a4a';
        accentColor = '#e040fb'; btnText = 'white';
    } else if (series.includes('sword') || series.includes('shield')) {
        bg1 = '#0a1a3a'; bg2 = '#1a0a2a';
        accentColor = '#42a5f5'; btnText = 'white';
    } else if (series.includes('sun') || series.includes('moon')) {
        bg1 = '#3a1a00'; bg2 = '#1a0a00';
        accentColor = '#ff9800'; btnText = 'white';
    } else if (series.includes('xy')) {
        bg1 = '#0a1a3a'; bg2 = '#1a0a0a';
        accentColor = '#ef5350'; btnText = 'white';
    } else if (series.includes('black') || series.includes('white')) {
        bg1 = '#1a1a1a'; bg2 = '#0a0a0a';
        accentColor = '#eeeeee'; btnText = '#111';
    } else if (series.includes('heartgold') || series.includes('soulsilver')) {
        bg1 = '#2a1a00'; bg2 = '#0a1a0a';
        accentColor = '#ffd54f'; btnText = '#111';
    } else if (series.includes('platinum') || series.includes('diamond') || series.includes('pearl')) {
        bg1 = '#0a1a2a'; bg2 = '#1a1a2a';
        accentColor = '#b0bec5'; btnText = '#111';
    } else if (series.includes('ex')) {
        bg1 = '#2a0a0a'; bg2 = '#1a0a0a';
        accentColor = '#ef9a9a'; btnText = '#1a1a1a';
    } else if (series.includes('neo') || series.includes('base') || series.includes('gym') || series.includes('e-card')) {
        bg1 = '#0a2a0a'; bg2 = '#0a1a0a';
        accentColor = '#ffcb05'; btnText = '#1a1a1a';
    }

    // La cabecera mantiene la estética de "tienda de cartas" (sin recolorear por era)
    void bg1; void bg2; void accentColor; void btnText;

    // Título del tab con el nombre del set
    const setName = setDetails?.name || 'Simulador';
    document.title = `PokeVault — ${setName}`;
}


// --- LÓGICA DEL ÁLBUM ---

// Escuchar cuando el usuario escribe en el buscador
albumSearch.addEventListener('input', () => {
    if (albumScreen.style.display === 'block') {
        renderAlbum();
    }
});




// Precios de la colección del álbum (también las cartas en negro): se recargan si hace más de 7 días
var SETPRICE_KEY = 'pokesim_setprices_v1', SETPRICE_TTL = 7 * 24 * 3600 * 1000;
var setPriceBusy = new Set();
// 1.93.14 · Las cartas con precio fijo (js/data/precios-fijos.js) se ponen al día al momento,
// sin internet: se lee el archivo y listo
function syncFixedPrices() {
    const data = getInventoryData();
    let ch = false;
    Object.entries(data.owned_cards || {}).forEach(([id, it]) => {
        const fx = fixedPrice(id);
        if (fx && it && Math.abs((it.lastPrice || 0) - fx) > 0.004) { it.lastPrice = fx; ch = true; }
    });
    // 1.94 · Los slabs de cartas con precio fijo usan ese precio como base
    (data.psa_cards || []).forEach(sl => {
        const fx = sl && fixedPrice(sl.cardId);
        if (fx && Math.abs((sl.basePrice || 0) - fx) > 0.004) { sl.basePrice = fx; ch = true; }
    });
    if (ch) saveInventoryData(data);
    return ch;
}
function albumRefreshPrices() {
    if (activeAlbum !== 'normal' || inSpecialView() || albumScreen.style.display !== 'block') return;
    try { syncFixedPrices(); } catch (_) {}
    // Colección con precios fijos: no hay que buscar nada en internet
    { const cs = getAlbumCards(); if (cs && cs.length && cs.every(c => fixedPrice(c.id))) { syncFixedPrices(); return; } }
    const setId = albumSetId || setSelector.value;
    const cards = getAlbumCards();
    if (!setId || !cards || !cards.length || setPriceBusy.has(setId)) return;
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem(SETPRICE_KEY) || '{}') || {}; } catch (_) { seen = {}; }
    if (seen[setId] && Date.now() - seen[setId] < SETPRICE_TTL) return;
    setPriceBusy.add(setId);
    showToast('Actualizando los precios de la colección…', 'info', 2500);
    Promise.all([refreshCardPrices(cards, { timeoutMs: 25000 }), ensurePrices(cards, { maxMs: 25000 })]).catch(() => {}).then(() => {
        // Las que tienes también se ponen al día (su precio de venta en el álbum)
        const data = getInventoryData();
        let ch = false;
        cards.forEach(c => { const it = data.owned_cards?.[c.id]; const p = getBestPrice(c); if (it && p > 0 && Math.abs((it.lastPrice || 0) - p) > 0.004) { it.lastPrice = p; ch = true; } });
        if (ch) saveInventoryData(data);
        try { seen = JSON.parse(localStorage.getItem(SETPRICE_KEY) || '{}') || {}; } catch (_) { seen = {}; }
        seen[setId] = Date.now();
        try { localStorage.setItem(SETPRICE_KEY, JSON.stringify(seen)); } catch (_) {}
        setPriceBusy.delete(setId);
        if (albumScreen.style.display === 'block' && activeAlbum === 'normal' && (albumSetId || setSelector.value) === setId) renderAlbum();
        showToast('Precios de la colección actualizados', 'success', 2200);
    });
}
function renderAlbum() {
    albumGrid.classList.remove('is-global');
    setTimeout(albumRefreshPrices, 0);
    syncValuableBtn();
    // Sin colección cargada, la Carpeta no tiene nada que enseñar: vamos a la Estantería
    if (activeAlbum === 'normal' && !inSpecialView() && !getAlbumCards()) activeAlbum = 'shelf';
    syncAlbumTabs();
    if (activeAlbum === 'shelf') { renderShelf(); return; }
    if (activeAlbum === 'fakes') { renderFakes(); return; }
    // 1.93.12 · Si hay una colección cargándose, no se pinta la anterior (p. ej. al cambiar el orden mientras carga)
    if (_albumLoading && activeAlbum === 'normal' && !inSpecialView()) {
        document.getElementById('binder-wrap')?.remove();
        albumGrid.innerHTML = '<div class="shelf-loading-box"><div class="loader"></div><span>Abriendo la carpeta…</span></div>';
        return;
    }

    const psaFilters    = document.getElementById('psa-filters');
    const normalFilters = document.getElementById('normal-filters');
    if (activeAlbum === 'normal') {
        if (psaFilters)    psaFilters.style.display    = 'none';
        if (normalFilters) normalFilters.style.display = 'flex';
    } else {
        if (psaFilters)    psaFilters.style.display    = 'flex';
        if (normalFilters) normalFilters.style.display = 'none';
    }

    const data = getInventoryData();
    const searchTerm = albumSearch.value.toLowerCase();
    albumGrid.innerHTML = '';
    let ownedCount = 0;

    if (activeAlbum === 'normal') {

        // ── Inyectar barra de filtros del álbum normal (una sola vez) ──────
        if (!document.getElementById('normal-filters')) {
            const filtersDiv = document.createElement('div');
            filtersDiv.id = 'normal-filters';
            filtersDiv.style.cssText = `
                display: flex; gap: 8px; flex-wrap: wrap;
                margin-bottom: 18px; padding: 10px 12px;
                background: #1e1e1e; border-radius: 8px;
                border: 1px solid #333; width: 100%; box-sizing: border-box;
            `;
            filtersDiv.innerHTML = `
                <select id="nf-sort" style="background:#111;color:white;border:1px solid #444;padding:6px 8px;border-radius:5px;flex:1;min-width:130px;cursor:pointer;">
                    <option value="number">📋 Nº de carta</option>
                    <option value="price-desc">💰 Precio: Mayor a Menor</option>
                    <option value="price-asc">💰 Precio: Menor a Mayor</option>
                    <option value="rarity">✨ Rareza</option>
                    <option value="name">🔤 Nombre A-Z</option>
                    <option value="quantity">📦 Cantidad</option>
                </select>
                <select id="nf-show" style="background:#111;color:white;border:1px solid #444;padding:6px 8px;border-radius:5px;flex:1;min-width:130px;cursor:pointer;">
                    <option value="all">👁 Mostrar todas</option>
                    <option value="owned">✅ Solo obtenidas</option>
                    <option value="missing">❌ Solo pendientes</option>
                    <option value="dupes">🔁 Duplicadas (x2+)</option>
                </select>
            `;
            albumGrid.parentNode.insertBefore(filtersDiv, albumGrid);
            document.getElementById('nf-sort').onchange  = () => renderAlbum();
            document.getElementById('nf-show').onchange  = () => renderAlbum();
        }

        // ── Pestañas de la Carpeta (Ver · Enviar a VaultGrade · Vender varias) ──
        const albumModesBox = ensureAlbumModes();

        // Botón "Vender todos los duplicados" — se actualiza cada render
        let sellAllBtn = document.getElementById('sell-all-dupes-btn');
        if (!sellAllBtn) {
            sellAllBtn = document.createElement('button');
            sellAllBtn.id = 'sell-all-dupes-btn';
            sellAllBtn.type = 'button';
            sellAllBtn.className = 'am-dupes';
        }
        // 2.0 · va en la tira de filtros, como una etiqueta de cartón más
        { const home = document.querySelector('#album-screen .alb-tools-r') || albumModesBox.querySelector('.am-side'); if (sellAllBtn.parentNode !== home) home.appendChild(sellAllBtn); }

        // Calcular duplicados del set actual para mostrar el total en el botón
        {
            const allCardsForBtn = getViewCards() || [];
            const inv = getInventoryData().owned_cards;
            let totalDupes = 0;
            let totalValue = 0;
            allCardsForBtn.forEach(card => {
                const it = inv[card.id];
                if (it && it.quantity >= 2) {
                    const extras = it.quantity - 1;
                    totalDupes += extras;
                    totalValue += extras * ws(it.lastPrice || 0);
                }
            });

            if (totalDupes > 0) {
                sellAllBtn.style.display = '';
                sellAllBtn.innerHTML = `vender repetidas <em>×${totalDupes}</em> <b>+$${totalValue.toFixed(2)}</b>`;
                sellAllBtn.title = `Vender ${totalDupes} copia${totalDupes > 1 ? 's' : ''} repetida${totalDupes > 1 ? 's' : ''} ${albumTop ? 'de las más valiosas' : albumGlobal ? 'de la búsqueda' : 'de esta colección'} (se queda 1 de cada)`;
                sellAllBtn.onclick = async () => {
                    if (!(await pvAsk({ k: 'Álbum', title: 'Vender duplicados', text: `El mayorista (${Math.round(WS_PCT * 100)} % del mercado) te compra ${totalDupes} cartas duplicadas ${albumTop ? 'de tus 50 cartas más valiosas' : albumGlobal ? `de la búsqueda «${albumGlobal.term}»` : 'de esta colección'} por $${totalValue.toFixed(2)} en total. Se conserva 1 copia de cada carta.`, ok: `Vender por $${totalValue.toFixed(2)}`, cancel: 'No, dejarlas' }))) return;
                    const freshInv = getInventoryData();
                    allCardsForBtn.forEach(card => {
                        const entry = freshInv.owned_cards[card.id];
                        if (entry && entry.quantity >= 2) {
                            const extras = entry.quantity - 1;
                            freshInv.wallet += extras * ws(entry.lastPrice || 0);
                            entry.quantity = 1;
                        }
                    });
                    saveInventoryData(freshInv);
                    refreshUI();
                    renderAlbum();
                    showToast(`💰 Vendidos ${totalDupes} duplicados por $${totalValue.toFixed(2)}`, 'gold', 4000);
                };
            } else {
                sellAllBtn.style.display = 'none';
            }
        }

        // En la carpeta las cartas van siempre en su sitio (por número) y se ven todas
        // Búsqueda Mundial «por colección»: en la carpeta se ordenan juntas por colección (de izquierda a derecha);
        // en cuadrícula, además, con un rótulo por colección
        const inBinder = albumMode === 'binder';
        let sortMode = albumSort;   // la carpeta también respeta el orden elegido
        // Las más valiosas van siempre de la más cara a la más barata (salvo que elijas otro orden)
        if (albumTop === 'top' && sortMode === 'number') sortMode = 'price-desc';
        if (albumTop === 'promos' && sortMode === 'number') sortMode = 'set';
        const showMode = albumShow;
        const binderSlots = [];
        // Búsqueda Mundial por colección: un rótulo al empezar cada colección
        const groupBySet = !!albumGlobal && sortMode === 'set' && !inBinder;
        let lastGroup = null, groupCount = null;
        const place = (slot, card) => {
            if (groupBySet) {
                if (!groupCount) {
                    groupCount = {};
                    (getViewCards() || []).forEach(c => {
                        const g = groupCount[c.set?.id || '?'] = groupCount[c.set?.id || '?'] || { n: 0, own: 0 };
                        g.n++;
                        if ((data.owned_cards[c.id]?.quantity || 0) > 0 || (data.psa_cards || []).some(s => s.cardId === c.id)) g.own++;
                    });
                }
                const gid = card.set?.id || '?';
                if (gid !== lastGroup) {
                    lastGroup = gid;
                    const g = groupCount[gid] || { n: 0, own: 0 };
                    const h = document.createElement('div');
                    h.className = 'alb-group-h';
                    h.innerHTML = `<b></b><span>${g.n === 1 ? '1 carta' : `${g.n} cartas`} · tienes ${g.own}</span>`;
                    h.querySelector('b').textContent = card.set?.name || 'Sin colección';
                    albumGrid.appendChild(h);
                }
            }
            // Búsqueda Mundial: cada carta lleva una tira de papel con su colección
            if (albumGlobal && card.set?.name && !slot.querySelector('.alb-set-strip')) {
                const strip = document.createElement('span');
                strip.className = `alb-set-strip${slot.classList.contains('missing') ? ' is-missing' : ''}`;
                strip.textContent = card.set.name;
                strip.title = card.set.name;
                (slot.querySelector('.album-card-img') || slot).appendChild(strip);
                if (isPromoCard(card)) {
                    const pt = document.createElement('span');
                    pt.className = 'alb-promo-tag';
                    pt.textContent = 'Promo · no sale en sobres';
                    pt.title = 'Las promos no salen en ningún sobre ni caja. Se consiguen con el Sr. Anselmo (teléfono › Cartas sueltas › en el desplegable, «★ Promos · todas»), cuando un cliente especial te la ofrece por teléfono o en algún encargo.';
                    slot.appendChild(pt);
                }
            }
            if (inBinder) { binderSlots.push({ slot, card }); return; }
            albumGrid.appendChild(slot);
        };

        // Orden de rareza para la opción "rareza"
        const RARITY_ORDER = [
            'common','uncommon','rare','rare holo','rare holo ex',
            'rare holo gx','rare holo v','rare holo vmax','rare holo vstar',
            'rare ultra','rare secret','rare rainbow','rare shiny',
            'illustration rare','special illustration rare',
            'hyper rare','trainer gallery rare holo','shiny rare',
            'double rare','ace spec rare'
        ];
        const rarityRank = r => {
            const idx = RARITY_ORDER.indexOf((r || '').toLowerCase());
            return idx === -1 ? 99 : idx;
        };

        let allCardsInSet = [...(getViewCards() || [])];

        // ── Ordenar ──────────────────────────────────────────────────────
        if (!((albumGlobal || albumTop === 'recent') && sortMode === 'number')) allCardsInSet.sort((a, b) => {
            const aItem = data.owned_cards[a.id];
            const bItem = data.owned_cards[b.id];
            switch (sortMode) {
                case 'price-desc':
                    return albumPriceOf(b, bItem) - albumPriceOf(a, aItem);
                case 'price-asc':
                    return albumPriceOf(a, aItem) - albumPriceOf(b, bItem);
                case 'rarity':
                    return rarityRank(b.rarity) - rarityRank(a.rarity);
                case 'name':
                    return a.name.localeCompare(b.name);
                case 'quantity':
                    return (bItem?.quantity || 0) - (aItem?.quantity || 0);
                case 'set':
                    return (a.set?.name || '').localeCompare(b.set?.name || '') || (parseInt(a.number) || 0) - (parseInt(b.number) || 0);
                default: { // number (las de número con letras, al final)
                    const na = parseInt(a.number), nb = parseInt(b.number);
                    const va = Number.isNaN(na) ? 1e6 : na, vb = Number.isNaN(nb) ? 1e6 : nb;
                    if (va !== vb) return va - vb;
                    // Subcolecciones (TG01, SV12, GG05…): por prefijo y luego por número
                    const pa = String(a.number).replace(/\d.*$/, ''), pb = String(b.number).replace(/\d.*$/, '');
                    if (pa !== pb) return pa.localeCompare(pb);
                    const da = parseInt(String(a.number).replace(/^\D+/, '')) || 0, db = parseInt(String(b.number).replace(/^\D+/, '')) || 0;
                    return da - db || String(a.number).localeCompare(String(b.number));
                }
            }
        });

        // ── Filtrar y renderizar ──────────────────────────────────────────
        allCardsInSet.forEach(card => {
            // En la carpeta la búsqueda no quita cartas: salta a su página y la resalta
            if (!albumGlobal && searchTerm && !card.name.toLowerCase().includes(searchTerm)) return;

            const item     = data.owned_cards[card.id];
            const hasInPSA = data.psa_cards && data.psa_cards.some(s => s.cardId === card.id);
            const isOwned  = item && item.quantity > 0;
            const isDupe   = item && item.quantity >= 2;

            // Aplicar filtro de visibilidad
            if (showMode === 'owned'   && !isOwned && !hasInPSA) return;
            if (showMode === 'missing' && (isOwned || hasInPSA))  return;
            if (showMode === 'dupes'   && !isDupe)                 return;

            if (isOwned) {
                ownedCount++;
                place(createNormalSlot(card, item), card);
            } else if (hasInPSA) {
                ownedCount++;
                const slot = createMissingSlot(card);
                slot.style.opacity = "1";
                slot.style.position = "relative";
                slot.style.border = "2px solid #ffcb05";
                slot.style.boxShadow = "0 0 10px rgba(255,203,5,0.3)";
                const imgDiv = slot.querySelector('.album-card-img');
                if (imgDiv) { imgDiv.style.filter = "none"; imgDiv.style.backgroundImage = `url('${card.images.small}')`; imgDiv.style.opacity = '1'; }
                slot.classList.add('in-psa');
                if (multiSelectMode === 'pick' || multiSelectMode === 'sell' || multiSelectMode === 'grade') { slot.classList.add('is-vgonly-off'); slot.title = 'Esta carta solo la tienes en VaultGrade: no se puede elegir desde el álbum'; }
                const best = psaBestOf(card.id);
                const badge = document.createElement('div');
                badge.className = `card-count is-psa${best?.black ? ' is-black' : ''}`;
                badge.textContent = best ? `En VG ${best.grade}` : 'En VG';
                badge.title = best?.black ? 'Tu mejor slab de esta carta es un VG 10 Black Label' : `Tu mejor slab de esta carta es un VG ${best?.grade ?? ''}`;
                (slot.querySelector('.album-card-img') || slot).appendChild(badge);   // la imagen ya va sin filtro gris
                slot.onclick = () => {
                    if (multiSelectMode === 'grade' || multiSelectMode === 'sell' || multiSelectMode === 'pick') return;
                    openZoom(card, 0, false);
                };
                place(slot, card);
            } else {
                const miss = createMissingSlot(card);
                // En la búsqueda Mundial las cartas son de muchas colecciones: se dice de cuál
                if (albumGlobal) miss.title = `${card.name} — ${card.set?.name || ''}`;
                place(miss, card);
            }
        });
        if (inBinder) renderBinder(binderSlots, albumGlobal ? '' : searchTerm);
        renderAlbumModes();

        // Valor total del set (sumando lastPrice de todas las cartas poseídas)
        const setTotalValue = allCardsInSet.reduce((sum, card) => {
            const it = data.owned_cards[card.id];
            return sum + (it ? it.lastPrice * it.quantity : 0);
        }, 0);
        const pct = allCardsInSet.length > 0 ? Math.round((ownedCount / allCardsInSet.length) * 100) : 0;

        const albumSet = albumTop === 'recent' ? { name: 'Las últimas 50 que entraron' } : albumTop === 'promos' ? { name: 'Promos · no salen en sobres' } : albumTop ? { name: 'Tus 50 cartas más valiosas' }
            : albumGlobal ? { name: `Mundial: «${albumGlobal.term}»` }
            : (allCardsInSet[0]?.set || {});
        if (albumTop && !allCardsInSet.length) albumGrid.innerHTML = `<p class="placeholder-text">${albumTop === 'promos' ? 'Trayendo las colecciones de promos…' : albumTop === 'recent' ? 'Aún no tienes cartas.' : 'Aún no tienes cartas valiosas.'}</p>`;
        if (albumGlobal && !allCardsInSet.length) albumGrid.innerHTML = '<p class="placeholder-text">No se ha encontrado ninguna carta con ese nombre.</p>';
        const statsBox = document.getElementById('collection-stats');
        if (albumTop || albumGlobal) {
            statsBox?.classList.remove('has-cpb');
            collectionProgress.innerHTML = `
            <div class="album-set-title"><span></span></div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:12px;flex-wrap:wrap;">
                <span>${albumTop === 'promos' ? `${allCardsInSet.length} promos · tienes ${ownedCount} · se consiguen con el Sr. Anselmo, por teléfono o en encargos` : albumTop === 'recent' ? `${allCardsInSet.length} cartas · de la más nueva a la más antigua` : albumTop ? `${allCardsInSet.length} cartas · de todas tus colecciones` : `${allCardsInSet.length} cartas encontradas · tienes ${ownedCount}`}</span>
                <span style="color:var(--gold);font-weight:bold;">💰 $${setTotalValue.toFixed(2)}</span>
            </div>`;
        } else {
            statsBox?.classList.add('has-cpb');
            collectionProgress.innerHTML = `<div class="album-set-title">${albumSet.images?.symbol ? `<img src="${albumSet.images.symbol}" alt="">` : ''}<span></span></div>` + progressPanelHtml(allCardsInSet, data, setTotalValue);
            animateProgressRings(collectionProgress);
        }
        collectionProgress.querySelector('.album-set-title span').textContent = albumSet.name || '';
        const cur = document.getElementById('alb-cur');
        if (cur) {
            cur.querySelector('small').textContent = albumSet.series || 'Colección';
            cur.querySelector('b').textContent = albumSet.name || '';
        }
    } 
    else {
        // --- MODO CÁMARA DE GRADEOS ---
        
        if (!document.getElementById('psa-filters')) {
            const filtersDiv = document.createElement('div');
            filtersDiv.id = 'psa-filters';
            filtersDiv.className = 'psa-filters-row';
            filtersDiv.innerHTML = `
                <label class="alb-sort-l" title="Ver solo los slabs de una colección"><span>Colección</span><select id="psa-filter-set" aria-label="Colección">
                    <option value="all">Todas</option>
                </select></label>
                <label class="alb-sort-l" title="Ordenar los slabs"><span>Orden</span><select id="psa-order" aria-label="Ordenar los slabs">
                    <option value="grade-desc" selected>Por nota (10 arriba)</option>
                    <option value="grade-asc">Por nota (1 arriba)</option>
                    <option value="price-desc">Precio: mayor a menor</option>
                    <option value="price-asc">Precio: menor a mayor</option>
                    <option value="recent">Más recientes</option>
                    <option value="roi">Más rentable vender</option>
                </select></label>
                <div id="psa-grade-chips" class="psa-chips"></div>
            `;
            albumGrid.parentNode.insertBefore(filtersDiv, albumGrid);

            document.getElementById('psa-filter-set').onchange = () => renderAlbum();
            document.getElementById('psa-order').onchange = () => renderAlbum();
        }

        const psaCards = [...(data.psa_cards || [])];
        const filterSetSelect = document.getElementById('psa-filter-set');
        const orderType = document.getElementById('psa-order').value;

        const setsEnColeccion = [...new Set(psaCards.map(slab => slab.cardDetails?.setName).filter(Boolean))];
        const valorAntesDeLimpiar = filterSetSelect.value;
        
        filterSetSelect.innerHTML = '<option value="all">Todas</option>';
        setsEnColeccion.forEach(setName => {
            const opt = document.createElement('option');
            opt.value = setName;
            opt.innerText = setName;
            if (setName === valorAntesDeLimpiar) opt.selected = true;
            filterSetSelect.appendChild(opt);
        });

        let selectedSet = filterSetSelect ? filterSetSelect.value : 'all';
        if (selectedSet === 'all' && currentSetData && valorAntesDeLimpiar === 'all') {
            if (setsEnColeccion.includes(currentSetData.name)) {
                selectedSet = currentSetData.name;
                filterSetSelect.value = selectedSet;
            }
        }

        let filteredPSA = psaCards.filter(slab => {
            const matchesSearch = slab.cardDetails.name.toLowerCase().includes(searchTerm);          
            const matchesSet = (selectedSet === 'all') || (slab.cardDetails?.setName === selectedSet);            
            return matchesSearch && matchesSet;
        });

        filteredPSA.sort((a, b) => {
            // Multiplicadores idénticos a los de openZoomPSA
            const getMulti = (grade) => {
                if (grade === 10) return 10;
                if (grade === 9)  return 3;
                if (grade === 8)  return 1.5;
                if (grade === 7)  return 1;
                if (grade === 6)  return 0.85;
                if (grade === 5)  return 0.7;
                if (grade === 4)  return 0.5;
                return 0.3; // <= 3
            };
            const getVal = (s) => vgTable(s.cardId) ? slabValue(s) : s.basePrice * (s.black && s.grade >= 10 ? BLACK_MULT : getMulti(s.grade));
            const getRoi = (s) => getVal(s) - s.basePrice;
            if (orderType === 'price-desc') return getVal(b) - getVal(a);
            if (orderType === 'price-asc')  return getVal(a) - getVal(b);
            if (orderType === 'grade-desc') return b.grade - a.grade;
            if (orderType === 'grade-asc')  return a.grade - b.grade;
            if (orderType === 'roi')        return getRoi(b) - getRoi(a);
            if (orderType === 'recent')     return data.psa_cards.indexOf(b) - data.psa_cards.indexOf(a);
            return 0;
        });

        // Filtro por nota (pastillas)
        const chipsBox = document.getElementById('psa-grade-chips');
        if (chipsBox) {
            chipsBox.innerHTML = '';
            [['all', 'Todas'], ['10', '10'], ['9.5', '9.5'], ['9', '9'], ['8', '8'], ['low', '≤ 7']].forEach(([v, t]) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = `psa-chip${psaGradeFilter === v ? ' is-active' : ''}${v === '10' ? ' is-gold' : ''}`;
                b.textContent = t;
                b.onclick = () => { psaGradeFilter = v; renderAlbum(); };
                chipsBox.appendChild(b);
            });
        }
        const passGrade = s => psaGradeFilter === 'all' || (psaGradeFilter === 'low' ? s.grade <= 7 : s.grade === Number(psaGradeFilter));
        filteredPSA = filteredPSA.filter(passGrade);
        renderPsaModes(filteredPSA);
        setTimeout(() => autoRefreshSlabs().catch(() => {}), 400);

        ownedCount = filteredPSA.length;
        renderVitrine(filteredPSA, data, orderType);

        // Valor total cámara VG
        const psaTotalValue = filteredPSA.reduce((sum, slab) => {
            return sum + slab.basePrice * slabMult(slab);
        }, 0);

        const allSlabs = data.psa_cards || [];
        const tens = allSlabs.filter(s => s.grade >= 10).length;
        const avg = allSlabs.length ? allSlabs.reduce((a, s) => a + s.grade, 0) / allSlabs.length : 0;
        void psaTotalValue;
        const vitValue = filteredPSA.reduce((a, s) => a + s.basePrice * slabMult(s), 0);
        collectionProgress.innerHTML = `
            <div class="album-set-title"><span>Cámara de gradeos</span></div>
            <div class="shelf-stats">
                <span><b>${ownedCount}</b> slab${ownedCount === 1 ? '' : 's'}${ownedCount !== allSlabs.length ? ` de ${allSlabs.length}` : ''}</span>
                <span><b class="psa-gold">${tens}</b> VG 10</span>
                <span>Nota media <b>${avg.toFixed(1)}</b></span>
                <span class="shelf-value">$${vitValue.toFixed(2)}</span>
            </div>
        `;
    }
}

function createPSASlot(card, slab, index) {
    const slot = document.createElement('div');
    const isGrade10 = slab.grade === 10;
    
    slot.className = `album-card-slot owned psa-slab ${isGrade10 ? 'grade-10' : ''}${isGrade10 && slab.black ? ' is-black' : ''}${slab.locked ? ' is-locked' : ''}`;

    const psaPrice = slab.basePrice * slabMult(slab);

    // Definimos el color del nombre: dorado para VG 10, gris claro para el resto
    const nameColor = isGrade10 ? '#ffcb05' : '#aaa';
    const nameWeight = isGrade10 ? 'bold' : 'normal';
    const nameShadow = isGrade10 ? '0 0 5px rgba(255, 203, 5, 0.5)' : 'none';

    slot.innerHTML = `
        <div class="psa-card-header">
            <span>${isGrade10 && slab.black ? 'VG · BLACK' : 'VG'}</span><span class="psa-grade-value">${slab.grade}</span>
        </div>
        <div class="album-card-img" style="background-image: url('${card.images.small}'); position: relative;">${vgWearHtml(slab)}${slab.locked ? `<i class="alb-lock" title="Slab bloqueado: no se puede subastar">${LOCK_SVG}</i>` : ''}</div>
        <div class="album-card-info">
            <p style="font-size: 11px; color: ${nameColor}; font-weight: ${nameWeight}; text-shadow: ${nameShadow}; margin: 5px 0 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;">
                ${card.name}
            </p>
            <p style="color: gold; font-weight: bold; margin: 0; font-size: 14px;">$${psaPrice.toFixed(2)}</p>
        </div>
    `;
    
    // 1.94 · Insignia «R2» junto a «VG»: cuántas veces se ha regradeado (solo si alguna vez)
    const nRg = slabRegrades(slab);
    if (nRg > 0 && multiSelectMode !== 'auction') {
        const rb = document.createElement('span');
        rb.className = 'regrade-badge';
        rb.title = `Regradeado ${regradeTimesTxt(nRg)}${canRegradeSlab(slab) ? ` · el próximo regradeo cuesta $${regradeFee(slab).toFixed(2)}` : ''}`;
        rb.setAttribute('aria-label', rb.title);
        rb.textContent = `R${nRg}`;
        const hdr = slot.querySelector('.psa-card-header');
        if (hdr) hdr.firstElementChild.after(rb); else slot.appendChild(rb);
    }

    if (multiSelectMode === 'auction' && slab.locked) {
        slot.classList.add('is-off');
        slot.title = 'Slab bloqueado: no se puede subastar';
        slot.onclick = () => showToast('🔒 Este slab está bloqueado: desbloquéalo en su ficha para subastarlo', 'warning', 3000);
    } else if (multiSelectMode === 'auction') {
        const isSelected = selectedPSAIdxs.has(index);
        slot.classList.add('is-pickable');
        if (isSelected) {
            slot.classList.add('is-lot');
            const tag = document.createElement('span');
            tag.className = 'psa-lot-tag';
            tag.textContent = `Lote ${[...selectedPSAIdxs].indexOf(index) + 1}`;
            slot.appendChild(tag);
        }
        slot.style.position = 'relative';
        slot.onclick = () => {
            if (selectedPSAIdxs.has(index)) selectedPSAIdxs.delete(index);
            else selectedPSAIdxs.add(index);
            renderAlbum();
        };

    } else if (multiSelectMode === 'regrade') {
        // Solo se pueden elegir las que aún tienen intentos
        const isSelected = selectedRegradeIdxs.has(index);
        slot.style.position = 'relative';
        // El Black Label (VG 10) solo se busca de uno en uno, desde la ficha del slab
        const fits = slab.grade < 10;
        if (hasAttemptsLeft && !fits) slot.title = 'Black Label: búscalo desde la ficha del slab (de uno en uno)';
        if (hasAttemptsLeft && fits) {
            slot.classList.add('is-pickable');
            if (isSelected) {
                slot.classList.add('is-lot', 'is-regrade');
                const tag = document.createElement('span');
                tag.className = 'psa-lot-tag is-regrade';
                tag.textContent = 'Regradeo';
                slot.appendChild(tag);
            }
            slot.onclick = () => {
                if (selectedRegradeIdxs.has(index)) selectedRegradeIdxs.delete(index);
                else selectedRegradeIdxs.add(index);
                renderAlbum();
            };
        } else {
            slot.classList.add('is-off');
            slot.onclick = null;
        }

    } else {
        slot.onclick = () => openZoomPSA(card, slab, index);
    }
    return slot;
}

// Dibuja una carta que NO tienes (en gris)
function createMissingSlot(card) {
    const slot = document.createElement('div');
    slot.className = 'album-card-slot missing';
    // Se puede ampliar para verla de cerca (en gris, porque no la tienes)
    if (card?.images?.large || card?.images?.small) {
        slot.classList.add('can-zoom');
        slot.title = card.name || '';
        slot.onclick = () => {
            if (multiSelectMode === 'grade' || multiSelectMode === 'sell' || multiSelectMode === 'pick') return;
            openZoom({ ...card, images: { ...card.images, large: card.images.large || card.images.small } }, 0, false, { missing: true });
        };
    }
    slot.innerHTML = `
        <div class="album-card-img" style="background-image: linear-gradient(rgba(14,10,7,.8), rgba(14,10,7,.8)), url('${card.images.small}'); filter: grayscale(1); position: relative;"></div>
        <div class="album-card-info">
            <p style="color: #666; font-size: 12px;">#${card.number}</p>
            ${albumPriceTag(albumPriceOf(card, null), true)}
        </div>
    `;
    return slot;
}

// Dibuja una carta NORMAL que SÍ tienes
function createNormalSlot(card, item) {
    const slot = document.createElement('div');
    const pickSet = multiSelectMode === 'grade' || multiSelectMode === 'pick' ? selectedCardIds : multiSelectMode === 'sell' ? selectedSellIds : null;
    const isSelected = !!pickSet && pickSet.has(card.id);
    const lockedOut = !!item.locked && item.quantity <= 1;   // la única copia está bloqueada
    slot.className = `album-card-slot owned${pickSet && !lockedOut ? ' is-pickable' : ''}${isSelected ? ' is-lot' + (multiSelectMode === 'sell' ? ' is-sell' : '') : ''}${item.locked ? ' is-locked' : ''}${pickSet && lockedOut ? ' is-off' : ''}`;

    const dupes = item.quantity - 1; // copias extra vendibles

    slot.innerHTML = `
        <div class="album-card-img" style="background-image: url('${card.images.small}'); position:relative;">
            ${(() => { const best = psaBestOf(card.id); return `<div class="card-count${best ? ' is-psa' + (best.black ? ' is-black' : '') : ''}"${best ? ` title="Tienes ${item.quantity} en el álbum y tu mejor slab es VG ${best.grade}${best.black ? ' Black Label' : ''}"` : ''}>x${item.quantity}${best ? ` · en VG ${best.grade}` : ''}</div>`; })()}
            ${item.locked ? `<i class="alb-lock" title="Bloqueada: 1 copia protegida">${LOCK_SVG}</i>` : ''}
        </div>
        <div class="album-card-info" style="text-align:center;padding:5px;">
            <p style="font-size:0.7rem;margin:0;color:white;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${card.name}</p>
            ${albumPriceTag(item.lastPrice, false)}
            ${dupes >= 1 ? `
            <button class="sell-dupes-btn"
                data-card-id="${card.id}"
                data-price="${item.lastPrice}"
                data-dupes="${dupes}"
                style="
                    margin-top:4px;width:100%;padding:3px 0;
                    background:#c0392b;color:white;
                    border:none;border-radius:4px;
                    font-size:0.65rem;font-weight:bold;
                    cursor:pointer;
                ">Vender x${dupes} ($${(ws(item.lastPrice) * dupes).toFixed(2)})</button>
            ` : ''}
        </div>
    `;

    // En modo selección múltiple: marcar/desmarcar
    // Fuera del modo: abrir zoom normal
    slot.onclick = (e) => {
        if (e.target.classList.contains('sell-dupes-btn')) return;
        if (pickSet) {
            if (lockedOut) { showToast('🔒 Esta carta está bloqueada: no se puede vender ni mandar a VaultGrade', 'warning', 3000); return; }
            if (pickSet.has(card.id)) pickSet.delete(card.id);
            else pickSet.add(card.id);
            renderAlbum();
            return;
        }
        openZoom(card, item.lastPrice, true);
    };

    // Etiqueta de papel en las cartas elegidas
    if (isSelected) {
        const tag = document.createElement('span');
        tag.className = `psa-lot-tag${multiSelectMode === 'sell' ? ' is-sell' : multiSelectMode === 'pick' ? ' is-pick' : ''}`;
        tag.textContent = multiSelectMode === 'sell' ? 'Venta' : multiSelectMode === 'pick' ? '✓' : `VG ${[...pickSet].indexOf(card.id) + 1}`;
        slot.style.position = 'relative';
        slot.appendChild(tag);
    }

    // Evento del botón vender duplicadas
    const sellBtn = slot.querySelector('.sell-dupes-btn');
    if (sellBtn) {
        sellBtn.onclick = async (e) => {
            e.stopPropagation();
            const dupeCount = parseInt(sellBtn.dataset.dupes);
            const price     = ws(parseFloat(sellBtn.dataset.price));
            const total     = (price * dupeCount).toFixed(2);
            if (!(await pvAsk({ k: 'Álbum', title: 'Vender copias extra', text: `${dupeCount} copia${dupeCount > 1 ? 's' : ''} extra de «${card.name}» por $${total}. Te quedas con una.`, ok: `Vender por $${total}`, cancel: 'No' }))) return;
            if (sellCard(card.id, price, dupeCount)) {
                refreshUI();
                renderAlbum();
            }
        };
    }

    return slot;
}

function renderTopValuableCards(mode = 'top') {
    albumTop = mode;
    albumGlobal = null;
    activeAlbum = 'normal';
    binderSpread = 0;
    multiSelectMode = null; selectedCardIds.clear();
    document.getElementById('multi-grade-panel')?.remove();
    renderAlbum();
}

// --- ECONOMÍA Y APERTURA ---

// Función central de apertura, recibe cuántos sobres abrir
// Candado global: mientras se compra/comprueban precios no se puede lanzar otra apertura
let packOpenInProgress = false;
// Hay un sobre en el Mostrador sin terminar de revelar: no se puede cambiar de colección
// ni comprar otro hasta acabarlo (cambiar de pestaña sí, el sobre se queda esperando)
var packSessionActive = false;
// 1.93.6 · Si algo borró el tapete con un sobre a medias (se quedaba «sobre a medio abrir» sin sobre
// y no dejaba comprar nada), se arregla solo: si no habías girado ninguna carta, el sobre vuelve
// al tapete entero; si ya habías girado alguna, las que faltaban van directas a tu álbum
var _pvLast = null;
function pvHeal() {
    if (!packSessionActive || packOpenInProgress) return false;
    if (packContainer.querySelector('.pv-open, .mo')) return false;
    const last = _pvLast;
    if (last && !last.left) {
        try { renderPack(last.pack, last.opts); return 'restored'; } catch (e) { console.warn('pvHeal', e); }
    }
    if (last?.left?.length) {
        last.left.forEach(x => addCardToInventory(x.id, x.price));
        showToast(`Las ${last.left.length} cartas que faltaban del sobre se han guardado en tu álbum`, 'info', 4500);
        try { refreshUI(); } catch (_) {}
    }
    packSessionActive = false; _pvLast = null;
    return 'cleared';
}
function blockIfPackPending() {
    if (pvHeal() === 'cleared') return false;
    if (!packSessionActive && !packOpenInProgress) return false;
    showToast('Termina primero el sobre que tienes en el tapete', 'warning', 3500);
    goToMat();
    return true;
}

async function doOpenPacks(cantidad) {
    if (packOpenInProgress) return;
    if (packSessionActive) { blockIfPackPending(); return; }
    packOpenInProgress = true;
    try {
        await doOpenPacksInner(cantidad);
    } catch (err) {
        console.error('Error abriendo sobre:', err);
        if (typeof showToast === 'function') showToast('Error al abrir el sobre, inténtalo de nuevo');
        packSessionActive = false;
        if (packContainer.querySelector('.idle-preparing')) renderIdle(currentSetData ? 'ready' : 'choose');
        updateOpenButton();
        setSelector.disabled = false;
        orderSelector.disabled = false;
    } finally {
        packOpenInProgress = false;
    }
}

async function doOpenPacksInner(cantidad) {
    if (!currentSetData) return;
    const cardsArray = Array.isArray(currentSetData) ? currentSetData : (currentSetData.data || []);
    if (cardsArray.length === 0) return;

    const data = getInventoryData();
    const totalCost = currentPackPrice * cantidad;

    if (data.wallet < totalCost) {
        showToast(`Saldo insuficiente: necesitas $${totalCost.toFixed(2)} para ${cantidad} sobre${cantidad > 1 ? 's' : ''}.`, 'warning');
        return;
    }

    // Confirmación para x5 y x10 (anti-missclick)
    if (cantidad > 1) {
        if (!(await pvAsk({ k: 'El tapete', title: `¿Abrir ${cantidad} sobres?`, text: `${cantidad} sobres de ${currentSetInfo?.name || 'esta colección'} (${cartasTxt(packN())} cada uno, ${cantidad * packN()} en total) por $${totalCost.toFixed(2)}.`, ok: `Abrir ${cantidad} sobres · $${totalCost.toFixed(2)}`, cancel: 'Ahora no' }))) return;
    }

    // Bloquear TODOS los controles
    openBtn.disabled = true;
    openBtn.innerText = cantidad === 1 ? "Abriendo..." : `Abriendo ${cantidad}...`;
    const multiBtns = document.querySelectorAll('.multi-open-btn');
    multiBtns.forEach(b => b.disabled = true);
    setSelector.disabled = true;
    orderSelector.disabled = true;

    updateWallet(-totalCost);
    refreshUI();

    currentPackProfit = 0;
    const profitDisplay = document.getElementById('current-profit');
    if (profitDisplay) profitDisplay.innerText = "0.00";

    const setId = document.getElementById('set-selector').value;
    renderIdle('preparing', { count: cantidad });
    if (homeVisible()) await matZoom('in');
    albumScreen.style.display = 'none';
    shopScreen.style.display  = 'none';
    packContainer.style.display = 'flex';
    setActiveNav('nav-counter');

    if (cantidad === 1) {
        // Apertura normal con animación carta a carta
        // Los selectores se desbloquean en renderPack cuando se voltea la última carta
        const newPack = generatePack(cardsArray, setId);
        // Comprobamos el precio ACTUAL de las cartas que han tocado antes de repartirlas.
        // El valor que se enseña en el tapete es el mismo que se guarda al voltear la carta.
        openBtn.innerText = "Comprobando precios...";
        // TCGdex (principal) y pokemontcg.io a la vez: así no se espera a la que va lenta
        await Promise.all([refreshCardPrices(newPack), ensurePrices(newPack)]);
        openBtn.innerText = "Abriendo...";
        renderPack(newPack);

        // Guardar en historial — el profit real se actualiza en flipCard,
        // así que guardamos una entrada provisional que actualizamos al terminar
        const histEntry = {
            cantidad: 1,
            setId,
            cost: totalCost,
            profit: 0,      // se rellena al terminar
            net: 0,
            godPack: !!newPack.isGodPack,
            date: new Date().toLocaleTimeString()
        };
        packHistory.unshift(histEntry);
        if (packHistory.length > 20) packHistory.pop();
        // Guardar referencia para actualizar profit cuando acabe el sobre
        window._currentHistEntry = histEntry;

    } else {
        // Apertura múltiple: abre todos en silencio, muestra resumen
        let totalProfit = 0;
        const resumen = { total: 0, hits: [], porRareza: {} };

        const packs = Array.from({ length: cantidad }, () => generatePack(cardsArray, setId));
        resumen.godPacks = packs.filter(p => p.isGodPack).length;
        openBtn.innerText = "Comprobando precios...";
        await Promise.all([refreshCardPrices(packs.flat(), { timeoutMs: 10000 }), ensurePrices(packs.flat(), { maxMs: 12000 })]);
        openBtn.innerText = `Abriendo ${cantidad}...`;

        const ownedBefore = getInventoryData().owned_cards || {};
        const newIds = new Set();
        // Para la animación: cada carta con su precio y si es nueva (solo la 1.ª vez que sale)
        const packsData = packs.map(pack => pack.map(card => {
            const isNew = !((ownedBefore[card.id]?.quantity || 0) > 0) && !newIds.has(card.id);
            if (isNew) newIds.add(card.id);
            return { card, price: getBestPrice(card), isNew };
        }));
        for (const pack of packs) {
            pack.forEach(card => {
                const price = getBestPrice(card);
                totalProfit += price;
                addCardToInventory(card.id, price);
                if (price >= 5) {
                    resumen.hits.push({ name: card.name, price, rarity: card.rarity || '' });
                }
                const r = (card.rarity || 'Unknown');
                resumen.porRareza[r] = (resumen.porRareza[r] || 0) + 1;
            });
        }
        resumen.total = totalProfit;
        resumen.newCount = newIds.size;
        try {
            packsData.forEach((pd, i) => achPack(pd.map(x => ({ card: x.card, price: x.price })), currentPackPrice, { god: !!packs[i].isGodPack }));
            if (cantidad >= 10) achEvent('x10');
        } catch (_) {}

        packHistory.unshift({
            cantidad,
            setId,
            cost: totalCost,
            profit: totalProfit,
            net: totalProfit - totalCost,
            godPack: resumen.godPacks > 0,
            date: new Date().toLocaleTimeString()
        });
        if (packHistory.length > 20) packHistory.pop();

        refreshUI();
        renderMultiOpen(packsData, { cantidad, totalCost, godPacks: resumen.godPacks, gods: packs.map(p => !!p.isGodPack), packCost: currentPackPrice, setId, logo: currentSetInfo?.images?.logo || '', setName: currentSetInfo?.name || packs[0]?.[0]?.set?.name || '' });

        // Desbloquear todo (los selectores también); x5/x10 solo si la colección sigue cargada
        updateOpenButton();
        setSelector.disabled = false;
        orderSelector.disabled = false;
    }
}

openBtn.addEventListener('click', () => doOpenPacks(1));

// Inyectar botones x5 y x10 junto al botón principal (una sola vez)
(function injectMultiButtons() {
    const btn5 = document.createElement('button');
    btn5.className = 'multi-open-btn';
    btn5.id = 'open-5-btn';
    btn5.innerText = '5 sobres';
    btn5.disabled = true;
    btn5.type = 'button';
    btn5.addEventListener('click', () => doOpenPacks(5));

    const btn10 = document.createElement('button');
    btn10.className = 'multi-open-btn';
    btn10.id = 'open-10-btn';
    btn10.innerText = '10 sobres';
    btn10.disabled = true;
    btn10.type = 'button';
    btn10.addEventListener('click', () => doOpenPacks(10));

    const btnHistory = document.createElement('button');
    btnHistory.id = 'history-btn';
    btnHistory.innerText = 'Tickets';
    btnHistory.title = 'Historial de sobres';
    btnHistory.className = 'nav-link';
    btnHistory.type = 'button';
    btnHistory.addEventListener('click', showPackHistory);

    openBtn.insertAdjacentElement('afterend', btn5);
    btn5.insertAdjacentElement('afterend', btn10);
    // El historial (Tickets) ya no va en la barra: está en Ajustes › «Balance de la sesión actual»
    void btnHistory;
})();

async function editPriceManually(cardId, modalPriceTag, sellBtn) {
    const newPrice = await pvAsk({ k: 'Precio', title: 'Nuevo precio', ok: 'Guardar precio', input: { label: 'Precio en $', value: '', min: 0, step: 'any' } });
    if (newPrice === null) return;

    if (!isNaN(newPrice) && newPrice >= 0) {
        modalPriceTag.innerText = `Market Value: $${newPrice.toFixed(2)}`;
        if (sellBtn) {
            sellBtn.innerText = `AL MAYORISTA · $${ws(newPrice).toFixed(2)}`;
            sellBtn.onclick = () => ejecutarVenta({id: cardId}, newPrice);
        }

        const inv = getInventoryData();
        if (inv.owned_cards[cardId]) {
            inv.owned_cards[cardId].lastPrice = newPrice;
            saveInventoryData(inv);
            if (document.getElementById('album-screen').style.display === 'block') {
                // Si estamos en el álbum normal o en el top, refrescamos
                renderAlbum();
            }
        }
    }
}

// --- CARGA DE DATOS (API) ---

async function loadSetsIntoSelector() {
    const sets = await fetchAllSets();
    if (!sets || sets.length === 0) {
        setSelector.innerHTML = '<option value="" disabled selected>Error cargando colecciones — recarga la página</option>';
        openBtn.disabled = true;
        openBtn.innerText = 'Sin colecciones';
        showToast('❌ No se pudo cargar la lista de colecciones (la API está fallando). Recarga en unos segundos.', 'warning', 6000);
        return;
    }

    const resetToPlaceholder = () => {
        // Resetea el set actual y deshabilita el boton hasta que el usuario elija
        currentSetData = null;
        currentPackPrice = 5.00;
        openBtn.disabled = true;
        openBtn.innerText = 'Elige una colección';
        const profitDisplay = document.getElementById('current-profit');
        if (profitDisplay) profitDisplay.innerText = '0.00';
    };

    const applyOrder = (isInitialLoad = false) => {
        const order = orderSelector.value;
        let sortedSets = [...sets];

        if (order === 'alphabetical') {
            sortedSets.sort((a, b) => a.name.localeCompare(b.name));
        } 
        else if (order === 'price-asc' || order === 'price-desc') {
            sortedSets.sort((a, b) => {
                const priceA = getPackPrice(a);
                const priceB = getPackPrice(b);
                return order === 'price-asc' ? priceA - priceB : priceB - priceA;
            });
        } 
        else if (order === 'date-old') {
            sortedSets.sort((a, b) => new Date(a.releaseDate) - new Date(b.releaseDate));
        } 
        else {
            sortedSets.sort((a, b) => new Date(b.releaseDate) - new Date(a.releaseDate));
        }

        const lastSet = localStorage.getItem('pokesim_last_set');

        setSelector.innerHTML = 
            '<option value="" disabled selected>— Elige una colección —</option>' +
            sortedSets.map(set => 
                `<option value="${set.id}"${set.id === lastSet ? ' selected' : ''}>${set.name} - $${getPackPrice(set).toFixed(2)}</option>`
            ).join('');

        // En la carga inicial, si hay un set guardado NO reseteamos — lo restauramos
        // En cambios de orden posteriores sí reseteamos para forzar re-selección
        if (isInitialLoad && lastSet && sortedSets.find(s => s.id === lastSet)) {
            // No llamamos resetToPlaceholder — initSet lo cargará desde startApp
        } else if (!isInitialLoad) {
            resetToPlaceholder();
        } else {
            resetToPlaceholder();
        }
    };

    orderSelector.addEventListener('change', () => applyOrder(false));
    applyOrder(true); // Carga inicial
}




// ── Resumen apertura múltiple ────────────────────────────────
function renderMultiPackSummary(resumen, cantidad, totalCost) {
    const net = resumen.total - totalCost;
    const netColor = net >= 0 ? '#4caf50' : '#ff5252';
    const netSign  = net >= 0 ? '+' : '';

    // Top hits ordenados por precio
    const topHits = resumen.hits
        .sort((a, b) => b.price - a.price)
        .slice(0, 8);

    const hitsHTML = topHits.length
        ? topHits.map(h => `
            <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #222;">
                <span style="color:#ddd;font-size:0.8rem;">${h.name}</span>
                <span style="color:#4caf50;font-weight:bold;font-size:0.8rem;">$${h.price.toFixed(2)}</span>
            </div>`).join('')
        : '<div style="color:#666;font-size:0.8rem;">Sin hits destacados esta vez.</div>';

    packContainer.innerHTML = `
        <div style="
            max-width:420px; width:90%; margin:auto;
            background:#1a1a1a; border:1px solid #333; border-radius:12px;
            padding:24px; display:flex; flex-direction:column; gap:14px;
        ">
            <div style="text-align:center;">
                <div style="font-size:1.5rem;font-weight:bold;color:white;">
                    ${cantidad} Sobres Abiertos
                </div>
                <div style="font-size:0.8rem;color:#aaa;margin-top:4px;">
                    ${cantidad * packN()} cartas añadidas al álbum
                </div>
                ${resumen.newCount ? `<div class="multi-new">${resumen.newCount === 1 ? '1 carta nueva' : `${resumen.newCount} cartas nuevas`} para tu colección</div>` : ''}
                ${resumen.godPacks ? `<div class="multi-god">✦ ${resumen.godPacks > 1 ? resumen.godPacks + ' GOD PACKS' : 'GOD PACK'} ✦</div>` : ''}
            </div>

            <!-- Resumen económico -->
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;text-align:center;">
                <div style="background:#111;border-radius:8px;padding:10px;">
                    <div style="color:#aaa;font-size:0.65rem;text-transform:uppercase;">Coste</div>
                    <div style="color:#ff5252;font-weight:bold;font-size:1.1rem;">-$${totalCost.toFixed(2)}</div>
                </div>
                <div style="background:#111;border-radius:8px;padding:10px;">
                    <div style="color:#aaa;font-size:0.65rem;text-transform:uppercase;">Valor</div>
                    <div style="color:#4caf50;font-weight:bold;font-size:1.1rem;">$${resumen.total.toFixed(2)}</div>
                </div>
                <div style="background:#111;border:1px solid ${netColor}44;border-radius:8px;padding:10px;">
                    <div style="color:#aaa;font-size:0.65rem;text-transform:uppercase;">Neto</div>
                    <div style="color:${netColor};font-weight:bold;font-size:1.1rem;">${netSign}$${net.toFixed(2)}</div>
                </div>
            </div>

            <!-- Top hits -->
            <div>
                <div style="color:#ffcb05;font-size:0.75rem;font-weight:bold;text-transform:uppercase;margin-bottom:8px;">
                    ⭐ Mejores cartas obtenidas
                </div>
                <div style="max-height:160px;overflow-y:auto;">${hitsHTML}</div>
            </div>

            <!-- Botón continuar -->
            <button id="multi-continue-btn" style="
                width:100%;padding:12px;
                background:var(--gold);color:#000;
                border:none;border-radius:8px;
                font-weight:bold;font-size:1rem;cursor:pointer;
            ">Continuar</button>
        </div>
    `;

    // Event listener del botón continuar (no puede ir en el template literal)
    const continueBtn = document.getElementById('multi-continue-btn');
    if (continueBtn) {
        continueBtn.onclick = () => {
            renderIdle(currentSetData ? 'ready' : 'choose');
            backToShop();
            updateOpenButton();
            setSelector.disabled = false;
            orderSelector.disabled = false;
        };
    }

    // (El historial ya se guarda en doOpenPacks; antes se apuntaba dos veces)
}

// ── Historial de sobres ──────────────────────────────────────
async function showPackHistory() {
    if (packHistory.length === 0) {
        showToast('Aún no has abierto ningún sobre en esta sesión: el balance aparecerá cuando abras alguno.', 'info');
        return;
    }
    document.querySelector('.bal-ov')?.remove();
    // Nombres de las colecciones (si están a mano)
    let names = {};
    try { (await getSetsList()).forEach(st => { names[st.id] = st.name; }); } catch (_) {}
    const m2 = v => `$${(Number(v) || 0).toFixed(2)}`;
    const sgn = v => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(2)}`;
    const gastado = packHistory.reduce((a, h) => a + (h.cost || 0), 0);
    const obtenido = packHistory.reduce((a, h) => a + (h.profit || 0), 0);
    const neto = obtenido - gastado;
    const sobres = packHistory.reduce((a, h) => a + (h.cantidad || 1), 0);
    const gods = packHistory.filter(h => h.godPack).length;
    const best = packHistory.reduce((b, h) => (!b || h.net > b.net ? h : b), null);
    const rows = packHistory.map(h => `
        <li class="bal-line">
          <span class="bal-when">${shopEsc(String(h.date || '').slice(0, 5))}</span>
          <span class="bal-what">${shopEsc(names[h.setId] || h.setId || '—')}<small>${h.cantidad > 1 ? ` · ${h.cantidad} sobres` : ' · 1 sobre'}${h.godPack ? ' · <b class="bal-god">✦ God pack</b>' : ''}</small></span>
          <span class="bal-net ${h.net >= 0 ? 'good' : 'bad'}">${sgn(h.net || 0)}</span>
        </li>`).join('');
    const ov = document.createElement('div');
    ov.className = 'bal-ov';
    ov.innerHTML = `
      <div class="bal-wrap">
        <div class="tr-string-long bal-string"></div>
        <div class="tr-deal bal-ticket" role="dialog" aria-modal="true" aria-labelledby="bal-title">
          <span class="tr-hole"></span>
          <button type="button" class="bal-x" aria-label="Cerrar balance">×</button>
          <div class="tr-deal-head"><span id="bal-title">Balance</span><small>sesión de hoy</small></div>
          <div class="tr-row"><span>Sobres abiertos</span><b>${sobres}${gods ? ` · ${gods} god pack${gods > 1 ? 's' : ''}` : ''}</b></div>
          <div class="tr-row bad"><span>Gastado</span><b>${m2(gastado)}</b></div>
          <div class="tr-row good"><span>Valor obtenido</span><b>${m2(obtenido)}</b></div>
          ${best && packHistory.length > 1 ? `<div class="tr-row"><span>Mejor apertura</span><b>${shopEsc(names[best.setId] || best.setId || '')} · ${sgn(best.net)}</b></div>` : ''}
          <div class="tr-pay"><span>Neto de la sesión</span><b class="${neto >= 0 ? 'good' : 'bad'}">${sgn(neto)}</b></div>
          ${neto >= 0 ? '<span class="tr-ink tr-ink-ganga bal-stamp">En positivo</span>' : '<span class="tr-ink tr-ink-escaso bal-stamp">En negativo</span>'}
          <ul class="bal-list" aria-label="Aperturas de la sesión">${rows}</ul>
          <p class="tr-hand">${packHistory.length >= 20 ? 'se guardan las 20 últimas aperturas' : 'se borra al cerrar la página'}</p>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const ticket = ov.querySelector('.bal-ticket');
    requestAnimationFrame(() => ov.classList.add('is-in'));
    setTimeout(() => ticket.classList.add('is-swing'), 380);
    const close = () => {
        ov.classList.remove('is-in');
        ov.classList.add('is-out');
        document.removeEventListener('keydown', onKey);
        setTimeout(() => ov.remove(), 260);
    };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', e => { if (!ticket.contains(e.target)) close(); });
    ov.querySelector('.bal-x').onclick = close;
}



// ── Sistema de toasts ────────────────────────────────────────
// showToast unificada más abajo


// ─────────────────────────────────────────────────────────────
//  Sistema de toasts (notificaciones flotantes)
// ─────────────────────────────────────────────────────────────
// ── Avisos dentro de la página (sustituyen a confirm/alert/prompt del navegador) ──
// pvAsk({ title, text, ok, cancel, danger, k, input: { value, min, max, label } })
//   → Promise<true|false>  o, con input, Promise<number|null>
function pvAsk(opts = {}) {
    return new Promise(resolve => {
        document.querySelector('.pv-ask')?.remove();
        const o = Object.assign({ k: 'PokeVault', title: '¿Seguro?', text: '', ok: 'Aceptar', cancel: 'Cancelar', danger: false }, opts);
        const ov = document.createElement('div');
        ov.className = 'ship-overlay pv-ask';
        const inp = o.input;
        ov.innerHTML = `
          <div class="game-sheet" role="dialog" aria-modal="true">
            <span class="game-tape" aria-hidden="true"></span>
            <div class="game-view">
              <span class="game-k"></span>
              <h2></h2>
              ${o.text ? '<p class="pv-ask-text"></p>' : ''}
              ${inp ? `<label class="pv-ask-field"><span></span><span class="pv-ask-num">
                  <button type="button" class="pv-ask-step" data-d="-1" aria-label="Menos">−</button>
                  <input type="number" inputmode="decimal" step="any">
                  <button type="button" class="pv-ask-step" data-d="1" aria-label="Más">+</button></span></label>
                <span class="pv-ask-err" hidden></span>` : ''}
              <button type="button" class="${o.danger ? 'game-yes' : 'game-close'} pv-ask-ok"></button>
              ${o.cancel ? '<button type="button" class="game-back pv-ask-no"></button>' : ''}
            </div>
          </div>`;
        ov.querySelector('.game-k').textContent = o.k;
        ov.querySelector('h2').textContent = o.title;
        if (o.text) ov.querySelector('.pv-ask-text').textContent = o.text;
        ov.querySelector('.pv-ask-ok').textContent = o.ok;
        if (o.cancel) ov.querySelector('.pv-ask-no').textContent = o.cancel;
        const field = inp ? ov.querySelector('input') : null;
        if (field) {
            ov.querySelector('.pv-ask-field > span').textContent = inp.label || '';
            field.value = inp.value ?? '';
            if (inp.min != null) field.min = inp.min;
            if (inp.max != null) field.max = inp.max;
            if (inp.step) field.step = inp.step;
            ov.querySelectorAll('.pv-ask-step').forEach(b => b.onclick = () => {
                let v = parseFloat(field.value) || 0;
                v += (+b.dataset.d) * (inp.step && inp.step !== 'any' ? +inp.step : 1);
                if (inp.min != null) v = Math.max(+inp.min, v);
                if (inp.max != null) v = Math.min(+inp.max, v);
                field.value = Number.isInteger(v) ? v : v.toFixed(2);
            });
        }
        const done = val => { ov.remove(); document.removeEventListener('keydown', onKey, true); resolve(val); };
        const accept = () => {
            if (!field) return done(true);
            const v = parseFloat(String(field.value).replace(',', '.'));
            const bad = isNaN(v) || (inp.min != null && v < +inp.min) || (inp.max != null && v > +inp.max);
            if (bad) {
                const err = ov.querySelector('.pv-ask-err');
                err.textContent = inp.error || 'Escribe un número válido.';
                err.hidden = false;
                field.focus();
                return;
            }
            done(v);
        };
        const cancel = () => done(field ? null : false);
        const onKey = e => {
            if (e.key === 'Escape') { e.stopPropagation(); cancel(); }
            else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); accept(); }
        };
        document.addEventListener('keydown', onKey, true);
        ov.addEventListener('click', e => { if (e.target === ov) cancel(); });
        ov.querySelector('.pv-ask-ok').onclick = accept;
        ov.querySelector('.pv-ask-no')?.addEventListener('click', cancel);
        document.body.appendChild(ov);
        (field || ov.querySelector('.pv-ask-ok')).focus();
        if (field) field.select?.();
    });
}

function showToast(msg, type = 'info', duration = 3500) {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.setAttribute('role', 'status');
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }
    const labels = { info: 'Aviso', success: 'Hecho', gold: 'Caja', warning: 'Atención' };
    if (!labels[type]) type = 'info';

    // Quitamos el emoji inicial: el sello de la tira ya indica el tipo
    let text = String(msg).replace(/^(?:❌|✅|💰|⚠️|⚠|📲|ℹ️|🕵️)\s*/u, '');
    // Dinero al principio (+$1.00 …) → cifra grande escrita a mano
    let amount = '';
    const m = text.match(/^([+−-]?\$[\d.,]+)\s*(?:—\s*)?/);
    if (type === 'gold' && m) { amount = m[1]; text = text.slice(m[0].length); }

    const toast = document.createElement('div');
    toast.className = `pv-toast pv-toast--${type}`;
    toast.style.setProperty('--rot', `${(Math.random() * 3 - 1.5).toFixed(2)}deg`);
    toast.innerHTML = `
        <span class="pv-toast-tape" aria-hidden="true"></span>
        <span class="pv-toast-k">${labels[type]}</span>
        ${amount ? `<span class="pv-toast-amt">${amount}</span>` : ''}
        ${text ? `<span class="pv-toast-msg"></span>` : ''}`;
    if (text) toast.querySelector('.pv-toast-msg').textContent = text;
    if (amount && !text) toast.classList.add('is-compact');
    container.appendChild(toast);
    // Máximo 4 tiras a la vez: la más antigua se va
    const all = container.querySelectorAll('.pv-toast:not(.is-out)');
    if (all.length > 4) { all[0].classList.add('is-out'); setTimeout(() => all[0].remove(), 350); }

    requestAnimationFrame(() => toast.classList.add('is-in'));
    setTimeout(() => {
        toast.classList.add('is-out');
        setTimeout(() => toast.remove(), 350);
    }, duration);
}

// --- UTILIDADES ---

// Antes de la 1.57 la mitad de los VG 10 salían con las cuatro subnotas en 10. Ahora eso es
// un «Black Label» (×20), así que a los slabs antiguos se les deja una subnota en 9.5 y valen igual que antes.
function fixOldTens(d) {
    let ch = false;
    (d?.psa_cards || []).forEach(sl => {
        if (sl && sl.grade >= 10 && !sl.black && isBlackSubs(sl.grade, sl.subs)) {
            const i = Math.floor(Math.random() * 4);
            sl.subs[i] = { ...sl.subs[i], value: 9.5 };
            ch = true;
        }
        // 1.94.7 · Un VG 9,5 no puede tener tres subnotas en 10 (eso es un VG 10): una de ellas pasa a 9,5
        if (sl && sl.grade === 9.5 && Array.isArray(sl.subs) && sl.subs.filter(x => Number(x.value) >= 10).length >= 3) {
            const i = sl.subs.findIndex(x => Number(x.value) >= 10);
            sl.subs[i] = { ...sl.subs[i], value: 9.5 };
            ch = true;
        }
    });
    if (ch) saveInventoryData(d);
}
function refreshUI() {
    try { achCheck(); } catch (_) {}
    const data = getInventoryData();
    try { fixOldTens(data); } catch (_) {}
    // El libro de cuentas de la tienda enseña siempre el dinero total, al día
    try { const lb = document.querySelector('#home-screen .hm-ledger b'); if (lb) lb.textContent = money2(data.wallet || 0); const ls = document.querySelector('#home-screen .hm-ledger small'); if (ls) ls.innerHTML = ledgerTodayTxt(data); } catch (_) {}
    // Actualizar dinero
    if (balanceDisplay) {
        const prev = parseFloat(balanceDisplay.innerText);
        balanceDisplay.innerText = data.wallet.toFixed(2);
        // La etiqueta de la caja destella en verde o rojo cuando cambia el dinero
        const tag = document.getElementById('wallet-display');
        if (tag && !Number.isNaN(prev) && Math.abs(prev - data.wallet) > 0.004) {
            tag.classList.remove('flash-up', 'flash-down');
            void tag.offsetWidth;
            tag.classList.add(data.wallet > prev ? 'flash-up' : 'flash-down');
        }
    }
    
    // ACTUALIZAR PRECIO DEL SOBRE EN EL CENTRO
    const costDisplay = document.getElementById('current-pack-cost');
    if (costDisplay) {
        costDisplay.innerText = `$${currentPackPrice.toFixed(2)}`;
    }
}


// getBestPrice / resolveCardPrice / ensurePrices viven ahora en api.js
// (Cardmarket → TCGplayer → TCGdex → estimación por rareza)

// ── 2.0 · Ticket de caja: el resumen de cualquier apertura ──
function packReceipt({ title, items, cost, god = false, newCount = 0, max = 6 }) {
    const rows = [...items].sort((a, b) => b.price - a.price);
    const total = rows.reduce((t, x) => t + x.price, 0);
    const net = total - cost;
    const dots = (l, r) => `<div class="rc-l"><span>${escapeHtml(l)}</span><i></i><b>${r}</b></div>`;
    const shown = rows.slice(0, max), rest = rows.slice(max);
    const st = god ? ['✦ GOD PACK ✦', 'is-gold'] : net >= cost * 2 && net >= 5 ? ['¡GRAN TIRADA!', 'is-red'] : net >= 0 ? ['GANANCIA', 'is-green'] : ['OTRA VEZ SERÁ', 'is-blue'];
    const d = new Date();
    const w = document.createElement('div');
    w.className = 'pv-rcpt';
    w.innerHTML = `<div class="rc-h">POKEVAULT · TICKET</div>
        <div class="rc-sub">${escapeHtml(title)}<br>${d.toLocaleDateString('es-ES')} · ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</div>
        <div class="rc-sep"></div>
        ${shown.map(x => dots(x.card.name, x.price.toFixed(2).replace('.', ','))).join('')}
        ${rest.length ? dots(`+ ${rest.length} ${rest.length === 1 ? 'carta' : 'cartas'} más`, rest.reduce((t, x) => t + x.price, 0).toFixed(2).replace('.', ',')) : ''}
        <div class="rc-sep"></div>
        ${dots('VALOR', total.toFixed(2).replace('.', ','))}
        ${dots('PAGADO', cost.toFixed(2).replace('.', ','))}
        <div class="rc-net ${net >= 0 ? 'is-pos' : 'is-neg'}">${dots(net >= 0 ? 'GANANCIA' : 'PÉRDIDA', `${net >= 0 ? '+' : '−'}${Math.abs(net).toFixed(2).replace('.', ',')}`)}</div>
        ${newCount ? `<div class="rc-new">${newCount} ${newCount === 1 ? 'nueva' : 'nuevas'} para tu álbum</div>` : ''}
        <span class="rc-stamp ${st[1]}">${st[0]}</span>`;
    return w;
}
function renderPack(pack, opts = {}) {
    // ═══════════════════════════════════════════════════════════════════
    //  APERTURA DE SOBRE — 3 zonas: mazo (izq.) · escenario (centro) · bandeja (abajo)
    //  En móvil: escenario arriba, mazo debajo y bandeja en tira horizontal.
    // ═══════════════════════════════════════════════════════════════════
    if (autoRevealTimeout) { clearTimeout(autoRevealTimeout); autoRevealTimeout = null; }
    packSessionActive = true;
    _pvLast = { pack, opts, left: null };

    // Limpiar estilos que dejaba la versión anterior del tapete
    packContainer.innerHTML = '';
    ['flexDirection', 'alignItems', 'justifyContent', 'padding', 'overflowY'].forEach(p => packContainer.style[p] = '');
    packContainer.style.position = 'relative';

    // Precarga de imágenes mientras el sobre está cerrado
    pack.forEach(card => {
        if (card.images?.large) { const img = new Image(); img.src = card.images.large; }
        if (card.images?.small) { const img = new Image(); img.src = card.images.small; }
    });

    // Orden real de un sobre: de menos a más valor, la carta buena al final
    const items = pack
        .map(card => { const info = resolveCardPrice(card); return { card, price: info.price, estimated: info.estimated }; })
        .sort((a, b) => a.price - b.price);

    // ¿Carta nueva? Se mira el álbum ANTES de abrir el sobre; si sale repetida
    // en el mismo sobre, solo la primera cuenta como nueva
    const ownedBefore = getInventoryData().owned_cards || {};
    const seenNow = new Set();
    items.forEach(it => {
        it.isNew = !((ownedBefore[it.card.id]?.quantity || 0) > 0) && !seenNow.has(it.card.id);
        seenNow.add(it.card.id);
    });

    const boxCtx = opts.box || null;          // sobre sacado de una booster box
    const packCost = opts.cost ?? currentPackPrice;
    const setInfo  = items[0]?.card?.set || {};
    const TOTAL    = items.length;
    let opened = false, finished = false, revealed = 0, busy = false;
    let lockTimer = null, infoTimer = null, teaseTimer = null, flipNow = null, pendingK = -1;
    const committed = new Set();

    // Se llama cuando la carta ya se ve del todo: ahora sí se apunta en la bandeja y en el valor
    function commitReveal(k) {
        if (committed.has(k)) return;
        committed.add(k);
        if (pendingK === k) pendingK = -1;
        currentPackProfit += items[k].price;
        const profitDisplay = document.getElementById('current-profit');
        if (profitDisplay) profitDisplay.innerText = currentPackProfit.toFixed(2);
        fillSlot(k);
        markActiveSlot(stageIndex);
        updateHeader();
    }
    let stageIndex = -1;

    const tierOf = (p) => p >= 500 ? 4 : p >= 100 ? 3 : p >= 50 ? 2 : p >= 5 ? 1 : 0;
    const isGod = !!pack.isGodPack;
    // Tiempo que el dorso "avisa" (borde brillando) antes de girar una carta valiosa
    const TEASE_MS = [0, 450, 800, 1150, 1600];
    const fmt    = (it) => `${it.estimated ? '~' : ''}$${it.price.toFixed(2)}`;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

    // ── Estructura ────────────────────────────────────────────────────
    const root = el('div', 'pv-open');

    const head = el('div', 'pv-head');
    const headSet = el('span', 'pv-head-set', setInfo.name || 'Sobre');
    const headProg = el('span', 'pv-head-prog', `0 / ${TOTAL}`);
    const headVal = el('span', 'pv-head-val');
    const headValNum = el('b', null, '$0.00');
    headVal.append('Valor ', headValNum, ` de $${packCost.toFixed(2)}`);
    head.append(headSet, headProg, headVal);


    const main = el('div', 'pv-main');

    const deck = el('button', 'pv-deck');
    deck.type = 'button';
    deck.setAttribute('aria-label', 'Revelar la siguiente carta');
    const deckStack = el('div', 'pv-deck-stack');
    for (let k = 0; k < 3; k++) deckStack.appendChild(el('div', 'pv-back'));
    const deckCount = el('span', 'pv-deck-count', `${TOTAL} restantes`);
    deck.append(deckStack, deckCount);

    const stage = el('div', 'pv-stage');
    const stageCard = el('div', 'pv-stage-card');
    stageCard.setAttribute('role', 'button');
    stageCard.setAttribute('tabindex', '0');
    const stageAura = el('div', 'pv-aura');      // borde animado según el valor
    const stageInner = el('div', 'pv-stage-inner');
    const stageBack = el('div', 'pv-face pv-face-back');
    const stageFront = el('div', 'pv-face pv-face-front');
    stageInner.append(stageBack, stageFront);
    const stageNew = el('span', 'pv-new', 'Nueva');
    stageNew.hidden = true;
    stageCard.append(stageAura, stageInner, stageNew);

    const stageInfo = el('div', 'pv-stage-info');
    const infoName = el('div', 'pv-info-name', '');
    const infoRarity = el('div', 'pv-info-rarity', '');
    const infoPrice = el('div', 'pv-info-price', '');
    const infoZoom = el('button', 'pv-info-zoom', '🔍 Ver en grande');
    infoZoom.type = 'button';
    infoZoom.hidden = true;
    stageInfo.append(infoName, infoRarity, infoPrice, infoZoom);
    stage.append(stageCard, stageInfo);

    main.append(deck, stage);

    const tray = el('div', 'pv-tray');
    const slots = items.map((it, k) => {
        const s = el('button', 'pv-slot');
        s.type = 'button';
        s.disabled = true;
        if (k === TOTAL - 1) s.appendChild(el('span', 'pv-slot-label', 'rara'));
        tray.appendChild(s);
        return s;
    });

    const hint = el('div', 'pv-hint');
    const isTouch = window.matchMedia('(hover: none)').matches;
    hint.textContent = isTouch ? 'Toca el sobre para abrirlo' : 'Pulsa el sobre o la barra espaciadora para abrirlo';

    const summary = el('div', 'pv-summary');
    summary.hidden = true;

    // Sobre cerrado (encima del escenario hasta que se abre)
    const packEl = el('button', 'pv-pack');
    packEl.type = 'button';
    packEl.setAttribute('aria-label', 'Abrir el sobre');
    const packTop = el('div', 'pv-pack-top');
    const packBody = el('div', 'pv-pack-body');
    if (setInfo.images?.logo) {
        const logo = el('img', 'pv-pack-logo');
        logo.src = setInfo.images.logo;
        logo.alt = setInfo.name || '';
        packBody.appendChild(logo);
    } else {
        packBody.appendChild(el('div', 'pv-pack-name', setInfo.name || 'PokeVault'));
    }
    packBody.appendChild(el('div', 'pv-pack-cta', isTouch ? 'Toca para abrir' : 'Clic para abrir'));
    packEl.append(packTop, packBody);
    // Portada real del sobre: la tira de arriba es el trozo de la foto que se arranca
    const forced = forcedPackArt; forcedPackArt = null;
    addPackArt(packEl, setInfo.id, { forced, apply: url => { packEl.style.setProperty('--art', `url("${url}")`); packEl.classList.add('has-art'); } });
    stage.appendChild(packEl);
    root.classList.add('pv-sealed');

    root.append(head, main, tray, hint, summary);
    packContainer.appendChild(root);
    // En móvil el panel queda debajo de los controles: llevarlo a la vista
    if (window.matchMedia('(max-width: 680px)').matches) {
        requestAnimationFrame(() => root.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }

    // ── Escenario ─────────────────────────────────────────────────────
    function paintStage(k, animate) {
        if (teaseTimer) { clearTimeout(teaseTimer); teaseTimer = null; }
        if (pendingK >= 0 && pendingK !== k) commitReveal(pendingK);
        const it = items[k];
        stageIndex = k;
        stageFront.style.backgroundImage = `url('${it.card.images?.large || it.card.images?.small || ''}')`;
        stageCard.className = `pv-stage-card pv-tier-${tierOf(it.price)}`;
        stageCard.querySelector(':scope > .gone-stamp')?.remove();
        if (it.gone) goneStamp(stageCard, it.gone);
        stageNew.hidden = !it.isNew;

        // El nombre y el precio solo se escriben cuando la carta ya se ha dado la vuelta
        // (antes se cambiaban al momento y, durante el fundido, se veía el precio de la siguiente)
        const fillInfo = () => {
            infoName.textContent = it.card.name || '';
            infoRarity.textContent = it.card.rarity || 'Sin rareza';
            infoPrice.textContent = fmt(it);
            infoPrice.className = `pv-info-price pv-tier-text-${tierOf(it.price)}`;
            infoZoom.hidden = !finished;
        };

        if (infoTimer) clearTimeout(infoTimer);
        if (!animate) {
            fillInfo();
            stageInner.style.transition = 'none';
            stageCard.classList.add('pv-flipped');
            stageInfo.classList.add('pv-show');
            void stageInner.offsetWidth;
            stageInner.style.transition = '';
            return;
        }
        // Volver a dorso sin animación y voltear con animación (la ficha se oculta al instante, sin fundido)
        stageInfo.style.transition = 'none';
        stageInfo.classList.remove('pv-show');
        void stageInfo.offsetWidth;
        stageInfo.style.transition = '';
        stageInner.style.transition = 'none';
        stageCard.classList.remove('pv-flipped');
        void stageInner.offsetWidth;
        stageInner.style.transition = '';
        const isLast = k === TOTAL - 1;
        if (isLast) stageCard.classList.add('pv-last');

        // Carta valiosa: primero el dorso "avisa" con el borde y luego gira
        const tier = tierOf(it.price);
        const tease = TEASE_MS[tier] || 0;
        pendingK = k;
        const doFlip = () => {
            teaseTimer = null;
            stageCard.classList.remove('pv-tease');
            stageCard.classList.add('pv-flipped');
            onFlip(it, tier);
            // Añadir a la bandeja cuando el giro ya ha terminado
            const flipMs = isLast ? 1150 : 550;
            setTimeout(() => { if (pendingK === k) commitReveal(k); }, flipMs);
            infoTimer = setTimeout(() => { fillInfo(); stageInfo.classList.add('pv-show'); }, isLast ? 900 : 300);
        };
        flipNow = doFlip;
        if (tease > 0) {
            stageCard.classList.add('pv-tease');
            sfx.play('flip');
            teaseTimer = setTimeout(doFlip, tease);
        } else {
            requestAnimationFrame(doFlip);
        }
    }

    // Efectos al girar: sonido, chispas y sacudida según el precio
    function onFlip(it, tier) {
        if (tier === 0) { if (it.isNew) sfx.playNew(); else sfx.play('flip'); return; }
        if (tier >= 3) {
            sfx.play('epic');
            document.body.style.transition = 'background-color 0.1s';
            document.body.style.backgroundColor = tier >= 4 ? '#ff00ff33' : '#fff70044';
            setTimeout(() => document.body.style.backgroundColor = '', 250);
        } else if (tier === 2) sfx.play('rare');
        else sfx.play('hit');
        if (tier >= 2) burstSparks(tier);
        if (tier >= 3) {
            root.classList.remove('pv-shake');
            void root.offsetWidth;
            root.classList.add('pv-shake');
        }
    }

    function burstSparks(tier) {
        const count = [0, 0, 14, 24, 40][tier];
        const box = el('div', `pv-sparks pv-sparks-${tier}`);
        for (let i = 0; i < count; i++) {
            const sp = el('span', 'pv-spark');
            const ang = Math.random() * Math.PI * 2;
            const dist = 120 + Math.random() * (tier >= 4 ? 220 : 140);
            sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
            sp.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
            sp.style.setProperty('--d', `${0.7 + Math.random() * 0.7}s`);
            sp.style.setProperty('--s', `${4 + Math.random() * (tier >= 3 ? 8 : 5)}px`);
            if (tier >= 4) sp.style.setProperty('--h', `${Math.floor(Math.random() * 360)}`);
            box.appendChild(sp);
        }
        stageCard.appendChild(box);
        setTimeout(() => box.remove(), 1600);
    }

    function updateHeader() {
        headProg.textContent = `${revealed} / ${TOTAL}`;
        headValNum.textContent = `$${currentPackProfit.toFixed(2)}`;
        headVal.classList.toggle('pv-profit', currentPackProfit >= packCost);
        const left = TOTAL - revealed;
        deckCount.textContent = left > 0 ? `${left} restante${left === 1 ? '' : 's'}` : 'Sobre vacío';
        deck.classList.toggle('pv-empty', left === 0);
        deckStack.style.setProperty('--pv-layers', String(Math.min(left, 3)));
    }

    function fillSlot(k) {
        const it = items[k];
        const s = slots[k];
        s.textContent = '';
        s.disabled = false;
        s.className = `pv-slot pv-filled pv-tier-${tierOf(it.price)}`;
        s.style.backgroundImage = `url('${it.card.images?.small || it.card.images?.large || ''}')`;
        s.setAttribute('aria-label', `${it.card.name}, ${fmt(it)}`);
        s.appendChild(el('span', 'pv-slot-price', fmt(it)));
        if (it.isNew) s.appendChild(el('span', 'pv-slot-new', 'Nueva'));
        if (it.gone) goneStamp(s, it.gone);
        s.onclick = () => { paintStage(k, false); markActiveSlot(k); };
        // En móvil la bandeja es una tira: llevar la última carta a la vista
        const left = s.offsetLeft - (tray.clientWidth - s.offsetWidth) / 2;
        tray.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    }

    function markActiveSlot(k) {
        slots.forEach((s, j) => s.classList.toggle('pv-active', j === k));
    }

    // ── Abrir el sobre ────────────────────────────────────────────────
    function openPack() {
        if (opened || packEl.classList.contains('pv-tearing')) return;
        packEl.classList.add('pv-tearing');
        sfx.play('flip');
        if (isGod) showGodBanner();
        setTimeout(() => {
            packEl.classList.add('pv-gone');
            root.classList.remove('pv-sealed');
            opened = true;
            hint.textContent = isTouch
                ? 'Toca el mazo o la carta para revelar la siguiente'
                : 'Pulsa el mazo, la carta o la barra espaciadora para revelar';
            // Sonido de cartas colocándose
            for (let k = 0; k < 3; k++) {
                setTimeout(() => {
                    if (!sfxVol()) return;
                    const s = sfx.place.cloneNode();
                    s.volume = Math.min(1, 0.7 * sfxVol());
                    s.play().catch(() => {});
                    setTimeout(() => { s.pause(); s.currentTime = 0; }, 350);
                }, k * 120);
            }
            setTimeout(() => packEl.remove(), 500);
            if (autoRevealActive) autoRevealTimeout = setTimeout(() => revealNext(false), isGod ? 2600 : 700);
        }, 650);
    }

    function showGodBanner() {
        // Sorpresa: el sobre parece normal hasta que se rasga
        sfx.play('epic');
        packEl.classList.add('pv-pack-god');
        root.classList.add('pv-god');
        headSet.textContent = `✦ GOD PACK · ${setInfo.name || ''}`;
        const banner = el('div', 'pv-god-banner');
        banner.append(el('span', 'pv-god-title', 'GOD PACK'), el('span', 'pv-god-sub', '¡Todas las cartas de este sobre son hits!'));
        root.appendChild(banner);
        burstSparks(4);
        setTimeout(() => banner.classList.add('pv-out'), 2200);
        setTimeout(() => banner.remove(), 2800);
    }

    // ── Revelar la siguiente carta ────────────────────────────────────
    function revealNext(manual = true) {
        if (!opened) { openPack(); return; }
        if (finished || revealed >= TOTAL) return;
        // Si la carta valiosa aún está "avisando", un clic la gira ya
        if (teaseTimer && manual) { clearTimeout(teaseTimer); flipNow && flipNow(); return; }
        if (busy) {
            // Pulsar rápido salta la espera (como antes con la barra espaciadora)
            if (!manual) return;
            if (lockTimer) clearTimeout(lockTimer);
            busy = false;
        }
        if (autoRevealTimeout) { clearTimeout(autoRevealTimeout); autoRevealTimeout = null; }

        busy = true;
        const k = revealed;
        const it = items[k];
        const tier = tierOf(it.price);

        // La carta se guarda ya en el inventario, pero la bandeja, el valor del sobre
        // y el nombre NO se enseñan hasta que termina de girar (commitReveal)
        revealed++;
        addCardToInventory(it.card.id, it.price);
        if (_pvLast && _pvLast.pack === pack) _pvLast.left = items.slice(revealed).map(x => ({ id: x.card.id, price: x.price }));
        refreshUI();

        slots[k].classList.add('pv-pending');
        markActiveSlot(k);
        updateHeader();
        paintStage(k, true);

        // Tiempo de espera según valor (sonidos y efectos van en onFlip, al girar)
        let wait = [450, 900, 1500, 2500, 3000][tier] + (TEASE_MS[tier] || 0);
        if (k === TOTAL - 1) wait = Math.max(wait, 1300);

        lockTimer = setTimeout(() => {
            busy = false;
            stageCard.classList.remove('pv-last');
            if (revealed >= TOTAL) { finish(); return; }
            if (autoRevealActive) autoRevealTimeout = setTimeout(() => revealNext(false), 550);
        }, wait);
    }

    // ── Final del sobre: resumen en la misma pantalla ─────────────────
    function finish() {
        if (finished) return;
        for (let j = 0; j < TOTAL; j++) commitReveal(j);
        finished = true;
        root.classList.add('pv-can-zoom');
        packSessionActive = false;
        if (_pvLast && _pvLast.pack === pack) _pvLast = null;
        if (autoRevealTimeout) { clearTimeout(autoRevealTimeout); autoRevealTimeout = null; }

        // Historial y desbloqueo de controles
        if (window._currentHistEntry) {
            window._currentHistEntry.profit = currentPackProfit;
            window._currentHistEntry.net    = currentPackProfit - window._currentHistEntry.cost;
            window._currentHistEntry = null;
        }
        openBtn.disabled = false;
        updateOpenButton();
        setSelector.disabled = false;
        orderSelector.disabled = false;

        const best = items.reduce((a, b) => (b.price > a.price ? b : a), items[0]);
        const net  = currentPackProfit - packCost;
        try { achPack(items.map(it => ({ card: it.card, price: it.price })), packCost, { god: isGod }); } catch (_) {}

        summary.textContent = '';
        const stats = el('div', 'pv-sum-stats');
        const stat = (label, value, cls) => {
            const box = el('div', 'pv-sum-stat');
            box.append(el('span', 'pv-sum-label', label), el('span', `pv-sum-value ${cls || ''}`, value));
            return box;
        };
        stats.append(
            stat('Mejor carta', `${best.card.name} · ${fmt(best)}`),
            stat('Valor total', `$${currentPackProfit.toFixed(2)}`),
            stat('Neto', `${net >= 0 ? '+' : '−'}$${Math.abs(net).toFixed(2)}`, net >= 0 ? 'pv-pos' : 'pv-neg')
        );
        const actions = el('div', 'pv-sum-actions');
        // Las cartas ya están en el álbum: un botón lleva al ticket (con todas las opciones) y el otro abre otro
        const saveBtn = el('button', 'pv-btn-secondary', boxCtx ? '📦 Volver a la caja' : '← Volver a la tienda');
        saveBtn.type = 'button';
        const againBtn = el('button', 'pv-btn-primary', boxCtx ? boxCtx.nextLabel() : `Otro sobre · $${packCost.toFixed(2)}`);
        againBtn.type = 'button';
        const qs = quickSellBtn(() => items.map((it, k) => ({ it, stamp: kind => { goneStamp(slots[k], kind); if (stageIndex === k) goneStamp(stageCard, kind); } })), { label: 'Venta rápida', cls: 'pv-btn-secondary' });
        actions.append(qs, saveBtn, againBtn);
        if (boxCtx) boxCtx.onDone({ value: currentPackProfit, best, items });
        const newCount = items.filter(x => x.isNew).length;
        if (newCount) summary.append(el('div', 'pv-sum-new', newCount === 1 ? '1 carta nueva para tu colección' : `${newCount} cartas nuevas para tu colección`));
        // 2.0 · El resumen es un ticket de caja
        summary.append(packReceipt({ title: `${setInfo.name || 'Sobre'} · 1 sobre`, items, cost: packCost, god: isGod, newCount }), stats, actions);
        summary.hidden = false;
        hint.hidden = true;

        // Mostrar la mejor carta en el escenario
        const bestIdx = items.indexOf(best);
        paintStage(bestIdx, false);
        markActiveSlot(bestIdx);

        if (boxCtx) {
            saveBtn.onclick = () => { saveBtn.disabled = true; againBtn.disabled = true; boxCtx.onBack(); };
            againBtn.onclick = () => { if (againBtn.disabled) return; saveBtn.disabled = true; againBtn.disabled = true; boxCtx.onNext(); };
            if (autoRevealActive) setTimeout(() => { if (root.isConnected && !againBtn.disabled) againBtn.click(); }, 2500);
            return;
        }

        saveBtn.onclick = () => {
            saveBtn.disabled = true;
            root.classList.add('pv-saving');
            setTimeout(() => {
                if (!root.isConnected) return;
                backToShop();
            }, 250);
        };
        againBtn.onclick = async () => {
            if (againBtn.disabled || packOpenInProgress) return;
            // Bloquear el resumen mientras se compra el siguiente sobre
            againBtn.disabled = true;
            saveBtn.disabled = true;           // también cancela el guardado automático
            actions.classList.add('pv-busy');
            againBtn.textContent = 'Comprobando precios...';
            await doOpenPacks(1);
            // Si no se llegó a abrir (sin saldo, error...) se restauran los botones
            if (root.isConnected) {
                againBtn.disabled = false;
                saveBtn.disabled = false;
                actions.classList.remove('pv-busy');
                againBtn.textContent = `Otro sobre · $${packCost.toFixed(2)}`;
            }
        };

        // Con auto activado se guarda solo
        if (autoRevealActive) setTimeout(() => { if (root.isConnected && !saveBtn.disabled) saveBtn.click(); }, 3000);
    }

    // ── Eventos ───────────────────────────────────────────────────────
    packEl.addEventListener('click', openPack);
    deck.addEventListener('click', () => revealNext(true));
    stageCard.addEventListener('click', () => {
        if (!finished && revealed < TOTAL) { revealNext(true); return; }
        // La última carta aún «avisando» con el borde: un toque la gira, NO la amplía
        if (teaseTimer) { clearTimeout(teaseTimer); flipNow && flipNow(); return; }
        // Solo se amplía en el resumen (con el sobre ya abierto entero): así no se vende nada a medias
        if (finished && stageIndex >= 0) zoomPackCard(stageIndex);
    });
    stageCard.addEventListener('keydown', (e) => { if (e.key === 'Enter') stageCard.click(); });
    infoZoom.addEventListener('click', () => {
        if (finished && stageIndex >= 0) zoomPackCard(stageIndex);
    });
    function zoomPackCard(k) {
        summaryZoom(items[k], kind => { goneStamp(slots[k], kind); if (stageIndex === k) goneStamp(stageCard, kind); });
    }

    // Barra espaciadora y botón Auto usan esta función
    flipNextCard = () => (opened ? revealNext(true) : openPack());

    updateHeader();
    if (autoRevealActive) autoRevealTimeout = setTimeout(openPack, 700);
}

// Programa el volteo automático de la siguiente carta sin voltear
function scheduleNextAutoFlip(cardDivs, pack) {
    if (autoRevealTimeout) clearTimeout(autoRevealTimeout);
    if (!autoRevealActive) return;

    // El TOP del mazo es la ÚLTIMA carta sin voltear (mayor índice en el array)
    const sinVoltear = cardDivs.filter(({ div }) => !div.classList.contains('flipped'));
    if (sinVoltear.length === 0) return; // todas volteadas

    const top = sinVoltear[sinVoltear.length - 1]; // último = encima del mazo

    autoRevealTimeout = setTimeout(() => {
        if (!autoRevealActive) return;
        if (!top.div.classList.contains('flipped')) {
            top.div.dispatchEvent(new CustomEvent('flipme'));
        }
    }, 900);
}

function moveToSide(cardEl, index) {
    const isLeft = index < 5;
    const containerW = packContainer.offsetWidth;
    const cardW = cardEl.offsetWidth || 120;

    // En móvil (contenedor < 600px) usamos posicionamiento proporcional
    const isMobile = containerW < 600;

    let xPos, yPos, rotation, scale;

    if (isMobile) {
        // Desplazamiento lateral: ~30% del ancho del contenedor + pequeño escalonado
        const sideOffset = containerW * 0.30 + (index % 5) * 4;
        xPos = isLeft ? -sideOffset : sideOffset;
        // Escalonado vertical compacto para que no se salgan por arriba/abajo
        yPos = (index % 5) * (cardW * 0.45) - (cardW * 0.9);
        rotation = isLeft ? -8 : 8;
        scale = 0.48;
    } else {
        // PC: comportamiento original
        xPos = isLeft ? -350 - (index * 20) : 350 + ((index - 5) * 20);
        yPos = (index % 5) * 30 - 60;
        rotation = isLeft ? -10 : 10;
        scale = 0.7;
    }

    cardEl.style.transform = `translate(${xPos}px, ${yPos}px) scale(${scale}) rotate(${rotation}deg)`;
}

async function updatePriceLive(cardId, modalPriceTag, sellBtn, backupPrice, cardObj = null) {
    console.log(`API: Actualizando precio para ${cardId}...`);
    modalPriceTag.innerText = "Buscando...";
    const refreshBtn = document.getElementById('refresh-price-btn');
    if (refreshBtn) {
        refreshBtn.style.opacity = "0.5";
        refreshBtn.disabled = true;
    }
    const backup = backupPrice || 0;

    try {
        let card, info;
        // 1) TCGdex: fuente principal (carta identificada por colección y número, precio del día)
        const fresh = cardObj?.set ? await fetchTcgdexPrice(cardObj, { force: true }) : null;
        if (fresh > 0) {
            card = cardObj;
            info = { price: fresh, source: 'tcgdex', estimated: false };
        } else try {
            card = await fetchCardById(cardId);
            // 1) Cardmarket / TCGplayer vía pokemontcg.io  2) si no hay, TCGdex
            info = resolveCardPrice(card);
            if (info.estimated) {
                await fetchTcgdexPrice(card);
                info = resolveCardPrice(card);
            }
        } catch (apiErr) {
            // pokemontcg.io no responde: se pregunta directamente a TCGdex (otra base de datos con precios de Cardmarket)
            if (!cardObj?.set) throw apiErr;
            const px = await fetchTcgdexPrice(cardObj);
            if (!(px > 0)) throw apiErr;
            card = cardObj;
            info = { price: px, source: 'tcgdex', estimated: false };
        }

        // Un precio real manda siempre. Una simple estimación nunca empeora el que ya tenías.
        let newPrice = info.price;
        if (info.estimated && backup > newPrice) newPrice = backup;

        modalPriceTag.innerText = `${info.estimated ? '~' : ''}$${newPrice.toFixed(2)}`;
        modalPriceTag.style.color = info.estimated ? "#ffeb3b" : "#00ff00";

        if (sellBtn) {
            sellBtn.innerText = `AL MAYORISTA · $${ws(newPrice).toFixed(2)}`;
            sellBtn.onclick = () => ejecutarVenta(card, newPrice);
        }

        const inv = getInventoryData();
        if (inv.owned_cards[cardId]) {
            inv.owned_cards[cardId].lastPrice = newPrice;
            saveInventoryData(inv);
        }
        // El álbum de detrás se pone al día (antes seguía con el precio viejo hasta recargar la página)
        try { if (albumScreen.style.display === 'block') renderAlbum(); } catch (_) {}

        console.log(`Precio actualizado para ${cardId}: $${newPrice.toFixed(2)} (${info.source})`);
        showToast(info.estimated ? `Sin precio de mercado: se queda en $${newPrice.toFixed(2)} (estimado)` : `Precio actualizado: $${newPrice.toFixed(2)}`, info.estimated ? 'info' : 'success', 3000);

    } catch (e) {
        console.error("Error actualizando precio:", e);
        // Si falla la red, mantenemos el precio que tenía
        modalPriceTag.innerText = `$${backup.toFixed(2)}`;
        modalPriceTag.style.color = "#ffeb3b"; // amarillo = dato viejo
        showToast('Las bases de datos de precios no responden ahora mismo. Se mantiene el último precio.', 'warning', 4000);
    } finally {
        if (refreshBtn) {
            refreshBtn.style.opacity = "1";
            refreshBtn.disabled = false;
        }
    }
}

function setMultiButtonsEnabled(on) {
    document.querySelectorAll('.multi-open-btn').forEach(b => { b.disabled = !on; });
}

function updateOpenButton() {
    // Sin colección cargada correctamente no se puede abrir nada (ni x1 ni x5/x10)
    if (!currentSetData) {
        if (openBtn) openBtn.disabled = true;
        setMultiButtonsEnabled(false);
        return;
    }
    if (openBtn) {
        openBtn.disabled = false;
        openBtn.innerText = `Comprar y abrir · $${currentPackPrice.toFixed(2)}`;
    }
    const btn5  = document.getElementById('open-5-btn');
    const btn10 = document.getElementById('open-10-btn');
    if (btn5)  { btn5.disabled  = false; btn5.innerText  = `5 sobres · $${(currentPackPrice * 5).toFixed(2)}`; }
    if (btn10) { btn10.disabled = false; btn10.innerText = `10 sobres · $${(currentPackPrice * 10).toFixed(2)}`; }
}

// Zoom de una carta que te ha tocado: si aún la tienes, con su ficha (vender · VG · cerrar)
// ── Cartas de un resumen (1, 5, 10 sobres o caja): cada una es una copia con su propia vida.
// Si desde su ficha la vendes o la mandas a VaultGrade, en el resumen queda apagada con un sello
// («Vendida» / «Gradeada») y al tocarla otra vez solo se ve la foto.
var zoomSource = null;   // { id, onGone } de la carta del resumen que está ampliada ahora
function goneStamp(el, kind) {
    if (!el) return;
    el.classList.add('is-gone');
    el.querySelector(':scope > .gone-stamp')?.remove();
    const st = document.createElement('i');
    st.className = `gone-stamp is-${kind}`;
    st.textContent = kind === 'sold' ? 'Vendida' : kind === 'vit' ? 'En la vitrina' : 'Gradeada';
    el.appendChild(st);
}
function summaryZoom(it, onGone) {
    if (it.gone) { openZoom(it.card, it.price, false); return; }   // ya no es tuya: solo la foto
    const own = getInventoryData().owned_cards?.[it.card.id];
    const has = (own?.quantity || 0) > 0;
    zoomSource = { id: it.card.id, onGone: kind => { it.gone = kind; onGone(kind); } };
    openZoom(it.card, (has && own.lastPrice) || it.price, has, { fromSummary: true });
}
function zoomGoneHook(cardId, kind) {
    if (!zoomSource || zoomSource.id !== cardId) return;
    const z = zoomSource;
    zoomSource = null;
    z.onGone(kind);
}
// ── Venta rápida de un resumen: vende las cartas que siguen «vivas» (no las vendidas/gradeadas ni las bloqueadas)
// entries: [{ it: {card, price, gone}, stamp: kind => void }]  ·  getEntries puede ser asíncrono (caja)
function quickSellBtn(getEntries, { label = 'Venta rápida', cls = '' } = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `qs-btn ${cls}`;
    btn.textContent = label;
    let entries = null, sold = false;
    const plan = keepLast => {
        const owned = getInventoryData().owned_cards || {};
        const left = {};
        const out = [];
        entries.filter(e => !e.it.gone).forEach(e => {
            const id = e.it.card.id;
            if (left[id] == null) { const it = owned[id]; left[id] = { q: it?.quantity || 0, free: Math.max(0, (it?.quantity || 0) - (it?.locked ? 1 : 0)) }; }
            const L = left[id];
            if (L.free <= 0) return;                       // bloqueada o ya no está
            if (keepLast && L.q <= 1) return;              // sería tu última copia
            L.q--; L.free--;
            out.push(e);
        });
        return out;
    };
    btn.onclick = async () => {
        if (sold) return;
        btn.disabled = true;
        try { entries = entries || await getEntries(); } catch (_) { entries = []; }
        btn.disabled = false;
        document.querySelector('.ship-overlay')?.remove();
        const ov = document.createElement('div');
        ov.className = 'ship-overlay';
        const form = document.createElement('div');
        form.className = 'ship-form qs-form';
        form.setAttribute('role', 'dialog');
        form.setAttribute('aria-label', 'Venta rápida');
        form.innerHTML = `
            <div class="ship-head"><span>VENTA RÁPIDA</span><i>$</i></div>
            <p class="gd-note">Se las vendes al mayorista, que paga el ${Math.round(WS_PCT * 100)} % del mercado, las cartas de este resumen que sigan siendo tuyas. Las ya vendidas, gradeadas o puestas en la vitrina y las bloqueadas no cuentan.</p>
            <label class="qs-keep"><input type="checkbox" checked> Quedarme con las que no tenía (no vender mi última copia)</label>
            <div class="ship-block qs-sum"></div>
            <div class="ship-actions"><button type="button" class="ship-cancel">Cancelar</button><button type="button" class="ship-send">Vender</button></div>`;
        ov.appendChild(form);
        document.body.appendChild(ov);
        const keep = form.querySelector('.qs-keep input');
        const upd = () => {
            const L = plan(keep.checked);
            const v = L.reduce((a, e) => a + ws(e.it.price || 0), 0);
            const skipped = entries.filter(e => !e.it.gone).length - L.length;
            form.querySelector('.qs-sum').innerHTML = `<div class="ship-row"><span>Cartas a vender</span><b>${L.length}</b></div>${skipped ? `<div class="ship-row"><span>Se quedan en el álbum</span><b>${skipped}</b></div>` : ''}<div class="ship-row big"><span>Recibes</span><b>${money2(v)}</b></div>`;
            const send = form.querySelector('.ship-send');
            send.disabled = !L.length;
            send.textContent = L.length ? `Vender ${L.length} · ${money2(v)}` : 'Nada que vender';
        };
        keep.onchange = upd;
        upd();
        const close = () => ov.remove();
        ov.addEventListener('click', e => { if (e.target === ov) close(); });
        form.querySelector('.ship-cancel').onclick = close;
        form.querySelector('.ship-send').onclick = () => {
            const L = plan(keep.checked);
            let n = 0, v = 0;
            L.forEach(e => {
                if (sellCard(e.it.card.id, ws(e.it.price || 0), 1)) { n++; v += ws(e.it.price || 0); e.it.gone = 'sold'; try { e.stamp('sold'); } catch (_) {} }
            });
            close();
            refreshUI();
            if (albumScreen.style.display === 'block') renderAlbum();
            if (n) {
                showToast(`💰 Venta rápida: ${n === 1 ? '1 carta' : `${n} cartas`} por ${money2(v)}`, 'gold', 3500);
                if (!entries.some(e => !e.it.gone)) { sold = true; btn.disabled = true; btn.textContent = 'Todo vendido'; }
            }
        };
    };
    return btn;
}
function zoomGot(card, price) {
    const own = getInventoryData().owned_cards?.[card.id];
    const has = (own?.quantity || 0) > 0;
    openZoom(card, (has && own.lastPrice) || price, has);
}

function openZoom(card, price, canSell, opts = {}) {
    if (!opts.fromSummary) zoomSource = null;
    const zSrc = opts.fromSummary && zoomSource?.id === card.id ? zoomSource : null;
    // Carta que no tienes: se ve igual de grande, pero en blanco y negro
    modalOverlay.classList.toggle('is-missing', !!opts.missing);
    // Quitamos la ficha anterior ANTES de reutilizar botones: si se cerró pulsando fuera,
    // el «Vender» viejo seguía dentro y el nuevo «Enviar a VaultGrade» se perdía con ella.
    document.getElementById('sheet-panel')?.remove();
    document.getElementById('zoom-close-btn')?.remove();

    const psaActions = document.getElementById('psa-actions');
    if (psaActions) psaActions.remove();

    zoomedCard.style.backgroundImage = `url('${card.images.large}')`;
    modalOverlay.style.display = 'flex';
    
    let currentPrice = price || 0;
    if (currentPrice === 0) {
        const data = getInventoryData();
        currentPrice = data.owned_cards[card.id]?.lastPrice || 1.50;
    }


    // --- ETIQUETA PEQUEÑA (TAMAÑO AJUSTADO TOTAL) ---
    const oldTag = document.getElementById('modal-price-tag');
    if (oldTag) oldTag.remove();

    let modalPriceTag = document.createElement('div');
    modalPriceTag.id = 'modal-price-tag';
    modalPriceTag.innerText = `$${currentPrice.toFixed(2)}`;

    Object.assign(modalPriceTag.style, {
        position: 'absolute',
        top: '-50px',
        left: '-90px',          // Fuera de la carta a la izquierda
        
        // Ajuste de tamaño (Fit total)
        width: 'fit-content',
        height: 'fit-content',  // Forzamos que no se estire hacia abajo
        minHeight: 'auto',      // Resetea cualquier mínimo que pueda heredar
        
        backgroundColor: '#28a745',
        color: 'white',
        padding: '4px 8px',     // Espaciado interno pequeño
        borderRadius: '4px',
        fontSize: '20px',
        fontWeight: 'bold',
        zIndex: '1000',
        
        boxShadow: '0 2px 4px rgba(0,0,0,0.5)',
        whiteSpace: 'nowrap',
        display: 'block',
        lineHeight: '1',        // Asegura que el alto sea solo el de la línea de texto
        alignSelf: 'flex-start' // IMPORTANTE: Evita que el Flexbox padre lo estire
    });

    // La etiqueta verde suelta ya no se usa: el precio solo aparece dentro de la ficha de papel
    if (canSell) document.querySelector('.modal-content').appendChild(modalPriceTag);


    // 2. Tools (Lápiz y Refresh)
    let toolsContainer = document.getElementById('modal-tools') || document.createElement('div');
    toolsContainer.id = 'modal-tools';
    if (!toolsContainer.parentNode) document.querySelector('.modal-content').appendChild(toolsContainer);
    toolsContainer.innerHTML = '';

    // 3. Botón de Vender
    let sellBtn = document.getElementById('sell-button') || document.createElement('button');
    sellBtn.id = 'sell-button';
    if (!sellBtn.parentNode) document.querySelector('.modal-content').appendChild(sellBtn);

    document.getElementById('market-link-btn')?.remove();
    let marketLink = null;

    const zFree = canSell ? freeCopies(card.id) : 0;
    const zLocked = canSell ? !!lockedCopies(card.id) : false;
    if (canSell) {
        sellBtn.style.display = 'block';
        sellBtn.disabled = zFree <= 0;
        sellBtn.innerText = zFree <= 0 ? '🔒 Bloqueada · no se vende' : `AL MAYORISTA · $${ws(currentPrice).toFixed(2)}`;
        sellBtn.title = `Venta inmediata al mayorista: el ${Math.round(WS_PCT * 100)} % del mercado. Para cobrar el precio entero, ponla en la vitrina.`;
        sellBtn.onclick = () => ejecutarVenta(card, currentPrice);
        sellBtn.style.marginBottom = "10px"; // Separación del botón de VaultGrade

        // 2.0 · ponerla en la vitrina sin salir del álbum
        document.getElementById('vit-put-btn')?.remove();
        if (zFree > 0) {
            const vb = document.createElement('button');
            vb.id = 'vit-put-btn';
            vb.type = 'button';
            vb.className = 'vit-put-btn';
            vb.innerHTML = '🏷️ Vender en la vitrina';
            vb.onclick = e => { e.stopPropagation(); vitPutFrom('card', card.id, () => { modalOverlay.style.display = 'none'; if (zSrc && zoomSource === zSrc) zoomGoneHook(card.id, 'vit'); }); };
            sellBtn.after(vb);
        }

        const refreshBtn = document.createElement('button');
        refreshBtn.id = 'refresh-price-btn';
        refreshBtn.innerHTML = '↻';
        refreshBtn.onclick = (e) => { e.stopPropagation(); updatePriceLive(card.id, modalPriceTag, sellBtn, currentPrice, card); };
        toolsContainer.appendChild(refreshBtn);

        // Botón de edición manual eliminado (opción D: precios automáticos)

        // (Enlace a CardMarket eliminado: no se ofrece esa opción)
        
    } else {
        sellBtn.style.display = 'none';
        if (marketLink) marketLink.style.display = 'none';
    }

    // --- BOTÓN DE GRADEO VG ---
    if (canSell) {
        const oldBtn = document.getElementById('grade-psa-btn');
        if (oldBtn) oldBtn.remove();

        const gradeBtn = document.createElement('button');
        gradeBtn.id = 'grade-psa-btn';
        gradeBtn.innerText = "ENVIAR A VAULTGRADE";
        
        gradeBtn.style.cssText = `
            background: #d10000; 
            color: white; 
            width: 100%; 
            padding: 10px; 
            margin-top: 5px; 
            border: none; 
            border-radius: 5px; 
            font-weight: bold; 
            cursor: pointer;
            text-transform: uppercase;
        `;

        gradeBtn.innerText = zFree <= 0 ? '🔒 Bloqueada · no va a VaultGrade' : `Enviar a VaultGrade · $${gradeFeeCard(card).toFixed(2)}`;
        gradeBtn.disabled = zFree <= 0;
        gradeBtn.style.cssText = '';
        gradeBtn.onclick = () => openShipForm([card], { single: true, price: currentPrice, onSend: () => { if (zSrc && zoomSource === zSrc) zoomGoneHook(card.id, 'graded'); } });

        // TRUCO: Lo insertamos justo después del botón de Vender para que no se pierda al final
        sellBtn.insertAdjacentElement('afterend', gradeBtn);
    }

    // --- FICHA DE PAPEL al lado de la carta (estilo tienda) ---
    document.getElementById('sheet-panel')?.remove();
    const modalContent = document.querySelector('.modal-content');
    modalContent.classList.toggle('card-sheet', !!canSell);
    modalOverlay.classList.toggle('sheet-open', !!canSell);
    if (canSell) {
        const qty = getInventoryData().owned_cards[card.id]?.quantity || 0;
        const panel = document.createElement('div');
        panel.id = 'sheet-panel';
        panel.className = 'sheet-panel';
        panel.addEventListener('click', e => e.stopPropagation());
        const kicker = document.createElement('span');
        kicker.className = 'sheet-kicker';
        kicker.textContent = [card.set?.name, card.number ? `#${card.number}` : null].filter(Boolean).join(' · ');
        const title = document.createElement('h2');
        title.className = 'sheet-title';
        title.textContent = card.name;
        const meta = document.createElement('span');
        meta.className = 'sheet-meta';
        meta.textContent = [card.rarity, `tienes ${qty} copia${qty === 1 ? '' : 's'}`, zLocked ? '1 bloqueada' : null].filter(Boolean).join(' · ');
        const priceRow = document.createElement('div');
        priceRow.className = 'sheet-price';
        const lbl = document.createElement('span');
        lbl.textContent = 'Precio de mercado';
        priceRow.append(lbl, modalPriceTag, toolsContainer);
        toolsContainer.style.display = '';
        const actions = document.createElement('div');
        actions.className = 'sheet-actions';
        const gb = document.getElementById('grade-psa-btn');
        if (gb) actions.appendChild(gb);
        actions.appendChild(sellBtn);
        { const vb = document.getElementById('vit-put-btn'); if (vb) actions.appendChild(vb); }
        const lockBtn = document.createElement('button');
        lockBtn.type = 'button';
        lockBtn.className = `sheet-lock${zLocked ? ' is-on' : ''}`;
        lockBtn.innerHTML = `${LOCK_SVG}<span>${zLocked ? 'Desbloquear' : 'Bloquear una copia'}</span><small>${zLocked ? 'volverás a poder venderla o gradearla' : 'no se podrá vender ni mandar a VaultGrade'}</small>`;
        lockBtn.onclick = () => {
            const d = getInventoryData();
            const it = d.owned_cards[card.id];
            if (!it) return;
            if (it.locked) delete it.locked; else it.locked = true;
            saveInventoryData(d);
            sfx.play('place');
            showToast(it.locked ? `🔒 «${card.name}» bloqueada: 1 copia protegida` : `🔓 «${card.name}» desbloqueada`, 'info', 2500);
            if (albumScreen.style.display === 'block') renderAlbum();
            openZoom(card, price, canSell, opts);
        };
        actions.appendChild(lockBtn);
        panel.append(kicker, title, meta, priceRow, actions);
        if (marketLink && marketLink.style.display !== 'none') panel.appendChild(marketLink);
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'sheet-close';
        close.textContent = 'Cerrar';
        close.onclick = () => { modalOverlay.style.display = 'none'; };
        panel.appendChild(close);
        modalContent.appendChild(panel);
    } else {
        const x = document.createElement('button');
        x.type = 'button';
        x.id = 'zoom-close-btn';
        x.className = 'zoom-close';
        x.textContent = 'Cerrar';
        x.onclick = () => { modalOverlay.style.display = 'none'; };
        modalContent.appendChild(x);
    }
}

window._legacyZoomPSA = function(card, slab, index) {
    modalOverlay.classList.remove('is-missing');

    zoomedCard.style.backgroundImage = `url('${card.images.large}')`;
    modalOverlay.style.display = 'flex';
    const modalContent = document.querySelector('.modal-content');

    // --- LIMPIEZA DE BOTONES DE VENTA NORMAL ---
    const sellBtn = document.getElementById('sell-button');
    if (sellBtn) sellBtn.style.display = 'none'; // Ocultamos el botón azul

    const toolsBtn = document.getElementById('modal-tools');
    if (toolsBtn) toolsBtn.style.display = 'none'; // Ocultamos herramientas (lápiz/refresh)
    
    const priceTag = document.getElementById('modal-price-tag');
    if (priceTag) priceTag.style.display = 'none';
    // 1. LIMPIEZA TOTAL Y QUITAR PARTÍCULAS PREVIAS
    modalContent.classList.remove('psa-10-zoom-effect');
    removePSAParticles(); // Limpiamos las partículas del fondo si las hubiera

    document.getElementById('sheet-panel')?.remove();
    modalContent.classList.remove('card-sheet');
    modalOverlay.classList.remove('sheet-open');
    const elementsToRemove = ['modal-price-tag', 'modal-tools', 'psa-actions', 'grade-psa-btn', 'market-link-btn', 'regrade-tools-container', 'sell-button'];
    elementsToRemove.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.remove();
    });

    // 2. ACTIVAR EFECTOS SI ES UN 10 (Partículas en el fondo)
    if (slab.grade === 10) {
        modalContent.classList.add('psa-10-zoom-effect');
        createPSAParticles(); // Activamos el polvo de estrellas dorado
    }

    // Nueva lógica de multiplicadores VG
    let multi = 1;
    if (slab.grade === 10) multi = 10;
    else if (slab.grade === 9) multi = 3;
    else if (slab.grade === 8) multi = 1.5;
    else if (slab.grade === 7) multi = 1;
    else if (slab.grade === 6) multi = 0.85; // Empieza a valer menos
    else if (slab.grade === 5) multi = 0.7;
    else if (slab.grade === 4) multi = 0.5;
    else if (slab.grade <= 3) multi = 0.3;  // Nota muy baja, gran penalización

    if (slab.black && slab.grade >= 10) multi = BLACK_MULT;
    const currentPrice = vgTable(slab.cardId) ? slabValue(slab) : slab.basePrice * multi;

    const psaContainer = document.createElement('div');
    psaContainer.id = 'psa-actions';
    psaContainer.style.cssText = "width: 100%; display: flex; flex-direction: column; gap: 10px; margin-top: 15px;";
    
    // MANTENEMOS TU DISEÑO DORADO DE CABECERA
    const isBlackSlab = slab.black && slab.grade >= 10;
    const headerStyle = isBlackSlab
        ? "background: #111; border: 2px solid #C9A227; box-shadow: 0 0 18px rgba(255, 203, 5, 0.7);"
        : slab.grade === 10
        ? "background: linear-gradient(45deg, #bf953f, #fcf6ba, #b38728, #fcf6ba, #aa771c); box-shadow: 0 0 15px rgba(212, 175, 55, 0.8);" 
        : "background: #d10000;";
    const nRgZ = slabRegrades(slab), vgZ = !!vgTable(slab.cardId);

    psaContainer.innerHTML = `
        <div style="${headerStyle} color: ${isBlackSlab ? '#FFD54A' : slab.grade === 10 ? '#000' : '#fff'}; padding: 10px; border-radius: 5px; display: flex; justify-content: center; align-items: center; position: relative;">
            <div style="text-align: center;">
                <span style="font-size: 0.7rem; display: block; opacity: 0.9; text-transform: uppercase; font-weight: bold;">${isBlackSlab ? (vgZ ? 'Black Label' : 'Black Label · ×' + BLACK_MULT) : slab.grade >= 10 ? 'Gem Mint' : slab.grade >= 9.5 ? 'Gem Mint · 9.5' : 'Certificación VG'}</span>
                <b style="font-size: 1.6rem; letter-spacing: 1px;">VG ${slab.grade}</b>
            </div>
        </div>
        ${canRegradeSlab(slab) ? `
            <button type="button" class="psa-zoom-regrade${slab.grade >= 10 ? ' is-black-hunt' : ''}" onclick="event.stopPropagation(); handleRegradePSA(${index})">
                ${slab.grade >= 10 ? '★ Buscar Black Label' : '↻ Regradear'} · $${regradeFee(slab).toFixed(2)}
                <small>${slab.grade >= 10 && !vgZ ? '1 de cada 50.000 · ' : ''}${nRgZ + 1}.º intento${nRgZ ? ` · R${nRgZ}` : ''} · el siguiente, el doble</small>
            </button>` : isBlackSlab ? '<div class="psa-zoom-regrade is-off">Black Label · no se puede mejorar</div>' : ''}

        <div style="background: #1a1a1a; border: 1px solid ${slab.grade === 10 ? '#bf953f' : '#444'}; padding: 12px; border-radius: 5px; text-align: center;">
            <div style="color: #28a745; font-weight: bold; font-size: 1.2rem; margin-bottom: 5px;">
                Valor de Colección: $${currentPrice.toFixed(2)}
            </div>
            <div style="color: gold; font-size: 0.65rem; border-top: 1px solid #333; margin-top: 5px; padding-top: 8px; display: flex; justify-content: space-around;">
                <span>CERT: #${slab.certNumber}</span>
                <span>${nRgZ ? `REGRADEADO: ${regradeTimesTxt(nRgZ).toUpperCase()}` : 'SIN REGRADEAR'}</span>
            </div>
        </div>
        
        ${slab.subs ? `<div class="psa-subs">${slab.subs.map(s => `<span>${s.label} <b>${s.value}</b></span>`).join('')}</div>` : ''}
        <button onclick="handleAuctionPSA(${index})" style="background: gold; color: black; width: 100%; padding: 12px; font-weight: bold; border-radius: 5px; cursor: pointer; border: none; text-transform: uppercase;">
            Subastar Gema Mint
        </button>
    `;

    psaContainer.addEventListener('click', e => e.stopPropagation());
    modalContent.appendChild(psaContainer);
};

// --- SISTEMA DE PARTÍCULAS DORADAS VG 10 ---
function createPSAParticles() {
    const modalOverlay = document.getElementById('modal-overlay');
    
    // Creamos un contenedor para las partículas (para borrarlas fácil)
    const particleContainer = document.createElement('div');
    particleContainer.id = 'psa-particle-container';
    particleContainer.style.cssText = "position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1;";
    modalOverlay.appendChild(particleContainer);

    const NUM_PARTICLES = 50;

    for (let i = 0; i < NUM_PARTICLES; i++) {
        const particle = document.createElement('div');
        particle.className = 'psa-particle';
        
        // Posición inicial aleatoria
        particle.style.left = Math.random() * 100 + '%';
        particle.style.top = Math.random() * 100 + '%';
        
        // Tamaño aleatorio
        const size = Math.random() * 4 + 1;
        particle.style.width = size + 'px';
        particle.style.height = size + 'px';
        
        // Opacidad aleatoria
        particle.style.opacity = Math.random();
        
        // Animación aleatoria (velocidad y retraso)
        particle.style.animation = `psa-particle-float ${Math.random() * 10 + 5}s linear infinite`;
        particle.style.animationDelay = Math.random() * 5 + 's';

        particleContainer.appendChild(particle);
    }
}

function removePSAParticles() {
    const container = document.getElementById('psa-particle-container');
    if (container) container.remove();
}

async function ejecutarVenta(card, precio) {
    precio = ws(precio);   // el mayorista paga el 60 %
    const cantPoseida = freeCopies(card.id);   // sin contar la copia bloqueada
    if (cantPoseida <= 0) { if (lockedCopies(card.id)) showToast('🔒 Esta carta está bloqueada', 'warning'); return; }

    let cantidadAVender = 1;
    if (cantPoseida > 1) {
        const n = await pvAsk({ k: 'Vender', title: '¿Cuántas vendes?', text: `Puedes vender ${cantPoseida} copias${lockedCopies(card.id) ? ' (la bloqueada no cuenta)' : ''}. Cada una se vende por $${precio.toFixed(2)}.`, ok: 'Vender', input: { label: 'Copias', value: cantPoseida, min: 1, max: cantPoseida, step: 1, error: `Elige entre 1 y ${cantPoseida}.` } });
        if (n === null) return;
        cantidadAVender = Math.floor(n);
    } else {
        if (!(await pvAsk({ k: 'Vender', title: 'Vender carta', text: `El mayorista te la compra ya por $${precio.toFixed(2)} (el ${Math.round(WS_PCT * 100)} % del mercado). Si la pones en la vitrina, cobras el precio entero.`, ok: `Vender por $${precio.toFixed(2)}`, cancel: 'No' }))) return;
    }

    if (isNaN(cantidadAVender) || cantidadAVender <= 0 || cantidadAVender > cantPoseida) {
        showToast('Cantidad no válida.', 'warning'); return;
    }

    if (sellCard(card.id, precio, cantidadAVender)) {
        zoomGoneHook(card.id, 'sold');
        modalOverlay.style.display = 'none';
        refreshUI();
        renderAlbum();
    }
}



// ═══════════════════════════════════════════════════════════════
//  MERCADO NEGRO
// ═══════════════════════════════════════════════════════════════

const SHOP_REFRESH_MS  = 30 * 60 * 1000;
const SHOP_STORAGE_KEY = 'pokesim_shop';
const SHOP_NUM_CARDS   = 8;

function getShopCardPool() {
    const pool = [];
    Object.keys(localStorage).forEach(key => {
        if (key.startsWith('set_cache_')) {
            try {
                const cards = JSON.parse(localStorage.getItem(key));
                if (Array.isArray(cards)) pool.push(...cards);
            } catch (_) {}
        }
    });
    return pool;
}

function pickShopCards(pool, count) {
    if (pool.length === 0) return [];
    const byRarity = { ultra: [], holo: [], rare: [], uncommon: [], common: [] };
    pool.forEach(card => {
        const r = (card.rarity || '').toLowerCase();
        if (r.includes('secret') || r.includes('hyper') || r.includes('illustration') || r.includes('ultra') || r.includes('vmax') || (r.includes('rare') && r.includes('ex')))
            byRarity.ultra.push(card);
        else if (r.includes('rare holo') || r.includes('rare v'))
            byRarity.holo.push(card);
        else if (r.includes('rare'))
            byRarity.rare.push(card);
        else if (r.includes('uncommon'))
            byRarity.uncommon.push(card);
        else
            byRarity.common.push(card);
    });
    const rand = arr => arr[Math.floor(Math.random() * arr.length)];
    const selected = [], used = new Set();
    const pick = (bucket) => {
        if (!bucket.length) return null;
        let c, tries = 0;
        do { c = rand(bucket); tries++; } while (used.has(c?.id) && tries < 20);
        if (c && !used.has(c.id)) { used.add(c.id); return c; }
        return null;
    };
    for (let i = 0; i < count; i++) {
        const roll = Math.random() * 100;
        let card = null;
        if      (roll < 2  && byRarity.ultra.length)    card = pick(byRarity.ultra);
        else if (roll < 10 && byRarity.holo.length)     card = pick(byRarity.holo);
        else if (roll < 30 && byRarity.rare.length)     card = pick(byRarity.rare);
        else if (roll < 60 && byRarity.uncommon.length) card = pick(byRarity.uncommon);
        if (!card) card = pick(byRarity.common) || pick(byRarity.rare) || pick(byRarity.uncommon);
        if (card) selected.push(card);
    }
    return selected;
}

function getShopMultiplier(isOfertaDia = false) {
    if (isOfertaDia) return 0.55 + Math.random() * 0.2;
    const roll = Math.random();
    if (roll < 0.15) return 0.80 + Math.random() * 0.1;
    if (roll < 0.55) return 0.95 + Math.random() * 0.2;
    if (roll < 0.85) return 1.15 + Math.random() * 0.2;
    return 1.35 + Math.random() * 0.25;
}

function getOrGenerateShop() {
    const now = Date.now();
    try {
        const saved = JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) || 'null');
        if (saved && (now - saved.generatedAt) < SHOP_REFRESH_MS) return saved;
    } catch (_) {}

    const pool = getShopCardPool();
    if (pool.length < 10) return null;

    const normalCards = pickShopCards(pool, SHOP_NUM_CARDS);
    const rarPool = pool.filter(c => {
        const r = (c.rarity || '').toLowerCase();
        return r.includes('rare') || r.includes('ultra') || r.includes('illustration');
    });
    const ofertaCard = pickShopCards(rarPool.length > 0 ? rarPool : pool, 1)[0];

    const toItem = (card, isOferta = false) => ({
        card: { id: card.id, name: card.name, rarity: card.rarity,
                images: card.images, cardmarket: card.cardmarket,
                tcgplayer: card.tcgplayer, set: card.set, number: card.number },
        basePrice: getBestPrice(card),
        multi: getShopMultiplier(isOferta),
        stock: isOferta ? 1 : Math.floor(Math.random() * 2) + 1
    });

    const shopData = {
        generatedAt: now,
        oferta: ofertaCard ? toItem(ofertaCard, true) : null,
        items: normalCards.map(c => toItem(c, false))
    };

    localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(shopData));
    return shopData;
}

// Cuántas copias tienes de una carta: en el álbum y graduadas en VG
function ownCounts(cardId) {
    const d = getInventoryData();
    return { album: d.owned_cards?.[cardId]?.quantity || 0, psa: (d.psa_cards || []).filter(s => s.cardId === cardId).length };
}
function ownText(o) {
    if (!o.album && !o.psa) return '';
    return [o.album ? `${o.album} en el álbum` : '', o.psa ? `${o.psa} en VG` : ''].filter(Boolean).join(' · ');
}
// ── Trastienda (estilo tienda C): cortinas, etiquetas de papel y panel «Trato»
var shopSel = null;          // 'oferta' | índice de item | null
var shopQty = { key: null, n: 1 };   // copias elegidas en el trato (se reinicia al cambiar de carta)
var shopDealBusy = false;

function shopEsc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function shopItemByKey(shopData, key) {
    if (!shopData || key == null) return null;
    return key === 'oferta' ? shopData.oferta : shopData.items[parseInt(key)];
}
function shopTagOf(item, isOferta) {
    if (isOferta) return 'oferta';
    if (item.multi < 0.95) return 'ganga';
    if (item.multi > 1.3)  return 'escaso';
    return '';
}
function shopTimeLeft() {
    const saved = JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) || '{}');
    const rem = Math.max(0, SHOP_REFRESH_MS - (Date.now() - (saved.generatedAt || Date.now())));
    return String(Math.floor(rem / 60000)).padStart(2, '0') + ':' + String(Math.floor((rem % 60000) / 1000)).padStart(2, '0');
}

function renderShop() {
    const shopData = getOrGenerateShop();
    if (shopSel != null) {
        const it = shopItemByKey(shopData, shopSel);
        if (!it || it.stock <= 0) shopSel = null;
    }
    shopScreen.innerHTML = `
      <div class="tr-room">
        <div class="tr-curtain tr-curtain-l" aria-hidden="true"></div>
        <div class="tr-curtain tr-curtain-r" aria-hidden="true"></div>
        <div class="tr-inner">
          <div class="tr-head">
            <div>
              <span class="tr-kicker">Solo para clientes de confianza</span>
              <h2 class="tr-title">La Trastienda</h2>
            </div>
            <div class="tr-timer" title="El stock cambia cada 30 minutos">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>
              <div><span>Nuevo género en</span><b id="shop-countdown">${shopTimeLeft()}</b></div>
            </div>
          </div>
          <div class="tr-body" id="tr-body"></div>
        </div>
        <div class="tr-counter-edge" aria-hidden="true"></div>
      </div>`;
    startShopCountdown();
    const body = shopScreen.querySelector('#tr-body');

    if (!shopData) {
        body.innerHTML = `<div class="tr-empty"><b>Aún no hay género</b><span>Abre algunos sobres primero: la Trastienda se surte de las colecciones que hayas cargado.</span></div>`;
        return;
    }

    // Pieza del día
    const o = shopData.oferta;
    let ofertaHtml = '';
    if (o && o.stock > 0) {
        const fp = o.basePrice * o.multi, disc = Math.round((1 - o.multi) * 100);
        ofertaHtml = `
          <aside class="tr-oferta${shopSel === 'oferta' ? ' is-sel' : ''}">
            <span class="tr-oferta-k">Bajo el mostrador</span>
            <span class="tr-oferta-s">la pieza del día, una sola unidad</span>
            <button type="button" class="tr-oferta-card" data-sel="oferta" aria-label="Elegir ${shopEsc(o.card.name)}"><img src="${o.card.images.small}" alt="" loading="lazy"></button>
            <b class="tr-oferta-n">${shopEsc(o.card.name)}</b>
            <span class="tr-oferta-r">${shopEsc(o.card.rarity || '')}</span>
            ${(() => { const t = ownText(ownCounts(o.card.id)); return `<span class="tr-own${t ? '' : ' is-new'}">${t ? `Tienes ${t}` : '¡Nueva para tu colección!'}</span>`; })()}
            <div class="tr-oferta-p"><s>$${o.basePrice.toFixed(2)}</s><span>$${fp.toFixed(2)}</span></div>
            <button type="button" class="tr-oferta-btn" data-sel="oferta">Llevársela · −${disc} %</button>
          </aside>`;
    } else {
        ofertaHtml = `<aside class="tr-oferta is-gone"><span class="tr-oferta-k">Bajo el mostrador</span><span class="tr-oferta-s">La pieza del día ya tiene dueño. Vuelve en la próxima rotación.</span></aside>`;
    }

    // Cartas colgadas
    const rots = [-2, 1.5, -1, 2, -1.5, 1, -2.5, 1.5];
    const cards = shopData.items.map((item, idx) => {
        if (item.stock <= 0) return `<div class="tr-item is-sold"><div class="tr-frame"><div class="tr-sold">Vendida</div></div></div>`;
        const fp = item.basePrice * item.multi, tag = shopTagOf(item);
        return `
          <button type="button" class="tr-item${String(shopSel) === String(idx) ? ' is-sel' : ''}" data-sel="${idx}" aria-label="${shopEsc(item.card.name)}, $${fp.toFixed(2)}">
            <div class="tr-frame"><img src="${item.card.images.small}" alt="" loading="lazy">${tag ? `<span class="tr-stamp tr-stamp-${tag}">${tag === 'ganga' ? 'Ganga' : 'Escaso'}</span>` : ''}</div>
            <span class="tr-string"></span>
            <span class="tr-tag" style="--rot:${rots[idx % rots.length]}deg">
              <span class="tr-tag-top"><b>${shopEsc(item.card.name)}</b><small>x${item.stock}</small></span>
              <span class="tr-tag-price ${tag}">$${fp.toFixed(2)}</span>
              <span class="tr-tag-mk">mercado $${item.basePrice.toFixed(2)}</span>
              ${(() => { const o = ownCounts(item.card.id), t = o.album + o.psa; return t ? `<span class="tr-own" title="${ownText(o)}">Tienes ${o.album ? `x${o.album}` : ''}${o.album && o.psa ? ' · ' : ''}${o.psa ? `VG x${o.psa}` : ''}</span>` : '<span class="tr-own is-new">¡Nueva!</span>'; })()}
            </span>
          </button>`;
    }).join('');

    body.innerHTML = `
      ${ofertaHtml}
      <div class="tr-grid">${cards}</div>
      <div class="tr-deal-wrap${shopSel != null ? ' is-open' : ''}" id="tr-deal-wrap"></div>`;
    renderShopDeal(shopData);
    fitShopZoom();

    body.querySelectorAll('[data-sel]').forEach(el => el.addEventListener('click', () => {
        if (shopDealBusy) return;
        shopSel = el.dataset.sel;
        body.querySelectorAll('.is-sel').forEach(x => x.classList.remove('is-sel'));
        body.querySelectorAll(`[data-sel="${shopSel}"]`).forEach(x => (x.closest('.tr-oferta') || x).classList.add('is-sel'));
        document.getElementById('tr-deal-wrap').classList.add('is-open');
        renderShopDeal(getOrGenerateShop());
        const deal = document.querySelector('.tr-deal');
        if (deal) { deal.classList.remove('is-swing'); void deal.offsetWidth; deal.classList.add('is-swing'); }
    }));
}


// Escala la Trastienda para llenar pantallas horizontales grandes (1080p, 1440p…)
function fitShopZoom() {
    const inner = shopScreen.querySelector('.tr-inner');
    if (!inner || shopScreen.style.display === 'none') return;
    inner.style.zoom = '';
    if (window.innerWidth <= 1100) return;
    const top = shopScreen.getBoundingClientRect().top + window.scrollY;
    const availH = window.innerHeight - Math.max(0, top - window.scrollY) - 8;
    const zw = window.innerWidth / inner.offsetWidth;
    const zh = availH / inner.offsetHeight;
    const z = Math.max(1, Math.min(zw, zh, 2.2));
    if (z > 1.02) inner.style.zoom = z.toFixed(3);
}
window.addEventListener('resize', () => { if (shopScreen.style.display === 'block') fitShopZoom(); });

function renderShopDeal(shopData) {
    const wrap = document.getElementById('tr-deal-wrap');
    if (!wrap) return;
    const item = shopItemByKey(shopData, shopSel);
    if (!item) {
        wrap.innerHTML = `<div class="tr-string-long"></div><div class="tr-deal is-empty"><span class="tr-hole"></span><div class="tr-deal-head"><span>Trato</span></div><p class="tr-hand">Elige una carta para hacer trato</p></div>`;
        return;
    }
    const isOferta = shopSel === 'oferta';
    const fp = item.basePrice * item.multi;
    const diff = item.basePrice - fp, pct = Math.abs(Math.round((1 - item.multi) * 100));
    const tag = shopTagOf(item, isOferta);
    const wallet = getInventoryData().wallet;
    // Copias: si la carta tiene más de una, se elige cuántas llevarse
    if (shopQty.key !== String(shopSel)) shopQty = { key: String(shopSel), n: 1 };
    const maxQ = Math.max(1, item.stock);
    const qty = shopQty.n = Math.min(Math.max(1, shopQty.n), maxQ);
    const total = fp * qty;
    const after = wallet - total, short = after < 0;
    const qtyRow = maxQ > 1 ? `
        <div class="tr-qty"><span>Copias</span>
          <span class="tr-qty-ctl">
            <button type="button" class="tr-qty-b" data-d="-1" ${qty <= 1 ? 'disabled' : ''} aria-label="Una copia menos">−</button>
            <b aria-live="polite">${qty}</b>
            <button type="button" class="tr-qty-b" data-d="1" ${qty >= maxQ ? 'disabled' : ''} aria-label="Una copia más">+</button>
          </span>
        </div>` : '';
    const stamp = tag === 'ganga' ? '<span class="tr-ink tr-ink-ganga">Ganga</span>' : tag === 'escaso' ? '<span class="tr-ink tr-ink-escaso">Escaso</span>' : tag === 'oferta' ? '<span class="tr-ink tr-ink-ganga">Pieza del día</span>' : '';
    const saveRow = diff >= 0.005
        ? `<div class="tr-row good"><span>Te ahorras</span><b>$${diff.toFixed(2)} · ${pct} %</b></div>`
        : diff <= -0.005 ? `<div class="tr-row bad"><span>Recargo</span><b>$${(-diff).toFixed(2)} · ${pct} %</b></div>`
        : `<div class="tr-row"><span>Precio</span><b>de mercado</b></div>`;
    wrap.innerHTML = `
      <div class="tr-string-long"></div>
      <div class="tr-deal">
        <span class="tr-hole"></span>
        <button type="button" class="tr-deal-x" aria-label="Cerrar trato">×</button>
        <div class="tr-deal-head"><span>Trato</span><small>nº ${String((shopData.generatedAt / 1000 | 0) % 10000).padStart(4, '0')}</small></div>
        <div class="tr-deal-card">
          <button type="button" class="tr-deal-img" aria-label="Ver ${shopEsc(item.card.name)} en grande" title="Ver en grande"><img src="${item.card.images.small}" alt=""><span class="tr-zoom" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg></span></button>
          <div><b>${shopEsc(item.card.name)}</b><span>${shopEsc(item.card.rarity || '')} · quedan ${item.stock}</span>${stamp}</div>
        </div>
        ${(() => { const t = ownText(ownCounts(item.card.id)); return `<div class="tr-row ${t ? '' : 'good'}"><span>En tu colección</span><b>${t || 'No la tienes'}</b></div>`; })()}
        ${qtyRow}
        <div class="tr-row"><span>${qty > 1 ? 'Mercado (cada una)' : 'Valor de mercado'}</span><b>$${item.basePrice.toFixed(2)}</b></div>
        ${saveRow}
        <div class="tr-row ${short ? 'bad' : ''}"><span>${short ? 'Te faltan' : 'Tu caja tras pagar'}</span><b>$${Math.abs(after).toFixed(2)}</b></div>
        <div class="tr-pay"><span>Pagas${qty > 1 ? ` <small>${qty} × $${fp.toFixed(2)}</small>` : ''}</span><b class="${tag === 'escaso' ? 'bad' : (tag ? 'good' : '')}">$${total.toFixed(2)}</b></div>
        <button type="button" class="tr-deal-btn" ${short ? 'disabled' : ''}>${short ? 'Caja insuficiente' : qty > 1 ? `Cerrar el trato · ${qty} copias` : 'Cerrar el trato'}</button>
        <p class="tr-hand">elige otra carta para cambiar</p>
      </div>`;
    wrap.querySelector('.tr-deal-x').onclick = () => {
        shopSel = null;
        wrap.classList.remove('is-open');
        shopScreen.querySelectorAll('.is-sel').forEach(x => x.classList.remove('is-sel'));
        renderShopDeal(getOrGenerateShop());
    };
    const btn = wrap.querySelector('.tr-deal-btn');
    if (!short) btn.onclick = () => buyShopItem(shopSel, qty);
    wrap.querySelectorAll('.tr-qty-b').forEach(b => b.onclick = () => { shopQty.n += +b.dataset.d; renderShopDeal(getOrGenerateShop()); });

    // Ver la carta en grande (como en el álbum), sin opción de vender
    wrap.querySelector('.tr-deal-img').onclick = () => openZoom(item.card, item.basePrice, false);
}

function buyShopItem(itemKey, qty = 1) {
    if (shopDealBusy) return;
    const shopData = JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) || 'null');
    if (!shopData) return;
    const item = shopItemByKey(shopData, itemKey);
    if (!item || item.stock <= 0) { showToast('¡Artículo agotado!', 'warning', 3000); renderShop(); return; }
    qty = Math.max(1, Math.min(qty | 0 || 1, item.stock));
    const fp  = item.basePrice * item.multi;
    const inv = getInventoryData();
    if (inv.wallet < fp * qty) { showToast(`Caja insuficiente: necesitas $${(fp * qty).toFixed(2)}`, 'warning', 3000); return; }
    inv.wallet -= fp * qty;
    saveInventoryData(inv);
    for (let k = 0; k < qty; k++) {
        addCardToInventory(item.card.id, item.basePrice);
        try { achEvent('shop', { oferta: itemKey === 'oferta' }); } catch (_) {}
    }
    item.stock -= qty;
    shopQty = { key: null, n: 1 };
    localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(shopData));
    refreshUI();
    // Sello «Trato hecho» sobre la etiqueta antes de refrescar
    shopDealBusy = true;
    const deal = document.querySelector('.tr-deal');
    if (deal) {
        deal.insertAdjacentHTML('beforeend', '<span class="tr-done">Trato hecho</span>');
        deal.querySelector('.tr-deal-btn').disabled = true;
    }
    showToast(qty > 1 ? `${qty} copias de «${item.card.name}» guardadas en el álbum` : `«${item.card.name}» guardada en el álbum`, 'success', 3000);
    setTimeout(() => { shopDealBusy = false; if (item.stock <= 0 || window.matchMedia('(max-width: 760px)').matches) shopSel = null; renderShop(); }, deal ? 1100 : 0);
}

let _shopCountdownInterval = null;
function startShopCountdown() {
    if (_shopCountdownInterval) clearInterval(_shopCountdownInterval);
    _shopCountdownInterval = setInterval(() => {
        const el = document.getElementById('shop-countdown');
        if (!el) { clearInterval(_shopCountdownInterval); return; }
        const saved = JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) || '{}');
        const rem = Math.max(0, SHOP_REFRESH_MS - (Date.now() - (saved.generatedAt || Date.now())));
        const mm = String(Math.floor(rem / 60000)).padStart(2, '0');
        const ss = String(Math.floor((rem % 60000) / 1000)).padStart(2, '0');
        el.innerText = `${mm}:${ss}`;
        if (rem <= 0) {
            clearInterval(_shopCountdownInterval);
            localStorage.removeItem(SHOP_STORAGE_KEY);
            if (shopScreen.style.display === 'block') {
                shopSel = null;
                showToast('La Trastienda ha renovado su género', 'info', 4000);
                renderShop();
            }
        }
    }, 1000);
}


// ═══════════════════════════════════════════════════════════════
//  SELECCIÓN MÚLTIPLE — GRADEO Y SUBASTA
// ═══════════════════════════════════════════════════════════════

// Panel flotante de gradeo múltiple
function updateMultiGradePanel() {
    // La tira de papel de la Carpeta (renderAlbumModes) sustituye al panel flotante antiguo
    document.getElementById('multi-grade-panel')?.remove();
}

function executeMultiGrade() {
    const count     = selectedCardIds.size;
    const totalCost = count * 15;
    const inv       = getInventoryData();

    if (inv.wallet < totalCost) {
        showToast(`Saldo insuficiente — necesitas $${totalCost.toFixed(2)}`, 'warning', 3000);
        return;
    }
    // Las cartas se buscan en la colección que se está viendo en el álbum (antes: la de la Tienda)
    const allCards = getViewCards() || [];
    const cards = [...selectedCardIds].map(id => allCards.find(c => c.id === id)).filter(Boolean);
    if (!cards.length) return;
    openShipForm(cards, {
        onSend: () => {
            multiSelectMode = null;
            selectedCardIds.clear();
            document.getElementById('multi-grade-panel')?.remove();
        },
    });
}

function showMultiGradeResults(results) {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position:fixed; inset:0; z-index:6000;
        background:rgba(0,0,0,0.92); display:flex;
        align-items:center; justify-content:center;
        padding:20px; box-sizing:border-box;
    `;

    const ok = results.filter(r => r.success);
    const fail = results.filter(r => !r.success);

    const rowsHTML = ok.map(r => {
        const isGem = r.grade === 10;
        const gradeColor = isGem ? '#ffcb05' : r.grade >= 9 ? '#4caf50' : r.grade >= 7 ? '#2196f3' : '#aaa';
        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #222;">
                <span style="color:#ddd;font-size:0.85rem;">${r.name}</span>
                <span style="
                    font-weight:bold;font-size:0.9rem;color:${gradeColor};
                    background:rgba(0,0,0,0.4);padding:2px 10px;border-radius:12px;
                    border:1px solid ${gradeColor}44;
                ">VG ${r.grade}${isGem ? ' 💎' : ''}</span>
            </div>
        `;
    }).join('');

    overlay.innerHTML = `
        <div style="max-width:480px;width:100%;background:#111;border-radius:14px;border:1px solid #333;overflow:hidden;">
            <div style="background:#1a0000;padding:16px 20px;border-bottom:1px solid #d1000044;">
                <div style="font-size:1.2rem;font-weight:bold;color:white;">🏅 Resultados del Gradeo</div>
                <div style="font-size:0.75rem;color:#888;margin-top:2px;">${ok.length} carta${ok.length !== 1 ? 's' : ''} gradeada${ok.length !== 1 ? 's' : ''} correctamente</div>
            </div>
            <div style="padding:16px 20px;max-height:400px;overflow-y:auto;">
                ${rowsHTML}
                ${fail.length > 0 ? `<div style="color:#ff5252;font-size:0.8rem;margin-top:10px;">⚠ ${fail.length} carta${fail.length > 1 ? 's' : ''} fallida${fail.length > 1 ? 's' : ''}: ${fail.map(f => f.name).join(', ')}</div>` : ''}
            </div>
            <div style="padding:12px 20px;">
                <button id="close-grade-results" style="
                    width:100%;padding:12px;background:var(--gold);color:#000;
                    border:none;border-radius:8px;font-weight:bold;cursor:pointer;font-size:0.95rem;
                ">Ver Cámara de gradeos</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    document.getElementById('close-grade-results').onclick = () => {
        overlay.remove();
        // Cambiar a la cámara VG automáticamente
        const btnPSA = document.getElementById('btn-view-psa');
        if (btnPSA) btnPSA.click();
    };
}

// ══════════ 1.91.2 · La casa de subastas ══════════
// Entregas el slab hoy; la puja se celebra esa noche y el resultado sale en el ticket de la mañana.
// La casa se queda una comisión del 12 %. Puede salir por debajo, normal o con guerra de pujas (~×2).
var AUC_FEE = 0.12;
function aucPct(x) { return `${Math.round(x * 100)} %`; }
function aucRoll(value) {
    const roll = Math.random();
    if (roll < 0.05) return { bid: value * (1.8 + Math.random() * 0.4), outcome: 'jackpot' };
    if (roll < 0.30) return { bid: value * (0.7 + Math.random() * 0.2), outcome: 'bajo' };
    return { bid: value * (0.9 + Math.random() * 0.3), outcome: 'normal' };
}
// Lo que cobras de verdad (después de la comisión)
function aucNet(v) { return v * (1 - AUC_FEE); }
// Entrega a la casa: los slabs salen de la Cámara y se subastan esta noche
function aucConsign(indexes) {
    const d = getInventoryData(), sh = shopData(d), day = (d.shopclock || {}).day || 1;
    sh.auct = sh.auct || [];
    const idxs = [...new Set(indexes)].filter(i => d.psa_cards?.[i] && !d.psa_cards[i].locked).sort((a, b) => b - a);
    if (!idxs.length) return 0;
    let n = 0;
    idxs.forEach(i => {
        const sl = d.psa_cards[i];
        let value = (sl.basePrice || 0) * slabMult(sl);
        try { const c = slabCardIndex().get(sl.cardId); const p = c && getBestPrice(c); if (p > 0) value = p * slabMult(sl); } catch (_) {}
        sh.auct.push({ id: shopUid(), slab: sl, value, day });
        sh.log.push({ t: 'auctin', day, name: `${sl.cardDetails?.name || sl.cardId} · VG ${sl.grade}`, value });
        d.psa_cards.splice(i, 1);
        n++;
    });
    saveInventoryData(d);
    try { refreshUI(); } catch (_) {}
    return n;
}
// Por la noche: se celebran las subastas pendientes
function aucResolve(sh, d, day) {
    const due = (sh.auct || []).filter(a => a.day < day);
    if (!due.length) return;
    sh.auct = sh.auct.filter(a => a.day >= day);
    const res = [];
    due.forEach((a, k) => {
        const { bid, outcome } = aucRoll(a.value);
        const fee = Math.round(bid * AUC_FEE * 100) / 100, net = Math.round((bid - fee) * 100) / 100;
        d.wallet = (d.wallet || 0) + net;
        const sl = a.slab;
        sh.log.push({ t: 'auction', day, name: `${sl.cardDetails?.name || sl.cardId} · VG ${sl.grade}`, price: net, bid, fee, outcome });
        res.push({ name: sl.cardDetails?.name || sl.cardId, grade: sl.grade, finalBid: bid, fee, net, outcome, baseValue: a.value, img: sl.cardDetails?.images?.small || '', setName: sl.cardDetails?.setName || '', lot: k + 1 });
        try { achEvent('auction', { amount: net, jackpot: outcome === 'jackpot' }); } catch (_) {}
    });
    sh.auctRes = res;
}

// Panel flotante de subasta múltiple
function updateMultiAuctionPanel() {
    // La tira de papel de la Cámara (renderPsaModes) sustituye al panel flotante antiguo
    document.getElementById('multi-auction-panel')?.remove();
}

function executeMultiAuction() {
    if (!selectedPSAIdxs.size) return;
    const n = aucConsign([...selectedPSAIdxs]);
    multiSelectMode = null;
    selectedPSAIdxs.clear();
    document.getElementById('multi-auction-panel')?.remove();
    renderAlbum();
    if (n) { try { sfx.play('flip'); } catch (_) {} showToast(`🔨 ${n} slab${n !== 1 ? 's' : ''} entregado${n !== 1 ? 's' : ''} a la casa de subastas. La puja es esta noche: mañana verás en el ticket cuánto cobras (la casa se queda el ${aucPct(AUC_FEE)}).`, 'gold', 6000); }
}

// Liquidación de la subasta en lote: ticket de papel con una línea por lote
var lotSession = Math.floor(Math.random() * 60) + 10;
function showMultiAuctionResults(results) {
    results = [...results].sort((a, b) => a.lot - b.lot);
    const money = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const bids = results.reduce((s, r) => s + r.finalBid, 0);
    const fees = results.reduce((s, r) => s + (r.fee || 0), 0);
    const total = bids - fees;
    const expected = results.reduce((s, r) => s + aucNet(r.baseValue), 0);
    const diff = total - expected;
    const kind = { jackpot: ['¡Guerra de pujas!', 'is-good'], bajo: ['Por debajo', 'is-bad'], normal: ['Precio normal', ''] };
    const ov = document.createElement('div');
    ov.className = 'auc-ov liq-ov';
    ov.innerHTML = `
      <div class="liq-ticket" role="dialog" aria-label="Liquidación de la subasta">
        <span class="liq-stamp">Lote vendido</span>
        <span class="liq-house">Casa de subastas PokeVault</span>
        <h2 class="liq-title">Liquidación · sesión ${String(++lotSession).padStart(3, '0')}</h2>
        <span class="liq-date"></span>
        <div class="liq-rows"></div>
        <div class="liq-line"><span>Pujas ganadoras</span><span>${money(bids)}</span></div>
        <div class="liq-line"><span>Comisión de la casa (${aucPct(AUC_FEE)})</span><span>−${money(fees)}</span></div>
        <div class="liq-total"><b>Cobras</b><b class="liq-sum">${money(total)}</b></div>
        <div class="liq-diff ${diff >= 0 ? 'is-good' : 'is-bad'}">${diff >= 0 ? '+' : '−'} ${money(Math.abs(diff))} ${diff >= 0 ? 'sobre lo esperado' : 'por debajo de lo esperado'}</div>
        <button type="button" class="liq-ok">Cerrar</button>
      </div>`;
    ov.querySelector('.liq-date').textContent = `${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })} · ${results.length} lote${results.length !== 1 ? 's' : ''}`;
    const rows = ov.querySelector('.liq-rows');
    results.forEach(r => {
        const [lab, cls] = kind[r.outcome] || kind.normal;
        const row = document.createElement('div');
        row.className = 'liq-row';
        row.innerHTML = `
          <div class="liq-mini ${gradeTier(r.grade)}"><i>${r.grade}</i><span style="background-image:url('${r.img}')"></span></div>
          <div class="liq-info"><b></b><small><em class="${cls}">${lab}</em> · puja ${money(r.finalBid)} − comisión ${money(r.fee || 0)}</small></div>
          <strong>${money(r.finalBid - (r.fee || 0))}</strong>`;
        row.querySelector('b').textContent = `${r.name} · VG ${r.grade}`;
        rows.appendChild(row);
    });
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter') close(); };
    document.addEventListener('keydown', onKey);
    ov.querySelector('.liq-ok').onclick = close;
    ov.querySelector('.liq-ok').focus();
    try { sfx.playNew?.(); } catch (_) {}
}

// Catálogo del lote (antes de empezar): una fila por losa, estimaciones y total
async function openLotCatalog() {
    {
        const dl = getInventoryData();
        [...selectedPSAIdxs].forEach(i => { if (dl.psa_cards?.[i]?.locked) selectedPSAIdxs.delete(i); });
        if (!selectedPSAIdxs.size) { showToast('🔒 Los slabs bloqueados no se pueden subastar', 'warning', 3000); return; }
        const d0 = getInventoryData();
        const sel = [...selectedPSAIdxs].map(i => d0.psa_cards?.[i]).filter(Boolean);
        if (sel.length) {
            showToast('Comprobando el precio del día de cada losa…', 'info', 2500);
            const idx = slabCardIndex();
            let i = 0;
            const worker = async () => { while (i < sel.length) await refreshSlabPrice(sel[i++], { force: true, index: idx }); };
            await withTimeout(Promise.all(Array.from({ length: Math.min(4, sel.length) }, worker)), 8000);
        }
    }
    const data = getInventoryData();
    const order = [...selectedPSAIdxs].filter(i => data.psa_cards?.[i]);
    if (!order.length) return;
    const money = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    let lo = 0, hi = 0;
    document.querySelector('.ship-overlay')?.remove();
    const ov = document.createElement('div');
    ov.className = 'ship-overlay';
    ov.innerHTML = `
      <div class="auc-catalog lot-catalog" role="dialog" aria-label="Catálogo del lote">
        <div class="lot-head"><span class="auc-house">CASA DE SUBASTAS POKEVAULT · CATÁLOGO</span><i></i><span class="auc-house">SESIÓN Nº ${String(lotSession + 1).padStart(3, '0')}</span></div>
        <h2 class="auc-title">Subasta en lote · ${order.length} losa${order.length !== 1 ? 's' : ''}</h2>
        <p class="lot-sub">Cada losa se subasta por separado <b>esta noche</b>: mañana verás en el ticket lo que ha sacado cada una. La casa se queda el ${aucPct(AUC_FEE)} de cada puja; las cifras de abajo ya son <b>lo que cobras tú</b>.</p>
        <div class="lot-rows"></div>
        <div class="lot-foot">
          <div class="lot-est"><span>Cobras en total (estim.)</span><b></b></div>
          <div class="lot-odds">Por losa: <b>70 %</b> precio normal · <b class="bad">25 %</b> por debajo · <b class="good">5 %</b> guerra de pujas (~x2)</div>
        </div>
        <span class="auc-warn">Al entregarlas no se puede cancelar: las losas salen de tu Cámara hasta la subasta.</span>
        <div class="auc-actions"><button type="button" class="ship-cancel">Volver a elegir</button><button type="button" class="auc-start">Entregar a la casa · ${order.length} lote${order.length !== 1 ? 's' : ''}</button></div>
      </div>`;
    const rows = ov.querySelector('.lot-rows');
    order.forEach((idx, i) => {
        const sl = data.psa_cards[idx];
        const v = sl.basePrice * slabMult(sl);
        lo += aucNet(v * 0.9); hi += aucNet(v * 1.2);
        const row = document.createElement('div');
        row.className = 'lot-row';
        row.innerHTML = `
          <span class="lot-n">LOTE ${String(i + 1).padStart(3, '0')}</span>
          <div class="liq-mini ${gradeTier(sl.grade)}"><i>${sl.grade}</i><span style="background-image:url('${sl.cardDetails?.images?.small || ''}')"></span></div>
          <div class="lot-name"><b></b><small></small></div>
          <div class="lot-num"><small>Salida</small><b>${money(v * 0.7)}</b></div>
          <div class="lot-num"><small>Cobras (estim.)</small><b>${money(aucNet(v * 0.9))} – ${money(aucNet(v * 1.2))}</b></div>`;
        row.querySelector('.lot-name b').textContent = `${sl.cardDetails?.name || ''} · VG ${sl.grade}`;
        row.querySelector('.lot-name small').textContent = sl.cardDetails?.setName || '';
        rows.appendChild(row);
    });
    ov.querySelector('.lot-est b').textContent = `${money(lo)} – ${money(hi)}`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    ov.querySelector('.ship-cancel').onclick = close;
    ov.querySelector('.auc-start').onclick = () => { close(); executeMultiAuction(); };
    ov.querySelector('.auc-start').focus();
}

// Pestañas de la Carpeta: Ver carpeta · Enviar a VaultGrade · Vender varias (+ Vender duplicados)
function ensureAlbumModes() {
    let box = document.getElementById('album-modes');
    if (!box) {
        box = document.createElement('div');
        box.id = 'album-modes';
        box.innerHTML = '<div class="psa-tabs am-row"><div class="am-tabs"></div><div class="am-side"></div></div><div class="am-strip"></div>';
        document.getElementById('normal-filters')?.insertAdjacentElement('afterend', box);
    }
    document.getElementById('multi-grade-toggle')?.remove();
    return box;
}
function renderAlbumModes() {
    const box = ensureAlbumModes();
    const mode = multiSelectMode === 'grade' || multiSelectMode === 'sell' ? multiSelectMode : null;
    const owned = getInventoryData().owned_cards || {};
    const money = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const PSA = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 8h14M9 13h6M9 17h4"/></svg>';
    const SELL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>';
    box.querySelector('.am-tabs').innerHTML = `
        <button type="button" role="tab" class="psa-tab ${!mode ? 'is-on' : ''}" data-mode="">Ver carpeta</button>
        <button type="button" role="tab" class="psa-tab ${mode === 'grade' ? 'is-on' : ''}" data-mode="grade">${PSA}<span>Enviar a VaultGrade</span></button>
        <button type="button" role="tab" class="psa-tab ${mode === 'sell' ? 'is-on' : ''}" data-mode="sell">${SELL}<span>Vender varias</span></button>`;
    let strip = '';
    if (mode === 'grade') {
        const n = selectedCardIds.size, cost = [...selectedCardIds].reduce((a, id) => a + gradeFeeId(id), 0), ok = getInventoryData().wallet >= cost;
        strip = `<div class="psa-strip"><span class="psa-strip-t">${n ? 'Cartas para enviar a VaultGrade:' : 'Elige las cartas que mandas a VaultGrade'}</span><span class="psa-strip-i">${n ? `${n} elegida${n !== 1 ? 's' : ''} · tarifa <b class="${ok ? '' : 'is-bad'}">${money(cost)}</b>` : `toca cada carta · desde $${GRADE_FEE} según su valor`}</span>
            <button type="button" class="psa-strip-go" data-go="grade" ${n && ok ? '' : 'disabled'}>Preparar el envío →</button><button type="button" class="psa-strip-x">Cancelar</button></div>`;
    } else if (mode === 'sell') {
        let copies = 0, total = 0;
        selectedSellIds.forEach(id => {
            const it = owned[id]; if (!it || it.quantity <= 0) return;
            const q = sellKeepOne ? it.quantity - 1 : it.quantity;
            copies += q; total += q * (it.lastPrice || 0);
        });
        const n = selectedSellIds.size;
        strip = `<div class="psa-strip"><span class="psa-strip-t">${n ? 'Cartas para vender:' : 'Elige las cartas que quieres vender'}</span>
            <label class="am-keep"><input type="checkbox" ${sellKeepOne ? 'checked' : ''}> quedarme con 1 de cada</label>
            <span class="psa-strip-i">${n ? `${n} carta${n !== 1 ? 's' : ''} · ${copies} copia${copies !== 1 ? 's' : ''} · <b>${money(total)}</b>` : 'toca cada carta para venderla'}</span>
            <button type="button" class="psa-strip-go" data-go="sell" ${copies ? '' : 'disabled'}>Vender →</button><button type="button" class="psa-strip-x">Cancelar</button></div>`;
    }
    box.querySelector('.am-strip').innerHTML = strip;
    box.classList.toggle('has-strip', !!mode);
    box.querySelectorAll('.am-tabs .psa-tab').forEach(t => t.onclick = () => {
        const m = t.dataset.mode || null;
        if (m === multiSelectMode) return;
        multiSelectMode = m;
        selectedCardIds.clear(); selectedSellIds.clear();
        renderAlbum();
    });
    box.querySelector('.am-keep input')?.addEventListener('change', e => { sellKeepOne = e.target.checked; renderAlbumModes(); });
    box.querySelector('.psa-strip-x')?.addEventListener('click', () => {
        multiSelectMode = null; selectedCardIds.clear(); selectedSellIds.clear(); renderAlbum();
    });
    box.querySelector('.psa-strip-go')?.addEventListener('click', e => {
        if (e.currentTarget.dataset.go === 'grade') executeMultiGrade();
        else executeMultiSell();
    });
}
async function executeMultiSell() {
    const owned = getInventoryData().owned_cards || {};
    const plan = [...selectedSellIds].map(id => {
        const it = owned[id]; if (!it || it.quantity <= 0) return null;
        const q = Math.min(sellKeepOne ? it.quantity - 1 : it.quantity, it.quantity - (it.locked ? 1 : 0));
        return q > 0 ? { id, q, price: ws(it.lastPrice || 0) } : null;
    }).filter(Boolean);
    if (!plan.length) return;
    const copies = plan.reduce((a, p) => a + p.q, 0);
    const total = plan.reduce((a, p) => a + p.q * p.price, 0);
    const ok = await pvAsk({ k: 'Álbum', title: `¿Vender ${copies} copia${copies !== 1 ? 's' : ''}?`,
        text: `${plan.length} carta${plan.length !== 1 ? 's' : ''} distinta${plan.length !== 1 ? 's' : ''}${sellKeepOne ? ', quedándote con 1 copia de cada' : ''}, por $${total.toFixed(2)} en total (el mayorista paga el ${Math.round(WS_PCT * 100)} % del mercado).`,
        ok: `Vender por $${total.toFixed(2)}`, cancel: 'No' });
    if (!ok) return;
    let got = 0;
    plan.forEach(p => { if (sellCard(p.id, p.price, p.q)) got += p.q * p.price; });
    multiSelectMode = null; selectedSellIds.clear(); selectedCardIds.clear();
    refreshUI();
    renderAlbum();
    showToast(`+$${got.toFixed(2)} — vendidas ${copies} copia${copies !== 1 ? 's' : ''}`, 'gold', 4000);
}

// Pestañas de la Cámara (Ver vitrina · Subastar varias · Regradear varias) + tira de papel
function renderPsaModes(visible) {
    let box = document.getElementById('psa-modes');
    if (!box) {
        box = document.createElement('div');
        box.id = 'psa-modes';
        document.getElementById('psa-filters')?.insertAdjacentElement('afterend', box);
    }
    document.getElementById('multi-auction-toggle')?.remove();
    document.getElementById('multi-regrade-toggle')?.remove();
    const data = getInventoryData();
    // Lo que está en la casa de subastas esperando a esta noche
    {
        const au = data.shop?.auct || [];
        let ab = document.getElementById('psa-auct');
        if (!au.length) ab?.remove();
        else {
            if (!ab) { ab = document.createElement('div'); ab.id = 'psa-auct'; box.insertAdjacentElement('beforebegin', ab); }
            ab.innerHTML = `🔨 <b>En la casa de subastas: ${au.length} slab${au.length !== 1 ? 's' : ''}</b> · ${au.slice(0, 3).map(a => escapeHtml(`${a.slab.cardDetails?.name || ''} VG ${a.slab.grade}`)).join(', ')}${au.length > 3 ? '…' : ''} — la puja es esta noche; el resultado sale en el ticket de mañana.`;
        }
    }
    const slabs = data.psa_cards || [];
    const regradable = visible.filter(s => canRegradeSlab(s) && s.grade < 10).length;
    const mode = multiSelectMode === 'auction' || multiSelectMode === 'regrade' ? multiSelectMode : null;
    const money = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const HAMMER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m14 4 6 6M11 7l6 6M12.5 5.5l-4 4 6 6 4-4zM9.5 12.5 3 19"/><path d="M13 21h8"/></svg>';
    const RG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/></svg>';
    let strip = '';
    if (mode === 'auction') {
        const n = selectedPSAIdxs.size;
        let lo = 0, hi = 0;
        selectedPSAIdxs.forEach(i => { const sl = slabs[i]; if (sl) { const v = sl.basePrice * slabMult(sl); lo += v * 0.9; hi += v * 1.2; } });
        strip = `<div class="psa-strip"><span class="psa-strip-t">${n ? 'Las losas que van a la sala:' : 'Elige las losas que van a la sala'}</span><span class="psa-strip-i">${n ? `${n} elegida${n !== 1 ? 's' : ''} · estimación <b>${money(lo)} – ${money(hi)}</b>` : 'toca cada losa para meterla en el lote'}</span>
            <button type="button" class="psa-strip-go" data-go="auction" ${n ? '' : 'disabled'}>Preparar el lote →</button><button type="button" class="psa-strip-x">Cancelar</button></div>`;
    } else if (mode === 'regrade') {
        const n = selectedRegradeIdxs.size, cost = [...selectedRegradeIdxs].reduce((a, i) => a + regradeFee(data.psa_cards?.[i]), 0), ok = data.wallet >= cost;
        const t = !n ? 'Elige al menos 2 slabs para regradear' : n < 2 ? 'Elige al menos 2 (para uno solo, usa su ficha):' : 'Regradeo de varios slabs:';
        strip = `<div class="psa-strip"><span class="psa-strip-t">${t}</span><span class="psa-strip-i">${n ? `${n} elegida${n !== 1 ? 's' : ''} · tarifa <b class="${ok ? '' : 'is-bad'}">${money(cost)}</b>` : `las que se pueden regradear (${regradable}) · cada una según sus regradeos · los VG 10 van aparte`}</span>
            <button type="button" class="psa-strip-go" data-go="regrade" ${n >= 2 && ok ? '' : 'disabled'}>Regradear ${n || ''} →</button><button type="button" class="psa-strip-x">Cancelar</button></div>`;
    }
    box.innerHTML = `
      <div class="psa-tabs" role="tablist">
        <button type="button" role="tab" class="psa-tab ${!mode ? 'is-on' : ''}" data-mode="">Ver vitrina</button>
        <button type="button" role="tab" class="psa-tab ${mode === 'auction' ? 'is-on' : ''}" data-mode="auction">${HAMMER}<span>Subastar varias</span></button>
        <button type="button" role="tab" class="psa-tab ${mode === 'regrade' ? 'is-on' : ''}" data-mode="regrade" ${regradable >= 2 || mode === 'regrade' ? '' : 'disabled'}>${RG}<span>Regradear varias</span><em>${regradable}</em></button>
      </div>${strip}`;
    box.classList.toggle('has-strip', !!mode);
    box.querySelectorAll('.psa-tab').forEach(t => t.onclick = () => {
        const m = t.dataset.mode || null;
        if (m === multiSelectMode) return;
        multiSelectMode = m;
        selectedPSAIdxs.clear(); selectedRegradeIdxs.clear();
        renderAlbum();
    });
    box.querySelector('.psa-strip-x')?.addEventListener('click', () => {
        multiSelectMode = null; selectedPSAIdxs.clear(); selectedRegradeIdxs.clear(); renderAlbum();
    });
    box.querySelector('.psa-strip-go')?.addEventListener('click', e => {
        if (e.currentTarget.dataset.go === 'auction') openLotCatalog();
        else executeMultiRegrade();
    });
}

function updateMultiRegradePanel() {
    document.getElementById('multi-regrade-panel')?.remove();
}

// Tipo del lote de «Regradear varias» según la primera losa elegida: 'ten' (buscar Black Label) o 'low'
function regradeLotKind() {
    const first = [...selectedRegradeIdxs][0];
    const sl = first === undefined ? null : getInventoryData().psa_cards?.[first];
    return sl ? (sl.grade >= 10 ? 'ten' : 'low') : null;
}
function executeMultiRegrade(given = null) {
    const data0 = getInventoryData();
    const pickable = !!given;   // desde el resumen de la cinta: lista con casillas para quitar los que no quieras
    let idxs = (given || [...selectedRegradeIdxs]).filter(i => canRegradeSlab(data0.psa_cards[i]) && data0.psa_cards[i].grade < 10);
    if (idxs.length < 2) { showToast('El regradeo de varios necesita al menos 2 slabs', 'warning', 3000); return; }
    let total = idxs.reduce((a, i) => a + regradeFee(data0.psa_cards[i]), 0);
    document.querySelector('.ship-overlay')?.remove();
    const ov = document.createElement('div');
    ov.className = 'ship-overlay';
    ov.innerHTML = `
        <div class="ship-form" role="dialog">
            <div class="ship-head"><span>SOLICITUD DE REGRADEO</span><i>VG</i></div>
            <div class="ship-row"><span>Slabs</span><b>${idxs.length}</b></div>
            <div class="ship-list"></div>
            <div class="ship-block"><div class="ship-row"><span>Si sube la nota</span><b>se actualiza</b></div><div class="ship-row"><span>Si no sube</span><b>se queda igual</b></div><div class="ship-row"><span>Precio de cada slab</span><b>según sus regradeos · cada vez el doble</b></div></div>
            <label class="ship-row rg-max"><span>Solo las que cuesten menos de</span><b>$ <input type="number" min="0" step="1" placeholder="sin límite" inputmode="numeric" style="width:96px"></b></label>
            <div class="ship-row big"><span>Tarifa (${idxs.length} slab${idxs.length !== 1 ? 's' : ''})</span><b>$${total.toFixed(2)}</b></div>
            <div class="ship-actions"><button type="button" class="ship-cancel">Cancelar</button><button type="button" class="ship-send">Enviar a revisión</button></div>
        </div>`;
    const list = ov.querySelector('.ship-list');
    const chosen = new Set(idxs);
    let rgMax = 0;   // filtro «solo las que cuesten menos de»
    const passMax = i => !rgMax || regradeFee(data0.psa_cards[i]) <= rgMax;
    const refresh = () => {
        const sel = idxs.filter(i => chosen.has(i) && passMax(i));
        list.querySelectorAll('[data-i]').forEach(el => { const i = +el.dataset.i; el.classList.toggle('is-out', !passMax(i)); el.style.opacity = passMax(i) ? '' : '.45'; });
        total = sel.reduce((a, i) => a + regradeFee(data0.psa_cards[i]), 0);
        ov.querySelector('.ship-row b').textContent = sel.length;
        const big = ov.querySelector('.ship-row.big');
        big.querySelector('span').textContent = `Tarifa (${sel.length} slab${sel.length !== 1 ? 's' : ''})`;
        big.querySelector('b').textContent = `$${total.toFixed(2)}`;
        const send = ov.querySelector('.ship-send');
        send.disabled = sel.length < 2;
        send.textContent = sel.length < 2 ? 'Mínimo 2 slabs' : 'Enviar a revisión';
    };
    if (pickable) {
        list.classList.add('rg-pick');
        idxs.forEach(i => {
            const sl = data0.psa_cards[i];
            const lb = document.createElement('label');
            lb.className = 'rg-pick-row';
            lb.dataset.i = i;
            lb.innerHTML = `<input type="checkbox" checked><span></span><em>${slabRegrades(sl) ? `R${slabRegrades(sl)} · ` : ''}${slabRegrades(sl) + 1}.º intento · $${regradeFee(sl).toFixed(2)}</em>`;
            lb.querySelector('span').textContent = `${sl.cardDetails?.name || ''} · VG ${sl.grade}`;
            lb.querySelector('input').onchange = e => { if (e.target.checked) chosen.add(i); else chosen.delete(i); refresh(); };
            list.appendChild(lb);
        });
    } else {
        idxs.slice(0, 8).forEach(i => {
            const sl = data0.psa_cards[i];
            const sp = document.createElement('span');
            sp.dataset.i = i;
            sp.textContent = `${sl.cardDetails?.name || ''} · VG ${sl.grade}${slabRegrades(sl) ? ` · R${slabRegrades(sl)}` : ''} · $${regradeFee(sl).toFixed(2)}`;
            list.appendChild(sp);
        });
        if (idxs.length > 8) list.appendChild(Object.assign(document.createElement('span'), { textContent: `… y ${idxs.length - 8} más` }));
    }
    ov.querySelector('.rg-max input').oninput = e => { rgMax = Math.max(0, Number(e.target.value) || 0); refresh(); };
    const allTens = false;
    if (allTens) ov.querySelector('.ship-block').innerHTML = `<div class="ship-row"><span>Si sale Black Label</span><b>×${BLACK_MULT} · 1 de cada 50.000</b></div><div class="ship-row"><span>Si no</span><b>siguen en VG 10</b></div><div class="ship-row"><span>Intentos</span><b>se gasta 1 por slab</b></div>`;
    ov.querySelector('.ship-actions').before(gradeOddsBox(allTens ? 'regrade10' : 'regrade'));
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
    ov.querySelector('.ship-cancel').onclick = () => ov.remove();
    ov.querySelector('.ship-send').onclick = () => {
        const sel = idxs.filter(i => chosen.has(i) && passMax(i));
        if (sel.length < 2) return;
        const w = getInventoryData().wallet;
        if (w < total) { showToast(`Saldo insuficiente: el regradeo cuesta $${total.toFixed(2)} y tienes $${w.toFixed(2)} (te faltan $${(total - w).toFixed(2)}). No se ha regradeado ninguna.`, 'warning', 4500); return; }
        ov.remove();
        runMultiRegrade(sel);
    };
    refresh();
}

function runMultiRegrade(idxs) {
    const totalCost = idxs.reduce((a, i) => a + regradeFee(getInventoryData().psa_cards?.[i]), 0);

    const data  = getInventoryData();
    if (data.wallet < totalCost) {
        showToast(`Saldo insuficiente — necesitas $${totalCost.toFixed(2)}`, 'warning', 3000);
        return;
    }

    const results = [];

    idxs.forEach(idx => {
        const slab = data.psa_cards[idx];
        if (!canRegradeSlab(slab)) return;

        // Cobrar (según los regradeos que ya lleve) y contar el intento
        const valueBefore = slabValue(slab);
        data.wallet   -= regradeFee(slab);
        slab.attempts  = (slab.attempts || 1) + 1;

        // Generar nueva nota (mismo algoritmo que el regrade individual)
        const { oldGrade, improved } = applyRegrade(slab);
        results.push({
            black: !!slab.black,
            name: slab.cardDetails.name,
            card: slab.cardDetails,
            oldGrade,
            newGrade: slab.grade,
            grade: slab.grade,
            price: slab.basePrice,
            valueBefore,
            valueAfter: slabValue(slab),
            improved,
            regrades: slabRegrades(slab),
            cert: slab.certNumber
        });
    });

    saveInventoryData(data);
    refreshUI();

    // Limpiar selección
    multiSelectMode = null;
    selectedRegradeIdxs.clear();
    document.getElementById('multi-regrade-panel')?.remove();
    renderAlbum();

    if (results.length) showConveyor(results, { regrade: true });
}

function showMultiRegradeResults(results) {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position:fixed; inset:0; z-index:6000;
        background:rgba(0,0,0,0.92); display:flex;
        align-items:center; justify-content:center;
        padding:20px; box-sizing:border-box;
    `;

    const improved = results.filter(r => r.improved);
    const maintained = results.filter(r => !r.improved);

    const rowsHTML = results.map(r => {
        const ic = r.improved ? '#4caf50' : '#888';
        const arrow = r.improved
            ? `<span style="color:#4caf50;font-weight:bold;">VG ${r.oldGrade} → VG ${r.newGrade} ↑</span>`
            : `<span style="color:#888;">VG ${r.oldGrade} (sin cambio)</span>`;
        const attemptsText = `<span style="color:#6366f1;font-size:0.68rem;">Regradeado ${regradeTimesTxt(r.regrades || 0)}</span>`;

        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #1a1a1a;gap:8px;">
                <div style="min-width:0;">
                    <div style="color:#ddd;font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.name}</div>
                    <div>${attemptsText}</div>
                </div>
                <div style="text-align:right;flex-shrink:0;">${arrow}</div>
            </div>
        `;
    }).join('');

    overlay.innerHTML = `
        <div style="max-width:480px;width:100%;background:#111;border-radius:14px;border:1px solid #333;overflow:hidden;">
            <div style="background:#0d0a1f;padding:16px 20px;border-bottom:1px solid #6366f144;">
                <div style="font-size:1.2rem;font-weight:bold;color:white;">🔄 Resultados del Regrade</div>
                <div style="font-size:0.75rem;color:#888;margin-top:2px;">
                    ${improved.length} mejora${improved.length !== 1 ? 's' : ''} · ${maintained.length} sin cambio
                </div>
            </div>

            <!-- Mini resumen -->
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#222;border-bottom:1px solid #222;">
                <div style="background:#111;padding:10px;text-align:center;">
                    <div style="color:#888;font-size:0.65rem;text-transform:uppercase;">Notas mejoradas</div>
                    <div style="color:#4caf50;font-weight:bold;font-size:1.3rem;">${improved.length}</div>
                </div>
                <div style="background:#111;padding:10px;text-align:center;">
                    <div style="color:#888;font-size:0.65rem;text-transform:uppercase;">Sin cambio</div>
                    <div style="color:#888;font-weight:bold;font-size:1.3rem;">${maintained.length}</div>
                </div>
            </div>

            <div style="padding:16px 20px;max-height:320px;overflow-y:auto;">${rowsHTML}</div>

            <div style="padding:12px 20px;">
                <button id="close-regrade-results" style="
                    width:100%;padding:12px;background:#6366f1;color:white;
                    border:none;border-radius:8px;font-weight:bold;cursor:pointer;font-size:0.95rem;
                ">Ver Cámara de gradeos</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    document.getElementById('close-regrade-results').onclick = () => {
        overlay.remove();
        const btnPSA = document.getElementById('btn-view-psa');
        if (btnPSA) btnPSA.click();
    };
}

// Eventos Finales
modalOverlay.addEventListener('click', (e) => { if(e.target === modalOverlay) modalOverlay.style.display = 'none'; });
// Escape cierra la carta ampliada (si no hay otra ventana encima)
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || modalOverlay.style.display !== 'flex') return;
    if (document.querySelector('.ship-overlay, .psa-lab, .psa-belt:not([hidden])')) return;
    modalOverlay.style.display = 'none';
    if (typeof removePSAParticles === 'function') removePSAParticles();
});
// ── Girar una carta ampliada manteniendo pulsado (ratón o dedo) ──────
// Se arrastra para inclinarla; al soltar vuelve sola a su sitio.
function makeTiltable(el, apply, { maxY = 55, maxX = 28 } = {}) {
    if (!el || el._tilt) return;
    el._tilt = true;
    el.style.touchAction = 'none';
    let sx = 0, sy = 0, id = null;
    const set = (rx, ry, smooth) => {
        el.classList.toggle('is-tilt-back', !!smooth);
        apply(rx, ry);
    };
    el.addEventListener('pointerdown', e => {
        if (e.button != null && e.button !== 0) return;
        id = e.pointerId; sx = e.clientX; sy = e.clientY;
        try { el.setPointerCapture(id); } catch (_) {}
        el.classList.add('is-grab');
        set(0, 0, false);
    });
    el.addEventListener('pointermove', e => {
        if (e.pointerId !== id) return;
        const ry = Math.max(-maxY, Math.min(maxY, (e.clientX - sx) * 0.45));
        const rx = Math.max(-maxX, Math.min(maxX, -(e.clientY - sy) * 0.35));
        set(rx, ry, false);
    });
    const end = e => {
        if (e.pointerId !== id) return;
        id = null;
        el.classList.remove('is-grab');
        set(0, 0, true);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
}
makeTiltable(zoomedCard, (rx, ry) => {
    zoomedCard.style.transform = (rx || ry) ? `rotateX(${rx}deg) rotateY(${ry}deg)` : '';
    zoomedCard.style.setProperty('--glitter-x', `${50 + ry}%`);
    zoomedCard.style.setProperty('--glitter-y', `${50 - rx}%`);
});

setSelector.addEventListener('change', initSet);

function pvSplashOff() {
    const s = document.getElementById('pv-splash');
    if (!s || s.classList.contains('is-off')) return;
    s.classList.add('is-off');
    setTimeout(() => s.remove(), 500);
}
async function startApp() {
    try { syncFixedPrices(); } catch (_) {}
    renderIdle('choose');
    showStoreOld();
    await loadSetsIntoSelector();
    refreshUI();

    // Guía la primera vez que se abre la página
    let tourDone = false;
    try { tourDone = !!localStorage.getItem(TOUR_KEY); } catch (e) {}
    if (!tourDone) setTimeout(startTour, 700);
    else if (isStoreVisible() && !packSessionActive) showHome();
    // Quita la pantalla de carga cuando ya se ve la tienda (o empieza la guía)
    setTimeout(pvSplashOff, tourDone ? 150 : 750);

    // Restaurar el último set usado si existe
    const lastSet = localStorage.getItem('pokesim_last_set');
    if (lastSet && setSelector) {
        // Buscar la opción en el selector
        const opt = [...setSelector.options].find(o => o.value === lastSet);
        if (opt) {
            setSelector.value = lastSet;
            // Lanzar initSet para cargar los datos
            setTimeout(() => initSet().then(() => { if (tourDone && !packSessionActive && !packOpenInProgress && (homeVisible() || document.body.classList.contains('on-counter'))) showHome(); }), 100);
        }
    }
}

// Se arranca cuando todo el módulo está definido (la Tienda y las cajas van al final del archivo)
setTimeout(() => { startApp().catch(e => { console.error('startApp', e); pvSplashOff(); }); }, 0);

applyPassiveIncome();

// Aviso del dinero en la propia etiqueta de la Caja: se pone verde y sube un «+$1»
function cashPulse(amount) {
    const tag = document.getElementById('wallet-display');
    if (!tag) return;
    tag.classList.remove('is-plus'); void tag.offsetWidth; tag.classList.add('is-plus');
    const f = document.createElement('span');
    f.className = 'cash-plus';
    f.textContent = `+$${amount % 1 ? amount.toFixed(2) : amount}`;
    tag.appendChild(f);
    setTimeout(() => f.remove(), 1600);
    clearTimeout(cashPulse._t);
    cashPulse._t = setTimeout(() => tag.classList.remove('is-plus'), 1400);
}

function applyPassiveIncome() {
    const data = getInventoryData();
    const ahora = Date.now();
    
    // Si por alguna razón no existe el registro del tiempo, lo creamos
    if (!data.last_income_check) {
        data.last_income_check = ahora;
        saveInventoryData(data);
        return;
    }

    // 1. CALCULO OFFLINE (Cuando vuelves a la web)
    const diferenciaMs = ahora - data.last_income_check;
    let minutosPasados = Math.floor(diferenciaMs / 60000);

    if (minutosPasados >= 1) {
        // Ponemos un tope de 180 minutos (3 horas = $180) para evitar excesos
        if (minutosPasados > 180) minutosPasados = 180;

        const dineroGanado = minutosPasados * 1.00;
        // Se suma sobre los datos ya leídos (antes se perdía al guardar encima)
        data.wallet += dineroGanado;
        data.last_income_check = ahora;
        saveInventoryData(data);
        try { achEvent('passive', { amount: dineroGanado }); } catch (_) {}
        
        console.log(`Ingreso pasivo: +$${dineroGanado} por ${minutosPasados} min.`);
        refreshUI();
        // Lo ganado mientras no estabas: se ve en la etiqueta de la Caja (sin notificación)
        setTimeout(() => cashPulse(dineroGanado), 1500);
    }

    // 2. CALCULO ONLINE (Mientras tienes la pestaña abierta)
    setInterval(() => {
        updateWallet(1.00);
        const currentData = getInventoryData();
        currentData.last_income_check = Date.now();
        saveInventoryData(currentData);
        try { achEvent('passive', { amount: 1 }); } catch (_) {}
        refreshUI();
        cashPulse(1);
    }, 60000);
}

let activeAlbum = 'normal'; // Empezamos viendo el normal

document.getElementById('btn-view-shelf').onclick = () => { activeAlbum = 'shelf'; renderAlbum(); };
document.getElementById('btn-view-normal').onclick = () => { activeAlbum = 'normal'; renderAlbum(); };
document.getElementById('btn-view-fakes')?.addEventListener('click', () => { activeAlbum = 'fakes'; renderAlbum(); });
document.getElementById('btn-view-psa').onclick = () => { activeAlbum = 'psa'; renderAlbum(); };
document.getElementById('btn-mode-binder').onclick = () => setAlbumMode('binder');
document.getElementById('btn-mode-grid').onclick = () => setAlbumMode('grid');

// --- FUNCIONES DE INTERACCIÓN CÁMARA DE GRADEOS ---

// --- FUNCIONES DE INTERACCIÓN CÁMARA DE GRADEOS ---

window._legacyAuctionPSA = async function(index) {
    const data = getInventoryData();
    const slab = data.psa_cards[index];
    if (!slab) { console.error("No se encontró la carta VG:", index); return; }

    // ── Confirmación previa (anti-missclick) ──────────────────────────────
    if (!(await pvAsk({ k: 'Subasta', title: '¿Subastar este slab?', text: `VG ${slab.grade} de «${slab.cardDetails.name}». Una vez empezada la subasta no hay vuelta atrás.`, ok: 'Subastar', cancel: 'No', danger: true }))) return;

    // ── Calcular precio final ANTES de mostrar la cuenta atrás ────────────
    let multi = slab.grade >= 10 ? slabMult(slab) : slab.grade === 9 ? 3 : slab.grade === 8 ? 1.5 : slab.grade === 7 ? 1 : (slab.grade / 10 + 0.2);
    const baseValue = vgTable(slab.cardId) ? slabValue(slab) : slab.basePrice * multi;

    // Resultado aleatorio con las probabilidades pedidas:
    //   5%  → x2 (guerra de pujas)
    //  25%  → entre 0.7 y 0.9  (salió barata)
    //  70%  → entre 0.9 y 1.2  (precio normal)
    const roll = Math.random();
    let finalBid;
    let outcome; // para el mensaje final
    if (roll < 0.05) {
        finalBid = baseValue * (1.8 + Math.random() * 0.4); // ~x2
        outcome = 'jackpot';
    } else if (roll < 0.30) {
        finalBid = baseValue * (0.7 + Math.random() * 0.2);
        outcome = 'bajo';
    } else {
        finalBid = baseValue * (0.9 + Math.random() * 0.3);
        outcome = 'normal';
    }

    // ── Eliminar carta del inventario YA (la subasta es irrevocable) ──────
    data.psa_cards.splice(index, 1);
    saveInventoryData(data);

    // ── Cerrar el modal de zoom y mostrar la pantalla de subasta ─────────
    modalOverlay.style.display = 'none';

    // Crear overlay de subasta
    const auctionOverlay = document.createElement('div');
    auctionOverlay.id = 'auction-overlay';
    auctionOverlay.style.cssText = `
        position: fixed; inset: 0; z-index: 3000;
        background: rgba(0,0,0,0.96);
        display: flex; flex-direction: column;
        align-items: center; justify-content: center;
        gap: 20px; padding: 30px; box-sizing: border-box;
    `;

    const isGem = slab.grade === 10;
    const gradeColor = isGem ? '#fcf6ba' : '#fff';
    const accentColor = isGem ? '#bf953f' : '#d10000';

    auctionOverlay.innerHTML = `
        <div style="text-align:center; max-width:380px; width:100%;">
            <div style="font-size:0.75rem; color:#aaa; text-transform:uppercase; letter-spacing:2px; margin-bottom:6px;">
                Subasta en curso
            </div>
            <div style="font-size:1.1rem; color:${gradeColor}; font-weight:bold; margin-bottom:4px;">
                VG ${slab.grade} — ${slab.cardDetails.name}
            </div>

            <!-- Imagen de la carta -->
            <div style="
                width:160px; height:224px; margin:16px auto;
                background-image:url('${slab.cardDetails.images.large}');
                background-size:cover; background-position:center;
                border-radius:10px;
                box-shadow: 0 0 30px ${isGem ? 'rgba(212,175,55,0.6)' : 'rgba(209,0,0,0.4)'};
                border: 2px solid ${accentColor};
            "></div>

            <!-- Barra de progreso de la subasta -->
            <div style="background:#222; border-radius:20px; height:8px; width:100%; margin-bottom:12px; overflow:hidden;">
                <div id="auction-progress-bar" style="
                    height:100%; width:100%;
                    background: linear-gradient(90deg, ${accentColor}, #ffcb05);
                    border-radius:20px;
                    transition: width 8s linear;
                "></div>
            </div>

            <!-- Cuenta atrás -->
            <div style="display:flex; align-items:baseline; justify-content:center; gap:8px; margin-bottom:8px;">
                <span style="font-size:3.5rem; font-weight:bold; color:#fff; line-height:1;" id="auction-countdown">8</span>
                <span style="color:#aaa; font-size:0.9rem;">segundos</span>
            </div>

            <!-- Mensajes de pujas en tiempo real -->
            <div id="auction-bids" style="
                font-size:0.8rem; color:#aaa; min-height:48px;
                border: 1px solid #333; border-radius:6px;
                padding:8px 12px; background:#111;
                text-align:left; line-height:1.6;
            ">Esperando pujadores...</div>

            <!-- Botón omitir -->
            <button id="auction-skip-btn" style="
                margin-top:14px; width:100%; padding:10px;
                background:transparent; color:#666;
                border:1px solid #444; border-radius:8px;
                font-size:0.85rem; cursor:pointer;
            ">⏭ Omitir animación</button>
        </div>
    `;

    document.body.appendChild(auctionOverlay);

    // ── Mensajes falsos de puja para ambientar ────────────────────────────
    const bidMessages = [
        `🔔 Trainer_99 ha pujado $${(finalBid * 0.55).toFixed(2)}`,
        `🔔 CollectorX ha pujado $${(finalBid * 0.68).toFixed(2)}`,
        `🔔 PokéMaster ha pujado $${(finalBid * 0.79).toFixed(2)}`,
        `🔔 Trainer_99 ha subido a $${(finalBid * 0.88).toFixed(2)}`,
        `🔔 NuevoPujador ha entrado: $${(finalBid * 0.94).toFixed(2)}`,
        outcome === 'jackpot'
            ? `🔥 ¡GUERRA DE PUJAS! Múltiples pujadores`
            : `🔔 Puja final: $${finalBid.toFixed(2)}`,
    ];

    const countdownEl  = document.getElementById('auction-countdown');
    const bidsEl       = document.getElementById('auction-bids');
    const progressBar  = document.getElementById('auction-progress-bar');
    const DURATION     = 8; // segundos totales
    let secondsLeft    = DURATION;

    // Animar la barra vaciándose
    requestAnimationFrame(() => {
        progressBar.style.transition = `width ${DURATION}s linear`;
        progressBar.style.width = '0%';
    });

    const interval = setInterval(() => {
        secondsLeft--;
        if (countdownEl) countdownEl.innerText = secondsLeft;

        const msgIndex = DURATION - 1 - secondsLeft;
        if (msgIndex >= 0 && msgIndex < bidMessages.length) {
            if (bidsEl) bidsEl.innerHTML = bidMessages.slice(0, msgIndex + 1)
                .map(m => `<div>${m}</div>`).join('');
            if (bidsEl) bidsEl.scrollTop = bidsEl.scrollHeight;
        }

        if (secondsLeft <= 0) {
            clearInterval(interval);
            finishAuction();
        }
    }, 1000);

    // Botón omitir: salta directamente al resultado
    const skipBtn = document.getElementById('auction-skip-btn');
    if (skipBtn) {
        skipBtn.onclick = () => {
            clearInterval(interval); // para el contador
            finishAuction();         // muestra resultado inmediatamente
        };
    }

    function finishAuction() {
        // Cobrar al jugador
        const freshData = getInventoryData();
        freshData.wallet += finalBid;
        saveInventoryData(freshData);
        try { achEvent('auction', { amount: finalBid, jackpot: typeof outcome !== 'undefined' && outcome === 'jackpot' }); } catch (_) {}
        refreshUI();

        // Transformar overlay en pantalla de resultado
        const outcomeColor  = outcome === 'jackpot' ? '#ffcb05' : outcome === 'bajo' ? '#ff7043' : '#4caf50';
        const outcomeLabel  = outcome === 'jackpot' ? '🔥 ¡GUERRA DE PUJAS!' : outcome === 'bajo' ? '📉 Subasta tranquila' : '🏆 ¡Vendida!';
        const outcomeDetail = outcome === 'jackpot'
            ? 'Dos coleccionistas se disputaron tu carta. ¡Precio histórico!'
            : outcome === 'bajo'
            ? 'Poca demanda hoy. Se vendió por menos de lo esperado.'
            : 'Subasta completada con normalidad.';

        auctionOverlay.innerHTML = `
            <div style="text-align:center; max-width:380px; width:100%;">
                <div style="font-size:2rem; margin-bottom:10px;">${outcomeLabel}</div>
                <div style="font-size:0.9rem; color:#aaa; margin-bottom:20px;">${outcomeDetail}</div>

                <div style="
                    background:#111; border:2px solid ${outcomeColor};
                    border-radius:12px; padding:20px; margin-bottom:20px;
                    box-shadow: 0 0 20px ${outcomeColor}44;
                ">
                    <div style="font-size:0.7rem; color:#aaa; text-transform:uppercase; letter-spacing:1px;">Precio final</div>
                    <div style="font-size:3rem; font-weight:bold; color:${outcomeColor}; line-height:1.1;">
                        $${finalBid.toFixed(2)}
                    </div>
                    <div style="font-size:0.8rem; color:#888; margin-top:6px;">
                        VG ${slab.grade} · ${slab.cardDetails.name}
                    </div>
                </div>

                <button id="auction-close-btn" style="
                    width:100%; padding:14px;
                    background:var(--gold); color:#000;
                    border:none; border-radius:8px;
                    font-weight:bold; font-size:1rem;
                    cursor:pointer; text-transform:uppercase;
                ">Cobrar y continuar</button>
            </div>
        `;

        document.getElementById('auction-close-btn').onclick = () => {
            auctionOverlay.remove();
            renderAlbum();
        };
    }
};

window.handleRegradePSA = function(index) {
    const data = getInventoryData();
    const slab = data.psa_cards[index];
    if (!slab) return;
    openRegradeForm(index);
};

window._legacyRegradePSA = async function(index) {
    const data = getInventoryData();
    const slab = data.psa_cards[index];
    const REGRADE_COST = regradeFee(slab);

    if (data.wallet < REGRADE_COST) {
        showToast(`No tienes suficiente dinero para regradear ($${REGRADE_COST.toFixed(2)}).`, 'warning');
        return;
    }

    if (await pvAsk({ k: 'VG', title: '¿Regradear?', text: `Cuesta $${REGRADE_COST.toFixed(2)}. Regradeado ${regradeTimesTxt(slabRegrades(slab))}.`, ok: `Regradear · $${REGRADE_COST.toFixed(2)}`, cancel: 'No' })) {
        // 1. Cobrar
        data.wallet -= REGRADE_COST;
        slab.attempts += 1;

        // 2. Nueva nota (Usando los porcentajes que ajustamos antes)
        const rand = Math.random() * 100;
        let newGrade;
        if (rand > 90) newGrade = 10;
        else if (rand > 75) newGrade = 9;
        else if (rand > 45) newGrade = 8;
        else newGrade = Math.floor(Math.random() * 7) + 1;

        // 3. Solo actualizamos si la nota es igual o mejor (VG nunca baja la nota en re-grade por cortesía aquí)
        if (newGrade > slab.grade) {
            showToast(`¡Increíble! La nota sube de VG ${slab.grade} a VG ${newGrade}`, 'success', 5000);
            slab.grade = newGrade;
        } else {
            showToast(`VaultGrade mantiene la nota en VG ${slab.grade}. No ha habido suerte.`, 'info', 4500);
        }

        saveInventoryData(data);
        modalOverlay.style.display = 'none';
        refreshUI();
        renderAlbum();
    }
};

async function initializeApp() {
    console.log("Inicializando aplicación...");
    const sets = await fetchAllSets();
    
    if (sets) {
            // 1. Insertamos la opción por defecto primero
            setSelector.innerHTML = '<option value="" disabled selected>-- Selecciona un Set --</option>';
            setSelector.innerHTML += sets.map(set => 
            `<option value="${set.id}">${set.name}</option>`
        ).join('');

        // 3. (Opcional) Si quieres que NO cargue el primero por defecto:
        currentSetData = null; 
        openBtn.disabled = true;
        openBtn.innerText = "Selecciona un set";
        
        // El resto de tu lógica (event listeners, etc.)
        setSelector.addEventListener('change', async (e) => {
            const setId = e.target.value;
            if (!setId) return; // No hace nada si elige la opción neutra
            
            openBtn.innerText = "Cargando set...";
            openBtn.disabled = true;
            
            const data = await fetchSetData(setId);
            if (data) {
                currentSetData = data;
                currentPackPrice = getPackPrice(setId);
                openBtn.innerText = `Abrir sobre ($${currentPackPrice.toFixed(2)})`;
                openBtn.disabled = false;
                renderAlbum();
            }
        });
    }
}

// ═══════════════════════════════════════════
//  SPACEBAR + AUTO-REVEAL
// ═══════════════════════════════════════════

// Barra espaciadora → voltea la siguiente carta
document.addEventListener('keydown', (e) => {
    // Solo actúa si el modal está cerrado y hay cartas en el tapete
    if (e.code !== 'Space') return;
    if (document.body.classList.contains('tour-open')) return;
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (modalOverlay.style.display === 'flex') return;
    if (albumScreen.style.display === 'block') return;

    e.preventDefault(); // evita scroll de página
    if (flipNextCard) flipNextCard();
});

// Botón «Auto» (volteo automático) retirado en la 1.43: para abrir rápido están x5, x10 y la caja
// con «saltar». La lógica sigue en el código (autoRevealActive = false) por si vuelve en otro sitio.
document.getElementById('auto-reveal-btn')?.remove();
// ═══════════════════════════════════════════════════════════════════
//  PANTALLA DE ESPERA DEL MOSTRADOR (estética "tienda de cartas")
//  state: 'choose' (sin colección) · 'ready' (colección cargada) · 'saved' (tras guardar)
// ═══════════════════════════════════════════════════════════════════
function renderIdle(state, info = {}) {
    // Nunca se borra un sobre que está a medio abrir (antes, cargar una colección lo pisaba)
    if (packSessionActive && state !== 'preparing' && packContainer.querySelector('.pv-open, .mo')) return;
    if (autoRevealTimeout) { clearTimeout(autoRevealTimeout); autoRevealTimeout = null; }
    flipNextCard = null;

    const mk = (tag, cls, text) => {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    };
    const money = v => `$${(Number(v) || 0).toFixed(2)}`;

    packContainer.innerHTML = '';
    ['flexDirection', 'alignItems', 'justifyContent', 'padding', 'overflowY'].forEach(p => packContainer.style[p] = '');
    // Solo se enseña si el Mostrador es la pantalla activa. Si una colección termina de cargar
    // mientras estás en el Álbum, la Ventanilla o la Trastienda, el Mostrador se prepara por
    // detrás sin aparecer encima (antes salía sobre el álbum y lo empujaba hacia abajo).
    const otherScreen = isStoreVisible() || albumScreen.style.display === 'block' || shopScreen.style.display === 'block'
        || document.getElementById('clients-screen')?.style.display === 'block' || homeVisible();
    packContainer.style.display = otherScreen ? 'none' : 'flex';

    const wrap = mk('div', `idle idle-${state}`);

    // Hueco del sobre (con el logo de la colección cuando hay una elegida)
    const slot = mk('div', 'idle-slot');
    if (state !== 'choose' && currentSetInfo) {
        slot.classList.add('has-pack');
        const pack = mk('div', 'idle-pack');
        if (currentSetInfo.images?.logo) {
            const img = document.createElement('img');
            img.src = currentSetInfo.images.logo;
            img.alt = currentSetInfo.name || '';
            pack.appendChild(img);
        } else {
            pack.appendChild(mk('span', 'idle-pack-name', currentSetInfo.name || 'PokeVault'));
        }
        pack.appendChild(mk('span', 'idle-pack-price', money(currentPackPrice)));
        pack.appendChild(mk('span', 'idle-pack-n', `Incluye ${cartasTxt(packN())}`));
        addPackArt(pack, currentSetInfo.id);
        slot.appendChild(pack);
    } else {
        slot.appendChild(mk('span', 'idle-slot-text', 'Aquí se pone el sobre que elijas'));
    }

    const note = mk('div', 'idle-note');
    const steps = (lines) => {
        const box = mk('div', 'idle-steps');
        lines.forEach(([n, html]) => {
            const row = mk('div', 'idle-step');
            row.appendChild(mk('span', 'idle-step-n', `${n}.`));
            const t = mk('span', 'idle-step-t');
            t.innerHTML = html;   // texto fijo nuestro (no viene de la API)
            row.appendChild(t);
            box.appendChild(row);
        });
        return box;
    };

    if (state === 'preparing') {
        // Mientras se comprueban precios: sin botones para no confundir con «comprar otro»
        slot.classList.add('is-preparing');
        const n = info.count || 1;
        const line = mk('div', 'idle-preparing-line');
        line.append(mk('span', 'loader'), mk('span', null, n === 1 ? `Comprobando el precio de las ${packN()} cartas…` : `Comprobando precios de ${n} sobres…`));
        note.append(mk('span', 'idle-kicker', n === 1 ? 'Preparando tu sobre' : `Preparando ${n} sobres`),
            mk('h2', 'idle-title', currentSetInfo?.name || 'Tu sobre'), line);
        wrap.append(slot, note);
        packContainer.appendChild(wrap);
        return;
    }

    if (state === 'saved') {
        note.classList.add('idle-ticket');
        const check = mk('span', 'idle-check');
        check.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
        if (info.god) note.classList.add('idle-god');
        note.append(mk('span', 'idle-kicker', info.god ? '✦ GOD PACK ✦ · Ticket de compra' : 'Ticket de compra'), check,
            mk('h2', 'idle-title', `${info.count || packN()} cartas guardadas en tu álbum`));
        const stats = mk('div', 'idle-stats');
        const stat = (label, value, cls) => {
            const b = mk('div', 'idle-stat');
            b.append(mk('span', 'idle-stat-l', label), mk('span', `idle-stat-v ${cls || ''}`, value));
            return b;
        };
        const net = Number(info.net) || 0;
        stats.append(
            stat('Mejor carta', info.best ? `${info.best.card.name} · ${money(info.best.price)}` : '—'),
            stat('Valor', money(info.total)),
            stat('Neto', `${net >= 0 ? '+' : '−'}${money(Math.abs(net))}`, net >= 0 ? 'pos' : 'neg')
        );
        note.appendChild(stats);
    } else if (state === 'ready') {
        note.append(mk('span', 'idle-kicker', 'Sobre en el mostrador'),
            mk('h2', 'idle-title', currentSetInfo?.name || 'Colección lista'),
            steps([
                [1, `Pulsa <b>Comprar y abrir</b>: este sobre trae <b>${cartasTxt(packN())}</b>`],
                [2, 'Toca el mazo o la carta (o la <b>barra espaciadora</b>) para ir revelando'],
            ]));
        note.appendChild(buildOddsBox());
    } else {
        note.append(mk('span', 'idle-kicker', 'Cómo se juega'),
            mk('h2', 'idle-title', 'Elige un sobre en la Tienda y ábrelo aquí, en la mesa'),
            steps([
                [1, 'Entra en la <b>Tienda</b> y busca una colección'],
                [2, 'Compra un <b>sobre</b> o una <b>booster box</b>: se abren en este tapete'],
            ]));
    }

    // Botones
    const actions = mk('div', 'idle-actions');
    const canAfford = () => getInventoryData().wallet >= currentPackPrice;
    if (state === 'choose') {
        const b = mk('button', 'idle-btn', 'Ir a la tienda');
        b.type = 'button';
        b.onclick = () => showStore();
        actions.appendChild(b);
    } else {
        if (state === 'saved') {
            const album = mk('button', 'idle-btn idle-btn-ghost', 'Ver álbum');
            album.type = 'button';
            album.onclick = () => { activeAlbum = 'normal'; viewAlbumBtn.click(); };
            actions.appendChild(album);
        }
        const buy = mk('button', 'idle-btn',
            state === 'saved' ? `Abrir otro · ${money(currentPackPrice)}` : `Comprar y abrir · ${money(currentPackPrice)}`);
        buy.type = 'button';
        if (!currentSetData) buy.disabled = true;
        buy.onclick = async () => {
            if (buy.disabled || packOpenInProgress) return;
            buy.disabled = true;
            actions.classList.add('is-busy');
            buy.textContent = 'Comprobando precios...';
            await doOpenPacks(1);
            if (buy.isConnected) {        // no se abrió (sin saldo, error…)
                buy.disabled = false;
                actions.classList.remove('is-busy');
                buy.textContent = state === 'saved' ? `Abrir otro · ${money(currentPackPrice)}` : `Comprar y abrir · ${money(currentPackPrice)}`;
            }
        };
        actions.appendChild(buy);
        if (currentSetData) {
            const multi = mk('div', 'idle-multi');
            [5, 10].forEach(n => {
                const b = mk('button', 'idle-btn idle-btn-ghost', `${n} sobres · ${money(currentPackPrice * n)}`);
                b.type = 'button';
                b.onclick = () => { if (!packOpenInProgress) doOpenPacks(n); };
                multi.appendChild(b);
            });
            // Solo si la colección tiene booster box
            if (currentSetInfo && boxAvailable(currentSetInfo)) {
                const bx = mk('button', 'idle-btn idle-btn-ghost idle-btn-box', `Caja · ${BOX_PACKS} sobres · ${money(getBoxPrice(currentSetInfo))}`);
                bx.type = 'button';
                bx.onclick = () => { if (!packOpenInProgress) buyBox(); };
                multi.appendChild(bx);
            }
            actions.appendChild(multi);
        }
        // Lleva a la portada de la Tienda (todas las colecciones), no a la ficha de esta
        const toStore = mk('button', 'idle-btn idle-btn-ghost idle-btn-store', 'Cambiar de colección · ir a la Tienda');
        toStore.type = 'button';
        toStore.onclick = () => showStore(null);
        actions.appendChild(toStore);
        if (currentSetData && !canAfford()) {
            actions.appendChild(mk('span', 'idle-warn', `No te llega la caja: el sobre cuesta ${money(currentPackPrice)}`));
        }
    }
    note.appendChild(actions);
    const pend = pendingBoxNotice();
    if (pend) note.appendChild(pend);

    wrap.append(slot, note);
    packContainer.appendChild(wrap);

    // Flecha que señala el Expositor (solo cuando aún no hay colección)
    if (state === 'choose') {
        const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        arrow.setAttribute('class', 'idle-arrow');
        arrow.setAttribute('viewBox', '0 0 150 110');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.innerHTML = '<path d="M140 100 C 100 92, 50 80, 40 16" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="7 7" stroke-linecap="round"/><path d="M27 28 L40 8 L54 26" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
        packContainer.appendChild(arrow);
        requestAnimationFrame(() => {
            const sel = (document.getElementById('nav-store') || setSelector).getBoundingClientRect();
            const box = packContainer.getBoundingClientRect();
            arrow.style.left = `${Math.max(8, sel.left + sel.width * 0.35 - box.left - 40)}px`;
        });
    }
}

// Tabla "Probabilidades" del sobre actual (hueco de rara + god pack)
function buildOddsBox() {
    const box = document.createElement('details');
    box.className = 'idle-odds';
    const sum = document.createElement('summary');
    sum.textContent = 'Ver probabilidades del sobre';
    box.appendChild(sum);
    const fmtP = p => p >= 0.2 ? `${Math.round(p * 100)}%` : `1 de cada ${Math.round(1 / p)}`;
    let odds = { rows: [], godPack: 0 };
    try { odds = getPackOdds(currentSetData || [], setSelector.value); } catch (e) { console.warn(e); }
    const list = document.createElement('div');
    list.className = 'idle-odds-list';
    const row = (label, sub, value, cls) => {
        const r = document.createElement('div');
        r.className = `idle-odds-row ${cls || ''}`;
        const l = document.createElement('span');
        l.textContent = label;
        if (sub) { const sm = document.createElement('small'); sm.textContent = ` · ${sub}`; l.appendChild(sm); }
        const v = document.createElement('b');
        v.textContent = value;
        r.append(l, v);
        list.appendChild(r);
    };
    odds.rows.slice().sort((a, b) => a.p - b.p).forEach(r => row(r.label, `${r.count} carta${r.count === 1 ? '' : 's'}`, fmtP(r.p)));
    if (odds.godPack) row(`✦ God pack (las ${packN()} más caras)`, null, fmtP(odds.godPack), 'is-god');
    const note = document.createElement('p');
    note.className = 'idle-odds-note';
    note.textContent = `Probabilidad por sobre del hueco de rara. Las otras ${Math.max(0, packN() - 1)} cartas son comunes, poco comunes y reverse.`;
    box.append(list, note);
    return box;
}

// ═══════════════════════════════════════════════════════════════════
//  GUÍA DE PRIMERA VISITA (4 pasos con foco)
// ═══════════════════════════════════════════════════════════════════
const TOUR_KEY = 'pokesim_tour_done';
const TOUR_STEPS = [
    { sel: ['#nav-store'], title: 'La Tienda',
      text: 'Aquí están todas las colecciones de Pokémon TCG. Búscalas por nombre o por era y compra sobres sueltos o una booster box de 36 sobres.' },
    { sel: ['#wallet-display'], title: 'Tu caja',
      text: 'Es el dinero que tienes. Cada sobre lo resta; lo que valen tus cartas lo ves al abrirlas y puedes venderlas desde el álbum.' },
    { sel: ['#nav-counter', '#view-album-btn', '#view-shop-btn'], title: 'Mostrador, Álbum y Callejón',
      text: 'El Mostrador es la mesa donde se abren los sobres. En el Álbum guardas tus cartas y en el Callejón están la Trastienda (el mercado negro) y el Casino.' },
    { sel: ['#settings-btn'], title: 'Ajustes',
      text: 'En el engranaje tienes tu partida (el puntito verde indica que está sincronizada), el sonido, el balance de la sesión, esta guía y la opción de instalar la app.' },
];

function startTour() {
    document.body.classList.remove('pv-slim');
    if (document.querySelector('.tour-overlay')) return;
    let step = 0;
    document.body.classList.add('tour-open');

    const overlay = document.createElement('div');
    overlay.className = 'tour-overlay';
    const spot = document.createElement('div');
    spot.className = 'tour-spot';
    const card = document.createElement('div');
    card.className = 'tour-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-live', 'polite');
    document.body.append(overlay, spot, card);

    const close = () => {
        try { localStorage.setItem(TOUR_KEY, '1'); } catch (e) {}
        overlay.remove(); spot.remove(); card.remove();
        document.body.classList.remove('tour-open');
        window.removeEventListener('resize', place);
        window.removeEventListener('scroll', place, true);
        document.removeEventListener('keydown', onKey, true);
    };

    function targetRect() {
        const els = TOUR_STEPS[step].sel.map(s => document.querySelector(s))
            .filter(e => e && e.getClientRects().length);
        if (!els.length) return null;
        const rs = els.map(e => e.getBoundingClientRect());
        return {
            left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)),
            right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)),
        };
    }

    function place() {
        const r = targetRect();
        const pad = 8;
        const vw = window.innerWidth, vh = window.innerHeight;
        if (!r) { spot.style.display = 'none'; card.style.left = `${(vw - card.offsetWidth) / 2}px`; card.style.top = `${vh / 3}px`; return; }
        spot.style.display = '';
        Object.assign(spot.style, {
            left: `${r.left - pad}px`, top: `${r.top - pad}px`,
            width: `${r.right - r.left + pad * 2}px`, height: `${r.bottom - r.top + pad * 2}px`,
        });
        const cw = card.offsetWidth, ch = card.offsetHeight;
        const below = r.bottom + pad + 18 + ch < vh;
        const top = below ? r.bottom + pad + 18 : Math.max(12, r.top - pad - 18 - ch);
        const center = (r.left + r.right) / 2;
        const left = Math.min(Math.max(12, center - cw / 2), vw - cw - 12);
        card.style.left = `${left}px`;
        card.style.top = `${top}px`;
        card.classList.toggle('is-below', below);
        card.classList.toggle('is-above', !below);
        card.style.setProperty('--tip-x', `${Math.min(Math.max(20, center - left), cw - 20)}px`);
    }

    function render() {
        const s = TOUR_STEPS[step];
        card.innerHTML = '';
        const kicker = document.createElement('span');
        kicker.className = 'tour-kicker';
        kicker.textContent = `Paso ${step + 1} de ${TOUR_STEPS.length}`;
        const h = document.createElement('h3');
        h.className = 'tour-title';
        h.textContent = s.title;
        const p = document.createElement('p');
        p.className = 'tour-text';
        p.textContent = s.text;
        const foot = document.createElement('div');
        foot.className = 'tour-foot';
        const dots = document.createElement('div');
        dots.className = 'tour-dots';
        TOUR_STEPS.forEach((_, i) => {
            const d = document.createElement('span');
            if (i === step) d.className = 'on';
            dots.appendChild(d);
        });
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'tour-skip';
        skip.textContent = step === TOUR_STEPS.length - 1 ? 'Cerrar' : 'Saltar';
        skip.onclick = close;
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'tour-next';
        next.textContent = step === TOUR_STEPS.length - 1 ? '¡A abrir sobres!' : 'Siguiente';
        next.onclick = () => { if (step < TOUR_STEPS.length - 1) { step++; render(); } else close(); };
        foot.append(dots, skip, next);
        card.append(kicker, h, p, foot);

        // En móvil el elemento puede estar fuera de la vista
        const first = document.querySelector(s.sel[0]);
        if (first) first.scrollIntoView({ block: 'center', behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
        requestAnimationFrame(place);
        next.focus({ preventScroll: true });
    }

    function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); card.querySelector('.tour-next')?.click(); }
        else if (e.key === 'ArrowLeft' && step > 0) { e.preventDefault(); step--; render(); }
        else if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); }
    }

    overlay.addEventListener('click', () => card.querySelector('.tour-next')?.focus());
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('keydown', onKey, true);
    render();
}

document.getElementById('tour-btn')?.addEventListener('click', startTour);

// ═══════════════════════════════════════════════════════════════════
//  ÁLBUM: pestañas, ESTANTERÍA (todas las colecciones) y CARPETA (páginas 3×3)
// ═══════════════════════════════════════════════════════════════════
function syncAlbumTabs() {
    const map = { shelf: 'btn-view-shelf', normal: 'btn-view-normal', psa: 'btn-view-psa', fakes: 'btn-view-fakes' };
    Object.entries(map).forEach(([k, id]) => document.getElementById(id)?.classList.toggle('is-active', activeAlbum === k));
    fakesTabSync();
    albumScreen.classList.remove('album-mode-shelf', 'album-mode-normal', 'album-mode-psa', 'album-mode-fakes');
    albumScreen.classList.add(`album-mode-${activeAlbum}`);
    albumScreen.classList.toggle('binder-on', activeAlbum === 'normal' && albumMode === 'binder');
    document.getElementById('btn-mode-binder')?.classList.toggle('is-active', albumMode === 'binder');
    document.getElementById('btn-mode-grid')?.classList.toggle('is-active', albumMode === 'grid');
    if (activeAlbum !== 'normal') document.getElementById('binder-wrap')?.remove();
    if (multiSelectMode === 'pick' && activeAlbum !== 'normal') { multiSelectMode = null; selectedCardIds.clear(); }
    syncAlbumSide();
}

// ── Proteger colección: candado en 1 copia de cada carta (y en las nuevas que salgan) ──
function albumCurSetId() { return albumSetId || setSelector.value || null; }
function isSetProtected(setId) { return !!getInventoryData().protected_sets?.[setId]; }
async function toggleProtectSet() {
    const setId = albumCurSetId();
    if (!setId) return;
    const d = getInventoryData();
    d.protected_sets = d.protected_sets || {};
    const ids = Object.keys(d.owned_cards || {}).filter(id => setOfCardId(id) === setId && (d.owned_cards[id]?.quantity || 0) > 0);
    if (!d.protected_sets[setId]) {
        d.protected_sets[setId] = true;
        let n = 0;
        ids.forEach(id => { if (!d.owned_cards[id].locked) { d.owned_cards[id].locked = true; n++; } });
        saveInventoryData(d);
        showToast(`🔒 Colección protegida: ${n === 1 ? '1 carta bloqueada' : `${n} cartas bloqueadas`}. Las nuevas que te toquen se bloquearán solas.`, 'success', 4000);
    } else {
        const locked = ids.filter(id => d.owned_cards[id].locked);
        const unlock = locked.length ? await pvAsk({ k: 'Proteger', title: 'Dejar de proteger', text: `Las cartas nuevas de esta colección ya no se bloquearán solas. ¿Quieres quitar también el candado a las ${locked.length} cartas bloqueadas de esta colección?`, ok: 'Sí, desbloquearlas', cancel: 'No, que sigan bloqueadas' }) : false;
        const d2 = getInventoryData();
        if (d2.protected_sets) delete d2.protected_sets[setId];
        if (unlock) locked.forEach(id => { if (d2.owned_cards[id]) delete d2.owned_cards[id].locked; });
        saveInventoryData(d2);
        showToast(unlock ? `🔓 Colección sin proteger · ${locked.length} cartas desbloqueadas` : '🔓 Colección sin proteger', 'info', 3000);
    }
    renderAlbum();
}
document.getElementById('alb-protect-btn')?.addEventListener('click', toggleProtectSet);
// Botón global: enciende «Proteger colección» en todas las colecciones (luego se puede apagar en cada una)
async function protectAllSets() {
    const ids = [...new Set([...setSelector.options].map(o => o.value).filter(Boolean).concat(Object.keys(getInventoryData().owned_cards || {}).map(setOfCardId)))];
    const d0 = getInventoryData();
    const off = ids.filter(id => !d0.protected_sets?.[id]);
    if (!off.length) { showToast('🔒 Ya están protegidas todas las colecciones. Puedes apagar cada una desde su álbum.', 'info', 3500); return; }
    if (!(await pvAsk({ k: 'Proteger', title: 'Proteger todas las colecciones', text: 'Se bloquea una copia de cada carta que tengas, en todas las colecciones, y las cartas nuevas que te toquen se bloquearán solas. Luego puedes apagarlo en cada colección desde su álbum.', ok: 'Proteger todas', cancel: 'No' }))) return;
    const d = getInventoryData();
    d.protected_sets = d.protected_sets || {};
    ids.forEach(id => { d.protected_sets[id] = true; });
    let n = 0;
    Object.values(d.owned_cards || {}).forEach(it => { if (it && (it.quantity || 0) > 0 && !it.locked) { it.locked = true; n++; } });
    saveInventoryData(d);
    showToast(`🔒 Todas las colecciones protegidas · ${n === 1 ? '1 carta bloqueada' : `${n} cartas bloqueadas`}`, 'success', 4000);
    renderAlbum();
}
document.getElementById('alb-protect-all-btn')?.addEventListener('click', protectAllSets);

// ── Vender repetidas de todo el álbum (te quedas con 1 de cada; las bloqueadas no se tocan) ──
function openGlobalDupes() {
    document.querySelector('.ship-overlay')?.remove();
    const known = slabCardIndex();
    const owned = getInventoryData().owned_cards || {};
    const all = Object.entries(owned).map(([id, it]) => {
        const extra = Math.max(0, (it?.quantity || 0) - 1);   // la que te quedas (o la bloqueada) no cuenta
        return { id, n: extra, price: it?.lastPrice || 0, set: setOfCardId(id), name: known.get(id)?.name || id };
    }).filter(x => x.n > 0);
    const ov = document.createElement('div');
    ov.className = 'ship-overlay';
    const form = document.createElement('div');
    form.className = 'ship-form gd-form';
    form.setAttribute('role', 'dialog');
    form.setAttribute('aria-label', 'Vender repetidas de todo el álbum');
    let cap = 5;
    const names = {};
    [...setSelector.options].forEach(o => { if (o.value) names[o.value] = cleanSetName(o.textContent); });
    const setName = () => null;
    const pick = () => all.filter(x => x.price < cap);
    form.innerHTML = `
        <div class="ship-head"><span>VENTA DE REPETIDAS</span><i>ÁLBUM</i></div>
        <p class="gd-note">De todas tus colecciones, al mayorista (paga el ${Math.round(WS_PCT * 100)} % del mercado). El tope se mira por el precio de mercado de cada carta. Te quedas siempre con 1 copia de cada carta y las bloqueadas no se venden.</p>
        <label class="gd-cap"><span>Solo las que valgan menos de</span><b>$</b><input type="number" min="0.25" step="0.5" value="${cap}" inputmode="decimal"></label>
        <div class="ship-block gd-sum"></div>
        <div class="gd-top"></div>
        <div class="ship-actions"><button type="button" class="ship-cancel">Cancelar</button><button type="button" class="ship-send">Vender</button></div>`;
    ov.appendChild(form);
    document.body.appendChild(ov);
    const upd = () => {
        const L = pick();
        const n = L.reduce((a, x) => a + x.n, 0), v = L.reduce((a, x) => a + x.n * ws(x.price), 0);
        const bySet = {};
        L.forEach(x => { const b = bySet[x.set] = bySet[x.set] || { n: 0, v: 0 }; b.n += x.n; b.v += x.n * ws(x.price); });
        const top = Object.entries(bySet).sort((a, b) => b[1].v - a[1].v).slice(0, 5);
        form.querySelector('.gd-sum').innerHTML = `<div class="ship-row"><span>Copias a vender</span><b>${n}</b></div><div class="ship-row"><span>Cartas distintas</span><b>${L.length}</b></div><div class="ship-row big"><span>Recibes</span><b>${money2(v)}</b></div>`;
        form.querySelector('.gd-top').innerHTML = top.length ? `<span class="gd-top-k">Lo que más aporta</span>` + top.map(([id, b]) => `<div class="ship-row"><span>${escapeHtml(names[id] || setName(id) || id)} · ${b.n}</span><b>${money2(b.v)}</b></div>`).join('') : '<p class="gd-note">No tienes repetidas por debajo de ese precio.</p>';
        const send = form.querySelector('.ship-send');
        send.disabled = !n;
        send.textContent = n ? `Vender ${n} · ${money2(v)}` : 'Vender';
    };
    form.querySelector('.gd-cap input').addEventListener('input', e => { const v = parseFloat(String(e.target.value).replace(',', '.')); cap = v > 0 ? v : 0; upd(); });
    upd();
    const close = () => ov.remove();
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    form.querySelector('.ship-cancel').onclick = close;
    form.querySelector('.ship-send').onclick = () => {
        const L = pick();
        let n = 0, v = 0;
        L.forEach(x => {
            const q = Math.min(x.n, freeCopies(x.id) - (lockedCopies(x.id) ? 0 : 1));   // siempre queda 1
            if (q > 0 && sellCard(x.id, ws(x.price), q)) { n += q; v += q * ws(x.price); }
        });
        close();
        refreshUI();
        renderAlbum();
        showToast(n ? `💰 Vendidas ${n} repetidas por ${money2(v)}` : 'No se ha vendido nada', n ? 'gold' : 'info', 4000);
    };
}
document.getElementById('alb-dupes-btn')?.addEventListener('click', openGlobalDupes);

// ── Mi colección: columna lateral, filtros y modo «Seleccionar cartas» ──
function syncAlbumSide() {
    const picking = multiSelectMode === 'pick';
    albumScreen.classList.toggle('is-picking', picking);
    albumScreen.classList.toggle('is-special', inSpecialView());
    const sel = document.getElementById('alb-select-btn');
    if (sel) {
        sel.classList.toggle('is-on', picking);
        sel.querySelector('span').textContent = picking ? 'Dejar de seleccionar' : 'Seleccionar cartas';
    }
    const show = albumShow;
    const sortSel = document.getElementById('alb-sort');
    // «Por colección» solo tiene sentido en la Búsqueda Mundial
    const setOpt = document.getElementById('alb-sort-set');
    if (setOpt) setOpt.hidden = !albumGlobal;
    if (!albumGlobal && albumSort === 'set') albumSort = 'number';
    if (sortSel) sortSel.value = albumSort;
    const prot = document.getElementById('alb-protect-btn');
    if (prot) {
        const sid = albumCurSetId();
        const on = !!sid && isSetProtected(sid);
        prot.hidden = !sid || inSpecialView();
        prot.classList.toggle('is-on', on);
        prot.setAttribute('aria-pressed', on ? 'true' : 'false');
        prot.querySelector('span').textContent = on ? 'Colección protegida' : 'Proteger colección';
    }
    document.querySelectorAll('#album-screen .alb-chip').forEach(c => c.classList.toggle('is-on', c.dataset.show === show));
    renderSelBar();
}
function renderSelBar() {
    const bar = document.getElementById('alb-selbar');
    if (!bar) return;
    const on = multiSelectMode === 'pick' && activeAlbum === 'normal';
    bar.hidden = !on;
    if (!on) { bar.innerHTML = ''; return; }
    const owned = getInventoryData().owned_cards || {};
    const n = selectedCardIds.size;
    let value = 0, copies = 0, sellTotal = 0;
    selectedCardIds.forEach(id => {
        const it = owned[id]; if (!it || it.quantity <= 0) return;
        value += it.lastPrice || 0;
        const q = Math.min(sellKeepOne ? it.quantity - 1 : it.quantity, it.quantity - (it.locked ? 1 : 0));
        copies += q; sellTotal += q * (it.lastPrice || 0);
    });
    const PSA = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><rect x="7" y="4" width="10" height="3"/><rect x="7.5" y="9" width="9" height="10.5" rx="1"/></svg>';
    const TAG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>';
    bar.innerHTML = `<div class="asb-in">
        <div class="asb-info">${n ? `<b class="asb-n">${n} carta${n !== 1 ? 's' : ''}</b><span class="asb-v">valen $${value.toFixed(2)}</span>` : '<b class="asb-n is-hint">Toca las cartas que quieras elegir</b>'}</div>
        <label class="asb-keep"><input type="checkbox" ${sellKeepOne ? 'checked' : ''}> quedarme con 1 de cada</label>
        <div class="asb-acts">
            <button type="button" class="asb-psa" ${n ? '' : 'disabled'}>${PSA}<span>Enviar a VaultGrade${n ? ` · $${[...selectedCardIds].reduce((a, id) => a + gradeFeeId(id), 0).toFixed(2)}` : ''}</span></button>
            <button type="button" class="asb-sell" ${copies ? '' : 'disabled'}>${TAG}<span>Vender${copies ? ` · $${sellTotal.toFixed(2)}` : ''}</span></button>
            ${CASINO_ON ? '' : '<!--'}<button type="button" class="asb-chips" ${copies && Math.floor(sellTotal) > 0 ? '' : 'disabled'}><span>🪙 Cambiar por fichas${copies ? ` · ${Math.floor(sellTotal)}` : ''}</span></button>${CASINO_ON ? '' : '-->'}
            <button type="button" class="asb-x">✕ cancelar</button>
        </div></div>`;
    bar.querySelector('.asb-keep input').onchange = e => { sellKeepOne = e.target.checked; renderSelBar(); };
    bar.querySelector('.asb-x').onclick = () => { multiSelectMode = null; selectedCardIds.clear(); renderAlbum(); };
    bar.querySelector('.asb-psa').onclick = () => executeMultiGrade();
    bar.querySelector('.asb-sell').onclick = () => { selectedSellIds = new Set(selectedCardIds); executeMultiSell(); };
    const chipsBtn = bar.querySelector('.asb-chips'); if (chipsBtn) chipsBtn.onclick = () => exchangeSelectedForChips();
}
document.getElementById('alb-select-btn')?.addEventListener('click', () => {
    multiSelectMode = multiSelectMode === 'pick' ? null : 'pick';
    selectedCardIds.clear(); selectedSellIds.clear();
    activeAlbum = 'normal';
    renderAlbum();
});
document.getElementById('alb-cur')?.addEventListener('click', () => { activeAlbum = 'shelf'; renderAlbum(); });
document.getElementById('alb-sort')?.addEventListener('change', e => {
    albumSort = e.target.value;
    binderSpread = 0;   // al cambiar el orden, la carpeta vuelve a la primera página
    renderAlbum();
});
// Precio de una carta en el álbum: el tuyo si la tienes; si no, el de mercado
function albumPriceOf(card, item) {
    { const fx = card?.id ? fixedPrice(card.id) : null; if (fx) return fx; }
    if (item && item.quantity > 0 && item.lastPrice) return item.lastPrice;
    try { return getBestPrice(card) || 0; } catch (_) { return 0; }
}
// Etiquetita de papel con el precio (en gris si aún no tienes la carta)
function albumPriceTag(price, missing) {
    if (!(price > 0)) return '';
    return `<span class="alb-ptag${missing ? ' is-missing' : ''}" title="${missing ? 'Precio de mercado (aún no la tienes)' : 'Precio de mercado'}">$${price.toFixed(2)}</span>`;
}
document.querySelectorAll('#album-screen .alb-chip').forEach(c => c.addEventListener('click', () => {
    albumShow = c.dataset.show;
    binderSpread = 0;
    renderAlbum();
}));

function setAlbumMode(mode) {
    albumMode = mode;
    binderSpread = 0;
    try { localStorage.setItem('pokesim_album_mode', mode); } catch (e) {}
    if (mode === 'grid') document.getElementById('binder-wrap')?.remove();
    renderAlbum();
}

// ── Carpeta ────────────────────────────────────────────────────────────
const BINDER_POCKETS = 9;
const binderPagesPerSpread = () => (window.matchMedia('(min-width: 900px)').matches ? 2 : 1);

function renderBinder(entries, searchTerm) {
    albumGrid.innerHTML = '';
    let wrap = document.getElementById('binder-wrap');
    if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'binder-wrap';
        albumGrid.parentNode.insertBefore(wrap, albumGrid);
    }
    wrap.innerHTML = '';

    const perSpread = BINDER_POCKETS * binderPagesPerSpread();
    const totalPages = Math.max(1, Math.ceil(entries.length / BINDER_POCKETS));
    const totalSpreads = Math.max(1, Math.ceil(entries.length / perSpread));

    // Buscar: saltar a la doble página de la primera coincidencia
    let hitIdx = -1;
    if (searchTerm) {
        hitIdx = entries.findIndex(e => e.card.name.toLowerCase().includes(searchTerm));
        if (hitIdx >= 0 && renderBinder._lastSearch !== searchTerm) binderSpread = Math.floor(hitIdx / perSpread);
    }
    renderBinder._lastSearch = searchTerm;
    binderSpread = Math.min(Math.max(0, binderSpread), totalSpreads - 1);

    const binder = document.createElement('div');
    binder.className = `binder binder-${binderPagesPerSpread() === 2 ? 'open' : 'single'}`;
    const start = binderSpread * perSpread;
    for (let p = 0; p < binderPagesPerSpread(); p++) {
        const pageStart = start + p * BINDER_POCKETS;
        const page = document.createElement('div');
        page.className = 'binder-page';
        if (pageStart >= entries.length) page.classList.add('is-blank');
        for (let i = 0; i < BINDER_POCKETS; i++) {
            const e = entries[pageStart + i];
            const pocket = document.createElement('div');
            pocket.className = 'binder-pocket';
            if (e) {
                pocket.appendChild(e.slot);
                const num = document.createElement('span');
                num.className = 'binder-num';
                num.textContent = `#${e.card.number}`;
                pocket.appendChild(num);
                if (searchTerm && e.card.name.toLowerCase().includes(searchTerm)) pocket.classList.add('is-hit');
            } else {
                pocket.classList.add('is-empty');
            }
            page.appendChild(pocket);
        }
        const foot = document.createElement('div');
        foot.className = 'binder-page-num';
        foot.textContent = pageStart < entries.length ? `Página ${Math.floor(pageStart / BINDER_POCKETS) + 1}` : '';
        page.appendChild(foot);
        binder.appendChild(page);
    }

    const nav = document.createElement('div');
    nav.className = 'binder-nav';
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'binder-arrow';
    prev.setAttribute('aria-label', 'Página anterior');
    prev.textContent = '‹';
    prev.disabled = binderSpread === 0;
    prev.onclick = () => turnBinder(-1);
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'binder-arrow';
    next.setAttribute('aria-label', 'Página siguiente');
    next.textContent = '›';
    next.disabled = binderSpread >= totalSpreads - 1;
    next.onclick = () => turnBinder(1);
    const label = document.createElement('span');
    label.className = 'binder-label';
    const firstPage = binderSpread * binderPagesPerSpread() + 1;
    const lastPage = Math.min(totalPages, firstPage + binderPagesPerSpread() - 1);
    label.textContent = firstPage === lastPage
        ? `Página ${firstPage} de ${totalPages}`
        : `Páginas ${firstPage}–${lastPage} de ${totalPages}`;
    // Saltar a página
    const jump = document.createElement('select');
    jump.className = 'binder-jump';
    jump.setAttribute('aria-label', 'Ir a la página');
    for (let sp = 0; sp < totalSpreads; sp++) {
        const o = document.createElement('option');
        const a = sp * binderPagesPerSpread() + 1, b = Math.min(totalPages, a + binderPagesPerSpread() - 1);
        o.value = sp;
        o.textContent = a === b ? `Pág. ${a}` : `Pág. ${a}–${b}`;
        if (sp === binderSpread) o.selected = true;
        jump.appendChild(o);
    }
    jump.onchange = () => { binderSpread = Number(jump.value); renderAlbum(); };
    nav.append(prev, label, jump, next);

    wrap.append(binder, nav);
    if (renderBinder._turnDir) {
        binder.classList.add(renderBinder._turnDir > 0 ? 'turn-next' : 'turn-prev');
        renderBinder._turnDir = 0;
    }
}

function turnBinder(dir) {
    binderSpread += dir;
    renderBinder._turnDir = dir;
    renderAlbum();
}

// Flechas del teclado y deslizar el dedo para pasar páginas
document.addEventListener('keydown', (e) => {
    if (albumScreen.style.display !== 'block' || activeAlbum !== 'normal' || albumMode !== 'binder') return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (modalOverlay.style.display === 'flex') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); document.querySelector('.binder-arrow:last-child:not(:disabled)')?.click(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); document.querySelector('.binder-arrow:first-child:not(:disabled)')?.click(); }
});
(() => {
    let x0 = null, y0 = null;
    albumScreen.addEventListener('touchstart', (e) => {
        if (!e.target.closest('.binder')) return;
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    albumScreen.addEventListener('touchend', (e) => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            const btns = document.querySelectorAll('.binder-arrow');
            const b = dx < 0 ? btns[1] : btns[0];
            if (b && !b.disabled) b.click();
        }
    }, { passive: true });
})();
window.addEventListener('resize', () => {
    if (albumScreen.style.display === 'block' && activeAlbum === 'normal' && albumMode === 'binder') {
        const pages = binderPagesPerSpread();
        if (renderBinder._pages && renderBinder._pages !== pages) {
            binderSpread = Math.floor((binderSpread * renderBinder._pages) / pages);
            renderAlbum();
        }
        renderBinder._pages = pages;
    }
});
renderBinder._pages = binderPagesPerSpread();

// ── Estantería ─────────────────────────────────────────────────────────
// ── 1.93 · El sobre de Falsificaciones (lo que te han colado por teléfono) ──
function fakesTabSync() {
    const b = document.getElementById('btn-view-fakes');
    if (!b) return;
    const n = (getInventoryData().fakes || []).length;
    b.hidden = !n && activeAlbum !== 'fakes';
    const c = b.querySelector('.album-tab-n');
    if (c) { c.textContent = n; c.hidden = !n; }
}
function renderFakes() {
    const d = getInventoryData();
    const list = (d.fakes || []).slice().reverse();
    const lost = list.reduce((a, f) => a + (f.paid || 0), 0);
    collectionProgress.innerHTML = `<div class="album-set-title"><span>Falsificaciones</span></div><div class="shelf-stats"><span><b>${list.length}</b> en el sobre</span><span>te costaron <b>${money2(lost)}</b></span></div>`;
    albumGrid.innerHTML = `<div class="fk-wrap">
        <div class="fk-head"><span class="fk-k">Tu sobre de falsificaciones</span><h2>Me la colaron</h2>
          <span class="fk-sum">${list.length ? `<b>${list.length} dentro · te costaron ${money2(lost)}</b> · no cuentan para tus colecciones` : 'Vacío. De momento nadie te la ha colado.'}</span></div>
        <div class="fk-env"><i class="fk-env-flap"></i><i class="fk-env-stamp">Falsificaciones</i>
          <div class="fk-grid">${list.map(f => `<div class="fk-item" data-id="${escapeHtml(f.id)}">
              <div class="fk-sleeve${f.kind === 'vg10' ? ' is-slab' : ''}">${f.kind === 'vg10' ? `<span class="fk-lab"><b>${escapeHtml(f.name)}</b><i>10</i></span>` : ''}<img src="${escapeHtml(f.img || '')}" alt="" loading="lazy"><i class="fk-stamp">Falsa</i></div>
              <div class="fk-note"><b>${escapeHtml(f.name)}${f.number ? ` · ${escapeHtml(f.number)}` : ''}${f.kind === 'vg10' ? ' · «VG 10»' : ''}</b>
                <small>${escapeHtml(f.client || '')} · día ${f.day || '?'}</small>
                <span>pagaste <em>${money2(f.paid || 0)}</em> · valor $0,00</span>
                <button type="button" class="fk-del">🗑 tirar a la papelera</button></div>
            </div>`).join('')}</div>
          <p class="fk-foot">Lo que te cuelan por teléfono acaba aquí: no se puede vender, gradear, subastar ni poner en la vitrina. Es un recuerdo… y una lección. Para no llevarte sorpresas, tasa con la lupa antes de comprar.</p>
        </div></div>`;
    albumGrid.querySelectorAll('.fk-item').forEach(el => {
        const f = list.find(x => x.id === el.dataset.id);
        el.querySelector('.fk-sleeve').onclick = () => { const big = f.imgL || f.img; if (big) { const ov = document.createElement('div'); ov.className = 'ship-overlay fk-big'; ov.innerHTML = `<div class="fk-sleeve is-big"><img src="${escapeHtml(big)}" alt=""><i class="fk-stamp">Falsa</i></div>`; ov.onclick = () => ov.remove(); document.body.appendChild(ov); } };
        el.querySelector('.fk-del').onclick = async () => {
            if (!(await pvAsk({ k: 'Falsificaciones', title: `¿Tirar ${f.name}?`, text: `Se tira a la papelera y desaparece del sobre. No te dan nada por ella (pagaste ${money2(f.paid || 0)}).`, ok: 'Tirar', cancel: 'Mejor la guardo', danger: true }))) return;
            const d2 = getInventoryData(); d2.fakes = (d2.fakes || []).filter(x => x.id !== f.id); saveInventoryData(d2);
            try { sfx.play('flip'); } catch (_) {}
            if (!d2.fakes.length) activeAlbum = 'normal';
            renderAlbum();
        };
    });
}
async function renderShelf() {
    albumGrid.innerHTML = '';
    const data = getInventoryData();

    // Cartas únicas y valor por colección (id de carta = "<set>-<número>")
    const bySet = {};
    const setOf = setOfCardId;   // las de subcolecciones cuentan en su madre
    Object.entries(data.owned_cards || {}).forEach(([id, it]) => {
        if (!it || !(it.quantity > 0)) return;
        const sid = setOf(id);
        const b = (bySet[sid] = bySet[sid] || { ids: new Set(), value: 0 });
        b.ids.add(id);
        b.value += (it.lastPrice || 0) * it.quantity;
    });
    (data.psa_cards || []).forEach(slab => {
        if (!slab?.cardId) return;
        const sid = setOf(slab.cardId);
        (bySet[sid] = bySet[sid] || { ids: new Set(), value: 0 }).ids.add(slab.cardId);
    });

    collectionProgress.innerHTML = '<div class="album-set-title"><span>Estantería</span></div><span class="shelf-loading">Cargando colecciones…</span>';

    let sets = [];
    try {
        const raw = await fetchAllSets();
        sets = Array.isArray(raw) ? raw : (raw?.data || []);
    } catch (e) { console.warn('Estantería sin lista de colecciones', e); }
    if (activeAlbum !== 'shelf' || albumScreen.style.display !== 'block') return;

    // Colecciones que conocemos por la API + las que tienes aunque no salgan en la lista
    const known = new Map(sets.map(s => [s.id, s]));
    // (las que ya no están a la venta —promos, McDonald's…— no salen en la estantería)
    if (!sets.length) Object.keys(bySet).forEach(id => { if (!known.has(id)) known.set(id, { id, name: id, total: null }); });

    const rows = [...known.values()].map(s => {
        const b = bySet[s.id];
        const owned = b ? b.ids.size : 0;
        const total = s.total || s.printedTotal || 0;
        return { set: s, owned, total, value: b ? b.value : 0, pct: total ? Math.min(100, Math.round(owned / total * 100)) : 0 };
    });

    const started = rows.filter(r => r.owned > 0);
    const totalUnique = started.reduce((a, r) => a + r.owned, 0);
    const totalValue = started.reduce((a, r) => a + r.value, 0);
    const isDone = r => r.total && r.owned >= r.total;
    const complete = started.filter(isDone).length;

    collectionProgress.innerHTML = `
        <div class="album-set-title"><span>Estantería</span></div>
        <div class="shelf-stats">
            <span><b>${started.length}</b> ${started.length === 1 ? 'colección empezada' : 'colecciones empezadas'}</span>
            <span><b>${complete}</b> ${complete === 1 ? 'completa' : 'completas'}</span>
            <span><b>${totalUnique}</b> ${totalUnique === 1 ? 'carta distinta' : 'cartas distintas'}</span>
            <span class="shelf-value">$${totalValue.toFixed(2)}</span>
        </div>`;

    // ── Filtros de la Estantería (se recuerdan entre visitas) ──
    const sh = shelfState;
    const bar = document.createElement('div');
    bar.className = 'shelf-filters';
    bar.innerHTML = `
        <div class="shelf-frow">
            <label class="st-search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="search" placeholder="Buscar colección…" aria-label="Buscar colección"></label>
            <select class="st-sort" aria-label="Ordenar colecciones">
                <option value="pct">Más avanzadas primero</option>
                <option value="pct-asc">Menos avanzadas primero</option>
                <option value="value">Más valiosas</option>
                <option value="owned">Más cartas</option>
                <option value="name">Nombre (A-Z)</option>
                <option value="new">Más recientes</option>
                <option value="old">Más antiguas</option>
            </select>
        </div>
        <div class="st-checks">
            <label class="st-check"><input type="checkbox" data-k="all"> Ver también las que no has empezado</label>
            <label class="st-check"><input type="checkbox" data-k="hideDone"> Ocultar las completas</label>
        </div>
        <div class="st-eras shelf-eras"></div>`;
    const q = bar.querySelector('input[type=search]');
    q.value = sh.q || '';
    bar.querySelector('.st-sort').value = sh.sort;
    bar.querySelector('[data-k=all]').checked = shelfShowAll;
    bar.querySelector('[data-k=hideDone]').checked = !!sh.hideDone;
    albumGrid.appendChild(bar);
    const holder = document.createElement('div');
    albumGrid.appendChild(holder);
    const saveShelf = () => { try { localStorage.setItem('pokesim_shelf', JSON.stringify(sh)); } catch (_) {} };

    const draw = () => {
        holder.innerHTML = '';
        let pool = shelfShowAll ? rows : started;
        // Eras disponibles según lo que se ve
        const eraBox = bar.querySelector('.shelf-eras');
        const eras = [...new Set(pool.map(r => r.set.series).filter(Boolean))];
        if (sh.era !== 'all' && !eras.includes(sh.era)) sh.era = 'all';
        eraBox.innerHTML = '';
        if (eras.length > 1) {
            [['all', 'Todas las eras'], ...eras.map(e => [e, e])].forEach(([v, t]) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = `st-era${sh.era === v ? ' is-active' : ''}`;
                b.textContent = t;
                b.onclick = () => { sh.era = v; saveShelf(); draw(); };
                eraBox.appendChild(b);
            });
        }
        const term = (sh.q || '').trim().toLowerCase();
        let list = pool.filter(r =>
            (!sh.hideDone || !isDone(r)) &&
            (sh.era === 'all' || r.set.series === sh.era) &&
            (!term || String(r.set.name || '').toLowerCase().includes(term)));
        const date = r => String(r.set.releaseDate || '');
        const byDefault = (a, b) => (b.owned > 0) - (a.owned > 0) || b.pct - a.pct || b.value - a.value || date(b).localeCompare(date(a));
        const sorters = {
            pct: byDefault,
            'pct-asc': (a, b) => (b.owned > 0) - (a.owned > 0) || a.pct - b.pct || b.value - a.value,
            value: (a, b) => b.value - a.value || byDefault(a, b),
            owned: (a, b) => b.owned - a.owned || byDefault(a, b),
            name: (a, b) => String(a.set.name || '').localeCompare(String(b.set.name || ''), 'es'),
            new: (a, b) => date(b).localeCompare(date(a)),
            old: (a, b) => date(a).localeCompare(date(b)),
        };
        list.sort(sorters[sh.sort] || byDefault);
        if (!list.length) {
            const p = document.createElement('p');
            p.className = 'placeholder-text shelf-empty';
            p.textContent = !started.length && !shelfShowAll
                ? 'Todavía no tienes cartas. Abre tu primer sobre en el tapete de tu tienda y aparecerá aquí su colección.'
                : 'Ninguna colección cumple estos filtros.';
            holder.appendChild(p);
            return;
        }
        drawShelfGrid(list, holder);
    };
    q.addEventListener('input', () => { sh.q = q.value; saveShelf(); draw(); });
    bar.querySelector('.st-sort').onchange = e => { sh.sort = e.target.value; saveShelf(); draw(); };
    bar.querySelector('[data-k=all]').onchange = e => { shelfShowAll = e.target.checked; draw(); };
    bar.querySelector('[data-k=hideDone]').onchange = e => { sh.hideDone = e.target.checked; saveShelf(); draw(); };
    draw();
}

function drawShelfGrid(list, holder) {
    const grid = document.createElement('div');
    grid.className = 'shelf-grid';
    list.forEach(r => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'shelf-tile';
        if (r.owned === 0) tile.classList.add('is-new');
        if (r.total && r.owned >= r.total) tile.classList.add('is-complete');
        if (r.set.id === (albumSetId || setSelector.value)) tile.classList.add('is-current');

        const logo = document.createElement('div');
        logo.className = 'shelf-logo';
        if (r.set.images?.logo) {
            const img = document.createElement('img');
            img.src = r.set.images.logo;
            img.alt = '';
            img.loading = 'lazy';
            logo.appendChild(img);
        } else {
            logo.textContent = r.set.name;
        }
        const name = document.createElement('span');
        name.className = 'shelf-name';
        name.textContent = r.set.name;
        const meta = document.createElement('span');
        meta.className = 'shelf-meta';
        meta.textContent = [r.set.series, r.set.releaseDate?.slice(0, 4)].filter(Boolean).join(' · ');
        const bar = document.createElement('div');
        bar.className = 'shelf-bar';
        const fill = document.createElement('i');
        fill.style.width = `${r.pct}%`;
        bar.appendChild(fill);
        const foot = document.createElement('div');
        foot.className = 'shelf-foot';
        const cnt = document.createElement('span');
        cnt.textContent = r.total ? `${r.owned} / ${r.total} · ${r.pct}%` : `${r.owned} cartas`;
        const val = document.createElement('b');
        val.textContent = `$${r.value.toFixed(2)}`;
        foot.append(cnt, val);
        tile.append(logo, name, meta, bar, foot);
        if (r.total && r.owned >= r.total) {
            const stamp = document.createElement('span');
            stamp.className = 'shelf-stamp';
            stamp.textContent = 'Completa';
            tile.appendChild(stamp);
        }
        tile.onclick = () => openAlbumSet(r.set.id);
        grid.appendChild(tile);
    });
    holder.appendChild(grid);
}

var _albumLoading = null;   // colección que se está abriendo en la carpeta (la última pedida manda)
async function openAlbumSet(setId) {
    albumTop = false;
    albumGlobal = null;
    activeAlbum = 'normal';
    binderSpread = 0;
    // La colección del Expositor ya está cargada: no hace falta pedirla
    if (setId === setSelector.value && currentSetData) {
        _albumLoading = null;
        albumSetId = null; albumSetCards = null;
        renderAlbum();
        return;
    }
    _albumLoading = setId;
    syncAlbumTabs();
    document.getElementById('binder-wrap')?.remove();
    albumGrid.innerHTML = '<div class="shelf-loading-box"><div class="loader"></div><span>Abriendo la carpeta…</span></div>';
    try {
        const res = await fetchSetData(setId);
        if (_albumLoading !== setId) return;   // mientras tanto se pidió otra colección
        _albumLoading = null;
        const cards = Array.isArray(res) ? res : (res?.data || []);
        if (!cards.length) throw new Error('La API no devuelve cartas de esta colección');
        albumSetId = setId;
        albumSetCards = cards;
        renderAlbum();
    } catch (err) {
        if (_albumLoading && _albumLoading !== setId) return;
        _albumLoading = null;
        console.error(err);
        activeAlbum = 'shelf';
        renderAlbum();
        showToast(`❌ No se pudo abrir la colección: ${err.message || 'error'}`, 'warning');
    }
}

// ═══════════════════════════════════════════════════════════════════
//  TIENDA DE SOBRES · PÁGINA DE PRODUCTO · BOOSTER BOX
// ═══════════════════════════════════════════════════════════════════
var storeScreen = document.getElementById('store-screen');
var storeState = { q: '', era: 'all', sort: 'new', onlyBox: false, onlyStarted: false, product: null };
var SERIES_ES = {
    'Mega Evolution': 'Mega Evolución', 'Scarlet & Violet': 'Escarlata y Púrpura', 'Sword & Shield': 'Espada y Escudo',
    'Sun & Moon': 'Sol y Luna', 'XY': 'XY', 'Black & White': 'Negro y Blanco', 'HeartGold & SoulSilver': 'HeartGold y SoulSilver',
    'Platinum': 'Platino', 'Diamond & Pearl': 'Diamante y Perla', 'EX': 'EX', 'E-Card': 'e-Card', 'Neo': 'Neo',
    'Gym': 'Gym', 'Base': 'Clásicas (Wizards)', 'POP': 'POP', 'NP': 'Promos Nintendo', 'Other': 'Otras',
};
var eraName = s => SERIES_ES[s] || s || 'Otras';
var norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
var money2 = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
var mkEl = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
};
var getCardsArr = () => (Array.isArray(currentSetData) ? currentSetData : (currentSetData?.data || null));

async function getSetsList() {
    try {
        const raw = await fetchAllSets();
        return Array.isArray(raw) ? raw : (raw?.data || []);
    } catch (e) { return []; }
}

// Cartas distintas que tienes de cada colección (id de carta = "<set>-<número>")
function ownedBySet() {
    const data = getInventoryData();
    const by = {};
    const setOf = setOfCardId;
    Object.entries(data.owned_cards || {}).forEach(([id, it]) => {
        if (!it || !(it.quantity > 0)) return;
        (by[setOf(id)] = by[setOf(id)] || new Set()).add(id);
    });
    (data.psa_cards || []).forEach(s => { if (s?.cardId) (by[setOf(s.cardId)] = by[setOf(s.cardId)] || new Set()).add(s.cardId); });
    return by;
}

// ── Pastilla de colección actual en la barra ─────────────────────────
function updateSetChip() {
    const chip = document.getElementById('current-set-chip');
    if (!chip) return;
    const logo = chip.querySelector('.set-chip-logo');
    const name = chip.querySelector('.set-chip-text b');
    logo.innerHTML = '';
    if (currentSetInfo?.images?.symbol || currentSetInfo?.images?.logo) {
        const img = document.createElement('img');
        img.src = currentSetInfo.images.symbol || currentSetInfo.images.logo;
        img.alt = '';
        logo.appendChild(img);
    }
    name.textContent = currentSetInfo ? `${currentSetInfo.name} · $${currentPackPrice.toFixed(2)}` : 'Elige en la Tienda';
}

function showStore(productId) {
    // 2.0 · P · La «Tienda de sobres» es ahora el catálogo del distribuidor, encima de tu tienda
    let tour = true; try { tour = !!localStorage.getItem(TOUR_KEY); } catch (_) {}
    if (tour) { openCatalog(productId || null); return; }
    showStoreOld(productId);
}
function showStoreOld(productId) {
    if (productId !== undefined) storeState.product = productId;
    setActiveNav('nav-store');
    packContainer.style.display = 'none';
    albumScreen.style.display = 'none';
    shopScreen.style.display = 'none';
    storeScreen.style.display = 'block';
    window.scrollTo(0, 0);
    if (storeState.product) renderProduct(storeState.product);
    else renderStoreList();
}
document.getElementById('nav-store')?.addEventListener('click', () => showStore(null));
document.getElementById('current-set-chip')?.addEventListener('click', () => showStore(null));

// ══════════ 2.0 · P · El catálogo del distribuidor ══════════
// Un libro abierto encima de la tienda: a la izquierda las colecciones por épocas, a la derecha la elegida.
var catState = { era: null, q: '', sel: null };
var _matLoading = null;
var CAT_TAB_COLS = ['#F2D27A', '#A9D3EC', '#B5DDB0', '#F2BCD3', '#CDBCE8', '#F5C99A', '#D9D2C2'];
function catSeason() { const m = new Date().getMonth(); return m < 2 || m === 11 ? 'invierno' : m < 5 ? 'primavera' : m < 8 ? 'verano' : 'otoño'; }
// Pone una colección en el tapete de la tienda (la carga si hace falta)
async function catPutOnMat(set) {
    if (setSelector.value === set.id && currentSetData) return true;
    if (packSessionActive || packOpenInProgress) { blockIfPackPending(); return false; }
    // Si la colección no está en la lista de la tienda (p. ej. una que viene de una llamada), se añade
    if (set.id && ![...setSelector.options].some(op => op.value === set.id)) setSelector.add(new Option(cleanSetName(set.name || set.id), set.id));
    setSelector.value = set.id;
    _matLoading = cleanSetName(set.name);
    if (homeVisible()) renderHome();
    try { await initSet(); } finally { _matLoading = null; }
    if (homeVisible()) renderHome();
    const ok = setSelector.value === set.id && !!currentSetData;
    if (!ok) showToast('No se pudo cargar la colección ahora mismo. Inténtalo de nuevo.', 'warning');
    return ok;
}
async function openCatalog(selId, tab = 'sobres') {
    if (!homeVisible()) showHome();
    document.querySelector('.cat-ov')?.remove();
    const ov = mkEl('div', 'cat-ov');
    ov.innerHTML = `<div class="cat-book">
        ${tab === 'sueltas' || tab === 'llamada' || tab === 'pedidos' ? `<div class="cat-booktabs"><button type="button" data-tab="sueltas"${tab === 'sueltas' ? ' class="is-on"' : ''}>Cartas sueltas</button>${callRinging(shopData(), scGet().day) || tab === 'llamada' ? `<button type="button" data-tab="llamada"${tab === 'llamada' ? ' class="is-on"' : ''}>Llamadas entrantes${callRinging(shopData(), scGet().day) ? '<em class="cat-tab-n">1</em>' : ''}</button>` : ''}<button type="button" data-tab="pedidos"${tab === 'pedidos' ? ' class="is-on"' : ''}>Pedidos en curso${shopData().sup?.length ? `<em class="cat-tab-n is-grey">${shopData().sup.length}</em>` : ''}</button></div>` : ''}
        <button type="button" class="cat-close">${tab === 'sueltas' || tab === 'llamada' || tab === 'pedidos' ? '✕ colgar' : '✕ cerrar'}</button>
        <section class="cat-l">
          <div class="cat-k">Distribuidora Poké-Papel · catálogo de ${catSeason()}</div>
          <h2 class="cat-h">Sobres y cajas</h2>
          <div class="cat-tabs"></div>
          <label class="cat-q"><span>🔍</span><input type="search" placeholder="buscar colección…" aria-label="Buscar colección"></label>
          <div class="cat-list"><p class="cat-wait">Abriendo el catálogo…</p></div>
          <div class="cat-pend"></div>
        </section>
        <section class="cat-r"></section>
      </div>`;
    document.body.appendChild(ov);
    const book = ov.querySelector('.cat-book'), tabs = ov.querySelector('.cat-tabs'), list = ov.querySelector('.cat-list'), right = ov.querySelector('.cat-r'), q = ov.querySelector('.cat-q input');
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); if ((tab === 'sueltas' || tab === 'llamada' || tab === 'pedidos') && homeVisible() && !openCatalog._quiet) renderHome(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.querySelector('.cat-close').onclick = close;
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    if (!openCatalog._quiet) { try { book.animate([{ transform: 'translateY(30px) scale(.97)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' }); } catch (_) {} }
    openCatalog._quiet = false;
    sfx.play('flip');
    ov.querySelectorAll('.cat-booktabs button').forEach(b => b.onclick = () => { if (b.dataset.tab === tab) return; close(); openCatalog._quiet = true; openCatalog(null, b.dataset.tab); });
    if (tab === 'sueltas') { catSupplier(ov, close, selId); return; }
    if (tab === 'llamada') { ov.querySelector('.cat-book').classList.add('is-call'); catCall(ov, close); return; }
    if (tab === 'pedidos') { catPedidos(ov, close); return; }

    const sets = (await getSetsList()).slice().sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate)));
    if (!ov.isConnected) return;
    if (!sets.length) { list.innerHTML = '<p class="cat-wait">No se pudo abrir el catálogo (el servidor de cartas no contesta). Prueba en unos segundos.</p>'; return; }
    const owned = ownedBySet();
    const pending = {}; loadBoxes().forEach(b => { if (b.packs.some(p => !p.opened)) pending[b.setId] = b; });
    const eras = []; sets.forEach(s => { if (s.series && !eras.includes(s.series)) eras.push(s.series); });
    catState.sel = selId || setSelector.value || catState.sel || sets[0].id;
    let sel = sets.find(s => s.id === catState.sel) || sets[0];
    catState.era = sel.series || eras[0];
    q.value = catState.q = '';

    const drawTabs = () => {
        tabs.innerHTML = eras.map((e, i) => `<button type="button" class="cat-tab${!catState.q && e === catState.era ? ' is-on' : ''}" style="--c:${CAT_TAB_COLS[i % CAT_TAB_COLS.length]}" data-era="${escapeHtml(e)}">${escapeHtml(eraName(e))}</button>`).join('');
        tabs.querySelectorAll('.cat-tab').forEach(b => b.onclick = () => { catState.era = b.dataset.era; catState.q = q.value = ''; drawTabs(); drawList(); list.scrollTop = 0; });
        tabs.querySelector('.is-on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const drawList = () => {
        const term = norm(catState.q.trim());
        const rows = sets.filter(s => term ? norm(`${s.name} ${s.series} ${eraName(s.series)} ${s.id}`).includes(term) : s.series === catState.era);
        list.innerHTML = rows.length ? '' : '<p class="cat-wait">No hay ninguna colección con ese nombre.</p>';
        rows.forEach(s => {
            const total = s.total || s.printedTotal || 0, have = owned[s.id]?.size || 0;
            const onMat = s.id === setSelector.value && currentSetData;
            const r = mkEl('button', `cat-row${s.id === sel.id ? ' is-sel' : ''}`);
            r.type = 'button';
            r.innerHTML = `<span class="cat-thumb">${s.images?.logo ? `<img class="cat-logo" src="${escapeHtml(s.images.logo)}" alt="" loading="lazy">` : ''}</span>
              <span class="cat-row-t"><b>${escapeHtml(s.name)}</b><small>${[s.releaseDate?.slice(0, 4), total ? `${total} cartas` : null, have ? `tienes ${have}${total ? `/${total}` : ''}` : 'sin empezar'].filter(Boolean).join(' · ')}</small>
              ${onMat ? '<em class="cat-flag">en el tapete</em>' : pending[s.id] ? '<em class="cat-flag is-box">caja a medias</em>' : total && have >= total ? '<em class="cat-flag is-done">completa</em>' : ''}</span>
              <span class="cat-price">${money2(getPackPrice(s))}<span class="cat-go" role="button" tabindex="0">${onMat ? '✓ en el tapete' : 'al tapete →'}</span></span>`;
            addPackArt(r.querySelector('.cat-thumb'), s.id);
            r.querySelector('.cat-go').addEventListener('click', async e => { e.stopPropagation(); close(); await catPutOnMat(s); });
            r.ondblclick = async () => { close(); await catPutOnMat(s); };
            r.onclick = () => { sel = s; catState.sel = s.id; list.querySelectorAll('.cat-row').forEach(x => x.classList.toggle('is-sel', x === r)); drawRight(); book.classList.add('is-detail'); };
            r.addEventListener('pointerenter', () => warmPackArt(s.id), { once: true });
            list.appendChild(r);
        });
    };
    const drawRight = () => {
        const s = sel, total = s.total || s.printedTotal || 0, have = owned[s.id]?.size || 0;
        const pp = getPackPrice(s), hasBox = boxAvailable(s), bp = hasBox ? getBoxPrice(s) : 0, pend = pending[s.id];
        const onMat = s.id === setSelector.value && currentSetData;
        const dots = (a, b) => `<div class="cat-line"><span>${a}</span><i></i><b>${b}</b></div>`;
        right.innerHTML = `<button type="button" class="cat-back">← colecciones</button>
          <h3 class="cat-name">${escapeHtml(s.name)}</h3>
          <div class="cat-sub">${escapeHtml([eraName(s.series), s.releaseDate?.slice(0, 4)].filter(Boolean).join(' · '))}</div>
          <div class="cat-body">
            <div class="cat-pack">${s.images?.logo ? `<img class="cat-logo" src="${escapeHtml(s.images.logo)}" alt="">` : `<span>${escapeHtml(s.name)}</span>`}</div>
            <div class="cat-lines">
              ${dots('SOBRE', money2(pp))}
              ${hasBox ? dots(`CAJA · ${BOX_PACKS} sobres`, money2(bp)) + `<div class="cat-deal">(la caja sale a ${money2(bp / BOX_PACKS)} el sobre)</div>` : '<div class="cat-nobox">sin caja: solo sobres sueltos</div>'}
              ${dots('cartas por sobre', String(packSizeOf(s)))}
              ${dots('tu colección', total ? `${have} / ${total}` : String(have))}
              <div class="cat-acts">
                <button type="button" class="cat-put">${onMat ? '✓ Ya está en el tapete' : 'Poner en el tapete'}</button>
                ${pend ? `<button type="button" class="cat-kraft cat-cont">continuar tu caja · ${pend.packs.filter(p => p.opened).length}/${BOX_PACKS}</button>` : ''}
                ${hasBox ? `<button type="button" class="cat-kraft cat-box">comprar caja · ${money2(bp)}</button>` : ''}
                <button type="button" class="cat-kraft cat-odds-b">ver probabilidades</button>
                <button type="button" class="cat-kraft cat-alb">ver álbum →</button>
              </div>
            </div>
          </div>
          <div class="cat-odds"></div>
          <p class="cat-note">«Poner en el tapete» deja este sobre listo en tu mostrador. ${hasBox ? 'Las cajas se abren igual, sobre a sobre, en el tapete.' : ''}</p>`;
        addPackArt(right.querySelector('.cat-pack'), s.id);
        right.querySelector('.cat-back').onclick = () => book.classList.remove('is-detail');
        right.querySelector('.cat-put').onclick = async () => { close(); await catPutOnMat(s); };
        right.querySelector('.cat-cont')?.addEventListener('click', () => { close(); showBoxView(pend.id); });
        right.querySelector('.cat-box')?.addEventListener('click', async e => {
            e.currentTarget.disabled = true; e.currentTarget.textContent = 'preparando la caja…';
            if (await catPutOnMat(s)) { close(); buyBox(); } else drawRight();
        });
        right.querySelector('.cat-alb').onclick = () => { close(); viewAlbumBtn.click(); openAlbumSet(s.id); };
        right.querySelector('.cat-odds-b').onclick = async e => {
            const box = right.querySelector('.cat-odds');
            if (box.firstChild) { box.innerHTML = ''; return; }
            e.currentTarget.textContent = 'cargando…';
            if (!(await catPutOnMat(s))) { drawRight(); return; }
            if (!ov.isConnected || sel !== s) return;
            drawRight(); drawList();
            const o = buildOddsBox(); o.open = true; right.querySelector('.cat-odds').appendChild(o);
        };
    };
    const pendList = Object.values(pending);
    if (pendList.length) {
        const pd = ov.querySelector('.cat-pend');
        pd.innerHTML = `<b>${pendList.length === 1 ? 'Tienes una caja a medias' : `Tienes ${pendList.length} cajas a medias`}:</b> ` + pendList.map(b => `<button type="button" data-box="${escapeHtml(b.id)}">${escapeHtml(b.setName)} · ${b.packs.filter(p => p.opened).length}/${BOX_PACKS}</button>`).join('');
        pd.querySelectorAll('[data-box]').forEach(b => b.onclick = () => { close(); showBoxView(b.dataset.box); });
    }
    let t = null;
    q.addEventListener('input', () => { catState.q = q.value; clearTimeout(t); t = setTimeout(() => { drawTabs(); drawList(); }, 120); });
    drawTabs(); drawList(); drawRight();
    list.querySelector('.is-sel')?.scrollIntoView({ block: 'center' });
    if (selId) book.classList.add('is-detail');
}

// ══════════ 2.0 · R/S/T · El proveedor de cartas sueltas (Sr. Anselmo) ══════════
// Te consigue cualquier carta suelta que conozcas, un 25 % por encima del mercado. Tarda 1 día
// (2 si vale más de $100), se paga al pedirla y caben 3 pedidos en camino. No vende slabs.
var SUP_FEE = 0.25, SUP_MAX = 3;
// Precio de mercado para el proveedor: el comprobado (TCGdex / pokemontcg.io) y, si solo hay
// una estimación por rareza, el último precio real que conoce tu álbum
function supMarket(c) {
    const info = resolveCardPrice(c);
    if (info.estimated) { try { const lp = getInventoryData().owned_cards?.[c.id]?.lastPrice; if (lp > 0) return lp; } catch (_) {} }
    return info.price || 0;
}
// Comprueba el precio de verdad de unas cartas (una vez cada 30 min) antes de enseñarlas o venderlas
async function supCheck(cards, ms = 7000) {
    const list = (cards || []).filter(c => c && !c._supChecked);
    if (!list.length) return false;
    try { await Promise.race([Promise.all([ensurePrices(list, { maxMs: ms }), refreshCardPrices(list, { timeoutMs: ms })]), new Promise(r => setTimeout(r, ms + 500))]); } catch (_) {}
    list.forEach(c => { c._supChecked = Date.now(); });
    return true;
}
function supPrice(market) { return Math.max(0.1, Math.round(market * (1 + SUP_FEE) * 100) / 100); }
function supDelay(market) { return market > 100 ? 2 : 1; }
function supCount(sh) { return (sh.sup?.length || 0) + (sh.parcels?.length || 0); }
function supDayTxt(arrive, today) { const n = arrive - today; return n <= 0 ? 'hoy' : n === 1 ? 'mañana' : `el día ${arrive}`; }
// Lo que ha llegado pasa al tapete como paquete
function supArrive(sh, day) {
    const got = (sh.sup || []).filter(x => x.arrive <= day);
    if (!got.length) return false;
    sh.sup = sh.sup.filter(x => x.arrive > day);
    got.forEach(x => { sh.parcels.push(x); sh.log.push({ t: 'parcel', day: x.arrive, name: x.name }); });
    return true;
}
// 1.93.4 · Teléfono › «Pedidos en curso»: lo que has pedido al Sr. Anselmo, cuándo llega y lo último que llegó
function catPedidos(ov, close) {
    const d = getInventoryData(), sh = shopData(d), day = (d.shopclock || {}).day || 1;
    const left = ov.querySelector('.cat-l'), right = ov.querySelector('.cat-r');
    const ordName = id => { const o = id && (sh.orders || []).find(x => x.id === id); return o ? o.client : ''; };
    const row = (x, badge, cls = '') => `<div class="cat-row pd-row ${cls}"><span class="cat-thumb" style="background-image:url('${escapeHtml(x.img || '')}')"></span><span class="cat-info"><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.set || '')}${x.price ? ` · pagaste ${money2(x.price)}` : ''}${x.day ? ` · pedida el día ${x.day}` : ''}</small>${ordName(x.forOrder) ? `<small class="pd-for">📌 para el encargo de ${escapeHtml(ordName(x.forOrder))}</small>` : ''}</span><span class="cat-flag ${badge[1]}">${badge[0]}</span></div>`;
    const way = (sh.sup || []).slice().sort((a, b) => a.arrive - b.arrive);
    const parcels = sh.parcels || [];
    const past = (sh.log || []).filter(e => e.t === 'parcel').slice(-8).reverse();
    left.innerHTML = `<div class="cat-k">Sr. Anselmo · tus pedidos</div><h2 class="cat-h">Pedidos en curso</h2>
      <div class="cat-list pd-list">
        <div class="pd-h">📦 En camino · ${way.length} de ${SUP_MAX}</div>
        ${way.length ? way.map(x => { const n = x.arrive - day; return row(x, [n <= 0 ? 'llega hoy' : n === 1 ? 'llega mañana' : `llega en ${n} días · día ${x.arrive}`, 'is-box']); }).join('') : '<p class="cat-wait">Nada en camino. Pídele cartas en «Cartas sueltas».</p>'}
        ${parcels.length ? `<div class="pd-h">✅ Ya han llegado · te esperan en el tapete</div>${parcels.map(x => row(x, ['en el tapete', 'is-ok'], 'is-done')).join('')}` : ''}
        ${past.length ? `<div class="pd-h">🗒️ Últimas que llegaron</div>${past.map(e => `<div class="pd-past"><span>${escapeHtml(e.name)}</span><i></i><small>día ${e.day}</small></div>`).join('')}` : ''}
      </div>`;
    const spent = way.reduce((a, x) => a + (x.price || 0), 0), next = way[0];
    right.innerHTML = `<div class="sup-sheet pd-sheet"><b>HOJA DE PEDIDOS</b><div class="sup-sep"></div>
        <div class="sup-line"><span>Pedidos a la vez</span><i></i><b>${way.length} / ${SUP_MAX}</b></div>
        <div class="sup-line"><span>Pagado y en camino</span><i></i><b>${money2(spent)}</b></div>
        <div class="sup-line"><span>Próxima entrega</span><i></i><b>${next ? supDayTxt(next.arrive, day) : '—'}</b></div>
        <div class="sup-line"><span>Hoy es el día</span><i></i><b>${day}</b></div>
        <div class="sup-sep"></div><small>Llegan al empezar el día: el paquete te espera en el tapete de la tienda. Las de más de $100 tardan 2 días.</small></div>
      <p class="cat-note">Ya está pagado todo lo que ves aquí. Cuando llega un pedido se libera su hueco y puedes pedir otra.</p>
      <button type="button" class="cat-put pd-go">Pedir más cartas →</button>`;
    right.querySelector('.pd-go').onclick = () => { close(); openCatalog._quiet = true; openCatalog(null, 'sueltas'); };
}
async function supOrder(c, forOrder = null, qty = 1) {
    if (!c._supChecked) await supCheck([c]);
    const d = getInventoryData(), sh = shopData(d), day = (d.shopclock || {}).day || 1;
    const market = supMarket(c) || 0;
    if (market <= 0) { showToast('El proveedor no encuentra precio para esa carta ahora mismo', 'warning'); return false; }
    if (sh.sup.length >= SUP_MAX) { showToast(`El Sr. Anselmo solo lleva ${SUP_MAX} pedidos a la vez: espera a que llegue alguno`, 'warning', 3500); return false; }
    const price = supPrice(market);
    qty = Math.max(1, Math.min(qty | 0 || 1, SUP_MAX - sh.sup.length));
    const total = Math.round(price * qty * 100) / 100;
    if ((d.wallet || 0) < total) { showToast(`Te faltan ${money2(total - (d.wallet || 0))} para pedir${qty > 1 ? ` ${qty} copias` : 'la'}`, 'warning'); return false; }
    const arrive = day + supDelay(market);
    // Siempre se confirma: un clic sin querer puede costar mucho dinero
    const ord = forOrder && (sh.orders || []).find(x => x.id === forOrder);
    const ok = await pvAsk({ k: 'Proveedor', title: qty > 1 ? `¿Pedir ${qty} copias de ${c.name}?` : `¿Pedir ${c.name}?`,
        text: `El Sr. Anselmo te ${qty > 1 ? `las consigue por ${money2(price)} cada una (${money2(total)} en total)` : `la consigue por ${money2(price)}`} (mercado ${money2(market)} + su ${Math.round(SUP_FEE * 100)} %). Se paga ahora y llega${qty > 1 ? 'n' : ''} ${supDayTxt(arrive, day)}.${qty > 1 ? ` Ocupa ${qty} de tus ${SUP_MAX} pedidos a la vez.` : ''}${ord && !shopFlexOrder(ord) ? ` El encargo de ${ord.client} te paga ${money2(ord.reward)}.` : ''} Te quedarían ${money2((d.wallet || 0) - total)} en caja.`,
        ok: `Pedir por ${money2(total)}`, cancel: 'No, déjalo' });
    if (!ok) return false;
    { const d2 = getInventoryData(); if ((d2.wallet || 0) < total || shopData(d2).sup.length + qty > SUP_MAX) { showToast('Ya no se puede hacer ese pedido', 'warning'); return false; } }
    const d3 = getInventoryData(), sh3 = shopData(d3);
    d3.wallet -= total;
    for (let k = 0; k < qty; k++) sh3.sup.push({ id: shopUid(), cardId: c.id, name: c.name, set: c.set?.name || '', img: c.images?.small || '', market, price, day, arrive, forOrder: k === 0 ? forOrder : null });
    sh3.log.push({ t: 'supbuy', day, name: qty > 1 ? `${c.name} ×${qty}` : c.name, price: -total });
    saveInventoryData(d3);
    try { sfx.play('hit'); } catch (_) {}
    showToast(`📞 Pedido al Sr. Anselmo: ${qty > 1 ? `${qty} × ` : ''}${c.name} · llega${qty > 1 ? 'n' : ''} ${supDayTxt(arrive, day)}`, 'gold', 3500);
    try { refreshUI(); } catch (_) {}
    return true;
}
function supOpenParcel() {
    const d = getInventoryData(), sh = shopData(d);
    const ps = sh.parcels.splice(0);
    if (!ps.length) return;
    saveInventoryData(d);
    ps.forEach(x => addCardToInventory(x.cardId, x.market));
    try { sfx.play('epic'); } catch (_) {}
    showToast(`📦 ${ps.length === 1 ? `${ps[0].name} ya está en tu álbum` : `${ps.length} cartas del proveedor ya están en tu álbum`}`, 'gold', 3500);
    try { refreshUI(); } catch (_) {}
    if (homeVisible()) renderHome();
}
// ¿Qué cartas sueltas te sirven para los encargos del corcho?
function supWanted(d = getInventoryData()) {
    const sh = shopData(d), idx = shopIdx(), out = new Map();
    const all = [...idx.values()].filter(c => c.images?.small).map(c => ({ c, p: getBestPrice(c) || 0 })).filter(x => x.p > 0);
    const add = (c, o, pay) => { if (!out.has(c.id)) out.set(c.id, { c, o, pay }); };
    sh.orders.forEach(o => {
        if (o.type === 'card' || !o.type) { if (o.minGrade) return; const c = idx.get(o.cardId); if (c) add(c, o, o.reward); return; }
        const mode = o.type === 'anyraw' ? 'raw' : o.type === 'anyvg' ? 'vg' : (o.mode || 'raw');
        if (mode === 'vg') return;
        all.filter(x => x.p >= o.min && (o.type !== 'set' || shopSetOf(x.c) === o.setId)).sort((a, z) => a.p - z.p).slice(0, 3)
            .forEach(x => add(x.c, o, Math.round(x.p * o.mult * 100) / 100));
    });
    return out;
}
function catSupplier(ov, close, focusId) {
    const left = ov.querySelector('.cat-l'), right = ov.querySelector('.cat-r');
    let onlyWanted = true, asc = false, term = '', sel = null, qty = 1, qtyFor = null, promoSets = null;
    left.innerHTML = `<div class="cat-k">Sr. Anselmo · «lo que busques, te lo consigo»</div>
      <h2 class="cat-h">Cartas sueltas</h2>
      <label class="cat-q"><span>🔍</span><input type="search" placeholder="buscar carta (nombre, colección o número)…" aria-label="Buscar carta"></label>
      <div class="sup-chips"><button type="button" class="sup-f is-on">✓ de tus encargos</button><button type="button" class="sup-sort">más caras primero</button><select class="sup-set" aria-label="Colección"><option value="">colecciones que conoces</option></select></div>
      <div class="cat-list"></div>`;
    const list = left.querySelector('.cat-list'), q = left.querySelector('input');
    const setSel = left.querySelector('.sup-set');
    const known = () => { const m = new Map(); shopIdx().forEach(c => { const k = shopSetOf(c); if (k && !m.has(k)) m.set(k, c.set?.name || k); }); return m; };
    getSetsList().then(sets => {
        if (!ov.isConnected) return;
        const k = known();
        const sorted = sets.slice().sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate)));
        setSel.innerHTML = '<option value="">colecciones que conoces</option><option value="__promos">★ Promos · todas (no salen en sobres)</option>' + sorted.map(st => `<option value="${escapeHtml(st.id)}">${k.has(st.id) ? '' : '+ '}${escapeHtml(st.name)}</option>`).join('');
        // Las promos no están en la tienda (no salen en sobres), pero el Sr. Anselmo sí las consigue
        fetchPromoSets().then(ps => {
            if (!ov.isConnected || !ps.length) return;
            promoSets = ps.slice().sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate)));
            const cur = setSel.value, k2 = known();
            setSel.insertAdjacentHTML('beforeend', `<optgroup label="Promos (no salen en sobres)">${promoSets.map(st => `<option value="${escapeHtml(st.id)}">${k2.has(st.id) ? '' : '+ '}${escapeHtml(st.name)}</option>`).join('')}</optgroup>`);
            setSel.value = cur;
        }).catch(() => {});
    }).catch(() => {});
    setSel.onchange = async () => {
        const id = setSel.value; onlyWanted = false; left.querySelector('.sup-f').classList.remove('is-on');
        sel = null;
        if (id === '__promos') {
            // Todas las promos: se traen las colecciones de promos que aún no conoce (una vez; luego quedan guardadas)
            let ps = promoSets;
            if (!ps) { try { ps = await fetchPromoSets(); } catch (_) { ps = []; } }
            const k = known(), miss = (ps || []).filter(s => !k.has(s.id));
            for (let i = 0; i < miss.length; i++) {
                if (!ov.isConnected || setSel.value !== '__promos') return;
                list.innerHTML = `<p class="cat-wait">El Sr. Anselmo revisa su archivo de promos… ${i + 1} de ${miss.length}</p>`;
                try { await fetchSetData(miss[i].id); } catch (_) {}
            }
            _soIdx = null;
        } else if (id && !known().has(id)) {
            list.innerHTML = '<p class="cat-wait">El Sr. Anselmo busca en su archivo…</p>';
            try { await fetchSetData(id); } catch (_) {}
            _soIdx = null;
        }
        draw();
    };
    const draw = () => {
        const d = getInventoryData(), sh = shopData(d), want = supWanted(d);
        const t = norm(term.trim()), set = setSel.value;
        let rows;
        const ow = onlyWanted && !t;
        if (ow && !set) rows = [...want.values()].map(w => ({ c: w.c, p: supMarket(w.c) || 0 }));
        else rows = [...shopIdx().values()].filter(c => c.images?.small && (!set || (set === '__promos' ? isPromoCard(c) : shopSetOf(c) === set)) && (!t || norm(`${c.name} ${c.set?.name || ''} ${c.number || ''}`).includes(t)))
            .map(c => ({ c, p: supMarket(c) || 0 })).filter(x => x.p > 0 && (!ow || want.has(x.c.id)));
        rows.sort((a, z) => asc ? a.p - z.p : z.p - a.p);
        rows = rows.slice(0, 80);
        if (!rows.length) {
            list.innerHTML = `<p class="cat-wait">${ow && !set ? 'Ningún encargo del corcho se puede cumplir con una carta suelta ahora mismo. Busca cualquier carta por su nombre.' : 'No encuentro esa carta en las colecciones que conoces. Elige su colección en el desplegable y la busco.'}</p>`;
        } else list.innerHTML = '';
        rows.forEach(({ c, p }) => {
            const w = want.get(c.id), inT = sh.sup.find(x => x.cardId === c.id);
            const r = mkEl('button', `cat-row${sel?.id === c.id ? ' is-sel' : ''}`); r.type = 'button';
            r.innerHTML = `<span class="sup-thumb"><img src="${escapeHtml(c.images.small)}" alt="" loading="lazy"></span>
              <span class="cat-row-t"><b>${escapeHtml(c.name)}</b><small>${escapeHtml([c.set?.name, c.number].filter(Boolean).join(' · '))}</small>
              ${inT ? `<em class="cat-flag is-box">📦 en camino · llega ${supDayTxt(inT.arrive, (d.shopclock || {}).day || 1)}</em>` : w ? `<em class="cat-flag is-box">la pide ${escapeHtml(w.o.client || 'un cliente')}</em>` : ''}</span>
              <span class="cat-price">${money2(supPrice(p))}<small class="sup-mk">mercado ${money2(p)}</small></span>`;
            r.onclick = () => { sel = c; list.querySelectorAll('.cat-row').forEach(x => x.classList.toggle('is-sel', x === r)); drawRight(); ov.querySelector('.cat-book').classList.add('is-detail'); };
            list.appendChild(r);
        });
        if (!sel && rows[0]) { sel = rows[0].c; list.firstChild?.classList?.add('is-sel'); }
        drawRight();
        // Comprueba en segundo plano el precio real de las primeras filas y repinta si cambia algo
        const pend = rows.slice(0, 24).map(x => x.c).filter(c => !c._supChecked);
        if (pend.length && !draw._busy) { draw._busy = true; supCheck(pend).then(() => { draw._busy = false; if (ov.isConnected) draw(); }); }
    };
    const drawRight = () => {
        const d = getInventoryData(), sh = shopData(d), day = (d.shopclock || {}).day || 1;
        const sheet = sh.sup.length ? sh.sup.map(x => `<div class="sup-line"><span>${escapeHtml(x.name)}</span><i></i><b>${money2(x.price)}</b></div><div class="sup-eta">📦 llega ${supDayTxt(x.arrive, day)}${x.arrive > day ? ` (día ${x.arrive})` : ''}</div>`).join('') : '<div class="sup-eta is-empty">Nada en camino.</div>';
        const sheetHtml = `<div class="sup-sheet"><b>HOJA DE PEDIDOS</b><div class="sup-sep"></div>${sheet}<div class="sup-sep"></div><small>${sh.sup.length} en camino · máx. ${SUP_MAX} a la vez</small></div>`;
        if (!sel) { right.innerHTML = `<button type="button" class="cat-back">← cartas</button><p class="cat-wait">Elige una carta de la lista.</p>${sheetHtml}<p class="cat-note">El Sr. Anselmo <b>no vende slabs</b>: el VG y el Black Label los consigues tú gradeando.</p>`; right.querySelector('.cat-back').onclick = () => ov.querySelector('.cat-book').classList.remove('is-detail'); return; }
        const c = sel, p = supMarket(c) || 0, price = supPrice(p), dl = supDelay(p), arrive = day + dl;
        const checking = !c._supChecked;
        if (checking) supCheck([c]).then(() => { if (ov.isConnected && sel === c) { draw(); } });
        const w = supWanted(d).get(c.id), inT = sh.sup.find(x => x.cardId === c.id);
        const late = w && w.o.due < arrive;
        const dots = (a, b, cls = '') => `<div class="cat-line ${cls}"><span>${a}</span><i></i><b>${b}</b></div>`;
        const full = sh.sup.length >= SUP_MAX, poor = (d.wallet || 0) < price;
        // Cuántas copias: hasta llenar los pedidos a la vez (y lo que te llegue la caja)
        if (qtyFor !== c.id) { qty = 1; qtyFor = c.id; }
        const qMax = Math.max(1, Math.min(SUP_MAX - sh.sup.length, price > 0 ? Math.floor((d.wallet || 0) / price) : 1));
        qty = Math.max(1, Math.min(qty, qMax));
        // ¿La tienes ya?
        const nRaw = clOwned(c.id), slabs = (d.psa_cards || []).filter(s => s.cardId === c.id), nVit = (sh.vit || []).filter(x => x.cardId === c.id).length;
        const ownTxt = nRaw || slabs.length || nVit ? [nRaw ? `tienes ${nRaw} ${nRaw === 1 ? 'copia' : 'copias'}` : 'no tienes copias sueltas', slabs.length ? `${slabs.length === 1 ? 'slab' : 'slabs'}: ${slabs.map(s => `VG ${s.black && s.grade >= 10 ? '10 Black' : s.grade}`).join(', ')}` : '', nVit ? `${nVit} en la vitrina` : ''].filter(Boolean).join(' · ') : '';
        right.innerHTML = `<button type="button" class="cat-back">← cartas</button>
          <h3 class="cat-name">${escapeHtml(c.name)}</h3>
          <div class="cat-sub">${escapeHtml([c.set?.name, c.number, c.rarity].filter(Boolean).join(' · '))}</div>
          <div class="cat-body">
            <button type="button" class="sup-card" aria-label="Ver en grande"><img src="${escapeHtml(c.images?.large || c.images?.small || '')}" alt=""></button>
            <div class="cat-lines">
              ${dots('MERCADO', money2(p))}
              ${dots('RECARGO', `+${Math.round(SUP_FEE * 100)} %`)}
              ${dots('TE CUESTA', money2(price) + (qty > 1 ? ` × ${qty} = ${money2(price * qty)}` : ''), 'is-big')}
              <div class="call-own sup-own ${ownTxt ? 'is-have' : 'is-new'}">${ownTxt || '★ no la tienes · sería nueva'}</div>
              ${dots('LLEGA', `${dl === 1 ? 'en 1 día' : 'en 2 días'}`)}
              ${w ? `<div class="cat-deal">${escapeHtml(w.o.client || 'Tu cliente')} te paga ${money2(w.pay)} por ella → ${w.pay - price >= 0 ? `ganas ${money2(w.pay - price)}` : `pierdes ${money2(price - w.pay)}`} y +15 de fama</div>` : ''}
              ${late ? `<div class="cat-nobox" style="color:#B3322A">Ojo: llega tarde, el encargo caduca antes (día ${w.o.due}).</div>` : ''}
              <div class="cat-acts">
                ${inT ? `<span class="cat-flag is-box">📦 ${sh.sup.filter(x => x.cardId === c.id).length > 1 ? `${sh.sup.filter(x => x.cardId === c.id).length} pedidas` : 'ya pedida'} · llega ${supDayTxt(inT.arrive, day)}</span>` : ''}
                ${!full && !poor && !checking && qMax > 1 ? `<span class="sup-qty" title="Copias (máx. ${SUP_MAX} pedidos a la vez)"><button type="button" data-q="-1" ${qty <= 1 ? 'disabled' : ''}>−</button><b>${qty}</b><button type="button" data-q="1" ${qty >= qMax ? 'disabled' : ''}>+</button><small>copias</small></span>` : ''}
                <button type="button" class="cat-put sup-buy" ${full || poor || checking ? 'disabled' : ''}>${checking ? 'comprobando el precio…' : full ? `${SUP_MAX} pedidos en camino` : poor ? 'no te llega la caja' : qty > 1 ? `Pedir ${qty} · ${money2(price * qty)}` : `Pedirla · ${money2(price)}`}</button>
              </div>
            </div>
          </div>
          ${sheetHtml}
          <p class="cat-note">El Sr. Anselmo <b>no vende slabs</b>: el VG y el Black Label los consigues tú gradeando.</p>`;
        right.querySelector('.cat-back').onclick = () => ov.querySelector('.cat-book').classList.remove('is-detail');
        right.querySelector('.sup-card').onclick = () => openZoom(c, p, false);
        right.querySelectorAll('.sup-qty [data-q]').forEach(b => b.onclick = () => { qty += +b.dataset.q; drawRight(); });
        right.querySelector('.sup-buy').onclick = async e => { e.currentTarget.disabled = true; if (await supOrder(c, w?.o?.id || null, qty)) { qty = 1; draw(); } else drawRight(); };
    };
    left.querySelector('.sup-f').onclick = e => { onlyWanted = !onlyWanted; e.currentTarget.classList.toggle('is-on', onlyWanted); sel = null; draw(); };
    left.querySelector('.sup-sort').onclick = e => { asc = !asc; e.currentTarget.textContent = asc ? 'más baratas primero' : 'más caras primero'; draw(); };
    let tm = null;
    q.addEventListener('input', () => { term = q.value; clearTimeout(tm); tm = setTimeout(() => { sel = null; draw(); }, 150); });
    if (focusId) { const c = shopIdx().get(focusId); if (c) sel = c; }
    draw();
    if (focusId) ov.querySelector('.cat-book').classList.add('is-detail');
}

// ══════════ 1.92 · Llamadas entrantes (clientes especiales) ══════════
// Los clientes de js/especiales.js llaman por teléfono de vez en cuando (mínimo 3 días de juego
// entre una llamada y otra) y ofrecen, por debajo del mercado, un sobre que «dicen» que es God Pack,
// un slab VG 10, una caja o una carta rara. Se regatea igual que en el mostrador.
// 1.93: lo que traen puede ser falso según lo honrado que sea cada uno («honrado» = probabilidad de
// que sea auténtico). Antes de comprar se puede tasar con lupa (5 %, gasta un intento).
var ESPECIALES_LIST = [], ESPECIALES_ERR = null;
import('./especiales.js').then(m => { ESPECIALES_LIST = Array.isArray(m.ESPECIALES) ? m.ESPECIALES : []; })
    .catch(e => { ESPECIALES_ERR = e; console.warn('especiales.js no se pudo leer:', e); try { showToast('⚠️ No se pudo leer js/especiales.js (¿falta una coma o una comilla?). Los clientes especiales no llamarán hasta arreglarlo.', 'warning', 8000); } catch (_) {} });
var CALL_GAP = 3;                       // días mínimos entre llamadas
var CALL_KINDS = ['godpack', 'vg10', 'caja', 'carta'];
function callData(sh) { sh.calls = sh.calls || {}; return sh.calls; }
function callRinging(sh, day) { const c = sh?.calls?.cur; return !!(c && c.day === day && !c.done); }
var _ringAt = 0;
function callRingNow() { if (Date.now() - _ringAt < 20000) return; _ringAt = Date.now(); try { sfx.playRing(); } catch (_) {} }
function callSaludos(e, kind) { const g = e?.saludo; if (Array.isArray(g)) return g; return (g && Array.isArray(g[kind])) ? g[kind] : []; }
function callKindsOf(e) { const g = e?.saludo; if (Array.isArray(g)) return ['carta', 'vg10']; return CALL_KINDS.filter(k => g && Array.isArray(g[k]) && g[k].length); }
function callFill(t, v) { return String(t || '').replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m); }
// Frases del cliente especial (las suyas si las tiene; si no, las de js/frases.js)
function frEsp(e, key, v = {}) { const own = e?.frases?.[key]; return Array.isArray(own) && own.length ? callFill(clPick(own), v) : fr(key, v); }
function espById(id) { return ESPECIALES_LIST.find(e => e.id === id) || null; }
// Al empezar cada día: ¿suena el teléfono?
function callNewDay(sh, d, day) {
    const cd = callData(sh);
    if (cd.next == null) cd.next = day + 1;
    if (cd.cur && cd.cur.day < day) {           // no la cogiste a tiempo
        if (!cd.cur.done) sh.log.push({ t: 'callmiss', day: cd.cur.day, name: cd.cur.nombre });
        cd.cur = null; cd.next = Math.max(cd.next, day + CALL_GAP - 1);
    }
    if (cd.cur || day < cd.next) return;
    const late = day - cd.next;
    if (!cd.ever || late >= 3 || Math.random() < 0.45 + shopLevel() * 0.03) {
        const c = callMake(day);
        if (c) { cd.cur = c; cd.ever = true; }
    }
}
// Prepara la llamada: quién llama y qué trae
function callMake(day) {
    const lvl = shopLevel();
    const who = ESPECIALES_LIST.filter(e => e && e.id && (e.famaMinima || 1) <= lvl && callKindsOf(e).length);
    if (!who.length) return null;
    const idx = [...shopIdx().values()].filter(c => c.images?.small);
    if (idx.length < 20) return null;
    const all = idx.map(c => ({ c, p: getBestPrice(c) || 0 })).filter(x => x.p > 0);
    const b = shopBand(lvl);
    for (let tries = 0; tries < 6; tries++) {
        const e = clPick(who), kind = clPick(callKindsOf(e));
        const hon = Math.max(0, Math.min(1, Number(e.honrado ?? 0.8)));
        // 1.93.1 · El precio lo pone lo honrado que es (no si esta vez es falso): el honrado pide casi
        // lo que vale; el tramposo, un chollo sospechoso. De media, comprar sale un 10–20 % a favor
        const honF = () => hon * (0.8 + Math.random() * 0.1);
        const base = { id: shopUid(), day, esp: e.id, nombre: e.nombre || e.id, oficio: e.oficio || '', kind, cede: e.cede || 'normal', tries: 0 };
        let o = null;
        if (kind === 'carta') {
            const pool = all.filter(x => x.p >= Math.max(8, b[0] * 0.3) && (b[1] == null || x.p <= b[1] * 2.5));
            // A veces trae una promo: no sale en sobres, así que solo se consigue así (o con el proveedor)
            const promos = all.filter(x => isPromoCard(x.c) && x.p >= 3);
            const usePromo = promos.length && Math.random() < 0.3;
            if (!pool.length && !usePromo) continue;
            const x = shopPickW(usePromo ? promos : pool, y => Math.sqrt(y.p));
            o = { ...base, cardId: x.c.id, card: callSnap(x.c), market: x.p, setName: x.c.set?.name || '', promo: isPromoCard(x.c) };
            o.price = Math.max(0.5, Math.round(x.p * honF() * 100) / 100);
        } else if (kind === 'vg10') {
            const pool = all.filter(x => vgMkt(x, 10) >= b[0] * 0.5 && vgMkt(x, 10) <= Math.max(b[0], 100) * 5);
            if (!pool.length) continue;
            const x = shopPickW(pool, y => 1 / Math.sqrt(y.p));
            o = { ...base, cardId: x.c.id, card: callSnap(x.c), base: x.p, market: vgMkt(x, 10), setName: x.c.set?.name || '' };
            o.price = Math.max(0.5, Math.round(o.market * honF() * 100) / 100);
        } else {
            const sets = new Map(); all.forEach(x => { const k = shopSetOf(x.c); if (k && x.c.set && !sets.has(k)) sets.set(k, x.c.set); });
            // Solo colecciones que tienen sobres de verdad (las de la tienda; nunca promos)
            const store = new Set([...setSelector.options].map(op => op.value).filter(Boolean));
            let list = [...sets.values()].filter(st => !isPromoSetId(st.id, st.name) && (!store.size || store.has(st.id)));
            if (kind === 'caja') list = list.filter(st => { try { return boxAvailable(st); } catch (_) { return false; } });
            if (!list.length) continue;
            const st = clPick(list);
            if (kind === 'caja') {
                const bp = getBoxPrice(st);
                o = { ...base, setId: st.id, setName: st.name, set: callSetSnap(st), market: bp };
                // Si es falsa le faltan sobres (vale ~60 %): pide lo que vale de media
                o.price = Math.max(0.5, Math.round(bp * (hon + (1 - hon) * 0.6) * (0.8 + Math.random() * 0.1) * 100) / 100);
            } else {
                // «God Pack»: vale lo que las N cartas más caras de la colección… si lo es
                const size = packSizeOf(st.id) || 10;
                const top = all.filter(x => shopSetOf(x.c) === st.id).map(x => x.p).sort((a, z) => z - a).slice(0, size);
                if (top.length < 3) continue;
                const gp = top.reduce((a, v) => a + v, 0), pp = getPackPrice(st);
                o = { ...base, setId: st.id, setName: st.name, set: callSetSnap(st), market: gp, packPrice: pp, god: Math.random() < hon };
                o.price = Math.round((pp + gp * hon * (0.55 + Math.random() * 0.15)) * 100) / 100;
            }
        }
        if (!o) continue;
        // ¿Es de verdad? «honrado» es la probabilidad de que lo sea (el God Pack ya lo decide «god»)
        if (kind !== 'godpack') o.fake = Math.random() >= hon;
        o.say = callFill(clPick(callSaludos(e, kind)) || '¿Te interesa? Te lo dejo bien.', { coleccion: o.setName || 'esta colección', carta: o.card?.name || 'carta' });
        return o;
    }
    return null;
}
function callSnap(c) { return { id: c.id, name: c.name, number: c.number, rarity: c.rarity, images: c.images, set: c.set ? { id: c.set.id, name: c.set.name, images: c.set.images } : null }; }
function callSetSnap(st) { return { id: st.id, name: st.name, series: st.series, releaseDate: st.releaseDate, total: st.total, printedTotal: st.printedTotal, images: st.images }; }
var CALL_KIND_TXT = { godpack: 'Sobre sellado · «God Pack»', vg10: 'Slab VG 10', caja: 'Caja precintada', carta: 'Carta suelta', promo: 'Carta promo · no sale en sobres' };
// La pestaña «Llamadas entrantes»
function catCall(ov, close) {
    const left = ov.querySelector('.cat-l'), right = ov.querySelector('.cat-r');
    const draw = () => {
        const d = getInventoryData(), sh = shopData(d), day = (d.shopclock || {}).day || 1, o = sh.calls?.cur;
        if (!o || o.day !== day || (o.done && !o.caught)) {
            left.innerHTML = `<div class="cat-k">LLAMADAS ENTRANTES</div><h2 class="cat-h">Nadie al teléfono</h2><p class="cat-wait">${o?.done ? 'Esta llamada ya terminó.' : 'Ahora mismo no llama nadie.'} Los clientes especiales llaman de vez en cuando (como mínimo cada ${CALL_GAP} días): cuando suene, el teléfono vibra.</p>${ESPECIALES_ERR ? '<p class="cat-wait" style="color:#B3322A">No se pudo leer js/especiales.js: revisa comas y comillas.</p>' : ''}`;
            right.innerHTML = '';
            return;
        }
        const e = espById(o.esp) || { id: o.esp, nombre: o.nombre, oficio: o.oficio };
        const left3 = 3 - (o.tries || 0);
        const theirs = o.price;
        if (o.offer == null) o.offer = Math.max(0.01, Math.round((theirs - atStep(theirs)) * 100) / 100);
        const wallet = d.wallet || 0;
        const pct = o.market > 0 ? Math.round((1 - theirs / o.market) * 100) : 0;
        const mk = (a, b, cls = '') => `<div class="cat-line ${cls}"><span>${a}</span><i></i><b>${b}</b></div>`;
        left.innerHTML = `<div class="cat-k">LLAMADA ENTRANTE · DÍA ${day}</div>
          <h2 class="cat-h">${escapeHtml(e.nombre || o.nombre)}</h2>
          <div class="call-job">${escapeHtml(e.oficio || o.oficio || '')}</div>
          <div class="call-top">
            <div class="call-pola"><span class="call-photo"><img alt="" src="assets/clients/especiales/${escapeHtml(o.esp)}.webp"></span><b>${escapeHtml(e.nombre || o.nombre)}</b></div>
            <div class="call-candle-w"><span class="at-candle" style="--h:${(left3 / 3).toFixed(2)}"><i></i></span><b>paciencia</b><small>${left3} ${left3 === 1 ? 'intento' : 'intentos'} de regateo<br>la oferta acaba al cerrar hoy</small></div>
          </div>
          <div class="call-say">«${escapeHtml(o.say)}»</div>`;
        const img = left.querySelector('.call-photo img');
        img.onerror = () => { if (!img.dataset.png) { img.dataset.png = 1; img.src = `assets/clients/especiales/${o.esp}.png`; } else { img.remove(); left.querySelector('.call-photo').textContent = (e.nombre || '?').slice(0, 1); } };
        right.innerHTML = `<div class="call-mat"><div class="call-item"></div>
            <div class="call-ficha">
              <b class="call-what">${escapeHtml(CALL_KIND_TXT[o.promo ? 'promo' : o.kind] || '')}</b>
              <span class="call-name">${escapeHtml(o.kind === 'carta' || o.kind === 'vg10' ? `${o.card.name}${o.kind === 'vg10' ? ' · VG 10' : ''}` : o.setName)}</span>
              ${o.kind === 'godpack' ? mk('SI ES GOD PACK, VALE', `~${money2(o.market)}`) + mk('UN SOBRE NORMAL', money2(o.packPrice)) : mk(o.kind === 'caja' ? 'LA CAJA VALE' : 'MERCADO', money2(o.market))}
              ${mk('TE PIDE', money2(theirs), 'is-big')}
              ${o.kind === 'carta' ? (n => `<div class="call-own ${n ? 'is-have' : 'is-new'}">${n ? `ya tienes ${n} ${n === 1 ? 'copia' : 'copias'} en el álbum` : '★ no la tienes · sería nueva'}</div>`)(clOwned(o.card.id)) : ''}
              ${o.kind !== 'godpack' && pct > 0 ? `<div class="cat-deal">${pct} % por debajo del mercado</div>` : ''}
              ${o.kind === 'godpack' ? '<div class="call-doubt">¿Es de verdad? Nadie lo sabe hasta abrirlo.</div>' : ''}
            </div></div>
          ${callTasaHtml(o)}
          ${o.caught ? `<div class="call-deal is-caught"><p class="at-help"><b>${escapeHtml(e.nombre || o.nombre)} ha colgado.</b> La lupa le ha pillado: no has pagado nada (solo la tasación). Volverá a llamar otro día… y tú decides si te fías.</p><div class="at-acts"><button type="button" class="at-no">cerrar el teléfono</button></div></div>` : `
          <div class="call-deal">
            <div class="at-slip"><span class="at-slip-k">tu oferta</span>
              <label class="at-slip-v">$<input type="number" inputmode="decimal" min="0.01" step="0.01" value="${o.offer.toFixed(2)}" aria-label="Tu oferta en dólares"></label>
              <span class="at-slip-b"><button type="button" data-d="-1">−${atStep(theirs)}</button><button type="button" data-d="1">+${atStep(theirs)}</button></span>
              <small>ofrécele menos y deslízale el papel</small></div>
            <div class="at-acts">
              <button type="button" class="at-offer" ${left3 > 0 && wallet >= o.offer ? '' : 'disabled'}>${left3 > 0 ? `Ofrecer ${money2(o.offer)}` : 'sin intentos'}</button>
              <button type="button" class="at-take" ${wallet >= theirs ? '' : 'disabled'}>${wallet >= theirs ? `aceptar sus ${money2(theirs)}` : 'no te llega la caja'}</button>
              ${o.kind !== 'godpack' && !o.tasa ? `<button type="button" class="at-tasar" ${left3 > 0 && wallet >= callTasaCost(o) ? '' : 'disabled'}>🔍 tasar con lupa · ${money2(callTasaCost(o))} <small>gasta 1 intento</small></button>` : ''}
              <button type="button" class="at-no">no me interesa (colgar)</button>
              <p class="at-help">${o.kind === 'caja' ? 'La caja va a tus cajas: la abres en el tapete cuando quieras.' : o.kind === 'godpack' ? 'Si lo compras, lo abres ahora mismo en el tapete.' : o.kind === 'vg10' ? 'El slab va a tu Cámara de gradeos.' : 'La carta va a tu álbum.'} Al tercer «no» cuelga enfadado.${o.kind === 'godpack' ? '' : ' Si no lo tasas y es falso, lo sabrás al comprarlo.'}</p>
            </div>
          </div>`}`;
        const item = right.querySelector('.call-item');
        if (o.kind === 'carta') item.innerHTML = `<img class="call-card" src="${escapeHtml(o.card.images?.large || o.card.images?.small || '')}" alt="">`;
        else if (o.kind === 'vg10') item.innerHTML = `<div class="call-slab"><span class="call-slab-l"><b>${escapeHtml(o.card.name)}</b><i>10</i></span><img src="${escapeHtml(o.card.images?.small || '')}" alt=""></div>`;
        else if (o.kind === 'caja') { item.innerHTML = `<div class="call-box">${o.set?.images?.logo ? `<img src="${escapeHtml(o.set.images.logo)}" alt="">` : `<b>${escapeHtml(o.setName)}</b>`}<small>${BOX_PACKS} sobres</small></div>`; }
        else { item.innerHTML = `<div class="call-pack cat-pack">${o.set?.images?.logo ? `<img class="cat-logo" src="${escapeHtml(o.set.images.logo)}" alt="">` : ''}</div><span class="call-gp">«¿God Pack?»</span>`; addPackArt(item.querySelector('.call-pack'), o.setId); }
        const $ = q => right.querySelector(q);
        if (o.caught) { $('.at-no').onclick = close; return; }
        const inp = $('.at-slip input');
        const setOffer = v => { const sh2 = shopData(); const c2 = sh2.calls.cur; c2.offer = Math.max(0.01, Math.round(v * 100) / 100); inp.value = c2.offer.toFixed(2); const bt = $('.at-offer'); if (left3 > 0) { bt.textContent = `Ofrecer ${money2(c2.offer)}`; bt.disabled = getInventoryData().wallet < c2.offer; } o.offer = c2.offer; };
        right.querySelectorAll('.at-slip-b button').forEach(bt => bt.onclick = () => setOffer((+inp.value || 0) + (+bt.dataset.d) * atStep(theirs)));
        inp.addEventListener('input', () => setOffer(+inp.value || 0.01));
        inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') $('.at-offer').click(); });
        $('.at-offer').onclick = () => callTry(+inp.value || o.offer, draw, close);
        $('.at-take').onclick = () => callBuy(theirs, false, close);
        $('.at-no').onclick = () => callEnd('rechazar', frEsp(e, 'despedida'), close);
        $('.at-tasar')?.addEventListener('click', () => callTasar(draw));
    };
    draw();
    const c0 = shopData().calls?.cur;
    if (c0 && !c0.pChk && !c0.done && (c0.kind === 'carta' || c0.kind === 'vg10')) priceFixPending(ch => { if (ch && ov.isConnected) draw(); }).catch(() => {});
}
// ── 1.93.1 · Promos: no salen en ningún sobre (eventos, cajas especiales, revistas…) ──
var PROMO_SET_IDS = new Set(['svp', 'swshp', 'smp', 'xyp', 'bwp', 'hsp', 'dpp', 'np', 'basep']);
function isPromoSetId(id, name = '') { return PROMO_SET_IDS.has(String(id || '')) || /promo/i.test(String(name || '')); }
function isPromoCard(c) { const s = c?.set; return !!s && isPromoSetId(s.id || String(c.id || '').split('-')[0], s.name); }
// Para que haya promos en las llamadas y los encargos, de vez en cuando se trae una colección de promos
var _promoWarmDay = -1;
function promoWarm(day) {
    if (_promoWarmDay === day) return;
    _promoWarmDay = day;
    try { if ([...shopIdx().values()].some(isPromoCard)) return; } catch (_) { return; }
    const ids = ['svp', 'swshp', 'smp', 'xyp'];
    fetchSetData(ids[Math.floor(Math.random() * ids.length)]).then(() => { _soIdx = null; }).catch(() => {});
}
// ── 1.93 · Tasación con lupa ──
var TASA_PCT = 0.05, TASA_MIN = 2;
function callTasaCost(o) { return Math.max(TASA_MIN, Math.round(o.price * TASA_PCT * 100) / 100); }
var TASA_NOTES = {
    falsa: { carta: ['La tinta del reverso está apagada', 'El holo no tiene relieve', 'El corte de los bordes es irregular', 'La letra no es la oficial', 'El cartón es fino y demasiado brillante'],
             vg10: ['El holograma de la etiqueta está impreso', 'El nº de certificado no está en el registro de VaultGrade', 'La carcasa tiene marcas de haberse abierto', 'La carta de dentro no tiene relieve'],
             caja: ['El plástico del precinto no es el de fábrica', 'La caja pesa menos de lo que debería', 'Las esquinas del precinto están pegadas con calor'] },
    dudosa: { carta: ['Hay algo raro, pero no lo puedo asegurar', 'Con la lupa no se ve claro', 'El color está un pelín apagado… o es la luz'],
              vg10: ['La etiqueta parece buena, pero no lo puedo asegurar', 'No encuentro nada claro, pero algo no me cuadra'],
              caja: ['El precinto parece bueno, pero no lo puedo asegurar', 'Sin abrirla no se puede saber del todo'] },
    autentica: { carta: ['Tinta, relieve y corte correctos', 'Todo coincide con el original'],
                 vg10: ['Etiqueta y certificado correctos', 'Carcasa de VaultGrade sin abrir'],
                 caja: ['Precinto de fábrica intacto', 'Peso y medidas correctos'] },
};
var TASA_TXT = { autentica: 'AUTÉNTICA', dudosa: 'DUDOSA', falsa: 'FALSIFICACIÓN' };
function callTasaHtml(o) {
    const r = o.tasa;
    if (!r) return '';
    return `<div class="call-tasa is-${r.res}"><span class="call-tasa-k">🔍 Informe de tasación · ${money2(r.cost)}</span><b class="call-tasa-st">${TASA_TXT[r.res]}</b><ul>${r.notes.map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul></div>`;
}
function callTasar(redraw) {
    const d = getInventoryData(), sh = shopData(d), o = sh.calls?.cur;
    if (!o || o.done || o.tasa || o.kind === 'godpack') return;
    const cost = callTasaCost(o);
    if ((d.wallet || 0) < cost) { showToast(`Te faltan ${money2(cost - (d.wallet || 0))} para la tasación`, 'warning'); return; }
    if ((o.tries || 0) >= 3) return;
    const e = espById(o.esp) || {};
    const day = (d.shopclock || {}).day || 1;
    d.wallet -= cost;
    o.tries = (o.tries || 0) + 1;
    // No es infalible: lo falso a veces sale «dudosa», y lo auténtico también (pero nunca sale falso)
    const res = o.fake ? (Math.random() < 0.75 ? 'falsa' : 'dudosa') : (Math.random() < 0.8 ? 'autentica' : 'dudosa');
    const pool = (TASA_NOTES[res][o.kind] || TASA_NOTES[res].carta).slice().sort(() => Math.random() - 0.5);
    o.tasa = { res, cost, notes: pool.slice(0, 2) };
    sh.log.push({ t: 'tasar', day, name: callLabel(o), price: -cost, res });
    try { sfx.play('flip'); } catch (_) {}
    if (res === 'falsa') {
        // Le has pillado: cuelga y se va (la fama no cambia; volverá a llamar otro día)
        o.caught = true; o.done = true; sh.calls.next = day + CALL_GAP;
        o.say = frEsp(e, 'pillado');
        sh.log.push({ t: 'callcaught', day, name: o.nombre });
    } else {
        o.say = frEsp(e, 'tasar_ok');
    }
    saveInventoryData(d);
    try { refreshUI(); } catch (_) {}
    redraw();
}
function callLabel(o) { return o.kind === 'carta' ? o.card.name : o.kind === 'vg10' ? `${o.card.name} · VG 10` : o.kind === 'caja' ? `Caja de ${o.setName}` : `Sobre «God Pack» de ${o.setName}`; }
// Le haces una oferta por teléfono
function callTry(offer, redraw, close) {
    const d = getInventoryData(), sh = shopData(d), o = sh.calls?.cur;
    if (!o) return;
    const e = espById(o.esp) || {};
    const theirs = o.price;
    if (offer >= theirs) return callBuy(theirs, false, close);
    if (o.flex == null) o.flex = clRand(...(AT_FLEX[o.cede] || AT_FLEX.normal));
    if (o.base0 == null) o.base0 = theirs;
    const limit = o.base0 * (1 - o.flex);
    if (offer >= limit) { saveInventoryData(d); return callBuy(offer, true, close, frEsp(e, 'acepta', { oferta: money2(offer), precio: money2(offer) })); }
    const gap = (limit - offer) / Math.max(0.01, theirs);
    const insult = gap > 0.25;
    o.tries = (o.tries || 0) + (insult ? 2 : 1);
    const vars = { oferta: money2(offer), precio: money2(theirs), carta: o.card?.name || '', coleccion: o.setName || '' };
    if (o.tries >= 3 || gap > 0.6) { saveInventoryData(d); return callEnd(gap > 0.6 ? 'ofendido' : 'seVa', `${gap > 0.6 ? frEsp(e, 'ofendido', vars) + ' ' : ''}${frEsp(e, 'se_va', vars)}`, close); }
    let meet = theirs + (offer - theirs) * (insult ? clRand(0.08, 0.18) : clRand(0.25, 0.45));
    meet = Math.max(meet, limit * 1.015);
    o.price = Math.round(meet * 100) / 100; o.offer = null;
    vars.precio = money2(o.price);
    o.say = insult ? frEsp(e, 'ofendido', vars) : frEsp(e, 'rechaza_vende', vars);
    if (!o.say.includes(vars.precio)) o.say += ` (pide ${vars.precio})`;
    saveInventoryData(d);
    try { sfx.play('flip'); } catch (_) {}
    redraw();
}
// Termina la llamada sin trato
function callEnd(penKey, text, close) {
    const d = getInventoryData(), sh = shopData(d), o = sh.calls?.cur;
    if (!o) return;
    o.done = true; sh.calls.next = ((d.shopclock || {}).day || 1) + CALL_GAP;
    sh.log.push({ t: 'callend', day: o.day, name: o.nombre });
    saveInventoryData(d);
    showToast(`📞 ${o.nombre}: «${text}» · cuelga`, penKey === 'rechazar' ? 'info' : 'warning', 5000);
    const pen = penKey === 'rechazar' ? -1 : famePen(penKey);
    shopXp(pen, '.cat-book');
    setTimeout(() => { close(); }, 400);
}
// Trato hecho por teléfono
async function callBuy(price, haggled, close, sayOk = null) {
    let d = getInventoryData(), sh = shopData(d);
    const o = sh.calls?.cur;
    if (!o || o.done) return;
    if ((d.wallet || 0) < price) { showToast(`Te faltan ${money2(price - d.wallet)}`, 'warning'); return; }
    const e = espById(o.esp) || {};
    if (o.kind === 'caja' || o.kind === 'godpack') {
        if (packSessionActive || packOpenInProgress) { blockIfPackPending(); return; }
        // Llamadas de antes de la 1.93.8: podían ofrecer un sobre de una colección de promos, que no existe
        if (isPromoSetId(o.setId, o.setName)) {
            o.done = true; sh.calls.next = ((d.shopclock || {}).day || 1) + 1;
            sh.log.push({ t: 'callend', day: o.day, name: o.nombre });
            saveInventoryData(d);
            showToast(`📞 ${o.nombre} se ha equivocado: de ${o.setName} no hay sobres (son promos). Cuelga y no te cobra nada; volverá a llamar pronto.`, 'info', 6500);
            setTimeout(() => close(), 400);
            return;
        }
        showToast('Preparando lo que te trae…', 'info', 2500);
        const ok = await catPutOnMat(o.set || { id: o.setId, name: o.setName });
        if (!ok) return;
        d = getInventoryData(); sh = shopData(d);
    }
    const day = (d.shopclock || {}).day || 1;
    d.wallet -= price;
    const label = callLabel(o);
    sh.log.push({ t: 'callbuy', day, name: label, price: -price, client: o.nombre, fake: !!o.fake });
    sh.calls.cur.done = true; sh.calls.next = day + CALL_GAP;
    // Falso: la carta o el slab van al sobre de «Falsificaciones» (no al álbum ni a la Cámara)
    if (o.fake && (o.kind === 'carta' || o.kind === 'vg10')) {
        d.fakes = d.fakes || [];
        d.fakes.push({ id: shopUid(), kind: o.kind, cardId: o.cardId, name: o.card.name, number: o.card.number || '', setName: o.card.set?.name || o.setName || '', img: o.card.images?.small || '', imgL: o.card.images?.large || '', paid: price, day, client: o.nombre });
    } else if (o.kind === 'vg10') {
        d.psa_cards = d.psa_cards || [];
        d.psa_cards.push({ cardId: o.cardId, grade: 10, certNumber: Math.floor(Math.random() * 90000000) + 10000000, basePrice: o.base || (o.market / psaMult(10)), attempts: 1, from: o.nombre,
            cardDetails: { name: o.card.name, setName: o.card.set?.name || o.setName || '', images: { small: o.card.images?.small, large: o.card.images?.large } } });
    }
    saveInventoryData(d);
    if (o.kind === 'carta' && !o.fake) addCardToInventory(o.cardId, o.market);
    try { sfx.play('epic'); } catch (_) {}
    showToast(`🤝 ${o.nombre}: «${sayOk || frEsp(e, 'gracias_vende')}» · ${label} por ${money2(price)}`, 'gold', 5000);
    // Lo sabes al momento: ¿era de verdad?
    const fakeBox = o.fake && o.kind === 'caja' ? Math.max(6, Math.round(BOX_PACKS * (0.45 + Math.random() * 0.3))) : 0;
    shopXp(haggled ? 6 : 4, '.cat-book');
    try { refreshUI(); } catch (_) {}
    setTimeout(async () => {
        close();
        if (o.kind === 'caja') {
            const cards = getCardsArr();
            const { packs, guarantees } = generateBoosterBox(cards, o.setId);
            // Caja reprecintada: faltan sobres (se quitan al azar; los que quedan son de verdad)
            const keep = fakeBox ? packs.map((p, i) => i).sort(() => Math.random() - 0.5).slice(0, fakeBox).sort((a, z) => a - z).map(i => packs[i]) : packs;
            const box = { id: `${o.setId}-${Date.now()}`, setId: o.setId, setName: o.setName, logo: o.set?.images?.logo || '', cost: price, packCost: price / keep.length, createdAt: Date.now(), guarantees, from: o.nombre, resealed: !!fakeBox,
                packs: keep.map(p => ({ ids: p.map(c => c.id), god: !!p.isGodPack, opened: false, value: 0, best: null, tiers: [] })) };
            updateBox(box);
            if (fakeBox) await callReveal(o, price, `Al quitar el precinto… la caja estaba reprecintada: solo hay ${fakeBox} sobres de ${BOX_PACKS}. Los que quedan son de verdad.`);
            else await callReveal(o, price);
            showBoxView(box.id, { intro: true });
        } else if (o.kind === 'godpack') {
            openCallPack(o, price);
        } else {
            await callReveal(o, price);
            if (homeVisible()) renderHome();
        }
    }, 500);
}
// Al comprar por teléfono te enteras al momento de si era de verdad
function callReveal(o, price, txt = null) {
    return new Promise(resolve => {
        const fake = !!o.fake;
        const ov = document.createElement('div');
        ov.className = 'ship-overlay fk-rev';
        const img = o.kind === 'carta' || o.kind === 'vg10' ? (o.card?.images?.large || o.card?.images?.small || '') : '';
        const what = o.kind === 'caja' ? `<div class="fk-rev-box">${o.set?.images?.logo ? `<img src="${escapeHtml(o.set.images.logo)}" alt="">` : `<b>${escapeHtml(o.setName)}</b>`}</div>`
            : `<div class="fk-rev-card${o.kind === 'vg10' ? ' is-slab' : ''}">${o.kind === 'vg10' ? `<span class="fk-rev-lab"><b>${escapeHtml(o.card.name)}</b><i>10</i></span>` : ''}<img src="${escapeHtml(img)}" alt=""></div>`;
        ov.innerHTML = `<div class="fk-rev-sheet ${fake ? 'is-fake' : 'is-ok'}" role="dialog" aria-modal="true">
            <span class="game-tape" aria-hidden="true"></span>
            <div class="fk-rev-k">Lo miras con calma…</div>
            <div class="fk-rev-what">${what}<i class="fk-rev-stamp">${fake ? (o.kind === 'caja' ? 'Reprecintada' : 'Falsa') : 'Auténtica'}</i></div>
            <h2>${fake ? (o.kind === 'caja' ? '¡Te la han colado!' : '¡Era una falsificación!') : '¡Es de verdad!'}</h2>
            <p>${txt ? escapeHtml(txt) : fake ? `Pagaste ${money2(price)} a ${escapeHtml(o.nombre)} por ${escapeHtml(callLabel(o))}. Va al sobre de <b>Falsificaciones</b> de tu álbum: no se puede vender, gradear ni poner en la vitrina.` : `${escapeHtml(callLabel(o))} es ${o.kind === 'vg10' ? 'un slab auténtico' : 'auténtica'}. ${o.kind === 'vg10' ? 'Ya está en tu Cámara de gradeos.' : o.kind === 'carta' ? 'Ya está en tu álbum.' : ''}`}</p>
            <button type="button" class="game-close fk-rev-ok">${fake ? 'Vaya…' : '¡Bien!'}</button>
          </div>`;
        document.body.appendChild(ov);
        try { sfx.play(fake ? 'hit' : 'rare'); } catch (_) {}
        const done = () => { ov.remove(); resolve(); };
        ov.querySelector('.fk-rev-ok').onclick = done;
        ov.addEventListener('click', ev => { if (ev.target === ov) done(); });
    });
}
// Abre en el tapete el sobre que te han vendido por teléfono
async function openCallPack(o, cost) {
    if (packOpenInProgress || packSessionActive) return;
    packOpenInProgress = true;
    try {
        const cards = getCardsArr();
        if (!cards?.length) throw new Error('sin cartas');
        let pack;
        if (o.god) {
            const size = packSizeOf(o.setId) || 10, seen = new Set();
            pack = cards.filter(c => c?.id && !seen.has(c.id) && seen.add(c.id)).map(c => ({ c, p: getBestPrice(c) || 0 })).sort((a, z) => z.p - a.p).slice(0, size).map(x => x.c).sort(() => 0.5 - Math.random());
            pack.isGodPack = true;
        } else pack = generatePack(cards, o.setId);
        renderIdle('preparing', { count: 1 });
        if (homeVisible()) await matZoom('in');
        albumScreen.style.display = 'none'; shopScreen.style.display = 'none';
        packContainer.style.display = 'flex';
        setActiveNav('nav-counter');
        await Promise.all([refreshCardPrices(pack), ensurePrices(pack)]);
        currentPackProfit = 0;
        renderPack(pack, { cost });
    } catch (err) {
        console.error('Sobre de la llamada:', err);
        showToast('No se pudo abrir el sobre ahora mismo', 'warning');
    } finally { packOpenInProgress = false; }
}

// ── Lista de colecciones ─────────────────────────────────────────────
async function renderStoreList() {
    storeScreen.innerHTML = '';
    const page = mkEl('div', 'st-page');
    const top = mkEl('div', 'st-top');
    const h1 = mkEl('h1', 'st-title', 'Tienda de sobres');
    const count = mkEl('span', 'st-count', 'Cargando colecciones…');
    const spacer = mkEl('div', 'st-spacer');
    const search = mkEl('label', 'st-search');
    search.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
    const q = document.createElement('input');
    q.type = 'search';
    q.placeholder = 'Buscar colección… (ej. Evolving)';
    q.setAttribute('aria-label', 'Buscar colección');
    q.value = storeState.q;
    search.appendChild(q);
    const sort = document.createElement('select');
    sort.className = 'st-sort';
    sort.setAttribute('aria-label', 'Ordenar');
    [['new', 'Novedades primero'], ['old', 'Más antiguas primero'], ['price-asc', 'Precio: menor a mayor'],
     ['price-desc', 'Precio: mayor a menor'], ['progress', 'Mi progreso'], ['name', 'Nombre A-Z']].forEach(([v, t]) => {
        const o = document.createElement('option'); o.value = v; o.textContent = t; if (v === storeState.sort) o.selected = true; sort.appendChild(o);
    });
    top.append(h1, count, spacer, search, sort);

    const eras = mkEl('div', 'st-eras');
    const checks = mkEl('div', 'st-checks');
    const mkCheck = (label, key) => {
        const l = mkEl('label', 'st-check');
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.checked = storeState[key];
        c.onchange = () => { storeState[key] = c.checked; drawGrid(); };
        l.append(c, document.createTextNode(` ${label}`));
        return l;
    };
    checks.append(mkCheck('Solo con caja disponible', 'onlyBox'), mkCheck('Solo empezadas', 'onlyStarted'));
    const pending = mkEl('div', 'st-pending');
    const grid = mkEl('div', 'st-grid');
    grid.appendChild(mkEl('div', 'st-loading', 'Cargando colecciones…'));
    page.append(top, eras, checks, pending, grid);
    storeScreen.appendChild(page);

    const pend = pendingBoxNotice();
    if (pend) pending.appendChild(pend);

    const sets = await getSetsList();
    if (!isStoreVisible() || storeState.product) return;
    if (!sets.length) {
        grid.innerHTML = '';
        grid.appendChild(mkEl('p', 'placeholder-text', 'No se pudo cargar la lista de colecciones (la API está fallando). Recarga en unos segundos.'));
        count.textContent = '';
        return;
    }
    count.textContent = `${sets.length} colecciones`;
    const owned = ownedBySet();
    const newest = [...sets].sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate))).slice(0, 3).map(s => s.id);
    const boxesBySet = {};
    loadBoxes().forEach(b => { if (b.packs.some(p => !p.opened)) boxesBySet[b.setId] = true; });

    // Pestañas por era (de la más nueva a la más antigua)
    const seriesOrder = [];
    [...sets].sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate))).forEach(s => {
        if (s.series && !seriesOrder.includes(s.series)) seriesOrder.push(s.series);
    });
    const drawEras = () => {
        eras.innerHTML = '';
        [['all', 'Todas'], ...seriesOrder.map(s => [s, eraName(s)])].forEach(([v, t]) => {
            const b = mkEl('button', `st-era${storeState.era === v ? ' is-active' : ''}`, t);
            b.type = 'button';
            b.onclick = () => { storeState.era = v; drawEras(); drawGrid(); };
            eras.appendChild(b);
        });
    };

    const drawGrid = () => {
        const term = norm(storeState.q.trim());
        let list = sets.filter(s => {
            if (storeState.era !== 'all' && s.series !== storeState.era) return false;
            if (storeState.onlyBox && !boxAvailable(s)) return false;
            if (storeState.onlyStarted && !(owned[s.id]?.size)) return false;
            if (term && !norm(`${s.name} ${s.series} ${eraName(s.series)} ${s.id}`).includes(term)) return false;
            return true;
        });
        const prog = s => (owned[s.id]?.size || 0) / (s.total || 1);
        list.sort((a, b) => {
            switch (storeState.sort) {
                case 'old': return String(a.releaseDate).localeCompare(String(b.releaseDate));
                case 'price-asc': return getPackPrice(a) - getPackPrice(b);
                case 'price-desc': return getPackPrice(b) - getPackPrice(a);
                case 'progress': return prog(b) - prog(a);
                case 'name': return a.name.localeCompare(b.name);
                default: return String(b.releaseDate).localeCompare(String(a.releaseDate));
            }
        });
        grid.innerHTML = '';
        if (!list.length) {
            grid.appendChild(mkEl('p', 'st-empty', 'No hay colecciones con ese filtro.'));
            return;
        }
        list.forEach(s => grid.appendChild(storeTile(s, owned[s.id]?.size || 0, newest.includes(s.id), !!boxesBySet[s.id])));
    };

    let t = null;
    q.addEventListener('input', () => { storeState.q = q.value; clearTimeout(t); t = setTimeout(drawGrid, 120); });
    sort.onchange = () => { storeState.sort = sort.value; drawGrid(); };
    drawEras();
    drawGrid();
}

// ── Progreso de la colección (anillo general + un anillito por rareza) ──
const RARITY_GROUPS = [
    ['com', 'Común', '#8C8273'], ['unc', 'Infrecuente', '#4E7A3A'], ['base', 'Rara', '#3A5A9C'],
    ['holo', 'Rara holo', '#2F8F8C'], ['double', 'Doble rara', '#C87A2E'], ['shiny', 'Shiny', '#7E9A2E'],
    ['ultra', 'Ultra rara', '#6B4FA0'], ['ir', 'Ilustración', '#C96D8C'], ['sir', 'Ilustr. especial', '#A2402A'],
    ['hyper', 'Secreta', '#C9A227'], ['special', 'Especial', '#5B6B7A'],
];
function rarityGroupOf(c) {
    const r = String(c?.rarity || '').toLowerCase();
    const t = cardTier(c);
    if (t === null) return r.includes('uncommon') ? 'unc' : 'com';
    if (!r && t === 'base') return 'com';   // energías y cartas sin rareza
    return t;
}
function cpArc(c, r, a0, a1) {
    const x0 = c + r * Math.cos(a0), y0 = c + r * Math.sin(a0), x1 = c + r * Math.cos(a1), y1 = c + r * Math.sin(a1);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
// Anillo repartido en trozos de color (uno por rareza); cada trozo se rellena con las que tienes
function cpSegRing(size, groups, total, owned, width, fs) {
    const c = size / 2, r = c - width / 2 - 2, gap = groups.length > 1 ? 0.045 : 0;
    let a = -Math.PI / 2, out = '';
    groups.forEach(g => {
        const span = 2 * Math.PI * g.t / total;
        const a0 = a + gap / 2, a1 = a + span - gap / 2;
        if (a1 > a0) {
            const d = cpArc(c, r, a0, Math.min(a1, a0 + 2 * Math.PI - 0.0001));
            const len = r * (a1 - a0), p = g.o / g.t;
            out += `<path d="${d}" fill="none" stroke="${g.col}" stroke-opacity=".22" stroke-width="${width}"/>`;
            if (p > 0) out += `<path class="cp-arc" d="${d}" fill="none" stroke="${g.col}" stroke-width="${width}" stroke-dasharray="${len.toFixed(2)} ${(len + 20).toFixed(2)}" stroke-dashoffset="${len.toFixed(2)}" data-off="${(len * (1 - p)).toFixed(2)}"/>`;
        }
        a += span;
    });
    const pct = total ? Math.floor(owned / total * 100) : 0;
    return `<svg class="cp-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${out}
        <text x="${c}" y="${c - fs * 0.05}" dy=".3em" text-anchor="middle" font-size="${fs}">${pct}%</text>
        <text class="cp-sub" x="${c}" y="${c + fs * 0.62}" text-anchor="middle" font-size="${Math.round(fs * 0.24)}">${owned} / ${total}</text></svg>`;
}
function cpMiniRing(size, o, t, col) {
    const c = size / 2, w = 4, r = c - w / 2 - 1, len = 2 * Math.PI * r, p = t ? o / t : 0;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#E5D6B0" stroke-width="${w}"/>${p ? `<circle class="cp-arc" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="${p >= 1 ? 'butt' : 'round'}" stroke-dasharray="${len.toFixed(2)}" stroke-dashoffset="${len.toFixed(2)}" data-off="${(len * (1 - p)).toFixed(2)}" transform="rotate(-90 ${c} ${c})"/>` : ''}</svg>`;
}
function progressPanelHtml(cards, data, value) {
    const psa = new Set((data.psa_cards || []).map(s => s.cardId));
    const by = {};
    let owned = 0;
    cards.forEach(c => {
        const g = rarityGroupOf(c);
        const b = by[g] || (by[g] = { o: 0, t: 0 });
        b.t++;
        const it = data.owned_cards[c.id];
        if ((it && it.quantity > 0) || psa.has(c.id)) { b.o++; owned++; }
    });
    const total = cards.length, left = total - owned;
    const groups = RARITY_GROUPS.filter(([k]) => by[k]).map(([k, label, col]) => ({ k, label, col, ...by[k] }));
    const rows = groups.map(g => `<div class="cpt-row${g.o >= g.t ? ' is-done' : ''}">${cpMiniRing(26, g.o, g.t, g.col)}
        <span class="cpt-name">${g.label}</span><span class="cpt-n">${g.o}<small>/${g.t}</small></span>
        <b class="cpt-p" style="color:${g.col}">${Math.floor(g.o / g.t * 100)}%</b><i class="cpt-ok">${g.o >= g.t ? '✓' : ''}</i></div>`).join('');
    return `<div class="cpa">
        <button type="button" class="cpa-card" aria-expanded="false" title="Ver el desglose por rareza">
            <span class="cpa-k">Completado</span>
            ${cpSegRing(190, groups, total || 1, owned, 18, 54)}
            <span class="cpa-left">${left ? `te faltan ${left} ${left === 1 ? 'carta' : 'cartas'}` : '¡colección completa!'}</span>
            <span class="cpa-v">valor <b>$${value.toFixed(2)}</b></span>
            <span class="cpa-more">ver desglose <i>▾</i></span>
        </button>
        <div class="cpa-tag" hidden>
            <div class="cpa-tag-head"><span class="cpa-k">Esta colección</span><b>${owned} de ${total} · ${total ? Math.floor(owned / total * 100) : 0}%</b></div>
            ${rows}
        </div>
    </div>`;
}
function animateProgressRings(root) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
        root.querySelectorAll('.cpa-card .cp-arc').forEach(a => { a.style.strokeDashoffset = a.dataset.off; });
    }));
    const wrap = root.querySelector('.cpa');
    if (!wrap) return;
    const btn = wrap.querySelector('.cpa-card'), tag = wrap.querySelector('.cpa-tag');
    const close = () => {
        btn.setAttribute('aria-expanded', 'false'); wrap.classList.remove('is-open');
        tag.hidden = true; document.removeEventListener('pointerdown', outside, true);
    };
    const outside = ev => { if (!wrap.contains(ev.target)) close(); };
    btn.addEventListener('click', () => {
        if (wrap.classList.contains('is-open')) return close();
        tag.hidden = false; wrap.classList.add('is-open'); btn.setAttribute('aria-expanded', 'true');
        tag.querySelectorAll('.cp-arc').forEach(a => { a.style.strokeDashoffset = a.getAttribute('stroke-dasharray'); });
        requestAnimationFrame(() => requestAnimationFrame(() => tag.querySelectorAll('.cp-arc').forEach(a => { a.style.strokeDashoffset = a.dataset.off; })));
        document.addEventListener('pointerdown', outside, true);
    });
}

function storeTile(s, ownedCount, isNew, hasPendingBox) {
    const total = s.total || s.printedTotal || 0;
    const pct = total ? Math.min(100, Math.round(ownedCount / total * 100)) : 0;
    const tile = mkEl('button', 'st-tile');
    tile.type = 'button';
    if (total && ownedCount >= total) tile.classList.add('is-complete');
    if (s.id === setSelector.value && currentSetData) tile.classList.add('is-current');

    const art = mkEl('div', 'st-art');
    if (s.images?.logo) {
        const img = document.createElement('img');
        img.src = s.images.logo;
        img.alt = '';
        img.loading = 'lazy';
        art.appendChild(img);
    } else art.appendChild(mkEl('span', 'st-art-name', s.name));
    const name = mkEl('span', 'st-name', s.name);
    const meta = mkEl('span', 'st-meta', [eraName(s.series), s.releaseDate?.slice(0, 4)].filter(Boolean).join(' · '));
    const prices = mkEl('div', 'st-prices');
    const pk = mkEl('span', null, 'Sobre ');
    pk.appendChild(mkEl('b', 'st-pack-price', money2(getPackPrice(s))));
    const bx = mkEl('span', null, boxAvailable(s) ? 'Caja ' : 'Sin caja');
    if (boxAvailable(s)) bx.appendChild(mkEl('b', 'st-box-price', money2(getBoxPrice(s))));
    prices.append(pk, bx);
    const bar = mkEl('div', 'st-bar');
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    const prog = mkEl('span', 'st-progress', ownedCount ? (total ? `Tienes ${ownedCount} / ${total}` : `Tienes ${ownedCount}`) : 'Sin empezar');
    tile.append(art, name, meta, prices, bar, prog);

    let tag = null;
    if (hasPendingBox) tag = ['Caja a medias', 'is-box'];
    else if (total && ownedCount >= total) tag = ['Completa', 'is-done'];
    else if (isNew) tag = ['Nuevo', 'is-new'];
    if (tag) tile.appendChild(mkEl('span', `st-tag ${tag[1]}`, tag[0]));
    tile.onclick = () => showStore(s.id);
    tile.addEventListener('pointerenter', () => warmPackArt(s.id), { once: true });
    tile.addEventListener('touchstart', () => warmPackArt(s.id), { once: true, passive: true });
    return tile;
}

// ── Página de producto ───────────────────────────────────────────────
async function renderProduct(setId) {
    storeScreen.innerHTML = '';
    const sets = await getSetsList();
    if (!isStoreVisible() || storeState.product !== setId) return;
    const set = sets.find(s => s.id === setId) || { id: setId, name: setId };
    const total = set.total || set.printedTotal || 0;
    const ownedCount = ownedBySet()[setId]?.size || 0;
    const packPrice = getPackPrice(set);
    const hasBox = boxAvailable(set);

    const page = mkEl('div', 'pr-page');
    // Etiqueta de papel grande para volver a la lista de colecciones (sustituye a la ruta)
    const crumbs = mkEl('div', 'pr-backbar');
    const back = mkEl('button', 'pr-back-tag', '← volver a la tienda');
    back.type = 'button';
    back.onclick = () => showStore(null);
    crumbs.appendChild(back);

    // Escaparate: sobre + caja en 3D
    const stage = mkEl('div', 'pr-stage');
    const packArt = mkEl('div', 'pr-pack');
    packArt.appendChild(mkEl('i', 'pr-pack-crimp'));
    if (set.images?.logo) { const img = document.createElement('img'); img.src = set.images.logo; img.alt = ''; packArt.appendChild(img); }
    else packArt.appendChild(mkEl('span', 'pr-pack-name', set.name));
    packArt.appendChild(mkEl('span', 'pr-pack-sub', cartasTxt(packSizeOf(set))));
    addPackArt(packArt, set.id);
    const packCol = mkEl('div', 'pr-item');
    packCol.append(packArt, mkEl('span', 'pr-item-label', 'Sobre'));
    stage.appendChild(packCol);
    if (hasBox) {
        const boxCol = mkEl('div', 'pr-item');
        boxCol.append(build3DBox(set), mkEl('span', 'pr-item-label', 'Booster box · muévela con el ratón'));
        stage.appendChild(boxCol);
    }

    // Panel de compra
    const aside = mkEl('aside', 'pr-panel');
    aside.appendChild(mkEl('span', 'pr-kicker', [eraName(set.series), set.releaseDate?.slice(0, 4), total ? `${total} cartas` : null].filter(Boolean).join(' · ')));
    aside.appendChild(mkEl('h1', 'pr-title', set.name));
    const progLine = mkEl('div', 'pr-prog');
    progLine.appendChild(mkEl('span', 'pr-prog-t', ownedCount ? `Tu colección: ${ownedCount}${total ? ` / ${total} (${Math.round(ownedCount / total * 100)} %)` : ''}` : 'Aún no tienes cartas de esta colección'));
    // Etiqueta de papel «ver álbum →» (lleva al álbum de esta colección)
    const folder = mkEl('button', 'pr-album-tag', 'ver álbum →');
    folder.type = 'button';
    folder.setAttribute('aria-label', `Ver el álbum de ${set.name}`);
    folder.onclick = () => { viewAlbumBtn.click(); openAlbumSet(setId); };
    progLine.appendChild(folder);
    aside.appendChild(progLine);
    const status = mkEl('div', 'pr-status', 'Cargando cartas de la colección…');
    aside.appendChild(status);

    const single = mkEl('div', 'pr-section');
    const row = mkEl('div', 'pr-row');
    const rowText = mkEl('div', 'pr-row-text');
    rowText.append(mkEl('b', null, 'Sobre suelto'), mkEl('span', null, `Incluye ${cartasTxt(packSizeOf(set))} · la mejor al final`));
    const buy1 = mkEl('button', 'pr-btn', 'Comprar y abrir');
    buy1.type = 'button';
    row.append(rowText, mkEl('span', 'pr-price', money2(packPrice)), buy1);
    const multi = mkEl('div', 'pr-multi');
    const buy5 = mkEl('button', 'pr-btn-ghost', `x5 · ${money2(packPrice * 5)}`);
    const buy10 = mkEl('button', 'pr-btn-ghost', `x10 · ${money2(packPrice * 10)}`);
    buy5.type = buy10.type = 'button';
    multi.append(buy5, buy10);
    single.append(row, multi);
    aside.appendChild(single);

    const buyBtns = [buy1, buy5, buy10];
    let boxBtn = null, guaranteeList = null;
    if (hasBox) {
        const boxCard = mkEl('div', 'pr-box');
        boxCard.appendChild(mkEl('span', 'pr-box-tag', `−${Math.round(BOX_DISCOUNT * 100)} %`));
        const head = mkEl('div', 'pr-box-head');
        head.append(mkEl('b', null, `Booster box · ${BOX_PACKS} sobres`), mkEl('s', null, money2(packPrice * BOX_PACKS)), mkEl('span', 'pr-box-price', money2(getBoxPrice(set))));
        guaranteeList = mkEl('div', 'pr-box-list');
        guaranteeList.appendChild(mkEl('span', null, 'Calculando garantías…'));
        boxBtn = mkEl('button', 'pr-btn pr-btn-big', `Comprar caja · ${money2(getBoxPrice(set))}`);
        boxBtn.type = 'button';
        boxCard.append(head, guaranteeList);
        const pend = loadBoxes().find(b => b.setId === setId && b.packs.some(p => !p.opened));
        if (pend) {
            const cont = mkEl('button', 'pr-btn-ghost', `Continuar tu caja (${pend.packs.filter(p => p.opened).length}/${BOX_PACKS} abiertos)`);
            cont.type = 'button';
            cont.onclick = () => showBoxView(pend.id);
            boxCard.appendChild(cont);
        }
        boxCard.appendChild(boxBtn);
        buyBtns.push(boxBtn);
        aside.appendChild(boxCard);
    } else {
        aside.appendChild(mkEl('p', 'pr-nobox', 'Esta colección no se vendía en booster box: solo sobres sueltos.'));
    }
    const oddsSlot = mkEl('div', 'pr-odds');
    aside.appendChild(oddsSlot);

    const main = mkEl('div', 'pr-main');
    const left = mkEl('div', 'pr-left');
    left.append(crumbs, stage);
    main.append(left, aside);
    page.appendChild(main);
    storeScreen.appendChild(page);

    // Cargar las cartas de la colección (pasa a ser la colección actual)
    buyBtns.forEach(b => { b.disabled = true; });
    pvHeal();
    if (packSessionActive || packOpenInProgress) {
        status.textContent = 'Tienes un sobre a medio abrir en el tapete. Termínalo para poder comprar. ';
        const go = mkEl('button', 'pr-link', 'Ir al tapete');
        go.type = 'button';
        go.onclick = () => goToMat();
        status.appendChild(go);
        status.classList.add('is-error');
        return;
    }
    // Mientras carga (o si falla), en el centro va un ticket grande en lugar del sobre y la caja
    const realStage = [...stage.children];
    const setWaiting = on => aside.classList.toggle('is-waiting', on);
    status.remove();
    if (setSelector.value !== setId || !currentSetData) {
        stage.replaceChildren(prLoadTicket(set, total));
        setWaiting(true);
        setSelector.value = setId;
        await initSet();
    }
    if (!isStoreVisible() || storeState.product !== setId) return;
    if (!currentSetData || setSelector.value !== setId) {
        stage.replaceChildren(prErrorTicket(() => renderProduct(setId)));
        setWaiting(true);
        return;
    }
    stage.replaceChildren(...realStage);
    setWaiting(false);
    const cards = getCardsArr();
    buyBtns.forEach(b => { b.disabled = false; });
    buy1.onclick = () => doOpenPacks(1);
    buy5.onclick = () => doOpenPacks(5);
    buy10.onclick = () => doOpenPacks(10);
    if (boxBtn) {
        boxBtn.onclick = () => buyBox();
        guaranteeList.innerHTML = '';
        getBoxGuarantees(cards, setId).forEach(g => {
            const line = mkEl('span');
            line.append(mkEl('b', null, 'Garantizado: '), document.createTextNode(`${g.min} o más · ${g.label}`));
            guaranteeList.appendChild(line);
        });
        guaranteeList.appendChild(mkEl('span', null, 'Los sobres que no abras se guardan para seguir luego.'));
    }
    oddsSlot.appendChild(buildOddsBox());
}

// Ticket «Cargando colección…» (centro de la página de producto)
function prLoadTicket(set, total) {
    const t = mkEl('div', 'pr-load');
    t.setAttribute('role', 'status');
    t.innerHTML = `<span class="pr-load-hole"></span>
        <span class="pr-load-k">Un momento</span>
        <span class="loader pr-load-spin"></span>
        <b class="pr-load-t">Cargando colección…</b>
        <span class="pr-load-s">Trayendo ${total ? `las ${total} cartas` : 'las cartas'} de <b>${shopEsc(set.name)}</b> y sus precios.<br>Solo la primera vez; después es instantáneo.</span>
        <span class="pr-load-bar"><i></i></span>`;
    return t;
}
// Ticket de error con el sello rojo «Reintentar»
function prErrorTicket(onRetry) {
    const t = mkEl('div', 'pr-load is-error');
    t.setAttribute('role', 'alert');
    t.innerHTML = `<span class="pr-load-hole"></span>
        <span class="pr-load-k">Sin conexión con el almacén</span>
        <b class="pr-load-t">No se pudo cargar la colección</b>
        <span class="pr-load-s">Hemos llamado 8 veces al servidor de cartas y no contesta. No es culpa tuya: suele arreglarse solo en unos segundos. Si el problema persiste, cambia de colección.</span>
        <button type="button" class="pr-stamp">↻ Reintentar</button>
        <span class="pr-load-hand">pulsa el sello · o vuelve a la <button type="button" class="pr-load-link">tienda</button></span>`;
    t.querySelector('.pr-stamp').onclick = onRetry;
    t.querySelector('.pr-load-link').onclick = () => showStore(null);
    return t;
}

// Caja 3D hecha con CSS (se inclina siguiendo el ratón o el dedo)
function build3DBox(set) {
    const scene = mkEl('div', 'bx3d');
    const cube = mkEl('div', 'bx3d-cube');
    const face = (cls, withLogo, text) => {
        const f = mkEl('div', `bx3d-face ${cls}`);
        if (withLogo && set.images?.logo) { const img = document.createElement('img'); img.src = set.images.logo; img.alt = ''; f.appendChild(img); }
        else if (withLogo) f.appendChild(mkEl('span', 'bx3d-name', set.name));
        if (text) f.appendChild(mkEl('span', 'bx3d-text', text));
        return f;
    };
    cube.append(
        face('bx3d-front', true, `BOOSTER BOX · ${BOX_PACKS} SOBRES`),
        face('bx3d-back', false),
        face('bx3d-right', false, `${BOX_PACKS} × ${packSizeOf(set)}`),
        face('bx3d-left', false, set.name),
        face('bx3d-top', true),
        face('bx3d-bottom', false)
    );
    scene.appendChild(cube);
    // Imagen real de la caja: la tapa arriba; frente y lados con su imagen o con el color de la tapa
    withBoxArt(scene, set.id, art => {
        scene.classList.add('has-art');
        applyBoxColor(cube, art.color);
        cube.style.setProperty('--bxart', `url("${art.top}")`);   // los lados sin imagen se fabrican con la tapa
        const top = cube.querySelector('.bx3d-top');
        top.innerHTML = '';
        top.style.backgroundImage = `url("${art.top}")`;
        const im = new Image(); im.onload = () => cube.style.setProperty('--bd', `${Math.round(Math.min(240, Math.max(120, 220 * im.naturalHeight / im.naturalWidth)))}px`); im.src = art.top;
        if (art.front) { const f = cube.querySelector('.bx3d-front'); f.innerHTML = ''; f.style.backgroundImage = `url("${art.front}")`; f.classList.add('has-img'); }
        if (art.side) ['.bx3d-right', '.bx3d-left'].forEach(q => { const f = cube.querySelector(q); f.innerHTML = ''; f.style.backgroundImage = `url("${art.side}")`; f.classList.add('has-img'); });
    });
    const move = (x, y) => {
        const r = scene.getBoundingClientRect();
        const nx = (x - r.left) / r.width - 0.5, ny = (y - r.top) / r.height - 0.5;
        cube.style.setProperty('--ry', `${-32 + nx * 70}deg`);
        cube.style.setProperty('--rx', `${-20 - ny * 30}deg`);
    };
    scene.addEventListener('pointermove', e => move(e.clientX, e.clientY));
    scene.addEventListener('pointerleave', () => { cube.style.removeProperty('--ry'); cube.style.removeProperty('--rx'); });
    return scene;
}

// ── Cajas guardadas ──────────────────────────────────────────────────
var BOX_KEY = 'pokesim_boxes';
function loadBoxes() { try { return JSON.parse(localStorage.getItem(BOX_KEY) || '[]'); } catch (e) { return []; } }
function saveBoxes(list) { try { localStorage.setItem(BOX_KEY, JSON.stringify(list)); } catch (e) { console.warn('No se pudo guardar la caja', e); } }
function getBox(id) { return loadBoxes().find(b => b.id === id) || null; }
function updateBox(box) {
    const all = loadBoxes();
    const i = all.findIndex(b => b.id === box.id);
    if (i >= 0) all[i] = box; else all.push(box);
    saveBoxes(all);
}
function removeBox(id) { saveBoxes(loadBoxes().filter(b => b.id !== id)); }

function pendingBoxNotice() {
    const list = loadBoxes().filter(b => b.packs.some(p => !p.opened));
    if (!list.length) return null;
    const box = mkEl('div', 'pending-boxes');
    box.appendChild(mkEl('span', 'pending-title', list.length === 1 ? 'Tienes una caja a medias' : `Tienes ${list.length} cajas a medias`));
    list.forEach(b => {
        const btn = mkEl('button', 'pending-btn', `${b.setName} · ${b.packs.filter(p => p.opened).length}/${BOX_PACKS} abiertos · Continuar`);
        btn.type = 'button';
        btn.onclick = () => showBoxView(b.id);
        box.appendChild(btn);
    });
    return box;
}

function bumpBoxHistory(boxId, value) {
    const h = packHistory.find(e => e.boxId === boxId);
    if (!h) return;
    h.profit += value;
    h.net = h.profit - h.cost;
}

async function buyBox() {
    if (blockIfPackPending()) return;
    const cards = getCardsArr();
    const set = currentSetInfo;
    if (!cards || !set || !boxAvailable(set) || packOpenInProgress) return;
    const cost = getBoxPrice(set);
    if (getInventoryData().wallet < cost) {
        showToast(`Saldo insuficiente: la caja cuesta ${money2(cost)}.`, 'warning');
        return;
    }
    if (!(await pvAsk({ k: 'El tapete', title: '¿Comprar la caja?', text: `Booster box de ${set.name}: ${BOX_PACKS} sobres por ${money2(cost)}.`, ok: `Comprar · ${money2(cost)}`, cancel: 'Ahora no' }))) return;
    if (packOpenInProgress || getInventoryData().wallet < cost) return;
    updateWallet(-cost);
    refreshUI();
    const { packs, guarantees } = generateBoosterBox(cards, set.id);
    const box = {
        id: `${set.id}-${Date.now()}`,
        setId: set.id,
        setName: set.name,
        logo: set.images?.logo || '',
        cost,
        packCost: cost / BOX_PACKS,
        createdAt: Date.now(),
        guarantees,
        packs: packs.map(p => ({ ids: p.map(c => c.id), god: !!p.isGodPack, opened: false, value: 0, best: null, tiers: [] })),
    };
    updateBox(box);
    packHistory.unshift({ cantidad: BOX_PACKS, setId: set.id, cost, profit: 0, net: -cost, box: true, boxId: box.id, godPack: false, date: new Date().toLocaleTimeString() });
    if (packHistory.length > 20) packHistory.pop();
    showBoxView(box.id, { intro: true });
}

async function ensureBoxCards(box) {
    if (setSelector.value !== box.setId || !currentSetData) {
        setSelector.value = box.setId;
        await initSet();
    }
    const cards = getCardsArr();
    if (!cards || setSelector.value !== box.setId) throw new Error('No se pudieron cargar las cartas de la colección');
    return new Map(cards.map(c => [c.id, c]));
}

function boxLoading(text) {
    packContainer.innerHTML = '';
    const l = mkEl('div', 'bx-loading');
    l.append(mkEl('div', 'loader'), mkEl('span', null, text));
    packContainer.appendChild(l);
}

async function showBoxView(id, opts = {}) {
    if (blockIfPackPending()) return;
    const box = getBox(id);
    if (!box) { showStore(null); return; }
    document.querySelector('.cat-ov')?.remove();
    if (homeVisible()) await matZoom('in');
    setActiveNav('nav-counter');
    albumScreen.style.display = 'none';
    shopScreen.style.display = 'none';
    packContainer.style.display = 'flex';
    window.scrollTo(0, 0);
    try {
        if (setSelector.value !== box.setId || !currentSetData) { boxLoading('Cargando la colección de la caja…'); await ensureBoxCards(box); }
    } catch (e) {
        showToast(`❌ ${e.message}`, 'warning');
    }
    renderBoxView(getBox(id) || box, opts);
}

function renderBoxView(box, opts = {}) {
    if (autoRevealTimeout) { clearTimeout(autoRevealTimeout); autoRevealTimeout = null; }
    flipNextCard = null;
    packContainer.innerHTML = '';
    const opened = box.packs.filter(p => p.opened);
    const done = opened.length >= box.packs.length;
    if (done) { renderBoxTicket(box, opts); return; }
    const nextIdx = box.packs.findIndex(p => !p.opened);

    const view = mkEl('div', 'bx-view');
    const stage = mkEl('div', 'bx-stage');
    const crate = mkEl('div', `bx-crate${opts.intro ? ' is-sealed' : ''}`);
    const lid = mkEl('div', 'bx-lid');
    if (box.logo) { const img = document.createElement('img'); img.src = box.logo; img.alt = ''; lid.appendChild(img); }
    else lid.appendChild(mkEl('span', 'bx-lid-name', box.setName));
    const tray = mkEl('div', 'bx-tray');
    // Tapa con la imagen real y el interior de la caja con su color
    withBoxArt(crate, box.setId, art => {
        crate.classList.add('has-art');
        applyBoxColor(crate, art.color);
        lid.innerHTML = '';
        lid.style.backgroundImage = `url("${art.top}")`;
    });
    box.packs.forEach((p, i) => {
        const b = mkEl('button', `bx-pack${p.opened ? ' is-open' : ''}${i === nextIdx ? ' is-next' : ''}`);
        b.type = 'button';
        b.style.setProperty('--i', i);
        if (!p.opened && box.logo) b.style.setProperty('--logo', `url("${box.logo}")`);
        b.setAttribute('aria-label', p.opened ? `Sobre ${i + 1}: abierto` : `Abrir el sobre ${i + 1}`);
        b.disabled = p.opened;
        if (!p.opened) b.onclick = () => openBoxPack(box.id, i);
        tray.appendChild(b);
    });
    // Portadas reales en los sobres de la caja: cada sobre con una de las portadas (fija para ese sobre)
    const paintTray = list => tray.querySelectorAll('.bx-pack').forEach((b, i) => {
        if (b.classList.contains('is-open')) return;
        const url = list[strHash(`${box.id}-${i}`) % list.length];
        b.style.setProperty('--art', `url("${url}")`);
        b.classList.add('has-art');
    });
    const knownTray = packArtKnown(box.setId);
    if (knownTray && !knownTray.length) { /* sin portadas: logos */ }
    else if (knownTray && knownTray.every(u => _imgOk.has(u))) paintTray(knownTray);
    else {
        // Hasta que estén todas las portadas, la bandeja espera («Preparando la caja…»)
        tray.classList.add('art-pending');
        raceMs((async () => {
            const list = knownTray || await packArtList(box.setId);
            const ok = await Promise.all(list.map(preloadImg));
            return list.filter((u, k) => ok[k]);
        })(), ART_WAIT_MS + 500, null).then(list => {
            if (list && list.length) paintTray(list);
            tray.classList.remove('art-pending');
        });
    }
    crate.append(lid, tray);
    if (opts.intro) {
        crate.appendChild(mkEl('span', 'bx-wrap-sheen'));
        setTimeout(() => crate.classList.remove('is-sealed'), 900);
    }
    stage.append(crate, mkEl('span', 'bx-hint', done ? 'Caja vacía' : 'Toca un sobre de la caja para sacarlo · los huecos ya están abiertos'));

    // Panel
    const panel = mkEl('aside', 'bx-panel');
    panel.appendChild(mkEl('span', 'pr-kicker', `Booster box · ${box.setName}`));
    if (done) panel.appendChild(mkEl('h2', 'bx-done-title', '¡Caja terminada!'));
    const cnt = mkEl('div', 'bx-count');
    cnt.append(mkEl('b', null, `${opened.length} / ${box.packs.length}`), mkEl('span', null, 'sobres abiertos'));
    const bar = mkEl('div', 'bx-bar');
    const fill = document.createElement('i');
    fill.style.width = `${Math.round(opened.length / box.packs.length * 100)}%`;
    bar.appendChild(fill);
    panel.append(cnt, bar);

    if (box.guarantees?.length) {
        const g = mkEl('div', 'bx-block');
        g.appendChild(mkEl('span', 'bx-block-title', 'Garantías de la caja'));
        box.guarantees.forEach(gg => {
            const n = opened.filter(p => (p.tiers || []).some(t => gg.tiers.includes(t))).length;
            const line = mkEl('div', 'bx-line');
            line.append(mkEl('span', null, gg.label), mkEl('b', n >= gg.min ? 'ok' : 'todo', `${n} / ${gg.min}`));
            g.appendChild(line);
        });
        panel.appendChild(g);
    }

    const bests = opened.filter(p => p.best).map(p => p.best).sort((a, b) => b.price - a.price).slice(0, done ? 5 : 3);
    if (bests.length) {
        const b = mkEl('div', 'bx-block');
        b.appendChild(mkEl('span', 'bx-block-title', done ? 'Mejores cartas de la caja' : 'Mejores cartas hasta ahora'));
        bests.forEach(x => {
            const line = mkEl('div', 'bx-line');
            line.append(mkEl('span', null, x.name), mkEl('b', null, money2(x.price)));
            b.appendChild(line);
        });
        panel.appendChild(b);
    }
    const gods = opened.filter(p => p.god).length;
    if (gods) panel.appendChild(mkEl('div', 'bx-god', gods > 1 ? `✦ ${gods} GOD PACKS ✦` : '✦ GOD PACK ✦'));

    const value = opened.reduce((a, p) => a + (p.value || 0), 0);
    const totals = mkEl('div', 'bx-totals');
    const v1 = mkEl('span', null, 'Valor sacado ');
    v1.appendChild(mkEl('b', null, money2(value)));
    const v2 = mkEl('span', null, 'Coste ');
    v2.appendChild(mkEl('b', null, money2(box.cost)));
    totals.append(v1, v2);
    panel.appendChild(totals);
    if (done) {
        const net = value - box.cost;
        panel.appendChild(mkEl('div', `bx-net ${net >= 0 ? 'pos' : 'neg'}`, `Neto ${net >= 0 ? '+' : '−'}${money2(Math.abs(net))}`));
    }

    const actions = mkEl('div', 'bx-actions');
    if (!done) {
        const next = mkEl('button', 'pr-btn pr-btn-big', 'Abrir siguiente sobre');
        next.type = 'button';
        next.onclick = () => openBoxPack(box.id);
        const all = mkEl('button', 'pr-btn-ghost', 'Abrir todos (rápido)');
        all.type = 'button';
        all.onclick = () => openAllBox(box.id);
        const later = mkEl('button', 'pr-btn-ghost', 'Seguir luego');
        later.type = 'button';
        later.onclick = () => backToShop();
        const row = mkEl('div', 'pr-multi');
        row.append(all, later);
        actions.append(next, row);
    } else {
        // Caja terminada: las mismas opciones que el ticket de un sobre (de la misma colección)
        const pc = (setSelector.value === box.setId && currentPackPrice) ? currentPackPrice : Math.round((box.packCost || 0) / (1 - BOX_DISCOUNT) * 100) / 100;
        const withSet = fn => async () => {
            if (packOpenInProgress) return;
            if (setSelector.value !== box.setId || !currentSetData) {
                setSelector.value = box.setId;
                await initSet();
            }
            if (setSelector.value === box.setId && currentSetData) fn();
            else showToast('No se pudo cargar la colección ahora mismo. Inténtalo de nuevo.', 'warning');
        };
        const one = mkEl('button', 'pr-btn pr-btn-big', `Abrir un sobre · ${money2(pc)}`);
        one.type = 'button';
        one.onclick = withSet(() => doOpenPacks(1));
        const row = mkEl('div', 'pr-multi');
        [5, 10].forEach(n => {
            const b = mkEl('button', 'pr-btn-ghost', `${n} sobres · ${money2(pc * n)}`);
            b.type = 'button';
            b.onclick = withSet(() => doOpenPacks(n));
            row.appendChild(b);
        });
        const again = mkEl('button', 'pr-btn-ghost bx-again', `Abrir otra caja · ${money2(box.cost || 0)}`);
        again.type = 'button';
        again.onclick = withSet(() => buyBox());
        const album = mkEl('button', 'pr-btn-ghost', 'Ver álbum');
        album.type = 'button';
        album.onclick = () => { activeAlbum = 'normal'; viewAlbumBtn.click(); };
        const store = mkEl('button', 'pr-btn-ghost bx-store', '← Cambiar de colección · ir a la Tienda');
        store.type = 'button';
        store.onclick = () => showStore(null);
        actions.append(one, row, again, album, store);
        // Caja terminada: se quita de "pendientes" y se marca en el historial
        const h = packHistory.find(e => e.boxId === box.id);
        if (h && gods) h.godPack = true;
        removeBox(box.id);
    }
    panel.appendChild(actions);

    view.append(stage, panel);
    packContainer.appendChild(view);
    updateOpenButton();
    setSelector.disabled = false;
}

async function openBoxPack(id, idx) {
    if (packOpenInProgress) return;
    packOpenInProgress = true;
    try {
        const box = getBox(id);
        if (!box) return;
        if (idx == null) idx = box.packs.findIndex(p => !p.opened);
        // El sobre que sale de la caja lleva la misma portada que tenía en la bandeja
        try { const list = await packArtList(box.setId); forcedPackArt = list.length ? list[strHash(`${box.id}-${idx}`) % list.length] : null; } catch (_) { forcedPackArt = null; }
        if (idx < 0 || box.packs[idx].opened) { renderBoxView(box); return; }
        const cards = await ensureBoxCards(box);
        const pk = box.packs[idx];
        const pack = pk.ids.map(i => cards.get(i)).filter(Boolean);
        if (pack.length !== pk.ids.length) throw new Error('Faltan cartas de este sobre en la colección');
        setActiveNav('nav-counter');
        packContainer.style.display = 'flex';
        pk.opened = true;
        pk.tiers = [...new Set(pack.map(cardTier).filter(Boolean))];
        updateBox(box);
        pack.isGodPack = pk.god;

        boxLoading('Comprobando precios del sobre…');
        await Promise.all([refreshCardPrices(pack), ensurePrices(pack)]);
        currentPackProfit = 0;
        openBtn.disabled = true;
        setMultiButtonsEnabled(false);
        renderPack(pack, {
            cost: box.packCost,
            box: {
                nextLabel: () => {
                    const b = getBox(id);
                    const left = b ? b.packs.filter(p => !p.opened).length : 0;
                    return left ? `Siguiente sobre (quedan ${left})` : 'Ver resumen de la caja';
                },
                onDone: ({ value, best }) => {
                    const b = getBox(id);
                    if (!b) return;
                    b.packs[idx].value = value;
                    b.packs[idx].best = { name: best.card.name, price: best.price, id: best.card.id, img: best.card.images?.small || '' };
                    updateBox(b);
                    if (b.packs.every(p => p.opened)) { try { achEvent('box'); } catch (_) {} }
                    bumpBoxHistory(id, value);
                },
                onNext: () => {
                    const b = getBox(id);
                    if (b && b.packs.some(p => !p.opened)) openBoxPack(id);
                    else if (b) renderBoxView(b);
                    else showStore(null);
                },
                onBack: () => { const b = getBox(id); if (b) renderBoxView(b); else showStore(null); },
            },
        });
        if (window.matchMedia('(max-width: 680px)').matches) packContainer.scrollIntoView({ block: 'start' });
    } catch (e) {
        console.error(e);
        showToast(`❌ ${e.message || 'No se pudo abrir el sobre'}`, 'warning');
        const b = getBox(id);
        if (b) renderBoxView(b);
    } finally {
        packOpenInProgress = false;
    }
}

async function openAllBox(id) {
    if (packOpenInProgress) return;
    const box = getBox(id);
    if (!box) return;
    const rem = box.packs.filter(p => !p.opened);
    if (!rem.length) return;
    if (!(await pvAsk({ k: 'Caja', title: '¿Abrir todo?', text: `Se abren los ${rem.length} sobres que quedan en la caja, uno detrás de otro.`, ok: `Abrir ${rem.length} sobres`, cancel: 'No' }))) return;
    packOpenInProgress = true;
    const ownedBefore = new Set(Object.entries(getInventoryData().owned_cards || {}).filter(([, it]) => (it?.quantity || 0) > 0).map(([k]) => k));
    const revealIdx = rem.map(p => box.packs.indexOf(p));
    const newIds = new Set();
    let animate = false;
    try {
        const cards = await ensureBoxCards(box);
        const all = rem.flatMap(p => p.ids.map(i => cards.get(i)).filter(Boolean));
        boxLoading(`Comprobando precios de ${all.length} cartas…`);
        await Promise.all([refreshCardPrices(all, { timeoutMs: 15000 }), ensurePrices(all, { maxMs: 15000 })]);
        let total = 0;
        rem.forEach(p => {
            const pc = p.ids.map(i => cards.get(i)).filter(Boolean);
            let v = 0, best = null;
            pc.forEach(c => {
                const price = getBestPrice(c);
                v += price;
                if (!ownedBefore.has(c.id)) newIds.add(c.id);
                addCardToInventory(c.id, price);
                if (!best || price > best.price) best = { name: c.name, price, id: c.id, img: c.images?.small || '' };
            });
            p.opened = true;
            p.value = v;
            p.best = best;
            try { achPack(pc.map(c => ({ card: c, price: getBestPrice(c) })), box.packCost || 0, { god: !!p.god }); } catch (_) {}
            p.tiers = [...new Set(pc.map(cardTier).filter(Boolean))];
            total += v;
        });
        updateBox(box);
        bumpBoxHistory(id, total);
        try { achEvent('box'); } catch (_) {}
        refreshUI();
        animate = true;
    } catch (e) {
        console.error(e);
        showToast(`❌ ${e.message || 'Error abriendo la caja'}`, 'warning');
    } finally {
        packOpenInProgress = false;
    }
    const b = getBox(id);
    if (!b) return;
    if (animate) await runBoxCalendar(b, revealIdx, newIds);
    const b2 = getBox(id);
    if (b2) renderBoxView(b2, { newCount: animate ? newIds.size : null, newIds: animate ? newIds : null });
}

// ── «Abrir todos»: calendario de 36 casillas que se destapan una a una ──
var BOX_JOYA = 20, BOX_GOOD = 5;
function runBoxCalendar(box, revealIdx, newIds = null) {
    return new Promise(resolve => {
        if (autoRevealTimeout) { clearTimeout(autoRevealTimeout); autoRevealTimeout = null; }
        flipNextCard = null;
        packContainer.innerHTML = '';
        let speed = 1;   // cada caja empieza siempre a ×1 (durante la apertura se puede subir a ×2 o ×4)
        const reveal = new Set(revealIdx);
        const view = mkEl('div', 'bxc-view');
        const grid = mkEl('div', 'bxc-grid');
        const tiles = box.packs.map((p, i) => {
            // Boca abajo: la portada de ese sobre (la misma que en la bandeja) o, si no hay fotos, el logo de la colección
            const t = mkEl('div', 'bxc-tile is-pack');
            if (box.logo) t.style.setProperty('--logo', `url("${box.logo}")`);
            t.setAttribute('aria-label', `Sobre ${i + 1}`);
            grid.appendChild(t);
            return t;
        });
        const paintCal = list => {
            if (!list?.length) return;
            tiles.forEach((t, i) => { t.style.setProperty('--art', `url("${list[strHash(`${box.id}-${i}`) % list.length]}")`); t.classList.add('has-art'); });
        };
        const knownCal = packArtKnown(box.setId);
        if (knownCal) paintCal(knownCal);
        else packArtList(box.setId).then(paintCal).catch(() => {});
        const fill = (t, p, i) => {
            const v = p.best?.price || 0;
            t.classList.add('is-open');
            if (v >= BOX_JOYA) t.classList.add('is-joya'); else if (v >= BOX_GOOD) t.classList.add('is-good');
            if (p.god) t.classList.add('is-god');
            t.innerHTML = '';
            const img = mkEl('span', 'bxc-img');
            if (p.best?.img) img.style.backgroundImage = `url('${p.best.img}')`;
            const info = mkEl('span', 'bxc-info');
            info.append(mkEl('small', null, `Nº ${i + 1}`), mkEl('b', null, p.best?.name || ''), mkEl('em', null, money2(v)));
            t.append(img, info);
            if (newIds && p.best?.id && newIds.has(p.best.id)) t.appendChild(mkEl('span', 'mo-new bxc-new', 'Nueva'));
            if (v >= BOX_JOYA) t.appendChild(mkEl('span', 'bxc-stamp', p.god ? 'God pack' : 'Joya'));
        };
        // Los sobres que ya estaban abiertos se ven destapados desde el principio
        let sum = 0;
        box.packs.forEach((p, i) => { if (!reveal.has(i) && p.opened) { fill(tiles[i], p, i); sum += p.value || 0; } });

        const side = mkEl('aside', 'bxc-side');
        side.appendChild(mkEl('span', 'pr-kicker', `Booster box · ${box.setName}`));
        const title = mkEl('h2', 'bxc-title', '');
        const vals = mkEl('div', 'bxc-vals');
        const vGot = mkEl('div', 'bxc-val is-got'); vGot.append(mkEl('span', null, 'Valor sacado'), mkEl('b', null, money2(sum)));
        const vBox = mkEl('div', 'bxc-val'); vBox.append(mkEl('span', null, 'Caja'), mkEl('b', null, money2(box.cost || 0)));
        vals.append(vGot, vBox);
        const legend = mkEl('div', 'bxc-legend');
        legend.innerHTML = `<span class="bxc-leg-t">Leyenda</span>
            <span><i></i>mejor carta de menos de $${BOX_GOOD}</span>
            <span><i class="is-good"></i>de $${BOX_GOOD} a $${BOX_JOYA} (en verde)</span>
            <span><i class="is-joya"></i>joya: más de $${BOX_JOYA}, brilla y se para un momento</span>`;
        const ctl = mkEl('div', 'bxc-ctl');
        ctl.appendChild(mkEl('span', null, 'Velocidad'));
        const spBtns = [1, 2, 4].map(n => {
            const b = mkEl('button', `bxc-sp${n === speed ? ' is-on' : ''}`, `×${n}`);
            b.type = 'button';
            b.onclick = () => { speed = n; spBtns.forEach(x => x.classList.toggle('is-on', x === b)); };
            return b;
        });
        const skip = mkEl('button', 'bxc-skip', 'Saltar al final');
        skip.type = 'button';
        ctl.append(...spBtns, skip);
        side.append(title, vals, legend, ctl);
        view.append(grid, side);
        packContainer.appendChild(view);

        const order = [...revealIdx].sort((a, b) => a - b);
        const total = box.packs.length;
        let k = 0, timer = null, finished = false;
        const setTitle = n => { title.textContent = `Sobre ${Math.min(n, total)} de ${total}`; };
        setTitle(total - order.length);
        const gpShown = new Set();
        let gpBusy = false;
        const finish = async () => {
            if (finished || gpBusy) return;
            finished = true;
            clearTimeout(timer);
            // Los God Packs que faltaban se enseñan igual (no se pueden saltar)
            for (const i of order.slice(k)) if (box.packs[i].god && !gpShown.has(i)) { gpShown.add(i); fill(tiles[i], box.packs[i], i); await gpBoxMoment(box, i); }
            order.slice(k).forEach(i => { fill(tiles[i], box.packs[i], i); sum += box.packs[i].value || 0; });
            k = order.length;
            vGot.querySelector('b').textContent = money2(sum);
            setTitle(total);
            setTimeout(resolve, 900);
        };
        skip.onclick = finish;
        const step = () => {
            if (finished || !view.isConnected) { if (!finished) { finished = true; resolve(); } return; }
            if (k >= order.length) { finish(); return; }
            const i = order[k];
            const p = box.packs[i];
            const t = tiles[i];
            if (p.god && !gpShown.has(i)) {
                // Se para la caja: el God Pack se abre a lo grande y luego sigue
                gpShown.add(i); gpBusy = true;
                t.classList.add('is-god');
                if (t.scrollIntoView) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                gpBoxMoment(box, i).then(() => { gpBusy = false; if (!finished) timer = setTimeout(step, 150); });
                return;
            }
            k++;
            t.classList.add('is-flip');
            setTimeout(() => {
                fill(t, p, i);
                sum += p.value || 0;
                vGot.querySelector('b').textContent = money2(sum);
                setTitle(total - order.length + k);
                const v = p.best?.price || 0;
                if (v >= BOX_JOYA) sfx.play('rare'); else if (speed < 4) sfx.play('flip');
                if (t.scrollIntoView && window.matchMedia('(max-width: 760px)').matches) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                const wait = (v >= BOX_JOYA ? 1100 : 320) / speed;
                timer = setTimeout(step, wait);
            }, 160 / speed);
        };
        timer = setTimeout(step, 500);
    });
}

// Ticket de caja: las 3 mejores, valor / pagado / neto y las mismas opciones que el ticket de un sobre
function renderBoxTicket(box, opts = {}) {
    packContainer.innerHTML = '';
    const packs = box.packs;
    const value = packs.reduce((a, p) => a + (p.value || 0), 0);
    const net = value - (box.cost || 0);
    const cardsN = packs.reduce((a, p) => a + (p.ids?.length || packSizeOf(box.setId)), 0);
    const bests = packs.filter(p => p.best).map(p => p.best).sort((a, b) => b.price - a.price).slice(0, 3);
    const joyas = packs.filter(p => (p.best?.price || 0) >= BOX_JOYA).length;
    const gods = packs.filter(p => p.god).length;

    const wrap = mkEl('div', 'bxt-wrap');
    const tk = mkEl('div', 'bxt-ticket');
    tk.appendChild(mkEl('span', 'bxt-stamp', 'Caja abierta'));
    tk.appendChild(mkEl('span', 'bxt-kicker', `Ticket de caja · ${box.setName}`));
    tk.appendChild(mkEl('h2', 'bxt-title', `${packs.length} sobres · ${cardsN} cartas`));
    if (bests.length) {
        const row = mkEl('div', 'bxt-best');
        let known = null;
        bests.forEach((b, i) => {
            const c = mkEl('button', `bxt-card${i === 0 ? ' is-top' : ''}`);
            c.type = 'button';
            c.title = `Ver ${b.name} de cerca`;
            const img = mkEl('span', 'bxt-img');
            if (b.img) img.style.backgroundImage = `url('${b.img}')`;
            c.append(img, mkEl('small', null, b.name), mkEl('b', null, money2(b.price)));
            if (opts.newIds && opts.newIds.has(b.id)) c.appendChild(mkEl('span', 'mo-new', 'Nueva'));
            // Zoom como en el álbum (con su ficha de papel: vender, VG…)
            c.onclick = () => {
                known = known || slabCardIndex();
                const full = known.get(b.id);
                const large = b.img ? b.img.replace(/\.png$/, '_hires.png') : '';
                const card = full || { id: b.id, name: b.name, number: String(b.id).split('-').pop(), set: { id: box.setId, name: box.setName }, images: { small: b.img || '', large: large || b.img || '' } };
                summaryZoom({ card, price: b.price, get gone() { return b.gone; }, set gone(v) { b.gone = v; } }, kind => goneStamp(c, kind));
            };
            row.appendChild(c);
        });
        tk.appendChild(row);
    }
    const nums = mkEl('div', 'bxt-nums');
    [['Valor', money2(value), ''], ['Pagado', money2(box.cost || 0), ''], ['Neto', `${net >= 0 ? '+' : '−'}${money2(Math.abs(net))}`, net >= 0 ? 'pos' : 'neg']].forEach(([l, v, cls]) => {
        const d = mkEl('div'); d.append(mkEl('span', null, l), mkEl('b', cls, v)); nums.appendChild(d);
    });
    tk.appendChild(nums);
    const bits = [];
    if (gods) bits.push(gods > 1 ? `✦ ${gods} god packs` : '✦ god pack');
    bits.push(joyas === 1 ? '1 joya' : `${joyas} joyas`);
    if (opts.newCount != null) bits.push(opts.newCount === 1 ? '1 carta nueva para tu colección' : `${opts.newCount} cartas nuevas para tu colección`);
    tk.appendChild(mkEl('p', 'bxt-note', bits.join(' · ')));
    if (gods) {
        const gw = mkEl('div', 'bxt-gods');
        packs.forEach((p, i) => {
            if (!p.god) return;
            const b = mkEl('button', 'mo-tl-god is-btn', `✦ God Pack · sobre ${i + 1} · ver cartas`);
            b.type = 'button';
            b.onclick = () => gpBoxPopup(box, i);
            gw.appendChild(b);
        });
        tk.appendChild(gw);
    }

    // Mismas opciones que el ticket de un sobre (de la misma colección)
    const actions = mkEl('div', 'bx-actions bxt-actions');
    const pc = (setSelector.value === box.setId && currentPackPrice) ? currentPackPrice : Math.round((box.packCost || 0) / (1 - BOX_DISCOUNT) * 100) / 100;
    const withSet = fn => async () => {
        if (packOpenInProgress) return;
        if (setSelector.value !== box.setId || !currentSetData) {
            setSelector.value = box.setId;
            await initSet();
        }
        if (setSelector.value === box.setId && currentSetData) fn();
        else showToast('No se pudo cargar la colección ahora mismo. Inténtalo de nuevo.', 'warning');
    };
    // Venta rápida de toda la caja (las 3 mejores del ticket se marcan con su sello)
    const bestEls = [...tk.querySelectorAll('.bxt-card')];
    const qsBox = quickSellBtn(async () => {
        const cards = await ensureBoxCards(box);
        const marks = bests.map((b, i) => ({ b, el: bestEls[i], used: false }));
        return packs.flatMap(p => (p.ids || []).map(id => cards.get(id)).filter(Boolean)).map(c => {
            const m = marks.find(x => !x.used && x.b.id === c.id);
            if (m) m.used = true;
            const it = { card: c, price: getBestPrice(c), _g: null, get gone() { return m ? m.b.gone : this._g; }, set gone(v) { if (m) m.b.gone = v; else this._g = v; } };
            return { it, stamp: kind => { if (m?.el) goneStamp(m.el, kind); } };
        });
    }, { label: 'Venta rápida de la caja', cls: 'pr-btn-ghost bxt-qs' });
    const one = mkEl('button', 'pr-btn pr-btn-big', `Abrir un sobre · ${money2(pc)}`);
    one.type = 'button';
    one.onclick = withSet(() => doOpenPacks(1));
    const row = mkEl('div', 'pr-multi');
    [5, 10].forEach(n => {
        const b = mkEl('button', 'pr-btn-ghost', `${n} sobres · ${money2(pc * n)}`);
        b.type = 'button';
        b.onclick = withSet(() => doOpenPacks(n));
        row.appendChild(b);
    });
    const again = mkEl('button', 'pr-btn-ghost bx-again', `Abrir otra caja · ${money2(box.cost || 0)}`);
    again.type = 'button';
    again.onclick = withSet(() => buyBox());
    const row2 = mkEl('div', 'pr-multi');
    const album = mkEl('button', 'pr-btn-ghost', 'Ver álbum');
    album.type = 'button';
    album.onclick = () => { activeAlbum = 'normal'; viewAlbumBtn.click(); };
    const store = mkEl('button', 'pr-btn-ghost bx-store', '← Cambiar de colección');
    store.type = 'button';
    store.onclick = () => showStore(null);
    row2.append(album, store);
    actions.append(qsBox, one, row, again, row2);
    tk.appendChild(actions);
    wrap.appendChild(tk);
    packContainer.appendChild(wrap);

    // Caja terminada: se quita de "pendientes" y se marca en el historial
    const h = packHistory.find(e => e.boxId === box.id);
    if (h && gods) h.godPack = true;
    removeBox(box.id);
    updateOpenButton();
    setSelector.disabled = false;
}

// ═══════════════════════════════════════════════════════════════════
//  GRADEO VG: albarán de envío, laboratorio animado, cinta de gradeo
//  múltiple y regradeo
// ═══════════════════════════════════════════════════════════════════
var GRADE_FEE = 15;   // tarifa mínima (cartas de menos de $100)
// Tarifa de gradeo según el valor de la carta (como los niveles de servicio reales)
// 1.93.7 · Gradear cuesta un % de lo que vale la carta en ese momento (mínimo $15)
// 1.94 · Baja al 30 % (gradear y regradear); cada regradeo del mismo slab cuesta el doble que el anterior
var GRADE_PCT = 0.3;
function gradeFeeFor(price) { const v = Number(price) || 0; return Math.max(GRADE_FEE, Math.round(v * GRADE_PCT * 100) / 100); }
function gradeFeeCard(card) { return gradeFeeFor(cardPriceOf(card)); }
function gradeFeeId(id) { return gradeFeeFor(getInventoryData().owned_cards?.[id]?.lastPrice || 0); }
// 1.94 · Regradear: la misma tarifa que gradear la carta sin gradear (30 %, mínimo $15), doblada por
// cada regradeo que ya lleve ese slab (1.º = tarifa, 2.º = ×2, 3.º = ×4…). Sin límite de intentos.
function vgRawOf(s) { return (s && (fixedPrice(s.cardId) || s.basePrice)) || 0; }
function slabRegrades(s) { return Math.max(0, (s?.attempts || 1) - 1); }
function regradeBaseFee(s) { return gradeFeeFor(vgRawOf(s)); }
function regradeFee(s) { if (!s) return GRADE_FEE; return Math.round(regradeBaseFee(s) * Math.pow(2, slabRegrades(s)) * 100) / 100; }
// Con ticket de regradeo: el ticket paga la tarifa base; si ese slab ya va caro, pagas la diferencia
function regradeFeeTicket(s) { return Math.max(0, Math.round((regradeFee(s) - regradeBaseFee(s)) * 100) / 100); }
function regradeTimesTxt(n) { return n === 1 ? '1 vez' : `${n} veces`; }
function gradeTiersTxt() { return 'el 30 % de lo que vale la carta (mínimo $15). Regradear: lo mismo, y cada regradeo del mismo slab cuesta el doble que el anterior'; }
function psaMult(g) {
    if (g >= 10) return 10;
    if (g >= 9.5) return 5;
    if (g === 9) return 3;
    if (g === 8) return 1.5;
    if (g === 7) return 1;
    if (g === 6) return 0.85;
    if (g === 5) return 0.7;
    if (g === 4) return 0.5;
    return 0.3;
}
// VG 10 «Black Label»: las cuatro subnotas son 10. Etiqueta negra y vale ×20 en vez de ×10.
var BLACK_MULT = 50;
// Súper exclusivo: 1 de cada 100.000 cartas gradeadas. Como un 10 % salen VG 10 (desde la 1.93.11),
// dentro de los VG 10 es 1 de cada 10.000.
var BLACK_CHANCE = 1 / 10000;   // 1.93.11 · VG 10 el 10 % → Black Label sigue siendo 1 de cada 100.000
var BLACK_FROM_REGRADE10 = 1 / 50000;   // regradear un VG 10 normal para buscar el Black Label
// Regradeo normal (9 o menos), desde la 1.93.7 con las mismas notas que gradear: sube a 10 un 5 %
// de las veces y, dentro de eso, 1 de cada 5.000 es Black Label → en total 1 de cada 100.000.
var BLACK_FROM_REGRADE_LOW = 1 / 10000;
var canRegradeSlab = s => !!s && !(s.grade >= 10 && s.black);   // 1.94 · sin límite de intentos
// Un intento de regradeo sobre el slab (cobro e intento van aparte). Solo cambia si mejora.
function applyRegrade(s) {
    const oldGrade = s.grade;
    let improved = false;
    // 1.94 · Cartas con precios VG propios: misma tirada que al gradear; solo cambia si sube
    if (vgTable(s.cardId)) {
        const r = vgRollGB(s.cardId);
        if (vgRank(r.grade, r.black) > vgRank(oldGrade, !!s.black)) {
            s.grade = r.grade; s.black = r.black;
            s.subs = r.black ? makeSubs(10, { blackChance: 1 }) : makeSubs(r.grade, { noBlack: true });
            improved = true;
        } else if (!s.subs) s.subs = makeSubs(oldGrade, { noBlack: true });
        return { oldGrade, improved };
    }
    if (s.grade >= 10) {
        if (Math.random() < BLACK_FROM_REGRADE10) {
            s.black = true;
            s.subs = SUB_LABELS.map(label => ({ label, value: 10 }));
            improved = true;
        } else if (!s.subs) s.subs = makeSubs(10, { noBlack: true });
    } else {
        const rand = Math.random() * 100;
        const rolled = rand > 90 ? 10 : rand > 75 ? 9 : rand > 45 ? 8 : Math.floor(Math.random() * 7) + 1;
        if (rolled > oldGrade) {
            s.grade = rolled; s.subs = makeSubs(rolled, { blackChance: BLACK_FROM_REGRADE_LOW }); s.black = isBlackSubs(rolled, s.subs);
            improved = true;
        } else if (!s.subs) s.subs = makeSubs(oldGrade, { noBlack: true });
    }
    return { oldGrade, improved };
}
// Desplegable «Ver probabilidades de nota» (al enviar a VaultGrade y al regradear)
function gradeOddsBox(kind, ref = null) {
    { const vb = vgOddsBox(kind, ref); if (vb) return vb; }
    const rows = kind === 'regrade10'
        ? [['VG 10 · Black Label', 'las cuatro subnotas en 10 · ×' + BLACK_MULT, '1 de cada 50.000', 'is-black'], ['Se queda en VG 10', 'no baja nunca', 'el resto', '']]
        : kind === 'regrade'
        ? [['VG 10 · Black Label', '×' + BLACK_MULT, '1 de cada 100.000', 'is-black'], ['VG 10', '×10', '10 %', 'is-g10'], ['VG 9', '×3', '15 %', ''], ['VG 8', '×1.5', '30 %', ''], ['VG 7 a 1', 'cada una ≈ 6,4 %', '45 %', '']]
        : [['VG 10 · Black Label', 'las cuatro subnotas en 10 · ×' + BLACK_MULT, '1 de cada 100.000', 'is-black'], ['VG 10', '×10', '10 % · 1 de cada 10', 'is-g10'], ['VG 9', '×3', '15 %', ''], ['VG 8', '×1.5', '30 %', ''], ['VG 7 a 1', 'cada una ≈ 6,4 %', '45 %', '']];
    const note = kind === 'grade' ? '' : `<p class="ship-odds-note">${kind === 'regrade10' ? 'Si no sale, el slab se queda como está: VG 10.' : 'Solo cambia si sube de nota; si sale igual o peor, se queda como está.'}</p>`;
    const d = document.createElement('details');
    d.className = 'idle-odds ship-odds';
    d.innerHTML = `<summary>Ver probabilidades de nota</summary><div class="idle-odds-list">${rows.map(([a, b, c, cls]) => `<div class="idle-odds-row ${cls}"><span>${a}<small> · ${b}</small></span><b>${c}</b></div>`).join('')}</div>${note}`;
    return d;
}
var isBlackSubs = (g, subs) => g >= 10 && Array.isArray(subs) && subs.length === 4 && subs.every(x => Number(x.value) === 10);
function slabMultOld(s) { return s && s.black && s.grade >= 10 ? BLACK_MULT : psaMult(s?.grade); }
// ═══ 1.94 · Sistema VG con precios reales por nota (js/data/precios-vg.js) ═══
// Cada carta de la tabla tiene su precio en cada nota y la probabilidad de cada nota sale de ahí
// (k = 1): si una nota vale el doble que otra, sale la mitad de veces. Las colecciones que aún no
// están en la tabla siguen con los multiplicadores y probabilidades de siempre.
var VG_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 9.5, 10, 'B'];
function vgTable(id) { const t = id && PRECIOS_VG[id]; return Array.isArray(t) && t.length === 12 ? t : null; }
// 1.94.7 · Colecciones con reparto fijo de notas (las cartas modernas salen casi perfectas del sobre):
// VG 1–5 0,4 % cada una, VG 6 1 %, VG 7 2 %, VG 8 31,3 %, VG 9 28,5 %, VG 9,5 18,6 %, VG 10 15,8 %.
// El Black sigue la regla k = 1 frente al VG 10 (si vale 18 veces más, sale 18 veces menos) y el resto
// de notas se ajusta en proporción para que todo sume 100 %.
var VG_REPARTO_FIJO = { me55: [0.004, 0.004, 0.004, 0.004, 0.004, 0.01, 0.02, 0.313, 0.285, 0.186, 0.158] };
VG_REPARTO_FIJO.me55c = VG_REPARTO_FIJO.me55;
var vgSetOf = id => String(id || '').replace(/-[^-]*$/, '');
function vgOdds(id) {
    const t = vgTable(id); if (!t) return null;
    const fx = VG_REPARTO_FIJO[vgSetOf(id)];
    if (fx) {
        const pB = Math.min(0.5, fx[10] * (Number(t[10]) || 0) / Math.max(0.01, Number(t[11]) || 0.01));
        const tot = fx.reduce((a, b) => a + b, 0), k = (1 - pB) / tot;
        return VG_KEYS.map((g, i) => ({ g, v: t[i], p: g === 'B' ? pB : fx[i] * k }));
    }
    const w = t.map(v => 1 / Math.max(0.01, Number(v) || 0.01)), sum = w.reduce((a, b) => a + b, 0);
    return VG_KEYS.map((g, i) => ({ g, v: t[i], p: w[i] / sum }));
}
function vgRollGB(id) {
    const o = vgOdds(id); let r = Math.random();
    for (const x of o) { r -= x.p; if (r <= 0) return x.g === 'B' ? { grade: 10, black: true } : { grade: x.g, black: false }; }
    return { grade: 1, black: false };
}
var vgRank = (g, black) => (black && g >= 10 ? 11 : Number(g) || 0);
function vgValAt(id, g, black) { const t = vgTable(id); if (!t) return null; const i = black && g >= 10 ? 11 : VG_KEYS.indexOf(Number(g)); return i >= 0 ? t[i] : null; }
// Valor de mercado de una carta en una nota: precio real de la tabla o, si no hay, precio × multiplicador
function vgMktId(id, p, g) { const v = vgValAt(id, g, false); return v != null ? v : (Number(p) || 0) * psaMult(g); }
var vgMkt = (x, g) => vgMktId(x?.c?.id, x?.p, g);
function slabValue(s) { if (!s) return 0; const v = vgValAt(s.cardId, s.grade, s.black); return v != null ? v : (s.basePrice || 0) * slabMultOld(s); }
// Multiplicador efectivo (valor ÷ precio de la carta): así todo lo que hace «precio × slabMult» da el valor de la tabla
function slabMult(s) { if (s && vgTable(s.cardId) && (s.basePrice || 0) > 0) return slabValue(s) / s.basePrice; return slabMultOld(s); }
function vgPct(p) { return p >= 0.01 ? `${(p * 100).toFixed(1).replace('.', ',')} %` : `1 de cada ${Math.round(1 / p).toLocaleString('es-ES')}`; }
function vgGradeName(g) { return g === 'B' ? 'VG 10 · Black Label' : `VG ${g}`; }
// Probabilidades de nota de UNA carta (al gradear) o de subir desde la nota de un slab (al regradear)
function vgOddsBox(kind, ref) {
    const id = ref?.cardId || ref?.id;
    const o = id && vgOdds(id); if (!o) return null;
    const m = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    let rows, note = '';
    if (kind === 'grade') {
        const low = o.filter(x => x.g !== 'B' && x.g <= 6), lp = low.reduce((a, x) => a + x.p, 0);
        rows = [...o.filter(x => x.g === 'B' || x.g > 6).reverse().map(x => [vgGradeName(x.g), m(x.v), vgPct(x.p), x.g === 'B' ? 'is-black' : x.g === 10 ? 'is-g10' : '']),
            ['VG 1 a 6', `${m(Math.min(...low.map(x => x.v)))} – ${m(Math.max(...low.map(x => x.v)))}`, vgPct(lp), '']];
        note = VG_REPARTO_FIJO[vgSetOf(id)] ? '<p class="ship-odds-note">Probabilidades de esta carta: las cartas de esta colección salen casi perfectas del sobre, así que lo normal es un VG 8 o más. El Black es más raro cuanto más vale.</p>' : '<p class="ship-odds-note">Probabilidades de esta carta: cuanto más vale una nota, más rara es.</p>';
    } else {
        const cur = vgRank(ref.grade, ref.black);
        const up = o.filter(x => vgRank(x.g === 'B' ? 10 : x.g, x.g === 'B') > cur), upP = up.reduce((a, x) => a + x.p, 0);
        rows = [...up.reverse().map(x => [vgGradeName(x.g), m(x.v), vgPct(x.p), x.g === 'B' ? 'is-black' : x.g === 10 ? 'is-g10' : '']),
            ['Se queda igual', 'sale su nota o una más baja', vgPct(1 - upP), '']];
        note = `<p class="ship-odds-note">Subir de nota: ${vgPct(upP)}. Si sale igual o peor, se queda como está.</p>`;
    }
    const d = document.createElement('details');
    d.className = 'idle-odds ship-odds';
    d.innerHTML = `<summary>Ver probabilidades de nota</summary><div class="idle-odds-list">${rows.map(([a, b, c, cls]) => `<div class="idle-odds-row ${cls}"><span>${a}<small> · ${b}</small></span><b>${c}</b></div>`).join('')}</div>${note}`;
    return d;
}
var gradeLabel = g => (g >= 10 ? 'GEM MT' : g >= 9.5 ? 'GEM MINT' : g === 9 ? 'MINT' : g === 8 ? 'NM-MT' : g === 7 ? 'NM' : g === 6 ? 'EX-MT' : g === 5 ? 'EX' : g === 4 ? 'VG-EX' : 'GOOD');
var gradeTier = g => (g >= 10 ? 'g10' : g >= 9 ? 'g9' : g >= 7 ? 'g8' : 'glow');
var SUB_LABELS = ['Centrado', 'Esquinas', 'Bordes', 'Superficie'];
// ── VaultGrade: los slabs con nota baja se ven gastados (rayones, tierra, esquinas, doblez…) ──
// Las marcas salen del nº de certificado (siempre las mismas para cada slab) y la subnota más baja
// decide qué se nota más. Solo en los slabs: la carta del álbum sigue limpia.
function vgRng(seed) { let x = (Number(seed) || 1) % 2147483647; if (x <= 0) x += 2147483646; return () => (x = x * 16807 % 2147483647) / 2147483647; }
function vgSlabFor(r) {
    if (!r) return null;
    if (r.subs || r.certNumber) return r;
    const cert = r.cert ?? r.slab?.certNumber;
    return (cert && (getInventoryData().psa_cards || []).find(s => s.certNumber === cert)) || r.slab || r;
}
function vgWearHtml(src) {
    const s = vgSlabFor(src);
    if (!s) return '';
    const g = Number(s.grade) || 0;
    if (g >= 10) return `<i class="vg-wear ${s.black ? 'is-black' : 'is-gem'}"></i>`;
    if (g >= 7) return '';
    const t = (7 - g) / 6;                       // 6 → .17 … 1 → 1
    const rnd = vgRng((s.certNumber || 7) * 31 + g);
    const low = (Array.isArray(s.subs) && s.subs.length) ? [...s.subs].sort((a, b) => a.value - b.value)[0].label : 'Superficie';
    const surf = low === 'Superficie', corn = low === 'Esquinas', edge = low === 'Bordes', cent = low === 'Centrado';
    let L = '';
    // Rayones
    const nScr = Math.round((4 + 26 * t) * (surf ? 1.6 : 0.8));
    let paths = '';
    for (let k = 0; k < nScr; k++) {
        const x = rnd() * 100, y = rnd() * 140, ln = 10 + rnd() * 45, a = (rnd() - 0.5) * 2.6;
        const x2 = x + ln * Math.cos(a), y2 = y + ln * Math.sin(a), cx = (x + x2) / 2 + (rnd() - 0.5) * 8, cy = (y + y2) / 2 + (rnd() - 0.5) * 8;
        paths += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}Q${cx.toFixed(0)} ${cy.toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}" stroke="rgba(255,255,255,${((0.35 + 0.45 * t) * (0.5 + rnd() / 2)).toFixed(2)})" stroke-width="${(0.5 + rnd() * 0.9).toFixed(1)}" vector-effect="non-scaling-stroke" fill="none"/>`;
    }
    L += `<svg class="vg-scr" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
    // Tierra y manchas
    const nDirt = Math.max(0, Math.round((10 * t - 1) * (surf ? 1.4 : 0.8)));
    if (nDirt) {
        const gs = [];
        for (let k = 0; k < nDirt; k++) gs.push(`radial-gradient(ellipse ${(5 + rnd() * 14).toFixed(0)}% ${(4 + rnd() * 10).toFixed(0)}% at ${(5 + rnd() * 90).toFixed(0)}% ${(5 + rnd() * 90).toFixed(0)}%, rgba(92,64,32,${(0.45 + 0.35 * rnd()).toFixed(2)}), transparent 70%)`);
        L += `<i class="vg-dirt" style="background:${gs.join(',')}"></i>`;
    }
    // Doblez
    if (g <= 2 || (surf && g <= 4)) {
        const ang = 90 + (rnd() - 0.5) * 80, p = 30 + rnd() * 40, o = g <= 1 ? 1 : 0.7;
        L += `<i class="vg-crease" style="background:linear-gradient(${ang.toFixed(0)}deg,transparent calc(${p.toFixed(0)}% - 1.5px),rgba(0,0,0,${(0.5 * o).toFixed(2)}) calc(${p.toFixed(0)}% - 1.5px),rgba(0,0,0,${(0.5 * o).toFixed(2)}) ${p.toFixed(0)}%,rgba(255,255,255,${(0.65 * o).toFixed(2)}) ${p.toFixed(0)}%,rgba(255,255,255,${(0.65 * o).toFixed(2)}) calc(${p.toFixed(0)}% + 1.5px),transparent calc(${p.toFixed(0)}% + 1.5px))"></i>`;
    }
    // Amarillenta y apagada
    L += `<i class="vg-yel" style="opacity:${(0.5 * t).toFixed(2)}"></i><i class="vg-desat" style="opacity:${(0.6 * t).toFixed(2)}"></i>`;
    // Esquinas y bordes blanqueados
    const co = corn ? 0.95 : Math.min(0.9, 0.25 + 0.6 * t), eo = edge ? 0.9 : Math.min(0.75, 0.15 + 0.5 * t);
    L += `<i class="vg-corners${corn ? ' is-big' : ''}" style="--o:${co.toFixed(2)}"></i><i class="vg-edges" style="--o:${eo.toFixed(2)}"></i>`;
    // Centrado: un borde mucho más ancho que el otro
    if (cent) L += `<i class="vg-cent" style="--w:${(6 + 8 * t).toFixed(0)}%;--side:${rnd() < 0.5 ? 'left' : 'right'}"></i>`;
    return `<i class="vg-wear">${L}</i>`;
}


// Subnotas coherentes con la nota final (la más baja manda)
// · Black Label: las cuatro en 10 · VG 10: tres en 10 y una en 9,5
// · VG 9,5 (1.94.7): al menos dos en 9,5, para que nunca se confunda con un VG 10
function makeSubs(g, opts = {}) {
    let vals;
    if (g >= 10) vals = (!opts.noBlack && Math.random() < (opts.blackChance ?? BLACK_CHANCE)) ? [10, 10, 10, 10] : [10, 10, 10, 9.5];
    else if (g === 9.5) vals = [9.5, 9.5, ...Array.from({ length: 2 }, () => (Math.random() < 0.5 ? 9.5 : 10))];
    else {
        const opts = [g, g + 0.5, g + 1].map(v => Math.min(10, v));
        vals = [g, ...Array.from({ length: 3 }, () => opts[Math.floor(Math.random() * opts.length)])];
    }
    vals.sort(() => Math.random() - 0.5);
    return SUB_LABELS.map((label, i) => ({ label, value: vals[i] }));
}

function cardPriceOf(card) {
    { const fx = card?.id ? fixedPrice(card.id) : null; if (fx) return fx; }
    const it = getInventoryData().owned_cards[card.id];
    return it?.lastPrice || getBestPrice(card) || 0;
}

// ── Albarán de envío (sustituye al confirm del navegador) ─────────────
function openShipForm(cards, opts = {}) {
    document.querySelector('.ship-overlay')?.remove();
    const inv0 = getInventoryData();
    // Cada carta con cuántas copias tienes (máximo a enviar) y cuántas mandas (n)
    const lockedOut = cards.filter(c => freeCopies(c.id) <= 0 && lockedCopies(c.id));
    if (lockedOut.length) { showToast(`🔒 ${lockedOut.length === 1 ? `«${lockedOut[0].name}» está bloqueada` : `${lockedOut.length} cartas están bloqueadas`}: no se envían a VaultGrade`, 'warning', 3500); cards = cards.filter(c => !lockedOut.includes(c)); if (!cards.length) return; }
    const items = cards.map(c => ({ card: c, max: Math.max(1, freeCopies(c.id) || 1), n: 1 }));
    const single = items.length === 1;
    const anyMulti = items.some(it => it.max > 1);
    const ov = document.createElement('div');
    ov.className = 'ship-overlay';
    const form = document.createElement('div');
    form.className = 'ship-form';
    form.setAttribute('role', 'dialog');
    form.setAttribute('aria-label', 'Albarán de envío a VaultGrade');
    const row = (a, b, cls) => `<div class="ship-row ${cls || ''}"><span>${a}</span><b>${b}</b></div>`;
    const money = v => `$${(Number(v) || 0).toFixed(2)}`;
    const stepper = (i, it) => it.max > 1
        ? `<div class="ship-qty" data-i="${i}">
              <button type="button" class="q-btn q-minus" aria-label="Una copia menos">−</button>
              <output class="q-val" aria-live="polite">${it.n}</output>
              <button type="button" class="q-btn q-plus" aria-label="Una copia más">+</button>
              <button type="button" class="q-all" aria-label="Enviar todas las copias">Todas (${it.max})</button>
           </div>`
        : `<span class="q-one">x1</span>`;

    let body = '';
    if (single) {
        const it = items[0], c = it.card;
        const price = opts.price || cardPriceOf(c);
        body = row('Carta', `${escapeHtml(c.name)} #${escapeHtml(c.number || '')}`) +
            row('Colección', escapeHtml(c.set?.name || '')) +
            (it.max > 1 ? `<div class="ship-row ship-row-qty"><span>Copias a enviar</span>${stepper(0, it)}</div>` : '') +
            `<div class="ship-row"><span>Copias tras el envío</span><b class="js-left"></b></div>` +
            `<div class="ship-block">${row(it.max > 1 ? 'Valor por copia' : 'Valor actual', money(price))}${vgTable(c.id) ? `${row('Si sale VG 10', money(vgValAt(c.id, 10)), 'good')}${row('Si sale VG 9', money(vgValAt(c.id, 9)))}${row('Si sale VG 6', money(vgValAt(c.id, 6)), 'bad')}` : `${row('Si sale VG 10 (x10)', money(price * 10), 'good')}${row('Si sale VG 9 (x3)', money(price * 3))}${row('Si sale VG 6 o menos', money(price * 0.85), 'bad')}`}</div>`;
    } else {
        body = `<div class="ship-row"><span>Cartas</span><b>${items.length} distintas · <span class="js-copies"></span></b></div>` +
            `<div class="ship-list ship-list-qty">${items.map((it, i) => `
                <div class="ship-item"><span class="ship-item-name">${escapeHtml(it.card.name)} <i>#${escapeHtml(it.card.number || '')}</i></span>${stepper(i, it)}</div>`).join('')}</div>` +
            `<div class="ship-block"><div class="ship-row"><span>Valor actual</span><b class="js-value"></b></div><div class="ship-row good"><span>Si todas salen VG 10</span><b class="js-value10"></b></div></div>`;
    }
    form.innerHTML = `
        <div class="ship-head"><span>ALBARÁN DE ENVÍO</span><i>VG</i></div>
        ${body}
        <div class="ship-row big"><span class="js-fee-label"></span><b class="js-fee"></b></div>
        <div class="ship-actions"><button type="button" class="ship-cancel">Cancelar</button><button type="button" class="ship-send">Enviar al laboratorio</button></div>
        <span class="ship-note">${anyMulti ? 'Elige cuántas copias de cada carta quieres enviar · ' : 'Se envía 1 copia · '}la nota sale de 4 subnotas<br>Tarifa según el valor de la carta: ${gradeTiersTxt()}</span>`;
    form.querySelector('.ship-actions').before(gradeOddsBox('grade', items.length === 1 ? items[0].card : null));
    if (single) {
        const cid = items[0].card.id;
        const lb = document.createElement('div');
        lb.className = 'ship-lupa';
        const paintL = () => {
            const g = lupaFor(cid), have = casinoItems().lupas;
            lb.innerHTML = g ? `🔍 La lupa dice: <b>VG ${g >= 11 ? '10 · Black Label' : g}</b> <small>(la primera copia que mandes sacará esa nota)</small>`
                : have ? `<button type="button" class="ship-lupa-btn">🔍 Usar lupa <small>(te quedan ${have})</small></button>` : '';
            lb.hidden = !lb.innerHTML;
            lb.querySelector('.ship-lupa-btn')?.addEventListener('click', () => { useLupa(cid); sfx.play('rare'); paintL(); });
        };
        paintL();
        form.querySelector('.ship-actions').before(lb);
    }
    ov.appendChild(form);
    document.body.appendChild(ov);

    const totalN = () => items.reduce((a, it) => a + it.n, 0);
    const update = () => {
        const n = totalN(), fee = items.reduce((a, it) => a + gradeFeeCard(it.card) * it.n, 0);
        form.querySelector('.js-fee-label').textContent = n === 1 ? 'Tarifa de gradeo' : `Tarifa (${n} cartas)`;
        form.querySelector('.js-fee').textContent = money(fee);
        form.querySelectorAll('.ship-qty').forEach(q => {
            const it = items[+q.dataset.i];
            q.querySelector('.q-val').textContent = it.n;
            q.querySelector('.q-minus').disabled = it.n <= 1;
            q.querySelector('.q-plus').disabled = it.n >= it.max;
            q.querySelector('.q-all').classList.toggle('is-on', it.n === it.max);
        });
        if (single) form.querySelector('.js-left').textContent = items[0].max - items[0].n;
        else {
            const value = items.reduce((a, it) => a + cardPriceOf(it.card) * it.n, 0);
            form.querySelector('.js-copies').textContent = `${n} ${n === 1 ? 'copia' : 'copias'}`;
            form.querySelector('.js-value').textContent = money(value);
            form.querySelector('.js-value10').textContent = money(items.reduce((a, it) => a + vgMktId(it.card.id, cardPriceOf(it.card), 10) * it.n, 0));
        }
        const send = form.querySelector('.ship-send');
        const short = getInventoryData().wallet < fee;
        send.textContent = short ? `Caja insuficiente (${money(fee)})` : (n === 1 ? 'Enviar al laboratorio' : `Enviar ${n} copias`);
        send.disabled = short;
    };
    form.querySelectorAll('.ship-qty').forEach(q => {
        const it = items[+q.dataset.i];
        q.querySelector('.q-minus').onclick = () => { it.n = Math.max(1, it.n - 1); update(); };
        q.querySelector('.q-plus').onclick = () => { it.n = Math.min(it.max, it.n + 1); update(); };
        q.querySelector('.q-all').onclick = () => { it.n = it.n === it.max ? 1 : it.max; update(); };
    });
    update();

    const close = () => ov.remove();
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    form.querySelector('.ship-cancel').onclick = close;
    form.querySelector('.ship-send').onclick = () => {
        const total = items.reduce((a, it) => a + gradeFeeCard(it.card) * it.n, 0);
        if (getInventoryData().wallet < total) { showToast(`Saldo insuficiente — necesitas ${money(total)}`, 'warning', 3000); return; }
        close();
        modalOverlay.style.display = 'none';
        opts.onSend?.();
        const batch = items.flatMap(it => Array(it.n).fill(it.card));
        if (batch.length === 1) runGradeLab(batch[0]);
        else runGradeConveyor(batch);
    };
    form.querySelector('.ship-send').focus();
}

function escapeHtml(t) {
    return String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// Gradea una carta con la lógica de siempre (gradeCard) y le añade las subnotas
function gradeOne(card) {
    if (freeCopies(card.id) <= 0) return { ok: false, msg: lockedCopies(card.id) ? 'Esa carta está bloqueada' : 'No tienes esta carta' };
    const before = (getInventoryData().psa_cards || []).length;
    const lupa = lupaFor(card.id);
    let forced = lupa, forcedBlack = false;
    if (forced >= 11) { forced = 10; forcedBlack = true; }   // la lupa vio un Black Label (solo cartas con tabla VG)
    const vgT = !!vgTable(card.id);
    if (!forced && vgT) { const r = vgRollGB(card.id); forced = r.grade; forcedBlack = r.black; }
    const res = gradeCard(card, gradeFeeCard(card), forced);
    if (!res?.success) return { ok: false, msg: res?.msg || 'No se pudo gradear' };
    if (lupa) { const dl = getInventoryData(); if (dl.casino?.lupa) { delete dl.casino.lupa[card.id]; saveInventoryData(dl); } }
    const data = getInventoryData();
    const list = data.psa_cards || [];
    const idx = list.length > before ? list.length - 1 : list.findIndex(s => s.cardId === card.id && !s.subs);
    const slab = list[idx];
    const subs = forcedBlack ? makeSubs(10, { blackChance: 1 }) : vgT ? makeSubs(res.grade, { noBlack: true }) : makeSubs(res.grade);
    const black = isBlackSubs(res.grade, subs);
    if (slab) { slab.subs = subs; slab.black = black; saveInventoryData(data); }
    try { achEvent('grade', { grade: res.grade, value: slab ? slabValue(slab) : 0 }); } catch (_) {}
    return { ok: true, grade: res.grade, subs, black, idx, slab, price: slab?.basePrice ?? cardPriceOf(card), valueAfter: slab ? slabValue(slab) : undefined };
}

function sparkBurst(host, n, colors) {
    const box = document.createElement('div');
    box.className = 'lab-sparks';
    for (let i = 0; i < n; i++) {
        const sp = document.createElement('i');
        const ang = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 200;
        sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
        sp.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
        sp.style.setProperty('--d', `${0.8 + Math.random() * 0.8}s`);
        sp.style.background = colors[i % colors.length];
        box.appendChild(sp);
    }
    host.appendChild(box);
    setTimeout(() => box.remove(), 1800);
}

// ── Laboratorio: animación de una carta (gradeo o regradeo) ───────────
function runGradeLab(card, opts = {}) {
    const regrade = opts.regrade || null;      // { oldGrade, newGrade, improved, attemptsLeft }
    let result;
    if (regrade) result = { ok: true, grade: regrade.newGrade, subs: regrade.subs, price: regrade.basePrice };
    else result = gradeOne(card);
    if (!result.ok) { showToast(`❌ ${result.msg}`, 'warning'); return; }
    refreshUI();
    if (albumScreen.style.display === 'block') renderAlbum();
    const cert = opts.cert || result.slab?.certNumber || null;

    const g = result.grade;
    const img = card.images?.large || card.images?.small || '';
    const ov = document.createElement('div');
    ov.className = `psa-lab ${regrade ? 'is-regrade' : ''} st-inspect`;
    ov.innerHTML = `
        <div class="lab-box">
            <div class="lab-head"><div class="lab-steps"><span class="s1">1 · Inspección</span><span class="s2">2 · Encapsulado</span><span class="s3">3 · La nota</span></div><b class="lab-h">Inspeccionando…</b></div>
            <div class="lab-main">
            <div class="lab-scene">
                <div class="lab-slab">
                    <div class="lab-label">
                        <div class="lab-label-text"><b></b><span></span><em></em></div>
                        <div class="lab-label-grade"><small></small><strong>${regrade ? regrade.oldGrade : '?'}</strong></div>
                    </div>
                    <div class="lab-card" style="background-image:url('${img}')"></div>
                </div>
                <div class="lab-scan"></div>
                <div class="lab-lupa"><svg viewBox="0 0 150 150" aria-hidden="true"><circle cx="58" cy="58" r="46" fill="rgba(251,244,226,.22)" stroke="#2A1E14" stroke-width="7"/><circle cx="58" cy="58" r="46" fill="none" stroke="#FBF4E2" stroke-width="2" stroke-dasharray="6 9" opacity=".6"/><path d="M92 92 L136 136" stroke="#2A1E14" stroke-width="15" stroke-linecap="round"/><path d="M92 92 L136 136" stroke="#8A6D2E" stroke-width="8" stroke-linecap="round"/><path d="M34 40 Q44 26 60 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/></svg></div>
            </div>
            <div class="lab-sheet">
                <span class="lab-sheet-k">Hoja de inspección</span>
                <div class="lab-subs">${result.subs.map(s => `<div class="lab-sub"><span>${s.label}</span><b>…</b></div>`).join('')}</div>
                <div class="lab-final"><span>Nota final</span></div>
                <div class="lab-stamp" aria-hidden="true"><b></b><small></small></div>
            </div>
            </div>
            <div class="lab-result" hidden></div>
            <button type="button" class="lab-skip">saltar animación →</button>
        </div>`;
    document.body.appendChild(ov);
    const q = sel => ov.querySelector(sel);
    if (regrade) { q('.lab-steps .s1').textContent = '1 · Revisión'; q('.lab-h').textContent = 'Revisando…'; }
    q('.lab-label-text b').textContent = `${(card.set?.releaseDate || '').slice(0, 4)} ${card.set?.name || card.setName || ''}`.trim().toUpperCase();
    q('.lab-label-text span').textContent = `${card.name}${card.number ? ` #${card.number}` : ''}`.toUpperCase();
    q('.lab-label-text em').textContent = (card.rarity || '').toUpperCase();

    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const subEls = [...ov.querySelectorAll('.lab-sub')];
    let finished = false;

    const showSub = i => { subEls[i].querySelector('b').textContent = result.subs[i].value; subEls[i].classList.add('on'); };
    const black = regrade ? !!regrade.black : !!result.black;
    const headline = t => { const h = q('.lab-h'); if (h) h.textContent = t; };
    const reveal = () => {
        if (finished) return;
        finished = true;
        timers.forEach(clearTimeout);
        subEls.forEach((_, i) => showSub(i));
        ov.classList.remove('st-inspect', 'st-encase');
        ov.classList.add('st-encase', 'st-reveal', `lab-${gradeTier(g)}`);
        if (black) ov.classList.add('lab-black');
        q('.lab-label-grade strong').textContent = g;
        q('.lab-label-grade small').textContent = black ? 'BLACK LABEL' : gradeLabel(g);
        q('.lab-stamp b').textContent = `VG ${g}`;
        { const lc = q('.lab-card'); if (lc && !lc.querySelector('.vg-wear')) lc.insertAdjacentHTML('beforeend', vgWearHtml({ grade: g, subs: result.subs, certNumber: cert, black })); }
        q('.lab-stamp small').textContent = black ? 'BLACK LABEL' : gradeLabel(g);
        headline(regrade ? (black && regrade.improved ? '¡Black Label!' : regrade.improved ? '¡Ha subido de nota!' : 'Se queda igual') : black ? '¡Black Label!' : g >= 10 ? '¡Gem Mint!' : '¡Ya tiene nota!');
        q('.lab-skip').hidden = true;
        if (black) { sfx.play('epic'); sparkBurst(q('.lab-scene'), 60, ['#FFE066', '#FFCB05', '#FFFFFF', '#1A1A1A']); }
        else if (g >= 10) { sfx.play('epic'); sparkBurst(q('.lab-scene'), 40, ['#FFE066', '#FFCB05', '#FFFFFF']); }
        else if (g >= 9) { sfx.play('rare'); sparkBurst(q('.lab-scene'), 18, ['#FFFFFF', '#CFD8FF']); }
        else if (g >= 7) sfx.play('hit');
        else sfx.play('place');

        const price = result.price || 0;
        const res = q('.lab-result');
        let title;
        if (regrade) title = black && regrade.improved ? 'VG 10 · Black Label' : regrade.improved ? `¡Sube a VG ${g}!` : `Se mantiene en VG ${g}`;
        else title = black ? 'VG 10 · Black Label' : g >= 10 ? '¡VG 10!' : `VG ${g}`;
        const labSlab = cert ? (getInventoryData().psa_cards || []).find(x => x.certNumber === cert) : null;
        const labVg = !!(labSlab && vgTable(labSlab.cardId));
        const newVal = labSlab ? slabValue(labSlab) : price * (black ? BLACK_MULT : psaMult(g));
        const nRg = labSlab ? slabRegrades(labSlab) : 0;
        res.innerHTML = `
            <span class="lab-title">${title}</span>
            <span class="lab-value">valía $${price.toFixed(2)} → ahora <b>$${newVal.toFixed(2)}</b></span>
            ${black && (!regrade || regrade.improved) ? `<span class="lab-note">${labVg ? 'Las cuatro subnotas en 10: Black Label' : `Las cuatro subnotas en 10: vale ×${BLACK_MULT} en vez de ×10 · sale 1 de cada 100.000`}</span>` : ''}
            ${regrade && labSlab ? `<span class="lab-note">Regradeado ${regradeTimesTxt(nRg)}${canRegradeSlab(labSlab) ? ` · el próximo regradeo cuesta $${regradeFee(labSlab).toFixed(2)}` : ''}</span>` : ''}
            <div class="lab-actions"><button type="button" class="lab-vault"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><rect x="7" y="4" width="10" height="3"/><rect x="7.5" y="9" width="9" height="10.5" rx="1"/></svg>Ver en la Cámara</button><button type="button" class="lab-again">${regrade ? 'Cerrar' : 'Gradear otra'}</button></div>`;
        res.hidden = false;
        res.querySelector('.lab-again').onclick = () => ov.remove();

        // ¿Se puede regradear aquí mismo? (quedan intentos y no es VG 10)
        const list = getInventoryData().psa_cards || [];
        const sIdx = cert ? list.findIndex(x => x.certNumber === cert) : -1;
        const slabNow = list[sIdx];
        if (canRegradeSlab(slabNow)) {
            const nR = slabRegrades(slabNow);
            const wallet = getInventoryData().wallet;
            const rg = document.createElement('button');
            rg.type = 'button';
            rg.className = 'lab-regrade';
            const hunt = slabNow.grade >= 10;
            if (hunt) rg.classList.add('is-black-hunt');
            const rf = regradeFee(slabNow);
            rg.innerHTML = `${hunt ? '★ Buscar Black Label' : 'Regradear'} · $${rf.toFixed(2)} <small>${hunt && !vgTable(slabNow.cardId) ? '1 de cada 50.000 · ' : ''}${nR + 1}.º intento${nR ? ` · R${nR}` : ''}</small>`;
            if (wallet < rf) { rg.disabled = true; rg.innerHTML = `${hunt ? 'Buscar Black Label' : 'Regradear'} · caja insuficiente`; }
            rg.onclick = () => {
                const r = doRegrade(sIdx);
                if (!r.ok) { showToast(r.msg, 'warning'); return; }
                ov.remove();
                if (albumScreen.style.display === 'block') renderAlbum();
                runGradeLab(r.slab.cardDetails, { regrade: r.info, cert });
            };
            res.querySelector('.lab-actions').before(rg);
        }
        res.querySelector('.lab-vault').onclick = () => {
            ov.remove();
            activeAlbum = 'psa';
            viewAlbumBtn.click();
        };
    };

    // Línea de tiempo: inspección (subnotas) → encapsulado → tragaperras de la nota
    sfx.play('flip');
    result.subs.forEach((_, i) => at(600 + i * 550, () => showSub(i)));
    at(2900, () => { ov.classList.remove('st-inspect'); ov.classList.add('st-encase'); headline('Encapsulando…'); sfx.play('place'); });
    at(4100, () => {
        const strong = q('.lab-label-grade strong');
        ov.classList.add('st-roll');
        let n = 0;
        const iv = setInterval(() => { strong.textContent = 1 + Math.floor(Math.random() * 10); if (++n > 12) clearInterval(iv); }, 70);
        timers.push(iv);
    });
    at(5100, reveal);
    q('.lab-skip').onclick = reveal;
    ov.addEventListener('click', e => { if (e.target === ov && finished) ov.remove(); });
}

// ── Gradeo múltiple: cinta transportadora ─────────────────────────────
function runGradeConveyor(cards) {
    const results = cards.map(c => ({ card: c, valueBefore: cardPriceOf(c), ...gradeOne(c) })).filter(r => r.ok);
    try { achEvent('gradeBatch', { n: results.length }); } catch (_) {}
    refreshUI();
    if (albumScreen.style.display === 'block') renderAlbum();
    if (!results.length) { showToast('❌ No se pudo gradear ninguna carta', 'warning'); return; }
    showConveyor(results, {});
}

// Etiqueta de papel que cuelga de cada slab al recibir la nota
function beltTag(r) {
    return `<i class="belt-tag ${r.black ? 'is-black' : gradeTier(r.grade)}"><small>${r.black ? 'BLACK' : 'VG'}</small><b>${r.grade}</b></i>`;
}
// results: { card, grade, price (precio base), valueBefore, oldGrade?, improved?, black? }
function showConveyor(results, opts = {}) {
    const regrade = !!opts.regrade;

    const ov = document.createElement('div');
    ov.className = 'psa-belt';
    ov.innerHTML = `
        <div class="belt-head">
            <div><span class="belt-kicker">${regrade ? 'REVISIÓN VAULTGRADE · REGRADEO' : 'LABORATORIO VAULTGRADE'}</span><h2 class="belt-title"></h2></div>
            <div class="belt-chips"><span class="c10">VG 10 <b>0</b></span><span class="c9">VG 9 <b>0</b></span><span class="c8">VG 7–8 <b>0</b></span><span class="clow">≤ 6 <b>0</b></span></div>
            <button type="button" class="belt-skip">saltar al resumen →</button>
        </div>
        <div class="belt-stage"><div class="belt-track"></div><div class="belt-band"></div></div>
        <div class="belt-summary" hidden></div>`;
    document.body.appendChild(ov);
    const track = ov.querySelector('.belt-track');
    const title = ov.querySelector('.belt-title');
    const counts = { c10: 0, c9: 0, c8: 0, clow: 0 };
    let i = 0, timer = null, done = false;

    const slabEl = (r, hidden) => {
        const el = document.createElement('div');
        el.className = `belt-slab ${hidden ? '' : gradeTier(r.grade)}${!hidden && r.black ? ' is-black' : ''}${!hidden && regrade ? (r.improved ? ' is-up' : ' is-same') : ''}`;
        const shown = hidden ? (regrade ? r.oldGrade : '?') : r.grade;
        el.innerHTML = `<div class="belt-label"><span></span><b>${shown}</b></div><div class="belt-img" style="background-image:url('${r.card.images?.small || ''}')">${hidden ? '' : vgWearHtml(r)}</div>${regrade && !hidden ? `<i class="belt-delta${r.improved && r.oldGrade >= 10 ? ' is-black' : ''}">${r.improved ? (r.oldGrade >= 10 ? '★ Black Label' : `▲ ${r.oldGrade} → ${r.grade}`) : `= ${r.grade}`}</i>` : ''}${hidden || regrade ? '' : beltTag(r)}`;
        el.querySelector('.belt-label span').textContent = r.card.name.toUpperCase();
        return el;
    };
    const bump = g => {
        const k = g >= 10 ? 'c10' : g >= 9 ? 'c9' : g >= 7 ? 'c8' : 'clow';
        counts[k]++;
        ov.querySelector(`.${k} b`).textContent = counts[k];
    };
    const step = () => {
        if (done) return;
        if (i >= results.length) { setTimeout(summary, 900); return; }
        const r = results[i++];
        const noun = regrade ? (results.length === 1 ? 'slab' : 'slabs') : (results.length === 1 ? 'carta' : 'cartas');
        title.textContent = `${regrade ? 'Revisando' : 'Gradeando'} ${results.length} ${noun} · ${i} / ${results.length}`;
        const el = slabEl(r, true);
        track.appendChild(el);
        while (track.children.length > 7) track.firstElementChild.remove();
        setTimeout(() => {
            if (done) return;
            el.className = `belt-slab ${gradeTier(r.grade)}${r.black ? ' is-black' : ''} is-in${regrade ? (r.improved ? ' is-up' : ' is-same') : ''}`;
            el.querySelector('.belt-label b').textContent = r.grade;
            if (!regrade) el.insertAdjacentHTML('beforeend', beltTag(r));
            if (regrade) {
                const d = document.createElement('i');
                d.className = `belt-delta${r.improved && r.oldGrade >= 10 ? ' is-black' : ''}`;
                d.textContent = r.improved ? (r.oldGrade >= 10 ? '★ Black Label' : `▲ ${r.oldGrade} → ${r.grade}`) : `= ${r.grade}`;
                el.appendChild(d);
            }
            bump(r.grade);
            const big = regrade ? r.improved : r.grade >= 10;
            if (r.grade >= 10 && (!regrade || r.improved)) { sfx.play('epic'); sparkBurst(el, r.black ? 36 : 22, r.black ? ['#FFE066', '#FFCB05', '#FFF', '#1A1A1A'] : ['#FFE066', '#FFCB05', '#FFF']); }
            else if (regrade && r.improved) sfx.play('rare');
            else if (!regrade && r.grade >= 9) sfx.play('rare');
            else sfx.play('flip');
            el.dataset.big = big ? '1' : '';
        }, 380);
        timer = setTimeout(step, (regrade ? r.improved : r.grade >= 10) ? 1700 : 850);
    };
    const summary = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        ov.classList.add('is-done');
        ov.querySelector('.belt-skip').hidden = true;
        const ups = results.filter(r => r.improved).length;
        title.textContent = regrade
            ? `${results.length} slab${results.length === 1 ? '' : 's'} revisado${results.length === 1 ? '' : 's'} · ${ups} ${ups === 1 ? 'sube' : 'suben'} de nota`
            : `${results.length} cartas gradeadas`;
        const sorted = [...results].sort((a, b) => (regrade ? (b.improved - a.improved) : 0) || b.grade - a.grade || b.price - a.price);
        const before = results.reduce((a, r) => a + (r.valueBefore || 0), 0);
        const after = results.reduce((a, r) => a + (r.valueAfter ?? ((r.price || 0) * (r.black && r.grade >= 10 ? BLACK_MULT : psaMult(r.grade)))), 0);
        const avg = results.reduce((a, r) => a + r.grade, 0) / results.length;
        Object.keys(counts).forEach(k => { counts[k] = 0; });
        results.forEach(r => bump(r.grade));
        // Los de esta tanda que se pueden volver a mandar (no 10, no Black Label, con regradeos)
        const certs = new Set(results.map(r => r.cert ?? r.slab?.certNumber).filter(Boolean));
        const againIdxs = [];
        (getInventoryData().psa_cards || []).forEach((sl, i) => { if (sl && certs.has(sl.certNumber) && sl.grade < 10 && canRegradeSlab(sl)) againIdxs.push(i); });
        const sum = ov.querySelector('.belt-summary');
        sum.innerHTML = `
            <div class="belt-grid"></div>
            <div class="belt-foot">
                <span>Nota media <b>${avg.toFixed(1)}</b></span>
                <span>Valor <b>$${before.toFixed(2)}</b> → <b class="up">$${after.toFixed(2)}</b></span>
                <div class="belt-actions">${againIdxs.length >= 2 ? `<button type="button" class="belt-again">↻ Regradear otra vez · ${againIdxs.length} slabs · $${againIdxs.reduce((a, i) => a + regradeFee(getInventoryData().psa_cards[i]), 0).toFixed(2)}</button>` : ''}<button type="button" class="belt-vault">Ver en la Cámara</button><button type="button" class="belt-close">Cerrar</button></div>
            </div>`;
        sum.querySelector('.belt-again')?.addEventListener('click', () => { ov.remove(); executeMultiRegrade(againIdxs); });
        const grid = sum.querySelector('.belt-grid');
        sorted.forEach(r => grid.appendChild(slabEl(r, false)));
        ov.querySelector('.belt-stage').hidden = true;
        sum.hidden = false;
        sum.querySelector('.belt-close').onclick = () => ov.remove();
        sum.querySelector('.belt-vault').onclick = () => { ov.remove(); activeAlbum = 'psa'; viewAlbumBtn.click(); };
    };
    ov.querySelector('.belt-skip').onclick = summary;
    step();
}

// ── Regradeo de un slab ───────────────────────────────────────────────
function openRegradeForm(index) {
    const data = getInventoryData();
    const slab = data.psa_cards[index];
    if (!slab) return;
    const nRg = slabRegrades(slab);
    if (slab.grade >= 10 && slab.black) { showToast('Este slab ya es Black Label: no se puede mejorar', 'gold'); return; }
    const vgT = !!vgTable(slab.cardId);
    const ten = slab.grade >= 10;
    document.querySelector('.ship-overlay')?.remove();
    const ov = document.createElement('div');
    ov.className = 'ship-overlay';
    ov.innerHTML = `
        <div class="ship-form" role="dialog">
            <div class="ship-head"><span>SOLICITUD DE REGRADEO</span><i>VG</i></div>
            <div class="ship-row"><span>Carta</span><b></b></div>
            <div class="ship-row"><span>Nota actual</span><b>VG ${slab.grade}</b></div>
            <div class="ship-row"><span>Regradeos hechos</span><b>${nRg ? `${regradeTimesTxt(nRg)} · este es el ${nRg + 1}.º` : 'ninguno · este es el 1.º'}</b></div>
            <div class="ship-row"><span>Si vuelves a regradearlo</span><b>$${(regradeFee(slab) * 2).toFixed(2)} · el doble</b></div>
            <div class="ship-block">${ten
                ? `<div class="ship-row"><span>Si sale Black Label</span><b>${vgT ? `vale $${(vgValAt(slab.cardId, 10, true) || 0).toFixed(2)}` : `×${BLACK_MULT} · 1 de cada 50.000`}</b></div><div class="ship-row"><span>Si no</span><b>se queda en VG 10</b></div>`
                : `<div class="ship-row"><span>Si sube la nota</span><b>se actualiza</b></div><div class="ship-row"><span>Si no sube</span><b>se queda igual</b></div>`}</div>
            <div class="ship-row big"><span>Tarifa${ten ? ' (búsqueda Black Label)' : ''}</span><b class="js-rfee">$${regradeFee(slab).toFixed(2)}</b></div>
            ${casinoItems().tickets ? `<label class="ship-ticket"><input type="checkbox"> 🎟️ Usar ticket de regradeo <small>(te quedan ${casinoItems().tickets}) · ${regradeFeeTicket(slab) > 0 ? `paga $${regradeBaseFee(slab).toFixed(2)}, pones tú $${regradeFeeTicket(slab).toFixed(2)}` : 'gratis'}</small></label>` : ''}
            <div class="ship-actions"><button type="button" class="ship-cancel">Cancelar</button><button type="button" class="ship-send">Enviar a revisión</button></div>
        </div>`;
    ov.querySelector('.ship-row b').textContent = slab.cardDetails?.name || '';
    ov.querySelector('.ship-actions').before(gradeOddsBox(ten ? 'regrade10' : 'regrade', slab));
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
    ov.querySelector('.ship-cancel').onclick = () => ov.remove();
    const tk = ov.querySelector('.ship-ticket input');
    if (tk) tk.onchange = () => { const ft = regradeFeeTicket(slab); ov.querySelector('.js-rfee').textContent = tk.checked ? (ft > 0 ? `$${ft.toFixed(2)} (con ticket)` : 'gratis (ticket)') : `$${regradeFee(slab).toFixed(2)}`; };
    ov.querySelector('.ship-send').onclick = () => {
        const r = doRegrade(index, { ticket: !!tk?.checked });
        if (!r.ok) { showToast(r.msg, 'warning'); return; }
        ov.remove();
        modalOverlay.style.display = 'none';
        if (typeof removePSAParticles === 'function') removePSAParticles();
        runGradeLab(r.slab.cardDetails, { regrade: r.info, cert: r.slab.certNumber });
    };
}

// Cobra la tarifa, gasta un intento y tira la nota nueva (solo sube si mejora).
// Devuelve { ok, slab, info } o { ok:false, msg }.
function doRegrade(index, o = {}) {
    const d = getInventoryData();
    const s = d.psa_cards?.[index];
    if (!s) return { ok: false, msg: 'No se encuentra el slab' };
    if (s.grade >= 10 && s.black) return { ok: false, msg: 'Este slab ya es Black Label: no se puede mejorar' };
    const useTicket = !!o.ticket && (d.casino?.tickets || 0) > 0;
    const fee = useTicket ? regradeFeeTicket(s) : regradeFee(s);
    if (d.wallet < fee) return { ok: false, msg: `Caja insuficiente: necesitas $${fee.toFixed(2)}` };
    d.wallet -= fee;
    if (useTicket) d.casino.tickets -= 1;
    s.attempts = (s.attempts || 1) + 1;
    // Solo se actualiza si mejora (un VG 10 solo puede «mejorar» a Black Label)
    const { oldGrade, improved } = applyRegrade(s);
    saveInventoryData(d);
    try { achEvent('regrade', { oldGrade, newGrade: s.grade, value: (s.basePrice || 0) * slabMult(s) }); } catch (_) {}
    refreshUI();
    return { ok: true, slab: s, info: { oldGrade, newGrade: s.grade, improved, regrades: slabRegrades(s), subs: s.subs, black: !!s.black, basePrice: s.basePrice } };
}

// ── Cámara de gradeos: vitrina con baldas iluminadas ─────────────────────────
function renderVitrine(slabs, data, orderType) {
    albumGrid.innerHTML = '';
    const cab = document.createElement('div');
    cab.className = 'vitrine';
    if (!slabs.length) {
        const p = document.createElement('p');
        p.className = 'vitrine-empty';
        p.textContent = (data.psa_cards || []).length
            ? 'No hay slabs con este filtro.'
            : 'Tu vitrina está vacía. Amplía una carta del álbum y pulsa "Enviar a VaultGrade" para gradear la primera.';
        cab.appendChild(p);
        albumGrid.appendChild(cab);
        return;
    }
    const shelf = (label, cls, list) => {
        const sh = document.createElement('section');
        sh.className = `vitrine-shelf ${cls}`;
        if (label) {
            const tag = document.createElement('span');
            tag.className = 'vitrine-tag';
            tag.textContent = label;
            sh.appendChild(tag);
        }
        const row = document.createElement('div');
        row.className = 'vitrine-row';
        list.forEach(slab => {
            const idx = data.psa_cards.indexOf(slab);
            const el = createPSASlot(slab.cardDetails, slab, idx);
            el.classList.add(`vit-${gradeTier(slab.grade)}`);
            const spot = document.createElement('div');
            spot.className = 'vitrine-item';
            spot.appendChild(el);
            row.appendChild(spot);
        });
        const plank = document.createElement('div');
        plank.className = 'vitrine-plank';
        sh.append(row, plank);
        cab.appendChild(sh);
    };

    if (orderType === 'grade-desc' || orderType === 'grade-asc') {
        // Una balda por nota: cuanto más nota, más arriba (o al revés si se elige)
        const groups = [
            { key: 'g10', label: 'BALDA DE HONOR · VG 10', test: s => s.grade >= 10 },
            { key: 'g95', label: 'VG 9.5', test: s => s.grade === 9.5 },
            { key: 'g9', label: 'VG 9', test: s => s.grade === 9 },
            { key: 'g8', label: 'VG 8', test: s => s.grade === 8 },
            { key: 'g7', label: 'VG 7', test: s => s.grade === 7 },
            { key: 'glow', label: 'VG 6 O MENOS', test: s => s.grade <= 6 },
        ];
        if (orderType === 'grade-asc') groups.reverse();
        groups.forEach(gr => {
            const list = slabs.filter(gr.test).sort((a, b) => b.basePrice * slabMult(b) - a.basePrice * slabMult(a));
            if (list.length) shelf(`${gr.label} · ${list.length}`, `shelf-${gr.key}`, list);
        });
    } else {
        // Orden libre: se reparten por baldas en el orden elegido
        const per = Math.max(2, Math.floor(((albumGrid.clientWidth || 1000) - 60) / 168));
        for (let i = 0; i < slabs.length; i += per) shelf(i === 0 ? ({ 'price-desc': 'POR PRECIO', 'price-asc': 'POR PRECIO (MENOR)', recent: 'MÁS RECIENTES', roi: 'MÁS RENTABLES' }[orderType] || '') : '', 'shelf-free', slabs.slice(i, i + per));
    }
    albumGrid.appendChild(cab);
}

// ═══════════════════════════════════════════════════════════════════
//  FICHA DEL SLAB (holográfica) y CASA DE SUBASTAS
// ═══════════════════════════════════════════════════════════════════
window.openZoomPSA = function(card, slab, index) { openSlabSheet(index); };
window.handleAuctionPSA = function(index) { openAuctionCatalog(index); };

var slabEsc = null;
function closeSlabSheet() {
    document.querySelector('.slab-ov')?.remove();
    if (slabEsc) { document.removeEventListener('keydown', slabEsc); slabEsc = null; }
}

function openSlabSheet(index) {
    closeSlabSheet();
    const data = getInventoryData();
    const slab = data.psa_cards?.[index];
    if (!slab) return;
    // Los slabs antiguos no tenían subnotas: se crean una vez y se guardan
    if (!slab.subs) { slab.subs = makeSubs(slab.grade, { noBlack: true }); saveInventoryData(data); }
    const c = slab.cardDetails || {};
    const g = slab.grade;
    const tier = gradeTier(g);
    const value = slabValue(slab);
    const nRgF = slabRegrades(slab), vgF = !!vgTable(slab.cardId);
    const canRegrade = canRegradeSlab(slab);

    const ov = document.createElement('div');
    ov.className = `slab-ov slab-${tier}${slab.black ? ' is-black' : ''}`;
    ov.innerHTML = `
        <div class="slab-rays"></div>
        <div class="slab-dots"></div>
        <div class="slab-stage">
            <div class="slab-3d">
                <div class="slab-label">
                    <div class="slab-label-text"><b></b><span></span><em></em></div>
                    <div class="slab-label-grade"><small>${slab.black ? 'BLACK LABEL' : gradeLabel(g)}</small><strong>${g}</strong></div>
                </div>
                <div class="slab-window">
                    <div class="slab-card" style="background-image:url('${c.images?.large || c.images?.small || ''}')">${vgWearHtml(slab)}</div>
                    <div class="slab-holo"></div>
                    <div class="slab-sparkle"></div>
                </div>
                <div class="slab-glare"></div>
            </div>
            <span class="slab-hint">${window.matchMedia('(pointer: coarse)').matches ? 'Mantén el dedo y arrastra para girar el slab' : 'Mantén pulsado y arrastra para girar el slab'}</span>
        </div>
        <aside class="slab-panel" role="dialog" aria-label="Ficha del slab">
            <div class="slab-badges"><span class="slab-badge">VG ${g} · ${slab.black ? 'BLACK LABEL' : gradeLabel(g)}</span><span class="slab-cert">CERT #${slab.certNumber || '—'}</span></div>
            <h2 class="slab-name"></h2>
            <span class="slab-set"></span>
            <div class="slab-subs">${slab.subs.map(s => `<div class="slab-sub"><div><span>${s.label}</span><b>${s.value}</b></div><i><u style="width:${Math.round(s.value * 10)}%"></u></i></div>`).join('')}</div>
            <div class="slab-value"><span>Valor estimado <small class="slab-px-base">${vgF ? '(precio real de esta nota)' : `($${slab.basePrice.toFixed(2)} × ${slabMult(slab)})`}</small></span><b class="slab-px-val">$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b><button type="button" class="slab-px" title="Comprobar el precio del día" aria-label="Comprobar el precio del día">↻</button></div>
            <span class="slab-px-date">${slab.pxAt ? `Precio comprobado el ${new Date(slab.pxAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : 'Precio del día en que se gradeó'}</span>
            <div class="slab-regrades"><span>Regradeos</span><b>${nRgF ? `R${nRgF}` : '—'}</b><small>${slab.black ? 'Black Label, no se puede mejorar' : `${nRgF ? `regradeado ${regradeTimesTxt(nRgF)}` : 'sin regradear'} · el próximo cuesta $${regradeFee(slab).toFixed(2)}${g >= 10 ? ' · solo por el Black Label' : ''}`}</small></div>
            <button type="button" class="slab-auction" ${slab.locked ? 'disabled' : ''}>${slab.locked ? '🔒 Bloqueado · no se subasta' : 'Subastar carta'}</button>
            <button type="button" class="slab-regrade" ${canRegrade ? '' : 'disabled'}>${slab.black ? 'Regradear · ya es Black Label' : g >= 10 ? `Buscar Black Label · $${regradeFee(slab).toFixed(2)} (${nRgF + 1}.º intento)` : `Regradear · $${regradeFee(slab).toFixed(2)} (${nRgF + 1}.º intento)`}</button>
            <button type="button" class="slab-close">Cerrar</button>
        </aside>`;
    document.body.appendChild(ov);
    ov.querySelector('.slab-name').textContent = c.name || '';
    ov.querySelector('.slab-set').textContent = [c.setName || c.set?.name, c.rarity].filter(Boolean).join(' · ');
    ov.querySelector('.slab-label-text b').textContent = (c.setName || c.set?.name || '').toUpperCase();
    ov.querySelector('.slab-label-text span').textContent = `${c.name || ''}${c.number ? ` #${c.number}` : ''}`.toUpperCase();
    ov.querySelector('.slab-label-text em').textContent = `CERT ${slab.certNumber || ''}`;

    // Chispas flotando alrededor (solo 9 y 10)
    if (g >= 9) {
        const dots = ov.querySelector('.slab-dots');
        for (let i = 0; i < (g >= 10 ? 26 : 14); i++) {
            const d = document.createElement('i');
            d.style.left = `${Math.random() * 100}%`;
            d.style.top = `${Math.random() * 100}%`;
            d.style.setProperty('--s', `${3 + Math.random() * 5}px`);
            d.style.setProperty('--t', `${3 + Math.random() * 4}s`);
            d.style.animationDelay = `${-Math.random() * 6}s`;
            dots.appendChild(d);
        }
    }

    // Inclinación 3D + capa holográfica que sigue al ratón o al dedo
    const card3d = ov.querySelector('.slab-3d');
    const stage = ov.querySelector('.slab-stage');
    const move = (x, y) => {
        const r = stage.getBoundingClientRect();
        const nx = Math.min(1, Math.max(0, (x - r.left) / r.width));
        const ny = Math.min(1, Math.max(0, (y - r.top) / r.height));
        card3d.style.setProperty('--ry', `${(nx - 0.5) * 30}deg`);
        card3d.style.setProperty('--rx', `${(0.5 - ny) * 22}deg`);
        card3d.style.setProperty('--mx', `${nx * 100}%`);
        card3d.style.setProperty('--my', `${ny * 100}%`);
    };
    // Se inclina manteniendo pulsado y arrastrando (ratón o dedo); al soltar vuelve a su sitio
    void move;
    makeTiltable(card3d, (rx, ry) => {
        if (!rx && !ry) { ['--ry', '--rx', '--mx', '--my'].forEach(v => card3d.style.removeProperty(v)); return; }
        card3d.style.setProperty('--ry', `${-12 + ry}deg`);   // parte de la pose de reposo (−12°, 4°)
        card3d.style.setProperty('--rx', `${4 + rx}deg`);
        card3d.style.setProperty('--mx', `${50 + ry}%`);
        card3d.style.setProperty('--my', `${50 - rx * 1.5}%`);
    }, { maxY: 40, maxX: 25 });

    ov.addEventListener('click', e => { if (e.target === ov || e.target.classList.contains('slab-stage')) closeSlabSheet(); });
    ov.querySelector('.slab-close').onclick = closeSlabSheet;
    ov.querySelector('.slab-px').onclick = async (e) => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true; btn.classList.add('is-spin');
        const px = await refreshSlabPrice(slab, { force: true });
        btn.disabled = false; btn.classList.remove('is-spin');
        if (!(px > 0)) { showToast('No se pudo comprobar el precio ahora mismo. Se mantiene el anterior.', 'warning', 3500); return; }
        const v = px * slabMult(slab);
        ov.querySelector('.slab-px-base').textContent = vgTable(slab.cardId) ? '(precio real de esta nota)' : `($${px.toFixed(2)} × ${slabMult(slab)})`;
        ov.querySelector('.slab-px-val').textContent = `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        ov.querySelector('.slab-px-date').textContent = `Precio comprobado hoy`;
        const diff = px - slab.basePrice;
        showToast(Math.abs(diff) < 0.01 ? 'El precio sigue igual' : `Valor actualizado: $${v.toFixed(2)}`, Math.abs(diff) < 0.01 ? 'info' : 'success', 3000);
        slab.basePrice = px;
        refreshUI();
        if (albumScreen.style.display === 'block' && activeAlbum === 'psa') renderAlbum();
    };
    const lockB = document.createElement('button');
    lockB.type = 'button';
    lockB.className = `sheet-lock slab-lock${slab.locked ? ' is-on' : ''}`;
    lockB.innerHTML = `${LOCK_SVG}<span>${slab.locked ? 'Desbloquear slab' : 'Bloquear slab'}</span><small>${slab.locked ? 'volverás a poder subastarlo' : 'no se podrá subastar (regradear sí)'}</small>`;
    lockB.onclick = () => {
        const d = getInventoryData();
        const sl = d.psa_cards?.[index];
        if (!sl) return;
        if (sl.locked) delete sl.locked; else sl.locked = true;
        saveInventoryData(d);
        sfx.play('place');
        showToast(sl.locked ? '🔒 Slab bloqueado: no se podrá subastar' : '🔓 Slab desbloqueado', 'info', 2500);
        if (albumScreen.style.display === 'block') renderAlbum();
        openSlabSheet(index);
    };
    ov.querySelector('.slab-regrade').after(lockB);
    // 2.0 · ponerlo en la vitrina desde la propia ficha del slab
    const vitB = document.createElement('button');
    vitB.type = 'button';
    vitB.className = 'slab-vitrina';
    vitB.disabled = !!slab.locked;
    vitB.textContent = slab.locked ? '🔒 Bloqueado · no va a la vitrina' : '🏷️ Vender en la vitrina';
    vitB.onclick = () => { if (slab.locked) return; vitPutFrom('slab', slab.certNumber, () => closeSlabSheet()); };
    ov.querySelector('.slab-auction').after(vitB);
    ov.querySelector('.slab-auction').onclick = async () => {
        if (slab.locked) return;
        closeSlabSheet();
        // Antes de subastar se comprueba el precio del día (máx. 6 s; si no, el que hubiera)
        showToast('Comprobando el precio del día…', 'info', 2000);
        await withTimeout(refreshSlabPrice(slab, { force: true }), 6000);
        openAuctionCatalog(index);
    };
    ov.querySelector('.slab-regrade').onclick = () => { if (!canRegrade) return; closeSlabSheet(); openRegradeForm(index); };
    slabEsc = e => { if (e.key === 'Escape') closeSlabSheet(); };
    document.addEventListener('keydown', slabEsc);
    if (g >= 10) sfx.play('rare');
}

// ── Precio de las losas VG al día (TCGdex) ───────────────────────────
// El valor de una losa = precio de la carta × multiplicador de la nota. El precio de la carta
// se pone al día (sube o baja) cada pocos días, con el botón ↻ y antes de subastar.
var SLAB_PX_TTL = 3 * 24 * 60 * 60 * 1000;
function slabCardIndex() {
    const map = new Map();
    Object.keys(localStorage).forEach(k => {
        if (!k.startsWith('set_cache_')) return;
        try { (JSON.parse(localStorage.getItem(k)) || []).forEach(c => { if (c?.id) map.set(c.id, c); }); } catch (_) {}
    });
    return map;
}
function slabCardRef(slab, index = null) {
    const id = slab?.cardId;
    if (!id) return null;
    const known = (index || slabCardIndex()).get(id);
    if (known?.set) return known;
    const cd = slab.cardDetails || {};
    const cut = String(id).lastIndexOf('-');
    return { id, name: cd.name || '', number: cut > 0 ? String(id).slice(cut + 1) : '', rarity: cd.rarity, set: { id: cut > 0 ? String(id).slice(0, cut) : '', name: cd.setName || cd.set?.name || '' } };
}
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
// Devuelve el precio nuevo de la carta (o null si no se pudo). force = sin mirar la fecha
async function refreshSlabPrice(slab, { force = false, index = null } = {}) {
    if (!slab) return null;
    if (!force && slab.pxAt && Date.now() - slab.pxAt < SLAB_PX_TTL) return slab.basePrice;
    const ref = slabCardRef(slab, index);
    if (!ref?.set?.name && !ref?.set?.id) return null;
    const cached = force ? null : getCachedExternalPrice(ref.id);
    const px = cached || await fetchTcgdexPrice(ref, { force: true });
    if (!(px > 0)) return null;
    const d = getInventoryData();
    const s2 = (d.psa_cards || []).find(x => x.cardId === slab.cardId && x.certNumber === slab.certNumber);
    if (!s2) return null;
    s2.basePrice = px;
    s2.pxAt = Date.now();
    saveInventoryData(d);
    return px;
}
// Al entrar en la Cámara: pone al día las losas con precio de hace más de 3 días (en segundo plano)
let slabAutoBusy = false;
async function autoRefreshSlabs() {
    if (slabAutoBusy) return;
    try { if (Date.now() - Number(localStorage.getItem('pokesim_slab_px_ts') || 0) < 6 * 3600e3) return; } catch (_) {}
    const slabs = (getInventoryData().psa_cards || []).filter(s => !s.pxAt || Date.now() - s.pxAt >= SLAB_PX_TTL);
    if (!slabs.length) { try { localStorage.setItem('pokesim_slab_px_ts', String(Date.now())); } catch (_) {} return; }
    slabAutoBusy = true;
    const idx = slabCardIndex();
    let i = 0, changed = 0, ok = 0;
    const worker = async () => {
        while (i < slabs.length) {
            const sl = slabs[i++];
            const before = sl.basePrice;
            const px = await refreshSlabPrice(sl, { index: idx });
            if (px > 0) { ok++; if (Math.abs(px - before) >= 0.01) changed++; }
        }
    };
    try { await Promise.all(Array.from({ length: Math.min(3, slabs.length) }, worker)); } finally { slabAutoBusy = false; }
    if (ok) { try { localStorage.setItem('pokesim_slab_px_ts', String(Date.now())); } catch (_) {} }
    if (changed) {
        refreshUI();
        if (albumScreen.style.display === 'block' && activeAlbum === 'psa' && !multiSelectMode) renderAlbum();
        showToast(`Precios de la Cámara al día: ${changed} losa${changed !== 1 ? 's' : ''} con valor nuevo`, 'info', 4000);
    }
}

// ── Ficha de subasta (catálogo) ───────────────────────────────────────
var lotCounter = Math.floor(Math.random() * 80) + 10;
function openAuctionCatalog(index) {
    const data = getInventoryData();
    const slab = data.psa_cards?.[index];
    if (!slab) return;
    if (slab.locked) { showToast('🔒 Este slab está bloqueado: no se puede subastar', 'warning', 3000); return; }
    const c = slab.cardDetails || {};
    const value = slab.basePrice * slabMult(slab);
    const lot = ++lotCounter;
    const money = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    document.querySelector('.ship-overlay')?.remove();
    const ov = document.createElement('div');
    ov.className = 'ship-overlay';
    ov.innerHTML = `
        <div class="auc-catalog" role="dialog" aria-label="Ficha de subasta">
            <div class="auc-cat-side">
                <span class="auc-lot">LOTE Nº ${String(lot).padStart(3, '0')}</span>
                <div class="auc-mini ${gradeTier(slab.grade)}"><div class="auc-mini-label"><span></span><b>${slab.grade}</b></div><div class="auc-mini-img" style="background-image:url('${c.images?.small || ''}')"></div></div>
            </div>
            <div class="auc-cat-main">
                <span class="auc-house">CASA DE SUBASTAS POKEVAULT</span>
                <h2 class="auc-title"></h2>
                <div class="auc-prices"><div><span>Precio de salida</span><b>${money(value * 0.7)}</b></div><div><span>Cobras (estimación, ya sin la comisión del ${aucPct(AUC_FEE)})</span><b>${money(aucNet(value * 0.9))} – ${money(aucNet(value * 1.2))}</b></div></div>
                <div class="auc-odds">
                    <span class="auc-odds-title">CÓMO PUEDE TERMINAR</span>
                    <div class="auc-odd"><b>70 %</b><i><u style="width:70%"></u></i><span>Precio normal · cobras ${money(aucNet(value * 0.9))}–${money(aucNet(value * 1.2))}</span></div>
                    <div class="auc-odd bad"><b>25 %</b><i><u style="width:25%"></u></i><span>Por debajo · cobras ${money(aucNet(value * 0.7))}–${money(aucNet(value * 0.9))}</span></div>
                    <div class="auc-odd good"><b>5 %</b><i><u style="width:5%"></u></i><span>Guerra de pujas · cobras ~${money(aucNet(value * 2))}</span></div>
                </div>
                <span class="auc-warn">La subasta se celebra <b>esta noche</b>: mañana verás el resultado en el ticket. Al entregarla no se puede cancelar y sale de tu Cámara.</span>
                <div class="auc-actions"><button type="button" class="ship-cancel">Cancelar</button><button type="button" class="auc-start">Entregar a la casa de subastas</button></div>
            </div>
        </div>`;
    ov.querySelector('.auc-title').textContent = `${c.name || ''} · VG ${slab.grade}`;
    ov.querySelector('.auc-mini-label span').textContent = (c.name || '').toUpperCase();
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
    ov.querySelector('.ship-cancel').onclick = () => ov.remove();
    ov.querySelector('.auc-start').onclick = () => {
        ov.remove();
        if (aucConsign([index])) {
            try { sfx.play('flip'); } catch (_) {}
            try { closeSlabSheet(); } catch (_) {}
            renderAlbum();
            showToast(`🔨 ${c.name || 'Slab'} · VG ${slab.grade} entregado a la casa de subastas. La puja es esta noche: mañana verás en el ticket cuánto cobras.`, 'gold', 6000);
        }
    };
    void lot;
    ov.querySelector('.auc-start').focus();
}

// ── Casa de subastas ──────────────────────────────────────────────────
var BIDDERS = ['Coleccionista_MAD', 'KantoVault', 'RetroCards_BCN', 'PikaInvest', 'SlabHunter', 'Trainer_99', 'HoloKing', 'GemMintGuy', 'VintageVLC', 'CardShark_SEV', 'NeoCollector', 'MewtwoFan'];
var BIDDER_COLORS = ['#FFD54A', '#9CC4E4', '#E79BE0', '#7EE0A1', '#F2A65A', '#C9B8FF', '#FF9C9C', '#A6E3E9'];

function runAuction(index, lot) {
    const data = getInventoryData();
    const slab = data.psa_cards?.[index];
    if (!slab) return;
    const c = slab.cardDetails || {};
    const value = slab.basePrice * slabMult(slab);

    // Resultado (mismas probabilidades que antes)
    const roll = Math.random();
    let outcome, factor;
    if (roll < 0.05) { outcome = 'jackpot'; factor = 1.8 + Math.random() * 0.4; }
    else if (roll < 0.30) { outcome = 'bajo'; factor = 0.7 + Math.random() * 0.2; }
    else { outcome = 'normal'; factor = 0.9 + Math.random() * 0.3; }
    const finalBid = Math.round(value * factor * 100) / 100;

    // La subasta es irrevocable: se quita el slab y se cobra ya (así no se pierde si se cierra la página)
    data.psa_cards.splice(index, 1);
    data.wallet += finalBid;
    saveInventoryData(data);
    try { achEvent('auction', { amount: finalBid, jackpot: outcome === 'jackpot' }); } catch (_) {}
    refreshUI();
    if (albumScreen.style.display === 'block') renderAlbum();

    // Pujas que suben desde el precio de salida hasta el final
    const start = value * 0.7;
    const nBids = outcome === 'jackpot' ? 14 : outcome === 'bajo' ? 6 : 9;
    const nPeople = Math.min(BIDDERS.length, outcome === 'jackpot' ? 6 : outcome === 'bajo' ? 3 : 4);
    const people = [...BIDDERS].sort(() => Math.random() - 0.5).slice(0, nPeople).map((n, i) => ({ n, p: String(Math.floor(Math.random() * 40) + 1).padStart(2, '0'), c: BIDDER_COLORS[i % BIDDER_COLORS.length] }));
    const bids = [];
    let last = -1;
    for (let i = 1; i <= nBids; i++) {
        const t = i / nBids;
        const amount = i === nBids ? finalBid : start + (finalBid - start) * Math.pow(t, outcome === 'jackpot' ? 1.6 : 1) * (0.94 + Math.random() * 0.06);
        let who;
        do { who = Math.floor(Math.random() * people.length); } while (who === last && people.length > 1);
        last = who;
        bids.push({ ...people[who], amount });
    }
    const money = v => `$${(Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const ov = document.createElement('div');
    ov.className = 'auc-ov';
    ov.innerHTML = `
        <div class="auc-room">
            <div class="auc-spot"></div>
            <span class="auc-kicker">EN CURSO · LOTE Nº ${String(lot).padStart(3, '0')}</span>
            <div class="auc-slab ${gradeTier(slab.grade)}"><div class="auc-mini-label"><span></span><b>${slab.grade}</b></div><div class="auc-mini-img" style="background-image:url('${c.images?.large || c.images?.small || ''}')"></div></div>
            <div class="auc-pedestal"></div>
            <div class="auc-board">
                <div><span>PUJA ACTUAL</span><strong class="auc-current">${money(start)}</strong></div>
                <div class="auc-ring"><div><b class="auc-secs">8</b></div></div>
            </div>
            <span class="auc-call"></span>
            <div class="auc-feed"></div>
            <button type="button" class="auc-skip">Saltar al resultado</button>
        </div>`;
    ov.querySelector('.auc-slab .auc-mini-label span').textContent = (c.name || '').toUpperCase();
    document.body.appendChild(ov);

    const cur = ov.querySelector('.auc-current');
    const feed = ov.querySelector('.auc-feed');
    const ring = ov.querySelector('.auc-ring');
    const secs = ov.querySelector('.auc-secs');
    const call = ov.querySelector('.auc-call');
    const timers = [];
    let done = false;
    const DURATION = 8000;
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
        const left = Math.max(0, DURATION - (performance.now() - t0));
        ring.style.setProperty('--p', `${(left / DURATION) * 100}%`);
        secs.textContent = Math.ceil(left / 1000);
        if (left > 0 && !done) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    bids.forEach((b, i) => {
        timers.push(setTimeout(() => {
            if (done) return;
            cur.textContent = money(b.amount);
            cur.classList.remove('bump'); void cur.offsetWidth; cur.classList.add('bump');
            const row = document.createElement('div');
            row.className = 'auc-bid';
            row.innerHTML = `<span class="auc-av" style="background:${b.c}">${b.n[0]}</span><span class="auc-who"><b></b> · paleta ${b.p}</span><strong>${money(b.amount)}</strong>`;
            row.querySelector('.auc-who b').textContent = b.n;
            feed.prepend(row);
            while (feed.children.length > 5) feed.lastElementChild.remove();
            sfx.play('place');
        }, 400 + (i * (DURATION - 2200)) / nBids));
    });
    timers.push(setTimeout(() => { if (!done) call.textContent = 'A la una…'; }, DURATION - 1600));
    timers.push(setTimeout(() => { if (!done) call.textContent = 'A las dos…'; }, DURATION - 800));
    timers.push(setTimeout(() => finish(), DURATION));

    function finish() {
        if (done) return;
        done = true;
        timers.forEach(clearTimeout);
        cancelAnimationFrame(raf);
        sfx.play(outcome === 'jackpot' ? 'epic' : 'hit');
        const sold = outcome !== 'bajo';
        const factorTxt = `x${factor.toFixed(1)}`;
        const tag = outcome === 'jackpot' ? `Guerra de pujas · ${factorTxt} sobre el valor`
            : outcome === 'bajo' ? `Por debajo del valor · ${factorTxt}` : `Precio de mercado · ${factorTxt}`;
        ov.innerHTML = `
            <div class="auc-result-wrap">
                <span class="auc-kicker">RESULTADO</span>
                <div class="auc-result ${outcome}">
                    <div class="auc-stamp">${sold ? '¡ADJUDICADO!' : 'VENDIDO'}</div>
                    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true" class="auc-gavel"><rect x="10" y="14" width="30" height="16" rx="3" transform="rotate(-35 25 22)" fill="#6A4A30"/><rect x="26" y="26" width="6" height="30" rx="3" transform="rotate(-35 29 41)" fill="#8C6A44"/><rect x="34" y="52" width="24" height="6" rx="2" fill="#3B271A"/></svg>
                    <span class="auc-sold-line"></span>
                    <strong class="auc-final">${money(finalBid)}</strong>
                    <span class="auc-tag">${tag}</span>
                    <div class="auc-meta"><span>Valor estimado ${money(value)}</span><span>${nBids} pujas · ${nPeople} postores</span></div>
                    <div class="auc-actions"><button type="button" class="auc-back">Volver a la Cámara</button><button type="button" class="auc-more">Subastar otra</button></div>
                </div>
            </div>`;
        ov.querySelector('.auc-sold-line').textContent = `${c.name || ''} · VG ${slab.grade} vendido por`;
        if (outcome === 'jackpot') sparkBurst(ov.querySelector('.auc-result'), 30, ['#FFE066', '#7EE0A1', '#FFF']);
        const back = () => {
            ov.remove();
            activeAlbum = 'psa';
            if (albumScreen.style.display === 'block') renderAlbum(); else viewAlbumBtn.click();
        };
        ov.querySelector('.auc-back').onclick = back;
        ov.querySelector('.auc-more').onclick = back;
    }
    ov.querySelector('.auc-skip').onclick = finish;
}

// ═══════════════════════════════════════════════════════════════════
//  INSTALAR COMO APLICACIÓN (PWA)
// ═══════════════════════════════════════════════════════════════════
(() => {
    const btn = document.getElementById('install-btn');
    const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let deferred = null;

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
        window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(err => console.warn('SW no registrado', err)));
    }
    if (!btn || standalone()) return;

    // Chrome / Edge / Android: el navegador avisa cuando se puede instalar
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferred = e;
        btn.hidden = false;
    });
    window.addEventListener('appinstalled', () => {
        btn.hidden = true;
        deferred = null;
        showToast('📲 PokeVault instalada: ya la tienes con su icono', 'gold', 4000);
    });
    // iPhone / iPad: no hay aviso automático, se explica cómo hacerlo desde Safari
    if (isIOS) btn.hidden = false;

    btn.addEventListener('click', async () => {
        if (deferred) {
            deferred.prompt();
            const choice = await deferred.userChoice.catch(() => null);
            if (choice?.outcome === 'accepted') btn.hidden = true;
            deferred = null;
            return;
        }
        showInstallHelp(isIOS);
    });

    function showInstallHelp(ios) {
        document.querySelector('.ship-overlay')?.remove();
        const ov = document.createElement('div');
        ov.className = 'ship-overlay';
        ov.innerHTML = `
            <div class="install-sheet" role="dialog" aria-label="Instalar PokeVault">
                <img src="icons/icon-192.png" alt="" width="72" height="72">
                <h2>Instala PokeVault</h2>
                ${ios ? `<ol>
                    <li>Abre esta página en <b>Safari</b>.</li>
                    <li>Pulsa el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba).</li>
                    <li>Elige <b>"Añadir a pantalla de inicio"</b> y pulsa <b>Añadir</b>.</li>
                </ol>` : `<p>Abre el menú del navegador (⋮) y elige <b>"Instalar aplicación"</b> o <b>"Añadir a pantalla de inicio"</b>.</p>`}
                <p class="install-note">Tendrás PokeVault con su icono y a pantalla completa. En iPhone, la app instalada guarda su propia partida, separada de la de Safari.</p>
                <button type="button" class="install-ok">Entendido</button>
            </div>`;
        document.body.appendChild(ov);
        ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
        ov.querySelector('.install-ok').onclick = () => ov.remove();
    }
})();


// ═══════════════════════════════════════════════════════════════
//  TU PARTIDA — resumen y «Nueva partida»
// ═══════════════════════════════════════════════════════════════
// Solo se borra el progreso de PokeVault; las colecciones y precios
// descargados se quedan para no tener que bajarlos otra vez.
var GAME_KEYS = ['pokesim_data', 'pokesim_shop', 'pokesim_boxes', 'pokesim_last_set', 'pokesim_tour_done', 'pokesim_clients', 'pokesim_logros'];

function openGameSheet() {
    document.querySelector('.ship-overlay')?.remove();
    const d = getInventoryData() || {};
    const owned = d.owned_cards || {};
    const distinct = Object.keys(owned).filter(k => (owned[k]?.quantity || 0) > 0).length;
    const total = Object.values(owned).reduce((a, c) => a + (c?.quantity || 0), 0);
    const slabs = (d.psa_cards || []).length;
    let boxes = 0;
    try { boxes = loadBoxes().reduce((a, b) => a + (b.packs || []).filter(p => !p.opened).length, 0); } catch (_) {}
    const ov = document.createElement('div');
    ov.className = 'ship-overlay';
    ov.innerHTML = `
      <div class="game-sheet" role="dialog" aria-modal="true" aria-labelledby="game-title">
        <span class="game-tape" aria-hidden="true"></span>
        <div class="game-view" data-view="main">
          <span class="game-k">PokeVault · libro de caja</span>
          <h2 id="game-title">Tu partida</h2>
          <div class="game-cloud"></div>
          <div class="game-rows">
            <div><span>Caja</span><b>$${(d.wallet || 0).toFixed(2)}</b></div>
            <div><span>Cartas en el álbum</span><b>${total} <small>(${distinct} distintas)</small></b></div>
            <div><span>Slabs VG</span><b>${slabs}</b></div>
            ${boxes ? `<div><span>Sobres en cajas guardadas</span><b>${boxes}</b></div>` : ''}
          </div>
          <p class="game-note">Sin cuenta, la partida se guarda solo en este navegador.</p>
          <button type="button" class="game-new">Nueva partida</button>
          <button type="button" class="game-close">Cerrar</button>
          <span class="game-version">PokeVault v${APP_VERSION}</span>
        </div>
        <div class="game-view" data-view="confirm" hidden>
          <span class="game-stamp" aria-hidden="true">Sin vuelta atrás</span>
          <h2>¿Empezar de cero?</h2>
          <p>Se borrarán tu caja, todas las cartas del álbum, los ${slabs} slabs VG, las cajas guardadas y el historial de tickets. Volverás a empezar con el dinero inicial y la guía de bienvenida.</p>
          <p class="game-note">Las colecciones ya descargadas se mantienen para que cargue rápido.</p>
          <button type="button" class="game-yes">Sí, borrar y empezar de cero</button>
          <button type="button" class="game-back">No, conservar mi partida</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const sheet = ov.querySelector('.game-sheet');
    renderCloudBlock(sheet.querySelector('.game-cloud'));
    const show = v => sheet.querySelectorAll('.game-view').forEach(x => x.hidden = x.dataset.view !== v);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); document.getElementById('settings-btn')?.focus(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    sheet.querySelector('.game-close').onclick = close;
    sheet.querySelector('.game-new').onclick = () => { show('confirm'); sheet.querySelector('.game-back').focus(); };
    sheet.querySelector('.game-back').onclick = () => { show('main'); sheet.querySelector('.game-new').focus(); };
    sheet.querySelector('.game-yes').onclick = () => {
        GAME_KEYS.forEach(k => localStorage.removeItem(k));
        sessionStorage.setItem('pokesim_new_game', '1');
        location.reload();
    };
    sheet.querySelector('.game-close').focus();
}
document.getElementById('game-btn')?.addEventListener('click', openGameSheet);
if (sessionStorage.getItem('pokesim_new_game')) {
    sessionStorage.removeItem('pokesim_new_game');
    setTimeout(() => showToast('Partida nueva: ¡suerte con los sobres!', 'success', 4000), 1200);
}

// ═══════════════════════════════════════════════════════════════════
//  ABRIR x5 / x10 EN EL MOSTRADOR
//  x5  → «Mesa de reparto»: una fila por sobre, se giran solo las buenas
//  x10 → «Clasificador»: las cartas vuelan a 3 bandejas (comunes, buenas, joyas)
// ═══════════════════════════════════════════════════════════════════
var multiOpenTimers = [];
// ══ Momento God Pack (abrir 10 sobres y «abrir todos» de una caja) ══
// Se para todo: destello dorado, tocas el sobre (solo el sobre: fuera no hace nada) y sus cartas
// salen una a una como en la apertura de 5. «Seguir abriendo» devuelve el control.
function gpArtFor(setId, key) {
    const list = packArtKnown(setId);
    if (!list || !list.length) return null;
    return key != null ? list[strHash(key) % list.length] : list[Math.floor(Math.random() * list.length)];
}
function gpCardEl(it, i) {
    const c = mkEl('div', 'gp-card');
    c.style.setProperty('--r', `${((Math.random() * 6) - 3).toFixed(1)}deg`);
    const img = mkEl('span', 'gp-img');
    img.style.backgroundImage = `url('${it.card.images?.small || ''}')`;
    const tag = mkEl('span', 'gp-tag');
    tag.append(mkEl('small', null, it.card.name || ''), mkEl('b', null, money2(it.price)));
    c.append(img, tag);
    return c;
}
function godPackMoment({ items, label, setName, setId, logo, art, cost }) {
    return new Promise(resolve => {
        const sorted = [...items].sort((a, b) => a.price - b.price);   // la mejor sale la última
        const total = sorted.reduce((a, x) => a + (x.price || 0), 0);
        const ov = mkEl('div', 'gp-ov');
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'God Pack');
        const rays = mkEl('div', 'gp-rays');
        const head = mkEl('div', 'gp-head');
        head.append(mkEl('span', 'gp-kick', `${label}${setName ? ' · ' + setName : ''}`), mkEl('h2', 'gp-title', '✦ GOD PACK ✦'), mkEl('p', 'gp-sub', '¡todas las cartas son raras!'));
        // El mismo sobre que al abrir uno suelto: su portada si la tienes, o el sobre de siempre con el logo
        const packWrap = mkEl('div', 'gp-packwrap');
        const pack = mkEl('button', 'pv-pack gp-pack');
        pack.type = 'button';
        pack.setAttribute('aria-label', 'Abrir el God Pack');
        const pTop = mkEl('div', 'pv-pack-top'), pBody = mkEl('div', 'pv-pack-body');
        if (logo) { const im = mkEl('img', 'pv-pack-logo'); im.src = logo; im.alt = setName || ''; pBody.appendChild(im); }
        else pBody.appendChild(mkEl('div', 'pv-pack-name', setName || 'PokeVault'));
        pack.append(pTop, pBody);
        packWrap.appendChild(pack);
        // 2.0 · el God Pack llega cerrado con un lacre dorado: hay que romperlo
        const seal = mkEl('span', 'gp-seal');
        seal.innerHTML = '<b>GP</b>';
        packWrap.appendChild(seal);
        addPackArt(pack, setId, { forced: art, apply: url => { pack.style.setProperty('--art', `url("${url}")`); pack.classList.add('has-art'); } });
        const hint = mkEl('p', 'gp-hint', 'rompe el lacre para abrirlo');
        ov.append(rays, head, packWrap, hint);
        // Nada de cerrar por fuera ni con Escape: solo el sobre y luego «Seguir abriendo»
        ov.addEventListener('click', e => e.stopPropagation());
        const blockKeys = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); } };
        document.addEventListener('keydown', blockKeys, true);
        document.body.appendChild(ov);
        requestAnimationFrame(() => ov.classList.add('is-in'));
        sfx.play('epic');
        let opened = false;
        let sealBroken = false;
        seal.onclick = () => pack.onclick();
        pack.onclick = () => {
            if (opened) return;
            if (!sealBroken) {
                sealBroken = true;
                seal.classList.add('is-broken');
                hint.textContent = '';
                sfx.play('rare');
                setTimeout(() => { seal.remove(); pack.onclick(); }, 520);
                return;
            }
            opened = true;
            pack.classList.add('is-opening');
            hint.textContent = '';
            sfx.play('flip');
            setTimeout(() => {
                ov.classList.add('is-fan');
                packWrap.remove(); hint.remove();
                head.querySelector('.gp-sub').textContent = 'las cartas salen una a una';
                const fan = mkEl('div', 'gp-fan');
                fan.style.setProperty('--n', sorted.length);
                ov.appendChild(fan);
                const foot = mkEl('div', 'gp-foot');
                const sum = mkEl('div', 'gp-sum');
                const sumB = mkEl('b', null, money2(0));
                sum.append(mkEl('span', null, 'Este sobre'), sumB);
                const go = mkEl('button', 'gp-go', 'Seguir abriendo →');
                go.type = 'button';
                go.disabled = true;
                foot.append(sum, go);
                ov.appendChild(foot);
                let run = 0;
                sorted.forEach((it, i) => {
                    setTimeout(() => {
                        const last = i === sorted.length - 1;
                        const c = gpCardEl(it, i);
                        if (last) c.classList.add('is-best');
                        fan.appendChild(c);
                        run += it.price || 0;
                        sumB.textContent = money2(run);
                        sfx.play(last ? 'epic' : it.price >= 20 ? 'rare' : 'flip');
                        if (last) {
                            if (cost) {
                                const net = total - cost;
                                sum.appendChild(mkEl('em', net >= 0 ? 'pos' : 'neg', `(${net >= 0 ? '+' : '−'}${money2(Math.abs(net))})`));
                            }
                            setTimeout(() => { go.disabled = false; go.classList.add('is-ready'); go.focus({ preventScroll: true }); }, 500);
                        }
                    }, 350 + i * 650);
                });
                go.onclick = () => {
                    if (go.disabled) return;
                    document.removeEventListener('keydown', blockKeys, true);
                    ov.classList.add('is-out');
                    setTimeout(() => { ov.remove(); resolve(); }, 260);
                };
            }, 750);
        };
    });
}
// Ventana para volver a ver un God Pack desde el resumen
function godPackPopup({ items, label }) {
    const sorted = [...items].sort((a, b) => b.price - a.price);
    const total = sorted.reduce((a, x) => a + (x.price || 0), 0);
    const ov = mkEl('div', 'gp-pop');
    const tag = mkEl('div', 'gp-pop-tag');
    tag.append(mkEl('i', 'gp-pop-hole'), mkEl('span', 'gp-pop-k', label), mkEl('h3', null, '✦ God Pack ✦'), mkEl('p', null, 'esto es lo que traía:'));
    const grid = mkEl('div', 'gp-pop-grid');
    sorted.forEach((it, i) => grid.appendChild(gpCardEl(it, i)));
    const foot = mkEl('div', 'gp-pop-foot');
    const tot = mkEl('span', null, 'Total del sobre ');
    tot.appendChild(mkEl('b', null, money2(total)));
    const close = mkEl('button', 'gp-pop-close', 'cerrar');
    close.type = 'button';
    foot.append(tot, close);
    tag.append(grid, foot);
    ov.appendChild(tag);
    const done = () => { document.removeEventListener('keydown', onKey, true); ov.remove(); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
    document.addEventListener('keydown', onKey, true);
    ov.onclick = e => { if (e.target === ov) done(); };
    close.onclick = done;
    document.body.appendChild(ov);
}
async function gpBoxItems(box, i) {
    const cards = await ensureBoxCards(box);
    return (box.packs[i]?.ids || []).map(id => cards.get(id)).filter(Boolean).map(c => ({ card: c, price: getBestPrice(c) }));
}
async function gpBoxMoment(box, i) {
    let items = [];
    try { items = await gpBoxItems(box, i); } catch (_) {}
    if (!items.length) return;
    await godPackMoment({ items, label: `Sobre ${i + 1} de ${box.packs.length}`, setName: box.setName, setId: box.setId, logo: box.logo, art: gpArtFor(box.setId, `${box.id}-${i}`), cost: box.packCost || 0 });
}
async function gpBoxPopup(box, i) {
    let items = [];
    try { items = await gpBoxItems(box, i); } catch (_) {}
    if (items.length) godPackPopup({ items, label: `Sobre ${i + 1} de ${box.packs.length}` });
}

function renderMultiOpen(packs, ctx) {
    multiOpenTimers.forEach(clearTimeout);
    multiOpenTimers = [];
    if (autoRevealTimeout) { clearTimeout(autoRevealTimeout); autoRevealTimeout = null; }
    flipNextCard = null;
    packSessionActive = true;
    _pvLast = null;

    const { cantidad, totalCost, setName } = ctx;
    const mode = cantidad <= 5 ? 'mesa' : 'bandejas';
    const JOYA = 20, BUENA = 1;
    const tierOf = p => p >= JOYA ? 'joya' : p >= BUENA ? 'buena' : 'comun';
    const money = v => `$${(Number(v) || 0).toFixed(2)}`;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const at = (ms, fn) => { const t = setTimeout(fn, ms); multiOpenTimers.push(t); return t; };
    const all = packs.flat();
    const totalCards = all.length;
    const packValue = packs.map(p => p.reduce((a, it) => a + it.price, 0));
    const totalValue = packValue.reduce((a, b) => a + b, 0);
    let done = false, running = 0, shownCards = 0;
    const counts = { joya: 0, buena: 0, comun: 0, nuevas: 0 };
    // Solo las 3 mejores joyas del lote hacen la pausa larga con sello y sonido;
    // el resto pasa rápido (así 5 o 10 sobres no se eternizan si sale mucho bueno)
    const star = new Set([...all].filter(x => x.price >= JOYA).sort((a, b) => b.price - a.price).slice(0, 3));
    // God Packs: en 10 sobres se para la apertura al llegar a uno (en 5 ya se ven todas las cartas)
    const gods = (ctx.gods || []).map(Boolean);
    const gpShown = new Set();
    const gpLabel = pi => `Sobre ${pi + 1} de ${cantidad}`;
    const showGod = pi => { gpShown.add(pi); return godPackMoment({ items: packs[pi], label: gpLabel(pi), setName, setId: ctx.setId, logo: ctx.logo, art: gpArtFor(ctx.setId), cost: ctx.packCost || 0 }); };
    const bindGods = box => box.querySelectorAll('[data-gp]').forEach(b => { b.onclick = () => { const pi = +b.dataset.gp; godPackPopup({ items: packs[pi], label: gpLabel(pi) }); }; });

    packContainer.innerHTML = '';
    ['flexDirection', 'alignItems', 'justifyContent', 'padding', 'overflowY'].forEach(p => packContainer.style[p] = '');
    packContainer.style.display = 'flex';
    const root = el('div', `mo mo-${mode}`);
    packContainer.appendChild(root);

    // Cabecera
    const head = el('div', 'mo-head');
    const kicker = el('span', 'mo-kicker', `${mode === 'mesa' ? 'Abriendo' : 'Clasificando'} ${cantidad} sobres · ${setName || ''}`);
    head.appendChild(kicker);
    let icons = [], bar = null, barTxt = null;
    if (mode === 'mesa') {
        const ic = el('div', 'mo-packs');
        icons = packs.map((_, i) => { const d = el('span', 'mo-pack'); d.appendChild(el('i')); d.appendChild(el('small', null, String(i + 1))); ic.appendChild(d); return d; });
        head.appendChild(ic);
    } else {
        const b = el('div', 'mo-bar'); bar = el('i'); b.appendChild(bar);
        barTxt = el('span', 'mo-bar-txt', `Sobre 0 / ${cantidad}`);
        head.append(b, barTxt);
    }
    const valBox = el('span', 'mo-val');
    const valNum = el('b', null, '$0.00');
    valBox.append('Valor ', valNum, ` de ${money(totalCost)}`);
    const skip = el('button', 'mo-skip', 'Saltar al resumen');
    skip.type = 'button';
    head.append(valBox, skip);
    root.appendChild(head);

    const stage = el('div', 'mo-stage');
    root.appendChild(stage);
    const addValue = v => { running += v; valNum.textContent = money(running); valBox.classList.toggle('is-profit', running >= totalCost); };

    // Etiqueta de papel con nombre y precio (y «Nueva» si toca)
    const paperTag = (it, extra = '') => {
        const t = el('span', `mo-tag ${extra}`);
        t.style.setProperty('--rot', `${(Math.random() * 6 - 3).toFixed(1)}deg`);
        if (it.isNew) t.appendChild(el('em', 'mo-tag-new', 'Nueva'));
        t.append(el('b', null, it.card.name), el('span', `mo-tag-p ${tierOf(it.price)}`, money(it.price)));
        return t;
    };
    const cardImg = (it, cls = '') => {
        const c = el('button', `mo-card ${cls} t-${tierOf(it.price)}`);
        c.type = 'button';
        c.style.backgroundImage = `url('${it.card.images?.small || ''}')`;
        c.setAttribute('aria-label', `${it.card.name}, ${money(it.price)}${it.isNew ? ', nueva' : ''}`);
        if (it.isNew) c.appendChild(el('span', 'mo-new', 'Nueva'));
        // Mientras se abren los sobres no se puede ampliar; en el resumen sí, con su ficha
        (it._els = it._els || []).push(c);
        if (it.gone) goneStamp(c, it.gone);
        c.onclick = () => { if (done) summaryZoom(it, kind => it._els.forEach(e => e.isConnected && goneStamp(e, kind))); };
        return c;
    };
    const joyaSound = p => sfx.play(p >= 100 ? 'epic' : 'rare');

    // ── x5 · MESA DE REPARTO ────────────────────────────────────────
    function runMesa() {
        const rows = el('div', 'mo-rows');
        const side = el('aside', 'mo-cuenta');
        side.innerHTML = `<span class="mo-cuenta-k">La cuenta</span>
            <div class="mo-line"><span>Pagado</span><b>${money(totalCost)}</b></div>
            <div class="mo-line"><span>Llevas</span><b class="mo-big js-llevas">$0.00</b></div>
            <div class="mo-meter"><i class="js-meter"></i></div>
            <div class="mo-line"><span>Joyas (+$${JOYA})</span><b class="js-joya">0</b></div>
            <div class="mo-line"><span>Buenas ($${BUENA}–${JOYA})</span><b class="js-buena">0</b></div>
            <div class="mo-line"><span>Nuevas para el álbum</span><b class="js-new good">0</b></div>
            <p class="mo-hand">las comunes se quedan boca abajo para ir rápido</p>`;
        stage.append(rows, side);
        const upd = () => {
            side.querySelector('.js-llevas').textContent = money(running);
            side.querySelector('.js-meter').style.width = `${Math.min(100, running / totalCost * 100)}%`;
            side.querySelector('.js-joya').textContent = counts.joya;
            side.querySelector('.js-buena').textContent = counts.buena;
            side.querySelector('.js-new').textContent = counts.nuevas;
        };
        let t = 300;
        packs.forEach((pack, pi) => {
            const order = [...pack].sort((a, b) => a.price - b.price);
            at(t, () => {
                icons.forEach((ic, j) => { ic.classList.toggle('is-done', j < pi); ic.classList.toggle('is-now', j === pi); });
                sfx.play('flip');
                const row = el('div', 'mo-row is-now');
                rows.querySelectorAll('.mo-row').forEach(r => r.classList.remove('is-now'));
                row.appendChild(el('span', 'mo-row-k', `Sobre ${pi + 1}`));
                const cells = el('div', 'mo-cells');
                order.forEach(() => { const c = el('span', 'mo-cell'); c.appendChild(el('span', 'mo-back')); cells.appendChild(c); });
                row.appendChild(cells);
                rows.appendChild(row);
                row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            });
            t += 450;
            order.forEach((it, ci) => {
                const tier = tierOf(it.price);
                const wait = star.has(it) ? 1100 : tier === 'joya' ? 320 : tier === 'buena' ? 220 : 40;
                at(t, () => {
                    const row = rows.lastElementChild;
                    const cell = row?.querySelectorAll('.mo-cell')[ci];
                    addValue(it.price);
                    shownCards++;
                    counts[tier]++;
                    if (it.isNew) counts.nuevas++;
                    if (cell && tier !== 'comun') {
                        cell.innerHTML = '';
                        cell.classList.add('is-hit', `t-${tier}`);
                        cell.append(cardImg(it), paperTag(it, 'mo-tag-sm'));
                        if (star.has(it)) {
                            joyaSound(it.price);
                            const st = el('span', 'mo-stamp', '¡Joya!');
                            row.appendChild(st);
                            at(1400, () => st.remove());
                        } else if (it.isNew) sfx.playNew();
                    } else if (cell) cell.classList.add('is-common');
                    upd();
                });
                t += wait;
            });
            t += 350;
        });
        at(t + 300, summary);
    }

    // ── x10 · CLASIFICADOR EN BANDEJAS ───────────────────────────────
    function runBandejas() {
        const chute = el('div', 'mo-chute', 'Sobre 1');
        const flyLayer = el('div', 'mo-fly');
        const alertBox = el('div', 'mo-alert');
        alertBox.hidden = true;
        const trays = el('div', 'mo-trays');
        const mkTray = (k, title, sub) => {
            const t = el('div', `mo-tray mo-tray-${k}`);
            const h = el('div', 'mo-tray-h');
            h.append(el('span', null, title), el('small', null, sub));
            const body = el('div', 'mo-tray-b');
            t.append(h, body);
            trays.appendChild(t);
            return body;
        };
        const bComun = mkTray('comun', 'Comunes', `menos de $${BUENA}`);
        const bBuena = mkTray('buena', 'Buenas', `$${BUENA} – $${JOYA}`);
        const bJoya = mkTray('joya', 'Joyas', `más de $${JOYA}`);
        const pile = el('div', 'mo-pile');
        for (let i = 0; i < 5; i++) pile.appendChild(el('span', 'mo-back'));
        const comunN = el('b', 'mo-pile-n', '0');
        bComun.append(pile, comunN);
        const buenaGrid = el('div', 'mo-mini');
        const buenaMore = el('span', 'mo-more');
        bBuena.append(buenaGrid, buenaMore);
        const joyaRow = el('div', 'mo-gems');
        bJoya.appendChild(joyaRow);
        stage.append(chute, flyLayer, alertBox, trays);

        const MAX_MINI = 18;
        const fly = (it, target) => {
            const s = stage.getBoundingClientRect();
            const a = chute.getBoundingClientRect();
            const b = target.getBoundingClientRect();
            const f = el('span', `mo-flyer t-${tierOf(it.price)}`);
            if (tierOf(it.price) !== 'comun') f.style.backgroundImage = `url('${it.card.images?.small || ''}')`;
            const x0 = a.left - s.left + a.width / 2 - 18, y0 = a.bottom - s.top - 10;
            const x1 = b.left - s.left + b.width / 2 - 18 + (Math.random() * 40 - 20), y1 = b.top - s.top + b.height / 2 - 25;
            f.style.transform = `translate(${x0}px, ${y0}px) rotate(${Math.random() * 30 - 15}deg)`;
            flyLayer.appendChild(f);
            requestAnimationFrame(() => requestAnimationFrame(() => {
                f.style.transform = `translate(${x1}px, ${y1}px) rotate(${Math.random() * 40 - 20}deg) scale(.8)`;
                f.style.opacity = '0.2';
            }));
            setTimeout(() => f.remove(), 520);
        };
        const runFrom = (start, t) => {
        for (let pi = start; pi < packs.length; pi++) {
            const pack = packs[pi];
            if (gods[pi] && !gpShown.has(pi)) { at(t, () => showGod(pi).then(() => { if (!done) runFrom(pi, 250); })); return; }
            const order = [...pack].sort((a, b) => a.price - b.price);
            at(t, () => {
                chute.textContent = `Sobre ${pi + 1}`;
                chute.classList.remove('is-pop'); void chute.offsetWidth; chute.classList.add('is-pop');
                bar.style.width = `${(pi + 1) / cantidad * 100}%`;
                barTxt.textContent = `Sobre ${pi + 1} / ${cantidad} · ${shownCards + pack.length} cartas`;
                sfx.play('flip');
            });
            t += 250;
            order.forEach(it => {
                const tier = tierOf(it.price);
                const wait = star.has(it) ? 1300 : tier === 'joya' ? 260 : tier === 'buena' ? 110 : 45;
                at(t, () => {
                    addValue(it.price);
                    shownCards++;
                    counts[tier]++;
                    if (it.isNew) counts.nuevas++;
                    if (tier === 'comun') {
                        fly(it, bComun);
                        at(420, () => { comunN.textContent = counts.comun; });
                    } else if (tier === 'buena') {
                        fly(it, bBuena);
                        at(420, () => {
                            if (buenaGrid.children.length < MAX_MINI) buenaGrid.appendChild(cardImg(it, 'mo-mini-c'));
                            else buenaMore.textContent = `+ ${counts.buena - MAX_MINI} más`;
                        });
                    } else {
                        fly(it, bJoya);
                        if (star.has(it)) joyaSound(it.price);
                        at(420, () => {
                            const g = el('div', 'mo-gem');
                            g.append(cardImg(it), paperTag(it));
                            joyaRow.appendChild(g);
                            while (joyaRow.children.length > 3) joyaRow.firstElementChild.remove();
                        });
                        if (!star.has(it)) return;
                        alertBox.innerHTML = '';
                        const st = el('span', 'mo-stamp mo-stamp-in', '¡Joya!');
                        const txt = el('div');
                        txt.append(el('b', null, it.card.name), el('span', 'mo-alert-p', money(it.price)));
                        if (it.isNew) txt.appendChild(el('em', 'mo-tag-new', 'Nueva'));
                        alertBox.append(st, txt);
                        alertBox.hidden = false;
                        alertBox.classList.remove('is-in'); void alertBox.offsetWidth; alertBox.classList.add('is-in');
                        at(1200, () => { alertBox.hidden = true; });
                    }
                });
                t += wait;
            });
            t += 200;
        }
        at(t + 600, summary);
        };
        runFrom(0, 250);
    }

    // ── Resumen común (ticket + sello) ─────────────────────────────
    function ticketHtml() {
        const net = totalValue - totalCost;
        const ratio = totalValue / totalCost;
        const stamp = ratio >= 1.5 ? ['Gran mesa', 'good'] : ratio >= 1 ? ['Recuperado', 'good'] : ratio >= 0.6 ? ['Mesa normal', 'mid'] : ['Mala racha', 'bad'];
        const newCount = all.filter(x => x.isNew).length;
        return `
            <div class="mo-ticket-h">Ticket</div>
            <div class="mo-ticket-s">${cantidad} sobres · ${escapeHtml(setName || '')}</div>
            <div class="mo-ticket-cut"></div>
            ${mode === 'mesa' ? packValue.map((v, i) => `<div class="mo-tl"><span>Sobre ${i + 1}</span><span>${money(v)}</span></div>`).join('') + '<div class="mo-ticket-cut"></div>' : ''}
            <div class="mo-tl"><span>Pagado</span><b>${money(totalCost)}</b></div>
            <div class="mo-tl"><span>Valor</span><b>${money(totalValue)}</b></div>
            <div class="mo-tl mo-tl-net"><span>Neto</span><b class="${net >= 0 ? 'good' : 'bad'}">${net >= 0 ? '+' : '−'}${money(Math.abs(net))}</b></div>
            ${newCount ? `<div class="mo-tl-new">● ${newCount === 1 ? '1 carta nueva' : `${newCount} cartas nuevas`} para tu colección</div>` : ''}
            ${gods.some(Boolean) ? gods.map((g, pi) => g ? `<button type="button" class="mo-tl-god is-btn" data-gp="${pi}">✦ God Pack · sobre ${pi + 1} · ver cartas</button>` : '').join('') : ctx.godPacks ? `<div class="mo-tl-god">✦ ${ctx.godPacks > 1 ? ctx.godPacks + ' GOD PACKS' : 'GOD PACK'} ✦</div>` : ''}
            <span class="mo-ticket-stamp ${stamp[1]}">${stamp[0]}</span>`;
    }
    function actionsEl() {
        const box = el('div', 'mo-actions');
        const save = el('button', 'mo-btn-ghost', '← Volver a la tienda');
        save.type = 'button';
        const again = el('button', 'mo-btn', `Abrir ${cantidad} más · ${money(currentPackPrice * cantidad)}`);
        again.type = 'button';
        const best = all.reduce((a, b) => (b.price > a.price ? b : a), all[0]);
        save.onclick = () => backToShop();
        again.onclick = () => { if (!packOpenInProgress) doOpenPacks(cantidad); };
        const qs = quickSellBtn(() => all.map(it => ({ it, stamp: kind => (it._els || []).forEach(e => e.isConnected && goneStamp(e, kind)) })), { label: 'Venta rápida', cls: 'mo-btn-ghost mo-qs' });
        box.append(qs, save, again);
        return box;
    }

    function summary() {
        if (done) return;
        done = true;
        multiOpenTimers.forEach(clearTimeout);
        multiOpenTimers = [];
        packSessionActive = false;
        valNum.textContent = money(totalValue);
        valBox.classList.toggle('is-profit', totalValue >= totalCost);
        skip.hidden = true;
        icons.forEach(ic => { ic.classList.add('is-done'); ic.classList.remove('is-now'); });
        if (bar) { bar.style.width = '100%'; barTxt.textContent = `${cantidad} sobres · ${totalCards} cartas`; }
        kicker.textContent = mode === 'mesa' ? `${cantidad} sobres · ${totalCards} cartas · lo mejor de la mesa` : `${cantidad} sobres clasificados · ${totalCards} cartas`;
        root.classList.add('is-done');
        stage.innerHTML = '';
        const sorted = [...all].sort((a, b) => b.price - a.price);

        if (mode === 'mesa') {
            const top = sorted.slice(0, 5);
            const wall = el('div', 'mo-wall');
            top.forEach((it, i) => {
                const h = el('div', `mo-hang r${i}`);
                h.append(cardImg(it), el('span', 'mo-string'), paperTag(it));
                wall.appendChild(h);
            });
            const chips = el('div', 'mo-chips');
            sorted.slice(5).filter(x => x.price >= BUENA).slice(0, 6).forEach(it => chips.appendChild(el('span', 'mo-chip', `${it.card.name} ${money(it.price)}${it.isNew ? ' · nueva' : ''}`)));
            const rest = sorted.slice(5).filter(x => x.price < BUENA).length + Math.max(0, sorted.slice(5).filter(x => x.price >= BUENA).length - 6);
            if (rest) chips.appendChild(el('span', 'mo-chip', `+ ${rest} más`));
            const left = el('div', 'mo-sum-main');
            left.append(wall, chips);
            const right = el('div', 'mo-sum-side');
            const ticket = el('div', 'mo-ticket');
            ticket.innerHTML = ticketHtml();
            bindGods(ticket);
            right.append(ticket, actionsEl());
            stage.append(left, right);
        } else {
            const grp = k => all.filter(x => tierOf(x.price) === k);
            const sum = arr => arr.reduce((a, x) => a + x.price, 0);
            const cols = el('div', 'mo-sum-trays');
            const col = (k, title, arr, inner) => {
                const c = el('div', `mo-tray mo-tray-${k} is-final`);
                const h = el('div', 'mo-tray-h');
                h.append(el('span', null, `${title} · ${arr.length}`), el('b', null, money(sum(arr))));
                c.append(h, inner);
                cols.appendChild(c);
            };
            const joyas = grp('joya').sort((a, b) => b.price - a.price);
            const gemBox = el('div', 'mo-gems');
            if (joyas.length) joyas.slice(0, 4).forEach(it => { const g = el('div', 'mo-gem'); g.append(cardImg(it), paperTag(it)); gemBox.appendChild(g); });
            else gemBox.appendChild(el('span', 'mo-empty', 'Esta vez no ha salido ninguna joya'));
            if (joyas.length > 4) gemBox.appendChild(el('span', 'mo-more', `+ ${joyas.length - 4} más`));
            col('joya', 'Joyas', joyas, gemBox);
            const buenas = grp('buena').sort((a, b) => b.price - a.price);
            const mini = el('div', 'mo-mini');
            buenas.slice(0, 18).forEach(it => mini.appendChild(cardImg(it, 'mo-mini-c')));
            const bBox = el('div');
            bBox.appendChild(mini);
            if (buenas.length > 18) bBox.appendChild(el('span', 'mo-more', `+ ${buenas.length - 18} más`));
            col('buena', 'Buenas', buenas, bBox);
            const comunes = grp('comun');
            const cBox = el('div', 'mo-comun-sum');
            const pl = el('div', 'mo-pile');
            for (let i = 0; i < 4; i++) pl.appendChild(el('span', 'mo-back'));
            const cNew = comunes.filter(x => x.isNew).length;
            const txt = el('div');
            txt.append(el('b', 'mo-pile-n', String(comunes.length)), el('span', null, `comunes al álbum${cNew ? ` · ${cNew} nuevas` : ''}`));
            cBox.append(pl, txt);
            const side = el('div', 'mo-sum-side');
            const ticket = el('div', 'mo-ticket');
            ticket.innerHTML = ticketHtml();
            bindGods(ticket);
            side.append(ticket, actionsEl());
            const cw = el('div', 'mo-sum-col');
            col('comun', 'Comunes', comunes, cBox);
            cols.appendChild(side);
            stage.appendChild(cols);
        }
        sfx.play(totalValue >= totalCost ? 'hit' : 'place');
    }

    // Saltar al resumen: los God Packs que no se hayan visto se enseñan antes (no se pueden saltar)
    let skipping = false;
    skip.onclick = async () => {
        if (skipping || done) return;
        skipping = true;
        if (mode !== 'mesa') {
            multiOpenTimers.forEach(clearTimeout);
            multiOpenTimers = [];
            for (let pi = 0; pi < packs.length; pi++) if (gods[pi] && !gpShown.has(pi)) await showGod(pi);
        }
        summary();
    };
    if (mode === 'mesa') runMesa(); else runBandejas();
}

// ═══════════════════════════════════════════════════════════════
//  SONIDO — barras de volumen para efectos y música
// ═══════════════════════════════════════════════════════════════
function updateSoundUI() {
    const btn = document.getElementById('sound-btn');
    if (btn) {
        const off = sfxVol() <= 0 && musicVol() <= 0;
        btn.classList.toggle('is-muted', off);
        btn.setAttribute('aria-label', off ? 'Sonido (silenciado)' : 'Sonido');
    }
    const panel = document.querySelector('.snd-panel, .snd-inline');
    if (!panel) return;
    [['sfx', sfxVol()], ['music', musicVol()]].forEach(([k, v]) => {
        const row = panel.querySelector(`[data-k="${k}"]`);
        row.querySelector('input').value = Math.round(audioPrefs[k] * 100);
        row.querySelector('.snd-val').textContent = audioPrefs[k + 'Mute'] ? 'Silencio' : `${Math.round(audioPrefs[k] * 100)} %`;
        row.querySelector('.snd-mute').classList.toggle('is-on', !!audioPrefs[k + 'Mute'] || audioPrefs[k] === 0);
        row.querySelector('.snd-mute').setAttribute('aria-pressed', String(!!audioPrefs[k + 'Mute']));
        row.style.setProperty('--fill', `${Math.round(audioPrefs[k] * 100)}%`);
        row.classList.toggle('is-off', v <= 0);
    });
    const hint = panel.querySelector('.snd-hint');
    if (music.missing) {
        hint.hidden = false;
        hint.innerHTML = 'No hay música todavía. Añade tus canciones en <b>assets/music/</b> como <b>musica-1.mp3</b>, <b>musica-2.mp3</b>…';
    } else if (music.el && !music.el.paused) {
        hint.hidden = false;
        hint.textContent = `Sonando: pista ${music.n}`;
    } else hint.hidden = true;
}

function openSoundPanel() {
    const existing = document.querySelector('.snd-panel');
    if (existing) { existing.remove(); return; }
    const btn = document.getElementById('sound-btn');
    const p = document.createElement('div');
    p.className = 'snd-panel';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Volumen');
    const row = (k, label) => `
        <div class="snd-row" data-k="${k}">
          <div class="snd-top"><span>${label}</span><span class="snd-val"></span></div>
          <div class="snd-ctrl">
            <button type="button" class="snd-mute" aria-label="Silenciar ${label.toLowerCase()}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path class="w" d="M15.5 8.5a5 5 0 0 1 0 7"/><path class="x" d="m16 9 5 6m0-6-5 6"/></svg>
            </button>
            <input type="range" min="0" max="100" step="1" aria-label="Volumen de ${label.toLowerCase()}">
          </div>
        </div>`;
    p.innerHTML = `<span class="snd-tape" aria-hidden="true"></span><span class="snd-k">Sonido</span>
        ${row('sfx', 'Efectos')}${row('music', 'Música')}
        <p class="snd-hint" hidden></p>`;
    document.body.appendChild(p);
    // 2.0 · el botón de verdad está oculto: el panel cuelga de la pestaña «Ajustes» de la pared
    const anchor = (btn && btn.offsetParent) ? btn : (document.querySelector('.hm-settings') || btn);
    const r = anchor.getBoundingClientRect();
    p.style.top = `${Math.round(r.bottom + 10)}px`;
    p.style.right = `${Math.max(10, Math.round(window.innerWidth - r.right - 8))}px`;

    p.querySelectorAll('.snd-row').forEach(rw => {
        const k = rw.dataset.k;
        const input = rw.querySelector('input');
        input.addEventListener('input', () => {
            audioPrefs[k] = input.value / 100;
            if (audioPrefs[k] > 0) audioPrefs[k + 'Mute'] = false;
            saveAudioPrefs();
            if (k === 'music') { music.apply(); if (!music.started) music.start(); }
            updateSoundUI();
        });
        if (k === 'sfx') input.addEventListener('change', () => sfx.play('flip'));   // muestra de volumen
        rw.querySelector('.snd-mute').onclick = () => {
            audioPrefs[k + 'Mute'] = !audioPrefs[k + 'Mute'];
            if (!audioPrefs[k + 'Mute'] && audioPrefs[k] === 0) audioPrefs[k] = 0.5;
            saveAudioPrefs();
            if (k === 'music') { music.apply(); if (!music.started) music.start(); }
            updateSoundUI();
        };
    });
    updateSoundUI();
    const close = e => {
        if (e.type === 'keydown' && e.key !== 'Escape') return;
        if (e.type === 'pointerdown' && (p.contains(e.target) || btn.contains(e.target))) return;
        p.remove();
        document.removeEventListener('pointerdown', close, true);
        document.removeEventListener('keydown', close);
    };
    setTimeout(() => { document.addEventListener('pointerdown', close, true); document.addEventListener('keydown', close); }, 0);
}
document.getElementById('sound-btn')?.addEventListener('click', openSoundPanel);
updateSoundUI();

// ═══════════════════════════════════════════════════════════════
//  AJUSTES (engranaje) — reúne Tu partida, sonido, balance de la
//  sesión, la guía e instalar la app. Papel como «Tu partida».
// ═══════════════════════════════════════════════════════════════
const SET_SYNC_TXT = { ok: 'Sincronizada en la nube', busy: 'Guardando en la nube…', warn: 'Sin sincronizar ahora mismo', '': 'Sin cuenta · solo en este navegador' };
function openSettings() {
    const existing = document.querySelector('.set-panel');
    if (existing) { existing.remove(); document.getElementById('settings-btn')?.setAttribute('aria-expanded', 'false'); return; }
    document.querySelector('.snd-panel')?.remove();
    const btn = document.getElementById('settings-btn');
    const inst = document.getElementById('install-btn');
    const canInstall = !!inst && !inst.hidden;
    const sync = btn?.dataset.cloud || '';
    const p = document.createElement('div');
    p.className = 'set-panel';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Ajustes');
    const soundRow = (k, label) => `
        <div class="snd-row" data-k="${k}">
          <div class="snd-top"><span>${label}</span><span class="snd-val"></span></div>
          <div class="snd-ctrl">
            <button type="button" class="snd-mute" aria-label="Silenciar ${label.toLowerCase()}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path class="w" d="M15.5 8.5a5 5 0 0 1 0 7"/><path class="x" d="m16 9 5 6m0-6-5 6"/></svg>
            </button>
            <input type="range" min="0" max="100" step="1" aria-label="Volumen de ${label.toLowerCase()}">
          </div>
        </div>`;
    p.innerHTML = `<span class="snd-tape" aria-hidden="true"></span>
        <span class="snd-k">Ajustes</span>
        <button type="button" class="set-row set-row-game" data-cloud="${sync}">
          <span class="set-txt"><b>Tu partida</b><small class="set-sync">${SET_SYNC_TXT[sync] ?? ''}</small></span>
          <i class="set-dot" aria-hidden="true"></i><span class="set-arrow" aria-hidden="true">›</span>
        </button>
        <div class="set-sec"><span class="set-sec-k">Sonido</span><div class="snd-inline">${soundRow('sfx', 'Efectos')}${soundRow('music', 'Música')}<p class="snd-hint" hidden></p></div></div>
        <button type="button" class="set-row set-row-bal"><span class="set-txt"><b>Balance de la sesión actual</b><small>los sobres que has abierto desde que entraste</small></span><span class="set-arrow" aria-hidden="true">›</span></button>
        <button type="button" class="set-row set-row-news"><span class="set-txt"><b>Novedades</b><small>todo lo que ha cambiado en cada versión</small></span><span class="set-arrow" aria-hidden="true">›</span></button>
        <button type="button" class="set-row set-row-tour"><span class="set-txt"><b>Ver de nuevo el tutorial</b></span><span class="set-arrow" aria-hidden="true">›</span></button>
        ${canInstall ? `<button type="button" class="set-row set-row-inst"><span class="set-txt"><b>Instalar aplicación</b><small>con su icono y a pantalla completa</small></span><span class="set-arrow" aria-hidden="true">›</span></button>` : ''}
        <span class="set-ver">PokeVault v${APP_VERSION}</span>`;
    document.body.appendChild(p);
    const anchor = (btn && btn.offsetParent) ? btn : (document.querySelector('.hm-settings') || btn);
    const r = anchor.getBoundingClientRect();
    p.style.top = `${Math.round(r.bottom + 10)}px`;
    p.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right - 8))}px`;
    p.style.maxHeight = `calc(100vh - ${Math.round(r.bottom + 20)}px)`;

    // Volumen (las mismas barras que tenía el botón de sonido)
    p.querySelectorAll('.snd-row').forEach(rw => {
        const k = rw.dataset.k;
        const input = rw.querySelector('input');
        input.addEventListener('input', () => {
            audioPrefs[k] = input.value / 100;
            if (audioPrefs[k] > 0) audioPrefs[k + 'Mute'] = false;
            saveAudioPrefs();
            if (k === 'music') { music.apply(); if (!music.started) music.start(); }
            updateSoundUI();
        });
        if (k === 'sfx') input.addEventListener('change', () => sfx.play('flip'));
        rw.querySelector('.snd-mute').onclick = () => {
            audioPrefs[k + 'Mute'] = !audioPrefs[k + 'Mute'];
            if (!audioPrefs[k + 'Mute'] && audioPrefs[k] === 0) audioPrefs[k] = 0.5;
            saveAudioPrefs();
            if (k === 'music') { music.apply(); if (!music.started) music.start(); }
            updateSoundUI();
        };
    });
    updateSoundUI();

    btn.setAttribute('aria-expanded', 'true');
    const close = () => {
        p.remove();
        btn.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', onKey);
    };
    const outside = e => { if (!p.contains(e.target) && !btn.contains(e.target) && !e.target.closest?.('.hm-settings')) close(); };
    const onKey = e => { if (e.key === 'Escape') { close(); btn.focus(); } };
    setTimeout(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', onKey); }, 0);
    p.querySelector('.set-row-game').onclick = () => { close(); openGameSheet(); };
    p.querySelector('.set-row-bal').onclick = () => { close(); showPackHistory(); };
    p.querySelector('.set-row-tour').onclick = () => { close(); startTour(); };
    p.querySelector('.set-row-news').onclick = () => { close(); openChangelog(); };
    p.querySelector('.set-row-inst')?.addEventListener('click', () => { close(); inst.click(); });
}
document.getElementById('settings-btn')?.addEventListener('click', openSettings);

// ═══════════════════════════════════════════════════════════════════
//  VENTANILLA — clientes que vienen a comprar o a vender cartas
//  Tablón con todos → «Atender» abre la ventanilla con ese cliente
//  Sprites: assets/clients/cliente-01.png, cliente-02.png… (si no hay, monigote pixel art)
// ═══════════════════════════════════════════════════════════════════
var CL_KEY = 'pokesim_clients';
var CL_FAME = [0, 60, 180, 400, 750, 1250, 2000];   // 1.91: más caro llegar arriba
// ── Fama equilibrada (1.91) ──
// Lo que quita fama (en el nivel 1). Cuanto más famosa es tu tienda, más duelen los fallos:
// los castigos se multiplican ×1 en el nivel 1 hasta ×2 en el nivel máximo.
var FAME_PEN = { rechazar: -3, noLaTengo: -2, seVa: -5, ofendido: -8, espera: -5, encargoMenor: -4, encargoEspecial: -1, rechazarEncargo: -2 };
function famePen(key) {
    const base = FAME_PEN[key] || 0;
    let lvl = 1; try { lvl = clLevel(clLoad().xp || 0); } catch (_) {}
    return Math.round(base * (1 + (lvl - 1) / Math.max(1, CL_FAME.length - 1)));
}
var CL_HAGGLE = { facil: 0.75, normal: 0.5, duro: 0.3 };      // probabilidad de que acepte el regateo
var CL_STEP = { facil: 0.15, normal: 0.12, duro: 0.10 };       // cuánto mueve el precio si acepta
// Precio de partida según el carácter: el que vende pide mercado o más; el que compra ofrece algo menos
var CL_SELL_ASK = { facil: [1.00, 1.05], normal: [1.03, 1.10], duro: [1.08, 1.18] };    // × mercado
var CL_BUY_OFFER = { facil: [-0.05, 0], normal: [-0.10, -0.03], duro: [-0.15, -0.08] }; // + sobre mercado
// Las cartas caras son raras en la ventanilla
function clWeight(p) { return p <= 20 ? 1 : p <= 100 ? 0.5 : p <= 500 ? 1 / 7 : 1 / 30; }
function clPickW(list) {
    const tot = list.reduce((a, x) => a + clWeight(x.p), 0);
    let r = Math.random() * tot;
    for (const x of list) { r -= clWeight(x.p); if (r <= 0) return x; }
    return list[list.length - 1];
}
var clView = { mode: 'tablon', id: null, flash: null };
var clTimer = null;

function clRand(a, b) { return a + Math.random() * (b - a); }
function clPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function clLoad() {
    let st = null;
    try { st = JSON.parse(localStorage.getItem(CL_KEY) || 'null'); } catch (_) {}
    return st || { list: [], nextAt: 0, xp: 0, served: 0, lost: 0, seq: 1, seeded: false };
}
function clSave(st) { try { localStorage.setItem(CL_KEY, JSON.stringify(st)); } catch (_) {} }
function clLevel(xp) { let l = 1; CL_FAME.forEach((t, i) => { if (xp >= t) l = i + 1; }); return Math.min(l, CL_FAME.length); }
function clMax(st) { return Math.min(6, 3 + Math.floor((clLevel(st.xp) - 1) / 2)); }
function clFmt(ms) {
    ms = Math.max(0, ms);
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    if (m >= 60) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
// Solo cuentan las cartas del álbum (los slabs VG nunca entran en la ventanilla)
function clOwned(id) { return getInventoryData().owned_cards?.[id]?.quantity || 0; }
function clSellable(id) { return freeCopies(id); }
function clSnap(c) { return { id: c.id, name: c.name, rarity: c.rarity, images: c.images, set: { name: c.set?.name || '' }, number: c.number }; }

// ── Personajes por grupo (el nombre del PNG dice el grupo: chico-01.png, senora-02.png…)
var CL_GROUPS = {
    chico:  [['Leo', 'estudiante · colecciona fantasmas', 'facil'], ['Hugo', 'streamer', 'facil'], ['Carlos', 'Negociador experto', 'duro'], ['Nico', 'repartidor', 'facil'], ['Iker', 'jugador de torneos', 'normal'], ['Óscar', 'youtuber de aperturas', 'normal'], ['Rober', 'camionero', 'normal'], ['Javi', 'informático', 'normal'], ['Samuel', 'coleccionista de holos', 'normal'], ['Pablo', 'padre de un fan', 'facil'], ['Bruno', 'mercader de cartas', 'duro'], ['Dani', 'barista', 'facil'], ['Álex', 'estudiante de diseño', 'facil'], ['Sergio', 'revendedor', 'duro'], ['Marcos', 'dueño de un bar', 'normal'], ['Adrián', 'bróker de bolsa', 'duro'], ['Álvaro', 'entrenador personal', 'facil'], ['Diego', 'tasador de subastas', 'duro'], ['Mario', 'técnico de sonido', 'facil'], ['David', 'abogado mercantil', 'duro'], ['Javier', 'coleccionista de primera edición', 'duro'], ['Rubén', 'mecánico de coches', 'normal'], ['Raúl', 'fotógrafo deportivo', 'facil'], ['Iván', 'especulador de mercado', 'duro'], ['Jorge', 'profesor de historia', 'normal'], ['Alberto', 'gestor financiero', 'duro'], ['Miguel', 'panadero artesanal', 'facil'], ['Andrés', 'dueño de tienda de cómics', 'duro'], ['Víctor', 'desarrollador de videojuegos', 'normal'], ['Gonzalo', 'árbitro de torneos', 'normal'], ['Fernando', 'comercial de ventas', 'duro'], ['Borja', 'comprador impulsivo tras cobrar', 'facil'], ['Guillermo', 'coleccionista de tipo fantasma', 'normal'], ['Cristian', 'cocinero de restaurante', 'facil'], ['Héctor', 'analista de datos', 'duro'], ['Darío', 'ilustrador freelance', 'facil'], ['Gabriel', 'arquitecto', 'normal'], ['Eduardo', 'cazador de gangas online', 'duro'], ['Mateo', 'músico callejero', 'facil'], ['Lucas', 'coleccionista completista', 'normal'], ['Rodrigo', 'ejecutivo de cuentas', 'duro'], ['César', 'entrenador de boxeo', 'normal'], ['Jaime', 'médico de urgencias', 'facil'], ['Ismael', 'restaurador de consolas retro', 'normal'], ['Joel', 'tatuador', 'normal'], ['Unai', 'bombero', 'facil'], ['Aitor', 'coleccionista de cartas japonesas', 'duro'], ['Santi', 'busca regalo de aniversario', 'facil']],
    chica:  [['Marta', 'inversora', 'duro'], ['Lucía', 'ilustradora', 'facil'], ['Carla', 'cosplayer', 'normal'], ['Inés', 'veterinaria', 'facil'], ['Elena', 'fotógrafa', 'facil'], ['Rocío', 'enfermera de noche', 'facil'], ['Valeria', 'organiza torneos', 'normal'], ['Bea', 'dueña de una tienda rival', 'duro'], ['Yuki', 'estudiante de intercambio', 'facil'], ['Sara', 'streamer', 'normal'], ['Nerea', 'abogada', 'duro'], ['Paula', 'coleccionista de holos', 'normal'], ['Irene', 'profesora de inglés', 'normal'], ['La Rubia', 'revendedora', 'duro'], ['Laura', 'diseñadora gráfica', 'facil'], ['Ana', 'contable y auditora', 'duro'], ['Claudia', 'jugadora competitiva', 'duro'], ['Patricia', 'arquitecta', 'normal'], ['Natalia', 'periodista de videojuegos', 'normal'], ['Andrea', 'barista de cafetería', 'facil'], ['Cristina', 'programadora indie', 'normal'], ['Alba', 'tatuadora', 'normal'], ['Sandra', 'directora de marketing', 'duro'], ['Marina', 'bióloga marina', 'facil'], ['Silvia', 'gerente de logística', 'duro'], ['Raquel', 'librera', 'facil'], ['Mónica', 'ejecutiva de ventas', 'duro'], ['Sofía', 'creadora de contenido', 'normal'], ['Noelia', 'fisioterapeuta', 'facil'], ['Lorena', 'coleccionista de ediciones japonesas', 'duro'], ['Miriam', 'chef pastelera', 'facil'], ['Celia', 'analista financiera', 'duro'], ['Diana', 'restauradora de cómics', 'normal'], ['Esther', 'farmacéutica', 'normal'], ['Gema', 'compradora impulsiva', 'facil'], ['Verónica', 'especialista en subastas online', 'duro'], ['Olga', 'traductora freelance', 'normal'], ['Teresa', 'entrenadora personal', 'facil'], ['Lidia', 'agente inmobiliaria', 'duro'], ['Alicia', 'encargada de museo', 'normal'], ['Clara', 'ingeniera de software', 'normal'], ['Nuria', 'busca completar su colección', 'normal'], ['Begoña', 'economista', 'duro'], ['Ainhoa', 'diseñadora de moda', 'normal'], ['Mireia', 'camarera de coctelería', 'facil'], ['Carolina', 'perito tasadora', 'duro'], ['Eva', 'guionista', 'facil'], ['Sonia', 'cazadora de gangas en mercadillos', 'duro']],
    senor:  [['Don Anselmo', 'anticuario', 'duro'], ['El Tasador', 'compra y vende lotes', 'duro'], ['Tomás', 'profesor de mates jubilado', 'normal'], ['Gonzalo', 'tasador de seguros', 'duro'], ['Paco', 'el del quiosco', 'normal'], ['El Gallego', 'feriante', 'duro'], ['Don Julián', 'coleccionista de toda la vida', 'normal'], ['Abuelo Manolo', 'regalo para su nieto', 'facil'], ['Ramón', 'taxista', 'normal'], ['Don Ernesto', 'banquero jubilado', 'duro'], ['Abuelo Pepe', 'quiere consentir a su nieta', 'facil'], ['Eusebio', 'relojero del barrio', 'duro'], ['Fermín', 'pescador aficionado', 'facil'], ['Don Gregorio', 'juez retirado', 'duro'], ['Mariano', 'dueño del bar de la esquina', 'normal'], ['Aureliano', 'coleccionista de sellos antiguos', 'normal'], ['Abuelo Jacinto', 'no mira el precio si es para sus nietos', 'facil'], ['Don Rogelio', 'subastador veterano', 'duro'], ['Cándido', 'jardinero jubilado', 'facil'], ['Teodoro', 'contable retirado', 'duro'], ['Agustín', 'aficionado a los trenes en miniatura', 'normal'], ['Don Hilario', 'exdirector de sucursal', 'duro'], ['Benito', 'reparador de radios viejas', 'normal'], ['Abuelo Vicente', 'viene a buscar un capricho', 'facil'], ['Rufino', 'chatarrero experto en gangas', 'duro'], ['Satur', 'el del estanco', 'normal'], ['Don Cipriano', 'notario jubilado', 'duro'], ['Eugenio', 'carpintero retirado', 'normal'], ['Abuelo Eugenio', 'paga siempre con billetes grandes', 'facil'], ['Baldomero', 'vendedor ambulante veterano', 'duro'], ['Amadeo', 'coleccionista de monedas romanas', 'normal'], ['Don Fermín', 'inversor de bolsa', 'duro'], ['Celestino', 'sereno jubilado', 'facil'], ['Florentino', 'constructor retirado', 'duro'], ['Modesto', 'bibliotecario jubilado', 'normal'], ['Abuelo Sebastián', 'busca algo brillante para su nieto', 'facil'], ['Don Narciso', 'marchante de arte', 'duro'], ['Dionisio', 'panadero del barrio', 'facil'], ['Genaro', 'mecánico retirado', 'normal'], ['Leandro', 'comerciante de toda la vida', 'duro'], ['Abuelo Lorenzo', 'siempre deja propina', 'facil'], ['Don Casimiro', 'inspector de hacienda jubilado', 'duro'], ['Anastasio', 'coleccionista de relojes de bolsillo', 'normal'], ['Basilio', 'guardabosques retirado', 'facil'], ['Severiano', 'prestamista veterano', 'duro'], ['Paulino', 'aficionado al dominó', 'normal'], ['Abuelo Toribio', 'acompaña a su nieto de compras', 'facil'], ['Don Patricio', 'experto en ediciones primeras', 'duro']],
    senora: [['Doña Remedios', 'coleccionista jubilada', 'normal'], ['Abuela Pili', 'regalo para su nieto', 'facil'], ['Sra. Kimura', 'viajera', 'normal'], ['Doña Carmen', 'dueña de una mercería', 'duro'], ['Maruja', 'vecina del barrio', 'facil'], ['Doña Elvira', 'anticuaria', 'duro'], ['Concha', 'busca algo bonito para su nieta', 'facil'], ['Doña Angustias', 'regatea hasta el último céntimo', 'duro'], ['Paquita', 'viene de hacer la compra', 'facil'], ['Doña Dolores', 'experta en porcelana antigua', 'duro'], ['Rosario', 'colecciona dedales del mundo', 'normal'], ['Abuela Luisa', 'no entiende de precios pero es generosa', 'facil'], ['Doña Purificación', 'revisa todo con lupa', 'duro'], ['Teresa', 'busca un detalle de cumpleaños', 'facil'], ['Sra. Rossi', 'turista italiana', 'normal'], ['Doña Consuelo', 'exdirectora de colegio', 'duro'], ['Puri', 'aficionada al bingo', 'normal'], ['Encarna', 'trae dulces caseros', 'facil'], ['Doña Concepción', 'tasa joyas y relojes', 'duro'], ['Loli', 'colecciona postales antiguas', 'normal'], ['Abuela Josefina', 'quiere sorprender a sus bisnietos', 'facil'], ['Doña Mercedes', 'viuda de un coleccionista', 'duro'], ['Antonia', 'amiga de la vecina', 'facil'], ['Doña Soledad', 'desconfía de las ofertas', 'duro'], ['Pepita', 'busca recuerdos de su juventud', 'normal'], ['Sra. Dubois', 'coleccionista francesa', 'duro'], ['Manolita', 'le gustan las cosas brillantes', 'facil'], ['Doña Eulalia', 'archivera jubilada', 'normal'], ['Fina', 'viene recomendada por su hija', 'facil'], ['Doña Virtudes', 'comparadora profesional de precios', 'duro'], ['Amparo', 'colecciona abanicos', 'normal'], ['Abuela Margarita', 'paga siempre en efectivo y sin mirar', 'facil'], ['Doña Asunción', 'presidenta de la comunidad', 'duro'], ['Cati', 'busca cartas de animales monos', 'facil'], ['Doña Matilde', 'restauradora de arte', 'duro'], ['Isabel', 'aficionada a los mercadillos', 'normal'], ['Trini', 'quiere un regalo de Reyes adelantado', 'facil'], ['Doña Esperanza', 'sabe el valor real de cada pieza', 'duro'], ['Milagros', 'colecciona sellos y monedas', 'normal'], ['Abuela Rosa', 'viene acompañada de su nieta', 'facil'], ['Doña Leonor', 'historiadora jubilada', 'normal'], ['Juani', 'le encanta charlar y comprar algo', 'facil'], ['Doña Victoria', 'negociadora implacable', 'duro'], ['Sagrario', 'colecciona cajitas de música', 'normal'], ['Nati', 'busca algo barato para un sorteo', 'normal'], ['Doña Brígida', 'exige descuento de jubilada', 'duro'], ['Charo', 'simpatizante de los dragones', 'facil'], ['Doña Aurelia', 'inversora en objetos raros', 'duro']],
    nino:   [['Mateo', 'niño con su paga', 'facil'], ['Lucas', 'fan de los dragones', 'facil'], ['Pablito', 'va con su padre', 'facil'], ['Hugo', 'fan de Pikachu', 'facil'], ['Leo', 'colecciona cartas de Charizard', 'normal'], ['Daniel', 'le encantan los dinosaurios', 'facil'], ['Alejandro', 'busca ofertas en el recreo', 'duro'], ['Manuel', 'trae monedas de chocolate y céntimos', 'facil'], ['Adrián', 'sabe el precio de todo', 'duro'], ['Álvaro', 'colecciona cromos de fútbol', 'normal'], ['David', 'le gustan los coches de carreras', 'facil'], ['Mario', 'viene a cambiar repetidas', 'normal'], ['Enzo', 'fan de los robots gigantes', 'facil'], ['Diego', 'regatea como un profesional', 'duro'], ['Marcos', 'busca regalos para su mejor amigo', 'facil'], ['Izan', 'colecciona cartas brillantes', 'normal'], ['Javier', 'viene con su hermano mayor', 'normal'], ['Bruno', 'le gustan los insectos', 'facil'], ['Oliver', 'ahorra desde hace meses', 'normal'], ['Thiago', 'fan de los superhéroes', 'facil'], ['Nicolás', 'solo quiere ediciones limitadas', 'duro'], ['Gonzalo', 'colecciona chapas de refresco', 'facil'], ['Marc', 'mira los precios en internet', 'duro'], ['Gabriel', 'le encantan los trenes', 'facil'], ['Samuel', 'busca completar su álbum', 'normal'], ['Álex', 'no suelta ni un céntimo de más', 'duro'], ['Héctor', 'fan de los monstruos de bolsillo', 'facil'], ['Darío', 'trae una lista escrita a mano', 'normal'], ['Jorge', 'le gustan los piratas', 'facil'], ['Rubén', 'negocia por encargo de su primo', 'duro'], ['Carlos', 'colecciona tazos antiguos', 'normal'], ['Eric', 'le encantan los cohetes espaciales', 'facil'], ['Antonio', 'viene con su abuelo', 'facil'], ['Víctor', 'compara precios en tres tiendas', 'duro'], ['Pol', 'colecciona canicas de cristal', 'facil'], ['Gael', 'busca cartas de tipo fuego', 'normal'], ['Sergio', 'le gustan los videojuegos retro', 'normal'], ['Unai', 'trae su hucha recién abierta', 'facil'], ['Iker', 'pide descuento por comprar dos', 'duro'], ['Rodrigo', 'fan de los caballeros medievales', 'facil'], ['Jaime', 'colecciona figuras de acción', 'normal'], ['Biel', 'le gustan los tiburones', 'facil'], ['Aitor', 'revisa cada esquina de la carta', 'duro'], ['Martín', 'busca algo barato pero genial', 'normal'], ['Guillermo', 'fan de los fantasmas', 'facil'], ['Cristian', 'colecciona llaveros de juegos', 'facil'], ['Óscar', 'sabe distinguir cartas falsas', 'duro'], ['Raúl', 'le encantan los aviones', 'facil']],
    nina:   [['Martina', 'niña con su paga', 'facil'],['Chloe', 'coleciona peluches', 'facil'], ['Carla', 'coleciona hojas', 'facil'], ['Sofía', 'fan de las Eevee', 'facil'], ['Alba', 'va con su madre', 'facil'], ['Lucía', 'colecciona brillantes', 'facil'], ['Valeria', 'dibuja cómics', 'facil'], ['Paula', 'busca cromos raros', 'facil'], ['Daniela', 'colecciona pegatinas', 'facil'], ['Emma', 'le encantan los dinosaurios', 'facil'], ['Julia', 'hace pulseras de hilos', 'facil'], ['Noa', 'trae monedas sueltas', 'facil'], ['Carmen', 'colecciona gomas de borrar', 'facil'], ['Sara', 'fan de los unicornios', 'facil'], ['Alma', 'busca regalos para su hermana', 'facil'], ['Vega', 'colecciona piedras bonitas', 'facil'], ['Lara', 'le gustan los gatos', 'facil'], ['Mía', 'ahorra para un juguete', 'facil'], ['Irene', 'colecciona chapas', 'facil'], ['Elena', 'fan de los juegos de mesa', 'facil'], ['Olivia', 'busca cosas brillantes', 'facil'], ['Triana', 'colecciona llaveros', 'facil'], ['Abril', 'le encanta pintar', 'facil'], ['Candela', 'viene con su abuela', 'facil'], ['Nora', 'colecciona conchas de mar', 'facil'], ['Lola', 'trae una hucha de cerdito', 'facil'], ['Jimena', 'le gustan los perros salchicha', 'facil'], ['Vera', 'colecciona lápices de colores', 'facil'], ['Aitana', 'busca cartas de Pikachu', 'facil'], ['Claudia', 'hace figuras de plastilina', 'facil'], ['Celia', 'le encantan las mariposas', 'facil'], ['Adriana', 'colecciona postales', 'facil'], ['Inés', 'viene con su hermano mayor', 'facil'], ['Ana', 'le gustan los cuentos de hadas', 'facil'], ['Marta', 'colecciona canicas', 'facil'], ['Laia', 'busca cosas de color rosa', 'facil'], ['Rocío', 'le encanta cantar', 'facil'], ['Natalia', 'colecciona sellos viejos', 'facil'], ['Blanca', 'hace papiroflexia', 'facil'], ['Eva', 'le gustan los conejos', 'facil'], ['Clara', 'colecciona marcapáginas', 'facil'], ['Nerea', 'trae su mochila favorita', 'facil'], ['Ariadna', 'fan de las estrellas', 'facil'], ['Elsa', 'colecciona botones de colores', 'facil'], ['Helena', 'le gustan los puzles', 'facil'], ['Leire', 'busca un regalo de cumpleaños', 'facil'], ['Miriam', 'colecciona plumas de aves', 'facil'], ['Zoe', 'le encantan los dragones', 'facil']]
};
var CL_ALL = Object.values(CL_GROUPS).flat();
// Oficios que se reconocen en el nombre del archivo (opción 2): masculino / femenino y carácter
var CL_JOBS = {
    policia: ['policía fuera de servicio', 'policía fuera de servicio', 'duro'], medico: ['médico', 'médica', 'normal'],
    entrenador: ['entrenador Pokémon', 'entrenadora Pokémon', 'normal'], entrenadora: ['entrenador Pokémon', 'entrenadora Pokémon', 'normal'],
    profesor: ['profesor', 'profesora', 'normal'], enfermero: ['enfermero', 'enfermera', 'facil'], bombero: ['bombero', 'bombera', 'normal'],
    cocinero: ['cocinero', 'cocinera', 'facil'], camionero: ['camionero', 'camionera', 'normal'], abogado: ['abogado', 'abogada', 'duro'],
    cientifico: ['científico', 'científica', 'normal'], detective: ['detective', 'detective', 'duro'], pirata: ['pirata', 'pirata', 'duro'],
    cartero: ['cartero', 'cartera', 'facil'], granjero: ['granjero', 'granjera', 'facil'], mecanico: ['mecánico', 'mecánica', 'normal'],
    mercader: ['mercader de cartas', 'mercader de cartas', 'duro'], streamer: ['streamer', 'streamer', 'facil'], youtuber: ['youtuber', 'youtuber', 'normal'],
    estudiante: ['estudiante', 'estudiante', 'facil'], militar: ['militar de permiso', 'militar de permiso', 'duro'], monja: ['monja', 'monja', 'facil'],
    cura: ['cura del barrio', 'cura del barrio', 'facil'], futbolista: ['futbolista', 'futbolista', 'normal'], artista: ['artista', 'artista', 'facil']
};
var CL_GROUP_KEYS = ['chico', 'chica', 'senor', 'senora', 'nino', 'nina'];
var CL_FEM = { chica: 1, senora: 1, nina: 1 };
var CL_LOOKS_KEY = 'pokesim_clooks_v1';
var clLooks = (() => { try { const v = JSON.parse(localStorage.getItem('pokesim_clooks_v1') || 'null'); return Array.isArray(v) && v.length ? v : null; } catch (_) { return null; } })();   // imágenes encontradas: [{src, group, name?, job?, pers?}]
var clLooksPromise = null;

// Busca las imágenes: grupo-01.png, grupo-02.png… (hasta el primer hueco) y la lista opcional clientes.json
function clProbeSprites() {
    if (clLooksPromise) return clLooksPromise;
    const probe = src => new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = src; });
    // De 8 en 8 a la vez (antes, una a una) hasta el primer hueco
    const series = async prefix => {
        const out = [];
        for (let n = 1; n < 100; n += 8) {
            const batch = Array.from({ length: 8 }, (_, k) => `assets/clients/${prefix}-${String(n + k).padStart(2, '0')}.png`);
            const ok = await Promise.all(batch.map(src => preloadImg(src)));
            const gap = ok.indexOf(false);
            out.push(...batch.slice(0, gap < 0 ? 8 : gap));
            if (gap >= 0) break;
        }
        return out;
    };
    void probe;
    clLooksPromise = (async () => {
        const looks = [];
        const found = await Promise.all(CL_GROUP_KEYS.map(g => series(g)));
        found.forEach((list, i) => list.forEach(src => looks.push({ src, group: CL_GROUP_KEYS[i] })));
        (await series('cliente')).forEach(src => looks.push({ src, group: null }));   // nombres antiguos
        // Opción 2: assets/clients/clientes.json  →  ["policia-chica-01.png", {"archivo": "...", "nombre": "...", "oficio": "...", "grupo": "chica"}]
        try {
            const r = await fetch('assets/clients/clientes.json', { cache: 'no-cache' });
            if (r.ok) {
                const list = await r.json();
                (Array.isArray(list) ? list : list.clientes || []).forEach(e => {
                    const file = typeof e === 'string' ? e : (e.archivo || e.file);
                    if (!file) return;
                    const parts = file.replace(/\.[a-z]+$/i, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[-_ ]+/);
                    const jobKey = parts.find(p => CL_JOBS[p]);
                    const saysFem = parts.some(p => ['mujer', 'femenino', 'femenina', 'chica', 'senora', 'nina'].includes(p)) || jobKey === 'entrenadora';
                    // Si el archivo no dice el grupo, se deduce: mujer → «chica», si no → «chico»
                    const group = (typeof e === 'object' && e.grupo) || parts.find(p => CL_GROUP_KEYS.includes(p)) || (saysFem ? 'chica' : 'chico');
                    const fem = !!CL_FEM[group];
                    const look = { src: `assets/clients/${file}`, group };
                    if (jobKey) { look.job = CL_JOBS[jobKey][fem ? 1 : 0]; look.pers = CL_JOBS[jobKey][2]; }
                    if (typeof e === 'object') {
                        if (e.nombre) look.name = e.nombre;
                        if (e.oficio) look.job = e.oficio;
                        if (e.caracter) look.pers = { facil: 'facil', 'fácil': 'facil', normal: 'normal', duro: 'duro' }[e.caracter] || look.pers;
                    }
                    looks.push(look);
                });
            }
        } catch (_) {}
        // Si una imagen está en clientes.json, manda su ficha (no se usa además con nombres al azar)
        const special = new Set(looks.filter(l => l.name || l.job).map(l => l.src));
        const fresh = looks.filter(l => l.name || l.job || !special.has(l.src));
        const changed = JSON.stringify(fresh) !== JSON.stringify(clLooks || null);
        clLooks = fresh;
        try { localStorage.setItem(CL_LOOKS_KEY, JSON.stringify(fresh)); } catch (_) {}
        if (changed) clSpritesReady();
        return looks;
    })();
    // Lo recordado de otra visita vale ya; la comprobación sigue por detrás
    if (clLooks) return Promise.resolve(clLooks);
    return clLooksPromise;
}
// Elige imagen + nombre + oficio coherentes (una chica nunca se llamará Leo)
function clCast() {
    if (clLooks && clLooks.length) {
        const look = clPick(clLooks);
        const pool = look.group ? CL_GROUPS[look.group] : CL_ALL;
        const [n, j, p] = clPick(pool);
        preloadImg(look.src);   // que esté lista cuando llegue a la ventanilla
        return { look: look.src, group: look.group, name: look.name || n, job: look.job || j, pers: look.pers || p };
    }
    const g = clPick(CL_GROUP_KEYS.slice(0, 4));
    const [n, j, p] = clPick(CL_GROUPS[g]);
    return { look: null, group: g, name: n, job: j, pers: p };
}
function clSpritesReady() {
    if (!clLooks || !clLooks.length) return;
    const st = clLoad();
    let ch = false;
    // Los clientes que ya esperaban reciben una imagen de su grupo (o se vuelven a «vestir» si no hay)
    st.list.forEach(c => {
        if (c.look && clLooks.some(l => l.src === c.look)) return;
        const same = clLooks.filter(l => l.group && l.group === c.group && !l.name && !l.job);
        if (same.length) { c.look = clPick(same).src; ch = true; }
        else { const cast = clCast(); Object.assign(c, cast); ch = true; }
    });
    if (ch) clSave(st);
    if (clientsScreen.style.display === 'block') renderClients();
}

// Monigote pixel art de reserva (colores distintos por cliente)
var CL_PIX = ['................', '.....######.....', '....########....', '...##########...', '...#hhhhhhhh#...', '...hssssssssh...', '...ssweessews...', '...ssssssssss...', '....ssssmmss....', '.....ssssss.....', '....cccccccc....', '...cccccccccc...', '..cccccbbccccc..', '..cccccccccccc..', '..cc.cccccc.cc..', '................'];
function clFallbackSvg(seed, group) {
    const hairs = ['#5A3A22', '#2A1E14', '#B0A8A0', '#E0C040', '#8A3A22', '#6B4A2A', '#1A1A1A', '#C46A2A'];
    const skins = ['#F2C9A0', '#E8B48A', '#C68A5E', '#8D5A3B', '#F5D5B8'];
    const coats = ['#3E6B7A', '#7A3E5B', '#4F6B3A', '#A2402A', '#2A2A3A', '#5A4330', '#3A5A9C', '#8A6D2E'];
    const r = k => Math.abs(Math.sin(seed * 9301 + k * 49297)) % 1;
    const greys = ['#B0A8A0', '#D8D2CC', '#8C8680'];
    const hair = (group === 'senor' || group === 'senora') ? greys[Math.floor(r(1) * greys.length)] : hairs[Math.floor(r(1) * hairs.length)];
    const col = { '#': hair, h: hair, s: skins[Math.floor(r(2) * skins.length)], w: '#ffffff', e: '#1A120C', m: '#A2402A', c: coats[Math.floor(r(3) * coats.length)], b: '#C9A227' };
    let rects = '';
    CL_PIX.forEach((row, y) => [...row].forEach((ch, x) => { if (col[ch]) rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${col[ch]}"/>`; }));
    return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
function clFace(c, cls = '') {
    const bgs = ['#B9D3C2', '#E3CFC4', '#D4C6A8', '#C9C3D9', '#F0D8B0', '#CFC7B8', '#C8DCE4'];
    const bg = bgs[c.seed % bgs.length];
    if (c.look) return `<span class="cl-face ${cls}" style="background:${bg}"><img src="${c.look}" alt="" decoding="async"></span>`;
    return `<span class="cl-face ${cls}" style="background:${bg}">${clFallbackSvg(c.seed, c.group)}</span>`;
}

// ── Generar un cliente
function clMake(st, at) {
    const pool = getShopCardPool();
    if (pool.length < 10) return null;
    const cast = clCast();
    const { name, job, pers } = cast;
    const lvl = clLevel(st.xp);
    const owned = getInventoryData().owned_cards || {};
    const priced = pool.map(c => ({ c, p: getBestPrice(c) })).filter(x => x.p >= 0.3);
    if (!priced.length) return null;
    let kind = Math.random() < 0.6 ? 'compra' : 'vende';
    let pick, pct, life, multi = 1;
    if (kind === 'compra') {
        const mine = priced.filter(x => (owned[x.c.id]?.quantity || 0) > 0);
        if (mine.length && Math.random() < 0.55) {
            pick = clPickW(mine);
            life = clRand(25, 60) * 60000;
        } else {
            const want = priced.filter(x => x.p >= 0.5 && !(owned[x.c.id]?.quantity > 0));
            pick = clPickW(want.length ? want : priced);
            life = clRand(60, 240) * 60000;
        }
        pct = clRand(...(CL_BUY_OFFER[pers] || CL_BUY_OFFER.normal));
    } else {
        const goods = priced.filter(x => x.p >= 1);
        pick = clPickW(goods.length ? goods : priced);
        multi = clRand(...(CL_SELL_ASK[pers] || CL_SELL_ASK.normal));
        life = clRand(20, 60) * 60000;
    }
    void lvl;
    const seq = st.seq++;
    return {
        id: `c${Date.now().toString(36)}${seq}`, seed: seq * 7 + Math.floor(Math.random() * 1000), name, job, pers, kind,
        card: clSnap(pick.c), market: Math.max(0.25, pick.p), pct, multi, haggled: false,
        arrivedAt: at, expiresAt: at + life,
        look: cast.look, group: cast.group
    };
}
function clLine(c) {
    const n = `<b>${shopEsc(c.card.name)}</b>`;
    const L = c.kind === 'compra'
        ? { facil: [`¡Hola! ¿Tienes un ${n}? Lo necesito para mi mazo.`, `Busco ${n}… ¡te pago bien, de verdad!`],
            normal: [`Buenas. Ando buscando ${n}. ¿Te queda alguno?`, `Me han dicho que aquí podría encontrar ${n}.`],
            duro: [`${n}. Si lo tienes, hablamos de números.`, `Vengo a por ${n}. No tengo todo el día.`] }
        : { facil: [`Me sobra este ${n}, ¿te interesa?`, `Mira lo que me ha tocado: ${n}. ¡Te lo dejo bien!`],
            normal: [`Traigo ${n}. Precio justo, ¿lo quieres?`, `Vendo ${n}. ¿Cerramos trato?`],
            duro: [`${n}. El precio es el que es.`, `Vengo de una feria. Este ${n} vuela si no lo coges.`] };
    return L[c.pers][c.seed % 2];
}
function clPrice(c) { return c.kind === 'compra' ? c.market * (1 + c.pct) : c.market * c.multi; }

// ── Llegadas y despedidas (también cuenta el tiempo que la web estuvo cerrada)
function clTick(silent = false) {
    const st = clLoad();
    const now = Date.now();
    let changed = false, arrived = 0;
    const before = st.list.length;
    st.list = st.list.filter(c => {
        if (c.expiresAt > now) return true;
        st.lost++; const b0 = st.xp || 0; st.xp = Math.max(0, b0 + famePen('espera'));
        try { if (!silent || homeVisible()) fameFx(st.xp - b0, b0, st.xp, homeVisible() ? '#home-screen .hm-door' : null); } catch (_) {}
        return false;
    });
    if (st.list.length !== before) changed = true;
    if (!st.seeded) {
        for (let i = 0; i < 3; i++) { const c = clMake(st, now); if (c) st.list.push(c); }
        st.seeded = st.list.length > 0;
        st.nextAt = now + clRand(3, 7) * 60000;
        changed = true;
    }
    // Un cliente nuevo cada 3–7 min. Con la ventanilla llena la cuenta se para (nextAt = 0)
    // y vuelve a arrancar desde cero cuando se libera un hueco.
    const gap = () => clRand(3, 7) * 60000;
    if (st.nextAt && st.nextAt - now > 7 * 60000) { st.nextAt = now + gap(); changed = true; }   // cuentas viejas (de 10–20 min)
    let guard = 0;
    while (st.seeded && st.nextAt && st.nextAt <= now && guard++ < 8) {
        if (st.list.length >= clMax(st)) { st.nextAt = 0; changed = true; break; }
        const c = clMake(st, Math.max(st.nextAt, now - 30 * 60000));
        if (c && c.expiresAt > now) { st.list.push(c); arrived++; }
        st.nextAt = st.list.length >= clMax(st) ? 0 : st.nextAt + gap();
        changed = true;
    }
    if (st.seeded) {
        if (st.list.length >= clMax(st)) { if (st.nextAt) { st.nextAt = 0; changed = true; } }
        else if (!st.nextAt || st.nextAt <= now) { st.nextAt = now + gap(); changed = true; }
    }
    if (changed) clSave(st);
    clBadge(st);
    if (st.list.some(c => !c.verified)) setTimeout(clVerify, 0);
    // Ya no sale aviso: suena la campanilla de la puerta y sube el número de la pestaña
    if (arrived && !silent) doorBell();
    return st;
}
// Campanilla de puerta de tienda: varias campanitas de metal que chocan al abrir
function doorBell() {
    const v = sfxVol();
    if (!v) return;
    try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        const c = doorBell.ctx = doorBell.ctx || new C();
        if (c.state === 'suspended') c.resume();
        const t0 = c.currentTime + 0.02;
        const strike = (t, f, amp) => {
            // parciales inarmónicas de campana pequeña
            [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]].forEach(([m, a]) => {
                const o = c.createOscillator(), g = c.createGain();
                o.type = 'sine'; o.frequency.value = f * m;
                g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp * a * v, t + 0.004);
                g.gain.exponentialRampToValueAtTime(0.0001, t + (m === 1 ? 1.4 : 0.6 / m * 2));
                o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.5);
            });
        };
        // la puerta empuja la campanilla: golpes rápidos e irregulares que se van apagando
        [[0, 1568, .16], [0.07, 2093, .12], [0.16, 1760, .11], [0.27, 2093, .08], [0.41, 1568, .06], [0.6, 1760, .04]]
            .forEach(([d, f, a]) => strike(t0 + d + Math.random() * 0.02, f * (0.99 + Math.random() * 0.02), a));
    } catch (_) {}
}
// ── Comprobar el precio de la carta de cada cliente nuevo igual que al abrir un sobre
// (precio de mercado actualizado). Mientras no está comprobado, la ventanilla no deja cerrar trato.
var clVerifying = false;
async function clVerify() {
    if (clVerifying) return;
    const pend = clLoad().list.filter(c => !c.verified);
    if (!pend.length) return;
    clVerifying = true;
    try {
        const pool = getShopCardPool();
        const byId = new Map(pool.map(c => [c.id, c]));
        const cards = [...new Set(pend.map(c => c.card.id))].map(id => byId.get(id)).filter(Boolean);
        if (cards.length) await Promise.all([refreshCardPrices(cards, { timeoutMs: 8000 }), ensurePrices(cards, { maxMs: 8000 })]).catch(() => {});
        const st = clLoad();
        st.list.forEach(c => {
            if (c.verified || !pend.some(p => p.id === c.id)) return;
            const full = byId.get(c.card.id);
            const p = full ? getBestPrice(full) : 0;
            if (p > 0 && !c.haggled) c.market = Math.max(0.25, p);
            c.verified = true;
        });
        clSave(st);
        if (clientsScreen && clientsScreen.style.display === 'block' && !clientsScreen.querySelector('.cl-busy')) renderClients();
        if (document.querySelector('.at-ov') && !document.querySelector('.at-ov.at-busy')) renderAttend();
    } finally { clVerifying = false; }
    if (clLoad().list.some(c => !c.verified)) setTimeout(clVerify, 500);
}
function clBadge(st) {
    const b = document.querySelector('#nav-clients .cl-badge');
    if (!b) return;
    const n = (st || clLoad()).list.length;
    b.textContent = n;
    b.hidden = n === 0;
}

// ── Pantalla
const clientsScreen = document.createElement('section');
clientsScreen.id = 'clients-screen';
clientsScreen.style.display = 'none';
shopScreen.insertAdjacentElement('afterend', clientsScreen);

const clientsBtn = document.createElement('button');
clientsBtn.id = 'nav-clients';
clientsBtn.className = 'nav-link';
clientsBtn.type = 'button';
clientsBtn.innerHTML = 'Ventanilla <span class="cl-badge" hidden>0</span>';
clientsBtn.addEventListener('click', () => showClients());
(document.getElementById('nav-counter') || viewAlbumBtn).insertAdjacentElement('afterend', clientsBtn);

// ══════════ 2.0 · Fase 1 · «Tu tienda»: la pantalla principal ══════════
// La tienda vista de frente: corcho con los clientes, vitrina con tus joyas, puerta con el reloj
// y el mostrador (cuentas, tapete para abrir, tu colección, VaultGrade y logros).
// De momento cada objeto lleva a las pantallas de siempre; se irán cambiando por fases.
const homeBtn = document.createElement('button');
homeBtn.id = 'nav-home';
homeBtn.className = 'nav-link';
homeBtn.type = 'button';
homeBtn.textContent = 'Tu tienda';
homeBtn.addEventListener('click', () => showHome());
document.querySelector('.hdr-nav')?.prepend(homeBtn);
// 2.0 · Sin barra de carteles: la tienda es el menú. Arriba queda una franja fina con «← Tu tienda» y el reloj.
document.body.classList.add('pv-slim');
const hdrHome = document.createElement('button');
hdrHome.type = 'button';
hdrHome.id = 'hdr-home';
hdrHome.className = 'hdr-home';
hdrHome.innerHTML = '← <span>Tu tienda</span>';
hdrHome.addEventListener('click', () => { if (packContainer.style.display !== 'none' && packContainer.querySelector('.pv-open, .mo')) backToShop(); else showHome(); });
const hdrClock = document.createElement('span');
hdrClock.id = 'hdr-clock';
hdrClock.className = 'hdr-clock';
document.querySelector('.hdr-top .brand')?.insertAdjacentElement('afterend', hdrHome);
hdrHome.insertAdjacentElement('afterend', hdrClock);
// Sin barra de arriba: fuera de la tienda flotan «← Tu tienda» (arriba a la izquierda) y la caja (arriba a la derecha).
// Los ajustes viven en la pared de la tienda, encima de la puerta.
const pvFloat = document.createElement('div');
pvFloat.className = 'pv-float';
document.body.appendChild(pvFloat);
pvFloat.appendChild(hdrHome);
const walletTag = document.getElementById('wallet-display');
if (walletTag) pvFloat.appendChild(walletTag);
function updateHdrClock() { try { const s = scGet(); hdrClock.textContent = `Día ${s.day} · ${scHHMM(s.min)}${scOpen(s) ? '' : ' · cerrado'}`; } catch (_) {} }

// ── Reloj de la tienda (Fase 0) ──
// Mientras juegas: 1 minuto real = 10 minutos de tienda (abre a las 8:00, cierra a las 21:00).
// Si te vas un rato largo, al volver cuenta como una noche: empieza el día siguiente a las 8:00.
var SC_OPEN = 8 * 60, SC_CLOSE = 21 * 60, SC_RATE = 10, SC_AWAY = 30 * 60000;
function scGet() {
    const d = getInventoryData();
    const s = d.shopclock || { day: 1, min: SC_OPEN, seen: Date.now() };
    return s;
}
function scPut(s) { const d = getInventoryData(); d.shopclock = s; saveInventoryData(d); }
function scTick() {
    const s = scGet(), now = Date.now();
    const gap = now - (s.seen || now);
    if (gap > SC_AWAY) {
        // Has estado fuera: cuenta como una noche (da igual 2 horas que una semana). La vitrina vende con tope.
        shopRun(SHOP_NIGHT_H, 'noche');
        s.day += 1; s.min = SC_OPEN; s.night = true;
        s.seen = now; scPut(s);
        shopNewDay(s.day, 'away');
        return scGet();
    }
    if (document.visibilityState !== 'hidden' && s.min < SC_CLOSE) {
        const before = s.min;
        s.min = Math.min(SC_CLOSE, s.min + gap / 60000 * SC_RATE);
        if (s.min > before) shopRun((s.min - before) / 60, 'día');
    }
    s.seen = now;
    scPut(s);
    return s;
}
// 1.93.9 · Al pasar de día, los clientes que esperaban en la puerta se van (cada uno resta la fama
// de «se cansó de esperar», como si se le hubiera acabado la vela)
function clSendHome() {
    const st = clLoad();
    const n = st.list.length;
    if (!n) return 0;
    const b0 = st.xp || 0;
    st.list.forEach(() => { st.lost++; st.xp = Math.max(0, (st.xp || 0) + famePen('espera')); });
    st.list = [];
    st.nextAt = Date.now() + clRand(3, 7) * 60000;
    clSave(st);
    try { if (atState.id) atState.id = null; document.querySelector('.at-ov') && closeAttend(); } catch (_) {}
    try { fameFx(st.xp - b0, b0, st.xp, homeVisible() ? '#home-screen .hm-door' : null); } catch (_) {}
    showToast(`🚪 Al cerrar, ${n === 1 ? 'el cliente que esperaba se ha ido' : `los ${n} clientes que esperaban se han ido`} sin que los atendieras · −${Math.abs(st.xp - b0)} de fama`, 'warning', 5000);
    return n;
}
function scNextDay() {
    const s = scGet();
    try { clSendHome(); } catch (e) { console.warn('clSendHome', e); }
    if (s.min < SC_CLOSE) shopRun((SC_CLOSE - s.min) / 60, 'día');   // lo que quedaba de jornada (la noche no cuenta)
    s.day += 1; s.min = SC_OPEN; s.seen = Date.now(); scPut(s);
    shopNewDay(s.day, 'manual');
    return scGet();
}
function scHHMM(min) { const m = Math.floor(min); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
function scOpen(s) { return s.min < SC_CLOSE; }
setInterval(() => { scTick(); updateHdrClock(); if (homeVisible()) { updateHomeClock(); try { if (callRinging(shopData(), scGet().day) && !document.querySelector('.cat-ov')) callRingNow(); } catch (_) {} } }, 6000);
setTimeout(updateHdrClock, 0);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { scTick(); if (homeVisible()) renderHome(); } });

function homeScreenEl() {
    let el = document.getElementById('home-screen');
    if (!el) {
        el = document.createElement('section');
        el.id = 'home-screen';
        el.style.display = 'none';
        (document.getElementById('pack-container') || document.body).insertAdjacentElement('beforebegin', el);
    }
    return el;
}
function homeVisible() { const el = document.getElementById('home-screen'); return !!el && el.style.display === 'block'; }
function showHome() {
    setActiveNav('nav-home');
    packContainer.style.display = 'none';
    albumScreen.style.display = 'none';
    shopScreen.style.display = 'none';
    try { clientsScreen.style.display = 'none'; } catch (_) {}
    homeScreenEl().style.display = 'block';
    scTick();
    renderHome();
    shopMorning();
    window.scrollTo({ top: 0 });
}
// ── 2.0 · O · El tapete se acerca: abrir sobres es inclinarse sobre el tapete de la tienda ──
// Un tapete «fantasma» crece desde el de la tienda hasta ocupar la pantalla (o al revés al volver).
function matZoom(dir) {
    return new Promise(res => {
        let reduce = false; try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
        const src = document.querySelector('#home-screen .hm-mat');
        if (reduce || !src || !src.getClientRects().length || !document.body.animate) return res();
        const vw = innerWidth, vh = innerHeight;
        const r = src.getBoundingClientRect();
        const small = { left: Math.max(-40, r.left), top: Math.min(Math.max(-40, r.top), vh - 60), width: r.width, height: r.height };
        const big = { left: 10, top: vw < 700 ? 50 : 14, width: vw - 20, height: vh - (vw < 700 ? 60 : 28) };
        const z = document.createElement('div');
        z.className = 'mat-zoom';
        Object.assign(z.style, { left: big.left + 'px', top: big.top + 'px', width: big.width + 'px', height: big.height + 'px' });
        document.body.appendChild(z);
        const tf = a => `translate(${a.left - big.left}px, ${a.top - big.top}px) scale(${a.width / big.width}, ${a.height / big.height})`;
        const from = dir === 'in' ? small : big, to = dir === 'in' ? big : small;
        const anim = z.animate([
            { transform: tf(from), borderRadius: '8px', opacity: dir === 'in' ? 1 : 1 },
            { transform: tf(to), borderRadius: dir === 'in' ? '10px' : '8px', opacity: dir === 'in' ? 1 : .9 }
        ], { duration: dir === 'in' ? 460 : 420, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
        if (dir === 'in') try { homeScreenEl().animate([{ opacity: 1 }, { opacity: .35 }], { duration: 460, fill: 'forwards' }); } catch (_) {}
        try { sfx.play('flip'); } catch (_) {}
        const done = () => {
            res();
            // Se funde con lo que hay debajo (el tapete de verdad o la tienda)
            z.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).onfinish = () => z.remove();
            try { homeScreenEl().getAnimations().forEach(a => a.cancel()); } catch (_) {}
        };
        anim.onfinish = done;
        setTimeout(() => { if (z.isConnected && anim.playState !== 'finished') { anim.finish(); } }, 1200);
    });
}
// Desde la tienda, entrar al tapete (si hay un sobre a medias, para seguir abriéndolo)
async function goToMat() { if (homeVisible()) await matZoom('in'); showCounter(); }
// Terminar en el tapete y volver a la tienda con el tapete alejándose
async function backToShop() {
    showHome();
    await new Promise(r => requestAnimationFrame(() => r()));
    await matZoom('out');
}
function updateHomeClock() {
    const s = scGet(), el = document.querySelector('.hm-clock');
    if (!el) return;
    el.querySelector('.hm-clock-t').textContent = scHHMM(s.min);
    el.querySelector('.hm-clock-k').textContent = `DÍA ${s.day} · ${scOpen(s) ? 'ABIERTO' : 'CERRADO'}`;
    el.querySelector('.hm-clock-s').textContent = scOpen(s) ? 'cierra a las 21:00' : 'abre mañana a las 8:00';
    const h = (s.min / 60) % 12, m = s.min % 60;
    el.querySelector('.hm-hand-h').style.transform = `rotate(${h * 30 + m * 0.5}deg)`;
    el.querySelector('.hm-hand-m').style.transform = `rotate(${m * 6}deg)`;
    el.classList.toggle('is-closed', !scOpen(s));
}
function homeSlabs(n) {
    const idx = slabCardIndex();
    return (getInventoryData().psa_cards || []).map(s => {
        const ref = slabCardRef(s, idx);
        const img = ref?.images?.small || s.cardDetails?.images?.small || '';
        return { s, img, name: s.cardDetails?.name || ref?.name || '', val: (s.basePrice || 0) * slabMult(s) };
    }).filter(x => x.img).sort((a, b) => b.val - a.val).slice(0, n);
}
function homeTopCards(n) {
    const idx = slabCardIndex();
    return Object.entries(getInventoryData().owned_cards || {}).map(([id, it]) => ({ c: idx.get(id), p: it.lastPrice || 0 }))
        .filter(x => x.c?.images?.small).sort((a, b) => b.p - a.p).slice(0, n);
}
function homeSlabHtml(x) {
    const bl = x.s.black && x.s.grade >= 10;
    return `<button type="button" class="hm-slab${bl ? ' is-black' : ''}" title="${escapeHtml(x.name)} · VG ${x.s.grade}${bl ? ' Black Label' : ''} · ${money2(x.val)}"><span class="hm-slab-lab"><i>VG</i><b>${x.s.grade}</b></span><span class="hm-slab-img" style="background-image:url('${x.img}')"></span><em class="hm-tag">${money2(x.val)}</em></button>`;
}
function renderHome() {
    const el = homeScreenEl();
    // Primer día (o si el corcho se quedó vacío porque aún no había cartas cargadas): un par de encargos para empezar
    { const d0 = getInventoryData(), s0 = shopData(d0); if (!s0.orders.length && !s0.seeded) { const day0 = (d0.shopclock || {}).day || 1; const o1 = shopMakeOrder(day0, d0, false) || shopMakeOrder(day0, d0, true), o2 = o1 && shopMakeOrder(day0, d0, true); [o1, o2].forEach(o => o && s0.orders.push(o)); if (o1) { s0.seeded = true; s0.lastShown = s0.log.length; } saveInventoryData(d0); } }
    const s = scGet();
    const d = getInventoryData();
    const st = clLoad();
    const now = Date.now();
    const clients = (st.list || []).filter(c => c.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt);
    const sh = shopData(d);
    if (supArrive(sh, s.day)) saveInventoryData(d);
    const lvl = shopLevel();
    const vit = sh.vit;
    const orders = sh.orders;
    const owned = Object.values(d.owned_cards || {}).reduce((a, it) => a + (it.quantity || 0), 0);
    const sets = new Set(Object.keys(d.owned_cards || {}).map(id => setOfCardId(id))).size;
    const nSlabs = (d.psa_cards || []).length;
    const setName = currentSetInfo?.name || '';
    const ready = !!currentSetData && !!setSelector.value;
    const hasBox = ready && currentSetInfo && boxAvailable(currentSetInfo);
    const first = clients[0];
    const tilts = [-4, 3, -2, 4];
    const pins = ['#C0392B', '#2A5DA8', '#3AA65E', '#C79A2E'];
    el.innerHTML = `
    <div class="hm">
          <button type="button" class="hm-settings" title="Ajustes"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg><span>Ajustes</span></button>
      <div class="hm-top">
        ${(() => { let r = []; try { r = recentLogros(2); } catch (_) {} return r.map((x, i) => `<button type="button" class="hm-diploma" style="--r:${i ? 3 : -3}deg" title="${escapeHtml(x.desc || '')}"><span><small>DIPLOMA</small>${escapeHtml(x.name)}</span></button>`).join(''); })()}
        <div class="hm-sign"><b>POKEVAULT</b><small>la tienda de cartas · día ${s.day}</small></div>
        ${famePlaqueHtml()}
      </div>
      <div class="hm-wall">
        <section class="hm-cork" aria-label="Clientes y encargos">
          <h3>Encargos <small>${'★'.repeat(lvl)}${'☆'.repeat(Math.max(0, CL_FAME.length - lvl))}</small></h3>
          <div class="hm-notes">
            ${orders.slice(0, 4).map((o, i) => { const left = o.due - s.day; const has = shopCanFill(o, d), ok = !!has; return `
              <button type="button" class="hm-note" data-order="${escapeHtml(o.id)}" style="--r:${tilts[i]}deg">
                <i class="hm-pin" style="--c:${pins[i]}"></i>
                <span class="hm-pola">${o.look ? `<img src="${escapeHtml(o.look)}" alt="">` : '<span class="hm-pola-ph">?</span>'}<small>${escapeHtml(o.client)}</small></span>
                <span class="hm-post${o.minGrade ? ' is-blue' : ''}${o.special ? ' is-special' : ''}">${o.special ? '<em class="hm-esp">★ especial</em>' : ''}<b>${escapeHtml(o.name)}${shopFlexOrder(o) ? ` · ${escapeHtml(o.set)}` : ''}${o.minGrade && !shopFlexOrder(o) ? ` · VG ${o.minGrade}+` : ''}</b>${shopFlexOrder(o) ? `<em class="hm-rule">${escapeHtml(shopOrderRule(o).stamp)}</em>` : ''}${(() => { const t = sh.sup.find(x => x.forOrder === o.id || (!shopFlexOrder(o) && !o.minGrade && x.cardId === o.cardId)); return t ? `<em class="hm-rule is-ship">📦 en camino · llega ${supDayTxt(t.arrive, s.day)}</em>` : ''; })()}<span>paga ${shopOrderPayTxt(o, has)} · ${left <= 0 ? '<u>¡hoy!</u>' : `quedan ${left} ${left === 1 ? 'día' : 'días'}`}${ok ? ' · <b class="hm-ok">✓ la tienes</b>' : ''}</span></span>
              </button>`; }).join('') || `<div class="hm-post hm-empty"><b>No hay encargos clavados.</b><span>Cada mañana pueden llegar encargos nuevos. Cuanta más fama, más encargos.</span></div>`}
          </div>
          ${orders.length > 4 ? `<span class="hm-more">+${orders.length - 4} encargos más</span>` : ''}
        </section>
        <section class="hm-case" aria-label="Vitrina">
          ${[0, 1].map(r => { const items = vit.slice(r * 4, r * 4 + 4); return `<div class="hm-shelf">${items.map(it => it.slab ? `<span class="hm-slab${it.slab.black && it.slab.grade >= 10 ? ' is-black' : ''}"><span class="hm-slab-lab"><i>VG</i><b>${it.slab.grade}</b></span><span class="hm-slab-img" style="background-image:url('${it.img}')"></span><em class="hm-tag">${money2(it.price)}</em></span>` : `<span class="hm-raw"><span style="background-image:url('${it.img}')"></span><em class="hm-tag">${money2(it.price)}</em></span>`).join('')}${items.length < 4 && (r * 4 + items.length) < shopSlots(lvl) ? `<span class="hm-hole">${vit.length ? 'hueco<br>libre' : 'pon aquí<br>lo que vendes'}</span>` : ''}</div>`; }).join('')}
          ${vit.length > 8 || shopShelves(lvl) > 2 ? `<span class="hm-more-vit">↓ ${Math.max(0, shopShelves(lvl) - 2)} ${shopShelves(lvl) - 2 === 1 ? 'balda' : 'baldas'} más dentro</span>` : ''}
          <span class="hm-hang">Vitrina<small>${vit.length} de ${shopSlots(lvl)} · vende sola</small></span>
        </section>
        <section class="hm-doorwrap" aria-label="La puerta">
          <div class="hm-clock">
            <span class="hm-face"><i class="hm-hand-h"></i><i class="hm-hand-m"></i></span>
            <span><span class="hm-clock-k"></span><b class="hm-clock-t"></b><small class="hm-clock-s"></small></span>
          </div>
          <button type="button" class="hm-door">
            <span class="hm-glass"><span class="hm-openSign">${scOpen(s) ? 'ABIERTO' : 'CERRADO'}</span>${first?.look ? `<img src="${escapeHtml(first.look)}" alt="">` : ''}</span>
            ${first ? `<span class="hm-bubble">«${first.kind === 'compra' ? `¿Tienes ${escapeHtml(first.card.name)}?` : `Te vendo ${escapeHtml(first.card.name)}.`}»</span>` : ''}
          </button>
          <span class="hm-hang">La puerta<small>${clients.length ? `${clients.length} ${clients.length === 1 ? 'cliente' : 'clientes'}` : 'sin clientes'}</small></span>
          ${(() => { const ring = callRinging(sh, s.day); return `<button type="button" class="hm-phone${ring ? ' is-ringing' : ''}" title="${ring ? '¡Llamada entrante!' : 'Llamar al proveedor de cartas sueltas'}"><span class="hm-phone-body" aria-hidden="true"><i class="hm-phone-dial"></i><i class="hm-phone-hs"></i><i class="hm-phone-cord"></i></span>${ring ? '<em class="hm-phone-n is-ring">¡RING!</em>' : supCount(sh) ? `<em class="hm-phone-n">${supCount(sh)} 📦</em>` : ''}<span class="hm-hang hm-phone-tag">El proveedor<small>${ring ? '📞 llamada entrante' : sh.sup.length ? `cartas sueltas · ${sh.sup.length} en camino` : 'cartas sueltas'}</small></span></button>`; })()}
          <button type="button" class="hm-nextday">🌙 ${scOpen(s) ? 'Cerrar y pasar' : 'Pasar'} al día ${s.day + 1}</button>
        </section>
      </div>
      <div class="hm-wallnav" role="tablist" aria-label="La pared">${['Encargos', 'Vitrina', 'Puerta'].map((t, i) => `<button type="button" data-i="${i}"${i === 0 ? ' class="is-on"' : ''}>${t}${i === 2 && clients.length ? ` (${clients.length})` : i === 0 && orders.length ? ` (${orders.length})` : i === 1 && vit.length ? ` (${vit.length})` : ''}</button>`).join('')}<small>desliza la pared ⇆</small></div>
      <div class="hm-counter">
        <button type="button" class="hm-ledger">
          <span class="hm-k">Libro de cuentas</span>
          <b>${money2(d.wallet || 0)}</b>
          <small>${ledgerTodayTxt(d)}</small>
        </button>
        <div class="hm-mat">${sh.parcels.length ? `<button type="button" class="hm-parcel" title="Abrir el paquete del proveedor"><span>SR. ANSELMO · SUELTAS<br>PARA: TU TIENDA</span><b>¡frágil!</b>${sh.parcels.length > 1 ? `<em>×${sh.parcels.length}</em>` : ''}</button>` : ''}
          <button type="button" class="hm-pack${ready ? '' : ' is-empty'}" title="Cambiar de sobre"></button>
          <div class="hm-mat-r">
            <b class="hm-mat-t">${packSessionActive ? 'Tienes un sobre a medio abrir' : _matLoading ? `Poniendo ${escapeHtml(_matLoading)} en el tapete…` : ready ? `${escapeHtml(cleanSetName(setName))} · ${money2(currentPackPrice)}` : 'Elige qué sobres abrir'}</b>
            <div class="hm-open">
              ${packSessionActive ? '<button type="button" class="pv-ticket is-gold hm-resume">Seguir abriendo →</button>' : _matLoading ? '<span class="loader hm-mat-load"></span>' : ready ? `<button type="button" class="pv-ticket is-gold" data-n="1">Abrir 1</button><button type="button" class="pv-ticket" data-n="5">×5</button><button type="button" class="pv-ticket" data-n="10">×10</button>${hasBox ? '<button type="button" class="pv-ticket" data-box="1">Caja</button>' : ''}` : '<button type="button" class="pv-ticket is-gold hm-pick">Ir a la Tienda de sobres</button>'}
            </div>
            <button type="button" class="hm-change">↻ cambiar de sobre</button>
          </div>
        </div>
        <button type="button" class="hm-book"><span class="hm-k">Mi colección</span><small>${owned.toLocaleString('es-ES')} cartas · ${sets} colecciones</small></button>
        <button type="button" class="hm-vg"><span class="hm-k">VaultGrade</span><small>${nSlabs} slabs · gradear</small><i></i></button>
        <button type="button" class="hm-frame"><span>Logros<small>${(() => { try { return `${logrosGot()} de ${LOGROS_TOTAL}`; } catch (_) { return ''; } })()}</small></span></button>
      </div>
    </div>`;
    updateHomeClock();
    // Móvil: la pared se desliza; los botones de abajo llevan a cada parte
    const wall = el.querySelector('.hm-wall'), wn = el.querySelectorAll('.hm-wallnav button');
    wn.forEach(b => b.onclick = () => { const sec = wall.children[+b.dataset.i]; wall.scrollTo({ left: sec.offsetLeft - (wall.clientWidth - sec.clientWidth) / 2, behavior: 'smooth' }); });
    wall.addEventListener('scroll', () => { const i = Math.round(wall.scrollLeft / Math.max(1, wall.scrollWidth - wall.clientWidth) * 2); wn.forEach((b, k) => b.classList.toggle('is-on', k === i)); }, { passive: true });
    // Portada del sobre de la colección elegida
    const pk = el.querySelector('.hm-pack');
    if (ready) addPackArt(pk, setSelector.value);
    // Acciones
    el.querySelectorAll('.hm-note').forEach(b => b.onclick = () => openOrder(b.dataset.order));
    el.querySelector('.hm-door').onclick = () => openAttend();
    el.querySelector('.hm-case').onclick = () => openVitrina();
    el.querySelector('.hm-book').onclick = () => { activeAlbum = 'normal'; viewAlbumBtn.click(); };
    el.querySelector('.hm-vg').onclick = () => { activeAlbum = 'psa'; viewAlbumBtn.click(); };
    el.querySelector('.hm-frame').onclick = () => openLogros();
    el.querySelectorAll('.hm-diploma').forEach(b => b.onclick = () => openLogros());
    el.querySelector('.hm-phone').onclick = () => { try { sfx.play('flip'); } catch (_) {} openCatalog(null, callRinging(shopData(), scGet().day) ? 'llamada' : 'sueltas'); };
    if (callRinging(sh, s.day)) callRingNow();
    el.querySelector('.hm-parcel')?.addEventListener('click', () => supOpenParcel());
    el.querySelector('.hm-settings').onclick = () => document.getElementById('settings-btn')?.click();
    el.querySelector('.hm-ledger').onclick = () => openLedger();
    el.querySelector('.hm-fame')?.addEventListener('click', () => showToast('⭐ La fama sube atendiendo bien en el mostrador, vendiendo en la vitrina y cumpliendo encargos. Baja si un cliente se va enfadado o se cansa de esperar.', 'info', 5000));
    el.querySelectorAll('.hm-pack, .hm-change, .hm-pick').forEach(b => b.onclick = () => openCatalog(null));
    el.querySelectorAll('.hm-open [data-n]').forEach(b => b.onclick = () => doOpenPacks(+b.dataset.n));
    el.querySelector('.hm-resume')?.addEventListener('click', () => goToMat());
    el.querySelector('.hm-open [data-box]')?.addEventListener('click', () => {
        const pend = loadBoxes().find(b => b.setId === setSelector.value && b.packs.some(p => !p.opened));
        if (pend) showBoxView(pend.id); else buyBox();
    });
    el.querySelector('.hm-nextday').onclick = async () => {
        const open = scOpen(scGet());
        if (open && !(await pvAsk({ k: 'Tu tienda', title: '¿Cerrar por hoy?', text: 'Bajas la persiana y empiezas el día siguiente a las 8:00.', ok: `Cerrar · pasar al día ${scGet().day + 1}`, cancel: 'Seguir abierto' }))) return;
        scNextDay();
        updateHdrClock();
        sfx.play('flip');
        renderHome();
        shopMorning();
    };
}

// ══════════ 2.0 · Fase 4 · La tienda viva: vitrina que vende sola, encargos y reputación ══════════
// Vitrina: lo que pones a la venta sale de tu álbum (queda «expuesto») y se vende solo según su precio.
//   Probabilidad por hora de tienda = 0,11 · e^(−sobreprecio / 0,08): a precio de mercado ~9 h, +8 % ~2 días, +30 % casi nunca.
//   Mientras juegas cuenta cada hora; si te vas, al volver cuenta una noche con tope (SHOP_NIGHT_H horas).
// Encargos: clientes que piden una carta concreta (suelta o en VG) con plazo en días; pagan por encima del mercado.
// Reputación: la fama de la tienda (la misma de la Ventanilla). Más fama = más baldas en la vitrina y más encargos.
var SHOP_NIGHT_H = 20, SHOP_P0 = 0.11, SHOP_K = 0.08;
var SHOP_MARKUPS = [-0.1, 0, 0.05, 0.1, 0.2, 0.3];
function shopData(d = getInventoryData()) { d.shop = d.shop || {}; const sh = d.shop; sh.vit = sh.vit || []; sh.orders = sh.orders || []; sh.log = sh.log || []; sh.sup = sh.sup || []; sh.parcels = sh.parcels || []; return sh; }
function shopLevel() { try { return clLevel(clLoad().xp || 0); } catch (_) { return 1; } }
function shopShelves(lvl = shopLevel()) { return Math.min(6, 1 + lvl); }
function shopSlots(lvl) { return shopShelves(lvl) * 4; }
function shopXp(n, anchor = null) { try { const st = clLoad(); const before = st.xp || 0; st.xp = Math.max(0, before + n); clSave(st); fameFx(st.xp - before, before, st.xp, anchor); } catch (_) {} }
// ══════════ 2.0 · X · La fama se nota ══════════
// Nombres de los niveles (uno por umbral de CL_FAME; si añades niveles, añade nombres)
var FAME_NAMES = ['Puesto de mercadillo', 'Tiendecita de barrio', 'Tienda conocida', 'Tienda de referencia', 'Tienda de culto', 'Meca de coleccionistas', 'Leyenda del TCG'];
function fameName(l) { return FAME_NAMES[Math.max(1, Math.min(l, FAME_NAMES.length)) - 1]; }
// El número que salta (+15 en verde, −10 en rojo) donde ha pasado algo. Si caen varios seguidos en el mismo sitio, se suman.
var _famePend = new Map();
function fameFx(delta, before, after, anchor) {
    if (!delta) return;
    const key = typeof anchor === 'string' ? anchor : anchor ? 'el' : '_';
    const p = _famePend.get(key) || { n: 0, anchor, t: null };
    p.n += delta; p.anchor = anchor;
    clearTimeout(p.t);
    p.t = setTimeout(() => { _famePend.delete(key); famePop(p.n, p.anchor); }, 90);
    _famePend.set(key, p);
    const l0 = clLevel(before), l1 = clLevel(after);
    if (l1 > l0) setTimeout(() => fameLevelUp(l0, l1), 1100);
    else if (l1 < l0) setTimeout(() => showToast(`📉 Tu tienda baja a «${fameName(l1)}» (nivel ${l1})`, 'warning', 4000), 900);
    try { const pl = document.querySelector('#home-screen .hm-fame'); if (pl && homeVisible()) famePlaqueUpdate(pl, delta); } catch (_) {}
}
function famePop(n, anchor) {
    if (!n || document.hidden) return;
    let el = typeof anchor === 'string' ? document.querySelector(anchor) : anchor;
    if (el && !el.getClientRects().length) el = null;
    if (el) { const rr = el.getBoundingClientRect(); if (rr.bottom < 70 || rr.top > innerHeight - 40) el = null; }   // si no se ve, en el centro
    const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2 - 60, top: innerHeight * 0.32, width: 120, height: 0 };
    const pop = document.createElement('div');
    pop.className = `fame-pop ${n > 0 ? 'is-pos' : 'is-neg'}`;
    pop.textContent = `${n > 0 ? '+' : '−'}${Math.abs(n)} fama`;
    pop.style.left = Math.max(10, Math.min(innerWidth - 170, r.left + r.width / 2 - 70)) + 'px';
    pop.style.top = Math.max(60, Math.min(innerHeight - 60, r.top + Math.min(40, r.height * 0.25))) + 'px';
    document.body.appendChild(pop);
    const rot = (Math.random() * 10 - 5).toFixed(1);
    pop.animate([
        { transform: `translateY(14px) scale(.6) rotate(${rot}deg)`, opacity: 0 },
        { transform: `translateY(0) scale(1.12) rotate(${rot}deg)`, opacity: 1, offset: .18 },
        { transform: `translateY(-8px) scale(1) rotate(${rot}deg)`, opacity: 1, offset: .7 },
        { transform: `translateY(-40px) scale(.95) rotate(${rot}deg)`, opacity: 0 }
    ], { duration: 1900, easing: 'ease-out', fill: 'forwards' }).onfinish = () => pop.remove();
}
// El cartel de madera con el nivel y la barra
function famePlaqueHtml() {
    const st = clLoad(), xp = st.xp || 0, l = clLevel(xp);
    const lo = CL_FAME[l - 1] ?? 0, hi = CL_FAME[l];
    const pct = hi != null ? Math.max(0, Math.min(100, (xp - lo) / (hi - lo) * 100)) : 100;
    return `<button type="button" class="hm-fame" title="Fama de la tienda: sube atendiendo bien, vendiendo y cumpliendo encargos; baja si los clientes se van enfadados o caducan encargos menores">
      <span class="hm-fame-top"><b>${escapeHtml(fameName(l))}</b><small>NIVEL ${l} DE ${CL_FAME.length}</small></span>
      <span class="hm-fame-bar"><i style="width:${pct.toFixed(1)}%"></i><u></u></span>
      <span class="hm-fame-sub"><span>${xp} de fama</span><span>${hi != null ? `faltan ${hi - xp} para «${escapeHtml(fameName(l + 1))}»` : '¡nivel máximo!'}</span></span></button>`;
}
// Al ganar o perder, el trozo nuevo se ve un momento en verde (o en rojo) antes de asentarse
function famePlaqueUpdate(pl, delta) {
    const st = clLoad(), xp = st.xp || 0, l = clLevel(xp);
    const lo = CL_FAME[l - 1] ?? 0, hi = CL_FAME[l];
    const span = hi != null ? hi - lo : 1;
    const pct = hi != null ? Math.max(0, Math.min(100, (xp - lo) / span * 100)) : 100;
    const bar = pl.querySelector('.hm-fame-bar i'), flash = pl.querySelector('.hm-fame-bar u');
    const dp = Math.min(100, Math.abs(delta) / span * 100);
    if (flash) {
        flash.className = delta > 0 ? 'is-pos' : 'is-neg';
        flash.style.left = (delta > 0 ? Math.max(0, pct - dp) : pct) + '%';
        flash.style.width = dp + '%';
        flash.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 1800, fill: 'forwards' });
    }
    if (bar) bar.style.width = pct.toFixed(1) + '%';
    const t = pl.querySelector('.hm-fame-top b'); if (t) t.textContent = fameName(l);
    const sub = pl.querySelector('.hm-fame-sub'); if (sub) sub.innerHTML = `<span>${xp} de fama</span><span>${hi != null ? `faltan ${hi - xp} para «${escapeHtml(fameName(l + 1))}»` : '¡nivel máximo!'}</span>`;
}
// ¡Tu tienda sube de nivel! Nota impresa con lo que desbloqueas
function fameLevelUp(l0, l1) {
    const gains = [];
    if (shopShelves(l1) > shopShelves(l0)) gains.push(`una balda más en la vitrina (${shopSlots(l1)} huecos)`);
    const mo = l => Math.min(6, 2 + Math.floor(l / 2));
    if (mo(l1) > mo(l0)) gains.push(`caben ${mo(l1)} encargos en el corcho`);
    try { const a = { xp: CL_FAME[l0 - 1] || 0 }, z = { xp: CL_FAME[l1 - 1] || 0 }; if (clMax(z) > clMax(a)) gains.push(`caben ${clMax(z)} clientes en la puerta`); } catch (_) {}
    const b = shopBand(l1); gains.push(`encargos especiales ${shopBandTxt(b)}`);
    if (l0 < 3 && l1 >= 3) gains.push('empiezan los encargos de slabs (VG 8 o más)');
    if (l0 < 5 && l1 >= 5) gains.push('los encargos de slabs piden VG 9 o más (y pagan más)');
    if (l0 < 7 && l1 >= 7) gains.push('los encargos de slabs piden VG 10');
    document.querySelector('.fame-up-ov')?.remove();
    const ov = document.createElement('div');
    ov.className = 'vt-ov fame-up-ov';
    ov.innerHTML = `<div class="fame-up">
        <div class="fame-up-k">¡TU TIENDA SUBE DE NIVEL!</div>
        <div class="fame-up-n">${escapeHtml(fameName(l1))}</div>
        <ul>${gains.map(g => `<li>✓ ${escapeHtml(g)}</li>`).join('')}</ul>
        <span class="fame-up-stamp">NIVEL ${l1}</span>
        <button type="button" class="fame-up-ok">¡Seguimos!</button>
      </div>`;
    const close = () => { ov.remove(); if (homeVisible()) renderHome(); };
    ov.querySelector('.fame-up-ok').onclick = close;
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    try { sfx.play('epic'); } catch (_) {}
}
function shopSellP(price, market) { const m = market > 0 ? price / market - 1 : 0; return Math.min(0.95, SHOP_P0 * Math.exp(-Math.max(-0.5, m) / SHOP_K)); }
function shopEta(price, market) {
    const h = 1 / shopSellP(price, market);
    if (h < 6) return 'se vende hoy';
    if (h < 13) return '~1 día';
    const dd = h / 13;
    return dd > 12 ? 'casi nadie lo compra' : `~${Math.round(dd)} días`;
}
function shopMkPct(price, market) { const m = market > 0 ? Math.round((price / market - 1) * 100) : 0; return m === 0 ? 'a precio de mercado' : `${m > 0 ? '+' : '−'}${Math.abs(m)} %`; }
function shopUid() { return 'v' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
// Pasa el tiempo en la vitrina: devuelve lo vendido
function shopRun(hours, when) {
    if (!(hours > 0)) return [];
    const d = getInventoryData(), sh = shopData(d);
    if (!sh.vit.length) return [];
    const day = (d.shopclock || {}).day || 1;
    const sold = [], keep = [];
    sh.vit.forEach(it => {
        const p = 1 - Math.pow(1 - shopSellP(it.price, it.market), hours);
        if (Math.random() < p) sold.push(it); else keep.push(it);
    });
    if (!sold.length) return [];
    sh.vit = keep;
    sold.forEach(it => {
        d.wallet = (d.wallet || 0) + it.price;
        sh.log.push({ t: 'sale', day, when, name: it.name, price: it.price, market: it.market, kind: it.kind, grade: it.slab?.grade || null });
    });
    sh.log = sh.log.slice(-60);
    saveInventoryData(d);
    shopXp(2 * sold.length, when === 'día' && homeVisible() ? '#home-screen .hm-case' : null);
    try { refreshUI(); } catch (_) {}
    if (when === 'día') {
        sfx.play('rare');
        sold.forEach(it => showToast(`🛎️ Vendido en la vitrina: ${it.name} · ${money2(it.price)}`, 'gold', 3500));
        if (_vtRedraw) try { _vtRedraw(sold.map(it => it.id)); } catch (_) {}
        if (homeVisible()) renderHome();
    }
    return sold;
}
// 1.93.4 · Los encargos y las llamadas se crean con el precio que el juego tiene guardado de la
// colección (a veces estimado o viejo). En cuanto se puede se comprueba el precio de verdad —el
// mismo que usa el Sr. Anselmo— y se ajusta lo que pagan / lo que piden, en la misma proporción
var _pfBusy = false;
async function priceFixPending(onDone = null) {
    if (_pfBusy) return false;
    const d0 = getInventoryData(), sh0 = shopData(d0), idx = shopIdx();
    const cur0 = sh0.calls?.cur;
    const ids = new Set((sh0.orders || []).filter(o => o.cardId && !o.pChk && !shopFlexOrder(o)).map(o => o.cardId));
    if (cur0 && !cur0.pChk && !cur0.done && (cur0.kind === 'carta' || cur0.kind === 'vg10') && !(cur0.tries > 0)) ids.add(cur0.cardId);
    const cards = [...ids].map(id => idx.get(id)).filter(Boolean);
    if (!cards.length) return false;
    _pfBusy = true;
    try { await supCheck(cards); } catch (_) {}
    _pfBusy = false;
    const real = new Map(cards.map(c => [c.id, supMarket(c)]));
    const d = getInventoryData(), sh = shopData(d);
    let changed = false;
    (sh.orders || []).forEach(o => {
        if (!o.cardId || o.pChk || shopFlexOrder(o) || !real.has(o.cardId)) return;
        const r = real.get(o.cardId);
        o.pChk = 1;
        if (r > 0 && o.market > 0 && Math.abs(r - o.market) / o.market > 0.05) {
            o.reward = Math.round(o.reward * (r / o.market) * 100) / 100;
            o.market = Math.round(r * 100) / 100;
            changed = true;
        }
    });
    const c = sh.calls?.cur;
    if (c && !c.pChk && !c.done && real.has(c.cardId) && !(c.tries > 0)) {
        const r = real.get(c.cardId), base = c.kind === 'vg10' ? (c.base || c.market / psaMult(10)) : c.market;
        c.pChk = 1;
        if (r > 0 && base > 0 && Math.abs(r - base) / base > 0.05) {
            const k = r / base;
            c.price = Math.max(0.5, Math.round(c.price * k * 100) / 100);
            c.market = Math.round(c.market * k * 100) / 100;
            if (c.kind === 'vg10') c.base = r;
            if (c.card) c.card.price = r;
            changed = true;
        }
    }
    saveInventoryData(d);
    if (changed) { try { if (homeVisible()) renderHome(); } catch (_) {} }
    try { onDone && onDone(changed); } catch (_) {}
    return changed;
}
// Empieza un día nuevo: caducan encargos, llegan encargos nuevos y se prepara el ticket de la mañana
function shopNewDay(day, why) {
    try { promoWarm(day); } catch (_) {}
    const d = getInventoryData(), sh = shopData(d);
    supArrive(sh, day);
    aucResolve(sh, d, day);
    callNewDay(sh, d, day);
    const expired = sh.orders.filter(o => o.due < day);
    sh.orders = sh.orders.filter(o => o.due >= day);
    expired.forEach(o => sh.log.push({ t: 'expired', day, name: o.name, client: o.client }));
    // Solo resta fama el encargo menor que caduca; el especial solo es una oportunidad perdida
    const lost = expired.filter(o => !o.special).length, lostSp = expired.length - lost;
    if (lost || lostSp) shopXp(famePen('encargoMenor') * lost + famePen('encargoEspecial') * lostSp, '#home-screen .hm-cork');
    const lvl = shopLevel(), max = Math.min(6, 2 + Math.floor(lvl / 2));
    let fresh = 0;
    for (let k = 0; k < 2 && sh.orders.length < max; k++) {
        if (k && Math.random() < 0.5) break;
        const hasMinor = sh.orders.some(o => !o.special);
        const o = (!hasMinor && Math.random() < 0.5 ? null : shopMakeOrder(day, d, false)) || (!hasMinor ? shopMakeOrder(day, d, true) : null);
        if (o) { sh.orders.push(o); fresh++; }
    }
    sh.morning = { day, why, from: sh.lastShown ?? 0, expired: expired.length, fresh };
    saveInventoryData(d);
    setTimeout(() => { priceFixPending().catch(() => {}); }, 1500);
}
// Encargos especiales según la fama: [mínimo, máximo] del precio de lo que piden (null = sin tope).
// Para añadir niveles de fama: una fila más aquí y un umbral más en CL_FAME.
var SHOP_ORDER_BANDS = [[50, 100], [100, 200], [200, 350], [350, 500], [500, null], [800, null], [1200, null]];
function shopBand(lvl = shopLevel()) { return SHOP_ORDER_BANDS[Math.max(1, Math.min(lvl, SHOP_ORDER_BANDS.length)) - 1]; }
function shopInBand(p, b) { return p >= b[0] && (b[1] == null || p <= b[1]); }
function shopBandTxt(b) { return b[1] == null ? `más de $${b[0]}` : `entre $${b[0]} y $${b[1]}`; }
// El índice de cartas cuesta leerlo: lo guardamos unos segundos mientras se pinta la tienda
var _soIdx = null, _soT = 0;
function shopIdx() { if (!_soIdx || _soIdx.size < 20 || Date.now() - _soT > 4000) { _soIdx = slabCardIndex(); _soT = Date.now(); } return _soIdx; }
function shopSetOf(c) { return c.set?.id || (() => { try { return setOfCardId(c.id); } catch (_) { return ''; } })(); }
function shopWho() { try { const c = clCast(); return { client: c.name, look: c.look, job: c.job || '' }; } catch (_) { return { client: 'Cliente', look: null, job: '' }; } }
function shopPickW(list, wf) {
    const w = list.map(wf); let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
}
// minor = encargo menor (barato, de los de siempre); si no, encargo especial según tu fama
function shopMakeOrder(day, d, minor = false) {
    const idx = [...shopIdx().values()].filter(c => c.images?.small);
    if (idx.length < 20) return null;
    const owned = d.owned_cards || {};
    const all = idx.map(c => ({ c, p: getBestPrice(c) || 0 })).filter(x => x.p > 0);
    const fresh = l => { const nm = l.filter(x => !(owned[x.c.id]?.quantity > 0)); return nm.length > 3 && Math.random() < 0.75 ? nm : l; };
    if (minor) {
        const pool = all.filter(x => x.p >= 1.5 && x.p < 50);
        if (!pool.length) return null;
        const pick = shopPickW(fresh(pool), x => 1 / Math.sqrt(x.p));
        const graded = Math.random() < 0.3 && pick.p * 1.5 >= 30;
        const minGrade = graded ? (Math.random() < 0.15 ? 10 : Math.random() < 0.5 ? 9 : 8) : null;
        const base = graded ? vgMkt(pick, minGrade) : pick.p;
        const reward = Math.round(base * (graded ? 1.2 + Math.random() * 0.15 : 1.25 + Math.random() * 0.2) * 100) / 100;
        return { id: shopUid(), cardId: pick.c.id, name: pick.c.name, set: pick.c.set?.name || '', img: pick.c.images.small, minGrade, reward, market: pick.p, due: day + 2 + Math.floor(Math.random() * 3), ...shopWho() };
    }
    const b = shopBand(), due = day + 4 + Math.floor(Math.random() * 4), lvl = shopLevel();
    // Nota mínima de los encargos de slabs: sube con la fama
    const g = lvl >= 7 ? 10 : lvl >= 5 ? 9 : 8;
    const vgOk = lvl >= 3;
    const mk = (mode, mult, extra) => ({ id: shopUid(), special: true, mult: Math.round(mult * 100) / 100, reward: 0, market: 0, min: b[0], due, ...extra, ...shopWho(), type: extra.type, mode });
    // Elegimos tipo: carta concreta, colección (solo carta / solo VG / acepta VG), cualquier VG o cualquier carta
    const roll = shopPickW([
        ['card', 25], ['set-raw', 18], ['set-any', 14], ['anyraw', 13],
        ...(vgOk ? [['set-vg', 15], ['anyvg', 15]] : [])
    ], x => x[1])[0];
    if (roll.startsWith('set-')) {
        const mode = roll.slice(4);
        const need = x => (mode === 'vg' ? vgMkt(x, g) : x.p) >= b[0];
        const bySet = new Map();
        all.forEach(x => { if (!need(x)) return; const k = shopSetOf(x.c); if (!k) return; if (!bySet.has(k)) bySet.set(k, []); bySet.get(k).push(x); });
        const sets = [...bySet.values()];
        if (sets.length) {
            const l = sets[Math.floor(Math.random() * sets.length)].sort((a, z) => z.p - a.p);
            const c = l[0].c, sn = c.set?.name || 'esta colección';
            const mult = mode === 'vg' ? 1.35 + Math.random() * 0.15 : mode === 'any' ? 1.2 + Math.random() * 0.1 : 1.25 + Math.random() * 0.15;
            return mk(mode, mult, { type: 'set', setId: shopSetOf(c), setName: sn, minGrade: mode === 'vg' ? g : null,
                name: mode === 'vg' ? `Una de ${sn} en VG ${g}+` : `Una de ${sn}`, set: `de más de $${b[0]}`, img: c.images.small, logo: c.set?.images?.logo || '' });
        }
    }
    if (roll === 'anyvg' && all.some(x => vgMkt(x, g) >= b[0])) {
        const show = all.filter(x => vgMkt(x, g) >= b[0]).sort((a, z) => a.p - z.p)[0];
        return mk('vg', 1.2 + Math.random() * 0.1, { type: 'anyvg', minGrade: g, name: `Cualquier VG ${g}+`, set: `que valga más de $${b[0]}`, img: show.c.images.small });
    }
    if (roll === 'anyraw' && all.some(x => x.p >= b[0])) {
        const show = all.filter(x => x.p >= b[0]).sort((a, z) => a.p - z.p)[0];
        return mk('raw', 1.15 + Math.random() * 0.1, { type: 'anyraw', minGrade: null, name: 'Cualquier carta', set: `que valga más de $${b[0]}`, img: show.c.images.small });
    }
    // Un slab concreto cuyo valor esté en tu franja (parte de los de «carta concreta»)
    if (vgOk && Math.random() < 0.35) {
        const gg = Math.random() < 0.2 ? 10 : Math.random() < 0.5 ? 9 : 8;
        const pool = all.filter(x => shopInBand(vgMkt(x, gg), b));
        if (pool.length) {
            const pick = shopPickW(fresh(pool), x => 1 / Math.sqrt(x.p));
            const reward = Math.round(vgMkt(pick, gg) * (1.25 + Math.random() * 0.15) * 100) / 100;
            return { id: shopUid(), special: true, type: 'card', cardId: pick.c.id, name: pick.c.name, set: pick.c.set?.name || '', img: pick.c.images.small, minGrade: gg, reward, market: pick.p, due, ...shopWho() };
        }
    }
    // Una promo concreta (no sale en sobres: proveedor o teléfono)
    if (Math.random() < 0.15) {
        const pp = all.filter(x => isPromoCard(x.c) && x.p >= Math.max(3, b[0] * 0.3) && (b[1] == null || x.p <= b[1] * 2));
        if (pp.length) {
            const pick = shopPickW(pp, x => 1 / Math.sqrt(x.p));
            const reward = Math.round(pick.p * (1.3 + Math.random() * 0.15) * 100) / 100;
            return { id: shopUid(), special: true, type: 'card', cardId: pick.c.id, name: pick.c.name, set: `${pick.c.set?.name || ''} · promo, no sale en sobres`, img: pick.c.images.small, minGrade: null, reward, market: pick.p, due, promo: true, ...shopWho() };
        }
    }
    // c) Una carta concreta en tu franja (si no hay ninguna conocida, de las más caras que haya)
    let pool = all.filter(x => shopInBand(x.p, b));
    if (!pool.length) pool = all.filter(x => x.p >= b[0]).sort((a, z) => a.p - z.p).slice(0, 6);
    if (!pool.length) pool = all.filter(x => x.p >= 20).sort((a, z) => z.p - a.p).slice(0, 6);
    if (!pool.length) return null;
    const pick = shopPickW(fresh(pool), x => 1 / Math.sqrt(x.p));
    const reward = Math.round(pick.p * (1.3 + Math.random() * 0.2) * 100) / 100;
    return { id: shopUid(), special: true, type: 'card', cardId: pick.c.id, name: pick.c.name, set: pick.c.set?.name || '', img: pick.c.images.small, minGrade: null, reward, market: pick.p, due, ...shopWho() };
}
// Lo que paga un encargo (en los de colección depende de la carta que entregues)
function shopFlexOrder(o) { return o.type === 'set' || o.type === 'anyvg' || o.type === 'anyraw'; }
function shopOrderPay(o, has) { return shopFlexOrder(o) ? (has?.price ? Math.round(has.price * o.mult * 100) / 100 : 0) : o.reward; }
function shopOrderPayTxt(o, has) { return shopFlexOrder(o) ? (has ? money2(shopOrderPay(o, has)) : `mercado +${Math.round((o.mult - 1) * 100)} %`) : money2(o.reward); }
// Qué acepta un encargo flexible: la etiqueta del sello y la explicación
function shopOrderRule(o) {
    const g = o.minGrade, m = o.mode || 'raw';
    if (o.type === 'anyvg') return { stamp: `VG ${g}+ · de lo que sea`, what: `cualquier slab con nota ${g} o más que valga más de $${o.min}`, where: 'Gradea en la Cámara cualquier carta buena: vale de cualquier colección.' };
    if (o.type === 'anyraw') return { stamp: 'solo carta · de lo que sea', what: `cualquier carta suelta (sin gradear) que valga más de $${o.min}`, where: 'Vale de cualquier colección; los slabs no cuentan.' };
    const sn = escapeHtml(o.setName || '');
    if (m === 'vg') return { stamp: `solo VG ${g}+`, what: `un slab de ${sn} con nota ${g} o más que valga más de $${o.min}`, where: `Abre sobres de ${sn} y gradea en la Cámara; las cartas sueltas no cuentan.` };
    if (m === 'any') return { stamp: 'acepta VG', what: `cualquier carta de ${sn} de más de $${o.min}, suelta o gradeada`, where: `Abre sobres de ${sn}; si gradeas una, cuenta el valor del slab.` };
    return { stamp: 'solo carta', what: `cualquier carta suelta de ${sn} de más de $${o.min}`, where: `Abre sobres de ${sn}; los slabs no cuentan.` };
}
// ¿Tengo con qué cumplir el encargo?
// 1.93.6 · Nombre y foto de cartas tuyas cuya colección no está guardada en el navegador
// (antes salían como «pop5-3» con la foto de otra carta): se piden una vez y se recuerdan
var CARDINFO_KEY = 'pv_cardinfo', _cardInfo = null;
function cardInfoGet(id) {
    if (!_cardInfo) { try { _cardInfo = JSON.parse(localStorage.getItem(CARDINFO_KEY)) || {}; } catch (_) { _cardInfo = {}; } }
    return _cardInfo[id] || null;
}
async function cardInfoFetch(ids) {
    cardInfoGet('');
    const miss = [...new Set(ids)].filter(id => id && !_cardInfo[id]).slice(0, 12);
    if (!miss.length) return false;
    let got = false;
    for (const id of miss) {
        try {
            const c = await fetchCardById(id);
            if (c?.name) { _cardInfo[id] = { name: c.name, img: c.images?.small || '', set: c.set?.name || '', number: c.number || '' }; got = true; }
        } catch (_) {}
    }
    if (got) { try { localStorage.setItem(CARDINFO_KEY, JSON.stringify(_cardInfo)); } catch (_) {} }
    return got;
}
// Qué le darías al cliente del encargo: lo más barato que vale, salvo que tú elijas otra cosa
var _orPick = {};
function shopCanFill(o, d = getInventoryData()) {
    const list = shopFillOptions(o, d);
    if (!list.length) return null;
    return list.find(x => x.key === _orPick[o.id]) || list[0];
}
// Todas las cartas o slabs tuyos que cumplen el encargo, de la más barata a la más cara
function shopFillOptions(o, d = getInventoryData()) {
    if (shopFlexOrder(o)) {
        // Lo más barato que cumpla el encargo (así no regalas lo mejor)
        const idx = shopIdx(); let best = null;
        const mode = o.type === 'anyvg' ? 'vg' : o.type === 'anyraw' ? 'raw' : (o.mode || 'raw');
        const inSet = id => { if (o.type !== 'set') return true; const c = idx.get(id); return c ? shopSetOf(c) === o.setId : String(id).split('-')[0] === o.setId; };
        const all = [];
        const take = x => { if (x.price >= o.min) all.push(x); };
        if (mode !== 'vg') Object.keys(d.owned_cards || {}).forEach(id => {
            if (freeOf(d, id) <= 0 || !inSet(id)) return;
            const c = idx.get(id), own = d.owned_cards[id], ci = cardInfoGet(id);
            // El mismo precio que ves en el álbum: el último precio real (no el estimado de la caché)
            const price = (c && supMarket(c)) || own.lastPrice || 0;
            take({ key: 'r:' + id, raw: true, cardId: id, name: c?.name || own.card?.name || ci?.name || id, price, img: c?.images?.small || own.card?.images?.small || ci?.img || '', noInfo: !c && !ci });
        });
        if (mode !== 'raw') (d.psa_cards || []).forEach((sl, i) => {
            if (sl.locked || !inSet(sl.cardId)) return;
            if (o.minGrade && (sl.grade || 0) < o.minGrade) return;
            const c = idx.get(sl.cardId);
            // El mismo valor que ves en la Cámara de gradeos (precio de la carta al gradearla × nota)
            const base = sl.basePrice || (c && supMarket(c)) || 0;
            take({ key: 's:' + sl.certNumber, raw: false, i, cardId: sl.cardId, name: `${c?.name || sl.cardDetails?.name || 'Slab'} · VG ${sl.black && sl.grade >= 10 ? '10 Black Label' : sl.grade}`, price: base * slabMult(sl), img: c?.images?.small || sl.cardDetails?.images?.small || '' });
        });
        return all.sort((a, b) => a.price - b.price);
    }
    if (o.minGrade) {
        const list = (d.psa_cards || []).map((s, i) => ({ s, i })).filter(x => x.s.cardId === o.cardId && x.s.grade >= o.minGrade && !x.s.locked);
        list.sort((a, b) => a.s.grade - b.s.grade || (a.s.black ? 1 : 0) - (b.s.black ? 1 : 0));
        return list.map(x => ({ ...x, key: 's:' + x.s.certNumber, name: `${x.s.cardDetails?.name || o.name} · VG ${x.s.black && x.s.grade >= 10 ? '10 Black Label' : x.s.grade}`, img: x.s.cardDetails?.images?.small || o.img, grade: x.s.grade }));
    }
    return freeCopies(o.cardId) > 0 ? [{ key: 'r:' + o.cardId, raw: true }] : [];
}
function shopFill(o) {
    const d = getInventoryData(), sh = shopData(d);
    const has = shopCanFill(o, d);
    if (!has) return false;
    const cid = has.cardId || o.cardId, pay = shopOrderPay(o, has);
    if (has.raw) { const it = d.owned_cards[cid]; it.quantity -= 1; if (it.quantity <= 0) delete d.owned_cards[cid]; }
    else d.psa_cards.splice(has.i, 1);
    d.wallet = (d.wallet || 0) + pay;
    sh.orders = sh.orders.filter(x => x.id !== o.id);
    delete _orPick[o.id];
    sh.log.push({ t: 'order', day: (d.shopclock || {}).day || 1, name: has.name || o.name, price: pay, client: o.client });
    saveInventoryData(d);
    shopXp(o.special ? 15 : 10, '#home-screen .hm-cork');
    try { refreshUI(); } catch (_) {}
    return pay;
}
// Mientras la vitrina está abierta, el índice de cartas se lee una sola vez (leerlo es lento)
var _vtIdx = null, _vtRedraw = null;
function vtIndex() { return _vtIdx || (_vtIdx = slabCardIndex()); }
function freeOf(d, id) { const it = d.owned_cards?.[id]; return it ? Math.max(0, (it.quantity || 0) - (it.locked ? 1 : 0)) : 0; }
// Poner y quitar de la vitrina
function shopPut(kind, ref, pct = 0.05) {
    const d = getInventoryData(), sh = shopData(d);
    if (sh.vit.length >= shopSlots()) { showToast('La vitrina está llena: sube de reputación para destapar otra balda', 'info', 3000); return false; }
    const idx = vtIndex();
    let it = null;
    if (kind === 'card') {
        if (freeOf(d, ref) <= 0) { showToast('🔒 No tienes una copia libre de esa carta', 'warning', 2500); return false; }
        const c = idx.get(ref); const own = d.owned_cards[ref];
        const market = Math.max(0.1, (c ? getBestPrice(c) : 0) || own.lastPrice || 0.1);
        own.quantity -= 1; if (own.quantity <= 0) delete d.owned_cards[ref];
        it = { id: shopUid(), kind: 'card', cardId: ref, name: c?.name || ref, img: c?.images?.small || '', market };
    } else {
        const i = (d.psa_cards || []).findIndex(s => s.certNumber === ref);
        if (i < 0) return false;
        const sl = d.psa_cards[i];
        if (sl.locked) { showToast('🔒 Ese slab está bloqueado', 'warning', 2500); return false; }
        d.psa_cards.splice(i, 1);
        it = { id: shopUid(), kind: 'slab', cardId: sl.cardId, slab: sl, name: sl.cardDetails?.name || sl.cardId, img: sl.cardDetails?.images?.small || '', market: Math.max(0.1, (sl.basePrice || 0) * slabMult(sl)) };
    }
    it.price = Math.round(it.market * (1 + pct) * 100) / 100;
    it.at = Date.now();
    sh.vit.push(it);
    saveInventoryData(d);
    return true;
}
function shopTake(id) {
    const d = getInventoryData(), sh = shopData(d);
    const it = sh.vit.find(x => x.id === id);
    if (!it) return;
    sh.vit = sh.vit.filter(x => x.id !== id);
    if (it.kind === 'slab') { d.psa_cards = d.psa_cards || []; d.psa_cards.push(it.slab); }
    else { const o = d.owned_cards[it.cardId]; if (o) o.quantity += 1; else d.owned_cards[it.cardId] = { quantity: 1, lastPrice: it.market }; }
    saveInventoryData(d);
}
function shopReprice(id, pct) {
    const d = getInventoryData(), sh = shopData(d);
    const it = sh.vit.find(x => x.id === id);
    if (!it) return;
    it.price = Math.max(0.01, Math.round(it.market * (1 + pct) * 100) / 100);
    saveInventoryData(d);
}
// Poner algo en la vitrina desde el álbum o la Cámara (sin pasar por la tienda)
function vitPutFrom(kind, ref, after) {
    if (shopData().vit.length >= shopSlots()) { showToast(`La vitrina está llena (${shopSlots()} huecos). Sube de reputación o retira algo`, 'info', 3500); return; }
    _vtIdx = null;
    if (!shopPut(kind, ref)) return;
    const it = shopData().vit.slice(-1)[0];
    sfx.play('flip');
    showToast(`🏷️ A la venta en la vitrina por ${money2(it.price)} (+5 % sobre el mercado) · el precio lo cambias desde la vitrina de la tienda`, 'gold', 4500);
    try { after?.(); } catch (_) {}
    try { refreshUI(); } catch (_) {}
    // El álbum (o la Cámara) deja de contar lo que se ha ido a la vitrina
    try { if (albumScreen.style.display !== 'none') renderAlbum(); } catch (_) {}
}
// ── La vitrina abierta ──
function vitItemHtml(it, big = false) {
    const m = it.slab ? `<span class="vt-slab${it.slab.black && it.slab.grade >= 10 ? ' is-black' : ''}"><span class="hm-slab-lab"><i>VG</i><b>${it.slab.grade}</b></span><span class="hm-slab-img" style="background-image:url('${it.img}')"></span></span>`
        : `<span class="vt-card" style="background-image:url('${it.img}')"></span>`;
    return `<button type="button" class="vt-item" data-id="${it.id}" title="${escapeHtml(it.name)}">${m}<em class="hm-tag">${money2(it.price)}</em>${big ? `<small class="vt-hint">mercado ${money2(it.market)}<br><b>${shopMkPct(it.price, it.market)} · ${shopEta(it.price, it.market)}</b></small>` : ''}</button>`;
}
function openVitrina() {
    document.querySelector('.vt-ov')?.remove();
    const ov = document.createElement('div');
    ov.className = 'vt-ov';
    let sel = null, q = '', cache = null;
    _vtIdx = null;
    // La lista de lo que se puede poner solo se recalcula cuando pones o quitas algo
    const candidates = d => {
        if (cache) return cache;
        const idx = vtIndex();
        cache = [
            ...Object.entries(d.owned_cards || {}).map(([id, it]) => { const n = freeOf(d, id); if (n <= 0) return null; const c = idx.get(id); return c ? { kind: 'card', ref: id, name: c.name, set: c.set?.name || '', img: c.images?.small, v: getBestPrice(c) || it.lastPrice || 0, n } : null; }).filter(Boolean),
            ...(d.psa_cards || []).filter(s => !s.locked).map(s => ({ kind: 'slab', ref: s.certNumber, name: `${s.cardDetails?.name || s.cardId} · VG ${s.grade}${s.black && s.grade >= 10 ? ' Black' : ''}`, set: s.cardDetails?.setName || '', img: s.cardDetails?.images?.small, v: (s.basePrice || 0) * slabMult(s) })),
        ].filter(x => x.v >= 0.5).sort((a, b) => b.v - a.v);
        cache.forEach(x => { x.key = `${x.name} ${x.set}`.toLowerCase(); });
        return cache;
    };
    const draw = () => {
        const d = getInventoryData(), sh = shopData(d);
        const lvl = shopLevel(), shelves = shopShelves(lvl), slots = shopSlots(lvl);
        const rows = [];
        for (let r = 0; r < shelves; r++) {
            const items = sh.vit.slice(r * 4, r * 4 + 4);
            rows.push(`<div class="vt-shelf">${items.map(it => vitItemHtml(it, true)).join('')}${items.length < 4 ? `<button type="button" class="vt-free">+ poner<br>algo</button>` : ''}</div>`);
        }
        if (shelves < 6) rows.push(`<div class="vt-shelf is-locked"><span>🔒 balda ${shelves + 1} · se destapa con reputación ★${lvl + 1}</span></div>`);
        const cands = candidates(d).filter(x => !q || x.key.includes(q)).slice(0, 40);
        const cur = sel && sh.vit.find(x => x.id === sel);
        ov.innerHTML = `
          <div class="vt-case">
            <div class="vt-title">Tu vitrina <small>${sh.vit.length} de ${slots} huecos · se vende sola, también de noche</small></div>
            <div class="vt-glass">${rows.join('')}</div>
            <div class="vt-scrollhint">↓ rueda del ratón o desliza para ver más baldas</div>
          </div>
          <div class="vt-sheet">
            <button type="button" class="vt-close">✕ cerrar</button>
            ${cur ? `
              <div class="vt-k">Etiqueta de precio</div>
              <div class="vt-cur">${vitItemHtml(cur)}<div><b>${escapeHtml(cur.name)}</b><span>mercado ${money2(cur.market)}</span><span>ahora: <b>${money2(cur.price)}</b> · ${shopMkPct(cur.price, cur.market)} · ${shopEta(cur.price, cur.market)}</span></div></div>
              <div class="vt-prices">${SHOP_MARKUPS.map(m => `<button type="button" data-m="${m}">${m === 0 ? 'mercado' : (m > 0 ? '+' : '−') + Math.abs(Math.round(m * 100)) + ' %'}<small>${money2(cur.market * (1 + m))} · ${shopEta(cur.market * (1 + m), cur.market)}</small></button>`).join('')}</div>
              <div class="vt-acts"><button type="button" class="vt-take">retirar de la vitrina</button><button type="button" class="vt-back">← poner otra cosa</button></div>`
            : `
              <div class="vt-k">Poner a la venta</div>
              <p class="vt-help">De tu colección y tus slabs (lo protegido no sale). Lo que pones sale del álbum mientras está en la vitrina; si lo retiras, vuelve.</p>
              <input type="search" class="vt-q" placeholder="🔍 buscar carta…" value="${escapeHtml(q)}">
              <div class="vt-list">${cands.map(x => `<button type="button" class="vt-cand" data-kind="${x.kind}" data-ref="${escapeHtml(String(x.ref))}"><span class="vt-ci" style="background-image:url('${x.img || ''}')"></span><span class="vt-cn"><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.set)} · mercado ${money2(x.v)}${x.n > 1 ? ` · ×${x.n}` : ''}</small></span><em>poner</em></button>`).join('') || '<p class="vt-help">No hay nada que poner (o está todo protegido).</p>'}</div>
              <p class="vt-tip">Truco: a precio de mercado se vende en menos de un día; con +5–10 % ganas más pero tarda un par de días. Muy caro (+30 %), casi nadie lo compra.</p>`}
          </div>`;
        ov.querySelector('.vt-close').onclick = closeVt;
        ov.querySelectorAll('.vt-item').forEach(b => b.onclick = () => { sel = b.dataset.id; draw(); });
        ov.querySelectorAll('.vt-free').forEach(b => b.onclick = () => { sel = null; draw(); ov.querySelector('.vt-q')?.focus(); });
        ov.querySelector('.vt-back')?.addEventListener('click', () => { sel = null; draw(); });
        ov.querySelector('.vt-take')?.addEventListener('click', () => { shopTake(sel); cache = null; sfx.play('flip'); showToast('Vuelve a tu álbum', 'info', 1800); sel = null; draw(); });
        ov.querySelectorAll('.vt-prices [data-m]').forEach(b => b.onclick = () => { shopReprice(sel, +b.dataset.m); sfx.play('flip'); draw(); });
        const qi = ov.querySelector('.vt-q');
        if (qi) qi.oninput = () => { q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; draw(); const n = ov.querySelector('.vt-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} };
        ov.querySelectorAll('.vt-cand').forEach(b => b.onclick = () => {
            const ok = shopPut(b.dataset.kind, b.dataset.kind === 'slab' ? +b.dataset.ref : b.dataset.ref);
            if (ok) { cache = null; sfx.play('flip'); const sh2 = shopData(); sel = sh2.vit[sh2.vit.length - 1]?.id || null; }
            draw();
        });
    };
    // Al cerrar se actualiza lo demás (álbum, caja, logros) una sola vez
    // Si se vende algo mientras la tienes abierta, desaparece de la balda al momento
    _vtRedraw = soldIds => {
        if (!ov.isConnected) { _vtRedraw = null; return; }
        if (sel && soldIds.includes(sel)) sel = null;
        const a = document.activeElement, typing = a && a.classList?.contains('vt-q'), pos = typing ? a.selectionStart : 0;
        draw();
        if (typing) { const n = ov.querySelector('.vt-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} } }
    };
    function closeVt() { _vtRedraw = null; ov.remove(); _vtIdx = null; try { refreshUI(); } catch (_) {} if (homeVisible()) renderHome(); }
    draw();
    ov.addEventListener('click', e => { if (e.target === ov) closeVt(); });
    document.body.appendChild(ov);
}
// ── Un encargo del corcho ──
function openOrder(id) {
    const d = getInventoryData(), sh = shopData(d);
    const o = sh.orders.find(x => x.id === id);
    if (!o) return;
    // Si aún no se ha comprobado el precio de verdad, se comprueba y se vuelve a pintar
    if (o.cardId && !o.pChk && !shopFlexOrder(o)) priceFixPending(ch => { const ov = document.querySelector('.vt-ov'); if (ch && ov && ov.dataset.order === id) openOrder(id); }).catch(() => {});
    const day = (d.shopclock || {}).day || 1;
    const left = o.due - day;
    const can = shopCanFill(o, d), isSet = shopFlexOrder(o), rule = isSet ? shopOrderRule(o) : null;
    const opts = shopFillOptions(o, d);
    document.querySelector('.vt-ov')?.remove();
    const ov = document.createElement('div');
    ov.className = 'vt-ov or-ov';
    ov.dataset.order = id;
    ov.innerHTML = `<div class="or-card">
        <i class="hm-pin" style="--c:#C0392B;left:50%;top:-8px"></i>
        <div class="or-top"><span class="hm-pola">${o.look ? `<img src="${escapeHtml(o.look)}" alt="">` : '<span class="hm-pola-ph">?</span>'}<small>${escapeHtml(o.client)}</small></span>
          <div><div class="vt-k">${o.special ? '★ Encargo especial' : 'Encargo menor'}</div><b class="or-name">${isSet ? escapeHtml(o.name) : escapeHtml(o.name) + (o.minGrade ? ` en VG ${o.minGrade} o más` : '')}</b><span class="or-set">${isSet ? `${rule.what} <em class="hm-rule">${escapeHtml(rule.stamp)}</em>` : escapeHtml(o.set)}</span>
          <span class="or-pay">${isSet ? (can ? `le das <b>${escapeHtml(can.name)}</b> (${money2(can.price)}) y paga <b>${shopOrderPayTxt(o, can)}</b>` : `paga <b>el mercado de la carta +${Math.round((o.mult - 1) * 100)} %</b>`) : `paga <b>${money2(o.reward)}</b> <small>(mercado ${money2(o.minGrade ? vgMktId(o.cardId, o.market, o.minGrade) : o.market)})</small>`}</span>
          <span class="or-due${left <= 0 ? ' is-late' : ''}">${left <= 0 ? '¡es para hoy!' : `quedan ${left} ${left === 1 ? 'día' : 'días'}`}</span></div>
          <span class="vt-card or-img" style="background-image:url('${escapeHtml(isSet && can?.img ? can.img : o.img)}')"></span></div>
        <p class="vt-help">${isSet ? (can ? `¡Tienes ${can.raw ? 'una carta' : 'un slab'} que vale! ${opts.length > 1 ? 'Te propongo la más barata que vale; si prefieres darle otra, elígela abajo.' : 'Le das la única que tienes que vale.'}` : rule.where) + (o.special ? ' Si caduca, no pierdes fama.' : '') : (can ? (o.minGrade ? '¡Tienes un slab que vale! Se lo das y te paga al momento.' : '¡La tienes! Se la das y te paga al momento.') : (o.minGrade ? `Necesitas esta carta gradeada con un VG ${o.minGrade} o más. Ábrela en sobres o cómprala en la Ventanilla, y gradéala.` : 'Todavía no la tienes libre. Búscala en sobres o en la Ventanilla (las protegidas no cuentan).')) + (o.special ? ' Si caduca, no pierdes fama.' : '')}</p>
        ${(() => {
            if (can) return '';
            const inT = sh.sup.find(x => x.forOrder === o.id || (!isSet && !o.minGrade && x.cardId === o.cardId));
            if (inT) return `<div class="or-sup"><span class="or-sup-b is-off">📦 ya pedida al proveedor · llega ${supDayTxt(inT.arrive, day)}</span></div>`;
            if (!isSet && !o.minGrade) {
                const c = shopIdx().get(o.cardId); if (!c) return '';
                const p = supMarket(c) || o.market || 0, pr = supPrice(p), arr = day + supDelay(p);
                if (arr > o.due) return `<div class="or-sup"><span class="or-sup-b is-off">📞 el proveedor llega tarde: caduca antes</span></div>`;
                return `<div class="or-sup"><button type="button" class="or-sup-b" data-sup="card" ${(d.wallet || 0) < pr || sh.sup.length >= SUP_MAX ? 'disabled' : ''}>📞 pedírsela al proveedor · ${money2(pr)} · ${supDelay(p) === 1 ? '1 día' : '2 días'}</button></div>`;
            }
            if (isSet && (o.type === 'anyraw' || (o.mode || 'raw') !== 'vg') && o.type !== 'anyvg') return `<div class="or-sup"><button type="button" class="or-sup-b" data-sup="find">📞 buscar una en el proveedor</button></div>`;
            return '';
        })()}
        ${opts.length > 1 ? `<div class="or-pick"><div class="vt-k">¿Qué le das? · tienes ${opts.length} que valen</div><div class="or-pick-l">${opts.map(x => `<button type="button" class="or-opt${x.key === can.key ? ' is-on' : ''}" data-k="${escapeHtml(x.key)}"><span class="or-opt-i" style="background-image:url('${escapeHtml(x.img || (x.cardId === o.cardId ? o.img : '') || '')}')"></span><b>${escapeHtml(x.name || o.name)}</b><small>${isSet ? `vale ${money2(x.price)} · te paga ${shopOrderPayTxt(o, x)}` : `te paga ${shopOrderPayTxt(o, x)}`}</small></button>`).join('')}</div></div>` : ''}
        <div class="vt-acts"><button type="button" class="or-no">no me interesa <small class="at-pen">−${Math.abs(famePen('rechazarEncargo'))} fama</small></button><button type="button" class="or-close">cerrar</button><button type="button" class="or-give" ${can ? '' : 'disabled'}>Entregar · ${isSet && !can ? '—' : shopOrderPayTxt(o, can)}</button></div>
      </div>`;
    const close = () => { ov.remove(); if (homeVisible()) renderHome(); };
    ov.querySelector('.or-close').onclick = close;
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    ov.querySelector('.or-no').onclick = () => { const d2 = getInventoryData(), s2 = shopData(d2); s2.orders = s2.orders.filter(x => x.id !== id); s2.log.push({ t: 'expired', day, name: o.name, client: o.client, rejected: true }); saveInventoryData(d2); close(); shopXp(famePen('rechazarEncargo'), '#home-screen .hm-cork'); };
    ov.querySelector('[data-sup="card"]')?.addEventListener('click', async e => { const c = shopIdx().get(o.cardId); e.currentTarget.disabled = true; const btn = e.currentTarget; if (c && await supOrder(c, o.id)) { ov.remove(); openOrder(id); } else btn.disabled = false; });
    ov.querySelector('[data-sup="find"]')?.addEventListener('click', () => { ov.remove(); openCatalog(null, 'sueltas'); });
    ov.querySelectorAll('.or-opt').forEach(b => b.onclick = () => { _orPick[o.id] = b.dataset.k; sfx.play('flip'); openOrder(id); });
    // Cartas sin nombre ni foto guardados: se piden y se vuelve a pintar
    const noInfo = opts.filter(x => x.noInfo).map(x => x.cardId);
    if (noInfo.length) cardInfoFetch(noInfo).then(got => { if (got && ov.isConnected) openOrder(id); }).catch(() => {});
    ov.querySelector('.or-give').onclick = () => { const paid = shopFill(o); if (paid) { sfx.play('epic'); showToast(`🤝 Encargo cumplido: ${o.client} te paga ${money2(paid)} · +reputación`, 'gold', 4000); } close(); };
    document.body.appendChild(ov);
}
// ── El libro de cuentas por dentro ──
// «dinero total · hoy: +$X» para el libro de cuentas de la tienda
function ledgerTodayTxt(d = getInventoryData()) {
    const sh = shopData(d), day = (d.shopclock || {}).day || 1;
    const t = (sh.log || []).filter(e => (e.day || 0) === day && e.price && e.t !== 'expired').reduce((a, e) => a + e.price, 0);
    return `dinero total${t ? ` · hoy <em class="${t > 0 ? 'is-pos' : 'is-neg'}">${t > 0 ? '+' : '−'}${money2(Math.abs(t))}</em>` : ''} · día ${day}`;
}
function openLedger() {
    const d = getInventoryData(), sh = shopData(d);
    const day = (d.shopclock || {}).day || 1;
    const log = [...sh.log].reverse();
    const byDay = new Map();
    log.forEach(e => { const k = e.day || day; if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(e); });
    const line = e => e.t === 'sale' ? `<div class="lg2-l"><span>Vitrina · ${escapeHtml(e.name)}${e.grade ? ` VG ${e.grade}` : ''}</span><b class="is-pos">+${money2(e.price)}</b></div>`
        : e.t === 'order' ? `<div class="lg2-l"><span>Encargo de ${escapeHtml(e.client || '')} · ${escapeHtml(e.name)}</span><b class="is-pos">+${money2(e.price)}</b></div>`
        : e.t === 'supbuy' ? `<div class="lg2-l"><span>📞 Pedido al proveedor · ${escapeHtml(e.name)}</span><b class="is-neg">−${money2(Math.abs(e.price))}</b></div>`
        : e.t === 'parcel' ? `<div class="lg2-l"><span>📦 Llegó del proveedor · ${escapeHtml(e.name)}</span><b></b></div>`
        : e.t === 'callbuy' ? `<div class="lg2-l"><span>📞 Compra por teléfono a ${escapeHtml(e.client || '')} · ${escapeHtml(e.name)}${e.fake ? ' <em class="lg2-fake">falsa</em>' : ''}</span><b class="is-neg">−${money2(Math.abs(e.price))}</b></div>`
        : e.t === 'tasar' ? `<div class="lg2-l"><span>🔍 Tasación · ${escapeHtml(e.name)} → ${TASA_TXT[e.res] || ''}</span><b class="is-neg">−${money2(Math.abs(e.price))}</b></div>`
        : e.t === 'callcaught' ? `<div class="lg2-l is-x"><span>🔍 Pillaste a ${escapeHtml(e.name)} con una falsificación</span><b></b></div>`
        : e.t === 'callmiss' ? `<div class="lg2-l is-x"><span>📞 No cogiste la llamada de ${escapeHtml(e.name)}</span><b></b></div>`
        : e.t === 'callend' ? `<div class="lg2-l is-x"><span>📞 ${escapeHtml(e.name)} colgó sin trato</span><b></b></div>`
        : e.t === 'auctin' ? `<div class="lg2-l"><span>🔨 Entregado a la casa de subastas · ${escapeHtml(e.name)}</span><b></b></div>`
        : e.t === 'auction' ? `<div class="lg2-l"><span>🔨 Subastado · ${escapeHtml(e.name)} (puja ${money2(e.bid)} − comisión ${money2(e.fee)})</span><b class="is-pos">+${money2(e.price)}</b></div>`
        : `<div class="lg2-l is-x"><span>✕ ${e.rejected ? 'rechazaste' : 'caducó'} el encargo de ${escapeHtml(e.client || '')} (${escapeHtml(e.name)})</span><b></b></div>`;
    const tot = k => (byDay.get(k) || []).reduce((a, e) => a + (e.price && e.t !== 'expired' ? e.price : 0), 0);
    const ov = document.createElement('div');
    ov.className = 'vt-ov lg2-ov';
    ov.innerHTML = `<div class="lg2-book">
        <div class="lg2-page">
          <div class="vt-k">Libro de cuentas</div>
          <div class="lg2-sub">día ${day} · ${(() => { const s2 = scGet(); return scHHMM(s2.min); })()}</div>
          <div class="lg2-cash"><small>DINERO TOTAL EN CAJA</small><b>${money2(d.wallet || 0)}</b></div>
          <div class="lg2-stats">
            <span>Vitrina: <b>${sh.vit.length}</b> expuestas</span>
            <span>Encargos: <b>${sh.orders.length}</b> en el corcho</span>
            <span>Fama: <b>${'★'.repeat(shopLevel())}</b></span>
          </div>
          <p class="vt-help">Aquí se apunta lo que vende la vitrina, los encargos cumplidos y lo que le pides al proveedor. Lo de los sobres sigue en Ajustes › «Balance de la sesión».</p>
          <button type="button" class="lg2-session">ver el balance de sobres</button>
        </div>
        <div class="lg2-page lg2-right">
          ${byDay.size ? [...byDay.keys()].slice(0, 7).map(k => `<div class="lg2-day"><span>Día ${k}</span><b>${tot(k) ? (tot(k) > 0 ? '+' : '−') + money2(Math.abs(tot(k))) : ''}</b></div>${byDay.get(k).map(line).join('')}`).join('') : '<p class="vt-help">Aún no hay nada apuntado. Pon cosas en la vitrina o cumple un encargo.</p>'}
        </div>
        <button type="button" class="vt-close">✕ cerrar</button>
      </div>`;
    const close = () => ov.remove();
    ov.querySelector('.vt-close').onclick = close;
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    ov.querySelector('.lg2-session').onclick = () => { close(); document.getElementById('settings-btn')?.click(); };
    document.body.appendChild(ov);
}
// ── Buenos días: lo que pasó mientras no estabas ──
function shopMorning() {
    const d = getInventoryData(), sh = shopData(d);
    const m = sh.morning;
    if (!m || m.seen) return;
    const evs = sh.log.slice(m.from);
    const sales = evs.filter(e => e.t === 'sale'), orders = evs.filter(e => e.t === 'order'), exp = evs.filter(e => e.t === 'expired' && !e.rejected), auc = evs.filter(e => e.t === 'auction'), parc = evs.filter(e => e.t === 'parcel');
    m.seen = true; sh.lastShown = sh.log.length;
    const fxNow = clLoad().xp || 0, fxDelta = sh.fameAt != null ? fxNow - sh.fameAt : 0; sh.fameAt = fxNow;
    saveInventoryData(d);
    if (!sales.length && !exp.length && !m.fresh && !parc.length && !auc.length) return;
    const aucRes = sh.auctRes; if (auc.length) { delete sh.auctRes; saveInventoryData(d); }
    const tot = sales.reduce((a, e) => a + e.price, 0);
    const ov = document.createElement('div');
    ov.className = 'vt-ov mn-ov';
    ov.innerHTML = `<div class="pv-rcpt mn-rcpt">
        <div class="rc-h">${m.why === 'away' ? 'MIENTRAS NO ESTABAS' : 'CIERRE DE CAJA'}</div>
        <div class="rc-sub">buenos días · empieza el día ${m.day}</div>
        <div class="rc-sep"></div>
        ${sales.length ? `<div class="rc-l"><span>VITRINA · vendido${sales.length > 12 ? ` · ${sales.length} ventas` : ''}</span></div><div class="rc-list${sales.length > 12 ? ' is-long' : ''}">${sales.map(e => `<div class="rc-l"><span>${escapeHtml(e.name)}${e.grade ? ` VG ${e.grade}` : ''}</span><i></i><b>${e.price.toFixed(2).replace('.', ',')}</b></div>`).join('')}</div>${sales.length > 12 ? '<div class="rc-more">↕ desliza para ver todas</div>' : ''}<div class="rc-sep"></div><div class="rc-net is-pos"><div class="rc-l"><span>INGRESOS</span><i></i><b>+${tot.toFixed(2).replace('.', ',')}</b></div></div>` : '<div class="rc-l"><span>La vitrina no vendió nada</span></div>'}
        ${auc.length ? `<div class="rc-sep"></div><div class="rc-l"><span>🔨 CASA DE SUBASTAS</span></div>${auc.map(e => `<div class="rc-l"><span>${escapeHtml(e.name)}${e.outcome === 'jackpot' ? ' ¡guerra de pujas!' : e.outcome === 'bajo' ? ' (por debajo)' : ''}</span><i></i><b>${e.price.toFixed(2).replace('.', ',')}</b></div>`).join('')}<div class="rc-l"><span>&nbsp;&nbsp;(ya sin la comisión del ${aucPct(AUC_FEE)})</span></div><button type="button" class="mn-auc">ver la liquidación</button>` : ''}
        ${parc.length ? `<div class="rc-sep"></div><div class="rc-l"><span>📦 LLEGÓ DEL PROVEEDOR</span></div>${parc.map(e => `<div class="rc-l"><span>&nbsp;&nbsp;${escapeHtml(e.name)}</span></div>`).join('')}<div class="rc-l"><span>(el paquete está en el tapete)</span></div>` : ''}
        ${exp.length ? `<div class="rc-sep"></div>${exp.map(e => `<div class="rc-l"><span>✕ caducó: ${escapeHtml(e.name)} (${escapeHtml(e.client || '')})</span></div>`).join('')}` : ''}
        ${m.fresh ? `<div class="rc-new">${m.fresh} ${m.fresh === 1 ? 'encargo nuevo' : 'encargos nuevos'} en el corcho</div>` : ''}
        ${fxDelta ? `<div class="rc-sep"></div><div class="rc-l rc-fame ${fxDelta > 0 ? 'is-pos' : 'is-neg'}"><span>FAMA DESDE AYER</span><i></i><b>${fxDelta > 0 ? '+' : '−'}${Math.abs(fxDelta)}</b></div>` : ''}
        <span class="rc-stamp is-green">CAJA CUADRADA</span>
        <button type="button" class="mn-go">Abrir la tienda</button>
      </div>`;
    void orders;
    ov.querySelector('.mn-go').onclick = () => ov.remove();
    ov.querySelector('.mn-auc')?.addEventListener('click', () => { if (aucRes?.length) showMultiAuctionResults(aucRes); });
    document.body.appendChild(ov);
    sfx.play('flip');
}

// ── Menú principal: carteles de madera colgados (en móvil, tabla de madera abajo) ──
const NAV_SIGNS = {
    'nav-home':       { t: 'Tu tienda',    i: '<path d="M3 10l9-6 9 6"/><path d="M5 9v11h14V9"/><rect x="9" y="13" width="6" height="7"/><path d="M8 9h8"/>' },
    'nav-store':      { t: 'Sobres',       i: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M5 13v7h14v-7"/><path d="M10 20v-4h4v4"/>' },
    'nav-counter':    { t: 'Mostrador',    i: '<rect x="3" y="11" width="18" height="4" rx="1"/><path d="M5 15v5M19 15v5"/><rect x="8" y="4" width="5" height="7" rx="1"/><path d="M14 6l3 1-1.5 4"/>' },
    'nav-clients':    { t: 'Ventanilla',   i: '<path d="M4 20V8a8 8 0 0 1 16 0v12"/><path d="M2 20h20"/><path d="M12 3v5"/><circle cx="12" cy="13" r="2.5"/>' },
    'view-album-btn': { t: 'Mi colección', i: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><rect x="8" y="6" width="3.5" height="5" rx=".5"/><rect x="13" y="6" width="3.5" height="5" rx=".5"/>' },
    'view-shop-btn':  { t: 'Callejón',   i: '<path d="M3 4h18"/><path d="M5 4c0 6 2 10 7 16"/><path d="M19 4c0 6-2 10-7 16"/><path d="M9 9c1 1 2 1.5 3 1.5S14 10 15 9"/>' },
};
function decorateNav() {
    const tilts = [-1.5, 1, -0.6, 1.3, -1, 1.5];
    document.querySelectorAll('.hdr-nav .nav-link').forEach((b, k) => {
        const d = NAV_SIGNS[b.id];
        if (!d || b.querySelector('.sign')) return;
        const badge = b.querySelector('.cl-badge');
        b.innerHTML = `<span class="sign-ropes" aria-hidden="true"></span><span class="sign" style="--tilt:${tilts[k % tilts.length]}deg"><svg class="sign-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d.i}</svg><span class="sign-t">${d.t}</span></span>`;
        if (badge) b.appendChild(badge);
        b.setAttribute('aria-label', d.t);
    });
    document.body.classList.add('has-signs');
}
decorateNav();

// ══════════ 1.71 · El Callejón (antes «Trastienda»): una calle con puertas ══════════
// Trastienda (mercado negro) · Casino (sótano) · Mercadillo (próximamente) · Club (cerrado)
var alleyView = 'alley';
// 1.77.1 · Casino apagado de momento (y con él la Casa de empeños y «Cambiar por fichas»).
// No se borra nada: las fichas, el bote y las partidas siguen guardadas. Para volver a abrirlo, pon true.
var CASINO_ON = false;
function casinoState() { const c = getInventoryData().casino || {}; return { chips: Math.max(0, Math.floor(c.chips || 0)), spin: c.spin || null, streak: c.streak || 0, spun: c.spun || 0 }; }
function casinoSave(c) { const d = getInventoryData(); d.casino = { ...(d.casino || {}), ...c }; saveInventoryData(d); updateAlleyDot(); }
function dayKey(t = Date.now()) { const x = new Date(t); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; }
function wheelReady() { return casinoState().spin !== dayKey(); }
function updateAlleyDot() {
    const b = document.getElementById('view-shop-btn');
    if (!b) return;
    let dot = b.querySelector('.alley-dot');
    if (!dot) { dot = document.createElement('i'); dot.className = 'alley-dot'; dot.setAttribute('aria-hidden', 'true'); b.appendChild(dot); }
    dot.hidden = !CASINO_ON || !wheelReady();
}
function fichas(n) { return `${(Number(n) || 0).toLocaleString('es-ES')}`; }
function chipsTag(n) { return `<span class="cs-chips" title="Fichas del casino"><i aria-hidden="true"></i><b>${fichas(n)}</b><small>fichas</small></span>`; }
function showAlley(view = 'alley') {
    setActiveNav('view-shop-btn');
    packContainer.style.display = 'none';
    albumScreen.style.display = 'none';
    shopScreen.style.display = 'block';
    if (!CASINO_ON && view !== 'shop' && view !== 'alley') view = 'alley';
    alleyView = view;
    if (view === 'shop') renderShop();
    else if (view === 'casino') renderCasino();
    else if (view === 'wheel') renderWheel();
    else if (view === 'caja') renderCaja();
    else if (view === 'hilo') renderHilo();
    else if (view === 'pawn') renderPawn();
    else if (view === 'scratch') renderScratch();
    else if (view === 'roulette') renderRoulette();
    else if (view === 'slots') renderSlots();
    else if (view === 'double') renderDouble();
    else if (view === 'bj') renderBJ();
    else if (view === 'duel') renderDuel();
    else renderAlley();
    window.scrollTo({ top: 0 });
}
function alleyBack(to = 'alley', label = '← Callejón') { return `<button type="button" class="alley-back" data-back="${to}">${label}</button>`; }
function bindAlleyBack(root) { root.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => showAlley(b.dataset.back); }); }
function renderAlley() {
    if (CASINO_ON) pawnPrefetch();
    const shop = getOrGenerateShop();
    const offers = [shop?.oferta, ...(shop?.items || [])].filter(x => x && (x.stock ?? 1) > 0).length;
    const doors = [
        { id: 'shop', name: 'Trastienda', sub: offers ? `género del día · ${offers} ofertas` : 'género del día', sign: 'TRASTIENDA', c: 'red', open: true },
        { id: 'casino', name: 'Casino', sub: wheelReady() ? 'baja por la escalera · rueda gratis' : 'baja por la escalera', sign: '♠ CASINO ♥', c: 'green', open: true },
        { id: 'pawn', name: 'Casa de empeños', sub: (() => { const w = pawnWeekSet(); return w ? `God Pack de la semana: ${setNameOf(w)}` : 'gasta tus fichas'; })(), sign: 'EMPEÑOS', c: 'gold', open: true },
        { id: 'market', name: 'Mercadillo', sub: 'próximamente', sign: 'MERCADILLO', c: 'yellow', open: false },
        { id: 'club', name: 'Club de coleccionistas', sub: 'solo socios', sign: 'CLUB', c: 'purple', open: false, lock: true },
    ].filter(d => CASINO_ON || (d.id !== 'casino' && d.id !== 'pawn'));
    shopScreen.innerHTML = `
      <div class="alley">
        <div class="alley-sky" aria-hidden="true"></div>
        <div class="alley-head"><span class="alley-kick">De noche, en el barrio</span><h2>El Callejón</h2></div>
        <div class="alley-street">
          ${doors.map(d => `
            <button type="button" class="alley-door is-${d.c}${d.open ? '' : ' is-closed'}" data-door="${d.id}" ${d.open ? '' : 'aria-disabled="true"'}>
              <span class="alley-sign">${d.sign}</span>
              <span class="alley-arch">${d.lock ? '<i class="alley-lock" aria-hidden="true">🔒</i>' : ''}</span>
              <span class="alley-name"><b>${d.name}</b><small>${d.sub}</small></span>
            </button>`).join('')}
        </div>
        <div class="alley-ground" aria-hidden="true"></div>
      </div>`;
    shopScreen.querySelectorAll('.alley-door').forEach(b => {
        b.onclick = () => {
            const id = b.dataset.door;
            if (id === 'shop') showAlley('shop');
            else if (id === 'casino') showAlley('casino');
            else if (id === 'pawn') showAlley('pawn');
            else showToast(id === 'club' ? '🔒 El Club de coleccionistas está cerrado… de momento.' : '🏷️ El Mercadillo abrirá pronto.', 'info', 2500);
        };
    });
}

// ── Casino: vestíbulo ──
var CASINO_TABLES = [
    { id: 'wheel', name: 'Rueda diaria', col: '#E8C766', on: true },
    { id: 'hilo', name: '¿Más o menos?', col: '#4FAE5A', on: true },
    { id: 'scratch', name: 'Rasca y gana', col: '#9AA3AE', on: true },
    { id: 'roulette', name: 'Ruleta de energías', col: '#E5533D', on: true },
    { id: 'slots', name: 'Tragaperras', col: '#F2C33A', on: true },
    { id: 'bj', name: '21 en la mesa', col: '#3F8FD9', on: true },
    { id: 'double', name: 'Doble o nada', col: '#9B5BC4', on: true },
    { id: 'duel', name: 'Duelo de sobres', col: '#B8703A', on: true },
];
function renderCasino() {
    const st = casinoState();
    const ready = wheelReady();
    shopScreen.innerHTML = `
      <div class="casino">
        <div class="cs-top">${alleyBack()}${chipsTag(st.chips)}</div>
        <div class="cs-head"><span class="alley-kick">El sótano del Callejón</span><h2>Casino</h2></div>
        <div class="cs-tables">
          ${CASINO_TABLES.map(t => `
            <button type="button" class="cs-table${t.on ? '' : ' is-off'}" data-table="${t.id}" ${t.on ? '' : 'aria-disabled="true"'}>
              <i class="cs-chip" style="--c:${t.col}"></i>
              <b>${t.name}</b>
              ${t.id === 'wheel' ? `<em class="cs-flag${ready ? '' : ' is-done'}">${ready ? '¡GRATIS!' : 'mañana'}</em>` : t.id === 'scratch' && getInventoryData().casino?.ticket ? '<em class="cs-flag">boleto sin rascar</em>' : t.id === 'bj' && getInventoryData().casino?.bj && !getInventoryData().casino.bj.done ? '<em class="cs-flag">mano a medias</em>' : t.tag ? `<small>${t.tag}</small>` : ''}
            </button>`).join('')}
        </div>
        <p class="cs-foot">Consigue fichas en el álbum: «Seleccionar cartas» → «Cambiar por fichas». Gástalas en la Casa de empeños.</p>
      </div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelectorAll('.cs-table').forEach(b => {
        b.onclick = () => {
            if (b.dataset.table === 'wheel') showAlley('wheel');
            else if (b.dataset.table === 'hilo') showAlley('hilo');
            else if (b.dataset.table === 'scratch') showAlley('scratch');
            else if (b.dataset.table === 'roulette') showAlley('roulette');
            else if (b.dataset.table === 'slots') showAlley('slots');
            else if (b.dataset.table === 'double') showAlley('double');
            else if (b.dataset.table === 'bj') showAlley('bj');
            else if (b.dataset.table === 'duel') showAlley('duel');
            else showToast(`🎲 ${CASINO_TABLES.find(t => t.id === b.dataset.table)?.name} llegará pronto`, 'info', 2200);
        };
    });
}

// ── Rueda diaria gratis (1 giro al día · a los 7 días seguidos, premio doble) ──
var WHEEL_PRIZES = [10, 50, 25, 100, 75, 250, 150, 500];
var WHEEL_WEIGHTS = { 10: 20, 25: 22, 50: 20, 75: 14, 100: 12, 150: 7, 250: 4, 500: 1 };
var WHEEL_COLS = ['#E5533D', '#3F8FD9', '#4FAE5A', '#F2C33A', '#9B5BC4', '#B8703A', '#3A8C8C', '#E8C766'];
function wheelPick() {
    const tot = WHEEL_PRIZES.reduce((a, p) => a + WHEEL_WEIGHTS[p], 0);
    let r = Math.random() * tot;
    for (let i = 0; i < WHEEL_PRIZES.length; i++) { r -= WHEEL_WEIGHTS[WHEEL_PRIZES[i]]; if (r <= 0) return i; }
    return 0;
}
function msToMidnight() { const n = new Date(); const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); return m - n; }
function hms(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(v => String(v).padStart(2, '0')).join(':'); }
var wheelTimer = null;
function renderWheel() {
    clearInterval(wheelTimer);
    const st = casinoState();
    const ready = wheelReady();
    const yest = dayKey(Date.now() - 864e5);
    const streakNow = st.spin === yest || st.spin === dayKey() ? st.streak : 0;   // si fallaste un día, la racha vuelve a 0
    const nextStreak = ready ? streakNow + 1 : streakNow;
    const seg = WHEEL_COLS.map((c, k) => `${c} ${k * 45}deg ${(k + 1) * 45}deg`).join(',');
    shopScreen.innerHTML = `
      <div class="casino cs-wheel-room">
        <div class="cs-top">${alleyBack('casino', '← Casino')}${chipsTag(st.chips)}</div>
        <div class="cs-head"><span class="alley-kick">Gratis · una vez al día</span><h2>Rueda diaria</h2></div>
        <div class="cs-wheel-wrap${ready ? '' : ' is-spent'}">
          <i class="cs-pointer" aria-hidden="true"></i>
          <div class="cs-wheel" style="background:conic-gradient(${seg})">
            ${WHEEL_PRIZES.map((p, k) => `<span style="--a:${k * 45 + 22.5}deg">${p}</span>`).join('')}
            <i class="cs-hub"></i>
          </div>
        </div>
        <div class="cs-wheel-ui">
          ${ready
            ? `<button type="button" class="cs-btn cs-spin">Girar gratis</button>
               <p class="cs-streak">${nextStreak >= 2 ? `racha: ${nextStreak} días seguidos 🔥` : 'vuelve cada día para hacer racha'}<br>${nextStreak % 7 === 0 ? '<b>¡hoy el premio es doble!</b>' : `a los 7 días seguidos, premio doble (${7 - (nextStreak % 7)} más)`}</p>`
            : `<p class="cs-wait"><b>⏳ <span id="cs-wait">${hms(msToMidnight())}</span></b><br>para el siguiente giro gratis</p><p class="cs-streak">racha: ${streakNow} ${streakNow === 1 ? 'día' : 'días'} 🔥</p>`}
        </div>
      </div>`;
    bindAlleyBack(shopScreen);
    if (!ready) {
        wheelTimer = setInterval(() => {
            const el = document.getElementById('cs-wait');
            if (!el || alleyView !== 'wheel') { clearInterval(wheelTimer); return; }
            if (wheelReady()) { clearInterval(wheelTimer); renderWheel(); return; }
            el.textContent = hms(msToMidnight());
        }, 1000);
        return;
    }
    const btn = shopScreen.querySelector('.cs-spin');
    btn.onclick = () => {
        if (!wheelReady()) return;
        btn.disabled = true;
        const idx = wheelPick();
        const double = nextStreak % 7 === 0;
        const won = WHEEL_PRIZES[idx] * (double ? 2 : 1);
        // Se apunta antes de la animación: si recargas a mitad, el giro ya cuenta
        const s2 = casinoState();
        s2.spin = dayKey(); s2.streak = nextStreak; s2.chips += won; s2.spun = (s2.spun || 0) + 1;
        casinoSave(s2);
        const wheel = shopScreen.querySelector('.cs-wheel');
        const end = 360 * 6 + (360 - (idx * 45 + 22.5)) + (Math.random() * 20 - 10);
        sfx.play('flip');
        wheel.style.transition = 'transform 4.2s cubic-bezier(.12,.6,.12,1)';
        requestAnimationFrame(() => { wheel.style.transform = `rotate(${end}deg)`; });
        setTimeout(() => {
            sfx.play(won >= 250 ? 'epic' : 'rare');
            const ui = shopScreen.querySelector('.cs-wheel-ui');
            if (!ui) return;
            ui.innerHTML = `<div class="cs-win"><span class="cs-win-chip">${won}</span><b>+${won} fichas</b>${double ? '<small>¡premio doble por tu racha de 7 días!</small>' : ''}<small>vuelve mañana · racha de ${nextStreak} ${nextStreak === 1 ? 'día' : 'días'}</small><button type="button" class="cs-btn" data-back="casino">Ir al vestíbulo</button></div>`;
            const tag = shopScreen.querySelector('.cs-chips b');
            if (tag) tag.textContent = fichas(casinoState().chips);
            bindAlleyBack(shopScreen);
        }, 4400);
    };
}

// ── Caja: cambiar cartas por fichas (se suma el valor y se quitan los céntimos al final) ──
var cajaSel = new Map();   // id → copias elegidas
var cajaFilter = { set: '', q: '', limit: 120 };
function renderCaja() {
    const st = casinoState();
    const d = getInventoryData();
    const known = slabCardIndex();
    const names = {};
    [...setSelector.options].forEach(o => { if (o.value) names[o.value] = cleanSetName(o.textContent); });
    const free = id => { const it = d.owned_cards[id]; return Math.max(0, (it?.quantity || 0) - (it?.locked ? 1 : 0)); };
    let list = Object.keys(d.owned_cards || {}).map(id => ({ id, it: d.owned_cards[id], card: known.get(id), set: setOfCardId(id) }))
        .filter(x => (x.it?.quantity || 0) > 0);
    const sets = [...new Set(list.map(x => x.set))].sort((a, b) => (names[a] || a).localeCompare(names[b] || b));
    if (cajaFilter.set) list = list.filter(x => x.set === cajaFilter.set);
    if (cajaFilter.q) { const q = cajaFilter.q.toLowerCase(); list = list.filter(x => (x.card?.name || x.id).toLowerCase().includes(q)); }
    list.sort((a, b) => (b.it.lastPrice || 0) - (a.it.lastPrice || 0));
    [...cajaSel.keys()].forEach(id => { if (!free(id)) cajaSel.delete(id); else cajaSel.set(id, Math.min(cajaSel.get(id), free(id))); });
    const shown = list.slice(0, cajaFilter.limit);
    shopScreen.innerHTML = `
      <div class="casino cs-caja">
        <div class="cs-top">${alleyBack('casino', '← Casino')}${chipsTag(st.chips)}</div>
        <div class="cs-head"><span class="alley-kick">Caja del casino</span><h2>Cambiar cartas por fichas</h2></div>
        <p class="cs-hint">Toca una carta para elegir una copia (vuelve a tocar para elegir más). Las bloqueadas no se pueden cambiar.</p>
        <div class="cs-filters">
          <select class="cs-set" aria-label="Colección"><option value="">Todas las colecciones</option>${sets.map(s => `<option value="${s}" ${s === cajaFilter.set ? 'selected' : ''}>${escapeHtml(names[s] || s)}</option>`).join('')}</select>
          <input class="cs-q" type="search" placeholder="Buscar carta…" value="${escapeHtml(cajaFilter.q)}" aria-label="Buscar carta">
          <button type="button" class="cs-clear" ${cajaSel.size ? '' : 'disabled'}>Quitar selección</button>
        </div>
        <div class="cs-grid">
          ${shown.length ? '' : '<p class="cs-empty">No hay cartas que cambiar aquí.</p>'}
        </div>
        ${list.length > shown.length ? `<button type="button" class="cs-more">Ver más (${list.length - shown.length})</button>` : ''}
        <div class="cs-cajabar"></div>
      </div>`;
    bindAlleyBack(shopScreen);
    const grid = shopScreen.querySelector('.cs-grid');
    shown.forEach(x => {
        const f = free(x.id);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `cs-card${f ? '' : ' is-locked'}`;
        b.dataset.id = x.id;
        const img = x.card?.images?.small;
        b.innerHTML = `<span class="cs-card-img"${img ? ` style="background-image:url('${img}')"` : ''}>${img ? '' : `<em>${escapeHtml(x.card?.name || x.id)}</em>`}</span><span class="cs-card-n"></span><small>${money2(x.it.lastPrice || 0)} · ×${x.it.quantity}${x.it.locked ? ' 🔒' : ''}</small>`;
        if (!f) b.title = 'Bloqueada: no se puede cambiar';
        const paint = () => { const n = cajaSel.get(x.id) || 0; b.classList.toggle('is-sel', n > 0); b.querySelector('.cs-card-n').textContent = n ? `×${n}` : ''; };
        paint();
        b.onclick = () => {
            if (!f) return;
            const n = (cajaSel.get(x.id) || 0) + 1;
            if (n > f) cajaSel.delete(x.id); else cajaSel.set(x.id, n);
            paint(); bar();
        };
        grid.appendChild(b);
    });
    const value = () => [...cajaSel].reduce((a, [id, n]) => a + n * (d.owned_cards[id]?.lastPrice || 0), 0);
    const bar = () => {
        const n = [...cajaSel.values()].reduce((a, v) => a + v, 0), v = value(), ch = Math.floor(v);
        shopScreen.querySelector('.cs-cajabar').innerHTML = `<span><b>${n} ${n === 1 ? 'carta' : 'cartas'}</b> · ${money2(v)}</span><span class="cs-eq">= ${fichas(ch)} fichas</span><button type="button" class="cs-btn cs-go" ${ch > 0 ? '' : 'disabled'}>Cambiar</button>`;
        shopScreen.querySelector('.cs-clear').disabled = !cajaSel.size;
        shopScreen.querySelector('.cs-go').onclick = confirm;
    };
    const confirm = () => {
        const n = [...cajaSel.values()].reduce((a, v) => a + v, 0), v = value(), ch = Math.floor(v);
        if (ch <= 0) return;
        document.querySelector('.ship-overlay')?.remove();
        const ov = document.createElement('div');
        ov.className = 'ship-overlay';
        ov.innerHTML = `<div class="ship-form" role="dialog" aria-label="Cambiar cartas por fichas">
            <div class="ship-head"><span>ALBARÁN DE CAMBIO</span><i>🪙</i></div>
            <div class="ship-block"><div class="ship-row"><span>Cartas</span><b>${n}</b></div><div class="ship-row"><span>Valor</span><b>${money2(v)}</b></div><div class="ship-row big"><span>Recibes</span><b>${fichas(ch)} fichas</b></div></div>
            <p class="gd-note" style="color:#B3322A">Las cartas salen del álbum y las fichas no vuelven a ser dinero.</p>
            <div class="ship-actions"><button type="button" class="ship-cancel">Cancelar</button><button type="button" class="ship-send">Cambiar</button></div></div>`;
        document.body.appendChild(ov);
        const close = () => ov.remove();
        ov.addEventListener('click', e => { if (e.target === ov) close(); });
        ov.querySelector('.ship-cancel').onclick = close;
        ov.querySelector('.ship-send').onclick = () => {
            const dd = getInventoryData();
            let val = 0, cnt = 0;
            cajaSel.forEach((k, id) => {
                const it = dd.owned_cards[id];
                if (!it) return;
                const take = Math.min(k, Math.max(0, it.quantity - (it.locked ? 1 : 0)));
                if (take <= 0) return;
                it.quantity -= take; val += take * (it.lastPrice || 0); cnt += take;
                if (it.quantity <= 0) delete dd.owned_cards[id];
            });
            const got = Math.floor(val);
            dd.casino = dd.casino || {};
            dd.casino.chips = Math.max(0, Math.floor(dd.casino.chips || 0)) + got;
            saveInventoryData(dd);
            cajaSel.clear();
            close();
            refreshUI();
            sfx.play('rare');
            showToast(`🪙 Has cambiado ${cnt} ${cnt === 1 ? 'carta' : 'cartas'} por ${fichas(got)} fichas`, 'gold', 3500);
            renderCaja();
        };
    };
    bar();
    const sel = shopScreen.querySelector('.cs-set');
    sel.onchange = () => { cajaFilter.set = sel.value; cajaFilter.limit = 120; renderCaja(); };
    const q = shopScreen.querySelector('.cs-q');
    let qt = null;
    q.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { cajaFilter.q = q.value.trim(); cajaFilter.limit = 120; renderCaja(); const nq = shopScreen.querySelector('.cs-q'); nq?.focus(); nq?.setSelectionRange?.(nq.value.length, nq.value.length); }, 300); };
    shopScreen.querySelector('.cs-clear').onclick = () => { cajaSel.clear(); renderCaja(); };
    shopScreen.querySelector('.cs-more')?.addEventListener('click', () => { cajaFilter.limit += 120; renderCaja(); });
}

// ══════════ 1.72 · Casino: ¿Más o menos? y Rasca y gana ══════════
// Como en un casino de verdad: la banca siempre gana un poco y el resultado se decide en el
// momento de jugar (nada se calcula por adelantado que se pueda mirar o repetir recargando).
function casinoChips() { return casinoState().chips; }
function casinoAdd(n) { const s = casinoState(); s.chips = Math.max(0, Math.floor(s.chips + n)); casinoSave(s); const t = shopScreen.querySelector('.cs-chips b'); if (t) t.textContent = fichas(s.chips); return s.chips; }
function csHeader(back, kick, title) { return `<div class="cs-top">${alleyBack(back, back === 'casino' ? '← Casino' : back === 'scratch' ? '← Rasca y gana' : '← Callejón')}${chipsTag(casinoChips())}</div><div class="cs-head"><span class="alley-kick">${kick}</span><h2>${title}</h2></div>`; }
function csBetPicker(host, bet, onChange, vals = [10, 25, 100, 500]) {
    const draw = () => {
        const mine = casinoChips();
        host.innerHTML = `<div class="cs-bets">${vals.map(v => `<button type="button" class="cs-bet${v === bet ? ' is-on' : ''}" data-v="${v}" ${v > mine ? 'disabled' : ''}>${fichas(v)}</button>`).join('')}<label class="cs-bet-other${vals.includes(bet) ? '' : ' is-on'}"><span>Otra</span><input type="number" min="10" step="1" inputmode="numeric" value="${vals.includes(bet) ? '' : bet}" placeholder="…"></label></div>`;
        host.querySelectorAll('.cs-bet').forEach(b => b.onclick = () => { bet = +b.dataset.v; onChange(bet); draw(); });
        const inp = host.querySelector('input');
        inp.oninput = () => { const v = Math.floor(+inp.value || 0); if (v >= 10) { bet = v; onChange(bet); host.querySelectorAll('.cs-bet').forEach(x => x.classList.remove('is-on')); host.querySelector('.cs-bet-other').classList.add('is-on'); } };
    };
    draw();
}

// ── ¿Más o menos? ──
var HILO_EDGE = 0.03;          // la casa se queda un 3 % en cada carta que adivinas
var hiloBet = 25;
var hiloGame = null;           // { bet, mult, cur, hist: [] }
var _hiloPool = null, _hiloPoolAt = 0;
function hiloPool() {
    if (_hiloPool && Date.now() - _hiloPoolAt < 120000) return _hiloPool;
    const list = [];
    slabCardIndex().forEach(c => { const p = Math.round((getBestPrice(c) || 0) * 100) / 100; if (p > 0 && c.images?.small) list.push({ c, p }); });
    list.sort((a, b) => a.p - b.p);
    _hiloPool = list; _hiloPoolAt = Date.now();
    return list;
}
function hiloOdds(pool, p) {
    // Cuántas valen más / menos (sin contar las de su mismo precio, que no cuentan)
    let lo = 0, hi = pool.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (pool[m].p < p) lo = m + 1; else hi = m; }
    const below = lo;
    let e = lo; while (e < pool.length && pool[e].p === p) e++;
    const above = pool.length - e, n = below + above;
    const mk = k => { if (!n || !k) return null; const m = Math.floor((1 - HILO_EDGE) / (k / n) * 100) / 100; return m >= 1.01 ? m : null; };
    return { up: mk(above), down: mk(below) };
}
function hiloDraw(pool, notP) { for (let k = 0; k < 50; k++) { const x = pool[Math.floor(Math.random() * pool.length)]; if (x.p !== notP) return x; } return pool[0]; }
function hiloCardHtml(x, cls = '') { return `<div class="hl-card ${cls}"><span class="hl-img" style="background-image:url('${x.c.images.small}')"></span><span class="hl-tag">${money2(x.p)}</span><small>${escapeHtml(x.c.name)} · ${escapeHtml(x.c.set?.name || '')}</small></div>`; }
function renderHilo() {
    const pool = hiloPool();
    if (!hiloGame) {
        shopScreen.innerHTML = `<div class="casino cs-hilo">${csHeader('casino', 'Casino', '¿Más o menos?')}
            <div class="cs-felt hl-intro"><p>Sale una carta real con su precio. Adivina si la siguiente vale <b>más</b> o <b>menos</b>. Cada acierto multiplica tu apuesta y un fallo lo pierde todo. Puedes retirarte cuando quieras. Las cartas salen de todas las colecciones.</p></div>
            <div class="cs-sub">Tu apuesta</div><div class="hl-betbox"></div>
            <div class="cs-bar"><button type="button" class="cs-btn hl-start">Jugar · ${fichas(hiloBet)} fichas</button></div>
            ${pool.length < 40 ? '<p class="cs-foot">Abre alguna colección en la Tienda para que haya cartas con precio en la mesa.</p>' : ''}</div>`;
        bindAlleyBack(shopScreen);
        const start = shopScreen.querySelector('.hl-start');
        const upd = b => { hiloBet = b; start.textContent = `Jugar · ${fichas(b)} fichas`; start.disabled = b < 10 || b > casinoChips() || pool.length < 40; };
        csBetPicker(shopScreen.querySelector('.hl-betbox'), hiloBet, upd);
        upd(hiloBet);
        start.onclick = () => {
            if (hiloBet < 10 || hiloBet > casinoChips() || pool.length < 40) return;
            casinoAdd(-hiloBet);
            hiloGame = { bet: hiloBet, mult: 1, cur: hiloDraw(pool, -1), hist: [] };
            sfx.play('flip');
            renderHilo();
        };
        return;
    }
    const g = hiloGame;
    // Si sale una carta sin juego posible (ni «más» ni «menos» pagan), la mesa la cambia sola:
    // el jugador no elige cuál sale, así que no se puede buscar una favorable
    for (let k = 0; k < 20 && !hiloOdds(pool, g.cur.p).up && !hiloOdds(pool, g.cur.p).down; k++) g.cur = hiloDraw(pool, g.cur.p);
    const odds = hiloOdds(pool, g.cur.p);
    const cash = Math.floor(g.bet * g.mult);
    shopScreen.innerHTML = `<div class="casino cs-hilo">${csHeader('casino', 'Casino', '¿Más o menos?')}
        <div class="cs-felt hl-table">
          <div class="hl-side">${hiloCardHtml(g.cur, 'is-cur')}</div>
          <div class="hl-mid">
            <div class="hl-q">¿La siguiente vale…</div>
            <button type="button" class="hl-pick" data-up="1" ${odds.up ? '' : 'disabled'}><span>▲ Más</span><b>${odds.up ? '×' + odds.up.toFixed(2).replace('.', ',') : '—'}</b></button>
            <button type="button" class="hl-pick" data-up="0" ${odds.down ? '' : 'disabled'}><span>▼ Menos</span><b>${odds.down ? '×' + odds.down.toFixed(2).replace('.', ',') : '—'}</b></button>
            <small>el multiplicador depende de lo difícil que sea acertar</small>
          </div>
          <div class="hl-side"><div class="hl-card is-back"><span class="hl-img"></span></div></div>
        </div>
        <div class="hl-foot">
          <div class="hl-hist">${g.hist.map(h => `<span class="hl-h" style="background-image:url('${h.img}')"><i>${h.up ? '▲' : '▼'}</i></span>`).join('')}</div>
          <div class="hl-cash"><small>apuesta ${fichas(g.bet)} · ×${g.mult.toFixed(2).replace('.', ',')}</small><button type="button" class="cs-btn hl-out" ${g.hist.length ? '' : 'disabled'}>${g.hist.length ? `Retirarme · ${fichas(cash)} fichas` : 'Acierta una para retirarte'}</button></div>
        </div></div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelector('[data-back]').onclick = () => {
        // Salir a mitad de racha cobra lo acumulado (solo si la partida sigue viva: tras un fallo no hay nada)
        if (hiloGame === g && g.hist.length) { casinoAdd(cash); showToast(`🪙 Te retiras con ${fichas(cash)} fichas`, 'gold', 2500); }
        hiloGame = null; showAlley('casino');
    };
    shopScreen.querySelectorAll('.hl-pick').forEach(b => b.onclick = () => {
        const up = b.dataset.up === '1';
        const m = up ? odds.up : odds.down;
        if (!m || hiloGame !== g || g.busy) return;
        g.busy = true;
        shopScreen.querySelectorAll('.hl-pick, .hl-out').forEach(x => x.disabled = true);
        const nx = hiloDraw(pool, g.cur.p);              // la siguiente se saca ahora, no antes
        const ok = up ? nx.p > g.cur.p : nx.p < g.cur.p;
        const back = shopScreen.querySelector('.hl-card.is-back');
        back.outerHTML = hiloCardHtml(nx, `is-flip ${ok ? 'is-ok' : 'is-bad'}`);
        sfx.play('flip');
        setTimeout(() => {
            if (ok) {
                g.hist.push({ img: g.cur.c.images.small, up });
                g.mult = Math.floor(g.mult * m * 100) / 100;
                g.cur = nx; g.busy = false;
                sfx.play(g.mult >= 5 ? 'epic' : 'rare');
                renderHilo();
            } else {
                const lost = g.bet;
                hiloGame = null;
                const mid = shopScreen.querySelector('.hl-mid');
                if (mid) mid.innerHTML = `<div class="hl-lose"><b>¡Fallaste!</b><small>Pierdes ${fichas(lost)} fichas</small><button type="button" class="cs-btn hl-again">Otra vez</button></div>`;
                shopScreen.querySelector('.hl-again')?.addEventListener('click', () => renderHilo());
                const t = shopScreen.querySelector('.hl-out'); if (t) t.textContent = 'Fin de la partida';
            }
        }, 900);
    });
    shopScreen.querySelector('.hl-out').onclick = () => {
        if (hiloGame !== g || !g.hist.length) return;
        casinoAdd(cash);
        hiloGame = null;
        sfx.play('rare');
        showToast(`🪙 ¡Te retiras con ${fichas(cash)} fichas!`, 'gold', 3000);
        renderHilo();
    };
}

// ── 1.74 · Ruleta de energías ──
// 37 casillas: el 0 (verde, de la casa) y del 1 al 36, repartidos en 9 energías de 4 números.
// Todas las apuestas pagan como la ruleta europea: la casa se queda un 2,7 % de media.
var RL_EN = [
    { n: 'Fuego', i: '🔥', c: '#E5533D' }, { n: 'Agua', i: '💧', c: '#3F8FD9' }, { n: 'Planta', i: '🍃', c: '#4FAE5A' },
    { n: 'Rayo', i: '⚡', c: '#E0AE1F' }, { n: 'Psíquico', i: '🔮', c: '#9B5BC4' }, { n: 'Lucha', i: '✊', c: '#B8703A' },
    { n: 'Oscuro', i: '🌙', c: '#3A3A44' }, { n: 'Metal', i: '⚙️', c: '#8A939E' }, { n: 'Hada', i: '✨', c: '#E07AB0' },
];
var RL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
var RL_CHIPS = [10, 50, 100, 500];
var rlChip = 10;
var rlBets = {};          // { 'n17': 50, 'e3': 10, 'd1': 10, 'par': 10, 'impar': 10 }
var rlLast = null;        // última apuesta jugada, para «Repetir»
var rlTab = 'num';
var rlBusy = false;
var rlRot = 0, rlBallRot = 0;
function rlEnergy(n) { return n ? (n - 1) % 9 : -1; }
function rlCol(n) { return n ? RL_EN[rlEnergy(n)].c : '#1E7A3E'; }
function rlPays(key, n) {
    // devuelve lo que cobra 1 ficha apostada (incluida la propia ficha) si sale n
    if (!n) return 0;
    if (key[0] === 'n') return +key.slice(1) === n ? 36 : 0;
    if (key[0] === 'e') return +key.slice(1) === rlEnergy(n) ? 9 : 0;
    if (key[0] === 'd') return Math.ceil(n / 12) === +key.slice(1) ? 3 : 0;
    if (key === 'par') return n % 2 === 0 ? 2 : 0;
    if (key === 'impar') return n % 2 === 1 ? 2 : 0;
    return 0;
}
function rlKeyName(k) {
    if (k[0] === 'n') return `al ${k.slice(1)}`;
    if (k[0] === 'e') return `a ${RL_EN[+k.slice(1)].n}`;
    if (k[0] === 'd') return `a la ${k.slice(1)}ª docena`;
    return k === 'par' ? 'a par' : 'a impar';
}
function rlTotal(b = rlBets) { return Object.values(b).reduce((a, v) => a + v, 0); }
function rlRandom() { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % 37; } catch { return Math.floor(Math.random() * 37); } }
function rlChipTag(v) { return v ? `<i class="rl-onchip">${v >= 1000 ? (Math.round(v / 100) / 10).toString().replace('.', ',') + 'k' : v}</i>` : ''; }
function rlWheelHtml() {
    const step = 360 / 37;
    const seg = RL_ORDER.map((n, k) => `${rlCol(n)} ${(k * step).toFixed(3)}deg ${((k + 1) * step).toFixed(3)}deg`).join(',');
    return `<div class="rl-wheel-wrap"><i class="rl-pointer" aria-hidden="true"></i>
        <div class="rl-wheel" style="background:conic-gradient(${seg});transform:rotate(${rlRot}deg)">
          ${RL_ORDER.map((n, k) => `<span style="--a:${((k + .5) * step).toFixed(3)}deg">${n}</span>`).join('')}
          <i class="rl-hub" aria-hidden="true"></i>
        </div>
        <div class="rl-ballring" style="transform:rotate(${rlBallRot}deg)"><i class="rl-ball"></i></div>
      </div>`;
}
function renderRoulette() {
    const st = casinoState();
    const hist = getInventoryData().casino?.rlHist || [];
    const tot = rlTotal();
    const nums = [];
    for (let n = 1; n <= 36; n++) nums.push(`<button type="button" class="rl-spot rl-num" data-k="n${n}" style="--c:${rlCol(n)}">${n}${rlChipTag(rlBets['n' + n])}</button>`);
    shopScreen.innerHTML = `<div class="casino cs-roulette">${csHeader('casino', 'Casino', 'Ruleta de energías')}
        <div class="rl-layout">
          <div class="rl-left">${rlWheelHtml()}<div class="rl-result" aria-live="polite"></div></div>
          <div class="rl-right">
            <div class="rl-hist"><span class="cs-sub">Últimos números</span><span class="rl-hist-list">${hist.length ? hist.map(n => `<b style="--c:${rlCol(n)}">${n}</b>`).join('') : '<small>aún no ha salido ninguno</small>'}</span></div>
            <div class="rl-tabs" role="tablist">${[['num', 'Números'], ['en', 'Energías'], ['more', 'Más']].map(([k, t]) => `<button type="button" class="rl-tab${rlTab === k ? ' is-on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
            <div class="rl-board">
              <div class="rl-panel rl-p-num${rlTab === 'num' ? ' is-on' : ''}">
                <button type="button" class="rl-spot rl-zero" disabled title="El 0 es de la casa">0<small>casa</small></button>
                <div class="rl-nums">${nums.join('')}</div>
              </div>
              <div class="rl-panel rl-p-more${rlTab === 'more' ? ' is-on' : ''}">
                ${[1, 2, 3].map(d => `<button type="button" class="rl-spot rl-out" data-k="d${d}">${d}ª docena<small>${(d - 1) * 12 + 1}–${d * 12} · ×3</small>${rlChipTag(rlBets['d' + d])}</button>`).join('')}
                <button type="button" class="rl-spot rl-out" data-k="par">Par<small>×2</small>${rlChipTag(rlBets.par)}</button>
                <button type="button" class="rl-spot rl-out" data-k="impar">Impar<small>×2</small>${rlChipTag(rlBets.impar)}</button>
              </div>
              <div class="rl-panel rl-p-en${rlTab === 'en' ? ' is-on' : ''}">
                ${RL_EN.map((e, k) => `<button type="button" class="rl-spot rl-en" data-k="e${k}" style="--c:${e.c}" title="${e.n}: ${[1, 2, 3, 4].map(j => k + 1 + (j - 1) * 9).join(', ')}"><span>${e.i} ${e.n}</span><small>${[1, 2, 3, 4].map(j => k + 1 + (j - 1) * 9).join(' · ')}</small><b>×9</b>${rlChipTag(rlBets['e' + k])}</button>`).join('')}
              </div>
            </div>
            <div class="rl-dock"><div class="rl-bar">
              <div class="rl-chips">${RL_CHIPS.map(v => `<button type="button" class="rl-chip${v === rlChip ? ' is-on' : ''}" data-v="${v}" ${v > st.chips ? 'disabled' : ''}>${v}</button>`).join('')}</div>
              <span class="rl-total">en la mesa: <b>${fichas(tot)}</b> fichas</span>
            </div>
            <div class="cs-bar rl-actions">
              <button type="button" class="cs-btn is-ghost rl-clear" ${tot ? '' : 'disabled'}>Borrar</button>
              <button type="button" class="cs-btn is-ghost rl-repeat" ${rlLast && rlTotal(rlLast) <= st.chips ? '' : 'disabled'}>Repetir apuesta${rlLast ? ` · ${fichas(rlTotal(rlLast))}` : ''}</button>
              <button type="button" class="cs-btn rl-spin" ${tot && tot <= st.chips ? '' : 'disabled'}>${tot ? `Girar · ${fichas(tot)} fichas` : 'Pon fichas en la mesa'}</button>
            </div></div>
            <p class="cs-hint rl-help">Elige ficha y toca donde apostar: cada toque suma esa ficha. Puedes apostar a varias cosas a la vez. El 0 es de la casa.</p>
          </div>
        </div></div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelector('[data-back]').onclick = () => { if (rlBusy) return; showAlley('casino'); };
    shopScreen.querySelectorAll('.rl-tab').forEach(b => b.onclick = () => {
        rlTab = b.dataset.tab;
        shopScreen.querySelectorAll('.rl-tab').forEach(x => x.classList.toggle('is-on', x === b));
        shopScreen.querySelectorAll('.rl-panel').forEach(p => p.classList.toggle('is-on', p.classList.contains('rl-p-' + rlTab)));
    });
    shopScreen.querySelectorAll('.rl-chip').forEach(b => b.onclick = () => { rlChip = +b.dataset.v; shopScreen.querySelectorAll('.rl-chip').forEach(x => x.classList.toggle('is-on', x === b)); });
    shopScreen.querySelectorAll('.rl-spot[data-k]').forEach(b => b.onclick = () => {
        if (rlBusy) return;
        if (rlTotal() + rlChip > casinoChips()) { showToast('🪙 No tienes fichas para tanto', 'info', 1800); return; }
        rlBets[b.dataset.k] = (rlBets[b.dataset.k] || 0) + rlChip;
        sfx.play('flip');
        rlRefreshBoard();
    });
    shopScreen.querySelector('.rl-clear').onclick = () => { if (rlBusy) return; rlBets = {}; rlRefreshBoard(); };
    shopScreen.querySelector('.rl-repeat').onclick = () => {
        if (rlBusy || !rlLast || rlTotal(rlLast) > casinoChips()) return;
        rlBets = { ...rlLast }; rlRefreshBoard();
    };
    shopScreen.querySelector('.rl-spin').onclick = rlSpin;
    rlTabDots();
}
function rlRefreshBoard() {
    const tot = rlTotal(), mine = casinoChips();
    shopScreen.querySelectorAll('.rl-spot[data-k]').forEach(b => {
        b.querySelector('.rl-onchip')?.remove();
        const v = rlBets[b.dataset.k];
        if (v) b.insertAdjacentHTML('beforeend', rlChipTag(v));
    });
    const t = shopScreen.querySelector('.rl-total b'); if (t) t.textContent = fichas(tot);
    rlTabDots();
    const sp = shopScreen.querySelector('.rl-spin');
    if (sp) { sp.disabled = rlBusy || !tot || tot > mine; sp.textContent = tot ? `Girar · ${fichas(tot)} fichas` : 'Pon fichas en la mesa'; }
    const cl = shopScreen.querySelector('.rl-clear'); if (cl) cl.disabled = rlBusy || !tot;
    const rp = shopScreen.querySelector('.rl-repeat'); if (rp) rp.disabled = rlBusy || !rlLast || rlTotal(rlLast) > mine;
    shopScreen.querySelectorAll('.rl-chip').forEach(b => { b.disabled = +b.dataset.v > mine; });
}
function rlTabDots() {
    const has = { num: k => k[0] === 'n', en: k => k[0] === 'e', more: k => k[0] === 'd' || k === 'par' || k === 'impar' };
    shopScreen.querySelectorAll('.rl-tab').forEach(t => t.classList.toggle('has-bet', Object.keys(rlBets).some(has[t.dataset.tab])));
}
function rlSpin() {
    const tot = rlTotal();
    if (rlBusy || !tot || tot > casinoChips()) return;
    rlBusy = true;
    const bets = { ...rlBets };
    const n = rlRandom();                                   // se decide al pulsar, nunca antes
    const win = Object.entries(bets).reduce((a, [k, v]) => a + v * rlPays(k, n), 0);
    // Se guarda todo antes de la animación: recargar a mitad no cambia el resultado
    const d = getInventoryData();
    const hist = [n, ...(d.casino?.rlHist || [])].slice(0, 12);
    const s = casinoState();
    casinoSave({ chips: Math.max(0, s.chips - tot + win), rlHist: hist });
    rlLast = bets;
    rlBets = {};
    shopScreen.querySelectorAll('.rl-spot, .rl-chip, .rl-actions .cs-btn').forEach(b => { b.disabled = true; });
    const sp = shopScreen.querySelector('.rl-spin'); if (sp) sp.textContent = 'Girando…';
    shopScreen.querySelector('.rl-result').innerHTML = '';
    // La rueda gira a la derecha y la bola al revés; al final la casilla ganadora queda bajo la flecha
    const step = 360 / 37, idx = RL_ORDER.indexOf(n);
    const target = -((idx + .5) * step);
    const base = rlRot - (((rlRot % 360) + 360) % 360);
    rlRot = base + 360 * 5 + (((target % 360) + 360) % 360);
    rlBallRot = rlBallRot - (((rlBallRot % 360) + 360) % 360) - 360 * 7;
    const wh = shopScreen.querySelector('.rl-wheel'), ball = shopScreen.querySelector('.rl-ballring');
    wh.classList.add('is-spinning'); ball.classList.add('is-spinning');
    requestAnimationFrame(() => { wh.style.transform = `rotate(${rlRot}deg)`; ball.style.transform = `rotate(${rlBallRot}deg)`; });
    sfx.play('flip');
    if (window.innerWidth <= 760) shopScreen.querySelector('.rl-wheel-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const done = () => {
        rlBusy = false;
        if (alleyView !== 'roulette' || !shopScreen.querySelector('.cs-roulette')) {
            showToast(win ? `🎡 Ruleta: salió el ${n} · +${fichas(win)} fichas` : `🎡 Ruleta: salió el ${n} · sin premio`, win ? 'gold' : 'info', 3000);
            return;
        }
        renderRoulette();
        const e = n ? RL_EN[rlEnergy(n)] : null;
        const lines = Object.entries(bets).map(([k, v]) => { const p = rlPays(k, n); return p ? `${fichas(v)} ${rlKeyName(k)} (×${p})` : null; }).filter(Boolean);
        const r = shopScreen.querySelector('.rl-result');
        r.innerHTML = `<div class="rl-res${win ? ' is-win' : ''}"><span class="rl-res-n" style="--c:${rlCol(n)}">${n}</span>
            <div><b>${n ? `${e.i} ${e.n}` : '0 · gana la casa'}</b>
            <strong>${win ? `+${fichas(win)} fichas` : `Pierdes ${fichas(tot)} fichas`}</strong>
            <small>${lines.length ? lines.join(' · ') : 'ninguna apuesta acertó'}</small></div></div>`;
        if (win) { sfx.play(win >= tot * 9 ? 'epic' : 'rare'); }
        if (window.innerWidth <= 760) r.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    setTimeout(done, 5200);
}

// ── 1.75 · Tragaperras de sobres ──
// 3 rodillos, una línea (la del centro). Devuelve un 93,3 % de media contando el bote.
// El bote es del jugador: cada tirada mete el 2 % de la apuesta. Con 100 o más te llevas el bote entero;
// con menos, la parte que toca (apuesta ÷ 100), y el resto se queda. Tras vaciarse vuelve a 500.
var SL_SYM = {
    S: { g: '★', c: '#F2C33A', n: 'Estrella' }, G: { g: '▣', c: '#D9A93A', n: 'Sobre dorado' }, C: { g: '♛', c: '#9B5BC4', n: 'Cofre' },
    P: { g: '⬤', c: '#E5533D', n: 'Pokébola' }, E: { g: '◆', c: '#3F8FD9', n: 'Energía' }, B: { g: '✕', c: '#9AA3AE', n: 'Nada' },
};
var SL_W = { S: 1, G: 1, C: 2, P: 3, E: 13, B: 3 };
var SL_PAY = { G: 50, C: 20, P: 8, E: 4 };
var SL_SEED = 500, SL_CUT = 0.02, SL_FULL = 100;
var slBet = 25;
var slBusy = false;
var slLastRes = null;
function slRand() { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch { return Math.random(); } }
function slPick() { const tot = Object.values(SL_W).reduce((a, b) => a + b, 0); let r = slRand() * tot; for (const [k, w] of Object.entries(SL_W)) { r -= w; if (r < 0) return k; } return 'B'; }
function slAny() { const k = Object.keys(SL_SYM); return k[Math.floor(Math.random() * k.length)]; }
function slEval(l) {
    const [a, b, c] = l;
    if (a === b && b === c) return a === 'S' ? { jack: true, m: 0, why: '★★★ · ¡BOTE!' } : { m: SL_PAY[a], why: `${SL_SYM[a].g.repeat(3)} · ×${SL_PAY[a]}` };
    if (l.filter(x => x === 'S').length === 2) return { m: 3, why: '★★ · ×3' };
    if (a === 'E' && b === 'E') return { m: 1, why: '◆◆ · recuperas la apuesta' };
    return { m: 0, why: '' };
}
function slBote() { const b = getInventoryData().casino?.bote; return typeof b === 'number' && b >= SL_SEED ? b : SL_SEED; }
function slCell(k) { const s = SL_SYM[k]; return `<span class="sl-cell" style="color:${s.c}">${s.g}</span>`; }
function slPaytable() {
    const rows = [['★★★', 'S', 'BOTE', ''], ['▣▣▣', 'G', '×50', ''], ['♛♛♛', 'C', '×20', ''], ['⬤⬤⬤', 'P', '×8', ''], ['◆◆◆', 'E', '×4', ''], ['★★', 'S', '×3', 'dos cualesquiera'], ['◆◆', 'E', '×1', 'en los rodillos 1 y 2']];
    return `<div class="sl-pay"><span class="sl-pay-k">Tabla de premios · en la línea del centro</span>
        ${rows.map(([g, k, p, sub]) => `<div class="sl-pay-r"><span style="color:${SL_SYM[k].c}"><b>${g}</b>${sub ? `<small>${sub}</small>` : ''}</span><em>${p}</em></div>`).join('')}
        <p>Cada tirada mete el 2 % de tu apuesta en el bote. Apostando ${SL_FULL} o más te llevas el bote entero; con menos, la parte que toca (con 10, el 10 %) y el resto se queda en el bote.</p></div>`;
}
function renderSlots() {
    const st = casinoState();
    const hist = getInventoryData().casino?.slHist || [];
    const last = slLastRes || [['C', 'E', 'B'], ['P', 'B', 'S'], ['S', 'E', 'G']];
    shopScreen.innerHTML = `<div class="casino cs-slots">${csHeader('casino', 'Casino', 'Tragaperras de sobres')}
      <div class="sl-layout">
        <div class="sl-left">
          <div class="sl-machine">
            <div class="sl-bote"><small>BOTE</small><b>${fichas(Math.floor(slBote()))}</b></div>
            <div class="sl-reels">${last.map(col => `<div class="sl-reel"><div class="sl-strip">${col.map(slCell).join('')}</div></div>`).join('')}<i class="sl-line" aria-hidden="true"></i></div>
            <div class="sl-msg" aria-live="polite"></div>
            <button type="button" class="sl-lever" aria-label="Tirar de la palanca"><i></i></button>
          </div>
          <div class="sl-ctrl"><span class="cs-sub">Apuesta</span><div class="sl-betbox"></div>
            <button type="button" class="cs-btn sl-spin">Tirar · ${fichas(slBet)}</button></div>
        </div>
        <div class="sl-right">
          <details class="sl-paywrap" ${window.innerWidth > 760 ? 'open' : ''}><summary>Tabla de premios</summary>${slPaytable()}</details>
          <div class="sl-hist"><span class="cs-sub">Últimas tiradas</span><div class="sl-hist-list">${hist.length ? hist.map(h => `<span><b>${h.r.split('').map(k => `<i style="color:${SL_SYM[k].c}">${SL_SYM[k].g}</i>`).join('')}</b>${h.w ? `<em>+${fichas(h.w)}</em>` : '<small>—</small>'}</span>`).join('') : '<small>aún no has tirado</small>'}</div></div>
        </div>
      </div></div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelector('[data-back]').onclick = () => { if (slBusy) return; showAlley('casino'); };
    const spin = shopScreen.querySelector('.sl-spin');
    const upd = b => { slBet = b; spin.textContent = `Tirar · ${fichas(b)}`; spin.disabled = slBusy || b < 10 || b > casinoChips(); };
    csBetPicker(shopScreen.querySelector('.sl-betbox'), slBet, upd, [10, 25, 50, 100]);
    upd(slBet);
    spin.onclick = slSpin;
    shopScreen.querySelector('.sl-lever').onclick = slSpin;
}
function slSpin() {
    const bet = slBet;
    if (slBusy || bet < 10 || bet > casinoChips()) { if (!slBusy && bet > casinoChips()) showToast('🪙 No tienes fichas para esa apuesta', 'info', 1800); return; }
    slBusy = true;
    const line = [slPick(), slPick(), slPick()];          // se decide al tirar, nunca antes
    const res = slEval(line);
    const d = getInventoryData();
    let bote = slBote() + bet * SL_CUT;
    let win = bet * res.m, jack = 0;
    if (res.jack) {
        jack = Math.floor(bote * Math.min(1, bet / SL_FULL));
        bote -= jack; win += jack;
        if (bote < SL_SEED) bote = SL_SEED;
    }
    const hist = [{ r: line.join(''), w: win }, ...(d.casino?.slHist || [])].slice(0, 8);
    const s = casinoState();
    // Se guarda todo antes de la animación: recargar a mitad no cambia el resultado
    casinoSave({ chips: Math.max(0, s.chips - bet + win), bote: Math.round(bote * 100) / 100, slHist: hist });
    const cols = line.map(k => [slAny(), k, slAny()]);
    slLastRes = cols;
    shopScreen.querySelectorAll('.sl-spin, .cs-bet, .cs-bet-other input').forEach(b => { b.disabled = true; });
    shopScreen.querySelector('.sl-lever')?.classList.add('is-pulled');
    const msg = shopScreen.querySelector('.sl-msg'); if (msg) { msg.textContent = ''; msg.className = 'sl-msg'; }
    const ct = shopScreen.querySelector('.cs-chips b'); if (ct) ct.textContent = fichas(s.chips - bet);
    const bt = shopScreen.querySelector('.sl-bote b'); if (bt) bt.textContent = fichas(Math.floor(slBote() + bet * SL_CUT));
    const N = 18;
    shopScreen.querySelectorAll('.sl-reel').forEach((r, i) => {
        const strip = r.querySelector('.sl-strip');
        const cur = [...strip.querySelectorAll('.sl-cell')].slice(0, 3).map(x => x.outerHTML).join('');
        const filler = Array.from({ length: N + i * 5 }, () => slCell(slAny())).join('');
        // la tira baja: arriba quedan los símbolos finales, abajo los que había
        strip.innerHTML = cols[i].map(slCell).join('') + filler + cur;
        const steps = N + i * 5 + 3;
        strip.style.transition = 'none';
        strip.style.transform = `translateY(calc(var(--cell) * -${steps}))`;
        strip.getBoundingClientRect();
        strip.style.transition = `transform ${1.1 + i * .35}s cubic-bezier(.25,.1,.2,1.06)`;
        strip.style.transform = 'translateY(0)';
    });
    sfx.play('flip');
    setTimeout(() => {
        slBusy = false;
        if (alleyView !== 'slots' || !shopScreen.querySelector('.cs-slots')) {
            if (win) showToast(`🎰 Tragaperras: +${fichas(win)} fichas`, 'gold', 3000);
            return;
        }
        renderSlots();
        const m = shopScreen.querySelector('.sl-msg');
        shopScreen.querySelectorAll('.sl-reel').forEach(r => r.querySelectorAll('.sl-cell')[1]?.classList.add(win ? 'is-win' : 'is-mid'));
        if (res.jack) {
            m.innerHTML = `<b>¡BOTE!</b> +${fichas(win)} fichas`; m.className = 'sl-msg is-jack';
            shopScreen.querySelector('.sl-machine').classList.add('is-jack');
            sfx.play('epic');
            showToast(`🎰 ¡BOTE! +${fichas(win)} fichas${bet < SL_FULL ? ` (tu parte con ${fichas(bet)} de apuesta)` : ''}`, 'gold', 5000);
        } else if (win) {
            m.innerHTML = `${res.why} · <b>+${fichas(win)} fichas</b>`; m.className = 'sl-msg is-win';
            sfx.play(res.m >= 20 ? 'epic' : 'rare');
        } else { m.textContent = 'Sin premio'; m.className = 'sl-msg is-lose'; }
    }, 1900);
}

// ── 1.76 · Doble o nada ──
// Se apuesta una carta del álbum. El premio (una carta que vale entre 1,8× y 2,2×) se ve antes de jugar
// y la probabilidad se ajusta a su precio exacto: siempre devuelve un 94 % de media.
var DN_RTP = 0.94, DN_LO = 1.8, DN_HI = 2.2, DN_MIN = 1, DN_PMAX = 0.52;
var dnState = null;        // { bet: card, prize: card, betP, prizeP, res: null | 'win' | 'lose' }
var dnBusy = false;
var dnQuery = '';
function dnPrice(c) { return Math.round((getBestPrice(c) || 0) * 100) / 100; }
function dnProb(v, pz) { return Math.min(DN_PMAX, DN_RTP * v / pz); }
function dnEligible() {
    const d = getInventoryData(), idx = slabCardIndex(), out = [];
    Object.entries(d.owned_cards || {}).forEach(([id, it]) => {
        const c = idx.get(id);
        if (!c?.images?.small || !(it?.quantity > 0)) return;
        const p = dnPrice(c);
        if (p < DN_MIN) return;
        out.push({ c, p, free: freeCopies(id) > 0 });
    });
    return out.sort((a, b) => b.p - a.p);
}
function dnPrizes(bet, v) {
    // Primero de su misma colección; si no hay ninguna que valga cerca del doble, de cualquier otra
    const idx = [...slabCardIndex().values()], set = setOfCardId(bet.id);
    const ok = c => c.id !== bet.id && c.images?.small && (() => { const p = dnPrice(c); return p >= v * DN_LO && p <= v * DN_HI; })();
    const same = idx.filter(c => setOfCardId(c.id) === set && ok(c));
    return same.length ? same : idx.filter(ok);
}
async function dnVerify(cards) {
    if (!cards.length) return;
    await Promise.all([refreshCardPrices(cards, { timeoutMs: 6000 }), ensurePrices(cards, { maxMs: 6000 })]).catch(() => {});
}
// Prepara la mesa: consulta el precio real de tu carta y de varios posibles premios, y se queda solo
// con los que de verdad valen entre 1,8× y 2,2× ya con el precio al día. Así al jugar no hay sorpresas.
var _dnTok = 0;
async function dnSetBet(c) {
    const tok = ++_dnTok;
    dnState = { bet: c, betP: dnPrice(c), prize: null, prizeP: 0, pool: [], res: null, loading: true };
    renderDouble();
    await dnVerify([c]);
    if (tok !== _dnTok) return;
    const v = dnPrice(c);
    const st = dnState;
    st.betP = v;
    if (v >= DN_MIN) {
        const cands = dnPrizes(c, v).sort(() => Math.random() - .5);
        // Los candidatos se eligen con el precio guardado: se comprueban en tandas con el precio real
        const ok = x => { const p = dnPrice(x); return p >= v * DN_LO && p <= v * DN_HI; };
        for (let i = 0; i < Math.min(cands.length, 48) && st.pool.length < 4; i += 12) {
            const batch = cands.slice(i, i + 12);
            await dnVerify(batch);
            if (tok !== _dnTok) return;
            st.pool.push(...batch.filter(ok));
        }
    }
    st.prize = st.pool.length ? st.pool[Math.floor(Math.random() * st.pool.length)] : null;
    st.prizeP = st.prize ? dnPrice(st.prize) : 0;
    st.loading = false;
    if (alleyView === 'double') renderDouble();
}
function dnCardHtml(c, p, cls = '', label = '') {
    return `<div class="hl-card dn-card ${cls}">${label ? `<span class="dn-k">${label}</span>` : ''}<span class="hl-img" style="background-image:url('${c.images.small}')"></span><span class="hl-tag">${money2(p)}</span><small>${escapeHtml(c.name)} · ${escapeHtml(c.set?.name || '')}</small></div>`;
}
function renderDouble() {
    if (!dnState) return renderDoublePick();
    const s = dnState;
    const prob = s.prize ? dnProb(s.betP, s.prizeP) : 0;
    const canReroll = s.pool && s.pool.length > 1;
    const pct = (prob * 100).toFixed(1).replace('.', ',');
    const done = s.res;
    shopScreen.innerHTML = `<div class="casino cs-double">${csHeader('casino', 'Casino', 'Doble o nada')}
        <div class="cs-felt dn-table${done ? ' is-' + done : ''}">
          <div class="dn-side dn-bet">${dnCardHtml(s.bet, s.betP, done ? 'is-gone' : '', 'tu carta')}${done ? '<span class="dn-stamp">PARA LA CASA</span>' : ''}</div>
          <div class="dn-mid">
            ${done === 'win' ? '<b class="dn-big">¡Ganaste!</b>' : done === 'lose' ? '<b class="dn-big is-lose">¡Nada!</b>' : '<b class="dn-x2">×2</b><span class="dn-o">o nada</span>'}
            ${s.prize && !done ? `<div class="dn-prob"><small>Probabilidad de ganar</small><b>${pct} %</b><small>la casa se queda un 6 % de media</small></div>` : ''}
            ${s.loading ? '<div class="dn-prob"><small>Consultando precios…</small><span class="loader"></span></div>' : !s.prize ? `<div class="dn-prob"><small>${s.betP < DN_MIN ? `Con el precio al día esta carta vale ${money2(s.betP)}: tiene que valer $${DN_MIN} o más.` : 'No hay ninguna carta que valga cerca del doble que esta. Prueba con otra.'}</small></div>` : ''}
          </div>
          <div class="dn-side dn-prize">${s.loading ? '<div class="hl-card dn-card is-back"><span class="dn-k">si ganas, te llevas</span><span class="hl-img"></span></div>' : ''}${s.prize ? dnCardHtml(s.prize, s.prizeP, done === 'win' ? 'is-won' : done === 'lose' ? 'is-lost' : '', done === 'win' ? 'ahora es tuya' : 'si ganas, te llevas') : ''}
            ${s.prize && !done && canReroll ? '<button type="button" class="dn-reroll">↻ otro premio</button>' : ''}</div>
        </div>
        <div class="cs-bar dn-actions">
          ${done === 'win' ? `<button type="button" class="cs-btn is-ghost dn-other">Jugar otra carta</button><button type="button" class="cs-btn dn-again">¡Otra vez con esta!</button>`
            : done === 'lose' ? `<button type="button" class="cs-btn dn-other">Jugar otra carta</button>`
            : `<button type="button" class="cs-btn is-ghost dn-other">Elegir otra carta</button><button type="button" class="cs-btn dn-go" ${s.prize && !s.loading ? '' : 'disabled'}>¡Doble o nada!</button>`}
        </div>
        <p class="cs-hint">No se juega con fichas: pones una carta tuya. Si ganas, te llevas el premio; si pierdes, tu carta se la queda la casa.</p></div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelector('[data-back]').onclick = () => { if (dnBusy) return; showAlley('casino'); };
    shopScreen.querySelector('.dn-other')?.addEventListener('click', () => { if (dnBusy) return; _dnTok++; dnState = null; renderDouble(); });
    shopScreen.querySelector('.dn-reroll')?.addEventListener('click', () => {
        if (dnBusy) return;
        const others = (s.pool || []).filter(x => x.id !== s.prize?.id);
        const nx = others[Math.floor(Math.random() * others.length)];
        if (nx) { s.prize = nx; s.prizeP = dnPrice(nx); }
        sfx.play('flip');
        renderDouble();
    });
    shopScreen.querySelector('.dn-again')?.addEventListener('click', () => {
        if (dnBusy) return;
        if (freeCopies(s.prize.id) <= 0) { showToast('🔒 Esa carta ha quedado protegida (Proteger colección): desbloquéala para apostarla', 'warning', 3500); return; }
        dnSetBet(s.prize);
    });
    shopScreen.querySelector('.dn-go')?.addEventListener('click', dnPlay);
}
async function dnPlay() {
    const s = dnState;
    if (dnBusy || !s?.prize || s.res) return;
    dnBusy = true;
    const go = shopScreen.querySelector('.dn-go');
    if (go) go.disabled = true;
    shopScreen.querySelectorAll('.dn-other, .dn-reroll').forEach(b => { b.disabled = true; });
    try {
        // Se juega con los precios que se ven en la mesa (consultados al prepararla)
        const v = s.betP, pz = s.prizeP;
        if (freeCopies(s.bet.id) <= 0) { dnBusy = false; showToast('🔒 Ya no tienes una copia libre de esa carta', 'warning', 3000); dnState = null; return renderDouble(); }
        const p = dnProb(v, pz);
        const r = (() => { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch { return Math.random(); } })();
        const win = r < p;
        // Se guarda antes de la animación: la carta apostada sale ya del álbum
        const d = getInventoryData();
        const it = d.owned_cards?.[s.bet.id];
        it.quantity -= 1;
        if (it.quantity <= 0) delete d.owned_cards[s.bet.id];
        d.casino = d.casino || {};
        d.casino.dnPlays = (d.casino.dnPlays || 0) + 1;
        if (win) d.casino.dnWins = (d.casino.dnWins || 0) + 1;
        saveInventoryData(d);
        if (win) addCardToInventory(s.prize.id, pz);
        try { refreshUI(); } catch (_) {}
        if (go) go.textContent = '…';
        shopScreen.querySelector('.dn-table')?.classList.add('is-rolling');
        sfx.play('flip');
        setTimeout(() => {
            dnBusy = false;
            s.res = win ? 'win' : 'lose';
            if (alleyView !== 'double' || !shopScreen.querySelector('.cs-double')) {
                showToast(win ? `🎴 Doble o nada: ¡ganaste ${s.prize.name}!` : `🎴 Doble o nada: ${s.bet.name} se la queda la casa`, win ? 'gold' : 'info', 3500);
                return;
            }
            renderDouble();
            sfx.play(win ? (pz >= 100 ? 'epic' : 'rare') : 'flip');
        }, 1600);
    } catch (e) {
        dnBusy = false;
        console.error(e);
        renderDouble();
    }
}
function renderDoublePick() {
    const all = dnEligible();
    const q = dnQuery.trim().toLowerCase();
    const list = (q ? all.filter(x => `${x.c.name} ${x.c.set?.name || ''}`.toLowerCase().includes(q)) : all).slice(0, 120);
    shopScreen.innerHTML = `<div class="casino cs-double">${csHeader('casino', 'Casino', 'Doble o nada')}
        <div class="dn-pick">
          <div class="dn-pick-h"><span class="cs-sub">Elige la carta que apuestas</span><input type="search" class="dn-q" placeholder="🔍 Buscar carta…" value="${escapeHtml(dnQuery)}"></div>
          <p class="cs-hint">Ordenadas por valor (desde $${DN_MIN}). Las protegidas salen con candado; las gradeadas no salen.</p>
          <div class="dn-grid">${list.length ? list.map(x => `<button type="button" class="dn-opt${x.free ? '' : ' is-locked'}" data-id="${escapeHtml(x.c.id)}" title="${escapeHtml(x.c.name)} · ${escapeHtml(x.c.set?.name || '')}"><span class="hl-img" style="background-image:url('${x.c.images.small}')"></span>${x.free ? '' : `<i class="dn-lock">${LOCK_SVG}</i>`}<b>${money2(x.p)}</b></button>`).join('')
            : `<p class="cs-foot">${all.length ? 'Ninguna carta coincide con la búsqueda.' : `No tienes cartas de $${DN_MIN} o más para apostar. Abre sobres en la Tienda.`}</p>`}</div>
          ${all.length > list.length && !q ? `<p class="cs-foot">Se ven las ${list.length} que más valen: busca por nombre para encontrar otras.</p>` : ''}
        </div></div>`;
    bindAlleyBack(shopScreen);
    const inp = shopScreen.querySelector('.dn-q');
    inp.oninput = () => { dnQuery = inp.value; const pos = inp.selectionStart; renderDoublePick(); const n = shopScreen.querySelector('.dn-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} };
    shopScreen.querySelectorAll('.dn-opt').forEach(b => b.onclick = () => {
        if (b.classList.contains('is-locked')) { showToast('🔒 Carta protegida: desbloquéala en el álbum para apostarla', 'warning', 3000); return; }
        const x = all.find(y => y.c.id === b.dataset.id);
        if (!x) return;
        sfx.play('flip');
        dnSetBet(x.c);
    });
}

// ── 1.77 · 21 en la mesa ──
// Baraja infinita (cada carta sale al azar, se mezcla en cada mano: no se pueden contar cartas).
// El crupier se planta en 17 (también en 17 blando). Blackjack paga 3 a 2. Doblar con 2 cartas. Sin dividir.
// Con estrategia perfecta devuelve un 98,9 %.
var BJ_SUITS = [{ i: '🔥', c: '#E5533D' }, { i: '💧', c: '#3F8FD9' }, { i: '🍃', c: '#4FAE5A' }, { i: '⚡', c: '#E0AE1F' }];
var BJ_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
var bjBet = 25;
var bjBusy = false;
function bjRand(n) { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; } catch { return Math.floor(Math.random() * n); } }
function bjDraw() { return { r: bjRand(13), s: bjRand(4) }; }
function bjVal(cards) {
    let t = 0, aces = 0;
    cards.forEach(c => { const v = c.r === 0 ? 11 : Math.min(10, c.r + 1); t += v; if (c.r === 0) aces++; });
    while (t > 21 && aces) { t -= 10; aces--; }
    return { t, soft: aces > 0 };
}
function bjIsBJ(cards) { return cards.length === 2 && bjVal(cards).t === 21; }
function bjCardHtml(c, cls = '') {
    if (!c) return `<span class="bj-card is-back ${cls}"></span>`;
    const s = BJ_SUITS[c.s];
    return `<span class="bj-card ${cls}" style="--c:${s.c}"><b>${BJ_RANKS[c.r]}</b><i>${s.i}</i><em>${s.i}</em></span>`;
}
function bjGame() { return getInventoryData().casino?.bj || null; }
function bjSave(g) { casinoSave({ bj: g }); }
// Termina la mano: el crupier saca hasta 17 y se paga. Todo se guarda ANTES de enseñarlo.
function bjSettle(g, dealerPlays = true) {
    if (dealerPlays && bjVal(g.p).t <= 21) while (bjVal(g.d).t < 17) g.d.push(bjDraw());
    const p = bjVal(g.p).t, dv = bjVal(g.d).t;
    const pbj = bjIsBJ(g.p) && !g.dbl, dbj = bjIsBJ(g.d);
    let res, pay = 0;
    if (p > 21) res = 'bust';
    else if (pbj && dbj) { res = 'push'; pay = g.stake; }
    else if (pbj) { res = 'bj'; pay = Math.floor(g.stake * 2.5); }
    else if (dbj) res = 'dbj';
    else if (dv > 21) { res = 'dbust'; pay = g.stake * 2; }
    else if (p > dv) { res = 'win'; pay = g.stake * 2; }
    else if (p === dv) { res = 'push'; pay = g.stake; }
    else res = 'lose';
    g.done = true; g.res = res; g.pay = pay;
    const s = casinoState();
    casinoSave({ chips: s.chips + pay, bj: g, bjLast: g.bet });
    return g;
}
function renderBJ(anim = 0) {
    const g = bjGame();
    const st = casinoState();
    if (!g) {
        shopScreen.innerHTML = `<div class="casino cs-bj">${csHeader('casino', 'Casino', '21 en la mesa')}
            <div class="cs-felt bj-table is-idle"><p class="bj-rules">El blackjack paga 3 a 2 · el crupier se planta en 17</p><b class="bj-wait">Haz tu apuesta</b></div>
            <div class="cs-sub">Tu apuesta</div><div class="bj-betbox"></div>
            <div class="cs-bar"><button type="button" class="cs-btn bj-deal">Repartir · ${fichas(bjBet)}</button></div>
            <p class="cs-hint bj-help">Pides cartas hasta plantarte o pasarte de 21. Con dos cartas puedes doblar: apuestas otro tanto y recibes una sola carta más. Empate: recuperas la apuesta. La baraja se mezcla en cada mano.</p></div>`;
        bindAlleyBack(shopScreen);
        const deal = shopScreen.querySelector('.bj-deal');
        const upd = b => { bjBet = b; deal.textContent = `Repartir · ${fichas(b)}`; deal.disabled = b < 10 || b > casinoChips(); };
        csBetPicker(shopScreen.querySelector('.bj-betbox'), bjBet, upd);
        upd(bjBet);
        deal.onclick = () => bjDeal(bjBet);
        return;
    }
    const pv = bjVal(g.p), dv = bjVal(g.d);
    const hide = !g.done;
    const lbl = { bj: '¡Blackjack!', win: '¡Ganas!', dbust: 'El crupier se pasa · ¡ganas!', push: 'Empate', lose: 'Gana la casa', bust: 'Te pasas', dbj: 'Blackjack del crupier' };
    const won = g.done && g.pay > g.stake, push = g.done && g.pay === g.stake && g.pay > 0;
    shopScreen.innerHTML = `<div class="casino cs-bj">${csHeader('casino', 'Casino', '21 en la mesa')}
        <div class="cs-felt bj-table${g.done ? ' is-done' : ''}${won ? ' is-won' : ''}">
          <div class="bj-hand bj-dealer"><span class="bj-k">Crupier · se planta en 17</span>
            <div class="bj-cards">${g.d.map((c, i) => bjCardHtml(hide && i === 1 ? null : c, anim && g.done && i >= 1 ? 'is-new' : '')).join('')}</div>
            <span class="bj-tot">${hide ? bjVal([g.d[0]]).t : dv.t > 21 ? `${dv.t} · se pasa` : dv.t}</span></div>
          <p class="bj-rules">${g.done ? `<b class="bj-res${won ? ' is-win' : push ? '' : ' is-lose'}">${lbl[g.res]}</b>` : 'El blackjack paga 3 a 2 · el crupier se planta en 17'}</p>
          <div class="bj-hand bj-player">
            <div class="bj-cards">${g.p.map((c, i) => bjCardHtml(c, anim && i === g.p.length - 1 && !g.done ? 'is-new' : '')).join('')}</div>
            <span class="bj-tot${pv.t > 21 ? ' is-bust' : pv.t === 21 ? ' is-21' : ''}">${pv.soft && pv.t < 21 && !g.done ? `${pv.t - 10} / ${pv.t}` : pv.t}</span>
            <span class="bj-k">Tu mano · apuesta ${fichas(g.stake)}${g.dbl ? ' (doblada)' : ''}</span></div>
        </div>
        ${g.done ? `<div class="bj-out">${g.pay ? `<b>${won ? '+' : ''}${fichas(won ? g.pay - g.stake : g.pay)} fichas</b><small>${won ? (g.res === 'bj' ? 'blackjack paga 3 a 2' : 'cobras el doble de tu apuesta') : 'recuperas la apuesta'}</small>` : `<b class="is-lose">Pierdes ${fichas(g.stake)} fichas</b>`}</div>` : ''}
        <div class="cs-bar bj-actions">${g.done
            ? `<button type="button" class="cs-btn bj-again" ${g.bet <= st.chips ? '' : 'disabled'}>Repetir · ${fichas(g.bet)}</button><button type="button" class="cs-btn is-ghost bj-change">Cambiar apuesta</button>`
            : `<button type="button" class="cs-btn bj-hit">Pedir</button><button type="button" class="cs-btn is-ghost bj-stand">Plantarse</button><button type="button" class="cs-btn is-ghost bj-dbl" ${g.p.length === 2 && g.bet <= st.chips ? '' : 'disabled'}>Doblar · ${fichas(g.bet)}</button>`}</div></div>`;
    bindAlleyBack(shopScreen);
    // Si sales a mitad de mano, la mano te espera tal cual (está guardada)
    shopScreen.querySelector('[data-back]').onclick = () => { if (bjBusy) return; if (g.done) casinoSave({ bj: null }); showAlley('casino'); };
    const q = s => shopScreen.querySelector(s);
    q('.bj-hit')?.addEventListener('click', () => bjAct('hit'));
    q('.bj-stand')?.addEventListener('click', () => bjAct('stand'));
    q('.bj-dbl')?.addEventListener('click', () => bjAct('dbl'));
    q('.bj-again')?.addEventListener('click', () => { if (bjBusy) return; bjDeal(g.bet); });
    q('.bj-change')?.addEventListener('click', () => { if (bjBusy) return; bjBet = g.bet; casinoSave({ bj: null }); renderBJ(); });
    if (anim && g.done) { sfx.play(won ? (g.res === 'bj' ? 'epic' : 'rare') : 'flip'); }
}
function bjDeal(bet) {
    const cur = bjGame();
    if (bjBusy || (cur && !cur.done)) return;
    if (bet < 10 || bet > casinoChips()) { showToast('🪙 No tienes fichas para esa apuesta', 'info', 1800); return; }
    const s = casinoState();
    const g = { bet, stake: bet, p: [bjDraw(), bjDraw()], d: [bjDraw(), bjDraw()], dbl: false, done: false };
    casinoSave({ chips: s.chips - bet, bj: g });
    // Blackjack de alguno de los dos: la mano se acaba al momento (el crupier mira si tiene blackjack)
    if (bjIsBJ(g.p) || bjIsBJ(g.d)) bjSettle(g, false);
    sfx.play('flip');
    renderBJ(1);
}
function bjAct(a) {
    const g = bjGame();
    if (bjBusy || !g || g.done) return;
    if (a === 'hit') {
        g.p.push(bjDraw());
        const t = bjVal(g.p).t;
        if (t > 21) bjSettle(g, false);
        else if (t === 21) bjSettle(g);
        else bjSave(g);
    } else if (a === 'stand') {
        bjSettle(g);
    } else if (a === 'dbl') {
        if (g.p.length !== 2 || g.bet > casinoChips()) return;
        const s = casinoState();
        casinoSave({ chips: s.chips - g.bet });
        g.stake = g.bet * 2; g.dbl = true;
        g.p.push(bjDraw());
        bjSettle(g, true);
    }
    sfx.play('flip');
    renderBJ(1);
}

// ── 1.77 · Duelo de sobres ──
// Tú y la casa abrís un sobre de la misma colección. Gana el que más vale: cobras ×1,9. Empate: recuperas.
// Las dos partes tienen las mismas probabilidades: devuelve un 95 % (algo más con empates, nunca el 100 %).
var DU_PAY = 1.9;
var duBet = 25, duSet = null, duBusy = false, duLast = null;
async function duCards(setId) {
    const d = await fetchSetData(setId);
    return Array.isArray(d) ? d : (d?.data || []);
}
function duSetOptions() { return [...setSelector.options].filter(o => o.value && !o.disabled).map(o => ({ id: o.value, name: cleanSetName(o.textContent) })); }
function renderDuel() {
    const opts = duSetOptions();
    if (!duSet || !opts.some(o => o.id === duSet)) duSet = setSelector.value || opts[0]?.id;
    const L = duLast;
    const side = (who, cards, total, shown) => `<div class="du-side"><span class="du-k">${who}</span><b class="du-total">${shown ? money2(total) : '—'}</b>
        <div class="du-cards">${(cards || []).map(x => `<span class="du-card"><span class="hl-img" style="background-image:url('${x.img}')"></span><small>${money2(x.p)}</small></span>`).join('')}</div></div>`;
    shopScreen.innerHTML = `<div class="casino cs-duel">${csHeader('casino', 'Casino', 'Duelo de sobres')}
        <div class="cs-felt du-table${L ? ' is-' + L.res : ''}">
          ${L ? side('Tu sobre', L.me, L.mt, true) + '<span class="du-vs">VS</span>' + side('La casa', L.house, L.ht, true)
              : `<div class="du-side"><span class="du-k">Tu sobre</span><span class="du-pack"></span></div><span class="du-vs">VS</span><div class="du-side"><span class="du-k">La casa</span><span class="du-pack"></span></div>`}
        </div>
        ${L ? `<div class="bj-out du-out">${L.res === 'win' ? `<b>¡Ganas el duelo! +${fichas(L.pay - L.bet)} fichas</b>` : L.res === 'push' ? '<b>Empate exacto: recuperas la apuesta</b>' : `<b class="is-lose">Gana la casa · pierdes ${fichas(L.bet)} fichas</b>`}<small>${money2(L.mt)} contra ${money2(L.ht)} · ${escapeHtml(L.setName)}</small></div>` : ''}
        <div class="du-ctrl">
          <label class="du-set"><span class="cs-sub">Colección</span><select class="du-sel">${opts.map(o => `<option value="${escapeHtml(o.id)}" ${o.id === duSet ? 'selected' : ''}>${escapeHtml(o.name)}</option>`).join('')}</select></label>
          <div><span class="cs-sub">Apuesta</span><div class="du-betbox"></div></div>
        </div>
        <div class="cs-bar"><button type="button" class="cs-btn du-go">¡Duelo! · ${fichas(duBet)}</button></div>
        <p class="cs-hint">Si tu sobre vale más, cobras ×1,9 (100 → 190). Empate exacto: recuperas la apuesta. Las cartas del duelo no entran en tu colección.</p></div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelector('[data-back]').onclick = () => { if (duBusy) return; duLast = null; showAlley('casino'); };
    const go = shopScreen.querySelector('.du-go');
    const upd = b => { duBet = b; go.textContent = `¡Duelo! · ${fichas(b)}`; go.disabled = duBusy || b < 10 || b > casinoChips(); };
    csBetPicker(shopScreen.querySelector('.du-betbox'), duBet, upd);
    upd(duBet);
    shopScreen.querySelector('.du-sel').onchange = e => { duSet = e.target.value; };
    go.onclick = duPlay;
}
async function duPlay() {
    const bet = duBet, setId = duSet;
    if (duBusy || bet < 10 || bet > casinoChips() || !setId) return;
    duBusy = true;
    const go = shopScreen.querySelector('.du-go');
    if (go) { go.disabled = true; go.textContent = 'Preparando sobres…'; }
    let cards = [];
    try { cards = await duCards(setId); } catch (_) {}
    if (!cards.length) { duBusy = false; showToast('No se pudo cargar esa colección. Prueba otra vez.', 'warning', 3000); return renderDuel(); }
    if (bet > casinoChips()) { duBusy = false; return renderDuel(); }
    const mk = () => generatePack(cards, setId).map(c => ({ img: c.images?.small || '', p: Math.round((getBestPrice(c) || 0) * 100) / 100 }));
    const me = mk(), house = mk();
    const sum = a => Math.round(a.reduce((t, x) => t + x.p, 0) * 100) / 100;
    const mt = sum(me), ht = sum(house);
    const res = mt > ht ? 'win' : mt < ht ? 'lose' : 'push';
    const pay = res === 'win' ? Math.floor(bet * DU_PAY) : res === 'push' ? bet : 0;
    // Se guarda antes de destapar: recargar no cambia el resultado
    const s = casinoState();
    casinoSave({ chips: s.chips - bet + pay });
    duLast = null;
    if (alleyView !== 'duel') { duBusy = false; showToast(res === 'win' ? `⚔️ Duelo: ¡ganas! +${fichas(pay - bet)} fichas` : res === 'push' ? '⚔️ Duelo: empate' : '⚔️ Duelo: gana la casa', res === 'win' ? 'gold' : 'info', 3000); return; }
    // Destape carta a carta, a la vez
    const tbl = shopScreen.querySelector('.du-table');
    tbl.innerHTML = `<div class="du-side"><span class="du-k">Tu sobre</span><b class="du-total du-t-me">$0.00</b><div class="du-cards du-c-me"></div></div><span class="du-vs">VS</span><div class="du-side"><span class="du-k">La casa</span><b class="du-total du-t-h">$0.00</b><div class="du-cards du-c-h"></div></div>`;
    const n = Math.max(me.length, house.length);
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
        await new Promise(r => setTimeout(r, 380));
        if (alleyView !== 'duel' || !shopScreen.querySelector('.du-c-me')) break;
        [[me, '.du-c-me', '.du-t-me'], [house, '.du-c-h', '.du-t-h']].forEach(([arr, c, t], k) => {
            const x = arr[i]; if (!x) return;
            shopScreen.querySelector(c).insertAdjacentHTML('beforeend', `<span class="du-card is-new"><span class="hl-img" style="background-image:url('${x.img}')"></span><small>${money2(x.p)}</small></span>`);
            if (k === 0) a += x.p; else b += x.p;
            shopScreen.querySelector(t).textContent = money2(k === 0 ? a : b);
        });
        sfx.play('flip');
    }
    await new Promise(r => setTimeout(r, 500));
    duBusy = false;
    duLast = { me, house, mt, ht, res, pay, bet, setName: setNameOf(setId) };
    if (alleyView !== 'duel') return;
    renderDuel();
    if (res === 'win') sfx.play(pay >= 500 ? 'epic' : 'rare');
}

// ── Rasca y gana ──
// El premio se decide al comprar y se guarda en la partida: recargar no cambia nada.
var SCRATCH = {
    bronce: { name: 'Bronce', cost: 10, top: 200, tab: [[1, .20], [2, .10], [5, .04], [10, .014], [50, .002], [200, .0001]] },
    plata:  { name: 'Plata',  cost: 50, top: 200, tab: [[1, .20], [2, .10], [5, .04], [10, .015], [50, .0024], [200, .0001]] },
    oro:    { name: 'Oro',    cost: 250, top: 250, tab: [[1, .20], [2, .105], [5, .04], [10, .014], [50, .0025], [250, .0001]] },
};
var SCR_SYM = { 1: '◆', 2: '⚡', 5: '★', 10: '♛', 50: '💎', 200: '👑', 250: '👑' };
function scratchDecide(t) { let r = Math.random(); for (const [m, p] of t.tab) { if (r < p) return m; r -= p; } return 0; }
function scratchGrid(t, mult) {
    const syms = t.tab.map(([m]) => SCR_SYM[m]);
    const cells = [];
    if (mult) for (let k = 0; k < 3; k++) cells.push(SCR_SYM[mult]);
    const count = s => cells.filter(x => x === s).length;
    while (cells.length < 9) {
        const s = syms[Math.floor(Math.random() * syms.length)];
        if (s === SCR_SYM[mult] && mult) continue;
        if (count(s) < 2) cells.push(s);
    }
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    return cells;
}
function renderScratch() {
    const st = casinoState();
    const d = getInventoryData();
    const tk = d.casino?.ticket;
    if (tk) return renderScratchTicket(tk);
    shopScreen.innerHTML = `<div class="casino cs-scratch">${csHeader('casino', 'Casino', 'Rasca y gana')}
        <p class="cs-hint">Tres iguales = premio. El premio sale al comprar el boleto; rascas para descubrirlo.</p>
        <div class="sc-pick">${Object.entries(SCRATCH).map(([k, t]) => `
          <button type="button" class="sc-ticket is-${k}" data-k="${k}" ${t.cost > st.chips ? 'disabled' : ''}>
            <b>${t.name}</b><small>premio máximo ×${t.top}</small><span class="sc-cover"></span><em>${fichas(t.cost)} fichas</em>
          </button>`).join('')}</div>
        <p class="cs-foot">Gana más o menos 1 de cada 3 boletos. Cuanto más caro, mejor devuelve.</p></div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelectorAll('.sc-ticket').forEach(b => b.onclick = () => buyScratch(b.dataset.k));
}
function buyScratch(k) {
    const t = SCRATCH[k];
    const d = getInventoryData();
    d.casino = d.casino || {};
    const chips = Math.floor(d.casino.chips || 0);
    if (!t || chips < t.cost || d.casino.ticket) return;
    const mult = scratchDecide(t);
    d.casino.chips = chips - t.cost;
    d.casino.ticket = { k, mult, grid: scratchGrid(t, mult), at: Date.now() };
    saveInventoryData(d);
    sfx.play('flip');
    renderScratchTicket(d.casino.ticket);
}
function renderScratchTicket(tk) {
    const t = SCRATCH[tk.k];
    shopScreen.innerHTML = `<div class="casino cs-scratch">${csHeader('casino', 'Casino', 'Rasca y gana')}
        <div class="sc-wrap">
          <div class="sc-card is-${tk.k}">
            <div class="sc-card-head"><b>Boleto ${t.name}</b><span>${fichas(t.cost)} fichas</span></div>
            <small>3 iguales = premio · rasca con el dedo o el ratón</small>
            <div class="sc-area"><div class="sc-grid">${tk.grid.map(sym => `<span class="sc-cell${tk.mult && sym === SCR_SYM[tk.mult] ? ' is-win' : ''}"><i>${sym}</i><canvas class="sc-foil"></canvas></span>`).join('')}</div></div>
            <div class="sc-res"></div>
          </div>
          <div class="sc-table"><span class="alley-kick" style="color:#8A6D2E">premios del boleto ${t.name.toLowerCase()}</span>
            ${[...t.tab].reverse().map(([m]) => `<div><span>${SCR_SYM[m]} ${SCR_SYM[m]} ${SCR_SYM[m]}</span><b>×${m} · ${fichas(m * t.cost)}</b></div>`).join('')}
          </div>
        </div>
        <div class="cs-bar"><button type="button" class="cs-btn is-ghost sc-all">Rascar todo</button></div></div>`;
    bindAlleyBack(shopScreen);
    // Una lámina por casilla: cada una se descubre sola cuando la rascas lo suficiente,
    // y el resultado se cobra cuando están las 9 descubiertas (o con «Rascar todo»)
    const area = shopScreen.querySelector('.sc-area');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const foils = [...shopScreen.querySelectorAll('.sc-foil')].map(cv => {
        const r = cv.parentElement.getBoundingClientRect();
        cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
        const ctx = cv.getContext('2d');
        ctx.scale(dpr, dpr);
        const gr = ctx.createLinearGradient(0, 0, r.width, r.height);
        gr.addColorStop(0, '#C9CED6'); gr.addColorStop(.5, '#AEB4BB'); gr.addColorStop(1, '#C9CED6');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, r.width, r.height);
        ctx.fillStyle = 'rgba(255,255,255,.18)';
        for (let x = -r.height; x < r.width; x += 10) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + r.height, r.height); ctx.lineTo(x + r.height + 4, r.height); ctx.lineTo(x + 4, 0); ctx.fill(); }
        ctx.fillStyle = 'rgba(36,24,17,.4)'; ctx.font = '900 22px Archivo, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('?', r.width / 2, r.height / 2 + 8);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = 26; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        return { cv, ctx, open: false, dirty: 0 };
    });
    let done = false, down = false, last = null;
    const reveal = f => {
        if (f.open) return;
        f.open = true;
        f.cv.style.transition = 'opacity .35s'; f.cv.style.opacity = '0';
        setTimeout(() => f.cv.remove(), 380);
        sfx.play('flip');
        if (foils.every(x => x.open)) finish();
    };
    const finish = () => {
        if (done) return;
        done = true;
        foils.forEach(f => { if (!f.open) { f.open = true; f.cv.style.transition = 'opacity .35s'; f.cv.style.opacity = '0'; setTimeout(() => f.cv.remove(), 380); } });
        settleScratch(tk);
    };
    const check = f => {
        const px = f.ctx.getImageData(0, 0, f.cv.width, f.cv.height).data;
        let clear = 0, tot = 0;
        for (let i = 3; i < px.length; i += 32) { tot++; if (px[i] < 40) clear++; }
        if (clear / tot > 0.55) reveal(f);
    };
    const scr = e => {
        if (done) return;
        foils.forEach(f => {
            if (f.open) return;
            const b = f.cv.getBoundingClientRect();
            const x = e.clientX - b.left, y = e.clientY - b.top;
            const lx = last ? last.x - b.left : x, ly = last ? last.y - b.top : y;
            // Solo las casillas que toca el trazo
            if (Math.max(x, lx) < -14 || Math.min(x, lx) > b.width + 14 || Math.max(y, ly) < -14 || Math.min(y, ly) > b.height + 14) return;
            f.ctx.beginPath(); f.ctx.moveTo(lx, ly); f.ctx.lineTo(x, y); f.ctx.stroke();
            if (++f.dirty % 6 === 0) check(f);
        });
        last = { x: e.clientX, y: e.clientY };
    };
    area.addEventListener('pointerdown', e => { down = true; last = null; area.setPointerCapture?.(e.pointerId); scr(e); });
    area.addEventListener('pointermove', e => { if (down) scr(e); });
    ['pointerup', 'pointercancel'].forEach(ev => area.addEventListener(ev, () => { down = false; last = null; foils.forEach(f => { if (!f.open && f.dirty) check(f); }); }));
    shopScreen.querySelector('.sc-all').onclick = finish;
}
function settleScratch(tk) {
    const d = getInventoryData();
    if (!d.casino?.ticket || d.casino.ticket.at !== tk.at) return;   // ya cobrado
    const t = SCRATCH[tk.k];
    const won = tk.mult * t.cost;
    d.casino.chips = Math.floor(d.casino.chips || 0) + won;
    delete d.casino.ticket;
    saveInventoryData(d);
    const tag = shopScreen.querySelector('.cs-chips b'); if (tag) tag.textContent = fichas(d.casino.chips);
    shopScreen.querySelectorAll('.sc-cell.is-win').forEach(c => c.classList.add('is-lit'));
    const res = shopScreen.querySelector('.sc-res');
    if (res) res.innerHTML = won ? `<b class="is-win">¡Premio! +${fichas(won)} fichas</b>` : '<b>Sin premio esta vez</b>';
    sfx.play(won >= t.cost * 10 ? 'epic' : won ? 'rare' : 'flip');
    const bar = shopScreen.querySelector('.cs-bar');
    if (bar) {
        bar.innerHTML = `<button type="button" class="cs-btn sc-again" ${d.casino.chips >= t.cost ? '' : 'disabled'}>Otro ${t.name} · ${fichas(t.cost)}</button><button type="button" class="cs-btn is-ghost sc-other">Elegir boleto</button>`;
        bar.querySelector('.sc-again').onclick = () => buyScratch(tk.k);
        bar.querySelector('.sc-other').onclick = () => renderScratch();
    }
}


// ══════════ 1.73 · Casa de empeños (tienda de fichas) ══════════
// God Pack de la semana · Cartas que te faltan (2 fichas por $1) · Objetos (ticket de regradeo, lupa)
var PAWN_GOD_MULT = 1.5, PAWN_CARD_MULT = 2, PAWN_TICKET = 150, PAWN_LUPA = 400;
var pawnTab = 'god', pawnSet = null;
function weekIndex(t = Date.now()) { const d = new Date(t); const day = (d.getDay() + 6) % 7; const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day); return Math.floor(mon.getTime() / 6048e5); }
function daysToMonday() { const d = new Date(); const day = (d.getDay() + 6) % 7; return 7 - day; }
function pawnSetIds() { return [...setSelector.options].map(o => o.value).filter(Boolean); }
function pawnWeekSet() { const ids = pawnSetIds(); return ids.length ? ids[weekIndex() % ids.length] : null; }
function cleanSetName(t) { return String(t || '').replace(/\s+[-–—·]\s*\$.*$/, '').trim(); }
function setNameOf(id) { const o = [...setSelector.options].find(x => x.value === id); return o ? cleanSetName(o.textContent) : id; }
var _pawnCache = new Map();   // id → Promise<cartas con precio>
function pawnSetCards(id) {
    if (!_pawnCache.has(id)) {
        const job = (async () => {
            const d = await fetchSetData(id);
            const cards = Array.isArray(d) ? d : (d?.data || d?.cards || []);
            await ensurePrices(cards, { maxMs: 10000 }).catch(() => {});
            return cards;
        })();
        job.catch(() => _pawnCache.delete(id));
        _pawnCache.set(id, job);
    }
    return _pawnCache.get(id);
}
// Al entrar al Callejón se empieza a preparar el escaparate de la semana, para que al abrir la puerta ya esté
function pawnPrefetch() { const id = pawnWeekSet(); if (id) pawnSetCards(id).catch(() => {}); }
function casinoItems() { const c = getInventoryData().casino || {}; return { tickets: c.tickets || 0, lupas: c.lupas || 0, lupa: c.lupa || {} }; }
async function renderPawn() {
    const st = casinoState();
    shopScreen.innerHTML = `<div class="casino pawn">
        <div class="cs-top">${alleyBack()}${chipsTag(st.chips)}</div>
        <div class="cs-head"><span class="alley-kick">El Callejón</span><h2>Casa de empeños</h2></div>
        <div class="pw-tabs">${[['god', '✦ God Pack de la semana'], ['cards', 'Cartas que te faltan'], ['items', 'Objetos']].map(([k, t]) => `<button type="button" class="pw-tab${pawnTab === k ? ' is-on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
        <div class="pw-body"><p class="pw-loading">${pawnTab === 'items' ? '' : 'Preparando el escaparate… <small>(la primera vez tarda unos segundos: se están mirando los precios de la colección)</small>'}</p></div></div>`;
    bindAlleyBack(shopScreen);
    shopScreen.querySelectorAll('.pw-tab').forEach(b => b.onclick = () => { pawnTab = b.dataset.tab; renderPawn(); });
    const body = shopScreen.querySelector('.pw-body');
    const view = alleyView;
    try {
        if (pawnTab === 'god') await pawnGod(body);
        else if (pawnTab === 'cards') await pawnCards(body);
        else pawnItems(body);
    } catch (e) { if (alleyView === view) body.innerHTML = '<p class="pw-loading">No se ha podido cargar. Prueba otra vez en un momento.</p>'; }
}
async function pawnGod(body) {
    const id = pawnWeekSet();
    if (!id) { body.innerHTML = '<p class="pw-loading">No hay colecciones cargadas.</p>'; return; }
    const cards = await pawnSetCards(id);
    if (alleyView !== 'pawn' || pawnTab !== 'god') return;
    const n = packSizeOf(id);
    const seen = new Set();
    const top = cards.filter(c => c?.id && !seen.has(c.id) && seen.add(c.id)).map(c => ({ card: c, price: getBestPrice(c) || 0 })).sort((a, b) => b.price - a.price).slice(0, n);
    const value = top.reduce((a, x) => a + x.price, 0);
    const cost = Math.ceil(value * PAWN_GOD_MULT);
    const bought = (getInventoryData().casino || {}).godWeek === weekIndex();
    const left = daysToMonday();
    body.innerHTML = `<div class="pw-god">
        <div class="pw-god-head"><span class="alley-kick" style="color:#8A6D2E">Escaparate · esta semana</span><h3>God Pack · ${escapeHtml(setNameOf(id))}</h3><p>las ${n} cartas más caras de la colección · cambia el lunes (${left === 1 ? 'queda 1 día' : `quedan ${left} días`})</p></div>
        <div class="pw-felt"><div class="pw-fan" style="--n:${top.length}">${top.map((_, i) => `<i class="pw-back" style="--i:${i}"></i>`).join('')}</div></div>
        <div class="pw-god-foot"><div><span>Valen ahora mismo</span> <b>${money2(value)}</b><small>Precio: lo que valen × 1,5 en fichas · 1 por semana</small></div>
        <div class="pw-buy"><b>${fichas(cost)} fichas</b><button type="button" class="cs-btn pw-god-buy" ${bought || casinoChips() < cost || !top.length ? 'disabled' : ''}>${bought ? 'Ya lo compraste esta semana' : casinoChips() < cost ? `Te faltan ${fichas(cost - casinoChips())} fichas` : 'Comprar y abrir'}</button></div></div></div>`;
    const btn = body.querySelector('.pw-god-buy');
    btn.onclick = async () => {
        const d = getInventoryData();
        d.casino = d.casino || {};
        if (d.casino.godWeek === weekIndex() || Math.floor(d.casino.chips || 0) < cost) return;
        const ok = await pvAsk({ k: 'Empeños', title: 'God Pack de la semana', text: `Vas a comprar el God Pack de ${setNameOf(id)} (${n} cartas, valen ${money2(value)}) por ${fichas(cost)} fichas. Las cartas van a tu álbum.`, ok: `Comprar · ${fichas(cost)}`, cancel: 'Cancelar' });
        if (!ok) return;
        const d2 = getInventoryData();
        d2.casino = d2.casino || {};
        if (d2.casino.godWeek === weekIndex() || Math.floor(d2.casino.chips || 0) < cost) return;
        d2.casino.chips = Math.floor(d2.casino.chips) - cost;
        d2.casino.godWeek = weekIndex();
        saveInventoryData(d2);
        top.forEach(x => addCardToInventory(x.card.id, x.price));
        refreshUI();
        const set = top[0]?.card?.set || {};
        await godPackMoment({ items: top, label: 'God Pack de la semana', setName: setNameOf(id), setId: id, logo: set.images?.logo || '', art: gpArtFor(id), cost: 0 });
        showToast(`✦ ${top.length} cartas de ${setNameOf(id)} añadidas a tu álbum`, 'gold', 3500);
        if (alleyView === 'pawn') renderPawn();
    };
}
async function pawnCards(body) {
    const ids = pawnSetIds();
    if (!pawnSet || !ids.includes(pawnSet)) pawnSet = (ids.includes(setSelector.value) ? setSelector.value : ids[0]) || null;
    if (!pawnSet) { body.innerHTML = '<p class="pw-loading">No hay colecciones cargadas.</p>'; return; }
    const cards = await pawnSetCards(pawnSet);
    if (alleyView !== 'pawn' || pawnTab !== 'cards') return;
    const owned = getInventoryData().owned_cards || {};
    const seen = new Set();
    const list = cards.filter(c => c?.id && c.images?.small && !seen.has(c.id) && seen.add(c.id))
        .sort((a, b) => (parseInt(a.number) || 0) - (parseInt(b.number) || 0) || String(a.number).localeCompare(String(b.number)));
    const priceOf = c => Math.max(1, Math.ceil((getBestPrice(c) || 0) * PAWN_CARD_MULT));
    const missing = list.filter(c => !((owned[c.id]?.quantity || 0) > 0)).length;
    body.innerHTML = `<div class="pw-cards">
        <div class="pw-cards-top"><select class="pw-set" aria-label="Colección">${ids.map(i => `<option value="${i}" ${i === pawnSet ? 'selected' : ''}>${escapeHtml(setNameOf(i))}</option>`).join('')}</select>
        <span>${missing ? `te faltan ${missing} de ${list.length}` : '¡la tienes completa!'} · 2 fichas por cada $1 · una copia</span></div>
        <div class="pw-grid">${list.map(c => {
            const has = (owned[c.id]?.quantity || 0) > 0;
            return `<button type="button" class="pw-card${has ? ' is-have' : ''}" data-id="${c.id}" ${has ? 'disabled' : ''}><span class="pw-img" style="background-image:url('${c.images.small}')"></span><small>${has ? '✓ la tienes' : `${fichas(priceOf(c))} fichas`}</small></button>`;
        }).join('')}</div></div>`;
    body.querySelector('.pw-set').onchange = e => { pawnSet = e.target.value; renderPawn(); };
    body.querySelectorAll('.pw-card:not(.is-have)').forEach(b => b.onclick = async () => {
        const c = list.find(x => x.id === b.dataset.id);
        if (!c) return;
        const cost = priceOf(c);
        if (casinoChips() < cost) { showToast(`Te faltan ${fichas(cost - casinoChips())} fichas`, 'warning', 2500); return; }
        const ok = await pvAsk({ k: 'Empeños', title: c.name, text: `Vale ${money2(getBestPrice(c) || 0)}. ¿La compras por ${fichas(cost)} fichas? Va a tu álbum.`, ok: `Comprar · ${fichas(cost)}`, cancel: 'Cancelar' });
        if (!ok) return;
        if ((getInventoryData().owned_cards?.[c.id]?.quantity || 0) > 0 || casinoChips() < cost) return;
        casinoAdd(-cost);
        addCardToInventory(c.id, getBestPrice(c) || 0);
        refreshUI();
        sfx.play('rare');
        showToast(`🃏 ${c.name} ya está en tu álbum`, 'gold', 2500);
        renderPawn();
    });
}
function pawnItems(body) {
    const it = casinoItems();
    body.innerHTML = `<div class="pw-items">
        ${[['ticket', '🎟️ Ticket de regradeo', 'Un regradeo gratis de cualquier slab. Se usa desde la solicitud de regradeo de la Cámara.', PAWN_TICKET, it.tickets],
           ['lupa', '🔍 Lupa de VaultGrade', 'Antes de mandar una carta a gradear, te dice qué nota le pondrían. Se usa desde el albarán de envío.', PAWN_LUPA, it.lupas]]
          .map(([k, n, d, p, have]) => `<div class="pw-item"><div><b>${n}</b><p>${d}</p><small>tienes ${have}</small></div><button type="button" class="cs-btn" data-buy="${k}" ${casinoChips() < p ? 'disabled' : ''}>${fichas(p)} fichas</button></div>`).join('')}
    </div>`;
    body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
        const k = b.dataset.buy, p = k === 'ticket' ? PAWN_TICKET : PAWN_LUPA;
        const d = getInventoryData();
        d.casino = d.casino || {};
        if (Math.floor(d.casino.chips || 0) < p) return;
        d.casino.chips = Math.floor(d.casino.chips) - p;
        if (k === 'ticket') d.casino.tickets = (d.casino.tickets || 0) + 1; else d.casino.lupas = (d.casino.lupas || 0) + 1;
        saveInventoryData(d);
        sfx.play('rare');
        showToast(k === 'ticket' ? '🎟️ Ticket de regradeo comprado' : '🔍 Lupa de VaultGrade comprada', 'gold', 2500);
        renderPawn();
    });
}
// Lupa: la nota se decide al usarla y se guarda para esa carta (no se puede volver a tirar)
function lupaRoll(cardId) { if (cardId && vgTable(cardId)) { const r = vgRollGB(cardId); return r.black ? 11 : r.grade; } const rand = Math.random() * 100; return rand > 90 ? 10 : rand > 75 ? 9 : rand > 45 ? 8 : Math.floor(Math.random() * 7) + 1; }
function lupaFor(cardId) { return (getInventoryData().casino || {}).lupa?.[cardId] || null; }
function useLupa(cardId) {
    const d = getInventoryData();
    d.casino = d.casino || {};
    if (d.casino.lupa?.[cardId]) return d.casino.lupa[cardId];
    if ((d.casino.lupas || 0) <= 0) return null;
    d.casino.lupas -= 1;
    d.casino.lupa = d.casino.lupa || {};
    d.casino.lupa[cardId] = lupaRoll(cardId);
    saveInventoryData(d);
    return d.casino.lupa[cardId];
}
// «Cambiar por fichas» desde «Seleccionar cartas» del álbum
async function exchangeSelectedForChips() {
    const d = getInventoryData();
    let val = 0, cnt = 0;
    const take = {};
    selectedCardIds.forEach(id => {
        const it = d.owned_cards?.[id];
        if (!it) return;
        const q = Math.min(sellKeepOne ? it.quantity - 1 : it.quantity, it.quantity - (it.locked ? 1 : 0));
        if (q > 0) { take[id] = q; cnt += q; val += q * (it.lastPrice || 0); }
    });
    const ch = Math.floor(val);
    if (!cnt || ch <= 0) { showToast('Nada que cambiar (las bloqueadas no cuentan)', 'info', 2500); return; }
    const ok = await pvAsk({ k: 'Fichas', title: 'Cambiar por fichas', text: `${cnt} ${cnt === 1 ? 'carta' : 'cartas'} · valen ${money2(val)} → ${fichas(ch)} fichas para el casino. Las cartas salen del álbum y las fichas no vuelven a ser dinero.`, ok: `Cambiar · ${fichas(ch)} fichas`, cancel: 'Cancelar' });
    if (!ok) return;
    const d2 = getInventoryData();
    let v2 = 0;
    Object.entries(take).forEach(([id, q]) => {
        const it = d2.owned_cards?.[id];
        if (!it) return;
        const t = Math.min(q, Math.max(0, it.quantity - (it.locked ? 1 : 0)));
        it.quantity -= t; v2 += t * (it.lastPrice || 0);
        if (it.quantity <= 0) delete d2.owned_cards[id];
    });
    const got = Math.floor(v2);
    d2.casino = d2.casino || {};
    d2.casino.chips = Math.floor(d2.casino.chips || 0) + got;
    saveInventoryData(d2);
    selectedCardIds.clear();
    refreshUI();
    renderAlbum();
    sfx.play('rare');
    showToast(`🪙 +${fichas(got)} fichas para el casino`, 'gold', 3000);
}

// La Trastienda de siempre, ahora con «← Callejón»; si estás en otra puerta del Callejón no se repinta encima
var _renderShopReal = renderShop;
renderShop = function () {
    if (alleyView !== 'shop') return;
    _renderShopReal();
    const head = shopScreen.querySelector('.tr-head');
    if (head && !shopScreen.querySelector('.alley-back')) {
        head.insertAdjacentHTML('beforebegin', alleyBack());
        bindAlleyBack(shopScreen);
    }
};
updateAlleyDot();
setInterval(updateAlleyDot, 60000);

function showClients(mode = 'tablon', id = null) {
    setActiveNav('nav-clients');
    packContainer.style.display = 'none';
    albumScreen.style.display = 'none';
    shopScreen.style.display = 'none';
    clientsScreen.style.display = 'block';
    clView = { mode, id, flash: null };
    // Las fotos de los clientes que esperan: si alguna no está descargada aún, se enseña
    // «Abriendo ventanilla…» hasta que lleguen (máx. 2,5 s) en vez del monigote y luego la foto
    const looksNow = () => clLoad().list.map(c => c.look).filter(Boolean);
    if (clLooks && looksNow().every(u => _imgOk.has(u))) { clProbeSprites(); renderClients(); return; }
    clientsScreen.innerHTML = '<div class="cl-loading"><span class="loader"></span><span>Abriendo ventanilla…</span></div>';
    const token = (showClients._t = (showClients._t || 0) + 1);
    raceMs((async () => { await clProbeSprites(); await Promise.all(looksNow().map(preloadImg)); })(), 2500).then(() => {
        if (showClients._t !== token || clientsScreen.style.display !== 'block') return;
        renderClients();
    });
}
// Precarga en los ratos libres: portadas de la colección elegida y fotos de los clientes que esperan
setTimeout(() => {
    const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
    idle(() => {
        const sid = currentSetInfo?.id || localStorage.getItem('pokesim_last_set');
        if (sid) warmPackArt(sid);
        clProbeSprites().then(() => clLoad().list.forEach(c => c.look && preloadImg(c.look))).catch(() => {});
    });
}, 2500);
// Al ir a otra pestaña, se oculta la Ventanilla
var _clSetActiveNav = setActiveNav;
setActiveNav = function (id) {
    _clSetActiveNav(id);
    if (id !== 'nav-clients') { clientsScreen.style.display = 'none'; if (clTimer) { clearInterval(clTimer); clTimer = null; } }
};

function clFameHtml(st) {
    const lvl = clLevel(st.xp);
    const lo = CL_FAME[lvl - 1] ?? 0, hi = CL_FAME[lvl] ?? lo;
    const pctBar = hi > lo ? Math.round((st.xp - lo) / (hi - lo) * 100) : 100;
    const stars = Math.min(5, lvl);
    return `<div class="cl-fame" title="Atender clientes sube la fama; dejar que se vayan la baja">
        <span class="cl-fame-k">Fama de la tienda</span>
        <span class="cl-stars" aria-label="${stars} de 5 estrellas">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</span>
        <span class="cl-fame-bar"><i style="width:${pctBar}%"></i></span>
        <span class="cl-fame-l">nivel ${lvl}</span></div>`;
}

function renderClients() {
    const st = clTick(true);
    if (clView.mode === 'ventanilla' && !st.list.find(c => c.id === clView.id)) clView = { mode: st.list.length ? 'ventanilla' : 'tablon', id: st.list[0]?.id || null, flash: null };
    if (clView.mode === 'ventanilla') renderVentanilla(st); else renderTablon(st);
    if (!clTimer) clTimer = setInterval(() => {
        if (clientsScreen.style.display !== 'block') return;
        const now = Date.now();
        let expired = false;
        clientsScreen.querySelectorAll('[data-exp]').forEach(el => {
            const left = +el.dataset.exp - now;
            if (left <= 0) expired = true;
            el.textContent = `⏱ ${clFmt(left)}`;
            el.classList.toggle('is-urgent', left < 5 * 60000);
        });
        const nx = clientsScreen.querySelector('[data-next]');
        if (nx) { const left = +nx.dataset.next - now; nx.textContent = clFmt(left); if (left <= 0) expired = true; }
        clientsScreen.querySelectorAll('[data-renew]').forEach(el => { const left = +el.dataset.renew - now; el.textContent = clFmt(left); if (left <= 0) expired = true; });
        if (expired && !clientsScreen.querySelector('.cl-busy')) renderClients();
    }, 1000);
}

function clTag(c) {
    const q = clOwned(c.card.id);
    if (c.kind === 'compra') {
        if (q > 0 && clSellable(c.card.id) <= 0) return `<span class="cl-ink bad">🔒 Bloqueada</span>`;
        return q > 0 ? `<span class="cl-ink good">La tienes · x${q}</span>` : `<span class="cl-ink bad">No la tienes</span>`;
    }
    return q > 0 ? `<span class="cl-ink mid">Ya la tienes · x${q}</span>` : `<span class="cl-ink good">Nueva para ti</span>`;
}
function clPctTxt(c) {
    if (c.kind === 'compra') { const d = Math.round(c.pct * 100); return d === 0 ? 'el precio de mercado' : `${d < 0 ? '−' : '+'}${Math.abs(d)} %`; }
    const d = Math.round((c.multi - 1) * 100);
    return `${d < 0 ? '−' : '+'}${Math.abs(d)} %`;
}

// ── Renovar la ventanilla: con la ventanilla vacía, pagas y llegan 3 clientes de golpe ──
// 5 renovaciones; el precio sube ×1,5 cada vez y todo se restablece 30 min después de la primera.
var CL_RENEW_PRICES = [100, 150, 225, 340, 505];
var CL_RENEW_WINDOW = 30 * 60000;
function clRenewInfo(st) {
    const r = st.renew || { used: 0, resetAt: 0 };
    if (r.resetAt && Date.now() >= r.resetAt) { r.used = 0; r.resetAt = 0; }
    st.renew = r;
    return { used: r.used, resetAt: r.resetAt, left: CL_RENEW_PRICES.length - r.used, price: CL_RENEW_PRICES[r.used] ?? null };
}
function clRenewHtml(st, empty) {
    const r = clRenewInfo(st);
    const timer = r.resetAt ? ` · se restablecen en <b data-renew="${r.resetAt}">${clFmt(r.resetAt - Date.now())}</b>` : '';
    if (r.price == null) return `<div class="cl-renew is-off"><b>Sin renovaciones (${r.used}/${CL_RENEW_PRICES.length})</b><small>se restablecen en <b data-renew="${r.resetAt}">${clFmt(r.resetAt - Date.now())}</b></small></div>`;
    if (!empty) return `<div class="cl-renew is-off"><b>Llamar a 3 clientes · $${r.price}</b><small>atiende o despide a todos para renovar</small><small>renovaciones ${r.used}/${CL_RENEW_PRICES.length}${timer}</small></div>`;
    const wallet = getInventoryData().wallet;
    return `<button type="button" class="cl-renew${wallet < r.price ? ' is-poor' : ''}"><b>Llamar a 3 clientes</b><em>$${r.price}</em><small>renovaciones ${r.used}/${CL_RENEW_PRICES.length}${timer}</small></button>`;
}
async function clRenew() {
    const st0 = clLoad();
    const r = clRenewInfo(st0);
    if (r.price == null || st0.list.length) return renderClients();
    if (getInventoryData().wallet < r.price) { showToast(`Te faltan $${(r.price - getInventoryData().wallet).toFixed(2)} para llamar a más clientes`, 'warning', 3000); return; }
    const ok = await pvAsk({ k: 'Ventanilla', title: '¿Llamar a 3 clientes?', text: `Cuesta $${r.price}. Te quedarán ${r.left - 1} renovación${r.left - 1 === 1 ? '' : 'es'}${r.resetAt ? '' : ' y empezará la cuenta de 30 minutos para recuperarlas'}.`, ok: `Llamar · $${r.price}`, cancel: 'No' });
    if (!ok) return;
    const st = clLoad();
    const ri = clRenewInfo(st);
    if (ri.price == null || st.list.length) return renderClients();
    const d = getInventoryData();
    if (d.wallet < ri.price) return renderClients();
    d.wallet -= ri.price;
    saveInventoryData(d);
    const now = Date.now();
    let n = 0;
    for (let i = 0; i < 3; i++) { const c = clMake(st, now); if (c) { st.list.push(c); n++; } }
    st.renew.used++;
    if (!st.renew.resetAt) st.renew.resetAt = now + CL_RENEW_WINDOW;
    clSave(st);
    refreshUI();
    clBadge(st);
    if (n) doorBell();
    renderClients();
}

function renderTablon(st) {
    const pool = getShopCardPool();
    const list = [...st.list].sort((a, b) => a.expiresAt - b.expiresAt);
    let body;
    if (pool.length < 10 && !list.length) {
        body = `<div class="cl-empty"><b>Aún no viene nadie</b><span>Abre algunos sobres primero: los clientes preguntan por cartas de las colecciones que conoces.</span></div>`;
    } else if (!list.length) {
        body = `<div class="cl-empty"><b>No hay nadie en la ventanilla</b><span>Próximo cliente en <b data-next="${st.nextAt}">${clFmt(st.nextAt - Date.now())}</b></span>${clRenewHtml(st, true)}</div>`;
    } else {
        body = `<div class="cl-board">${list.map((c, i) => {
            const pay = clPrice(c);
            return `<article class="cl-note" style="--rot:${[-1, 1, -.5, .8, -1.2, .6][i % 6]}deg">
                <span class="cl-tape" aria-hidden="true"></span>
                <div class="cl-note-top">${clFace(c)}<div class="cl-who"><b>${shopEsc(c.name)}</b><span>${shopEsc(c.job)}</span></div><span class="cl-time" data-exp="${c.expiresAt}">⏱ ${clFmt(c.expiresAt - Date.now())}</span></div>
                <div class="cl-note-mid"><div><span class="cl-k">${c.kind === 'compra' ? 'Busca' : 'Vende'}</span><b>${shopEsc(c.card.name)}</b>${c.card.set?.name ? `<small class="cl-set">${shopEsc(c.card.set.name)}</small>` : ''}</div>${clTag(c)}</div>
                <div class="cl-note-pay"><span>${c.kind === 'compra' ? 'Paga' : 'Pide'} <b class="${c.kind === 'vende' && c.multi > 1 ? 'bad' : 'good'}">${clPctTxt(c)}</b></span><span class="cl-hand ${c.kind === 'vende' && c.multi > 1 ? 'bad' : ''}">$${pay.toFixed(2)}</span></div>
                <button type="button" class="cl-attend" data-id="${c.id}">Atender</button>
            </article>`;
        }).join('')}</div>`;
    }
    clientsScreen.innerHTML = `
      <div class="cl-wrap">
        <div class="cl-head">
          <div><span class="cl-kicker">${list.length ? `Clientes esperando · ${list.length}` : 'Sin clientes ahora mismo'}</span><h2 class="cl-title">La Ventanilla</h2></div>
          ${clFameHtml(st)}
        </div>
        ${body}
        ${list.length ? `<p class="cl-foot">${list.length >= clMax(st) || !st.nextAt ? `Ventanilla llena · caben ${clMax(st)} a la vez` : `Próximo cliente en <b data-next="${st.nextAt}">${clFmt(st.nextAt - Date.now())}</b> · caben ${clMax(st)} a la vez`}</p><div class="cl-foot-renew">${clRenewHtml(st, false)}</div>` : ''}
      </div>`;
    clientsScreen.querySelector('button.cl-renew')?.addEventListener('click', clRenew);
    clientsScreen.querySelectorAll('.cl-attend').forEach(b => b.onclick = () => { clView = { mode: 'ventanilla', id: b.dataset.id, flash: null }; renderClients(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
}

function renderVentanilla(st) {
    const c = st.list.find(x => x.id === clView.id);
    if (!c) { clView.mode = 'tablon'; return renderTablon(st); }
    const others = st.list.filter(x => x.id !== c.id).sort((a, b) => a.expiresAt - b.expiresAt);
    const price = clPrice(c);
    const q = clOwned(c.card.id);
    const qFree = clSellable(c.card.id);
    const lockedOnly = q > 0 && qFree <= 0;   // la tienes, pero la única copia está bloqueada
    const wallet = getInventoryData().wallet;
    const isBuy = c.kind === 'compra';
    const checking = !c.verified;
    const canDo = !checking && (isBuy ? qFree > 0 : wallet >= price);
    const diff = isBuy ? price - c.market : c.market - price;
    const flash = clView.flash;
    const speech = flash?.text || clLine(c);
    const rows = isBuy
        ? `<div class="tr-row"><span>Valor de mercado</span><b>$${c.market.toFixed(2)}</b></div>
           <div class="tr-row ${c.pct < -0.004 ? 'bad' : 'good'}"><span>Te ofrece</span><b>${clPctTxt(c)}</b></div>
           <div class="tr-row ${diff >= -0.004 ? 'good' : 'bad'}"><span>${diff >= -0.004 ? 'Ganas sobre mercado' : 'Pierdes sobre mercado'}</span><b>${diff >= -0.004 ? '+' : '−'}$${Math.abs(diff).toFixed(2)}</b></div>`
        : `<div class="tr-row"><span>Valor de mercado</span><b>$${c.market.toFixed(2)}</b></div>
           <div class="tr-row ${c.multi > 1 ? 'bad' : 'good'}"><span>Pide</span><b>${clPctTxt(c)}</b></div>
           <div class="tr-row ${diff >= 0 ? 'good' : 'bad'}"><span>${diff >= 0 ? 'Ahorras' : 'Pagas de más'}</span><b>$${Math.abs(diff).toFixed(2)}</b></div>
           <div class="tr-row ${wallet < price ? 'bad' : ''}"><span>${wallet < price ? 'Te faltan' : 'Tu caja tras pagar'}</span><b>$${Math.abs(wallet - price).toFixed(2)}</b></div>`;
    const noLabel = isBuy && q <= 0 ? 'No la tengo, lo siento' : !isBuy && wallet < price ? 'No tengo dinero suficiente, lo siento' : 'No, gracias';
    const mainLabel = checking ? 'Consultando precio…' : isBuy ? (lockedOnly ? '🔒 Carta bloqueada' : q > 0 ? 'Vender' : 'No la tienes') : (wallet >= price ? 'Comprar' : 'Caja insuficiente');
    clientsScreen.innerHTML = `
      <div class="cl-wrap cl-v">
        <div class="cl-head">
          <button type="button" class="cl-back">← Tablón</button>
          ${clFameHtml(st)}
        </div>
        <div class="cl-v-main">
          <div class="cl-window">
            <div class="cl-glass">
              <div class="cl-sign"><span class="cl-dot"></span>Ventanilla · abierto</div>
              <div class="cl-person ${flash?.mood ? 'is-' + flash.mood : ''}">${clFace(c, 'cl-face-big')}</div>
              <div class="cl-speech">${speech}</div>
            </div>
            <div class="cl-counter"><div class="cl-name"><b>${shopEsc(c.name)}</b><span>${shopEsc(c.job)}</span></div></div>
          </div>
          <div class="tr-deal-wrap is-open cl-deal-wrap">
            <div class="tr-string-long"></div>
            <div class="tr-deal cl-deal is-swing">
              <span class="tr-hole"></span>
              <div class="tr-deal-head"><span>${isBuy ? 'Encargo · compra' : 'Oferta · venta'}</span><small data-exp="${c.expiresAt}">⏱ ${clFmt(c.expiresAt - Date.now())}</small></div>
              <div class="tr-deal-card">
                <button type="button" class="tr-deal-img" aria-label="Ver ${shopEsc(c.card.name)} en grande"><img src="${c.card.images?.small || ''}" alt=""><span class="tr-zoom" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg></span></button>
                <div><b>${shopEsc(c.card.name)}</b><span>${shopEsc(c.card.rarity || '')}${c.card.set?.name ? ' · ' + shopEsc(c.card.set.name) : ''}</span>${clTag(c)}</div>
              </div>
              ${rows}
              <div class="tr-pay"><span>${isBuy ? 'Te paga' : 'Pagas'}</span><b class="${!isBuy && c.multi > 1 ? 'bad' : 'good'}">$${price.toFixed(2)}</b></div>
              ${isBuy && lockedOnly ? '<p class="cl-locked">La tienes bloqueada en el álbum. Desbloquéala en su ficha si quieres vendérsela.</p>' : ''}
              <div class="cl-actions">
                <button type="button" class="tr-deal-btn cl-do" ${canDo ? '' : 'disabled'}>${mainLabel}</button>
                <button type="button" class="cl-haggle" ${c.haggled || checking ? 'disabled' : ''}>${c.haggled ? 'Ya has regateado' : `Regatear ${isBuy ? '+' : '−'}${Math.round((CL_STEP[c.pers] || 0.12) * 100)} %`}</button>
              </div>
              <button type="button" class="cl-no">${noLabel}</button>
            </div>
          </div>
        </div>
        ${others.length ? `<div class="cl-queue"><span class="cl-k">En cola · ${others.length}</span><div class="cl-queue-list">${others.map(o => `
            <button type="button" class="cl-q" data-id="${o.id}">${clFace(o, 'cl-face-sm')}<span class="cl-q-t"><span class="cl-q-top"><b>${shopEsc(o.name)}</b><small data-exp="${o.expiresAt}">⏱ ${clFmt(o.expiresAt - Date.now())}</small></span><span class="cl-q-k ${o.kind}">${o.kind === 'compra' ? 'quiere comprar' : 'viene a vender'}</span></span></button>`).join('')}</div></div>` : ''}
      </div>`;

    const $ = s => clientsScreen.querySelector(s);
    $('.cl-back').onclick = () => { clView = { mode: 'tablon', id: null }; renderClients(); };
    $('.tr-deal-img').onclick = () => openZoom(c.card, c.market, false);
    clientsScreen.querySelectorAll('.cl-q').forEach(b => b.onclick = () => { clView = { mode: 'ventanilla', id: b.dataset.id, flash: null }; renderClients(); });
    $('.cl-no').onclick = () => clFinish(c.id, { xp: famePen(isBuy && qFree <= 0 ? 'noLaTengo' : 'rechazar'), text: isBuy && q <= 0 ? 'Vaya… pues lo buscaré en otro sitio.' : !isBuy && wallet < price ? 'Vaya… otra vez será, entonces.' : '¡Otra vez será!', mood: 'meh' });
    $('.cl-do').onclick = () => clDeal(c.id);
    $('.cl-haggle').onclick = () => clHaggle(c.id);
}

// ══════════ 2.0 · Q · Atender en el mostrador ══════════
// Los clientes esperan en cola en la puerta. Al atender a uno se planta delante del mostrador y lo que trae
// va al tapete. Se regatea con un papelito (tu oferta) que le deslizas: 3 intentos y una vela de paciencia.
var atState = { id: null, offer: null, timer: null };
var AT_FLEX = { facil: [0.12, 0.22], normal: [0.06, 0.14], duro: [0.02, 0.08] };   // cuánto está dispuesto a ceder
function atStep(p) { return p < 5 ? 0.25 : p < 20 ? 1 : p < 100 ? 5 : p < 500 ? 10 : 50; }
function atRound(v) { return Math.max(0.01, Math.round(v * 100) / 100); }
function atQueue(st) { return [...st.list].sort((a, b) => a.expiresAt - b.expiresAt); }
// Vela: lo que le queda de paciencia (0–1)
function atPatience(c) { const tot = Math.max(1, c.expiresAt - c.arrivedAt); return Math.max(0, Math.min(1, (c.expiresAt - Date.now()) / tot)); }
function openAttend(id = null) {
    if (!homeVisible()) showHome();
    clProbeSprites();
    document.querySelector('.at-ov')?.remove();
    const ov = mkEl('div', 'at-ov');
    document.body.appendChild(ov);
    atState.id = id; atState.offer = null;
    const onKey = e => { if (e.key === 'Escape') closeAttend(); };
    document.addEventListener('keydown', onKey);
    ov._onKey = onKey;
    try { ov.animate([{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'ease-out' }); } catch (_) {}
    if (clLoad().list.some(c => !c.verified)) setTimeout(clVerify, 0);
    renderAttend();
    clearInterval(atState.timer);
    atState.timer = setInterval(() => {
        const o = document.querySelector('.at-ov');
        if (!o) { clearInterval(atState.timer); atState.timer = null; return; }
        if (o.classList.contains('at-busy')) return;
        const st = clLoad(), c = st.list.find(x => x.id === atState.id);
        if (atState.id && !c) { renderAttend(); return; }   // se fue por impaciencia
        if (c) { const f = atPatience(c); const v = o.querySelector('.at-candle'); if (v) v.style.setProperty('--h', f.toFixed(3)); if (c.expiresAt <= Date.now()) { clTick(true); renderAttend(); } }
        const nx = o.querySelector('[data-next]'); if (nx) { const left = +nx.dataset.next - Date.now(); nx.textContent = clFmt(left); if (left <= 0) { clTick(false); renderAttend(); } }
    }, 1000);
}
function closeAttend() {
    const ov = document.querySelector('.at-ov');
    if (!ov) return;
    document.removeEventListener('keydown', ov._onKey);
    clearInterval(atState.timer); atState.timer = null;
    ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).onfinish = () => ov.remove();
    try { if (homeVisible()) renderHome(); } catch (_) {}
}
function renderAttend() {
    const ov = document.querySelector('.at-ov');
    if (!ov) return;
    const st = clTick(true);
    const q = atQueue(st);
    let c = q.find(x => x.id === atState.id);
    if (!c) { c = q[0] || null; atState.id = c?.id || null; atState.offer = null; }
    const close = '<button type="button" class="at-close">← Tu tienda</button>';
    if (!c) {
        const pool = getShopCardPool();
        ov.innerHTML = `<div class="at-room">${close}
          <div class="at-wall"><div class="at-empty"><b>No hay nadie en la puerta</b>
            <span>${pool.length < 10 ? 'Abre algunos sobres primero: los clientes preguntan por cartas de las colecciones que conoces.' : `Próximo cliente en <b data-next="${st.nextAt}">${clFmt(st.nextAt - Date.now())}</b>`}</span>
            ${pool.length >= 10 ? clRenewHtml(st, true) : ''}</div>
            ${atDoorHtml([], st)}</div>
          <div class="at-bench"></div></div>`;
        ov.querySelector('.at-close').onclick = closeAttend;
        ov.querySelector('button.cl-renew')?.addEventListener('click', async () => { await clRenew(); renderAttend(); });
        return;
    }
    const isBuy = c.kind === 'compra';              // compra = el cliente te compra a ti
    const theirs = atRound(clPrice(c));
    if (atState.offer == null) atState.offer = atRound(isBuy ? theirs + atStep(theirs) : Math.max(0.01, theirs - atStep(theirs)));
    const offer = atState.offer;
    const tries = c.tries || 0, left = 3 - tries;
    const own = clOwned(c.card.id), free = clSellable(c.card.id);
    const wallet = getInventoryData().wallet;
    const checking = !c.verified;
    const canTheirs = !checking && (isBuy ? free > 0 : wallet >= theirs);
    const canOffer = !checking && left > 0 && (isBuy ? free > 0 : wallet >= offer);
    const say = c.say || clLine(c);
    const after = isBuy ? wallet + theirs : wallet - theirs;
    const noTxt = isBuy && free <= 0 ? (own > 0 ? 'la tengo bloqueada' : 'no la tengo') : 'no me interesa';
    const hurry = ((c.life0 || (c.expiresAt - c.arrivedAt))) < 35 * 60000;
    const others = q.filter(x => x.id !== c.id);
    ov.innerHTML = `<div class="at-room">${close}
      <div class="at-wall">
        <div class="at-say"><span class="at-say-t">${say}</span><small>— ${shopEsc(c.name)}${c.job ? ', ' + shopEsc(c.job) : ''}</small></div>
        <div class="at-person ${c.mood ? 'is-' + c.mood : ''}">${clFace(c, 'at-face')}</div>
        <div class="at-candle-w" title="Paciencia: se gasta con el tiempo y con cada oferta que rechaza">
          <span class="at-candle" style="--h:${atPatience(c).toFixed(3)}"><i></i></span><b>paciencia</b>
          <small>${left} ${left === 1 ? 'intento' : 'intentos'} de regateo${hurry ? ' · tiene prisa ⏳' : ''}</small>
        </div>
        ${atDoorHtml(others, st)}
      </div>
      <div class="at-bench">
        <div class="at-cash"><span>Cuentas</span><b>${money2(wallet)}</b><small>si aceptas: ${money2(after)}</small></div>
        <div class="at-mat">
          <button type="button" class="at-card" aria-label="Ver ${shopEsc(c.card.name)} en grande"><img src="${escapeHtml(c.card.images?.small || '')}" alt=""></button>
          <div class="at-label"><b>${shopEsc(c.card.name)}</b><small>${shopEsc([c.card.set?.name, c.card.rarity].filter(Boolean).join(' · '))}</small>
            <span>mercado ${checking ? '…' : money2(c.market)}</span>
            <span class="at-want">${isBuy ? 'te paga' : 'te pide'} <b>${money2(theirs)}</b></span>
            ${isBuy ? `<em class="${free > 0 ? '' : 'is-bad'}">${own > 0 ? `tienes ${own}${free < own ? ` · ${free} libre${free === 1 ? '' : 's'}` : ''}` : 'no la tienes'}</em>` : `<em class="${own > 0 ? 'is-have' : 'is-new'}">${own > 0 ? `ya tienes ${own} ${own === 1 ? 'copia' : 'copias'} en el álbum` : '★ no la tienes · sería nueva'}</em>`}</div>
          <div class="at-slip">
            <span class="at-slip-k">tu ${isBuy ? 'precio' : 'oferta'}</span>
            <label class="at-slip-v">$<input type="number" inputmode="decimal" min="0.01" step="0.01" value="${offer.toFixed(2)}" aria-label="Tu oferta en dólares" ${canOffer || !checking ? '' : 'disabled'}></label>
            <span class="at-slip-b"><button type="button" data-d="-1">−${atStep(theirs)}</button><button type="button" data-d="1">+${atStep(theirs)}</button></span>
            <small>${isBuy ? 'pídele más' : 'ofrécele menos'} y deslízale el papel</small>
          </div>
        </div>
        <div class="at-acts">
          <button type="button" class="at-offer" ${canOffer ? '' : 'disabled'}>${checking ? 'consultando precio…' : left <= 0 ? 'sin intentos' : `${isBuy ? 'Pedir' : 'Ofrecer'} ${money2(offer)}`}</button>
          <button type="button" class="at-take" ${canTheirs ? '' : 'disabled'}>${isBuy ? `vender por sus ${money2(theirs)}` : wallet >= theirs ? `aceptar sus ${money2(theirs)}` : 'no te llega la caja'}</button>
          <button type="button" class="at-no">${noTxt} <small class="at-pen">−${Math.abs(famePen(isBuy && free <= 0 ? 'noLaTengo' : 'rechazar'))} fama</small></button>
          <p class="at-help">${isBuy ? 'Si aceptas, la carta sale de tu álbum.' : 'Si cerráis trato, la carta va a tu álbum.'} Cada oferta rechazada gasta paciencia; al tercer «no» se va enfadado (−${Math.abs(famePen('seVa'))} fama) y si le ofendes, peor (−${Math.abs(famePen('ofendido'))}).</p>
        </div>
      </div></div>`;
    const $ = sel => ov.querySelector(sel);
    $('.at-close').onclick = closeAttend;
    $('.at-card').onclick = () => openZoom(c.card, c.market, false);
    const inp = $('.at-slip input');
    const setOffer = v => { atState.offer = atRound(v); inp.value = atState.offer.toFixed(2); const b = $('.at-offer'); if (b && left > 0 && !checking) { b.textContent = `${isBuy ? 'Pedir' : 'Ofrecer'} ${money2(atState.offer)}`; b.disabled = !(isBuy ? free > 0 : wallet >= atState.offer); } };
    ov.querySelectorAll('.at-slip-b button').forEach(b => b.onclick = () => setOffer((+inp.value || 0) + (+b.dataset.d) * atStep(theirs)));
    inp.addEventListener('input', () => setOffer(+inp.value || 0.01));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') $('.at-offer').click(); });
    $('.at-offer').onclick = () => atTry(c.id, atState.offer);
    $('.at-take').onclick = () => atClose(c.id, theirs, false);
    $('.at-no').onclick = () => clFinish(c.id, { xp: famePen(isBuy && free <= 0 ? 'noLaTengo' : 'rechazar'), text: isBuy && free <= 0 ? fr('no_la_tienes') : fr('despedida'), mood: 'meh' });
    ov.querySelectorAll('.at-q').forEach(b => b.onclick = () => { atState.id = b.dataset.id; atState.offer = null; renderAttend(); });
    ov.querySelector('button.cl-renew')?.addEventListener('click', async () => { await clRenew(); renderAttend(); });
}
// La puerta con la cola
function atDoorHtml(others, st) {
    const n = others.length, hurry = others[0] && (others[0].expiresAt - Date.now()) < 10 * 60000;
    return `<div class="at-door"><div class="at-glass">${others.slice(0, 3).map(o => `<button type="button" class="at-q" data-id="${o.id}" title="${shopEsc(o.name)} · ${o.kind === 'compra' ? 'quiere comprar' : 'viene a vender'} ${shopEsc(o.card.name)}">${clFace(o, 'at-face-sm')}</button>`).join('') || '<span class="at-nobody">fuera no hay nadie</span>'}</div>
      <b>en la cola: ${n}</b>${n ? `<small>${hurry ? 'el siguiente tiene prisa ⏳' : 'toca uno para atenderle antes'}</small>` : st.nextAt ? `<small>próximo en <span data-next="${st.nextAt}">${clFmt(st.nextAt - Date.now())}</span></small>` : ''}</div>`;
}
// Una frase al azar de js/frases.js, con {oferta}, {precio} y {carta} ya puestos
var FRASES_RESERVA = { rechaza_vende: ['Te lo dejo en {precio}.'], rechaza_compra: ['Te doy {precio}.'], ofendido: ['¿Me estás tomando el pelo?'], se_va: ['¡Pues me voy a otra tienda!'], acepta: ['Vale, trato.'], gracias_compra: ['¡Gracias!'], gracias_vende: ['¡Trato hecho!'], despedida: ['¡Otra vez será!'], no_la_tienes: ['Vaya… pues lo buscaré en otro sitio.'] };
function fr(key, v = {}) {
    let list = null;
    try { list = FRASES?.[key]; } catch (_) {}
    if (!Array.isArray(list) || !list.length) list = FRASES_RESERVA[key] || [''];
    return String(clPick(list)).replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m);
}
// Le deslizas el papel: ¿acepta, contraoferta o se va?
function atTry(id, offer) {
    const st = clLoad(), c = st.list.find(x => x.id === id);
    if (!c) return renderAttend();
    const isBuy = c.kind === 'compra';
    const theirs = clPrice(c);
    // Ofrecer lo mismo o mejor que lo que pide es aceptar su precio
    if (isBuy ? offer <= theirs : offer >= theirs) return atClose(id, atRound(theirs), false);
    if (c.flex == null) c.flex = clRand(...(AT_FLEX[c.pers] || AT_FLEX.normal));
    if (c.base0 == null) c.base0 = theirs;          // su tope sale del primer precio, no se mueve
    const limit = isBuy ? c.base0 * (1 + c.flex) : c.base0 * (1 - c.flex);
    const ok = isBuy ? offer <= limit : offer >= limit;
    if (ok) { c.sayDone = fr('acepta'); clSave(st); try { achEvent('haggleWon'); } catch (_) {} return atClose(id, offer, true); }
    // ¿Cómo de lejos está tu número de lo que aguanta? Muy lejos = se ofende
    const gap = Math.abs(offer - limit) / Math.max(0.01, theirs);
    const insult = gap > 0.25;
    c.tries = (c.tries || 0) + (insult ? 2 : 1);
    if (c.tries >= 3 || gap > 0.6) {
        clSave(st);
        try { achEvent('angry'); } catch (_) {}
        clFinish(id, { xp: famePen(gap > 0.6 ? 'ofendido' : 'seVa'), text: gap > 0.6 ? `${fr('ofendido', { oferta: money2(offer), precio: money2(theirs), carta: c.card.name })} ${fr('se_va')}` : fr('se_va'), mood: 'angry', lost: true });
        return;
    }
    // Contraoferta: se acerca un poco a tu número (menos si le has ofendido) y pierde paciencia
    let meet = theirs + (offer - theirs) * (insult ? clRand(0.08, 0.18) : clRand(0.25, 0.45));
    meet = isBuy ? Math.min(meet, limit * 0.985) : Math.max(meet, limit * 1.015);
    if (isBuy) c.pct = Math.max(c.pct, meet / c.market - 1); else c.multi = Math.min(c.multi, meet / c.market);
    if (!c.life0) c.life0 = c.expiresAt - c.arrivedAt;
    c.expiresAt = Date.now() + (c.expiresAt - Date.now()) * (insult ? 0.4 : 0.7);
    const vars = { oferta: money2(offer), precio: money2(clPrice(c)), carta: c.card.name };
    c.say = insult ? fr('ofendido', vars) : fr(isBuy ? 'rechaza_compra' : 'rechaza_vende', vars);
    // Si la frase no dice su precio, se lo añadimos para que sepas por dónde va
    if (!c.say.includes(vars.precio)) c.say += ` (${isBuy ? 'te da' : 'pide'} ${vars.precio})`;
    c.mood = insult ? 'angry' : 'meh';
    clSave(st);
    atState.offer = null;
    sfx.play('flip');
    renderAttend();
    const sl = document.querySelector('.at-slip'); if (sl) sl.animate([{ transform: 'translateX(-40px) rotate(-6deg)', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'ease-out' });
}
// Trato hecho al precio acordado
function atClose(id, price, haggled) {
    const st = clLoad(), c = st.list.find(x => x.id === id);
    if (!c) return renderAttend();
    if (c.kind === 'compra') c.pct = price / c.market - 1; else c.multi = price / c.market;
    if (haggled) c.haggled = true;
    clSave(st);
    const ov = document.querySelector('.at-ov');
    const mat = ov?.querySelector('.at-mat');
    if (mat) { mat.insertAdjacentHTML('beforeend', '<span class="at-stamp">TRATO HECHO</span>'); }
    clDeal(id);
}

// Cerrar trato
function clDeal(id) {
    const st = clLoad();
    const c = st.list.find(x => x.id === id);
    if (!c) return renderClients();
    const price = clPrice(c);
    if (c.kind === 'compra') {
        if (clOwned(c.card.id) <= 0) { showToast('No tienes esa carta en el álbum', 'warning'); return; }
        if (clSellable(c.card.id) <= 0) { showToast('🔒 Esa carta está bloqueada en tu álbum: desbloquéala para vendérsela', 'warning', 3500); return; }
        sellCard(c.card.id, price, 1);
        try { achEvent('client', { kind: 'compra', name: c.name, haggled: !!c.haggled, long: (c.expiresAt - c.arrivedAt) > 61 * 60000 }); } catch (_) {}
        showToast(`${price >= 0 ? '+' : ''}$${price.toFixed(2)} — ${c.name} se lleva ${c.card.name}`, 'gold', 3500);
        clFinish(id, { xp: 10 + Math.round(c.pct * 20), served: true, text: c.sayDone || fr('gracias_compra'), mood: 'happy' });
    } else {
        const inv = getInventoryData();
        if (inv.wallet < price) { showToast(`Caja insuficiente: necesitas $${price.toFixed(2)}`, 'warning'); return; }
        inv.wallet -= price;
        saveInventoryData(inv);
        addCardToInventory(c.card.id, c.market);
        try { achEvent('client', { kind: 'venta', name: c.name, ratio: c.market > 0 ? price / c.market : null }); } catch (_) {}
        showToast(`«${c.card.name}» guardada en el álbum`, 'success', 3500);
        clFinish(id, { xp: 8, served: true, text: c.sayDone || fr('gracias_vende'), mood: 'happy' });
    }
    sfx.play('hit');
    refreshUI();
}
// Regatear: una vez por cliente; si sale mal, se va
function clHaggle(id) {
    const st = clLoad();
    const c = st.list.find(x => x.id === id);
    if (!c || c.haggled) return;
    c.haggled = true;
    const ok = Math.random() < (CL_HAGGLE[c.pers] || 0.5);
    if (ok) {
        const step = CL_STEP[c.pers] || 0.12;
        if (c.kind === 'compra') c.pct += step; else c.multi = Math.max(0.4, c.multi - step);
        clSave(st);
        try { achEvent('haggleWon'); } catch (_) {}
        clView.flash = { text: clPick(['Vaaale… trato.', 'Está bien, tú ganas.', 'Hmm… de acuerdo.']), mood: 'happy' };
        renderClients();
        const d = clientsScreen.querySelector('.cl-deal');
        if (d) d.insertAdjacentHTML('beforeend', '<span class="tr-done cl-ok">Aceptado</span>');
        setTimeout(() => clientsScreen.querySelector('.cl-ok')?.remove(), 1100);
    } else {
        clSave(st);
        try { achEvent('angry'); } catch (_) {}
        clFinish(id, { xp: famePen('seVa'), text: clPick(['¡Pues me voy a otra tienda!', '¿Tú estás de broma? Adiós.', 'Así no hay manera…']), mood: 'angry', lost: true });
    }
}
// El cliente se va (con su frase) y se pasa al siguiente o al tablón
function clFinish(id, { xp = 0, served = false, lost = false, text = '', mood = '' } = {}) {
    const st = clLoad();
    const c = st.list.find(x => x.id === id);
    if (!c) return renderClients();
    const xp0 = st.xp || 0;
    st.xp = Math.max(0, xp0 + xp);
    try { fameFx(st.xp - xp0, xp0, st.xp, document.querySelector('.at-ov .at-person') || document.querySelector('.cl-person')); } catch (_) {}
    if (served) st.served++;
    if (lost) st.lost++;
    st.list = st.list.filter(x => x.id !== id);
    clSave(st);
    clBadge(st);
    const at = document.querySelector('.at-ov');
    if (at) {
        at.classList.add('at-busy');
        at.querySelectorAll('.at-acts button, .at-slip button, .at-slip input').forEach(b => b.disabled = true);
        const sp = at.querySelector('.at-say-t'); if (sp && text) sp.textContent = text;
        at.querySelector('.at-person')?.classList.add('is-' + (mood || 'meh'), 'is-leaving');
        setTimeout(() => { if (!at.isConnected) return; at.classList.remove('at-busy'); atState.id = null; atState.offer = null; renderAttend(); try { if (homeVisible()) renderHome(); } catch (_) {} }, 1500);
        return;
    }
    const sp = clientsScreen.querySelector('.cl-speech');
    const person = clientsScreen.querySelector('.cl-person');
    clientsScreen.querySelector('.cl-v')?.classList.add('cl-busy');
    clientsScreen.querySelectorAll('.cl-deal button').forEach(b => b.disabled = true);
    if (sp && text) sp.textContent = text;
    if (person) person.classList.add('is-' + (mood || 'meh'), 'is-leaving');
    setTimeout(() => {
        const next = clLoad().list.sort((a, b) => a.expiresAt - b.expiresAt)[0];
        clView = next ? { mode: 'ventanilla', id: next.id, flash: null } : { mode: 'tablon', id: null };
        renderClients();
    }, 1300);
}

clTick(true);
setInterval(() => clTick(false), 30000);

// Corrección única de precios guardados: cartas que se guardaron con un precio de Cardmarket mal
// enlazado (p. ej. una común de 151 a 115 €). Se comparan con TCGdex y se bajan si estaban infladas.
async function fixSavedPrices() {
    const KEY = 'pokesim_px_fix_v1';
    try { if (localStorage.getItem(KEY)) return; } catch (_) { return; }
    const cards = new Map();
    Object.keys(localStorage).forEach(k => {
        if (!k.startsWith('set_cache_')) return;
        try { (JSON.parse(localStorage.getItem(k)) || []).forEach(c => { if (c?.id) cards.set(c.id, c); }); } catch (_) {}
    });
    const data = getInventoryData();
    const ids = new Set();
    Object.entries(data.owned_cards || {}).forEach(([id, it]) => { if ((it?.lastPrice || 0) >= 3 && cards.has(id)) ids.add(id); });
    (data.psa_cards || []).forEach(sl => { if ((sl?.basePrice || 0) >= 3 && cards.has(sl.cardId)) ids.add(sl.cardId); });
    const fixes = new Map();
    const list = [...ids];
    let i = 0, failed = 0;
    const worker = async () => {
        while (i < list.length) {
            const id = list[i++];
            try {
                const px = await fetchTcgdexPrice(cards.get(id), { force: true });
                if (px > 0) fixes.set(id, px); else if (px == null) failed++;
            } catch (_) { failed++; }
        }
    };
    await Promise.all(Array.from({ length: Math.min(3, list.length) }, worker));
    const inflated = (old, px) => old > px * 3 && old - px > 2;
    const d = getInventoryData();
    let n = 0;
    fixes.forEach((px, id) => {
        const it = d.owned_cards?.[id];
        if (it && inflated(it.lastPrice || 0, px)) { it.lastPrice = px; n++; }
        (d.psa_cards || []).forEach(sl => { if (sl.cardId === id && inflated(sl.basePrice || 0, px)) { sl.basePrice = px; n++; } });
    });
    if (n) { saveInventoryData(d); refreshUI(); showToast(`Precios revisados: ${n} carta${n !== 1 ? 's' : ''} tenía${n !== 1 ? 'n' : ''} un precio inflado y se ha${n !== 1 ? 'n' : ''} corregido`, 'info', 6000); }
    // Si casi todo falló por red, se vuelve a intentar en la próxima visita
    if (!list.length || failed < list.length / 2) { try { localStorage.setItem(KEY, String(Date.now())); } catch (_) {} }
}
setTimeout(() => { fixSavedPrices().catch(e => console.warn('fixSavedPrices', e)); }, 6000);

// Libro de logros
// ── Aviso de versión nueva ─────────────────────────────────────────────
// En el repo hay un version.json con la última versión y sus notas. Si es más nueva que la
// que tiene abierta el jugador, cae una etiqueta en el centro con las novedades. No se recarga
// nada sola: «Aceptar» la cierra y queda una etiquetita bajo la Caja para volver a leerla.
const verParts = v => String(v || '0').split('.').map(n => parseInt(n, 10) || 0);
function verNewer(a, b) {
    const A = verParts(a), B = verParts(b);
    for (let i = 0; i < Math.max(A.length, B.length); i++) {
        const x = A[i] || 0, y = B[i] || 0;
        if (x !== y) return x > y;
    }
    return false;
}
let updInfo = null;
const updBusy = () => !!document.querySelector('.psa-lab, .psa-belt, .pv-open, .bxc-view, .mo:not(.is-done)');
async function checkForUpdate() {
    if (document.hidden) return;
    try {
        const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json();
        if (!j?.version || !verNewer(j.version, APP_VERSION)) return;
        updInfo = j;
        // Si ya había un aviso (o la etiquetita) de una versión anterior, se cambia por el de la nueva
        const openOv = document.querySelector('.upd-ov');
        if (openOv) { if (openOv.dataset.v !== j.version) { openOv.remove(); showUpdateNotice(); } return; }
        const oldMini = document.querySelector('.upd-mini');
        if (oldMini && oldMini.dataset.v !== j.version) oldMini.remove();
        let seen = null;
        try { seen = sessionStorage.getItem('pv_upd_ok'); } catch (_) {}
        if (seen === j.version) { showUpdateMini(); return; }
        if (updBusy()) { setTimeout(checkForUpdate, 20000); return; }
        showUpdateNotice();
    } catch (_) {}
}
function showUpdateNotice() {
    if (!updInfo || document.querySelector('.upd-ov')) return;
    document.querySelector('.upd-mini')?.remove();
    const ov = document.createElement('div');
    ov.className = 'upd-ov';
    ov.dataset.v = updInfo.version;
    const notes = (updInfo.notes || []).map(n => `<li>${escapeHtml(n)}</li>`).join('');
    ov.innerHTML = `<i class="upd-cord" aria-hidden="true"></i>
        <div class="upd-tag" role="dialog" aria-modal="true" aria-labelledby="upd-t">
            <span class="upd-k">Hay una versión nueva</span>
            <h2 id="upd-t">PokeVault ${escapeHtml(updInfo.version)}</h2>
            <span class="upd-sub">esto es lo nuevo:</span>
            <ul class="upd-list">${notes}</ul>
            <p class="upd-warn"><b>Recarga la página lo antes posible</b> para tener la versión nueva. Tu partida está guardada.</p>
            <p class="upd-how">En el PC pulsa F5 · en el móvil cierra la app y vuelve a abrirla.</p>
            <button type="button" class="upd-all">ver todas las novedades →</button>
            <button type="button" class="upd-ok"><b>ACEPTAR</b><small>ENTENDIDO</small></button>
        </div>`;
    document.body.appendChild(ov);
    const close = () => {
        try { sessionStorage.setItem('pv_upd_ok', updInfo.version); } catch (_) {}
        ov.classList.add('is-out');
        setTimeout(() => ov.remove(), 260);
        showUpdateMini();
        document.removeEventListener('keydown', onKey);
    };
    const onKey = () => {};   // a propósito: solo se cierra con «Aceptar»
    ov.querySelector('.upd-ok').onclick = close;
    ov.querySelector('.upd-all').onclick = () => openChangelog();
    document.addEventListener('keydown', onKey);
    ov.querySelector('.upd-ok').focus();
}
// ── Novedades: historial de versiones (changelog.json) ────────────────
// Solo se descarga al abrirlo. Las 3 versiones más nuevas salen abiertas y el resto plegadas.
async function openChangelog() {
    document.querySelector('.chg-ov')?.remove();
    const ov = document.createElement('div');
    ov.className = 'chg-ov';
    ov.innerHTML = `<div class="chg-sheet" role="dialog" aria-modal="true" aria-labelledby="chg-t">
        <button type="button" class="chg-x" aria-label="Cerrar">✕</button>
        <span class="upd-k">PokeVault</span>
        <h2 id="chg-t">Novedades</h2>
        <span class="upd-sub">todo lo que ha cambiado en cada versión</span>
        <div class="chg-list"><p class="chg-msg">Cargando…</p></div>
    </div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    ov.querySelector('.chg-x').onclick = close;
    const list = ov.querySelector('.chg-list');
    try {
        const r = await fetch(`changelog.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) throw new Error(r.status);
        const log = await r.json();
        const fmt = d => { try { return new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return d || ''; } };
        list.innerHTML = (Array.isArray(log) ? log : []).map((v, i) => `
            <details class="chg-ver${v.version === APP_VERSION ? ' is-mine' : ''}${verNewer(v.version, APP_VERSION) ? ' is-new' : ''}" ${i < 3 ? 'open' : ''}>
                <summary><b>v${escapeHtml(v.version)}</b><span>${escapeHtml(fmt(v.date))}</span>${v.version === APP_VERSION ? '<em>tu versión</em>' : verNewer(v.version, APP_VERSION) ? '<em class="is-new">nueva · recarga</em>' : ''}</summary>
                <ul class="upd-list">${(v.notes || []).map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul>
            </details>`).join('') || '<p class="chg-msg">Aún no hay novedades.</p>';
    } catch (_) {
        list.innerHTML = '<p class="chg-msg">No se han podido cargar las novedades. Prueba otra vez en un rato.</p>';
    }
}
function showUpdateMini() {
    if (!updInfo || document.querySelector('.upd-mini')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'upd-mini';
    b.dataset.v = updInfo.version;
    b.title = 'Ver las novedades';
    b.innerHTML = `v${escapeHtml(updInfo.version)} lista · <u>recarga la página</u>`;
    b.onclick = showUpdateNotice;
    document.body.appendChild(b);
}
setTimeout(checkForUpdate, 6000);
setInterval(checkForUpdate, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });

initLogros({
    getSets: getSetsList,
    fameLevel: () => clLevel(clLoad().xp || 0),
    refresh: () => refreshUI(),
    sfxVol: () => sfxVol(),
    // ¿Hay una revelación en marcha? (el logro espera para no destripar la sorpresa)
    isBusy: () => !!(packSessionActive || packOpenInProgress
        || document.querySelector('.psa-lab:not(.st-reveal), .psa-belt, .auc-ov:not(.liq-ov), .mo:not(.is-done), .bxc-view, .pv-open:not(.pv-can-zoom)')),
});
document.getElementById('logros-btn')?.addEventListener('click', () => openLogros());

// Partida en la nube (cuenta de Google)
initCloud({ toast: showToast, ask: pvAsk });
