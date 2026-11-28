const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const TRACKED = require('../config/trackedWords');

const dir = path.join(__dirname, '..', '..', 'data');
fs.mkdirSync(dir, { recursive: true });

const db = new Database(path.join(dir, 'stats.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS feature_usage (
    feature TEXT NOT NULL, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (feature, guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS word_counts (
    term TEXT NOT NULL, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (term, guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
INSERT OR IGNORE INTO meta (key, value) VALUES ('since', datetime('now'));
`);

const addFeature = db.prepare(`
    INSERT INTO feature_usage (feature, guild_id, user_id, count) VALUES (?, ?, ?, 1)
    ON CONFLICT(feature, guild_id, user_id) DO UPDATE SET count = count + 1`);

const addWord = db.prepare(`
    INSERT INTO word_counts (term, guild_id, user_id, count) VALUES (?, ?, ?, ?)
    ON CONFLICT(term, guild_id, user_id) DO UPDATE SET count = count + excluded.count`);

const addWordsTx = db.transaction((entries, guildId, userId) => {
    for (const [term, n] of entries) addWord.run(term, guildId, userId, n);
});

// ---------- Palabras ----------
const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const patterns = TRACKED.map(raw => {
    const wildcard = raw.endsWith('*');
    const base = normalize(wildcard ? raw.slice(0, -1) : raw).trim();
    const end = wildcard ? '' : '(?![\\p{L}\\p{N}])';
    return { term: raw, re: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(base)}${end}`, 'gu') };
});

function countWords(message) {
    try {
        if (message.author.bot || !message.guildId || !message.content) return;

        const text = normalize(message.content.replace(/https?:\/\/\S+/g, ' ').replace(/<[^>]+>/g, ' '));
        const entries = [];
        for (const { term, re } of patterns) {
            const matches = text.match(re);
            if (matches) entries.push([term, matches.length]);
        }
        if (entries.length) addWordsTx(entries, message.guildId, message.author.id);
    } catch (error) {
        console.error('[Stats] Error contando palabras:', error.message);
    }
}

// ---------- Funciones ----------
function track(feature, guildId, userId) {
    try {
        addFeature.run(feature, guildId ?? 'dm', userId);
    } catch (error) {
        console.error('[Stats] Error registrando uso:', error.message);
    }
}

// ---------- Consultas ----------
function getOverview(guildId) {
    const one = (sql, ...p) => db.prepare(sql).get(...p).total;
    return {
        since: db.prepare(`SELECT value FROM meta WHERE key = 'since'`).get().value,
        server: one(`SELECT COALESCE(SUM(count),0) total FROM feature_usage WHERE guild_id = ?`, guildId),
        global: one(`SELECT COALESCE(SUM(count),0) total FROM feature_usage`),
        words: one(`SELECT COALESCE(SUM(count),0) total FROM word_counts WHERE guild_id = ?`, guildId),
    };
}

function getFeatures(guildId) {
    return db.prepare(`
        SELECT feature, SUM(count) AS total FROM feature_usage
        WHERE guild_id = ? GROUP BY feature ORDER BY total DESC LIMIT 20`).all(guildId);
}

function getWords(guildId) {
    return db.prepare(`
        SELECT term, SUM(count) AS total,
            (SELECT user_id FROM word_counts w2
             WHERE w2.guild_id = w.guild_id AND w2.term = w.term
             ORDER BY count DESC LIMIT 1) AS top_user
        FROM word_counts w WHERE guild_id = ?
        GROUP BY term ORDER BY total DESC LIMIT 20`).all(guildId);
}

module.exports = { track, countWords, getOverview, getFeatures, getWords };