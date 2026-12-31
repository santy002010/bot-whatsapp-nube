const fs = require('fs');
const path = require('path');

function loadDotEnv() {
    const file = path.join(__dirname, '..', '.env');
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq === -1) continue;
        const key = trimmed.slice(0, eq).trim();
        let value = trimmed.slice(eq + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (key && process.env[key] === undefined) process.env[key] = value;
    }
}

function readEnv(...names) {
    const wanted = new Set(names.map(fold));
    for (const [key, value] of Object.entries(process.env)) {
        if (!wanted.has(fold(key))) continue;
        const text = String(value || '').trim();
        if (text) return text;
    }
    return '';
}

function fold(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
}

function requireEnv(label, value) {
    if (value) return value;
    console.error(`[config] Falta ${label}.`);
    process.exit(1);
}

function loadConfig() {
    loadDotEnv();
    const port = Number(process.env.PORT) || 10000;
    const mongoUri = requireEnv('MONGO_URI', readEnv('MONGO_URI'));
    const hostNumber = requireEnv(
        'el numero del host (HOST_NUMBER o NUMERO_DE_HOST)',
        readEnv('HOST_NUMBER', 'NUMERO_DE_HOST').replace(/\D/g, '')
    );
    const flyApp = readEnv('FLY_APP_NAME');
    const selfUrl = readEnv('PUBLIC_URL', 'RENDER_EXTERNAL_URL')
        || (flyApp ? `https://${flyApp}.fly.dev` : '');

    return {
        port,
        mongoUri,
        dbName: 'whatsapp_bot_db',
        hostNumber,
        groupId: readEnv('GROUP_ID'),
        selfUrl,
        geminiKey: readEnv('GEMINI_KEY'),
        geminiModel: readEnv('GEMINI_MODEL'),
        geminiModelPro: readEnv('GEMINI_MODEL_PRO'),
        googleSearchKey: readEnv('GOOGLE_SEARCH_KEY'),
        googleCx: readEnv('GOOGLE_CX', 'PINTEREST_CX')
    };
}

module.exports = { loadConfig, readEnv };
