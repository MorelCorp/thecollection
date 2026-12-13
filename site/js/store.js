// The Collection: persistent storage.
//
// Everything lives in localStorage under the "tc:" prefix:
//   tc:meta          general info on all games (plays, time played, last played)
//   tc:game:<id>     one record per game, owned by that game
//   tc:backup:...    copies of records that could not be read or migrated
//
// Every record is stored as { v: <schema version>, data: <payload>, savedAt }.
//
// Why saves survive app upgrades:
//   - The service worker only versions *cache storage* (the app files). It never
//     touches localStorage, so installing a new version keeps every save.
//   - When a record's shape changes, bump its version and add a migration
//     (migrations[n] turns v n data into v n+1). Old saves are upgraded on load.
//   - A record that cannot be parsed or migrated is copied to tc:backup:* before
//     the game falls back to defaults, so nothing is ever silently destroyed.
//   - A record written by a *newer* app version is left untouched (read-only).

export const PREFIX = 'tc:';
const META_KEY = PREFIX + 'meta';

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // access can throw in some privacy modes
  }
}

function fresh(defaults) {
  return typeof defaults === 'function' ? defaults() : structuredClone(defaults);
}

function backup(key, raw) {
  try {
    storage()?.setItem(`${PREFIX}backup:${key.slice(PREFIX.length)}:${Date.now()}`, raw);
  } catch {
    /* storage full: nothing more we can do */
  }
}

function write(key, v, data) {
  try {
    storage()?.setItem(key, JSON.stringify({ v, data, savedAt: Date.now() }));
    return true;
  } catch (e) {
    console.warn(`[store] could not save ${key}`, e);
    return false;
  }
}

/**
 * A versioned record in localStorage.
 * @param {string} key full storage key
 * @param {{version: number, defaults: object|Function, migrations?: Record<number, Function>}} opts
 */
export function openRecord(key, { version, defaults, migrations = {} }) {
  let readOnly = false;

  function load() {
    const raw = storage()?.getItem(key);
    if (raw == null) return fresh(defaults);

    let rec;
    try {
      rec = JSON.parse(raw);
    } catch {
      rec = null;
    }
    if (!rec || typeof rec !== 'object' || typeof rec.v !== 'number' || !('data' in rec)) {
      backup(key, raw);
      return fresh(defaults);
    }
    if (rec.v === version) return rec.data;
    if (rec.v > version) {
      // Saved by a newer version of the app (e.g. an old cached copy is running).
      // Do not overwrite it.
      readOnly = true;
      console.warn(`[store] ${key} is v${rec.v}, this app knows v${version}: read-only`);
      return fresh(defaults);
    }

    let data = rec.data;
    try {
      for (let v = rec.v; v < version; v++) {
        const step = migrations[v];
        if (!step) throw new Error(`no migration from v${v}`);
        data = step(data);
      }
    } catch (e) {
      console.warn(`[store] migration of ${key} failed, backed up`, e);
      backup(key, raw);
      return fresh(defaults);
    }
    write(key, version, data);
    return data;
  }

  return {
    key,
    load,
    save(data) {
      return readOnly ? false : write(key, version, data);
    },
    clear() {
      if (!readOnly) storage()?.removeItem(key);
    },
    get readOnly() {
      return readOnly;
    },
  };
}

/** The record a game owns: tc:game:<id>. */
export function gameStore(id, opts) {
  return openRecord(`${PREFIX}game:${id}`, opts);
}

// ---- General info on all games -------------------------------------------

const metaRecord = openRecord(META_KEY, {
  version: 1,
  defaults: () => ({ games: {} }),
});

const blankStats = () => ({ plays: 0, timeMs: 0, lastPlayed: null });

export const meta = {
  /** Stats of every game that has been played: { [id]: {plays, timeMs, lastPlayed} } */
  all() {
    return metaRecord.load().games;
  },
  stats(id) {
    return { ...blankStats(), ...this.all()[id] };
  },
  update(id, fn) {
    const m = metaRecord.load();
    const s = { ...blankStats(), ...m.games[id] };
    fn(s);
    m.games[id] = s;
    metaRecord.save(m);
    return s;
  },
  recordPlay(id) {
    return this.update(id, (s) => {
      s.plays += 1;
      s.lastPlayed = Date.now();
    });
  },
  addTime(id, ms) {
    if (ms > 0) this.update(id, (s) => (s.timeMs += Math.round(ms)));
  },
};

/** Games sorted most played first (then most recent, then catalogue order). */
export function rankGames(games, stats) {
  return games
    .map((g, i) => ({ g, i, s: { ...blankStats(), ...stats[g.id] } }))
    .sort(
      (a, b) =>
        b.s.plays - a.s.plays || (b.s.lastPlayed ?? 0) - (a.s.lastPlayed ?? 0) || a.i - b.i,
    )
    .map((x) => x.g);
}

// ---- App-level preferences (owned by the menu) -------------------------------

const prefsRecord = openRecord(`${PREFIX}prefs`, {
  version: 1,
  defaults: () => ({ favorites: [] }),
});

export const prefs = {
  /** Favourite game ids, in the order they were added. */
  favorites() {
    const f = prefsRecord.load().favorites;
    return Array.isArray(f) ? f.filter((id) => typeof id === 'string') : [];
  },
  isFavorite(id) {
    return prefs.favorites().includes(id);
  },
  /** Add or remove a favourite and save at once. Returns true when it is now a favourite. */
  toggleFavorite(id) {
    const list = prefs.favorites();
    const on = !list.includes(id);
    prefsRecord.save({ ...prefsRecord.load(), favorites: on ? [...list, id] : list.filter((x) => x !== id) });
    return on;
  },
};

// ---- Backup ----------------------------------------------------------------

/** Every tc:* entry, raw, for a backup file. */
export function exportAll() {
  const ls = storage();
  const entries = {};
  if (ls) {
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k.startsWith(PREFIX)) entries[k] = ls.getItem(k);
    }
  }
  return { app: 'the-collection', exportedAt: new Date().toISOString(), entries };
}

/** Restore a backup made by exportAll(). Replaces the saves it contains. */
export function importAll(backupFile) {
  if (backupFile?.app !== 'the-collection' || typeof backupFile.entries !== 'object') {
    throw new Error('Ce fichier n’est pas une sauvegarde de La Collection.');
  }
  const ls = storage();
  let n = 0;
  for (const [k, v] of Object.entries(backupFile.entries)) {
    if (k.startsWith(PREFIX) && typeof v === 'string') {
      ls.setItem(k, v);
      n++;
    }
  }
  return n;
}

/** Ask the browser not to evict our storage under pressure. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* not supported */
  }
}
