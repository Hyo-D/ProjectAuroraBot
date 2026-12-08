const { SlashCommandBuilder, EmbedBuilder, InteractionContextType } = require('discord.js');
const { getOverview, getFeatures, getWords } = require('../services/statsService');
const { COLORS, footer, NAME } = require('../branding');

const fmt = n => Number(n).toLocaleString('es-MX');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription(`Estadísticas de ${NAME} en este servidor.`)
        .setContexts(InteractionContextType.Guild)
        .addSubcommand(s => s.setName('general').setDescription('Resumen general del bot.'))
        .addSubcommand(s => s.setName('funciones').setDescription('Cuántas veces se ha usado cada función.'))
        .addSubcommand(s => s.setName('palabras').setDescription('Ranking de palabras contadas y quién las dice más.')),

    async execute(interaction) {
        const sub = interaction.options.getSubcommand();
        const embed = new EmbedBuilder().setColor(COLORS.primary).setFooter(footer());

        if (sub === 'general') {
            const o = getOverview(interaction.guildId);
            const since = Math.floor(new Date(o.since.replace(' ', 'T') + 'Z').getTime() / 1000);
            embed.setTitle('📊 Estadísticas generales').setDescription(
                `**Acciones en este servidor:** ${fmt(o.server)}\n` +
                `**Acciones en todos los servidores:** ${fmt(o.global)}\n` +
                `**Palabras contadas aquí:** ${fmt(o.words)}\n\n` +
                `Recopilando desde <t:${since}:D>`
            );
        }

        if (sub === 'funciones') {
            const rows = getFeatures(interaction.guildId);
            embed.setTitle('🛠️ Uso por función').setDescription(
                rows.length
                    ? rows.map((r, i) => `**${i + 1}.** \`${r.feature}\` — ${fmt(r.total)}`).join('\n')
                    : 'Aún no hay datos.'
            );
        }

        if (sub === 'palabras') {
            const rows = getWords(interaction.guildId);
            embed.setTitle('🗣️ Palabras más dichas').setDescription(
                rows.length
                    ? rows.map((r, i) => `**${i + 1}.** \`${r.term}\` — ${fmt(r.total)} (campeón: <@${r.top_user}>)`).join('\n')
                    : 'Aún no hay datos.'
            );
        }

        await interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
    },
};
