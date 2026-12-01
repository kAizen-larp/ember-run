// Progress and settings for Ember Run: best times, embers, stars, unlocked levels.
// Pure functions plus a storage wrapper that never throws (private windows and sandboxed
// frames can block localStorage). No Phaser import, so `node --test` covers it.
(function (root) {
  const KEY = 'ember-run/save/v1';
  const VERSION = 1;

  const DEFAULT_SETTINGS = { shake: true, flashes: true, music: 0.6, sfx: 0.8 };

  function fresh() {
    return { version: VERSION, unlocked: 1, levels: {}, settings: { ...DEFAULT_SETTINGS } };
  }

  // Older or damaged saves are repaired field by field instead of being thrown away.
  function migrate(data) {
    const s = fresh();
    if (!data || typeof data !== 'object') return s;
    if (Number.isInteger(data.unlocked) && data.unlocked >= 1) s.unlocked = data.unlocked;
    if (data.levels && typeof data.levels === 'object') {
      for (const [k, v] of Object.entries(data.levels)) {
        if (!v || typeof v !== 'object') continue;
        s.levels[k] = {
          bestTime: Number.isFinite(v.bestTime) ? v.bestTime : null,
          bestEmbers: Number.isInteger(v.bestEmbers) ? v.bestEmbers : 0,
          stars: Number.isInteger(v.stars) ? Math.max(0, Math.min(3, v.stars)) : 0,
          secret: v.secret === true,
        };
      }
    }
    if (data.settings && typeof data.settings === 'object') {
      for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (typeof data.settings[k] === typeof DEFAULT_SETTINGS[k]) s.settings[k] = data.settings[k];
      }
    }
    return s;
  }

  // 1 star for finishing, +1 for every ember, +1 for beating the par time.
  function rate({ time, embers, total, par }) {
    return 1 + (embers >= total ? 1 : 0) + (time <= par ? 1 : 0);
  }

  // Returns a new save plus what improved, for the results screen.
  function record(save, levelIndex, result, levelCount) {
    const next = migrate(JSON.parse(JSON.stringify(save)));
    const key = String(levelIndex);
    const prev = next.levels[key] || { bestTime: null, bestEmbers: 0, stars: 0, secret: false };
    const stars = rate(result);
    const newBest = prev.bestTime === null || result.time < prev.bestTime;
    next.levels[key] = {
      bestTime: newBest ? result.time : prev.bestTime,
      bestEmbers: Math.max(prev.bestEmbers, result.embers),
      stars: Math.max(prev.stars, stars),
      secret: prev.secret || !!result.secret,
    };
    next.unlocked = Math.min(levelCount, Math.max(next.unlocked, levelIndex + 2));
    return { save: next, stars, newBest, previousBest: prev.bestTime };
  }

  function formatTime(t) {
    if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
  }

  // Storage that degrades to memory when localStorage is missing or throws.
  function createStore(storage) {
    let memory = null;
    return {
      load() {
        try {
          const raw = storage && storage.getItem(KEY);
          return migrate(raw ? JSON.parse(raw) : null);
        } catch {
          return migrate(memory);
        }
      },
      save(data) {
        memory = data;
        try { if (storage) storage.setItem(KEY, JSON.stringify(data)); } catch { /* memory only */ }
      },
    };
  }

  const api = { KEY, VERSION, DEFAULT_SETTINGS, fresh, migrate, rate, record, formatTime, createStore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Save = api;
})(typeof window !== 'undefined' ? window : globalThis);
