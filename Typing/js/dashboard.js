/* Typeora — Dashboard: real progress from saved sessions, weekly chart, quick start and recent practice. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, DB = T.DB, Icons = T.Icons;
  const App = T.App;

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }
  function longDate() {
    return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function wordCountOf(s) {
    if (s.wordsTyped != null) return Number(s.wordsTyped) || 0;
    return s.partial ? 0 : (Number(s.totalWords) || 0);
  }

  function statCard(opts) {
    return '<article class="stat-card stat-' + opts.tone + '" style="--i:' + opts.index + '">' +
      '<div class="stat-top"><span class="stat-icon">' + Icons.get(opts.icon, 20) + '</span><span class="stat-label">' + U.esc(opts.label) + '</span></div>' +
      '<div class="stat-value">' + U.esc(opts.value) + (opts.unit ? '<small>' + U.esc(opts.unit) + '</small>' : '') + '</div>' +
      '<div class="stat-sub">' + U.esc(opts.sub) + '</div>' +
      '</article>';
  }

  function quickTile(action, icon, title, desc, opts) {
    const o = opts || {};
    const attrs = (o.href ? ' href="' + U.attr(o.href) + '"' : ' type="button" data-action="' + U.attr(action) + '"') + (o.disabled ? ' disabled aria-disabled="true"' : '');
    const tag = o.href ? 'a' : 'button';
    return '<' + tag + ' class="quick-tile quick-' + o.tone + '"' + attrs + '>' +
      '<span class="quick-icon">' + Icons.get(icon, 20) + '</span>' +
      '<span class="quick-copy"><span class="quick-title">' + U.esc(title) + '</span><span class="quick-desc">' + U.esc(desc) + '</span></span>' +
      '<span class="quick-arrow">' + Icons.get(o.href ? 'arrow-right' : 'chevron-right', 17) + '</span>' +
      '</' + tag + '>';
  }

  function pickerFor(root) {
    return T.Practice && typeof T.Practice.openPicker === 'function' ? T.Practice.openPicker : null;
  }

  function render(root, ctx) {
    const page = { alive: true, destroy: function () { page.alive = false; }, onClick: null };

    return Promise.all([DB.listParagraphs(), DB.listSessions(), DB.getSettings()]).then(function (results) {
      if (!page.alive) return page;
      const paragraphs = results[0], sessions = results[1], settings = results[2];
      const name = settings.profileName || 'Local Typist';
      const lastParagraph = settings.lastParagraphId ? paragraphs.find(function (p) { return p.id === settings.lastParagraphId; }) : null;
      const canContinue = !!lastParagraph;
      const canPractice = paragraphs.length > 0;

      const actionsMarkup =
        '<a class="btn btn-secondary" href="#/add">' + Icons.get('plus', 17) + '<span>Add paragraph</span></a>' +
        '<a class="btn btn-soft" href="#/test">' + Icons.get('timer', 16) + '<span>Timed test</span></a>' +
        '<button class="btn btn-primary" type="button" data-action="random"' + (canPractice ? '' : ' disabled') + '>' + Icons.get('play', 16) + '<span>Start practice</span></button>';

      let html = '<div class="dashboard">' +
        '<section class="dash-hero">' +
          '<div class="dash-hero-copy">' +
            '<span class="eyebrow"><span class="eyebrow-dot"></span>' + U.esc(longDate()) + '</span>' +
            '<h1 class="dash-greeting">' + U.esc(greeting()) + ', <span>' + U.esc(name) + '</span></h1>' +
            '<p class="dash-sub">' + (sessions.length
              ? 'Your practice desk is ready. Keep the momentum going — small, focused sessions add up to real speed.'
              : 'A calmer, more personal place to build typing speed and accuracy — using the words you actually want to type.') + '</p>' +
          '</div>' +
          '<div class="dash-hero-actions">' + actionsMarkup + '</div>' +
        '</section>';

      if (sessions.length === 0) {
        /* ---------------- Welcoming empty state for a new user ---------------- */
        html += '<section class="welcome-card">' +
          '<div class="welcome-orb welcome-orb-a"></div><div class="welcome-orb welcome-orb-b"></div>' +
          '<div class="welcome-main">' +
            '<span class="welcome-badge">' + Icons.get('sparkles', 14) + ' Welcome to Typeora</span>' +
            '<h2 class="welcome-title">Your words.<br>Your pace. <em>Real progress.</em></h2>' +
            '<p class="welcome-text">' + (paragraphs.length
              ? 'You have <strong>' + U.esc(U.formatNumber(paragraphs.length)) + ' ' + U.pluralize(paragraphs.length, 'paragraph') + '</strong> ready in your library. Complete your first practice session and this dashboard will come alive with your real speed, accuracy and progress.'
              : 'Add your own paragraphs — study notes, articles, speeches, vocabulary or fiction — then practise them with live, character-by-character feedback. No account needed. Everything stays private in this browser.') + '</p>' +
            '<div class="welcome-actions">' +
              (paragraphs.length
                ? '<button class="btn btn-primary btn-lg" type="button" data-action="random">' + Icons.get('play', 17) + '<span>Start your first session</span></button>' +
                  '<button class="btn btn-secondary btn-lg" type="button" data-action="choose">' + Icons.get('library', 17) + '<span>Choose a paragraph</span></button>' +
                  '<a class="btn btn-soft btn-lg" href="#/test">' + Icons.get('timer', 17) + '<span>Try a timed test</span></a>'
                : '<a class="btn btn-primary btn-lg" href="#/add">' + Icons.get('file-plus', 17) + '<span>Add your first paragraph</span></a>' +
                  '<a class="btn btn-secondary btn-lg" href="#/library">' + Icons.get('library', 17) + '<span>Open my library</span></a>') +
            '</div>' +
            '<div class="welcome-trust"><span>' + Icons.get('shield', 15) + ' Stored locally</span><span>' + Icons.get('zap', 15) + ' Works offline</span><span>' + Icons.get('target', 15) + ' Real-time feedback</span></div>' +
          '</div>' +
          '<div class="welcome-visual" aria-hidden="true">' +
            '<div class="preview-window">' +
              '<div class="preview-bar"><span class="preview-dots"><i></i><i></i><i></i></span><span class="preview-label">Focus mode</span>' + Icons.get('keyboard', 15) + '</div>' +
              '<div class="preview-text"><span class="pv-correct">Great typing</span> <span class="pv-correct">feels</span> <span class="pv-error">efortless</span><span class="pv-correct">,</span> <span class="pv-current">l</span><span class="pv-rest">ike a quiet conversation with your thoughts.</span></div>' +
              '<div class="preview-foot"><span><i></i>Live highlighting</span><span class="pv-keys"><kbd>W</kbd><kbd>P</kbd><kbd>M</kbd></span></div>' +
            '</div>' +
            '<div class="float-chip float-chip-a">' + Icons.get('trending-up', 16) + '<span>Track every session</span></div>' +
            '<div class="float-chip float-chip-b">' + Icons.get('shield', 16) + '<span>100% local &amp; private</span></div>' +
          '</div>' +
        '</section>' +

        '<section class="dash-section">' +
          '<div class="section-heading"><h2>Quick start</h2><span class="text-sm muted">Everything you need is one click away</span></div>' +
          '<div class="quick-grid">' +
            quickTile('random', 'shuffle', 'Start random practice', canPractice ? 'A surprise pick from your library' : 'Add a paragraph first', { tone: 'indigo', disabled: !canPractice }) +
            quickTile('continue', 'rotate', 'Continue last practice', canContinue ? U.truncate(lastParagraph.title, 34) : 'Available after your first session', { tone: 'violet', disabled: !canContinue }) +
            quickTile('choose', 'library', 'Choose a saved paragraph', canPractice ? 'Browse and pick from your library' : 'Your saved paragraphs appear here', { tone: 'sky', disabled: !canPractice }) +
            quickTile('add', 'file-plus', 'Add new paragraph', 'Paste or write something new', { tone: 'emerald', href: '#/add' }) +
          '</div>' +
        '</section>' +

        '<section class="dash-section">' +
          '<div class="section-heading"><h2>How Typeora works</h2><span class="text-sm muted">Three simple steps to faster fingers</span></div>' +
          '<div class="steps-grid">' +
            '<article class="step-card"><span class="step-number">01</span><span class="step-icon step-indigo">' + Icons.get('file-plus', 21) + '</span><h3>Add your paragraphs</h3><p>Paste an article, paste your notes or write from scratch. Organise with categories and difficulty levels.</p></article>' +
            '<article class="step-card"><span class="step-number">02</span><span class="step-icon step-violet">' + Icons.get('keyboard', 21) + '</span><h3>Practise with live feedback</h3><p>Every keystroke is compared instantly. Correct characters turn green, mistakes turn red, and the cursor follows you.</p></article>' +
            '<article class="step-card"><span class="step-number">03</span><span class="step-icon step-emerald">' + Icons.get('chart', 21) + '</span><h3>Watch your progress</h3><p>Real WPM, accuracy, charts and personal bests — calculated only from sessions you actually complete.</p></article>' +
          '</div>' +
        '</section>' +
        '</div>';

        root.innerHTML = html;
        bindEvents(root, page, paragraphs, sessions, settings);
        return page;
      }

      /* ---------------- Returning user dashboard ---------------- */
      const totalSessions = sessions.length;
      const totalWords = U.sum(sessions, wordCountOf);
      const avgWpm = U.average(sessions, function (s) { return Number(s.wpm) || 0; });
      const bestSession = sessions.reduce(function (a, b) { return (Number(b.wpm) || 0) > (Number(a.wpm) || 0) ? b : a; }, sessions[0]);
      const avgAcc = U.average(sessions, function (s) { return Number(s.accuracy) || 0; });
      const totalMs = U.sum(sessions, function (s) { return Number(s.durationMs) || 0; });

      // Last seven days (oldest → today)
      const today = U.startOfDay(new Date());
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = U.addDays(today, -i);
        const key = U.localDateKey(d);
        const daySessions = sessions.filter(function (s) { return U.localDateKey(s.completedAt) === key; });
        days.push({ date: d, key: key, sessions: daySessions });
      }
      const weekSessions = days.reduce(function (acc, d) { return acc.concat(d.sessions); }, []);
      const hasWeek = weekSessions.length > 0;
      const weekAvg = hasWeek ? U.average(weekSessions, function (s) { return Number(s.wpm) || 0; }) : 0;
      const activeDays = days.filter(function (d) { return d.sessions.length > 0; }).length;
      const points = days.map(function (d) {
        const value = d.sessions.length ? U.average(d.sessions, function (s) { return Number(s.wpm) || 0; }) : null;
        return {
          label: U.formatWeekday(d.date),
          value: value,
          tooltipTitle: d.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
          tooltipSub: d.sessions.length ? d.sessions.length + ' ' + U.pluralize(d.sessions.length, 'session') : ''
        };
      });

      let stats = '<section class="stats-grid" aria-label="Your practice statistics">' +
        statCard({ index: 0, tone: 'indigo', icon: 'keyboard', label: 'Total sessions', value: U.formatNumber(totalSessions), sub: hasWeek ? activeDays + ' active ' + U.pluralize(activeDays, 'day') + ' this week' : 'All time' }) +
        statCard({ index: 1, tone: 'sky', icon: 'type', label: 'Words typed', value: U.formatNumber(totalWords), sub: 'Across all practice sessions' }) +
        statCard({ index: 2, tone: 'violet', icon: 'gauge', label: 'Average WPM', value: U.formatDecimal(avgWpm, 1), sub: 'Mean speed per session' }) +
        statCard({ index: 3, tone: 'amber', icon: 'trophy', label: 'Best WPM', value: U.formatDecimal(bestSession.wpm, 1), sub: 'On “' + U.truncate(bestSession.paragraphTitle || 'Untitled', 24) + '”' }) +
        statCard({ index: 4, tone: 'emerald', icon: 'target', label: 'Average accuracy', value: U.formatDecimal(avgAcc, 1), unit: '%', sub: 'Correct keystrokes overall' }) +
        statCard({ index: 5, tone: 'rose', icon: 'timer', label: 'Total practice time', value: U.formatDurationShort(totalMs), sub: 'Active typing time' }) +
        '</section>';

      stats += '<div class="dash-grid">' +
        '<section class="card card-pad dash-chart-card">' +
          '<div class="card-header">' +
            '<div><h2 class="card-title">' + Icons.get('chart', 18) + ' Weekly performance</h2><p class="card-subtitle">Average typing speed per day · last 7 days</p></div>' +
            (hasWeek
              ? '<div class="chart-summary"><span class="chart-summary-value">' + U.esc(U.formatDecimal(weekAvg, 1)) + '</span><span class="chart-summary-label">WPM weekly avg</span></div>'
              : '<span class="badge badge-neutral">No sessions this week</span>') +
          '</div>' +
          '<div id="weekly-chart" class="chart-container"></div>' +
        '</section>' +
        '<section class="card card-pad quick-panel">' +
          '<div class="card-header"><div><h2 class="card-title">' + Icons.get('zap', 18) + ' Quick start</h2><p class="card-subtitle">Pick up where you left off</p></div></div>' +
          '<div class="quick-list">' +
            quickTile('random', 'shuffle', 'Start random practice', 'A surprise from your library', { tone: 'indigo' }) +
            quickTile('continue', 'rotate', 'Continue last practice', canContinue ? U.truncate(lastParagraph.title, 30) : 'No recent paragraph', { tone: 'violet', disabled: !canContinue }) +
            quickTile('choose', 'library', 'Choose a saved paragraph', U.formatNumber(paragraphs.length) + ' ' + U.pluralize(paragraphs.length, 'paragraph') + ' in your library', { tone: 'sky' }) +
            quickTile('add', 'file-plus', 'Add new paragraph', 'Grow your personal library', { tone: 'emerald', href: '#/add' }) +
            quickTile('timed-test', 'timer', 'Take a timed test', 'Race the clock on one passage', { tone: 'amber', href: '#/test' }) +
          '</div>' +
        '</section>' +
      '</div>';

      const recent = sessions.slice(0, 5);
      stats += '<section class="card recent-card">' +
        '<div class="recent-head">' +
          '<div><h2 class="card-title">' + Icons.get('history', 18) + ' Recent practice</h2><p class="card-subtitle">Your latest ' + Math.min(5, totalSessions) + ' ' + U.pluralize(Math.min(5, totalSessions), 'session') + '</p></div>' +
          '<a class="link-btn" href="#/history">View all ' + Icons.get('arrow-right', 14) + '</a>' +
        '</div>' +
        '<div class="recent-cols" aria-hidden="true"><span>Paragraph</span><span>Date</span><span>WPM</span><span>Accuracy</span><span>Time</span><span></span></div>' +
        '<div class="recent-list">' +
          recent.map(function (s) {
            return '<button type="button" class="recent-row" data-session-id="' + U.attr(s.id) + '" aria-label="View details for ' + U.attr(s.paragraphTitle || 'Untitled paragraph') + '">' +
              '<span class="recent-title-cell"><span class="recent-title">' + U.esc(s.paragraphTitle || 'Untitled paragraph') + '</span>' +
                '<span class="recent-meta">' + U.categoryBadge(s.category || 'General English') +
                  (s.mode === 'test' ? '<span class="badge badge-primary">' + Icons.get('timer', 11) + ' Timed test</span>' : '') +
                  (s.partial ? '<span class="badge badge-warning">Partial</span>' : '') + '</span></span>' +
              '<span class="recent-date">' + U.esc(U.formatDateTime(s.completedAt)) + '</span>' +
              '<span class="recent-metric"><span class="cell-label">WPM</span><strong>' + U.esc(U.formatDecimal(s.wpm, 1)) + '</strong></span>' +
              '<span class="recent-metric"><span class="cell-label">Accuracy</span><strong>' + U.esc(U.formatDecimal(s.accuracy, 1)) + '%</strong></span>' +
              '<span class="recent-metric"><span class="cell-label">Time</span><strong>' + U.esc(U.formatTimer(s.durationMs)) + '</strong></span>' +
              '<span class="recent-chev">' + Icons.get('chevron-right', 17) + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</section>';

      html += stats + '</div>';
      root.innerHTML = html;

      const chartEl = root.querySelector('#weekly-chart');
      if (chartEl && T.Charts) {
        T.Charts.line(chartEl, {
          points: points, color: '#6366F1', height: 264, seriesName: 'Average WPM', zeroBased: true,
          padMax: 6, ticks: 4, formatValue: function (v) { return U.formatDecimal(v, 1) + ' WPM'; },
          formatTick: function (v) { return String(Math.round(v)); },
          ariaLabel: 'Weekly average typing speed over the last seven days',
          emptyIcon: 'chart', emptyText: 'No practice sessions in the last 7 days. Complete a session to see your speed trend here.'
        });
      }

      bindEvents(root, page, paragraphs, sessions, settings);
      return page;
    });
  }

  function bindEvents(root, page, paragraphs, sessions, settings) {
    page.onClick = function (e) {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl && !actionEl.disabled) {
        const action = actionEl.getAttribute('data-action');
        if (action === 'random') {
          const pick = U.pickRandomParagraph(paragraphs, settings);
          if (!pick) { App.toast('Add a paragraph first, then start practising.', 'info'); App.navigate('/add'); return; }
          App.navigate('/practice?p=' + encodeURIComponent(pick.id));
          return;
        }
        if (action === 'continue') {
          let target = settings.lastParagraphId ? paragraphs.find(function (p) { return p.id === settings.lastParagraphId; }) : null;
          if (!target && sessions.length) {
            const lastSession = sessions[0];
            target = paragraphs.find(function (p) { return p.id === lastSession.paragraphId; });
          }
          if (!target) { App.toast('That paragraph is no longer in your library. Choose another one to continue.', 'warning'); return; }
          App.navigate('/practice?p=' + encodeURIComponent(target.id));
          return;
        }
        if (action === 'choose') {
          const picker = pickerFor(root);
          if (picker) picker({ onSelect: function (p) { App.navigate('/practice?p=' + encodeURIComponent(p.id)); } });
          return;
        }
      }
      const row = e.target.closest('[data-session-id]');
      if (row) {
        const s = sessions.find(function (x) { return x.id === row.getAttribute('data-session-id'); });
        if (s) App.showSessionDetail(s);
      }
    };
    root.addEventListener('click', page.onClick);
    page.destroy = function () {
      page.alive = false;
      if (page.onClick) root.removeEventListener('click', page.onClick);
    };
  }

  App.registerPage('/dashboard', { title: 'Dashboard', eyebrow: 'Workspace', render: render });
})();
