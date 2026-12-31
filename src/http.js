const express = require('express');

function startHttp(config) {
    const app = express();
    app.get('/', (_req, res) => {
        res.type('text').send('Bot de WhatsApp en linea.');
    });
    app.listen(config.port, () => {
        console.log(`[http] Escuchando en el puerto ${config.port}`);
    });

    if (!config.selfUrl) return;
    const ping = () => {
        fetch(config.selfUrl, { signal: AbortSignal.timeout(10000) }).catch(() => {});
    };
    setTimeout(ping, 20000);
    setInterval(ping, 10 * 60 * 1000);
}

module.exports = { startHttp };
