/* Typeora — application shell: boot, router, theme, dialogs, toasts, sound and shared chrome. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils;
  const DB = T.DB;
  const Icons = T.Icons;

  const routes = {};
  let appSettings = Object.assign({}, DB.DEFAULT_SETTINGS);
  let currentPage = null;
  let currentDef = null;
  let currentPath = '/dashboard';
  let currentHash = '#/dashboard';
  let renderToken = 0;
  let approvedHash = null;
  let shellBound = false;
  let activeModal = null;
  let modalSeq = 0;
  let booted = false;

  const media = (window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false, addEventListener: null });

  /* ====================================================================== */
  /* Sound                                                                  */
  /* ====================================================================== */
  const Sound = (function () {
    let ctx = null;
    function getCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try { ctx = new AC(); } catch (e) { return null; }
      }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
      return ctx;
    }
    function tone(freq, duration, type, gain, delay) {
      const c = getCtx();
      if (!c) return;
      try {
        const t0 = c.currentTime + (delay || 0) / 1000;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.04), t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        osc.connect(g); g.connect(c.destination);
        osc.start(t0); osc.stop(t0 + duration + 0.03);
      } catch (e) { /* audio is a progressive enhancement */ }
    }
    return {
      key: function (ok) {
        if (!appSettings.keyboardSounds) return;
        if (ok) tone(680 + Math.random() * 70, 0.035, 'triangle', 0.032, 0);
        else tone(170, 0.09, 'sawtooth', 0.032, 0);
      },
      click: function () { if (appSettings.soundEffects) tone(520, 0.045, 'sine', 0.022, 0); },
      error: function () { if (appSettings.soundEffects) { tone(210, 0.11, 'triangle', 0.042, 0); tone(160, 0.14, 'triangle', 0.03, 90); } },
      success: function () {
        if (!appSettings.soundEffects) return;
        tone(523.25, 0.14, 'sine', 0.05, 0); tone(659.25, 0.16, 'sine', 0.048, 95); tone(783.99, 0.26, 'sine', 0.05, 185);
      },
      countdown: function () { if (appSettings.soundEffects) tone(560, 0.08, 'sine', 0.038, 0); },
      go: function () { if (appSettings.soundEffects) tone(820, 0.16, 'sine', 0.05, 0); }
    };
  })();

  /* ====================================================================== */
  /* Theme + settings                                                       */
  /* ====================================================================== */
  function resolveTheme(pref) {
    if (pref === 'system') return media.matches ? 'dark' : 'light';
    return pref === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(pref, persistCache) {
    const resolved = resolveTheme(pref);
    const html = document.documentElement;
    html.setAttribute('data-theme', resolved);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#090E1A' : '#F6F8FC');
    if (persistCache !== false) {
      try { localStorage.setItem('typeora.theme', pref || 'light'); } catch (e) { /* ignore */ }
    }
    const isDark = resolved === 'dark';
    const icoName = isDark ? 'sun' : 'moon';
    const label = isDark ? 'Light mode' : 'Dark mode';
    const sidebarIcon = document.querySelector('#sidebar-theme-toggle [data-icon], #sidebar-theme-toggle .ico');
    if (sidebarIcon) sidebarIcon.innerHTML = Icons.get(icoName, 17);
    const sidebarLabel = document.getElementById('sidebar-theme-label');
    if (sidebarLabel) sidebarLabel.textContent = label;
    const sidebarBtn = document.getElementById('sidebar-theme-toggle');
    if (sidebarBtn) sidebarBtn.setAttribute('aria-label', 'Switch to ' + label.toLowerCase());
    document.querySelectorAll('.topbar-theme').forEach(function (btn) {
      btn.innerHTML = Icons.get(icoName, 18);
      btn.setAttribute('aria-label', 'Switch to ' + label.toLowerCase());
      btn.setAttribute('title', 'Switch to ' + label.toLowerCase());
    });
  }

  function updateProfileUI() {
    const name = appSettings.profileName || 'Local Typist';
    const nameEl = document.getElementById('sidebar-profile-name');
    const avatarEl = document.getElementById('sidebar-avatar');
    if (nameEl) nameEl.textContent = name;
    if (avatarEl) avatarEl.textContent = U.initials(name);
  }

  function applySettings(settings) {
    const s = settings || appSettings;
    document.documentElement.setAttribute('data-typing-color', s.typingColor || 'classic');
    document.documentElement.style.setProperty('--type-font-size', (Number(s.fontSize) || 24) + 'px');
    try {
      localStorage.setItem('typeora.typingColor', s.typingColor || 'classic');
      localStorage.setItem('typeora.fontSize', String(Number(s.fontSize) || 24));
    } catch (e) { /* ignore */ }
    applyTheme(s.theme || 'light');
    updateProfileUI();
  }

  function notifySettingsChange(patch) {
    if (currentPage && typeof currentPage.onSettingsChange === 'function') {
      try { currentPage.onSettingsChange(appSettings, patch || {}); } catch (err) { console.error(err); }
    }
  }

  async function updateSettings(patch) {
    const prev = appSettings;
    try {
      appSettings = await DB.saveSettings(patch);
    } catch (err) {
      appSettings = prev;
      applySettings(prev);
      throw err;
    }
    applySettings(appSettings);
    notifySettingsChange(patch || {});
    return appSettings;
  }

  async function toggleTheme() {
    const resolved = resolveTheme(appSettings.theme);
    const next = resolved === 'dark' ? 'light' : 'dark';
    Sound.click();
    try {
      await updateSettings({ theme: next });
    } catch (err) {
      toast('Could not save the theme preference. ' + (err && err.message ? err.message : ''), 'error');
    }
  }

  /* ====================================================================== */
  /* Toasts                                                                 */
  /* ====================================================================== */
  const TOAST_META = {
    success: { icon: 'check-circle', title: 'Success' },
    error: { icon: 'alert-circle', title: 'Something went wrong' },
    warning: { icon: 'alert-triangle', title: 'Heads up' },
    info: { icon: 'info', title: 'Notice' }
  };

  function toast(message, type, opts) {
    const region = document.getElementById('toast-root');
    if (!region) return function () {};
    const kind = TOAST_META[type] ? type : 'info';
    const meta = TOAST_META[kind];
    const o = opts || {};
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    const title = o.title !== undefined ? o.title : meta.title;
    el.innerHTML = '<span class="toast-icon">' + Icons.get(o.icon || meta.icon, 17) + '</span>' +
      '<div class="toast-content">' + (title ? '<div class="toast-title">' + U.esc(title) + '</div>' : '') +
      '<div class="toast-message">' + U.esc(message == null ? '' : message) + '</div></div>' +
      '<button type="button" class="icon-btn sm toast-close" aria-label="Dismiss notification">' + Icons.get('x', 15) + '</button>';
    region.appendChild(el);
    while (region.children.length > 4) region.removeChild(region.firstElementChild);

    let timer = null;
    let removed = false;
    function dismiss() {
      if (removed) return;
      removed = true;
      clearTimeout(timer);
      el.classList.add('is-leaving');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 240);
    }
    function arm(ms) { clearTimeout(timer); timer = setTimeout(dismiss, ms); }
    arm(o.duration != null ? o.duration : (kind === 'error' ? 6500 : 4200));
    el.addEventListener('mouseenter', function () { clearTimeout(timer); });
    el.addEventListener('mouseleave', function () { arm(1500); });
    el.querySelector('.toast-close').addEventListener('click', dismiss);
    return dismiss;
  }

  /* ====================================================================== */
  /* Modals                                                                 */
  /* ====================================================================== */
  const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function forceRemoveModal(controller) {
    if (!controller) return;
    controller._closed = true;
    if (controller.keyHandler) document.removeEventListener('keydown', controller.keyHandler, true);
    if (controller.backdrop && controller.backdrop.parentNode) controller.backdrop.parentNode.removeChild(controller.backdrop);
    if (!document.querySelector('.modal-backdrop')) document.documentElement.classList.remove('modal-open');
    if (activeModal === controller) activeModal = null;
  }

  function openModal(opts) {
    const o = opts || {};
    if (activeModal) forceRemoveModal(activeModal);
    const root = document.getElementById('modal-root');
    const id = 'modal-title-' + (++modalSeq);
    const dismissible = o.dismissible !== false;
    const actions = o.actions || [];
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';

    const actionsHtml = actions.map(function (a, i) {
      return '<button type="button" class="btn ' + (a.variant || 'btn-secondary') + (a.className ? ' ' + a.className : '') + '" data-modal-action="' + i + '"' + (a.autofocus ? ' data-autofocus' : '') + (a.id ? ' id="' + U.attr(a.id) + '"' : '') + '>' +
        (a.icon ? Icons.get(a.icon, 16) : '') + '<span>' + U.esc(a.label) + '</span></button>';
    }).join('');

    backdrop.innerHTML =
      '<div class="modal ' + (o.size === 'sm' ? 'modal-sm' : o.size === 'lg' ? 'modal-lg' : o.size === 'xl' ? 'modal-xl' : '') + '" role="dialog" aria-modal="true" aria-labelledby="' + id + '" tabindex="-1">' +
        '<div class="modal-header">' +
          (o.icon ? '<span class="modal-icon ' + (o.iconTone || '') + '">' + Icons.get(o.icon, 21) + '</span>' : '') +
          '<div class="modal-heading"><h2 class="modal-title" id="' + id + '">' + U.esc(o.title || '') + '</h2>' +
          (o.subtitle ? '<p class="modal-subtitle">' + U.esc(o.subtitle) + '</p>' : '') + '</div>' +
          (dismissible ? '<button type="button" class="icon-btn sm modal-close" data-modal-close aria-label="Close dialog">' + Icons.get('x', 17) + '</button>' : '') +
        '</div>' +
        '<div class="modal-body">' + (o.body || '') + '</div>' +
        (actionsHtml || o.footerHtml ? '<div class="modal-footer">' + (o.footerLeftHtml || '') + actionsHtml + '</div>' : '') +
      '</div>';

    root.appendChild(backdrop);
    document.documentElement.classList.add('modal-open');
    const modalEl = backdrop.querySelector('.modal');
    const previousActive = document.activeElement;

    const controller = {
      backdrop: backdrop, modal: modalEl, body: backdrop.querySelector('.modal-body'), _closed: false, _closing: false,
      close: function (result) {
        if (controller._closed || controller._closing) return;
        controller._closing = true;
        backdrop.classList.add('is-closing');
        if (controller.keyHandler) document.removeEventListener('keydown', controller.keyHandler, true);
        setTimeout(function () {
          const wasActive = activeModal === controller;
          forceRemoveModal(controller);
          if (wasActive && previousActive && typeof previousActive.focus === 'function' && document.contains(previousActive)) {
            try { previousActive.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
          }
          if (typeof o.onClose === 'function') {
            try { o.onClose(result); } catch (err) { console.error(err); }
          }
        }, 170);
      }
    };

    controller.keyHandler = function (e) {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        if (dismissible) controller.close('dismiss');
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = Array.prototype.slice.call(modalEl.querySelectorAll(FOCUSABLE)).filter(function (n) {
        return !n.hasAttribute('disabled') && n.getClientRects().length > 0;
      });
      if (!nodes.length) { e.preventDefault(); modalEl.focus(); return; }
      const first = nodes[0], last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (!modalEl.contains(active)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', controller.keyHandler, true);

    backdrop.addEventListener('mousedown', function (e) {
      if (e.target === backdrop && dismissible) controller.close('dismiss');
    });
    backdrop.addEventListener('click', function (e) {
      const closeBtn = e.target.closest('[data-modal-close]');
      if (closeBtn) { controller.close('dismiss'); return; }
      const actionBtn = e.target.closest('[data-modal-action]');
      if (!actionBtn) return;
      const idx = Number(actionBtn.getAttribute('data-modal-action'));
      const action = actions[idx];
      if (!action) return;
      if (action.onClick) {
        const res = action.onClick({ close: controller.close, modal: modalEl, controller: controller, button: actionBtn, event: e });
        if (res && typeof res.then === 'function') {
          actionBtn.disabled = true;
          res.then(function (r) {
            actionBtn.disabled = false;
            if (r !== false && action.close !== false) controller.close(action.value);
          }, function (err) {
            actionBtn.disabled = false;
            if (err) console.error(err);
          });
        } else if (res !== false && action.close !== false) {
          controller.close(action.value);
        }
      } else if (action.close !== false) {
        controller.close(action.value);
      }
    });

    activeModal = controller;

    // Initial focus
    setTimeout(function () {
      if (controller._closed || controller._closing) return;
      let target = null;
      if (o.initialFocus) target = modalEl.querySelector(o.initialFocus);
      if (!target) target = modalEl.querySelector('[data-autofocus]');
      if (!target) target = modalEl.querySelector('.modal-body input:not([type="hidden"]):not([disabled]), .modal-body select:not([disabled]), .modal-body textarea:not([disabled])');
      if (!target) target = modalEl;
      try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      if (o.onOpen) { try { o.onOpen(controller); } catch (err) { console.error(err); } }
    }, 30);

    return controller;
  }

  function closeAllModalsImmediate() {
    if (activeModal) forceRemoveModal(activeModal);
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
    document.documentElement.classList.remove('modal-open');
  }

  function confirmDialog(opts) {
    const o = opts || {};
    return new Promise(function (resolve) {
      let settled = false;
      function finish(value) { if (settled) return; settled = true; resolve(value); }
      const body = '<div class="confirm-copy">' + (o.message || '') + '</div>' +
        (o.note ? '<div class="modal-note ' + (o.noteTone || '') + '">' + Icons.get(o.noteIcon || 'info', 16) + '<span>' + o.note + '</span></div>' : '');
      openModal({
        size: 'sm',
        icon: o.icon || (o.danger ? 'alert-triangle' : 'info'),
        iconTone: o.danger ? 'danger' : (o.iconTone || ''),
        title: o.title || 'Are you sure?',
        body: body,
        dismissible: true,
        onClose: function () { finish(false); },
        actions: [
          { label: o.cancelText || 'Cancel', variant: 'btn-secondary', autofocus: true, onClick: function (c) { finish(false); c.close(); } },
          { label: o.confirmText || 'Confirm', variant: o.danger ? 'btn-danger' : 'btn-primary', onClick: function (c) { finish(true); c.close(); } }
        ]
      });
    });
  }

  async function showSessionDetail(session) {
    if (!session) return;
    let paragraphExists = false;
    try { paragraphExists = !!(await DB.getParagraph(session.paragraphId)); } catch (e) { paragraphExists = false; }
    const s = session;
    const elapsedMinutes = Math.max(1000, Number(s.durationMs) || 0) / 60000;
    const grossWpm = ((Number(s.typedChars) || 0) / 5) / elapsedMinutes;
    const missingChars = Math.max(0, (Number(s.totalChars) || 0) - (Number(s.typedChars) || 0));
    const extraChars = Math.max(0, (Number(s.typedChars) || 0) - (Number(s.totalChars) || 0));
    const partialBadge = s.partial ? '<span class="badge badge-warning">Partial · ' + U.formatDecimal(s.completion, 0) + '%</span>' : '<span class="badge badge-success">Completed</span>';
    const modeBadge = s.mode === 'test' ? '<span class="badge badge-primary">' + Icons.get('timer', 12) + ' Timed test</span>' : '';
    const hero = '<div class="detail-hero">' +
      '<div class="detail-hero-main"><span class="detail-hero-label">Words per minute</span><span class="detail-hero-value">' + U.esc(U.formatDecimal(s.wpm, 1)) + '<small>WPM</small></span></div>' +
      '<div class="detail-hero-side">' +
        '<div><span class="detail-hero-label">Accuracy</span><strong>' + U.esc(U.formatDecimal(s.accuracy, 1)) + '%</strong></div>' +
        '<div><span class="detail-hero-label">Active time</span><strong>' + U.esc(U.formatTimer(s.durationMs)) + '</strong></div>' +
      '</div></div>';
    function item(label, value, extra) {
      return '<div class="detail-item' + (extra ? ' ' + extra : '') + '"><span class="detail-label">' + U.esc(label) + '</span><span class="detail-value">' + value + '</span></div>';
    }
    const body = hero +
      '<div class="detail-paragraph"><div class="detail-paragraph-title">' + U.esc(s.paragraphTitle || 'Untitled paragraph') + '</div>' +
        '<div class="detail-badges">' + U.categoryBadge(s.category || 'General English') + U.difficultyBadge(s.difficulty || 'Beginner') + modeBadge + partialBadge + '</div></div>' +
      '<div class="detail-grid">' +
        item('Completed on', U.esc(U.formatDateTime(s.completedAt))) +
        item('Started at', U.esc(U.formatDateTime(s.startedAt))) +
        item('Gross WPM', U.esc(U.formatDecimal(grossWpm, 1))) +
        (s.mode === 'test' ? item('Test length', U.esc(U.formatTimer(s.timeLimitMs || 0)) + (s.timedOut ? ' <small>clock expired</small>' : '')) : '') +
        item('Completion', U.esc(U.formatDecimal(s.completion, 1)) + '%') +
        item('Words typed', U.esc(U.formatNumber(s.wordsTyped || 0)) + (s.totalWords ? ' <small>of ' + U.esc(U.formatNumber(s.totalWords)) + '</small>' : '')) +
        item('Characters typed', U.esc(U.formatNumber(s.typedChars || 0)) + (s.totalChars ? ' <small>of ' + U.esc(U.formatNumber(s.totalChars)) + '</small>' : '')) +
        item('Correct characters', '<span class="text-success">' + U.esc(U.formatNumber(s.correctChars || 0)) + '</span>') +
        item('Incorrect characters', '<span class="' + ((s.incorrectChars || 0) > 0 ? 'text-error' : '') + '">' + U.esc(U.formatNumber(s.incorrectChars || 0)) + '</span>') +
        item('Missing characters', U.esc(U.formatNumber(missingChars))) +
        item('Extra characters', U.esc(U.formatNumber(extraChars))) +
        item('Mistakes made', U.esc(U.formatNumber(s.mistakes || 0)) + ' <small>keystrokes</small>') +
        item('Keystroke accuracy', U.esc(U.formatNumber(s.correctKeystrokes || 0)) + ' <small>correct of ' + U.esc(U.formatNumber(s.totalKeystrokes || 0)) + '</small>') +
        item('Characters per minute', U.esc(U.formatNumber(s.cpm || 0)) + ' <small>CPM</small>') +
      '</div>' +
      (!paragraphExists ? '<div class="modal-note">' + Icons.get('info', 16) + '<span>This paragraph is no longer in your library, but its practice history has been kept.</span></div>' : '') +
      '<p class="detail-session-id">Session ID · ' + U.esc(s.id) + '</p>';

    const actions = [];
    if (paragraphExists) {
      actions.push({
        label: s.mode === 'test' ? 'Retake Test' : 'Practice Again', variant: 'btn-primary', icon: s.mode === 'test' ? 'timer' : 'play',
        onClick: function (c) {
          c.close();
          navigate((s.mode === 'test' ? '/test?p=' : '/practice?p=') + encodeURIComponent(s.paragraphId));
        }
      });
    }
    actions.push({ label: 'Close', variant: 'btn-secondary', autofocus: true });
    openModal({
      title: s.mode === 'test' ? 'Test details' : 'Session details',
      subtitle: s.mode === 'test' ? 'A complete breakdown of this timed test.' : 'A complete breakdown of this practice session.',
      icon: 'activity', size: 'lg', body: body, actions: actions
    });
  }

  /* ====================================================================== */
  /* Sidebar + chrome                                                       */
  /* ====================================================================== */
  function openSidebar() {
    document.body.classList.add('sidebar-open');
    const overlay = document.getElementById('sidebar-overlay');
    if (overlay) overlay.hidden = false;
    const btn = document.getElementById('menu-toggle');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    const firstNav = document.querySelector('.sidebar-nav .nav-item');
    if (firstNav) setTimeout(function () { try { firstNav.focus({ preventScroll: true }); } catch (e) {} }, 60);
  }
  function closeSidebar() {
    if (!document.body.classList.contains('sidebar-open')) return;
    document.body.classList.remove('sidebar-open');
    const overlay = document.getElementById('sidebar-overlay');
    if (overlay) overlay.hidden = true;
    const btn = document.getElementById('menu-toggle');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  async function refreshSidebar() {
    updateProfileUI();
    try {
      const paragraphs = await DB.listParagraphs();
      const badge = document.getElementById('nav-library-count');
      if (badge) {
        badge.textContent = String(paragraphs.length);
        badge.hidden = paragraphs.length === 0;
      }
    } catch (err) { console.warn('Could not refresh sidebar count', err); }
  }

  function updateNav(path) {
    const navKey = path === '/add' ? 'add' : path.replace(/^\//, '');
    document.querySelectorAll('.sidebar-nav .nav-item').forEach(function (a) {
      const active = a.getAttribute('data-nav') === navKey;
      a.classList.toggle('is-active', active);
      if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function bindShell() {
    if (shellBound) return;
    shellBound = true;
    Icons.hydrate(document);

    const menuBtn = document.getElementById('menu-toggle');
    const overlay = document.getElementById('sidebar-overlay');
    const closeBtn = document.getElementById('sidebar-close');
    if (menuBtn) menuBtn.addEventListener('click', function () {
      if (document.body.classList.contains('sidebar-open')) closeSidebar(); else openSidebar();
    });
    if (overlay) overlay.addEventListener('click', closeSidebar);
    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);

    document.querySelectorAll('[data-action="toggle-theme"], #sidebar-theme-toggle').forEach(function (btn) {
      btn.addEventListener('click', toggleTheme);
    });

    // Intercept in-app links so pages with unsaved work get a chance to confirm.
    document.addEventListener('click', function (e) {
      const a = e.target.closest ? e.target.closest('a[href^="#/"]') : null;
      if (!a) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
      closeSidebar();
      if (currentPage && typeof currentPage.canLeave === 'function') {
        e.preventDefault();
        navigate(a.getAttribute('href'));
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('sidebar-open') && !activeModal) {
        closeSidebar();
        if (menuBtn) menuBtn.focus();
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
        const tag = (e.target && e.target.tagName) || '';
        const isCapture = e.target && e.target.id === 'type-capture';
        if (!isCapture && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')) return;
        e.preventDefault();
        navigate('/practice');
      }
    });

    // Platform-appropriate shortcut hint
    const kbd = document.querySelector('.nav-kbd');
    if (kbd) kbd.textContent = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K';

    window.addEventListener('resize', function () {
      if (window.innerWidth > 1180 && document.body.classList.contains('sidebar-open')) {
        document.body.classList.remove('sidebar-open');
        if (overlay) overlay.hidden = true;
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
      }
    });

    if (media.addEventListener) {
      media.addEventListener('change', function () {
        if (appSettings.theme === 'system') {
          applyTheme('system');
          notifySettingsChange({ theme: 'system' });
        }
      });
    }

    window.addEventListener('hashchange', onHashChange);
  }

  /* ====================================================================== */
  /* Router                                                                 */
  /* ====================================================================== */
  function parseHash(hash) {
    let raw = String(hash || '').replace(/^#/, '');
    if (!raw) raw = '/dashboard';
    if (raw.charAt(0) !== '/') raw = '/' + raw;
    const qIndex = raw.indexOf('?');
    const pathPart = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
    const queryPart = qIndex >= 0 ? raw.slice(qIndex + 1) : '';
    let path = pathPart.replace(/\/+$/, '');
    if (!path) path = '/dashboard';
    return { path: path, params: new URLSearchParams(queryPart) };
  }

  async function askLeave() {
    if (!currentPage || typeof currentPage.canLeave !== 'function') return true;
    try {
      const ok = await currentPage.canLeave();
      return ok !== false;
    } catch (err) {
      console.error('Leave guard failed', err);
      return true;
    }
  }

  async function navigate(path, opts) {
    const o = opts || {};
    let target = String(path || '/dashboard');
    if (target.charAt(0) !== '#') target = '#' + (target.charAt(0) === '/' ? target : '/' + target);
    if (target === location.hash) {
      if (o.reload) return renderRoute(true, true);
      return true;
    }
    const ok = await askLeave();
    if (!ok) return false;
    approvedHash = target;
    if (o.replace) {
      history.replaceState(null, '', target);
      approvedHash = null;
      await renderRoute(true, true);
    } else {
      location.hash = target;
    }
    return true;
  }

  async function onHashChange() {
    const target = location.hash || '#/dashboard';
    if (target === currentHash) return;
    if (approvedHash === target) {
      approvedHash = null;
      await renderRoute(false, true);
      return;
    }
    const ok = await askLeave();
    if (!ok) {
      history.replaceState(null, '', currentHash);
      return;
    }
    await renderRoute(false, true);
  }

  function renderFatal(root, err) {
    const message = err && err.message ? err.message : 'An unexpected error occurred.';
    root.innerHTML = '<div class="card fatal-card"><div class="empty-icon">' + Icons.get('database', 28) + '</div>' +
      '<h2 class="empty-title">Typeora could not open local storage</h2>' +
      '<p class="empty-text">' + U.esc(message) + '</p>' +
      '<p class="empty-text" style="margin-top:10px">Your browser may be in a restricted private mode. Allow site storage (IndexedDB) and reload, or try another modern browser.</p>' +
      '<div class="empty-action"><button class="btn btn-primary" type="button" onclick="location.reload()">' + Icons.get('refresh', 16) + 'Reload</button></div></div>';
  }

  async function renderRoute(force, skipGuard) {
    const parsed = parseHash(location.hash);
    let def = routes[parsed.path];
    if (!def) {
      history.replaceState(null, '', '#/dashboard');
      parsed.path = '/dashboard';
      parsed.params = new URLSearchParams();
      def = routes['/dashboard'];
    }
    const targetHash = '#/' + parsed.path.replace(/^\//, '') + (parsed.params.toString() ? '?' + parsed.params.toString() : '');
    const token = ++renderToken;

    // Tear down the previous page
    if (currentPage && typeof currentPage.destroy === 'function') {
      try { currentPage.destroy(); } catch (err) { console.error('Page destroy failed', err); }
    }
    currentPage = null;
    if (T.Charts && typeof T.Charts.disposeAll === 'function') { try { T.Charts.disposeAll(); } catch (e) {} }
    closeAllModalsImmediate();
    closeSidebar();

    currentDef = def;
    currentPath = parsed.path;
    currentHash = targetHash;
    updateNav(parsed.path);
    const topEyebrow = document.getElementById('topbar-eyebrow');
    const topTitle = document.getElementById('topbar-title');
    if (topEyebrow) topEyebrow.textContent = def.eyebrow || 'Workspace';
    if (topTitle) topTitle.textContent = def.title || 'Typeora';
    document.title = (def.title || 'Dashboard') + ' · Typeora';

    // Swap in a fresh root so listeners attached to the previous page's root are discarded.
    const oldRoot = document.getElementById('view-root');
    const root = oldRoot.cloneNode(false);
    root.className = 'view-root';
    oldRoot.parentNode.replaceChild(root, oldRoot);
    window.scrollTo(0, 0);

    try {
      const instance = await def.render(root, { params: parsed.params, path: parsed.path, hash: targetHash, navigate: navigate });
      if (token !== renderToken) {
        if (instance && typeof instance.destroy === 'function') { try { instance.destroy(); } catch (e) {} }
        return;
      }
      currentPage = instance || {};
      Icons.hydrate(root);
      root.classList.remove('page-enter');
      void root.offsetWidth;
      root.classList.add('page-enter');
      refreshSidebar();
    } catch (err) {
      console.error('Failed to render route', parsed.path, err);
      if (token !== renderToken) return;
      currentPage = {};
      root.innerHTML = '<div class="card fatal-card"><div class="empty-icon">' + Icons.get('alert-triangle', 28) + '</div>' +
        '<h2 class="empty-title">This page ran into a problem</h2>' +
        '<p class="empty-text">' + U.esc(err && err.message ? err.message : 'Please try again.') + '</p>' +
        '<div class="empty-action"><button class="btn btn-primary" type="button" id="route-retry">' + Icons.get('refresh', 16) + 'Try again</button>' +
        '<a class="btn btn-secondary" href="#/dashboard">' + Icons.get('layout-dashboard', 16) + 'Go to Dashboard</a></div></div>';
      const retry = document.getElementById('route-retry');
      if (retry) retry.addEventListener('click', function () { renderRoute(true, true); });
    }
  }

  function registerPage(path, def) {
    routes[path] = def;
  }

  /* ====================================================================== */
  /* Boot                                                                   */
  /* ====================================================================== */
  async function init() {
    if (booted) return;
    booted = true;
    try {
      await DB.ensureReady();
      appSettings = await DB.getSettings();
    } catch (err) {
      console.error('Storage init failed', err);
      renderFatal(document.getElementById('view-root'), err);
      document.getElementById('topbar-title').textContent = 'Storage unavailable';
      return;
    }
    bindShell();
    applySettings(appSettings);

    if (!location.hash || location.hash === '#' || location.hash === '#/') {
      history.replaceState(null, '', '#/dashboard');
    }
    await renderRoute(true, true);

    if (DB.mode() === 'local') {
      toast('IndexedDB is unavailable in this browser, so Typeora is using a smaller local fallback. Your data still stays on this device.', 'warning', { title: 'Compatibility mode', duration: 9000 });
    }
  }

  // Deferred scripts run while readyState is still "interactive", so DOMContentLoaded is the
  // reliable moment to boot — all page modules have registered their routes by then.
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);

  T.Sound = Sound;
  T.App = {
    registerPage: registerPage,
    navigate: navigate,
    init: init,
    toast: toast,
    openModal: openModal,
    confirm: confirmDialog,
    showSessionDetail: showSessionDetail,
    updateSettings: updateSettings,
    toggleTheme: toggleTheme,
    applySettings: applySettings,
    applyTheme: applyTheme,
    resolveTheme: resolveTheme,
    refreshSidebar: refreshSidebar,
    closeSidebar: closeSidebar,
    openSidebar: openSidebar,
    getSettings: function () { return appSettings; },
    getCurrentPage: function () { return currentPage; },
    getCurrentPath: function () { return currentPath; },
    detailIcon: function (name, size) { return Icons.get(name, size || 18); }
  };
})();
