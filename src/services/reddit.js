async function searchReddit(query) {
    let posts = [];
    let status = 0;
    const res = await fetch(
        `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&limit=25&raw_json=1`,
        {
            headers: {
                'User-Agent': 'Mozilla/5.0 BotWhatsApp/3.0',
                Accept: 'application/json'
            },
            signal: AbortSignal.timeout(15000)
        }
    );
    status = res.status;
    if (res.ok) {
        const json = await res.json();
        posts = (json?.data?.children || [])
            .map((item) => item.data)
            .filter((post) => post && !post.over_18);
    }

    if (!posts.length) {
        const alt = await fetch(
            `https://api.pullpush.io/reddit/search/submission/?q=${encodeURIComponent(query)}&size=20`,
            { signal: AbortSignal.timeout(15000) }
        );
        if (alt.ok) {
            const json = await alt.json();
            posts = (json?.data || []).filter((post) => post && !post.over_18);
        } else if (!res.ok) {
            throw new Error(`Reddit respondio ${status}`);
        }
    }

    if (!posts.length) return null;
    const pool = posts.slice(0, 15);
    return pool[Math.floor(Math.random() * pool.length)];
}

function isImageUrl(url) {
    return Boolean(url) && (/\.(jpeg|jpg|gif|png)$/i.test(url) || url.includes('i.redd.it'));
}

module.exports = { searchReddit, isImageUrl };
