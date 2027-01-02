const { normalizeNumber, sameNumber } = require('./phone');
const { messageText, unwrapMessage, stripMarker, isOwnReply, rememberSeen } = require('./text');
const { isAdminNumber, isBanned } = require('./commands/admin');
const { showLyrics } = require('./commands/public');
const { commandTables } = require('./commands');

const MAX_AGE_SECONDS = 180;

function isGroupJid(jid) {
    const value = String(jid || '');
    return value.includes('@g.us') || value.includes('@broadcast');
}

function createReply(sock, store, msg) {
    const from = msg.key.remoteJid;
    const alt = msg.key.remoteJidAlt;
    const send = async (content) => {
        try {
            return await sock.sendTracked(from, content, { quoted: msg });
        } catch (err) {
            try {
                return await sock.sendTracked(from, content);
            } catch (retryErr) {
                if (!alt || alt === from) throw retryErr;
                console.log('[wa] Reintento el envio por el otro id del chat.');
                return sock.sendTracked(alt, content);
            }
        }
    };
    return {
        sock,
        store,
        msg,
        from,
        config: sock.config,
        reply: (text) => send({ text }),
        replyImage: (image, caption) => send({
            image: Buffer.isBuffer(image) ? image : { url: image },
            caption
        })
    };
}

async function onMessages(sock, store, payload) {
    for (const msg of payload.messages || []) {
        await handleMessage(sock, store, msg, payload.type);
    }
}

async function handleMessage(sock, store, msg, type) {
    if (!msg) return;
    const timestamp = Number(msg.messageTimestamp || 0);
    const age = timestamp ? (Date.now() / 1000) - timestamp : 0;
    if (timestamp && age > MAX_AGE_SECONDS) return;

    if (!msg.message) {
        const reason = (msg.messageStubParameters || []).join(' | ') || 'sin motivo';
        if (age >= 0 && age < 30) {
            console.log(`[wa] Mensaje sin texto. propio=${Boolean(msg.key?.fromMe)} motivo=${reason}`);
            if (/no session|bad mac|invalid|key used already/i.test(reason)) {
                await store.requestRelink?.(reason);
            }
        }
        return;
    }

    const id = msg.key?.id;
    if (id && store.seen.has(id)) return;

    const rawText = messageText(msg.message);
    if (id && rawText) {
        store.messages.set(id, msg.message);
        if (store.messages.size > 200) {
            const first = store.messages.keys().next().value;
            store.messages.delete(first);
        }
    }
    if (isOwnReply(rawText)) {
        if (id) rememberSeen(store.seen, id);
        return;
    }
    const text = stripMarker(rawText).trim();
    if (id) rememberSeen(store.seen, id);
    const from = msg.key.remoteJid;

    const content = unwrapMessage(msg.message);
    const pending = store.lyricsPending.get(from);
    if (pending) {
        const quotedId = content?.extendedTextMessage?.contextInfo?.stanzaId;
        if (quotedId && quotedId === pending.msgId) {
            const pick = parseInt(text, 10);
            if (pick >= 1 && pick <= pending.results.length) {
                store.lyricsPending.delete(from);
                await showLyrics(createReply(sock, store, msg), pending.results[pick - 1]);
                return;
            }
        }
    }

    const tables = commandTables();
    let commandText = text;
    if (!commandText.startsWith('/')) {
        const [first, ...rest] = commandText.split(/\s+/);
        const key = `/${String(first || '').toLowerCase()}`;
        if (tables.public[key] || tables.admin[key]) commandText = [key, ...rest].join(' ');
        else return;
    }

    const isMe = Boolean(msg.key.fromMe);
    const isGroup = isGroupJid(from);
    const ownPrivateChat = !isGroup && (isMe || sameNumber(from, sock.config.hostNumber));
    if (!ownPrivateChat && !isGroup) {
        console.log(`[wa] Ignoro ${text.split(/\s+/)[0]}: no es el chat del numero ni un grupo.`);
        return;
    }

    const sender = ownPrivateChat
        ? `${normalizeNumber(sock.config.hostNumber)}@s.whatsapp.net`
        : (msg.key.participant || msg.key.participantAlt || msg.key.remoteJid);
    const host = isMe || ownPrivateChat || sameNumber(sender, sock.config.hostNumber);
    const admin = host || isAdminNumber(store, sock.config, sender);

    if (isBanned(store, sender) && !admin) return;
    if (!store.botEnabled && !host) return;
    if (store.soloAdmins && !admin) return;

    const parts = commandText.split(/\s+/);
    const command = parts[0].toLowerCase();
    const args = parts.slice(1).join(' ');
    console.log(`[wa] ${command} tipo=${type || '?'} propio=${isMe}`);
    const ctx = createReply(sock, store, msg);
    ctx.senderName = msg.pushName || '';
    ctx.isOwner = Boolean(host);
    ctx.senderNumber = host
        ? normalizeNumber(sock.config.hostNumber)
        : normalizeNumber(msg.key.participantAlt || msg.key.participant || sender);
    if (admin && tables.admin[command]) {
        await tables.admin[command](ctx, args);
        return;
    }
    if (tables.public[command]) await tables.public[command](ctx, args);
}

module.exports = { onMessages };
