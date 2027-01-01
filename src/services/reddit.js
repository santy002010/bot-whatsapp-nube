const UA = 'whatsapp-bot/3.0';

function blockedSubreddit(name) {
    return /nsfw|porn|gonewild|onlyfans|hentai|rule34|nude|erotic|r4r|emparej|tinder|hookup|sex/i.test(String(name || ''));
}

function blockedText(text) {
    return /porn|porno|nsfw|xxx|hentai|onlyfans|nude|desnudos?/i.test(String(text || ''));
}

function asPost(raw) {
    if (!raw || raw.over_18 || raw.over18) return null;
    const subreddit = String(raw.subreddit || '').replace(/^r\//, '');
    if (blockedSubreddit(subreddit)) return null;
    const title = raw.title || '';
    if (!title || blockedText(title) || blockedText(raw.selftext)) return null;
    const permalink = raw.permalink || '';
    return {
        title,
        subreddit: subreddit || '?',
        permalink: permalink.startsWith('http') ? new URL(permalink).pathname : permalink,
        url: raw.url || '',
        selftext: raw.selftext || raw.body || ''
    };
}

async function fromPullpush(query, field) {
    const url = new URL('https://api.pullpush.io/reddit/search/submission/');
    url.searchParams.set(field, query);
    url.searchParams.set('size', '15');
    url.searchParams.set('over_18', 'false');
    url.searchParams.set('sort', 'desc');
    url.searchParams.set('sort_type', 'score');
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(14000)
    });
    if (!res.ok) throw new Error(String(res.status));
    const json = await res.json();
    return (json?.data || []).map(asPost).filter(Boolean);
}

async function searchReddit(query) {
    if (blockedText(query)) return null;
    for (const field of ['title', 'q']) {
        try {
            const posts = await fromPullpush(query, field);
            if (posts.length) return posts[Math.floor(Math.random() * Math.min(posts.length, 8))];
        } catch (_err) {}
    }
    return null;
}

function isImageUrl(url) {
    return Boolean(url) && (/\.(jpeg|jpg|gif|png|webp)(\?|#|$)/i.test(url) || url.includes('i.redd.it') || url.includes('i.imgur.com'));
}

module.exports = { searchReddit, isImageUrl, asPost };
