// data/pack-prices.js

// ═══════════════════════════════════════════════════════════════════
//  PRECIO DE LOS SOBRES
// ═══════════════════════════════════════════════════════════════════
// PACK_EV = valor medio de un sobre ($), simulando 4.000 sobres por colección con el
// propio generatePack del juego y los precios de mercado (TCGplayer / Cardmarket con
// control de sentido común). Simulado el 10/12/2026. Precio del sobre = PACK_EV ÷ 0,75:
// de media el jugador recupera el 75 % de lo que paga.
export const PACK_RTP = 0.75;
const PACK_MIN = 1;
export const PACK_EV = {
    // Mega Evolution
    "me6": 2.96,            // Delta Reign (2026) · 10 cartas
    "me55": 2.68,           // 30th Celebration (2026) · 10 cartas
    "me5": 2.85,            // Pitch Black (2026) · 10 cartas
    "me4": 2.89,            // Chaos Rising (2026) · 10 cartas
    "me3": 2.9,             // Perfect Order (2026) · 10 cartas
    "me2pt5": 2.87,         // Ascended Heroes (2026) · 10 cartas
    "me2": 6.89,            // Phantasmal Flames (2025) · 10 cartas
    "me1": 5.51,            // Mega Evolution (2025) · 10 cartas
    // Scarlet & Violet
    "rsv10pt5": 8.86,       // White Flare (2025) · 10 cartas
    "zsv10pt5": 9.93,       // Black Bolt (2025) · 10 cartas
    "sv10": 4.53,           // Destined Rivals (2025) · 10 cartas
    "sv9": 3.38,            // Journey Together (2025) · 10 cartas
    "sv8pt5": 5.04,         // Prismatic Evolutions (2025) · 10 cartas
    "sv8": 3.72,            // Surging Sparks (2024) · 10 cartas
    "sv7": 4.09,            // Stellar Crown (2024) · 10 cartas
    "sv6pt5": 5.02,         // Shrouded Fable (2024) · 10 cartas
    "sv6": 5.02,            // Twilight Masquerade (2024) · 10 cartas
    "sv5": 4.68,            // Temporal Forces (2024) · 10 cartas
    "sv4pt5": 4.9,          // Paldean Fates (2024) · 10 cartas
    "sv4": 3.57,            // Paradox Rift (2023) · 10 cartas
    "sv3pt5": 8.74,         // 151 (2023) · 10 cartas
    "sv3": 3.68,            // Obsidian Flames (2023) · 10 cartas
    "sv2": 5.06,            // Paldea Evolved (2023) · 10 cartas
    "sv1": 3.24,            // Scarlet & Violet (2023) · 10 cartas
    // Sword & Shield
    "swsh12pt5": 10.98,     // Crown Zenith (2023) · 10 cartas
    "swsh12": 6.04,         // Silver Tempest (2022) · 10 cartas
    "swsh11": 6.17,         // Lost Origin (2022) · 10 cartas
    "pgo": 5.75,            // Pokémon GO (2022) · 10 cartas
    "swsh10": 3.95,         // Astral Radiance (2022) · 10 cartas
    "swsh9": 5,             // Brilliant Stars (2022) · 10 cartas
    "swsh8": 4.02,          // Fusion Strike (2021) · 10 cartas
    "cel25": 10.35,         // Celebrations (2021) · 4 cartas
    "swsh7": 7.52,          // Evolving Skies (2021) · 10 cartas
    "swsh6": 3.6,           // Chilling Reign (2021) · 10 cartas
    "swsh5": 3.43,          // Battle Styles (2021) · 10 cartas
    "swsh45": 2.86,         // Shining Fates (2021) · 10 cartas
    "swsh4": 2.63,          // Vivid Voltage (2020) · 10 cartas
    "swsh35": 4.08,         // Champion's Path (2020) · 10 cartas
    "swsh3": 2.1,           // Darkness Ablaze (2020) · 10 cartas
    "swsh2": 2.92,          // Rebel Clash (2020) · 10 cartas
    "swsh1": 3.1,           // Sword & Shield (2020) · 10 cartas
    // Sun & Moon
    "sm12": 20.39,          // Cosmic Eclipse (2019) · 10 cartas
    "sm115": 16.11,         // Hidden Fates (2019) · 10 cartas
    "sm11": 15.13,          // Unified Minds (2019) · 10 cartas
    "sm10": 16.63,          // Unbroken Bonds (2019) · 10 cartas
    "det1": 16.26,          // Detective Pikachu (2019) · 4 cartas
    "sm9": 31.66,           // Team Up (2019) · 10 cartas
    "sm8": 11.85,           // Lost Thunder (2018) · 10 cartas
    "sm75": 16.77,          // Dragon Majesty (2018) · 10 cartas
    "sm7": 10.44,           // Celestial Storm (2018) · 10 cartas
    "sm6": 10.39,           // Forbidden Light (2018) · 10 cartas
    "sm5": 10.62,           // Ultra Prism (2018) · 10 cartas
    "sm4": 6.46,            // Crimson Invasion (2017) · 10 cartas
    "sm35": 18.44,          // Shining Legends (2017) · 10 cartas
    "sm3": 7.51,            // Burning Shadows (2017) · 10 cartas
    "sm2": 7.24,            // Guardians Rising (2017) · 10 cartas
    "sm1": 4.22,            // Sun & Moon (2017) · 10 cartas
    // XY
    "xy12": 12.69,          // Evolutions (2016) · 10 cartas
    "xy11": 5.4,            // Steam Siege (2016) · 10 cartas
    "xy10": 11.18,          // Fates Collide (2016) · 10 cartas
    "g1": 34.47,            // Generations (2016) · 10 cartas
    "xy9": 12.46,           // BREAKpoint (2016) · 10 cartas
    "xy8": 12.94,           // BREAKthrough (2015) · 10 cartas
    "xy7": 19.68,           // Ancient Origins (2015) · 10 cartas
    "xy6": 19.8,            // Roaring Skies (2015) · 10 cartas
    "dc1": 264.77,          // Double Crisis (2015) · 7 cartas
    "xy5": 15.23,           // Primal Clash (2015) · 10 cartas
    "xy4": 18.75,           // Phantom Forces (2014) · 10 cartas
    "xy3": 13.7,            // Furious Fists (2014) · 10 cartas
    "xy2": 19.24,           // Flashfire (2014) · 10 cartas
    "xy1": 15.82,           // XY (2014) · 10 cartas
    // Black & White
    "bw11": 33.98,          // Legendary Treasures (2013) · 10 cartas
    "bw10": 18.18,          // Plasma Blast (2013) · 10 cartas
    "bw9": 27.78,           // Plasma Freeze (2013) · 10 cartas
    "bw8": 21.68,           // Plasma Storm (2013) · 10 cartas
    "bw7": 21.57,           // Boundaries Crossed (2012) · 10 cartas
    "dv1": 62.37,           // Dragon Vault (2012) · 5 cartas
    "bw6": 19.97,           // Dragons Exalted (2012) · 10 cartas
    "bw5": 21.64,           // Dark Explorers (2012) · 10 cartas
    "bw4": 16.63,           // Next Destinies (2012) · 10 cartas
    "bw3": 12.01,           // Noble Victories (2011) · 10 cartas
    "bw2": 5.99,            // Emerging Powers (2011) · 10 cartas
    "bw1": 14.26,           // Black & White (2011) · 10 cartas
    // HeartGold & SoulSilver
    "col1": 56.66,          // Call of Legends (2011) · 10 cartas
    "hgss4": 19.55,         // HS—Triumphant (2010) · 10 cartas
    "hgss3": 17.15,         // HS—Undaunted (2010) · 10 cartas
    "hgss2": 12.73,         // HS—Unleashed (2010) · 10 cartas
    "hgss1": 22.14,         // HeartGold & SoulSilver (2010) · 10 cartas
    // Platinum
    "pl4": 34.25,           // Arceus (2009) · 10 cartas
    "pl3": 23.11,           // Supreme Victors (2009) · 10 cartas
    "pl2": 20.03,           // Rising Rivals (2009) · 10 cartas
    // POP
    "pop9": 23.47,          // POP Series 9 (2009) · 2 cartas
    // Platinum
    "pl1": 18.27,           // Platinum (2009) · 10 cartas
    // Diamond & Pearl
    "dp7": 26.82,           // Stormfront (2008) · 10 cartas
    // POP
    "pop8": 13.65,          // POP Series 8 (2008) · 2 cartas
    // Diamond & Pearl
    "dp6": 23.02,           // Legends Awakened (2008) · 10 cartas
    "dp5": 26.71,           // Majestic Dawn (2008) · 10 cartas
    // POP
    "pop7": 19.22,          // POP Series 7 (2008) · 2 cartas
    // Diamond & Pearl
    "dp4": 12.68,           // Great Encounters (2008) · 10 cartas
    "dp3": 15.02,           // Secret Wonders (2007) · 10 cartas
    // POP
    "pop6": 9.53,           // POP Series 6 (2007) · 2 cartas
    // Diamond & Pearl
    "dp2": 16.5,            // Mysterious Treasures (2007) · 10 cartas
    "dp1": 20.09,           // Diamond & Pearl (2007) · 10 cartas
    // POP
    "pop5": 351.37,         // POP Series 5 (2007) · 2 cartas
    // EX
    "ex16": 51.08,          // Power Keepers (2007) · 9 cartas
    "ex15": 50.54,          // Dragon Frontiers (2006) · 9 cartas
    // POP
    "pop4": 272.97,         // POP Series 4 (2006) · 2 cartas
    // EX
    "ex14": 49.96,          // Crystal Guardians (2006) · 9 cartas
    "ex13": 68.61,          // Holon Phantoms (2006) · 9 cartas
    // POP
    "pop3": 57.34,          // POP Series 3 (2006) · 2 cartas
    // EX
    "ex12": 50.11,          // Legend Maker (2006) · 9 cartas
    "ex11": 123.63,         // Delta Species (2005) · 9 cartas
    "ex10": 74.69,          // Unseen Forces (2005) · 9 cartas
    // POP
    "pop2": 34.42,          // POP Series 2 (2005) · 2 cartas
    // EX
    "ex9": 44.37,           // Emerald (2005) · 9 cartas
    "ex8": 58.79,           // Deoxys (2005) · 9 cartas
    "ex7": 158.91,          // Team Rocket Returns (2004) · 9 cartas
    // POP
    "pop1": 68.25,          // POP Series 1 (2004) · 2 cartas
    // EX
    "ex6": 75.02,           // FireRed & LeafGreen (2004) · 9 cartas
    "ex5": 42.14,           // Hidden Legends (2004) · 9 cartas
    "ex4": 56.24,           // Team Magma vs Team Aqua (2004) · 9 cartas
    "ex3": 64.64,           // Dragon (2003) · 9 cartas
    "ex2": 57.71,           // Sandstorm (2003) · 9 cartas
    "ex1": 30.36,           // Ruby & Sapphire (2003) · 9 cartas
    // E-Card
    "ecard3": 238.08,       // Skyridge (2003) · 9 cartas
    "ecard2": 155.35,       // Aquapolis (2003) · 9 cartas
    "ecard1": 113.78,       // Expedition Base Set (2002) · 9 cartas
    // Other
    "base6": 53.57,         // Legendary Collection (2002) · 11 cartas
    // Neo
    "neo4": 128.17,         // Neo Destiny (2002) · 11 cartas
    "neo3": 95.85,          // Neo Revelation (2001) · 11 cartas
    "neo2": 53.93,          // Neo Discovery (2001) · 11 cartas
    "neo1": 44.64,          // Neo Genesis (2000) · 11 cartas
    // Gym
    "gym2": 75.45,          // Gym Challenge (2000) · 11 cartas
    "gym1": 50.32,          // Gym Heroes (2000) · 11 cartas
    // Base
    "base5": 54.84,         // Team Rocket (2000) · 11 cartas
    "base4": 32.04,         // Base Set 2 (2000) · 11 cartas
    "base3": 36.44,         // Fossil (1999) · 11 cartas
    "base2": 33.83,         // Jungle (1999) · 11 cartas
    "base1": 56.43,         // Base (1999) · 11 cartas
};

// ═══════════════════════════════════════════════════════════════════
//  CATÁLOGO: solo colecciones que se vendían en SOBRES
// ═══════════════════════════════════════════════════════════════════
// No eran sobres (promos, McDonald's, mazos, blísteres, carpetas…): fuera de la tienda
const NOT_PACKS = new Set([
    'svp', 'swshp', 'smp', 'xyp', 'bwp', 'hsp', 'dpp', 'np', 'basep',          // Black Star Promos
    'mcd11', 'mcd12', 'mcd14', 'mcd15', 'mcd16', 'mcd17', 'mcd18', 'mcd19', 'mcd21', 'mcd22',
    'tk1a', 'tk1b', 'tk2a', 'tk2b',                                            // Trainer Kits (mazos)
    'fut20', 'bp', 'sve', 'ru1', 'si1', 'xy0',
]);
// Subcolecciones que salían DENTRO de los sobres de otra colección (madre)
export const SUBSET_PARENT = {
    swsh9tg: 'swsh9', swsh10tg: 'swsh10', swsh11tg: 'swsh11', swsh12tg: 'swsh12',   // Trainer Gallery
    swsh12pt5gg: 'swsh12pt5',                                                        // Galarian Gallery
    swsh45sv: 'swsh45', sma: 'sm115',                                                // Shiny Vault
    cel25c: 'cel25', me55c: 'me55',                                                  // Classic Collection
};
// Probabilidad (aprox.) de que un sobre de la madre traiga una carta de la subcolección
const SUBSET_CHANCE = { swsh9tg: 0.15, swsh10tg: 0.15, swsh11tg: 0.15, swsh12tg: 0.15, swsh12pt5gg: 0.28, swsh45sv: 0.25, sma: 0.25, cel25c: 0.3, me55c: 0.2 };
export const subsetsOf = parentId => Object.keys(SUBSET_PARENT).filter(k => SUBSET_PARENT[k] === parentId);

// Colección a la que pertenece una carta ("sma-SV12" → "sm115")
export function setOfCardId(id) {
    const s = String(id);
    const raw = s.slice(0, s.lastIndexOf('-'));
    return SUBSET_PARENT[raw] || raw;
}

// Lista de la tienda: quita las que no son sobres y suma a cada madre las cartas de sus subcolecciones
export function curateSets(sets) {
    if (!Array.isArray(sets)) return sets;
    const byId = new Map(sets.map(s => [s.id, s]));
    return sets
        .filter(s => s && !NOT_PACKS.has(s.id) && !SUBSET_PARENT[s.id])
        .map(s => {
            const kids = subsetsOf(s.id).map(k => byId.get(k)).filter(Boolean);
            if (!kids.length) return s;
            return { ...s, total: (s.total || s.printedTotal || 0) + kids.reduce((a, k) => a + (k.total || k.printedTotal || 0), 0) };
        });
}

// ═══════════════════════════════════════════════════════════════════
//  TAMAÑO REAL DEL SOBRE
// ═══════════════════════════════════════════════════════════════════
// Sobres especiales pequeños (todo holo o casi): N cartas distintas
const SMALL_PACKS = { det1: 4, cel25: 4, dc1: 7, dv1: 5, pop1: 2, pop2: 2, pop3: 2, pop4: 2, pop5: 2, pop6: 2, pop7: 2, pop8: 2, pop9: 2 };
// Composición por época: comunes, poco comunes, reverse holo y rara
const ERA_LAYOUT = {
    wotc:   { c: 7, u: 3, rev: 0, r: 1 },   // 11 · Base Set → Neo, Legendary Collection
    ecard:  { c: 5, u: 2, rev: 1, r: 1 },   //  9 · e-Card y EX
    modern: { c: 5, u: 3, rev: 1, r: 1 },   // 10 · Diamante y Perla → Espada y Escudo
    sv:     { c: 4, u: 3, rev: 2, r: 1 },   // 10 · Escarlata y Púrpura, Megaevolución
};
function eraOf(setId) {
    const id = String(setId || '');
    if (/^(base|gym|neo)\d/.test(id)) return 'wotc';
    if (/^(ecard|ex)\d/.test(id)) return 'ecard';
    if (/^(sv|rsv|zsv|me)\d/.test(id)) return 'sv';
    return 'modern';
}
// Cartas que trae un sobre de esa colección
export function packSizeOf(setOrId) {
    const id = typeof setOrId === 'string' ? setOrId : setOrId?.id;
    if (SMALL_PACKS[id]) return SMALL_PACKS[id];
    const L = ERA_LAYOUT[eraOf(id)];
    return L.c + L.u + L.rev + L.r;
}

export function getPackPrice(set) {
    if (!set) return 5.00;
    // Precio = valor medio del sobre ÷ 0,75 (simulado con el propio sistema de sobres del juego)
    const ev = PACK_EV[set.id];
    if (ev) return nicePrice(ev / PACK_RTP);
    // Colección nueva que aún no está en la tabla: precio de sobre moderno
    return 5.50;
}
// Redondeo «de tienda»: de 0,25 en 0,25 hasta $20, dólares enteros hasta $200 y de 5 en 5 por encima
function nicePrice(p) {
    p = Math.max(PACK_MIN, p);
    if (p < 20) return Math.round(p * 4) / 4;
    if (p < 200) return Math.round(p);
    return Math.round(p / 5) * 5;
}

// --- LÓGICA DE GENERACIÓN (tamaño real según la época) ---

// Probabilidad de que un sobre sea un GOD PACK (todas las cartas son "hits")
export const GOD_PACK_CHANCE = 1 / 1000;
// Cartas especiales (Mew R/G/B de 30th Celebration…) en el hueco de rara
export const SPECIAL_CHANCE = 1 / 300;

// Categorías del hueco de rara. `share` = probabilidad aproximada por sobre en un set
// moderno que tenga esa categoría (si el set no la tiene, se reparte entre las que sí).
// "base" (Rara / Promo / otras) se queda con lo que sobra.
const RARE_TIERS = [
    { key: 'hyper',  label: 'Hyper / Secret / Gold',          share: 1 / 120 },
    { key: 'sir',    label: 'Special Illustration Rare',      share: 1 / 60  },
    { key: 'ir',     label: 'Illustration Rare / Galería',    share: 1 / 13  },
    { key: 'ultra',  label: 'Ultra Rare / Full Art',          share: 1 / 15  },
    { key: 'shiny',  label: 'Shiny / Amazing / Radiant / ACE', share: 1 / 20 },
    { key: 'double', label: 'Double Rare (ex, V, GX, EX)',     share: 1 / 6  },
    { key: 'holo',   label: 'Rare Holo',                       share: 1 / 4  },
    { key: 'base',   label: 'Rara',                            share: null   },
];
// Categorías que cuentan como "hit" para un god pack
const HIT_TIERS = ['ir', 'sir', 'ultra', 'hyper', 'double', 'shiny'];
const TOP_TIERS = ['sir', 'hyper'];

export function rareTierOf(rarity) {
    const r = String(rarity || '').toLowerCase();
    if (r.includes('special illustration')) return 'sir';
    if (r.includes('illustration') || r.includes('trainer gallery')) return 'ir';
    if (/hyper|secret|rainbow|gold|\bstar\b|black white/.test(r)) return 'hyper';   // «Black White Rare» = la más rara de Black Bolt / White Flare
    if (/ultra|vmax|vstar|lv\.x|prime|break|legend/.test(r)) return 'ultra';
    if (/shiny|shining|amazing|radiant|ace/.test(r)) return 'shiny';
    if (/double|\bex\b|\bgx\b|\bv\b/.test(r)) return 'double';
    if (r.includes('holo')) return 'holo';
    return 'base';
}

const isSpecial = c => /^[A-Za-z]+$/.test(String(c.number ?? '').trim());
// Carta secreta (número por encima del total impreso) mal etiquetada como «Rare»/«Common»
// en la API: p. ej. el Victini Black White Rare de White Flare sale como «Rare».
// Se trata como Hyper/Secret, que es lo que es.
export function isMislabeledSecret(c) {
    const n = parseInt(c?.number, 10), pt = c?.set?.printedTotal || 0;
    if (!(pt > 0 && n > pt)) return false;
    const t = rareTierOf(c.rarity);
    return t === 'base' || t === 'holo' || !/rare/i.test(String(c.rarity || ''));
}
const tierOfCard = c => (isMislabeledSecret(c) ? 'hyper' : rareTierOf(c.rarity));
const lower = c => String(c?.rarity || '').toLowerCase();

function classify(allCards, currentSetId) {
    const setCards = allCards.filter(c => c && (c.set?.id === currentSetId || c.id.startsWith(currentSetId + '-')));
    const specials = setCards.filter(isSpecial);
    const normalCards = setCards.filter(c => !isSpecial(c));
    const secret = c => isMislabeledSecret(c);
    const commons = normalCards.filter(c => !secret(c) && lower(c).includes('common') && !lower(c).includes('uncommon'));
    const uncommons = normalCards.filter(c => !secret(c) && lower(c).includes('uncommon'));
    const rares = normalCards.filter(c => {
        if (secret(c)) return true;
        const r = lower(c);
        return r.includes('rare') || r.includes('promo') || r.includes('special') || r.includes('illustration')
            || r.includes('ex') || r.includes('vmax') || r.includes('star');
    });
    // Raras agrupadas por categoría
    const byTier = {};
    rares.forEach(c => { const t = tierOfCard(c); (byTier[t] = byTier[t] || []).push(c); });
    // Cartas de sus subcolecciones (Trainer Gallery, Shiny Vault…): van aparte
    const kids = subsetsOf(currentSetId);
    const subsetCards = kids.length ? allCards.filter(c => c && kids.includes(c.set?.id || String(c.id).slice(0, String(c.id).lastIndexOf('-')))) : [];
    return { setCards, specials, commons, uncommons, rares, byTier, subsetCards };
}

// Probabilidad real de cada categoría en ESTE set (normalizada a lo que existe)
function tierWeights(byTier) {
    const present = RARE_TIERS.filter(t => byTier[t.key]?.length);
    if (!present.length) return [];
    let fixed = present.filter(t => t.share != null);
    let used = fixed.reduce((a, t) => a + t.share, 0);
    const hasBase = present.some(t => t.share == null);
    let out;
    if (hasBase && used < 0.95) {
        out = present.map(t => ({ ...t, p: t.share != null ? t.share : 1 - used }));
    } else {
        // Sin raras "base" (sets todo holo/premium): se reparten proporcionalmente
        const total = present.reduce((a, t) => a + (t.share ?? 0.5), 0);
        out = present.map(t => ({ ...t, p: (t.share ?? 0.5) / total }));
    }
    return out;
}

function pickWeighted(weights) {
    let x = Math.random();
    for (const w of weights) { if ((x -= w.p) <= 0) return w; }
    return weights[weights.length - 1];
}
const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];

// Tabla de probabilidades para enseñarla en la tienda
export function getPackOdds(allCards, currentSetId) {
    const { specials, byTier, commons, rares } = classify(allCards || [], currentSetId);
    const rows = tierWeights(byTier).map(t => ({ label: t.label, key: t.key, count: byTier[t.key].length, p: t.p * (specials.length ? 1 - SPECIAL_CHANCE : 1) }));
    if (specials.length) rows.unshift({ label: 'Carta especial', key: 'special', count: specials.length, p: SPECIAL_CHANCE });
    const hits = HIT_TIERS.reduce((a, k) => a + (byTier[k]?.length || 0), 0);
    const godPack = commons.length && rares.length && hits >= 4 ? GOD_PACK_CHANCE : 0;
    return { rows, godPack };
}

export function generatePack(allCards, currentSetId) {
    const pack = [];
    const { setCards, specials, commons, uncommons, rares, byTier, subsetCards } = classify(allCards, currentSetId);
    const size = packSizeOf(currentSetId);
    // Carta de subcolección (Shiny Vault, Trainer Gallery…) según su probabilidad
    const subsetHit = () => {
        if (!subsetCards.length) return null;
        const kid = subsetsOf(currentSetId).find(k => Math.random() < (SUBSET_CHANCE[k] || 0));
        if (!kid) return null;
        const pool = subsetCards.filter(c => (c.set?.id || '') === kid || String(c.id).startsWith(kid + '-'));
        return pool.length ? pickOne(pool) : null;
    };

    // Sobres especiales pequeños (Celebrations, Detective Pikachu, POP…) o colecciones sin
    // comunes/raras: N cartas distintas de la colección
    if (SMALL_PACKS[currentSetId] || commons.length < 1 || rares.length < 1) {
        const out = [...setCards].sort(() => 0.5 - Math.random()).slice(0, size);
        const sub = subsetHit();
        if (sub && out.length) out[out.length - 1] = sub;
        return out.sort(() => 0.5 - Math.random());
    }
    const L = ERA_LAYOUT[eraOf(currentSetId)];

    // ── GOD PACK: las 11 cartas son hits (IR, SIR, ex, Ultra…) ──
    const hitPool = HIT_TIERS.flatMap(k => byTier[k] || []);
    if (hitPool.length >= 4 && Math.random() < GOD_PACK_CHANCE) {
        const topPool = TOP_TIERS.flatMap(k => byTier[k] || []);
        const midPool = hitPool.filter(c => !topPool.includes(c));
        const fill = midPool.length ? midPool : hitPool;
        for (let i = 0; i < size - 2; i++) pack.push(pickOne(fill));
        for (let i = 0; i < 2; i++) {
            if (specials.length && Math.random() < 0.1) pack.push(pickOne(specials));
            else pack.push(pickOne(topPool.length ? topPool : hitPool));
        }
        const god = pack.sort(() => 0.5 - Math.random());
        god.isGodPack = true;
        return god;
    }

    // Rellenamos el sobre con la composición real de su época (comunes, poco comunes, reverse)
    for (let i = 0; i < L.c; i++) pack.push(pickOne(commons));
    // Sets nuevos (p. ej. todo holo) pueden no tener "Uncommon": usamos las comunes en su lugar.
    const uncommonPool = uncommons.length > 0 ? uncommons : commons;
    for (let i = 0; i < L.u; i++) pack.push(pickOne(uncommonPool));
    // Reverse holo: cualquier carta normal de la colección (en la madre, a veces una de su subcolección)
    const revPool = [...commons, ...uncommons, ...(byTier.base || []), ...(byTier.holo || [])];
    let sub = subsetHit();
    for (let i = 0; i < L.rev; i++) {
        if (sub) { pack.push(sub); sub = null; continue; }
        pack.push(pickOne(revPool.length ? revPool : commons));
    }
    // Sin hueco de reverse (época Wizards): la carta de subcolección sustituye a una común
    if (sub) pack[0] = sub;

    // Hueco de rara: especial (1/300) o rara según la probabilidad de su categoría
    if (specials.length > 0 && Math.random() < SPECIAL_CHANCE) {
        pack.push(pickOne(specials));
    } else {
        const tier = pickWeighted(tierWeights(byTier));
        pack.push(pickOne(byTier[tier.key]));
    }

    return pack.sort(() => 0.5 - Math.random());
}

// ═══════════════════════════════════════════════════════════════════
//  BOOSTER BOX (36 sobres, 15 % de descuento, hits garantizados)
// ═══════════════════════════════════════════════════════════════════
export const BOX_PACKS = 36;
export const BOX_DISCOUNT = 0.15;

// Colecciones especiales que en la realidad no se vendían en booster box
const NO_BOX_IDS = new Set(['sv3pt5', 'sv4pt5', 'sv6pt5', 'sv8pt5', 'rsv10pt5', 'zsv10pt5', 'me2pt5', 'me55', 'swsh12pt5', 'swsh45', 'swsh35', 'cel25', 'pgo', 'sm115', 'sm35', 'sm75', 'g1', 'dc1', 'dv1', 'det1']);
const NO_BOX_RE = /promo|mcdonald|trainer kit|futsal|best of game|pop series|rumble|southern islands|energies|trainer gallery|galarian gallery|shiny vault|classic collection|celebrations|hidden fates|shining fates|champion'?s path|crown zenith|paldean fates|prismatic evolutions|^151$|pok[eé]mon go|dragon vault|generations|detective pikachu|shining legends|dragon majesty|double crisis|kalos starter|radiant collection|black star|wizards/i;

export function boxAvailable(set) {
    if (!set) return false;
    if (NO_BOX_IDS.has(set.id) || /^pop\d/.test(set.id || '')) return false;
    if (NO_BOX_RE.test(String(set.name || ''))) return false;
    const total = set.total || set.printedTotal || 0;
    return total >= 60;
}

export function getBoxPrice(set) {
    return Math.round(getPackPrice(set) * BOX_PACKS * (1 - BOX_DISCOUNT) * 100) / 100;
}

// Categoría de una carta para las garantías ('special' = Mew R/G/B…; null = común/poco común)
export function cardTier(c) {
    if (!c) return null;
    if (isSpecial(c)) return 'special';
    const r = lower(c);
    if (isMislabeledSecret(c)) return 'hyper';
    if ((r.includes('common') || r.includes('uncommon')) && !r.includes('rare')) return null;
    return rareTierOf(c.rarity);
}
const TIER_RANK = { base: 1, holo: 2, double: 3, shiny: 4, ultra: 5, ir: 6, sir: 7, hyper: 8, special: 9 };

// Qué garantiza la caja según las rarezas que tiene la colección
export function getBoxGuarantees(allCards, currentSetId) {
    const { byTier, specials } = classify(allCards || [], currentSetId);
    const has = k => (byTier[k]?.length || 0) > 0;
    const g = [];
    if (has('ir') || has('sir')) {
        g.push({ key: 'ir', label: 'Illustration Rare o mejor', tiers: ['ir', 'sir', 'hyper', 'special'], min: 4 });
        if (has('sir') || has('hyper')) g.push({ key: 'top', label: 'Special Illustration Rare / Hyper', tiers: ['sir', 'hyper', 'special'], min: 1 });
    } else if (has('ultra') || has('hyper') || has('double')) {
        if (has('ultra')) g.push({ key: 'ultra', label: 'Ultra Rare / Full Art o mejor', tiers: ['ultra', 'hyper', 'special'], min: 3 });
        else g.push({ key: 'double', label: 'Double Rare o mejor', tiers: ['double', 'ultra', 'shiny', 'hyper', 'special'], min: 6 });
        if (has('hyper')) g.push({ key: 'top', label: 'Secret / Hyper Rare', tiers: ['hyper', 'special'], min: 1 });
    } else if (has('holo')) {
        g.push({ key: 'holo', label: 'Holo o mejor', tiers: ['holo', 'double', 'shiny', 'ultra', 'ir', 'sir', 'hyper', 'special'], min: 12 });
    }
    void specials;
    return g;
}

export function packMeets(packCards, guarantee) {
    return packCards.some(c => guarantee.tiers.includes(cardTier(c)));
}

// Genera las 36 bolsas de la caja y, si hace falta, mejora la rara de algún sobre
// para cumplir las garantías (como en las cajas reales)
export function generateBoosterBox(allCards, currentSetId) {
    const packs = Array.from({ length: BOX_PACKS }, () => generatePack(allCards, currentSetId));
    const guarantees = getBoxGuarantees(allCards, currentSetId);
    const { byTier, specials } = classify(allCards, currentSetId);
    const poolFor = g => g.tiers.flatMap(t => (t === 'special' ? [] : (byTier[t] || [])));

    // Primero la garantía más exigente (la de arriba del todo), luego la otra
    [...guarantees].sort((a, b) => a.min - b.min).forEach(g => {
        const pool = poolFor(g);
        if (!pool.length) return;
        let have = packs.filter(p => packMeets(p, g)).length;
        const candidates = packs
            .map((p, i) => i)
            .filter(i => !packs[i].isGodPack && !packMeets(packs[i], g))
            .sort(() => Math.random() - 0.5);
        while (have < g.min && candidates.length) {
            const i = candidates.pop();
            const p = packs[i];
            // La rara del sobre = la carta de mayor categoría
            let rareIdx = -1, best = 0;
            p.forEach((c, j) => { const r = TIER_RANK[cardTier(c)] || 0; if (r > best) { best = r; rareIdx = j; } });
            if (rareIdx < 0) rareIdx = p.length - 1;
            const isGod = p.isGodPack;
            p[rareIdx] = pickOne(pool);
            p.isGodPack = isGod;
            have++;
        }
    });
    void specials;
    return { packs, guarantees };
}
