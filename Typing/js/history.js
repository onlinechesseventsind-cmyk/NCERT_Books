/* Typeora — Practice History: filterable, sortable, paginated list of every saved session. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, DB = T.DB, Icons = T.Icons, App = T.App, Backup = T.Backup;

  const PAGE_SIZE = 10;
  const RANGES = [
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'Last 7 days' },
    { key: 'month', label: 'Last 30 days' },
    { key: 'all', label: 'All time' }
  ];
  const SORTS = [
    { key: 'recent', label: 'Newest first' },
    { key: 'wpm', label: 'Highest WPM' },
    { key: 'accuracy', label: 'Best accuracy' }
  ];

  function rangeStart(key, now) {
    if (key === 'today') return U.startOfDay(now).getTime();
    if (key === 'week') return U.addDays(U.startOfDay(now), -6).getTime();
    if (key === 'month') return U.addDays(U.startOfDay(now), -29).getTime();
    return -Infinity;
  }

  function renderHistory(root) {
    const page = { alive: true, sessions: [], paragraphIds: {}, range: 'all', sort: 'recent', currentPage: 1, onRootClick: null, onSortChange: null };
    let els = {};

    return Promise.all([DB.listSessions(), DB.listParagraphs()]).then(function (res) {
      if (!page.alive) return page;
      page.sessions = res[0];
      res[1].forEach(function (p) { page.paragraphIds[p.id] = true; });

      root.innerHTML = '<div class="history-page">' +
        '<div class="page-head">' +
          '<div class="page-head-main">' +
            '<span class="eyebrow">Insights</span>' +
            '<h1 class="page-head-title">Practice History</h1>' +
            '<p class="page-head-sub">Every session you finish is logged here — completed runs and partial attempts alike. Open any row for a full breakdown of speed, accuracy and keystrokes.</p>' +
          '</div>' +
          '<div class="page-head-actions">' +
            '<button type="button" class="btn btn-secondary" id="history-export-btn"' + (page.sessions.length ? '' : ' disabled') + '>' + Icons.get('download', 16) + '<span>Export history</span></button>' +
            '<a class="btn btn-primary" href="#/practice">' + Icons.get('play', 16) + '<span>Start practising</span></a>' +
          '</div>' +
        '</div>' +
        '<div id="history-body"></div>' +
      '</div>';

      els = { body: root.querySelector('#history-body'), exportBtn: root.querySelector('#history-export-btn') };

      page.onSortChange = function (e) {
        if (e.target && e.target.id === 'history-sort') { page.sort = e.target.value; page.currentPage = 1; draw(true); }
      };
      page.onRootClick = function (e) {
        const rangeBtn = e.target.closest('[data-range]');
        if (rangeBtn) {
          const next = rangeBtn.getAttribute('data-range');
          if (next !== page.range) { page.range = next; page.currentPage = 1; draw(false); }
          return;
        }
        const resetBtn = e.target.closest('[data-history-reset]');
        if (resetBtn) { page.range = 'all'; page.sort = 'recent'; page.currentPage = 1; draw(false); return; }
        const pageBtn = e.target.closest('[data-history-page]');
        if (pageBtn && !pageBtn.disabled) {
          const n = Number(pageBtn.getAttribute('data-history-page'));
          if (n >= 1 && n !== page.currentPage) { page.currentPage = n; draw(true); }
          return;
        }
        const exportBtn = e.target.closest('#history-export-btn');
        if (exportBtn && !exportBtn.disabled) { exportHistory(); return; }
        const row = e.target.closest('[data-session-id]');
        if (row) {
          const s = page.sessions.find(function (x) { return x.id === row.getAttribute('data-session-id'); });
          if (s) App.showSessionDetail(s);
        }
      };
      root.addEventListener('click', page.onRootClick);
      root.addEventListener('change', page.onSortChange);

      if (!page.sessions.length) {
        els.body.innerHTML = '<div class="card history-empty-card">' + U.emptyState({
          icon: 'history', iconSize: 30,
          title: 'No practice history yet',
          text: 'Complete your first typing session and it will appear here with its WPM, accuracy, active time and mistakes. Every session is stored locally in this browser.',
          action: '<a class="btn btn-primary btn-lg" href="#/practice">' + Icons.get('keyboard', 17) + '<span>Start your first session</span></a>' +
            '<a class="btn btn-secondary btn-lg" href="#/library">' + Icons.get('library', 17) + '<span>Browse paragraphs</span></a>'
        }) + '</div>';
        return page;
      }

      draw(false);
      return page;
    }).catch(function (err) {
      console.error('Could not load history', err);
      root.innerHTML = '<div class="card fatal-card"><div class="empty-icon">' + Icons.get('alert-triangle', 28) + '</div><h2 class="empty-title">Practice history could not be loaded</h2><p class="empty-text">' + U.esc(err && err.message ? err.message : 'Please try again.') + '</p><div class="empty-action"><button class="btn btn-primary" type="button" id="history-retry">Try again</button></div></div>';
      const retry = root.querySelector('#history-retry');
      if (retry) retry.addEventListener('click', function () { App.navigate(location.hash, { reload: true }); });
      return page;
    });

    page.destroy = function () {
      page.alive = false;
      if (page.onRootClick) root.removeEventListener('click', page.onRootClick);
      if (page.onSortChange) root.removeEventListener('change', page.onSortChange);
    };

    async function exportHistory() {
      if (!page.sessions.length) return;
      try { await Backup.exportType('history'); }
      catch (err) { console.error('Export history failed', err); App.toast('Could not export your history. ' + (err && err.message ? err.message : 'Please try again.'), 'error'); }
    }

    function rangeCount(rangeKey) {
      const start = rangeStart(rangeKey, new Date());
      return page.sessions.filter(function (s) { const d = U.toDate(s.completedAt); return d && d.getTime() >= start; }).length;
    }

    function visibleSessions() {
      const start = rangeStart(page.range, new Date());
      const list = page.sessions.filter(function (s) { const d = U.toDate(s.completedAt); return d && d.getTime() >= start; });
      if (page.sort === 'wpm') list.sort(function (a, b) { return (Number(b.wpm) - Number(a.wpm)) || String(b.completedAt).localeCompare(String(a.completedAt)); });
      else if (page.sort === 'accuracy') list.sort(function (a, b) { return (Number(b.accuracy) - Number(a.accuracy)) || String(b.completedAt).localeCompare(String(a.completedAt)); });
      else list.sort(function (a, b) { return String(b.completedAt).localeCompare(String(a.completedAt)); });
      return list;
    }

    function draw(scrollTop) {
      if (!page.alive) return;
      const list = visibleSessions();
      const total = list.length;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (page.currentPage > totalPages) page.currentPage = totalPages;
      const startIdx = (page.currentPage - 1) * PAGE_SIZE;
      const slice = list.slice(startIdx, startIdx + PAGE_SIZE);

      const counts = {};
      RANGES.forEach(function (r) { counts[r.key] = rangeCount(r.key); });

      const toolbar = '<div class="history-toolbar card">' +
        '<div class="filter-pills" role="group" aria-label="Filter history by date">' +
          RANGES.map(function (r) {
            const active = r.key === page.range;
            return '<button type="button" class="chip history-range-chip' + (active ? ' is-active' : '') + '" data-range="' + r.key + '" aria-pressed="' + active + '">' +
              '<span>' + U.esc(r.label) + '</span><span class="chip-count">' + counts[r.key] + '</span></button>';
          }).join('') +
        '</div>' +
        '<div class="history-sort-wrap"><label class="sr-only" for="history-sort">Sort history</label>' +
          '<select id="history-sort" class="select select-sm">' + SORTS.map(function (s) { return '<option value="' + s.key + '"' + (s.key === page.sort ? ' selected' : '') + '>' + U.esc(s.label) + '</option>'; }).join('') + '</select>' +
        '</div>' +
      '</div>';

      let summary = '';
      if (total) {
        const avgWpm = U.average(list, function (s) { return Number(s.wpm) || 0; });
        const avgAcc = U.average(list, function (s) { return Number(s.accuracy) || 0; });
        const timeMs = U.sum(list, function (s) { return Number(s.durationMs) || 0; });
        const words = U.sum(list, function (s) { return Number(s.wordsTyped) || 0; });
        summary = '<div class="history-summary" aria-label="Summary for selected period">' +
          '<div class="history-summary-item"><span class="history-summary-icon tone-indigo">' + Icons.get('layers', 17) + '</span><span><small>Sessions</small><strong>' + U.formatNumber(total) + '</strong></span></div>' +
          '<div class="history-summary-item"><span class="history-summary-icon tone-sky">' + Icons.get('gauge', 17) + '</span><span><small>Average WPM</small><strong>' + U.esc(U.formatDecimal(avgWpm, 1)) + '</strong></span></div>' +
          '<div class="history-summary-item"><span class="history-summary-icon tone-emerald">' + Icons.get('target', 17) + '</span><span><small>Average accuracy</small><strong>' + U.esc(U.formatDecimal(avgAcc, 1)) + '%</strong></span></div>' +
          '<div class="history-summary-item"><span class="history-summary-icon tone-amber">' + Icons.get('timer', 17) + '</span><span><small>Active time</small><strong>' + U.esc(U.formatDurationShort(timeMs)) + '</strong></span></div>' +
          '<div class="history-summary-item"><span class="history-summary-icon tone-violet">' + Icons.get('type', 17) + '</span><span><small>Words typed</small><strong>' + U.esc(U.formatNumber(words)) + '</strong></span></div>' +
        '</div>';
      }

      let body;
      if (!total) {
        body = '<div class="card history-empty-card">' + U.emptyState({
          icon: 'calendar', iconSize: 28, tone: 'tone-muted',
          title: 'No sessions in this period',
          text: 'You have ' + page.sessions.length + ' saved ' + U.pluralize(page.sessions.length, 'session') + ' overall, but none fall within “' + RANGES.find(function (r) { return r.key === page.range; }).label + '”.',
          action: '<button type="button" class="btn btn-secondary" data-history-reset>' + Icons.get('refresh', 16) + '<span>Show all time</span></button>'
        }) + '</div>';
      } else {
        body = '<div class="history-cols" aria-hidden="true"><span>Paragraph</span><span>Completed</span><span>WPM</span><span>Accuracy</span><span>Active time</span><span>Mistakes</span><span></span></div>' +
          '<div class="history-list">' + slice.map(rowHtml).join('') + '</div>' + paginationHtml(totalPages, total, startIdx, slice.length);
      }
      els.body.innerHTML = toolbar + summary + body;
      if (scrollTop) {
        const anchor = els.body.querySelector('.history-toolbar');
        if (anchor) {
          const top = anchor.getBoundingClientRect().top + window.pageYOffset - 90;
          window.scrollTo({ top: Math.max(0, top), behavior: U.prefersReducedMotion() ? 'auto' : 'smooth' });
        }
      }
    }

    function rowHtml(s) {
      const exists = !!page.paragraphIds[s.paragraphId];
      const wpm = Number(s.wpm) || 0;
      const acc = Number(s.accuracy) || 0;
      return '<button type="button" class="history-row" data-session-id="' + U.attr(s.id) + '" aria-label="View session details for ' + U.attr(s.paragraphTitle || 'Untitled paragraph') + '">' +
        '<span class="history-cell history-cell-title">' +
          '<span class="history-title">' + U.esc(s.paragraphTitle || 'Untitled paragraph') + '</span>' +
          '<span class="history-meta">' + U.categoryBadge(s.category || 'General English') + U.difficultyBadge(s.difficulty || 'Beginner') +
            (s.mode === 'test' ? '<span class="badge badge-primary">' + Icons.get('timer', 11) + ' Timed test</span>' : '') +
            (s.partial ? '<span class="badge badge-warning">Partial · ' + U.esc(U.formatDecimal(s.completion, 0)) + '%</span>' : '') +
            (!exists ? '<span class="badge badge-neutral">' + Icons.get('info', 11) + ' Paragraph removed</span>' : '') +
          '</span>' +
        '</span>' +
        '<span class="history-cell history-cell-date" data-label="Completed"><strong>' + U.esc(U.formatDate(s.completedAt)) + '</strong><small>' + U.esc(U.formatTime(s.completedAt)) + '</small></span>' +
        '<span class="history-cell history-cell-num" data-label="WPM"><strong class="num-wpm">' + U.esc(U.formatDecimal(wpm, 1)) + '</strong><small>WPM</small></span>' +
        '<span class="history-cell history-cell-num" data-label="Accuracy"><strong class="' + (acc >= 98 ? 'text-success' : acc < 90 ? 'text-error' : '') + '">' + U.esc(U.formatDecimal(acc, 1)) + '%</strong><small>Accuracy</small></span>' +
        '<span class="history-cell history-cell-num" data-label="Active time"><strong>' + U.esc(U.formatTimer(s.durationMs)) + '</strong><small>' + U.esc(U.formatDurationShort(s.durationMs)) + '</small></span>' +
        '<span class="history-cell history-cell-num" data-label="Mistakes"><strong class="' + ((Number(s.mistakes) || 0) > 0 ? 'text-error' : 'text-success') + '">' + U.esc(U.formatNumber(s.mistakes || 0)) + '</strong><small>' + U.esc(U.pluralize(Number(s.mistakes) || 0, 'mistake')) + '</small></span>' +
        '<span class="history-chev">' + Icons.get('chevron-right', 17) + '</span>' +
      '</button>';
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

    function paginationHtml(totalPages, total, startIdx, count) {
      if (totalPages <= 1) {
        return '<p class="history-count-line">Showing all ' + total + ' ' + U.pluralize(total, 'session') + ' in this selection.</p>';
      }
      return '<nav class="pagination history-pagination" aria-label="Practice history pages">' +
        '<button type="button" class="page-btn page-nav" data-history-page="' + (page.currentPage - 1) + '"' + (page.currentPage === 1 ? ' disabled' : '') + ' aria-label="Previous page">' + Icons.get('chevron-left', 16) + '<span>Previous</span></button>' +
        '<div class="page-numbers">' + pageNumbers(page.currentPage, totalPages).map(function (n) {
          if (n === '…') return '<span class="page-ellipsis" aria-hidden="true">…</span>';
          const current = n === page.currentPage;
          return '<button type="button" class="page-btn page-num' + (current ? ' is-active' : '') + '" data-history-page="' + n + '"' + (current ? ' aria-current="page"' : '') + ' aria-label="Page ' + n + '">' + n + '</button>';
        }).join('') + '</div>' +
        '<button type="button" class="page-btn page-nav" data-history-page="' + (page.currentPage + 1) + '"' + (page.currentPage === totalPages ? ' disabled' : '') + ' aria-label="Next page"><span>Next</span>' + Icons.get('chevron-right', 16) + '</button>' +
        '<span class="pagination-total">Showing ' + (startIdx + 1) + '–' + (startIdx + count) + ' of ' + total + ' · Page ' + page.currentPage + ' of ' + totalPages + '</span>' +
      '</nav>';
    }
  }

  App.registerPage('/history', { title: 'Practice History', eyebrow: 'Insights', render: renderHistory });
})();
