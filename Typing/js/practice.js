/* Typeora — typing practice engine: paragraph picker, live character highlighting, timers, pause/resume, session saving and results. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils, DB = T.DB, Icons = T.Icons, App = T.App, PV = T.PracticeView;

  /* ====================================================================== */
  /* Paragraph picker modal                                                 */
  /* ====================================================================== */
  function openPicker(opts) {
    const o = opts || {};
    let alive = true;
    const controller = App.openModal({
      title: o.title || 'Choose a paragraph',
      subtitle: o.subtitle || 'Pick something from your library and jump straight into practice.',
      icon: 'library', size: 'lg',
      body: '<div class="picker-toolbar">' +
          '<div class="input-group picker-search"><span class="input-icon">' + Icons.get('search', 17) + '</span>' +
          '<input type="text" class="input" id="picker-search" placeholder="Search by title or content…" autocomplete="off" aria-label="Search paragraphs"></div>' +
          '<span class="picker-count" id="picker-count" aria-live="polite"></span>' +
        '</div>' +
        '<div class="picker-list" id="picker-list"><div class="picker-state">' + Icons.get('refresh', 18, 'spin') + '<span>Loading your library…</span></div></div>',
      actions: [{ label: 'Cancel', variant: 'btn-secondary' }],
      onClose: function () { alive = false; }
    });
    const searchEl = controller.modal.querySelector('#picker-search');
    const listEl = controller.modal.querySelector('#picker-list');
    const countEl = controller.modal.querySelector('#picker-count');
    let items = [];
    let lastId = null;

    function draw() {
      if (!alive) return;
      const q = String(searchEl.value || '').trim().toLowerCase();
      const list = items.filter(function (p) {
        return !q || String(p.title).toLowerCase().indexOf(q) >= 0 || String(p.content).toLowerCase().indexOf(q) >= 0;
      });
      countEl.textContent = items.length ? list.length + ' of ' + items.length + ' ' + U.pluralize(items.length, 'paragraph') : '';
      if (!items.length) {
        listEl.innerHTML = '<div class="picker-state picker-empty">' + Icons.get('library', 26) +
          '<strong>Your library is empty</strong><span>Add a paragraph first, then come back and pick it for practice.</span>' +
          '<a class="btn btn-primary btn-sm" href="#/add">' + Icons.get('plus', 15) + '<span>Add a paragraph</span></a></div>';
        return;
      }
      if (!list.length) {
        listEl.innerHTML = '<div class="picker-state picker-empty">' + Icons.get('search', 24) +
          '<strong>No paragraphs match “' + U.esc(U.truncate(searchEl.value.trim(), 36)) + '”</strong><span>Try a different word from the title or content.</span></div>';
        return;
      }
      listEl.innerHTML = list.map(function (p) {
        const words = U.countWords(p.content);
        return '<button type="button" class="picker-item" data-picker-id="' + U.attr(p.id) + '">' +
          '<span class="picker-item-main"><span class="picker-item-title">' + U.esc(p.title) + '</span>' +
            '<span class="picker-item-meta">' + U.categoryBadge(p.category) + U.difficultyBadge(p.difficulty) +
              '<span class="picker-words">' + Icons.get('type', 12) + U.formatNumber(words) + ' ' + U.pluralize(words, 'word') + '</span>' +
              (p.id === lastId ? '<span class="picker-last">' + Icons.get('history', 12) + 'Last practised</span>' : '') +
            '</span>' +
            '<span class="picker-item-preview">' + U.esc(U.truncate(String(p.content).replace(/\s*\n+\s*/g, ' '), 140)) + '</span>' +
          '</span>' +
          '<span class="picker-item-go">' + Icons.get('play', 15) + '</span>' +
        '</button>';
      }).join('');
    }

    searchEl.addEventListener('input', draw);
    listEl.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-picker-id]');
      if (!btn) return;
      const p = items.find(function (x) { return x.id === btn.getAttribute('data-picker-id'); });
      if (!p) return;
      alive = false;
      if (typeof o.onSelect === 'function') o.onSelect(p);
      controller.close('selected');
    });
    searchEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        const first = listEl.querySelector('[data-picker-id]');
        if (first) first.click();
      }
    });

    DB.listParagraphs().then(function (rows) {
      if (!alive) return;
      items = rows;
      return DB.getSettings().then(function (s) { if (alive) lastId = s.lastParagraphId || null; });
    }).then(function () {
      if (alive) draw();
    }).catch(function (err) {
      console.error('Picker could not load paragraphs', err);
      if (alive) listEl.innerHTML = '<div class="picker-state picker-empty">' + Icons.get('alert-circle', 24) + '<strong>Could not load your library</strong><span>' + U.esc(err && err.message ? err.message : 'Please try again.') + '</span></div>';
    });
    return controller;
  }

  /* ====================================================================== */
  /* Practice page                                                          */
  /* ====================================================================== */
  function renderPractice(root, ctx) {
    let paragraphs = [], settings = Object.assign({}, DB.DEFAULT_SETTINGS), knownSessions = [];
    let paragraph = null, text = '', spanList = [], els = null, pageEl = null;
    let phase = 'loading';
    let state = null;
    let activeMs = 0, runStart = null, startedAt = null, tickerId = null, countdownTimer = null;
    let session = null, pendingSession = null, currentComparison = null, currentSaved = false, currentSaveError = '', saving = false;
    let lastPasteNotice = 0;
    let lastAutoLine = -1, autoScrollBusyUntil = 0, resizeRaf = 0;

    const page = { alive: true, phase: function () { return phase; } };

    page.destroy = function () {
      page.alive = false;
      stopTicker();
      clearCountdown();
      document.body.classList.remove('practice-focus');
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', page.beforeUnload);
      window.removeEventListener('resize', page.onResize);
      if (resizeRaf) { cancelAnimationFrame(resizeRaf); resizeRaf = 0; }
      if (els) {
        if (page.onKeydown) document.removeEventListener('keydown', page.onKeydown, true);
        if (page.onRootClick) root.removeEventListener('click', page.onRootClick);
        if (page.onBeforeInput) els.capture.removeEventListener('beforeinput', page.onBeforeInput);
        if (page.onInput) els.capture.removeEventListener('input', page.onInput);
        if (page.onPaste) els.capture.removeEventListener('paste', page.onPaste);
        if (page.onScroll && els.scroll) els.scroll.removeEventListener('scroll', page.onScroll);
      }
    };

    page.beforeUnload = function (e) {
      if (phase === 'running' || phase === 'paused') { e.preventDefault(); e.returnValue = ''; return ''; }
    };

    page.canLeave = async function () {
      if (phase === 'finished' || phase === 'finishing' || phase === 'idle' || phase === 'loading' || phase === 'empty') return true;
      if (phase === 'countdown') { clearCountdown(); resetToIdle(false); return true; }
      const progress = state ? state.pos : 0;
      const noWork = progress === 0 && activeMs < 400 && (!state || state.totalKeystrokes === 0);
      if (noWork) { stopTicker(); clearCountdown(); return true; }
      const wasRunning = phase === 'running';
      if (wasRunning) pauseSession(true);
      const pct = text.length ? Math.round((progress / text.length) * 100) : 0;
      const ok = await App.confirm({
        title: 'Leave this practice session?',
        message: 'You have typed <strong>' + U.formatNumber(progress) + ' of ' + U.formatNumber(text.length) + '</strong> characters (' + pct + '%). If you leave now, this attempt will not be saved.',
        note: 'Choose “Keep Practising” to stay, or use Finish & Save first to keep a partial session in your history.',
        confirmText: 'Leave Session', cancelText: 'Keep Practising', danger: true, icon: 'logout'
      });
      if (!page.alive) return true;
      if (!ok) {
        if (wasRunning && phase === 'paused') resumeSession();
        return false;
      }
      return true;
    };

    page.onSettingsChange = function (next) {
      if (!page.alive) return;
      settings = next || settings;
      syncSettingTiles();
    };

    root.innerHTML = '<div class="practice-boot">' + PV.loadingHtml() + '</div>';

    return Promise.all([DB.listParagraphs(), DB.getSettings(), DB.listSessions()]).then(function (res) {
      if (!page.alive) return page;
      paragraphs = res[0]; settings = res[1]; knownSessions = res[2];
      const requested = ctx.params.get('p');
      let pick = null, missing = false;
      if (requested) {
        pick = paragraphs.find(function (p) { return p.id === requested; }) || null;
        if (!pick) { missing = true; pick = U.pickRandomParagraph(paragraphs, settings); }
      } else {
        pick = U.pickRandomParagraph(paragraphs, settings);
      }
      if (!pick) {
        phase = 'empty';
        renderEmpty(missing);
        return page;
      }
      if (missing) App.toast('That paragraph is no longer in your library, so we picked another one for you.', 'warning', { title: 'Paragraph not found' });
      paragraph = pick;
      text = String(paragraph.content);
      const desired = '#/practice?p=' + encodeURIComponent(paragraph.id);
      if (location.hash !== desired) { try { history.replaceState(null, '', desired); } catch (e) { /* ignore */ } }
      buildPractice();
      return page;
    }).catch(function (err) {
      console.error('Could not start practice', err);
      if (!page.alive) return page;
      phase = 'empty';
      document.body.classList.remove('practice-focus');
      root.innerHTML = '<div class="card fatal-card"><div class="empty-icon">' + Icons.get('alert-triangle', 28) + '</div><h2 class="empty-title">Practice could not be loaded</h2><p class="empty-text">' + U.esc(err && err.message ? err.message : 'Please try again.') + '</p><div class="empty-action"><a class="btn btn-primary" href="#/dashboard">Go to Dashboard</a></div></div>';
      return page;
    });

    function renderEmpty(missing) {
      document.body.classList.remove('practice-focus');
      root.innerHTML = '<div class="practice-empty">' + U.emptyState({
        icon: 'keyboard', iconSize: 30,
        title: missing ? 'That paragraph is no longer available' : 'There is nothing to practise yet',
        text: missing ? 'It may have been deleted from your library, and your library is currently empty. Add a paragraph to start typing.' : 'Add your first paragraph — an article, your notes, a story — and it will appear here as a calm, focused typing session with live feedback and real progress tracking.',
        action: '<a class="btn btn-primary btn-lg" href="#/add">' + Icons.get('file-plus', 17) + '<span>Add a paragraph</span></a>' +
          '<a class="btn btn-secondary btn-lg" href="#/library">' + Icons.get('library', 17) + '<span>Open my library</span></a>'
      }) + '</div>';
    }

    function buildPractice() {
      freshState();
      phase = 'idle';
      document.body.classList.add('practice-focus');
      root.innerHTML = PV.pageHtml({ paragraph: paragraph, settings: settings, text: text });
      pageEl = root.querySelector('#practice-page');
      els = {
        page: pageEl,
        card: pageEl.querySelector('.practice-card'),
        actions: pageEl.querySelector('.practice-actions'),
        stage: pageEl.querySelector('#practice-stage'),
        frame: pageEl.querySelector('#passage-frame'),
        scroll: pageEl.querySelector('#type-scroll'),
        text: pageEl.querySelector('#type-text'),
        band: pageEl.querySelector('#type-line-band'),
        mirror: pageEl.querySelector('#type-mirror'),
        capture: pageEl.querySelector('#type-capture'),
        overlay: pageEl.querySelector('#stage-overlay'),
        progressTrack: pageEl.querySelector('#progress-track'),
        progressFill: pageEl.querySelector('#progress-fill'),
        footMeta: pageEl.querySelector('#foot-meta'),
        resultRoot: pageEl.querySelector('#result-root'),
        focusStatus: pageEl.querySelector('#focus-status'),
        focusStatusText: pageEl.querySelector('#focus-status-text'),
        pauseBtn: pageEl.querySelector('#btn-pause'),
        pauseLabel: pageEl.querySelector('#btn-pause-label'),
        restartBtn: pageEl.querySelector('[data-action="restart"]'),
        finishBtn: pageEl.querySelector('.practice-actions [data-action="finish"]'),
        live: {
          wpm: pageEl.querySelector('#live-wpm'), acc: pageEl.querySelector('#live-acc'), time: pageEl.querySelector('#live-time'),
          progress: pageEl.querySelector('#live-progress'), chars: pageEl.querySelector('#live-chars'), correct: pageEl.querySelector('#live-correct'),
          incorrect: pageEl.querySelector('#live-incorrect'), mistakes: pageEl.querySelector('#live-mistakes')
        }
      };
      spanList = Array.prototype.slice.call(els.text.querySelectorAll('.t-char'));
      if (spanList[0]) spanList[0].classList.add('is-current');
      renderMirror();
      lastAutoLine = -1; autoScrollBusyUntil = 0;
      scrollToCursor(true);

      // Listeners
      page.onKeydown = onKeydown;
      page.onRootClick = onRootClick;
      page.onBeforeInput = onBeforeInput;
      page.onInput = onInputFallback;
      page.onPaste = onPaste;
      page.onScroll = updatePassageChrome;
      page.onResize = onPracticeResize;
      els.scroll.addEventListener('scroll', page.onScroll, { passive: true });
      window.addEventListener('resize', page.onResize);
      // Listen at the document level so typing still works if focus slips off the capture area
      // (for example after clicking empty space on the page); interactive controls are ignored below.
      document.addEventListener('keydown', page.onKeydown, true);
      root.addEventListener('click', page.onRootClick);
      els.capture.addEventListener('beforeinput', page.onBeforeInput);
      els.capture.addEventListener('input', page.onInput);
      els.capture.addEventListener('paste', page.onPaste);
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('beforeunload', page.beforeUnload);

      showOverlay(PV.startOverlayHtml(settings));
      syncSettingTiles();
      updateControls();
      updateLive();
      setTimeout(function () { if (page.alive && (phase === 'idle' || phase === 'running')) focusCapture(); }, 40);
    }

    /* ---------------- State helpers ---------------- */
    function freshState() {
      stopTicker();
      activeMs = 0; runStart = null; startedAt = null; session = null; pendingSession = null;
      state = {
        pos: 0, states: new Array(text.length).fill(null),
        correctChars: 0, incorrectChars: 0, correctKeystrokes: 0, totalKeystrokes: 0, mistakes: 0
      };
    }
    function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
    function elapsedMs() { return Math.max(0, activeMs + (runStart != null && phase === 'running' ? now() - runStart : 0)); }
    function freezeTime() { if (runStart != null) { activeMs = Math.max(0, activeMs + (now() - runStart)); runStart = null; } }
    function startTicker() { stopTicker(); tickerId = setInterval(function () { if (page.alive && phase === 'running') updateLive(); }, 100); }
    function stopTicker() { if (tickerId != null) { clearInterval(tickerId); tickerId = null; } }
    function clearCountdown() { if (countdownTimer != null) { clearTimeout(countdownTimer); countdownTimer = null; } }
    function setPhase(next) {
      phase = next;
      if (pageEl) pageEl.setAttribute('data-phase', next);
      updateStatus();
    }
    function updateStatus() {
      if (!els || !els.focusStatusText) return;
      const map = {
        idle: ['Ready', 'ready'], countdown: ['Get ready', 'countdown'], running: ['Typing in progress', 'live'],
        paused: ['Paused', 'paused'], finishing: ['Saving…', 'live'], finished: ['Complete', 'done'], empty: ['—', 'ready']
      };
      const m = map[phase] || ['Ready', 'ready'];
      els.focusStatusText.textContent = m[0];
      els.focusStatus.setAttribute('data-kind', m[1]);
    }
    function showOverlay(html) {
      if (!els) return;
      els.overlay.innerHTML = html;
      els.overlay.hidden = false;
      els.overlay.classList.add('is-visible');
    }
    function hideOverlay() {
      if (!els) return;
      els.overlay.hidden = true;
      els.overlay.classList.remove('is-visible');
      els.overlay.innerHTML = '';
    }
    function focusCapture() {
      if (!els || !els.capture) return;
      if (phase === 'idle' || phase === 'countdown' || phase === 'running') {
        try { els.capture.focus({ preventScroll: true }); } catch (e) { try { els.capture.focus(); } catch (e2) { /* ignore */ } }
      }
    }
    function syncSettingTiles() {
      if (!els) return;
      const stage = els.live.wpm && els.live.wpm.closest('.live-tile');
      const acc = els.live.acc && els.live.acc.closest('.live-tile');
      if (stage) stage.hidden = !settings.showLiveWpm;
      if (acc) acc.hidden = !settings.showAccuracy;
      if (phase === 'idle' && els.overlay && !els.overlay.hidden) showOverlay(PV.startOverlayHtml(settings));
    }
    function updateControls() {
      if (!els) return;
      const canPause = phase === 'running' || phase === 'paused';
      els.pauseBtn.disabled = !canPause;
      els.pauseBtn.innerHTML = Icons.get(phase === 'paused' ? 'play' : 'pause', 15) + '<span id="btn-pause-label">' + (phase === 'paused' ? 'Resume' : 'Pause') + '</span>';
      els.finishBtn.disabled = !canPause;
      els.restartBtn.disabled = !(phase === 'idle' || phase === 'countdown' || canPause);
    }

    /* ---------------- Live statistics ---------------- */
    function metrics() {
      const len = text.length, pos = state.pos, ms = elapsedMs();
      const minutes = ms / 60000;
      const wpm = pos > 0 && ms > 0 ? (pos / 5) / minutes : 0;
      const cpm = pos > 0 && ms > 0 ? pos / minutes : 0;
      const acc = state.totalKeystrokes > 0 ? (state.correctKeystrokes / state.totalKeystrokes) * 100 : 100;
      const pct = len ? (pos / len) * 100 : 0;
      return { len: len, pos: pos, ms: ms, wpm: wpm, cpm: cpm, acc: acc, pct: pct };
    }
    function updateLive() {
      if (!els || !state) return;
      const m = metrics();
      els.live.wpm.textContent = U.formatDecimal(m.wpm, 1);
      els.live.acc.textContent = U.formatDecimal(m.acc, 1) + '%';
      els.live.time.textContent = U.formatTimer(m.ms);
      els.live.progress.textContent = Math.round(m.pct) + '%';
      els.live.chars.textContent = U.formatNumber(m.pos) + ' / ' + U.formatNumber(m.len);
      els.live.correct.textContent = U.formatNumber(state.correctChars);
      els.live.incorrect.textContent = U.formatNumber(state.incorrectChars);
      els.live.mistakes.textContent = U.formatNumber(state.mistakes);
      els.progressFill.style.width = U.clamp(m.pct, 0, 100).toFixed(2) + '%';
      els.progressTrack.setAttribute('aria-valuenow', String(Math.round(m.pct)));
      els.footMeta.textContent = U.formatNumber(m.pos) + ' / ' + U.formatNumber(m.len) + ' characters';
    }

    /* The passage panel stays read-only; typed feedback is mirrored in the typing box below. */
    function renderMirror() {
      if (!els || !els.mirror || !state) return;
      const pos = state.pos;
      if (!pos) {
        els.mirror.innerHTML = '<span class="type-placeholder">Start typing...</span>';
        els.mirror.scrollTop = 0;
        return;
      }
      // Group consecutive correct / incorrect characters into runs so the
      // browser wraps the mirrored text at word boundaries (not mid-word).
      let html = '';
      let run = '';
      let runOk = null;
      const flushRun = function () {
        if (!run) return;
        html += '<span class="' + (runOk ? 'is-correct' : 'is-incorrect') + '">' + U.esc(run) + '</span>';
        run = '';
      };
      for (let i = 0; i < pos; i++) {
        const ch = text[i];
        if (ch === '\n') { flushRun(); runOk = null; html += '<br>'; continue; }
        const ok = state.states[i] !== 'i';
        if (runOk !== null && ok !== runOk) flushRun();
        runOk = ok;
        run += ch;
      }
      flushRun();
      if (pos < text.length) html += '<span class="mirror-caret" aria-hidden="true"></span>';
      els.mirror.innerHTML = html;
      els.mirror.scrollTop = els.mirror.scrollHeight;
    }

    /* ---------------- Typing actions ---------------- */
    function handleChar(ch) {
      if (phase !== 'running' || !state || state.pos >= text.length) return;
      const idx = state.pos;
      const expected = text[idx];
      const ok = ch === expected;
      state.states[idx] = ok ? 'c' : 'i';
      if (ok) { state.correctChars++; state.correctKeystrokes++; }
      else { state.incorrectChars++; state.mistakes++; }
      state.totalKeystrokes++;
      T.Sound.key(ok);
      const span = spanList[idx];
      if (span) { span.classList.remove('is-current'); span.classList.add(ok ? 'is-correct' : 'is-incorrect'); }
      state.pos = idx + 1;
      const nextSpan = spanList[state.pos];
      if (nextSpan) nextSpan.classList.add('is-current');
      renderMirror();
      updateLive();
      scrollToCursor();
      if (state.pos >= text.length) finishSession(false);
    }
    function handleBackspace() {
      if (phase !== 'running' || !state || state.pos <= 0) return;
      const idx = state.pos - 1;
      const prevState = state.states[idx];
      if (prevState === 'c') state.correctChars = Math.max(0, state.correctChars - 1);
      else if (prevState === 'i') state.incorrectChars = Math.max(0, state.incorrectChars - 1);
      state.states[idx] = null;
      const span = spanList[idx];
      if (span) span.classList.remove('is-correct', 'is-incorrect');
      const oldCurrent = spanList[state.pos];
      if (oldCurrent) oldCurrent.classList.remove('is-current');
      if (span) span.classList.add('is-current');
      state.pos = idx;
      T.Sound.key(true);
      renderMirror();
      updateLive();
      scrollToCursor();
    }
    function feedTypedText(str) {
      const clean = String(str == null ? '' : str).replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
      for (let i = 0; i < clean.length; i++) {
        if (phase !== 'running') break;
        const ch = clean[i];
        if (ch === '\n' || ch.length === 1) handleChar(ch);
      }
    }
    /* ---------------- Passage auto-scroll + active line ---------------- */
    function passageMetrics() {
      if (!els || !els.scroll || !els.text) return null;
      const scroller = els.scroll;
      const lh = parseFloat(getComputedStyle(els.text).lineHeight);
      if (!isFinite(lh) || lh <= 0) return null;
      const cs = getComputedStyle(scroller);
      const padTop = parseFloat(cs.paddingTop) || 0, padBottom = parseFloat(cs.paddingBottom) || 0;
      const visibleLines = Math.max(1, Math.round((scroller.clientHeight - padTop - padBottom) / lh));
      // Keep the active line as the middle visible line, so the panel always
      // shows a couple of finished lines above and the upcoming text below.
      const anchor = Math.max(0, Math.floor((visibleLines - 1) / 2));
      return { lh: lh, anchor: anchor, visibleLines: visibleLines };
    }
    function currentLineIndex(lh) {
      const first = spanList[0];
      if (!first) return 0;
      const pos = state ? state.pos : 0;
      const span = spanList[Math.min(pos, spanList.length - 1)] || first;
      return Math.max(0, Math.round((span.offsetTop - first.offsetTop) / lh));
    }
    function updateActiveLineBand(lineIndex, lh) {
      if (!els || !els.band) return;
      els.band.style.top = (lineIndex * lh).toFixed(2) + 'px';
      els.band.style.height = lh.toFixed(2) + 'px';
    }
    function updatePassageChrome() {
      if (!els || !els.scroll || !els.frame) return;
      const sc = els.scroll;
      const max = sc.scrollHeight - sc.clientHeight;
      els.frame.classList.toggle('is-scrollable', max > 2);
      els.frame.classList.toggle('can-scroll-up', max > 2 && sc.scrollTop > 2);
      els.frame.classList.toggle('can-scroll-down', max > 2 && sc.scrollTop < max - 2);
    }
    /* Follow the active line: once the reader moves past the top anchor lines,
       each completed line eases the passage up by exactly one line. Backspace
       walks it back the same way; scrolling away manually is corrected on the
       next keystroke. */
    function scrollToCursor(instant) {
      if (!els || !els.scroll || !els.text) return;
      const m = passageMetrics();
      if (!m) return;
      const lineIndex = currentLineIndex(m.lh);
      updateActiveLineBand(lineIndex, m.lh);
      updatePassageChrome();
      if (!settings.autoScroll) return;
      const scroller = els.scroll;
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const desired = Math.min(max, Math.max(0, (lineIndex - m.anchor) * m.lh));
      if (Math.abs(scroller.scrollTop - desired) <= 2) { lastAutoLine = lineIndex; return; }
      if (instant || U.prefersReducedMotion()) {
        scroller.scrollTop = desired;
        lastAutoLine = lineIndex;
        return;
      }
      const nowMs = now();
      if (lineIndex !== lastAutoLine || nowMs >= autoScrollBusyUntil) {
        lastAutoLine = lineIndex;
        autoScrollBusyUntil = nowMs + 420;
        try { scroller.scrollTo({ top: desired, behavior: 'smooth' }); }
        catch (e) { scroller.scrollTop = desired; }
      }
    }
    function resetPassagePosition() {
      if (!els) return;
      lastAutoLine = -1; autoScrollBusyUntil = 0;
      if (els.scroll) els.scroll.scrollTop = 0;
      const m = passageMetrics();
      if (m) updateActiveLineBand(0, m.lh);
      updatePassageChrome();
    }
    function onPracticeResize() {
      if (!page.alive || !els) return;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = 0;
        if (!page.alive || !els) return;
        lastAutoLine = -1; autoScrollBusyUntil = 0;
        if (phase === 'finished' || phase === 'finishing') return;
        scrollToCursor(true);
      });
    }

    /* ---------------- Starting / countdown ---------------- */
    function beginCountdown() {
      if (phase !== 'idle' && phase !== 'countdown') return;
      clearCountdown();
      setPhase('countdown');
      updateControls();
      let remaining = Math.max(1, Number(settings.countdown) || 3);
      const draw = function (value, go) {
        if (!page.alive || !els) return;
        showOverlay(PV.countdownOverlayHtml(value, go));
      };
      draw(remaining, false);
      T.Sound.countdown();
      const stepDown = function () {
        if (!page.alive || phase !== 'countdown') return;
        remaining -= 1;
        if (remaining >= 1) {
          draw(remaining, false);
          T.Sound.countdown();
          countdownTimer = setTimeout(stepDown, 750);
        } else {
          draw('Go!', true);
          T.Sound.go();
          countdownTimer = setTimeout(function () { if (page.alive && phase === 'countdown') beginRunning(); }, 430);
        }
      };
      countdownTimer = setTimeout(stepDown, 750);
    }
    function beginRunning() {
      if (phase === 'running') return;
      if (phase === 'finished' || phase === 'finishing' || phase === 'empty') return;
      clearCountdown();
      hideOverlay();
      if (!startedAt) startedAt = new Date().toISOString();
      activeMs = 0; // a fresh run always starts from zero; paused segments are folded in on pause
      runStart = now();
      setPhase('running');
      startTicker();
      updateControls();
      updateLive();
      focusCapture();
    }
    function startFromIdle() {
      if (phase !== 'idle') return;
      if (!state) freshState();
      hideOverlay();
      setPhase('running');
      if (!startedAt) startedAt = new Date().toISOString();
      runStart = now();
      startTicker();
      updateControls();
      updateLive();
      focusCapture();
    }
    function startFlow() {
      if (phase !== 'idle') return;
      if (!state) freshState();
      if ((Number(settings.countdown) || 0) > 0) {
        // Keep mobile keyboards open by focusing the capture inside the user gesture.
        focusCapture();
        hideOverlay();
        beginCountdown();
      } else {
        hideOverlay();
        setPhase('running');
        if (!startedAt) startedAt = new Date().toISOString();
        runStart = now();
        startTicker();
        updateControls();
        updateLive();
        focusCapture();
      }
    }
    function pauseSession() {
      if (phase !== 'running') return;
      freezeTime();
      stopTicker();
      setPhase('paused');
      showOverlay(PV.pauseOverlayHtml());
      updateControls();
      updateLive();
      try { els.capture.blur(); } catch (e) { /* ignore */ }
    }
    function resumeSession() {
      if (phase !== 'paused') return;
      hideOverlay();
      runStart = now();
      setPhase('running');
      startTicker();
      updateControls();
      updateLive();
      focusCapture();
    }
    function cancelCountdownToIdle() {
      clearCountdown();
      if (phase === 'countdown') resetToIdle();
    }
    function resetToIdle() {
      clearCountdown();
      stopTicker();
      activeMs = 0; runStart = null;
      freshState();
      if (!els) return;
      spanList.forEach(function (s) { s.classList.remove('is-correct', 'is-incorrect', 'is-current'); });
      if (spanList[0]) spanList[0].classList.add('is-current');
      resetPassagePosition();
      renderMirror();
      els.resultRoot.hidden = true; els.resultRoot.innerHTML = '';
      els.card.hidden = false; els.actions.hidden = false;
      setPhase('idle');
      showOverlay(PV.startOverlayHtml(settings));
      updateControls();
      updateLive();
      setTimeout(function () { if (page.alive && phase === 'idle') focusCapture(); }, 30);
    }

    /* ---------------- Finish + save ---------------- */
    async function finishFlow() {
      if (phase !== 'running' && phase !== 'paused') return;
      if (!state || state.pos === 0) {
        App.toast('Type at least one character before ending the session.', 'info', { title: 'Nothing to save yet' });
        return;
      }
      const wasRunning = phase === 'running';
      if (wasRunning) pauseSession();
      const m = metrics();
      const ok = await App.confirm({
        title: 'Finish this session early?',
        message: 'You have typed <strong>' + U.formatNumber(m.pos) + ' of ' + U.formatNumber(m.len) + '</strong> characters (' + Math.round(m.pct) + '%). Your session will be saved as partial practice with your current WPM and accuracy.',
        note: 'Want a full result? Choose “Keep Typing” — partial sessions are marked in your history.',
        confirmText: 'Finish & Save', cancelText: 'Keep Typing', icon: 'flag'
      });
      if (!page.alive) return;
      if (!ok) {
        if (wasRunning && phase === 'paused') resumeSession();
        return;
      }
      finishSession(true);
    }

    async function finishSession(partial) {
      if (phase === 'finished' || phase === 'finishing' || !state) return;
      if (runStart != null) freezeTime();
      stopTicker();
      clearCountdown();
      setPhase('finishing');
      updateControls();
      const len = text.length, pos = state.pos, ms = Math.max(0, activeMs);
      const minutes = ms / 60000;
      const wpm = ms > 0 ? (pos / 5) / minutes : 0;
      const cpm = ms > 0 ? pos / minutes : 0;
      const acc = state.totalKeystrokes > 0 ? (state.correctKeystrokes / state.totalKeystrokes) * 100 : 100;
      const done = pos >= len;
      const isPartial = partial === true || !done;
      const totalWords = U.countWords(text);
      const wordsTyped = isPartial ? Math.min(totalWords, U.countWords(text.slice(0, pos))) : totalWords;
      const nowIso = new Date().toISOString();
      const sess = {
        id: U.uid('s'), paragraphId: paragraph.id, paragraphTitle: paragraph.title, category: paragraph.category, difficulty: paragraph.difficulty,
        startedAt: startedAt || nowIso, completedAt: nowIso, durationMs: Math.round(ms),
        wpm: U.round(wpm, 1), accuracy: U.round(U.clamp(acc, 0, 100), 1), cpm: Math.round(cpm),
        correctChars: state.correctChars, incorrectChars: state.incorrectChars, typedChars: pos, totalChars: len,
        totalWords: totalWords, wordsTyped: wordsTyped,
        correctKeystrokes: state.correctKeystrokes, totalKeystrokes: state.totalKeystrokes, mistakes: state.mistakes,
        completion: len ? U.round((pos / len) * 100, 1) : 100, partial: isPartial
      };

      const comparable = knownSessions.filter(function (s) { return s.paragraphId === sess.paragraphId; });
      const completed = comparable.filter(function (s) { return !s.partial; });
      const pool = completed.length ? completed : comparable;
      const prevBestWpm = pool.reduce(function (m, s) { return Math.max(m, Number(s.wpm) || 0); }, 0);
      const prevBestAcc = pool.reduce(function (m, s) { return Math.max(m, Number(s.accuracy) || 0); }, 0);
      const comparison = {
        hasPrevious: pool.length > 0, prevBestWpm: U.round(prevBestWpm, 1), prevBestAcc: U.round(prevBestAcc, 1),
        deltaWpm: U.round(sess.wpm - prevBestWpm, 1), deltaAcc: U.round(sess.accuracy - prevBestAcc, 1)
      };

      session = sess; pendingSession = sess; saving = true;
      let saved = false, saveError = '';
      try {
        await DB.recordSession(sess);
        saved = true; pendingSession = null;
        knownSessions.unshift(sess);
        try { await App.updateSettings({ lastParagraphId: sess.paragraphId }); } catch (setErr) { console.warn('Could not store last paragraph', setErr); }
        App.refreshSidebar();
        T.Sound.success();
      } catch (err) {
        console.error('Could not save practice session', err);
        saveError = err && err.message ? err.message : 'Local storage rejected the write.';
        T.Sound.error();
        App.toast('Your session could not be saved. ' + saveError, 'error', { title: 'Save failed' });
      } finally { saving = false; }

      if (!page.alive) return;
      currentComparison = comparison; currentSaved = saved; currentSaveError = saveError;
      hideOverlay();
      setPhase('finished');
      updateControls();
      showResults();

      if (saved) {
        if (isPartial) App.toast('Partial session saved — ' + sess.wpm + ' WPM at ' + sess.accuracy + '% accuracy.', 'info', { title: 'Progress saved' });
        else if (!comparison.hasPrevious) App.toast('Baseline set at ' + sess.wpm + ' WPM. Practise again to beat it!', 'success', { title: 'Session saved' });
        else if (comparison.deltaWpm > 0) App.toast('New personal best on this paragraph — up ' + comparison.deltaWpm + ' WPM!', 'success', { title: 'New personal best' });
        else App.toast('Session saved — ' + sess.wpm + ' WPM at ' + sess.accuracy + '% accuracy.', 'success', { title: 'Session complete' });
      }
    }

    function showResults() {
      if (!els || !session) return;
      const hasOther = paragraphs.some(function (p) { return p.id !== paragraph.id; });
      els.card.hidden = true;
      els.actions.hidden = true;
      els.resultRoot.hidden = false;
      els.resultRoot.innerHTML = PV.resultHtml({ session: session, comparison: currentComparison, saved: currentSaved, saveError: currentSaveError, hasOtherParagraph: hasOther });
      els.resultRoot.setAttribute('tabindex', '-1');
      updateStatus();
      try { els.resultRoot.scrollIntoView({ block: 'start', behavior: U.prefersReducedMotion() ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ }
      try { els.resultRoot.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }

    async function retrySave() {
      if (saving || !pendingSession) return;
      saving = true;
      const btn = els.resultRoot.querySelector('[data-action="retry-save"]');
      if (btn) { btn.disabled = true; btn.innerHTML = Icons.get('refresh', 14, 'spin') + '<span>Saving…</span>'; }
      try {
        await DB.recordSession(pendingSession);
        knownSessions.unshift(pendingSession);
        pendingSession = null; currentSaved = true; currentSaveError = '';
        try { await App.updateSettings({ lastParagraphId: session.paragraphId }); } catch (setErr) { console.warn('Could not store last paragraph', setErr); }
        App.refreshSidebar();
        T.Sound.success();
        App.toast('Session saved to your local practice history.', 'success', { title: 'Saved' });
        if (page.alive) showResults();
      } catch (err) {
        console.error('Retry save failed', err);
        currentSaveError = err && err.message ? err.message : 'Local storage rejected the write.';
        App.toast('Still could not save this session. ' + currentSaveError, 'error', { title: 'Save failed' });
        if (page.alive) showResults();
      } finally { saving = false; }
    }

    /* ---------------- Restart flow ---------------- */
    async function restartFlow() {
      if (phase === 'countdown') { cancelCountdownToIdle(); return; }
      if (phase === 'finished') { resetToIdle(); return; }
      if (phase !== 'running' && phase !== 'paused') return;
      const hasAny = state && (state.pos > 0 || state.totalKeystrokes > 0 || elapsedMs() > 400);
      if (!hasAny) { resetToIdle(); return; }
      const wasRunning = phase === 'running';
      if (wasRunning) pauseSession();
      const m = metrics();
      const ok = await App.confirm({
        title: 'Restart this session?',
        message: 'Your current progress — <strong>' + U.formatNumber(m.pos) + ' of ' + U.formatNumber(m.len) + ' characters (' + Math.round(m.pct) + '%)</strong> — will be cleared. This attempt will not be saved to your history.',
        confirmText: 'Restart Session', cancelText: 'Keep Going', danger: true, icon: 'rotate'
      });
      if (!page.alive) return;
      if (!ok) { if (wasRunning && phase === 'paused') resumeSession(); return; }
      resetToIdle();
    }

    /* ---------------- Input handling ---------------- */
    function onVisibility() {
      if (document.hidden && page.alive && phase === 'running') pauseSession();
    }
    function onKeydown(e) {
      if (!page.alive) return;
      const key = e.key;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.isComposing || key === 'Process' || key === 'Unidentified' || e.keyCode === 229) return;
      const target = e.target;
      const isInteractive = !!(target && target.closest && target.closest('button, a, input, select, textarea') && target !== els.capture);

      if (phase === 'idle') {
        if (isInteractive) return; // let buttons and links work normally with Space / Enter
        if (key === 'Backspace') { e.preventDefault(); return; }
        if (key === 'Enter') {
          e.preventDefault();
          if ((Number(settings.countdown) || 0) > 0) beginCountdownAndKeepFocus(); else { startFromIdle(); handleChar('\n'); }
        } else if (key.length === 1) {
          e.preventDefault();
          if ((Number(settings.countdown) || 0) > 0) beginCountdownAndKeepFocus(); else { startFromIdle(); handleChar(key); }
        }
        return;
      }
      if (phase === 'countdown') {
        if (isInteractive && (key === ' ' || key === 'Enter')) return;
        if (key === 'Escape') { e.preventDefault(); cancelCountdownToIdle(); return; }
        if (key === 'Enter' || key === 'Backspace' || key.length === 1) e.preventDefault();
        return;
      }
      if (phase !== 'running') return;
      if (key === 'Backspace') { e.preventDefault(); handleBackspace(); return; }
      if (key === 'Enter') { e.preventDefault(); handleChar('\n'); return; }
      if (key.length === 1) { e.preventDefault(); handleChar(key); return; }
    }
    function beginCountdownAndKeepFocus() {
      hideOverlay();
      beginCountdown();
    }
    function onBeforeInput(e) {
      if (!page.alive || !state) return;
      const type = e.inputType || '';
      if (phase !== 'running' && phase !== 'idle') return;
      if (type === 'insertText' && typeof e.data === 'string' && e.data.length) {
        e.preventDefault();
        if (phase === 'idle') {
          if ((Number(settings.countdown) || 0) > 0) { hideOverlay(); beginCountdown(); return; }
          startFromIdle();
        }
        feedTypedText(e.data);
        return;
      }
      if (type === 'insertLineBreak' || type === 'insertParagraph') {
        e.preventDefault();
        if (phase === 'idle') {
          if ((Number(settings.countdown) || 0) > 0) { hideOverlay(); beginCountdown(); return; }
          startFromIdle();
        }
        handleChar('\n');
        return;
      }
      if (type === 'deleteContentBackward') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (type === 'insertFromPaste' || type === 'insertFromDrop') {
        e.preventDefault();
        if (!settings.allowPaste) notifyPasteBlocked();
        return;
      }
      if (phase === 'running' && type.indexOf('Composition') < 0) {
        // Keep the capture empty so typed text never accumulates or leaks into the paragraph.
        if (type !== 'insertCompositionText') e.preventDefault();
      }
    }
    function onInputFallback() {
      if (!page.alive || !els || !state) return;
      const value = els.capture.value;
      if (!value) return;
      els.capture.value = '';
      if (phase === 'paused' || phase === 'finished' || phase === 'finishing' || phase === 'countdown') return;
      if (phase === 'idle') {
        if ((Number(settings.countdown) || 0) > 0) { hideOverlay(); beginCountdown(); return; }
        startFromIdle();
      }
      if (phase === 'running') feedTypedText(value);
    }
    function notifyPasteBlocked() {
      const t = Date.now();
      if (t - lastPasteNotice < 2500) return;
      lastPasteNotice = t;
      T.Sound.error();
      App.toast('Pasting is switched off during practice so your speed and accuracy stay honest. You can allow pasting in Settings.', 'warning', { title: 'Paste blocked' });
    }
    function onPaste(e) {
      if (!page.alive || !state) return;
      if (phase !== 'idle' && phase !== 'running') return;
      e.preventDefault();
      if (!settings.allowPaste) { notifyPasteBlocked(); return; }
      let clip = '';
      try { clip = e.clipboardData ? e.clipboardData.getData('text/plain') : ''; } catch (err) { clip = ''; }
      clip = String(clip || '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
      if (!clip) return;
      if (phase === 'idle') {
        if ((Number(settings.countdown) || 0) > 0) { hideOverlay(); beginCountdown(); return; }
        startFromIdle();
      }
      feedTypedText(clip);
    }

    function onRootClick(e) {
      if (!page.alive || !els) return;
      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn && !actionBtn.disabled) {
        const action = actionBtn.getAttribute('data-action');
        if (action === 'start') { e.preventDefault(); startFlow(); return; }
        if (action === 'resume') { e.preventDefault(); resumeSession(); return; }
        if (action === 'pause') {
          if (phase === 'running') pauseSession();
          else if (phase === 'paused') resumeSession();
          return;
        }
        if (action === 'restart') { e.preventDefault(); restartFlow(); return; }
        if (action === 'finish') { e.preventDefault(); finishFlow(); return; }
        if (action === 'exit') { e.preventDefault(); App.navigate('/library'); return; }
        if (action === 'again') { e.preventDefault(); resetToIdle(); return; }
        if (action === 'next') {
          e.preventDefault();
          const others = paragraphs.filter(function (p) { return p.id !== paragraph.id; });
          const next = U.pickRandomParagraph(others, settings);
          if (!next) { App.toast('Add another paragraph to unlock “Next Paragraph”.', 'info'); return; }
          App.navigate('/practice?p=' + encodeURIComponent(next.id));
          return;
        }
        if (action === 'details') { e.preventDefault(); if (session) App.showSessionDetail(session); return; }
        if (action === 'retry-save') { e.preventDefault(); retrySave(); return; }
        return;
      }
      // Clicking the typing stage outside controls should always return focus to the capture.
      if ((phase === 'running' || phase === 'idle') && e.target.closest && e.target.closest('#practice-stage')) focusCapture();
    }

    return page;
  }

  T.Practice = { openPicker: openPicker };
  App.registerPage('/practice', { title: 'Typing Practice', eyebrow: 'Practice', render: renderPractice });
})();
