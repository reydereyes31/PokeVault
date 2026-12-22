// data/pack-prices.js

// ═══════════════════════════════════════════════════════════════════
//  PRECIO DE LOS SOBRES
// ═══════════════════════════════════════════════════════════════════
// PACK_EV = valor medio de un sobre ($), simulando 4.000 sobres por colección con el
// propio generatePack del juego y los precios de mercado (TCGplayer / Cardmarket con
// control de sentido común). Re-simulado entero el 11/12/2026 esperando a que carguen
// todos los precios de mercado y con las subcolecciones ya juntas. Las 10 colecciones de Wizards en
// 1.ª edición se re-simularon el 20/12/2026 con sus precios fijos (js/data/precios-fijos.js).
// Precio del sobre = PACK_EV ÷ 0,75:
// de media el jugador recupera el 75 % de lo que paga.
export const PACK_RTP = 0.75;
const PACK_MIN = 1;
export const PACK_EV = {
    // Mega Evolution
    "me6": 3.53,            // Delta Reign (2026) · 10 cartas
    "me55": 24.61,           // 30th Celebration (2026) · 10 cartas · 1.94.7: PriceCharting (antes 14.59)
    "me5": 3.15,            // Pitch Black (2026) · 10 cartas
    "me4": 2.69,            // Chaos Rising (2026) · 10 cartas
    "me3": 2.78,             // Perfect Order (2026) · 10 cartas
    "me2pt5": 4.66,         // Ascended Heroes (2026) · 10 cartas
    "me2": 5.35,            // Phantasmal Flames (2025) · 10 cartas
    "me1": 4.32,            // Mega Evolution (2025) · 10 cartas
    // Scarlet & Violet
    "rsv10pt5": 5.82,       // White Flare (2025) · 10 cartas
    "zsv10pt5": 6.75,       // Black Bolt (2025) · 10 cartas
    "sv10": 3.98,           // Destined Rivals (2025) · 10 cartas
    "sv9": 2.29,            // Journey Together (2025) · 10 cartas
    "sv8pt5": 2.21,         // Prismatic Evolutions (2025) · 10 cartas
    "sv8": 4.55,            // Surging Sparks (2024) · 10 cartas
    "sv7": 2.6,            // Stellar Crown (2024) · 10 cartas
    "sv6pt5": 3.09,         // Shrouded Fable (2024) · 10 cartas
    "sv6": 2.69,            // Twilight Masquerade (2024) · 10 cartas
    "sv5": 3.17,            // Temporal Forces (2024) · 10 cartas
    "sv4pt5": 3.21,          // Paldean Fates (2024) · 10 cartas
    "sv4": 2.27,            // Paradox Rift (2023) · 10 cartas
    "sv3pt5": 7.9,         // 151 (2023) · 10 cartas
    "sv3": 2.03,            // Obsidian Flames (2023) · 10 cartas
    "sv2": 3.11,            // Paldea Evolved (2023) · 10 cartas
    "sv1": 1.96,            // Scarlet & Violet (2023) · 10 cartas
    // Sword & Shield
    "swsh12pt5": 9.71,     // Crown Zenith (2023) · 10 cartas
    "swsh12": 4.66,         // Silver Tempest (2022) · 10 cartas
    "swsh11": 4.97,         // Lost Origin (2022) · 10 cartas
    "pgo": 3.99,            // Pokémon GO (2022) · 10 cartas
    "swsh10": 3.8,         // Astral Radiance (2022) · 10 cartas
    "swsh9": 4.32,             // Brilliant Stars (2022) · 10 cartas
    "swsh8": 2.37,          // Fusion Strike (2021) · 10 cartas
    "cel25": 19.06,         // Celebrations (2021) · 4 cartas
    "swsh7": 6.1,          // Evolving Skies (2021) · 10 cartas
    "swsh6": 2.68,           // Chilling Reign (2021) · 10 cartas
    "swsh5": 1.96,          // Battle Styles (2021) · 10 cartas
    "swsh45": 2.46,         // Shining Fates (2021) · 10 cartas
    "swsh4": 2.6,          // Vivid Voltage (2020) · 10 cartas
    "swsh35": 3.17,         // Champion's Path (2020) · 10 cartas
    "swsh3": 2.28,           // Darkness Ablaze (2020) · 10 cartas
    "swsh2": 2.47,          // Rebel Clash (2020) · 10 cartas
    "swsh1": 3.97,           // Sword & Shield (2020) · 10 cartas
    // Sun & Moon
    "sm12": 40.47,          // Cosmic Eclipse (2019) · 10 cartas
    "sm115": 19.72,         // Hidden Fates (2019) · 10 cartas
    "sm11": 12.61,          // Unified Minds (2019) · 10 cartas
    "sm10": 11.64,          // Unbroken Bonds (2019) · 10 cartas
    "det1": 14.12,          // Detective Pikachu (2019) · 4 cartas
    "sm9": 25.12,           // Team Up (2019) · 10 cartas
    "sm8": 12.11,           // Lost Thunder (2018) · 10 cartas
    "sm75": 15.82,          // Dragon Majesty (2018) · 10 cartas
    "sm7": 7.92,           // Celestial Storm (2018) · 10 cartas
    "sm6": 10.28,           // Forbidden Light (2018) · 10 cartas
    "sm5": 6.24,           // Ultra Prism (2018) · 10 cartas
    "sm4": 4.01,            // Crimson Invasion (2017) · 10 cartas
    "sm35": 12.49,          // Shining Legends (2017) · 10 cartas
    "sm3": 3.62,            // Burning Shadows (2017) · 10 cartas
    "sm2": 3.37,            // Guardians Rising (2017) · 10 cartas
    "sm1": 3.49,            // Sun & Moon (2017) · 10 cartas
    // XY
    "xy12": 14.15,          // Evolutions (2016) · 10 cartas
    "xy11": 6.47,            // Steam Siege (2016) · 10 cartas
    "xy10": 7.92,          // Fates Collide (2016) · 10 cartas
    "g1": 32.24,            // Generations (2016) · 10 cartas
    "xy9": 12.48,           // BREAKpoint (2016) · 10 cartas
    "xy8": 11.28,           // BREAKthrough (2015) · 10 cartas
    "xy7": 11.74,           // Ancient Origins (2015) · 10 cartas
    "xy6": 16.48,            // Roaring Skies (2015) · 10 cartas
    "dc1": 103.12,          // Double Crisis (2015) · 7 cartas
    "xy5": 10.04,           // Primal Clash (2015) · 10 cartas
    "xy4": 19.75,           // Phantom Forces (2014) · 10 cartas
    "xy3": 10.19,            // Furious Fists (2014) · 10 cartas
    "xy2": 13.62,           // Flashfire (2014) · 10 cartas
    "xy1": 7.48,           // XY (2014) · 10 cartas
    // Black & White
    "bw11": 56.3,          // Legendary Treasures (2013) · 10 cartas
    "bw10": 24.37,          // Plasma Blast (2013) · 10 cartas
    "bw9": 25.14,           // Plasma Freeze (2013) · 10 cartas
    "bw8": 30.06,           // Plasma Storm (2013) · 10 cartas
    "bw7": 16.98,           // Boundaries Crossed (2012) · 10 cartas
    "dv1": 42.77,           // Dragon Vault (2012) · 5 cartas
    "bw6": 32.19,           // Dragons Exalted (2012) · 10 cartas
    "bw5": 24.68,           // Dark Explorers (2012) · 10 cartas
    "bw4": 18.97,           // Next Destinies (2012) · 10 cartas
    "bw3": 13.87,           // Noble Victories (2011) · 10 cartas
    "bw2": 3.85,            // Emerging Powers (2011) · 10 cartas
    "bw1": 11.13,           // Black & White (2011) · 10 cartas
    // HeartGold & SoulSilver
    "col1": 126.61,          // Call of Legends (2011) · 10 cartas
    "hgss4": 16.34,         // HS—Triumphant (2010) · 10 cartas
    "hgss3": 32.75,         // HS—Undaunted (2010) · 10 cartas
    "hgss2": 9.25,         // HS—Unleashed (2010) · 10 cartas
    "hgss1": 27.75,         // HeartGold & SoulSilver (2010) · 10 cartas
    // Platinum
    "pl4": 105.9,           // Arceus (2009) · 10 cartas
    "pl3": 44.51,           // Supreme Victors (2009) · 10 cartas
    "pl2": 17.29,           // Rising Rivals (2009) · 10 cartas
    // POP
    "pop9": 20.79,          // POP Series 9 (2009) · 2 cartas
    // Platinum
    "pl1": 41,           // Platinum (2009) · 10 cartas
    // Diamond & Pearl
    "dp7": 44.51,           // Stormfront (2008) · 10 cartas
    // POP
    "pop8": 7.62,          // POP Series 8 (2008) · 2 cartas
    // Diamond & Pearl
    "dp6": 19.01,           // Legends Awakened (2008) · 10 cartas
    "dp5": 27.89,           // Majestic Dawn (2008) · 10 cartas
    // POP
    "pop7": 22.02,          // POP Series 7 (2008) · 2 cartas
    // Diamond & Pearl
    "dp4": 10.03,           // Great Encounters (2008) · 10 cartas
    "dp3": 11.5,           // Secret Wonders (2007) · 10 cartas
    // POP
    "pop6": 30.08,           // POP Series 6 (2007) · 2 cartas
    // Diamond & Pearl
    "dp2": 13.05,            // Mysterious Treasures (2007) · 10 cartas
    "dp1": 11.8,           // Diamond & Pearl (2007) · 10 cartas
    // POP
    "pop5": 938.42,         // POP Series 5 (2007) · 2 cartas
    // EX
    "ex16": 88.63,          // Power Keepers (2007) · 9 cartas · 1.94.8: PriceCharting (antes 39.46)
    "ex15": 140.24,          // Dragon Frontiers (2006) · 9 cartas · 1.94.8: PriceCharting (antes 45.51)
    // POP
    "pop4": 184.14,         // POP Series 4 (2006) · 2 cartas
    // EX
    "ex14": 93.09,          // Crystal Guardians (2006) · 9 cartas · 1.94.8: PriceCharting (antes 40.52)
    "ex13": 137.91,          // Holon Phantoms (2006) · 9 cartas · 1.94.8: PriceCharting (antes 61.87)
    // POP
    "pop3": 83.63,          // POP Series 3 (2006) · 2 cartas
    // EX
    "ex12": 134.94,          // Legend Maker (2006) · 9 cartas · 1.94.8: PriceCharting (antes 52.37)
    "ex11": 189.01,         // Delta Species (2005) · 9 cartas · 1.94.8: PriceCharting (antes 117.4)
    "ex10": 195.65,          // Unseen Forces (2005) · 9 cartas · 1.94.9: PriceCharting (antes 75.54)
    // POP
    "pop2": 92.57,          // POP Series 2 (2005) · 2 cartas
    // EX
    "ex9": 104.41,           // Emerald (2005) · 9 cartas · 1.94.8: PriceCharting (antes 39.51)
    "ex8": 92.72,           // Deoxys (2005) · 9 cartas · 1.94.9: PriceCharting (antes 47.33)
    "ex7": 269.07,          // Team Rocket Returns (2004) · 9 cartas · 1.94.9: PriceCharting (antes 167.19)
    // POP
    "pop1": 95.92,          // POP Series 1 (2004) · 2 cartas
    // EX
    "ex6": 259.16,           // FireRed & LeafGreen (2004) · 9 cartas · 1.94.9: PriceCharting (antes 101.95)
    "ex5": 203.8,           // Hidden Legends (2004) · 9 cartas · 1.94.9: PriceCharting (antes 66.35)
    "ex4": 154.63,           // Team Magma vs Team Aqua (2004) · 9 cartas · 1.94.9: PriceCharting (antes 46.87)
    "ex3": 115.91,           // Dragon (2003) · 9 cartas · 1.94.9: PriceCharting (antes 55.55)
    "ex2": 93.88,           // Sandstorm (2003) · 9 cartas · 1.94.9: PriceCharting (antes 35.94)
    "ex1": 64.43,           // Ruby & Sapphire (2003) · 9 cartas · 1.94.9: PriceCharting (antes 27.83)
    // E-Card
    "ecard3": 1231.96,       // Skyridge (2003) · 9 cartas · 1.94.8: PriceCharting (antes 611.94)
    "ecard2": 646.39,       // Aquapolis (2003) · 9 cartas · 1.94.9: PriceCharting (antes 246.64)
    "ecard1": 603.0,       // Expedition Base Set (2002) · 9 cartas · 1.94.8: PriceCharting (antes 225.15)
    // Other
    "base6": 44.26,         // Legendary Collection (2002) · 11 cartas · precios fijos 1.93.15 · 1.94.8: PriceCharting (antes 42.49)
    // Neo
    "neo4": 338.86,         // Neo Destiny (2002) · 11 cartas · 1.ª edición (precios fijos 1.94) · 1.94.8: PriceCharting (antes 414.81)
    "neo3": 210.4,          // Neo Revelation (2001) · 11 cartas · 1.ª edición (precios fijos 1.94) · 1.94.8: PriceCharting (antes 258.19)
    "neo2": 156.04,          // Neo Discovery (2001) · 11 cartas · 1.ª edición (precios fijos 1.94) · 1.94.8: PriceCharting (antes 185.14)
    "neo1": 114.07,          // Neo Genesis (2000) · 11 cartas · 1.ª edición (precios fijos 1.94) · 1.94.8: PriceCharting (antes 137.68)
    // Gym
    "gym2": 185.65, // Gym Challenge (2000) · 11 cartas · 1.ª edición · PriceCharting sin gradear (1.94.5)
    "gym1": 133.92, // Gym Heroes (2000) · 11 cartas · 1.ª edición · PriceCharting sin gradear (1.94.4)
    // Base
    "base5": 111.76, // Team Rocket (2000) · 11 cartas · 1.ª edición · PriceCharting sin gradear (1.94.3)
    "base4": 29.15,         // Base Set 2 (2000) · 11 cartas · precios fijos 1.93.15
    "base3": 90.23, // 1.ª edición · PriceCharting sin gradear (1.94.2)
    "base2": 85.68, // 1.ª edición · PriceCharting sin gradear (1.94.1)
    "base1": 671.63, // Base (1999) · 11 cartas · 1.ª edición · PriceCharting sin gradear (1.94.3)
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

// Probabilidad de que un sobre sea un GOD PACK: igual en todas las colecciones (1.72.2).
// Un God Pack trae las N cartas MÁS CARAS de la colección (N = cartas del sobre), con los
// precios actualizados en ese momento. Los precios de los sobres no cambian por esto.
export const GOD_PACK_CHANCE = 1 / 2000;
// main.js le pasa su función de precio (aquí no se puede importar api.js: se importan entre sí)
let godPriceFn = c => 0;
export function setGodPriceFn(fn) { if (typeof fn === 'function') godPriceFn = fn; }
function godPackOf(allCards, size) {
    const seen = new Set();
    const uniq = (allCards || []).filter(c => c && c.id && !seen.has(c.id) && seen.add(c.id));
    const top = uniq.map(c => ({ c, p: Number(godPriceFn(c)) || 0 })).sort((a, b) => b.p - a.p).slice(0, size).map(x => x.c);
    if (!top.length) return null;
    const god = top.sort(() => 0.5 - Math.random());
    god.isGodPack = true;
    return god;
}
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
    void hits;
    const godPack = (allCards || []).length ? GOD_PACK_CHANCE : 0;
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

    // ── GOD PACK: las N cartas más caras de la colección ──
    if (Math.random() < GOD_PACK_CHANCE) {
        const god = godPackOf(allCards, size);
        if (god) return god;
    }

    // Sobres especiales pequeños (Celebrations, Detective Pikachu, POP…) o colecciones sin
    // comunes/raras: N cartas distintas de la colección
    if (SMALL_PACKS[currentSetId] || commons.length < 1 || rares.length < 1) {
        const out = [...setCards].sort(() => 0.5 - Math.random()).slice(0, size);
        const sub = subsetHit();
        if (sub && out.length) out[out.length - 1] = sub;
        return out.sort(() => 0.5 - Math.random());
    }
    const L = ERA_LAYOUT[eraOf(currentSetId)];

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
