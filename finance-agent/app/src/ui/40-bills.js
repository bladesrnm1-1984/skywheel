/* Bills: calendar of recurring charges, subscriptions review, month-over-month comparison. */
var calMonth = null, subFilter = 'review';

function viewBills() {
  if (!S.txns.length) return emptyData();
  var A = analyse(), sub = subOf('bills', 'calendar');
  var h = sampleBanner() + segs('bills', [['calendar', 'Calendar'], ['subs', 'Subscriptions', (reviewList().length + A.stillCharging.length) || ''], ['compare', 'Compare']]);
  if (sub === 'subs') return h + viewSubs();
  if (sub === 'compare') return h + viewCompare();
  return h + viewCalendar();
}

function defaultCalMonth() {
  var A = analyse(), end = A.ov.date_range[1], m = end.slice(0, 7);
  return A.plan && A.plan.nextMode ? IN.addMonths(m, 1) : m;
}
function viewCalendar() {
  var A = analyse(), m = calMonth || defaultCalMonth(), cal = IN.calendar(A.t, A.recurring, m);
  var first = A.ov.date_range[0].slice(0, 7), last = IN.addMonths(A.ov.date_range[1].slice(0, 7), 3);
  var end = A.ov.date_range[1], h = '';
  h += '<div class="hero hero-bills"><div class="row between"><button class="icon-btn light" data-cal="-1" aria-label="Previous month"' + (m <= first ? ' disabled' : '') + '>' + icon('left', 20) + '</button>' +
    '<div class="center"><div class="eyebrow">Bills in</div><div class="big-md">' + monthName(m) + '</div></div>' +
    '<button class="icon-btn light" data-cal="1" aria-label="Next month"' + (m >= last ? ' disabled' : '') + '>' + icon('right', 20) + '</button></div>' +
    '<div class="hero-stats center-row"><div class="hero-stat"><b class="num">' + fmt(cal.paid) + '</b>paid</div><div class="hero-stat"><b class="num">' + fmt(cal.expected) + '</b>expected</div><div class="hero-stat"><b class="num">' + fmt(cal.paid + cal.expected) + '</b>total</div></div></div>';
  var g = '<div class="cal" role="grid" aria-label="' + monthName(m) + '">' + ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(function (d) { return '<div class="cal-dow" role="columnheader">' + d + '</div>'; }).join('');
  for (var i = 0; i < cal.firstWeekday; i++) g += '<div class="cal-cell empty"></div>';
  for (var d = 1; d <= cal.daysInMonth; d++) {
    var items = cal.days[d] || [], iso = m + '-' + String(d).padStart(2, '0'), tot = items.reduce(function (a, x) { return a + x.amount; }, 0);
    var isRef = iso === end;
    g += '<button class="cal-cell' + (items.length ? ' has' : '') + (isRef ? ' ref' : '') + (items.length && items.every(function (x) { return x.paid; }) ? ' paid' : '') + '"' + (items.length ? ' data-calday="' + iso + '"' : ' tabindex="-1"') + ' aria-label="' + esc(dateLabel(iso) + (items.length ? ', ' + plural(items.length, 'bill') + ' ' + fmt(tot) : '')) + '"><span class="cal-d">' + d + '</span>' +
      (items.length ? '<span class="cal-dots">' + items.slice(0, 3).map(function (x) { return '<i style="background:' + catColor(x.category) + '"></i>'; }).join('') + '</span><span class="cal-amt">' + shortMoney(tot) + '</span>' : '') + '</button>';
  }
  g += '</div>';
  h += '<div class="card cal-card">' + g + '<div class="legend" style="margin-top:10px"><span><i style="background:var(--mint)"></i>Paid</span><span><i style="background:var(--accent)"></i>Expected</span><span><i class="ring-i"></i>Last statement day</span></div></div>';
  // list of the month's bills
  var all = [];
  Object.keys(cal.days).forEach(function (k) { cal.days[k].forEach(function (x) { all.push(Object.assign({ day: +k }, x)); }); });
  var bs = S.settings.sort.bills || 'date';
  all = sortBills(all, bs, 'day');
  var lastCat = null;
  if (all.length) h += '<div class="card stack"><div class="row between wrapit"><h3>' + plural(all.length, 'bill') + ' this month</h3></div>' + sortChips('bills', [['date', 'Date'], ['amount', 'Amount'], ['name', 'Name'], ['category', 'Category']], bs) + '<div class="list">' + all.map(function (x) {
    var head = bs === 'category' && x.category !== lastCat ? '<div class="group-head">' + catIcon(x.category, 22) + esc(x.category) + '</div>' : '';
    lastCat = x.category;
    return head + '<button class="tx-row" data-merchant-open="' + esc(x.merchant) + '">' + catIcon(x.category, 34) + '<span class="wrap"><b>' + esc(titleCase(x.merchant)) + '</b><span class="mute small">' + monthName(m, true) + ' ' + x.day + ' · ' + (x.paid ? 'paid' : 'expected') + ' · ' + esc(x.category) + '</span></span><span class="amount num ' + (x.paid ? 'mute' : '') + '">' + fmt(x.amount, true) + '</span></button>';
  }).join('') + '</div><p class="mute small">Tap a bill to change its category or mark it as not a bill.</p></div>';
  else h += '<div class="card empty">' + icon('bills') + '<p>No recurring bills found for this month.</p></div>';
  return h;
}
ACT['calday'] = function (el) {
  var iso = el.dataset.calday, A = analyse(), cal = IN.calendar(A.t, A.recurring, iso.slice(0, 7)), items = cal.days[+iso.slice(8)] || [];
  openSheet(weekday(iso) + ', ' + dateLabel(iso), '<div class="list">' + items.map(function (x) {
    return '<button class="tx-row" data-merchant-open="' + esc(x.merchant) + '">' + catIcon(x.category, 34) + '<span class="wrap"><b>' + esc(titleCase(x.merchant)) + '</b><span class="mute small">' + esc(x.category) + ' · ' + (x.paid ? 'paid' : 'expected') + '</span></span><span class="amount num">' + fmt(x.amount, true) + '</span></button>';
  }).join('') + '</div>');
};

// ------------------------------------------------------------------ subscriptions
function subCard(s) {
  var v = verdict(s), st = subState(s), lvl = S.settings.level;
  var amounts = analyse().t.filter(function (t) { return t.merchant === s.merchant && t.amount < 0; }).map(function (t) { return -t.amount; });
  var reasons = lvl === 1 ? s.flags.map(function (f) { return T.flags[f] ? T.flags[f].title + '.' : ''; }).filter(Boolean) : s.reasons;
  var h = '<article class="card subcard" data-merchant="' + esc(s.merchant) + '"><div class="sub-top">' + catIcon(s.category, 44) +
    '<div class="wrap"><h3>' + esc(titleCase(s.merchant)) + '</h3><div class="mono l2">' + esc(s.example_description) + '</div><button class="cat-chip" data-merchant-open="' + esc(s.merchant) + '" aria-label="Change category, now ' + esc(s.category) + '">' + esc(s.category) + ' ' + icon('down', 12) + '</button></div>' +
    '<div class="right"><div class="amount num">' + fmt(s.latest_amount, true) + '</div><div class="mute small">per ' + CAD[s.cadence] + '</div></div></div>';
  h += '<div class="row between wrapit"><span class="pill ' + v[0] + '">' + v[1] + '</span>' +
    '<span class="mute small num l2">' + (s.active ? fmt(s.annualized_cost) + ' a year' : 'last charged ' + dateLabel(s.last_charge)) + '</span>' +
    '<span class="l3 mute small num">score ' + s.forgotten_score + ' · ' + s.occurrences + ' charges · ±' + s.amount_variation_pct + '%</span>' + (lvl > 1 ? sparkline(amounts) : '') + '</div>';
  if (R.stillCharging.indexOf(s) >= 0) h += '<p class="state-note cancel">Charged again on ' + dateLabel(s.last_charge) + ', after you marked it as cancelling.</p>';
  if (reasons.length && !st) h += '<ul class="reasons">' + reasons.map(function (r) { return '<li>' + icon('flag') + '<span>' + esc(r) + '</span></li>'; }).join('') + '</ul>';
  if (st === 'keep') h += '<p class="state-note keep">You use this. Hearth won\'t flag it as unknown.</p>';
  if (st === 'cancel') h += '<p class="state-note cancel">Cancelling. ' + fmt(S.decisions[s.merchant].annual || s.annualized_cost) + ' a year back in your pocket once it stops.</p>';
  h += '<div class="btns">' + (st ? '<button class="btn sm ghost" data-act="undo">Undo</button>' :
    '<button class="btn sm" data-act="keep">' + icon('check', 16) + ' I use this</button><button class="btn sm ember" data-act="cancel">I\'ll cancel it</button>') +
    '<button class="btn sm ghost" data-act="details">Go deeper</button></div></article>';
  return h;
}
function viewSubs() {
  var A = analyse(), all = A.subs.subscriptions;
  var groups = {
    review: all.filter(function (s) { return s.active && !subState(s) && s.forgotten_score >= 2; }),
    active: all.filter(function (s) { return s.active; }),
    keep: all.filter(function (s) { return subState(s) === 'keep'; }),
    cancel: all.filter(function (s) { return subState(s) === 'cancel'; }),
    stopped: all.filter(function (s) { return !s.active; })
  };
  var cancelled = groups.cancel.reduce(function (a, s) { return a + (S.decisions[s.merchant].annual || s.annualized_cost); }, 0);
  var labels = { review: 'To review', active: 'All active', keep: 'Keeping', cancel: 'Cancelling', stopped: 'Stopped' };
  var h = '<div class="hero hero-subs"><div class="hero-grid"><div class="wrap"><div class="eyebrow">Subscriptions</div><div class="big">' + countUp(A.subs.active_monthly_cost) + '<small>/mo</small></div>' +
    '<p class="sub">' + plural(A.subs.active_count, 'active subscription') + ', ' + fmt(A.subs.active_annual_cost) + ' a year.' + (cancelled ? ' You\'re cutting <b>' + fmt(cancelled) + '/yr</b>.' : '') + '</p></div>' +
    ring(A.subs.active_annual_cost ? reviewList().reduce(function (a, s) { return a + s.annualized_cost; }, 0) / A.subs.active_annual_cost : 0, { size: 96, track: 'rgba(255,255,255,.2)', color: '#fff', sub: 'to review' }) + '</div></div>';
  h += '<div class="chips" role="group" aria-label="Filter subscriptions">' + Object.keys(labels).map(function (k) {
    return '<button class="chip" data-filter="' + k + '" aria-pressed="' + (subFilter === k) + '">' + labels[k] + ' · ' + groups[k].length + '</button>';
  }).join('') + '</div>';
  var ss = S.settings.sort.subs || 'review';
  var list = ss === 'review' ? groups[subFilter] : sortBills(groups[subFilter], ss === 'next' ? 'date' : ss, 'next_expected');
  h += sortChips('subs', [['review', 'Review first'], ['amount', 'Amount'], ['name', 'Name'], ['next', 'Next charge']], ss);
  if (!list.length) h += '<div class="card empty">' + icon('leaf') + '<p>' + (subFilter === 'review' ? 'Nothing left to review. Nice work.' : 'Nothing here yet.') + '</p></div>';
  h += list.map(subCard).join('');
  if (A.subs.possible_annual_plans.length && (subFilter === 'review' || subFilter === 'active')) {
    h += '<div class="card"><h3>Possible yearly plans</h3><p class="mute small">Charged once at a subscription-type merchant. These may renew a year later.</p><div class="list">' +
      A.subs.possible_annual_plans.map(function (p) { return '<div class="tx"><span class="wrap"><b>' + esc(titleCase(p.merchant)) + '</b><br><span class="mute small">Paid ' + dateLabel(p.date) + ' · may renew around ' + dateLabel(p.renews_around) + '</span></span><span class="amount num">' + fmt(-p.amount, true) + '</span></div>'; }).join('') + '</div></div>';
  }
  if (A.hiddenBills && A.hiddenBills.length) h += '<div class="card"><h3>Not bills</h3><p class="mute small">You said these aren\'t bills, so they\'re left out of bills, subscriptions and safe to spend.</p><div class="list">' + A.hiddenBills.map(function (r) {
    return '<div class="tx"><span class="wrap"><b>' + esc(titleCase(r.merchant)) + '</b><br><span class="mute small">' + esc(r.category) + ' · ' + fmt(r.latest_amount, true) + ' per ' + CAD[r.cadence] + '</span></span><button class="btn sm ghost" data-act="notbill" data-merchant="' + esc(r.merchant) + '">Show again</button></div>';
  }).join('') + '</div></div>';
  h += '<div class="card flat"><h3>How to cancel</h3><ul class="reasons" style="margin-top:8px">' + T.cancelHowTo.map(function (t) { return '<li>' + icon('check') + '<span>' + esc(t) + '</span></li>'; }).join('') + '</ul></div>';
  return h;
}
function subFromEl(el) {
  var card = el.closest('[data-merchant]');
  return card ? analyse().subs.subscriptions.filter(function (s) { return s.merchant === card.dataset.merchant; })[0] : null;
}
ACT['keep'] = function (el) { var s = subFromEl(el); if (!s) return; S.decisions[s.merchant] = { state: 'keep', at: S.txns[S.txns.length - 1].date }; haptic('light'); toast('Got it. ' + titleCase(s.merchant) + ' stays.'); changed(); };
ACT['cancel'] = function (el) { var s = subFromEl(el); if (!s) return; S.decisions[s.merchant] = { state: 'cancel', at: S.txns[S.txns.length - 1].date, annual: s.annualized_cost }; haptic('success'); toast(fmt(s.annualized_cost) + ' a year saved once it stops'); changed(); };
ACT['undo'] = function (el) { var s = subFromEl(el); if (s) { delete S.decisions[s.merchant]; changed(); } };
ACT['details'] = function (el) {
  var s = subFromEl(el); if (!s) return;
  var tx = analyse().t.filter(function (t) { return t.merchant === s.merchant && t.amount < 0; }).slice().reverse();
  var h = '<div class="tx-detail">' + catIcon(s.category, 48) + '<div class="wrap"><div class="amount num" style="font-size:1.5rem">' + fmt(s.latest_amount, true) + ' <span class="mute small">per ' + CAD[s.cadence] + '</span></div><div class="mute">' + esc(s.category) + (s.active ? ' · ' + fmt(s.annualized_cost) + ' a year' : ' · stopped') + '</div></div></div>';
  if (tx.length > 1) h += lineChart(tx.slice().reverse().map(function (t) { return { label: monthName(t.date.slice(0, 7), true), value: -t.amount }; }), { height: 120, color: catColor(s.category), label: 'Price over time' });
  s.flags.forEach(function (f) { if (T.flags[f]) h += '<div class="card flat"><h3>' + esc(T.flags[f].title) + '</h3>' + explain(T.flags[f]) + '</div>'; });
  if (!s.flags.length) h += '<p>Nothing about this charge stands out. It has a steady price and schedule.</p>';
  h += '<div class="btns"><button class="btn sm" data-merchant-open="' + esc(s.merchant) + '">Change category or mark as not a bill</button></div>';
  h += '<h4>How to cancel</h4><ul>' + T.cancelHowTo.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  h += '<h4>Charges (' + tx.length + ')</h4><div class="list">' + tx.slice(0, 24).map(function (t) { return '<div class="tx"><span class="wrap">' + dateLabel(t.date) + '<br><span class="mono">' + esc(t.description) + ' · ' + esc(t.account) + '</span></span><span class="num">' + fmt(-t.amount, true) + '</span></div>'; }).join('') + '</div>';
  h += '<p class="mono l3">first ' + s.first_charge + ' · last ' + s.last_charge + ' · next ' + (s.next_expected || '–') + ' · variation ±' + s.amount_variation_pct + '% · price change ' + s.price_change_pct + '%</p>';
  openSheet(titleCase(s.merchant), h);
};

// ------------------------------------------------------------------ month vs month
function viewCompare() {
  var A = analyse(), c = A.cmp, lvl = S.settings.level, h = '';
  if (c.error) return '<div class="card empty">' + icon('clock') + '<p>' + esc(c.error) + ' Import more months to compare.</p></div>';
  var months = E.completeMonths(A.t);
  function sel(id, val) { return '<select id="' + id + '">' + months.map(function (m) { return '<option value="' + m + '"' + (m === val ? ' selected' : '') + '>' + monthName(m) + '</option>'; }).join('') + '</select>'; }
  h += '<div class="card stack"><div class="grid2"><label class="field" for="billA">Compare' + sel('billA', c.month_a) + '</label><label class="field" for="billB">with' + sel('billB', c.month_b) + '</label></div>';
  var ch = c.total_recurring.change;
  h += '<div class="row between wrapit"><div><div class="mute small">Recurring bills in ' + monthOnly(c.month_b) + '</div><div class="amount num" style="font-size:1.6rem">' + fmt(c.total_recurring[c.month_b]) + '</div></div>' +
    '<div class="right"><div class="mute small">vs ' + monthName(c.month_a, true) + '</div><div class="num ' + (ch > 0.5 ? 'delta-up' : ch < -0.5 ? 'delta-down' : '') + '" style="font-size:1.15rem;font-weight:800">' + (ch > 0 ? '+' : '') + fmt(ch, true) + '</div></div></div></div>';
  var rows = c.items.filter(function (r) { return lvl > 1 || r.status !== 'same'; });
  var max = Math.max.apply(null, c.items.map(function (r) { return Math.max(r.a, r.b); }).concat([1]));
  var st = { 'new': ['info', 'New'], missing: ['muted', 'Not charged'], changed: ['check', 'Changed'], same: ['ok', 'Same'] };
  h += '<div class="card"><div class="legend" style="margin-bottom:6px"><span><i style="background:var(--faint)"></i>' + monthName(c.month_a, true) + '</span><span><i style="background:var(--ember-2)"></i>' + monthName(c.month_b, true) + '</span></div>';
  if (!rows.length) h += '<p class="mute">Every recurring bill was the same in both months.</p>';
  h += rows.map(function (r) {
    return '<div class="cmp" data-merchant-open="' + esc(r.merchant) + '" role="button" tabindex="0">' + catIcon(r.category, 32) + '<span class="wrap"><b>' + esc(titleCase(r.merchant)) + '</b> <span class="pill ' + st[r.status][0] + '">' + st[r.status][1] + '</span><br><span class="mute small">' + esc(r.category) +
      (lvl > 1 && r.typical_month ? ' · usually ' + fmt(r.typical_month, true) : '') + '</span></span>' +
      '<span class="num ' + (r.change > 0.5 ? 'delta-up' : r.change < -0.5 ? 'delta-down' : 'mute') + '">' + (r.change > 0 ? '+' : '') + fmt(r.change, true) + '</span>' +
      '<div class="cmp-bars"><span style="width:' + (r.a / max * 100).toFixed(1) + '%;background:var(--faint)"></span><span style="width:' + (r.b / max * 100).toFixed(1) + '%;background:var(--ember-2)"></span></div></div>';
  }).join('') + '</div>';
  return h;
}
