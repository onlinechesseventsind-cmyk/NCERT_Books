/* Typeora — shared utilities: DOM helpers, text analysis, formatting and date maths. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};

  const MS_MINUTE = 60000;
  const MS_HOUR = 3600000;
  const MS_DAY = 86400000;

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function attr(value) { return esc(value); }

  function uid(prefix) {
    let id;
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') id = window.crypto.randomUUID();
    } catch (e) { /* fall through */ }
    if (!id) {
      let rand = '';
      try {
        const arr = new Uint8Array(12);
        window.crypto.getRandomValues(arr);
        rand = Array.prototype.map.call(arr, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      } catch (e) {
        rand = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      }
      id = rand.slice(0, 8) + '-' + rand.slice(8, 12) + '-' + rand.slice(12, 16) + '-' + rand.slice(16, 20) + '-' + rand.slice(20, 32);
    }
    return (prefix ? prefix + '-' : '') + id;
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function round(n, digits) { const f = Math.pow(10, digits == null ? 1 : digits); return Math.round((Number(n) + Number.EPSILON) * f) / f; }
  function sum(list, pick) { return list.reduce(function (acc, item) { return acc + (pick ? Number(pick(item)) || 0 : Number(item) || 0); }, 0); }
  function average(list, pick) { return list.length ? sum(list, pick) / list.length : 0; }

  function normalizeParagraphText(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/\t/g, ' ')
      .split('\n')
      .map(function (line) { return line.replace(/[ ]+/g, ' ').trim(); })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function countWords(text) {
    const trimmed = String(text == null ? '' : text).trim();
    if (!trimmed) return 0;
    const m = trimmed.match(/\S+/g);
    return m ? m.length : 0;
  }

  function countSentences(text) {
    const clean = String(text == null ? '' : text).replace(/\r\n?/g, '\n').trim();
    if (!clean) return 0;
    let count = 0;
    clean.split(/\n+/).forEach(function (line) {
      const l = line.trim();
      if (!l) return;
      const protectedLine = l.replace(/(\d)\.(\d)/g, '$1\u0001$2');
      const parts = protectedLine.match(/[^.!?\u2026]+[.!?\u2026]+|[^.!?\u2026]+$/g) || [];
      parts.forEach(function (part) {
        if (/[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0600-\u06FF\u0900-\u097F]/.test(part)) count += 1;
      });
    });
    return Math.max(0, count);
  }

  function estimateReadingTime(words) {
    const w = Number(words) || 0;
    if (w <= 0) return '0 min read';
    const mins = w / 200;
    if (mins < 1) return '< 1 min read';
    return Math.max(1, Math.round(mins)) + ' min read';
  }

  function formatNumber(n) {
    const num = Number(n);
    if (!isFinite(num)) return '0';
    return Math.round(num).toLocaleString('en-US');
  }
  function formatDecimal(n, digits) {
    const num = Number(n);
    if (!isFinite(num)) return '0';
    return num.toFixed(digits == null ? 1 : digits);
  }

  function formatTimer(ms) {
    const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }

  function formatDurationWords(ms) {
    const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (totalSec < 60) return totalSec + 's';
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return h + 'h ' + m + 'm';
    return m + 'm ' + s + 's';
  }

  function formatDurationShort(ms) {
    const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (totalSec < 60) return totalSec + 's';
    const h = Math.floor(totalSec / 3600);
    const m = Math.round((totalSec % 3600) / 60);
    if (h > 0) return h + 'h ' + m + 'm';
    return m + 'm';
  }

  function formatHours(ms) {
    const hours = (Number(ms) || 0) / MS_HOUR;
    if (hours === 0) return '0';
    if (hours < 0.1) return hours.toFixed(2);
    return hours.toFixed(1);
  }

  function toDate(value) {
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    if (value == null || value === '') return null;
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  function formatDate(value, opts) {
    const d = toDate(value);
    if (!d) return '—';
    return d.toLocaleDateString('en-GB', opts || { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatTime(value) {
    const d = toDate(value);
    if (!d) return '—';
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDateTime(value) {
    const d = toDate(value);
    if (!d) return '—';
    return formatDate(d) + ' · ' + formatTime(d);
  }

  function formatWeekday(value) {
    const d = toDate(value);
    if (!d) return '';
    return d.toLocaleDateString('en-GB', { weekday: 'short' });
  }

  function formatDayMonth(value) {
    const d = toDate(value);
    if (!d) return '';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  function formatRelative(value) {
    const d = toDate(value);
    if (!d) return 'Never';
    const diff = Date.now() - d.getTime();
    if (diff < 0) return formatDate(d);
    if (diff < 60000) return 'Just now';
    if (diff < MS_HOUR) return Math.floor(diff / MS_MINUTE) + 'm ago';
    if (diff < MS_DAY) return Math.floor(diff / MS_HOUR) + 'h ago';
    if (diff < 7 * MS_DAY) return Math.floor(diff / MS_DAY) + 'd ago';
    return formatDate(d);
  }

  function isValidDateValue(value) { return !!toDate(value); }
  function isoOrNull(value) { const d = toDate(value); return d ? d.toISOString() : null; }

  function startOfDay(date) {
    const d = new Date(date || Date.now());
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function addDays(date, days) {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + days);
    return d;
  }
  function localDateKey(value) {
    const d = toDate(value) || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function startOfWeek(date, weekStartsOn) {
    const d = startOfDay(date || Date.now());
    const start = weekStartsOn == null ? 1 : weekStartsOn; // Monday by default
    const diff = (d.getDay() - start + 7) % 7;
    d.setDate(d.getDate() - diff);
    return d;
  }

  function pluralize(n, singular, plural) {
    return Number(n) === 1 ? singular : (plural || singular + 's');
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'LT';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function truncate(text, max) {
    const s = String(text == null ? '' : text);
    if (s.length <= max) return s;
    return s.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
  }

  function debounce(fn, wait) {
    let timer = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(timer);
      timer = setTimeout(function () { timer = null; fn.apply(ctx, args); }, wait == null ? 150 : wait);
    };
  }

  function deepClone(value) {
    if (typeof structuredClone === 'function') {
      try { return structuredClone(value); } catch (e) { /* fall through */ }
    }
    return JSON.parse(JSON.stringify(value));
  }

  function safeParseJSON(text) {
    try { return { ok: true, value: JSON.parse(text) }; }
    catch (err) { return { ok: false, error: err && err.message ? err.message : 'Invalid JSON' }; }
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function downloadTextFile(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { a.remove(); } catch (e) { /* ignore */ }
      URL.revokeObjectURL(url);
    }, 800);
  }

  const CATEGORY_TONES = {
    'General English': { fg: '#4338CA', bg: '#EEF2FF', dot: '#6366F1' },
    'GK': { fg: '#0369A1', bg: '#E0F2FE', dot: '#0EA5E9' },
    'GS': { fg: '#6D28D9', bg: '#F3E8FF', dot: '#8B5CF6' },
    'Mathematics': { fg: '#B45309', bg: '#FEF3C7', dot: '#F59E0B' },
    'Reasoning': { fg: '#BE185D', bg: '#FCE7F3', dot: '#EC4899' },
    'Newspaper': { fg: '#475569', bg: '#F1F5F9', dot: '#64748B' },
    'Vocabulary': { fg: '#047857', bg: '#D1FAE5', dot: '#10B981' },
    'Story': { fg: '#C2410C', bg: '#FFEDD5', dot: '#F97316' },
    'Custom': { fg: '#0F766E', bg: '#CCFBF1', dot: '#14B8A6' }
  };
  const EXTRA_TONES = [
    { fg: '#1D4ED8', bg: '#DBEAFE', dot: '#3B82F6' },
    { fg: '#A21CAF', bg: '#FAE8FF', dot: '#D946EF' },
    { fg: '#0E7490', bg: '#CFFAFE', dot: '#06B6D4' },
    { fg: '#9F1239', bg: '#FFE4E6', dot: '#F43F5E' },
    { fg: '#4D7C0F', bg: '#ECFCCB', dot: '#84CC16' },
    { fg: '#B91C1C', bg: '#FEE2E2', dot: '#EF4444' },
    { fg: '#7C3AED', bg: '#EDE9FE', dot: '#8B5CF6' }
  ];
  function hashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) { h = ((h << 5) - h + str.charCodeAt(i)) | 0; }
    return Math.abs(h);
  }
  function categoryTone(name) {
    const key = String(name || 'Custom');
    if (CATEGORY_TONES[key]) return CATEGORY_TONES[key];
    return EXTRA_TONES[hashCode(key) % EXTRA_TONES.length];
  }
  function categoryBadge(name) {
    const tone = categoryTone(name);
    return '<span class="badge badge-category" style="--badge-fg:' + tone.fg + ';--badge-bg:' + tone.bg + '"><span class="badge-dot" style="background:' + tone.dot + '"></span>' + esc(name || 'Custom') + '</span>';
  }
  function difficultyBadge(level) {
    const key = String(level || 'Beginner').toLowerCase();
    const cls = key === 'advanced' ? 'danger' : key === 'intermediate' ? 'warning' : 'success';
    return '<span class="badge badge-' + cls + '">' + esc(level || 'Beginner') + '</span>';
  }

  function icon(name, size, className) {
    return (T.Icons && T.Icons.get(name, size, className)) || '';
  }

  function emptyState(opts) {
    const o = opts || {};
    return '<div class="empty-state ' + (o.compact ? 'empty-state-compact ' : '') + (o.className || '') + '">' +
      '<div class="empty-icon ' + (o.tone || '') + '">' + icon(o.icon || 'sparkles', o.iconSize || 28) + '</div>' +
      '<h3 class="empty-title">' + esc(o.title || 'Nothing here yet') + '</h3>' +
      (o.text ? '<p class="empty-text">' + (o.html ? o.text : esc(o.text)) + '</p>' : '') +
      (o.action ? '<div class="empty-action">' + o.action + '</div>' : '') +
      '</div>';
  }

  function filterByDefaults(paragraphs, settings) {
    const s = settings || {};
    const cat = s.defaultCategory && s.defaultCategory !== 'Any' ? s.defaultCategory : null;
    const diff = s.defaultDifficulty && s.defaultDifficulty !== 'Any' ? s.defaultDifficulty : null;
    return paragraphs.filter(function (p) { return (!cat || p.category === cat) && (!diff || p.difficulty === diff); });
  }

  function pickRandomParagraph(paragraphs, settings) {
    if (!paragraphs || !paragraphs.length) return null;
    let pool = filterByDefaults(paragraphs, settings);
    if (!pool.length) pool = paragraphs.slice();
    // Prefer not to immediately repeat the very last paragraph when alternatives exist.
    const lastId = settings && settings.lastParagraphId;
    let candidates = pool.filter(function (p) { return p.id !== lastId; });
    if (!candidates.length) candidates = pool;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function iconButton(opts) {
    return '<button type="button" class="icon-btn ' + (opts.className || '') + '" ' + (opts.attrs || '') + ' aria-label="' + attr(opts.label) + '" title="' + attr(opts.label) + '">' + icon(opts.icon, 18) + '</button>';
  }

  T.Utils = {
    $: $, $$: $$, esc: esc, attr: attr, uid: uid, clamp: clamp, round: round, sum: sum, average: average,
    normalizeParagraphText: normalizeParagraphText, countWords: countWords, countSentences: countSentences,
    estimateReadingTime: estimateReadingTime, formatNumber: formatNumber, formatDecimal: formatDecimal,
    formatTimer: formatTimer, formatDurationWords: formatDurationWords, formatDurationShort: formatDurationShort,
    formatHours: formatHours, toDate: toDate, formatDate: formatDate, formatTime: formatTime,
    formatDateTime: formatDateTime, formatWeekday: formatWeekday, formatDayMonth: formatDayMonth,
    formatRelative: formatRelative, isValidDateValue: isValidDateValue, isoOrNull: isoOrNull,
    startOfDay: startOfDay, addDays: addDays, localDateKey: localDateKey, startOfWeek: startOfWeek,
    pluralize: pluralize, initials: initials, truncate: truncate, debounce: debounce, deepClone: deepClone,
    safeParseJSON: safeParseJSON, prefersReducedMotion: prefersReducedMotion, downloadTextFile: downloadTextFile,
    categoryTone: categoryTone, categoryBadge: categoryBadge, difficultyBadge: difficultyBadge,
    icon: icon, emptyState: emptyState, iconButton: iconButton,
    filterByDefaults: filterByDefaults, pickRandomParagraph: pickRandomParagraph,
    MS_MINUTE: MS_MINUTE, MS_HOUR: MS_HOUR, MS_DAY: MS_DAY
  };
})();
