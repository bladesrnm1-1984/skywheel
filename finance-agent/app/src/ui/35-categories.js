/* Categories: the shared picker, creating your own categories, and the bill/merchant sheet. */
var CUSTOM_COLORS = ['#8b5cf6', '#ec4899', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#0ea5e9', '#6366f1', '#64748b', '#e11d48'];
var catCtx = null; // what a category choice applies to: { merchant } or { txKey, merchant }

function catGrid(current) {
  return '<div class="cat-grid">' + allCats().map(function (c) {
    return '<button class="cat-pick' + (c === current ? ' on' : '') + '" data-pickcat="' + esc(c) + '">' + catIcon(c, 30) + '<span>' + esc(c) + '</span>' +
      (MOVED_CATS[c] ? '<small>not spending</small>' : '') + '</button>';
  }).join('') + '<button class="cat-pick new" data-act="newcat">' + '<span class="cat-ico" style="--c:var(--mute);--s:30px">' + icon('plus') + '</span><span>New category</span></button></div>';
}

/* Apply a category choice to whatever the open sheet is about. */
function applyCategory(cat) {
  if (!catCtx) return;
  var m = catCtx.merchant, all = catCtx.txKey ? ($('#ruleAll') ? $('#ruleAll').checked : true) : true;
  if (all) {
    S.rules[m] = cat;
    // a merchant rule replaces one-off changes for that merchant
    S.txns.forEach(function (t) { if (t.merchant === m) delete S.overrides[txKey(t)]; });
  } else {
    S.overrides[catCtx.txKey] = cat;
  }
  closeSheet(); haptic('light');
  toast(all ? titleCase(m) + ' is now ' + cat + (MOVED_CATS[cat] ? ', not counted as spending' : '') : 'Changed to ' + cat);
  catCtx = null; changed();
}
ACT['pickcat'] = function (el) { applyCategory(el.dataset.pickcat); };

ACT['newcat'] = function () {
  var ctx = catCtx;
  openSheet('New category', '<form id="catForm" class="stack" novalidate>' +
    '<label class="field" for="cName">Name<input id="cName" maxlength="28" placeholder="Pets, Kids, Crypto…"></label>' +
    '<div class="field"><span>Color</span><div class="swatches" role="radiogroup" aria-label="Color">' + CUSTOM_COLORS.map(function (c, i) {
      return '<button type="button" class="swatch" role="radio" aria-checked="' + (i === 0) + '" aria-label="Color ' + (i + 1) + '" data-swatch="' + c + '" style="--c:' + c + '"></button>';
    }).join('') + '</div></div>' +
    '<p class="small mute" id="cErr" role="alert"></p><div class="btns"><button class="btn primary" type="submit">Create' + (ctx ? ' and use it' : '') + '</button></div></form>');
  catCtx = ctx; // openSheet doesn't touch it, but keep it explicit
  var color = CUSTOM_COLORS[0];
  $$('#catForm [data-swatch]').forEach(function (b) {
    b.addEventListener('click', function () { color = b.dataset.swatch; $$('#catForm [data-swatch]').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); });
  });
  $('#catForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#cName').value.replace(/\s+/g, ' ').trim();
    var clash = allCats().some(function (c) { return c.toLowerCase() === name.toLowerCase(); });
    if (!name) { $('#cErr').textContent = 'Give the category a name.'; return; }
    if (clash) { $('#cErr').textContent = 'You already have a category called ' + name + '.'; return; }
    S.customCats.push({ name: name, color: color });
    if (catCtx) applyCategory(name); else { closeSheet(); toast('Created ' + name); changed(); }
  });
};

ACT['delcat'] = function (el) {
  var name = el.dataset.name;
  S.customCats = S.customCats.filter(function (c) { return c.name !== name; });
  Object.keys(S.rules).forEach(function (m) { if (S.rules[m] === name) delete S.rules[m]; });
  Object.keys(S.overrides).forEach(function (k) { if (S.overrides[k] === name) delete S.overrides[k]; });
  delete S.budgets[name];
  toast('Removed ' + name + '. Its items went back to their usual category.'); changed();
};

/* The sheet for one merchant or bill: what it is, its category, whether it's a bill. */
function merchantSheet(merchant) {
  var A = analyse(), tx = A.t.filter(function (t) { return t.merchant === merchant; });
  if (!tx.length) return;
  var cat = tx[tx.length - 1].category, out = tx.filter(function (t) { return t.amount < 0; });
  var rec = A.recurring.filter(function (r) { return r.merchant === merchant; })[0] || (A.hiddenBills || []).filter(function (r) { return r.merchant === merchant; })[0];
  var hidden = !!S.notBills[merchant];
  var h = '<div class="tx-detail">' + catIcon(cat, 48) + '<div class="wrap"><div class="mute small">' + esc(cat) + (S.rules[merchant] ? ' · your rule' : '') + '</div>' +
    (rec ? '<div class="amount num" style="font-size:1.4rem">' + fmt(rec.latest_amount, true) + ' <span class="mute small">per ' + CAD[rec.cadence] + '</span></div>' : '') +
    '<div class="mute small">' + plural(out.length, 'charge') + ' · ' + fmt(out.reduce(function (a, t) { return a - t.amount; }, 0), true) + ' total</div></div></div>';
  h += '<h4>Category for every ' + esc(titleCase(merchant)) + ' charge</h4>' + catGrid(cat);
  h += '<p class="mute small">Transfers and Savings & Investing are money you moved, so they don\'t count as spending or bills.</p>';
  if (rec || hidden) h += '<div class="btns"><button class="btn" data-act="notbill" data-merchant="' + esc(merchant) + '">' + (hidden ? 'Show as a bill again' : 'This isn\'t a bill') + '</button>' +
    '<button class="btn ghost" data-act="see-tx" data-merchant="' + esc(merchant) + '">See transactions</button></div>';
  else h += '<div class="btns"><button class="btn ghost" data-act="see-tx" data-merchant="' + esc(merchant) + '">See transactions</button></div>';
  if (S.rules[merchant]) h += '<button class="btn ghost" data-act="rule-del-sheet" data-merchant="' + esc(merchant) + '">Go back to the original category</button>';
  openSheet(titleCase(merchant), h);
  catCtx = { merchant: merchant };
}
ACT['merchant'] = function (el) { merchantSheet(el.dataset.merchantOpen || el.dataset.merchant); };
ACT['notbill'] = function (el) {
  var m = el.dataset.merchant;
  if (S.notBills[m]) { delete S.notBills[m]; toast(titleCase(m) + ' is a bill again'); }
  else { S.notBills[m] = true; toast(titleCase(m) + ' won\'t be counted as a bill'); }
  closeSheet(); haptic('light'); changed();
};
ACT['see-tx'] = function (el) { closeSheet(); txQuery = el.dataset.merchant.toLowerCase(); txCat = ''; go('spending', 'transactions'); };
ACT['rule-del-sheet'] = function (el) { delete S.rules[el.dataset.merchant]; closeSheet(); toast('Back to the original category'); changed(); };

/* Sort helper for lists of bills: by date, amount, name or category. */
function sortBills(list, how, dateKey) {
  var f = {
    amount: function (a, b) { return (b.amount != null ? b.amount : b.latest_amount) - (a.amount != null ? a.amount : a.latest_amount); },
    name: function (a, b) { return a.merchant < b.merchant ? -1 : a.merchant > b.merchant ? 1 : 0; },
    category: function (a, b) { return a.category < b.category ? -1 : a.category > b.category ? 1 : f.amount(a, b); },
    date: function (a, b) { return a[dateKey] < b[dateKey] ? -1 : a[dateKey] > b[dateKey] ? 1 : 0; }
  };
  return list.slice().sort(f[how] || f.date);
}
function sortChips(key, opts, cur) {
  return '<div class="sortbar" role="group" aria-label="Sort"><span class="mute small">Sort</span>' + opts.map(function (o) {
    return '<button class="chip sm" data-sort="' + key + ':' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + '</button>';
  }).join('') + '</div>';
}
