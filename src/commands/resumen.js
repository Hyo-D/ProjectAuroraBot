const {
    SlashCommandBuilder, EmbedBuilder, MessageFlags,
    InteractionContextType, PermissionFlagsBits
} = require('discord.js');
const { fetchMessages, buildTranscript, summarize } = require('../services/summaryService');
const { COLORS, footer } = require('../branding');

const COOLDOWN_MS = 60_000;
const cooldowns = new Map();

module.exports = {
    data: new SlashCommandBuilder()
        .setName('resumen')
        .setDescription('Resume los últimos mensajes de este canal para ponerte al día.')
        .setContexts(InteractionContextType.Guild)
        .addIntegerOption(o =>
            o.setName('cantidad')
                .setDescription('Cuántos mensajes recientes resumir (10-500, por defecto 100)')
                .setMinValue(10)
                .setMaxValue(500)),

    async execute(interaction) {
        const last = cooldowns.get(interaction.user.id) || 0;
        const wait = COOLDOWN_MS - (Date.now() - last);
        if (wait > 0) {
            return interaction.reply({
                content: `Espera ${Math.ceil(wait / 1000)}s antes de pedir otro resumen.`,
                flags: MessageFlags.Ephemeral
            });
        }

        const perms = interaction.channel.permissionsFor(interaction.client.user);
        if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])) {
            return interaction.reply({
                content: 'No tengo permiso para leer el historial de este canal.',
                flags: MessageFlags.Ephemeral
            });
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        cooldowns.set(interaction.user.id, Date.now());

        const cantidad = interaction.options.getInteger('cantidad') ?? 100;

        try {
            const messages = await fetchMessages(interaction.channel, cantidad);
            const transcript = buildTranscript(messages);

            if (transcript.length < 50) {
                cooldowns.delete(interaction.user.id);
                return interaction.editReply('No hay suficiente conversación para resumir.');
            }

            const summary = await summarize(transcript);

            const embed = new EmbedBuilder()
                .setColor(COLORS.primary)
                .setTitle('Resumen de la conversación')
                .setDescription(summary.slice(0, 4000))
                .setFooter(footer(`Últimos ${messages.length} mensajes`));

            await interaction.editReply({ embeds: [embed] });
        } catch (error) {
            console.error('[Error /resumen]:', error.message);
            cooldowns.delete(interaction.user.id);
            const limite = error.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(error.message);
            await interaction.editReply(
                limite
                    ? 'Ya se alcanzó el límite gratuito de resúmenes por ahora. Intenta de nuevo en unos minutos o mañana.'
                    : 'No pude generar el resumen. Intenta de nuevo en un momento.'
            );
        }
    },
};
