const { normalizeNumber, sameNumber } = require('./phone');
const { messageText, stripMarker, isOwnReply, rememberSeen } = require('./text');
const { isAdminNumber, isBanned } = require('./commands/admin');
const { showLyrics } = require('./commands/public');
const { commandTables } = require('./commands');

function isGroupJid(jid) {
    const value = String(jid || '');
    return value.includes('@g.us') || value.includes('@broadcast');
}

function createReply(sock, store, msg) {
    const from = msg.key.remoteJid;
    const send = (content) => sock.sendTracked(from, content, { quoted: msg });
    return {
        sock,
        store,
        msg,
        from,
        config: sock.config,
        reply: (text) => send({ text }),
        replyImage: (url, caption) => send({ image: { url }, caption })
    };
}

async function onMessages(sock, store, payload) {
    if (payload.type && payload.type !== 'notify') return;
    const msg = payload.messages?.[0];
    if (!msg?.message) return;
    if (rememberSeen(store.seen, msg.key?.id)) return;

    const timestamp = Number(msg.messageTimestamp || 0);
    if (timestamp && (Date.now() / 1000 - timestamp) > 45) return;

    const rawText = messageText(msg.message);
    if (isOwnReply(rawText)) return;
    const text = stripMarker(rawText).trim();
    const from = msg.key.remoteJid;

    const pending = store.lyricsPending.get(from);
    if (pending) {
        const quotedId = msg.message?.extendedTextMessage?.contextInfo?.stanzaId;
        if (quotedId && quotedId === pending.msgId) {
            const pick = parseInt(text, 10);
            if (pick >= 1 && pick <= pending.results.length) {
                store.lyricsPending.delete(from);
                await showLyrics(createReply(sock, store, msg), pending.results[pick - 1]);
                return;
            }
        }
    }

    if (!text.startsWith('/')) return;

    const isMe = Boolean(msg.key.fromMe);
    const isGroup = isGroupJid(from);
    const ownPrivateChat = !isGroup && (isMe || sameNumber(from, sock.config.hostNumber));
    if (!ownPrivateChat && !isGroup) return;

    const sender = ownPrivateChat
        ? `${normalizeNumber(sock.config.hostNumber)}@s.whatsapp.net`
        : (msg.key.participant || msg.key.remoteJid);
    const host = isMe || ownPrivateChat || sameNumber(sender, sock.config.hostNumber);
    const admin = host || isAdminNumber(store, sock.config, sender);

    if (isBanned(store, sender) && !admin) return;
    if (!store.botEnabled && !host) return;
    if (store.soloAdmins && !admin) return;

    const parts = text.split(/\s+/);
    const command = parts[0].toLowerCase();
    const args = parts.slice(1).join(' ');
    const ctx = createReply(sock, store, msg);
    ctx.config = sock.config;
    const tables = commandTables();

    if (admin && tables.admin[command]) {
        await tables.admin[command](ctx, args);
        return;
    }
    if (tables.public[command]) await tables.public[command](ctx, args);
}

module.exports = { onMessages };
