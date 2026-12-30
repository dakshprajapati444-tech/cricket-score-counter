/* ==========================================================
   CRICSCORE PRO — Analytics Charts (7 Charts) & Wagon Wheel
   Pure responsive SVG/Canvas — works 100% offline.
   ========================================================== */
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, String(attrs[k])); });
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function makeSvg(container, w, h) {
    container.innerHTML = '';
    return el('svg', { viewBox: '0 0 ' + w + ' ' + h, role: 'img' }, container);
  }

  function emptyMsg(container, text) {
    container.innerHTML = '<div style="display:grid;place-items:center;height:180px;color:#94A3A0;font-size:12.5px;font-weight:700;text-align:center;border:1px dashed rgba(255,255,255,0.12);border-radius:12px;">' + text + '</div>';
  }

  function drawBarChart(container, labels, values, opts) {
    opts = opts || {};
    if (!labels.length) return emptyMsg(container, opts.empty || 'No data yet');
    var W = 420, H = 200, padL = 34, padR = 14, padT = 22, padB = 34;
    var svg = makeSvg(container, W, H);
    var maxV = Math.max(opts.minMax || 6, Math.max.apply(null, values.concat([0])));
    var chartW = W - padL - padR;
    var chartH = H - padT - padB;
    var slot = chartW / labels.length;
    var barW = Math.min(34, slot * 0.62);

    // Baseline
    el('line', { x1: padL, y1: padT + chartH, x2: W - padR, y2: padT + chartH, stroke: 'rgba(148,163,160,0.35)', 'stroke-width': 1 }, svg);
    el('line', { x1: padL, y1: padT, x2: W - padR, y2: padT, stroke: 'rgba(148,163,160,0.12)', 'stroke-dasharray': '4 4' }, svg);

    labels.forEach(function (lbl, i) {
      var v = values[i] || 0;
      var bh = Math.max(v > 0 ? 4 : 2, (v / maxV) * chartH);
      var x = padL + i * slot + (slot - barW) / 2;
      var y = padT + chartH - bh;
      var fill = opts.colors ? (opts.colors[i] || '#22C55E') : '#22C55E';
      el('rect', { x: x, y: y, width: barW, height: bh, rx: 5, fill: fill }, svg);

      if (opts.markers && opts.markers[i]) {
        el('circle', { cx: x + barW / 2, cy: y, r: 4.5, fill: '#EF4444', stroke: '#101713', 'stroke-width': 1.5 }, svg);
      }

      var vt = el('text', { x: x + barW / 2, y: Math.max(12, y - 5), 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 10, 'font-weight': 800 }, svg);
      vt.textContent = opts.formatVal ? opts.formatVal(v) : String(v);

      var lt = el('text', { x: x + barW / 2, y: H - 14, 'text-anchor': 'middle', fill: '#94A3A0', 'font-size': 9.5, 'font-weight': 700 }, svg);
      lt.textContent = String(lbl).slice(0, 8);
    });
  }

  function drawLineChart(container, labels, series, opts) {
    opts = opts || {};
    if (!labels.length) return emptyMsg(container, opts.empty || 'No data yet');
    var W = 420, H = 200, padL = 36, padR = 16, padT = 22, padB = 34;
    var svg = makeSvg(container, W, H);
    var maxV = Math.max(opts.minMax || 6, Math.max.apply(null, series.concat([0])));
    var chartW = W - padL - padR;
    var chartH = H - padT - padB;

    el('line', { x1: padL, y1: padT + chartH, x2: W - padR, y2: padT + chartH, stroke: 'rgba(148,163,160,0.35)' }, svg);
    el('line', { x1: padL, y1: padT, x2: W - padR, y2: padT, stroke: 'rgba(148,163,160,0.14)', 'stroke-dasharray': '4 4' }, svg);

    var pts = series.map(function (v, i) {
      var x = padL + (series.length === 1 ? chartW / 2 : (i / (series.length - 1)) * chartW);
      var y = padT + chartH - (v / maxV) * chartH;
      return { x: x, y: y, v: v, lbl: labels[i] };
    });

    if (pts.length > 1) {
      var pathD = pts.map(function (p, i) { return (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join(' ');
      el('path', { d: pathD, fill: 'none', stroke: opts.color || '#22C55E', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    }

    pts.forEach(function (p) {
      el('circle', { cx: p.x, cy: p.y, r: opts.dotColor ? 5 : 4, fill: opts.dotColor || opts.color || '#22C55E', stroke: '#101713', 'stroke-width': 1.5 }, svg);
      var vt = el('text', { x: p.x, y: Math.max(12, p.y - 8), 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 9.5, 'font-weight': 800 }, svg);
      vt.textContent = opts.formatVal ? opts.formatVal(p.v) : String(p.v);
      var lt = el('text', { x: p.x, y: H - 14, 'text-anchor': 'middle', fill: '#94A3A0', 'font-size': 9.5, 'font-weight': 700 }, svg);
      lt.textContent = String(p.lbl);
    });
  }

  function renderAllAnalytics(stats, chase, containers) {
    // 1. Runs per over
    drawBarChart(
      containers.runsPerOver,
      stats.overs.map(function (o) { return 'O' + o.number; }),
      stats.overs.map(function (o) { return o.runs; }),
      {
        markers: stats.overs.map(function (o) { return o.wickets > 0; }),
        colors: stats.overs.map(function (o) { return o.runs >= 12 ? '#22C55E' : '#16A34A'; }),
        empty: 'Bowl deliveries to see Runs per Over'
      }
    );

    // 2. Batter run distribution
    drawBarChart(
      containers.batterRuns,
      stats.batters.map(function (b) { return b.name; }),
      stats.batters.map(function (b) { return b.runs; }),
      { empty: 'Set batters to see Run Distribution' }
    );

    // 3. Boundary distribution
    var runningRuns = Math.max(0, stats.totalRuns - (stats.fours * 4 + stats.sixes * 6 + stats.extras.total));
    drawBarChart(
      containers.boundaries,
      ['Dots', '1-3s', '4s (R)', '6s (R)', 'Extras'],
      [stats.dots, runningRuns, stats.fours * 4, stats.sixes * 6, stats.extras.total],
      { colors: ['#64748B', '#38BDF8', '#16A34A', '#22C55E', '#F59E0B'], empty: 'No scoring data yet' }
    );

    // 4. Bowling economy
    drawBarChart(
      containers.bowlingEcon,
      stats.bowlers.map(function (bw) { return bw.name; }),
      stats.bowlers.map(function (bw) { return Number(bw.econNum.toFixed(1)); }),
      {
        colors: stats.bowlers.map(function (bw) { return bw.econNum <= 7 ? '#22C55E' : bw.econNum <= 10 ? '#F59E0B' : '#EF4444'; }),
        formatVal: function (v) { return v.toFixed(1); },
        empty: 'Set bowlers to see Economy Rate'
      }
    );

    // 5. Partnership comparison
    drawBarChart(
      containers.partnerships,
      stats.partnerships.map(function (p, i) { return 'P' + (i + 1); }),
      stats.partnerships.map(function (p) { return p.runs; }),
      { empty: 'No partnership data yet' }
    );

    // 6. Fall of wickets timeline
    drawLineChart(
      containers.fowTimeline,
      stats.fow.map(function (f) { return 'W' + f.wicket; }),
      stats.fow.map(function (f) { return f.runs; }),
      { color: '#EF4444', dotColor: '#EF4444', empty: 'No wickets fallen yet' }
    );

    // 7. Required run rate progression (2nd innings chase)
    if (chase && chase.hasTarget && chase.ballsLeft !== null && stats.rrrSeries.length > 0) {
      var ballsLimit = (stats.legalBalls + chase.ballsLeft);
      var labels = [];
      var rrrVals = [];
      stats.rrrSeries.forEach(function (pt) {
        var remBalls = Math.max(0, ballsLimit - pt.legalBalls);
        var remRuns = Math.max(0, chase.target - pt.totalRuns);
        labels.push('O' + pt.over);
        rrrVals.push(remBalls > 0 ? Number((remRuns / (remBalls / 6)).toFixed(2)) : 0);
      });
      drawLineChart(containers.rrrProgress, labels, rrrVals, {
        color: '#22C55E',
        formatVal: function (v) { return v.toFixed(1); },
        empty: 'Start 2nd innings chase with an overs limit'
      });
    } else {
      emptyMsg(containers.rrrProgress, 'Available in 2nd innings chase with an overs limit');
    }
  }

  // Interactive Wagon Wheel SVG
  function renderWagonWheel(svg, shots, zones, onPick) {
    svg.innerHTML = '';
    var cx = 180, cy = 180, R = 160;
    // Outfield
    el('circle', { cx: cx, cy: cy, r: R, fill: '#0F2217', stroke: '#22C55E', 'stroke-width': 2 }, svg);
    el('circle', { cx: cx, cy: cy, r: R * 0.62, fill: 'none', stroke: 'rgba(34,197,94,0.3)', 'stroke-dasharray': '5 5' }, svg);
    el('circle', { cx: cx, cy: cy, r: R * 0.3, fill: 'rgba(34,197,94,0.06)', stroke: 'rgba(255,255,255,0.12)' }, svg);
    // Pitch rectangle
    el('rect', { x: cx - 10, y: cy - 26, width: 20, height: 52, rx: 4, fill: '#A38B6D', stroke: '#FFFFFF', 'stroke-opacity': 0.35 }, svg);

    // 8 zone labels + guide lines
    zones.forEach(function (z, i) {
      var ang = (i * 45 - 90) * Math.PI / 180;
      var x2 = cx + Math.cos(ang) * R;
      var y2 = cy + Math.sin(ang) * R;
      el('line', { x1: cx, y1: cy, x2: x2, y2: y2, stroke: 'rgba(255,255,255,0.08)' }, svg);
      var lx = cx + Math.cos(ang) * (R - 22);
      var ly = cy + Math.sin(ang) * (R - 22);
      var t = el('text', { x: lx, y: ly, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: 'rgba(255,255,255,0.55)', 'font-size': 9.5, 'font-weight': 700 }, svg);
      t.textContent = z;
    });

    // Plot shots
    (shots || []).forEach(function (s) {
      var rad = (s.angle * Math.PI) / 180;
      var dist = Math.max(0.2, Math.min(0.96, s.distance || 0.7)) * R;
      var sx = cx + Math.cos(rad) * dist;
      var sy = cy + Math.sin(rad) * dist;
      var col = s.runs >= 6 ? '#22C55E' : s.runs >= 4 ? '#38BDF8' : '#E2E8F0';
      el('line', { x1: cx, y1: cy, x2: sx, y2: sy, stroke: col, 'stroke-width': s.runs >= 4 ? 2.6 : 1.6, 'stroke-linecap': 'round', opacity: 0.9 }, svg);
      el('circle', { cx: sx, cy: sy, r: s.runs >= 4 ? 5 : 3.5, fill: col }, svg);
    });

    if (onPick) {
      svg.onclick = function (e) {
        var rect = svg.getBoundingClientRect();
        var x = ((e.clientX - rect.left) / rect.width) * 360;
        var y = ((e.clientY - rect.top) / rect.height) * 360;
        var dx = x - cx, dy = y - cy;
        var dist = Math.min(0.96, Math.max(0.22, Math.sqrt(dx * dx + dy * dy) / R));
        var angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
        var norm = (angle + 90 + 360) % 360;
        var zoneIdx = Math.round(norm / 45) % zones.length;
        onPick({ angle: angle, distance: Number(dist.toFixed(2)), zone: zones[zoneIdx] });
      };
    }
  }

  root.CricCharts = {
    renderAllAnalytics: renderAllAnalytics,
    renderWagonWheel: renderWagonWheel
  };
})(typeof window !== 'undefined' ? window : globalThis);
