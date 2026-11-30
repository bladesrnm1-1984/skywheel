/* Core: helpers, icons, category look, state + migration, analysis cache, sheets, toast. */
var E = window.HearthEngine, C = window.HearthCSV, T = window.HearthContent, IN = window.HearthInsights;
var KEY = 'hearth.v1';                    // never rename: user data lives here
var NATIVE = window.HearthNative || null; // injected by the iOS/Android shells; absent on the web
var $ = function (s, el) { return (el || document).querySelector(s); };
var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ icons
var I = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  spending: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  bills: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  repeat: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5"/>',
  debt: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  alert: '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15M5 19l7-7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  dup: '<rect x="4" y="4" width="11" height="11" rx="2"/><rect x="9" y="9" width="11" height="11" rx="2"/>',
  fee: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  piggy: '<path d="M19 10c1 0 2 1 2 2v2h-2l-1 3h-3v-2H9v2H6l-1-3c-2-1-2-3-2-4a6 6 0 0 1 6-6h4c2 0 4 1 5 3"/><circle cx="15" cy="10" r=".8"/>',
  scale: '<path d="M12 3v18M5 21h14M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>'
};
function icon(n, size) {
  return '<svg ' + (size ? 'width="' + size + '" height="' + size + '" ' : '') + 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[n] || '') + '</svg>';
}

// Category look: one color and icon per category, everywhere in the app.
var CATS = {
  'Housing': ['#8b5cf6', '<path d="M3 11l9-7 9 7M5 10v10h14V10"/>'],
  'Groceries': ['#10b981', '<path d="M3 4h2l2.5 11h11L21 8H7"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>'],
  'Dining': ['#f97316', '<path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 1-3 3-3 6v3h3v9"/>'],
  'Transport': ['#0ea5e9', '<path d="M5 16V11l2-5h10l2 5v5M5 16h14M5 16v3M19 16v3"/><circle cx="8" cy="13" r=".8"/><circle cx="16" cy="13" r=".8"/>'],
  'Shopping': ['#ec4899', '<path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2"/>'],
  'Utilities': ['#eab308', '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'],
  'Insurance': ['#64748b', '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'],
  'Debt Payments': ['#ef4444', '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>'],
  'Streaming & Media': ['#a855f7', '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M10 9l5 3-5 3zM8 21h8"/>'],
  'Software & Cloud': ['#6366f1', '<path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-1 9z"/>'],
  'Fitness': ['#22c55e', '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>'],
  'Gaming': ['#14b8a6', '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3M16 12h.01M18 13.5h.01"/>'],
  'News & Reading': ['#78716c', '<path d="M4 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-5a2 2 0 0 0-2 2"/>'],
  'Memberships': ['#f59e0b', '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'],
  'Fees & Interest': ['#dc2626', '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>'],
  'Income': ['#16a34a', '<path d="M12 3v14M6 11l6 6 6-6M4 21h16"/>'],
  'Gas & Fuel': ['#c2410c', '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/>'],
  'Savings & Investing': ['#0d9488', '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'],
  'Transfers': ['#94a3b8', '<path d="M4 8h14l-3-3M20 16H6l3 3"/>'],
  'Uncategorized': ['#9ca3af', '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3 2.5c-.5.2-.5.6-.5 1.5M12 17h.01"/>']
};
var OTHER_COLORS = ['#f43f5e', '#06b6d4', '#84cc16', '#d946ef', '#fb923c', '#3b82f6'];
function catColor(c) {
  if (CATS[c]) return CATS[c][0];
  var cc = (S && S.customCats || []).filter(function (x) { return x.name === c; })[0];
  if (cc && cc.color) return cc.color;
  var h = 0; for (var i = 0; i < c.length; i++) h = (h * 31 + c.charCodeAt(i)) >>> 0;
  return OTHER_COLORS[h % OTHER_COLORS.length];
}
function catIcon(c, size) {
  var p = (CATS[c] || CATS.Uncategorized)[1];
  return '<span class="cat-ico" style="--c:' + catColor(c) + (size ? ';--s:' + size + 'px' : '') + '" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg></span>';
}
var ALL_CATS = Object.keys(CATS);
// Categories that are money moved between your own accounts: not spending, income or bills.
var MOVED_CATS = { 'Transfers': 1, 'Savings & Investing': 1 };
function allCats() {
  var seen = {}, out = [];
  ALL_CATS.concat((S.customCats || []).map(function (c) { return c.name; })).forEach(function (c) { if (!seen[c]) { seen[c] = 1; out.push(c); } });
  return out;
}

// ------------------------------------------------------------------ formatting
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(x, cents) {
  if (x == null || isNaN(x)) return '–';
  var v = Math.abs(x), s = v.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  return (x < 0 ? '-' : '') + '$' + s;
}
function shortMoney(v) { var a = Math.abs(v); return (v < 0 ? '-' : '') + '$' + (a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e4 ? Math.round(a / 1000) + 'k' : a >= 1000 ? (a / 1000).toFixed(1) + 'k' : Math.round(a)); }
function monthName(m, short) {
  if (!m) return '';
  var d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1));
  return d.toLocaleDateString('en-US', { month: short ? 'short' : 'long', year: short ? undefined : 'numeric', timeZone: 'UTC' });
}
function monthOnly(m) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1)).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }); }
function dateLabel(iso, noYear) {
  if (!iso) return '';
  var d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: noYear ? undefined : 'numeric', timeZone: 'UTC' });
}
function weekday(iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }); }
function years(m) { if (m == null) return 'never'; if (m < 12) return m + ' mo'; var y = Math.floor(m / 12), r = m % 12; return y + ' yr' + (r ? ' ' + r + ' mo' : ''); }
var KEEP_UPPER = { USA: 1, TV: 1, HBO: 1, AAA: 1, BP: 1, ATM: 1, UPS: 1, CVS: 1, 'AT&T': 1, IRS: 1, DMV: 1, ACH: 1, NYC: 1, LA: 1, UK: 1, US: 1 };
function titleCase(s) {
  return String(s).split(' ').map(function (w) { return KEEP_UPPER[w.toUpperCase()] ? w.toUpperCase() : w.toLowerCase().replace(/(^|[^a-z'])([a-z])/g, function (m, a, c) { return a + c.toUpperCase(); }); }).join(' ');
}
function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
var CAD = { weekly: 'week', biweekly: '2 weeks', monthly: 'month', quarterly: '3 months', semiannual: '6 months', annual: 'year' };
function avatar(name, cat) {
  var c = cat ? catColor(cat) : '#8b5cf6', ch = (name.replace(/[^A-Za-z0-9]/g, '')[0] || '?').toUpperCase();
  return '<div class="avatar" style="--c:' + c + '" aria-hidden="true">' + esc(ch) + '</div>';
}
function countUp(value, cents) { return '<span class="num" data-count="' + value + '"' + (cents ? ' data-cents="1"' : '') + '>' + fmt(value, cents) + '</span>'; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function haptic(kind) { try { NATIVE && NATIVE.haptic && NATIVE.haptic(kind || 'light'); } catch (e) { /* optional */ } }
function toast(msg) {
  var t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600);
}

// ------------------------------------------------------------------ state
function defaults() {
  return { v: 2, sample: false, txns: [], imports: [],
    cfg: { debts: [], known_subscriptions: [], large_purchase_threshold: 250 },
    settings: { level: 1, theme: 'system', sensitivity: 3, alerts: false, sub: {}, sort: {} },
    decisions: {}, dismissed: {}, rules: {}, overrides: {}, budgets: {}, goals: [], assets: [], netHistory: {}, reviewSeen: null,
    customCats: [], notBills: {} };
}
function migrate(s) {
  var d = defaults();
  if (!s || typeof s !== 'object') return d;
  var out = Object.assign(defaults(), s);
  out.cfg = Object.assign(d.cfg, s.cfg || {});
  out.settings = Object.assign(defaults().settings, s.settings || {});
  if (typeof out.settings.level === 'string') out.settings.level = { beginner: 1, intermediate: 2, advanced: 3 }[out.settings.level.toLowerCase()] || 1;
  out.settings.level = Math.min(3, Math.max(1, +out.settings.level || 1));
  if (!out.settings.sub || typeof out.settings.sub !== 'object') out.settings.sub = {};
  if (!out.settings.sort || typeof out.settings.sort !== 'object') out.settings.sort = {};
  if (!Array.isArray(out.txns)) out.txns = [];
  out.txns = out.txns.filter(function (t) { return t && typeof t.date === 'string' && typeof t.amount === 'number'; });
  ['decisions', 'dismissed', 'rules', 'overrides', 'budgets', 'netHistory', 'notBills'].forEach(function (k) { if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {}; });
  ['goals', 'assets', 'imports', 'customCats'].forEach(function (k) { if (!Array.isArray(out[k])) out[k] = []; });
  out.v = 2;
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
  s.goals = [{ id: 'g1', name: 'Emergency fund', target: 6000, saved: 2150, date: '2027-12', color: '#10b981' },
    { id: 'g2', name: 'Summer trip', target: 1800, saved: 640, date: '2027-06', color: '#0ea5e9' }];
  s.assets = [{ id: 'a1', name: 'Checking', kind: 'Cash', value: 4200 }, { id: 'a2', name: 'Savings', kind: 'Cash', value: 2150 },
    { id: 'a3', name: '401(k)', kind: 'Investments', value: 23800 }, { id: 'a4', name: 'Car', kind: 'Vehicle', value: 16500 }];
  s.netHistory = { '2026-07': 6200, '2026-08': 7350, '2026-09': 8100, '2026-10': 9400 };
  return s;
}
var S = loadState() || sampleState();

// ------------------------------------------------------------------ analysis (cached)
var R = null;
function txKey(t) { return C.txKey(t); }
function viewTxns() {
  // The user's category changes: a one-off override wins over a merchant rule.
  return S.txns.map(function (t) {
    var c = S.overrides[txKey(t)] || S.rules[t.merchant];
    return c && c !== t.category ? Object.assign({}, t, { category: c }) : t;
  });
}
function cfgForEngine() {
  var kept = Object.keys(S.decisions).filter(function (k) { return S.decisions[k].state === 'keep'; }).map(function (k) { return k.toLowerCase(); });
  return { debts: S.cfg.debts, large_purchase_threshold: +S.cfg.large_purchase_threshold || 250,
    known_subscriptions: (S.cfg.known_subscriptions || []).concat(kept) };
}
function analyse() {
  if (R) return R;
  var t = viewTxns(), cfg = cfgForEngine();
  R = { t: t, ov: E.overview(t), subs: E.findSubscriptions(t, cfg), debts: E.trackDebts(t, cfg),
    cmp: E.compareRecurring(t, S.bills && S.bills.a, S.bills && S.bills.b), unusual: E.findUnusual(t, cfg, +S.settings.sensitivity || 3, 90),
    recurring: E.findRecurring(t, 2) };
  dropNotBills(R);
  R.plan = IN.plan(t, R.recurring, S.goals);
  R.budget = IN.budgetStatus(t, S.budgets);
  R.months = E.completeMonths(t);
  R.lastMonth = R.months[R.months.length - 1] || null;
  R.stillCharging = [];
  R.subs.subscriptions.forEach(function (s) {
    var d = S.decisions[s.merchant];
    if (d && d.state === 'cancel' && E.dayNum(s.last_charge) > E.dayNum(d.at) + 3) R.stillCharging.push(s);
  });
  return R;
}
/* Remove merchants the user marked "not a bill" from recurring charges, subscriptions and the month comparison. */
function dropNotBills(R) {
  var nb = S.notBills, keep = function (x) { return !nb[x.merchant]; };
  R.hiddenBills = R.recurring.filter(function (r) { return nb[r.merchant]; });
  R.recurring = R.recurring.filter(keep);
  var sb = R.subs;
  sb.subscriptions = sb.subscriptions.filter(keep);
  sb.stopped = sb.subscriptions.filter(function (x) { return !x.active; }).map(function (x) { return x.merchant; });
  var act = sb.subscriptions.filter(function (x) { return x.active; }), yr = act.reduce(function (a, x) { return a + x.annualized_cost; }, 0);
  sb.active_count = act.length; sb.active_annual_cost = E.r2(yr); sb.active_monthly_cost = E.r2(yr / 12);
  var c = R.cmp;
  if (c && !c.error) {
    c.items = c.items.filter(keep);
    var ta = 0, tb = 0, bc = {};
    c.items.forEach(function (r) { ta += r.a; tb += r.b; var k = bc[r.category] = bc[r.category] || {}; k[c.month_a] = E.r2((k[c.month_a] || 0) + r.a); k[c.month_b] = E.r2((k[c.month_b] || 0) + r.b); k.change = E.r2(k[c.month_b] - k[c.month_a]); });
    c.total_recurring = { change: E.r2(tb - ta) }; c.total_recurring[c.month_a] = E.r2(ta); c.total_recurring[c.month_b] = E.r2(tb);
    c.by_category = bc;
  }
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
function reviewList() { return analyse().subs.subscriptions.filter(function (s) { return s.active && !subState(s) && s.forgotten_score >= 4; }); }
function unusualItems() {
  var u = analyse().unusual, items = [];
  u.possible_duplicate_charges.forEach(function (d) { items.push({ kind: 'dup', key: 'dup|' + d.merchant + '|' + d.dates.join('|') + '|' + d.amount, d: d }); });
  u.new_merchants_large_charges.forEach(function (d) { items.push({ kind: 'new', key: 'new|' + d.merchant + '|' + d.date + '|' + d.amount, d: d }); });
  u.outlier_transactions.forEach(function (d) { items.push({ kind: 'out', key: 'out|' + d.merchant + '|' + d.date + '|' + d.amount, d: d }); });
  u.category_spikes.forEach(function (d) { items.push({ kind: 'spike', key: 'spike|' + d.category + '|' + d.month, d: d }); });
  u.fees_and_interest.forEach(function (d) { items.push({ kind: 'fee', key: 'fee|' + d.description + '|' + d.date + '|' + d.amount, d: d }); });
  var seen = new Set();
  return items.filter(function (it) {
    if (S.dismissed[it.key]) return false;
    // The duplicate card stands for both charges (dismissed or not), so don't flag them again separately.
    if (it.kind === 'out' || it.kind === 'new') {
      if (u.possible_duplicate_charges.some(function (p) { return p.merchant === it.d.merchant && p.dates.indexOf(it.d.date) >= 0; })) return false;
    }
    var id = it.kind === 'dup' ? it.d.merchant + '|' + it.d.dates[0] : it.kind === 'spike' ? it.key : it.d.merchant + '|' + it.d.date;
    if (seen.has(id)) return false; seen.add(id); return true;
  });
}

// ------------------------------------------------------------------ sheets
var lastFocus = null;
function openSheet(title, html, opts) {
  var sh = $('#sheet');
  sh.className = 'sheet' + (opts && opts.wide ? ' wide' : '');
  Object.keys(sh.dataset).forEach(function (k) { delete sh.dataset[k]; }); // no leftovers from the last sheet
  sh.innerHTML = '<div class="grab"></div><div class="sheet-head"><h2 id="sheetTitle">' + esc(title) + '</h2><button class="icon-btn" data-act="close" aria-label="Close">' + icon('x', 18) + '</button></div>' + html;
  $('#scrim').hidden = false; lastFocus = document.activeElement;
  var f = $('input:not([type=hidden]),select,textarea', sh) || $('[data-act="close"]', sh); f && f.focus();
}
function closeSheet() { $('#scrim').hidden = true; $('#sheet').innerHTML = ''; if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus(); }
function explain(c) {
  var h = (c.body || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
  if (c.todo && c.todo.length) h += '<h4>What to do</h4><ul>' + c.todo.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  return h;
}
function sampleBanner() {
  if (!S.sample) return '';
  return '<div class="banner"><span class="grow"><b>Sample data.</b> Made-up statements so you can explore. Nothing here is yours.</span>' +
    '<button class="btn primary sm" data-act="import">Import mine</button></div>';
}
function emptyData() {
  return '<div class="card empty">' + icon('upload') + '<h2>Add your statements</h2><p>Download CSV files from your bank and card websites and import them here. Everything stays on this device.</p>' +
    '<div class="btns"><button class="btn primary" data-act="import">Import CSV files</button><button class="btn" data-act="sample">Try sample data</button></div></div>';
}
function segs(tab, items) {
  var cur = S.settings.sub[tab] || items[0][0];
  return '<div class="subnav" role="tablist" aria-label="Sections">' + items.map(function (it) {
    return '<button role="tab" data-sub="' + tab + ':' + it[0] + '" aria-selected="' + (cur === it[0]) + '">' + it[1] + (it[2] ? '<span class="dot-badge">' + it[2] + '</span>' : '') + '</button>';
  }).join('') + '</div>';
}
function subOf(tab, def) { return S.settings.sub[tab] || def; }
var ACT = {}; // action handlers registered by each part: ACT[name] = function (el, event)
