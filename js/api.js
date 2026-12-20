import { curateSets, subsetsOf } from './data/pack-prices.js';
import { PRECIOS_FIJOS } from './data/precios-fijos.js';
// 1.94 · Precio fijo revisado a mano (js/data/precios-fijos.js): manda sobre todo lo demás
export function fixedPrice(cardId) { const v = PRECIOS_FIJOS[cardId]; return v > 0 ? v : null; }
// js/api.js

const API_KEY = '87c51e43d0ad030821add2c09bc0768628d9747e94c04ce419eea3d2a4741532'; 
const BASE_URL = 'https://api.pokemontcg.io/v2';

// ── Caché en memoria (dura mientras la pestaña está abierta) ──────────────
// Evita llamadas repetidas a la API cuando múltiples usuarios o funciones
// piden la misma lista de sets en la misma sesión.
let _setsMemoryCache = null;
let _setsMemoryCacheTime = 0;
const SETS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos en memoria

// Caché en localStorage (persiste entre sesiones, dura 24h)
const SETS_LS_KEY     = 'pokesim_sets_cache';
const SETS_LS_TTL_MS  = 24 * 60 * 60 * 1000; // 24 horas

// Lista de colecciones que ve el juego: solo las que se vendían en sobres
// (las subcolecciones van dentro de su madre)
export async function fetchAllSets() {
    const raw = await fetchAllSetsRaw();
    return Array.isArray(raw) ? curateSets(raw) : raw;
}

// 1.93.3 · Las colecciones de promos (no se vendían en sobres: fuera de la tienda, pero el
// proveedor sí las consigue)
export async function fetchPromoSets() {
    const raw = await fetchAllSetsRaw();
    if (!Array.isArray(raw)) return [];
    return raw.filter(s => /promo/i.test(String(s?.name || '')) || ['np', 'basep'].includes(s?.id));
}

async function fetchAllSetsRaw() {
    // 1. Memoria: la más rápida, sin parseo
    const now = Date.now();
    if (_setsMemoryCache && (now - _setsMemoryCacheTime) < SETS_CACHE_TTL_MS) {
        console.log("API: Sets desde caché en memoria.");
        return _setsMemoryCache;
    }

    // 2. localStorage: evita la llamada de red entre sesiones
    try {
        const ls = localStorage.getItem(SETS_LS_KEY);
        if (ls) {
            const { ts, data } = JSON.parse(ls);
            if ((now - ts) < SETS_LS_TTL_MS) {
                console.log("API: Sets desde caché localStorage.");
                _setsMemoryCache     = data;
                _setsMemoryCacheTime = now;
                return data;
            }
        }
    } catch (_) {}

    // 3. Red: solo si los cachés están vacíos o caducados
    console.log("API: Solicitando lista de sets a la red...");
    try {
        // pokemontcg.io falla a ratos (500 / respuestas vacías): reintentamos varias veces
        const data = await fetchJsonWithRetry(`${BASE_URL}/sets?orderBy=-releaseDate&pageSize=250`,
            { headers: PTCG_HEADERS, timeoutMs: 30000, retries: 6 });
        const sets = Array.isArray(data?.data) ? data.data : [];
        if (sets.length === 0) throw new Error('La API devolvió la lista de colecciones vacía');

        // Guardar en ambos cachés
        _setsMemoryCache     = sets;
        _setsMemoryCacheTime = now;
        try {
            localStorage.setItem(SETS_LS_KEY, JSON.stringify({ ts: now, data: sets }));
        } catch (_) {}

        return sets;
    } catch (error) {
        console.error("API Error (Sets):", error);
        // Si la red falla, intentar devolver el localStorage aunque esté caducado
        try {
            const ls = localStorage.getItem(SETS_LS_KEY);
            if (ls) return JSON.parse(ls).data;
        } catch (_) {}
        return null;
    }
}

// ═══════════════════════════════════════════════════════════════════════
//  Utilidades de red
// ═══════════════════════════════════════════════════════════════════════
const CARDS_PAGE_SIZE   = 250;
const CARDS_TIMEOUT_MS  = 60000;   // pokemontcg.io es lento con sets grandes
const CARDS_RETRIES     = 8;   // la API falla a ratos (alguna colección necesitó 8 intentos)
const SET_CACHE_TTL_MS  = 24 * 60 * 60 * 1000;
const SET_TS_PREFIX     = 'pokesim_ts_';
// Solo los campos que usa la web: la respuesta pesa mucho menos y llega antes
const CARD_FIELDS       = 'id,name,rarity,number,images,set,cardmarket,tcgplayer';
const PTCG_HEADERS      = { 'X-Api-Key': API_KEY };

const _sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function fetchJsonWithRetry(url, { headers = {}, timeoutMs = CARDS_TIMEOUT_MS, retries = CARDS_RETRIES } = {}) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
        const ctrl  = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch(url, { headers, signal: ctrl.signal });
            clearTimeout(timer);
            if (res.ok) return await res.json();

            const err = new Error(`La API respondió con error ${res.status}`);
            err.status = res.status;
            // Un 4xx (salvo 429) no se arregla reintentando
            if (res.status < 500 && res.status !== 429) { err.noRetry = true; throw err; }
            lastErr = err;
        } catch (e) {
            clearTimeout(timer);
            if (e.noRetry) throw e;
            lastErr = e.name === 'AbortError'
                ? new Error('La API tardó demasiado en responder')
                : new Error('No se pudo conectar con la API');
        }
        if (attempt < retries) await _sleep(Math.min(600 * (attempt + 1), 3000));
    }
    throw lastErr;
}

// ═══════════════════════════════════════════════════════════════════════
//  Cartas de un set (pokemontcg.io)
//  · Pagina, con timeout y reintentos.
//  · NUNCA cachea una respuesta vacía.
//  · El caché lleva fecha en una clave aparte (fuera del prefijo set_cache_ para
//    no romper "Ver más valiosas" ni el Mercado Negro, que leen set_cache_*).
//  · Si la red falla pero hay caché antiguo, se usa ese caché.
//  · Si falla de verdad, lanza un Error con el motivo.
// ═══════════════════════════════════════════════════════════════════════
function readSetCache(setId) {
    try {
        const raw = localStorage.getItem(`set_cache_${setId}`);
        if (!raw) return null;
        const cards = JSON.parse(raw);
        if (!Array.isArray(cards) || cards.length === 0) return null; // vacío = no válido
        const ts = parseInt(localStorage.getItem(SET_TS_PREFIX + setId) || '0', 10);
        return { cards, fresh: ts > 0 && (Date.now() - ts) < SET_CACHE_TTL_MS };
    } catch (_) {
        return null;
    }
}

function writeSetCache(setId, cards) {
    const key = `set_cache_${setId}`;
    const save = () => {
        localStorage.setItem(key, JSON.stringify(cards));
        localStorage.setItem(SET_TS_PREFIX + setId, String(Date.now()));
    };
    try {
        save();
    } catch (_) {
        // localStorage lleno: borramos los OTROS sets cacheados y reintentamos una vez
        console.warn("LocalStorage lleno, limpiando cachés antiguos...");
        Object.keys(localStorage)
            .filter(k => (k.startsWith('set_cache_') && k !== key) || k.startsWith(SET_TS_PREFIX))
            .forEach(k => localStorage.removeItem(k));
        try { save(); } catch (e) {
            console.warn("No se pudo cachear el set (demasiado grande).", e);
        }
    }
}

// Cartas de una colección + las de sus subcolecciones (Trainer Gallery, Shiny Vault…)
export async function fetchSetData(setId) {
    const main = await fetchSetDataOne(setId);
    const kids = subsetsOf(setId);
    if (!kids.length) return main;
    const extra = await Promise.all(kids.map(k => fetchSetDataOne(k).catch(e => { console.warn(`API: sin subcolección ${k}`, e); return []; })));
    return [...main, ...extra.flat()];
}

async function fetchSetDataOne(setId) {
    console.log(`API: Buscando cartas del set ${setId}...`);

    const cached = readSetCache(setId);
    if (cached && cached.fresh) {
        console.log(`API: Datos de ${setId} recuperados del caché local.`);
        return cached.cards;
    }

    try {
        const all = [];
        let page = 1;
        let total = Infinity;
        let useSelect = true;

        while (all.length < total) {
            const sel = useSelect ? `&select=${CARD_FIELDS}` : '';
            const url = `${BASE_URL}/cards?q=set.id:${encodeURIComponent(setId)}&page=${page}&pageSize=${CARDS_PAGE_SIZE}${sel}`;
            let json;
            try {
                json = await fetchJsonWithRetry(url, { headers: PTCG_HEADERS });
            } catch (e) {
                // Si la API rechaza el parámetro select, repetimos esta página sin él
                if (useSelect && (e.status === 400 || e.status === 422)) { useSelect = false; continue; }
                throw e;
            }
            const batch = Array.isArray(json?.data) ? json.data : [];
            all.push(...batch);
            total = typeof json?.totalCount === 'number' ? json.totalCount : all.length;
            if (batch.length < CARDS_PAGE_SIZE) break; // última página
            page++;
        }

        if (all.length === 0) {
            throw new Error('La API todavía no tiene cartas de esta colección');
        }

        writeSetCache(setId, all);
        return all;

    } catch (error) {
        console.error(`API Error (Cards ${setId}):`, error);
        if (cached) {
            console.warn(`API: usando caché antiguo de ${setId}.`);
            return cached.cards;
        }
        throw error;
    }
}

// Una carta suelta (botón ↻ de precio). Lanza Error si falla.
export async function fetchCardById(cardId) {
    const json = await fetchJsonWithRetry(
        `${BASE_URL}/cards/${encodeURIComponent(cardId)}`,
        // pokemontcg.io falla a menudo a la primera (error 500 al azar): se insiste varias veces
        { headers: PTCG_HEADERS, timeoutMs: 15000, retries: 4 }
    );
    if (!json?.data) throw new Error('La API no devolvió la carta');
    return json.data;
}

// ═══════════════════════════════════════════════════════════════════════
//  Segunda fuente de precios: TCGdex (sin clave, con Cardmarket y TCGplayer)
//  Es la fuente PRINCIPAL de precios (pokemontcg.io tiene precios parados y mal enlazados).
//  Los IDs de set/carta no coinciden entre APIs, así que se empareja el set
//  por nombre (y nº de cartas) y la carta por su número.
// ═══════════════════════════════════════════════════════════════════════
const TCGDEX_BASE         = 'https://api.tcgdex.net/v2/en';
const PX_PREFIX           = 'pokesim_px_';
const PX_TTL_MS           = 3 * 24 * 60 * 60 * 1000;   // TCGdex se actualiza a diario
const PX_MISS_TTL_MS      = 6 * 60 * 60 * 1000;
const TCGDEX_SETS_KEY     = 'pokesim_tcgdex_sets';
const TCGDEX_SETS_TTL_MS  = 7 * 24 * 60 * 60 * 1000;

const isPos = (v) => typeof v === 'number' && v > 0;

export function getCachedExternalPrice(cardId) {
    const fx = fixedPrice(cardId); if (fx) return fx;
    try {
        const raw = localStorage.getItem(PX_PREFIX + cardId);
        if (!raw) return null;
        const { p, ts } = JSON.parse(raw);
        if (isPos(p) && (Date.now() - ts) < PX_TTL_MS) return p;
    } catch (_) {}
    return null;
}

function recentlyMissed(cardId) {
    try {
        const raw = localStorage.getItem(PX_PREFIX + cardId);
        if (!raw) return false;
        const { p, ts } = JSON.parse(raw);
        return p === null && (Date.now() - ts) < PX_MISS_TTL_MS;
    } catch (_) { return false; }
}

function saveExternalPrice(cardId, p) {
    try { localStorage.setItem(PX_PREFIX + cardId, JSON.stringify({ p, ts: Date.now() })); } catch (_) {}
}

const normName = (s) => String(s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

let _tcgdexSetsPromise = null;
function getTcgdexSets() {
    try {
        const raw = localStorage.getItem(TCGDEX_SETS_KEY);
        if (raw) {
            const { ts, data } = JSON.parse(raw);
            if (Array.isArray(data) && data.length && (Date.now() - ts) < TCGDEX_SETS_TTL_MS) {
                return Promise.resolve(data);
            }
        }
    } catch (_) {}
    if (!_tcgdexSetsPromise) {
        _tcgdexSetsPromise = fetchJsonWithRetry(`${TCGDEX_BASE}/sets`, { timeoutMs: 15000, retries: 1 })
            .then(data => {
                const list = Array.isArray(data) ? data : [];
                try { localStorage.setItem(TCGDEX_SETS_KEY, JSON.stringify({ ts: Date.now(), data: list })); } catch (_) {}
                return list;
            })
            .finally(() => { _tcgdexSetsPromise = null; });
    }
    return _tcgdexSetsPromise;
}

// IDs que no se pueden deducir ni por nombre ni por patrón
const TCGDEX_SET_MAP = {
    me55:  '30th',     // 30th Celebration
    me55c: '30th-c',   // 30th Celebration: Classic Collection (TCGdex: "30th Classic Collection")
};

// me2pt5 → me02.5 · sv8pt5 → sv08.5 · me4 → me04 (convención habitual de TCGdex)
function guessTcgdexSetId(ptcgId) {
    const mm = /^([a-z]+)(\d+)(?:pt(\d+))?$/.exec(String(ptcgId || ''));
    if (!mm) return null;
    return `${mm[1]}${mm[2].padStart(2, '0')}${mm[3] ? '.' + mm[3] : ''}`;
}

export function matchTcgdexSet(tcgSets, ptcgSet) {
    if (!ptcgSet) return null;
    const byId = (id) => id ? tcgSets.find(s => s.id === id) || null : null;

    // 1) Mapa manual
    const mapped = byId(TCGDEX_SET_MAP[ptcgSet.id]);
    if (mapped) return mapped;

    // 2) Mismo ID o ID deducido
    const same = byId(ptcgSet.id) || byId(guessTcgdexSetId(ptcgSet.id));
    if (same && (!ptcgSet.name || normName(same.name) === normName(ptcgSet.name))) return same;

    // 3) Por nombre (y nº de cartas si hay varios)
    if (!ptcgSet.name) return same;
    const n = normName(ptcgSet.name);
    let cands = tcgSets.filter(s => normName(s.name) === n);
    if (cands.length === 0) {
        cands = tcgSets.filter(s => {
            const m = normName(s.name);
            return m.length > 3 && n.length > 3 && (m.includes(n) || n.includes(m));
        });
    }
    if (cands.length > 1 && ptcgSet.printedTotal) {
        const byCount = cands.filter(s => s.cardCount?.official === ptcgSet.printedTotal);
        if (byCount.length) cands = byCount;
    }
    return cands[0] || same || null;
}

function localIdVariants(number) {
    const n = String(number).trim();
    const out = [n];
    if (/^\d+$/.test(n)) {
        const stripped = n.replace(/^0+/, '') || '0';
        out.push(stripped, stripped.padStart(3, '0'));
    }
    return [...new Set(out)];
}

// Lista de cartas de un set de TCGdex ({id, localId, name}), con caché de 7 días
const TCGDEX_SETCARDS_PREFIX = 'pokesim_tcgdex_set_';
const _tcgdexSetCardsPromises = new Map();
function getTcgdexSetCards(tcgdexSetId) {
    const key = TCGDEX_SETCARDS_PREFIX + tcgdexSetId;
    try {
        const raw = localStorage.getItem(key);
        if (raw) {
            const { ts, data } = JSON.parse(raw);
            if (Array.isArray(data) && data.length && (Date.now() - ts) < TCGDEX_SETS_TTL_MS) return Promise.resolve(data);
        }
    } catch (_) {}
    if (!_tcgdexSetCardsPromises.has(tcgdexSetId)) {
        const p = fetchJsonWithRetry(`${TCGDEX_BASE}/sets/${encodeURIComponent(tcgdexSetId)}`, { timeoutMs: 15000, retries: 2 })
            .then(json => {
                const list = (json?.cards || []).map(c => ({ id: c.id, localId: String(c.localId), name: c.name }));
                try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data: list })); } catch (_) {}
                return list;
            })
            .finally(() => _tcgdexSetCardsPromises.delete(tcgdexSetId));
        _tcgdexSetCardsPromises.set(tcgdexSetId, p);
    }
    return _tcgdexSetCardsPromises.get(tcgdexSetId);
}

// Empareja una carta de pokemontcg.io con su carta de TCGdex.
// Número + nombre → nombre → nombre parecido (p. ej. "Palkia LV.X" ↔ "Palkia") → número.
// El nombre es clave en colecciones de reimpresiones (Classic Collection), donde los números no coinciden.
export function matchTcgdexCard(setCards, card) {
    if (!Array.isArray(setCards) || !card) return null;
    const nums  = card.number != null ? localIdVariants(card.number) : [];
    const nName = normName(card.name);
    const byNum = (c) => nums.includes(c.localId);
    const sameName = (c) => normName(c.name) === nName;

    let hit = setCards.find(c => byNum(c) && sameName(c));
    if (hit) return hit;

    hit = setCards.find(sameName);
    if (hit) return hit;

    if (nName.length >= 3) {
        const similar = setCards
            .filter(c => { const cn = normName(c.name); return cn.length >= 3 && (nName.startsWith(cn) || cn.startsWith(nName)); })
            .sort((a, b) => normName(b.name).length - normName(a.name).length);
        if (similar.length) return similar.find(byNum) || similar[0];
    }

    return setCards.find(byNum) || null;
}

export function pickTcgdexPrice(pricing) {
    const cm = pricing?.cardmarket;
    if (cm) {
        // La versión normal (la que sale en el sobre) manda; la holo solo si no hay normal
        const p = [cm.trend, cm.avg30, cm.avg, cm['trend-holo'], cm['avg30-holo'], cm['avg-holo'], cm.low, cm['low-holo']].find(isPos) || null;
        if (p) return { price: p, source: 'cardmarket' };
    }
    const tp = pricing?.tcgplayer;
    if (tp) {
        const vals = [];
        Object.values(tp).forEach(v => {
            if (v && typeof v === 'object') {
                const m = isPos(v.marketPrice) ? v.marketPrice : (isPos(v.midPrice) ? v.midPrice : null);
                if (m) vals.push(m);
            }
        });
        if (vals.length) return { price: Math.max(...vals), source: 'tcgplayer' };
    }
    return null;
}

// Devuelve el precio (número) o null. Si lo encuentra lo deja en caché 7 días.
export async function fetchTcgdexPrice(card, { force = false } = {}) {
    { const fx = card?.id ? fixedPrice(card.id) : null; if (fx) return fx; }
    if (!card?.id || !card.set) return null;
    if (!force && recentlyMissed(card.id)) return null;
    try {
        const sets   = await getTcgdexSets();
        const target = matchTcgdexSet(sets, card.set);
        if (!target) { saveExternalPrice(card.id, null); return null; }

        const setCards = await getTcgdexSetCards(target.id);
        const match    = matchTcgdexCard(setCards, card);
        if (!match) { saveExternalPrice(card.id, null); return null; }

        const json  = await fetchJsonWithRetry(`${TCGDEX_BASE}/cards/${encodeURIComponent(match.id)}`, { timeoutMs: 10000, retries: 2 });
        const found = pickTcgdexPrice(json?.pricing);
        saveExternalPrice(card.id, found ? found.price : null);
        return found ? found.price : null;
    } catch (e) {
        console.warn(`TCGdex: no se pudo obtener precio de ${card.id}:`, e.message);
        return null; // fallo de red: no marcamos "miss" para poder reintentar
    }
}

// ═══════════════════════════════════════════════════════════════════════
//  Resolución de precio de una carta
//  Orden: TCGdex (caché) → pokemontcg.io con control de sentido común
//         → estimación por rareza (marcada como estimada)
// ═══════════════════════════════════════════════════════════════════════
// Cartas "secretas" con número sin dígitos (p. ej. Mew R/G/B de 30th Celebration)
// que pokemontcg.io etiqueta como "Common" aunque valen cientos o miles.
export function isSpecialNumberCard(card) {
    return /^[A-Za-z]+$/.test(String(card?.number ?? '').trim());
}

export function estimateByRarity(rarity, card = null) {
    if (card && isSpecialNumberCard(card)) return 100.00;   // especial: nunca 0.10
    if (!rarity) return 0.50;                       // sin rareza: prudente, NO 0.10
    const r = rarity.toLowerCase();
    if (r.includes('hyper') || r.includes('secret'))                           return 50.00;
    if (r.includes('special illustration') || r.includes('special ill'))       return 80.00;
    if (r.includes('futuristic') || r.includes('rgb'))                         return 30.00;
    if (r.includes('illustration rare'))                                       return 25.00;
    if (r.includes('ultra') || r.includes('vmax') || (r.includes('rare') && r.includes('ex'))) return 15.00;
    if (r.includes('double rare'))                                             return 3.00;
    if (r.includes('rare holo') || r.includes('rare v'))                       return 5.00;
    if (r.includes('rare'))                                                    return 1.50;
    if (r.includes('uncommon'))                                                return 0.25;
    if (r.includes('common'))                                                  return 0.10;
    return 3.00;                                    // rareza nueva/desconocida
}

// Precio de TCGplayer de pokemontcg.io: la versión normal/holo del sobre, no la más cara
function ptcgTcgPrice(tcg) {
    const pick = v => (v && typeof v === 'object') ? (isPos(v.market) ? v.market : (isPos(v.mid) ? v.mid : null)) : null;
    for (const k of ['normal', 'holofoil', 'unlimitedHolofoil', '1stEditionHolofoil', 'unlimited', '1stEdition']) {
        const p = pick(tcg?.[k]); if (p) return p;
    }
    const vals = Object.values(tcg || {}).map(pick).filter(Boolean);
    return vals.length ? Math.min(...vals) : null;
}
const isLowRarity = r => /^(common|uncommon)$/i.test(String(r || '').trim());

// Orden: 1) TCGdex (fuente principal: identifica la carta por colección y número, se actualiza a diario)
//        2) pokemontcg.io (Cardmarket / TCGplayer) con control de sentido común
//        3) estimación por rareza (marcada como estimada para que se busque en TCGdex)
const isModernSet = c => /^(sm|swsh|sv|rsv|zsv|me|pgo|cel25|det1)/.test(String(c?.set?.id || c?.id || ''));
const isPlainRare = c => /^(rare|rare holo|double rare|rare holo (ex|gx|v)|common|uncommon)$/i.test(String(c?.rarity || '').trim());
const isSecretNumber = c => { const n = parseInt(c?.number, 10), pt = c?.set?.printedTotal || 0; return pt > 0 && n > pt; };

export function resolveCardPrice(card) {
    { const fx = card?.id ? fixedPrice(card.id) : null; if (fx) return { price: fx, source: 'fijo', estimated: false }; }
    const ext = card?.id ? getCachedExternalPrice(card.id) : null;
    if (ext) return { price: ext, source: 'tcgdex', estimated: false };

    const cm  = card?.cardmarket?.prices || {};
    const cmP = [cm.trendPrice, cm.averageSellPrice, cm.avg30, cm.avg7, cm.avg1, cm.lowPrice].find(isPos) || null;
    const tcP = ptcgTcgPrice(card?.tcgplayer?.prices);

    let price = null, source = null;
    if (cmP && tcP) {
        // Si las dos fuentes no se parecen en nada (p. ej. 115 € frente a 0,29 $), una está
        // enlazada a otro producto: nos quedamos con la más baja
        const hi = Math.max(cmP, tcP), lo = Math.min(cmP, tcP);
        if (hi / lo > 4 && hi - lo > 2) { price = lo; source = 'checked'; }
        else { price = cmP; source = 'cardmarket'; }
    } else if (cmP || tcP) {
        price = cmP || tcP; source = cmP ? 'cardmarket' : 'tcgplayer';
        // Una común a precio de joya con una sola fuente es sospechosa: se trata como estimada
        if (price > 15 && isLowRarity(card?.rarity) && !isSpecialNumberCard(card)) {
            return { price: estimateByRarity(card?.rarity, card), source: 'suspicious', estimated: true };
        }
    }
    // Carta moderna normal (Rara, Holo o Double Rare, sin número secreto) a más de $60:
    // la API la tiene enlazada a otra versión (p. ej. Zekrom ex de Black Bolt a $603)
    if (price > 60 && isModernSet(card) && isPlainRare(card) && !isSecretNumber(card)) {
        return { price: estimateByRarity(card?.rarity, card), source: 'suspicious', estimated: true };
    }
    if (price) return { price, source, estimated: false };

    return { price: estimateByRarity(card?.rarity, card), source: 'estimate', estimated: true };
}

export function getBestPrice(card) {
    return resolveCardPrice(card).price;
}

// Consulta la segunda fuente para las cartas sin precio real (en paralelo, con tope de tiempo).
// Nunca lanza: si algo falla, se queda con la estimación.
export async function ensurePrices(cards, { maxMs = 10000, concurrency = 6 } = {}) {
    try {
        const seen = new Set();
        const pending = (cards || []).filter(c => {
            if (!c || seen.has(c.id)) return false;
            seen.add(c.id);
            // TCGdex es la fuente principal: se pide para toda carta que no lo tenga reciente
            return !getCachedExternalPrice(c.id) && !recentlyMissed(c.id);
        });
        if (pending.length === 0) return;

        let i = 0;
        const worker = async () => {
            while (i < pending.length) await fetchTcgdexPrice(pending[i++]);
        };
        const workers = Array.from({ length: Math.min(concurrency, pending.length) }, worker);
        await Promise.race([Promise.all(workers), _sleep(maxMs)]);
    } catch (e) {
        console.warn('ensurePrices:', e);
    }
}

// ═══════════════════════════════════════════════════════════════════════
//  Comprobación de precios EN EL MOMENTO de abrir el sobre
//  Pide a pokemontcg.io el precio actual SOLO de las cartas que han tocado
//  (1 petición por cada 25 cartas) y lo mete en esas cartas. Así no dependemos
//  del precio que venía en el caché del set (hasta 24 h de antigüedad).
//  Nunca lanza: si falla o tarda, se usan los precios que ya tenían.
// ═══════════════════════════════════════════════════════════════════════
const PRICE_REFRESH_TTL_MS = 30 * 60 * 1000;   // no repetir la consulta de una misma carta en 30 min
const PRICE_REFRESH_CHUNK  = 25;

export async function refreshCardPrices(cards, { timeoutMs = 6000 } = {}) {
    try {
        const now = Date.now();
        const byId = new Map();
        (cards || []).forEach(c => {
            if (c?.id && !byId.has(c.id) && !(c._pricesCheckedAt && now - c._pricesCheckedAt < PRICE_REFRESH_TTL_MS)) {
                byId.set(c.id, c);
            }
        });
        if (byId.size === 0) return 0;

        const ids = [...byId.keys()];
        const chunks = [];
        for (let i = 0; i < ids.length; i += PRICE_REFRESH_CHUNK) chunks.push(ids.slice(i, i + PRICE_REFRESH_CHUNK));

        let updated = 0;
        const run = async (chunk) => {
            const q = chunk.map(id => `id:"${id}"`).join(' OR ');
            const url = `${BASE_URL}/cards?q=${encodeURIComponent(q)}&pageSize=${PRICE_REFRESH_CHUNK}&select=id,cardmarket,tcgplayer`;
            try {
                const json = await fetchJsonWithRetry(url, { headers: PTCG_HEADERS, timeoutMs, retries: 3 });
                (json?.data || []).forEach(fresh => {
                    const card = byId.get(fresh.id);
                    if (!card) return;
                    // Solo sobrescribimos lo que la API haya devuelto de verdad
                    if (fresh.cardmarket) card.cardmarket = fresh.cardmarket;
                    if (fresh.tcgplayer)  card.tcgplayer  = fresh.tcgplayer;
                    card._pricesCheckedAt = Date.now();
                    updated++;
                });
            } catch (e) {
                console.warn('Precios: no se pudo comprobar este lote, se usan los guardados:', e.message);
            }
        };
        await Promise.all(chunks.map(run));
        return updated;
    } catch (e) {
        console.warn('refreshCardPrices:', e);
        return 0;
    }
}
