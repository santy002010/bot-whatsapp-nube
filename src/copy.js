const helpText = [
    '*Comandos*',
    '',
    '/ayuda',
    'Esta lista. También responde a /help.',
    'Los comandos andan con barra o sin ella. Ejemplo: gemini contame un chiste',
    '',
    '/gemini [pregunta]',
    'Le pregunta a Gemini. Si respondés un mensaje, usa ese texto.',
    'Para una foto: mandala con el texto gemini, o respondé la foto con gemini.',
    'Ejemplo: /gemini explicame las fracciones en simple',
    '',
    '/geminiP [pregunta]',
    'Lo mismo, con el modelo Pro. También sirve /gemini-p.',
    '',
    '/letras [canción]',
    'Busca la letra. Si hay varias, respondé este mensaje con el número.',
    'Ejemplo: /letras Luna Kali Uchis',
    '',
    '/reddit [búsqueda]',
    'Trae una publicación al azar. Solo contenido apto para todo público.',
    '',
    '/pin [búsqueda]',
    'Manda una imagen.',
    'Ejemplo: /pin atardecer en la montaña',
    '',
    '/ruleta [pregunta]',
    'Responde sí o no. Por defecto es 1 de 2.',
    'Ejemplo: /ruleta llueve mañana? 1;4',
    '',
    '/test',
    'Prueba varios comandos, uno por uno.',
    '',
    '*Solo admins*',
    '',
    '/status — estado del bot',
    '/on — lo prende para todos',
    '/off — lo apaga. Solo el número principal puede usarlo',
    '/admins on — solo admins',
    '/admins off — todos los chats permitidos',
    '/admin add [número] — agrega un admin (o respondé su mensaje)',
    '/admin del [número] — quita un admin',
    '/adminslist — lista de admins',
    '/ban [número] — esa persona deja de poder usar el bot',
    '/unban [número] — le devuelve el acceso',
    '/baneados — lista de baneados',
    '',
    '*Solo tu número*',
    '',
    '/reiniciar — lo apaga y el servidor lo vuelve a prender. No hay que vincular de nuevo',
    '/olvidar — Gemini olvida esta charla. /olvidar todo borra todas'
].join('\n');

function statusText(enabled, soloAdmins) {
    return [
        'El bot está funcionando.',
        '',
        `Estado: ${enabled ? 'prendido' : 'apagado para el resto'}`,
        `Modo solo admins: ${soloAdmins ? 'activado' : 'apagado'}`
    ].join('\n');
}

function geminiMissing(usePro) {
    return usePro
        ? 'Escribí la pregunta después del comando.\nEjemplo: /geminiP resumime la fotosíntesis en 4 líneas'
        : 'Escribí la pregunta después del comando.\nEjemplo: /gemini ¿cuánto es el 15% de 240?';
}

function geminiThinking(usePro) {
    return usePro ? 'Un segundo, estoy usando el modelo Pro.' : 'Un segundo, estoy pensando.';
}

function geminiFailed(usePro, detail) {
    const base = usePro
        ? 'No pude usar el modelo Pro.'
        : 'No pude armar una respuesta ahora.';
    return detail ? `${base}\n${detail}` : `${base}\nProbá de nuevo en un ratito.`;
}

const lyricsUsage = 'Pasame el nombre de la canción.\nEjemplo: /letras Luna Kali Uchis';
const lyricsError = 'No pude buscar la letra. Probá de nuevo en un ratito.';

function lyricsNone(query) {
    const words = String(query || '').trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return 'No encontré esa letra. Probá con el nombre más completo.';
    return 'No encontré esa letra. Probá sumando el artista.';
}

function lyricsList(lines, query) {
    const words = String(query || '').trim().split(/\s+/).filter(Boolean);
    const hint = words.length >= 2
        ? 'Si ninguna es, escribí el número de otra o probá con el nombre más completo.'
        : 'Si ninguna es, probá de nuevo incluyendo el artista.';
    return [
        'Encontré varias versiones. Respondé *este* mensaje con el número.',
        '',
        lines,
        '',
        hint
    ].join('\n');
}

function lyricsBody(track, lyrics) {
    const body = lyrics || 'Encontré la canción, pero no tiene la letra cargada.';
    return `*${track.trackName}* — ${track.artistName}\n\n${body}`.slice(0, 4000);
}

const redditUsage = 'Decime qué querés buscar.\nEjemplo: /reddit recetas fáciles';
const redditNone = 'No encontré publicaciones aptas para eso. Probá con otras palabras.';

function redditFailed(detail) {
    return detail
        ? `Reddit no respondió.\n${detail}`
        : 'Reddit no respondió. Probá de nuevo en un ratito.';
}

const pinUsage = 'Decime qué imagen querés.\nEjemplo: /pin atardecer en la playa';
const pinMissingKeys = 'La búsqueda de imágenes todavía no está configurada. Faltan GOOGLE_SEARCH_KEY y GOOGLE_CX.';
const pinNone = 'No encontré imágenes. Probá con otras palabras.';

function pinFailed(detail) {
    return detail
        ? `No pude buscar imágenes.\n${detail}`
        : 'No pude buscar imágenes. Probá de nuevo en un ratito.';
}

const rouletteUsage = [
    'Escribí la pregunta.',
    'Ejemplo: /ruleta ¿gano el partido?',
    'Con otra chance: /ruleta ¿gano el partido? 1;4'
].join('\n');

function rouletteResult(question, yes, total, answer) {
    return [
        '*Ruleta*',
        question,
        `Chance de que salga sí: ${yes} de ${total}`,
        `Resultado: *${answer}*`
    ].join('\n');
}

const testStart = 'Empiezo la prueba. Voy a usar varios comandos, uno por uno.';

function testFailed(name, detail) {
    return `Falló ${name}.${detail ? ` ${detail}` : ''}`;
}

const turnedOn = 'Listo. El bot quedó prendido para todos los chats permitidos.';
const turnedOff = 'Listo. El bot quedó apagado. Solo vos podés usarlo, en privado y en los grupos.';

function adminsModeText(enabled) {
    return enabled
        ? 'Modo solo admins activado. El resto no puede usar comandos.'
        : 'Modo solo admins desactivado. Los chats permitidos pueden usar el bot.';
}

function adminsModeStatus(enabled) {
    return [
        `Modo solo admins: ${enabled ? 'activado' : 'apagado'}.`,
        'Para cambiarlo: /admins on o /admins off'
    ].join('\n');
}

const adminAddUsage = 'Necesito un número.\nEjemplo: /admin add 54911...\nO respondé el mensaje de esa persona con /admin add';
const adminAlready = 'Ese número ya es admin.';
const adminAdded = (n) => `Listo. Agregué a ${n} como admin.`;
const adminDelUsage = 'Decime a quién sacar.\nEjemplo: /admin del 54911...\nO respondé su mensaje con /admin del';
const adminKeepHost = 'Ese es el admin principal. No lo puedo quitar.';
const adminMissing = 'Ese número no estaba en la lista de admins.';
const adminRemoved = (n) => `Listo. Saqué a ${n} de los admins.`;
const adminUsage = 'Usá /admin add [número] o /admin del [número]. También podés responder un mensaje.';

function adminList(numbers) {
    return `*Admins*\n${numbers.map((n) => `• ${n}`).join('\n')}`;
}

const banUsage = 'Decime a quién banear.\nEjemplo: /ban 54911...\nO respondé su mensaje con /ban';
const banAdmin = 'No puedo banear a un admin.';
const banAlready = 'Esa persona ya estaba baneada.';
const banAdded = (n) => `Listo. ${n} ya no puede usar el bot.`;
const unbanUsage = 'Decime a quién desbanear.\nEjemplo: /unban 54911...';
const unbanMissing = 'Ese número no estaba baneado.';
const unbanDone = (n) => `Listo. ${n} puede usar el bot de nuevo.`;
const bannedEmpty = 'No hay nadie baneado.';

function bannedList(numbers) {
    return `*Baneados*\n${numbers.map((n) => `• ${n}`).join('\n')}`;
}

const ownerOnly = 'Este comando es solo para tu número.';
const restarting = 'Reinicio el bot. En unos segundos vuelve solo. No hace falta vincular de nuevo.';
const forgotChat = 'Listo. Gemini olvidó esta charla.';
const forgotAll = 'Listo. Gemini olvidó todas las charlas.';

module.exports = {
    helpText,
    statusText,
    geminiMissing,
    geminiThinking,
    geminiFailed,
    lyricsUsage,
    lyricsNone,
    lyricsError,
    lyricsList,
    lyricsBody,
    redditUsage,
    redditNone,
    redditFailed,
    pinUsage,
    pinMissingKeys,
    pinNone,
    pinFailed,
    rouletteUsage,
    rouletteResult,
    testStart,
    testFailed,
    turnedOn,
    turnedOff,
    adminsModeText,
    adminsModeStatus,
    adminAddUsage,
    adminAlready,
    adminAdded,
    adminDelUsage,
    adminKeepHost,
    adminMissing,
    adminRemoved,
    adminUsage,
    adminList,
    banUsage,
    banAdmin,
    banAlready,
    banAdded,
    unbanUsage,
    unbanMissing,
    unbanDone,
    bannedEmpty,
    bannedList,
    ownerOnly,
    restarting,
    forgotChat,
    forgotAll
};
