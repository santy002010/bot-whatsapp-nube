const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function urlsFromItem(item) {
    const found = [];
    const push = (value) => {
        if (typeof value === 'string' && value.startsWith('https://')) found.push(value);
    };
    push(item?.link);
    push(item?.image?.thumbnailLink);
    const pages = item?.pagemap || {};
    for (const group of [pages.cse_image, pages.cse_thumbnail, pages.imageobject]) {
        for (const entry of group || []) push(entry.src || entry.content || entry);
    }
    const direct = [];
    const rest = [];
    for (const url of found) {
        if (/\.(jpe?g|png|gif|webp)(\?|#|$)/i.test(url) || url.includes('pinimg.com') || url.includes('gstatic.com')) {
            direct.push(url);
        } else {
            rest.push(url);
        }
    }
    return [...new Set([...direct, ...rest])];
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

async function googleItems(config, query, images) {
    const url = new URL('https://www.googleapis.com/customsearch/v1');
    url.searchParams.set('key', config.googleSearchKey);
    url.searchParams.set('cx', config.googleCx);
    url.searchParams.set('q', query);
    url.searchParams.set('num', '8');
    url.searchParams.set('safe', 'active');
    if (images) url.searchParams.set('searchType', 'image');
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        const error = new Error(json?.error?.message || `el buscador respondio ${res.status}`);
        error.status = res.status;
        throw error;
    }
    return json.items || [];
}

async function searchImage(config, query) {
    let lastError;
    const batches = [];
    try {
        batches.push(await googleItems(config, query, true));
    } catch (err) {
        lastError = err;
    }
    try {
        batches.push(await googleItems(config, query, false));
    } catch (err) {
        lastError = err;
    }

    for (const items of batches) {
        for (const item of items) {
            for (const link of urlsFromItem(item)) {
                try {
                    const image = await downloadImage(link);
                    if (image) return image;
                } catch (_err) {}
            }
        }
    }
    if (!batches.some((items) => items.length)) {
        if (lastError) throw lastError;
        return null;
    }
    return null;
}

module.exports = { searchImage, urlsFromItem };
