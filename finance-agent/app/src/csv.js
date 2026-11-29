/* CSV import: same column detection and parsing rules as household_finance/data.py. */
(function (root) {
  'use strict';
  var E = root.HearthEngine;
  var ALIASES = {
    date: ['date', 'transaction date', 'posted date', 'posting date', 'trans date'],
    description: ['description', 'merchant', 'payee', 'name', 'memo', 'details'],
    amount: ['amount', 'transaction amount', 'value'],
    debit: ['debit', 'withdrawal', 'withdrawals', 'money out'],
    credit: ['credit', 'deposit', 'deposits', 'money in'],
    category: ['category', 'type'],
    account: ['account', 'account name', 'card']
  };
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

  function parseRows(text) {
    var rows = [], row = [], cell = '', q = false;
    text = text.replace(/^﻿/, '');
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = ''; rows.push(row); row = [];
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function valid(y, m, d) {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2200)) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCMonth() === m - 1 ? y + '-' + pad(m) + '-' + pad(d) : null;
  }
  function parseDate(v) {
    v = String(v).trim(); var m;
    if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return valid(+m[1], +m[2], +m[3]);
    if ((m = v.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/))) return valid(+m[1], +m[2], +m[3]);
    if ((m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) {
      var y = +m[3]; if (m[3].length === 2) y += y < 69 ? 2000 : 1900;
      return valid(y, +m[1], +m[2]) || valid(y, +m[2], +m[1]);
    }
    if ((m = v.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})$/)) && MON[m[1].toLowerCase()]) return valid(+m[3], MON[m[1].toLowerCase()], +m[2]);
    if ((m = v.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/)) && MON[m[2].toLowerCase()]) return valid(+m[3], MON[m[2].toLowerCase()], +m[1]);
    return null;
  }
  function parseMoney(v) {
    v = String(v || '').trim(); if (!v) return 0;
    var neg = (v[0] === '(' && v[v.length - 1] === ')') || v[0] === '-' || /^\$?-/.test(v) || /-$/.test(v);
    var c = v.replace(/[^\d.]/g, ''); if (!c || isNaN(+c)) return 0;
    return neg ? -(+c) : +c;
  }
  function findCol(headers, key) {
    var low = headers.map(function (h) { return h.trim().toLowerCase(); });
    for (var i = 0; i < ALIASES[key].length; i++) { var j = low.indexOf(ALIASES[key][i]); if (j >= 0) return j; }
    return -1;
  }

  /* Returns {transactions, warnings, flipped, columns}. accountName: from the file name.
     expensesPositive: true/false/'auto' (auto flips when most amounts are positive). */
  function parseCSV(text, accountName, expensesPositive) {
    var rows = parseRows(text), warnings = [];
    if (!rows.length) return { transactions: [], warnings: ['The file is empty.'], flipped: false };
    var headers = rows[0], cols = {};
    Object.keys(ALIASES).forEach(function (k) { cols[k] = findCol(headers, k); });
    if (cols.date < 0 || cols.description < 0) {
      return { transactions: [], flipped: false, warnings: ['Could not find a date and a description column. Found: ' + headers.join(', ')] };
    }
    if (cols.amount < 0 && cols.debit < 0 && cols.credit < 0) {
      return { transactions: [], flipped: false, warnings: ['Could not find an amount column (or debit/credit columns). Found: ' + headers.join(', ')] };
    }
    var txns = [], bad = 0;
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i]; var get = function (k) { return cols[k] >= 0 ? (r[cols[k]] || '').trim() : ''; };
      if (!get('date')) continue;
      var d = parseDate(get('date'));
      if (!d) { bad++; continue; }
      var amount;
      if (cols.amount >= 0) amount = parseMoney(get('amount'));
      else amount = Math.abs(parseMoney(get('credit'))) - Math.abs(parseMoney(get('debit')));
      var desc = get('description').slice(0, 200) || '(no description)';
      var given = get('category');
      txns.push({ date: d, description: desc, amount: amount, category: E.categorize(desc, given),
        account: (get('account') || accountName || 'Account').slice(0, 60), merchant: E.normalizeMerchant(desc) });
    }
    var flipped = false;
    if (cols.amount >= 0) {
      var pos = txns.filter(function (t) { return t.amount > 0; }).length;
      var shouldFlip = expensesPositive === true || (expensesPositive === 'auto' && txns.length >= 5 && pos / txns.length > 0.7);
      if (shouldFlip) { txns.forEach(function (t) { t.amount = -t.amount; }); flipped = true; }
    }
    if (bad) warnings.push(bad + ' row(s) skipped because the date could not be read.');
    return { transactions: txns, warnings: warnings, flipped: flipped };
  }

  function txKey(t) { return t.date + '|' + t.description + '|' + t.amount.toFixed(2) + '|' + t.account; }

  /* Merge new transactions into existing, skipping exact duplicates (re-importing the same months). */
  function merge(existing, incoming) {
    var seen = new Map();
    existing.forEach(function (t) { var k = txKey(t); seen.set(k, (seen.get(k) || 0) + 1); });
    var added = 0, inBatch = new Map(), out = existing.slice();
    incoming.forEach(function (t) {
      var k = txKey(t), c = (inBatch.get(k) || 0) + 1; inBatch.set(k, c);
      if (c > (seen.get(k) || 0)) { out.push(t); added++; }
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return { transactions: out, added: added, skipped: incoming.length - added };
  }

  root.HearthCSV = { parseCSV: parseCSV, parseDate: parseDate, parseMoney: parseMoney, merge: merge, txKey: txKey };
})(typeof window !== 'undefined' ? window : globalThis);
