/* Hearth analysis engine. A line-by-line port of household_finance/analysis.py + data.py,
   so it can be checked against the Python reference (tests/test_engine_parity.py).
   Runs entirely on the device. No network. */
(function (root) {
  'use strict';
  // CATEGORY_KEYWORDS and SUBSCRIPTION_CATEGORIES are injected by build.py from data.py.
  var KW = root.HEARTH_KEYWORDS || {};
  var SUB_CATS = new Set(root.HEARTH_SUB_CATS || []);

  var CADENCES = [
    ['weekly', 7, 2, 52], ['biweekly', 14, 3, 26], ['monthly', 30.4, 4, 12],
    ['quarterly', 91, 10, 4], ['semiannual', 182, 15, 2], ['annual', 365, 20, 1]
  ];
  var OVERLAP_CATS = new Set(['Streaming & Media', 'Fitness', 'Gaming', 'News & Reading']);
  // Money moved between your own accounts or into savings/investments: not income, spending or a bill.
  var MOVED = new Set(['Transfers', 'Savings & Investing']);
  var NON_SUB_CATS = new Set(['Debt Payments', 'Utilities', 'Insurance', 'Housing', 'Income', 'Transfers', 'Savings & Investing',
    'Groceries', 'Transport']);

  // ------------------------------------------------------------------ helpers
  function r2(x) { return Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
  function dayNum(iso) { var p = iso.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); }
  function isoOf(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function monthOf(iso) { return iso.slice(0, 7); }
  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }
  function mean(a) { return sum(a) / a.length; }
  function median(a) {
    var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }
  function pstdev(a) { var m = mean(a); return Math.sqrt(mean(a.map(function (x) { return (x - m) * (x - m); }))); }
  function spend(t) { return t.amount < 0 ? -t.amount : 0; }
  function out(t) { return t.amount < 0; }
  function groupBy(list, keyFn) {
    var m = new Map();
    list.forEach(function (x) { var k = keyFn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
    return m;
  }
  function txDict(t) {
    return { date: t.date, description: t.description, merchant: t.merchant, amount: r2(t.amount),
      category: t.category, account: t.account };
  }
  function money(x) { return '$' + Number(x).toFixed(2); }

  // ------------------------------------------------------------------ normalising
  var PREFIX_RE = /^(pos |debit card purchase |debit purchase |purchase |recurring |ach debit |ach |checkcard |sq \*|sq\*|tst\* ?|pp\*|paypal \*|paypal\*|sp \* ?|sp\*|py \*|in \*|dd \*|apl\*|apple\.com\/bill ?)+/i;
  var NOISE_RE = /(#\s?\d+|\b\d{3,}\b|\b[a-z]*\d+[a-z\d]*\b|x{2,}\d*|\*+|\.com\b|www\.|https?:\/\/)/gi;
  var STATE_RE = /\s+(?:al|ak|az|ar|ca|ct|fl|ga|ia|ks|ky|md|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|dc)$/i;

  function normalizeMerchant(desc) {
    var text = desc.trim().toLowerCase().replace(PREFIX_RE, '').replace(NOISE_RE, ' ');
    text = text.replace(/[^a-z&+' ]/g, ' ').replace(/\s+/g, ' ').trim().replace(STATE_RE, '').trim();
    var words = text ? text.split(' ') : [];
    return words.length ? words.slice(0, 3).join(' ').toUpperCase() : desc.trim().toUpperCase().slice(0, 30);
  }
  function categorize(desc, existing) {
    var text = ' ' + desc.toLowerCase() + ' ';
    for (var cat in KW) {
      var ks = KW[cat];
      for (var i = 0; i < ks.length; i++) if (text.indexOf(ks[i]) >= 0) return cat;
    }
    return existing || 'Uncategorized';
  }

  // ------------------------------------------------------------------ months
  function monthsBetween(a, b) {
    var out = [], y = +a.slice(0, 4), m = +a.slice(5, 7), Y = +b.slice(0, 4), M = +b.slice(5, 7);
    while (y < Y || (y === Y && m <= M)) {
      out.push(y + '-' + (m < 10 ? '0' : '') + m);
      if (m === 12) { y++; m = 1; } else m++;
    }
    return out;
  }
  function completeMonths(txns) {
    if (!txns.length) return [];
    var start = txns[0].date, end = txns[txns.length - 1].date, months = monthsBetween(start, end);
    if (+start.slice(8) > 3 && months.length > 1) months = months.slice(1);
    var next = isoOf(dayNum(end) + 1);
    if (next.slice(0, 7) === end.slice(0, 7) && months.length > 1) months = months.slice(0, -1);
    return months;
  }

  // ------------------------------------------------------------------ overview
  function overview(txns) {
    if (!txns.length) return { transactions: 0 };
    var byMonth = new Map(), byCat = new Map();
    txns.forEach(function (t) {
      var k = monthOf(t.date);
      if (!byMonth.has(k)) byMonth.set(k, { income: 0, spending: 0 });
      if (MOVED.has(t.category)) return;
      var m = byMonth.get(k);
      if (t.amount > 0) m.income += t.amount;
      else { m.spending += spend(t); byCat.set(t.category, (byCat.get(t.category) || 0) + spend(t)); }
    });
    var months = Array.from(byMonth.keys()).sort();
    var cats = {};
    Array.from(byCat.entries()).sort(function (a, b) { return b[1] - a[1]; })
      .forEach(function (e) { cats[e[0]] = r2(e[1]); });
    return {
      transactions: txns.length,
      date_range: [txns[0].date, txns[txns.length - 1].date],
      complete_months: completeMonths(txns),
      accounts: Array.from(new Set(txns.map(function (t) { return t.account; }).filter(Boolean))).sort(),
      monthly: months.map(function (m) {
        var v = byMonth.get(m);
        return { month: m, income: r2(v.income), spending: r2(v.spending), net: r2(v.income - v.spending) };
      }),
      spending_by_category: cats
    };
  }

  // ------------------------------------------------------------------ recurring
  function classifyCadence(intervals) {
    if (!intervals.length) return null;
    var med = median(intervals);
    for (var i = 0; i < CADENCES.length; i++) {
      var c = CADENCES[i];
      if (Math.abs(med - c[1]) <= c[2]) {
        var reg = intervals.filter(function (x) { return Math.abs(x - c[1]) <= c[2] * 1.5; }).length / intervals.length;
        if (reg >= 0.6) return c;
      }
    }
    return null;
  }

  function findRecurring(txns, minOcc) {
    if (minOcc == null) minOcc = 3;
    if (!txns.length) return [];
    var end = dayNum(txns[txns.length - 1].date);
    var groups = groupBy(txns.filter(function (t) { return out(t) && !MOVED.has(t.category); }),
      function (t) { return t.merchant; });
    var results = [];
    groups.forEach(function (items, merchant) {
      var events = [];
      items.forEach(function (t) {
        var last = events[events.length - 1];
        if (last && last[0] === t.date) last[1] += spend(t); else events.push([t.date, spend(t)]);
      });
      var annual = events.length === 2 &&
        (function (d) { return d >= 340 && d <= 390; })(dayNum(events[1][0]) - dayNum(events[0][0]));
      if (events.length < minOcc && !annual) return;
      var intervals = [];
      for (var i = 1; i < events.length; i++) intervals.push(dayNum(events[i][0]) - dayNum(events[i - 1][0]));
      var cad = classifyCadence(intervals);
      if (!cad) return;
      var amounts = events.map(function (e) { return e[1]; });
      var avg = mean(amounts), cv = avg ? pstdev(amounts) / avg : 0;
      var last = dayNum(events[events.length - 1][0]);
      var active = (end - last) <= cad[1] * 1.5 + 5;
      var first = amounts[0], latest = amounts[amounts.length - 1];
      results.push({
        merchant: merchant,
        example_description: items[items.length - 1].description,
        category: items[items.length - 1].category,
        cadence: cad[0],
        occurrences: events.length,
        first_charge: events[0][0],
        last_charge: events[events.length - 1][0],
        next_expected: active ? isoOf(last + Math.round(cad[1])) : null,
        active: active,
        latest_amount: r2(latest), first_amount: r2(first), average_amount: r2(avg),
        fixed_amount: cv < 0.05,
        amount_variation_pct: r2(cv * 100),
        annualized_cost: active ? r2(avg * cad[3]) : 0,
        price_change_pct: first ? r2((latest - first) / first * 100) : 0,
        total_paid_in_data: r2(sum(amounts)),
        accounts: Array.from(new Set(items.map(function (t) { return t.account; }).filter(Boolean))).sort()
      });
    });
    results.sort(function (a, b) { return b.annualized_cost - a.annualized_cost; });
    return results;
  }

  // ------------------------------------------------------------------ subscriptions
  function findSubscriptions(txns, config) {
    config = config || {};
    var known = (config.known_subscriptions || []).map(function (s) { return s.toLowerCase(); });
    if (!txns.length) return { subscriptions: [], active_count: 0, active_monthly_cost: 0, active_annual_cost: 0,
      stopped: [], possible_annual_plans: [] };
    var end = dayNum(txns[txns.length - 1].date);
    var recurring = findRecurring(txns, 2);
    var subs = recurring.filter(function (r) {
      return !NON_SUB_CATS.has(r.category) && (SUB_CATS.has(r.category) || r.amount_variation_pct < 10) &&
        r.average_amount < 500;
    });
    var byCat = new Map();
    subs.forEach(function (s) { if (s.active) { if (!byCat.has(s.category)) byCat.set(s.category, []); byCat.get(s.category).push(s); } });

    var flagged = subs.map(function (s) {
      var reasons = [], score = 0, flags = [];
      var isKnown = known.some(function (k) {
        return s.merchant.toLowerCase().indexOf(k) >= 0 || s.example_description.toLowerCase().indexOf(k) >= 0;
      });
      if (known.length && !isKnown && s.active) { reasons.push('Not on your list of known subscriptions.'); score += 3; flags.push('unknown'); }
      if (s.price_change_pct >= 5) {
        reasons.push('Price went up ' + s.price_change_pct.toFixed(0) + '% (' + money(s.first_amount) + ' -> ' +
          money(s.latest_amount) + ') - easy to miss.');
        score += 2; flags.push('price');
      }
      if (s.active && end - dayNum(s.first_charge) <= 75) {
        reasons.push('Started recently - possibly a free trial that converted to paid.'); score += 2; flags.push('trial');
      }
      if (s.active && s.latest_amount < 20 && s.occurrences >= 6) {
        reasons.push('Small charge that has quietly renewed for a long time.'); score += 1; flags.push('quiet');
      }
      var peers = (byCat.get(s.category) || []).filter(function (p) { return p.merchant !== s.merchant; });
      if (s.active && peers.length && OVERLAP_CATS.has(s.category)) {
        reasons.push('Overlaps with ' + peers.length + ' other active ' + s.category + ' subscription(s): ' +
          peers.slice(0, 4).map(function (p) { return p.merchant; }).join(', ') + '.');
        score += 1; flags.push('overlap');
      }
      if (s.active && s.accounts.length > 1) {
        reasons.push('Billed to more than one account/card - possible duplicate signup.'); score += 2; flags.push('multi');
      }
      var brand = s.merchant.split(' ')[0];
      var twins = subs.filter(function (p) { return p !== s && p.active && p.merchant.split(' ')[0] === brand; })
        .map(function (p) { return p.merchant; });
      if (s.active && twins.length && brand.length >= 4) {
        reasons.push('Looks like the same service billed twice (also: ' + twins.join(', ') + ').'); score += 3; flags.push('twin');
      }
      if (s.cadence === 'annual' && s.active && s.next_expected) {
        var days = dayNum(s.next_expected) - end;
        if (days >= 0 && days <= 45) {
          reasons.push('Annual renewal due in about ' + days + ' days (~' + money(s.latest_amount) + ').');
          score += 2; flags.push('renewal');
        }
      }
      return Object.assign({}, s, { forgotten_score: score, reasons: reasons, flags: flags });
    });
    flagged.sort(function (a, b) {
      return (b.active - a.active) || (b.forgotten_score - a.forgotten_score) || (b.annualized_cost - a.annualized_cost);
    });
    var active = flagged.filter(function (s) { return s.active; });
    var recNames = new Set(recurring.map(function (r) { return r.merchant; }));
    var counts = new Map();
    txns.forEach(function (t) { if (out(t)) counts.set(t.merchant, (counts.get(t.merchant) || 0) + 1); });
    var possibleAnnual = txns.filter(function (t) {
      return out(t) && SUB_CATS.has(t.category) && spend(t) >= 20 && !recNames.has(t.merchant) && counts.get(t.merchant) === 1;
    }).map(function (t) { return Object.assign(txDict(t), { renews_around: isoOf(dayNum(t.date) + 365) }); });
    var annualTotal = sum(active.map(function (s) { return s.annualized_cost; }));
    return {
      active_count: active.length,
      active_monthly_cost: r2(annualTotal / 12),
      active_annual_cost: r2(annualTotal),
      subscriptions: flagged,
      stopped: flagged.filter(function (s) { return !s.active; }).map(function (s) { return s.merchant; }),
      possible_annual_plans: possibleAnnual
    };
  }

  // ------------------------------------------------------------------ debt
  function payoff(balance, apr, payment) {
    var r = apr / 100 / 12;
    if (payment <= 0 || payment <= balance * r) return [null, null];
    var n = 0, interest = 0, series = [balance];
    while (balance > 0.005 && n < 1200) {
      var i = balance * r; interest += i; balance = balance + i - payment; n++;
      series.push(Math.max(0, balance));
    }
    return [n, r2(interest), series];
  }

  function trackDebts(txns, config) {
    config = config || {};
    var debts = config.debts || [];
    var months = completeMonths(txns), matched = new Set();
    var results = debts.map(function (d) {
      var match = (d.match && d.match.length ? d.match : [d.name]).map(function (m) { return String(m).toLowerCase(); })
        .filter(Boolean);
      var pays = txns.filter(function (t) {
        var desc = t.description.toLowerCase();
        return out(t) && match.some(function (m) { return desc.indexOf(m) >= 0; });
      });
      pays.forEach(function (t) { matched.add(t); });
      var per = new Map();
      pays.forEach(function (t) { var k = monthOf(t.date); per.set(k, (per.get(k) || 0) + spend(t)); });
      var missed = months.filter(function (m) { return !(per.get(m) > 0); });
      var paid = months.filter(function (m) { return per.get(m) > 0; }).map(function (m) { return per.get(m); });
      var avg = paid.length ? mean(paid) : 0;
      var monthly = {}; months.forEach(function (m) { monthly[m] = r2(per.get(m) || 0); });
      var e = {
        name: d.name, kind: d.kind || '', payments_found: pays.length,
        total_paid: r2(sum(pays.map(spend))), average_monthly_payment: r2(avg),
        monthly_payments: monthly, months_with_no_payment: missed,
        last_payment: pays.length ? txDict(pays[pays.length - 1]) : null,
        balance: d.balance == null ? null : d.balance, apr: d.apr == null ? null : d.apr,
        minimum_payment: d.minimum_payment == null ? null : d.minimum_payment
      };
      var notes = [], flags = [];
      if (d.minimum_payment && paid.length) {
        var under = months.filter(function (m) { var v = per.get(m) || 0; return v > 0 && v < d.minimum_payment - 0.01; });
        if (under.length) { notes.push('Paid less than the ' + money(d.minimum_payment) + ' minimum in: ' + under.join(', ') + '.'); flags.push('under'); }
        var high = (d.apr || 0) >= 12 || String(d.kind || '').toLowerCase().indexOf('card') >= 0;
        if (high && avg <= d.minimum_payment * 1.05) { notes.push('Paying only about the minimum on a high-interest debt.'); flags.push('minimum'); }
      }
      if (missed.length) { notes.push('No payment found in ' + missed.length + ' month(s): ' + missed.join(', ') + '.'); flags.push('missed'); }
      if (d.balance && d.apr != null) {
        e.estimated_monthly_interest = r2(d.balance * d.apr / 100 / 12);
        var p = payoff(d.balance, d.apr, avg);
        e.payoff_months_at_current_pace = p[0];
        e.total_interest_at_current_pace = p[1];
        e.payoff_series = p[2] || null;
        if (p[0] == null && avg > 0) { notes.push('At the current payment the balance never goes down (payment <= monthly interest).'); flags.push('never'); }
        var p2 = payoff(d.balance, d.apr, avg + 100);
        if (p2[0] != null) {
          e.if_paid_100_more_per_month = { payoff_months: p2[0], total_interest: p2[1],
            interest_saved: p[1] != null ? r2(p[1] - p2[1]) : null };
          e.faster_series = p2[2];
        }
      }
      e.notes = notes; e.flags = flags;
      return e;
    });
    var unconf = groupBy(txns.filter(function (t) { return out(t) && t.category === 'Debt Payments' && !matched.has(t); }),
      function (t) { return t.merchant; });
    var other = Array.from(unconf.entries()).sort(function (a, b) { return sum(b[1].map(spend)) - sum(a[1].map(spend)); })
      .map(function (e) {
        var ts = e[1];
        return { merchant: e[0], payments: ts.length, total_paid: r2(sum(ts.map(spend))),
          last_payment: ts[ts.length - 1].date, last_amount: r2(spend(ts[ts.length - 1])) };
      });
    var fees = txns.filter(function (t) { return out(t) && t.category === 'Fees & Interest'; }).map(txDict);
    var avalanche = debts.filter(function (d) { return d.balance; }).slice()
      .sort(function (a, b) { return (b.apr || 0) - (a.apr || 0); }).map(function (d) { return d.name; });
    var snowball = debts.filter(function (d) { return d.balance; }).slice()
      .sort(function (a, b) { return a.balance - b.balance; }).map(function (d) { return d.name; });
    return {
      debts: results,
      total_known_balance: r2(sum(debts.map(function (d) { return d.balance || 0; }))),
      total_paid_toward_debt: r2(sum(results.map(function (r) { return r.total_paid; })) + sum(other.map(function (o) { return o.total_paid; }))),
      avalanche_order: avalanche, snowball_order: snowball,
      unconfigured_debt_payments: other,
      interest_and_fees_charged: fees,
      interest_and_fees_total: r2(sum(fees.map(function (f) { return -f.amount; })))
    };
  }

  // ------------------------------------------------------------------ recurring comparison
  function compareRecurring(txns, a, b) {
    var months = completeMonths(txns);
    if (!b) {
      if (months.length < 2) return { error: 'Need at least two complete months of data.' };
      a = months[months.length - 2]; b = months[months.length - 1];
    } else if (!a) {
      var idx = months.indexOf(b); if (idx < 0) idx = months.length;
      a = idx > 0 ? months[idx - 1] : null;
    }
    if (!a) return { error: 'No complete month before ' + b + ' to compare against.' };
    var recurring = findRecurring(txns).filter(function (r) { return ['weekly', 'biweekly', 'monthly'].indexOf(r.cadence) >= 0; });
    var names = new Map(recurring.map(function (r) { return [r.merchant, r]; }));
    var totals = new Map();
    txns.forEach(function (t) {
      if (out(t) && names.has(t.merchant)) {
        if (!totals.has(t.merchant)) totals.set(t.merchant, new Map());
        var pm = totals.get(t.merchant), k = monthOf(t.date);
        pm.set(k, (pm.get(k) || 0) + spend(t));
      }
    });
    var rows = [], at = 0, bt = 0;
    totals.forEach(function (pm, merchant) {
      var va = pm.get(a) || 0, vb = pm.get(b) || 0;
      var hist = months.filter(function (m) { return m < b; }).map(function (m) { return pm.get(m) || 0; })
        .filter(function (h) { return h > 0; });
      var typical = hist.length ? median(hist) : 0;
      at += va; bt += vb;
      if (va === 0 && vb === 0) return;
      var status = va === 0 ? 'new' : vb === 0 ? 'missing' : Math.abs(vb - va) >= 1 ? 'changed' : 'same';
      var row = { merchant: merchant, category: names.get(merchant).category, change: r2(vb - va),
        change_pct: va ? r2((vb - va) / va * 100) : null, typical_month: r2(typical),
        vs_typical_pct: typical ? r2((vb - typical) / typical * 100) : null, status: status, a: r2(va), b: r2(vb) };
      row[a] = r2(va); row[b] = r2(vb);
      rows.push(row);
    });
    rows.sort(function (x, y) { return Math.abs(y.change) - Math.abs(x.change); });
    var byCat = new Map();
    rows.forEach(function (r) {
      if (!byCat.has(r.category)) byCat.set(r.category, [0, 0]);
      byCat.get(r.category)[0] += r.a; byCat.get(r.category)[1] += r.b;
    });
    var cats = {};
    Array.from(byCat.entries()).sort(function (x, y) { return Math.abs(y[1][1] - y[1][0]) - Math.abs(x[1][1] - x[1][0]); })
      .forEach(function (e) { var o = { change: r2(e[1][1] - e[1][0]) }; o[a] = r2(e[1][0]); o[b] = r2(e[1][1]); cats[e[0]] = o; });
    var tot = { change: r2(bt - at) }; tot[a] = r2(at); tot[b] = r2(bt);
    return { month_a: a, month_b: b, months: months, total_recurring: tot, by_category: cats, items: rows };
  }

  // ------------------------------------------------------------------ unusual
  function robustZ(v, sample) {
    var med = median(sample);
    var mad = median(sample.map(function (x) { return Math.abs(x - med); })) || 0;
    var scale = mad ? 1.4826 * mad : (pstdev(sample) || Math.max(med * 0.25, 1));
    return (v - med) / scale;
  }

  function findUnusual(txns, config, sensitivity, recentDays) {
    config = config || {};
    if (sensitivity == null) sensitivity = 3;
    if (recentDays == null) recentDays = 90;
    var threshold = config.large_purchase_threshold == null ? 250 : config.large_purchase_threshold;
    var empty = { outlier_transactions: [], category_spikes: [], possible_duplicate_charges: [],
      new_merchants_large_charges: [], fees_and_interest: [] };
    if (!txns.length) return empty;
    var end = dayNum(txns[txns.length - 1].date), recentStart = end - recentDays;
    var outs = txns.filter(function (t) { return out(t) && !MOVED.has(t.category); });
    var byM = groupBy(outs, function (t) { return t.merchant; });
    var byC = new Map();
    outs.forEach(function (t) { if (!byC.has(t.category)) byC.set(t.category, []); byC.get(t.category).push(spend(t)); });
    var outliers = [];
    outs.forEach(function (t) {
      if (dayNum(t.date) < recentStart) return;
      var s = spend(t);
      var peers = byM.get(t.merchant).filter(function (p) { return p !== t; }).map(spend), basis = 'merchant';
      if (peers.length < 3) { peers = byC.get(t.category).filter(function (x) { return x !== s; }); basis = 'category'; }
      if (peers.length < 5 || s < 25) return;
      var z = robustZ(s, peers);
      if (z >= sensitivity && s >= 2 * median(peers)) {
        outliers.push(Object.assign(txDict(t), { typical_amount: r2(median(peers)), compared_to: basis, score: r2(z) }));
      }
    });
    outliers.sort(function (a, b) { return b.score - a.score; });

    var months = completeMonths(txns), spikes = [];
    if (months.length >= 3) {
      var latest = months[months.length - 1], prior = months.slice(0, -1), cm = new Map();
      outs.forEach(function (t) {
        if (!cm.has(t.category)) cm.set(t.category, new Map());
        var pm = cm.get(t.category), k = monthOf(t.date); pm.set(k, (pm.get(k) || 0) + spend(t));
      });
      cm.forEach(function (pm, cat) {
        var hist = prior.map(function (m) { return pm.get(m) || 0; }), cur = pm.get(latest) || 0;
        var avg = mean(hist), sd = pstdev(hist);
        if (cur - avg >= 75 && cur >= avg * 1.4 && (sd === 0 || (cur - avg) / sd >= 1.5)) {
          spikes.push({ category: cat, month: latest, spent: r2(cur), prior_average: r2(avg), increase: r2(cur - avg),
            increase_pct: avg ? r2((cur - avg) / avg * 100) : null });
        }
      });
      spikes.sort(function (a, b) { return b.increase - a.increase; });
    }

    var dups = [];
    byM.forEach(function (items, merchant) {
      for (var i = 1; i < items.length; i++) {
        var a = items[i - 1], b = items[i], gap = dayNum(b.date) - dayNum(a.date);
        if (Math.abs(spend(a) - spend(b)) < 0.01 && gap >= 0 && gap <= 3 && spend(a) >= 5) {
          if (['Groceries', 'Dining', 'Transport'].indexOf(a.category) >= 0 && spend(a) < 40) continue;
          dups.push({ merchant: merchant, amount: r2(spend(a)), dates: [a.date, b.date], descriptions: [a.description, b.description] });
        }
      }
    });

    var first = new Map();
    outs.forEach(function (t) { if (!first.has(t.merchant)) first.set(t.merchant, t); });
    var start = dayNum(txns[0].date);
    var newLarge = Array.from(first.values()).filter(function (t) {
      var d = dayNum(t.date);
      return d >= recentStart && spend(t) >= threshold && d > start + 30;
    }).map(txDict).sort(function (a, b) { return a.amount - b.amount; });
    var fees = outs.filter(function (t) { return t.category === 'Fees & Interest' && dayNum(t.date) >= recentStart; }).map(txDict);
    return { window: [isoOf(recentStart), isoOf(end)], outlier_transactions: outliers.slice(0, 25), category_spikes: spikes,
      possible_duplicate_charges: dups, new_merchants_large_charges: newLarge, fees_and_interest: fees };
  }

  root.HearthEngine = {
    normalizeMerchant: normalizeMerchant, categorize: categorize, completeMonths: completeMonths,
    overview: overview, findRecurring: findRecurring, findSubscriptions: findSubscriptions,
    trackDebts: trackDebts, compareRecurring: compareRecurring, findUnusual: findUnusual, payoff: payoff,
    dayNum: dayNum, isoOf: isoOf, r2: r2, MOVED: MOVED
  };
})(typeof window !== 'undefined' ? window : globalThis);
