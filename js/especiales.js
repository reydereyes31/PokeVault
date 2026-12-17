// ═══════════════════════════════════════════════════════════════════════════
//  CLIENTES ESPECIALES (los que llaman por teléfono)
//  Todavía no se usan: llegarán con las «Llamadas entrantes» (1.92).
//
//  · id         → nombre corto, en minúsculas, sin espacios, tildes ni «ñ» (usa guiones).
//                 Su FOTO se llama igual: assets/clients/especiales/<id>.png (o .webp)
//                 Ejemplo: id 'guille' → assets/clients/especiales/guille.png
//                 Si no hay foto todavía, sale un retrato provisional.
//  · nombre     → como aparece en pantalla.
//  · oficio     → la línea pequeña debajo del nombre.
//  · saludo     → lo primero que te dice al coger el teléfono, AGRUPADO por lo que trae.
//                 El juego elige una frase del grupo de lo que te ofrece en esa llamada:
//                     godpack: [ ... ]   un sobre que «dicen» que es God Pack
//                     vg10:    [ ... ]   un slab VG 10
//                     caja:    [ ... ]   una caja rebajada
//                     carta:   [ ... ]   una carta suelta rara
//                 Solo te ofrecerá cosas de los grupos que tenga. Si a un cliente no le
//                 pones «caja:», nunca te traerá cajas.
//                 {coleccion} y {carta} se cambian por lo que trae.
//                 Las imágenes las pone el juego solo (la carta, su slab, la caja o el sobre
//                 de esa colección): aquí solo van las frases.
//                 Los clientes especiales venden POR DEBAJO del mercado (carta −25/40 %,
//                 VG 10 y caja −20/35 %); cuanto menos honrado, más barato… y más riesgo.
//  · famaMinima → no te llama hasta que tu tienda tenga este nivel de fama (1 a 7).
//  · honrado    → de 0 a 1: probabilidad de que lo que trae sea auténtico
//                 (las falsificaciones llegan en la 1.93; hasta entonces todo es auténtico).
//  · cede       → 'facil', 'normal' o 'duro': cuánto se deja regatear.
//  · frases     → (opcional) sus propias frases para regatear, con los mismos grupos
//                 que js/frases.js (rechaza_vende, ofendido, se_va, acepta, gracias_vende…).
//                 Si no pones un grupo, usa las frases normales.
//
//  CÓMO SE ESCRIBE
//  · Cada frase entre comillas simples '…' y terminada en coma. Añade todas las que quieras.
//  · Si una frase lleva apóstrofo ('), escríbela entre comillas dobles: "Soy O'Brien".
//  · [ ] abre y cierra una lista de frases; detrás del ] va una coma: ],
//  · { } agrupa (saludos, frases, cada cliente); detrás del } va una coma: },
//  · Para añadir un cliente nuevo, copia un bloque entero desde { hasta }, y pégalo debajo.
// ═══════════════════════════════════════════════════════════════════════════
export const ESPECIALES = [
    {
        id: 'guille',
        nombre: 'Guillermo',
        oficio: 'Fisioterapeuta fan de Pokemon',
        saludo: {
            godpack: [
                'Vengo de tratar a un Pokemon y tengo un sobre de {coleccion} que me juran que es God Pack. Sin abrir. Te lo dejo barato, pero hoy.',
            ],
            vg10: [
                'Necesito comprarme mas espadas, me deshago de lo último que me queda. Un {carta} en VG 10, impecable.',
            ],
            caja: [
                'Un paciente me pagó la sesión con una caja de {coleccion} precintada. Yo prefiero el dinero, te la dejo baratita.',
                'Tengo una caja de {coleccion} muerta de risa en la consulta. ¿La quieres? Precio de amigo.',
            ],
            carta: [
                'Entre sesión y sesión me ha llegado un {carta}. Ya lo tengo repetido, te lo dejo por debajo de mercado.',
                'Oye, un {carta} en perfecto estado, sin una sola lesión. Te hago buen precio.',
            ],
        },
        famaMinima: 2,
        honrado: 0.85,
        cede: 'normal',
        frases: {
            se_va: ['En fin, paso.'],
            ofendido: ['Mira que he intentado ser amable...'],
        },
    },
    {
        id: 'pura',
        nombre: 'Doña Pura',
        oficio: 'heredó la colección de su hijo',
        saludo: {
            caja: [
                'Mi hijo se fue a estudiar fuera y me dejó una caja de {coleccion} sin abrir. Yo de esto no entiendo…',
            ],
            carta: [
                'Tengo una carta de esas brillantes, {carta}. Me han dicho que vale algo.',
            ],
        },
        famaMinima: 1,
        honrado: 0.95,
        cede: 'facil',
    },
    {
        id: 'toni',
        nombre: 'Toni «el Rápido»',
        oficio: '«conozco a un tío que conoce a otro tío»',
        saludo: {
            godpack: [
                'Ey, ¿tienes un minuto? Me ha llegado un God Pack de {coleccion}. Precintado. Palabra.',
            ],
            carta: [
                'Tengo un {carta} que te va a encantar. No preguntes de dónde lo he sacado.',
            ],
        },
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
        saludo: {
            caja: [
                'Me ha entrado un lote y hay una caja de {coleccion}. A mí no me sirve; a usted quizá sí.',
            ],
            vg10: [
                'Entre unos papeles viejos apareció un {carta} gradeado. VG 10, dice la etiqueta.',
            ],
        },
        famaMinima: 3,
        honrado: 0.7,
        cede: 'normal',
    },
    {
        id: 'la-marquesa',
        nombre: 'La Marquesa',
        oficio: 'coleccionista de alto nivel',
        saludo: {
            vg10: [
                'Me han hablado muy bien de su tienda. Tengo un {carta} en VG 10 que quizá le interese… si sabe apreciarlo.',
            ],
            carta: [
                'Busco casa para un {carta} muy especial. Solo lo vendo a quien sepa lo que tiene entre manos.',
            ],
        },
        famaMinima: 5,
        honrado: 0.98,
        cede: 'duro',
        frases: {
            rechaza_vende: ['Querido, esto no es un mercadillo. {precio}.'],
            ofendido: ['Creo que me he equivocado de tienda.'],
        },
    },
];
