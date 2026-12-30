/* Typeora — Settings: profile, appearance, typing preferences, defaults, categories, export/import and data controls. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, DB = T.DB, Icons = T.Icons, App = T.App, Backup = T.Backup, View = T.SettingsView;

  function renderSettings(root) {
    let settings = {};
    let categories = [], paragraphs = [], sessions = [];
    let els = {};
    let importing = false, replaceArmed = false, actionBusy = false;

    const page = { alive: true, settings: function () { return settings; } };

    page.destroy = function () {
      page.alive = false;
      if (page.onClick) root.removeEventListener('click', page.onClick);
      if (page.onChange) root.removeEventListener('change', page.onChange);
      if (page.onInput) root.removeEventListener('input', page.onInput);
      if (page.onSubmit) root.removeEventListener('submit', page.onSubmit);
      if (els.fileInput && page.onFileChange) els.fileInput.removeEventListener('change', page.onFileChange);
    };

    page.onSettingsChange = function (next) {
      settings = next || settings;
      if (page.alive && els.settingsPage) syncUI();
    };

    return Promise.all([DB.listCategories(), DB.listParagraphs(), DB.listSessions(), DB.getSettings()]).then(function (res) {
      if (!page.alive) return page;
      categories = res[0]; paragraphs = res[1]; sessions = res[2]; settings = res[3];
      root.innerHTML = View.pageHtml(settings, categories, paragraphs, sessions);
      collectEls();
      rebuildDefaultCategoryOptions();
      syncUI();
      updateDataUI();
      bindEvents();
      return page;
    }).catch(function (err) {
      console.error('Could not load settings', err);
      root.innerHTML = '<div class="card fatal-card"><div class="empty-icon">' + Icons.get('alert-triangle', 28) + '</div><h2 class="empty-title">Settings could not be loaded</h2><p class="empty-text">' + U.esc(err && err.message ? err.message : 'Please try again.') + '</p><div class="empty-action"><button class="btn btn-primary" type="button" id="settings-retry">Try again</button></div></div>';
      const retry = root.querySelector('#settings-retry');
      if (retry) retry.addEventListener('click', function () { App.navigate(location.hash, { reload: true }); });
      return page;
    });

    function collectEls() {
      els = {
        settingsPage: root.querySelector('.settings-page'),
        profileForm: root.querySelector('#profile-form'), profileName: root.querySelector('#profile-name'), profileAvatar: root.querySelector('#profile-avatar'),
        profileSaveBtn: root.querySelector('#profile-save-btn'), profileError: root.querySelector('#profile-error'),
        fontSizeRange: root.querySelector('#font-size-range'), fontSizeValue: root.querySelector('#font-size-value'), fontResetBtn: root.querySelector('#font-reset-btn'),
        previewText: root.querySelector('#type-preview-text'),
        defaultCategory: root.querySelector('#default-category'), defaultDifficulty: root.querySelector('#default-difficulty'),
        testDuration: root.querySelector('#test-duration-setting'),
        categoryForm: root.querySelector('#category-add-form'), categoryInput: root.querySelector('#new-category-input'), categoryAddBtn: root.querySelector('#category-add-btn'),
        categoryError: root.querySelector('#category-error'), categoryList: root.querySelector('#category-list'), categoryCount: root.querySelector('#category-count'),
        exportParasBtn: root.querySelector('#export-paragraphs-btn'), exportHistoryBtn: root.querySelector('#export-history-btn'), exportBackupBtn: root.querySelector('#export-backup-btn'),
        exportParasMeta: root.querySelector('#export-paragraphs-meta'), exportHistoryMeta: root.querySelector('#export-history-meta'),
        importBtn: root.querySelector('#import-btn'),
        clearHistoryBtn: root.querySelector('#clear-history-btn'), clearHistoryMeta: root.querySelector('#clear-history-meta'), deleteAllBtn: root.querySelector('#delete-all-btn'),
        fileInput: document.getElementById('global-import-file')
      };
    }

    /* ---------------- Sync controls with settings ---------------- */
    function syncUI() {
      if (!els.settingsPage) return;
      const s = settings;
      root.querySelectorAll('input[name="theme"]').forEach(function (r) { r.checked = r.value === s.theme; });
      root.querySelectorAll('[data-setting]').forEach(function (cb) { cb.checked = !!s[cb.getAttribute('data-setting')]; });
      root.querySelectorAll('input[name="typingColor"]').forEach(function (r) { r.checked = r.value === (s.typingColor || 'classic'); });
      root.querySelectorAll('input[name="countdown"]').forEach(function (r) { r.checked = Number(r.value) === (Number(s.countdown) || 0); });
      if (els.fontSizeRange) els.fontSizeRange.value = String(Number(s.fontSize) || 24);
      if (els.fontSizeValue) els.fontSizeValue.textContent = (Number(s.fontSize) || 24) + ' px';
      if (els.previewText) els.previewText.style.fontSize = (Number(s.fontSize) || 24) + 'px';
      if (els.defaultDifficulty) els.defaultDifficulty.value = s.defaultDifficulty || 'Any';
      if (els.testDuration) els.testDuration.value = String(Number(s.testDuration) || 15);
      if (els.defaultCategory) {
        const wanted = s.defaultCategory || 'Any';
        els.defaultCategory.value = wanted;
        if (els.defaultCategory.value !== wanted) { els.defaultCategory.value = 'Any'; settings = Object.assign({}, settings, { defaultCategory: 'Any' }); }
      }
      if (els.profileName && document.activeElement !== els.profileName) {
        els.profileName.value = s.profileName || 'Local Typist';
        if (els.profileAvatar) els.profileAvatar.textContent = U.initials(s.profileName || 'Local Typist');
      }
    }

    function rebuildDefaultCategoryOptions() {
      if (!els.defaultCategory) return;
      const selected = settings.defaultCategory && settings.defaultCategory !== 'Any' ? settings.defaultCategory : 'Any';
      const names = categories.map(function (c) { return c.name; });
      let html = '<option value="Any">Any category</option>';
      names.forEach(function (n) { html += '<option value="' + U.attr(n) + '">' + U.esc(n) + '</option>'; });
      if (selected !== 'Any' && names.indexOf(selected) < 0) html += '<option value="' + U.attr(selected) + '">' + U.esc(selected) + '</option>';
      els.defaultCategory.innerHTML = html;
      els.defaultCategory.value = selected;
    }

    function renderCategories() {
      if (!els.categoryList) return;
      els.categoryList.innerHTML = View.categoryListHtml(categories, paragraphs);
      if (els.categoryCount) els.categoryCount.textContent = String(categories.length);
    }

    function updateDataUI() {
      if (!els.settingsPage) return;
      const customCount = categories.filter(function (c) { return !c.builtin; }).length;
      const partialCount = sessions.filter(function (s) { return s.partial; }).length;
      els.exportParasMeta.textContent = U.formatNumber(paragraphs.length) + ' ' + U.pluralize(paragraphs.length, 'paragraph') + ' · ' + customCount + ' custom ' + U.pluralize(customCount, 'category', 'categories');
      els.exportHistoryMeta.textContent = U.formatNumber(sessions.length) + ' ' + U.pluralize(sessions.length, 'session') + ' saved';
      els.exportParasBtn.disabled = paragraphs.length === 0;
      els.exportParasBtn.title = paragraphs.length === 0 ? 'Add a paragraph before exporting' : 'Export your paragraphs and custom categories';
      els.exportHistoryBtn.disabled = sessions.length === 0;
      els.exportHistoryBtn.title = sessions.length === 0 ? 'Complete a practice session before exporting' : 'Export your practice history';
      els.clearHistoryBtn.disabled = sessions.length === 0 || actionBusy;
      els.clearHistoryMeta.textContent = sessions.length
        ? '(' + sessions.length + ' ' + U.pluralize(sessions.length, 'session') + ' saved' + (partialCount ? ', ' + partialCount + ' partial' : '') + ')'
        : '(No sessions saved yet.)';
      els.deleteAllBtn.disabled = actionBusy;
      els.importBtn.disabled = importing;
    }

    /* ---------------- Saving settings ---------------- */
    async function persist(patch, revert) {
      try {
        const next = await App.updateSettings(patch);
        settings = next || settings;
        syncUI();
        return true;
      } catch (err) {
        console.error('Could not save setting', patch, err);
        T.Sound.error();
        App.toast('Could not save that preference. ' + (err && err.message ? err.message : 'Please try again.'), 'error', { title: 'Setting not saved' });
        syncUI();
        return false;
      }
    }

    function showFieldError(el, message, input) {
      if (!el) return;
      el.innerHTML = Icons.get('alert-circle', 14) + '<span>' + U.esc(message) + '</span>';
      el.hidden = false;
      if (input) { input.classList.add('is-invalid'); input.setAttribute('aria-invalid', 'true'); input.focus(); }
    }
    function clearFieldError(el, input) {
      if (!el || el.hidden) return;
      el.hidden = true; el.innerHTML = '';
      if (input) { input.classList.remove('is-invalid'); input.removeAttribute('aria-invalid'); }
    }

    function bindEvents() {
      page.onClick = onClick;
      page.onChange = onChange;
      page.onInput = onInput;
      page.onSubmit = onSubmit;
      page.onFileChange = onImportFileChange;
      root.addEventListener('click', page.onClick);
      root.addEventListener('change', page.onChange);
      root.addEventListener('input', page.onInput);
      root.addEventListener('submit', page.onSubmit);
      if (els.fileInput) els.fileInput.addEventListener('change', page.onFileChange);
    }

    function onSubmit(e) {
      if (e.target === els.profileForm) { e.preventDefault(); saveProfile(); }
      else if (e.target === els.categoryForm) { e.preventDefault(); addCategoryFlow(); }
    }

    function onInput(e) {
      const t = e.target;
      if (!t) return;
      if (t === els.profileName) {
        clearFieldError(els.profileError, els.profileName);
        if (els.profileAvatar) els.profileAvatar.textContent = U.initials(t.value || 'Local Typist');
      } else if (t === els.fontSizeRange) {
        const v = Number(t.value) || 24;
        els.fontSizeValue.textContent = v + ' px';
        els.previewText.style.fontSize = v + 'px';
      } else if (t === els.categoryInput) {
        clearFieldError(els.categoryError, els.categoryInput);
      }
    }

    function onChange(e) {
      const t = e.target;
      if (!t) return;
      if (t.name === 'theme' && t.type === 'radio') { T.Sound.click(); persist({ theme: t.value }); }
      else if (t.name === 'typingColor' && t.type === 'radio') { T.Sound.click(); persist({ typingColor: t.value }); }
      else if (t.name === 'countdown' && t.type === 'radio') { persist({ countdown: Number(t.value) }); }
      else if (t === els.defaultCategory) { persist({ defaultCategory: t.value }); }
      else if (t === els.defaultDifficulty) { persist({ defaultDifficulty: t.value }); }
      else if (t === els.testDuration) { persist({ testDuration: Number(t.value) }); }
      else if (t === els.fontSizeRange) { persist({ fontSize: Number(t.value) }); }
      else if (t.hasAttribute && t.hasAttribute('data-setting')) {
        const key = t.getAttribute('data-setting');
        const value = !!t.checked;
        persist((function () { const p = {}; p[key] = value; return p; })()).then(function (ok) {
          if (ok && key === 'allowPaste' && value) App.toast('Pasting into practice is now allowed. Speed and accuracy will include pasted characters.', 'warning', { title: 'Paste allowed' });
        });
      }
    }

    function onClick(e) {
      const exportBtn = e.target.closest('[data-export]');
      if (exportBtn) { if (!exportBtn.disabled) exportFlow(exportBtn.getAttribute('data-export')); return; }

      const delCat = e.target.closest('[data-delete-category]');
      if (delCat) { deleteCategoryFlow(delCat.getAttribute('data-delete-category')); return; }

      const resetFont = e.target.closest('#font-reset-btn');
      if (resetFont) {
        if (els.fontSizeRange) els.fontSizeRange.value = '24';
        if (els.fontSizeValue) els.fontSizeValue.textContent = '24 px';
        if (els.previewText) els.previewText.style.fontSize = '24px';
        persist({ fontSize: 24 }).then(function (ok) { if (ok) App.toast('Typing font size reset to 24 px.', 'success', { title: 'Font size reset' }); });
        return;
      }
      const importBtn = e.target.closest('#import-btn');
      if (importBtn) { triggerImport(); return; }

      const clearBtn = e.target.closest('#clear-history-btn');
      if (clearBtn) { if (!clearBtn.disabled) clearHistoryFlow(); return; }

      const delAll = e.target.closest('#delete-all-btn');
      if (delAll) { if (!delAll.disabled) deleteAllFlow(); return; }
    }

    /* ---------------- Profile ---------------- */
    async function saveProfile() {
      const raw = els.profileName.value.replace(/\s+/g, ' ').trim();
      if (!raw) { T.Sound.error(); showFieldError(els.profileError, 'Please enter a display name — a nickname or your first name works well.', els.profileName); return; }
      if (raw.length > 40) { T.Sound.error(); showFieldError(els.profileError, 'Display names can be at most 40 characters.', els.profileName); return; }
      els.profileSaveBtn.disabled = true;
      try {
        const next = await App.updateSettings({ profileName: raw });
        settings = next; clearFieldError(els.profileError, els.profileName);
        els.profileName.value = next.profileName; els.profileAvatar.textContent = U.initials(next.profileName);
        T.Sound.success();
        App.toast('Your local profile is now “' + next.profileName + '”.', 'success', { title: 'Profile saved' });
      } catch (err) {
        console.error('Profile save failed', err);
        T.Sound.error();
        showFieldError(els.profileError, 'Could not save your name. ' + (err && err.message ? err.message : 'Please try again.'), els.profileName);
      } finally { if (els.profileSaveBtn) els.profileSaveBtn.disabled = false; }
    }

    /* ---------------- Categories ---------------- */
    async function addCategoryFlow() {
      if (actionBusy) return;
      const raw = els.categoryInput.value.replace(/\s+/g, ' ').trim();
      if (!raw) { T.Sound.error(); showFieldError(els.categoryError, 'Enter a name for the new category first.', els.categoryInput); return; }
      if (raw.length > 32) { T.Sound.error(); showFieldError(els.categoryError, 'Category names can be at most 32 characters.', els.categoryInput); return; }
      if (raw.toLowerCase() === 'any') { T.Sound.error(); showFieldError(els.categoryError, '“Any” is reserved for practice defaults. Choose a different name.', els.categoryInput); return; }
      els.categoryAddBtn.disabled = true;
      try {
        const rec = await DB.addCategory(raw);
        categories = await DB.listCategories();
        if (!page.alive) return;
        els.categoryInput.value = '';
        clearFieldError(els.categoryError, els.categoryInput);
        renderCategories();
        rebuildDefaultCategoryOptions();
        syncUI();
        updateDataUI();
        T.Sound.success();
        App.toast('“' + rec.name + '” was added. It is now available in the editor, library filters and practice defaults.', 'success', { title: 'Category added' });
        els.categoryInput.focus();
      } catch (err) {
        // Duplicate names, reserved words and overlong names are expected user-facing validation errors.
        T.Sound.error();
        showFieldError(els.categoryError, err && err.message ? err.message : 'Could not add that category. Please try again.', els.categoryInput);
      } finally { els.categoryAddBtn.disabled = false; }
    }

    async function deleteCategoryFlow(id) {
      if (actionBusy) return;
      const cat = categories.find(function (c) { return c.id === id; });
      if (!cat) return;
      if (cat.builtin) { App.toast('Built-in categories are always available and cannot be deleted.', 'info'); return; }
      const used = paragraphs.filter(function (p) { return p.category === cat.name; }).length;
      const isDefault = settings.defaultCategory === cat.name;
      const usage = used
        ? ' <strong>' + used + ' ' + U.pluralize(used, 'paragraph') + '</strong> currently ' + (used === 1 ? 'uses' : 'use') + ' it — ' + (used === 1 ? 'it stays in your library with its label intact.' : 'they stay in your library with their labels intact.')
        : ' No paragraphs currently use it.';
      const ok = await App.confirm({
        title: 'Delete this category?',
        message: '<strong>“' + U.esc(cat.name) + '”</strong> will be removed from your category list.' + usage,
        note: isDefault ? 'This is also your default practice category, so the default will be reset to “Any”.' : 'You can add a category with the same name again at any time.',
        confirmText: 'Delete Category', cancelText: 'Keep Category', danger: true, icon: 'tag'
      });
      if (!ok || !page.alive) return;
      actionBusy = true; updateDataUI();
      try {
        await DB.deleteCategory(id);
        try { settings = await App.updateSettings({}); } catch (syncErr) { console.warn('Settings resync after category delete failed', syncErr); }
        categories = await DB.listCategories();
        if (!page.alive) return;
        renderCategories();
        rebuildDefaultCategoryOptions();
        syncUI();
        T.Sound.success();
        const kept = used
          ? ' ' + used + ' ' + U.pluralize(used, 'paragraph') + (used === 1 ? ' keeps' : ' keep') + ' the label and ' + (used === 1 ? 'remains' : 'remain') + ' in your library.'
          : '';
        App.toast('Category “' + cat.name + '” was deleted.' + kept, 'success', { title: 'Category deleted' });
      } catch (err) {
        console.error('Could not delete category', err);
        T.Sound.error();
        App.toast('Could not delete that category. ' + (err && err.message ? err.message : 'Please try again.'), 'error');
      } finally { actionBusy = false; if (page.alive) updateDataUI(); }
    }

    /* ---------------- Export / import ---------------- */
    async function exportFlow(type) {
      if (type === 'paragraphs' && !paragraphs.length) { App.toast('Add at least one paragraph before exporting.', 'info'); return; }
      if (type === 'history' && !sessions.length) { App.toast('Complete at least one practice session before exporting history.', 'info'); return; }
      try { await Backup.exportType(type); T.Sound.success(); }
      catch (err) {
        console.error('Export failed', err);
        T.Sound.error();
        App.toast('Could not export your data. ' + (err && err.message ? err.message : 'Please try again.'), 'error', { title: 'Export failed' });
      }
    }

    function triggerImport() {
      if (importing) return;
      const input = els.fileInput || document.getElementById('global-import-file');
      if (!input) { App.toast('File import is not available in this browser.', 'error'); return; }
      els.fileInput = input;
      if (!page.onFileChange) { page.onFileChange = onImportFileChange; input.addEventListener('change', page.onFileChange); }
      input.value = '';
      input.click();
    }

    async function onImportFileChange() {
      const input = els.fileInput || document.getElementById('global-import-file');
      const file = input && input.files && input.files[0];
      if (!file) return;
      const fileName = file.name || 'selected file';
      els.fileInput = input;
      T.Sound.click();
      try {
        const text = await Backup.readFileText(file);
        const parsed = U.safeParseJSON(text);
        if (!parsed.ok) { openImportFailure(['The file is not valid JSON. ' + (parsed.error || 'It may be damaged or incomplete.'), 'Choose a .json file exported from Typeora.'], fileName); return; }
        const result = Backup.validateImport(parsed.value);
        if (!result.ok) { openImportFailure(result.errors, fileName); return; }
        openImportPreview(result, fileName);
      } catch (err) {
        openImportFailure([err && err.message ? err.message : 'The file could not be read.'], fileName);
      } finally {
        try { input.value = ''; } catch (e) { /* ignore */ }
      }
    }

    function openImportFailure(errors, fileName) {
      T.Sound.error();
      App.openModal({
        title: 'Import failed', subtitle: 'Your workspace was not changed.',
        icon: 'alert-triangle', iconTone: 'danger', size: 'sm',
        body: View.importErrorHtml(errors, fileName),
        actions: [{ label: 'Close', variant: 'btn-primary', autofocus: true }]
      });
      App.toast('That file could not be imported. ' + ((errors && errors[0]) || 'Please choose a valid Typeora export.'), 'error', { title: 'Import failed' });
    }

    function openImportPreview(result, fileName) {
      replaceArmed = false; importing = false;
      const payload = result.payload;
      const existing = { paragraphs: paragraphs.length, sessions: sessions.length, categories: categories.length };
      let ctrl = null;
      ctrl = App.openModal({
        title: 'Import preview',
        subtitle: 'Review what is inside “' + U.truncate(fileName, 42) + '”. Nothing changes until you choose an option below.',
        icon: 'upload', size: 'lg',
        body: View.importSummaryHtml(result, fileName, existing),
        actions: [
          { label: 'Cancel', variant: 'btn-secondary' },
          { label: 'Merge with my data', variant: 'btn-primary', icon: 'plus', autofocus: true, onClick: function (c) { return performImport('merge', c, payload, fileName); } },
          {
            label: 'Replace everything', variant: 'btn-outline-danger', icon: 'alert-triangle',
            onClick: function (c) {
              if (importing) return false;
              if (!replaceArmed) {
                replaceArmed = true;
                const panel = ctrl.modal.querySelector('#import-replace-warning');
                if (panel) { panel.hidden = false; try { panel.scrollIntoView({ block: 'nearest', behavior: U.prefersReducedMotion() ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ } }
                const btn = c.button;
                if (btn) { btn.classList.remove('btn-outline-danger'); btn.classList.add('btn-danger'); btn.innerHTML = Icons.get('alert-triangle', 16) + '<span>Yes, replace everything</span>'; }
                T.Sound.click();
                return false;
              }
              replaceArmed = false;
              return performImport('replace', c, payload, fileName);
            }
          }
        ],
        onClose: function () { replaceArmed = false; }
      });
    }

    async function performImport(mode, c, payload, fileName) {
      if (importing) return false;
      importing = true;
      if (els.importBtn) els.importBtn.disabled = true;
      try {
        const counts = await DB.importData(payload, mode);
        try { settings = await App.updateSettings({}); } catch (syncErr) { console.warn('Settings resync after import failed', syncErr); }
        const fresh = await Promise.all([DB.listParagraphs(), DB.listSessions(), DB.listCategories()]);
        paragraphs = fresh[0]; sessions = fresh[1]; categories = fresh[2];
        App.refreshSidebar();
        if (page.alive) { renderCategories(); rebuildDefaultCategoryOptions(); syncUI(); updateDataUI(); }
        T.Sound.success();
        const summary = View.summarizeCounts(counts, mode);
        const suffix = fileName ? ' File: “' + U.truncate(fileName, 34) + '”.' : '';
        App.toast(summary + suffix, 'success', { title: mode === 'replace' ? 'Data replaced' : 'Import merged', duration: 7500 });
        if (c && typeof c.close === 'function') c.close('imported');
        return true;
      } catch (err) {
        console.error('Import failed', err);
        T.Sound.error();
        App.toast('Import failed: ' + (err && err.message ? err.message : 'Please try again.') + ' Nothing was changed.', 'error', { title: 'Import failed', duration: 7500 });
        return false;
      } finally {
        importing = false;
        if (page.alive) updateDataUI();
      }
    }

    /* ---------------- Clear history / delete everything ---------------- */
    async function refreshAllLocal() {
      const fresh = await Promise.all([DB.listParagraphs(), DB.listSessions(), DB.listCategories()]);
      paragraphs = fresh[0]; sessions = fresh[1]; categories = fresh[2];
    }

    async function clearHistoryFlow() {
      if (actionBusy || !sessions.length) return;
      const n = sessions.length;
      const partial = sessions.filter(function (s) { return s.partial; }).length;
      const ok = await App.confirm({
        title: 'Clear all practice history?',
        message: 'This permanently deletes all <strong>' + n + ' saved ' + U.pluralize(n, 'session') + '</strong>' + (partial ? ' (including ' + partial + ' partial ' + U.pluralize(partial, 'attempt') + ')' : '') + '. Your WPM records, charts, averages and personal bests will be reset.',
        note: 'Your paragraphs and categories stay exactly as they are. Each paragraph’s practice count and “last practised” date will also be reset.',
        confirmText: 'Clear History', cancelText: 'Keep History', danger: true, icon: 'history'
      });
      if (!ok || !page.alive) return;
      actionBusy = true; updateDataUI();
      try {
        await DB.clearHistory();
        try { settings = await App.updateSettings({}); } catch (syncErr) { console.warn('Settings resync after clearing history failed', syncErr); }
        await refreshAllLocal();
        App.refreshSidebar();
        if (page.alive) { renderCategories(); rebuildDefaultCategoryOptions(); syncUI(); }
        T.Sound.success();
        App.toast('All ' + n + ' ' + U.pluralize(n, 'session') + ' removed. Your library and categories are untouched.', 'success', { title: 'Practice history cleared', duration: 6000 });
      } catch (err) {
        console.error('Clear history failed', err);
        T.Sound.error();
        App.toast('Could not clear your history. ' + (err && err.message ? err.message : 'Please try again.'), 'error', { title: 'History not cleared' });
      } finally { actionBusy = false; if (page.alive) updateDataUI(); }
    }

    async function deleteAllFlow() {
      if (actionBusy) return;
      const ok = await App.confirm({
        title: 'Delete all Typeora data?',
        message: 'This permanently erases <strong>every paragraph, custom category, practice session and preference</strong> stored in this browser, then restores the built-in categories and default settings.',
        note: 'This cannot be undone. If you might want your data later, cancel and export a full backup first.',
        confirmText: 'Delete Everything', cancelText: 'Cancel', danger: true, icon: 'trash'
      });
      if (!ok || !page.alive) return;
      actionBusy = true; updateDataUI();
      try {
        await DB.deleteAllData();
        try { settings = await App.updateSettings({}); } catch (syncErr) { console.warn('Settings resync after deleting all data failed', syncErr); }
        await refreshAllLocal();
        App.refreshSidebar();
        if (page.alive) { renderCategories(); rebuildDefaultCategoryOptions(); syncUI(); }
        T.Sound.success();
        App.toast('Every paragraph, custom category, session and preference was deleted. Typeora is back to its defaults.', 'success', { title: 'All data deleted', duration: 6500 });
      } catch (err) {
        console.error('Delete all data failed', err);
        T.Sound.error();
        App.toast('Could not delete all data. ' + (err && err.message ? err.message : 'Please try again.'), 'error', { title: 'Nothing was deleted' });
      } finally { actionBusy = false; if (page.alive) updateDataUI(); }
    }

    return page;
  }

  App.registerPage('/settings', { title: 'Settings', eyebrow: 'System', render: renderSettings });
})();
