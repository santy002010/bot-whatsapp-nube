async function searchImage(config, query) {
    const url = new URL('https://www.googleapis.com/customsearch/v1');
    url.searchParams.set('key', config.googleSearchKey);
    url.searchParams.set('cx', config.googleCx);
    url.searchParams.set('q', query);
    url.searchParams.set('searchType', 'image');
    url.searchParams.set('safe', 'active');

    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(json?.error?.message || `el buscador respondio ${res.status}`);
    }
    const items = json.items || [];
    if (!items.length) return null;
    return items[Math.floor(Math.random() * items.length)].link;
}

module.exports = { searchImage };
