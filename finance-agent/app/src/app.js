/* Hearth UI. All data stays in this browser/app (localStorage key below). */
(function () {
  'use strict';
  var E = window.HearthEngine, C = window.HearthCSV, T = window.HearthContent;
  var KEY = 'hearth.v1';                    // never rename: user data lives here
  var NATIVE = window.HearthNative || null; // injected by the iOS/Android shells; absent on the web
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  // ------------------------------------------------------------------ icons (small inline SVGs)
  var I = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    repeat: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5"/>',
    debt: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    bills: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    alert: '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15M5 19l7-7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    dup: '<rect x="4" y="4" width="11" height="11" rx="2"/><rect x="9" y="9" width="11" height="11" rx="2"/>',
    fee: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[n] || '') + '</svg>'; }

  // ------------------------------------------------------------------ helpers
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(x, cents) {
    if (x == null || isNaN(x)) return '–';
    var v = Math.abs(x), s = v.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
    return (x < 0 ? '-' : '') + '$' + s;
  }
  function monthName(m, short) {
    if (!m) return '';
    var d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1));
    return d.toLocaleDateString('en-US', { month: short ? 'short' : 'long', year: short ? undefined : 'numeric', timeZone: 'UTC' });
  }
  function dateLabel(iso) {
    if (!iso) return '';
    var d = new Date(iso + 'T00:00:00Z');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
  function years(m) { if (m == null) return 'never'; if (m < 12) return m + ' mo'; var y = Math.floor(m / 12), r = m % 12; return y + ' yr' + (r ? ' ' + r + ' mo' : ''); }
  var CAD = { weekly: 'week', biweekly: '2 weeks', monthly: 'month', quarterly: '3 months', semiannual: '6 months', annual: 'year' };
  var HUES = [258, 330, 18, 160, 205, 290, 40, 190];
  function hue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return HUES[h % HUES.length]; }
  function avatar(name) {
    var h = hue(name), ch = (name.replace(/[^A-Za-z0-9]/g, '')[0] || '?').toUpperCase();
    return '<div class="avatar" style="background:linear-gradient(135deg,hsl(' + h + ' 70% 55%),hsl(' + ((h + 40) % 360) + ' 75% 45%))" aria-hidden="true">' + esc(ch) + '</div>';
  }
  function haptic(kind) { try { NATIVE && NATIVE.haptic && NATIVE.haptic(kind || 'light'); } catch (e) { /* optional */ } }
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }

  // ------------------------------------------------------------------ state
  function defaults() {
    return { v: 1, sample: false, txns: [], imports: [],
      cfg: { debts: [], known_subscriptions: [], large_purchase_threshold: 250 },
      settings: { level: 1, theme: 'system', sensitivity: 3, alerts: false },
      decisions: {}, dismissed: {} };
  }
  function migrate(s) {
    var d = defaults();
    if (!s || typeof s !== 'object') return d;
    var out = Object.assign(defaults(), s);
    out.cfg = Object.assign(d.cfg, s.cfg || {});
    out.settings = Object.assign(defaults().settings, s.settings || {});
    // Old level strings -> numbers.
    if (typeof out.settings.level === 'string') out.settings.level = { beginner: 1, intermediate: 2, advanced: 3 }[out.settings.level.toLowerCase()] || 1;
    out.settings.level = Math.min(3, Math.max(1, +out.settings.level || 1));
    if (!Array.isArray(out.txns)) out.txns = [];
    out.txns = out.txns.filter(function (t) { return t && typeof t.date === 'string' && typeof t.amount === 'number'; });
    out.decisions = out.decisions || {}; out.dismissed = out.dismissed || {};
    out.v = 1;
    return out;
  }
  function loadState() {
    try { var raw = localStorage.getItem(KEY); if (raw) return migrate(JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
    return null;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save on this device. Your changes will be lost when you close Hearth.'); }
    pushNative();
  }
  function sampleState() {
    var s = defaults(), parsed = C.parseCSV(window.HEARTH_SAMPLE.csv, 'Checking', false);
    s.txns = parsed.transactions; s.sample = true;
    s.cfg = JSON.parse(JSON.stringify(window.HEARTH_SAMPLE.config));
    s.imports = [{ name: 'Sample statements', rows: s.txns.length, at: new Date().toISOString().slice(0, 10) }];
    return s;
  }
  var S = loadState() || sampleState();

  // ------------------------------------------------------------------ analysis (cached)
  var R = null;
  function cfgForEngine() {
    var kept = Object.keys(S.decisions).filter(function (k) { return S.decisions[k].state === 'keep'; }).map(function (k) { return k.toLowerCase(); });
    return { debts: S.cfg.debts, large_purchase_threshold: +S.cfg.large_purchase_threshold || 250,
      known_subscriptions: (S.cfg.known_subscriptions || []).concat(kept) };
  }
  function analyse() {
    if (R) return R;
    var t = S.txns, cfg = cfgForEngine();
    R = { ov: E.overview(t), subs: E.findSubscriptions(t, cfg), debts: E.trackDebts(t, cfg),
      cmp: E.compareRecurring(t, S.bills && S.bills.a, S.bills && S.bills.b), unusual: E.findUnusual(t, cfg, +S.settings.sensitivity || 3, 90),
      recurring: E.findRecurring(t, 2) };
    // Cancelled but still charging: a charge after the day the user said they were cancelling (+3 days grace).
    R.stillCharging = [];
    R.subs.subscriptions.forEach(function (s) {
      var d = S.decisions[s.merchant];
      if (d && d.state === 'cancel' && E.dayNum(s.last_charge) > E.dayNum(d.at) + 3) R.stillCharging.push(s);
    });
    return R;
  }
  function changed() { R = null; save(); render(); }
  function subState(s) { var d = S.decisions[s.merchant]; return d ? d.state : null; }
  function verdict(s) {
    var st = subState(s);
    if (st === 'keep') return ['ok', 'Keeping'];
    if (st === 'cancel') return ['info', 'Cancelling'];
    if (!s.active) return ['muted', 'Stopped'];
    if (s.forgotten_score >= 4) return ['review', 'Review'];
    if (s.forgotten_score >= 2) return ['check', 'Check'];
    return ['ok', 'Looks fine'];
  }
  function reviewList() {
    return analyse().subs.subscriptions.filter(function (s) { return s.active && !subState(s) && s.forgotten_score >= 4; });
  }
  function unusualItems() {
    var u = analyse().unusual, items = [];
    u.possible_duplicate_charges.forEach(function (d) { items.push({ kind: 'dup', key: 'dup|' + d.merchant + '|' + d.dates.join('|') + '|' + d.amount, d: d }); });
    u.new_merchants_large_charges.forEach(function (d) { items.push({ kind: 'new', key: 'new|' + d.merchant + '|' + d.date + '|' + d.amount, d: d }); });
    u.outlier_transactions.forEach(function (d) { items.push({ kind: 'out', key: 'out|' + d.merchant + '|' + d.date + '|' + d.amount, d: d }); });
    u.category_spikes.forEach(function (d) { items.push({ kind: 'spike', key: 'spike|' + d.category + '|' + d.month, d: d }); });
    u.fees_and_interest.forEach(function (d) { items.push({ kind: 'fee', key: 'fee|' + d.description + '|' + d.date + '|' + d.amount, d: d }); });
    // A duplicate pair also shows up as an outlier/new merchant; keep one card per charge.
    var seen = new Set();
    return items.filter(function (it) {
      if (S.dismissed[it.key]) return false;
      var id = it.kind === 'dup' ? it.d.merchant + '|' + it.d.dates[0] : it.kind === 'spike' ? it.key : it.d.merchant + '|' + it.d.date;
      // The duplicate card stands for both charges (dismissed or not), so don't flag them again separately.
      if (it.kind === 'out' || it.kind === 'new') {
        var dupHit = analyse().unusual.possible_duplicate_charges.some(function (p) { return p.merchant === it.d.merchant && p.dates.indexOf(it.d.date) >= 0; });
        if (dupHit) return false;
      }
      if (seen.has(id)) return false; seen.add(id); return true;
    });
  }

  // ------------------------------------------------------------------ charts
  function barsChart(monthly) {
    var data = monthly.slice(-6), W = 340, H = 170, pl = 40, pb = 22, pt = 10;
    var max = Math.max.apply(null, data.map(function (m) { return Math.max(m.income, m.spending); }).concat([1]));
    var step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step;
    if (nice / step > 5) step *= 2;
    var cw = (W - pl) / data.length, bw = Math.min(16, cw / 3), y = function (v) { return pt + (H - pt - pb) * (1 - v / nice); };
    var g = '';
    for (var v = 0; v <= nice + 1e-6; v += step) {
      g += '<line class="grid" x1="' + pl + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (v >= 1000 ? (v / 1000) + 'k' : v) + '</text>';
    }
    data.forEach(function (m, i) {
      var cx = pl + cw * i + cw / 2;
      g += '<rect x="' + (cx - bw - 1) + '" y="' + y(m.income) + '" width="' + bw + '" height="' + (y(0) - y(m.income)) + '" rx="3" fill="var(--bar-in)"><title>Money in ' + fmt(m.income) + '</title></rect>';
      g += '<rect x="' + (cx + 1) + '" y="' + y(m.spending) + '" width="' + bw + '" height="' + (y(0) - y(m.spending)) + '" rx="3" fill="var(--bar-out)"><title>Spending ' + fmt(m.spending) + '</title></rect>';
      g += '<text x="' + cx + '" y="' + (H - 5) + '" text-anchor="middle">' + monthName(m.month, true) + '</text>';
    });
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Money in and spending by month">' + g + '</svg>';
  }
  function payoffChart(a, b) {
    if (!a && !b) return '';
    var W = 340, H = 150, pl = 44, pb = 22, pt = 8, sa = a || [], sb = b || [];
    var n = Math.max(sa.length, sb.length) - 1, max = Math.max(sa[0] || 0, sb[0] || 0, 1);
    if (n < 1) return '';
    var x = function (i) { return pl + (W - pl - 6) * i / n; }, y = function (v) { return pt + (H - pt - pb) * (1 - v / max); };
    function path(s) { if (!s.length) return ''; var step = Math.max(1, Math.floor(s.length / 120)), d = ''; for (var i = 0; i < s.length; i += step) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s[i]).toFixed(1); d += 'L' + x(s.length - 1).toFixed(1) + ' ' + y(0).toFixed(1); return d; }
    var g = '';
    [0, .5, 1].forEach(function (f) { g += '<line class="grid" x1="' + pl + '" x2="' + W + '" y1="' + y(max * f) + '" y2="' + y(max * f) + '"/><text x="' + (pl - 6) + '" y="' + (y(max * f) + 4) + '" text-anchor="end">' + (max * f >= 1000 ? Math.round(max * f / 100) / 10 + 'k' : Math.round(max * f)) + '</text>'; });
    var ticks = n > 48 ? 12 : n > 18 ? 6 : 3;
    for (var t = 0; t <= n; t += ticks) g += '<text x="' + x(t) + '" y="' + (H - 5) + '" text-anchor="middle">' + (t === 0 ? 'now' : (t >= 12 && t % 12 === 0 ? (t / 12) + 'y' : t + 'm')) + '</text>';
    if (sa.length) g += '<path d="' + path(sa) + 'L' + x(0) + ' ' + y(0) + 'Z" fill="var(--bar-out)" opacity=".12"/><path d="' + path(sa) + '" fill="none" stroke="var(--bar-out)" stroke-width="2.5"/>';
    if (sb.length) g += '<path d="' + path(sb) + '" fill="none" stroke="var(--mint)" stroke-width="2.5" stroke-dasharray="5 4"/>';
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Balance over time">' + g + '</svg>';
  }
  function sparkline(vals) {
    if (vals.length < 2) return '';
    var W = 90, H = 26, mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals), rng = mx - mn || 1;
    var pts = vals.map(function (v, i) { return (i * (W - 4) / (vals.length - 1) + 2).toFixed(1) + ',' + (H - 3 - (v - mn) / rng * (H - 6)).toFixed(1); });
    var last = pts[pts.length - 1].split(',');
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--ember-2)" stroke-width="2" stroke-linejoin="round"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="3" fill="var(--ember-2)"/></svg>';
  }
  function ring(frac) {
    var r = 46, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
    return '<svg class="ring" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="' + r + '" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="11"/>' +
      '<circle class="arc" cx="56" cy="56" r="' + r + '" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - f)).toFixed(1) + '" transform="rotate(-90 56 56)"/>' +
      '<text x="56" y="56" text-anchor="middle" font-size="24">' + Math.round(f * 100) + '%</text><text x="56" y="74" text-anchor="middle" font-size="10" font-weight="600" opacity=".85">of subs</text></svg>';
  }

  // ------------------------------------------------------------------ views
  function sampleBanner() {
    if (!S.sample) return '';
    return '<div class="banner"><span class="grow"><b>Sample data.</b> These are made-up statements so you can see what Hearth finds. Nothing here is yours.</span>' +
      '<button class="btn primary" data-act="import">Import my statements</button></div>';
  }
  function emptyData() {
    return '<div class="card empty">' + icon('upload') + '<h2>Add your statements</h2><p>Download CSV files from your bank and card websites and import them here. Everything stays on this device.</p>' +
      '<div class="btns"><button class="btn primary" data-act="import">Import CSV files</button><button class="btn" data-act="sample">Try sample data</button></div></div>';
  }

  function viewHome() {
    if (!S.txns.length) return emptyData();
    var A = analyse(), ov = A.ov, subs = A.subs, rev = reviewList(), lvl = S.settings.level;
    var revAnnual = rev.reduce(function (a, s) { return a + s.annualized_cost; }, 0);
    var dups = unusualItems().filter(function (i) { return i.kind === 'dup'; });
    var dupTotal = dups.reduce(function (a, i) { return a + i.d.amount; }, 0);
    var feeTotal = A.unusual.fees_and_interest.reduce(function (a, f) { return a - f.amount; }, 0);
    var atStake = revAnnual + dupTotal + feeTotal;
    var cancelled = subs.subscriptions.filter(function (s) { return subState(s) === 'cancel'; });
    var savedYr = cancelled.reduce(function (a, s) { return a + (S.decisions[s.merchant].annual || s.annualized_cost); }, 0);
    var frac = subs.active_annual_cost ? revAnnual / subs.active_annual_cost : 0;

    var h = sampleBanner();
    h += '<div class="hero"><div class="hero-grid"><div><div class="eyebrow">Worth a look this year</div><div class="big num" id="atStake">' + fmt(atStake) + '</div>' +
      '<p class="sub">' + (rev.length ? rev.length + ' subscription' + (rev.length > 1 ? 's' : '') + ' to review' : 'No subscriptions need review') +
      (dups.length ? ', ' + dups.length + ' possible duplicate charge' + (dups.length > 1 ? 's' : '') : '') + (feeTotal ? ', ' + fmt(feeTotal) + ' in fees' : '') + '.</p></div>' + ring(frac) + '</div>' +
      '<div class="hero-stats"><div class="hero-stat"><b class="num">' + fmt(subs.active_monthly_cost) + '</b>subscriptions / month</div>' +
      '<div class="hero-stat"><b class="num">' + subs.active_count + '</b>active subscriptions</div>' +
      (savedYr ? '<div class="hero-stat"><b class="num">' + fmt(savedYr) + '</b>cut per year</div>' : '') + '</div></div>';

    // Actions, most valuable first
    var acts = [];
    A.stillCharging.forEach(function (s) { acts.push({ ico: 'alert', tone: 'bad', t: s.merchant + ' charged you after you cancelled', d: 'Last charge ' + dateLabel(s.last_charge) + '. Check that the cancellation went through.', amt: fmt(s.latest_amount, true), go: 'subs' }); });
    if (dups.length) acts.push({ ico: 'dup', tone: 'bad', t: 'Possible duplicate charge' + (dups.length > 1 ? 's' : ''), d: dups.map(function (i) { return i.d.merchant; }).join(', '), amt: fmt(dupTotal, true), go: 'unusual' });
    if (rev.length) acts.push({ ico: 'repeat', tone: 'ember', t: 'Review ' + rev.length + ' subscription' + (rev.length > 1 ? 's' : ''), d: rev.slice(0, 3).map(function (s) { return s.merchant; }).join(', ') + (rev.length > 3 ? '…' : ''), amt: fmt(revAnnual) + '/yr', go: 'subs' });
    A.debts.debts.forEach(function (d) {
      if (d.flags.indexOf('never') >= 0) acts.push({ ico: 'debt', tone: 'bad', t: d.name + ': balance isn\'t going down', d: 'Payments are below the monthly interest.', amt: fmt(d.estimated_monthly_interest) + '/mo', go: 'debt' });
      else if (d.flags.indexOf('minimum') >= 0 && d.if_paid_100_more_per_month) acts.push({ ico: 'debt', tone: 'warn', t: 'Pay $100 more on ' + d.name, d: 'Debt-free ' + years(d.payoff_months_at_current_pace - d.if_paid_100_more_per_month.payoff_months) + ' sooner.', amt: 'save ' + fmt(d.if_paid_100_more_per_month.interest_saved), go: 'debt' });
      if (d.flags.indexOf('missed') >= 0) acts.push({ ico: 'clock', tone: 'warn', t: 'No ' + d.name + ' payment found', d: d.months_with_no_payment.map(function (m) { return monthName(m); }).join(', '), amt: '', go: 'debt' });
    });
    if (A.cmp && !A.cmp.error && A.cmp.total_recurring.change > 5) acts.push({ ico: 'bills', tone: 'warn', t: 'Bills went up in ' + monthName(A.cmp.month_b), d: (A.cmp.items[0] ? A.cmp.items[0].merchant + ' changed the most.' : ''), amt: '+' + fmt(A.cmp.total_recurring.change, true), go: 'bills' });
    var others = unusualItems().filter(function (i) { return i.kind === 'new' || i.kind === 'out'; });
    if (others.length) acts.push({ ico: 'spark', tone: 'sky', t: others.length + ' unusual charge' + (others.length > 1 ? 's' : ''), d: 'Larger than usual or at a new merchant.', amt: '', go: 'unusual' });
    if (feeTotal) acts.push({ ico: 'fee', tone: 'warn', t: 'Fees and interest charged', d: 'Ask your bank to waive them.', amt: fmt(feeTotal, true), go: 'unusual' });
    if (!A.debts.debts.length && A.debts.unconfigured_debt_payments.length) acts.push({ ico: 'debt', tone: 'sky', t: 'Track your debt payments', d: 'Hearth found payments to ' + A.debts.unconfigured_debt_payments.slice(0, 2).map(function (o) { return o.merchant; }).join(' and ') + '.', amt: '', go: 'debt' });

    h += '<div class="section-head"><h2>What to do next</h2><span class="mute small">' + acts.length + ' item' + (acts.length === 1 ? '' : 's') + '</span></div>';
    if (!acts.length) h += '<div class="card empty">' + icon('leaf') + '<p>Nothing needs attention right now.</p></div>';
    h += '<div class="stack">' + acts.slice(0, lvl === 1 ? 5 : 8).map(function (a) {
      return '<button class="action" data-go="' + a.go + '"><span class="ico ' + a.tone + '">' + icon(a.ico) + '</span><span class="wrap"><b>' + esc(a.t) + '</b><br><span class="mute small">' + esc(a.d) + '</span></span><span class="amount ' + (a.tone === 'ember' || a.tone === 'bad' ? 'ember' : '') + ' num">' + esc(a.amt) + '</span></button>';
    }).join('') + '</div>';

    // Upcoming charges
    var ref = E.dayNum(ov.date_range[1]), today = E.dayNum(new Date().toISOString().slice(0, 10));
    var base = today > ref && today - ref < 60 ? today : ref;
    var up = A.recurring.filter(function (r) { return r.active && r.next_expected && E.dayNum(r.next_expected) >= base && E.dayNum(r.next_expected) - base <= 31; })
      .sort(function (a, b) { return a.next_expected < b.next_expected ? -1 : 1; });
    if (up.length) {
      h += '<div class="card"><div class="row between"><h3>Coming up</h3><span class="mute small">next 31 days</span></div><div class="list">' + up.slice(0, 7).map(function (r) {
        var days = E.dayNum(r.next_expected) - base;
        return '<div class="tx"><span class="wrap"><b>' + esc(r.merchant) + '</b> <span class="mute small">' + (days === 0 ? 'today' : 'in ' + days + ' day' + (days > 1 ? 's' : '')) + '</span></span><span class="amount num">' + fmt(r.latest_amount, true) + '</span></div>';
      }).join('') + '</div></div>';
    }

    // Money in vs out
    h += '<div class="card"><div class="row between wrapit"><h3>Money in and out</h3><div class="legend"><span><i style="background:var(--bar-in)"></i>In</span><span><i style="background:var(--bar-out)"></i>Spending</span></div></div>' + barsChart(ov.monthly) +
      '<p class="mute small">' + esc(dateLabel(ov.date_range[0])) + ' to ' + esc(dateLabel(ov.date_range[1])) + ' · ' + ov.transactions + ' transactions · ' + ov.accounts.length + ' account' + (ov.accounts.length === 1 ? '' : 's') + '. Transfers between your accounts are left out.</p></div>';

    // Category bars
    var cats = Object.keys(ov.spending_by_category), total = cats.reduce(function (a, c) { return a + ov.spending_by_category[c]; }, 0);
    if (cats.length) {
      h += '<div class="card"><h3>Where it went</h3><div class="stack" style="margin-top:10px">' + cats.slice(0, lvl === 1 ? 5 : 9).map(function (c) {
        var v = ov.spending_by_category[c], p = total ? v / total : 0;
        return '<div class="cat-row"><span class="wrap">' + esc(c) + '</span><span class="num mute small">' + fmt(v) + ' · ' + Math.round(p * 100) + '%</span><div class="cat-bar"><span style="width:' + (p * 100).toFixed(1) + '%;background:hsl(' + hue(c) + ' 70% 55%)"></span></div></div>';
      }).join('') + '</div></div>';
    }
    return h;
  }

  var subFilter = 'review';
  function subCard(s) {
    var v = verdict(s), st = subState(s), lvl = S.settings.level;
    var amounts = S.txns.filter(function (t) { return t.merchant === s.merchant && t.amount < 0; }).map(function (t) { return -t.amount; });
    var reasons = lvl === 1 ? s.flags.map(function (f) { return T.flags[f] ? T.flags[f].title + '.' : ''; }).filter(Boolean) : s.reasons;
    var h = '<article class="card sub" data-merchant="' + esc(s.merchant) + '"><div class="sub-top">' + avatar(s.merchant) +
      '<div class="wrap"><h3>' + esc(s.merchant) + '</h3><div class="mono l2">' + esc(s.example_description) + '</div><div class="mute small">' + esc(s.category) + '</div></div>' +
      '<div style="text-align:right"><div class="amount num">' + fmt(s.latest_amount, true) + '</div><div class="mute small">per ' + CAD[s.cadence] + '</div></div></div>';
    h += '<div class="row between wrapit"><span class="pill ' + v[0] + '">' + v[1] + '</span>' +
      '<span class="mute small num l2">' + (s.active ? fmt(s.annualized_cost) + ' a year' : 'last charged ' + dateLabel(s.last_charge)) + '</span>' +
      '<span class="l3 mute small num">score ' + s.forgotten_score + ' · ' + s.occurrences + ' charges · ±' + s.amount_variation_pct + '%</span>' + (lvl > 1 ? sparkline(amounts) : '') + '</div>';
    if (R.stillCharging.indexOf(s) >= 0) h += '<p class="state-note cancel">Charged again on ' + dateLabel(s.last_charge) + ', after you marked it as cancelling.</p>';
    if (reasons.length && !st) h += '<ul class="reasons">' + reasons.map(function (r) { return '<li>' + icon('flag') + '<span>' + esc(r) + '</span></li>'; }).join('') + '</ul>';
    if (st === 'keep') h += '<p class="state-note keep">You use this. Hearth won\'t flag it as unknown.</p>';
    if (st === 'cancel') h += '<p class="state-note cancel">Cancelling. ' + fmt(S.decisions[s.merchant].annual || s.annualized_cost) + ' a year back in your pocket once it stops.</p>';
    h += '<div class="btns">' + (st ? '<button class="btn ghost" data-act="undo">Undo</button>' :
      '<button class="btn" data-act="keep">' + icon('check').replace('<svg', '<svg width="16" height="16" style="vertical-align:-3px"') + ' I use this</button><button class="btn ember" data-act="cancel">I\'ll cancel it</button>') +
      '<button class="btn ghost" data-act="details">Go deeper</button></div></article>';
    return h;
  }
  function viewSubs() {
    if (!S.txns.length) return emptyData();
    var A = analyse(), all = A.subs.subscriptions;
    var groups = {
      review: all.filter(function (s) { return s.active && !subState(s) && s.forgotten_score >= 2; }),
      active: all.filter(function (s) { return s.active; }),
      keep: all.filter(function (s) { return subState(s) === 'keep'; }),
      cancel: all.filter(function (s) { return subState(s) === 'cancel'; }),
      stopped: all.filter(function (s) { return !s.active; })
    };
    var labels = { review: 'To review', active: 'All active', keep: 'Keeping', cancel: 'Cancelling', stopped: 'Stopped' };
    var h = sampleBanner() + '<div class="section-head"><h2>Subscriptions</h2><span class="mute num">' + fmt(A.subs.active_monthly_cost) + '/mo · ' + fmt(A.subs.active_annual_cost) + '/yr</span></div>';
    h += '<div class="chips" role="group" aria-label="Filter subscriptions">' + Object.keys(labels).map(function (k) {
      return '<button class="chip" data-filter="' + k + '" aria-pressed="' + (subFilter === k) + '">' + labels[k] + ' · ' + groups[k].length + '</button>';
    }).join('') + '</div>';
    var list = groups[subFilter];
    if (!list.length) h += '<div class="card empty">' + icon('leaf') + '<p>' + (subFilter === 'review' ? 'Nothing left to review. Nice work.' : 'Nothing here yet.') + '</p></div>';
    h += list.map(subCard).join('');
    if (A.subs.possible_annual_plans.length && (subFilter === 'review' || subFilter === 'active')) {
      h += '<div class="card"><h3>Possible yearly plans</h3><p class="mute small">Charged once in your data at a subscription-type merchant. These may renew a year later.</p><div class="list">' +
        A.subs.possible_annual_plans.map(function (p) { return '<div class="tx"><span class="wrap"><b>' + esc(p.merchant) + '</b><br><span class="mute small">Paid ' + dateLabel(p.date) + ' · may renew around ' + dateLabel(p.renews_around) + '</span></span><span class="amount num">' + fmt(-p.amount, true) + '</span></div>'; }).join('') + '</div></div>';
    }
    h += '<div class="card flat"><h3>How to cancel</h3><ul class="reasons" style="margin-top:8px">' + T.cancelHowTo.map(function (t) { return '<li>' + icon('check') + '<span>' + esc(t) + '</span></li>'; }).join('') + '</ul></div>';
    return h;
  }

  var extra = {};
  function debtCard(d, i) {
    var lvl = S.settings.level, ex = extra[d.name] || 0, h = '<article class="card stack" data-debt="' + i + '">';
    h += '<div class="row between wrapit"><div class="wrap"><h3>' + esc(d.name) + '</h3><span class="mute small">' + esc(d.kind || 'Debt') + (d.apr != null ? ' · ' + d.apr + '% APR' : '') + '</span></div>' +
      '<div style="text-align:right"><div class="amount num">' + (d.balance ? fmt(d.balance) : '–') + '</div><div class="mute small">balance</div></div></div>';
    h += '<div class="kpis"><div class="kpi"><b>' + fmt(d.average_monthly_payment) + '</b><span>avg payment / mo</span></div>' +
      '<div class="kpi"><b>' + (d.balance && d.apr != null ? years(d.payoff_months_at_current_pace) : '–') + '</b><span>to pay off at this pace</span></div>' +
      '<div class="kpi"><b>' + (d.estimated_monthly_interest != null ? fmt(d.estimated_monthly_interest) : '–') + '</b><span>interest this month</span></div></div>';
    var months = Object.keys(d.monthly_payments);
    if (months.length) {
      h += '<div class="month-dots" aria-label="Payments by month">' + months.map(function (m) {
        var v = d.monthly_payments[m], cls = v <= 0 ? 'miss' : d.minimum_payment && v < d.minimum_payment - 0.01 ? 'under' : 'paid';
        return '<span class="mdot" title="' + monthName(m) + ': ' + fmt(v, true) + '"><i class="' + cls + '">' + icon(cls === 'miss' ? 'x' : cls === 'under' ? 'alert' : 'check') + '</i>' + monthName(m, true) + '</span>';
      }).join('') + '</div>';
    }
    if (d.notes.length) h += '<ul class="reasons">' + d.notes.map(function (n) { return '<li>' + icon('flag') + '<span>' + esc(n.replace(/\b(\d{4}-\d{2})\b/g, function (m) { return monthName(m, true) + ' ' + m.slice(0, 4); })) + '</span></li>'; }).join('') + '</ul>';
    if (d.balance && d.apr != null && d.average_monthly_payment > 0) {
      var cur = E.payoff(d.balance, d.apr, d.average_monthly_payment), alt = E.payoff(d.balance, d.apr, d.average_monthly_payment + ex);
      var saved = cur[1] != null && alt[1] != null ? cur[1] - alt[1] : null, sooner = cur[0] != null && alt[0] != null ? cur[0] - alt[0] : null;
      h += '<div class="slider-wrap"><label class="field" for="ex-' + i + '">Pay more each month: <span class="num" style="color:var(--ink)">+' + fmt(ex) + '</span></label>' +
        '<input type="range" id="ex-' + i + '" min="0" max="' + Math.max(500, Math.ceil(d.balance / 20 / 50) * 50) + '" step="25" value="' + ex + '" data-extra="' + esc(d.name) + '">' +
        '<p class="small" data-extra-out="' + i + '">' + (ex ? (alt[0] == null ? 'Still not enough to cover the interest.' : 'Debt-free in <b>' + years(alt[0]) + '</b>' + (sooner != null ? ', <b class="delta-down">' + years(sooner) + ' sooner</b>' : '') + (saved != null ? ', saving <b class="delta-down">' + fmt(saved) + '</b> in interest.' : '.')) : (cur[0] == null ? 'At this pace the balance never goes down. Move the slider to find a payment that works.' : 'At this pace you pay ' + fmt(cur[1]) + ' in interest. Move the slider to see what paying more saves.')) + '</p></div>';
      h += payoffChart(cur[2], ex ? alt[2] : null) + '<div class="legend"><span><i style="background:var(--bar-out)"></i>Current pace</span>' + (ex ? '<span><i style="background:var(--mint)"></i>With +' + fmt(ex) + '</span>' : '') + '</div>';
    } else if (!d.balance || d.apr == null) {
      h += '<p class="mute small">Add the balance and interest rate to see a payoff timeline.</p>';
    }
    if (lvl >= 3 && d.last_payment) h += '<p class="mono">Matches "' + esc((S.cfg.debts[i].match || []).join('", "')) + '" · last payment ' + esc(d.last_payment.date) + ' ' + fmt(-d.last_payment.amount, true) + ' · ' + d.payments_found + ' payments found</p>';
    h += '<div class="btns"><button class="btn" data-act="edit-debt">Edit</button>' + (d.flags.length ? '<button class="btn ghost" data-act="debt-info" data-flag="' + d.flags[0] + '">Go deeper</button>' : '') + '</div></article>';
    return h;
  }
  function viewDebt() {
    if (!S.txns.length) return emptyData();
    var A = analyse(), D = A.debts, h = sampleBanner();
    h += '<div class="section-head"><h2>Debt</h2><span class="mute num">' + (D.total_known_balance ? fmt(D.total_known_balance) + ' owed' : '') + '</span></div>';
    if (D.debts.length) {
      h += '<div class="card"><div class="kpis"><div class="kpi"><b>' + fmt(D.total_paid_toward_debt) + '</b><span>paid toward debt in your data</span></div>' +
        '<div class="kpi"><b>' + fmt(D.debts.reduce(function (a, d) { return a + (d.estimated_monthly_interest || 0); }, 0)) + '</b><span>interest per month</span></div>' +
        '<div class="kpi"><b>' + fmt(D.interest_and_fees_total) + '</b><span>fees charged</span></div></div></div>';
    }
    h += D.debts.map(debtCard).join('');
    if (D.debts.length > 1 && D.avalanche_order.length > 1) {
      h += '<div class="card stack"><div class="row between"><h3>Which to pay first</h3><button class="btn ghost" data-act="debt-info" data-flag="strategy">Go deeper</button></div>' +
        '<div class="grid2 collapse"><div class="kpi"><span>Saves the most interest</span><b style="font-size:.95rem">' + D.avalanche_order.map(esc).join(' → ') + '</b></div>' +
        '<div class="kpi"><span>Clears whole debts soonest</span><b style="font-size:.95rem">' + D.snowball_order.map(esc).join(' → ') + '</b></div></div></div>';
    }
    if (D.unconfigured_debt_payments.length) {
      h += '<div class="card"><h3>Payments that look like debt</h3><p class="mute small">Track one to see missed months and a payoff plan.</p><div class="list">' + D.unconfigured_debt_payments.map(function (o) {
        return '<div class="tx"><span class="wrap"><b>' + esc(o.merchant) + '</b><br><span class="mute small">' + o.payments + ' payments · ' + fmt(o.total_paid) + ' total</span></span><button class="btn" data-act="track" data-merchant="' + esc(o.merchant) + '">Track</button></div>';
      }).join('') + '</div></div>';
    }
    h += '<button class="btn primary" data-act="add-debt" style="justify-self:start">Add a debt</button>';
    if (!D.debts.length && !D.unconfigured_debt_payments.length) h += '<p class="mute small">No loan or card payments found. Add a debt to track it.</p>';
    return h;
  }

  function viewBills() {
    if (!S.txns.length) return emptyData();
    var A = analyse(), c = A.cmp, lvl = S.settings.level, h = sampleBanner() + '<div class="section-head"><h2>Bills, month over month</h2></div>';
    if (c.error) return h + '<div class="card empty">' + icon('clock') + '<p>' + esc(c.error) + ' Import more months to compare.</p></div>';
    var months = E.completeMonths(S.txns);
    function sel(id, val) { return '<select id="' + id + '">' + months.map(function (m) { return '<option value="' + m + '"' + (m === val ? ' selected' : '') + '>' + monthName(m) + '</option>'; }).join('') + '</select>'; }
    h += '<div class="card stack"><div class="grid2"><label class="field" for="billA">Compare<br>' + sel('billA', c.month_a) + '</label><label class="field" for="billB">with<br>' + sel('billB', c.month_b) + '</label></div>';
    var ch = c.total_recurring.change;
    h += '<div class="row between wrapit"><div><div class="mute small">Recurring bills</div><div class="amount num" style="font-size:1.5rem">' + fmt(c.total_recurring[c.month_b]) + '</div></div>' +
      '<div style="text-align:right"><div class="mute small">vs ' + monthName(c.month_a, true) + '</div><div class="num ' + (ch > 0.5 ? 'delta-up' : ch < -0.5 ? 'delta-down' : '') + '" style="font-size:1.1rem">' + (ch > 0 ? '+' : '') + fmt(ch, true) + '</div></div></div></div>';
    var rows = c.items.filter(function (r) { return lvl > 1 || r.status !== 'same'; });
    var max = Math.max.apply(null, c.items.map(function (r) { return Math.max(r.a, r.b); }).concat([1]));
    var st = { 'new': ['info', 'New'], missing: ['muted', 'Not charged'], changed: ['check', 'Changed'], same: ['ok', 'Same'] };
    h += '<div class="card"><div class="legend" style="margin-bottom:6px"><span><i style="background:var(--faint)"></i>' + monthName(c.month_a, true) + '</span><span><i style="background:var(--ember-2)"></i>' + monthName(c.month_b, true) + '</span></div>';
    if (!rows.length) h += '<p class="mute">Every recurring bill was the same in both months.</p>';
    h += rows.map(function (r) {
      return '<div class="cmp"><span class="wrap"><b>' + esc(r.merchant) + '</b> <span class="pill ' + st[r.status][0] + '">' + st[r.status][1] + '</span><br><span class="mute small">' + esc(r.category) +
        (lvl > 1 && r.typical_month ? ' · usually ' + fmt(r.typical_month, true) : '') + '</span></span>' +
        '<span class="num ' + (r.change > 0.5 ? 'delta-up' : r.change < -0.5 ? 'delta-down' : 'mute') + '">' + (r.change > 0 ? '+' : '') + fmt(r.change, true) + '</span>' +
        '<div class="cmp-bars"><span style="width:' + (r.a / max * 100).toFixed(1) + '%;background:var(--faint)"></span><span style="width:' + (r.b / max * 100).toFixed(1) + '%;background:var(--ember-2)"></span></div></div>';
    }).join('') + '</div>';
    if (lvl > 1) {
      var cats = Object.keys(c.by_category);
      if (cats.length) h += '<div class="card"><h3>By category</h3><div class="list">' + cats.map(function (k) { var v = c.by_category[k]; return '<div class="tx"><span class="wrap">' + esc(k) + '</span><span class="num ' + (v.change > 0.5 ? 'delta-up' : v.change < -0.5 ? 'delta-down' : 'mute') + '">' + (v.change > 0 ? '+' : '') + fmt(v.change, true) + '</span></div>'; }).join('') + '</div></div>';
    }
    return h;
  }

  function viewUnusual() {
    if (!S.txns.length) return emptyData();
    var A = analyse(), items = unusualItems(), lvl = S.settings.level, h = sampleBanner();
    h += '<div class="section-head"><h2>Unusual spending</h2><span class="mute small">' + dateLabel(A.unusual.window[0]) + ' to ' + dateLabel(A.unusual.window[1]) + '</span></div>';
    if (lvl >= 3) h += '<div class="card"><label class="field" for="sens">Sensitivity: <span class="num" style="color:var(--ink)">' + S.settings.sensitivity + '</span> (lower finds more)</label><input type="range" id="sens" min="2" max="5" step="0.5" value="' + S.settings.sensitivity + '"></div>';
    if (!items.length) return h + '<div class="card empty">' + icon('leaf') + '<p>Nothing unusual in the last 90 days.</p></div>';
    var meta = { dup: ['dup', 'bad', 'Possible duplicate'], 'new': ['spark', 'sky', 'New merchant, large charge'], out: ['up', 'warn', 'Larger than usual'], spike: ['bills', 'warn', 'Category jumped'], fee: ['fee', 'warn', 'Fee or interest'] };
    h += items.map(function (it) {
      var d = it.d, m = meta[it.kind], title, sub, amt;
      if (it.kind === 'dup') { title = d.merchant; sub = fmt(d.amount, true) + ' on ' + dateLabel(d.dates[0]) + ' and ' + dateLabel(d.dates[1]); amt = fmt(d.amount, true); }
      else if (it.kind === 'spike') { title = d.category + ' in ' + monthName(d.month); sub = fmt(d.spent) + ' vs your average of ' + fmt(d.prior_average); amt = '+' + fmt(d.increase); }
      else { title = it.kind === 'fee' ? d.description : d.merchant; sub = dateLabel(d.date) + (it.kind === 'out' ? ' · you usually spend ' + fmt(d.typical_amount, true) + (d.compared_to === 'category' ? ' in ' + d.category : ' here') : ''); amt = fmt(-d.amount, true); }
      return '<article class="card stack" data-key="' + esc(it.key) + '" data-kind="' + it.kind + '"><div class="row"><span class="ico ' + m[1] + '">' + icon(m[0]) + '</span><div class="wrap" style="flex:1"><span class="pill ' + (m[1] === 'bad' ? 'review' : m[1] === 'sky' ? 'info' : 'check') + '">' + m[2] + '</span><h3 style="margin-top:4px">' + esc(title) + '</h3><span class="mute small">' + esc(sub) + '</span>' +
        (lvl >= 3 && it.kind === 'out' ? '<div class="mono">robust z = ' + d.score + '</div>' : '') + (lvl >= 2 && d.description && it.kind !== 'fee' ? '<div class="mono l2">' + esc(d.description) + '</div>' : '') + '</div><span class="amount num">' + esc(amt) + '</span></div>' +
        '<div class="btns"><button class="btn" data-act="dismiss">This is fine</button><button class="btn ghost" data-act="unusual-info">Go deeper</button></div></article>';
    }).join('');
    return h;
  }

  var confirmDelete = false;
  function viewMore() {
    var lvl = S.settings.level, h = '';
    h += '<div class="section-head"><h2>Your statements</h2></div><div class="drop" id="drop">' + icon('upload') +
      '<b>Import CSV files from your bank or card</b><span class="mute small">On your bank\'s website, look for Download or Export transactions, and choose CSV. You can pick several files at once. Re-importing the same months won\'t create duplicates.</span>' +
      '<div class="btns" style="justify-content:center"><button class="btn primary" data-act="import">Choose files</button>' + (S.sample ? '' : '<button class="btn" data-act="sample">Load sample data</button>') + '</div></div>';
    if (S.imports.length) h += '<div class="card"><h3>Imported</h3><div class="list">' + S.imports.map(function (f) { return '<div class="tx"><span class="wrap">' + esc(f.name) + (f.flipped ? ' <span class="pill info">signs flipped</span>' : '') + '</span><span class="mute small num">' + f.rows + ' rows</span></div>'; }).join('') + '</div><p class="mute small" style="margin-top:8px">' + S.txns.length + ' transactions on this device.</p></div>';

    h += '<div class="section-head"><h2>Settings</h2></div><div class="card stack">';
    h += '<div class="field"><span>Detail level</span><div class="seg" role="group" aria-label="Detail level">' + ['Beginner', 'Intermediate', 'Advanced'].map(function (n, i) { return '<button data-level="' + (i + 1) + '" aria-pressed="' + (lvl === i + 1) + '">' + n + '</button>'; }).join('') + '</div></div>';
    h += '<div class="field"><span>Theme</span><div class="seg" role="group" aria-label="Theme">' + [['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(function (t) { return '<button data-theme-set="' + t[0] + '" aria-pressed="' + (S.settings.theme === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div></div>';
    if (NATIVE && NATIVE.scheduleAlerts) h += '<div class="field"><span>Remind me the day before a subscription charges</span><div class="seg" role="group" aria-label="Charge reminders"><button data-alerts="1" aria-pressed="' + !!S.settings.alerts + '">On</button><button data-alerts="0" aria-pressed="' + !S.settings.alerts + '">Off</button></div></div>';
    h += '<label class="field" for="known">Subscriptions you know about (comma separated)<input id="known" value="' + esc((S.cfg.known_subscriptions || []).join(', ')) + '" placeholder="netflix, spotify"></label>';
    h += '<label class="field l2" for="threshold">Flag first-time merchants above ($)<input id="threshold" inputmode="decimal" value="' + esc(S.cfg.large_purchase_threshold) + '"></label>';
    h += '</div>';

    h += '<div class="section-head"><h2>Backup</h2></div><div class="card stack"><p class="small">Make an encrypted backup to move Hearth to another phone or keep a copy. You choose the passphrase; without it nobody, including you, can open the backup.</p>' +
      '<label class="field" for="pass">Passphrase<input id="pass" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label>' +
      '<div class="btns"><button class="btn primary" data-act="backup">Make backup</button><button class="btn" data-act="restore">Restore from backup</button></div>' +
      '<div id="backupOut"></div></div>';

    h += '<div class="section-head"><h2>Privacy</h2></div><div class="card stack"><div class="row"><span class="ico mint">' + icon('lock') + '</span><p class="small wrap">Hearth works on your device. Your transactions, debts and settings are stored only here. Hearth has no account, no ads, no tracking, and makes no network requests.</p></div>' +
      '<button class="btn danger" data-act="delete" style="justify-self:start">' + (confirmDelete ? 'Tap again to delete everything' : 'Delete everything') + '</button></div>';

    h += '<div class="section-head"><h2>About & research</h2></div><div class="card stack">' + T.research.map(function (r) { return '<div><h3>' + esc(r.h) + '</h3><p class="small mute">' + esc(r.p) + '</p></div>'; }).join('') +
      '<div><h3>Sources</h3><ul class="src small">' + T.sources.map(function (s) { return '<li>' + (s[1] ? '<a href="' + esc(s[1]) + '" target="_blank" rel="noopener">' + esc(s[0]) + '</a>' : esc(s[0])) + '</li>'; }).join('') + '</ul></div>' +
      '<p class="mute small">Hearth gives general information, not financial, tax or legal advice.</p></div>';
    return h;
  }

  // ------------------------------------------------------------------ sheets
  function openSheet(title, html) {
    var sh = $('#sheet');
    sh.innerHTML = '<div class="grab"></div><div class="sheet-head"><h2 id="sheetTitle">' + esc(title) + '</h2><button class="btn ghost" data-act="close" aria-label="Close">' + icon('x').replace('<svg', '<svg width="18" height="18"') + '</button></div>' + html;
    $('#scrim').hidden = false; lastFocus = document.activeElement; var b = $('[data-act="close"]', sh); b && b.focus();
  }
  var lastFocus = null;
  function closeSheet() { $('#scrim').hidden = true; $('#sheet').innerHTML = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function explain(c) {
    var h = (c.body || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    if (c.todo && c.todo.length) h += '<h4>What to do</h4><ul>' + c.todo.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
    return h;
  }
  function subDetails(s) {
    var tx = S.txns.filter(function (t) { return t.merchant === s.merchant && t.amount < 0; }).slice().reverse();
    var h = '<p class="mute">' + esc(s.category) + ' · ' + fmt(s.latest_amount, true) + ' per ' + CAD[s.cadence] + (s.active ? ' · ' + fmt(s.annualized_cost) + ' a year' : ' · stopped') + '</p>';
    s.flags.forEach(function (f) { if (T.flags[f]) h += '<div class="card flat"><h3>' + esc(T.flags[f].title) + '</h3>' + explain(T.flags[f]) + '</div>'; });
    if (!s.flags.length) h += '<p>Nothing about this charge stands out. It has a steady price and schedule.</p>';
    h += '<h4>How to cancel</h4><ul>' + T.cancelHowTo.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
    h += '<h4>Charges (' + tx.length + ')</h4><div class="list">' + tx.slice(0, 24).map(function (t) { return '<div class="tx"><span class="wrap">' + dateLabel(t.date) + '<br><span class="mono">' + esc(t.description) + ' · ' + esc(t.account) + '</span></span><span class="num">' + fmt(-t.amount, true) + '</span></div>'; }).join('') + '</div>';
    h += '<p class="mono l3">first ' + s.first_charge + ' · last ' + s.last_charge + ' · next ' + (s.next_expected || '–') + ' · variation ±' + s.amount_variation_pct + '% · price change ' + s.price_change_pct + '%</p>';
    openSheet(s.merchant, h);
  }
  function debtForm(i, preset) {
    var d = i != null ? S.cfg.debts[i] : (preset || { name: '', match: [], kind: 'Credit card' });
    var kinds = ['Credit card', 'Auto loan', 'Student loan', 'Mortgage', 'Personal loan', 'Medical', 'Other'];
    var h = '<form id="debtForm" class="stack" novalidate>' +
      '<label class="field" for="dName">Name<input id="dName" required value="' + esc(d.name) + '" placeholder="Chase Visa"></label>' +
      '<label class="field" for="dKind">Type<select id="dKind">' + kinds.map(function (k) { return '<option' + (String(d.kind).toLowerCase() === k.toLowerCase() ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
      '<label class="field" for="dMatch">Words on your statement for this payment<input id="dMatch" value="' + esc((d.match || []).join(', ')) + '" placeholder="chase card payment"></label>' +
      '<div class="grid2"><label class="field" for="dBal">Balance ($)<input id="dBal" inputmode="decimal" value="' + esc(d.balance == null ? '' : d.balance) + '"></label>' +
      '<label class="field" for="dApr">Interest rate (APR %)<input id="dApr" inputmode="decimal" value="' + esc(d.apr == null ? '' : d.apr) + '"></label></div>' +
      '<label class="field" for="dMin">Minimum payment ($)<input id="dMin" inputmode="decimal" value="' + esc(d.minimum_payment == null ? '' : d.minimum_payment) + '"></label>' +
      '<p class="small mute" id="dErr" role="alert"></p><div class="btns"><button class="btn primary" type="submit">Save</button>' + (i != null ? '<button class="btn danger" type="button" data-act="remove-debt" data-i="' + i + '">Remove</button>' : '') + '</div></form>';
    openSheet(i != null ? 'Edit debt' : 'Add a debt', h);
    $('#debtForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var num = function (id) { var v = $(id).value.replace(/[$,%\s]/g, ''); return v === '' ? null : +v; };
      var name = $('#dName').value.trim().slice(0, 60), bal = num('#dBal'), apr = num('#dApr'), min = num('#dMin');
      var err = !name ? 'Give the debt a name.' : [bal, apr, min].some(function (v) { return v != null && (isNaN(v) || v < 0); }) ? 'Use positive numbers for balance, rate and minimum.' : apr != null && apr > 100 ? 'The interest rate looks too high. Enter it as a percent, like 22.9.' : '';
      if (err) { $('#dErr').textContent = err; return; }
      var match = $('#dMatch').value.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
      var rec = { name: name, kind: $('#dKind').value, match: match.length ? match : [name.toLowerCase()], balance: bal, apr: apr, minimum_payment: min };
      if (i != null) S.cfg.debts[i] = rec; else S.cfg.debts.push(rec);
      closeSheet(); haptic('success'); toast('Saved ' + name); changed();
    });
  }

  // ------------------------------------------------------------------ backup (AES-GCM, key from passphrase via PBKDF2)
  function b64(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function unb64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function keyFrom(pass, salt) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 210000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function makeBackup(pass) {
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    return keyFrom(pass, salt).then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(S))); })
      .then(function (ct) { return 'HEARTH1:' + b64(salt) + ':' + b64(iv) + ':' + b64(ct); });
  }
  function readBackup(text, pass) {
    var p = String(text).trim().split(':');
    if (p[0] !== 'HEARTH1' || p.length !== 4) return Promise.reject(new Error('format'));
    return keyFrom(pass, unb64(p[1])).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p[2]) }, k, unb64(p[3])); })
      .then(function (pt) { return migrate(JSON.parse(new TextDecoder().decode(pt))); });
  }

  // ------------------------------------------------------------------ import
  function importFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    Promise.all(list.map(function (f) { return f.text().then(function (t) { return { name: f.name, text: t }; }); })).then(importTexts);
  }
  function importTexts(items) {
    var base = S.sample ? [] : S.txns, msgs = [], all = [], imports = S.sample ? [] : S.imports.slice();
    items.forEach(function (f) {
      var acct = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Account';
      var res = C.parseCSV(f.text, acct, 'auto');
      if (!res.transactions.length) { msgs.push(f.name + ': ' + (res.warnings[0] || 'no transactions found')); return; }
      all = all.concat(res.transactions);
      imports.push({ name: f.name, rows: res.transactions.length, flipped: res.flipped, at: new Date().toISOString().slice(0, 10) });
      res.warnings.forEach(function (w) { msgs.push(f.name + ': ' + w); });
    });
    if (!all.length) { openSheet('Nothing imported', '<p>' + msgs.map(esc).join('<br>') + '</p><p class="mute small">Hearth needs a CSV with a date column, a description column, and an amount (or debit and credit) column.</p>'); return; }
    var wasSample = S.sample;
    if (wasSample) { S.cfg = defaults().cfg; S.decisions = {}; S.dismissed = {}; }
    var m = C.merge(base, all);
    S.txns = m.transactions; S.sample = false; S.imports = imports;
    haptic('success'); changed(); go('home');
    toast('Added ' + m.added + ' transactions' + (m.skipped ? ', skipped ' + m.skipped + ' already imported' : '') + '.');
    if (msgs.length) openSheet('Imported with notes', '<p>' + msgs.map(esc).join('<br>') + '</p>');
  }

  // ------------------------------------------------------------------ native bridge (no-op on the web)
  function pushNative() {
    if (!NATIVE) return;
    try {
      var A = analyse(), ref = E.dayNum(A.ov.date_range ? A.ov.date_range[1] : new Date().toISOString().slice(0, 10));
      var up = (A.recurring || []).filter(function (r) { return r.active && r.next_expected; }).map(function (r) { return { date: r.next_expected, title: r.merchant, amount: r.latest_amount }; });
      NATIVE.scheduleAlerts && NATIVE.scheduleAlerts(JSON.stringify(S.settings.alerts ? up.filter(function (u) { return E.dayNum(u.date) >= ref; }).slice(0, 30) : []));
      NATIVE.setWidget && NATIVE.setWidget(JSON.stringify({ monthly: A.subs.active_monthly_cost, review: reviewList().length, next: up.sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 3) }));
    } catch (e) { /* bridge is optional */ }
  }

  // ------------------------------------------------------------------ render & routing
  var TABS = [['home', 'Home', 'home'], ['subs', 'Subs', 'repeat'], ['debt', 'Debt', 'debt'], ['bills', 'Bills', 'bills'], ['unusual', 'Unusual', 'alert'], ['more', 'More', 'more']];
  var VIEWS = { home: viewHome, subs: viewSubs, debt: viewDebt, bills: viewBills, unusual: viewUnusual, more: viewMore };
  var current = 'home';
  function applyTheme() {
    var t = S.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
    document.body.className = 'lvl-' + S.settings.level;
    $('#levelBtn').innerHTML = icon('spark').replace('<svg', '<svg') + ['', 'Beginner', 'Intermediate', 'Advanced'][S.settings.level];
  }
  function render() {
    applyTheme();
    var badges = S.txns.length ? { subs: reviewList().length + analyse().stillCharging.length, unusual: unusualItems().length } : {};
    $('#tabs').innerHTML = TABS.map(function (t) {
      return '<button class="tab" role="tab" id="tab-' + t[0] + '" aria-controls="view-' + t[0] + '" aria-selected="' + (current === t[0]) + '" data-tab="' + t[0] + '">' + icon(t[2]) + t[1] + (badges[t[0]] ? '<span class="badge">' + badges[t[0]] + '</span>' : '') + '</button>';
    }).join('');
    $$('.view').forEach(function (v) { v.hidden = v.dataset.view !== current; });
    var view = $('#view-' + current);
    try { view.innerHTML = VIEWS[current](); } catch (e) { view.innerHTML = '<div class="card"><h3>Something went wrong</h3><p class="small mute">' + esc(e.message) + '</p></div>'; if (window.console) console.error(e); }
  }
  function go(tab) {
    if (!VIEWS[tab]) tab = 'home';
    if (current !== tab) { current = tab; window.scrollTo(0, 0); }
    if (location.hash !== '#' + tab) try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; }
    render();
  }

  // ------------------------------------------------------------------ events
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-tab],[data-go],[data-act],[data-filter],[data-level],[data-theme-set],[data-alerts]');
    if (!el) { if (e.target === $('#scrim')) closeSheet(); return; }
    if (el.dataset.tab && el.classList.contains('tab')) { haptic('light'); return go(el.dataset.tab); }
    if (el.dataset.go) return go(el.dataset.go);
    if (el.dataset.filter) { subFilter = el.dataset.filter; return render(); }
    if (el.dataset.level) { S.settings.level = +el.dataset.level; return changed(); }
    if (el.dataset.themeSet) { S.settings.theme = el.dataset.themeSet; return changed(); }
    if (el.dataset.alerts) { S.settings.alerts = el.dataset.alerts === '1'; toast(S.settings.alerts ? 'Reminders on' : 'Reminders off'); return changed(); }
    var act = el.dataset.act, card = el.closest('[data-merchant]'), A = S.txns.length ? analyse() : null;
    var sub = card && A ? A.subs.subscriptions.filter(function (s) { return s.merchant === card.dataset.merchant; })[0] : null;
    switch (act) {
      case 'close': return closeSheet();
      case 'import': return $('#fileInput').click();
      case 'sample': S = sampleState(); R = null; save(); go('home'); return toast('Loaded sample data');
      case 'keep': if (sub) { S.decisions[sub.merchant] = { state: 'keep', at: S.txns[S.txns.length - 1].date }; haptic('light'); toast('Got it. ' + sub.merchant + ' stays.'); changed(); } return;
      case 'cancel': if (sub) { S.decisions[sub.merchant] = { state: 'cancel', at: S.txns[S.txns.length - 1].date, annual: sub.annualized_cost }; haptic('success'); toast(fmt(sub.annualized_cost) + ' a year saved once it stops'); changed(); } return;
      case 'undo': if (sub) { delete S.decisions[sub.merchant]; changed(); } return;
      case 'details': return sub && subDetails(sub);
      case 'add-debt': return debtForm(null);
      case 'track': return debtForm(null, { name: titleCase(el.dataset.merchant), kind: 'Other', match: [el.dataset.merchant.toLowerCase()] });
      case 'edit-debt': return debtForm(+el.closest('[data-debt]').dataset.debt);
      case 'remove-debt': S.cfg.debts.splice(+el.dataset.i, 1); closeSheet(); toast('Removed'); return changed();
      case 'debt-info': var c = T.debt[el.dataset.flag] || T.debt.missed; return openSheet(c.title, explain(c));
      case 'unusual-info': var k = el.closest('[data-kind]').dataset.kind; var cc = { dup: T.duplicate, 'new': T.newLarge, out: T.outlier, spike: T.spike, fee: T.fees }[k]; return openSheet(cc.title, explain(cc));
      case 'dismiss': S.dismissed[el.closest('[data-key]').dataset.key] = Date.now(); haptic('light'); toast('Hidden'); return changed();
      case 'backup': return doBackup();
      case 'restore': return doRestore();
      case 'copy': return copyText($('#backupText'));
      case 'save-file': try { NATIVE.saveFile('hearth-backup-' + new Date().toISOString().slice(0, 10) + '.hearth', $('#backupText').value); } catch (x) { toast('Could not save the file'); } return;
      case 'restore-file': return $('#backupInput').click();
      case 'restore-go': return finishRestore();
      case 'delete':
        if (!confirmDelete) { confirmDelete = true; render(); setTimeout(function () { confirmDelete = false; if (current === 'more') render(); }, 5000); return; }
        try { localStorage.removeItem(KEY); } catch (x) { /* ignore */ }
        confirmDelete = false; S = defaults(); R = null; save(); toast('Everything deleted from this device'); return go('more');
    }
  });
  function titleCase(s) { return String(s).toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }
  function copyText(ta) {
    var done = function () { toast('Copied'); };
    try { navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); toast('Selected. Copy it with your keyboard or long-press.'); }); }
    catch (e) { ta.select(); toast('Selected. Copy it with your keyboard or long-press.'); }
  }
  function doBackup() {
    var pass = $('#pass').value;
    if (pass.length < 8) return toast('Use a passphrase of at least 8 characters.');
    if (!window.crypto || !crypto.subtle) return toast('This browser can\'t encrypt backups.');
    makeBackup(pass).then(function (text) {
      $('#backupOut').innerHTML = '<label class="field" for="backupText">Your encrypted backup<textarea id="backupText" readonly>' + esc(text) + '</textarea></label>' +
        '<div class="btns"><button class="btn" data-act="copy">' + icon('copy').replace('<svg', '<svg width="16" height="16" style="vertical-align:-3px"') + ' Copy</button>' + (NATIVE && NATIVE.saveFile ? '<button class="btn" data-act="save-file">Save file</button>' : '') + '</div>' +
        '<p class="mute small">Paste it into a note or email to yourself. It can only be opened with your passphrase.</p>';
    });
  }
  function doRestore() {
    $('#backupOut').innerHTML = '<label class="field" for="restoreText">Paste your backup<textarea id="restoreText" placeholder="HEARTH1:..."></textarea></label>' +
      '<div class="btns"><button class="btn primary" data-act="restore-go">Restore</button><button class="btn" data-act="restore-file">Choose backup file</button></div><p class="small" id="restoreErr" role="alert"></p>';
  }
  function finishRestore() {
    var pass = $('#pass').value, text = $('#restoreText') ? $('#restoreText').value : '';
    if (!text.trim()) return toast('Paste a backup first.');
    readBackup(text, pass).then(function (st) { S = st; R = null; save(); toast('Restored ' + S.txns.length + ' transactions'); go('home'); },
      function () { $('#restoreErr').textContent = 'That passphrase doesn\'t open this backup, or the backup text is incomplete.'; });
  }
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.extra) {
      extra[t.dataset.extra] = +t.value;
      var y = window.scrollY, focusId = t.id; render(); window.scrollTo(0, y); var n = document.getElementById(focusId); n && n.focus();
    }
    if (t.id === 'sens') { S.settings.sensitivity = +t.value; var y2 = window.scrollY; R = null; save(); render(); window.scrollTo(0, y2); var s2 = $('#sens'); s2 && s2.focus(); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'known') { S.cfg.known_subscriptions = t.value.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean); toast('Saved'); changed(); }
    if (t.id === 'threshold') { var v = +t.value.replace(/[$,\s]/g, ''); if (v > 0) { S.cfg.large_purchase_threshold = v; toast('Saved'); changed(); } else toast('Enter an amount above 0.'); }
    if (t.id === 'billA' || t.id === 'billB') { S.bills = { a: $('#billA').value, b: $('#billB').value }; if (S.bills.a >= S.bills.b) toast('Pick an earlier month on the left for a clearer comparison.'); changed(); }
    if (t.id === 'fileInput') { importFiles(t.files); t.value = ''; }
    if (t.id === 'backupInput' && t.files[0]) { t.files[0].text().then(function (txt) { if (!$('#restoreText')) doRestore(); $('#restoreText').value = txt.trim(); t.value = ''; }); }
  });
  $('#levelBtn').addEventListener('click', function () { S.settings.level = S.settings.level % 3 + 1; haptic('light'); toast(['', 'Beginner: plain words, top items', 'Intermediate: more detail', 'Advanced: every number'][S.settings.level]); changed(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#scrim').hidden) closeSheet(); });
  ['dragenter', 'dragover'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); var d = $('#drop'); d && d.classList.add('over'); } }); });
  document.addEventListener('dragleave', function () { var d = $('#drop'); d && d.classList.remove('over'); });
  document.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); importFiles(e.dataTransfer.files); } });
  window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (h && h !== current && VIEWS[h]) go(h); });

  // For native shells that pick files themselves (e.g. a share-sheet import).
  window.HearthApp = {
    importText: function (name, text) { importTexts([{ name: name, text: text }]); },
    go: go, toast: toast,
    // Android back button: close a sheet, else return to Home; false lets the app close.
    back: function () { if (!$('#scrim').hidden) { closeSheet(); return true; } if (current !== 'home') { go('home'); return true; } return false; }
  };

  var start = location.hash.slice(1);
  current = VIEWS[start] ? start : 'home';
  render();
  save(); // writes migrated or first-run state back
})();
