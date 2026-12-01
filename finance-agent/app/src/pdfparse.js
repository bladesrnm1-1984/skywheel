/* Reads transactions out of a bank or card statement PDF's text (from pdf.js), on the device.
   Statements differ a lot between banks, so this finds rows by shape and the app shows a review screen
   before anything is imported:
   - a row starts with a date (10/03, 10/03/2026, Oct 3, 2026-10-03, 03 Oct) and has a money amount;
   - money in vs out comes from, in order: the column the amount sits under (Withdrawals / Deposits),
     a sign or CR marker, the section heading above it (Deposits, Purchases, Payments and Credits), then keywords;
   - a running Balance column is ignored;
   - years missing from row dates come from the statement's own dates (handles Dec -> Jan statements). */
(function (root) {
  'use strict';
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  var MONEY = /^\(?[-+]?\$?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\)?-?$/;
  var SKIP = /^(beginning|ending|opening|closing|previous|new|starting|daily|average)\b.*balance|balance (forward|brought)|^total\b|subtotal|^totals?\b/i;
  var SECTION_IN = /\b(deposits?|additions|credits?|refunds?|payments? (and|&) (other )?credits|interest (paid|earned))\b/i;
  var SECTION_OUT = /\b(withdrawals?|debits?|purchases?|charges|checks? paid|fees( charged)?|interest charged|electronic payments|card transactions|atm|cash advances?)\b/i;
  var IN_WORDS = /\b(deposit|payroll|direct dep|salary|refund|interest paid|interest earned|transfer from|zelle from|received|credit)\b/i;
  var CARD_DOC = /minimum payment|credit limit|payment due date|new balance/i;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(y, m, d) {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCMonth() === m - 1 ? y + '-' + pad(m) + '-' + pad(d) : null;
  }
  function fullYear(y) { y = +y; return y < 100 ? (y < 69 ? 2000 + y : 1900 + y) : y; }

  /* Words with x positions from pdf.js text items. */
  function words(page) {
    var out = [];
    page.items.forEach(function (it) {
      var s = it.str, n = s.length;
      if (!n || !s.trim()) return;
      var x = it.x, w = it.w || n * (it.h || 8) * 0.5, re = /\S+/g, m;
      while ((m = re.exec(s))) out.push({ t: m[0], x0: x + w * m.index / n, x1: x + w * (m.index + m[0].length) / n, y: it.y, h: it.h || 8 });
    });
    return out;
  }
  function lines(page) {
    var ws = words(page).sort(function (a, b) { return b.y - a.y || a.x0 - b.x0; }), out = [], cur = null;
    ws.forEach(function (w) {
      if (cur && Math.abs(cur.y - w.y) <= Math.max(2.5, w.h * 0.45)) cur.w.push(w);
      else { cur = { y: w.y, h: w.h, w: [w] }; out.push(cur); }
    });
    out.forEach(function (l) {
      l.w.sort(function (a, b) { return a.x0 - b.x0; });
      // join a lone "$" with the number after it
      for (var i = 0; i < l.w.length - 1; i++) if (l.w[i].t === '$' && /^[\d(]/.test(l.w[i + 1].t)) { l.w[i + 1] = Object.assign({}, l.w[i + 1], { t: '$' + l.w[i + 1].t, x0: l.w[i].x0 }); l.w.splice(i, 1); }
      l.text = l.w.map(function (w) { return w.t; }).join(' ');
    });
    return out;
  }

  /* A date at word i: returns {m, d, y|null, n: words used} or null. */
  function dateAt(w, i) {
    var a = w[i] && w[i].t, b = w[i + 1] && w[i + 1].t, c = w[i + 2] && w[i + 2].t, m;
    if (!a) return null;
    if ((m = a.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return { y: +m[1], m: +m[2], d: +m[3], n: 1 };
    if ((m = a.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2}|\d{4}))?$/))) return { m: +m[1], d: +m[2], y: m[3] ? fullYear(m[3]) : null, n: 1 };
    var mon = MONTHS[a.toLowerCase().replace(/\.$/, '').slice(0, 4)] || MONTHS[a.toLowerCase().replace(/\.$/, '').slice(0, 3)];
    if (mon && b && /^\d{1,2},?$/.test(b)) {
      var y = c && /^\d{4}$/.test(c) ? +c : null;
      return { m: mon, d: parseInt(b, 10), y: y, n: y ? 3 : 2 };
    }
    if (/^\d{1,2}$/.test(a) && b && MONTHS[b.toLowerCase().slice(0, 3)]) {
      var y2 = c && /^\d{4}$/.test(c) ? +c : null;
      return { m: MONTHS[b.toLowerCase().slice(0, 3)], d: +a, y: y2, n: y2 ? 3 : 2 };
    }
    return null;
  }

  /* Every full date (with a year) printed anywhere: the statement period, closing date, due date. */
  function docDates(text) {
    var out = [], m, re;
    re = /\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g; while ((m = re.exec(text))) { var a = iso(fullYear(m[3]), +m[1], +m[2]); if (a) out.push(a); }
    re = /\b(\d{4})-(\d{2})-(\d{2})\b/g; while ((m = re.exec(text))) { var b = iso(+m[1], +m[2], +m[3]); if (b) out.push(b); }
    re = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.? (\d{1,2}),? (\d{4})\b/gi;
    while ((m = re.exec(text))) { var c = iso(+m[3], MONTHS[m[1].toLowerCase().slice(0, 3)], +m[2]); if (c) out.push(c); }
    return out;
  }

  function moneyValue(t) {
    var neg = /^\(.*\)$/.test(t) || /^[-]/.test(t.replace('$', '')) || /-$/.test(t);
    return { v: +t.replace(/[^\d.]/g, ''), neg: neg, pos: /^\+/.test(t) };
  }

  function headerCols(line) {
    var cols = {}, hits = 0;
    line.w.forEach(function (w) {
      var t = w.t.toLowerCase().replace(/[^a-z]/g, ''), c = (w.x0 + w.x1) / 2, set = function (k) { if (!cols[k]) { cols[k] = { x0: w.x0, x1: w.x1, c: c }; hits++; } };
      if (/^(date|posted|transaction)$/.test(t)) hits += 0.5;
      if (/^description$|^details$|^merchant$/.test(t)) hits += 0.5;
      if (/^(withdrawals?|debits?|charges|subtractions|paidout|moneyout)$/.test(t)) set('debit');
      else if (/^(deposits?|credits?|additions|paidin|moneyin)$/.test(t)) set('credit');
      else if (/^balance$/.test(t)) set('balance');
      else if (/^amount$/.test(t)) set('amount');
    });
    return hits >= 2 && (cols.debit || cols.credit || cols.amount || cols.balance) ? cols : null;
  }
  function nearest(cols, w) {
    var best = null, bd = 1e9, c = (w.x0 + w.x1) / 2;
    Object.keys(cols).forEach(function (k) {
      var h = cols[k], d = Math.min(Math.abs(w.x1 - h.x1), Math.abs(c - h.c));
      if (d < bd) { bd = d; best = k; }
    });
    return bd < 70 ? best : null;
  }

  function parseStatement(pages, opts) {
    opts = opts || {};
    var all = pages.map(lines), text = all.map(function (ls) { return ls.map(function (l) { return l.text; }).join('\n'); }).join('\n');
    var res = { rows: [], kind: CARD_DOC.test(text) ? 'card' : 'bank', warnings: [], chars: text.replace(/\s/g, '').length, period: null };
    if (res.chars < 40) { res.scanned = true; return res; }
    var dates = docDates(text).sort(), end = dates[dates.length - 1] || null;
    var today = opts.today || new Date().toISOString().slice(0, 10);
    // ignore far-future dates (e.g. card expiry) when picking the statement's end
    dates = dates.filter(function (d) { return d <= String(+today.slice(0, 4) + 1) + today.slice(4); });
    end = dates[dates.length - 1] || null;
    if (!end) { end = today; res.warnings.push('No year was printed on this statement, so ' + today.slice(0, 4) + ' was assumed.'); }
    var endY = +end.slice(0, 4), endM = +end.slice(5, 7);
    var cols = null, section = null, last = null;
    all.forEach(function (ls, pi) {
      ls.forEach(function (l, li) {
        var w = l.w, hc = headerCols(l);
        if (hc && !dateAt(w, 0)) { cols = hc; return; }
        var dt = dateAt(w, 0), money = w.filter(function (x) { return MONEY.test(x.t); });
        if (!dt || !money.length) {
          // section headings change what un-signed amounts mean
          if (!money.length && w.length <= 9 && !dt) {
            if (SECTION_IN.test(l.text) && !/^\s*(date|description)/i.test(l.text)) section = 'in';
            else if (SECTION_OUT.test(l.text)) section = 'out';
          }
          // a description that wraps onto a second line
          if (!dt && !money.length && last && last.page === pi && !last.more && Math.abs(w[0].x0 - last.descX) < 8 && last.y - l.y < l.h * 2.2 && !SECTION_IN.test(l.text) && !SECTION_OUT.test(l.text)) {
            last.row.description += ' ' + l.text; last.more = true;
          }
          return;
        }
        var i = dt.n, d2 = dateAt(w, i);
        if (d2) i += d2.n; // a second (posting) date
        var firstMoney = w.indexOf(money[0]);
        var desc = w.slice(i, firstMoney).map(function (x) { return x.t; }).join(' ').trim();
        if (!desc || SKIP.test(desc)) return;
        // choose the amount: drop the running balance, then use the column it's under
        var cand = money.slice(), col = null;
        if (cols && cols.balance && cand.length > 1) cand = cand.filter(function (m) { return nearest(cols, m) !== 'balance'; });
        if (!cols && cand.length > 1 && res.kind === 'bank') cand = cand.slice(0, cand.length - 1); // last number is usually the balance
        var tok = cand[0]; if (!tok) return;
        if (cols) col = nearest(cols, tok);
        if (col === 'balance') return;
        var after = w[w.indexOf(tok) + 1], mv = moneyValue(tok.t);
        var crMark = after && /^(cr|credit)$/i.test(after.t), drMark = after && /^dr$/i.test(after.t);
        var inflow;
        if (col === 'credit') inflow = true;
        else if (col === 'debit') inflow = false;
        else if (res.kind === 'card') inflow = mv.neg || crMark ? true : drMark ? false : section === 'in';
        else inflow = mv.neg || drMark ? false : mv.pos || crMark ? true : section ? section === 'in' : IN_WORDS.test(desc);
        var y = dt.y || (dt.m > endM ? endY - 1 : endY), date = iso(y, dt.m, dt.d);
        if (!date || !mv.v) return;
        var row = { date: date, description: desc.slice(0, 200), amount: inflow ? mv.v : -mv.v, yearGuessed: !dt.y, page: pi + 1 };
        res.rows.push(row);
        last = { row: row, page: pi, y: l.y, descX: w[i] ? w[i].x0 : 0, more: false };
      });
    });
    if (res.rows.length) {
      var ds = res.rows.map(function (r) { return r.date; }).sort();
      res.period = [ds[0], ds[ds.length - 1]];
    }
    return res;
  }

  root.HearthPDF = { parseStatement: parseStatement, _lines: lines, _dateAt: dateAt };
})(typeof window !== 'undefined' ? window : globalThis);
