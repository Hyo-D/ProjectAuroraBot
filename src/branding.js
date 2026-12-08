// Identidad visual y de voz del bot, todo en un solo lugar.
// Cambia aquí y se actualiza en todos los embeds, mensajes de estado y la presencia.
const { ActivityType } = require('discord.js');

const NAME = 'Aurora';

// Paleta de marca (hex). Ajusta a tu gusto cuando tengas listo el avatar/banner.
const COLORS = Object.freeze({
    primary: '#7C5CFF', // embeds generales
    accent: '#3DDCC5',  // detalles / resultados positivos de media
    success: '#3DDC97',
    error: '#FF5C7A',
    neutral: '#2F3136', // /about
});

const FOOTER = `${NAME} ✦`;
const footer = extra => ({ text: extra ? `${FOOTER} | ${extra}` : FOOTER });

// Emojis de estado (puedes cambiarlos por emojis personalizados: '<:nombre:id>').
const EMOJIS = Object.freeze({
    loading: '✨',
    ok: '🌌',
    error: '💥',
    download: '📥',
    stats: '📊',
});

// Frases de estado. Cada clave es un arreglo: se elige una al azar.
// Agrega, quita o reescribe frases para darle el tono que quieras al bot.
const PHRASES = Object.freeze({
    analyzing: [
        'Analizando solicitud...',
        'Echándole un ojo a esto...',
        'Mirando qué tenemos aquí...',
    ],
    analyzingLink: [
        'Analizando contenido...',
        'Revisando ese enlace...',
        'Dándole una checada al link...',
    ],
    downloading: [
        'Descargando archivo multimedia...',
        'Trayendo el archivo...',
        'Bajando el archivo, un momento...',
    ],
    processing: [
        'Procesando fotogramas y optimizando formato...',
        'Cocinando el GIF...',
        'Pintando fotograma por fotograma...',
    ],
    uploadingLarge: [
        'Transfiriendo archivo pesado a servidor temporal...',
        'Está pesado, lo subo a un servidor temporal...',
    ],
    done: [
        'Conversión finalizada.',
        '¡Listo!',
        'Todo listo ✨',
    ],
});

/** Devuelve una frase al azar de PHRASES[key]. Si la clave no existe, devuelve la clave. */
function msg(key) {
    const list = PHRASES[key];
    if (!list || list.length === 0) return key;
    return list[Math.floor(Math.random() * list.length)];
}

// Estados que rota el bot. `{servers}` se reemplaza por el número de servidores.
const PRESENCES = [
    { type: ActivityType.Watching, name: 'tus links ✨' },
    { type: ActivityType.Watching, name: '{servers} servidores' },
    { type: ActivityType.Playing, name: '/resumen para ponerte al día' },
    { type: ActivityType.Listening, name: '/shazam' },
];
const PRESENCE_INTERVAL_MS = 5 * 60_000;

/** Inicia la presencia rotativa. Llamar una vez desde ready.js. */
function startPresence(client) {
    let i = 0;
    const apply = () => {
        const p = PRESENCES[i % PRESENCES.length];
        i++;
        client.user.setPresence({
            status: 'online',
            activities: [{
                type: p.type,
                name: p.name.replace('{servers}', String(client.guilds.cache.size)),
            }],
        });
    };
    apply();
    return setInterval(apply, PRESENCE_INTERVAL_MS);
}

module.exports = Object.freeze({
    NAME, COLORS, FOOTER, footer, EMOJIS, PHRASES, msg, PRESENCES, startPresence,
});
