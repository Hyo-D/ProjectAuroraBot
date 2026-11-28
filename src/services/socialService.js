const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const axios = require('axios');
const { create } = require('youtube-dl-exec');
const youtubedl = create('/usr/local/bin/yt-dlp');
const { downloadAndPrepareSocialVideo } = require('./videoService');
const { embedLink, switchButton } = require('../utils/embedProviders');

const downloadButton = () => new ButtonBuilder()
    .setCustomId('download_social_content')
    .setLabel('Descargar')
    .setStyle(ButtonStyle.Primary)
    .setEmoji('📥');

const cleanTrailing = link => link.replace(/[.,;!?)]+$/, '');

const HOSTS = {
    twitter: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:twitter|x)\.com\//i,
    tiktok: /^https?:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\//i,
    instagram: /^https?:\/\/(?:[a-z0-9-]+\.)*instagram\.com\//i,
    facebook: /^https?:\/\/(?:[a-z0-9-]+\.)*facebook\.com\//i,
    pinterest: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:pinterest\.[a-z.]+\/pin\/|pin\.it\/)/i,
};

/**
 * Devuelve la plataforma del enlace ('twitter' | 'tiktok' | 'instagram' |
 * 'facebook' | 'pinterest') o null si no es compatible / no vale la pena procesarlo
 * (p. ej. publicaciones de Facebook que no son video).
 */
function classifyLink(rawLink) {
    const link = cleanTrailing(rawLink);
    const platform = Object.keys(HOSTS).find(p => HOSTS[p].test(link));
    if (!platform) return null;

    if (platform === 'facebook') {
        const downloadable = ['/reels/', '/share/v/', '/share/r/', '/watch/', 'video.php'].some(p => link.includes(p));
        if (!downloadable) return null;
        if (link.includes('/watch/') && !link.includes('?v=')) return null;
    }
    return platform;
}

/** Revisa con yt-dlp si el enlace tiene video. Devuelve false si no se pudo extraer. */
async function probeHasVideo(link) {
    try {
        const metadata = await youtubedl(link, { dumpJson: true, noWarnings: true });
        return metadata.duration > 0 || (metadata.vcodec && metadata.vcodec !== 'none');
    } catch {
        console.log(`[Aviso] yt-dlp no pudo extraer metadatos de ${link}.`);
        return false;
    }
}

/**
 * Devuelve { payload, cleanupPath } listo para editReply()/edit().
 * Devuelve null si el enlace no es compatible.
 */
async function buildSocialReply(rawLink) {
    const link = cleanTrailing(rawLink);
    const platform = classifyLink(link);
    if (!platform) return null;

    // ---------- X / TWITTER ----------
    if (platform === 'twitter') {
        const cleanLink = link.split('?')[0]; // también evita pasar de 100 chars en customId
        const embedUrl = embedLink('twitter', cleanLink, 0);
        let hasVideo = false;

        try {
            const apiUrl = cleanLink.replace(/(?:www\.)?(?:twitter|x)\.com/gi, 'api.fxtwitter.com');
            const res = await axios.get(apiUrl);
            const tweetData = res.data.tweet || res.data;
            const media = tweetData?.media?.all || [];
            hasVideo = media.some(m => m.type === 'video' || m.type === 'gif');
        } catch {
            hasVideo = true; // fallback seguro: si la API falla, asumimos que podría haber video
        }

        const buttons = [
            new ButtonBuilder()
                .setCustomId(`translate_fx|${cleanLink}`)
                .setLabel('Traducir')
                .setStyle(ButtonStyle.Secondary),
            switchButton(embedUrl)
        ];
        if (hasVideo) buttons.push(downloadButton());

        return {
            payload: { content: embedUrl, embeds: [], components: [new ActionRowBuilder().addComponents(buttons)] },
            cleanupPath: null
        };
    }

    // ---------- INSTAGRAM ----------
    if (platform === 'instagram') {
        const embedUrl = embedLink('instagram', link, 0);
        const hasVideo = await probeHasVideo(link);

        const buttons = [switchButton(embedUrl)];
        if (hasVideo) buttons.push(downloadButton());

        return {
            payload: { content: embedUrl, embeds: [], components: [new ActionRowBuilder().addComponents(buttons)] },
            cleanupPath: null
        };
    }

    // ---------- TIKTOK ----------
    if (platform === 'tiktok') {
        const embedUrl = link.replace(/(?:www\.)?(?:vm\.|vt\.|v\.)?tiktok\.com/gi, 'tnktok.com');
        const hasVideo = await probeHasVideo(link);
        const components = hasVideo ? [new ActionRowBuilder().addComponents(downloadButton())] : [];

        return { payload: { content: embedUrl, embeds: [], components }, cleanupPath: null };
    }

    // ---------- FACEBOOK ----------
    if (platform === 'facebook') {
        const result = await downloadAndPrepareSocialVideo(link, { format: 'w' });
        return { payload: result.payload, cleanupPath: result.actualFilePath };
    }

    // ---------- PINTEREST ----------
    if (platform === 'pinterest') {
        const pinLink = link.split('?')[0];
        try {
            const result = await downloadAndPrepareSocialVideo(pinLink);
            return { payload: result.payload, cleanupPath: result.actualFilePath };
        } catch {
            // Fallback: imagen estática
            const page = await axios.get(pinLink, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
            });
            const img = page.data.match(/https:\/\/i\.pinimg\.com\/(?:originals|736x|564x)\/[a-f0-9]+\/[a-f0-9]+\/[a-f0-9]+\/[a-f0-9]+\.(?:jpg|png|webp)/i);
            if (!img) return null;
            return { payload: { content: ' ', files: [img[0]] }, cleanupPath: null };
        }
    }

    return null;
}

module.exports = { buildSocialReply, classifyLink };
