const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { exec } = require('child_process');
const { create } = require('youtube-dl-exec');
const youtubedl = create('/usr/local/bin/yt-dlp');
const { track, countWords } = require('../services/statsService');
const { buildSocialReply, classifyLink } = require('../services/socialService');
const { uploadOrAttachFile } = require('../utils/fileUploader');
const { MAX_UPLOAD_LABEL } = require('../constants');

// Enlaces que Aurora procesa automáticamente (el detalle fino lo decide classifyLink)
const AUTO_LINK_REGEX = /https?:\/\/(?:[a-z0-9-]+\.)*(?:(?:tiktok|twitter|x|instagram|facebook)\.com\/|pinterest\.[a-z.]+\/pin\/|pin\.it\/)[^\s]+/i;

module.exports = {
    name: 'messageCreate',
    async execute(message) {
        if (message.author.bot) return;
        countWords(message); // cuenta palabras antes que nada

        const content = message.content;

        // --------------------------------------------------
        // 1. SISTEMA CLÁSICO: !togif
        // --------------------------------------------------
        if (content.toLowerCase() === '!togif') {
            let videoUrl = null;
            track('!togif', message.guildId, message.author.id);
            const processingMsg = await message.reply("Analizando solicitud...");

            if (message.reference && message.reference.messageId) {
                const repliedMessage = await message.channel.messages.fetch(message.reference.messageId);
                const attachment = repliedMessage.attachments.find(att => att.contentType && att.contentType.startsWith('video/'));
                if (attachment) videoUrl = attachment.url;

                if (!videoUrl) {
                    const urlMatch = repliedMessage.content.match(/https?:\/\/[^\s]+/);
                    if (urlMatch) videoUrl = urlMatch[0];
                }
            } else {
                const recentMessages = await message.channel.messages.fetch({ limit: 20 });
                for (const msg of recentMessages.values()) {
                    const attachment = msg.attachments.find(att => att.contentType && att.contentType.startsWith('video/'));
                    if (attachment) {
                        videoUrl = attachment.url;
                        break;
                    }
                    const urlMatch = msg.content.match(/https?:\/\/[^\s]+/);
                    if (urlMatch) {
                        videoUrl = urlMatch[0];
                        break;
                    }
                }
            }

            if (!videoUrl) {
                return processingMsg.edit("Error: No se encontró ningún archivo de video o enlace válido en el contexto actual.");
            }

            const inputPath = path.join(__dirname, `input_pref_${Date.now()}_video.mp4`);
            const outputPath = path.join(__dirname, `aurora_pref_${Date.now()}.gif`);

            try {
                await processingMsg.edit("Descargando archivo multimedia...");

                if (videoUrl.includes('discordapp.com') || videoUrl.includes('discord.net')) {
                    const response = await axios({ method: 'GET', url: videoUrl, responseType: 'stream' });
                    const writer = fs.createWriteStream(inputPath);
                    response.data.pipe(writer);
                    await new Promise((resolve, reject) => { writer.on('finish', resolve); writer.on('error', reject); });
                } else {
                    await youtubedl(videoUrl, { output: inputPath, format: 'w', noWarnings: true });
                }

                await processingMsg.edit("Procesando fotogramas y optimizando formato...");

                const ffmpegCmd = `ffmpeg -i "${inputPath}" -vf "fps=15,scale=500:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" -c:v gif "${outputPath}" -y`;

                await new Promise((resolve, reject) => {
                    exec(ffmpegCmd, (error) => {
                        if (error) reject(error);
                        else resolve();
                    });
                });

                const { payload } = await uploadOrAttachFile(outputPath, {
                    content: "Conversión finalizada.",
                    tooLargeMessage: `El archivo generado excede el límite de ${MAX_UPLOAD_LABEL} de Discord. Enlace de descarga disponible:`,
                    onLargeFile: () => processingMsg.edit(`El archivo resultante excede el límite de ${MAX_UPLOAD_LABEL}. Transfiriendo a servidor temporal...`)
                });
                await processingMsg.edit(payload);

            } catch (error) {
                console.error("[Error !togif]:", error.message);
                await processingMsg.edit("Ocurrió un error interno al intentar procesar el archivo multimedia.");
            } finally {
                if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
                if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
            }

            return;
        }

        // --------------------------------------------------
        // 2. ENLACES SOCIALES: X, TikTok, Instagram, Facebook, Pinterest
        //    (toda la lógica vive en socialService.buildSocialReply)
        // --------------------------------------------------
        const rawLink = content.match(AUTO_LINK_REGEX)?.[0];
        if (!rawLink) return;

        const platform = classifyLink(rawLink);
        if (!platform) return; // p. ej. publicaciones de Facebook que no son video: se ignoran en silencio

        track(`auto:${platform}`, message.guildId, message.author.id);
        const processingMsg = await message.reply("Analizando contenido...");
        let cleanupPath = null;

        try {
            const result = await buildSocialReply(rawLink);
            if (!result) {
                await processingMsg.delete().catch(() => { });
                return;
            }

            cleanupPath = result.cleanupPath;
            await processingMsg.edit(result.payload);

            // Ocultar previsualización original del usuario (con un pequeño retraso para que cargue la nuestra)
            setTimeout(() => message.suppressEmbeds(true).catch(() => { }), 1500);

        } catch (error) {
            console.error(`[Error ${platform}] ${rawLink}:`, error.message);
            if (['facebook', 'pinterest'].includes(platform)) {
                // Estos módulos fallan en silencio: si no se pudo, simplemente no estorbamos
                await processingMsg.delete().catch(() => { });
            } else {
                await processingMsg.edit("Fallo al verificar el contenido del enlace provisto.").catch(() => { });
                setTimeout(() => processingMsg.delete().catch(() => { }), 3000);
            }
        } finally {
            if (cleanupPath && fs.existsSync(cleanupPath)) {
                try { fs.unlinkSync(cleanupPath); } catch { }
            }
        }
    }
};
