const { NAME, startPresence } = require('../branding');

module.exports = {
    name: 'clientReady',
    once: true,
    execute(client) {
        console.log(`✨ ${NAME} encendida!`);

        // Presencia rotativa (definida en branding.js)
        startPresence(client);

        const servers = client.guilds.cache;

        console.log(`\n==================================================`);
        console.log(`📊 ${NAME} está activa en ${servers.size} servidores:`);
        console.log(`==================================================`);

        servers.forEach(guild => {
            console.log(` └ 📌 ${guild.name} (👥 ${guild.memberCount} miembros)`);
        });

        console.log(`==================================================\n`);
    },
};
