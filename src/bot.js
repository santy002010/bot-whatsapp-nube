const pino = require('pino');
const {
    default: makeWASocket,
    DisconnectReason,
    Browsers,
    makeCacheableSignalKeyStore
} = require('@whiskeysockets/baileys');
const { connectMongo, loadNumbers } = require('./db');
const { useMongoAuthState } = require('./auth-state');
const { createStore } = require('./store');
const { markOutgoing, rememberSeen } = require('./text');
const { onMessages } = require('./router');

const store = createStore();
let bootId = 0;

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
    const boot = ++bootId;
    const alive = () => boot === bootId;

    if (store.pairingTimer) {
        clearTimeout(store.pairingTimer);
        store.pairingTimer = null;
    }
    if (store.sock) {
        const old = store.sock;
        store.sock = null;
        try { old.end(undefined); } catch (_err) {}
    }

    console.log('[db] Conectando a MongoDB...');
    let mongo;
    try {
        mongo = await connectMongo(config.mongoUri);
        console.log('[db] MongoDB conectado.');
    } catch (err) {
        console.error('[db] No se pudo conectar a MongoDB.', err);
        if (alive()) setTimeout(() => startBot(config), 15000);
        return;
    }
    if (!alive()) return;

    const db = mongo.db(config.dbName);
    const authCollection = db.collection('auth_session');
    store.banCol = db.collection('baneados');
    store.adminCol = db.collection('admins');
    try { store.banned = await loadNumbers(store.banCol); } catch (_err) { store.banned = []; }
    try { store.admins = await loadNumbers(store.adminCol); } catch (_err) { store.admins = []; }

    const { state, saveCreds } = await useMongoAuthState(authCollection);
    const logger = pino({ level: 'warn' });
    let relinking = false;
    store.requestRelink = async (reason) => {
        if (!alive() || relinking) return;
        relinking = true;
        console.log(`[wa] La sesion no puede leer tus mensajes (${reason}). La borro y pido un codigo nuevo.`);
        try { await authCollection.deleteMany({}); } catch (_err) {}
        try { store.sock?.end(undefined); } catch (_err) {}
        setTimeout(() => { if (alive()) startBot(config); }, 3000);
    };
    const sock = attachSend(makeWASocket({
        logger,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger)
        },
        browser: Browsers.windows('Chrome'),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        shouldSyncHistoryMessage: () => false,
        autoImportGroupHistory: false,
        generateHighQualityLinkPreview: false,
        maxMsgRetryCount: 2,
        connectTimeoutMs: 60000,
        keepAliveIntervalMs: 25000,
        getMessage: async (key) => store.messages.get(key?.id)
    }));
    sock.config = config;
    store.sock = sock;

    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (update) => {
        if (!alive()) return;
        const { connection, lastDisconnect, receivedPendingNotifications } = update;
        if (receivedPendingNotifications) {
            console.log('[wa] Listo. Ya puede recibir mensajes.');
        }
        if (connection === 'close') {
            if (store.pairingTimer) {
                clearTimeout(store.pairingTimer);
                store.pairingTimer = null;
            }
            const status = lastDisconnect?.error?.output?.statusCode;
            const reason = lastDisconnect?.error?.message || '';
            console.log(`[wa] Conexion cerrada. codigo=${status || '?'} ${reason}`.trim());
            if (status === DisconnectReason.loggedOut) {
                try { await authCollection.deleteMany({}); } catch (_err) {}
                console.log('[wa] La sesion ya no sirve. La borre. En unos segundos va a salir un codigo nuevo.');
                setTimeout(() => { if (alive()) startBot(config); }, 8000);
                return;
            }
            if (status === DisconnectReason.connectionReplaced) {
                console.log('[wa] Hay otra maquina usando la misma sesion. Deja una sola prendida.');
                return;
            }
            store.pairingAsked = false;
            const wait = status === DisconnectReason.restartRequired ? 2000 : 8000;
            setTimeout(() => { if (alive()) startBot(config); }, wait);
            return;
        }
        if (connection === 'open') {
            const linked = Boolean(sock.authState.creds.registered);
            console.log(linked
                ? '[wa] Conectado a WhatsApp.'
                : '[wa] Falta vincular. Espero para pedir el codigo.');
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
                if (!alive() || sock.authState.creds.registered) {
                    store.pairingAsked = false;
                    return;
                }
                await askPairingCode(sock, config.hostNumber);
            }, 4000);
        }
    });

    sock.ev.on('messages.upsert', (payload) => {
        if (!alive()) return;
        onMessages(sock, store, payload).catch((err) => {
            console.error('[wa] Error en un mensaje:', err);
        });
    });
    sock.ev.on('messages.update', (updates) => {
        if (!alive()) return;
        const messages = [];
        for (const update of updates || []) {
            if (!update?.update?.message || !update.key) continue;
            messages.push({
                key: update.key,
                message: update.update.message,
                messageTimestamp: Math.floor(Date.now() / 1000)
            });
        }
        if (!messages.length) return;
        onMessages(sock, store, { type: 'notify', messages }).catch((err) => {
            console.error('[wa] Error en un mensaje:', err);
        });
    });
}

module.exports = { startBot };
