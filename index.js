const { loadConfig } = require('./src/config');
const { startHttp } = require('./src/http');
const { startBot } = require('./src/bot');

const config = loadConfig();
startHttp(config);
startBot(config).catch((err) => {
    console.error('[bot] No pude arrancar:', err);
});
