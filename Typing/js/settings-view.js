/* Typeora — HTML builders for the Settings page and import preview. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, Icons = T.Icons;

  const THEMES = [
    { value: 'light', name: 'Light', desc: 'Bright and crisp', icon: 'sun' },
    { value: 'dark', name: 'Dark', desc: 'Easy on the eyes', icon: 'moon' },
    { value: 'system', name: 'System', desc: 'Follows your device', icon: 'monitor' }
  ];
  const COLORS = [
    { value: 'classic', name: 'Classic', desc: 'Green correct · red mistakes · indigo cursor' },
    { value: 'ocean', name: 'Ocean', desc: 'Sky blue correct · warm orange mistakes' },
    { value: 'colorblind', name: 'Colour-blind friendly', desc: 'Blue and vermilion, inspired by Okabe–Ito' },
    { value: 'contrast', name: 'High contrast', desc: 'Deep green and red with a strong cursor' }
  ];

  function toggleRow(key, icon, title, desc, checked) {
    return '<div class="setting-row">' +
      '<div class="setting-info"><h3 class="setting-title">' + Icons.get(icon, 16) + ' ' + U.esc(title) + '</h3><p class="setting-desc">' + desc + '</p></div>' +
      '<label class="switch"><input type="checkbox" data-setting="' + key + '"' + (checked ? ' checked' : '') + ' aria-label="' + U.attr(title) + '"><span class="switch-track"></span></label>' +
    '</div>';
  }

  function themeOption(t, checked) {
    return '<label class="theme-option' + (t.value === 'system' ? ' theme-option-system' : '') + '">' +
      '<input type="radio" name="theme" value="' + t.value + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="theme-option-body">' +
        '<span class="theme-mini" data-preview="' + t.value + '" aria-hidden="true">' +
          '<span class="tm-side"><i></i><i></i><i></i><i></i></span>' +
          '<span class="tm-main"><span class="tm-bar"></span><span class="tm-card"></span><span class="tm-lines"><i></i><i></i></span></span>' +
        '</span>' +
        '<span class="theme-option-info"><span class="theme-option-name">' + Icons.get(t.icon, 16) + U.esc(t.name) + '</span><span class="theme-option-desc">' + U.esc(t.desc) + '</span></span>' +
        '<span class="theme-option-check" aria-hidden="true">' + Icons.get('check', 13) + '</span>' +
      '</span>' +
    '</label>';
  }

  function colorOption(c, checked) {
    return '<label class="color-option">' +
      '<input type="radio" name="typingColor" value="' + c.value + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="color-option-body">' +
        '<span class="swatch-set" data-preset="' + c.value + '" aria-hidden="true"><i class="sw-correct"></i><i class="sw-uncorrect"></i><i class="sw-incorrect"></i><i class="sw-current"></i></span>' +
        '<span class="color-option-info"><span class="color-option-name">' + U.esc(c.name) + '</span><span class="color-option-desc">' + U.esc(c.desc) + '</span></span>' +
        '<span class="theme-option-check" aria-hidden="true">' + Icons.get('check', 13) + '</span>' +
      '</span>' +
    '</label>';
  }

  function pageHtml(settings, categories, paragraphs, sessions) {
    const s = settings || {};
    const customCount = (categories || []).filter(function (c) { return !c.builtin; }).length;
    const cd = Number(s.countdown) || 0;

    return '<div class="settings-page">' +
      '<div class="page-head">' +
        '<div class="page-head-main">' +
          '<span class="eyebrow">System</span>' +
          '<h1 class="page-head-title">Settings</h1>' +
          '<p class="page-head-sub">Make Typeora feel like your own. Tune your typing experience, set practice defaults, organise categories and manage the data stored privately in this browser.</p>' +
        '</div>' +
        '<div class="page-head-actions">' +
          '<button type="button" class="btn btn-secondary" data-export="backup">' + Icons.get('download', 16) + '<span>Export full backup</span></button>' +
        '</div>' +
      '</div>' +

      /* ---------------- Profile + appearance ---------------- */
      '<div class="settings-two-col">' +
        '<section class="card card-pad settings-card" aria-labelledby="set-profile-title">' +
          '<div class="settings-card-head"><span class="settings-card-icon tone-indigo">' + Icons.get('user', 19) + '</span><div><h2 class="card-title" id="set-profile-title">Local profile</h2><p class="card-subtitle">A simple name for your workspace. No account, email or sign-in is needed.</p></div></div>' +
          '<form id="profile-form" class="profile-form" novalidate autocomplete="off">' +
            '<div class="profile-edit-row">' +
              '<span class="avatar avatar-lg" id="profile-avatar" aria-hidden="true">' + U.esc(U.initials(s.profileName || 'Local Typist')) + '</span>' +
              '<div class="field profile-field">' +
                '<div class="label-row"><label class="label" for="profile-name">Display name</label><span class="label-hint">Up to 40 characters</span></div>' +
                '<div class="profile-input-row">' +
                  '<input type="text" class="input" id="profile-name" maxlength="40" placeholder="e.g. Aarav, Local Typist…" value="' + U.attr(s.profileName || 'Local Typist') + '" aria-describedby="profile-error">' +
                  '<button type="submit" class="btn btn-primary" id="profile-save-btn">' + Icons.get('save', 16) + '<span>Save name</span></button>' +
                '</div>' +
                '<p class="field-error" id="profile-error" role="alert" hidden></p>' +
              '</div>' +
            '</div>' +
          '</form>' +
          '<div class="profile-privacy">' + Icons.get('shield', 15) + '<span>Your profile, paragraphs and history live only in this browser’s local storage. Nothing is uploaded anywhere.</span></div>' +
        '</section>' +

        '<section class="card card-pad settings-card" aria-labelledby="set-theme-title">' +
          '<div class="settings-card-head"><span class="settings-card-icon tone-violet">' + Icons.get('palette', 19) + '</span><div><h2 class="card-title" id="set-theme-title">Appearance</h2><p class="card-subtitle">Choose a theme. “System” follows your device’s light or dark preference automatically.</p></div></div>' +
          '<div class="theme-options" role="radiogroup" aria-label="Colour theme">' +
            THEMES.map(function (t) { return themeOption(t, s.theme === t.value); }).join('') +
          '</div>' +
          '<p class="settings-tip">' + Icons.get('info', 14) + '<span>You can also switch quickly between light and dark from the sidebar or top bar at any time.</span></p>' +
        '</section>' +
      '</div>' +

      /* ---------------- Typing experience ---------------- */
      '<section class="card card-pad settings-card" aria-labelledby="set-typing-title">' +
        '<div class="settings-card-head"><span class="settings-card-icon tone-sky">' + Icons.get('keyboard', 19) + '</span><div><h2 class="card-title" id="set-typing-title">Typing experience</h2><p class="card-subtitle">Control what appears while you type, how the text looks and how the session behaves.</p></div></div>' +
        '<div class="typing-settings-grid">' +
          '<div class="typing-controls">' +
            '<div class="settings-subhead"><h3>During a session</h3><p>Live feedback and keyboard behaviour.</p></div>' +
            toggleRow('showLiveWpm', 'gauge', 'Show live WPM', 'See your words-per-minute estimate update in real time as you type.', !!s.showLiveWpm) +
            toggleRow('showAccuracy', 'target', 'Show live accuracy', 'See the percentage of keystrokes that are correct while typing.', !!s.showAccuracy) +
            toggleRow('autoScroll', 'scroll', 'Auto-scroll long paragraphs', 'Keep the line you are typing centred in the practice area as you move through long texts.', !!s.autoScroll) +
            toggleRow('allowPaste', 'clipboard', 'Allow pasting into practice', 'Off by default. When off, pasting is blocked so every session reflects your real typing. Turning it on lets you paste text directly into a session — speed and accuracy then include pasted characters.', !!s.allowPaste) +
            toggleRow('soundEffects', 'volume', 'Sound effects', 'Play gentle feedback tones for countdowns, completion, errors and saved sessions.', !!s.soundEffects) +
            toggleRow('keyboardSounds', 'key', 'Keyboard sounds', 'Play a subtle key click for each correct keystroke and a lower tone for mistakes.', !!s.keyboardSounds) +

            '<hr class="settings-divider">' +

            '<div class="settings-subhead"><h3>Text appearance</h3><p>Make the typing text comfortable to read.</p></div>' +
            '<div class="font-size-control">' +
              '<div class="label-row"><label class="label" for="font-size-range">' + Icons.get('type', 15) + ' Typing font size</label><span class="font-size-value" id="font-size-value">' + U.esc(String(Number(s.fontSize) || 24)) + ' px</span></div>' +
              '<div class="font-slider-row">' +
                '<span class="font-slider-end">A</span>' +
                '<input type="range" id="font-size-range" class="range" min="16" max="40" step="1" value="' + U.esc(String(Number(s.fontSize) || 24)) + '" aria-label="Typing font size in pixels">' +
                '<span class="font-slider-end font-slider-end-lg">A</span>' +
                '<button type="button" class="btn btn-ghost btn-sm" id="font-reset-btn" title="Reset font size to 24 px">' + Icons.get('rotate', 14) + '<span>Reset</span></button>' +
              '</div>' +
            '</div>' +
            '<div class="color-options" role="radiogroup" aria-label="Typing colour preset">' +
              COLORS.map(function (c) { return colorOption(c, (s.typingColor || 'classic') === c.value); }).join('') +
            '</div>' +
          '</div>' +

          '<aside class="typing-preview-col" aria-label="Live preview">' +
            '<div class="type-preview-card">' +
              '<div class="type-preview-head"><span>' + Icons.get('eye', 15) + ' Live preview</span><span class="type-preview-badge">' + Icons.get('sparkles', 12) + ' Updates instantly</span></div>' +
              '<div class="type-preview-text" id="type-preview-text" aria-hidden="true"><span class="tp-correct">Great typing</span> <span class="tp-correct">feels</span> <span class="tp-incorrect">efortless</span><span class="tp-correct">,</span> <span class="tp-current">l</span><span class="tp-untyped">ike a quiet conversation with your thoughts.</span></div>' +
              '<div class="type-preview-legend" aria-hidden="true"><span><i class="legend-dot legend-correct"></i>Correct</span><span><i class="legend-dot legend-incorrect"></i>Mistake</span><span><i class="legend-dot legend-current"></i>Cursor</span><span><i class="legend-dot legend-untyped"></i>Upcoming</span></div>' +
              '<p class="type-preview-note">' + Icons.get('info', 13) + '<span>The preview reflects your chosen font size and colour preset. Changes to colour and font size apply across every practice session.</span></p>' +
            '</div>' +
            '<div class="type-preview-tip">' + Icons.get('sparkles', 15) + '<span><strong>Tip:</strong> Larger text with high contrast can make long practice paragraphs easier on the eyes.</span></div>' +
          '</aside>' +
        '</div>' +
      '</section>' +

      /* ---------------- Defaults + categories ---------------- */
      '<div class="settings-two-col settings-two-col-wide">' +
        '<section class="card card-pad settings-card" aria-labelledby="set-defaults-title">' +
          '<div class="settings-card-head"><span class="settings-card-icon tone-amber">' + Icons.get('sliders', 19) + '</span><div><h2 class="card-title" id="set-defaults-title">Practice defaults</h2><p class="card-subtitle">Shape how a new session begins when you press “Quick Practice” or start a random paragraph.</p></div></div>' +
          '<div class="defaults-grid">' +
            '<div class="field"><label class="label" for="default-category">' + Icons.get('tag', 14) + ' Default category</label>' +
              '<select id="default-category" class="select"></select>' +
              '<p class="field-hint">Random practice prefers paragraphs in this category.</p></div>' +
            '<div class="field"><label class="label" for="default-difficulty">' + Icons.get('layers', 14) + ' Default difficulty</label>' +
              '<select id="default-difficulty" class="select">' +
                ['Any', 'Beginner', 'Intermediate', 'Advanced'].map(function (d) { return '<option value="' + d + '"' + ((s.defaultDifficulty || 'Any') === d ? ' selected' : '') + '>' + (d === 'Any' ? 'Any difficulty' : d) + '</option>'; }).join('') +
              '</select>' +
              '<p class="field-hint">Only paragraphs at this level are picked for you.</p></div>' +
          '</div>' +
          '<div class="field countdown-field"><span class="label" id="countdown-label">' + Icons.get('timer', 14) + ' Countdown before a session</span>' +
            '<div class="segmented" role="radiogroup" aria-labelledby="countdown-label">' +
              [{ v: 0, l: 'Off' }, { v: 3, l: '3 seconds' }, { v: 5, l: '5 seconds' }].map(function (c) {
                return '<label><input type="radio" name="countdown" value="' + c.v + '"' + (cd === c.v ? ' checked' : '') + '><span>' + U.esc(c.l) + '</span></label>';
              }).join('') +
            '</div>' +
            '<p class="field-hint">A short countdown gives you time to place your hands before the timer starts.</p>' +
          '</div>' +
          '<div class="field countdown-field"><label class="label" for="test-duration-setting">' + Icons.get('clock', 14) + ' Timed test length</label>' +
            '<select id="test-duration-setting" class="select">' +
              [1, 5, 10, 15, 20, 30, 45, 60].map(function (min) {
                const value = Number(s.testDuration) || 15;
                return '<option value="' + min + '"' + (min === value ? ' selected' : '') + '>' + (min === 1 ? '1 minute' : min + ' minutes') + '</option>';
              }).join('') +
            '</select>' +
            '<p class="field-hint">How long a new timed test runs before it submits automatically.</p>' +
          '</div>' +
          '<div class="settings-inline-note">' + Icons.get('info', 15) + '<span>If no paragraphs match your defaults, Typeora safely falls back to a random paragraph from your whole library.</span></div>' +
        '</section>' +

        '<section class="card card-pad settings-card" aria-labelledby="set-categories-title">' +
          '<div class="settings-card-head"><span class="settings-card-icon tone-emerald">' + Icons.get('tag', 19) + '</span><div><h2 class="card-title" id="set-categories-title">Categories <span class="count-badge" id="category-count">' + (categories || []).length + '</span></h2><p class="card-subtitle">Built-in categories are always available. Add your own to group paragraphs your way.</p></div></div>' +
          '<form class="category-add-form" id="category-add-form" novalidate autocomplete="off">' +
            '<label class="sr-only" for="new-category-input">New category name</label>' +
            '<input type="text" class="input" id="new-category-input" maxlength="32" placeholder="New category, e.g. Philosophy, Python…" aria-describedby="category-error">' +
            '<button type="submit" class="btn btn-primary" id="category-add-btn">' + Icons.get('plus', 16) + '<span>Add Category</span></button>' +
          '</form>' +
          '<p class="field-error" id="category-error" role="alert" hidden></p>' +
          '<div class="category-list" id="category-list">' + categoryListHtml(categories, paragraphs) + '</div>' +
        '</section>' +
      '</div>' +

      /* ---------------- Data management ---------------- */
      '<section class="card card-pad settings-card" aria-labelledby="set-data-title">' +
        '<div class="settings-card-head"><span class="settings-card-icon tone-indigo">' + Icons.get('database', 19) + '</span><div><h2 class="card-title" id="set-data-title">Data management</h2><p class="card-subtitle">Your data belongs to you. Export a portable JSON copy, or bring data in from another Typeora export safely.</p></div></div>' +
        '<div class="export-grid">' +
          '<div class="export-tile"><span class="export-icon tone-sky">' + Icons.get('library', 19) + '</span><div class="export-copy"><strong>Paragraphs</strong><span id="export-paragraphs-meta">' + U.formatNumber(paragraphs.length) + ' ' + U.pluralize(paragraphs.length, 'paragraph') + ' · ' + customCount + ' custom ' + U.pluralize(customCount, 'category', 'categories') + '</span></div><button type="button" class="btn btn-secondary btn-sm" data-export="paragraphs" id="export-paragraphs-btn">' + Icons.get('download', 15) + '<span>Export</span></button></div>' +
          '<div class="export-tile"><span class="export-icon tone-violet">' + Icons.get('history', 19) + '</span><div class="export-copy"><strong>Practice history</strong><span id="export-history-meta">' + U.formatNumber(sessions.length) + ' ' + U.pluralize(sessions.length, 'session') + ' saved</span></div><button type="button" class="btn btn-secondary btn-sm" data-export="history" id="export-history-btn">' + Icons.get('download', 15) + '<span>Export</span></button></div>' +
          '<div class="export-tile"><span class="export-icon tone-emerald">' + Icons.get('database', 19) + '</span><div class="export-copy"><strong>Full backup</strong><span id="export-backup-meta">Everything, including settings</span></div><button type="button" class="btn btn-secondary btn-sm" data-export="backup" id="export-backup-btn">' + Icons.get('download', 15) + '<span>Export</span></button></div>' +
        '</div>' +
        '<div class="import-box">' +
          '<span class="import-icon">' + Icons.get('upload', 21) + '</span>' +
          '<div class="import-copy"><strong>Import from a Typeora JSON file</strong><span>Works with exported paragraphs, practice history or a full backup. Every file is validated first, and duplicates are skipped on merge — nothing is overwritten without your explicit confirmation.</span></div>' +
          '<button type="button" class="btn btn-soft" id="import-btn">' + Icons.get('upload', 16) + '<span>Import data</span></button>' +
        '</div>' +
        '<p class="settings-tip">' + Icons.get('shield', 14) + '<span>Exports are generated entirely in your browser and downloaded as <code>.json</code> files. Importing never sends data anywhere.</span></p>' +
      '</section>' +

      /* ---------------- Danger zone ---------------- */
      '<section class="card card-pad settings-card danger-zone" aria-labelledby="set-danger-title">' +
        '<div class="settings-card-head"><span class="settings-card-icon tone-danger">' + Icons.get('alert-triangle', 19) + '</span><div><h2 class="card-title" id="set-danger-title">Data &amp; privacy controls</h2><p class="card-subtitle">These actions permanently remove locally stored data. You will be asked to confirm first.</p></div></div>' +
        '<div class="danger-rows">' +
          '<div class="danger-row"><div class="danger-copy"><h3>' + Icons.get('history', 16) + ' Clear practice history</h3><p>Deletes all saved sessions and resets each paragraph’s practice count and “last practised” date. Your paragraphs and categories stay untouched. <span class="danger-count" id="clear-history-meta"></span></p></div><button type="button" class="btn btn-outline-danger" id="clear-history-btn">' + Icons.get('trash', 15) + '<span>Clear history</span></button></div>' +
          '<div class="danger-row"><div class="danger-copy"><h3>' + Icons.get('trash', 16) + ' Delete all data</h3><p>Erases every paragraph, custom category, practice session and preference from this browser, then restores the built-in categories and default settings. This cannot be undone.</p></div><button type="button" class="btn btn-danger" id="delete-all-btn">' + Icons.get('trash', 15) + '<span>Delete all data</span></button></div>' +
        '</div>' +
      '</section>' +
    '</div>';
  }

  function categoryListHtml(categories, paragraphs) {
    const list = categories || [];
    const counts = {};
    (paragraphs || []).forEach(function (p) { counts[p.category] = (counts[p.category] || 0) + 1; });
    if (!list.length) return '<div class="category-empty">' + Icons.get('tag', 18) + '<span>No categories yet.</span></div>';
    return list.map(function (c) {
      const n = counts[c.name] || 0;
      return '<div class="category-row' + (c.builtin ? ' is-builtin' : '') + '">' +
        '<span class="category-row-icon">' + Icons.get('tag', 15) + '</span>' +
        '<span class="category-row-main"><strong class="category-row-name">' + U.esc(c.name) + '</strong>' +
          '<span class="category-row-meta">' + (c.builtin ? Icons.get('shield', 12) + '<span>Built-in</span>' : '<span>Custom</span>') + '<span class="dot-sep">·</span><span>' + n + ' ' + U.pluralize(n, 'paragraph') + '</span></span></span>' +
        (c.builtin
          ? '<span class="category-lock" title="Built-in categories cannot be deleted">' + Icons.get('shield', 14) + '<span>Locked</span></span>'
          : '<button type="button" class="icon-btn sm danger" data-delete-category="' + U.attr(c.id) + '" aria-label="Delete category ' + U.attr(c.name) + '" title="Delete category">' + Icons.get('trash', 15) + '</button>') +
      '</div>';
    }).join('');
  }

  function importSummaryHtml(result, fileName, existing) {
    const payload = result.payload || {};
    const pList = payload.paragraphs || [], sList = payload.sessions || [], cList = payload.categories || [];
    const sum = result.summary || { paragraphs: pList.length, sessions: sList.length, categories: cList.length, hasSettings: !!payload.settings };
    const type = payload.type || sum.type || 'backup';
    const typeLabels = { paragraphs: 'Paragraphs export', history: 'Practice history export', backup: 'Full backup' };
    const ex = existing || { paragraphs: 0, sessions: 0, categories: 0 };
    const snippet = function (items, render, limit) {
      if (!items.length) return '';
      const shown = items.slice(0, limit);
      return '<div class="import-snippet"><span class="import-snippet-title">' + (items.length > limit ? 'First ' + limit + ' of ' + items.length : 'Included') + '</span><div class="import-snippet-list">' + shown.map(render).join('') + (items.length > limit ? '<span class="import-more">+ ' + (items.length - limit) + ' more</span>' : '') + '</div></div>';
    };
    const replaceMsg = type === 'history'
      ? 'Replace everything: your current ' + ex.sessions + ' saved ' + U.pluralize(ex.sessions, 'session') + ' will be permanently deleted and replaced by the ' + sum.sessions + ' ' + U.pluralize(sum.sessions, 'session') + ' from this file.'
      : type === 'paragraphs'
        ? 'Replace everything: your current ' + ex.paragraphs + ' ' + U.pluralize(ex.paragraphs, 'paragraph') + ' and custom categories will be replaced by the ' + sum.paragraphs + ' ' + U.pluralize(sum.paragraphs, 'paragraph') + ' from this file. Your practice history is kept.'
        : 'Replace everything: your current paragraphs, categories, practice history and settings will be replaced entirely by this backup.';
    return '<div class="import-preview">' +
      '<div class="import-file"><span class="import-file-icon">' + Icons.get('file-text', 21) + '</span><div><strong>' + U.esc(fileName || 'Selected file') + '</strong><span>' + U.esc(typeLabels[type] || 'Typeora export') + ' · validated successfully</span></div></div>' +
      '<div class="import-stats">' +
        '<div class="import-stat"><span>' + Icons.get('library', 15) + ' Paragraphs</span><strong>' + U.formatNumber(sum.paragraphs) + '<small>in file</small></strong></div>' +
        '<div class="import-stat"><span>' + Icons.get('history', 15) + ' Sessions</span><strong>' + U.formatNumber(sum.sessions) + '<small>in file</small></strong></div>' +
        '<div class="import-stat"><span>' + Icons.get('tag', 15) + ' Custom categories</span><strong>' + U.formatNumber(sum.categories) + '<small>in file</small></strong></div>' +
        '<div class="import-stat"><span>' + Icons.get('sliders', 15) + ' Settings</span><strong>' + (sum.hasSettings ? 'Included' : 'Not included') + '</strong></div>' +
      '</div>' +
      snippet(pList, function (p) { return '<div class="import-preview-row"><span class="import-preview-title">' + U.esc(p.title) + '</span><span class="import-preview-meta">' + U.categoryBadge(p.category) + U.difficultyBadge(p.difficulty) + '<span>' + U.formatNumber(U.countWords(p.content)) + ' words</span></span></div>'; }, 4) +
      snippet(sList, function (s) { return '<div class="import-preview-row"><span class="import-preview-title">' + U.esc(s.paragraphTitle || 'Untitled paragraph') + '</span><span class="import-preview-meta"><span>' + U.esc(U.formatDateTime(s.completedAt)) + '</span><span>' + U.esc(U.formatDecimal(s.wpm, 1)) + ' WPM</span><span>' + U.esc(U.formatDecimal(s.accuracy, 1)) + '%</span></span></div>'; }, 3) +
      (cList.length ? '<div class="import-categories"><span class="import-snippet-title">Custom categories</span><div class="import-cat-list">' + cList.slice(0, 10).map(function (c) { return U.categoryBadge(c.name); }).join('') + (cList.length > 10 ? '<span class="import-more">+ ' + (cList.length - 10) + ' more</span>' : '') + '</div></div>' : '') +
      '<div class="import-modes">' +
        '<div class="import-mode import-mode-merge"><span class="import-mode-icon">' + Icons.get('plus', 17) + '</span><div><strong>Merge with my data <em>Recommended</em></strong><p>Adds only new records. Any paragraph, session or category that already exists with the same ID is skipped, so duplicates are never created. Your current paragraphs, history and settings are left untouched' + (type === 'history' ? '.' : ' — including settings for this import.') + '</p></div></div>' +
        '<div class="import-mode import-mode-replace"><span class="import-mode-icon">' + Icons.get('alert-triangle', 17) + '</span><div><strong>Replace everything <em class="em-danger">Destructive</em></strong><p id="import-replace-summary">' + U.esc(replaceMsg) + '</p></div></div>' +
      '</div>' +
      '<div class="import-replace-warning" id="import-replace-warning" role="alert" hidden>' + Icons.get('alert-triangle', 18) + '<span><strong>Replace mode is armed.</strong> Press “Yes, replace everything” below to permanently overwrite your current data. Click Cancel if you are not sure.</span></div>' +
    '</div>';
  }

  function importErrorHtml(errors, fileName) {
    const list = errors && errors.length ? errors : ['The file could not be imported.'];
    return '<div class="import-error-lead">' + Icons.get('alert-circle', 19) + '<span>We could not import <strong>' + U.esc(fileName || 'this file') + '</strong>. Nothing in your workspace was changed.</span></div>' +
      '<ul class="import-error-list">' + list.slice(0, 10).map(function (e) { return '<li>' + U.esc(e) + '</li>'; }).join('') + (list.length > 10 ? '<li>…and ' + (list.length - 10) + ' more issues.</li>' : '') + '</ul>' +
      '<p class="import-error-hint">' + Icons.get('info', 14) + '<span>Fix the issues above, or export a fresh file from Typeora and try importing that instead.</span></p>';
  }

  function summarizeCounts(counts, mode) {
    const added = counts.added || { paragraphs: 0, categories: 0, sessions: 0 };
    const skipped = counts.skipped || { paragraphs: 0, categories: 0, sessions: 0 };
    const labels = { paragraphs: ['paragraph', 'paragraphs'], categories: ['custom category', 'custom categories'], sessions: ['session', 'sessions'] };
    const parts = function (obj) {
      return ['paragraphs', 'categories', 'sessions'].filter(function (k) { return (obj[k] || 0) > 0; }).map(function (k) {
        return obj[k] + ' ' + U.pluralize(obj[k], labels[k][0], labels[k][1]);
      });
    };
    const a = parts(added), s = parts(skipped);
    if (mode === 'replace') {
      let out = 'Data replaced with ' + (a.length ? a.join(', ') : 'no new records') + '.';
      if (s.length) out += ' ' + s.join(', ') + ' already existed and ' + (s.length === 1 && skipped.paragraphs + skipped.sessions === 1 ? 'was' : 'were') + ' skipped.';
      return out;
    }
    let out = a.length ? 'Added ' + a.join(', ') + '.' : 'No new records were added.';
    if (s.length) out += ' Skipped ' + s.join(', ') + ' because ' + (skipped.paragraphs + skipped.sessions === 1 && skipped.categories === 0 ? 'it was' : 'they were') + ' already in your workspace.';
    return out;
  }

  T.SettingsView = {
    pageHtml: pageHtml,
    categoryListHtml: categoryListHtml,
    importSummaryHtml: importSummaryHtml,
    importErrorHtml: importErrorHtml,
    summarizeCounts: summarizeCounts
  };
})();
