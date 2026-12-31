function plainLyrics(track) {
    if (!track) return '';
    if (track.syncedLyrics) {
        return track.syncedLyrics.replace(/\[\d{2}:\d{2}\.\d{2,3}\]/g, '').trim();
    }
    return track.plainLyrics || '';
}

function fold(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function lyricWeight(track) {
    return plainLyrics(track).length;
}

function groupTracks(tracks) {
    const songs = [];
    const songAt = new Map();
    for (const track of tracks) {
        const key = `${fold(track.trackName)}|${fold(track.artistName)}`;
        if (key === '|') continue;
        const index = songAt.get(key);
        if (index === undefined) {
            songAt.set(key, songs.length);
            songs.push(track);
            continue;
        }
        if (lyricWeight(track) > lyricWeight(songs[index])) songs[index] = track;
    }

    const seenLyrics = new Set();
    const unique = [];
    for (const track of songs) {
        const sample = fold(plainLyrics(track)).slice(0, 180);
        if (sample) {
            if (seenLyrics.has(sample)) continue;
            seenLyrics.add(sample);
        }
        unique.push(track);
    }
    return unique;
}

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
        if (plainLyrics(track)) points += 1;
        return points;
    };

    const ranked = groupTracks([...data].sort((a, b) => score(b) - score(a))).slice(0, 8);
    const winner = ranked.length === 1 || score(ranked[0]) > score(ranked[1] || {}) + 3;
    return { ranked, winner: winner ? ranked[0] : null };
}

module.exports = { searchLyrics, plainLyrics, groupTracks };
