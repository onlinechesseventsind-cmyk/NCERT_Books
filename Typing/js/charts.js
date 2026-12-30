/* Typeora — lightweight SVG charts (no dependencies). Line and bar charts render at the
   container's real pixel width and redraw on resize. */
(function () {
  'use strict';
  const T = window.Typeora = window.Typeora || {};
  const U = T.Utils;
  const Icons = T.Icons;

  const registry = new Map();
  let seq = 0;

  function dispose(container) {
    const entry = registry.get(container);
    if (entry && entry.observer) { try { entry.observer.disconnect(); } catch (e) { /* ignore */ } }
    registry.delete(container);
  }
  function disposeAll() {
    registry.forEach(function (entry) { if (entry.observer) { try { entry.observer.disconnect(); } catch (e) {} } });
    registry.clear();
  }

  function empty(container, icon, message) {
    container.innerHTML = '<div class="chart-empty"><span class="chart-empty-icon">' + Icons.get(icon || 'chart', 22) + '</span><p>' + U.esc(message || 'No data to display yet.') + '</p></div>';
  }

  function computeScale(values, cfg) {
    const nums = values.filter(function (v) { return typeof v === 'number' && isFinite(v); });
    if (!nums.length) nums.push(0);
    let dmin = Math.min.apply(null, nums), dmax = Math.max.apply(null, nums);
    if (cfg.zeroBased) dmin = 0;
    if (cfg.clampMin != null) dmin = Math.max(cfg.clampMin, dmin);
    if (cfg.clampMax != null) dmax = Math.min(cfg.clampMax, dmax);
    let min = dmin, max = dmax;
    if (max - min < 1e-9) {
      if (max === 0) { max = cfg.clampMax != null ? Math.min(1, cfg.clampMax) : 1; }
      else { const pad = Math.max(Math.abs(max) * 0.08, 1); if (!cfg.zeroBased) min = Math.max(cfg.clampMin != null ? cfg.clampMin : -Infinity, min - pad); max = Math.min(cfg.clampMax != null ? cfg.clampMax : Infinity, max + pad); }
    } else {
      const span = max - min;
      const padHi = cfg.padMax != null ? cfg.padMax : span * 0.12;
      const padLo = cfg.padMin != null ? cfg.padMin : span * 0.06;
      if (!cfg.zeroBased) min -= padLo; else min = 0;
      max += padHi;
      if (cfg.clampMin != null) min = Math.max(cfg.clampMin, min);
      if (cfg.clampMax != null) max = Math.min(cfg.clampMax, max);
    }
    const target = cfg.ticks || 4;
    const rawStep = (max - min) / Math.max(1, target - 1) || 1;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    const step = cfg.integer ? Math.max(1, Math.ceil(rawStep - 1e-9)) : nice * mag;
    let lo = Math.floor(min / step) * step;
    let hi = Math.ceil(max / step) * step;
    if (cfg.clampMin != null) lo = Math.max(cfg.clampMin, lo);
    if (cfg.clampMax != null) hi = Math.min(cfg.clampMax, hi);
    if (lo > min) lo = min;
    if (hi < max) hi = max;
    if (hi - lo < 1e-9) hi = lo + step;
    const ticks = [];
    let v = lo, guard = 0;
    while (v <= hi + step * 1e-6 && guard < 40) { ticks.push(U.round(v, 6)); v += step; guard++; }
    if (ticks.length && ticks[ticks.length - 1] < hi - step * 1e-6) ticks.push(U.round(hi, 6));
    return { min: lo, max: hi, ticks: ticks };
  }

  function tickFormatter(cfg) {
    if (cfg.formatTick) return cfg.formatTick;
    return function (v) {
      const abs = Math.abs(v);
      if (abs >= 1000) return (v / 1000).toFixed(abs % 1000 === 0 ? 0 : 1) + 'k';
      if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
      return String(U.round(v, 1));
    };
  }

  function tooltipMarkup(point, cfg, color) {
    const title = point.tooltipTitle || point.label || '';
    const value = point.tooltipValue || (cfg.formatValue ? cfg.formatValue(point.value) : String(point.value));
    return '<div class="chart-tip-title">' + U.esc(title) + '</div>' +
      '<div class="chart-tip-row"><span class="chart-tip-dot" style="background:' + U.attr(color || cfg.color) + '"></span><span class="chart-tip-label">' + U.esc(cfg.seriesName || 'Value') + '</span><strong>' + U.esc(value) + '</strong></div>' +
      (point.tooltipSub ? '<div class="chart-tip-sub">' + U.esc(point.tooltipSub) + '</div>' : '');
  }

  /**
   * Line chart.
   * config: { points:[{label,value,tooltipTitle?,tooltipValue?,tooltipSub?}], color, height, seriesName,
   *           zeroBased, padMin, padMax, clampMin, clampMax, ticks, formatValue, formatTick, ariaLabel, maxXLabels }
   */
  function line(container, config) {
    if (!container) return;
    dispose(container);
    const cfg = config || {};
    const points = (cfg.points || []).map(function (p) { return Object.assign({}, p, { value: (p.value == null || !isFinite(Number(p.value))) ? null : Number(p.value) }); });
    if (!points.some(function (p) { return p.value != null; })) { empty(container, cfg.emptyIcon, cfg.emptyText || 'No data to display yet.'); return; }

    const color = cfg.color || '#6366F1';
    container.innerHTML = '<div class="chart-wrap"><div class="chart-tooltip" hidden></div><div class="chart-canvas"></div></div>';
    const wrap = container.querySelector('.chart-wrap');
    const tip = container.querySelector('.chart-tooltip');
    const canvas = container.querySelector('.chart-canvas');
    let lastWidth = 0;

    function draw() {
      const W = Math.max(280, Math.floor(wrap.clientWidth || container.clientWidth || 640));
      const H = cfg.height || 250;
      const compact = W < 430;
      const pad = { top: compact ? 16 : 20, right: compact ? 12 : 20, bottom: compact ? 30 : 34, left: compact ? 36 : 46 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;
      const baseY = pad.top + plotH;
      const values = points.map(function (p) { return p.value; }).filter(function (v) { return v != null; });
      const scale = computeScale(values, cfg);
      const span = scale.max - scale.min || 1;
      const n = points.length;
      const xAt = function (i) { return n === 1 ? pad.left + plotW / 2 : pad.left + (i * plotW) / (n - 1); };
      const yAt = function (v) { return pad.top + plotH - ((v - scale.min) / span) * plotH; };
      const fmt = tickFormatter(cfg);
      const gid = 'chart-grad-' + (++seq);
      const gidBar = 'chart-area-' + seq;

      let svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" style="height:' + H + 'px" role="img" aria-label="' + U.attr(cfg.ariaLabel || 'Line chart') + '" preserveAspectRatio="xMidYMid meet">';
      svg += '<defs>' +
        '<linearGradient id="' + gidBar + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity="0.22"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity="0.16"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient>' +
        '</defs>';

      // Horizontal grid + y labels
      scale.ticks.forEach(function (t) {
        const y = Math.round(yAt(t) * 10) / 10;
        svg += '<line class="chart-grid-line" x1="' + pad.left + '" x2="' + (W - pad.right) + '" y1="' + y + '" y2="' + y + '"/>';
        svg += '<text class="chart-axis-text" x="' + (pad.left - 9) + '" y="' + (y + 3.5) + '" text-anchor="end">' + U.esc(fmt(t)) + '</text>';
      });

      // X labels
      const maxLabels = cfg.maxXLabels || (compact ? 4 : 7);
      const labelled = [];
      if (n <= maxLabels) { for (let i = 0; i < n; i++) labelled.push(i); }
      else { for (let k = 0; k < maxLabels; k++) labelled.push(Math.round((k * (n - 1)) / (maxLabels - 1))); }
      labelled.forEach(function (idx, k) {
        const p = points[idx];
        if (!p) return;
        let anchor = 'middle';
        let x = xAt(idx);
        if (k === 0 && idx === 0) { anchor = 'start'; x = Math.max(pad.left, x - (n > 1 ? 2 : 0)); if (n === 1) anchor = 'middle'; }
        if (idx === n - 1 && n > 1) { anchor = 'end'; x = Math.min(W - pad.right, x + 2); }
        svg += '<text class="chart-axis-text chart-x-label" x="' + x + '" y="' + (H - 9) + '" text-anchor="' + anchor + '">' + U.esc(p.label == null ? '' : p.label) + '</text>';
      });

      // Segments separated by null values
      const segments = [];
      let current = [];
      points.forEach(function (p, i) {
        if (p.value == null) { if (current.length) { segments.push(current); current = []; } }
        else current.push({ i: i, v: p.value, x: xAt(i), y: yAt(p.value) });
      });
      if (current.length) segments.push(current);

      segments.forEach(function (seg) {
        if (seg.length > 1) {
          let d = 'M' + U.round(seg[0].x, 2) + ' ' + U.round(seg[0].y, 2);
          for (let k = 1; k < seg.length; k++) d += ' L' + U.round(seg[k].x, 2) + ' ' + U.round(seg[k].y, 2);
          svg += '<path class="chart-area" d="' + d + ' L' + U.round(seg[seg.length - 1].x, 2) + ' ' + baseY + ' L' + U.round(seg[0].x, 2) + ' ' + baseY + ' Z" fill="url(#' + gidBar + ')"/>';
          svg += '<path class="chart-line" d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
        }
      });

      // Dots
      const baseR = n > 32 ? 2.6 : n > 16 ? 3.2 : 4;
      points.forEach(function (p, i) {
        if (p.value == null) return;
        svg += '<circle class="chart-dot" data-chart-dot="' + i + '" cx="' + U.round(xAt(i), 2) + '" cy="' + U.round(yAt(p.value), 2) + '" r="' + baseR + '" fill="var(--surface)" stroke="' + color + '" stroke-width="2.4"/>';
      });

      // Hover guides
      svg += '<line class="chart-guide" data-chart-guide x1="0" x2="0" y1="' + pad.top + '" y2="' + baseY + '" stroke="' + color + '" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="4 4" style="display:none"/>';

      // Hit bands
      points.forEach(function (p, i) {
        if (p.value == null) return;
        const prevX = i > 0 ? xAt(i - 1) : pad.left;
        const nextX = i < n - 1 ? xAt(i + 1) : W - pad.right;
        const left = i === 0 ? pad.left : (xAt(i) + prevX) / 2;
        const right = i === n - 1 ? W - pad.right : (xAt(i) + nextX) / 2;
        svg += '<rect class="chart-hit" data-chart-hit="' + i + '" x="' + U.round(left, 2) + '" y="' + pad.top + '" width="' + Math.max(1, U.round(right - left, 2)) + '" height="' + (plotH + 4) + '" fill="transparent"/>';
      });
      svg += '</svg>';
      canvas.innerHTML = svg;

      const svgEl = canvas.querySelector('svg');
      const guide = svgEl.querySelector('[data-chart-guide]');
      function hide() {
        tip.hidden = true;
        guide.style.display = 'none';
        svgEl.querySelectorAll('.chart-dot.is-active').forEach(function (d) {
          d.classList.remove('is-active');
          d.setAttribute('r', baseR);
          d.setAttribute('fill', 'var(--surface)');
        });
      }
      function activate(idx, clientX) {
        const p = points[idx];
        if (!p || p.value == null) return;
        const x = xAt(idx), y = yAt(p.value);
        guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.style.display = '';
        svgEl.querySelectorAll('.chart-dot.is-active').forEach(function (d) {
          d.classList.remove('is-active'); d.setAttribute('r', baseR); d.setAttribute('fill', 'var(--surface)');
        });
        const dot = svgEl.querySelector('[data-chart-dot="' + idx + '"]');
        if (dot) { dot.classList.add('is-active'); dot.setAttribute('r', baseR + 2.4); dot.setAttribute('fill', color); }
        tip.innerHTML = tooltipMarkup(p, cfg, color);
        tip.hidden = false;
        const tw = tip.offsetWidth, th = tip.offsetHeight;
        let left = x - tw / 2;
        left = U.clamp(left, 6, Math.max(6, W - tw - 6));
        let top = y - th - 14;
        if (top < 2) top = y + 16;
        tip.style.left = Math.round(left) + 'px';
        tip.style.top = Math.round(top) + 'px';
      }
      svgEl.querySelectorAll('[data-chart-hit]').forEach(function (rect) {
        const idx = Number(rect.getAttribute('data-chart-hit'));
        rect.addEventListener('pointerenter', function () { activate(idx); });
        rect.addEventListener('pointerdown', function () { activate(idx); });
        rect.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') activate(idx); });
      });
      svgEl.addEventListener('pointerleave', hide);
      wrap._hideChartTip = hide;
    }

    draw();
    lastWidth = wrap.clientWidth;
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(function () {
        const w = wrap.clientWidth;
        if (w && Math.abs(w - lastWidth) > 2) { lastWidth = w; draw(); }
      });
      ro.observe(wrap);
      registry.set(container, { observer: ro, draw: draw });
    } else {
      registry.set(container, { observer: null, draw: draw });
    }
  }

  /**
   * Bar chart.
   * config: { items:[{label,value,tooltipTitle?,tooltipValue?,tooltipSub?}], color, height, seriesName,
   *           ticks, formatAxis, ariaLabel, maxXLabels }
   */
  function bar(container, config) {
    if (!container) return;
    dispose(container);
    const cfg = config || {};
    const items = (cfg.items || []).map(function (p) { return Object.assign({}, p, { value: isFinite(Number(p.value)) ? Math.max(0, Number(p.value)) : 0 }); });
    if (!items.length || !items.some(function (p) { return p.value > 0; })) { empty(container, cfg.emptyIcon, cfg.emptyText || 'No activity in this period yet.'); return; }
    const color = cfg.color || '#8B5CF6';
    container.innerHTML = '<div class="chart-wrap"><div class="chart-tooltip" hidden></div><div class="chart-canvas"></div></div>';
    const wrap = container.querySelector('.chart-wrap');
    const tip = container.querySelector('.chart-tooltip');
    const canvas = container.querySelector('.chart-canvas');
    let lastWidth = 0;

    function draw() {
      const W = Math.max(280, Math.floor(wrap.clientWidth || container.clientWidth || 640));
      const H = cfg.height || 240;
      const compact = W < 430;
      const pad = { top: compact ? 16 : 20, right: compact ? 8 : 14, bottom: compact ? 30 : 34, left: compact ? 36 : 44 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;
      const baseY = pad.top + plotH;
      const scale = computeScale(items.map(function (p) { return p.value; }), Object.assign({ zeroBased: true, ticks: cfg.ticks || 4 }, cfg));
      const span = scale.max - scale.min || 1;
      const yAt = function (v) { return pad.top + plotH - ((v - scale.min) / span) * plotH; };
      const fmt = tickFormatter(cfg);
      const n = items.length;
      const slot = plotW / n;
      const barW = Math.min(cfg.maxBarWidth || 44, Math.max(5, slot * 0.56));
      const gid = 'bar-grad-' + (++seq);

      let svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" style="height:' + H + 'px" role="img" aria-label="' + U.attr(cfg.ariaLabel || 'Bar chart') + '" preserveAspectRatio="xMidYMid meet">';
      svg += '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity="1"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0.62"/></linearGradient></defs>';

      scale.ticks.forEach(function (t) {
        const y = Math.round(yAt(t) * 10) / 10;
        svg += '<line class="chart-grid-line" x1="' + pad.left + '" x2="' + (W - pad.right) + '" y1="' + y + '" y2="' + y + '"/>';
        svg += '<text class="chart-axis-text" x="' + (pad.left - 9) + '" y="' + (y + 3.5) + '" text-anchor="end">' + U.esc(fmt(t)) + '</text>';
      });

      const maxLabels = cfg.maxXLabels || (compact ? 7 : 14);
      const step = Math.max(1, Math.ceil(n / maxLabels));
      items.forEach(function (p, i) {
        const cx = pad.left + slot * i + slot / 2;
        const x = cx - barW / 2;
        const y = yAt(p.value);
        const h = Math.max(0, baseY - y);
        const zero = p.value <= 0;
        if (zero) {
          svg += '<rect class="chart-bar chart-bar-zero" data-chart-bar="' + i + '" x="' + U.round(x, 2) + '" y="' + (baseY - 2.5) + '" width="' + U.round(barW, 2) + '" height="2.5" rx="1.25" fill="var(--border-strong)"/>';
        } else {
          const r = Math.min(7, barW / 2, h);
          const d = 'M' + U.round(x, 2) + ' ' + U.round(baseY, 2) +
            ' L' + U.round(x, 2) + ' ' + U.round(y + r, 2) +
            ' Q' + U.round(x, 2) + ' ' + U.round(y, 2) + ' ' + U.round(x + r, 2) + ' ' + U.round(y, 2) +
            ' L' + U.round(x + barW - r, 2) + ' ' + U.round(y, 2) +
            ' Q' + U.round(x + barW, 2) + ' ' + U.round(y, 2) + ' ' + U.round(x + barW, 2) + ' ' + U.round(y + r, 2) +
            ' L' + U.round(x + barW, 2) + ' ' + U.round(baseY, 2) + ' Z';
          svg += '<path class="chart-bar" data-chart-bar="' + i + '" d="' + d + '" fill="url(#' + gid + ')"/>';
        }
        if (i % step === 0 || i === n - 1 && (n - 1) % step !== 0 && false) {
          let anchor = 'middle';
          let lx = cx;
          if (i === 0 && n > 1) anchor = 'start';
          if (i === 0 && n === 1) anchor = 'middle';
          svg += '<text class="chart-axis-text chart-x-label" x="' + U.round(lx, 2) + '" y="' + (H - 9) + '" text-anchor="' + anchor + '">' + U.esc(p.label == null ? '' : p.label) + '</text>';
        }
      });

      items.forEach(function (p, i) {
        svg += '<rect class="chart-hit" data-chart-hit="' + i + '" x="' + U.round(pad.left + slot * i, 2) + '" y="' + pad.top + '" width="' + U.round(slot, 2) + '" height="' + (plotH + 4) + '" fill="transparent"/>';
      });
      svg += '</svg>';
      canvas.innerHTML = svg;
      const svgEl = canvas.querySelector('svg');

      function hide() {
        tip.hidden = true;
        svgEl.querySelectorAll('.chart-bar.is-active').forEach(function (b) { b.classList.remove('is-active'); });
      }
      function activate(idx) {
        const p = items[idx];
        if (!p) return;
        svgEl.querySelectorAll('.chart-bar.is-active').forEach(function (b) { b.classList.remove('is-active'); });
        const b = svgEl.querySelector('[data-chart-bar="' + idx + '"]');
        if (b) b.classList.add('is-active');
        tip.innerHTML = tooltipMarkup(p, cfg, color);
        tip.hidden = false;
        const tw = tip.offsetWidth, th = tip.offsetHeight;
        const cx = pad.left + slot * idx + slot / 2;
        const topY = p.value > 0 ? yAt(p.value) : baseY;
        let left = cx - tw / 2;
        left = U.clamp(left, 6, Math.max(6, W - tw - 6));
        let top = topY - th - 12;
        if (top < 2) top = 8;
        tip.style.left = Math.round(left) + 'px';
        tip.style.top = Math.round(top) + 'px';
      }
      svgEl.querySelectorAll('[data-chart-hit]').forEach(function (rect) {
        const idx = Number(rect.getAttribute('data-chart-hit'));
        rect.addEventListener('pointerenter', function () { activate(idx); });
        rect.addEventListener('pointerdown', function () { activate(idx); });
        rect.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && tip.hidden) activate(idx); });
      });
      svgEl.addEventListener('pointerleave', hide);
    }

    draw();
    lastWidth = wrap.clientWidth;
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(function () {
        const w = wrap.clientWidth;
        if (w && Math.abs(w - lastWidth) > 2) { lastWidth = w; draw(); }
      });
      ro.observe(wrap);
      registry.set(container, { observer: ro, draw: draw });
    } else {
      registry.set(container, { observer: null, draw: draw });
    }
  }

  T.Charts = { line: line, bar: bar, dispose: dispose, disposeAll: disposeAll };
})();
