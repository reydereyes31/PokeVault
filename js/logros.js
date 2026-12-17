// js/logros.js — Libro de logros
// Un libro de verdad: portada, capítulos con pestañas, páginas que se pasan
// y logros escritos a mano. Los secretos van tachados a lápiz hasta conseguirlos.
import { getInventoryData, updateWallet } from './inventory.js';
import { cardTier, setOfCardId } from './data/pack-prices.js';

const LG_KEY = 'pokesim_logros';
const HOLO_TIERS = ['holo', 'double', 'shiny', 'ultra', 'ir', 'sir', 'hyper', 'special'];
const DOUBLE_PLUS = ['double', 'shiny', 'ultra', 'ir', 'sir', 'hyper', 'special'];

// ── Capítulos ────────────────────────────────────────────────────────
const CHAPTERS = [
    { k: 'col',  roman: 'I',   name: 'Colección',  intro: 'Lo que guardas en el álbum.',              color: '#7A3E5B' },
    { k: 'luck', roman: 'II',  name: 'Suerte',     intro: 'Cuando el sobre te sonríe.',               color: '#C9A227' },
    { k: 'open', roman: 'III', name: 'Aperturas',  intro: 'Sobre a sobre, caja a caja.',              color: '#3E6B7A' },
    { k: 'psa',  roman: 'IV',  name: 'VaultGrade', intro: 'Notas, losas y segundas oportunidades.',   color: '#5A4330' },
    { k: 'biz',  roman: 'V',   name: 'Negocio',    intro: 'Comprar barato, vender caro.',             color: '#4E7A3A' },
    { k: 'cli',  roman: 'VI',  name: 'Ventanilla', intro: 'La gente que pasa por la tienda.',         color: '#A2402A' },
    { k: 'sec',  roman: 'VII', name: 'Secretos',   intro: 'No se sabe qué son hasta conseguirlos.',   color: '#2A2A3A' },
];
const PRIZE_TAB = { k: 'prize', name: 'Premios', color: '#8A6D2E' };

// ── Cosméticos ───────────────────────────────────────────────────────
const COSMETICS = {
    tapete:  { name: 'Tapete azul',     desc: 'El mostrador se viste de azul noche.', slot: 'tapete' },
    marco:   { name: 'Marco dorado',    desc: 'Las cartas del álbum llevan un filo de oro.', slot: 'marco' },
    dorsoOro:{ name: 'Dorso dorado',    desc: 'El dorso de las cartas, bañado en oro.', slot: 'dorso' },
    dorsoArco:{ name: 'Dorso arcoíris', desc: 'El dorso de las cartas cambia de color.', slot: 'dorso' },
};

// ── Lista de logros ──────────────────────────────────────────────────
// t = objetivo (número o función), v = valor actual (stats S, derivados D)
const n = x => Object.keys(x || {}).length;
const A = [
    // I · Colección
    { id: 'primer-paso',   ch: 'col', name: 'Primer paso',        desc: 'consigue tu primera carta',                      t: 1,    v: (S) => S.cards, money: 10 },
    { id: 'aficionado',    ch: 'col', name: 'Aficionado',         desc: '100 cartas en total',                            t: 100,  v: (S) => S.cards, money: 25 },
    { id: 'coleccionista', ch: 'col', name: 'Coleccionista',      desc: '500 cartas en total',                            t: 500,  v: (S) => S.cards, money: 75 },
    { id: 'obseso',        ch: 'col', name: 'Obseso',             desc: '1.000 cartas en total',                          t: 1000, v: (S) => S.cards, money: 200 },
    { id: 'hemeroteca',    ch: 'col', name: 'Hemeroteca',         desc: '5.000 cartas en total',                          t: 5000, v: (S) => S.cards, money: 1000, cos: 'tapete' },
    { id: 'variedad',      ch: 'col', name: 'Variedad',           desc: '250 cartas distintas',                           t: 250,  v: (S) => n(S.seen), money: 100 },
    { id: 'arcoiris',      ch: 'col', name: 'Arcoíris',           desc: 'cartas de 10 colecciones',                       t: 10,   v: (S) => n(S.setsSeen), money: 60 },
    { id: 'muestrario',    ch: 'col', name: 'Muestrario',         desc: 'cartas de 6 rarezas distintas (holo o mejor)',   t: 6,    v: (S) => n(S.tiers), money: 120 },
    { id: 'pokedex',       ch: 'col', name: 'Pokédex viva',       desc: '150 Pokémon distintos',                          t: 150,  v: (S) => n(S.names), money: 250 },
    { id: 'repetidor',     ch: 'col', name: 'Repetidor',          desc: '10 copias de la misma carta',                    t: 10,   v: (S, D) => D.maxQty, money: 15 },
    { id: 'pagina-llena',  ch: 'col', name: 'Página llena',       desc: '9 cartas seguidas en una página de la carpeta',  t: 1,    v: (S, D) => D.pageFull, money: 20 },
    { id: 'terminada',     ch: 'col', name: 'Colección terminada',desc: 'completa una colección al 100 %',                t: 1,    v: (S, D) => D.setsDone, money: 150 },
    { id: 'sin-secretos',  ch: 'col', name: 'Sin secretos',       desc: 'completa una colección sin contar las secretas', t: 1,    v: (S, D) => D.setsBase, money: 80 },
    { id: 'tres-de-tres',  ch: 'col', name: 'Tres de tres',       desc: 'completa 3 colecciones',                         t: 3,    v: (S, D) => D.setsDone, money: 400 },
    { id: 'biblioteca',    ch: 'col', name: 'Biblioteca',         desc: 'completa 10 colecciones',                        t: 10,   v: (S, D) => D.setsDone, money: 2000, cos: 'marco' },
    { id: 'maestro-era',   ch: 'col', name: 'Maestro de era',     desc: 'todas las colecciones de una era',               t: (S, D) => D.eraTotal || 11, v: (S, D) => D.eraDone, money: 5000, cos: 'dorsoOro' },

    // II · Suerte
    { id: 'brilla',        ch: 'luck', name: '¡Brilla!',          desc: 'tu primera carta holo o mejor',                  t: 1,  v: (S) => S.holo, money: 10 },
    { id: 'doble-premio',  ch: 'luck', name: 'Doble premio',      desc: 'dos Double Rare o mejor en un mismo sobre',      t: 1,  v: (S) => S.f.doble, money: 40 },
    { id: 'ilustracion',   ch: 'luck', name: 'Ilustración especial', desc: 'tu primera Special Illustration Rare',        t: 1,  v: (S) => S.sir, money: 100 },
    { id: 'oro-puro',      ch: 'luck', name: 'Oro puro',          desc: 'tu primera Hyper Rare o secreta',                t: 1,  v: (S) => S.hyper, money: 150 },
    { id: 'god-pack',      ch: 'luck', name: 'God pack',          desc: 'abre un god pack',                               t: 1,  v: (S) => S.gods, money: 500, cos: 'dorsoArco' },
    { id: 'triple-joya',   ch: 'luck', name: 'Triple joya',       desc: '3 cartas de más de $20 en un sobre',             t: 1,  v: (S) => S.f.triple, money: 120 },
    { id: 'gran-botin',    ch: 'luck', name: 'Gran botín',        desc: 'una carta de más de $100',                       t: 1,  v: (S) => +(S.best > 100), money: 100 },
    { id: 'tesoro',        ch: 'luck', name: 'Tesoro',            desc: 'una carta de más de $250',                       t: 1,  v: (S) => +(S.best > 250), money: 250 },
    { id: 'leyenda',       ch: 'luck', name: 'Leyenda',           desc: 'una carta de más de $500',                       t: 1,  v: (S) => +(S.best > 500), money: 500 },
    { id: 'sobre-oro',     ch: 'luck', name: 'Sobre de oro',      desc: 'un sobre que vale 5 veces lo que costó',         t: 1,  v: (S) => S.f.oro, money: 150 },
    { id: 'racha',         ch: 'luck', name: 'Racha caliente',    desc: '3 sobres seguidos con beneficio',                t: 3,  v: (S) => S.bestPos, money: 60 },
    { id: 'debut',         ch: 'luck', name: 'Debut con suerte',  desc: 'una carta de más de $20 en tu primer sobre de una colección', t: 1, v: (S) => S.f.debut, money: 50 },
    { id: 'lluvia',        ch: 'luck', name: 'Lluvia de brillos', desc: '50 cartas holo o mejor',                         t: 50, v: (S) => S.holo, money: 80 },
    { id: 'galeria',       ch: 'luck', name: 'Galería',           desc: '10 Illustration Rare o Special Illustration Rare', t: 10, v: (S) => S.irsir, money: 150 },

    // III · Aperturas
    { id: 'sobre-1',       ch: 'open', name: 'Primer sobre',      desc: 'abre tu primer sobre',               t: 1,    v: (S) => S.packs, money: 5 },
    { id: 'sobre-10',      ch: 'open', name: 'Calentando',        desc: 'abre 10 sobres',                     t: 10,   v: (S) => S.packs, money: 20 },
    { id: 'sobre-100',     ch: 'open', name: 'Centenario',        desc: 'abre 100 sobres',                    t: 100,  v: (S) => S.packs, money: 100 },
    { id: 'sobre-500',     ch: 'open', name: 'Adicto al papel',   desc: 'abre 500 sobres',                    t: 500,  v: (S) => S.packs, money: 300 },
    { id: 'sobre-1000',    ch: 'open', name: 'El millar',         desc: 'abre 1.000 sobres',                  t: 1000, v: (S) => S.packs, money: 750 },
    { id: 'sobre-5000',    ch: 'open', name: 'Fábrica de sobres', desc: 'abre 5.000 sobres',                  t: 5000, v: (S) => S.packs, money: 2500 },
    { id: 'caja-entera',   ch: 'open', name: 'Caja entera',       desc: 'abre todos los sobres de una caja',  t: 1,    v: (S) => S.boxes, money: 100 },
    { id: 'diez-golpe',    ch: 'open', name: 'Diez de golpe',     desc: 'abre 10 sobres a la vez',            t: 1,    v: (S) => S.x10, money: 30 },
    { id: 'maraton',       ch: 'open', name: 'Maratón',           desc: '50 sobres en un mismo día',          t: 50,   v: (S) => S.bestDay, money: 150 },
    { id: 'viajero',       ch: 'open', name: 'Viajero',           desc: 'sobres de 20 colecciones distintas', t: 20,   v: (S) => n(S.packSets), money: 200 },
    { id: 'nostalgico',    ch: 'open', name: 'Nostálgico',        desc: 'un sobre de una colección de antes del 2000', t: 1, v: (S) => S.f.retro, money: 50 },

    // IV · VG
    { id: 'primer-gradeo', ch: 'psa', name: 'Primer gradeo',      desc: 'manda una carta a VaultGrade',              t: 1,   v: (S) => S.graded, money: 15 },
    { id: 'gema',          ch: 'psa', name: 'Gema',               desc: 'tu primer VG 10',                   t: 1,   v: (S) => S.psa10, money: 100 },
    { id: 'joyero',        ch: 'psa', name: 'Joyero',             desc: '5 VG 10',                           t: 5,   v: (S) => S.psa10, money: 300 },
    { id: 'vitrina',       ch: 'psa', name: 'Vitrina de lujo',    desc: '25 VG 10',                          t: 25,  v: (S) => S.psa10, money: 1000 },
    { id: 'losas',         ch: 'psa', name: 'Losas',              desc: '25 cartas gradeadas',                t: 25,  v: (S) => S.graded, money: 150 },
    { id: 'boveda',        ch: 'psa', name: 'Bóveda',             desc: '100 cartas gradeadas',               t: 100, v: (S) => S.graded, money: 600 },
    { id: 'segunda',       ch: 'psa', name: 'Segunda oportunidad',desc: 'un regradeo que sube la nota',       t: 1,   v: (S) => S.regradeUp, money: 40 },
    { id: 'milagro',       ch: 'psa', name: 'Milagro',            desc: 'un regradeo de 7 o menos a VG 10',  t: 1,   v: (S) => S.f.milagro, money: 250 },
    { id: 'envio-masivo',  ch: 'psa', name: 'Envío masivo',       desc: '10 cartas a VaultGrade de una vez',         t: 1,   v: (S) => S.f.masivo, money: 60 },
    { id: 'gema-oro',      ch: 'psa', name: 'Gema de oro',        desc: 'un VG 10 que vale más de $200',     t: 1,   v: (S) => S.f.gemaOro, money: 400 },

    // V · Negocio
    { id: 'primera-venta', ch: 'biz', name: 'Primera venta',      desc: 'vende tu primera carta',             t: 1,     v: (S) => S.sold, money: 5 },
    { id: 'comerciante',   ch: 'biz', name: 'Comerciante',        desc: 'vende 100 cartas',                   t: 100,   v: (S) => S.sold, money: 100 },
    { id: 'mil-pavos',     ch: 'biz', name: 'Mil pavos',          desc: 'gana $1.000 vendiendo y subastando', t: 1000,  v: (S) => S.earned, money: 50, money$: true },
    { id: 'magnate',       ch: 'biz', name: 'Magnate',            desc: 'gana $10.000 vendiendo y subastando',t: 10000, v: (S) => S.earned, money: 500, money$: true },
    { id: 'caja-fuerte',   ch: 'biz', name: 'Caja fuerte',        desc: 'ten $10.000 en caja a la vez',       t: 10000, v: (S) => S.maxWallet, money: 250, money$: true },
    { id: 'pasivo',        ch: 'biz', name: 'Ingreso pasivo',     desc: 'cobra $100 de ingreso pasivo',       t: 100,   v: (S) => S.passive, money: 25, money$: true },
    { id: 'habitual',      ch: 'biz', name: 'Cliente habitual',   desc: '10 compras en la Trastienda',        t: 10,    v: (S) => S.shop, money: 50 },
    { id: 'socio',         ch: 'biz', name: 'Socio',              desc: '50 compras en la Trastienda',        t: 50,    v: (S) => S.shop, money: 300 },
    { id: 'pieza-dia',     ch: 'biz', name: 'Pieza del día',      desc: 'compra la oferta destacada de la Trastienda', t: 1, v: (S) => S.f.oferta, money: 40 },
    { id: 'subastero',     ch: 'biz', name: 'Subastero',          desc: 'subasta 10 losas',                   t: 10,    v: (S) => S.auctions, money: 100 },
    { id: 'martillazo',    ch: 'biz', name: 'Martillazo',         desc: 'una subasta que se dispara',         t: 1,     v: (S) => S.jackpots, money: 120 },

    // VI · Ventanilla
    { id: 'primer-cliente',ch: 'cli', name: 'Primer cliente',     desc: 'cierra tu primer trato en la ventanilla', t: 1,   v: (S) => S.deals, money: 10 },
    { id: 'confianza',     ch: 'cli', name: 'De confianza',       desc: '10 tratos en la ventanilla',      t: 10,  v: (S) => S.deals, money: 40 },
    { id: 'tendero',       ch: 'cli', name: 'Tendero',            desc: '50 tratos en la ventanilla',      t: 50,  v: (S) => S.deals, money: 200 },
    { id: 'institucion',   ch: 'cli', name: 'Institución',        desc: '200 tratos en la ventanilla',     t: 200, v: (S) => S.deals, money: 800 },
    { id: 'regateador',    ch: 'cli', name: 'Regateador',         desc: 'gana 10 regateos',                t: 10,  v: (S) => S.haggles, money: 80 },
    { id: 'precio-justo',  ch: 'cli', name: 'Precio justo',       desc: '20 ventas sin regatear',          t: 20,  v: (S) => S.fair, money: 60 },
    { id: 'fama-3',        ch: 'cli', name: 'Conocido en el barrio', desc: 'llega a fama 3',              t: 3,   v: (S, D) => D.fame, money: 50 },
    { id: 'fama-5',        ch: 'cli', name: 'Tienda de referencia',  desc: 'llega a fama 5',              t: 5,   v: (S, D) => D.fame, money: 250 },
    { id: 'fama-7',        ch: 'cli', name: 'Leyenda local',      desc: 'llega a fama 7',                  t: 7,   v: (S, D) => D.fame, money: 1000 },
    { id: 'caras',         ch: 'cli', name: 'Caras conocidas',    desc: 'atiende a 15 personas distintas', t: 15,  v: (S) => n(S.people), money: 100 },
    { id: 'chollo',        ch: 'cli', name: 'Chollo',             desc: 'compra a un vendedor por menos del 60 % de lo que vale', t: 1, v: (S) => S.f.chollo, money: 60 },
    { id: 'encargo',       ch: 'cli', name: 'Encargo imposible',  desc: 'consigue una carta que te pidieron y no tenías', t: 1, v: (S) => S.f.encargo, money: 120 },

    // VII · Secretos
    { id: 'mala-racha',    ch: 'sec', name: 'Mala racha',         desc: '5 sobres seguidos en negativo',      hint: 'una racha muy fea',   t: 1, v: (S) => +(S.bestNeg >= 5), money: 50 },
    { id: 'al-borde',      ch: 'sec', name: 'Al borde',           desc: 'quédate con menos de $1 en caja',     hint: 'sin blanca',          t: 1, v: (S) => S.f.borde, money: 30 },
    { id: 'buho',          ch: 'sec', name: 'Búho',               desc: 'abre un sobre entre las 3 y las 5 de la madrugada', hint: 'de madrugada', t: 1, v: (S) => S.f.buho, money: 30 },
    { id: 'paciencia',     ch: 'sec', name: 'Monje',              desc: 'vuelve a abrir sobres tras un día entero sin hacerlo', hint: 'paciencia', t: 1, v: (S) => S.f.paciencia, money: 40 },
    { id: 'gafado',        ch: 'sec', name: 'Gafado',             desc: '10 sobres seguidos sin una carta de más de $5', hint: 'muy poca suerte', t: 1, v: (S) => +(S.bestDry >= 10), money: 50 },
    { id: 'portazo',       ch: 'sec', name: 'Portazo',            desc: 'un cliente se va enfadado',          hint: 'un cliente enfadado', t: 1, v: (S) => S.angry, money: 10 },
    { id: 'clones',        ch: 'sec', name: 'Clones',             desc: 'el mismo Pokémon 3 veces en un sobre', hint: 'el mismo Pokémon',  t: 1, v: (S) => S.f.clones, money: 30 },
    { id: 'fiel',          ch: 'sec', name: 'Fiel',               desc: 'juega 7 días distintos',             hint: 'constancia',          t: 1, v: (S) => +(n(S.days) >= 7), money: 100 },
    { id: 'cero',          ch: 'sec', name: 'Cero patatero',      desc: 'saca un VG 1',                      hint: 'la peor nota',        t: 1, v: (S) => S.f.psa1, money: 25 },
    { id: 'adios',         ch: 'sec', name: 'Hasta nunca',        desc: 'vende la última copia de una carta de más de $50', hint: 'arrepentimiento', t: 1, v: (S) => S.f.adios, money: 20 },
];
const BY_ID = Object.fromEntries(A.map(a => [a.id, a]));
export const LOGROS_TOTAL = A.length;
// 2.0 · para colgar en la pared de la tienda los últimos logros como diplomas
export function recentLogros(n = 2) {
    if (!st?.got) return [];
    return Object.entries(st.got).map(([id, g]) => ({ id, name: BY_ID[id]?.name, desc: BY_ID[id]?.desc, t: g?.t || 0 })).filter(x => x.name).sort((a, b) => b.t - a.t).slice(0, n);
}
export const logrosGot = () => Object.keys(st?.got || {}).filter(id => BY_ID[id]).length;

// ── Estado ───────────────────────────────────────────────────────────
const blankStats = () => ({
    cards: 0, seen: {}, setsSeen: {}, tiers: {}, names: {},
    holo: 0, sir: 0, hyper: 0, irsir: 0, gods: 0, best: 0,
    packs: 0, packSets: {}, boxes: 0, x10: 0, day: '', dayN: 0, bestDay: 0, days: {}, lastPackAt: 0,
    posRun: 0, bestPos: 0, negRun: 0, bestNeg: 0, dryRun: 0, bestDry: 0,
    graded: 0, psa10: 0, regradeUp: 0,
    sold: 0, earned: 0, maxWallet: 0, passive: 0, shop: 0, auctions: 0, jackpots: 0,
    deals: 0, haggles: 0, fair: 0, people: {}, angry: 0,
    f: {},
});
let st = null;          // { v, got: {id: {t, retro}}, s: stats, cos: {own: {}, on: {}} }
let hooks = { getSets: async () => [], fameLevel: () => 1, refresh: () => {}, sfxVol: () => 1, chime: () => {}, isBusy: () => false };
let SETS = null;
let ready = false;

function load() {
    try {
        const raw = JSON.parse(localStorage.getItem(LG_KEY) || 'null');
        if (raw && raw.v === 1) {
            raw.s = Object.assign(blankStats(), raw.s || {});
            raw.s.f = raw.s.f || {};
            raw.got = raw.got || {};
            raw.cos = raw.cos || { own: {}, on: {} };
            return raw;
        }
    } catch (_) {}
    return null;
}
let saveQueued = false;
function save() {
    if (saveQueued) return;
    saveQueued = true;
    Promise.resolve().then(() => {
        saveQueued = false;
        try { localStorage.setItem(LG_KEY, JSON.stringify(st)); } catch (_) {}
    });
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const setOf = setOfCardId;   // las cartas de subcolecciones cuentan en su colección madre
const numOf = id => { const m = String(id).slice(String(id).lastIndexOf('-') + 1); return /^\d+$/.test(m) ? +m : null; };

// Primera vez: lo que ya tienes cuenta (sin cobrar recompensas en dinero)
function seedFromSave() {
    const s = blankStats();
    const inv = getInventoryData();
    Object.entries(inv.owned_cards || {}).forEach(([id, it]) => {
        const q = it?.quantity || 0;
        if (q <= 0) return;
        s.cards += q;
        s.seen[id] = 1;
        s.setsSeen[setOf(id)] = 1;
        if ((it.lastPrice || 0) > s.best) s.best = it.lastPrice;
    });
    (inv.psa_cards || []).forEach(sl => {
        s.cards += 1;
        if (sl?.cardId) { s.seen[sl.cardId] = 1; s.setsSeen[setOf(sl.cardId)] = 1; }
        s.graded += 1;
        if (sl.grade >= 10) s.psa10 += 1;
        if (sl.grade === 1) s.f.psa1 = 1;
        if ((sl.attempts || 1) > 1) s.regradeUp = Math.max(s.regradeUp, 0);
    });
    s.maxWallet = inv.wallet || 0;
    try {
        const cl = JSON.parse(localStorage.getItem('pokesim_clients') || 'null');
        if (cl) s.deals = cl.served || 0;
    } catch (_) {}
    s.days[today()] = 1;
    return s;
}

// ── Valores derivados del álbum ──────────────────────────────────────
function derived() {
    const inv = getInventoryData();
    const D = { maxQty: 0, pageFull: 0, setsDone: 0, setsBase: 0, eraDone: 0, eraTotal: 0, fame: 1 };
    try { D.fame = hooks.fameLevel() || 1; } catch (_) {}
    const bySet = {};
    Object.entries(inv.owned_cards || {}).forEach(([id, it]) => {
        const q = it?.quantity || 0;
        if (q <= 0) return;
        if (q > D.maxQty) D.maxQty = q;
        (bySet[setOf(id)] = bySet[setOf(id)] || new Set()).add(id);
    });
    (inv.psa_cards || []).forEach(sl => { if (sl?.cardId) (bySet[setOf(sl.cardId)] = bySet[setOf(sl.cardId)] || new Set()).add(sl.cardId); });

    // Página llena: 9 números seguidos (1-9, 10-18…) de una misma colección
    for (const ids of Object.values(bySet)) {
        const nums = new Set([...ids].map(numOf).filter(x => x != null));
        const pages = {};
        nums.forEach(x => { const p = Math.floor((x - 1) / 9); pages[p] = (pages[p] || 0) + 1; });
        if (Object.values(pages).some(c => c >= 9)) { D.pageFull = 1; break; }
    }
    if (SETS && SETS.length) {
        const doneSets = new Set();
        SETS.forEach(set => {
            const have = bySet[set.id];
            if (!have) return;
            const total = set.total || set.printedTotal || 0;
            if (total > 0 && have.size >= total) { D.setsDone++; doneSets.add(set.id); }
            const pt = set.printedTotal || 0;
            if (pt > 0) {
                let c = 0;
                have.forEach(id => { const x = numOf(id); if (x != null && x <= pt) c++; });
                if (c >= pt) D.setsBase++;
            }
        });
        // Era: la que más tienes completada
        const eras = {};
        SETS.forEach(set => { const e = set.series || 'Otras'; (eras[e] = eras[e] || []).push(set.id); });
        let best = null;
        Object.values(eras).forEach(ids => {
            if (ids.length < 2) return;
            const done = ids.filter(id => doneSets.has(id)).length;
            const r = done / ids.length;
            if (!best || r > best.r || (r === best.r && ids.length < best.total)) best = { r, done, total: ids.length };
        });
        if (best) { D.eraDone = best.done; D.eraTotal = best.total; }
    }
    return D;
}
const targetOf = (a, D) => (typeof a.t === 'function' ? a.t(st.s, D) : a.t);
function valueOf(a, D) { try { return Number(a.v(st.s, D)) || 0; } catch (_) { return 0; } }

// ── Comprobar y conceder ─────────────────────────────────────────────
let checkTimer = null;
export function achCheck(immediate = false) {
    if (!ready) return;
    if (!immediate) {
        clearTimeout(checkTimer);
        checkTimer = setTimeout(() => achCheck(true), 350);
        return;
    }
    const inv = getInventoryData();
    const w = inv.wallet || 0;
    if (w > st.s.maxWallet) st.s.maxWallet = w;
    if (w < 1 && (st.s.packs > 0 || st.s.cards > 0)) st.s.f.borde = 1;
    const D = derived();
    const fresh = [];
    A.forEach(a => {
        if (st.got[a.id]) return;
        if (valueOf(a, D) >= targetOf(a, D)) fresh.push(a);
    });
    if (fresh.length) fresh.forEach(a => grant(a));
    save();
    if (bookEl && fresh.length) renderBook(false);
}

function grant(a, retro = false) {
    if (retro) {
        st.got[a.id] = { t: Date.now(), retro: true };
        if (a.cos) { st.cos.own[a.cos] = 1; const slot = COSMETICS[a.cos].slot; if (!st.cos.on[slot]) st.cos.on[slot] = a.cos; applyCosmetics(); }
        return;
    }
    // Ya no salta en pantalla: queda «por reclamar» en el libro (p = pendiente), suena y sube el número
    st.got[a.id] = { t: Date.now(), p: 1 };
    announce();
}
// Cobrar un logro conseguido (dinero y/o premio) desde el libro
function claim(id) {
    const a = A.find(x => x.id === id), g = st.got[id];
    if (!a || !g || !g.p) return;
    delete g.p;
    g.c = Date.now();
    if (a.cos) { st.cos.own[a.cos] = 1; const slot = COSMETICS[a.cos].slot; st.cos.on[slot] = a.cos; applyCosmetics(); }
    if (a.money) { updateWallet(a.money); try { hooks.refresh(); } catch (_) {} }
}
export const pendingLogros = () => A.filter(a => st?.got?.[a.id]?.p);

// Aviso: sonido + número en el libro. Si hay una revelación en marcha (sobre abriéndose,
// nota de VaultGrade, subasta…) espera a que termine, para no destripar la sorpresa.
let shownPending = 0, announceTimer = null;
function announce() {
    if (announceTimer) return;
    const tick = () => {
        let busy = false;
        try { busy = !!hooks.isBusy(); } catch (_) {}
        if (busy) { announceTimer = setTimeout(tick, 700); return; }
        announceTimer = null;
        const n = pendingLogros().length;
        if (n > shownPending) playLogro();
        updateBadges(true);
    };
    announceTimer = setTimeout(tick, 400);
}
export function updateBadges(force = false) {
    if (!ready) return;
    if (announceTimer && !force) return;
    const n = pendingLogros().length;
    shownPending = n;
    const btn = document.getElementById('logros-btn');
    if (!btn) return;
    let b = btn.querySelector('.lg-badge');
    if (!b) { b = document.createElement('span'); b.className = 'lg-badge'; btn.appendChild(b); }
    b.textContent = n > 9 ? '9+' : String(n);
    b.hidden = n === 0;
    btn.setAttribute('aria-label', n ? `Libro de logros (${n} por reclamar)` : 'Libro de logros');
}

// ── Eventos que manda el juego ───────────────────────────────────────
export function achEvent(type, p = {}) {
    if (!ready) return;
    const s = st.s;
    switch (type) {
        case 'card':
            s.cards += p.qty || 1;
            if (p.id) { s.seen[p.id] = 1; s.setsSeen[setOf(p.id)] = 1; }
            break;
        case 'sale':
            s.sold += p.qty || 1;
            s.earned += (p.price || 0) * (p.qty || 1);
            if (p.left === 0 && (p.price || 0) > 50) s.f.adios = 1;
            break;
        case 'auction':
            s.auctions += 1;
            s.earned += p.amount || 0;
            if (p.jackpot) s.jackpots += 1;
            break;
        case 'passive': s.passive += p.amount || 0; break;
        case 'shop': s.shop += 1; if (p.oferta) s.f.oferta = 1; break;
        case 'box': s.boxes += 1; break;
        case 'x10': s.x10 += 1; break;
        case 'grade':
            s.graded += 1;
            if (p.grade >= 10) { s.psa10 += 1; if ((p.value || 0) > 200) s.f.gemaOro = 1; }
            if (p.grade === 1) s.f.psa1 = 1;
            break;
        case 'gradeBatch': if ((p.n || 0) >= 10) s.f.masivo = 1; break;
        case 'regrade':
            if (p.newGrade > p.oldGrade) {
                s.regradeUp += 1;
                if (p.newGrade >= 10) { s.psa10 += 1; if (p.oldGrade <= 7) s.f.milagro = 1; if ((p.value || 0) > 200) s.f.gemaOro = 1; }
            }
            break;
        case 'client':
            s.deals += 1;
            if (p.name) s.people[p.name] = 1;
            if (p.kind === 'compra') {
                if (!p.haggled) s.fair += 1;
                if (p.long) s.f.encargo = 1;
            } else if (p.ratio != null && p.ratio < 0.6) s.f.chollo = 1;
            break;
        case 'haggleWon': s.haggles += 1; break;
        case 'angry': s.angry += 1; break;
    }
    if (type !== 'card') achCheck(); else { save(); achCheck(); }
}

// Un sobre terminado: cards = [{card, price}], cost = lo que costó
export function achPack(cards, cost, { god = false } = {}) {
    if (!ready || !cards?.length) return;
    const s = st.s;
    const now = Date.now();
    const t = today();
    if (s.lastPackAt && now - s.lastPackAt >= 24 * 3600e3) s.f.paciencia = 1;
    s.lastPackAt = now;
    s.days[t] = 1;
    if (s.day !== t) { s.day = t; s.dayN = 0; }
    s.dayN += 1;
    s.bestDay = Math.max(s.bestDay, s.dayN);
    const h = new Date().getHours();
    if (h >= 3 && h < 5) s.f.buho = 1;

    const firstOfSet = !s.packSets[setOf(cards[0].card.id)];
    s.packs += 1;
    s.packSets[setOf(cards[0].card.id)] = 1;
    if (god) s.gods += 1;

    let value = 0, gems = 0, dbl = 0, over5 = false;
    const names = {};
    cards.forEach(({ card, price }) => {
        value += price || 0;
        if (price > 20) gems++;
        if (price > 5) over5 = true;
        if (price > s.best) s.best = price;
        const tier = cardTier(card);
        if (tier && HOLO_TIERS.includes(tier)) { s.holo++; s.tiers[tier] = 1; }
        if (tier && DOUBLE_PLUS.includes(tier)) dbl++;
        if (tier === 'sir') s.sir++;
        if (tier === 'hyper' || tier === 'special') s.hyper++;
        if (tier === 'ir' || tier === 'sir') s.irsir++;
        const nm = String(card.name || '').split(/\s+(ex|EX|GX|V|VMAX|VSTAR|δ)\b/)[0].trim();
        if (nm && String(card.supertype || 'Pokémon').startsWith('Pok')) { s.names[nm] = 1; names[nm] = (names[nm] || 0) + 1; }
        const y = parseInt(String(card.set?.releaseDate || '').slice(0, 4), 10);
        if ((y && y < 2000) || /^base/i.test(card.set?.series || '')) s.f.retro = 1;
    });
    if (dbl >= 2) s.f.doble = 1;
    if (gems >= 3) s.f.triple = 1;
    if (cost > 0 && value >= cost * 5) s.f.oro = 1;
    if (firstOfSet && gems >= 1) s.f.debut = 1;
    if (Object.values(names).some(c => c >= 3)) s.f.clones = 1;
    if (value > cost) { s.posRun++; s.negRun = 0; } else { s.negRun++; s.posRun = 0; }
    s.bestPos = Math.max(s.bestPos, s.posRun);
    s.bestNeg = Math.max(s.bestNeg, s.negRun);
    if (over5) s.dryRun = 0; else s.dryRun++;
    s.bestDry = Math.max(s.bestDry, s.dryRun);
    achCheck();
}

// ── Cosméticos ───────────────────────────────────────────────────────
function applyCosmetics() {
    const b = document.body;
    if (!b || !st) return;
    const on = st.cos.on || {};
    b.classList.toggle('cos-tapete', on.tapete === 'tapete');
    b.classList.toggle('cos-marco', on.marco === 'marco');
    b.classList.toggle('cos-dorso-oro', on.dorso === 'dorsoOro');
    b.classList.toggle('cos-dorso-arco', on.dorso === 'dorsoArco');
}

// ── Sonidos (generados) ──────────────────────────────────────────────
let actx = null;
function ctx() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    actx = actx || new C();
    if (actx.state === 'suspended') actx.resume();
    return actx;
}
function playPage() {
    const v = hooks.sfxVol();
    if (!v) return;
    try {
        const c = ctx(); if (!c) return;
        const len = 0.45, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) { const x = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * x), 1.6) * (0.6 + 0.4 * Math.random()); }
        const src = c.createBufferSource(); src.buffer = buf;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7;
        const g = c.createGain(); g.gain.value = 0.22 * v;
        src.connect(bp).connect(g).connect(c.destination);
        src.start();
    } catch (_) {}
}
function playStamp() {
    const v = hooks.sfxVol();
    if (!v) return;
    try {
        const c = ctx(); if (!c) return;
        const t0 = c.currentTime;
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(180, t0); o.frequency.exponentialRampToValueAtTime(60, t0 + 0.12);
        g.gain.setValueAtTime(0.35 * v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + 0.2);
        [[784, 0.12], [1046.5, 0.22], [1568, 0.32]].forEach(([f, d]) => {
            const oo = c.createOscillator(), gg = c.createGain();
            oo.type = 'sine'; oo.frequency.value = f;
            gg.gain.setValueAtTime(0, t0 + d); gg.gain.linearRampToValueAtTime(0.09 * v, t0 + d + 0.02);
            gg.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.5);
            oo.connect(gg).connect(c.destination); oo.start(t0 + d); oo.stop(t0 + d + 0.55);
        });
    } catch (_) {}
}

// Sonido de logro: arpegio brillante con un destello (distinto del sello)
function playLogro() {
    const v = hooks.sfxVol();
    if (!v) return;
    try {
        const c = ctx(); if (!c) return;
        const t0 = c.currentTime + 0.02;
        [[659.3, 0], [880, 0.09], [1108.7, 0.18], [1318.5, 0.27], [1760, 0.4]].forEach(([f, d], i) => {
            const o = c.createOscillator(), g = c.createGain();
            o.type = i === 4 ? 'sine' : 'triangle'; o.frequency.value = f;
            g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime((i === 4 ? 0.12 : 0.1) * v, t0 + d + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + (i === 4 ? 1.1 : 0.45));
            o.connect(g).connect(c.destination); o.start(t0 + d); o.stop(t0 + d + 1.2);
        });
        // destello: ruido muy agudo y corto
        const len = 0.35, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate), dd = buf.getChannelData(0);
        for (let i = 0; i < dd.length; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / dd.length, 3);
        const src = c.createBufferSource(); src.buffer = buf;
        const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
        const g2 = c.createGain(); g2.gain.value = 0.05 * v;
        src.connect(hp).connect(g2).connect(c.destination); src.start(t0 + 0.4);
    } catch (_) {}
}

// ── Utilidades de texto ──────────────────────────────────────────────
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtN = x => Math.floor(x).toLocaleString('de-DE');
const fmtMoney = x => '$' + Math.round(x).toLocaleString('de-DE');
const fmtDate = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
function rewardTxt(a) {
    const parts = [];
    if (a.money) parts.push(fmtMoney(a.money));
    if (a.cos) parts.push(COSMETICS[a.cos].name.toLowerCase());
    return parts.join(' + ');
}

// Tachón a lápiz (SVG): zigzag apretado con varias pasadas + mancha de grafito
function rng(seed) { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
function scribble(w, h, seed, { color = '#34333F', op = 0.9, passes = 4, smear = 0.32 } = {}) {
    const r = rng(seed);
    const uid = 'lgb' + seed + '_' + Math.floor(r() * 1e6);
    let paths = '';
    for (let p = 0; p < passes; p++) {
        const pts = [];
        let x = p % 2 === 0 ? -3 : w + 3, up = true;
        const step = 2.6 + r() * 1.4;
        while (x >= -4 && x <= w + 4) {
            const y = up ? (-1 + r() * h * 0.26) : (h * 0.75 + r() * h * 0.26);
            pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
            x += p % 2 === 0 ? step : -step;
            up = !up;
        }
        paths += `<path d="M${pts.join(' L')}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${(1.8 + r() * 0.8).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    for (let p = 0; p < 2; p++) {
        const pts = [];
        for (let x = 0; x < w; x += 6 + r() * 6) pts.push(`${x.toFixed(1)},${(h * 0.2 + r() * h * 0.6).toFixed(1)}`);
        paths += `<path d="M${pts.join(' L')}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="2.4" stroke-linejoin="round"/>`;
    }
    const rot = (r() * 3 - 1.5).toFixed(1);
    return `<svg class="lg-scribble" width="${w + 12}" height="${h}" viewBox="-6 0 ${w + 12} ${h}" style="transform:rotate(${rot}deg)" aria-hidden="true"><defs><filter id="${uid}"><feGaussianBlur stdDeviation="1.6"/></filter></defs><rect x="-6" y="${(h * 0.08).toFixed(1)}" width="${w + 12}" height="${(h * 0.84).toFixed(1)}" rx="${(h * 0.35).toFixed(1)}" fill="${color}" opacity="${smear}" filter="url(#${uid})"/>${paths}</svg>`;
}
const hashStr = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 100000; return h; };

// ── Aviso de logro (papel con sello) ─────────────────────────────────
let toastHost = null;
const toastQueue = [];
function toastLogro(a) {
    toastQueue.push(a);
    pumpToasts();
}
function pumpToasts() {
    if (!toastQueue.length) return;
    if (toastHost && toastHost.querySelectorAll('.lg-toast:not(.is-out)').length >= (isMobile() ? 2 : 3)) { setTimeout(pumpToasts, 900); return; }
    showToastLogro(toastQueue.shift());
    if (toastQueue.length) setTimeout(pumpToasts, 700);
}
function showToastLogro(a) {
    if (!toastHost) {
        toastHost = document.createElement('div');
        toastHost.className = 'lg-toasts';
        document.body.appendChild(toastHost);
    }
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lg-toast';
    el.innerHTML = `<span class="lg-stamp lg-stamp-ok">¡Logro!</span><span class="lg-toast-txt"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small>${a.money || a.cos ? `<em>+${esc(rewardTxt(a))}</em>` : ''}</span>`;
    el.addEventListener('click', () => { el.remove(); openLogros(a.ch); });
    toastHost.appendChild(el);
    playStamp();
    setTimeout(() => el.classList.add('is-out'), 5200);
    setTimeout(() => el.remove(), 5800);
}

// ═════════════════════════════════════════════════════════════════════
//  EL LIBRO
// ═════════════════════════════════════════════════════════════════════
let bookEl = null;
let pages = [];           // [{ch, html, num}]
let pageIdx = 0;          // página izquierda (escritorio) o página actual (móvil)
let turning = false;
const isMobile = () => window.matchMedia('(max-width: 760px)').matches;

function entryHtml(a, D) {
    const got = st.got[a.id];
    const tgt = targetOf(a, D);
    const reward = rewardTxt(a);
    if (a.ch === 'sec' && !got) {
        const w = 120 + (hashStr(a.id) % 90);
        return `<div class="lg-entry is-secret"><span class="lg-mark">·</span><div class="lg-body"><div class="lg-blot" style="width:${w}px">${scribble(w, 42, hashStr(a.id))}</div><div class="lg-hint">pista: ${esc(a.hint)}</div></div></div>`;
    }
    if (got && got.p) {
        return `<div class="lg-entry is-claim"><span class="lg-mark">!</span><div class="lg-body"><div class="lg-name">${esc(a.name)}</div><div class="lg-desc">${esc(a.desc)}${reward ? ` · <span class="lg-gold">${esc(reward)}</span>` : ''}</div></div><div class="lg-side"><button type="button" class="lg-claim" data-id="${a.id}">¡Reclamar!</button><span class="lg-date">${esc(fmtDate(got.t))}</span></div></div>`;
    }
    if (got) {
        return `<div class="lg-entry is-done"><span class="lg-mark">✓</span><div class="lg-body"><div class="lg-name">${esc(a.name)}</div><div class="lg-desc">${esc(a.desc)}${reward ? ` · <span class="lg-gold">${esc(reward)}</span>` : ''}</div></div><div class="lg-side"><span class="lg-stamp lg-stamp-ok">Conseguido</span><span class="lg-date">${got.retro ? 'ya lo tenías' : esc(fmtDate(got.t))}</span></div></div>`;
    }
    const val = Math.min(valueOf(a, D), tgt);
    const bar = tgt > 1
        ? `<div class="lg-prog"><span class="lg-bar"><i style="width:${Math.max(0, Math.min(100, (val / tgt) * 100)).toFixed(1)}%"></i></span><span class="lg-count">${a.money$ ? fmtMoney(val) : fmtN(val)}/${a.money$ ? fmtMoney(tgt) : fmtN(tgt)}</span></div>`
        : `<div class="lg-prog"><span class="lg-pending">pendiente</span></div>`;
    return `<div class="lg-entry"><span class="lg-mark">○</span><div class="lg-body"><div class="lg-name">${esc(a.name)}</div><div class="lg-desc">${esc(a.desc)}${reward ? ` · <span class="lg-gold">${esc(reward)}</span>` : ''}</div></div><div class="lg-side">${bar}</div></div>`;
}

function chapterHead(ch) {
    const list = A.filter(a => a.ch === ch.k);
    const done = list.filter(a => st.got[a.id]).length;
    return `<div class="lg-chap"><span class="lg-chap-n">Capítulo ${ch.roman}</span><span class="lg-chap-line"></span><span class="lg-chap-c">${done} de ${list.length} sellos</span></div><h2 class="lg-chap-title">${esc(ch.name)}</h2><p class="lg-chap-intro">${esc(ch.intro)}</p>`;
}

function prizesHtml() {
    const rows = Object.entries(COSMETICS).map(([k, c]) => {
        const owned = st.cos.own[k];
        const on = st.cos.on[c.slot] === k;
        const from = A.find(a => a.cos === k);
        return `<div class="lg-entry lg-prize ${owned ? '' : 'is-locked'}"><span class="lg-mark">${owned ? '★' : '·'}</span><div class="lg-body"><div class="lg-name">${esc(c.name)}</div><div class="lg-desc">${owned ? esc(c.desc) : `se gana con «${esc(from?.name || '')}»`}</div></div><div class="lg-side">${owned ? `<button type="button" class="lg-toggle ${on ? 'is-on' : ''}" data-cos="${k}">${on ? 'Puesto' : 'Ponérmelo'}</button>` : '<span class="lg-pending">bajo llave</span>'}</div></div>`;
    }).join('');
    const earned = A.filter(a => st.got[a.id] && !st.got[a.id].retro && !st.got[a.id].p).reduce((t, a) => t + (a.money || 0), 0);
    return `<div class="lg-chap"><span class="lg-chap-n">Al final del libro</span><span class="lg-chap-line"></span></div><h2 class="lg-chap-title">Premios</h2><p class="lg-chap-intro">Lo que has ganado sellando páginas.</p>${rows}<p class="lg-note">Recompensas cobradas hasta hoy: <b>${fmtMoney(earned)}</b></p>`;
}

// Reparte cada capítulo en páginas
function buildPages() {
    const D = derived();
    const per = isMobile() ? Math.max(4, Math.min(8, Math.floor((window.innerHeight - 240) / 72))) : 7;
    const out = [];
    CHAPTERS.forEach(ch => {
        const list = A.filter(a => a.ch === ch.k);
        // los conseguidos primero no: se respeta el orden del libro
        let i = 0, first = true;
        while (i < list.length || first) {
            const cap = first ? per - 2 : per;
            const chunk = list.slice(i, i + cap);
            out.push({ ch: ch.k, html: (first ? chapterHead(ch) : '') + chunk.map(a => entryHtml(a, D)).join('') });
            i += cap;
            first = false;
        }
    });
    out.push({ ch: 'prize', html: prizesHtml() });
    out.forEach((p, i) => { p.num = i + 1; });
    return out;
}

function pageHtml(p, side) {
    if (!p) return `<div class="lg-page lg-${side} is-blank"></div>`;
    const ch = CHAPTERS.find(c => c.k === p.ch);
    const scrib = p.ch === 'sec' ? 'is-sec' : '';
    return `<div class="lg-page lg-${side} ${scrib}" data-ch="${p.ch}"><div class="lg-page-in">${p.html}</div><span class="lg-num">— ${p.num} —</span>${ch && side === 'r' ? '' : ''}</div>`;
}

function chapterStart(k) { return pages.findIndex(p => p.ch === k); }

function tabsHtml() {
    const cur = pages[pageIdx]?.ch;
    const curR = isMobile() ? cur : (pages[pageIdx + 1]?.ch || cur);
    const all = [...CHAPTERS, PRIZE_TAB];
    return all.map(ch => {
        const active = ch.k === cur || ch.k === curR;
        const label = ch.k === 'sec'
            ? `<span class="lg-tab-sec">Secretos${scribble(66, 16, 99, { color: '#E8DFCC', op: 0.65, passes: 3, smear: 0.15 })}</span>`
            : esc(ch.name);
        const pend = A.filter(a => a.ch === ch.k && st.got[a.id]?.p).length;
        return `<button type="button" class="lg-tab ${active ? 'is-active' : ''}" data-ch="${ch.k}" style="--tab:${ch.color}">${label}${pend ? `<span class="lg-tab-n" aria-label="${pend} por reclamar">${pend}</span>` : ''}</button>`;
    }).join('');
}

function totals() {
    const done = A.filter(a => st.got[a.id]).length;
    return { done, total: A.length };
}

function renderCover() {
    const { done, total } = totals();
    const last = Object.entries(st.got).filter(([, g]) => !g.retro).sort((a, b) => b[1].t - a[1].t)[0];
    const earned = A.filter(a => st.got[a.id] && !st.got[a.id].retro && !st.got[a.id].p).reduce((t, a) => t + (a.money || 0), 0);
    bookEl.innerHTML = `
      <div class="lg-desk">
        <button type="button" class="lg-close" aria-label="Cerrar">✕</button>
        <div class="lg-cover-wrap">
          <button type="button" class="lg-cover" aria-label="Abrir el libro">
            <span class="lg-cover-frame">
              <svg width="84" height="84" viewBox="0 0 24 24" fill="none" stroke="#C9A227" stroke-width="1.2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/></svg>
              <span class="lg-cover-brand">PokeVault</span>
              <span class="lg-cover-title">Libro de logros</span>
            </span>
            <span class="lg-ribbon"></span>
          </button>
          <div class="lg-cover-note">
            <span class="lg-cn-k">Tu progreso</span>
            <div class="lg-cn-big"><b>${done}</b> de ${total} sellos</div>
            <div class="lg-prog"><span class="lg-bar"><i style="width:${((done / total) * 100).toFixed(1)}%"></i></span><span class="lg-count">${done}/${total}</span></div>
            <div class="lg-cn-line">Último: ${last ? `«${esc(BY_ID[last[0]]?.name || '')}» · ${esc(fmtDate(last[1].t))}` : 'todavía ninguno'}</div>
            <div class="lg-cn-line lg-cn-green">Recompensas cobradas: ${fmtMoney(earned)}</div>
            <button type="button" class="lg-open-btn">Abrir el libro</button>
          </div>
        </div>
      </div>`;
    const open = () => {
        const cover = bookEl.querySelector('.lg-cover');
        cover.classList.add('is-opening');
        playPage();
        setTimeout(() => renderBook(true), 520);
    };
    bookEl.querySelector('.lg-cover').addEventListener('click', open);
    bookEl.querySelector('.lg-open-btn').addEventListener('click', open);
    bookEl.querySelector('.lg-close').addEventListener('click', closeLogros);
}

function renderBook(fresh) {
    if (!bookEl) return;
    pages = buildPages();
    const mob = isMobile();
    if (!mob && pageIdx % 2) pageIdx -= 1;
    pageIdx = Math.max(0, Math.min(pageIdx, pages.length - 1));
    const { done, total } = totals();
    bookEl.innerHTML = `
      <div class="lg-desk ${mob ? 'is-mobile' : ''}">
        <div class="lg-top"><span class="lg-top-t">Libro de logros · ${done}/${total}</span><button type="button" class="lg-close" aria-label="Cerrar">✕</button></div>
        ${mob ? `<div class="lg-pills">${tabsHtml()}</div>` : ''}
        <div class="lg-book-box"><div class="lg-book ${fresh ? 'is-fresh' : ''}">
          ${mob ? '' : `<div class="lg-tabs">${tabsHtml()}</div>`}
          <div class="lg-leather"></div>
          <div class="lg-spread">
            ${mob ? pageHtml(pages[pageIdx], 'r') : pageHtml(pages[pageIdx], 'l') + pageHtml(pages[pageIdx + 1], 'r')}
          </div>
          ${mob ? '' : '<span class="lg-ribbon-in"></span>'}
        </div></div>
        <div class="lg-nav">
          <button type="button" class="lg-prev" ${pageIdx <= 0 ? 'disabled' : ''}>← anterior</button>
          <span class="lg-nav-n">${mob || pageIdx + 1 >= pages.length ? `${pageIdx + 1} de ${pages.length}` : `${pageIdx + 1}–${pageIdx + 2} de ${pages.length}`}</span>
          ${pendingLogros().length > 1 ? `<button type="button" class="lg-claim-all">Reclamar todos (${pendingLogros().length})</button>` : ''}
          <button type="button" class="lg-next" ${pageIdx + (mob ? 1 : 2) >= pages.length ? 'disabled' : ''}>siguiente →</button>
        </div>
      </div>`;
    wireBook();
    fitBook();
}

function wireBook() {
    bookEl.querySelector('.lg-close').addEventListener('click', closeLogros);
    bookEl.querySelector('.lg-prev').addEventListener('click', () => turn(-1));
    bookEl.querySelector('.lg-next').addEventListener('click', () => turn(1));
    bookEl.querySelectorAll('.lg-tab').forEach(t => t.addEventListener('click', () => goChapter(t.dataset.ch)));
    const afterClaim = () => { save(); playStamp(); updateBadges(true); renderBook(false); };
    bookEl.querySelectorAll('.lg-claim').forEach(b => b.addEventListener('click', () => { claim(b.dataset.id); afterClaim(); }));
    bookEl.querySelector('.lg-claim-all')?.addEventListener('click', () => { pendingLogros().forEach(a => claim(a.id)); afterClaim(); });
    bookEl.querySelectorAll('.lg-toggle').forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.cos, slot = COSMETICS[k].slot;
        st.cos.on[slot] = st.cos.on[slot] === k ? null : k;
        save(); applyCosmetics(); renderBook(false);
    }));
    const spread = bookEl.querySelector('.lg-spread');
    let sx = null, sy = null;
    spread.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    spread.addEventListener('touchend', e => {
        if (sx == null) return;
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        sx = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) turn(dx < 0 ? 1 : -1);
    });
    const active = bookEl.querySelector('.lg-pills .lg-tab.is-active');
    if (active) active.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function fitBook() {
    const box = bookEl?.querySelector('.lg-book-box');
    const book = bookEl?.querySelector('.lg-book');
    if (!box || !book) return;
    if (isMobile()) { box.style.cssText = ''; book.style.transform = ''; return; }
    const W = window.innerWidth - 60, H = window.innerHeight - 140;
    const s = Math.max(0.5, Math.min(1.4, W / 1130, H / 640));
    box.style.width = `${Math.round(1130 * s)}px`;
    box.style.height = `${Math.round(640 * s)}px`;
    book.style.transform = `scale(${s.toFixed(4)})`;
}

function goChapter(k) {
    const i = chapterStart(k);
    if (i < 0) return;
    const target = isMobile() ? i : i - (i % 2);
    if (target === pageIdx) return;
    turn(target > pageIdx ? 1 : -1, target);
}

// Pasar página: una hoja gira en 3D sobre el lomo
function turn(dir, to = null) {
    if (turning || !bookEl) return;
    const mob = isMobile();
    const step = mob ? 1 : 2;
    const next = to != null ? to : pageIdx + dir * step;
    if (next < 0 || next >= pages.length || next === pageIdx) return;
    turning = true;
    playPage();
    const spread = bookEl.querySelector('.lg-spread');
    const leaf = document.createElement('div');
    leaf.className = `lg-leaf ${dir > 0 ? 'is-fwd' : 'is-back'} ${mob ? 'is-single' : ''}`;
    if (mob) {
        // Móvil: la hoja actual se va (o la anterior vuelve) sobre el borde izquierdo
        if (dir > 0) {
            leaf.innerHTML = `<div class="lg-face lg-front">${pageHtml(pages[pageIdx], 'r')}</div><div class="lg-face lg-backf"></div>`;
            spread.innerHTML = pageHtml(pages[next], 'r');
        } else {
            leaf.innerHTML = `<div class="lg-face lg-front">${pageHtml(pages[next], 'r')}</div><div class="lg-face lg-backf"></div>`;
            leaf.classList.add('is-return');
        }
    } else if (dir > 0) {
        leaf.innerHTML = `<div class="lg-face lg-front">${pageHtml(pages[pageIdx + 1], 'r')}</div><div class="lg-face lg-backf">${pageHtml(pages[next], 'l')}</div>`;
        spread.innerHTML = pageHtml(pages[pageIdx], 'l') + pageHtml(pages[next + 1], 'r');
    } else {
        leaf.innerHTML = `<div class="lg-face lg-front">${pageHtml(pages[pageIdx], 'l')}</div><div class="lg-face lg-backf">${pageHtml(pages[next + 1], 'r')}</div>`;
        spread.innerHTML = pageHtml(pages[next], 'l') + pageHtml(pages[pageIdx + 1], 'r');
    }
    spread.appendChild(leaf);
    requestAnimationFrame(() => requestAnimationFrame(() => leaf.classList.add('is-go')));
    const finish = () => {
        if (!turning) return;
        turning = false;
        pageIdx = next;
        renderBook(false);
    };
    leaf.addEventListener('transitionend', e => { if (e.target === leaf) finish(); });
    setTimeout(finish, 900);
}

function onKey(e) {
    if (!bookEl) return;
    if (e.key === 'Escape') closeLogros();
    else if (e.key === 'ArrowRight' && bookEl.querySelector('.lg-book')) turn(1);
    else if (e.key === 'ArrowLeft' && bookEl.querySelector('.lg-book')) turn(-1);
}
let lastMobile = null;
function onResize() {
    if (!bookEl) return;
    const m = isMobile();
    if (m !== lastMobile) { lastMobile = m; if (bookEl.querySelector('.lg-book')) renderBook(false); }
    else fitBook();
}

export function openLogros(chapter = null) {
    if (!chapter) { const p = pendingLogros()[0]; if (p) chapter = p.ch; }
    if (!ready) return;
    achCheck(true);
    if (!bookEl) {
        bookEl = document.createElement('div');
        bookEl.className = 'lg-overlay';
        bookEl.addEventListener('click', e => { if (e.target === bookEl || e.target.classList.contains('lg-desk')) closeLogros(); });
        document.body.appendChild(bookEl);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', onResize);
    }
    lastMobile = isMobile();
    document.body.classList.add('lg-lock');
    if (chapter) {
        pages = buildPages();
        const i = chapterStart(chapter);
        pageIdx = i < 0 ? 0 : (isMobile() ? i : i - (i % 2));
        renderBook(true);
    } else {
        renderCover();
    }
}
export function closeLogros() {
    if (!bookEl) return;
    bookEl.remove();
    bookEl = null;
    turning = false;
    document.body.classList.remove('lg-lock');
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
}

// ── Arranque ─────────────────────────────────────────────────────────
export function initLogros(h = {}) {
    hooks = Object.assign(hooks, h);
    st = load();
    let firstTime = false;
    if (!st) {
        st = { v: 1, got: {}, s: seedFromSave(), cos: { own: {}, on: {} } };
        firstTime = true;
    }
    st.s.days[today()] = 1;
    ready = true;
    applyCosmetics();
    // Lo que ya cumplía una partida antigua se marca sin cobrar
    const retroPass = () => {
        const D = derived();
        A.forEach(a => { if (!st.got[a.id] && valueOf(a, D) >= targetOf(a, D)) grant(a, true); });
        save();
    };
    if (firstTime) retroPass();
    else save();
    updateBadges(true);
    Promise.resolve(hooks.getSets()).then(list => {
        SETS = Array.isArray(list) ? list : [];
        if (firstTime) retroPass();
        achCheck(true);
    }).catch(() => {});
}
