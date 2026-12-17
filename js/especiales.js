// ═══════════════════════════════════════════════════════════════════════════
//  CLIENTES ESPECIALES (los que llaman por teléfono)
//  Todavía no se usan: llegarán con las «Llamadas entrantes» (1.92).
//  Puedes ir rellenando y añadiendo clientes desde ya.
//
//  · id         → nombre corto, en minúsculas, sin espacios, tildes ni «ñ» (usa guiones).
//                 Su FOTO se llama igual: assets/clients/especiales/<id>.png (o .webp)
//                 Ejemplo: id 'ernesto' → assets/clients/especiales/ernesto.png
//                 Si no hay foto todavía, sale un retrato provisional.
//  · nombre     → como aparece en pantalla.
//  · oficio     → la línea pequeña debajo del nombre.
//  · saludo     → lo primero que te dice al coger el teléfono (se elige una al azar).
//                 {coleccion} y {carta} se cambian por lo que trae.
//  · ofrece     → qué puede traer: 'godpack' (sobre que «dicen» que es God Pack),
//                 'vg10' (slab VG 10), 'caja' (caja rebajada), 'carta' (carta suelta rara).
//  · famaMinima → no te llama hasta que tu tienda tenga este nivel de fama (1 a 7).
//  · honrado    → de 0 a 1: probabilidad de que lo que trae sea auténtico
//                 (las falsificaciones llegan en la 1.93; hasta entonces todo es auténtico).
//  · cede       → 'facil', 'normal' o 'duro': cuánto se deja regatear.
//  · frases     → (opcional) sus propias frases para regatear, con los mismos grupos
//                 que js/frases.js (rechaza_vende, ofendido, se_va, acepta…).
//                 Si no pones un grupo, usa las frases normales.
// ═══════════════════════════════════════════════════════════════════════════
export const ESPECIALES = [
    {
        id: 'ernesto',
        nombre: 'Don Ernesto',
        oficio: 'coleccionista retirado',
        saludo: [
            'Tengo un sobre de {coleccion} que me juran que es God Pack. Sin abrir. Te lo dejo barato, pero hoy.',
            'Me deshago de lo último que me queda. Un {carta} en VG 10, impecable.',
        ],
        ofrece: ['godpack', 'vg10'],
        famaMinima: 2,
        honrado: 0.85,
        cede: 'normal',
        frases: {
            se_va: ['Usted no sabe lo que se pierde, joven.'],
            ofendido: ['En mis tiempos esto se trataba con más respeto.'],
        },
    },
    {
        id: 'pura',
        nombre: 'Doña Pura',
        oficio: 'heredó la colección de su hijo',
        saludo: [
            'Mi hijo se fue a estudiar fuera y me dejó una caja de {coleccion} sin abrir. Yo de esto no entiendo…',
            'Tengo una carta de esas brillantes, {carta}. Me han dicho que vale algo.',
        ],
        ofrece: ['caja', 'carta'],
        famaMinima: 1,
        honrado: 0.95,
        cede: 'facil',
    },
    {
        id: 'toni',
        nombre: 'Toni «el Rápido»',
        oficio: '«conozco a un tío que conoce a otro tío»',
        saludo: [
            'Ey, ¿tienes un minuto? Me ha llegado un God Pack de {coleccion}. Precintado. Palabra.',
            'Tengo un {carta} que te va a encantar. No preguntes de dónde lo he sacado.',
        ],
        ofrece: ['godpack', 'carta'],
        famaMinima: 1,
        honrado: 0.35,
        cede: 'facil',
        frases: {
            acepta: ['Hecho, jefe. Un placer hacer negocios.'],
            se_va: ['Tú te lo pierdes, colega.'],
        },
    },
    {
        id: 'pons',
        nombre: 'Sr. Pons',
        oficio: 'tienda de antigüedades',
        saludo: [
            'Me ha entrado un lote y hay una caja de {coleccion}. A mí no me sirve; a usted quizá sí.',
            'Entre unos papeles viejos apareció un {carta} gradeado. VG 10, dice la etiqueta.',
        ],
        ofrece: ['caja', 'vg10'],
        famaMinima: 3,
        honrado: 0.7,
        cede: 'normal',
    },
    {
        id: 'la-marquesa',
        nombre: 'La Marquesa',
        oficio: 'coleccionista de alto nivel',
        saludo: [
            'Me han hablado muy bien de su tienda. Tengo un {carta} en VG 10 que quizá le interese… si sabe apreciarlo.',
        ],
        ofrece: ['vg10', 'carta'],
        famaMinima: 5,
        honrado: 0.98,
        cede: 'duro',
        frases: {
            rechaza_vende: ['Querido, esto no es un mercadillo. {precio}.'],
            ofendido: ['Creo que me he equivocado de tienda.'],
        },
    },
];
