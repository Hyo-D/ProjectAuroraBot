const { ButtonBuilder, ButtonStyle } = require('discord.js');

/**
 * Proveedores de embed por plataforma. El primero es el predeterminado;
 * el botón "switch_embed" va rotando por la lista.
 * Para agregar otro proveedor basta con añadirlo al arreglo `hosts`.
 */
const PLATFORMS = {
    twitter: {
        original: /(?<![a-z0-9-])(?:[a-z0-9-]+\.)*(?:twitter|x)\.com/i,
        canonical: 'x.com',
        hosts: ['fxtwitter.com', 'vxtwitter.com'],
    },
    instagram: {
        original: /(?<![a-z0-9-])(?:[a-z0-9-]+\.)*instagram\.com/i,
        canonical: 'instagram.com',
        hosts: ['vxinstagram.com', 'eeinstagram.com'],
    },
};

const hostRegex = host => new RegExp(`(?<![a-z0-9-])${host.replace(/\./g, '\\.')}`, 'i');

/** Convierte un enlace original al proveedor `index` de la plataforma. */
function embedLink(platform, link, index = 0) {
    const p = PLATFORMS[platform];
    return link.replace(p.original, p.hosts[index]);
}

/** Dado un enlace con dominio de proveedor, devuelve { platform, index } o null. */
function detectEmbed(link) {
    for (const [platform, p] of Object.entries(PLATFORMS)) {
        const index = p.hosts.findIndex(h => hostRegex(h).test(link));
        if (index !== -1) return { platform, index };
    }
    return null;
}

/** Cambia el enlace al siguiente proveedor de la lista (cíclico). */
function nextEmbedLink(link) {
    const found = detectEmbed(link);
    if (!found) return null;
    const { hosts } = PLATFORMS[found.platform];
    const next = hosts[(found.index + 1) % hosts.length];
    return link.replace(hostRegex(hosts[found.index]), next);
}

/** Botón que ofrece cambiar al siguiente proveedor respecto al enlace actual. */
function switchButton(currentLink) {
    const found = detectEmbed(currentLink);
    const { hosts } = PLATFORMS[found.platform];
    const nextHost = hosts[(found.index + 1) % hosts.length];
    return new ButtonBuilder()
        .setCustomId('switch_embed')
        .setLabel(`Usar ${nextHost.replace(/\.com$/, '')}`)
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔄');
}

/** Revierte cualquier dominio de proveedor al dominio original (para yt-dlp, etc). */
function toOriginalLink(url) {
    let out = url;
    for (const p of Object.values(PLATFORMS)) {
        for (const host of p.hosts) out = out.replace(hostRegex(host), p.canonical);
    }
    return out.replace(hostRegex('tnktok.com'), 'tiktok.com');
}

module.exports = { PLATFORMS, embedLink, detectEmbed, nextEmbedLink, switchButton, toOriginalLink };
