// data/pack-prices.js

const specialPrices = {
    // --- EL TOP 30 HISTÓRICO ---
    
    // 1. Base Set (Charizard 1st Edition, Blastoise, Venusaur)
    "base1": 3500.00, 
    
    // 2. Skyridge (Celesteela, Charizard Crystal, Ho-Oh Crystal)
    "ecard3": 2800.00, 
    
    // 3. Aquapolis (Lugia Crystal, Entei Crystal)
    "ecard2": 1500.00,
    
    // 4. Team Rocket Returns (Mewtwo ex, Mudkip Star, Torchic Star)
    // Es donde salen las "Gold Stars" más buscadas de la era EX
    "ex7": 1800.00,
    
    // 5. Dragon Frontiers (Charizard Gold Star Delta Species)
    // Probablemente la carta más buscada de la era EX después de los Umbreon
    "ex15": 2200.00,
    
    // 6. Deoxys (Rayquaza Gold Star - Una de las cartas más caras de la historia)
    "ex8": 1600.00,
    
    // 7. Neo Destiny (Shining Charizard, Shining Mewtwo)
    "neo4": 1200.00,
    
    // 8. Expedition Base Set (Mew, Charizard Holos de la era E-Reader)
    "ecard1": 900.00,
    
    // 9. Unseen Forces (Lugia ex, Celebi ex y más Gold Stars)
    "ex10": 850.00,
    
    // 10. Holon Phantoms (Mew Gold Star)
    "ex13": 750.00,

    // 11. Evolving Skies (Umbreon VMAX Alt Art / "Moonbreon")
    // Es el set moderno más caro porque esa carta sola vale miles en PSA 10
    "swsh7": 120.00,

    // 12. Team Up (Latias & Latios GX Alt Art)
    // El set de Sun & Moon más caro por su baja tirada
    "sm9": 95.00,

    // 13. Legendary Collection (Charizard Reverse Holo)
    // Los fuegos artificiales de este set son legendarios
    "base6": 1400.00,

    // 14. Phantom Forces (Gengar EX Secret Rare / Dialga Silver)
    "xy4": 65.00,

    // 15. Flashfire (Charizard EX variantes)
    "xy2": 80.00,

    // SETS ESPECIALES / PROMOS DE ALTO VALOR
    "sv3pt5": 12.50,  //151
    "swsh12pt5gg": 600.00,  //Crown Zenith (Galarian Gallery)
    "svp": 600.00,      //Scarlet & Violet Promos   
    "swsh12tg": 100.00,  //Silver Tempest (Trainer Gallery)   
    "swsh11tg": 200.00,  //Lost Origin (Trainer Gallery)   
    "swsh10tg": 300.00,  //Astral Radiance (Trainer Gallery)    
    "swsh9tg": 300.00,     
    "cel25c": 150.00,     
    "swsh45sv": 50.00,     
    "fut20": 400.00,     // ID técnico para Futsal / Destiny (ajusta según tu selector)
    "swshp": 150.00,      // Sword & Shield Black Star Promos
    "sma": 500.00,        // Hidden Fates: Shiny Vault
    "sm115": 80.00,       // Hidden Fates (Set base)
    "smp": 200.00,        // Sun & Moon Black Star Promos (Tag Teams, GX, etc.)
    "dc1": 100.00,         // Double Crisis (Team Aqua vs Team Magma)
    "xyp": 500.00,        // XY Black Star Promos (Mega-Evoluciones, Charizard EX, etc.)
    "si1": 1500.00,       // Southern Islands (Solo 18 cartas, profit asegurado si es barato)
    "det1": 35.00,       // Detective Pikachu (Set corto, hay que vigilarlo)
    "mcd11": 100.00,       // McDonald's Collection 2011 (Primer Confetti Holo)
    "mcd12": 250.00,       // McDonald's Collection 2012
    "mcd16": 100.00,       // McDonald's Collection 2016
    "mcd19": 125.00,       // McDonald's Collection 2019 
    "mcd21": 15.00,      // McDonald's 25th Anniversary (Cartas con Holo Foil especial)
    "cel25": 25.00,      // Celebrations (Mucho hit de cartas clásicas)
    "g1": 80.00,         // Generations (Era XY, mucha Radiant Collection)
    "tk1a": 40.00, "tk1b": 40.00, // Trainer Kits (Latias/Latios - raros de ver)
    
    // RUMBLE (Cartas con diseño único, muy buscadas)
    "ru1": 300.00,

    // EX Trainer Kit 2 (Minun y Plusle)
    "tk2a": 25.00,  // Minun
    "tk2b": 25.00,  // Plusle

    // --- SETS PROMOCIONALES DE ALTO VALOR ---
    "bw5": 500.00,        // Dark Explorers (Darkrai EX, Gardevoir Secret, etc.)
    "bwp": 500.00,     // Black & White Black Star Promos
    "hsp": 500.00,    // HGSS Black Star Promos
    "dpp": 1000.00,    // DP Black Star Promos
    "pop3": 350.00,    // por tener blastoise de 150
    "pop4": 1000.00,   // por tener cartas de mas de 500
    "pop5": 2000.00,   // Por el Umbreon y Espeon Gold Star (extremadamente raros)
    "pop6": 500.00,   // Por el Lucario
    "basep":1000.00,   // Wizards Promos (Mewtwo, Pikachu Movie)
    "ru1": 3000.00,   // Set pequenio muchos hits

    "bp": 1500.00, //Best of Game (bp)
    "np": 5000.00, // Nintendo Black Star Promos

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
    if (specialPrices[set.id]) return specialPrices[set.id];

    const series = (set.series || "").toLowerCase();
    const name = (set.name || "").toLowerCase();

    // LÓGICA DE ESCALADA POR ANTIGÜEDAD (INFLADA)
    
    // 1. Era Wizards (Base, Gym, Neo, Expedition)
    if (series.includes('base') || series.includes('neo') || series.includes('e-card') || series.includes('gym')) {
        return 750.00; // Precio base para cualquier Wizards "barato"
    }

    // 2. Era EX (Ruby & Sapphire hasta Power Keepers)
    if (series.includes('ex')) {
        return 550.00;
    }

    // 3. Era HeartGold SoulSilver / Call of Legends
    if (series.includes('heartgold') || series.includes('call of legends')) {
        return 350.00;
    }

    // 4. Era Platinum / Diamond & Pearl
    if (series.includes('platinum') || series.includes('diamond')) {
        return 200.00;
    }

    // 5. Era Black & White
    if (series.includes('black') || series.includes('white')) {
        return 120.00;
    }

    // 6. Era XY
    if (series.includes('xy')) {
        return 45.00;
    }

    // 7. Era Sun & Moon
    if (series.includes('sun') || series.includes('moon')) {
        return 25.00;
    }

    // 8. POP Series (Ajuste por escasez)
    if (name.includes('pop series')) {
        return 180.00; 
    }

    // 9. Moderno (Sword & Shield / Scarlet & Violet)
    if (series.includes('sword') || series.includes('shield')) return 6.00;
    if (series.includes('scarlet') || series.includes('violet')) return 5.50;

    return 10.00; 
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
    if (/hyper|secret|rainbow|gold|\bstar\b/.test(r)) return 'hyper';
    if (/ultra|vmax|vstar|lv\.x|prime|break|legend/.test(r)) return 'ultra';
    if (/shiny|shining|amazing|radiant|ace/.test(r)) return 'shiny';
    if (/double|\bex\b|\bgx\b|\bv\b/.test(r)) return 'double';
    if (r.includes('holo')) return 'holo';
    return 'base';
}

const isSpecial = c => /^[A-Za-z]+$/.test(String(c.number ?? '').trim());
const lower = c => String(c?.rarity || '').toLowerCase();

function classify(allCards, currentSetId) {
    const setCards = allCards.filter(c => c && (c.set?.id === currentSetId || c.id.startsWith(currentSetId + '-')));
    const specials = setCards.filter(isSpecial);
    const normalCards = setCards.filter(c => !isSpecial(c));
    const commons = normalCards.filter(c => lower(c).includes('common') && !lower(c).includes('uncommon'));
    const uncommons = normalCards.filter(c => lower(c).includes('uncommon'));
    const rares = normalCards.filter(c => {
        const r = lower(c);
        return r.includes('rare') || r.includes('promo') || r.includes('special') || r.includes('illustration')
            || r.includes('ex') || r.includes('vmax') || r.includes('star');
    });
    // Raras agrupadas por categoría
    const byTier = {};
    rares.forEach(c => { const t = rareTierOf(c.rarity); (byTier[t] = byTier[t] || []).push(c); });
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
const NO_BOX_RE = /promo|mcdonald|trainer kit|futsal|best of game|pop series|rumble|southern islands|energies|trainer gallery|galarian gallery|shiny vault|classic collection|celebrations|hidden fates|shining fates|champion'?s path|crown zenith|paldean fates|prismatic evolutions|^151$|pok[eé]mon go|dragon vault|generations|detective pikachu|shining legends|dragon majesty|double crisis|kalos starter|radiant collection|black star|wizards|legendary collection$/i;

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
