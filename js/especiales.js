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
        id: 'edu',
        nombre: 'Eduardo',
        oficio: 'Delineante',
        saludo: {
            caja: [
                'He  bajado al chino a por unas patatas y tenian una caja de {coleccion} sin abrir. Se la he tenido que comprar claro.',
                'He pillado esta caja de {coleccion} en vez de pagar la luz. Si me la cortan al menos me entretengo abriendo cartón, o me la compras tú.',
                'La tenía ocupando sitio encima del teclado y me estaba dando ansiedad. Caja de {coleccion}, llévatela antes de que la tire.',
                'Un día de estos me tira un coche cruzando, pero hoy me tocó comprar esta caja de {coleccion}. Hazme una oferta y acabemos rápido.',
                'Me ha llegado una caja de {coleccion} y la verdad es que no tengo ni ganas de quitarle el plástico. Todo tuyo.',
                'Entre entregar planos mal pagados y dormir 4 horas, me dio por comprar esta caja de {coleccion}. Sálvame un poco la ruina.',
                'Si me da algo ahora mismo al menos que se quede la caja de {coleccion} en buenas manos. Dime un número y ni lo pienso.',
                'Me la vendió un colega que está peor que yo. Caja de {coleccion} sin abrir, porque abrirla ya implicaba un esfuerzo.',
                'He bajado a respirar un poco y he vuelto con esta caja de {coleccion}. Mi gestión financiera es un suicidio lento, ya lo sé.',
                'Toma, una caja de {coleccion}. Ni la mires mucho que me aburro solo de estar aquí de pie.',
                'Me hacía falta un motivo para levantarme hoy y no lo encontré, pero compré esta caja de {coleccion}. ¿Cuánto das?',
            ],
            carta: [
                'Que dice un cliente que me daba esto por hacerle los planos, {carta}. Ójala ir a comisión y no esta mierda.',
                'Aquí tienes un {carta}. Me lo he encontrado haciendo limpieza entre mis ganas de vivir y unas facturas sin pagar.',
                'Toma, un {carta}. Me iba a quedar con él, pero para qué, si mañana me puede caer un ladrillo en la cabeza.',
                'Me lo pagó un arquitecto en vez de hacerme el Bizum. Un {carta}, dame algo que me pague el café y el tabaco.',
                'Un {carta} bien cuidado, ironías de la vida que cuide mejor un cacho de cartón que a mí mismo. ¿Cuánto?',
                'Estaba esperando a que terminara de renderizar el programa y me dio por traer este {carta}. Hazme oferta antes de que me duerma.',
                'No sé ni cuánto vale este {carta} ni me importa mucho, la verdad. Si me da para cenar algo decente, me vale.',
                'Si te soy sincero, me da pereza hasta guardarlo en el álbum. Toma el {carta} y dime una cifra que no dé vergüenza.',
                'Dicen que este {carta} sube de valor. Yo solo quiero dinero hoy por si mañana no estoy. Trato rápido.',
                'Te traigo un {carta} que ni me gusta. Acepto dinero o una excusa válida para no ir a trabajar mañana.',
                'Mira, un {carta}. Lo he sacado de un cajón donde guardo las cosas que no me apetece tirar todavía.',
            ],
        },
        famaMinima: 1,
        honrado: 0.65,
        cede: 'duro',
        frases: {
            pillado: [
                'Eso me pasa por fiarme del de la esquina, que mucho hablar...',
                'No te lo crees ni tú, si lo he comprao en el estanco de abajo.',
                'Pues nada, me han timado otra vez. Un día normal en mi vida, la verdad.',
                'A ver, yo delineo, no imprimo billetes ni falsifico cartones. Si es falsa, pues una decepción más pa la colección.',
                'Me la colaron a mí primero, o sea que tampoco me vengas de Sherlock Holmes. Qué pereza todo.',
                'Si es falsa me viene hasta bien, así me confirman que tengo la suerte en números negativos.',
                'Mira, si me dices que es falsa me ahorro el disgusto de haberla comprado bien. Me da exactamente igual.',
                'Tampoco es que me sorprenda, nada en mi vida sale bien a la primera. ¿Me la devuelves o la tiras tú?',
                'Qué ojo tienes, macho. Llega a ser así de fino el jefe revisando los planos y me echaban ayer.',
                'Bueno, pues otro clavo más pa mi ataúd financiero. No pasa nada, estoy acostumbrado.',
                'Yo qué sé, tío, a simple vista brillaba y me bastaba. No me apetece ni discutir.',
                'Si es falsa me la quedo pa ponerla de posavasos. Tampoco voy a llorar por un cacho de papel.',
            ],
            tasar_ok: [
                'No entiendo que necesidad de hacer eso...',
                'Pero que vas a mirar con la lupa...Que no le he escupido',
                'Sí, sí, mírala bien no vaya a ser que tenga una esquina triste como yo.',
                'Tanto análisis pa un cacho de cartón… ni que estuvieras firmando un proyecto de obra.',
                'Ah, ¿que es buena? Pues mira, algo decente ha salido de mi casa hoy. Un milagro.',
                'Ya está, ¿no? Venga, suelta el veredicto que tengo que volver a mi silla y seguir odiando el lunes.',
                'No hacía falta tanto drama pa comprobarla, si yo no tengo energía ni pa intentar estafar.',
                'Mírala si te hace ilusión. Al menos tú le pones ganas a tu curro, yo ya tiré la toalla.',
                'Bueno, parece que pasó el examen. Me siento un poco menos fracasado durante cinco segundos.',
                'Sí, es auténtica, como mi cansancio crónico. ¿Pasamos ya al precio o seguimos mirándola?',
                'Tanto foco y tanta historia… te ha faltado hacerle un análisis de sangre. Dime cuánto vale y ya.',
                'Qué profesional todo. Yo cuando reviso un plano lo miro dos segundos y rezo para que no se caiga el edificio.',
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
