const MARKER = '\u200b';

function unwrapMessage(message) {
    let current = message;
    for (let i = 0; i < 6 && current; i += 1) {
        const inner = current.deviceSentMessage?.message
            || current.ephemeralMessage?.message
            || current.viewOnceMessage?.message
            || current.viewOnceMessageV2?.message
            || current.viewOnceMessageV2Extension?.message
            || current.editedMessage?.message
            || current.documentWithCaptionMessage?.message
            || current.protocolMessage?.editedMessage;
        if (!inner || inner === current) break;
        current = inner;
    }
    return current;
}

function messageText(message) {
    const current = unwrapMessage(message);
    if (!current) return '';
    return current.conversation
        || current.extendedTextMessage?.text
        || current.imageMessage?.caption
        || '';
}

function stripMarker(text) {
    return String(text || '').replace(new RegExp(`^${MARKER}+`), '');
}

function isOwnReply(text) {
    return String(text || '').startsWith(MARKER);
}

function markOutgoing(text) {
    const value = String(text || '');
    return value.startsWith(MARKER) ? value : `${MARKER}${value}`;
}

function cleanForWhatsApp(text) {
    return stripMarker(text)
        .replace(/^\s*(gemini\s*pro\s*:|gemini\s*:|respuesta\s*:|asistente\s*:)\s*/i, '')
        .replace(/\*\*(.+?)\*\*/g, '*$1*')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/```[\w+-]*\n?/g, '')
        .replace(/^[ \t]*[-*]\s+/gm, '• ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function clip(text, max = 180) {
    const value = String(text || '').replace(/\s+/g, ' ').trim();
    if (value.length <= max) return value;
    return `${value.slice(0, max - 1)}…`;
}

function rememberSeen(seen, id) {
    if (!id) return false;
    if (seen.has(id)) return true;
    seen.add(id);
    if (seen.size > 400) {
        const first = seen.values().next().value;
        seen.delete(first);
    }
    return false;
}

module.exports = {
    MARKER,
    messageText,
    unwrapMessage,
    stripMarker,
    isOwnReply,
    markOutgoing,
    cleanForWhatsApp,
    clip,
    rememberSeen
};
