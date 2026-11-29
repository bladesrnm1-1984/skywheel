/* Spending: overview (donut, trends, cash flow), budgets, transactions (search, recategorize, rules), unusual. */
var spendMonth = null, donutActive = null, txQuery = '', txCat = '', txLimit = 80;

function viewSpending() {
  if (!S.txns.length) return emptyData();
  var A = analyse(), sub = subOf('spending', 'overview');
  var overBudget = A.budget.items.filter(function (b) { return b.status === 'over'; }).length;
  var h = sampleBanner() + segs('spending', [['overview', 'Overview'], ['budgets', 'Budgets', overBudget || ''], ['transactions', 'Activity'], ['unusual', 'Unusual', unusualItems().length || '']]);
  if (sub === 'budgets') return h + viewBudgets();
  if (sub === 'transactions') return h + viewTransactions();
  if (sub === 'unusual') return h + viewUnusual();
  return h + viewSpendOverview();
}

function viewSpendOverview() {
  var A = analyse(), lvl = S.settings.level, months = A.ov.monthly.map(function (m) { return m.month; });
  var m = spendMonth && months.indexOf(spendMonth) >= 0 ? spendMonth : (A.lastMonth || months[months.length - 1]);
  var tot = IN.categoryTotals(A.t, m), cats = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; });
  var total = cats.reduce(function (a, c) { return a + tot[c]; }, 0);
  var prior = months.filter(function (x) { return x < m; }).slice(-3);
  var h = '<div class="chips" role="group" aria-label="Month">' + months.slice(-6).map(function (x) {
    var multiYear = months[0].slice(0, 4) !== months[months.length - 1].slice(0, 4);
    return '<button class="chip" data-month-pick="' + x + '" aria-pressed="' + (x === m) + '">' + monthName(x, true) + (multiYear ? ' \u2019' + x.slice(2, 4) : '') + '</button>';
  }).join('') + '</div>';
  if (A.months.indexOf(m) >= 0) h += '<button class="review-card slim" data-act="review" data-month="' + m + '"><span class="rc-glow"></span><span class="wrap"><b>' + monthOnly(m) + ' in review</b><span>Your month as a short story</span></span><span class="rc-play">' + icon('play', 16) + '</span></button>';
  var items = cats.map(function (c) { return { name: c, value: tot[c] }; });
  var act = donutActive && tot[donutActive] ? donutActive : null;
  h += '<div class="card donut-card"><div class="donut-wrap">' + donut(items, act ? fmt(tot[act]) : fmt(total), act ? act : 'spent in ' + monthOnly(m), act) + '</div>' +
    '<div class="cat-list">' + cats.map(function (c) {
      var hist = prior.map(function (p) { return IN.categoryTotals(A.t, p)[c] || 0; });
      var avg = hist.length ? hist.reduce(function (a, b) { return a + b; }, 0) / hist.length : 0, diff = avg ? (tot[c] - avg) / avg : 0;
      var trend = months.slice(-6).map(function (p) { return IN.categoryTotals(A.t, p)[c] || 0; });
      return '<button class="cat-row2' + (act === c ? ' on' : '') + '" data-cat-pick="' + esc(c) + '">' + catIcon(c, 34) + '<span class="wrap"><b>' + esc(c) + '</b><span class="mute small">' + Math.round(tot[c] / total * 100) + '% of spending' +
        (avg && Math.abs(diff) >= 0.15 ? ' · <span class="' + (diff > 0 ? 'delta-up' : 'delta-down') + '">' + (diff >= 1 ? (diff + 1).toFixed(1) + '× usual' : (diff > 0 ? '↑' : '↓') + Math.abs(Math.round(diff * 100)) + '% vs usual') + '</span>' : '') + '</span></span>' +
        (lvl > 1 ? sparkline(trend, catColor(c), 64, 24) : '') + '<span class="amount num">' + fmt(tot[c]) + '</span></button>';
    }).join('') + '</div></div>';

  var cf = IN.cashFlow(A.t, m);
  if (cf.income > 0 || cf.spending > 0) {
    h += '<div class="card"><div class="row between wrapit"><h3>Cash flow · ' + monthOnly(m) + '</h3><span class="num ' + (cf.net >= 0 ? 'delta-down' : 'delta-up') + '">' + (cf.net >= 0 ? 'Saved ' + fmt(cf.net) : 'Short ' + fmt(-cf.net)) + '</span></div>' +
      '<p class="mute small">Where every dollar that came in went.</p>' + sankey(cf) + '</div>';
  }
  return h;
}

// ------------------------------------------------------------------ budgets
function viewBudgets() {
  var A = analyse(), B = A.budget;
  if (!B.items.length) {
    var sug = IN.suggestBudgets(A.t), n = Object.keys(sug).length;
    return '<div class="card empty">' + icon('spending') + '<h2>Set monthly budgets</h2><p>Hearth can suggest a budget for each category from what you spent in your last three months. You can change any of them.</p>' +
      '<div class="btns"><button class="btn ember" data-act="budget-suggest"' + (n ? '' : ' disabled') + '>Use ' + plural(n, 'suggested budget') + '</button><button class="btn" data-act="budget-edit">Set my own</button></div></div>';
  }
  var pace = B.dayFrac, h = '';
  var tl = B.totalLimit, ts = B.totalSpent;
  h += '<div class="hero hero-spend"><div class="hero-grid"><div class="wrap"><div class="eyebrow">' + monthOnly(B.month) + ' budgets</div><div class="big">' + countUp(Math.abs(tl - ts)) + '</div><p class="sub">' +
    (ts > tl ? 'over your total budget of ' + fmt(tl) + '.' : 'left of ' + fmt(tl) + '. ' + Math.round(pace * 100) + '% of the month has passed.') + '</p></div>' +
    ring(ts / tl, { size: 96, track: 'rgba(255,255,255,.2)', color: '#fff', label: Math.round(ts / tl * 100) + '%', sub: 'used' }) + '</div></div>';
  h += '<div class="card"><div class="list">' + B.items.map(function (b) {
    var st = { over: ['review', 'Over'], ahead: ['check', 'Spending fast'], ok: ['ok', 'On track'] }[b.status];
    return '<div class="budget-row">' + catIcon(b.category, 34) + '<div class="wrap" style="flex:1"><div class="row between"><b>' + esc(b.category) + '</b><span class="num">' + fmt(b.spent) + ' <span class="mute">/ ' + fmt(b.limit) + '</span></span></div>' +
      '<div class="pbar-wrap">' + progressBar(b.pct, b.status) + '<i class="pace" style="left:' + (pace * 100).toFixed(1) + '%" title="Today"></i></div>' +
      '<div class="row between"><span class="pill ' + st[0] + '">' + st[1] + '</span><span class="small ' + (b.left < 0 ? 'delta-up' : 'mute') + '">' + (b.left >= 0 ? fmt(b.left) + ' left' : fmt(-b.left) + ' over') + '</span></div></div></div>';
  }).join('') + '</div><p class="mute small" style="margin-top:8px">The thin line shows how far through the month you are.</p></div>';
  h += '<div class="btns"><button class="btn" data-act="budget-edit">' + icon('edit', 16) + ' Edit budgets</button></div>';
  return h;
}
ACT['budget-suggest'] = function () { S.budgets = IN.suggestBudgets(analyse().t); haptic('success'); toast('Budgets set. Change any of them anytime.'); changed(); };
ACT['budget-edit'] = function () {
  var A = analyse(), sug = IN.suggestBudgets(A.t), cats = {};
  Object.keys(IN.categoryTotals(A.t, A.lastMonth || A.ov.monthly[A.ov.monthly.length - 1].month)).concat(Object.keys(S.budgets)).forEach(function (c) { if (c !== 'Income' && c !== 'Transfers') cats[c] = 1; });
  var h = '<form id="budgetForm" class="stack" novalidate><p class="mute small">Leave a box empty for no budget. Suggestions come from your last three months.</p>' + Object.keys(cats).sort().map(function (c, i) {
    return '<label class="field row-field" for="bud-' + i + '">' + catIcon(c, 30) + '<span class="wrap">' + esc(c) + (sug[c] ? '<br><span class="mute small">suggested ' + fmt(sug[c]) + '</span>' : '') + '</span><input id="bud-' + i + '" data-cat="' + esc(c) + '" inputmode="decimal" placeholder="–" value="' + (S.budgets[c] || '') + '"></label>';
  }).join('') + '<div class="btns"><button class="btn primary" type="submit">Save budgets</button></div></form>';
  openSheet('Monthly budgets', h);
  $('#budgetForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var b = {};
    $$('#budgetForm input').forEach(function (inp) { var v = +inp.value.replace(/[$,\s]/g, ''); if (v > 0) b[inp.dataset.cat] = Math.round(v); });
    S.budgets = b; closeSheet(); toast('Budgets saved'); changed();
  });
};

// ------------------------------------------------------------------ transactions
function viewTransactions() {
  var A = analyse(), q = txQuery.toLowerCase();
  var list = A.t.filter(function (t) {
    return (!q || t.description.toLowerCase().indexOf(q) >= 0 || t.merchant.toLowerCase().indexOf(q) >= 0) && (!txCat || t.category === txCat);
  }).slice().reverse();
  var cats = Array.from(new Set(A.t.map(function (t) { return t.category; }))).sort();
  var out = list.filter(function (t) { return t.amount < 0; }).reduce(function (a, t) { return a - t.amount; }, 0);
  var h = '<div class="card stack"><label class="search" for="txSearch">' + icon('search', 18) + '<input id="txSearch" type="search" placeholder="Search merchants" value="' + esc(txQuery) + '" autocomplete="off"></label>' +
    '<label class="field" for="txCat"><span class="sr">Category</span><select id="txCat"><option value="">All categories</option>' + cats.map(function (c) { return '<option' + (c === txCat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
    '<p class="mute small">' + plural(list.length, 'transaction') + (out ? ' · ' + fmt(out, true) + ' spent' : '') + '. Tap one to change its category.</p></div>';
  var shown = list.slice(0, txLimit), lastDay = null, body = '';
  shown.forEach(function (t) {
    if (t.date !== lastDay) { body += (lastDay ? '</div>' : '') + '<div class="day-head">' + esc(weekday(t.date)) + ', ' + esc(dateLabel(t.date)) + '</div><div class="card tx-group">'; lastDay = t.date; }
    var custom = S.overrides[txKey(t)] || S.rules[t.merchant];
    body += '<button class="tx-row" data-tx="' + esc(txKey(t)) + '">' + catIcon(t.category, 34) + '<span class="wrap"><b>' + esc(titleCase(t.merchant)) + '</b><span class="mute small">' + esc(t.category) + (custom ? ' · edited' : '') + (S.settings.level > 1 ? ' · ' + esc(t.account) : '') + '</span></span><span class="amount num ' + (t.amount > 0 ? 'pos' : '') + '">' + (t.amount > 0 ? '+' : '') + fmt(Math.abs(t.amount), true) + '</span></button>';
  });
  if (lastDay) body += '</div>';
  if (!shown.length) body = '<div class="card empty">' + icon('search') + '<p>No transactions match.</p></div>';
  h += body;
  if (list.length > txLimit) h += '<button class="btn" data-act="tx-more" style="justify-self:center">Show more</button>';
  var rules = Object.keys(S.rules);
  if (rules.length) h += '<div class="card"><h3>Your category rules</h3><div class="list">' + rules.map(function (m) {
    return '<div class="tx"><span class="wrap"><b>' + esc(titleCase(m)) + '</b><br><span class="mute small">always ' + esc(S.rules[m]) + '</span></span><button class="btn sm ghost" data-act="rule-del" data-merchant="' + esc(m) + '">Remove</button></div>';
  }).join('') + '</div></div>';
  return h;
}
ACT['tx-more'] = function () { txLimit += 120; render(); };
ACT['rule-del'] = function (el) { delete S.rules[el.dataset.merchant]; toast('Rule removed'); changed(); };
function txSheet(key) {
  var t = analyse().t.filter(function (x) { return txKey(x) === key; })[0];
  if (!t) return;
  var same = S.txns.filter(function (x) { return x.merchant === t.merchant; }).length;
  var h = '<div class="tx-detail">' + catIcon(t.category, 48) + '<div class="wrap"><div class="amount num" style="font-size:1.6rem">' + (t.amount > 0 ? '+' : '') + fmt(Math.abs(t.amount), true) + '</div><div class="mute">' + esc(weekday(t.date)) + ', ' + esc(dateLabel(t.date)) + ' · ' + esc(t.account) + '</div><div class="mono">' + esc(t.description) + '</div></div></div>' +
    '<h4>Category</h4><div class="cat-grid">' + ALL_CATS.map(function (c) {
      return '<button class="cat-pick' + (c === t.category ? ' on' : '') + '" data-setcat="' + esc(c) + '">' + catIcon(c, 30) + '<span>' + esc(c) + '</span></button>';
    }).join('') + '</div>' +
    (same > 1 ? '<label class="check" for="ruleAll"><input type="checkbox" id="ruleAll" checked> Always use this for ' + esc(titleCase(t.merchant)) + ' (' + same + ' transactions)</label>' : '') +
    (S.overrides[key] || S.rules[t.merchant] ? '<button class="btn ghost" data-act="tx-reset" data-key="' + esc(key) + '">Undo my category change</button>' : '');
  openSheet(titleCase(t.merchant), h);
  $('#sheet').dataset.txkey = key; $('#sheet').dataset.txmerchant = t.merchant;
}
ACT['setcat'] = function (el) {
  var sh = $('#sheet'), key = sh.dataset.txkey, m = sh.dataset.txmerchant, cat = el.dataset.setcat, all = $('#ruleAll') && $('#ruleAll').checked;
  if (all) { S.rules[m] = cat; Object.keys(S.overrides).forEach(function (k) { if (S.txns.some(function (t) { return t.merchant === m && txKey(t) === k; })) delete S.overrides[k]; }); }
  else S.overrides[key] = cat;
  closeSheet(); haptic('light'); toast(all ? titleCase(m) + ' is now always ' + cat : 'Changed to ' + cat); changed();
};
ACT['tx-reset'] = function (el) {
  var key = el.dataset.key, m = $('#sheet').dataset.txmerchant;
  delete S.overrides[key]; delete S.rules[m]; closeSheet(); toast('Back to the original category'); changed();
};

// ------------------------------------------------------------------ unusual
function viewUnusual() {
  var A = analyse(), items = unusualItems(), lvl = S.settings.level, h = '';
  h += '<div class="section-head"><h2>Unusual spending</h2><span class="mute small">' + dateLabel(A.unusual.window[0], true) + ' – ' + dateLabel(A.unusual.window[1]) + '</span></div>';
  if (lvl >= 3) h += '<div class="card"><label class="field" for="sens">Sensitivity: <span class="num" style="color:var(--ink)">' + S.settings.sensitivity + '</span> (lower finds more)</label><input type="range" id="sens" min="2" max="5" step="0.5" value="' + S.settings.sensitivity + '"></div>';
  if (!items.length) return h + '<div class="card empty">' + icon('leaf') + '<p>Nothing unusual in the last 90 days.</p></div>';
  var meta = { dup: ['dup', 'bad', 'Possible duplicate'], 'new': ['spark', 'sky', 'New merchant, large charge'], out: ['up', 'warn', 'Larger than usual'], spike: ['spending', 'warn', 'Category jumped'], fee: ['fee', 'warn', 'Fee or interest'] };
  h += items.map(function (it) {
    var d = it.d, m = meta[it.kind], title, sub, amt;
    if (it.kind === 'dup') { title = d.merchant; sub = fmt(d.amount, true) + ' on ' + dateLabel(d.dates[0], true) + ' and ' + dateLabel(d.dates[1]); amt = fmt(d.amount, true); }
    else if (it.kind === 'spike') { title = d.category + ' in ' + monthOnly(d.month); sub = fmt(d.spent) + ' vs your average of ' + fmt(d.prior_average); amt = '+' + fmt(d.increase); }
    else { title = it.kind === 'fee' ? d.description : d.merchant; sub = dateLabel(d.date) + (it.kind === 'out' ? ' · usually ' + fmt(d.typical_amount, true) + (d.compared_to === 'category' ? ' in ' + d.category : ' here') : ''); amt = fmt(-d.amount, true); }
    return '<article class="card stack" data-key="' + esc(it.key) + '" data-kind="' + it.kind + '"><div class="row"><span class="ico ' + m[1] + '">' + icon(m[0]) + '</span><div class="wrap" style="flex:1"><span class="pill ' + (m[1] === 'bad' ? 'review' : m[1] === 'sky' ? 'info' : 'check') + '">' + m[2] + '</span><h3 style="margin-top:4px">' + esc(title) + '</h3><span class="mute small">' + esc(sub) + '</span>' +
      (lvl >= 3 && it.kind === 'out' ? '<div class="mono">robust z = ' + d.score + '</div>' : '') + (lvl >= 2 && d.description && it.kind !== 'fee' ? '<div class="mono l2">' + esc(d.description) + '</div>' : '') + '</div><span class="amount num">' + esc(amt) + '</span></div>' +
      '<div class="btns"><button class="btn sm" data-act="dismiss">This is fine</button><button class="btn sm ghost" data-act="unusual-info">Go deeper</button></div></article>';
  }).join('');
  return h;
}
ACT['dismiss'] = function (el) { S.dismissed[el.closest('[data-key]').dataset.key] = Date.now(); haptic('light'); toast('Hidden'); changed(); };
ACT['unusual-info'] = function (el) {
  var k = el.closest('[data-kind]').dataset.kind;
  var c = { dup: T.duplicate, 'new': T.newLarge, out: T.outlier, spike: T.spike, fee: T.fees }[k];
  openSheet(c.title, explain(c));
};
