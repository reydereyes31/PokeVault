// ═══════════════════════════════════════════════════════════════════════════
//  FRASES DE LOS CLIENTES DEL MOSTRADOR
//  Añade, quita o cambia todas las que quieras: el juego elige una al azar.
//  · Cada frase va entre comillas y termina en coma.
//  · {oferta} se cambia por lo que tú le has ofrecido o pedido.
//  · {precio} se cambia por su nuevo precio (o el que pide).
//  · {carta} se cambia por el nombre de la carta.
//  Si un grupo se queda vacío, el juego usa una frase de reserva.
// ═══════════════════════════════════════════════════════════════════════════
export const FRASES = {

    // ── El cliente TE VENDE una carta y le ofreces menos de lo que pide (te contraoferta)
    rechaza_vende: [
        '¿{oferta}? No, no. Te lo dejo en {precio}.',
        'Venga, {precio} y es tuya.',
        'Eso es muy poco… {precio}.',
        'Por ese precio mejor me la quedo. {precio}, última oferta.',
        '¿{oferta}? Esa carta vale más y lo sabes. {precio}.',
        'Hmm… si me das {precio}, trato.',
        'No me hagas esto. {precio} y nos olvidamos.',
        'He visto ofertas mejores en el mercadillo. {precio}.',
        'Me costó mucho conseguirla. Menos de {precio} no.',
        'Ni para ti ni para mí: {precio}.',
    ],

    // ── El cliente TE COMPRA una carta y le pides más de lo que ofrece (te contraoferta)
    rechaza_compra: [
        'Uf, tanto no. Te doy {precio} y es mi última palabra… casi.',
        '¿{oferta}? Ni de broma. {precio}.',
        'Mmm… {precio}, ¿hace?',
        'Eso no tiene ningún sentido. Te doy {precio}.',
        'En la tienda de enfrente me la dejan más barata. {precio}.',
        '¿Tanto? Mi paga no da para eso. {precio}.',
        'Venga, hombre… {precio} y me la llevo ahora mismo.',
        'Subo un poco: {precio}. Más no puedo.',
        'Por {oferta} me compro un sobre y me arriesgo. Te doy {precio}.',
    ],

    // ── Tu oferta es un INSULTO (muy lejos de lo que pide): se pica y la vela baja de golpe
    ofendido: [
        '¿Me estás tomando el pelo?',
        '¿{oferta}? ¿Tú sabes lo que es esto?',
        'Vaya cara tienes…',
        'Eso es una falta de respeto.',
        'Ja. Ja. Qué gracioso. {precio}, y no me hagas perder el tiempo.',
        'Con ofertas así no vamos a ningún lado.',
        'Me estás ofendiendo. Última vez: {precio}.',
        '¿{oferta}? ¡Si eso no paga ni el plástico de la funda!',
    ],

    // ── Se va enfadado (tercer «no», vela apagada u oferta ridícula)
    se_va: [
        '¡Pues me voy a otra tienda!',
        '¿Tú estás de broma? Adiós.',
        'Así no hay manera…',
        'Aquí no vuelvo.',
        'Pues nada. Ya le diré a todo el mundo cómo tratas a los clientes.',
        'He perdido la tarde. Hasta nunca.',
        'Me llevo la carta y mi dinero a otra parte.',
    ],

    // ── Acepta tu oferta después de regatear
    acepta: [
        'Vaaale… trato.',
        'Está bien, tú ganas.',
        'Hmm… de acuerdo.',
        'Venga, va. Por ser tú.',
        'Me lo pones difícil… pero sí.',
        'Trato. Pero la próxima me invitas a un sobre.',
    ],

    // ── Cerráis trato y te COMPRA la carta
    gracias_compra: [
        '¡Genial, muchas gracias!',
        '¡Por fin! La llevaba buscando meses.',
        '¡Qué ilusión! Gracias.',
        'Perfecta para mi mazo. ¡Gracias!',
    ],

    // ── Cerráis trato y te VENDE la carta
    gracias_vende: [
        '¡Trato hecho! Que la disfrutes.',
        'Cuídamela bien, ¿eh?',
        'En buenas manos queda.',
        '¡Hecho! Un placer.',
    ],

    // ── Le dices que no (o no tienes la carta)
    despedida: [
        '¡Otra vez será!',
        'Nada, otro día vuelvo.',
        'Vale, vale. Hasta luego.',
    ],
    // ── Teléfono (1.93): la lupa le pilla una falsificación (y cuelga)
    pillado: [
        'Vaya… a mí me lo vendieron como bueno. Mejor cuelgo.',
        '¿Falsa? Pues no lo sabía, de verdad. Adiós.',
    ],
    // ── Teléfono (1.93): tasas lo que trae y no le pillas nada
    tasar_ok: [
        '¿Lo ves? Todo en orden.',
        'Mira lo que quieras, no tengo nada que esconder.',
    ],
    no_la_tienes: [
        'Vaya… pues lo buscaré en otro sitio.',
        'Qué pena. Si te llega, guárdamela.',
        'Bueno, seguiré buscando.',
    ],
};
