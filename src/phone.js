function digits(value) {
    return String(value || '').replace(/\D/g, '');
}

function normalizeNumber(value) {
    return digits(value).replace(/^549/, '54');
}

function sameNumber(a, b) {
    const left = normalizeNumber(a);
    const right = normalizeNumber(b);
    if (!left || !right) return false;
    return left === right || left.endsWith(right) || right.endsWith(left);
}

function numberFromCommand(args, msg) {
    const quoted = msg?.message?.extendedTextMessage?.contextInfo?.participant
        || msg?.message?.extendedTextMessage?.contextInfo?.remoteJid
        || '';
    return normalizeNumber(args || quoted);
}

module.exports = { digits, normalizeNumber, sameNumber, numberFromCommand };
