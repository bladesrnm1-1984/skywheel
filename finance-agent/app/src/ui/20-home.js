/* Home: safe to spend, today's insight, month in review, budgets glance, what to do next, coming up, money in/out. */
function todayInsight() {
  var A = analyse(), list = IN.dailyInsights(A.t, A.recurring, A.subs.subscriptions);
  if (!list.length) return null;
  var day = E.dayNum(new Date().toISOString().slice(0, 10));
  return list[day % list.length];
}

/* Next date a recurring charge is expected on or after `fromIso`, stepping by its cadence. */
function nextOn(r, fromIso) {
  var d = r.next_expected;
  if (!d) return null;
  var step = { weekly: [0, 7], biweekly: [0, 14], monthly: [1, 0], quarterly: [3, 0], semiannual: [6, 0], annual: [12, 0] }[r.cadence], dom = +r.last_charge.slice(8);
  for (var k = 0; k < 400 && d < fromIso; k++) {
    if (step[1]) d = E.isoOf(E.dayNum(d) + step[1]);
    else { var m = IN.addMonths(d.slice(0, 7), step[0]); d = m + '-' + String(Math.min(dom, IN.daysInMonth(m))).padStart(2, '0'); }
  }
  return d;
}
function todayIso() { return new Date().toISOString().slice(0, 10); }
/* Upcoming charges from today (or from the last statement day, if that's later). */
function upcoming(limit, days) {
  var A = analyse(), end = A.ov.date_range[1], t = todayIso(), base = t > end ? t : end, b = E.dayNum(base);
  return A.recurring.filter(function (r) { return r.active; }).map(function (r) {
    var n = nextOn(r, base);
    return n ? Object.assign({}, r, { next_expected: n, inDays: E.dayNum(n) - b }) : null;
  }).filter(function (r) { return r && r.inDays <= (days || 31); })
    .sort(function (a, b) { return a.next_expected < b.next_expected ? -1 : 1; }).slice(0, limit || 10);
}

function actionsList() {
  var A = analyse(), rev = reviewList(), acts = [];
  var dups = unusualItems().filter(function (i) { return i.kind === 'dup'; });
  var dupTotal = dups.reduce(function (a, i) { return a + i.d.amount; }, 0);
  var feeTotal = A.unusual.fees_and_interest.reduce(function (a, f) { return a - f.amount; }, 0);
  var revAnnual = rev.reduce(function (a, s) { return a + s.annualized_cost; }, 0);
  A.stillCharging.forEach(function (s) { acts.push({ ico: 'alert', tone: 'bad', t: s.merchant + ' charged you after you cancelled', d: 'Last charge ' + dateLabel(s.last_charge) + '. Check that the cancellation went through.', amt: fmt(s.latest_amount, true), go: 'bills:subs' }); });
  if (dups.length) acts.push({ ico: 'dup', tone: 'bad', t: 'Possible duplicate charge' + (dups.length > 1 ? 's' : ''), d: dups.map(function (i) { return i.d.merchant; }).join(', '), amt: fmt(dupTotal, true), go: 'spending:unusual' });
  if (rev.length) acts.push({ ico: 'repeat', tone: 'ember', t: 'Review ' + plural(rev.length, 'subscription'), d: rev.slice(0, 3).map(function (s) { return s.merchant; }).join(', ') + (rev.length > 3 ? '…' : ''), amt: fmt(revAnnual) + '/yr', go: 'bills:subs' });
  A.budget.items.filter(function (b) { return b.status === 'over'; }).slice(0, 2).forEach(function (b) {
    acts.push({ ico: 'spending', tone: 'warn', t: b.category + ' is over budget', d: fmt(b.spent) + ' of ' + fmt(b.limit) + ' in ' + monthOnly(A.budget.month) + '.', amt: '+' + fmt(-b.left), go: 'spending:budgets' });
  });
  A.debts.debts.forEach(function (d) {
    if (d.flags.indexOf('never') >= 0) acts.push({ ico: 'debt', tone: 'bad', t: d.name + ': balance isn\'t going down', d: 'Payments are below the monthly interest.', amt: fmt(d.estimated_monthly_interest) + '/mo', go: 'goals:debt' });
    else if (d.flags.indexOf('minimum') >= 0 && d.if_paid_100_more_per_month) acts.push({ ico: 'debt', tone: 'warn', t: 'Pay $100 more on ' + d.name, d: 'Debt-free ' + years(d.payoff_months_at_current_pace - d.if_paid_100_more_per_month.payoff_months) + ' sooner.', amt: 'save ' + fmt(d.if_paid_100_more_per_month.interest_saved), go: 'goals:debt' });
    if (d.flags.indexOf('missed') >= 0) acts.push({ ico: 'clock', tone: 'warn', t: 'No ' + d.name + ' payment found', d: d.months_with_no_payment.map(function (m) { return monthName(m); }).join(', '), amt: '', go: 'goals:debt' });
  });
  if (A.cmp && !A.cmp.error && A.cmp.total_recurring.change > 5) acts.push({ ico: 'bills', tone: 'warn', t: 'Bills went up in ' + monthOnly(A.cmp.month_b), d: (A.cmp.items[0] ? titleCase(A.cmp.items[0].merchant) + ' changed the most.' : ''), amt: '+' + fmt(A.cmp.total_recurring.change, true), go: 'bills:compare' });
  var others = unusualItems().filter(function (i) { return i.kind === 'new' || i.kind === 'out'; });
  if (others.length) acts.push({ ico: 'spark', tone: 'sky', t: plural(others.length, 'unusual charge'), d: 'Larger than usual or at a new merchant.', amt: '', go: 'spending:unusual' });
  if (feeTotal) acts.push({ ico: 'fee', tone: 'warn', t: 'Fees and interest charged', d: 'Ask your bank to waive them.', amt: fmt(feeTotal, true), go: 'spending:unusual' });
  if (!Object.keys(S.budgets).length) acts.push({ ico: 'spending', tone: 'sky', t: 'Set monthly budgets', d: 'One tap sets them from what you usually spend.', amt: '', go: 'spending:budgets' });
  if (!A.debts.debts.length && A.debts.unconfigured_debt_payments.length) acts.push({ ico: 'debt', tone: 'sky', t: 'Track your debt payments', d: 'Payments to ' + A.debts.unconfigured_debt_payments.slice(0, 2).map(function (o) { return titleCase(o.merchant); }).join(' and ') + ' found.', amt: '', go: 'goals:debt' });
  return { acts: acts, dupTotal: dupTotal, feeTotal: feeTotal, revAnnual: revAnnual };
}

function heroPlan(p) {
  if (!p) return '';
  var lvl = S.settings.level, neg = p.everyday <= 0;
  var label = p.nextMode ? 'Everyday money for ' + monthOnly(p.month) : 'Left to spend in ' + monthOnly(p.month);
  var h = '<div class="hero hero-home"><div class="hero-grid"><div class="wrap"><div class="eyebrow">' + esc(label) + '</div>' +
    '<div class="big">' + countUp(neg ? p.everyday : p.left) + '</div>' +
    '<p class="sub">' + (neg ? 'Your regular bills and goals are more than your typical income.' :
      p.left < 0 ? 'You\'re ' + fmt(-p.left) + ' past your everyday money this month.' :
      'About <b>' + fmt(p.perDay) + ' a day</b> for the next ' + plural(p.daysLeft, 'day') + '.') + '</p></div>' +
    (p.nextMode || neg ? ring(neg ? 1 : p.everyday / Math.max(p.income, 1), { size: 104, track: 'rgba(255,255,255,.2)', grad: 'heroGrad', label: neg ? '!' : shortMoney(p.perDay), sub: neg ? 'over' : 'a day' })
      : ring(1 - p.usedFrac, { size: 104, track: 'rgba(255,255,255,.2)', grad: 'heroGrad', label: Math.round((1 - p.usedFrac) * 100) + '%', sub: 'left' })) + '</div>' +
    '<div class="flow-row">' +
    '<div class="flow"><span>Income</span><b class="num">' + fmt(p.income) + '</b></div>' +
    '<div class="flow"><span>Bills</span><b class="num">−' + fmt(p.bills) + '</b></div>' +
    '<div class="flow"><span>Goals</span><b class="num">−' + fmt(p.goals) + '</b></div>' +
    '<div class="flow total"><span>Everyday</span><b class="num">' + fmt(p.everyday) + '</b></div></div>' +
    (lvl > 1 ? '<p class="hero-note">You usually spend about ' + fmt(p.typicalEveryday) + ' a month on everyday things.' + (p.nextMode ? ' Based on statements up to ' + dateLabel(p.asOf) + '.' : '') + '</p>' : '') +
    '</div>';
  return h;
}

function viewHome() {
  if (!S.txns.length) return emptyData();
  var A = analyse(), lvl = S.settings.level, al = actionsList();
  var h = sampleBanner() + heroPlan(A.plan);

  var tip = todayInsight();
  if (tip) h += '<div class="card insight">' + catIcon(tip.icon, 38) + '<div class="wrap"><div class="eyebrow-sm">Today\'s insight</div><p>' + esc(tip.text) + '</p></div></div>';

  if (A.lastMonth && S.reviewSeen !== A.lastMonth) {
    var rv = IN.review(A.t, A.lastMonth, A.subs.subscriptions);
    if (rv) h += '<button class="review-card" data-act="review" data-month="' + A.lastMonth + '"><span class="rc-glow"></span><span class="wrap"><span class="eyebrow-sm">New</span><b>Your ' + monthOnly(A.lastMonth) + ' in review</b><span>' + fmt(rv.spending) + ' spent · ' + (rv.savingsRate != null ? Math.round(rv.savingsRate) + '% saved' : '') + '</span></span><span class="rc-play">' + icon('play', 18) + '</span></button>';
  }

  // budgets glance
  if (A.budget.items.length) {
    var tl = A.budget.totalLimit, ts = A.budget.totalSpent;
    h += '<button class="card glance" data-go="spending:budgets"><div class="row between"><h3>Budgets · ' + monthOnly(A.budget.month) + '</h3><span class="mute small num">' + fmt(ts) + ' of ' + fmt(tl) + '</span></div>' + progressBar(ts / tl, ts > tl ? 'over' : '') +
      '<div class="glance-list">' + A.budget.items.slice(0, 3).map(function (b) {
        return '<div class="g-item">' + catIcon(b.category, 26) + '<span class="wrap">' + esc(b.category) + '</span><span class="num ' + (b.status === 'over' ? 'delta-up' : b.status === 'ahead' ? 'warn-t' : 'mute') + '">' + (b.left >= 0 ? fmt(b.left) + ' left' : fmt(-b.left) + ' over') + '</span></div>';
      }).join('') + '</div></button>';
  }

  // actions
  var acts = al.acts;
  h += '<div class="section-head"><h2>What to do next</h2><span class="mute small">' + plural(acts.length, 'item') + '</span></div>';
  if (!acts.length) h += '<div class="card empty">' + icon('leaf') + '<p>Nothing needs attention right now.</p></div>';
  h += '<div class="stack">' + acts.slice(0, lvl === 1 ? 5 : 9).map(function (a) {
    return '<button class="action" data-go="' + a.go + '"><span class="ico ' + a.tone + '">' + icon(a.ico) + '</span><span class="wrap"><b>' + esc(a.t) + '</b><br><span class="mute small">' + esc(a.d) + '</span></span><span class="amount ' + (a.tone === 'ember' || a.tone === 'bad' ? 'ember' : '') + ' num">' + esc(a.amt) + '</span></button>';
  }).join('') + '</div>';

  // coming up strip
  var up = upcoming(10, 31);
  if (up.length) {
    h += '<div class="section-head"><h2>Coming up</h2><button class="link-btn" data-go="bills:calendar">Calendar ' + icon('right', 14) + '</button></div><div class="strip">' + up.map(function (r) {
      return '<div class="up-card">' + avatar(r.merchant, r.category) + '<b class="wrap">' + esc(titleCase(r.merchant)) + '</b><span class="amount num">' + fmt(r.latest_amount, true) + '</span><span class="when ' + (r.inDays <= 3 ? 'soon' : '') + '">' + (r.inDays === 0 ? 'Today' : r.inDays === 1 ? 'Tomorrow' : 'in ' + r.inDays + ' days') + '</span></div>';
    }).join('') + '</div>';
  }

  var ov = A.ov;
  h += '<div class="card"><div class="row between wrapit"><h3>Money in and out</h3><div class="legend"><span><i style="background:var(--bar-in)"></i>In</span><span><i style="background:var(--bar-out)"></i>Spending</span></div></div>' + barsChart(ov.monthly) +
    '<p class="mute small">' + esc(dateLabel(ov.date_range[0])) + ' to ' + esc(dateLabel(ov.date_range[1])) + ' · ' + ov.transactions + ' transactions · ' + plural(ov.accounts.length, 'account') + '. Transfers between your accounts are left out.</p></div>';
  return h;
}
