/* Hearth insights: the money plan (safe to spend), budgets, cash flow, bill calendar, month in review,
   savings goals, net worth and the daily insight. Pure functions over transactions; no DOM, no network. */
(function (root) {
  'use strict';
  var E = root.HearthEngine;
  var NON_SPEND = { Transfers: 1, 'Savings & Investing': 1, Income: 1 };

  function r2(x) { return E.r2(x); }
  function monthOf(iso) { return iso.slice(0, 7); }
  function daysInMonth(m) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(); }
  function addMonths(m, n) {
    var y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + n;
    y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12;
    return y + '-' + (mo < 9 ? '0' : '') + (mo + 1);
  }
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function spend(t) { return t.amount < 0 ? -t.amount : 0; }
  function isSpend(t) { return t.amount < 0 && !NON_SPEND[t.category]; }
  function isIncome(t) { return t.amount > 0 && !E.MOVED.has(t.category); }

  /* Spending per category for one month. */
  function categoryTotals(txns, month) {
    var out = {};
    txns.forEach(function (t) { if (isSpend(t) && monthOf(t.date) === month) out[t.category] = (out[t.category] || 0) + spend(t); });
    return out;
  }

  function recentMonths(txns, n) { var m = E.completeMonths(txns); return m.slice(-n); }

  /* Typical monthly income: median of the last 3 complete months. */
  function typicalIncome(txns) {
    var ms = recentMonths(txns, 3);
    return median(ms.map(function (m) { return sum(txns.filter(function (t) { return isIncome(t) && monthOf(t.date) === m; }).map(function (t) { return t.amount; })); }));
  }

  /* The month plan: income minus regular bills and goal saving = everyday money; how much of it is left. */
  function plan(txns, recurring, goals) {
    if (!txns.length) return null;
    var end = txns[txns.length - 1].date, month = monthOf(end), day = +end.slice(8), dim = daysInMonth(month);
    var nextMode = day >= dim - 2; // data runs to month end: plan the coming month
    var target = nextMode ? addMonths(month, 1) : month;
    var active = recurring.filter(function (r) { return r.active; });
    var fixedNames = new Set(active.map(function (r) { return r.merchant; }));
    var bills = r2(sum(active.map(function (r) { return r.annualized_cost / 12; })));
    var income = r2(typicalIncome(txns));
    var goalSave = r2(sum((goals || []).map(function (g) { return goalMath(g, end).monthly || 0; })));
    var everyday = r2(income - bills - goalSave);
    var spent = 0;
    if (!nextMode) txns.forEach(function (t) {
      if (isSpend(t) && monthOf(t.date) === month && !fixedNames.has(t.merchant) && t.category !== 'Debt Payments') spent += spend(t);
    });
    var daysLeft = nextMode ? daysInMonth(target) : Math.max(1, dim - day);
    var left = r2(everyday - spent);
    // typical everyday spending, for context
    var past = recentMonths(txns, 3).map(function (m) {
      return sum(txns.filter(function (t) { return isSpend(t) && monthOf(t.date) === m && !fixedNames.has(t.merchant) && t.category !== 'Debt Payments'; }).map(spend));
    });
    return { month: target, asOf: end, nextMode: nextMode, income: income, bills: bills, goals: goalSave, everyday: everyday,
      spent: r2(spent), left: left, perDay: r2(left / daysLeft), daysLeft: daysLeft, typicalEveryday: r2(median(past)),
      usedFrac: everyday > 0 ? Math.min(1, spent / everyday) : 1 };
  }

  /* Budgets: suggestions from the median of the last 3 complete months, rounded up to $10. */
  function suggestBudgets(txns) {
    var ms = recentMonths(txns, 3), cats = {};
    ms.forEach(function (m) { var tot = categoryTotals(txns, m); Object.keys(tot).forEach(function (c) { (cats[c] = cats[c] || []).push(tot[c]); }); });
    var out = {};
    Object.keys(cats).forEach(function (c) {
      if (c === 'Debt Payments' || c === 'Housing' || c === 'Insurance') return; // fixed amounts, not budgetable
      var vals = cats[c]; while (vals.length < ms.length) vals.push(0);
      var v = Math.ceil(median(vals) / 10) * 10;
      if (v >= 10) out[c] = v;
    });
    return out;
  }

  function budgetStatus(txns, budgets) {
    if (!txns.length) return { month: null, items: [] };
    var end = txns[txns.length - 1].date, month = monthOf(end), frac = Math.min(1, +end.slice(8) / daysInMonth(month));
    var tot = categoryTotals(txns, month);
    var items = Object.keys(budgets || {}).filter(function (c) { return budgets[c] > 0; }).map(function (c) {
      var limit = budgets[c], spent = r2(tot[c] || 0), pct = spent / limit;
      var status = spent > limit ? 'over' : pct > frac * 1.1 + 0.05 ? 'ahead' : 'ok';
      return { category: c, limit: limit, spent: spent, left: r2(limit - spent), pct: pct, status: status };
    }).sort(function (a, b) { return b.pct - a.pct; });
    return { month: month, dayFrac: frac, items: items,
      totalLimit: sum(items.map(function (i) { return i.limit; })), totalSpent: r2(sum(items.map(function (i) { return i.spent; }))) };
  }

  /* Cash flow for a month: income sources -> categories (+ saved). */
  function cashFlow(txns, month) {
    var inc = {}, out = {}, invested = 0;
    txns.forEach(function (t) {
      if (monthOf(t.date) !== month) return;
      if (isIncome(t)) inc[t.merchant] = (inc[t.merchant] || 0) + t.amount;
      else if (isSpend(t)) out[t.category] = (out[t.category] || 0) + spend(t);
      else if (t.amount < 0 && t.category === 'Savings & Investing') invested += spend(t);
    });
    function top(o, n, other) {
      var e = Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
      var head = e.slice(0, n), rest = sum(e.slice(n).map(function (x) { return x[1]; }));
      if (rest > 0.5) head.push([other, rest]);
      return head.map(function (x) { return { name: x[0], value: r2(x[1]) }; });
    }
    var income = r2(sum(Object.keys(inc).map(function (k) { return inc[k]; })));
    var spending = r2(sum(Object.keys(out).map(function (k) { return out[k]; })));
    return { month: month, income: income, spending: spending, net: r2(income - spending), invested: r2(invested),
      sources: top(inc, 3, 'Other income'), categories: top(out, 7, 'Everything else') };
  }

  /* Expected and paid recurring charges for a calendar month. */
  function calendar(txns, recurring, month) {
    var days = {}, dim = daysInMonth(month);
    function add(d, item) { (days[d] = days[d] || []).push(item); }
    var names = new Set(recurring.map(function (r) { return r.merchant; }));
    txns.forEach(function (t) {
      if (t.amount < 0 && names.has(t.merchant) && monthOf(t.date) === month) add(+t.date.slice(8), { merchant: t.merchant, amount: r2(spend(t)), category: t.category, paid: true });
    });
    var end = txns.length ? txns[txns.length - 1].date : null;
    recurring.filter(function (r) { return r.active; }).forEach(function (r) {
      var step = { weekly: [0, 7], biweekly: [0, 14], monthly: [1, 0], quarterly: [3, 0], semiannual: [6, 0], annual: [12, 0] }[r.cadence];
      var last = r.last_charge, dom = +last.slice(8), cur = last;
      for (var k = 0; k < 80; k++) {
        if (step[1]) cur = E.isoOf(E.dayNum(cur) + step[1]);
        else { var m = addMonths(monthOf(cur), step[0]); cur = m + '-' + String(Math.min(dom, daysInMonth(m))).padStart(2, '0'); }
        if (cur.slice(0, 7) > month) break;
        if (cur.slice(0, 7) === month && cur > end) add(+cur.slice(8), { merchant: r.merchant, amount: r.latest_amount, category: r.category, paid: false });
      }
    });
    var expected = 0, paid = 0;
    Object.keys(days).forEach(function (d) { days[d].forEach(function (i) { if (i.paid) paid += i.amount; else expected += i.amount; }); });
    return { month: month, days: days, daysInMonth: dim, firstWeekday: new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1, 1)).getUTCDay(),
      expected: r2(expected), paid: r2(paid) };
  }

  /* Month in review: the recap story. */
  function review(txns, month, subs) {
    var inMonth = txns.filter(function (t) { return monthOf(t.date) === month; });
    if (!inMonth.length) return null;
    var prev = addMonths(month, -1), cf = cashFlow(txns, month), pcf = cashFlow(txns, prev);
    var spends = inMonth.filter(isSpend), cats = categoryTotals(txns, month);
    var topCat = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; })[0];
    var biggest = spends.filter(function (t) { return ['Housing', 'Debt Payments', 'Insurance', 'Utilities'].indexOf(t.category) < 0; })
      .sort(function (a, b) { return spend(b) - spend(a); })[0];
    var visits = {};
    spends.forEach(function (t) { visits[t.merchant] = (visits[t.merchant] || 0) + 1; });
    var regular = Object.keys(visits).sort(function (a, b) { return visits[b] - visits[a]; })[0];
    var dow = [0, 0, 0, 0, 0, 0, 0];
    spends.forEach(function (t) { dow[new Date(t.date + 'T00:00:00Z').getUTCDay()] += spend(t); });
    var busiest = dow.indexOf(Math.max.apply(null, dow));
    var before = new Set(txns.filter(function (t) { return t.date < month + '-01'; }).map(function (t) { return t.merchant; }));
    var newMerchants = new Set(spends.filter(function (t) { return !before.has(t.merchant); }).map(function (t) { return t.merchant; }));
    var subTotal = sum((subs || []).filter(function (s) { return s.active; }).map(function (s) { return s.annualized_cost / 12; }));
    var noSpendDays = 0, dim = daysInMonth(month), spentDays = new Set(spends.filter(function (t) { return !['Housing', 'Utilities', 'Insurance', 'Debt Payments'].includes(t.category); }).map(function (t) { return t.date; }));
    for (var d = 1; d <= dim; d++) if (!spentDays.has(month + '-' + String(d).padStart(2, '0'))) noSpendDays++;
    return {
      month: month, income: cf.income, spending: cf.spending, net: cf.net,
      prevSpending: pcf.spending, change: pcf.spending ? r2((cf.spending - pcf.spending) / pcf.spending * 100) : null,
      savingsRate: cf.income > 0 ? r2(cf.net / cf.income * 100) : null,
      topCategory: topCat ? { name: topCat, value: r2(cats[topCat]), share: r2(cats[topCat] / cf.spending * 100) } : null,
      biggest: biggest ? { merchant: biggest.merchant, amount: r2(spend(biggest)), date: biggest.date } : null,
      regular: regular ? { merchant: regular, visits: visits[regular] } : null,
      busiestDay: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][busiest],
      newMerchants: newMerchants.size, transactions: spends.length, subscriptions: r2(subTotal), noSpendDays: noSpendDays,
      categories: cf.categories
    };
  }

  /* Savings goal math: months left and the monthly amount needed. */
  function goalMath(g, asOf) {
    var left = Math.max(0, (+g.target || 0) - (+g.saved || 0));
    var res = { left: r2(left), pct: g.target > 0 ? Math.min(1, (+g.saved || 0) / g.target) : 0, monthly: null, months: null };
    if (g.date && left > 0) {
      var now = (asOf || new Date().toISOString().slice(0, 10)).slice(0, 7);
      var months = (+g.date.slice(0, 4) - +now.slice(0, 4)) * 12 + (+g.date.slice(5, 7) - +now.slice(5, 7));
      res.months = Math.max(1, months);
      res.monthly = r2(left / res.months);
    }
    return res;
  }

  function netWorth(assets, debts) {
    var a = sum((assets || []).filter(function (x) { return !x.liability; }).map(function (x) { return +x.value || 0; }));
    var l = sum((assets || []).filter(function (x) { return x.liability; }).map(function (x) { return +x.value || 0; })) +
      sum((debts || []).map(function (d) { return +d.balance || 0; }));
    return { assets: r2(a), liabilities: r2(l), net: r2(a - l) };
  }

  /* A few plain facts; the app shows one per day. */
  function dailyInsights(txns, recurring, subs) {
    var out = [], ms = E.completeMonths(txns);
    if (!ms.length) return out;
    var m = ms[ms.length - 1], cats = categoryTotals(txns, m), mn = new Date(m + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
    if (cats.Dining) out.push({ icon: 'Dining', text: 'You spent $' + Math.round(cats.Dining) + ' eating out in ' + mn + ', about $' + Math.round(cats.Dining / 4.3) + ' a week.' });
    var active = (subs || []).filter(function (s) { return s.active; });
    if (active.length) {
      var yr = sum(active.map(function (s) { return s.annualized_cost; }));
      out.push({ icon: 'Streaming & Media', text: 'Your ' + active.length + ' subscriptions add up to $' + Math.round(yr).toLocaleString('en-US') + ' a year, or $' + (yr / 365).toFixed(2) + ' a day.' });
    }
    var coffee = txns.filter(function (t) { return t.amount < 0 && monthOf(t.date) === m && /coffee|starbucks|dunkin|cafe|blue bottle/i.test(t.description); });
    if (coffee.length >= 3) out.push({ icon: 'Dining', text: coffee.length + ' coffee runs in ' + mn + ', $' + Math.round(sum(coffee.map(spend))) + ' in total.' });
    if (cats.Groceries && cats.Dining) out.push({ icon: 'Groceries', text: 'For every $1 on groceries in ' + mn + ', you spent $' + (cats.Dining / cats.Groceries).toFixed(2) + ' at restaurants and delivery.' });
    var prevM = ms[ms.length - 2];
    if (prevM) {
      var a = sum(Object.values(categoryTotals(txns, prevM))), b = sum(Object.values(cats));
      if (a) out.push({ icon: b > a ? 'Shopping' : 'Income', text: 'You spent ' + Math.abs(Math.round((b - a) / a * 100)) + '% ' + (b > a ? 'more' : 'less') + ' in ' + mn + ' than the month before.' });
    }
    var big = recurring.filter(function (r) { return r.active; }).sort(function (x, y) { return y.annualized_cost - x.annualized_cost; })[0];
    if (big) out.push({ icon: big.category, text: 'Your biggest regular bill is ' + big.merchant + ' at $' + Math.round(big.annualized_cost).toLocaleString('en-US') + ' a year.' });
    return out;
  }

  root.HearthInsights = { plan: plan, suggestBudgets: suggestBudgets, budgetStatus: budgetStatus, cashFlow: cashFlow,
    calendar: calendar, review: review, goalMath: goalMath, netWorth: netWorth, dailyInsights: dailyInsights,
    categoryTotals: categoryTotals, addMonths: addMonths, daysInMonth: daysInMonth, typicalIncome: typicalIncome };
})(typeof window !== 'undefined' ? window : globalThis);
