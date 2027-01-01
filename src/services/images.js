const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function blocked(text) {
    return /porn|porno|nsfw|xxx|hentai|onlyfans|nude|desnudos?/i.test(String(text || ''));
}

async function downloadImage(url) {
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' },
        redirect: 'follow',
        signal: AbortSignal.timeout(12000)
    });
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !type.startsWith('image/') || type.includes('svg')) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length < 800 || data.length > 2_000_000) return null;
    return data;
}

async function searchImage(_config, query) {
    if (blocked(query)) return null;
    const url = new URL('https://api.openverse.org/v1/images/');
    url.searchParams.set('q', query);
    url.searchParams.set('page_size', '10');
    url.searchParams.set('mature', 'false');
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) throw new Error(`el buscador respondio ${res.status}`);
    const json = await res.json();
    const items = (json.results || []).filter((item) => item && !item.mature && !blocked(item.title));
    for (let i = items.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const swap = items[i];
        items[i] = items[j];
        items[j] = swap;
    }
    for (const item of items.slice(0, 6)) {
        const links = [
            item.id ? `https://api.openverse.org/v1/images/${item.id}/thumb/` : '',
            item.thumbnail,
            item.url
        ].filter(Boolean);
        for (const link of links) {
            try {
                const image = await downloadImage(link);
                if (image) return image;
            } catch (_err) {}
        }
    }
    return null;
}

module.exports = { searchImage };
