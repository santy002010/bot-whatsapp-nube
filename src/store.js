function createStore() {
    return {
        botEnabled: true,
        soloAdmins: false,
        admins: [],
        banned: [],
        seen: new Set(),
        messages: new Map(),
        lyricsPending: new Map(),
        geminiMemory: new Map(),
        adminCol: null,
        banCol: null,
        pairingTimer: null,
        pairingAsked: false,
        sock: null
    };
}

module.exports = { createStore };
