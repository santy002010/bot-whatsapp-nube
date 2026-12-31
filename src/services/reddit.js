const UA = 'whatsapp-bot/3.0';

function blockedSubreddit(name) {
    return /nsfw|porn|gonewild|sex/i.test(String(name || ''));
}

function asPost(raw) {
    if (!raw || raw.over_18 || raw.over18) return null;
    const subreddit = String(raw.subreddit || '').replace(/^r\//, '');
    if (blockedSubreddit(subreddit)) return null;
    const permalink = raw.permalink || '';
    const title = raw.title || '';
    if (!title) return null;
    return {
        title,
        subreddit: subreddit || '?',
        permalink: permalink.startsWith('http') ? new URL(permalink).pathname : permalink,
        url: raw.url || '',
        selftext: raw.selftext || raw.body || ''
    };
}

async function readJson(url) {
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
}

async function fromArctic(query) {
    const url = `https://arctic-shift.photon-reddit.com/api/posts/search?query=${encodeURIComponent(query)}&limit=15&over_18=false&sort=desc`;
    const json = await readJson(url);
    return (json?.data || []).map(asPost).filter(Boolean);
}

async function fromPullpush(query) {
    const url = `https://api.pullpush.io/reddit/search/submission/?q=${encodeURIComponent(query)}&size=15&over_18=false`;
    const json = await readJson(url);
    return (json?.data || []).map(asPost).filter(Boolean);
}

function fromGoogleItem(item) {
    const link = item.link || '';
    if (!/reddit\.com\/r\/[^/]+\/comments\//i.test(link)) return null;
    const subreddit = (link.match(/reddit\.com\/r\/([^/]+)/i) || [])[1] || '?';
    const path = (link.match(/reddit\.com(\/r\/[^?#]+)/i) || [])[1] || '';
    return asPost({
        title: item.title || '',
        subreddit,
        permalink: path,
        url: link,
        selftext: item.snippet || '',
        over_18: false
    });
}

async function fromGoogle(config, query) {
    if (!config?.googleSearchKey || !config?.googleCx) return [];
    const url = new URL('https://www.googleapis.com/customsearch/v1');
    url.searchParams.set('key', config.googleSearchKey);
    url.searchParams.set('cx', config.googleCx);
    url.searchParams.set('q', `site:reddit.com/r ${query}`);
    url.searchParams.set('num', '8');
    url.searchParams.set('safe', 'active');
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return [];
    return (json.items || []).map(fromGoogleItem).filter(Boolean);
}

async function searchReddit(query, config) {
    const sources = [fromArctic, fromPullpush];
    for (const source of sources) {
        try {
            const posts = await source(query);
            if (posts.length) return posts[Math.floor(Math.random() * Math.min(posts.length, 8))];
        } catch (_err) {}
    }
    try {
        const posts = await fromGoogle(config, query);
        if (posts.length) return posts[Math.floor(Math.random() * Math.min(posts.length, 8))];
    } catch (_err) {}
    return null;
}

function isImageUrl(url) {
    return Boolean(url) && (/\.(jpeg|jpg|gif|png|webp)(\?|#|$)/i.test(url) || url.includes('i.redd.it') || url.includes('i.imgur.com'));
}

module.exports = { searchReddit, isImageUrl, asPost };
