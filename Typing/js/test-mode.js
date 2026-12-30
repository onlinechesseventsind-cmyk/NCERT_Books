/* Typeora — Timed Test mode: countdown, scrollable passage, free typing area, grading and saved results. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, DB = T.DB, Icons = T.Icons, App = T.App;

  const DURATIONS = [1, 5, 10, 15, 20, 30, 45, 60];
  const DEFAULT_DURATION = 15;

  function durationLabel(min) {
    return min === 1 ? '1 minute' : min + ' minutes';
  }

  function formatTimeLeft(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + 'm ' + s + 's';
  }

  function clockAria(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return 'Time left: ' + m + ' ' + U.pluralize(m, 'minute') + ' and ' + s + ' ' + U.pluralize(s, 'second');
  }

  function normalizeText(value) {
    return U.normalizeParagraphText(value);
  }

  function allowedDuration(value) {
    const n = Number(value);
    return DURATIONS.indexOf(n) >= 0 ? n : DEFAULT_DURATION;
  }

  /** Compare the typed text against the source passage, position by position. */
  function grade(source, typed) {
    const sourceText = String(source || '');
    const typedText = String(typed || '');
    const compared = Math.min(typedText.length, sourceText.length);
    let correct = 0;
    for (let i = 0; i < compared; i++) {
      if (typedText.charAt(i) === sourceText.charAt(i)) correct++;
    }
    const typedChars = typedText.length;
    const correctChars = correct;
    const incorrectChars = Math.max(0, typedChars - correctChars);
    const missingChars = Math.max(0, sourceText.length - typedChars);
    const extraChars = Math.max(0, typedChars - sourceText.length);
    const accuracy = typedChars ? (correctChars / typedChars) * 100 : 100;
    const completion = sourceText.length ? U.clamp((typedChars / sourceText.length) * 100, 0, 100) : 100;
    return {
      typedChars: typedChars,
      correctChars: correctChars,
      incorrectChars: incorrectChars,
      missingChars: missingChars,
      extraChars: extraChars,
      accuracy: accuracy,
      completion: completion,
      done: sourceText.length > 0 && typedChars >= sourceText.length
    };
  }

  function passageHtml(text) {
    return U.esc(text).replace(/\n/g, '<br>');
  }

  function durationOptions(selected) {
    return DURATIONS.map(function (min) {
      return '<option value="' + min + '"' + (min === selected ? ' selected' : '') + '>' + (min === 1 ? '1 min' : min + ' min') + '</option>';
    }).join('');
  }

  function metric(label, value, unit, icon, tone) {
    return '<div class="result-metric result-metric-' + (tone || 'indigo') + ' test-result-metric">' +
      '<span class="result-metric-icon">' + Icons.get(icon, 17) + '</span>' +
      '<span class="result-metric-copy"><span class="result-metric-label">' + U.esc(label) + '</span>' +
      '<strong class="result-metric-value">' + value + (unit ? '<small>' + U.esc(unit) + '</small>' : '') + '</strong></span>' +
    '</div>';
  }

  /* ====================================================================== */
  /* HTML                                                                   */
  /* ====================================================================== */
  function pageHtml(data) {
    const p = data.paragraph;
    const words = U.countWords(data.text);
    const chars = data.text.length;
    return '<div class="test-page">' +
      '<header class="test-top">' +
        '<div class="exam-top-left">' +
          '<button type="button" class="exam-topbtn test-topbtn" data-action="exit">' + Icons.get('arrow-left', 15) + '<span>Exit</span></button>' +
          '<button type="button" class="exam-topbtn test-topbtn" data-action="change-passage">' + Icons.get('shuffle', 15) + '<span>Change passage</span></button>' +
          '<label class="test-duration" for="test-duration"><span class="test-duration-label">Test length</span>' +
            '<select id="test-duration" class="exam-select" aria-label="Timed test length">' + durationOptions(data.durationMin) + '</select>' +
          '</label>' +
        '</div>' +
        '<div class="exam-top-right">' +
          '<span class="exam-timer-label">Time Left:</span>' +
          '<strong class="test-clock exam-timer" id="test-clock" role="timer" aria-label="' + U.attr(clockAria(data.durationMs)) + '">' + U.esc(formatTimeLeft(data.durationMs)) + '</strong>' +
        '</div>' +
        '<span class="test-clock-status sr-only" id="test-clock-status" aria-live="polite">Ready — the clock starts when you type</span>' +
      '</header>' +
      '<section class="test-card" id="test-card" aria-label="Timed typing test">' +
        '<div class="page-head test-page-head sr-only">' +
          '<div class="page-head-main">' +
            '<span class="eyebrow">' + Icons.get('timer', 14) + ' Timed test</span>' +
            '<h1 class="page-head-title">Timed Typing Test</h1>' +
            '<p class="page-head-sub">Read the passage, then retype it in the box below. The countdown starts with your first keystroke — submit before it runs out for a graded result.</p>' +
          '</div>' +
        '</div>' +
        '<div class="test-toolbar sr-only">' +
          '<div class="test-toolbar-main">' +
            '<span class="test-title">' + U.esc(p.title) + '</span>' +
            '<div class="test-badges">' +
              U.categoryBadge(p.category) + U.difficultyBadge(p.difficulty) +
              '<span class="meta-pill">' + Icons.get('type', 13) + U.esc(U.formatNumber(words)) + ' ' + U.pluralize(words, 'word') + '</span>' +
              '<span class="meta-pill">' + Icons.get('hash', 13) + U.esc(U.formatNumber(chars)) + ' chars</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="test-passage-wrap">' +
          '<div class="test-passage-head sr-only">' +
            '<span class="test-passage-label">' + Icons.get('book-open', 14) + ' Passage</span>' +
            '<span class="test-passage-hint">Scroll to read the full text</span>' +
          '</div>' +
          '<div class="test-passage" id="test-passage" tabindex="0" role="region" aria-label="Test passage: ' + U.attr(p.title) + '">' +
            '<p class="test-passage-text">' + passageHtml(data.text) + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="test-input-wrap">' +
          '<div class="test-input-head sr-only">' +
            '<span class="test-input-label">' + Icons.get('keyboard', 14) + ' Your typing</span>' +
          '</div>' +
          '<div class="test-live" aria-label="Live test statistics">' +
            '<div class="test-live-item is-accent"><span class="test-live-label">WPM</span><strong class="test-live-value" id="test-wpm">0.0</strong></div>' +
            '<div class="test-live-item"><span class="test-live-label">Accuracy</span><strong class="test-live-value" id="test-acc">100.0%</strong></div>' +
            '<div class="test-live-item"><span class="test-live-label">Progress</span><strong class="test-live-value" id="test-progress-value">0%</strong></div>' +
            '<div class="test-live-item"><span class="test-live-label">Chars</span><strong class="test-live-value" id="test-chars">0 / ' + U.esc(U.formatNumber(chars)) + '</strong></div>' +
          '</div>' +
          '<div class="progress-track test-progress" id="test-progress" role="progressbar" aria-label="Test progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
            '<span class="progress-fill" id="test-progress-fill"></span>' +
          '</div>' +
          '<textarea id="test-input" class="test-input" placeholder="Start typing..." maxlength="' + chars + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="enter" aria-label="Type the passage here" aria-describedby="test-foot-hint"></textarea>' +
          '<div class="test-actions">' +
            '<button type="button" class="btn btn-secondary" data-action="restart">' + Icons.get('rotate', 16) + '<span>Restart</span></button>' +
            '<button type="button" class="btn btn-primary" data-action="submit">' + Icons.get('flag', 16) + '<span>Submit Test</span></button>' +
          '</div>' +
          '<div class="test-foot">' +
            '<span class="test-foot-hint" id="test-foot-hint">' + Icons.get('info', 14) + '<span>The clock starts on your first keystroke. Pasting is disabled during a timed test.</span></span>' +
            '<span class="test-foot-meta" id="test-foot-meta">0 / ' + U.esc(U.formatNumber(chars)) + ' characters</span>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="result-root" id="test-result" hidden aria-live="polite"></section>' +
    '</div>';
  }

  function resultHtml(data) {
    const s = data.session, cmp = data.comparison, saved = data.saved, saveError = data.saveError, reason = data.reason;
    const isBest = cmp.hasPrevious && cmp.deltaWpm > 0;
    const timedOut = reason === 'timeout';
    const elapsedMinutes = Math.max(1000, Number(s.durationMs) || 0) / 60000;
    const grossWpm = ((Number(s.typedChars) || 0) / 5) / elapsedMinutes;
    const netWpm = Number(s.wpm) || 0;
    const missingChars = Math.max(0, (Number(s.totalChars) || 0) - (Number(s.typedChars) || 0));
    const extraChars = Math.max(0, (Number(s.typedChars) || 0) - (Number(s.totalChars) || 0));
    const headline = timedOut ? 'Time\u2019s up \u2014 test submitted' : (s.partial ? 'Test submitted early' : 'Test complete');
    const kicker = timedOut ? 'Clock reached zero' : (isBest ? 'New personal best' : (s.partial ? 'Partial timed test' : 'Timed test complete'));

    let compareHtml;
    if (cmp.hasPrevious) {
      const delta = cmp.deltaWpm;
      const dir = delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
      const pill = dir === 'up' ? '+' + U.formatDecimal(delta, 1) + ' WPM' : dir === 'down' ? U.formatDecimal(delta, 1) + ' WPM' : 'Matched';
      const title = dir === 'up' ? 'You beat your previous test best' : dir === 'down' ? 'A little below your best \u2014 still valuable practice' : 'You matched your previous test best';
      const note = dir === 'up'
        ? 'Your speed on this passage improved by ' + U.formatDecimal(Math.abs(delta), 1) + ' WPM. That is ' + U.formatDecimal(cmp.prevBestWpm > 0 ? (delta / cmp.prevBestWpm) * 100 : 0, 1) + '% faster than before.'
        : dir === 'down'
          ? 'Your previous test best on this passage is ' + U.formatDecimal(Math.abs(delta), 1) + ' WPM faster. Accuracy and consistency matter just as much \u2014 keep going.'
          : 'Exactly the same speed as your previous test best. Try pushing for a cleaner accuracy next time.';
      const accDelta = cmp.deltaAcc;
      const accNote = accDelta > 0 ? '+' + U.formatDecimal(accDelta, 1) + '% accuracy' : accDelta < 0 ? U.formatDecimal(accDelta, 1) + '% accuracy' : 'Accuracy matched';
      compareHtml = '<div class="compare-head">' +
          '<div><h2 class="card-title">' + Icons.get('trophy', 18) + ' Previous test best</h2><p class="card-subtitle">' + U.esc(title) + '</p></div>' +
          '<span class="compare-delta ' + dir + '">' + Icons.get(dir === 'up' ? 'trending-up' : dir === 'down' ? 'trending-down' : 'minus', 15) + '<span>' + U.esc(pill) + '</span></span>' +
        '</div>' +
        '<div class="compare-bars">' +
          '<div class="compare-row"><span class="compare-label">Previous best</span><div class="compare-bar"><span style="width:' + U.clamp(cmp.prevBestWpm > 0 ? (cmp.prevBestWpm / Math.max(cmp.prevBestWpm, s.wpm, 1)) * 100 : 0, 0, 100) + '%"></span></div><strong>' + U.esc(U.formatDecimal(cmp.prevBestWpm, 1)) + ' <small>WPM</small></strong></div>' +
          '<div class="compare-row is-current"><span class="compare-label">This test</span><div class="compare-bar"><span style="width:' + U.clamp((s.wpm / Math.max(cmp.prevBestWpm, s.wpm, 1)) * 100, 0, 100) + '%"></span></div><strong>' + U.esc(U.formatDecimal(s.wpm, 1)) + ' <small>WPM</small></strong></div>' +
        '</div>' +
        '<div class="compare-foot"><span>' + Icons.get('target', 14) + ' Previous best accuracy: <strong>' + U.esc(U.formatDecimal(cmp.prevBestAcc, 1)) + '%</strong></span><span class="' + (accDelta > 0 ? 'text-success' : accDelta < 0 ? 'text-error' : '') + '">' + U.esc(accNote) + '</span></div>' +
        '<p class="compare-note">' + U.esc(note) + '</p>';
    } else {
      compareHtml = '<div class="compare-first">' +
          '<span class="compare-first-icon">' + Icons.get('target', 24) + '</span>' +
          '<div><h2 class="card-title">First timed test on this passage</h2>' +
          '<p class="card-subtitle">Your baseline is <strong>' + U.esc(U.formatDecimal(s.wpm, 1)) + ' WPM</strong> at <strong>' + U.esc(U.formatDecimal(s.accuracy, 1)) + '% accuracy</strong>. Take the test again to see if you can beat it.</p></div>' +
        '</div>';
    }

    const saveBanner = saveError
      ? '<div class="result-save-error" role="alert"><span class="result-save-error-icon">' + Icons.get('alert-triangle', 19) + '</span><div class="result-save-error-copy"><strong>Your test could not be saved</strong><span>' + U.esc(saveError) + ' Your results are shown below, but they are not in your history yet.</span></div><button type="button" class="btn btn-secondary btn-sm" data-action="retry-save">' + Icons.get('refresh', 14) + '<span>Retry save</span></button></div>'
      : '';

    return '<div class="result-screen">' +
      saveBanner +
      '<section class="result-hero card">' +
        '<div class="result-hero-copy">' +
          '<span class="result-kicker">' + Icons.get(timedOut ? 'clock' : 'sparkles', 14) + ' ' + U.esc(kicker) + '</span>' +
          '<h1 class="result-title">' + U.esc(headline) + '</h1>' +
          '<p class="result-sub">' + U.esc(s.paragraphTitle) + ' \u00b7 ' + U.esc(U.formatDateTime(s.completedAt)) + '</p>' +
          '<div class="result-badge-row">' +
            U.categoryBadge(s.category) + U.difficultyBadge(s.difficulty) +
            '<span class="badge badge-primary">' + Icons.get('timer', 13) + ' Timed test</span>' +
            (isBest ? '<span class="badge badge-best">' + Icons.get('trophy', 13) + ' New best</span>' : '') +
            (s.partial ? '<span class="badge badge-warning">' + U.esc(U.formatDecimal(s.completion, 0)) + '% completed</span>' : '<span class="badge badge-success">' + Icons.get('check-circle', 13) + ' Full passage</span>') +
            (cmp.hasPrevious ? '<span class="badge badge-neutral">' + Icons.get('flame', 13) + ' ' + (U.formatDecimal(s.wpm - cmp.prevBestWpm, 1) > 0 ? '+' : '') + U.esc(U.formatDecimal(s.wpm - cmp.prevBestWpm, 1)) + ' WPM vs best</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="result-hero-score">' +
          '<span class="result-score-label">Net words per minute</span>' +
          '<strong class="result-score-value">' + U.esc(U.formatDecimal(netWpm, 1)) + '</strong>' +
          '<span class="result-score-unit">WPM</span>' +
        '</div>' +
      '</section>' +
      '<div class="result-summary-line">' +
        '<span>' + Icons.get('check-circle', 15) + ' <strong>' + U.esc(U.formatDecimal(s.accuracy, 1)) + '%</strong> accuracy</span>' +
        '<span>' + Icons.get('trending-up', 15) + ' <strong>' + U.esc(U.formatDecimal(grossWpm, 1)) + '</strong> gross WPM</span>' +
        '<span>' + Icons.get('clock', 15) + ' <strong>' + U.esc(U.formatTimer(s.durationMs)) + '</strong> on the clock</span>' +
        '<span>' + Icons.get('zap', 15) + ' <strong>' + U.esc(U.formatNumber(s.cpm)) + '</strong> CPM</span>' +
        '<span>' + Icons.get('hash', 15) + ' <strong>' + U.esc(U.formatNumber(s.typedChars)) + '</strong> of ' + U.esc(U.formatNumber(s.totalChars)) + ' characters</span>' +
      '</div>' +
      '<div class="result-metrics">' +
        metric('Gross WPM', U.esc(U.formatDecimal(grossWpm, 1)), 'WPM', 'trending-up', 'sky') +
        metric('Net WPM', U.esc(U.formatDecimal(netWpm, 1)), 'WPM', 'zap', 'indigo') +
        metric('Accuracy', U.esc(U.formatDecimal(s.accuracy, 1)), '%', 'target', 'emerald') +
        metric('Time taken', U.esc(U.formatTimer(s.durationMs)), '', 'timer', 'amber') +
        metric('Characters per minute', U.esc(U.formatNumber(s.cpm)), 'CPM', 'activity', 'sky') +
        metric('Completion', U.esc(U.formatDecimal(s.completion, 1)), '%', 'gauge', 'violet') +
        metric('Correct characters', U.esc(U.formatNumber(s.correctChars)), '', 'check-circle', 'emerald') +
        metric('Incorrect characters', U.esc(U.formatNumber(s.incorrectChars)), '', 'alert-circle', (s.incorrectChars > 0 ? 'rose' : 'slate')) +
        metric('Missing characters', U.esc(U.formatNumber(missingChars)), '', 'minus', (missingChars > 0 ? 'amber' : 'slate')) +
        metric('Extra characters', U.esc(U.formatNumber(extraChars)), '', 'plus', (extraChars > 0 ? 'rose' : 'slate')) +
        metric('Total typed', U.esc(U.formatNumber(s.typedChars)), 'chars', 'keyboard', 'indigo') +
        metric('Test length', U.esc(U.formatTimer(s.timeLimitMs || 0)), '', 'clock', 'slate') +
      '</div>' +
      '<section class="result-compare card">' + compareHtml + '</section>' +
      '<div class="result-actions">' +
        '<button type="button" class="btn btn-primary btn-lg" data-action="again">' + Icons.get('rotate', 17) + '<span>Try Again</span></button>' +
        '<button type="button" class="btn btn-secondary btn-lg" data-action="new-passage">' + Icons.get('shuffle', 17) + '<span>New Passage</span></button>' +
        '<button type="button" class="btn btn-secondary btn-lg" data-action="details">' + Icons.get('activity', 17) + '<span>View Detailed Results</span></button>' +
        '<a class="btn btn-ghost btn-lg" href="#/dashboard">' + Icons.get('layout-dashboard', 17) + '<span>Back to Dashboard</span></a>' +
      '</div>' +
      '<p class="result-saved-note">' + (saved
        ? Icons.get('shield', 14) + '<span>Saved to your local practice history as a timed test. ' + (timedOut ? 'The clock reached zero and your test was submitted automatically.' : 'Only the time you spent on the clock is counted.') + '</span>'
        : Icons.get('info', 14) + '<span>This test has not been saved to your history yet.</span>') + '</p>' +
    '</div>';
  }

  /* ====================================================================== */
  /* Page                                                                   */
  /* ====================================================================== */
  function renderTest(root, ctx) {
    let phase = 'loading';
    let paragraphs = [], settings = Object.assign({}, DB.DEFAULT_SETTINGS), knownSessions = [];
    let paragraph = null, text = '', durationMin = DEFAULT_DURATION, durationMs = DEFAULT_DURATION * 60000;
    let startedAtMs = 0, endAtMs = 0, remainingMs = durationMs;
    let tickerId = null, lastClockSec = -1, warned = {};
    let els = null, pageEl = null;
    let session = null, pendingSession = null, currentComparison = null;
    let currentSaved = false, currentSaveError = '', currentReason = '', saving = false;
    let confirming = false, lastPasteNotice = 0;

    const page = { alive: true, phase: function () { return phase; } };

    page.destroy = function () {
      page.alive = false;
      stopTicker();
      document.body.classList.remove('test-focus');
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', page.beforeUnload);
      if (els) {
        if (page.onRootClick) root.removeEventListener('click', page.onRootClick);
        if (page.onInput) els.input.removeEventListener('input', page.onInput);
        if (page.onPaste) els.input.removeEventListener('paste', page.onPaste);
        if (page.onDrop) els.input.removeEventListener('drop', page.onDrop);
        if (page.onKeydown) els.input.removeEventListener('keydown', page.onKeydown);
        if (page.onChange) els.duration.removeEventListener('change', page.onChange);
      }
    };

    page.beforeUnload = function (e) {
      if (phase === 'running' && els && els.input.value.trim()) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };

    page.canLeave = async function () {
      if (phase !== 'running' || !els || !els.input.value.trim()) return true;
      stopTicker();
      remainingMs = Math.max(0, endAtMs - Date.now());
      const typedChars = els.input.value.length;
      const ok = await App.confirm({
        title: 'Leave this timed test?',
        message: 'Your test is still running — you have typed <strong>' + U.formatNumber(typedChars) + ' of ' + U.formatNumber(text.length) + '</strong> characters with <strong>' + U.esc(formatTimeLeft(remainingMs)) + '</strong> left. If you leave now, this attempt will not be graded or saved.',
        note: 'Choose “Keep Testing” to stay, or submit the test first to keep your result.',
        confirmText: 'Leave Test', cancelText: 'Keep Testing', danger: true, icon: 'logout'
      });
      if (!page.alive) return true;
      if (!ok) {
        endAtMs = Date.now() + remainingMs;
        startTicker();
        setStatus(remainingMs > 0 ? 'Clock running — keep typing' : 'Time\u2019s up', remainingMs <= 60000 ? 'critical' : '');
        refocusAfterModal();
        return false;
      }
      return true;
    };

    page.onSettingsChange = function (next) {
      if (!page.alive) return;
      settings = next || settings;
      if (phase !== 'ready' || !els) return;
      const nextDuration = allowedDuration(settings.testDuration);
      if (nextDuration === durationMin) return;
      durationMin = nextDuration;
      durationMs = durationMin * 60000;
      remainingMs = durationMs;
      lastClockSec = -1;
      els.duration.value = String(durationMin);
      updateClock(remainingMs);
      updateLive();
    };

    /* ---------------- Data + initial render ---------------- */
    Promise.all([DB.listParagraphs(), DB.getSettings(), DB.listSessions()]).then(function (res) {
      if (!page.alive) return page;
      paragraphs = res[0] || [];
      settings = res[1] || settings;
      knownSessions = res[2] || [];
      durationMin = allowedDuration(settings.testDuration);
      durationMs = durationMin * 60000;
      remainingMs = durationMs;

      const wantedId = ctx && ctx.params ? ctx.params.get('p') : null;
      paragraph = wantedId ? paragraphs.find(function (p) { return p.id === wantedId; }) : null;
      if (!paragraph) paragraph = U.pickRandomParagraph(paragraphs, settings);

      if (!paragraph) {
        renderEmpty('Your library is empty', 'Add a paragraph first, then come back to take a timed test against it.');
        return page;
      }

      text = normalizeText(paragraph.content);
      if (!text) {
        const fallback = paragraphs.find(function (p) { return p.id !== paragraph.id && normalizeText(p.content).length; });
        if (fallback) {
          paragraph = fallback;
          text = normalizeText(paragraph.content);
        }
      }
      if (!text) {
        renderEmpty('This passage has no text', 'Open the paragraph in your library and add some text, or choose another passage.');
        return page;
      }

      root.innerHTML = pageHtml({ paragraph: paragraph, text: text, durationMin: durationMin, durationMs: durationMs });
      document.body.classList.add('test-focus');
      pageEl = root.querySelector('.test-page');
      collectEls();
      bindEvents();
      phase = 'ready';
      updateClock(remainingMs);
      updateLive();
      updateControls();
      setTimeout(function () { if (page.alive && phase === 'ready') focusInput(); }, 70);
      return page;
    }).catch(function (err) {
      if (!page.alive) return page;
      console.error('Could not prepare timed test', err);
      renderEmpty('The test could not be prepared', (err && err.message ? err.message : 'Please try again.'), true);
      return page;
    });

    function renderEmpty(title, message, isError) {
      phase = 'empty';
      document.body.classList.remove('test-focus');
      root.innerHTML = '<div class="test-page"><section class="card card-pad test-empty">' +
        U.emptyState({
          icon: isError ? 'alert-triangle' : 'timer',
          title: title,
          text: message,
          action: '<a class="btn btn-primary" href="#/add">' + Icons.get('file-plus', 16) + '<span>Add a paragraph</span></a>' +
            '<a class="btn btn-secondary" href="#/library">' + Icons.get('library', 16) + '<span>Open library</span></a>'
        }) +
      '</section></div>';
    }

    function collectEls() {
      els = {
        card: root.querySelector('#test-card'),
        resultRoot: root.querySelector('#test-result'),
        clock: root.querySelector('#test-clock'),
        status: root.querySelector('#test-clock-status'),
        passage: root.querySelector('#test-passage'),
        input: root.querySelector('#test-input'),
        duration: root.querySelector('#test-duration'),
        wpm: root.querySelector('#test-wpm'),
        acc: root.querySelector('#test-acc'),
        chars: root.querySelector('#test-chars'),
        progressValue: root.querySelector('#test-progress-value'),
        progressTrack: root.querySelector('#test-progress'),
        progressFill: root.querySelector('#test-progress-fill'),
        footMeta: root.querySelector('#test-foot-meta'),
        changeBtn: root.querySelector('[data-action="change-passage"]'),
        restartBtn: root.querySelector('[data-action="restart"]'),
        submitBtn: root.querySelector('[data-action="submit"]')
      };
    }

    function bindEvents() {
      page.onRootClick = onRootClick;
      root.addEventListener('click', page.onRootClick);

      page.onInput = onInput;
      els.input.addEventListener('input', page.onInput);

      page.onPaste = function (e) {
        e.preventDefault();
        notifyPasteBlocked();
      };
      els.input.addEventListener('paste', page.onPaste);

      page.onDrop = function (e) {
        e.preventDefault();
        notifyPasteBlocked();
      };
      els.input.addEventListener('drop', page.onDrop);

      page.onKeydown = function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          submitFlow();
        }
      };
      els.input.addEventListener('keydown', page.onKeydown);

      page.onChange = function (e) {
        if (e.target === els.duration) changeDuration();
      };
      els.duration.addEventListener('change', page.onChange);

      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('beforeunload', page.beforeUnload);
    }

    function focusInput() {
      if (!els || !page.alive || !els.input || els.input.disabled) return;
      if (els.input.isConnected === false) return;
      try { els.input.focus({ preventScroll: true }); } catch (e) { try { els.input.focus(); } catch (err) { /* ignore */ } }
    }

    // A closing modal restores focus to whatever opened it (after its 170ms close animation),
    // so re-focus the typing area once the dialog has fully gone.
    function refocusAfterModal() {
      focusInput();
      setTimeout(function () {
        if (page.alive && phase !== 'submitting' && phase !== 'finished') focusInput();
      }, 230);
      setTimeout(function () {
        if (page.alive && phase !== 'submitting' && phase !== 'finished') focusInput();
      }, 430);
    }

    function notifyPasteBlocked() {
      const now = Date.now();
      if (now - lastPasteNotice < 2500) return;
      lastPasteNotice = now;
      T.Sound.error();
      App.toast('Pasting is disabled during a timed test so your score reflects your own typing.', 'warning', { title: 'Paste blocked' });
    }

    /* ---------------- Clock ---------------- */
    function startTicker() {
      stopTicker();
      tickerId = setInterval(tick, 250);
      tick();
    }

    function stopTicker() {
      if (tickerId != null) {
        clearInterval(tickerId);
        tickerId = null;
      }
    }

    function startTimer() {
      if (phase !== 'ready') return;
      phase = 'running';
      startedAtMs = Date.now();
      endAtMs = startedAtMs + durationMs;
      remainingMs = durationMs;
      lastClockSec = -1;
      warned = {};
      updateControls();
      setStatus('Clock running — keep typing', '');
      startTicker();
    }

    function tick() {
      if (!page.alive || phase !== 'running') return;
      remainingMs = Math.max(0, endAtMs - Date.now());
      updateClock(remainingMs);
      updateLive();
      announce(remainingMs);
      if (remainingMs <= 0) finalizeTest('timeout', 0);
    }

    function updateClock(ms) {
      if (!els) return;
      const sec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
      if (sec === lastClockSec) return;
      lastClockSec = sec;
      els.clock.textContent = formatTimeLeft(ms);
      els.clock.setAttribute('aria-label', clockAria(ms));
      const low = sec <= 300 && sec > 60;
      const critical = sec <= 60;
      els.clock.classList.toggle('is-low', low);
      els.clock.classList.toggle('is-critical', critical);
      els.status.classList.toggle('is-low', low);
      els.status.classList.toggle('is-critical', critical);
    }

    function announce(ms) {
      const sec = Math.ceil(ms / 1000);
      if (sec <= 300 && !warned.m5) { warned.m5 = true; setStatus('5 minutes left', 'low'); }
      if (sec <= 60 && !warned.m1) { warned.m1 = true; setStatus('1 minute left', 'low'); }
      if (sec <= 10 && !warned.s10) { warned.s10 = true; setStatus('10 seconds left — finish strong', 'critical'); }
      if (sec <= 0) setStatus('Time\u2019s up', 'critical');
    }

    function setStatus(message, tone) {
      if (!els) return;
      els.status.textContent = message;
      els.status.classList.toggle('is-low', tone === 'low');
      els.status.classList.toggle('is-critical', tone === 'critical');
    }

    function updateLive() {
      if (!els) return;
      const typed = els.input.value;
      const g = grade(text, typed);
      let clockRemaining = remainingMs;
      if (phase === 'running') clockRemaining = Math.max(0, endAtMs - Date.now());
      else if (phase === 'ready') clockRemaining = durationMs;
      const elapsed = Math.max(0, durationMs - clockRemaining);
      const minutes = elapsed > 0 ? Math.max(elapsed, 1000) / 60000 : 0;
      const wpm = minutes > 0 ? (g.correctChars / 5) / minutes : 0;
      els.wpm.textContent = U.formatDecimal(wpm, 1);
      els.acc.textContent = U.formatDecimal(g.accuracy, 1) + '%';
      els.chars.textContent = U.formatNumber(g.typedChars) + ' / ' + U.formatNumber(text.length);
      els.progressValue.textContent = Math.round(g.completion) + '%';
      els.progressFill.style.width = U.clamp(g.completion, 0, 100) + '%';
      els.progressTrack.setAttribute('aria-valuenow', String(Math.round(g.completion)));
      els.footMeta.textContent = U.formatNumber(g.typedChars) + ' / ' + U.formatNumber(text.length) + ' characters';
    }

    function updateControls() {
      if (!els) return;
      const busy = phase === 'submitting';
      const running = phase === 'running';
      els.input.disabled = busy;
      els.input.readOnly = phase === 'finished' || busy;
      els.duration.disabled = running || busy;
      if (els.changeBtn) els.changeBtn.disabled = running || busy;
      if (els.submitBtn) els.submitBtn.disabled = busy;
      if (els.restartBtn) els.restartBtn.disabled = busy;
    }

    function onVisibility() {
      if (!page.alive || document.hidden || phase !== 'running') return;
      tick();
    }

    /* ---------------- Input ---------------- */
    function onInput() {
      if (!page.alive || !els) return;
      if (phase === 'ready') {
        if (!els.input.value.length) return;
        startTimer();
      }
      if (phase !== 'running') return;
      updateLive();
      const g = grade(text, els.input.value);
      if (g.done) finalizeTest('complete', Math.max(0, endAtMs - Date.now()));
    }

    function changeDuration() {
      if (!els) return;
      const next = Number(els.duration.value);
      if (DURATIONS.indexOf(next) < 0) {
        els.duration.value = String(durationMin);
        return;
      }
      if (phase === 'running' || phase === 'submitting') {
        els.duration.value = String(durationMin);
        App.toast('Finish or restart this test before changing its length.', 'info', { title: 'Test in progress' });
        return;
      }
      durationMin = next;
      durationMs = durationMin * 60000;
      remainingMs = durationMs;
      lastClockSec = -1;
      updateClock(remainingMs);
      updateLive();
      if (phase === 'finished') resetTest();
      App.updateSettings({ testDuration: durationMin }).then(function (nextSettings) {
        settings = nextSettings || settings;
      }).catch(function (err) {
        App.toast('Could not save the test length. ' + (err && err.message ? err.message : 'Please try again.'), 'error', { title: 'Setting not saved' });
      });
    }

    /* ---------------- Submit / restart ---------------- */
    async function submitFlow() {
      if (!page.alive || !els || confirming) return;
      if (phase === 'submitting' || phase === 'finished') return;
      if (phase === 'ready') {
        App.toast('Start typing the passage first — the clock begins with your first keystroke.', 'info', { title: 'Nothing to submit yet' });
        focusInput();
        return;
      }
      if (phase !== 'running') return;
      if (!els.input.value.trim()) {
        App.toast('Type at least a few characters before submitting your test.', 'info', { title: 'Nothing to submit yet' });
        focusInput();
        return;
      }

      confirming = true;
      stopTicker();
      remainingMs = Math.max(0, endAtMs - Date.now());
      let ok = false;
      try {
        ok = await App.confirm({
          title: 'Submit this test?',
          message: 'You have typed <strong>' + U.formatNumber(els.input.value.length) + ' of ' + U.formatNumber(text.length) + '</strong> characters with <strong>' + U.esc(formatTimeLeft(remainingMs)) + '</strong> left on the clock.',
          note: 'Your test will be graded against the passage and saved to your practice history.',
          confirmText: 'Submit Test', cancelText: 'Keep Typing', icon: 'flag'
        });
      } finally {
        confirming = false;
      }
      if (!page.alive) return;
      if (!ok) {
        endAtMs = Date.now() + remainingMs;
        startTicker();
        setStatus(remainingMs > 0 ? 'Clock running — keep typing' : 'Time\u2019s up', remainingMs <= 60000 ? 'critical' : '');
        refocusAfterModal();
        return;
      }
      finalizeTest('manual', remainingMs);
    }

    async function restartFlow() {
      if (!page.alive || !els || confirming) return;
      if (phase === 'submitting') return;
      if (phase === 'ready' || phase === 'finished') { resetTest(); return; }
      if (phase !== 'running') return;
      if (!els.input.value.trim()) { resetTest(); return; }

      confirming = true;
      stopTicker();
      remainingMs = Math.max(0, endAtMs - Date.now());
      let ok = false;
      try {
        ok = await App.confirm({
          title: 'Restart this test?',
          message: 'Your current attempt — <strong>' + U.formatNumber(els.input.value.length) + ' of ' + U.formatNumber(text.length) + ' characters</strong> — will be cleared. This attempt will not be graded or saved.',
          confirmText: 'Restart Test', cancelText: 'Keep Testing', danger: true, icon: 'rotate'
        });
      } finally {
        confirming = false;
      }
      if (!page.alive) return;
      if (!ok) {
        endAtMs = Date.now() + remainingMs;
        startTicker();
        refocusAfterModal();
        return;
      }
      resetTest();
    }

    function resetTest() {
      stopTicker();
      phase = 'ready';
      startedAtMs = 0;
      endAtMs = 0;
      remainingMs = durationMs;
      lastClockSec = -1;
      warned = {};
      session = null;
      pendingSession = null;
      currentComparison = null;
      currentSaved = false;
      currentSaveError = '';
      currentReason = '';
      if (pageEl) pageEl.classList.remove('test-finished');
      if (phase !== 'empty') document.body.classList.add('test-focus');
      if (els) {
        els.input.value = '';
        els.input.readOnly = false;
        els.input.disabled = false;
        els.card.hidden = false;
        els.resultRoot.hidden = true;
        els.resultRoot.innerHTML = '';
        els.clock.classList.remove('is-low', 'is-critical');
        els.status.classList.remove('is-low', 'is-critical');
        setStatus('Ready — the clock starts when you type', '');
        updateClock(remainingMs);
        updateLive();
        updateControls();
        refocusAfterModal();
      }
    }

    async function finalizeTest(reason, remaining) {
      if (!page.alive || !els || phase === 'submitting' || phase === 'finished') return;
      stopTicker();
      phase = 'submitting';
      updateControls();
      setStatus(reason === 'timeout' ? 'Time\u2019s up — grading your test' : 'Grading your test', reason === 'timeout' ? 'critical' : '');

      const typed = els.input.value;
      const elapsedMs = Math.max(1000, durationMs - Math.max(0, remaining));
      const g = grade(text, typed);
      const minutes = elapsedMs / 60000;
      const wpm = (g.correctChars / 5) / minutes;
      const cpm = g.typedChars / minutes;
      const nowIso = new Date().toISOString();
      const startedIso = new Date(startedAtMs || (Date.now() - elapsedMs)).toISOString();

      const sess = {
        id: U.uid('s'), paragraphId: paragraph.id, paragraphTitle: paragraph.title,
        category: paragraph.category, difficulty: paragraph.difficulty,
        startedAt: startedIso, completedAt: nowIso, durationMs: Math.round(elapsedMs),
        wpm: U.round(wpm, 1), accuracy: U.round(U.clamp(g.accuracy, 0, 100), 1), cpm: Math.round(cpm),
        correctChars: g.correctChars, incorrectChars: g.incorrectChars, typedChars: g.typedChars, totalChars: text.length,
        totalWords: U.countWords(text), wordsTyped: U.countWords(typed),
        correctKeystrokes: g.correctChars, totalKeystrokes: g.typedChars, mistakes: g.incorrectChars,
        completion: U.round(g.completion, 1), partial: !g.done,
        mode: 'test', timeLimitMs: durationMs, timedOut: reason === 'timeout'
      };

      const testSessions = knownSessions.filter(function (s) { return s.paragraphId === sess.paragraphId && s.mode === 'test'; });
      const completed = testSessions.filter(function (s) { return !s.partial; });
      const pool = completed.length ? completed : testSessions;
      const prevBestWpm = pool.reduce(function (m, s) { return Math.max(m, Number(s.wpm) || 0); }, 0);
      const prevBestAcc = pool.reduce(function (m, s) { return Math.max(m, Number(s.accuracy) || 0); }, 0);
      const comparison = {
        hasPrevious: pool.length > 0,
        prevBestWpm: U.round(prevBestWpm, 1),
        prevBestAcc: U.round(prevBestAcc, 1),
        deltaWpm: U.round(sess.wpm - prevBestWpm, 1),
        deltaAcc: U.round(sess.accuracy - prevBestAcc, 1)
      };

      session = sess;
      pendingSession = sess;
      currentComparison = comparison;
      currentReason = reason;
      saving = true;
      let saved = false, saveError = '';
      try {
        await DB.recordSession(sess);
        saved = true;
        pendingSession = null;
        knownSessions.unshift(sess);
        try { await App.updateSettings({ lastParagraphId: sess.paragraphId }); } catch (setErr) { console.warn('Could not store last paragraph', setErr); }
        App.refreshSidebar();
        T.Sound.success();
      } catch (err) {
        console.error('Could not save timed test', err);
        saveError = err && err.message ? err.message : 'Local storage rejected the write.';
        T.Sound.error();
        App.toast('Your test could not be saved. ' + saveError, 'error', { title: 'Save failed' });
      } finally {
        saving = false;
      }

      if (!page.alive) return;
      currentSaved = saved;
      currentSaveError = saveError;
      phase = 'finished';
      showResults();

      if (saved) {
        if (reason === 'timeout') App.toast('Time\u2019s up — your test was saved. ' + sess.wpm + ' WPM at ' + sess.accuracy + '% accuracy.', 'info', { title: 'Test submitted' });
        else if (comparison.hasPrevious && comparison.deltaWpm > 0) App.toast('New personal best on this passage — up ' + comparison.deltaWpm + ' WPM!', 'success', { title: 'New personal best' });
        else App.toast('Test saved — ' + sess.wpm + ' WPM at ' + sess.accuracy + '% accuracy.', 'success', { title: 'Test complete' });
      }
    }

    function showResults() {
      if (!els || !session) return;
      els.card.hidden = true;
      els.resultRoot.hidden = false;
      els.resultRoot.innerHTML = resultHtml({
        session: session,
        comparison: currentComparison,
        saved: currentSaved,
        saveError: currentSaveError,
        reason: currentReason
      });
      if (pageEl) pageEl.classList.add('test-finished');
      document.body.classList.remove('test-focus');
      els.resultRoot.setAttribute('tabindex', '-1');
      try { els.resultRoot.scrollIntoView({ block: 'start', behavior: U.prefersReducedMotion() ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ }
      function focusResult() {
        if (!page.alive || phase !== 'finished' || !els || !els.resultRoot || els.resultRoot.hidden) return;
        try { els.resultRoot.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }
      focusResult();
      // Ensure focus lands on the result even after a closing confirm dialog restores its opener.
      setTimeout(focusResult, 220);
    }

    async function retrySave() {
      if (saving || !pendingSession) return;
      saving = true;
      const btn = els.resultRoot.querySelector('[data-action="retry-save"]');
      if (btn) { btn.disabled = true; btn.innerHTML = Icons.get('refresh', 14, 'spin') + '<span>Saving…</span>'; }
      try {
        await DB.recordSession(pendingSession);
        knownSessions.unshift(pendingSession);
        pendingSession = null;
        currentSaved = true;
        currentSaveError = '';
        try { await App.updateSettings({ lastParagraphId: session.paragraphId }); } catch (setErr) { console.warn('Could not store last paragraph', setErr); }
        App.refreshSidebar();
        T.Sound.success();
        App.toast('Test saved to your local practice history.', 'success', { title: 'Saved' });
        if (page.alive) showResults();
      } catch (err) {
        console.error('Retry save failed', err);
        currentSaveError = err && err.message ? err.message : 'Local storage rejected the write.';
        App.toast('Still could not save this test. ' + currentSaveError, 'error', { title: 'Save failed' });
        if (page.alive) showResults();
      } finally {
        saving = false;
      }
    }

    /* ---------------- Passage actions ---------------- */
    function openPassagePicker() {
      if (phase === 'running' || phase === 'submitting') {
        App.toast('Finish or restart this test before changing the passage.', 'info', { title: 'Test in progress' });
        return;
      }
      if (!T.Practice || typeof T.Practice.openPicker !== 'function') return;
      T.Practice.openPicker({
        title: 'Choose a passage for your test',
        subtitle: 'Pick something from your library, then race the clock to retype it.',
        onSelect: function (p) {
          App.navigate('/test?p=' + encodeURIComponent(p.id));
        }
      });
    }

    function newPassage() {
      const others = paragraphs.filter(function (p) { return p.id !== paragraph.id; });
      if (!others.length) {
        App.toast('Add another paragraph to try a different passage.', 'info', { title: 'One passage only' });
        return;
      }
      const next = U.pickRandomParagraph(others, settings);
      if (!next) return;
      App.navigate('/test?p=' + encodeURIComponent(next.id));
    }

    function onRootClick(e) {
      if (!page.alive || !els) return;
      const btn = e.target.closest('[data-action]');
      if (!btn || btn.disabled) return;
      const action = btn.getAttribute('data-action');
      if (action === 'restart') { e.preventDefault(); restartFlow(); return; }
      if (action === 'submit') { e.preventDefault(); submitFlow(); return; }
      if (action === 'change-passage') { e.preventDefault(); openPassagePicker(); return; }
      if (action === 'exit') { e.preventDefault(); App.navigate('/library'); return; }
      if (action === 'again') { e.preventDefault(); resetTest(); return; }
      if (action === 'new-passage') { e.preventDefault(); newPassage(); return; }
      if (action === 'details') { e.preventDefault(); if (session) App.showSessionDetail(session); return; }
      if (action === 'retry-save') { e.preventDefault(); retrySave(); return; }
    }

    return page;
  }

  T.TestMode = { grade: grade, formatTimeLeft: formatTimeLeft, DURATIONS: DURATIONS.slice() };
  App.registerPage('/test', { title: 'Timed Test', eyebrow: 'Test', render: renderTest });
})();
