const copy = require('../copy');
const { normalizeNumber, numberFromCommand } = require('../phone');
const { saveNumbers } = require('../db');

function isAdminNumber(store, config, number) {
    const target = normalizeNumber(number);
    if (!target) return false;
    if (target === normalizeNumber(config.hostNumber)) return true;
    return store.admins.some((admin) => normalizeNumber(admin) === target);
}

function isBanned(store, sender) {
    const target = normalizeNumber(sender);
    return store.banned.some((banned) => normalizeNumber(banned) === target);
}

async function status(ctx) {
    await ctx.reply(copy.statusText(ctx.store.botEnabled, ctx.store.soloAdmins));
}

async function turnOn(ctx) {
    ctx.store.botEnabled = true;
    await ctx.reply(copy.turnedOn);
}

async function turnOff(ctx) {
    ctx.store.botEnabled = false;
    await ctx.reply(copy.turnedOff);
}

async function adminsMode(ctx, args) {
    const mode = args.trim().toLowerCase();
    if (mode === 'on' || mode === 'si') {
        ctx.store.soloAdmins = true;
        await ctx.reply(copy.adminsModeText(true));
        return;
    }
    if (mode === 'off' || mode === 'no') {
        ctx.store.soloAdmins = false;
        await ctx.reply(copy.adminsModeText(false));
        return;
    }
    await ctx.reply(copy.adminsModeStatus(ctx.store.soloAdmins));
}

async function addAdmin(ctx, raw) {
    const number = numberFromCommand(raw, ctx.msg);
    if (!number) return ctx.reply(copy.adminAddUsage);
    if (isAdminNumber(ctx.store, ctx.config, number)) return ctx.reply(copy.adminAlready);
    ctx.store.admins.push(number);
    await saveNumbers(ctx.store.adminCol, ctx.store.admins);
    await ctx.reply(copy.adminAdded(number));
}

async function removeAdmin(ctx, raw) {
    const number = numberFromCommand(raw, ctx.msg);
    if (!number) return ctx.reply(copy.adminDelUsage);
    if (number === normalizeNumber(ctx.config.hostNumber)) return ctx.reply(copy.adminKeepHost);
    const before = ctx.store.admins.length;
    ctx.store.admins = ctx.store.admins.filter((admin) => normalizeNumber(admin) !== number);
    if (ctx.store.admins.length === before) return ctx.reply(copy.adminMissing);
    await saveNumbers(ctx.store.adminCol, ctx.store.admins);
    await ctx.reply(copy.adminRemoved(number));
}

async function admin(ctx, args) {
    const parts = args.trim().split(/\s+/);
    const action = (parts[0] || '').toLowerCase();
    const rest = parts.slice(1).join(' ');
    if (action === 'add') return addAdmin(ctx, rest);
    if (action === 'del' || action === 'remove') return removeAdmin(ctx, rest);
    await ctx.reply(copy.adminUsage);
}

async function adminList(ctx) {
    const numbers = [
        normalizeNumber(ctx.config.hostNumber),
        ...ctx.store.admins.map(normalizeNumber)
    ];
    await ctx.reply(copy.adminList([...new Set(numbers)]));
}

async function ban(ctx, args) {
    const number = numberFromCommand(args, ctx.msg);
    if (!number) return ctx.reply(copy.banUsage);
    if (isAdminNumber(ctx.store, ctx.config, number)) return ctx.reply(copy.banAdmin);
    if (isBanned(ctx.store, number)) return ctx.reply(copy.banAlready);
    ctx.store.banned.push(number);
    await saveNumbers(ctx.store.banCol, ctx.store.banned);
    await ctx.reply(copy.banAdded(number));
}

async function unban(ctx, args) {
    const number = numberFromCommand(args, ctx.msg);
    if (!number) return ctx.reply(copy.unbanUsage);
    const before = ctx.store.banned.length;
    ctx.store.banned = ctx.store.banned.filter((item) => normalizeNumber(item) !== number);
    if (ctx.store.banned.length === before) return ctx.reply(copy.unbanMissing);
    await saveNumbers(ctx.store.banCol, ctx.store.banned);
    await ctx.reply(copy.unbanDone(number));
}

async function banned(ctx) {
    if (!ctx.store.banned.length) return ctx.reply(copy.bannedEmpty);
    await ctx.reply(copy.bannedList(ctx.store.banned));
}

async function restart(ctx) {
    if (!ctx.isOwner) return ctx.reply(copy.ownerOnly);
    await ctx.reply(copy.restarting);
    setTimeout(() => process.exit(0), 2000);
}

async function forget(ctx, args) {
    if (!ctx.isOwner) return ctx.reply(copy.ownerOnly);
    if (String(args || '').trim().toLowerCase() === 'todo') {
        ctx.store.geminiMemory.clear();
        await ctx.reply(copy.forgotAll);
        return;
    }
    ctx.store.geminiMemory.delete(ctx.from);
    await ctx.reply(copy.forgotChat);
}

function adminCommands() {
    return {
        '/status': status,
        '/on': turnOn,
        '/off': turnOff,
        '/admins': adminsMode,
        '/admin': admin,
        '/adminslist': adminList,
        '/ban': ban,
        '/unban': unban,
        '/baneados': banned,
        '/reiniciar': restart,
        '/olvidar': forget
    };
}

module.exports = { adminCommands, isAdminNumber, isBanned };
