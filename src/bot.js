const pino = require('pino');
const {
    default: makeWASocket,
    DisconnectReason,
    fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');
const { connectMongo, loadNumbers } = require('./db');
const { useMongoAuthState } = require('./auth-state');
const { createStore } = require('./store');
const { markOutgoing, rememberSeen } = require('./text');
const { onMessages } = require('./router');

const store = createStore();

function formatPairingCode(code) {
    return code?.match(/.{1,4}/g)?.join('-').toUpperCase() || code;
}

async function askPairingCode(sock, hostNumber) {
    try {
        console.log('[wa] Pidiendo codigo de vinculacion...');
        const code = await sock.requestPairingCode(hostNumber);
        const pretty = formatPairingCode(code);
        console.log('========================================');
        console.log(`CODIGO DE VINCULACION: ${pretty}`);
        console.log('========================================');
        console.log('WhatsApp > Dispositivos vinculados > Vincular con numero de telefono');
        return pretty;
    } catch (err) {
        console.error('[wa] No pude pedir el codigo:', err.message || err);
        store.pairingAsked = false;
        return null;
    }
}

function attachSend(sock) {
    const original = sock.sendMessage.bind(sock);
    sock.sendTracked = async (jid, content, options = {}) => {
        const next = { ...content };
        if (next.text) next.text = markOutgoing(next.text);
        if (next.caption) next.caption = markOutgoing(next.caption);
        const sent = await original(jid, next, options);
        rememberSeen(store.seen, sent?.key?.id);
        return sent;
    };
    return sock;
}

async function startBot(config) {
    if (store.sock) {
        try { store.sock.end(undefined); } catch (_err) {}
        store.sock = null;
    }

    console.log('[db] Conectando a MongoDB...');
    let mongo;
    try {
        mongo = await connectMongo(config.mongoUri);
        console.log('[db] MongoDB conectado.');
    } catch (err) {
        console.error('[db] No se pudo conectar a MongoDB.', err);
        return;
    }

    const db = mongo.db(config.dbName);
    const authCollection = db.collection('auth_session');
    store.banCol = db.collection('baneados');
    store.adminCol = db.collection('admins');
    try { store.banned = await loadNumbers(store.banCol); } catch (_err) { store.banned = []; }
    try { store.admins = await loadNumbers(store.adminCol); } catch (_err) { store.admins = []; }

    const { state, saveCreds } = await useMongoAuthState(authCollection);
    let version = [2, 3000, 1017551063];
    try {
        version = (await fetchLatestBaileysVersion()).version;
    } catch (_err) {
        console.log('[wa] No pude leer la version de Baileys. Uso la fija.');
    }

    const sock = attachSend(makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        auth: state,
        printQRInTerminal: false,
        browser: ['Windows', 'Chrome', 'Chrome 114.0.5735.198'],
        markOnlineOnConnect: false,
        syncFullHistory: false,
        connectTimeoutMs: 120000,
        keepAliveIntervalMs: 15000,
        defaultQueryTimeoutMs: 60000
    }));
    sock.config = config;
    store.sock = sock;

    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            if (store.pairingTimer) {
                clearTimeout(store.pairingTimer);
                store.pairingTimer = null;
            }
            const status = lastDisconnect?.error?.output?.statusCode;
            console.log('[wa] Conexion cerrada. codigo=', status);
            if (status === DisconnectReason.loggedOut || status === 401) {
                try { await authCollection.deleteMany({}); } catch (_err) {}
                console.log('[wa] Sesion vieja borrada. Reinicio en 8s.');
                setTimeout(() => startBot(config), 8000);
                return;
            }
            store.pairingAsked = false;
            setTimeout(() => startBot(config), 15000);
            return;
        }
        if (connection === 'open') {
            console.log('[wa] Conectado a WhatsApp.');
            store.pairingAsked = false;
            if (store.pairingTimer) {
                clearTimeout(store.pairingTimer);
                store.pairingTimer = null;
            }
            try { await sock.sendPresenceUpdate('unavailable'); } catch (_err) {}
            return;
        }
        if (!sock.authState.creds.registered && !store.pairingAsked) {
            store.pairingAsked = true;
            console.log('[wa] Sin sesion. Pido el codigo en 4s.');
            store.pairingTimer = setTimeout(async () => {
                store.pairingTimer = null;
                if (sock.authState.creds.registered) {
                    store.pairingAsked = false;
                    return;
                }
                await askPairingCode(sock, config.hostNumber);
            }, 4000);
        }
    });

    sock.ev.on('messages.upsert', (payload) => {
        onMessages(sock, store, payload).catch((err) => {
            console.error('[wa] Error en un mensaje:', err);
        });
    });
}

module.exports = { startBot };
