const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');
const { AttachmentBuilder } = require('discord.js');
const constants = require('../constants');

const MAX_UPLOAD_BYTES = constants.MAX_UPLOAD_BYTES;
// Valores por defecto por si constants.js no los define
const CATBOX_URL = constants.CATBOX_URL || 'https://litterbox.catbox.moe/resources/internals/api.php';
const CATBOX_TTL = constants.CATBOX_TTL || '24h';

/** Sube un archivo a Litterbox y devuelve la URL temporal. Lanza error si falla. */
async function uploadToCatbox(filePath) {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('time', CATBOX_TTL);
    form.append('fileToUpload', fs.createReadStream(filePath));

    const response = await axios.post(CATBOX_URL, form, {
        headers: form.getHeaders(),
        maxBodyLength: Infinity,
        maxContentLength: Infinity
    });
    return response.data;
}

/**
 * Adjunta el archivo si cabe en el límite de Discord; si no, lo sube a Litterbox.
 * Devuelve { payload, actualFilePath } listo para editReply()/edit().
 *
 * opciones:
 *   content          texto del mensaje cuando se adjunta el archivo
 *   tooLargeMessage  texto previo al enlace cuando el archivo es demasiado grande
 *   onLargeFile      callback async que se ejecuta justo antes de subir (para avisar al usuario)
 */
async function uploadOrAttachFile(filePath, { content = ' ', tooLargeMessage, onLargeFile } = {}) {
    const stats = fs.statSync(filePath);
    const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
    const limitMB = (MAX_UPLOAD_BYTES / 1024 / 1024).toFixed(2);
    console.log(`[Upload] ${filePath} -> ${sizeMB}MB (límite: ${limitMB}MB)`);

    if (!Number.isFinite(MAX_UPLOAD_BYTES)) {
        throw new Error('MAX_UPLOAD_BYTES no está definido: revisa que src/constants.js exporte ese valor.');
    }

    if (stats.size <= MAX_UPLOAD_BYTES) {
        const attachment = new AttachmentBuilder(filePath);
        // Devolvemos el payload de Discord Y la ruta para borrarla después
        return { payload: { content, files: [attachment] }, actualFilePath: filePath };
    }

    try {
        if (onLargeFile) await onLargeFile();
        const url = await uploadToCatbox(filePath);
        const prefix = tooLargeMessage || `Archivo demasiado grande para adjuntar (Expira en ${CATBOX_TTL}):`;
        return { payload: { content: `${prefix}\n${url}`, files: [] }, actualFilePath: filePath };
    } catch (error) {
        console.error("Error al subir a Catbox:", error.message, error.response?.status || '', error.response?.data || '');
        // Evitamos que el error 504 rompa el bot
        return {
            payload: { content: `El archivo pesa ${sizeMB}MB (límite ${limitMB}MB) y el servidor temporal (Catbox) falló: ${error.message}`, files: [] },
            actualFilePath: filePath
        };
    }
}

module.exports = { uploadOrAttachFile, uploadToCatbox, CATBOX_TTL };
