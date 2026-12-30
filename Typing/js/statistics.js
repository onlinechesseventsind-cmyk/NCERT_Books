/* Typeora — Statistics: real progress metrics, trend verdict and four SVG charts derived from saved sessions. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, DB = T.DB, Icons = T.Icons, App = T.App, Charts = T.Charts;

  function numTick(v, suffix) {
    const s = suffix || '';
    if (Math.abs(v - Math.round(v)) < 1e-6) return Math.round(v) + s;
    return U.formatDecimal(v, 1) + s;
  }

  function secondsTick(v) {
    const sec = Math.max(0, Math.round(Number(v) || 0));
    if (sec < 60) return sec + 's';
    const m = Math.floor(sec / 60), s = sec % 60;
    return s === 0 ? m + 'm' : m + 'm ' + s + 's';
  }

  function overviewCard(o) {
    return '<article class="overview-card overview-' + o.tone + '" style="--i:' + o.index + '">' +
      '<div class="overview-top"><span class="overview-icon">' + Icons.get(o.icon, 18) + '</span><span class="overview-label">' + U.esc(o.label) + '</span></div>' +
      '<div class="overview-value">' + U.esc(o.value) + (o.unit ? '<small>' + U.esc(o.unit) + '</small>' : '') + '</div>' +
      '<div class="overview-sub">' + U.esc(o.sub) + '</div>' +
    '</article>';
  }

  function computeTrend(chrono) {
    if (chrono.length < 4) {
      return { key: 'insufficient', label: 'Not enough data yet', icon: 'sparkles', title: 'A few more sessions will reveal your trend', desc: 'Complete at least 4 practice sessions and Typeora will compare your earlier sessions with your recent ones to show whether your speed is improving, holding steady or needs a little attention.', remaining: 4 - chrono.length };
    }
    const split = Math.floor(chrono.length / 2);
    const earlier = chrono.slice(0, split);
    const recent = chrono.slice(split);
    const eWpm = U.average(earlier, function (s) { return Number(s.wpm) || 0; });
    const rWpm = U.average(recent, function (s) { return Number(s.wpm) || 0; });
    const eAcc = U.average(earlier, function (s) { return Number(s.accuracy) || 0; });
    const rAcc = U.average(recent, function (s) { return Number(s.accuracy) || 0; });
    const diff = rWpm - eWpm;
    const pct = eWpm > 0 ? (diff / eWpm) * 100 : 0;
    const accDiff = rAcc - eAcc;
    let key, label, icon, title, desc;
    if (pct >= 3) {
      key = 'improving'; label = 'Improving'; icon = 'trending-up';
      title = 'Your speed is trending upward';
      desc = 'Your recent sessions average ' + U.formatDecimal(rWpm, 1) + ' WPM — that is ' + U.formatDecimal(diff, 1) + ' WPM (' + U.formatDecimal(pct, 1) + '%) faster than your earlier sessions. Keep the streak going.';
    } else if (pct <= -3) {
      key = 'declining'; label = 'Needs a reset'; icon = 'trending-down';
      title = 'Your recent pace has dipped a little';
      desc = 'Your recent sessions average ' + U.formatDecimal(rWpm, 1) + ' WPM — ' + U.formatDecimal(Math.abs(diff), 1) + ' WPM slower than your earlier sessions. Try a shorter or easier paragraph, relax your hands and focus on clean accuracy first.';
    } else {
      key = 'steady'; label = 'Holding steady'; icon = 'activity';
      title = 'Your speed is holding steady';
      desc = 'Your recent sessions average ' + U.formatDecimal(rWpm, 1) + ' WPM, within ' + U.formatDecimal(Math.abs(pct), 1) + '% of your earlier average (' + U.formatDecimal(eWpm, 1) + ' WPM). Consistency is a strength — now push for a cleaner accuracy.';
    }
    return {
      key: key, label: label, icon: icon, title: title, desc: desc,
      earlierCount: earlier.length, recentCount: recent.length,
      eWpm: U.round(eWpm, 1), rWpm: U.round(rWpm, 1), eAcc: U.round(eAcc, 1), rAcc: U.round(rAcc, 1),
      diff: U.round(diff, 1), pct: U.round(pct, 1), accDiff: U.round(accDiff, 1)
    };
  }

  function trendHtml(t) {
    if (t.key === 'insufficient') {
      return '<section class="trend-card card trend-insufficient">' +
        '<div class="trend-main"><span class="trend-badge"><span class="trend-badge-dot"></span>' + Icons.get(t.icon, 14) + ' ' + U.esc(t.label) + '</span>' +
        '<h2 class="trend-title">' + U.esc(t.title) + '</h2><p class="trend-desc">' + U.esc(t.desc) + '</p></div>' +
        '<div class="trend-progress-wrap"><span class="trend-progress-label">' + (4 - t.remaining) + ' of 4 sessions needed</span>' +
          '<div class="trend-progress-dots" aria-hidden="true">' + [0, 1, 2, 3].map(function (i) { return '<span class="trend-dot' + (i < 4 - t.remaining ? ' is-filled' : '') + '"></span>'; }).join('') + '</div>' +
          '<span class="trend-progress-note">' + t.remaining + ' more ' + U.pluralize(t.remaining, 'session') + ' to unlock your trend</span></div>' +
      '</section>';
    }
    const dirClass = t.key === 'improving' ? 'up' : t.key === 'declining' ? 'down' : 'flat';
    const accText = (t.accDiff > 0 ? '+' : '') + U.formatDecimal(t.accDiff, 1) + '% accuracy';
    return '<section class="trend-card card trend-' + t.key + '">' +
      '<div class="trend-main">' +
        '<span class="trend-badge"><span class="trend-badge-dot"></span>' + Icons.get(t.icon, 14) + ' ' + U.esc(t.label) + '</span>' +
        '<h2 class="trend-title">' + U.esc(t.title) + '</h2>' +
        '<p class="trend-desc">' + U.esc(t.desc) + '</p>' +
      '</div>' +
      '<div class="trend-compare" aria-label="Earlier versus recent sessions">' +
        '<div class="trend-side"><span class="trend-side-label">Earlier ' + t.earlierCount + ' ' + U.pluralize(t.earlierCount, 'session') + '</span>' +
          '<strong class="trend-side-wpm">' + U.esc(U.formatDecimal(t.eWpm, 1)) + '<small>WPM</small></strong>' +
          '<span class="trend-side-acc">' + Icons.get('target', 12) + U.esc(U.formatDecimal(t.eAcc, 1)) + '% accuracy</span></div>' +
        '<div class="trend-arrow ' + dirClass + '"><span class="trend-delta">' + (t.diff > 0 ? '+' : '') + U.esc(U.formatDecimal(t.diff, 1)) + ' <small>WPM</small></span>' + Icons.get(t.icon, 17) +
          '<span class="trend-delta-acc">' + U.esc(accText) + '</span></div>' +
        '<div class="trend-side is-recent"><span class="trend-side-label">Recent ' + t.recentCount + ' ' + U.pluralize(t.recentCount, 'session') + '</span>' +
          '<strong class="trend-side-wpm">' + U.esc(U.formatDecimal(t.rWpm, 1)) + '<small>WPM</small></strong>' +
          '<span class="trend-side-acc">' + Icons.get('target', 12) + U.esc(U.formatDecimal(t.rAcc, 1)) + '% accuracy</span></div>' +
      '</div>' +
    '</section>';
  }

  function renderStatistics(root) {
    const page = { alive: true, destroy: function () { page.alive = false; if (Charts) Charts.disposeAll(); } };

    return DB.listSessions().then(function (sessions) {
      if (!page.alive) return page;
      const built = build(root, sessions);
      if (built) initCharts(built);
      return page;
    }).catch(function (err) {
      console.error('Could not load statistics', err);
      root.innerHTML = '<div class="card fatal-card"><div class="empty-icon">' + Icons.get('alert-triangle', 28) + '</div><h2 class="empty-title">Statistics could not be loaded</h2><p class="empty-text">' + U.esc(err && err.message ? err.message : 'Please try again.') + '</p><div class="empty-action"><button class="btn btn-primary" type="button" id="stats-retry">Try again</button></div></div>';
      const retry = root.querySelector('#stats-retry');
      if (retry) retry.addEventListener('click', function () { App.navigate(location.hash, { reload: true }); });
      return null;
    });

    function build(host, sessions) {
      const hasAny = sessions.length > 0;
      let html = '<div class="statistics-page">' +
        '<div class="page-head">' +
          '<div class="page-head-main">' +
            '<span class="eyebrow">Insights</span>' +
            '<h1 class="page-head-title">Statistics</h1>' +
            '<p class="page-head-sub">A clear, honest picture of your typing progress. Every number and chart below is calculated live from the practice sessions saved in this browser.</p>' +
          '</div>' +
          '<div class="page-head-actions">' +
            '<a class="btn btn-secondary" href="#/history">' + Icons.get('history', 16) + '<span>View history</span></a>' +
            '<a class="btn btn-primary" href="#/practice">' + Icons.get('play', 16) + '<span>Start practising</span></a>' +
          '</div>' +
        '</div>';

      if (!hasAny) {
        html += '<div class="card stats-empty-card">' + U.emptyState({
          icon: 'chart', iconSize: 32,
          title: 'Your progress story starts with one session',
          text: 'Once you complete practice sessions, this page fills with your personal bests, averages, a progress trend and four charts — speed over time, accuracy over time, daily practice duration and weekly activity. No invented numbers, just your real progress.',
          action: '<a class="btn btn-primary btn-lg" href="#/practice">' + Icons.get('keyboard', 17) + '<span>Start your first session</span></a>' +
            '<a class="btn btn-secondary btn-lg" href="#/add">' + Icons.get('file-plus', 17) + '<span>Add a paragraph</span></a>'
        }) + '</div></div>';
        host.innerHTML = html;
        return null;
      }

      const newestFirst = sessions.slice().sort(function (a, b) { return String(b.completedAt).localeCompare(String(a.completedAt)); });
      const chrono = sessions.slice().sort(function (a, b) { return String(a.completedAt).localeCompare(String(b.completedAt)); });
      const count = sessions.length;
      const completeCount = sessions.filter(function (s) { return !s.partial; }).length;
      const partialCount = count - completeCount;
      const bestWpmSession = sessions.reduce(function (a, b) { return (Number(b.wpm) || 0) > (Number(a.wpm) || 0) ? b : a; }, sessions[0]);
      const bestAccSession = sessions.reduce(function (a, b) { return (Number(b.accuracy) || 0) > (Number(a.accuracy) || 0) ? b : a; }, sessions[0]);
      const avgWpm = U.average(sessions, function (s) { return Number(s.wpm) || 0; });
      const avgAcc = U.average(sessions, function (s) { return Number(s.accuracy) || 0; });
      const totalMs = U.sum(sessions, function (s) { return Number(s.durationMs) || 0; });
      const totalChars = U.sum(sessions, function (s) { return Number(s.typedChars) || 0; });
      const totalWords = U.sum(sessions, function (s) { return Number(s.wordsTyped) || 0; });
      const totalMistakes = U.sum(sessions, function (s) { return Number(s.mistakes) || 0; });

      html += '<div class="overview-grid">' +
        overviewCard({ index: 0, tone: 'amber', icon: 'trophy', label: 'Personal best WPM', value: U.formatDecimal(bestWpmSession.wpm, 1), unit: 'WPM', sub: 'On “' + U.truncate(bestWpmSession.paragraphTitle || 'Untitled', 26) + '”' }) +
        overviewCard({ index: 1, tone: 'indigo', icon: 'gauge', label: 'Average WPM', value: U.formatDecimal(avgWpm, 1), unit: 'WPM', sub: 'Mean across ' + count + ' ' + U.pluralize(count, 'session') }) +
        overviewCard({ index: 2, tone: 'emerald', icon: 'target', label: 'Best accuracy', value: U.formatDecimal(bestAccSession.accuracy, 1) + '%', sub: 'On “' + U.truncate(bestAccSession.paragraphTitle || 'Untitled', 26) + '”' }) +
        overviewCard({ index: 3, tone: 'teal', icon: 'check-circle', label: 'Average accuracy', value: U.formatDecimal(avgAcc, 1) + '%', sub: 'Correct keystrokes per session' }) +
        overviewCard({ index: 4, tone: 'sky', icon: 'clock', label: 'Total practice time', value: U.formatHours(totalMs), unit: 'hours', sub: U.formatDurationShort(totalMs) + ' of active typing' }) +
        overviewCard({ index: 5, tone: 'violet', icon: 'hash', label: 'Total characters', value: U.formatNumber(totalChars), sub: U.formatNumber(totalWords) + ' words · ' + U.formatNumber(totalMistakes) + ' mistakes' }) +
        overviewCard({ index: 6, tone: 'rose', icon: 'check-circle', label: 'Completed sessions', value: U.formatNumber(completeCount), sub: partialCount ? partialCount + ' partial ' + U.pluralize(partialCount, 'attempt') + ' included above' : 'Every saved session went the full distance' }) +
      '</div>';

      const trend = computeTrend(chrono);
      html += trendHtml(trend);

      // WPM over time (latest 20 chronological)
      const wpmSessions = chrono.slice(-20);
      // Accuracy over time (latest 20 chronological)
      const accSessions = chrono.slice(-20);

      // Daily duration, last 14 days
      const today = U.startOfDay(new Date());
      const dailyItems = [];
      let fortnightMs = 0;
      for (let i = 13; i >= 0; i--) {
        const d = U.addDays(today, -i);
        const key = U.localDateKey(d);
        const daySessions = sessions.filter(function (s) { return U.localDateKey(s.completedAt) === key; });
        const ms = U.sum(daySessions, function (s) { return Number(s.durationMs) || 0; });
        fortnightMs += ms;
        const secs = U.round(ms / 1000, 1);
        const mins = U.round(ms / 60000, 2);
        dailyItems.push({
          label: U.formatDayMonth(d), value: secs,
          tooltipTitle: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
          tooltipValue: mins > 0 ? U.formatDurationShort(ms) + ' (' + U.formatDecimal(mins, 1) + ' min)' : '0 min',
          tooltipSub: daySessions.length ? daySessions.length + ' ' + U.pluralize(daySessions.length, 'session') : 'No practice'
        });
      }
      const practicedDays = dailyItems.filter(function (d) { return d.value > 0; }).length;

      // Weekly activity, last 8 weeks (Monday start)
      const thisWeek = U.startOfWeek(today, 1);
      const weeklyItems = [];
      let eightWeekCount = 0;
      for (let w = 7; w >= 0; w--) {
        const ws = U.addDays(thisWeek, -7 * w);
        const we = U.addDays(ws, 7);
        const wsMs = ws.getTime(), weMs = we.getTime();
        const weekSessions = sessions.filter(function (s) { const d = U.toDate(s.completedAt); return d && d.getTime() >= wsMs && d.getTime() < weMs; });
        const ms = U.sum(weekSessions, function (s) { return Number(s.durationMs) || 0; });
        eightWeekCount += weekSessions.length;
        weeklyItems.push({
          label: U.formatDayMonth(ws), value: weekSessions.length,
          tooltipTitle: 'Week of ' + U.formatDate(ws) + (w === 0 ? ' (this week)' : ''),
          tooltipValue: weekSessions.length + ' ' + U.pluralize(weekSessions.length, 'session'),
          tooltipSub: U.formatDurationShort(ms) + ' active · avg ' + U.formatDecimal(U.average(weekSessions, function (s) { return Number(s.wpm) || 0; }), 1) + ' WPM'
        });
      }
      const thisWeekSessions = weeklyItems[weeklyItems.length - 1].value;

      const chartCaption = function (totalCount, shown) {
        return totalCount > shown ? 'Latest ' + shown + ' of ' + totalCount + ' sessions' : totalCount + ' ' + U.pluralize(totalCount, 'session') + ' in chronological order';
      };

      html += '<div class="charts-grid">' +
        '<section class="card card-pad chart-card">' +
          '<div class="chart-card-head"><div><h2 class="card-title">' + Icons.get('activity', 18) + ' WPM over time</h2><p class="card-subtitle">' + U.esc(chartCaption(count, 20)) + (partialCount ? ' · includes partial sessions' : '') + '</p></div>' +
            '<span class="chart-chip chart-chip-indigo">' + Icons.get('gauge', 13) + 'Avg ' + U.esc(U.formatDecimal(avgWpm, 1)) + '</span></div>' +
          '<div id="stat-wpm-chart" class="chart-container"></div>' +
        '</section>' +
        '<section class="card card-pad chart-card">' +
          '<div class="chart-card-head"><div><h2 class="card-title">' + Icons.get('target', 18) + ' Accuracy over time</h2><p class="card-subtitle">' + U.esc(chartCaption(count, 20)) + '</p></div>' +
            '<span class="chart-chip chart-chip-emerald">' + Icons.get('check-circle', 13) + 'Avg ' + U.esc(U.formatDecimal(avgAcc, 1)) + '%</span></div>' +
          '<div id="stat-acc-chart" class="chart-container"></div>' +
        '</section>' +
        '<section class="card card-pad chart-card">' +
          '<div class="chart-card-head"><div><h2 class="card-title">' + Icons.get('timer', 18) + ' Daily practice duration</h2><p class="card-subtitle">Active typing time per day · last 14 days</p></div>' +
            '<span class="chart-chip chart-chip-violet">' + Icons.get('clock', 13) + (fortnightMs > 0 ? U.esc(U.formatDurationShort(fortnightMs)) + ' total' : 'No practice yet') + '</span></div>' +
          '<div id="stat-duration-chart" class="chart-container"></div>' +
          '<p class="chart-footnote">' + Icons.get('info', 13) + ' Practised on <strong>' + practicedDays + ' of 14</strong> days. Pauses are never counted in active time.</p>' +
        '</section>' +
        '<section class="card card-pad chart-card">' +
          '<div class="chart-card-head"><div><h2 class="card-title">' + Icons.get('calendar', 18) + ' Weekly activity</h2><p class="card-subtitle">Sessions completed per week · last 8 weeks</p></div>' +
            '<span class="chart-chip chart-chip-sky">' + Icons.get('flame', 13) + thisWeekSessions + ' this week</span></div>' +
          '<div id="stat-activity-chart" class="chart-container"></div>' +
          '<p class="chart-footnote">' + Icons.get('info', 13) + ' <strong>' + eightWeekCount + ' ' + U.pluralize(eightWeekCount, 'session') + '</strong> in the last 8 weeks · weeks start on Monday.</p>' +
        '</section>' +
      '</div>' +
      '<p class="stats-note">' + Icons.get('shield', 14) + ' All statistics are computed locally from your saved sessions. Clearing your history or deleting all data resets them.</p>' +
      '</div>';

      host.innerHTML = html;

      return { sessions: sessions, chrono: chrono, wpmSessions: wpmSessions, accSessions: accSessions, dailyItems: dailyItems, weeklyItems: weeklyItems, count: count };
    }

    function initCharts(data) {
      if (!Charts) return;
      const wpmEl = root.querySelector('#stat-wpm-chart');
      const accEl = root.querySelector('#stat-acc-chart');
      const durEl = root.querySelector('#stat-duration-chart');
      const actEl = root.querySelector('#stat-activity-chart');
      if (wpmEl) {
        Charts.line(wpmEl, {
          color: '#6366F1', height: 252, seriesName: 'WPM', zeroBased: true, padMax: 6, ticks: 4,
          points: data.wpmSessions.map(function (s) {
            const d = U.toDate(s.completedAt);
            return {
              label: d ? U.formatDayMonth(d) : '', value: Number(s.wpm) || 0,
              tooltipTitle: d ? U.formatDateTime(d) : 'Session',
              tooltipValue: U.formatDecimal(s.wpm, 1) + ' WPM',
              tooltipSub: U.truncate(s.paragraphTitle || 'Untitled paragraph', 34) + ' · ' + U.formatDecimal(s.accuracy, 1) + '% accuracy' + (s.partial ? ' · partial' : '')
            };
          }),
          formatValue: function (v) { return U.formatDecimal(v, 1) + ' WPM'; },
          formatTick: function (v) { return numTick(v, ''); },
          ariaLabel: 'Line chart of words per minute over your practice sessions',
          emptyIcon: 'activity', emptyText: 'No sessions to plot yet.'
        });
      }
      if (accEl) {
        Charts.line(accEl, {
          color: '#10B981', height: 252, seriesName: 'Accuracy', zeroBased: false, clampMin: 0, clampMax: 100, ticks: 4,
          padMin: 1.2, padMax: 1.2,
          points: data.accSessions.map(function (s) {
            const d = U.toDate(s.completedAt);
            return {
              label: d ? U.formatDayMonth(d) : '', value: Number(s.accuracy) || 0,
              tooltipTitle: d ? U.formatDateTime(d) : 'Session',
              tooltipValue: U.formatDecimal(s.accuracy, 1) + '%',
              tooltipSub: U.truncate(s.paragraphTitle || 'Untitled paragraph', 34) + ' · ' + U.formatDecimal(s.wpm, 1) + ' WPM' + (s.partial ? ' · partial' : '')
            };
          }),
          formatValue: function (v) { return U.formatDecimal(v, 1) + '%'; },
          formatTick: function (v) { return numTick(v, '%'); },
          ariaLabel: 'Line chart of typing accuracy over your practice sessions',
          emptyIcon: 'target', emptyText: 'No accuracy data to plot yet.'
        });
      }
      if (durEl) {
        Charts.bar(durEl, {
          color: '#8B5CF6', height: 232, seriesName: 'Practice time', zeroBased: true, ticks: 4,
          items: data.dailyItems, maxXLabels: 7, maxBarWidth: 30,
          formatTick: function (v) { return secondsTick(v); },
          formatValue: function (v) { return secondsTick(v); },
          ariaLabel: 'Bar chart of daily active typing minutes over the last fourteen days',
          emptyIcon: 'timer', emptyText: 'No active typing time recorded in the last 14 days. Complete a session to fill this chart.'
        });
      }
      if (actEl) {
        Charts.bar(actEl, {
          color: '#0EA5E9', height: 232, seriesName: 'Sessions', zeroBased: true, ticks: 4, integer: true,
          items: data.weeklyItems, maxXLabels: 8, maxBarWidth: 44,
          formatTick: function (v) { return String(Math.round(v)); },
          formatValue: function (v) { return Math.round(v) + ' ' + U.pluralize(Math.round(v), 'session'); },
          ariaLabel: 'Bar chart of practice sessions completed per week over the last eight weeks',
          emptyIcon: 'calendar', emptyText: 'No sessions in the last 8 weeks. Complete a session and your weekly activity will appear here.'
        });
      }
    }
  }

  App.registerPage('/statistics', { title: 'Statistics', eyebrow: 'Insights', render: renderStatistics });
})();
