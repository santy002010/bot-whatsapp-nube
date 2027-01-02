const copy = require('../copy');
const { askGemini } = require('../gemini');
const { messageText, clip } = require('../text');
const { searchLyrics, plainLyrics } = require('../services/lyrics');
const { searchReddit, isImageUrl } = require('../services/reddit');
const { searchImage } = require('../services/images');

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function help(ctx) {
    await ctx.reply(copy.helpText);
}

function speakerNote(ctx, first) {
    const name = String(ctx.senderName || '').trim() || 'sin nombre';
    const number = ctx.senderNumber || 'número desconocido';
    if (ctx.isOwner) {
        return first
            ? `Quien escribe es el dueño del bot: ${name}, número ${number}.`
            : `Quien escribe: ${name} (${number}), el dueño del bot.`;
    }
    if (first) {
        const owner = ctx.config?.hostNumber || 'el número principal';
        return `El dueño del bot es el número ${owner}. Quien escribe ahora: ${name}, número ${number}.`;
    }
    return `Quien escribe: ${name} (${number}).`;
}

async function gemini(ctx, args, usePro = false) {
    const quoted = messageText(ctx.msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage);
    if (!args && !quoted) return ctx.reply(copy.geminiMissing(usePro));

    const history = ctx.store.geminiMemory.get(ctx.from) || [];
    const blocks = [speakerNote(ctx, history.length === 0)];
    if (quoted) blocks.push(`Mensaje al que responden:\n${quoted}`);
    if (history.length) {
        const lines = history.slice(-4).map((item) => (
            `${item.role === 'user' ? 'Persona' : 'Vos'}: ${item.text}`
        ));
        blocks.push(`Conversacion reciente:\n${lines.join('\n')}`);
    }
    blocks.push(args || 'Responde el mensaje de arriba.');

    const timer = setTimeout(() => {
        ctx.reply(copy.geminiThinking(usePro)).catch(() => {});
    }, 2000);

    try {
        const text = await askGemini(ctx.config, blocks.join('\n\n'), usePro);
        clearTimeout(timer);
        if (!text) return ctx.reply(copy.geminiFailed(usePro));

        const next = [
            ...history,
            { role: 'user', text: args || '(respondio un mensaje)' },
            { role: 'model', text }
        ].slice(-8);
        ctx.store.geminiMemory.set(ctx.from, next);
        setTimeout(() => {
            const current = ctx.store.geminiMemory.get(ctx.from);
            if (current?.length) ctx.store.geminiMemory.set(ctx.from, current.slice(-4));
        }, 30 * 60 * 1000);

        await ctx.reply(text);
    } catch (err) {
        clearTimeout(timer);
        await ctx.reply(copy.geminiFailed(usePro, clip(err.message)));
    }
}

async function showLyrics(ctx, track) {
    await ctx.reply(copy.lyricsBody(track, plainLyrics(track)));
}

async function lyrics(ctx, args) {
    if (!args) return ctx.reply(copy.lyricsUsage);
    try {
        const found = await searchLyrics(args.trim());
        if (!found.ranked?.length) return ctx.reply(copy.lyricsNone(args));
        if (found.winner) return showLyrics(ctx, found.winner);

        const lines = found.ranked
            .map((track, index) => `${index + 1}. *${track.trackName}* — ${track.artistName}`)
            .join('\n');
        const sent = await ctx.reply(copy.lyricsList(lines, args));
        ctx.store.lyricsPending.set(ctx.from, {
            results: found.ranked,
            msgId: sent?.key?.id
        });
        setTimeout(() => ctx.store.lyricsPending.delete(ctx.from), 5 * 60 * 1000);
    } catch (_err) {
        await ctx.reply(copy.lyricsError);
    }
}

async function reddit(ctx, args) {
    if (!args) return ctx.reply(copy.redditUsage);
    try {
        const post = await searchReddit(args);
        if (!post) return ctx.reply(copy.redditNone);
        const extra = `\n\nr/${post.subreddit || '?'}\nhttps://reddit.com${post.permalink || ''}`;
        const title = post.title || args;
        if (isImageUrl(post.url)) {
            await ctx.replyImage(post.url, `*${title}*${extra}`);
            return;
        }
        const body = post.selftext ? `\n\n${String(post.selftext).slice(0, 500)}` : '';
        await ctx.reply(`*${title}*${body}${extra}`);
    } catch (err) {
        await ctx.reply(copy.redditFailed(clip(err.message)));
    }
}

async function pin(ctx, args) {
    if (!args) return ctx.reply(copy.pinUsage);
    try {
        const image = await searchImage(ctx.config, args);
        if (!image) return ctx.reply(copy.pinNone);
        await ctx.replyImage(image, `*${args}*`);
    } catch (err) {
        await ctx.reply(copy.pinFailed(clip(err.message)));
    }
}

async function roulette(ctx, args) {
    if (!args) return ctx.reply(copy.rouletteUsage);
    let question = args;
    let yes = 1;
    let total = 2;
    const match = args.match(/(\d+)\s*;\s*(\d+)\s*$/);
    if (match) {
        yes = parseInt(match[1], 10);
        total = parseInt(match[2], 10);
        question = args.replace(/(\d+)\s*;\s*(\d+)\s*$/, '').trim();
    }
    if (!question) return ctx.reply(copy.rouletteUsage);
    if (!total) total = 2;
    const roll = Math.floor(Math.random() * total) + 1;
    await ctx.reply(copy.rouletteResult(question, yes, total, roll <= yes ? 'si' : 'no'));
}

function tagged(ctx, name) {
    const head = `*${name}*`;
    return {
        ...ctx,
        reply: (text) => ctx.reply(`${head}\n${text}`),
        replyImage: (url, caption) => ctx.replyImage(url, caption ? `${head}\n${caption}` : head)
    };
}

async function test(ctx) {
    await ctx.reply(copy.testStart);
    const steps = [
        { name: '/status', run: (box) => box.reply(copy.statusText(ctx.store.botEnabled, ctx.store.soloAdmins)) },
        { name: '/admins', run: (box) => box.reply(copy.adminsModeStatus(ctx.store.soloAdmins)) },
        { name: '/ruleta', run: (box) => roulette(box, 'el bot responde?') },
        { name: '/letras', run: (box) => lyrics(box, 'Kali Uchis Luna') },
        { name: '/gemini', run: (box) => gemini(box, 'Decime hola en una sola linea', false) },
        { name: '/geminiP', run: (box) => gemini(box, 'Decime hola en una sola linea', true) }
    ];
    for (const step of steps) {
        try {
            await step.run(tagged(ctx, step.name));
        } catch (err) {
            await ctx.reply(copy.testFailed(step.name, clip(err.message)));
        }
        await wait(1500);
    }
}

function publicCommands() {
    return {
        '/ayuda': (ctx) => help(ctx),
        '/help': (ctx) => help(ctx),
        '/gemini': (ctx, args) => gemini(ctx, args, false),
        '/geminip': (ctx, args) => gemini(ctx, args, true),
        '/gemini-p': (ctx, args) => gemini(ctx, args, true),
        '/letras': (ctx, args) => lyrics(ctx, args),
        '/letra': (ctx, args) => lyrics(ctx, args),
        '/reddit': reddit,
        '/pin': pin,
        '/ruleta': roulette,
        '/test': test
    };
}

module.exports = { publicCommands, showLyrics };
