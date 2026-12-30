/* Typeora — local-first persistence layer. IndexedDB is the primary database; a transactional
   localStorage fallback keeps the app usable if IndexedDB is blocked by the browser. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils;

  const DB_NAME = 'typeora_db';
  const DB_VERSION = 1;
  const STORES = ['paragraphs', 'categories', 'sessions', 'settings'];
  const KEY_PATHS = { paragraphs: 'id', categories: 'id', sessions: 'id', settings: 'key' };
  const FALLBACK_KEY = 'typeora.fallback.v1';

  const BUILTIN_CATEGORIES = [
    { id: 'cat-general-english', name: 'General English' },
    { id: 'cat-gk', name: 'GK' },
    { id: 'cat-gs', name: 'GS' },
    { id: 'cat-mathematics', name: 'Mathematics' },
    { id: 'cat-reasoning', name: 'Reasoning' },
    { id: 'cat-newspaper', name: 'Newspaper' },
    { id: 'cat-vocabulary', name: 'Vocabulary' },
    { id: 'cat-story', name: 'Story' },
    { id: 'cat-custom', name: 'Custom' }
  ];

  const DEFAULT_SETTINGS = {
    theme: 'light',
    profileName: 'Local Typist',
    showLiveWpm: true,
    showAccuracy: true,
    soundEffects: true,
    keyboardSounds: false,
    autoScroll: true,
    allowPaste: false,
    fontSize: 24,
    typingColor: 'classic',
    defaultCategory: 'Any',
    defaultDifficulty: 'Any',
    countdown: 0,
    testDuration: 15,
    lastParagraphId: null
  };

  const state = {
    mode: 'idb', // 'idb' | 'local'
    db: null,
    openPromise: null,
    readyPromise: null,
    fallbackReason: ''
  };

  /* ------------------------------------------------------------------ */
  /* Settings sanitising                                                 */
  /* ------------------------------------------------------------------ */
  function sanitizeSettings(input) {
    const d = DEFAULT_SETTINGS;
    const s = input && typeof input === 'object' ? input : {};
    const bool = function (key) { return typeof s[key] === 'boolean' ? s[key] : d[key]; };
    const profile = typeof s.profileName === 'string' ? s.profileName.trim().slice(0, 40) : d.profileName;
    const fontSize = Number(s.fontSize);
    const countdown = Number(s.countdown);
    const testDuration = Number(s.testDuration);
    return {
      theme: ['light', 'dark', 'system'].indexOf(s.theme) >= 0 ? s.theme : d.theme,
      profileName: profile || d.profileName,
      showLiveWpm: bool('showLiveWpm'),
      showAccuracy: bool('showAccuracy'),
      soundEffects: bool('soundEffects'),
      keyboardSounds: bool('keyboardSounds'),
      autoScroll: bool('autoScroll'),
      allowPaste: bool('allowPaste'),
      fontSize: isFinite(fontSize) ? U.clamp(Math.round(fontSize), 16, 44) : d.fontSize,
      typingColor: ['classic', 'ocean', 'colorblind', 'contrast'].indexOf(s.typingColor) >= 0 ? s.typingColor : d.typingColor,
      defaultCategory: typeof s.defaultCategory === 'string' && s.defaultCategory.trim() ? s.defaultCategory.trim() : d.defaultCategory,
      defaultDifficulty: ['Any', 'Beginner', 'Intermediate', 'Advanced'].indexOf(s.defaultDifficulty) >= 0 ? s.defaultDifficulty : d.defaultDifficulty,
      countdown: [0, 3, 5].indexOf(countdown) >= 0 ? countdown : d.countdown,
      testDuration: [1, 5, 10, 15, 20, 30, 45, 60].indexOf(testDuration) >= 0 ? testDuration : d.testDuration,
      lastParagraphId: typeof s.lastParagraphId === 'string' && s.lastParagraphId ? s.lastParagraphId : null
    };
  }

  /* ------------------------------------------------------------------ */
  /* IndexedDB engine                                                    */
  /* ------------------------------------------------------------------ */
  function openIDB() {
    if (state.db) return Promise.resolve(state.db);
    if (state.openPromise) return state.openPromise;
    state.openPromise = new Promise(function (resolve, reject) {
      if (!('indexedDB' in window) || !window.indexedDB) {
        reject(new Error('IndexedDB is not supported by this browser.'));
        return;
      }
      let req;
      try { req = window.indexedDB.open(DB_NAME, DB_VERSION); }
      catch (err) { reject(err); return; }
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains('paragraphs')) {
          const p = db.createObjectStore('paragraphs', { keyPath: 'id' });
          p.createIndex('category', 'category', { unique: false });
          p.createIndex('difficulty', 'difficulty', { unique: false });
          p.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('categories')) {
          db.createObjectStore('categories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sessions')) {
          const s = db.createObjectStore('sessions', { keyPath: 'id' });
          s.createIndex('paragraphId', 'paragraphId', { unique: false });
          s.createIndex('completedAt', 'completedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };
      req.onsuccess = function () {
        state.db = req.result;
        state.db.onversionchange = function () {
          try { state.db.close(); } catch (e) { /* ignore */ }
          state.db = null;
          state.openPromise = null;
        };
        resolve(state.db);
      };
      req.onerror = function () { reject(req.error || new Error('Could not open the local database.')); };
      req.onblocked = function () { reject(new Error('The local database is blocked by another tab. Close other Typeora tabs and reload.')); };
    }).catch(function (err) {
      state.openPromise = null;
      throw err;
    });
    return state.openPromise;
  }

  function reqPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error('Database request failed.')); };
    });
  }

  function idbTransaction(storeNames, mode, executor) {
    return openIDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        let tx;
        try { tx = db.transaction(storeNames, mode); }
        catch (err) { reject(err); return; }
        let settled = false;
        let result;
        tx.oncomplete = function () {
          if (settled) return;
          settled = true;
          resolve(result);
        };
        tx.onerror = function () {
          if (settled) return;
          settled = true;
          reject(tx.error || new Error('Database transaction failed.'));
        };
        tx.onabort = function () {
          if (settled) return;
          settled = true;
          reject(tx.error || new Error('Database transaction was aborted.'));
        };
        const api = {
          get: function (store, key) { return reqPromise(tx.objectStore(store).get(key)); },
          getAll: function (store) { return reqPromise(tx.objectStore(store).getAll()); },
          put: function (store, value) { return reqPromise(tx.objectStore(store).put(value)); },
          delete: function (store, key) { return reqPromise(tx.objectStore(store).delete(key)); },
          clear: function (store) { return reqPromise(tx.objectStore(store).clear()); }
        };
        Promise.resolve().then(function () { return executor(api); }).then(function (res) {
          result = res;
        }, function (err) {
          if (settled) return;
          settled = true;
          try { tx.abort(); } catch (e) { /* ignore */ }
          reject(err);
        });
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* localStorage fallback engine (used only when IndexedDB is blocked)  */
  /* ------------------------------------------------------------------ */
  function canUseLocalStorage() {
    try {
      const k = '__typeora_probe__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }

  function readFallback() {
    const empty = { paragraphs: {}, categories: {}, sessions: {}, settings: {} };
    try {
      const raw = window.localStorage.getItem(FALLBACK_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      STORES.forEach(function (s) { if (!parsed[s] || typeof parsed[s] !== 'object') parsed[s] = {}; });
      return parsed;
    } catch (e) { return empty; }
  }

  function localTransaction(storeNames, mode, executor) {
    return new Promise(function (resolve, reject) {
      let data;
      try { data = readFallback(); }
      catch (err) { reject(err); return; }
      const working = U.deepClone(data);
      const api = {
        get: function (store, key) { const v = working[store][key]; return Promise.resolve(v === undefined ? undefined : U.deepClone(v)); },
        getAll: function (store) { return Promise.resolve(Object.keys(working[store]).map(function (k) { return U.deepClone(working[store][k]); })); },
        put: function (store, value) { const key = value[KEY_PATHS[store]]; working[store][key] = U.deepClone(value); return Promise.resolve(key); },
        delete: function (store, key) { delete working[store][key]; return Promise.resolve(); },
        clear: function (store) { working[store] = {}; return Promise.resolve(); }
      };
      Promise.resolve().then(function () { return executor(api); }).then(function (res) {
        try {
          if (mode === 'readwrite') window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(working));
          resolve(res);
        } catch (err) {
          reject(new Error('Local storage is full or unavailable. (' + (err && err.message ? err.message : 'quota error') + ')'));
        }
      }, function (err) { reject(err); });
    });
  }

  function transaction(storeNames, mode, executor) {
    const stores = Array.isArray(storeNames) ? storeNames : [storeNames];
    return state.mode === 'local' ? localTransaction(stores, mode, executor) : idbTransaction(stores, mode, executor);
  }

  function builtinRecords() {
    const createdAt = '2026-01-01T00:00:00.000Z';
    return BUILTIN_CATEGORIES.map(function (c) {
      return { id: c.id, name: c.name, builtin: true, createdAt: createdAt };
    });
  }

  function seedBuiltinsTx(tx) {
    return tx.getAll('categories').then(function (existing) {
      const names = {};
      const ids = {};
      existing.forEach(function (c) { names[String(c.name).toLowerCase()] = true; ids[c.id] = true; });
      const adds = BUILTIN_CATEGORIES.filter(function (c) { return !names[c.name.toLowerCase()] && !ids[c.id]; });
      return Promise.all(adds.map(function (c) {
        return tx.put('categories', { id: c.id, name: c.name, builtin: true, createdAt: '2026-01-01T00:00:00.000Z' });
      }));
    });
  }

  function ensureReady() {
    if (state.readyPromise) return state.readyPromise;
    state.readyPromise = (function () {
      let p;
      if (state.mode === 'local') {
        p = Promise.resolve();
      } else {
        p = openIDB().catch(function (err) {
          state.fallbackReason = err && err.message ? err.message : 'IndexedDB unavailable';
          if (!canUseLocalStorage()) throw new Error('Typeora could not open local storage. Please check your browser privacy settings.');
          state.mode = 'local';
          state.db = null;
          console.warn('Typeora: IndexedDB unavailable, using the localStorage fallback.', err);
        });
      }
      return p.then(function () { return transaction(['categories'], 'readwrite', seedBuiltinsTx); });
    })().catch(function (err) {
      state.readyPromise = null;
      throw err;
    });
    return state.readyPromise;
  }

  /* ------------------------------------------------------------------ */
  /* Generic record helpers                                              */
  /* ------------------------------------------------------------------ */
  function getAll(store) {
    return ensureReady().then(function () { return transaction([store], 'readonly', function (tx) { return tx.getAll(store); }); });
  }
  function getRecord(store, key) {
    return ensureReady().then(function () { return transaction([store], 'readonly', function (tx) { return tx.get(store, key); }); });
  }
  function putRecord(store, value) {
    return ensureReady().then(function () { return transaction([store], 'readwrite', function (tx) { return tx.put(store, value); }); });
  }
  function deleteRecord(store, key) {
    return ensureReady().then(function () { return transaction([store], 'readwrite', function (tx) { return tx.delete(store, key); }); });
  }

  /* ------------------------------------------------------------------ */
  /* Settings                                                             */
  /* ------------------------------------------------------------------ */
  async function getSettings() {
    await ensureReady();
    const row = await transaction(['settings'], 'readonly', function (tx) { return tx.get('settings', 'app'); });
    return sanitizeSettings(row && row.value ? row.value : {});
  }

  async function saveSettings(patch) {
    await ensureReady();
    const current = await getSettings();
    const next = sanitizeSettings(Object.assign({}, current, patch || {}));
    await transaction(['settings'], 'readwrite', function (tx) {
      return tx.put('settings', { key: 'app', value: next, updatedAt: new Date().toISOString() });
    });
    return next;
  }

  /* ------------------------------------------------------------------ */
  /* Paragraphs                                                           */
  /* ------------------------------------------------------------------ */
  async function listParagraphs() {
    const rows = await getAll('paragraphs');
    return rows.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  }
  function getParagraph(id) { return getRecord('paragraphs', id); }

  async function saveParagraph(input) {
    await ensureReady();
    const title = String(input.title == null ? '' : input.title).replace(/\s+/g, ' ').trim().slice(0, 120);
    const content = U.normalizeParagraphText(input.content);
    if (!title) throw new Error('Please enter a title for your paragraph.');
    if (!content) throw new Error('Please enter the paragraph content.');
    const category = String(input.category || 'General English').trim() || 'General English';
    const difficulty = ['Beginner', 'Intermediate', 'Advanced'].indexOf(input.difficulty) >= 0 ? input.difficulty : 'Beginner';
    return transaction(['paragraphs'], 'readwrite', async function (tx) {
      const now = new Date().toISOString();
      let existing = null;
      if (input.id) existing = await tx.get('paragraphs', input.id);
      const record = {
        id: existing ? existing.id : U.uid('p'),
        title: title,
        category: category,
        difficulty: difficulty,
        content: content,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
        lastPracticedAt: existing && existing.lastPracticedAt ? existing.lastPracticedAt : null,
        practiceCount: existing && Number.isFinite(Number(existing.practiceCount)) ? Number(existing.practiceCount) : 0
      };
      await tx.put('paragraphs', record);
      return record;
    });
  }

  async function deleteParagraph(id) {
    await ensureReady();
    // Sessions are intentionally left untouched: history outlives a deleted paragraph.
    await transaction(['paragraphs'], 'readwrite', function (tx) { return tx.delete('paragraphs', id); });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Categories                                                           */
  /* ------------------------------------------------------------------ */
  function sortCategories(list) {
    const order = BUILTIN_CATEGORIES.map(function (c) { return c.name; });
    return list.slice().sort(function (a, b) {
      const ai = order.indexOf(a.name), bi = order.indexOf(b.name);
      if (ai >= 0 && bi >= 0) return ai - bi;
      if (ai >= 0) return -1;
      if (bi >= 0) return 1;
      return String(a.name).localeCompare(String(b.name));
    });
  }

  async function listCategories() {
    const rows = await getAll('categories');
    return sortCategories(rows);
  }

  async function addCategory(rawName) {
    await ensureReady();
    const name = String(rawName == null ? '' : rawName).replace(/\s+/g, ' ').trim();
    if (!name) throw new Error('Please enter a category name.');
    if (name.length > 32) throw new Error('Category names can be at most 32 characters.');
    if (name === 'Any') throw new Error('“Any” is reserved for practice preferences.');
    return transaction(['categories'], 'readwrite', async function (tx) {
      const all = await tx.getAll('categories');
      const lower = name.toLowerCase();
      if (all.some(function (c) { return String(c.name).toLowerCase() === lower; })) {
        throw new Error('A category named “' + name + '” already exists.');
      }
      const record = { id: U.uid('cat'), name: name, builtin: false, createdAt: new Date().toISOString() };
      await tx.put('categories', record);
      return record;
    });
  }

  async function deleteCategory(id) {
    await ensureReady();
    return transaction(['categories', 'settings'], 'readwrite', async function (tx) {
      const cat = await tx.get('categories', id);
      if (!cat) throw new Error('That category no longer exists.');
      if (cat.builtin) throw new Error('Built-in categories cannot be deleted.');
      await tx.delete('categories', id);
      const row = await tx.get('settings', 'app');
      if (row && row.value && row.value.defaultCategory === cat.name) {
        await tx.put('settings', { key: 'app', value: sanitizeSettings(Object.assign({}, row.value, { defaultCategory: 'Any' })), updatedAt: new Date().toISOString() });
      }
      return { removed: cat.name };
    });
  }

  /* ------------------------------------------------------------------ */
  /* Practice sessions                                                    */
  /* ------------------------------------------------------------------ */
  async function listSessions() {
    const rows = await getAll('sessions');
    return rows.sort(function (a, b) { return String(b.completedAt).localeCompare(String(a.completedAt)); });
  }
  function getSession(id) { return getRecord('sessions', id); }

  async function recordSession(session) {
    await ensureReady();
    return transaction(['sessions', 'paragraphs'], 'readwrite', async function (tx) {
      await tx.put('sessions', session);
      const paragraph = await tx.get('paragraphs', session.paragraphId);
      if (paragraph) {
        const updated = Object.assign({}, paragraph, {
          practiceCount: (Number(paragraph.practiceCount) || 0) + 1,
          lastPracticedAt: session.completedAt
        });
        await tx.put('paragraphs', updated);
      }
      return session;
    });
  }

  async function clearHistory() {
    await ensureReady();
    return transaction(['sessions', 'paragraphs', 'settings'], 'readwrite', async function (tx) {
      const sessions = await tx.getAll('sessions');
      await tx.clear('sessions');
      const paragraphs = await tx.getAll('paragraphs');
      for (let i = 0; i < paragraphs.length; i++) {
        if (paragraphs[i].practiceCount || paragraphs[i].lastPracticedAt) {
          await tx.put('paragraphs', Object.assign({}, paragraphs[i], { practiceCount: 0, lastPracticedAt: null }));
        }
      }
      const row = await tx.get('settings', 'app');
      if (row && row.value) {
        await tx.put('settings', { key: 'app', value: sanitizeSettings(Object.assign({}, row.value, { lastParagraphId: null })), updatedAt: new Date().toISOString() });
      }
      return sessions.length;
    });
  }

  async function deleteAllData() {
    await ensureReady();
    return transaction(STORES, 'readwrite', async function (tx) {
      for (let i = 0; i < STORES.length; i++) await tx.clear(STORES[i]);
      await seedBuiltinsTx(tx);
      return true;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Import (transactional merge / explicit replace)                      */
  /* ------------------------------------------------------------------ */
  function emptyCounts() {
    return {
      added: { paragraphs: 0, categories: 0, sessions: 0 },
      skipped: { paragraphs: 0, categories: 0, sessions: 0 }
    };
  }

  async function importData(payload, mode) {
    await ensureReady();
    const type = payload.type || 'backup';
    const replace = mode === 'replace';
    const counts = emptyCounts();
    counts.mode = replace ? 'replace' : 'merge';
    counts.type = type;

    await transaction(STORES, 'readwrite', async function (tx) {
      const existingCats = await tx.getAll('categories');
      const catIds = {};
      const catNames = {};
      existingCats.forEach(function (c) { catIds[c.id] = true; catNames[String(c.name).toLowerCase()] = true; });

      async function importCategories(cats, doReplace) {
        if (doReplace) {
          await tx.clear('categories');
          await seedBuiltinsTx(tx);
          Object.keys(catIds).forEach(function (k) { delete catIds[k]; });
          Object.keys(catNames).forEach(function (k) { delete catNames[k]; });
          // Re-read the seeded set so imported built-ins are not duplicated.
          const seeded = await tx.getAll('categories');
          seeded.forEach(function (c) { catIds[c.id] = true; catNames[String(c.name).toLowerCase()] = true; });
        }
        for (let i = 0; i < cats.length; i++) {
          const c = cats[i];
          const lower = String(c.name).toLowerCase();
          if (catIds[c.id] || catNames[lower]) {
            if (!doReplace) counts.skipped.categories += 1;
            continue;
          }
          await tx.put('categories', { id: c.id, name: c.name, builtin: false, createdAt: c.createdAt || new Date().toISOString() });
          catIds[c.id] = true; catNames[lower] = true;
          counts.added.categories += 1;
        }
      }

      async function importParagraphs(paras, doReplace) {
        if (doReplace) {
          await tx.clear('paragraphs');
          counts.added.paragraphs = 0; counts.skipped.paragraphs = 0;
        }
        for (let i = 0; i < paras.length; i++) {
          const p = paras[i];
          const existing = await tx.get('paragraphs', p.id);
          if (existing) { counts.skipped.paragraphs += 1; continue; }
          const now = new Date().toISOString();
          await tx.put('paragraphs', {
            id: p.id, title: p.title, category: p.category, difficulty: p.difficulty, content: p.content,
            createdAt: p.createdAt || now, updatedAt: p.updatedAt || p.createdAt || now,
            lastPracticedAt: p.lastPracticedAt || null, practiceCount: Number(p.practiceCount) || 0
          });
          counts.added.paragraphs += 1;
        }
      }

      async function importSessions(sessions, doReplace) {
        if (doReplace) {
          await tx.clear('sessions');
          counts.added.sessions = 0; counts.skipped.sessions = 0;
        }
        for (let i = 0; i < sessions.length; i++) {
          const s = sessions[i];
          const existing = await tx.get('sessions', s.id);
          if (existing) { counts.skipped.sessions += 1; continue; }
          await tx.put('sessions', Object.assign({}, s));
          counts.added.sessions += 1;
        }
      }

      async function recomputeParagraphPractice() {
        const nowSessions = await tx.getAll('sessions');
        const byParagraph = {};
        nowSessions.forEach(function (s) {
          const id = s.paragraphId;
          if (!id) return;
          if (!byParagraph[id]) byParagraph[id] = { count: 0, last: null };
          byParagraph[id].count += 1;
          if (!byParagraph[id].last || String(s.completedAt) > String(byParagraph[id].last)) byParagraph[id].last = s.completedAt;
        });
        const paragraphs = await tx.getAll('paragraphs');
        for (let i = 0; i < paragraphs.length; i++) {
          const p = paragraphs[i];
          const stat = byParagraph[p.id] || { count: 0, last: null };
          if (Number(p.practiceCount) !== stat.count || (p.lastPracticedAt || null) !== stat.last) {
            await tx.put('paragraphs', Object.assign({}, p, { practiceCount: stat.count, lastPracticedAt: stat.last }));
          }
        }
      }

      // The session history in a replace-paragraphs import must survive.
      if (type === 'paragraphs') {
        await importCategories(payload.categories || [], replace);
        await importParagraphs(payload.paragraphs || [], replace);
        if (replace) {
          // If the preferred category vanished, fall back gracefully.
          const row = await tx.get('settings', 'app');
          if (row && row.value && row.value.defaultCategory !== 'Any') {
            const cats = await tx.getAll('categories');
            if (!cats.some(function (c) { return c.name === row.value.defaultCategory; })) {
              await tx.put('settings', { key: 'app', value: sanitizeSettings(Object.assign({}, row.value, { defaultCategory: 'Any' })), updatedAt: new Date().toISOString() });
            }
          }
        }
      } else if (type === 'history') {
        await importSessions(payload.sessions || [], replace);
        await recomputeParagraphPractice();
      } else { // full backup
        if (replace) {
          await tx.clear('sessions'); counts.added.sessions = 0; counts.skipped.sessions = 0;
          await tx.clear('paragraphs'); counts.added.paragraphs = 0; counts.skipped.paragraphs = 0;
          counts.added.categories = 0; counts.skipped.categories = 0;
          await importCategories(payload.categories || [], true);
          await importParagraphs(payload.paragraphs || [], false);
          await importSessions(payload.sessions || [], false);
          if (payload.settings && typeof payload.settings === 'object') {
            await tx.put('settings', { key: 'app', value: sanitizeSettings(payload.settings), updatedAt: new Date().toISOString() });
          }
        } else {
          await importCategories(payload.categories || [], false);
          await importParagraphs(payload.paragraphs || [], false);
          await importSessions(payload.sessions || [], false);
        }
        await recomputeParagraphPractice();
      }
    });

    return counts;
  }

  /* ------------------------------------------------------------------ */
  /* Export snapshot helpers                                              */
  /* ------------------------------------------------------------------ */
  async function exportParagraphsData() {
    await ensureReady();
    return transaction(['paragraphs', 'categories'], 'readonly', async function (tx) {
      const paragraphs = await tx.getAll('paragraphs');
      const categories = (await tx.getAll('categories')).filter(function (c) { return !c.builtin; });
      return { paragraphs: paragraphs, categories: categories };
    });
  }
  async function exportSessionsData() {
    const sessions = await listSessions();
    return { sessions: sessions };
  }
  async function exportAllData() {
    await ensureReady();
    return transaction(STORES, 'readonly', async function (tx) {
      const paragraphs = await tx.getAll('paragraphs');
      const categories = (await tx.getAll('categories')).filter(function (c) { return !c.builtin; });
      const sessions = (await tx.getAll('sessions')).sort(function (a, b) { return String(b.completedAt).localeCompare(String(a.completedAt)); });
      const row = await tx.get('settings', 'app');
      return { paragraphs: paragraphs, categories: categories, sessions: sessions, settings: sanitizeSettings(row && row.value ? row.value : {}) };
    });
  }

  T.DB = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    BUILTIN_CATEGORIES: BUILTIN_CATEGORIES,
    ensureReady: ensureReady,
    mode: function () { return state.mode; },
    fallbackReason: function () { return state.fallbackReason; },
    sanitizeSettings: sanitizeSettings,
    getSettings: getSettings, saveSettings: saveSettings,
    listParagraphs: listParagraphs, getParagraph: getParagraph, saveParagraph: saveParagraph, deleteParagraph: deleteParagraph,
    listCategories: listCategories, addCategory: addCategory, deleteCategory: deleteCategory,
    listSessions: listSessions, getSession: getSession, recordSession: recordSession,
    clearHistory: clearHistory, deleteAllData: deleteAllData,
    importData: importData,
    exportParagraphsData: exportParagraphsData, exportSessionsData: exportSessionsData, exportAllData: exportAllData,
    getAll: getAll, getRecord: getRecord, putRecord: putRecord, deleteRecord: deleteRecord
  };
})();
