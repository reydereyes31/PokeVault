// ═══════════════════════════════════════════════════════════════════════════
//  CLIENTES ESPECIALES (los que llaman por teléfono)
//  Te llaman al teléfono de la tienda (pestaña «Llamadas entrantes»).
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
//  · honrado    → de 0 a 1: probabilidad de que lo que trae sea auténtico.
//                 0.85 = de verdad el 85 % de las veces; 0.35 = solo el 35 %.
//                 Si es falso: la carta o el slab van a «Falsificaciones» del álbum,
//                 a la caja le faltan sobres y el «God Pack» es un sobre normal.
//  · cede       → 'facil', 'normal' o 'duro': cuánto se deja regatear.
//  · frases     → (opcional) sus propias frases para regatear, con los mismos grupos
//                 que js/frases.js (rechaza_vende, ofendido, se_va, acepta, gracias_vende…).
//                 Si no pones un grupo, usa las frases normales.
//                 Dos grupos solo de teléfono (1.93):
//                     pillado:  [ ... ]   cuando la lupa le pilla una falsificación (y cuelga)
//                     tasar_ok: [ ... ]   cuando tasas lo que trae y no le pillas nada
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
                'Oye, un paciente me juró tras un masaje que este sobre de {coleccion} es God Pack. No lo abro que me pongo nervioso, ¿te lo quedas?',
                'Acabo de salir de la clínica con esto: un sobre de {coleccion} que promete ser God Pack. Si te late el corazón como a mí, es tuyo.',
                'Entre tú y yo, un cliente muy agradecido me dejó este supuesto God Pack de {coleccion}. Prefiero soltarlo hoy y descansar tranquilo.',
                'Tengo las manos finas y noto el peso: este sobre de {coleccion} huele a God Pack. Sin abrir, te hago precio de amigo.',
                'Me lo pagó un entrenador con la espalda destrozada: dice que es un God Pack de {coleccion}. Tú sabes más de esto que yo, llévatelo.',
                'Hoy cerré pronto la camilla y me encontré con este sobre de {coleccion}. Dicen que viene cargado hasta arriba, puro God Pack.',
                'No te voy a engañar, me tiembla el pulso con este sobre de {coleccion}. Me aseguraron que es God Pack, ¿te arriesgas?',
                'Un paciente me dio este sobre de {coleccion} como propina y me dijo "es un God Pack, fiera". Te lo dejo bien de precio.',
                'Tengo un presentimiento de fisio: este sobre de {coleccion} tiene una pinta tremenda de God Pack. Llévatelo antes de que me arrepienta.',
            ],
            vg10: [
                'Necesito comprarme mas espadas, me deshago de lo último que me queda. Un {carta} en VG 10, impecable.',
                'Mira esta postura: un {carta} en VG 10, recto como una vela y sin una sola contractura. Una joya.',
                'Le hice una revisión completa y este {carta} está de diez. VG 10, perfecto para tu vitrina.',
                'Me da pena soltarlo, pero necesito espacio en la clínica. Te traigo un {carta} VG 10, alineación perfecta.',
                'Como diría en consulta, este {carta} está en plena forma: VG 10, cero daños y listo para brillar.',
                'Si buscas algo sin ni una lesión, mira este {carta} en VG 10. Lo he cuidado mejor que a mis pacientes.',
                'Necesito liquidez para renovar las camillas, así que suelto este {carta} VG 10. Una pieza de museo.',
                'Te traigo un {carta} certificado en VG 10. Esquinas perfectas, superficie limpia y ni un rasguño.',
                'Un paciente me ayudó a conseguirlo y ahora te lo paso a ti: un {carta} en VG 10, digno de campeón.',
                'Esto es calidad clínica, amigo: un {carta} VG 10 que da gusto mirar. Dime una cifra razonable.',
            ],
            caja: [
                'Un paciente me pagó la sesión con una caja de {coleccion} precintada. Yo prefiero el dinero, te la dejo baratita.',
                'Tengo una caja de {coleccion} muerta de risa en la consulta. ¿La quieres?',
                'Me trajeron una caja de {coleccion} sellada por quitar un dolor de cuello. A mí me hace falta el efectivo, ¿te interesa?',
                'Entre vendas y cremas me he quedado sin sitio para esta caja de {coleccion}. Está impecable, precintada de fábrica.',
                'Te traigo una caja de {coleccion} que huele a nostalgia y a sobres nuevos. Te la dejo a buen precio para hacer hueco.',
                'La tengo guardada en el armario de las toallas y me da miedo abrirla. Caja de {coleccion} intacta, toda tuya.',
                'Un cliente me dejó esta caja de {coleccion} a cuenta de un bono de sesiones. Prefiero venderla hoy y cuadrar cuentas.',
                'Mira qué bien me ha quedado el empaquetado: una caja de {coleccion} sin abrir y con el precinto perfecto.',
                'Pasaba por aquí después de la última cita y me acordé de ti. Tengo esta caja de {coleccion} esperando dueño.',
                'La iba a sortear en la clínica, pero prefiero dártela a ti que la vas a disfrutar. Caja de {coleccion} bien guardada.',
            ],
            carta: [
                'Entre sesión y sesión me ha llegado un {carta}. Ya lo tengo repetido, te lo dejo por debajo de mercado.',
                'Oye, un {carta} en perfecto estado, sin una sola lesión. Te hago buen precio.',
                'Mira lo que me ha caído hoy en el descanso: un {carta} limpísimo. Lo tenía repe y pensé en tu tienda.',
                'Este {carta} ha pasado el chequeo médico con nota. Sin dobleces, sin marcas, listo para jugar o guardar.',
                'Te traigo un {carta} que es un clásico. Yo ya tengo el mío en el álbum, así que te lo pongo fácil.',
                'Después de todo el día tratando hombros, me apetecía pasarme y dejarte este {carta}. Está impecable.',
                'No te lo vas a creer, pero un paciente me cambió un {carta} por un vendaje. Te lo dejo baratito.',
                'Aquí tienes un {carta} bien conservado, de los que no necesitan rehabilitación. ¿Cuánto me das?',
                'Aproveché que no vino el último paciente para traer este {carta}. Cero rasguños, te lo llevas de lujo.',
                'Si te falta un {carta} sano y salvo para el stock, este es el tuyo. Te hago precio de colega.',
            ],
        },
        famaMinima: 2,
        honrado: 0.85,
        cede: 'normal',
        frases: {
            pillado: [
                'Vaya... a mí me lo vendieron como bueno, te lo juro por mi camilla.',
                'Uf, me han hecho una contractura en el orgullo. Mejor cuelgo.',
            ],
            tasar_ok: [
                '¿Ves? Te dije que estaba sano como un roble.',
                'Mira con lupa todo lo que quieras, aquí no hay lesión.',
            ],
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
        frases: {
            pillado: [
                '¡Ay, Dios mío! Mi hijo me dijo que era de verdad…',
                'Qué vergüenza, hijo. Yo no sabía nada, de verdad.',
            ],
            tasar_ok: [
                'Pues claro que es buena, era de mi hijo.',
                'Mírela, mírela, que yo no tengo prisa.',
            ],
        },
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
            pillado: [
                'Eh, eh, tranqui… yo no sé nada, me la pasó un colega. Me piro.',
                '¿Falsa? Bueno, bueno… ya te llamaré otro día.',
            ],
            tasar_ok: [
                '¿Lo ves, jefe? Género del bueno.',
                'Te lo dije: ni preguntas ni problemas.',
            ],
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
        frases: {
            pillado: [
                'Caramba… me temo que el lote no era lo que parecía. Disculpe las molestias.',
                'Una falsificación, ¿eh? Tendré que hablar con mi proveedor. Buenas tardes.',
            ],
            tasar_ok: [
                'Como ve, todo en regla.',
                'Me parece bien que lo compruebe: la confianza se gana.',
            ],
        },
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
            pillado: [
                'Esto es inaudito. Alguien va a tener que darme explicaciones.',
                'Qué bochorno. Olvide que le he llamado.',
            ],
            tasar_ok: [
                '¿Desconfía de mí? Entiendo… sea, compruébelo.',
                'Por supuesto que es auténtico, querido.',
            ],
            rechaza_vende: ['Querido, esto no es un mercadillo. {precio}.'],
            ofendido: ['Creo que me he equivocado de tienda.'],
        },
    },
];
