/* Charts: all hand-drawn SVG, colored from theme tokens or the category palette. */
function barsChart(monthly) {
  var data = monthly.slice(-6), W = 340, H = 170, pl = 40, pb = 22, pt = 10;
  var max = Math.max.apply(null, data.map(function (m) { return Math.max(m.income, m.spending); }).concat([1]));
  var step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step;
  if (nice / step > 5) step *= 2;
  var cw = (W - pl) / data.length, bw = Math.min(16, cw / 3), y = function (v) { return pt + (H - pt - pb) * (1 - v / nice); };
  var g = '<defs><linearGradient id="gIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--bar-in)"/><stop offset="1" stop-color="var(--bar-in)" stop-opacity=".55"/></linearGradient>' +
    '<linearGradient id="gOut" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--bar-out)"/><stop offset="1" stop-color="var(--bar-out)" stop-opacity=".55"/></linearGradient></defs>';
  for (var v = 0; v <= nice + 1e-6; v += step) {
    g += '<line class="grid" x1="' + pl + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (v >= 1000 ? (v / 1000) + 'k' : v) + '</text>';
  }
  data.forEach(function (m, i) {
    var cx = pl + cw * i + cw / 2;
    g += '<rect class="grow-bar" x="' + (cx - bw - 1) + '" y="' + y(m.income) + '" width="' + bw + '" height="' + (y(0) - y(m.income)) + '" rx="4" fill="url(#gIn)"><title>Money in ' + fmt(m.income) + '</title></rect>';
    g += '<rect class="grow-bar" x="' + (cx + 1) + '" y="' + y(m.spending) + '" width="' + bw + '" height="' + (y(0) - y(m.spending)) + '" rx="4" fill="url(#gOut)"><title>Spending ' + fmt(m.spending) + '</title></rect>';
    g += '<text x="' + cx + '" y="' + (H - 5) + '" text-anchor="middle">' + monthName(m.month, true) + '</text>';
  });
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Money in and spending by month">' + g + '</svg>';
}

function lineChart(series, opts) {
  // series: [{label, value}] ; opts: {color, height, fmt}
  opts = opts || {};
  if (series.length < 2) return '';
  var W = 340, H = opts.height || 140, pl = 46, pb = 22, pt = 10;
  var vals = series.map(function (s) { return s.value; }), max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
  if (min > 0) min = 0;
  var rng = (max - min) || 1, n = series.length - 1;
  var x = function (i) { return pl + (W - pl - 10) * i / n; }, y = function (v) { return pt + (H - pt - pb) * (1 - (v - min) / rng); };
  var col = opts.color || 'var(--accent)', d = '', g = '';
  [min, (min + max) / 2, max].forEach(function (v) { g += '<line class="grid" x1="' + pl + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + shortMoney(v) + '</text>'; });
  if (min < 0 && max > 0) g += '<line x1="' + pl + '" x2="' + W + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="var(--faint)" stroke-dasharray="3 3"/>';
  series.forEach(function (s, i) { d += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s.value).toFixed(1); });
  var step = Math.max(1, Math.ceil(series.length / 6));
  series.forEach(function (s, i) { if (i % step === 0 || i === n) g += '<text x="' + x(i) + '" y="' + (H - 5) + '" text-anchor="middle">' + esc(s.label) + '</text>'; });
  var base = y(Math.max(min, 0));
  g += '<path d="' + d + 'L' + x(n) + ' ' + base + 'L' + x(0) + ' ' + base + 'Z" fill="' + col + '" opacity=".14"/>';
  g += '<path class="draw" d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
  g += '<circle cx="' + x(n) + '" cy="' + y(vals[n]) + '" r="4.5" fill="' + col + '" stroke="var(--surface)" stroke-width="2"/>';
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.label || 'Trend') + '">' + g + '</svg>';
}

function payoffChart(a, b) {
  if (!a && !b) return '';
  var W = 340, H = 150, pl = 44, pb = 22, pt = 8, sa = a || [], sb = b || [];
  var n = Math.max(sa.length, sb.length) - 1, max = Math.max(sa[0] || 0, sb[0] || 0, 1);
  if (n < 1) return '';
  var x = function (i) { return pl + (W - pl - 6) * i / n; }, y = function (v) { return pt + (H - pt - pb) * (1 - v / max); };
  function path(s) { if (!s.length) return ''; var step = Math.max(1, Math.floor(s.length / 120)), d = ''; for (var i = 0; i < s.length; i += step) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s[i]).toFixed(1); d += 'L' + x(s.length - 1).toFixed(1) + ' ' + y(0).toFixed(1); return d; }
  var g = '';
  [0, .5, 1].forEach(function (f) { g += '<line class="grid" x1="' + pl + '" x2="' + W + '" y1="' + y(max * f) + '" y2="' + y(max * f) + '"/><text x="' + (pl - 6) + '" y="' + (y(max * f) + 4) + '" text-anchor="end">' + shortMoney(max * f) + '</text>'; });
  var ticks = n > 48 ? 12 : n > 18 ? 6 : 3;
  for (var t = 0; t <= n; t += ticks) g += '<text x="' + x(t) + '" y="' + (H - 5) + '" text-anchor="middle">' + (t === 0 ? 'now' : (t >= 12 && t % 12 === 0 ? (t / 12) + 'y' : t + 'm')) + '</text>';
  if (sa.length) g += '<path d="' + path(sa) + 'L' + x(0) + ' ' + y(0) + 'Z" fill="var(--bar-out)" opacity=".12"/><path d="' + path(sa) + '" fill="none" stroke="var(--bar-out)" stroke-width="2.5"/>';
  if (sb.length) g += '<path d="' + path(sb) + '" fill="none" stroke="var(--mint)" stroke-width="2.5" stroke-dasharray="5 4"/>';
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Balance over time">' + g + '</svg>';
}

function sparkline(vals, color, w, h) {
  if (vals.length < 2) return '';
  var W = w || 90, H = h || 26, mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals), rng = mx - mn || 1;
  var pts = vals.map(function (v, i) { return (i * (W - 4) / (vals.length - 1) + 2).toFixed(1) + ',' + (H - 3 - (v - mn) / rng * (H - 6)).toFixed(1); });
  var last = pts[pts.length - 1].split(','), c = color || 'var(--ember-2)';
  return '<svg class="spark" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + c + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.8" fill="' + c + '"/></svg>';
}

/* Ring: a progress circle. frac 0..1, color, size, inner label. */
function ring(frac, opts) {
  opts = opts || {};
  var s = opts.size || 112, sw = opts.stroke || Math.round(s / 10), r = (s - sw) / 2 - 1, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  var track = opts.track || 'var(--track)', col = opts.color || 'var(--accent)';
  var label = opts.label != null ? opts.label : Math.round(f * 100) + '%';
  return '<svg class="ring" width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '" aria-hidden="true">' +
    (opts.grad ? '<defs><linearGradient id="' + opts.grad + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>' : '') +
    '<circle cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" fill="none" stroke="' + track + '" stroke-width="' + sw + '"/>' +
    '<circle class="arc" cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" fill="none" stroke="' + (opts.grad ? 'url(#' + opts.grad + ')' : col) + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - f)).toFixed(1) + '" style="--full:' + c.toFixed(1) + '" transform="rotate(-90 ' + s / 2 + ' ' + s / 2 + ')"/>' +
    (label ? '<text x="50%" y="' + (opts.sub ? '47%' : '53%') + '" text-anchor="middle" dominant-baseline="middle" class="ring-label" font-size="' + Math.round(s / 4.8) + '">' + esc(label) + '</text>' : '') +
    (opts.sub ? '<text x="50%" y="66%" text-anchor="middle" class="ring-sub" font-size="' + Math.max(9, Math.round(s / 11)) + '">' + esc(opts.sub) + '</text>' : '') + '</svg>';
}

/* Donut of {name, value} segments with a center label. */
function donut(items, center, sub, active) {
  var s = 200, sw = 26, r = (s - sw) / 2, c = 2 * Math.PI * r, tot = items.reduce(function (a, b) { return a + b.value; }, 0) || 1, off = 0, g = '', gap = items.length > 1 ? 2.5 : 0;
  items.forEach(function (it, i) {
    var len = Math.max(0, it.value / tot * c - gap);
    var dim = active && active !== it.name ? ' opacity=".28"' : '';
    g += '<circle class="seg" data-seg="' + esc(it.name) + '" cx="100" cy="100" r="' + r + '" fill="none" stroke="' + (it.color || catColor(it.name)) + '" stroke-width="' + (active === it.name ? sw + 6 : sw) + '" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 100 100)"' + dim + ' tabindex="0" role="button" aria-label="' + esc(it.name + ' ' + fmt(it.value)) + '"/>';
    off += it.value / tot * c;
  });
  return '<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Spending by category">' + g +
    '<text x="100" y="94" text-anchor="middle" class="donut-big">' + esc(center) + '</text><text x="100" y="118" text-anchor="middle" class="donut-sub">' + esc(sub) + '</text></svg>';
}

/* Cash flow: one income bar on the left, a band to each spending category (and "Saved") on the right. */
function sankey(cf) {
  var W = 340, rows = cf.categories.slice(), inv = cf.invested || 0, left = cf.net - inv, saved = left > 0 ? left : 0, short = left < 0 ? -left : 0;
  if (inv) rows.push({ name: 'Invested', value: inv, color: catColor('Savings & Investing') });
  if (saved) rows.push({ name: 'Saved', value: saved, color: 'var(--mint)' });
  var total = Math.max(cf.income + short, 1), gap = 6, nodeH = 230, MINH = 24, H = nodeH + gap * (rows.length - 1) + 30;
  var scale = nodeH / total, x0 = 0, x1 = 16, x2 = 176, x3 = 190;
  var g = '', yL = 22, yR = 22;
  var inH = cf.income * scale, shH = short * scale;
  g += '<rect x="' + x0 + '" y="' + yL + '" width="' + (x1 - x0) + '" height="' + Math.max(2, inH) + '" rx="4" fill="var(--bar-in)"/>';
  g += '<text x="' + x0 + '" y="14" class="sk-head">In ' + esc(fmt(cf.income)) + '</text>';
  if (shH) g += '<rect x="' + x0 + '" y="' + (yL + inH + 2) + '" width="' + (x1 - x0) + '" height="' + shH + '" rx="4" fill="var(--warn)"/>';
  var yIn = yL;
  rows.forEach(function (row) {
    var h = Math.max(1.5, row.value * scale), hr = Math.max(MINH, h), col = row.color || catColor(row.name);
    var a = yIn, b = yIn + h, c1 = yR + (hr - h) / 2, c2 = c1 + h, mx = (x1 + x2) / 2;
    g += '<path class="band" d="M' + x1 + ' ' + a + 'C' + mx + ' ' + a + ' ' + mx + ' ' + c1 + ' ' + x2 + ' ' + c1 + 'L' + x2 + ' ' + c2 + 'C' + mx + ' ' + c2 + ' ' + mx + ' ' + b + ' ' + x1 + ' ' + b + 'Z" fill="' + col + '" opacity=".33"><title>' + esc(row.name + ': ' + fmt(row.value)) + '</title></path>';
    g += '<rect x="' + x2 + '" y="' + c1 + '" width="' + (x3 - x2) + '" height="' + h + '" rx="3" fill="' + col + '"/>';
    var ly = yR + hr / 2;
    g += '<text x="' + (x3 + 6) + '" y="' + (ly - 1) + '" class="sk-name">' + esc(row.name.length > 18 ? row.name.slice(0, 17) + '…' : row.name) + '</text>';
    g += '<text x="' + (x3 + 6) + '" y="' + (ly + 11) + '" class="sk-val">' + esc(fmt(row.value)) + ' · ' + Math.round(row.value / total * 100) + '%</text>';
    yIn += h; yR += hr + gap;
  });
  H = Math.max(H, yR + 10);
  return '<svg class="chart sankey" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Where your income went">' + g + '</svg>';
}

function progressBar(frac, status) {
  var f = Math.max(0, Math.min(1, frac));
  return '<div class="pbar ' + (status || '') + '"><span style="width:' + (f * 100).toFixed(1) + '%"></span></div>';
}
