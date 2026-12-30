/* Typeora — paragraph library (search, filters, sorting, pagination, delete) and the paragraph editor. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, DB = T.DB, Icons = T.Icons, App = T.App;

  /* ====================================================================== */
  /* Library                                                                */
  /* ====================================================================== */
  const PAGE_SIZE = 9;
  const SORTS = [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'alpha', label: 'Alphabetical (A–Z)' },
    { value: 'most', label: 'Most practiced' },
    { value: 'least', label: 'Least practiced' }
  ];
  const QUICK_FILTERS = [
    { value: 'all', label: 'All paragraphs', icon: 'layers' },
    { value: 'recent', label: 'Recently added', icon: 'sparkles' },
    { value: 'practiced', label: 'Most practiced', icon: 'flame' },
    { value: 'never', label: 'Never practiced', icon: 'clock' }
  ];

  function categoryOrder(names) {
    const order = DB.BUILTIN_CATEGORIES.map(function (c) { return c.name; });
    return names.slice().sort(function (a, b) {
      const ai = order.indexOf(a), bi = order.indexOf(b);
      if (ai >= 0 && bi >= 0) return ai - bi;
      if (ai >= 0) return -1;
      if (bi >= 0) return 1;
      return a.localeCompare(b);
    });
  }

  function renderLibrary(root, ctx) {
    const page = { alive: true, searchTimer: null, onClick: null, destroy: function () { page.alive = false; if (page.searchTimer && page.searchTimer.cancel) page.searchTimer.cancel(); } };
    const state = { search: '', category: 'All', difficulty: 'All', quick: 'all', sort: 'newest', page: 1, highlight: ctx.params.get('highlight') || '' };
    let paragraphs = [];
    let categoryNames = [];
    let els = {};

    return Promise.all([DB.listParagraphs(), DB.listCategories()]).then(function (res) {
      if (!page.alive) return page;
      paragraphs = res[0];
      const cats = res[1];
      const names = cats.map(function (c) { return c.name; });
      paragraphs.forEach(function (p) { if (names.indexOf(p.category) < 0) names.push(p.category); });
      categoryNames = categoryOrder(names);

      const hasAny = paragraphs.length > 0;
      root.innerHTML = '<div class="library-page">' +
        '<div class="page-head">' +
          '<div class="page-head-main">' +
            '<span class="eyebrow">Library</span>' +
            '<h1 class="page-head-title">My Paragraphs</h1>' +
            '<p class="page-head-sub">Your personal collection of practice material. Search, organise and start typing any paragraph in one click.</p>' +
          '</div>' +
          '<div class="page-head-actions">' +
            (hasAny ? '<a class="btn btn-secondary" href="#/practice">' + Icons.get('play', 16) + '<span>Quick practice</span></a>' : '') +
            '<a class="btn btn-primary" href="#/add">' + Icons.get('plus', 17) + '<span>Add Paragraph</span></a>' +
          '</div>' +
        '</div>' +
        (hasAny ? libraryToolbarHtml() : '') +
        '<div id="library-results"></div>' +
        '<div id="library-pagination"></div>' +
      '</div>';

      els = {
        body: root.querySelector('.library-page'),
        results: root.querySelector('#library-results'),
        pagination: root.querySelector('#library-pagination'),
        search: root.querySelector('#library-search'),
        searchClear: root.querySelector('#library-search-clear'),
        category: root.querySelector('#filter-category'),
        difficulty: root.querySelector('#filter-difficulty'),
        sort: root.querySelector('#sort-by'),
        pills: root.querySelector('#library-pills'),
        clear: root.querySelector('#clear-filters'),
        count: root.querySelector('#library-count-label')
      };

      if (!hasAny) {
        els.results.innerHTML = '<div class="card library-empty-card">' + U.emptyState({
          icon: 'library', iconSize: 30,
          title: 'Your library is waiting for its first paragraph',
          text: 'Add an article, a chapter, your notes or anything else you want to practise. Once saved, it lives safely in this browser and is ready whenever you are.',
          action: '<a class="btn btn-primary btn-lg" href="#/add">' + Icons.get('file-plus', 17) + '<span>Add Your First Paragraph</span></a>'
        }) + '</div>';
        bindLibraryEvents();
        return page;
      }

      // Populate selects that were built as empty shells
      els.category.innerHTML = '<option value="All">All categories</option>' + categoryNames.map(function (n) { return '<option value="' + U.attr(n) + '">' + U.esc(n) + '</option>'; }).join('');
      els.sort.innerHTML = SORTS.map(function (s) { return '<option value="' + s.value + '">' + U.esc(s.label) + '</option>'; }).join('');
      els.pills.innerHTML = QUICK_FILTERS.map(function (f) {
        return '<button type="button" class="chip" data-quick="' + f.value + '">' + Icons.get(f.icon, 14) + '<span>' + U.esc(f.label) + '</span></button>';
      }).join('');

      applyFilters();
      bindLibraryEvents();
      return page;
    });

    function libraryToolbarHtml() {
      return '<div class="library-toolbar card">' +
        '<div class="library-search-row">' +
          '<div class="input-group has-clear library-search">' +
            '<span class="input-icon">' + Icons.get('search', 17) + '</span>' +
            '<input type="search" id="library-search" class="input" placeholder="Search paragraphs by title or content…" aria-label="Search paragraphs" autocomplete="off" spellcheck="false">' +
            '<button type="button" class="input-clear" id="library-search-clear" aria-label="Clear search" hidden>' + Icons.get('x', 15) + '</button>' +
          '</div>' +
          '<div class="library-selects">' +
            '<select id="filter-category" class="select select-sm" aria-label="Filter by category"></select>' +
            '<select id="filter-difficulty" class="select select-sm" aria-label="Filter by difficulty">' +
              '<option value="All">All difficulties</option><option value="Beginner">Beginner</option><option value="Intermediate">Intermediate</option><option value="Advanced">Advanced</option>' +
            '</select>' +
            '<select id="sort-by" class="select select-sm" aria-label="Sort paragraphs"></select>' +
          '</div>' +
        '</div>' +
        '<div class="library-pills-row">' +
          '<div class="filter-pills" id="library-pills" role="group" aria-label="Quick filters"></div>' +
          '<button type="button" class="link-btn" id="clear-filters" hidden>' + Icons.get('refresh', 14) + '<span>Reset filters</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="library-summary"><span id="library-count-label" aria-live="polite"></span><span class="library-summary-hint">' + Icons.get('shield', 13) + ' Saved locally in this browser</span></div>';
    }

    function activeFilterCount() {
      let n = 0;
      if (state.search.trim()) n++;
      if (state.category !== 'All') n++;
      if (state.difficulty !== 'All') n++;
      if (state.quick !== 'all') n++;
      if (state.sort !== 'newest') n++;
      return n;
    }

    function filteredParagraphs() {
      const q = state.search.trim().toLowerCase();
      const now = Date.now();
      const recentCutoff = now - 7 * U.MS_DAY;
      let list = paragraphs.filter(function (p) {
        if (q && (String(p.title).toLowerCase().indexOf(q) < 0 && String(p.content).toLowerCase().indexOf(q) < 0)) return false;
        if (state.category !== 'All' && p.category !== state.category) return false;
        if (state.difficulty !== 'All' && p.difficulty !== state.difficulty) return false;
        if (state.quick === 'recent' && !(U.toDate(p.createdAt) && U.toDate(p.createdAt).getTime() >= recentCutoff)) return false;
        if (state.quick === 'practiced' && !(Number(p.practiceCount) > 0)) return false;
        if (state.quick === 'never' && Number(p.practiceCount) > 0) return false;
        return true;
      });
      const byNewest = function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); };
      if (state.sort === 'newest') list.sort(byNewest);
      else if (state.sort === 'oldest') list.sort(function (a, b) { return String(a.createdAt).localeCompare(String(b.createdAt)); });
      else if (state.sort === 'alpha') list.sort(function (a, b) { return String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base' }); });
      else if (state.sort === 'most') list.sort(function (a, b) {
        const d = (Number(b.practiceCount) || 0) - (Number(a.practiceCount) || 0);
        if (d) return d;
        const l = String(b.lastPracticedAt || '').localeCompare(String(a.lastPracticedAt || ''));
        return l || byNewest(a, b);
      });
      else if (state.sort === 'least') list.sort(function (a, b) {
        const d = (Number(a.practiceCount) || 0) - (Number(b.practiceCount) || 0);
        return d || byNewest(a, b);
      });
      return list;
    }

    function applyFilters(scrollToResults) {
      if (!page.alive || !els.results) return;
      if (els.search) {
        if (els.search.value !== state.search) els.search.value = state.search;
        els.searchClear.hidden = !state.search;
      }
      if (els.category) els.category.value = state.category;
      if (els.difficulty) els.difficulty.value = state.difficulty;
      if (els.sort) els.sort.value = state.sort;
      if (els.pills) {
        els.pills.querySelectorAll('[data-quick]').forEach(function (b) {
          const active = b.getAttribute('data-quick') === state.quick;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      }
      if (els.clear) els.clear.hidden = activeFilterCount() === 0;

      const list = filteredParagraphs();
      const total = list.length;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (state.page > totalPages) state.page = totalPages;
      if (state.page < 1) state.page = 1;
      const start = (state.page - 1) * PAGE_SIZE;
      const slice = list.slice(start, start + PAGE_SIZE);

      if (els.count) {
        els.count.textContent = total === 0
          ? 'No paragraphs match your filters'
          : 'Showing ' + (start + 1) + '–' + Math.min(start + PAGE_SIZE, total) + ' of ' + total + ' ' + U.pluralize(total, 'paragraph');
      }

      if (total === 0) {
        els.results.innerHTML = '<div class="card library-empty-card">' + U.emptyState({
          icon: 'search', iconSize: 28, tone: 'tone-muted',
          title: 'No paragraphs match your filters',
          text: 'Try a different search term, or reset your filters to browse your whole library again.',
          action: '<button type="button" class="btn btn-secondary" data-action="reset-filters">' + Icons.get('refresh', 16) + '<span>Reset filters</span></button>'
        }) + '</div>';
        els.pagination.innerHTML = '';
        return;
      }

      const highlightId = state.highlight;
      state.highlight = '';
      els.results.innerHTML = '<div class="library-grid">' + slice.map(function (p, i) { return cardHtml(p, i, p.id === highlightId); }).join('') + '</div>';
      renderPagination(totalPages, total);

      if (highlightId) {
        const target = Array.prototype.slice.call(els.results.querySelectorAll('.para-card')).find(function (el) { return el.getAttribute('data-id') === highlightId; });
        if (target) setTimeout(function () { try { target.scrollIntoView({ behavior: U.prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' }); } catch (e) { /* ignore */ } }, 80);
      }
      if (scrollToResults) {
        const anchor = root.querySelector('.library-toolbar');
        if (anchor) {
          const top = anchor.getBoundingClientRect().top + window.pageYOffset - 92;
          window.scrollTo({ top: Math.max(0, top), behavior: U.prefersReducedMotion() ? 'auto' : 'smooth' });
        }
      }
    }

    function cardHtml(p, i, highlighted) {
      const words = U.countWords(p.content);
      const chars = p.content.length;
      const count = Number(p.practiceCount) || 0;
      const preview = U.truncate(String(p.content).replace(/\s*\n+\s*/g, ' '), 168);
      const last = p.lastPracticedAt ? U.formatRelative(p.lastPracticedAt) : 'Never';
      return '<article class="para-card card' + (highlighted ? ' is-highlighted' : '') + '" data-id="' + U.attr(p.id) + '" style="--i:' + i + '">' +
        '<div class="para-card-top">' +
          '<div class="para-badges">' + U.categoryBadge(p.category) + U.difficultyBadge(p.difficulty) + '</div>' +
          '<span class="para-practice-pill' + (count === 0 ? ' is-new' : '') + '" title="' + (count ? 'Practiced ' + count + ' ' + U.pluralize(count, 'time') : 'Not practised yet') + '">' +
            (count ? Icons.get('rotate', 12) + '<span>' + count + '×</span>' : 'New') + '</span>' +
        '</div>' +
        '<h3 class="para-title" title="' + U.attr(p.title) + '">' + U.esc(p.title) + '</h3>' +
        '<p class="para-preview">' + U.esc(preview) + '</p>' +
        '<dl class="para-meta">' +
          '<div><dt>' + Icons.get('type', 13) + '<span>Words</span></dt><dd>' + U.esc(U.formatNumber(words)) + '</dd></div>' +
          '<div><dt>' + Icons.get('hash', 13) + '<span>Characters</span></dt><dd>' + U.esc(U.formatNumber(chars)) + '</dd></div>' +
          '<div><dt>' + Icons.get('calendar', 13) + '<span>Added</span></dt><dd>' + U.esc(U.formatDate(p.createdAt)) + '</dd></div>' +
          '<div><dt>' + Icons.get('clock', 13) + '<span>Last practiced</span></dt><dd>' + U.esc(last) + '</dd></div>' +
        '</dl>' +
        '<div class="para-actions">' +
          '<button type="button" class="btn btn-primary btn-sm para-practice-btn" data-card-action="practice" data-id="' + U.attr(p.id) + '">' + Icons.get('play', 14) + '<span>Practice</span></button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-card-action="edit" data-id="' + U.attr(p.id) + '" aria-label="Edit ' + U.attr(p.title) + '">' + Icons.get('pen', 14) + '<span>Edit</span></button>' +
          '<button type="button" class="btn btn-ghost btn-sm para-delete-btn" data-card-action="delete" data-id="' + U.attr(p.id) + '" aria-label="Delete ' + U.attr(p.title) + '">' + Icons.get('trash', 14) + '<span>Delete</span></button>' +
        '</div>' +
      '</article>';
    }

    function pageNumbers(current, total) {
      if (total <= 7) { const a = []; for (let i = 1; i <= total; i++) a.push(i); return a; }
      const pages = [1];
      if (current > 3) pages.push('…');
      for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
      if (current < total - 2) pages.push('…');
      pages.push(total);
      return pages;
    }

    function renderPagination(totalPages, total) {
      if (totalPages <= 1) { els.pagination.innerHTML = ''; return; }
      const nums = pageNumbers(state.page, totalPages);
      els.pagination.innerHTML = '<nav class="pagination" aria-label="Paragraph library pages">' +
        '<button type="button" class="page-btn page-nav" data-page="' + (state.page - 1) + '"' + (state.page === 1 ? ' disabled' : '') + ' aria-label="Previous page">' + Icons.get('chevron-left', 16) + '<span>Previous</span></button>' +
        '<div class="page-numbers">' +
          nums.map(function (n) {
            if (n === '…') return '<span class="page-ellipsis" aria-hidden="true">…</span>';
            const current = n === state.page;
            return '<button type="button" class="page-btn page-num' + (current ? ' is-active' : '') + '" data-page="' + n + '"' + (current ? ' aria-current="page"' : '') + ' aria-label="Page ' + n + '">' + n + '</button>';
          }).join('') +
        '</div>' +
        '<button type="button" class="page-btn page-nav" data-page="' + (state.page + 1) + '"' + (state.page === totalPages ? ' disabled' : '') + ' aria-label="Next page"><span>Next</span>' + Icons.get('chevron-right', 16) + '</button>' +
        '<span class="pagination-total">Page ' + state.page + ' of ' + totalPages + ' · ' + total + ' ' + U.pluralize(total, 'paragraph') + '</span>' +
      '</nav>';
    }

    function resetFilters() {
      state.search = ''; state.category = 'All'; state.difficulty = 'All'; state.quick = 'all'; state.sort = 'newest'; state.page = 1;
      if (els.search) els.search.value = '';
      applyFilters();
      if (els.search) els.search.focus();
    }

    function bindLibraryEvents() {
      if (!els.search) return; // empty library has no toolbar

      let debounceTimer = null;
      els.search.addEventListener('input', function () {
        const value = els.search.value;
        els.searchClear.hidden = value.length === 0;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(function () {
          if (!page.alive) return;
          state.search = value; state.page = 1; applyFilters();
        }, 140);
      });
      // Keep a handle so destroy can cancel pending searches
      page.searchTimer = { cancel: function () { clearTimeout(debounceTimer); } };
      els.searchClear.addEventListener('click', function () {
        clearTimeout(debounceTimer);
        state.search = ''; state.page = 1; els.search.value = ''; els.searchClear.hidden = true; applyFilters(); els.search.focus();
      });
      els.search.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && els.search.value) {
          e.preventDefault();
          clearTimeout(debounceTimer);
          state.search = ''; state.page = 1; els.search.value = ''; els.searchClear.hidden = true; applyFilters();
        }
      });
      els.category.addEventListener('change', function () { state.category = els.category.value; state.page = 1; applyFilters(); });
      els.difficulty.addEventListener('change', function () { state.difficulty = els.difficulty.value; state.page = 1; applyFilters(); });
      els.sort.addEventListener('change', function () { state.sort = els.sort.value; state.page = 1; applyFilters(); });
      els.pills.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-quick]');
        if (!btn) return;
        const q = btn.getAttribute('data-quick');
        if (q === state.quick) return;
        state.quick = q; state.page = 1;
        if (q === 'practiced') state.sort = 'most';
        else if (q === 'recent' || q === 'all') state.sort = 'newest';
        applyFilters();
      });
      els.clear.addEventListener('click', resetFilters);

      page.onClick = function (e) {
        const resetBtn = e.target.closest('[data-action="reset-filters"]');
        if (resetBtn) { resetFilters(); return; }

        const pageBtn = e.target.closest('[data-page]');
        if (pageBtn && !pageBtn.disabled) {
          const target = Number(pageBtn.getAttribute('data-page'));
          if (target >= 1 && target !== state.page) { state.page = target; applyFilters(true); }
          return;
        }

        const cardBtn = e.target.closest('[data-card-action]');
        if (cardBtn) {
          const id = cardBtn.getAttribute('data-id');
          const p = paragraphs.find(function (x) { return x.id === id; });
          if (!p) return;
          const action = cardBtn.getAttribute('data-card-action');
          if (action === 'practice') App.navigate('/practice?p=' + encodeURIComponent(id));
          else if (action === 'edit') App.navigate('/add?id=' + encodeURIComponent(id));
          else if (action === 'delete') deleteParagraphFlow(p);
        }
      };
      root.addEventListener('click', page.onClick);
    }

    async function deleteParagraphFlow(p) {
      const ok = await App.confirm({
        title: 'Delete this paragraph?',
        message: '<strong>“' + U.esc(p.title) + '”</strong> will be permanently removed from your library. This cannot be undone.',
        note: 'Practice history for this paragraph is kept, so your statistics and past sessions stay accurate.',
        confirmText: 'Delete Paragraph', cancelText: 'Keep Paragraph', danger: true, icon: 'trash'
      });
      if (!ok || !page.alive) return;
      try {
        await DB.deleteParagraph(p.id);
        paragraphs = paragraphs.filter(function (x) { return x.id !== p.id; });
        App.refreshSidebar();
        App.toast('“' + U.truncate(p.title, 46) + '” was deleted from your library.', 'success', { title: 'Paragraph deleted' });
        if (paragraphs.length === 0) {
          // Re-render the whole page so the toolbar disappears and the welcoming empty state returns.
          App.navigate('/library', { reload: true });
          return;
        }
        applyFilters();
      } catch (err) {
        console.error('Delete paragraph failed', err);
        App.toast('Could not delete the paragraph. ' + (err && err.message ? err.message : 'Please try again.'), 'error');
      }
    }
  }

  /* ====================================================================== */
  /* Add / Edit paragraph                                                   */
  /* ====================================================================== */
  const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];

  function renderEditor(root, ctx) {
    const editingIdParam = ctx.params.get('id') || null;
    const page = {
      alive: true, dirty: false, saving: false,
      beforeUnload: null, onInput: null, onChange: null, onClick: null, onSubmit: null,
      destroy: function () {
        page.alive = false;
        window.removeEventListener('beforeunload', page.beforeUnload);
        clearTimeout(page._titleTimer);
      },
      canLeave: async function () {
        if (!page.dirty || page.saving) return true;
        return await App.confirm({
          title: 'Discard unsaved changes?',
          message: 'You have unsaved changes in this paragraph. If you leave now, those edits will be lost.',
          confirmText: 'Discard Changes', cancelText: 'Keep Editing', danger: true, icon: 'alert-triangle'
        });
      }
    };

    let categories = [];
    let editingId = editingIdParam;
    let current = null; // existing paragraph
    let els = {};
    let categoryWasCreated = false;

    return Promise.all([DB.listCategories(), DB.getSettings(), editingId ? DB.getParagraph(editingId) : Promise.resolve(null)]).then(function (res) {
      if (!page.alive) return page;
      categories = res[0];
      const settings = res[1];
      current = res[2] || null;
      if (editingId && !current) {
        App.toast('That paragraph could not be found. It may have been deleted.', 'warning');
        page.dirty = false;
        App.navigate('/library', { replace: true });
        return page;
      }
      if (!editingId) editingId = null;

      const names = categories.map(function (c) { return c.name; });
      let initialCategory, initialDifficulty, initialTitle = '', initialContent = '';
      if (current) {
        initialTitle = current.title; initialContent = current.content;
        initialCategory = names.indexOf(current.category) >= 0 ? current.category : 'Custom';
        initialDifficulty = DIFFICULTIES.indexOf(current.difficulty) >= 0 ? current.difficulty : 'Beginner';
      } else {
        initialCategory = settings.defaultCategory !== 'Any' && names.indexOf(settings.defaultCategory) >= 0 ? settings.defaultCategory : (names.indexOf('General English') >= 0 ? 'General English' : (names[0] || 'Custom'));
        initialDifficulty = DIFFICULTIES.indexOf(settings.defaultDifficulty) >= 0 ? settings.defaultDifficulty : 'Beginner';
      }

      root.innerHTML = editorHtml(initialTitle, initialCategory, initialDifficulty, initialContent);
      els = {
        eyebrow: root.querySelector('#editor-eyebrow'), heading: root.querySelector('#editor-heading'), subtitle: root.querySelector('#editor-subtitle'),
        form: root.querySelector('#paragraph-form'), title: root.querySelector('#para-title'), titleCount: root.querySelector('#title-count'),
        titleError: root.querySelector('#title-error'), category: root.querySelector('#para-category'), newCategoryBtn: root.querySelector('#new-category-btn'),
        content: root.querySelector('#para-content'), contentError: root.querySelector('#content-error'), clearBtn: root.querySelector('#clear-content-btn'),
        statWords: root.querySelector('#stat-words'), statChars: root.querySelector('#stat-chars'), statSentences: root.querySelector('#stat-sentences'), statReading: root.querySelector('#stat-reading'),
        saveBtn: root.querySelector('#save-btn'), saveLabel: root.querySelector('#save-btn-label'), saveContinueBtn: root.querySelector('#save-continue-btn'), cancelBtn: root.querySelector('#cancel-btn')
      };

      buildCategoryOptions(initialCategory);
      updateStats();

      page.onInput = function (e) {
        if (e.target === els.title) {
          els.titleCount.textContent = String(els.title.value.length);
          clearError('title');
          page.dirty = true;
        } else if (e.target === els.content) {
          updateStats();
          clearError('content');
          page.dirty = true;
        }
      };
      page.onChange = function (e) {
        if (e.target === els.category || (e.target && e.target.name === 'difficulty')) page.dirty = true;
      };
      page.onSubmit = function (e) { e.preventDefault(); save(false); };
      page.onClick = function (e) {
        const id = e.target.closest ? e.target.closest('button') : null;
        if (!id) return;
        if (id === els.saveContinueBtn) { e.preventDefault(); save(true); }
        else if (id === els.cancelBtn) { e.preventDefault(); App.navigate('/library'); }
        else if (id === els.clearBtn) { e.preventDefault(); clearContentFlow(); }
        else if (id === els.newCategoryBtn) { e.preventDefault(); openNewCategoryModal(); }
      };
      page.beforeUnload = function (e) {
        if (page.dirty) { e.preventDefault(); e.returnValue = ''; return ''; }
      };
      root.addEventListener('input', page.onInput);
      root.addEventListener('change', page.onChange);
      root.addEventListener('click', page.onClick);
      els.form.addEventListener('submit', page.onSubmit);
      window.addEventListener('beforeunload', page.beforeUnload);
      return page;
    });

    function editorHtml(title, category, difficulty, content) {
      const isEdit = !!current;
      return '<div class="editor-page">' +
        '<div class="page-head">' +
          '<div class="page-head-main">' +
            '<span class="eyebrow" id="editor-eyebrow">' + (isEdit ? 'Library / Edit' : 'Library / New') + '</span>' +
            '<h1 class="page-head-title" id="editor-heading">' + (isEdit ? 'Edit paragraph' : 'Add a new paragraph') + '</h1>' +
            '<p class="page-head-sub" id="editor-subtitle">' + (isEdit ? 'Refine your text or its details. Changes are saved to the same paragraph and your practice history stays intact.' : 'Turn any text you care about into typing practice. Give it a title, choose a category, then paste or write your paragraph below.') + '</p>' +
          '</div>' +
          '<div class="page-head-actions"><a class="btn btn-secondary" href="#/library">' + Icons.get('arrow-left', 16) + '<span>Back to library</span></a></div>' +
        '</div>' +
        '<form id="paragraph-form" class="editor-layout" novalidate autocomplete="off">' +
          '<div class="editor-main">' +
            '<section class="card card-pad editor-details-card">' +
              '<div class="field">' +
                '<div class="label-row"><label class="label" for="para-title">Paragraph title <span class="required">*</span></label><span class="label-hint"><span id="title-count">' + title.length + '</span>/120</span></div>' +
                '<input type="text" id="para-title" class="input editor-title-input" maxlength="120" placeholder="e.g. Indian Constitution" value="' + U.attr(title) + '" autocomplete="off" aria-describedby="title-error">' +
                '<p class="field-error" id="title-error" role="alert" hidden></p>' +
              '</div>' +
              '<div class="editor-meta-grid">' +
                '<div class="field">' +
                  '<div class="label-row"><label class="label" for="para-category">Category</label><button type="button" class="link-btn editor-new-cat" id="new-category-btn">' + Icons.get('plus', 13) + '<span>New category</span></button></div>' +
                  '<select id="para-category" class="select" aria-label="Paragraph category"></select>' +
                '</div>' +
                '<div class="field">' +
                  '<span class="label" id="difficulty-label">Difficulty</span>' +
                  '<div class="segmented difficulty-seg" role="radiogroup" aria-labelledby="difficulty-label">' +
                    DIFFICULTIES.map(function (d) {
                      return '<label><input type="radio" name="difficulty" value="' + d + '"' + (difficulty === d ? ' checked' : '') + '><span>' + d + '</span></label>';
                    }).join('') +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</section>' +
            '<section class="card editor-content-card">' +
              '<div class="editor-content-head">' +
                '<div><label class="label" for="para-content">Paragraph content <span class="required">*</span></label><p class="label-hint">Paste or type as much as you like — there is no length limit. Line breaks become Enter presses during practice.</p></div>' +
                '<button type="button" class="btn btn-ghost btn-sm editor-clear-btn" id="clear-content-btn">' + Icons.get('trash', 14) + '<span>Clear text</span></button>' +
              '</div>' +
              '<textarea id="para-content" class="editor-textarea" placeholder="Paste or type your paragraph here…" spellcheck="false" aria-describedby="content-error">' + U.esc(content) + '</textarea>' +
              '<p class="field-error" id="content-error" role="alert" hidden></p>' +
              '<div class="editor-stats" aria-live="polite">' +
                '<div class="editor-stat"><span class="editor-stat-icon">' + Icons.get('type', 16) + '</span><span class="editor-stat-copy"><span class="editor-stat-label">Words</span><strong id="stat-words">0</strong></span></div>' +
                '<div class="editor-stat"><span class="editor-stat-icon">' + Icons.get('hash', 16) + '</span><span class="editor-stat-copy"><span class="editor-stat-label">Characters</span><strong id="stat-chars">0</strong></span></div>' +
                '<div class="editor-stat"><span class="editor-stat-icon">' + Icons.get('file-text', 16) + '</span><span class="editor-stat-copy"><span class="editor-stat-label">Sentences</span><strong id="stat-sentences">0</strong></span></div>' +
                '<div class="editor-stat"><span class="editor-stat-icon">' + Icons.get('clock', 16) + '</span><span class="editor-stat-copy"><span class="editor-stat-label">Reading time</span><strong id="stat-reading">0 min read</strong></span></div>' +
              '</div>' +
            '</section>' +
          '</div>' +
          '<aside class="editor-side">' +
            '<section class="card card-pad editor-save-card">' +
              '<h2 class="card-title">' + Icons.get('save', 17) + ' Save to your library</h2>' +
              '<p class="card-subtitle">Stored privately in this browser with IndexedDB. Available offline, every time.</p>' +
              '<div class="editor-save-actions">' +
                '<button type="submit" class="btn btn-primary btn-lg btn-block" id="save-btn">' + Icons.get('save', 17) + '<span id="save-btn-label">Save Paragraph</span></button>' +
                '<button type="button" class="btn btn-soft btn-block" id="save-continue-btn">' + Icons.get('plus', 16) + '<span>Save &amp; Continue</span></button>' +
                '<button type="button" class="btn btn-ghost btn-block" id="cancel-btn">Cancel</button>' +
              '</div>' +
              '<p class="editor-save-note">' + Icons.get('shield', 14) + '<span>No account. No cloud. Just your words.</span></p>' +
            '</section>' +
            '<section class="card card-pad editor-tips">' +
              '<h2 class="card-title">' + Icons.get('sparkles', 17) + ' Tips for better practice</h2>' +
              '<ul class="tips-list">' +
                '<li><strong>Keep it focused.</strong> 80–250 words makes a satisfying, repeatable session.</li>' +
                '<li><strong>Punctuation counts.</strong> Commas, capitals and quotes are part of the challenge.</li>' +
                '<li><strong>Use line breaks.</strong> Press Enter at each break while practising.</li>' +
                '<li><strong>Pick a level.</strong> Difficulty is your own label — use it to organise and filter.</li>' +
              '</ul>' +
            '</section>' +
          '</aside>' +
        '</form>' +
      '</div>';
    }

    function buildCategoryOptions(selected) {
      const names = categories.map(function (c) { return c.name; });
      if (selected && names.indexOf(selected) < 0) names.push(selected);
      els.category.innerHTML = names.map(function (n) { return '<option value="' + U.attr(n) + '">' + U.esc(n) + '</option>'; }).join('');
      els.category.value = selected || names[0] || 'Custom';
    }

    function updateStats() {
      const text = els.content.value;
      const words = U.countWords(text);
      els.statWords.textContent = U.formatNumber(words);
      els.statChars.textContent = U.formatNumber(text.length);
      els.statSentences.textContent = U.formatNumber(U.countSentences(text));
      els.statReading.textContent = U.estimateReadingTime(words);
    }

    function setError(field, message) {
      const input = field === 'title' ? els.title : els.content;
      const errEl = field === 'title' ? els.titleError : els.contentError;
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
      errEl.innerHTML = Icons.get('alert-circle', 14) + '<span>' + U.esc(message) + '</span>';
      errEl.hidden = false;
    }
    function clearError(field) {
      const input = field === 'title' ? els.title : els.content;
      const errEl = field === 'title' ? els.titleError : els.contentError;
      if (!input.classList.contains('is-invalid')) return;
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      errEl.hidden = true;
      errEl.innerHTML = '';
    }

    function setSaving(flag) {
      page.saving = flag;
      els.saveBtn.disabled = flag;
      els.saveContinueBtn.disabled = flag;
      els.cancelBtn.disabled = flag;
      els.saveLabel.textContent = flag ? 'Saving…' : 'Save Paragraph';
      els.saveBtn.classList.toggle('is-loading', flag);
    }

    function snapshot() {
      const diff = els.form.querySelector('input[name="difficulty"]:checked');
      return { title: els.title.value.trim(), category: els.category.value, difficulty: diff ? diff.value : 'Beginner', content: els.content.value.trim() };
    }

    async function save(continueAfter) {
      if (page.saving) return;
      clearError('title'); clearError('content');
      const title = els.title.value.replace(/\s+/g, ' ').trim();
      const content = els.content.value;
      const category = els.category.value || 'General English';
      const diffEl = els.form.querySelector('input[name="difficulty"]:checked');
      const difficulty = diffEl ? diffEl.value : 'Beginner';
      let firstInvalid = null;
      if (!title) { setError('title', 'Please enter a title for your paragraph.'); firstInvalid = els.title; }
      else if (title.length > 120) { setError('title', 'Titles can be at most 120 characters.'); firstInvalid = els.title; }
      if (!U.normalizeParagraphText(content)) {
        setError('content', 'Please enter some paragraph content before saving.');
        if (!firstInvalid) firstInvalid = els.content;
      }
      if (firstInvalid) {
        T.Sound.error();
        App.toast('Please fix the highlighted fields before saving.', 'warning', { title: 'Almost there' });
        firstInvalid.focus();
        return;
      }

      setSaving(true);
      try {
        const saved = await DB.saveParagraph({ id: editingId || undefined, title: title, category: category, difficulty: difficulty, content: content });
        if (!page.alive) return;
        T.Sound.success();
        editingId = saved.id;
        els.title.value = saved.title;
        els.titleCount.textContent = String(saved.title.length);
        els.content.value = saved.content;
        updateStats();
        App.refreshSidebar();
        page.dirty = false;

        if (continueAfter) {
          App.toast('“' + U.truncate(saved.title, 44) + '” is in your library. Add another whenever you’re ready.', 'success', { title: 'Paragraph saved' });
          // Start a fresh paragraph, keeping the chosen category and difficulty for quick batch entry.
          history.replaceState(null, '', '#/add');
          editingId = null;
          current = null;
          els.eyebrow.textContent = 'Library / New';
          els.heading.textContent = 'Add a new paragraph';
          els.subtitle.textContent = 'Turn any text you care about into typing practice. Give it a title, choose a category, then paste or write your paragraph below.';
          els.title.value = '';
          els.titleCount.textContent = '0';
          els.content.value = '';
          clearError('title'); clearError('content');
          updateStats();
          page.dirty = false;
          setSaving(false);
          els.title.focus();
        } else {
          App.toast('“' + U.truncate(saved.title, 44) + '” has been saved to your library.', 'success', { title: editingIdParam ? 'Changes saved' : 'Paragraph saved' });
          setSaving(false);
          page.dirty = false;
          await App.navigate('/library?highlight=' + encodeURIComponent(saved.id));
        }
      } catch (err) {
        console.error('Save paragraph failed', err);
        T.Sound.error();
        App.toast('Could not save your paragraph. ' + (err && err.message ? err.message : 'Please try again.'), 'error', { title: 'Save failed' });
        if (page.alive) setSaving(false);
      }
    }

    async function clearContentFlow() {
      if (!els.content.value) { els.content.focus(); return; }
      const ok = await App.confirm({
        title: 'Clear the editor?',
        message: 'This removes all text from the content box. ' + (current ? 'Your saved paragraph will not change until you press Save Paragraph.' : 'You can still type or paste something new.'),
        confirmText: 'Clear Text', cancelText: 'Keep Text', danger: true, icon: 'trash'
      });
      if (!ok || !page.alive) return;
      els.content.value = '';
      updateStats();
      clearError('content');
      page.dirty = true;
      els.content.focus();
    }

    function openNewCategoryModal() {
      const modal = App.openModal({
        title: 'Create a new category', subtitle: 'Organise your library your way. Custom categories appear in filters and the practice setup.',
        icon: 'tag', size: 'sm',
        body: '<div class="field"><label class="label" for="new-category-name">Category name</label>' +
          '<input type="text" class="input" id="new-category-name" maxlength="32" placeholder="e.g. Philosophy, UPSC Notes, Python…" autocomplete="off" aria-describedby="new-cat-error">' +
          '<p class="field-error" id="new-cat-error" role="alert" hidden></p></div>',
        actions: [
          { label: 'Cancel', variant: 'btn-secondary' },
          { label: 'Create Category', variant: 'btn-primary', icon: 'plus', onClick: createCategory }
        ]
      });

      async function createCategory(c) {
        const input = modal.modal.querySelector('#new-category-name');
        const errEl = modal.modal.querySelector('#new-cat-error');
        const name = input.value.replace(/\s+/g, ' ').trim();
        function fail(msg) {
          errEl.innerHTML = Icons.get('alert-circle', 14) + '<span>' + U.esc(msg) + '</span>';
          errEl.hidden = false; input.classList.add('is-invalid'); input.focus();
          return false;
        }
        if (!name) return fail('Please enter a name for the new category.');
        if (name.length > 32) return fail('Category names can be at most 32 characters.');
        if (name.toLowerCase() === 'any') return fail('“Any” is reserved for practice preferences.');
        try {
          const rec = await DB.addCategory(name);
          categories.push(rec);
          categoryWasCreated = true;
          const prev = els.category.value;
          buildCategoryOptions(rec.id ? rec.name : prev);
          els.category.value = rec.name;
          page.dirty = true;
          App.toast('Category “' + rec.name + '” created and selected.', 'success', { title: 'Category added' });
          c.close('created');
        } catch (err) {
          fail(err && err.message ? err.message : 'Could not create the category.');
        }
      }

      modal.modal.querySelector('#new-category-name').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          const btn = modal.modal.querySelector('[data-modal-action="1"]');
          if (btn) btn.click();
        }
      });
    }
  }

  App.registerPage('/library', { title: 'My Paragraphs', eyebrow: 'Library', render: renderLibrary });
  App.registerPage('/add', { title: 'Add Paragraph', eyebrow: 'Library', render: renderEditor });
})();
