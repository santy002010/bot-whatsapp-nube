async function searchLyrics(query) {
    const res = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
        { signal: AbortSignal.timeout(15000) }
    );
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) return { ranked: [], winner: null };

    const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 1);
    const score = (track) => {
        const title = (track.trackName || '').toLowerCase();
        const artist = (track.artistName || '').toLowerCase();
        let points = 0;
        for (const term of terms) {
            if (title.includes(term)) points += 3;
            if (artist.includes(term)) points += 4;
            if (title === term || artist === term) points += 2;
        }
        return points;
    };

    const ranked = [...data].sort((a, b) => score(b) - score(a)).slice(0, 8);
    const winner = ranked.length === 1 || score(ranked[0]) > score(ranked[1] || {}) + 3;
    return { ranked, winner: winner ? ranked[0] : null };
}

function plainLyrics(track) {
    if (track.syncedLyrics) {
        return track.syncedLyrics.replace(/\[\d{2}:\d{2}\.\d{2,3}\]/g, '').trim();
    }
    return track.plainLyrics || '';
}

module.exports = { searchLyrics, plainLyrics };
