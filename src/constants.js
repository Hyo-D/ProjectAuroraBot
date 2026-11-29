// Valores globales ajustables del bot.
// Discord subió el límite gratuito de subida a 20 MB (agosto 2026).
// Dejamos 0.5 MB de margen por el overhead del multipart/embeds.
// Se puede sobreescribir con MAX_UPLOAD_MB en el .env.
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || 19.5;

module.exports = Object.freeze({
    MAX_UPLOAD_MB,
    MAX_UPLOAD_BYTES: MAX_UPLOAD_MB * 1024 * 1024,
    MAX_UPLOAD_LABEL: `${Math.round(MAX_UPLOAD_MB)}MB`, // para mensajes al usuario
    CATBOX_URL: 'https://litterbox.catbox.moe/resources/internals/api.php',
    CATBOX_TTL: '24h',
});
