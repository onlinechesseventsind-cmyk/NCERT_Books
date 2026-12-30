/* Typeora — HTML builders for the typing practice page and results screen. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, Icons = T.Icons;


  function loadingHtml() {
    return '<div class="practice-loading" role="status"><span class="practice-loading-icon">' + Icons.get('keyboard', 26) + '</span><span class="practice-loading-title">Preparing your practice space…</span><span class="practice-loading-sub">' + Icons.get('refresh', 15, 'spin') + ' Loading your paragraph</span></div>';
  }

  /** Build spans for each character. Newlines include a visible return arrow and a real line break. */
  function buildTextHtml(text) {
    let html = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '\n') html += '<span class="t-char t-nl" data-i="' + i + '">↵</span><br>';
      else if (ch === ' ') html += '<span class="t-char t-space" data-i="' + i + '"> </span>';
      else html += '<span class="t-char" data-i="' + i + '">' + U.esc(ch) + '</span>';
    }
    return html;
  }

  function tile(key, label, value, extra) {
    return '<div class="live-tile live-' + key + '" data-live-tile="' + key + '"' + (extra || '') + '>' +
      '<span class="live-label">' + U.esc(label) + '</span>' +
      '<strong class="live-value" id="live-' + key + '">' + value + '</strong>' +
    '</div>';
  }

  function pageHtml(opts) {
    const p = opts.paragraph, s = opts.settings;
    const totalChars = opts.text.length;
    return '<div class="practice-page exam-page" id="practice-page" data-phase="idle">' +
      '<header class="focus-top exam-top">' +
        '<div class="exam-top-left">' +
          '<button type="button" class="exam-topbtn" data-action="exit">' + Icons.get('arrow-left', 15) + '<span>Exit</span></button>' +
          '<button type="button" class="exam-topbtn" data-action="pause" id="btn-pause" disabled>' + Icons.get('pause', 15) + '<span id="btn-pause-label">Pause</span></button>' +
          '<span class="exam-doc" title="' + U.attr(p.title) + '">' + Icons.get('file-text', 14) + '<span>' + U.esc(p.title) + '</span></span>' +
          '<span class="focus-status sr-only" id="focus-status" data-kind="ready"><i class="focus-status-dot"></i><span id="focus-status-text">Ready</span></span>' +
        '</div>' +
        '<div class="exam-top-right">' +
          '<span class="exam-timer-label">Time:</span>' +
          '<strong class="exam-timer" id="live-time">0:00</strong>' +
        '</div>' +
      '</header>' +
      '<div class="practice-shell exam-shell">' +
        '<div class="practice-heading sr-only">' +
          '<div class="practice-heading-main">' +
            '<span class="eyebrow">' + Icons.get('keyboard', 14) + ' Typing practice</span>' +
            '<h1 class="practice-title">' + U.esc(p.title) + '</h1>' +
            '<div class="practice-badges">' +
              U.categoryBadge(p.category) + U.difficultyBadge(p.difficulty) +
              '<span class="meta-pill">' + Icons.get('hash', 13) + U.esc(U.formatNumber(totalChars)) + ' chars</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<section class="practice-card exam-card" aria-label="Typing session">' +
          '<div class="live-strip" aria-label="Live statistics">' +
            tile('wpm', 'WPM', '0.0', s.showLiveWpm ? '' : ' hidden') +
            tile('acc', 'Accuracy', '100.0%', s.showAccuracy ? '' : ' hidden') +
            tile('progress', 'Progress', '0%') +
            tile('chars', 'Characters', '0 / ' + U.formatNumber(totalChars)) +
            tile('correct', 'Correct', '0') +
            tile('incorrect', 'Incorrect', '0') +
            tile('mistakes', 'Mistakes', '0') +
          '</div>' +
          '<div class="passage-frame" id="passage-frame">' +
            '<div class="type-scroll" id="type-scroll">' +
              '<div class="type-paper">' +
                '<span class="type-line-band" id="type-line-band" aria-hidden="true"></span>' +
                '<div class="type-text" id="type-text" aria-hidden="true">' + buildTextHtml(opts.text) + '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="exam-typebox" id="practice-stage">' +
            '<div class="type-box" id="type-box">' +
              '<div class="type-mirror" id="type-mirror" aria-hidden="true"><span class="type-placeholder">Start typing...</span></div>' +
              '<textarea class="type-capture" id="type-capture" aria-label="Typing input area. Start typing to begin." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" wrap="off" enterkeyhint="enter"></textarea>' +
            '</div>' +
            '<div class="stage-overlay" id="stage-overlay"></div>' +
          '</div>' +
          '<div class="practice-actions exam-actions" role="group" aria-label="Session controls">' +
            '<button type="button" class="btn exam-btn" data-action="restart">' + Icons.get('rotate', 16) + '<span>Restart</span></button>' +
            '<button type="button" class="btn exam-btn exam-btn-primary" data-action="finish">' + Icons.get('flag', 16) + '<span>Finish</span></button>' +
          '</div>' +
          '<div class="progress-track" id="progress-track" role="progressbar" aria-label="Session progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="progress-fill" id="progress-fill"></span></div>' +
          '<div class="practice-foot">' +
            '<span class="foot-hint">' + Icons.get('corner-down-left', 14) + '<span>Press <kbd>Enter</kbd> for line breaks · <kbd>Backspace</kbd> to correct the previous character</span></span>' +
            '<span class="foot-meta" id="foot-meta">0 / ' + U.formatNumber(totalChars) + ' characters</span>' +
          '</div>' +
        '</section>' +
        '<section class="result-root" id="result-root" hidden aria-live="polite"></section>' +
      '</div>' +
    '</div>';
  }

  function startOverlayHtml(settings) {
    const cd = Number(settings.countdown) || 0;
    return '<div class="overlay-card overlay-start">' +
      '<span class="overlay-icon">' + Icons.get('keyboard', 26) + '</span>' +
      '<h2 class="overlay-title">Ready when you are</h2>' +
      '<p class="overlay-text">Start typing to begin — the timer starts with your first keystroke.' + (cd > 0 ? ' A ' + cd + '-second countdown comes first.' : '') + '</p>' +
      '<div class="overlay-actions"><button type="button" class="btn btn-primary btn-lg" data-action="start" id="btn-start">' + Icons.get('play', 17) + '<span>' + (cd > 0 ? 'Start countdown' : 'Start practice') + '</span></button></div>' +
      '<p class="overlay-hint">or simply begin typing</p>' +
    '</div>';
  }

  function countdownOverlayHtml(value, isGo) {
    const show = isGo ? '<span class="countdown-go">Go!</span>' : '<span class="countdown-number">' + U.esc(String(value)) + '</span>';
    return '<div class="overlay-card overlay-countdown" role="status" aria-live="assertive">' +
      '<span class="overlay-kicker">' + (isGo ? 'Begin typing' : 'Get your fingers ready') + '</span>' +
      '<div class="countdown-display" key="' + U.attr(String(value)) + '">' + show + '</div>' +
      '<p class="overlay-text">' + (isGo ? 'Your timer starts now.' : 'The timer begins after the countdown.') + '</p>' +
    '</div>';
  }

  function pauseOverlayHtml() {
    return '<div class="overlay-card overlay-pause">' +
      '<span class="overlay-icon">' + Icons.get('pause', 24) + '</span>' +
      '<h2 class="overlay-title">Session paused</h2>' +
      '<p class="overlay-text">Your timer is stopped and your place is saved. Take a breath, then pick up exactly where you left off.</p>' +
      '<div class="overlay-actions"><button type="button" class="btn btn-primary btn-lg" data-action="resume" id="btn-resume">' + Icons.get('play', 17) + '<span>Resume practice</span></button></div>' +
      '<div class="overlay-secondary">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="restart">' + Icons.get('rotate', 14) + '<span>Restart</span></button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="finish">' + Icons.get('flag', 14) + '<span>Finish &amp; save</span></button>' +
      '</div>' +
    '</div>';
  }

  function metric(label, value, unit, icon, tone) {
    return '<div class="result-metric result-metric-' + (tone || 'indigo') + '">' +
      '<span class="result-metric-icon">' + Icons.get(icon, 17) + '</span>' +
      '<span class="result-metric-copy"><span class="result-metric-label">' + U.esc(label) + '</span>' +
      '<strong class="result-metric-value">' + value + (unit ? '<small>' + U.esc(unit) + '</small>' : '') + '</strong></span>' +
    '</div>';
  }

  function resultHtml(data) {
    const s = data.session, cmp = data.comparison, saved = data.saved, saveError = data.saveError;
    const isFirst = !s.partial && !cmp.hasPrevious;
    const isNewBest = !s.partial && cmp.hasPrevious && cmp.deltaWpm > 0;
    const headline = s.partial ? 'Nice progress — session saved' : (isNewBest ? 'New personal best!' : 'Session complete');
    const kicker = s.partial ? 'Partial session' : (isNewBest ? 'Outstanding typing' : (isFirst ? 'Baseline recorded' : 'Practice logged'));

    // Comparison card
    let compareHtml;
    if (cmp.hasPrevious) {
      const delta = cmp.deltaWpm;
      const dir = delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
      const pill = dir === 'up' ? '+' + U.formatDecimal(delta, 1) + ' WPM' : dir === 'down' ? U.formatDecimal(delta, 1) + ' WPM' : 'Matched';
      const title = dir === 'up' ? 'You beat your previous best' : dir === 'down' ? 'A little below your best — still valuable practice' : 'You matched your previous best';
      const note = dir === 'up'
        ? 'Your speed on this paragraph improved by ' + U.formatDecimal(Math.abs(delta), 1) + ' WPM. That is ' + U.formatDecimal(cmp.prevBestWpm > 0 ? (delta / cmp.prevBestWpm) * 100 : 0, 1) + '% faster than before.'
        : dir === 'down'
          ? 'Your previous best on this paragraph is ' + U.formatDecimal(Math.abs(delta), 1) + ' WPM faster. Accuracy and consistency matter just as much — keep going.'
          : 'Exactly the same speed as your previous best. Try pushing for a cleaner accuracy next time.';
      const accDelta = cmp.deltaAcc;
      const accNote = accDelta > 0 ? '+' + U.formatDecimal(accDelta, 1) + '% accuracy' : accDelta < 0 ? U.formatDecimal(accDelta, 1) + '% accuracy' : 'Accuracy matched';
      compareHtml = '<div class="compare-head">' +
          '<div><h2 class="card-title">' + Icons.get('trophy', 18) + ' Previous best comparison</h2><p class="card-subtitle">' + U.esc(title) + '</p></div>' +
          '<span class="compare-delta ' + dir + '">' + Icons.get(dir === 'up' ? 'trending-up' : dir === 'down' ? 'trending-down' : 'minus', 15) + '<span>' + U.esc(pill) + '</span></span>' +
        '</div>' +
        '<div class="compare-bars">' +
          '<div class="compare-row"><span class="compare-label">Previous best</span><div class="compare-bar"><span style="width:' + U.clamp(cmp.prevBestWpm > 0 ? (cmp.prevBestWpm / Math.max(cmp.prevBestWpm, s.wpm, 1)) * 100 : 0, 0, 100) + '%"></span></div><strong>' + U.esc(U.formatDecimal(cmp.prevBestWpm, 1)) + ' <small>WPM</small></strong></div>' +
          '<div class="compare-row is-current"><span class="compare-label">This session</span><div class="compare-bar"><span style="width:' + U.clamp((s.wpm / Math.max(cmp.prevBestWpm, s.wpm, 1)) * 100, 0, 100) + '%"></span></div><strong>' + U.esc(U.formatDecimal(s.wpm, 1)) + ' <small>WPM</small></strong></div>' +
        '</div>' +
        '<div class="compare-foot"><span>' + Icons.get('target', 14) + ' Previous best accuracy: <strong>' + U.esc(U.formatDecimal(cmp.prevBestAcc, 1)) + '%</strong></span><span class="' + (accDelta > 0 ? 'text-success' : accDelta < 0 ? 'text-error' : '') + '">' + U.esc(accNote) + '</span></div>' +
        '<p class="compare-note">' + U.esc(note) + '</p>';
    } else {
      compareHtml = '<div class="compare-first">' +
          '<span class="compare-first-icon">' + Icons.get('target', 24) + '</span>' +
          '<div><h2 class="card-title">First session on this paragraph</h2>' +
          '<p class="card-subtitle">' + (s.partial ? 'Finish the whole paragraph next time to set your first official best WPM.' : 'Your baseline is set at <strong>' + U.esc(U.formatDecimal(s.wpm, 1)) + ' WPM</strong> and <strong>' + U.esc(U.formatDecimal(s.accuracy, 1)) + '% accuracy</strong>. Practise again to beat it.') + '</p></div>' +
        '</div>';
    }

    const nextDisabled = data.hasOtherParagraph ? '' : ' disabled title="Add another paragraph to unlock this"';
    const saveBanner = saveError
      ? '<div class="result-save-error" role="alert"><span class="result-save-error-icon">' + Icons.get('alert-triangle', 19) + '</span><div class="result-save-error-copy"><strong>Your session could not be saved</strong><span>' + U.esc(saveError) + ' Your results are shown below, but they are not in your history yet.</span></div><button type="button" class="btn btn-secondary btn-sm" data-action="retry-save">' + Icons.get('refresh', 14) + '<span>Retry save</span></button></div>'
      : '';

    return '<div class="result-screen">' +
      saveBanner +
      '<section class="result-hero card">' +
        '<div class="result-hero-copy">' +
          '<span class="result-kicker">' + Icons.get('sparkles', 14) + ' ' + U.esc(kicker) + '</span>' +
          '<h1 class="result-title">' + U.esc(headline) + '</h1>' +
          '<p class="result-sub">' + U.esc(s.paragraphTitle) + ' · ' + U.esc(U.formatDateTime(s.completedAt)) + '</p>' +
          '<div class="result-badge-row">' +
            U.categoryBadge(s.category) + U.difficultyBadge(s.difficulty) +
            (isNewBest ? '<span class="badge badge-best">' + Icons.get('trophy', 13) + ' New best</span>' : '') +
            (s.partial ? '<span class="badge badge-warning">' + U.esc(U.formatDecimal(s.completion, 0)) + '% completed</span>' : '<span class="badge badge-success">' + Icons.get('check-circle', 13) + ' Full paragraph</span>') +
            (cmp.hasPrevious ? '<span class="badge badge-neutral">' + Icons.get('flame', 13) + ' ' + (U.formatDecimal(s.wpm - cmp.prevBestWpm, 1) > 0 ? '+' : '') + U.esc(U.formatDecimal(s.wpm - cmp.prevBestWpm, 1)) + ' WPM vs best</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="result-hero-score">' +
          '<span class="result-score-label">Words per minute</span>' +
          '<strong class="result-score-value">' + U.esc(U.formatDecimal(s.wpm, 1)) + '</strong>' +
          '<span class="result-score-unit">WPM</span>' +
        '</div>' +
      '</section>' +
      '<div class="result-summary-line">' +
        '<span>' + Icons.get('check-circle', 15) + ' <strong>' + U.esc(U.formatDecimal(s.accuracy, 1)) + '%</strong> accuracy</span>' +
        '<span>' + Icons.get('clock', 15) + ' <strong>' + U.esc(U.formatTimer(s.durationMs)) + '</strong> active time</span>' +
        '<span>' + Icons.get('zap', 15) + ' <strong>' + U.esc(U.formatNumber(s.cpm)) + '</strong> CPM</span>' +
        '<span>' + Icons.get('hash', 15) + ' <strong>' + U.esc(U.formatNumber(s.typedChars)) + '</strong> of ' + U.esc(U.formatNumber(s.totalChars)) + ' characters</span>' +
      '</div>' +
      '<div class="result-metrics">' +
        metric('Accuracy', U.esc(U.formatDecimal(s.accuracy, 1)), '%', 'target', 'emerald') +
        metric('Active time', U.esc(U.formatTimer(s.durationMs)), '', 'timer', 'amber') +
        metric('Characters per minute', U.esc(U.formatNumber(s.cpm)), 'CPM', 'zap', 'sky') +
        metric('Completion', U.esc(U.formatDecimal(s.completion, 1)), '%', 'gauge', 'violet') +
        metric('Words typed', U.esc(U.formatNumber(s.wordsTyped)), 'of ' + U.esc(U.formatNumber(s.totalWords)), 'type', 'indigo') +
        metric('Correct characters', U.esc(U.formatNumber(s.correctChars)), '', 'check-circle', 'emerald') +
        metric('Incorrect characters', U.esc(U.formatNumber(s.incorrectChars)), '', 'alert-circle', (s.incorrectChars > 0 ? 'rose' : 'slate')) +
        metric('Mistakes made', U.esc(U.formatNumber(s.mistakes)), 'keystrokes', 'refresh', 'rose') +
      '</div>' +
      '<section class="result-compare card">' + compareHtml + '</section>' +
      '<div class="result-actions">' +
        '<button type="button" class="btn btn-primary btn-lg" data-action="again">' + Icons.get('rotate', 17) + '<span>Practise Again</span></button>' +
        '<button type="button" class="btn btn-secondary btn-lg" data-action="next"' + nextDisabled + '>' + Icons.get('arrow-right', 17) + '<span>Next Paragraph</span></button>' +
        '<button type="button" class="btn btn-secondary btn-lg" data-action="details">' + Icons.get('activity', 17) + '<span>View Detailed Results</span></button>' +
        '<a class="btn btn-ghost btn-lg" href="#/dashboard">' + Icons.get('layout-dashboard', 17) + '<span>Back to Dashboard</span></a>' +
      '</div>' +
      '<p class="result-saved-note">' + (saved ? Icons.get('shield', 14) + '<span>Saved to your local practice history. ' + (s.partial ? 'Partial sessions are kept and clearly labelled.' : 'Only the active typing time is counted.') + '</span>' : Icons.get('info', 14) + '<span>This session has not been saved to your history yet.</span>') + '</p>' +
    '</div>';
  }

  T.PracticeView = {
    loadingHtml: loadingHtml,
    buildTextHtml: buildTextHtml,
    pageHtml: pageHtml,
    startOverlayHtml: startOverlayHtml,
    countdownOverlayHtml: countdownOverlayHtml,
    pauseOverlayHtml: pauseOverlayHtml,
    resultHtml: resultHtml
  };
})();
