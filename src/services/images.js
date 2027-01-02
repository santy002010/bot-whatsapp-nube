const UA = 'PersonalWhatsAppBot/1.0 (educational; node)';

function blocked(text) {
    return /porn|porno|nsfw|xxx|hentai|onlyfans|nude|desnudos?/i.test(String(text || ''));
}

async function downloadImage(url) {
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'image/*' },
        redirect: 'follow',
        signal: AbortSignal.timeout(12000)
    });
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !type.startsWith('image/') || type.includes('svg')) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length < 800 || data.length > 2_000_000) return null;
    return data;
}

async function wikiThumbs(lang, query) {
    const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
    url.searchParams.set('action', 'query');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrsearch', query);
    url.searchParams.set('gsrlimit', '6');
    url.searchParams.set('prop', 'pageimages');
    url.searchParams.set('piprop', 'thumbnail');
    url.searchParams.set('pithumbsize', '800');
    url.searchParams.set('format', 'json');
    const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Object.values(json?.query?.pages || {})
        .map((page) => ({
            title: page.title || '',
            url: page.thumbnail?.source || ''
        }))
        .filter((page) => page.url && !blocked(page.title));
}

async function searchImage(_config, query) {
    if (blocked(query)) return null;
    const found = [];
    for (const lang of ['es', 'en']) {
        try {
            found.push(...await wikiThumbs(lang, query));
        } catch (_err) {}
    }
    for (let i = found.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const swap = found[i];
        found[i] = found[j];
        found[j] = swap;
    }
    for (const item of found.slice(0, 5)) {
        try {
            const image = await downloadImage(item.url);
            if (image) return image;
        } catch (_err) {}
    }
    return null;
}

module.exports = { searchImage };
