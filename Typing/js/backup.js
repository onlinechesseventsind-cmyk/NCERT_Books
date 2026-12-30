/* Typeora — backup, export and validated import helpers. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils;
  const DB = T.DB;

  const APP_TAG = 'Typeora';
  const FORMAT_VERSION = 1;

  function stamp() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  async function buildPayload(type) {
    let body;
    if (type === 'paragraphs') {
      const data = await DB.exportParagraphsData();
      body = { paragraphs: data.paragraphs, categories: data.categories };
    } else if (type === 'history') {
      const data = await DB.exportSessionsData();
      body = { sessions: data.sessions };
    } else {
      const data = await DB.exportAllData();
      body = { paragraphs: data.paragraphs, categories: data.categories, sessions: data.sessions, settings: data.settings };
    }
    return Object.assign({ app: APP_TAG, version: FORMAT_VERSION, type: type, exportedAt: new Date().toISOString() }, body);
  }

  async function exportType(type) {
    const payload = await buildPayload(type);
    const names = { paragraphs: 'paragraphs', history: 'practice-history', backup: 'full-backup' };
    const filename = 'typeora-' + (names[type] || 'export') + '-' + stamp() + '.json';
    U.downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    const s = summarize(payload);
    if (T.App && T.App.toast) {
      T.App.toast('Exported ' + s.paragraphs + ' ' + U.pluralize(s.paragraphs, 'paragraph') + ' and ' + s.sessions + ' ' + U.pluralize(s.sessions, 'session') + ' to ' + filename + '.', 'success');
    }
    return payload;
  }

  function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  function summarize(payload) {
    return {
      type: payload.type,
      paragraphs: (payload.paragraphs || []).length,
      categories: (payload.categories || []).length,
      sessions: (payload.sessions || []).length,
      hasSettings: !!payload.settings
    };
  }

  function normalizeParagraph(item, index, errors, seen) {
    const label = 'Paragraph #' + (index + 1);
    if (!isPlainObject(item)) { errors.push(label + ' is not a valid object.'); return null; }
    const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (!title) { errors.push(label + ' is missing a title.'); return null; }
    const content = typeof item.content === 'string' ? U.normalizeParagraphText(item.content) : '';
    if (!content) { errors.push('“' + U.truncate(title, 36) + '” has no paragraph content.'); return null; }
    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : U.uid('p');
    if (seen.has(id)) { errors.push('Duplicate paragraph id “' + id + '” found in the file.'); return null; }
    seen.add(id);
    const now = new Date().toISOString();
    const created = U.toDate(item.createdAt);
    const updated = U.toDate(item.updatedAt);
    const last = U.toDate(item.lastPracticedAt);
    const category = typeof item.category === 'string' && item.category.trim() ? item.category.trim().slice(0, 40) : 'General English';
    const difficulty = ['Beginner', 'Intermediate', 'Advanced'].indexOf(item.difficulty) >= 0 ? item.difficulty : 'Beginner';
    const practiceCount = Number.isFinite(Number(item.practiceCount)) && Number(item.practiceCount) > 0 ? Math.floor(Number(item.practiceCount)) : 0;
    return {
      id: id, title: title, category: category, difficulty: difficulty, content: content,
      createdAt: created ? created.toISOString() : now,
      updatedAt: updated ? updated.toISOString() : (created ? created.toISOString() : now),
      lastPracticedAt: last ? last.toISOString() : null,
      practiceCount: practiceCount
    };
  }

  function normalizeCategory(item, index, errors, seenIds, seenNames) {
    const label = 'Category #' + (index + 1);
    if (!isPlainObject(item)) { errors.push(label + ' is not a valid object.'); return null; }
    const name = typeof item.name === 'string' ? item.name.replace(/\s+/g, ' ').trim().slice(0, 32) : '';
    if (!name) { errors.push(label + ' is missing a name.'); return null; }
    if (seenNames.has(name.toLowerCase())) return null; // silently ignore duplicate names within the file
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : U.uid('cat');
    if (seenIds.has(id)) { errors.push('Duplicate category id “' + id + '” found in the file.'); return null; }
    seenIds.add(id); seenNames.add(name.toLowerCase());
    const created = U.toDate(item.createdAt);
    return { id: id, name: name, builtin: false, createdAt: created ? created.toISOString() : new Date().toISOString() };
  }

  function num(v, fallback) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }

  function normalizeSession(item, index, errors, seen) {
    const label = 'Session #' + (index + 1);
    if (!isPlainObject(item)) { errors.push(label + ' is not a valid object.'); return null; }
    const completed = U.toDate(item.completedAt);
    if (!completed) { errors.push(label + ' has an invalid completion date.'); return null; }
    if (!Number.isFinite(Number(item.wpm)) || Number(item.wpm) < 0) { errors.push(label + ' has an invalid WPM value.'); return null; }
    if (!Number.isFinite(Number(item.accuracy)) || Number(item.accuracy) < 0 || Number(item.accuracy) > 100) { errors.push(label + ' has an invalid accuracy value.'); return null; }
    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : U.uid('s');
    if (seen.has(id)) { errors.push('Duplicate session id “' + id + '” found in the file.'); return null; }
    seen.add(id);
    const started = U.toDate(item.startedAt);
    const durationMs = Math.max(0, num(item.durationMs, 0));
    const typedChars = Math.max(0, Math.floor(num(item.typedChars, 0)));
    const totalChars = Math.max(typedChars, Math.floor(num(item.totalChars, typedChars)));
    const cpm = Math.max(0, Math.round(num(item.cpm, durationMs > 0 ? typedChars / (durationMs / 60000) : 0)));
    const totalKeystrokes = Math.max(0, Math.floor(num(item.totalKeystrokes, typedChars)));
    const correctKeystrokes = U.clamp(Math.floor(num(item.correctKeystrokes, totalKeystrokes)), 0, totalKeystrokes);
    const mistakes = Math.max(0, Math.floor(num(item.mistakes, totalKeystrokes - correctKeystrokes)));
    return {
      id: id,
      paragraphId: typeof item.paragraphId === 'string' ? item.paragraphId : '',
      paragraphTitle: typeof item.paragraphTitle === 'string' && item.paragraphTitle.trim() ? item.paragraphTitle.trim() : 'Untitled paragraph',
      category: typeof item.category === 'string' && item.category.trim() ? item.category.trim() : 'General English',
      difficulty: ['Beginner', 'Intermediate', 'Advanced'].indexOf(item.difficulty) >= 0 ? item.difficulty : 'Beginner',
      startedAt: started ? started.toISOString() : completed.toISOString(),
      completedAt: completed.toISOString(),
      durationMs: durationMs,
      wpm: Math.max(0, num(item.wpm, 0)),
      accuracy: U.clamp(num(item.accuracy, 0), 0, 100),
      cpm: cpm,
      correctChars: Math.max(0, Math.floor(num(item.correctChars, 0))),
      incorrectChars: Math.max(0, Math.floor(num(item.incorrectChars, 0))),
      typedChars: typedChars,
      totalChars: totalChars,
      totalWords: Math.max(0, Math.floor(num(item.totalWords, 0))),
      wordsTyped: Math.max(0, Math.floor(num(item.wordsTyped, 0))),
      correctKeystrokes: correctKeystrokes,
      totalKeystrokes: totalKeystrokes,
      mistakes: mistakes,
      completion: U.clamp(num(item.completion, totalChars ? (typedChars / totalChars) * 100 : 0), 0, 100),
      partial: !!item.partial,
      mode: item.mode === 'test' ? 'test' : 'practice',
      timeLimitMs: Math.max(0, num(item.timeLimitMs, 0)),
      timedOut: !!item.timedOut
    };
  }

  /**
   * Validate and normalise raw parsed JSON.
   * Returns { ok, errors, payload, summary }.
   */
  function validateImport(raw) {
    const errors = [];
    let source = raw;
    if (Array.isArray(source)) source = { type: 'paragraphs', paragraphs: source };
    if (!isPlainObject(source)) {
      return { ok: false, errors: ['The file does not contain a valid Typeora export.'], payload: null, summary: null };
    }

    let type = source.type;
    if (['paragraphs', 'history', 'backup'].indexOf(type) < 0) {
      if (Array.isArray(source.paragraphs) && Array.isArray(source.sessions)) type = 'backup';
      else if (Array.isArray(source.paragraphs)) type = 'paragraphs';
      else if (Array.isArray(source.sessions)) type = 'history';
      else return { ok: false, errors: ['Unrecognised JSON format. Please choose a file exported from Typeora.'], payload: null, summary: null };
    }

    const payload = { type: type, paragraphs: [], categories: [], sessions: [], settings: null };

    if (type === 'paragraphs' || type === 'backup') {
      if (source.paragraphs != null && !Array.isArray(source.paragraphs)) errors.push('“paragraphs” must be an array.');
      const pSeen = new Set();
      (Array.isArray(source.paragraphs) ? source.paragraphs : []).forEach(function (item, i) {
        const p = normalizeParagraph(item, i, errors, pSeen);
        if (p) payload.paragraphs.push(p);
      });
      if (source.categories != null && !Array.isArray(source.categories)) errors.push('“categories” must be an array.');
      const cIds = new Set(), cNames = new Set();
      (Array.isArray(source.categories) ? source.categories : []).forEach(function (item, i) {
        const c = normalizeCategory(item, i, errors, cIds, cNames);
        if (c) payload.categories.push(c);
      });
    }

    if (type === 'history' || type === 'backup') {
      if (source.sessions != null && !Array.isArray(source.sessions)) errors.push('“sessions” must be an array.');
      const sSeen = new Set();
      (Array.isArray(source.sessions) ? source.sessions : []).forEach(function (item, i) {
        const s = normalizeSession(item, i, errors, sSeen);
        if (s) payload.sessions.push(s);
      });
    }

    if (type === 'backup' && source.settings != null) {
      if (!isPlainObject(source.settings)) errors.push('“settings” must be an object.');
      else payload.settings = DB.sanitizeSettings(source.settings);
    }

    if (type === 'paragraphs' && payload.paragraphs.length === 0 && errors.length === 0) {
      errors.push('No paragraphs were found in this file.');
    }
    if (type === 'history' && payload.sessions.length === 0 && errors.length === 0) {
      errors.push('No practice sessions were found in this file.');
    }
    if (type === 'backup' && payload.paragraphs.length === 0 && payload.sessions.length === 0 && errors.length === 0) {
      errors.push('This backup does not contain any paragraphs or practice sessions.');
    }

    if (errors.length) return { ok: false, errors: errors, payload: null, summary: null };
    return { ok: true, errors: [], payload: payload, summary: summarize(payload) };
  }

  function readFileText(file) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('No file selected.')); return; }
      if (file.size > 60 * 1024 * 1024) { reject(new Error('That file is larger than 60 MB and cannot be imported.')); return; }
      if (typeof file.text === 'function') {
        file.text().then(resolve, function () { reject(new Error('Could not read the selected file.')); });
        return;
      }
      const reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Could not read the selected file.')); };
      reader.readAsText(file);
    });
  }

  T.Backup = {
    buildPayload: buildPayload,
    exportType: exportType,
    validateImport: validateImport,
    readFileText: readFileText,
    summarize: summarize
  };
})();
