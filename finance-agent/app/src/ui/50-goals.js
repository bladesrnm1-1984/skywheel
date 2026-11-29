/* Goals: debt payoff, savings goals, net worth. */
var extra = {};
var GOAL_COLORS = ['#10b981', '#0ea5e9', '#a855f7', '#f97316', '#ec4899', '#eab308'];

function viewGoals() {
  if (!S.txns.length && !S.goals.length && !S.assets.length) return emptyData();
  var sub = subOf('goals', 'savings');
  var h = sampleBanner() + segs('goals', [['savings', 'Savings'], ['debt', 'Debt'], ['networth', 'Net worth']]);
  if (sub === 'debt') return h + (S.txns.length ? viewDebt() : emptyData());
  if (sub === 'networth') return h + viewNetWorth();
  return h + viewSavings();
}

// ------------------------------------------------------------------ savings goals
function viewSavings() {
  var asOf = S.txns.length ? S.txns[S.txns.length - 1].date : null, h = '';
  var totSaved = S.goals.reduce(function (a, g) { return a + (+g.saved || 0); }, 0), totTarget = S.goals.reduce(function (a, g) { return a + (+g.target || 0); }, 0);
  var monthly = S.goals.reduce(function (a, g) { return a + (IN.goalMath(g, asOf).monthly || 0); }, 0);
  h += '<div class="hero hero-goals"><div class="hero-grid"><div class="wrap"><div class="eyebrow">Saved toward your goals</div><div class="big">' + countUp(totSaved) + '</div><p class="sub">' +
    (S.goals.length ? 'of ' + fmt(totTarget) + '. ' + (monthly ? 'Put aside <b>' + fmt(monthly) + ' a month</b> to stay on track.' : '') : 'Set a goal and Hearth works out what to put aside each month.') + '</p></div>' +
    ring(totTarget ? totSaved / totTarget : 0, { size: 96, track: 'rgba(255,255,255,.2)', color: '#fff' }) + '</div></div>';
  h += S.goals.map(function (g, i) {
    var m = IN.goalMath(g, asOf), col = g.color || GOAL_COLORS[i % GOAL_COLORS.length];
    return '<article class="card goal" data-goal="' + esc(g.id) + '"><div class="row">' + ring(m.pct, { size: 64, stroke: 8, color: col, label: Math.round(m.pct * 100) + '%' }) +
      '<div class="wrap" style="flex:1"><h3>' + esc(g.name) + '</h3><div class="num"><b>' + fmt(g.saved) + '</b> <span class="mute">of ' + fmt(g.target) + '</span></div>' +
      '<div class="mute small">' + (m.left <= 0 ? 'Goal reached. Nice work.' : (g.date ? 'By ' + monthName(g.date) + ' · ' + fmt(m.monthly) + '/mo for ' + plural(m.months, 'month') : fmt(m.left) + ' to go')) + '</div></div></div>' +
      '<div class="btns"><button class="btn sm ember" data-act="goal-add">' + icon('plus', 16) + ' Add money</button><button class="btn sm ghost" data-act="goal-edit">Edit</button></div></article>';
  }).join('');
  h += '<button class="btn primary" data-act="goal-new" style="justify-self:start">' + icon('plus', 16) + ' New goal</button>';
  if (S.goals.length) h += '<p class="mute small">Goal saving is included in your safe-to-spend on Home.</p>';
  return h;
}
function goalById(el) { var id = el.closest('[data-goal]').dataset.goal; return S.goals.filter(function (g) { return g.id === id; })[0]; }
function goalForm(g) {
  var isNew = !g; g = g || { name: '', target: '', saved: 0, date: '' };
  openSheet(isNew ? 'New goal' : 'Edit goal', '<form id="goalForm" class="stack" novalidate>' +
    '<label class="field" for="gName">Name<input id="gName" value="' + esc(g.name) + '" placeholder="Emergency fund"></label>' +
    '<div class="grid2"><label class="field" for="gTarget">Target ($)<input id="gTarget" inputmode="decimal" value="' + esc(g.target) + '"></label><label class="field" for="gSaved">Saved so far ($)<input id="gSaved" inputmode="decimal" value="' + esc(g.saved) + '"></label></div>' +
    '<label class="field" for="gDate">Reach it by (optional)<input id="gDate" type="month" value="' + esc(g.date || '') + '"></label>' +
    '<p class="small mute" id="gErr" role="alert"></p><div class="btns"><button class="btn primary" type="submit">Save</button>' + (isNew ? '' : '<button class="btn danger" type="button" data-act="goal-del" data-id="' + esc(g.id) + '">Delete goal</button>') + '</div></form>');
  $('#goalForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#gName').value.trim().slice(0, 50), target = +$('#gTarget').value.replace(/[$,\s]/g, ''), saved = +($('#gSaved').value.replace(/[$,\s]/g, '') || 0), date = $('#gDate').value;
    var err = !name ? 'Give the goal a name.' : !(target > 0) ? 'Enter a target above $0.' : isNaN(saved) || saved < 0 ? 'Saved so far must be $0 or more.' : date && !/^\d{4}-\d{2}$/.test(date) ? 'Pick a month.' : '';
    if (err) { $('#gErr').textContent = err; return; }
    if (isNew) S.goals.push({ id: uid(), name: name, target: target, saved: saved, date: date, color: GOAL_COLORS[S.goals.length % GOAL_COLORS.length] });
    else Object.assign(g, { name: name, target: target, saved: saved, date: date });
    closeSheet(); haptic('success'); toast('Goal saved'); changed();
  });
}
ACT['goal-new'] = function () { goalForm(null); };
ACT['goal-edit'] = function (el) { goalForm(goalById(el)); };
ACT['goal-del'] = function (el) { S.goals = S.goals.filter(function (g) { return g.id !== el.dataset.id; }); closeSheet(); toast('Goal deleted'); changed(); };
ACT['goal-add'] = function (el) {
  var g = goalById(el);
  openSheet('Add to ' + g.name, '<form id="addForm" class="stack" novalidate><label class="field" for="addAmt">Amount ($)<input id="addAmt" inputmode="decimal" placeholder="50"></label>' +
    '<div class="chips">' + [25, 50, 100, 250].map(function (v) { return '<button type="button" class="chip" data-quick="' + v + '">+' + fmt(v) + '</button>'; }).join('') + '</div>' +
    '<p class="small mute">Record money you moved to savings. Use a negative amount to take money out.</p><div class="btns"><button class="btn ember" type="submit">Add</button></div></form>');
  $$('#addForm [data-quick]').forEach(function (b) { b.addEventListener('click', function () { $('#addAmt').value = b.dataset.quick; }); });
  $('#addForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = +$('#addAmt').value.replace(/[$,\s]/g, '');
    if (!v || isNaN(v)) { toast('Enter an amount.'); return; }
    var before = IN.goalMath(g).pct;
    g.saved = Math.max(0, Math.round(((+g.saved || 0) + v) * 100) / 100);
    closeSheet(); haptic('success');
    toast(IN.goalMath(g).pct >= 1 && before < 1 ? 'You reached ' + g.name + '!' : fmt(v) + ' added to ' + g.name);
    if (IN.goalMath(g).pct >= 1 && before < 1) celebrate();
    changed();
  });
};
function celebrate() {
  if (REDUCED) return;
  var box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  for (var i = 0; i < 40; i++) { var s = document.createElement('i'); s.style.left = Math.random() * 100 + '%'; s.style.background = GOAL_COLORS[i % GOAL_COLORS.length]; s.style.animationDelay = Math.random() * 0.4 + 's'; box.appendChild(s); }
  document.body.appendChild(box); setTimeout(function () { box.remove(); }, 2200);
}

// ------------------------------------------------------------------ net worth
var ASSET_KINDS = ['Cash', 'Investments', 'Retirement', 'Property', 'Vehicle', 'Other asset', 'Loan or debt (not tracked in Debt)'];
function netNow() { return IN.netWorth(S.assets, S.cfg.debts); }
function snapshotNet() { S.netHistory[new Date().toISOString().slice(0, 7)] = netNow().net; }
function viewNetWorth() {
  var nw = netNow(), h = '';
  h += '<div class="hero hero-net"><div class="eyebrow">Net worth</div><div class="big">' + countUp(nw.net) + '</div><p class="sub">What you own minus what you owe.</p>' +
    '<div class="hero-stats"><div class="hero-stat"><b class="num">' + fmt(nw.assets) + '</b>assets</div><div class="hero-stat"><b class="num">' + fmt(nw.liabilities) + '</b>debts</div></div></div>';
  var pts = Object.assign({}, S.netHistory); pts[new Date().toISOString().slice(0, 7)] = nw.net; // always end at today's value
  var hist = Object.keys(pts).sort().map(function (m) { return { label: monthName(m, true), value: pts[m] }; });
  if (hist.length >= 2) h += '<div class="card"><h3>Over time</h3>' + lineChart(hist, { color: nw.net >= 0 ? 'var(--mint)' : 'var(--accent)', label: 'Net worth over time' }) + '<p class="mute small">Hearth saves one point a month when you update your numbers.</p></div>';
  var assets = S.assets.filter(function (a) { return !a.liability; }), liabs = S.assets.filter(function (a) { return a.liability; });
  function row(a) { return '<button class="tx-row" data-asset="' + esc(a.id) + '"><span class="ico ' + (a.liability ? 'bad' : 'mint') + '">' + icon(a.liability ? 'debt' : a.kind === 'Cash' ? 'piggy' : 'scale') + '</span><span class="wrap"><b>' + esc(a.name) + '</b><span class="mute small">' + esc(a.kind) + '</span></span><span class="amount num">' + fmt(a.value) + '</span></button>'; }
  h += '<div class="card"><div class="row between"><h3>What you own</h3><span class="num mute">' + fmt(nw.assets) + '</span></div><div class="list">' + (assets.map(row).join('') || '<p class="mute small">Add your accounts, savings, investments, home or car.</p>') + '</div></div>';
  h += '<div class="card"><div class="row between"><h3>What you owe</h3><span class="num mute">' + fmt(nw.liabilities) + '</span></div><div class="list">' +
    S.cfg.debts.map(function (d) { return '<button class="tx-row" data-go="goals:debt"><span class="ico bad">' + icon('debt') + '</span><span class="wrap"><b>' + esc(d.name) + '</b><span class="mute small">from Debt</span></span><span class="amount num">' + fmt(d.balance || 0) + '</span></button>'; }).join('') +
    liabs.map(row).join('') + (!S.cfg.debts.length && !liabs.length ? '<p class="mute small">No debts added.</p>' : '') + '</div></div>';
  h += '<button class="btn primary" data-act="asset-new" style="justify-self:start">' + icon('plus', 16) + ' Add an account or item</button>';
  return h;
}
function assetForm(a) {
  var isNew = !a; a = a || { name: '', kind: 'Cash', value: '' };
  openSheet(isNew ? 'Add to net worth' : 'Edit', '<form id="assetForm" class="stack" novalidate>' +
    '<label class="field" for="aName">Name<input id="aName" value="' + esc(a.name) + '" placeholder="Savings account"></label>' +
    '<label class="field" for="aKind">Type<select id="aKind">' + ASSET_KINDS.map(function (k) { return '<option' + ((a.liability ? ASSET_KINDS[6] : a.kind) === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
    '<label class="field" for="aValue">Value today ($)<input id="aValue" inputmode="decimal" value="' + esc(a.value) + '"></label>' +
    '<p class="small mute" id="aErr" role="alert"></p><div class="btns"><button class="btn primary" type="submit">Save</button>' + (isNew ? '' : '<button class="btn danger" type="button" data-act="asset-del" data-id="' + esc(a.id) + '">Remove</button>') + '</div></form>');
  $('#assetForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#aName').value.trim().slice(0, 50), kind = $('#aKind').value, v = +$('#aValue').value.replace(/[$,\s]/g, '');
    if (!name) { $('#aErr').textContent = 'Give it a name.'; return; }
    if (isNaN(v) || v < 0 || $('#aValue').value.trim() === '') { $('#aErr').textContent = 'Enter a value of $0 or more.'; return; }
    var liability = kind === ASSET_KINDS[6];
    var rec = { name: name, kind: liability ? 'Debt' : kind, value: v, liability: liability };
    if (isNew) S.assets.push(Object.assign({ id: uid() }, rec)); else Object.assign(a, rec);
    snapshotNet(); closeSheet(); toast('Saved'); changed();
  });
}
ACT['asset-new'] = function () { assetForm(null); };
ACT['asset-del'] = function (el) { S.assets = S.assets.filter(function (a) { return a.id !== el.dataset.id; }); snapshotNet(); closeSheet(); toast('Removed'); changed(); };

// ------------------------------------------------------------------ debt
function debtCard(d, i) {
  var lvl = S.settings.level, ex = extra[d.name] || 0, h = '<article class="card stack" data-debt="' + i + '">';
  h += '<div class="row between wrapit"><div class="row wrap">' + catIcon('Debt Payments', 40) + '<div class="wrap"><h3>' + esc(d.name) + '</h3><span class="mute small">' + esc(d.kind || 'Debt') + (d.apr != null ? ' · ' + d.apr + '% APR' : '') + '</span></div></div>' +
    '<div class="right"><div class="amount num">' + (d.balance ? fmt(d.balance) : '–') + '</div><div class="mute small">balance</div></div></div>';
  h += '<div class="kpis"><div class="kpi"><b>' + fmt(d.average_monthly_payment) + '</b><span>avg payment / mo</span></div>' +
    '<div class="kpi"><b>' + (d.balance && d.apr != null ? years(d.payoff_months_at_current_pace) : '–') + '</b><span>to pay off</span></div>' +
    '<div class="kpi"><b>' + (d.estimated_monthly_interest != null ? fmt(d.estimated_monthly_interest) : '–') + '</b><span>interest / mo</span></div></div>';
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
  h += '<div class="btns"><button class="btn sm" data-act="edit-debt">Edit</button>' + (d.flags.length ? '<button class="btn sm ghost" data-act="debt-info" data-flag="' + d.flags[0] + '">Go deeper</button>' : '') + '</div></article>';
  return h;
}
function viewDebt() {
  var A = analyse(), D = A.debts, h = '';
  var interest = D.debts.reduce(function (a, d) { return a + (d.estimated_monthly_interest || 0); }, 0);
  h += '<div class="hero hero-debt"><div class="eyebrow">Debt</div><div class="big">' + countUp(D.total_known_balance) + '</div><p class="sub">' +
    (D.debts.length ? 'owed across ' + plural(D.debts.length, 'debt') + '. About <b>' + fmt(interest) + ' a month</b> goes to interest.' : 'Add your loans and cards to see a payoff plan.') + '</p>' +
    '<div class="hero-stats"><div class="hero-stat"><b class="num">' + fmt(D.total_paid_toward_debt) + '</b>paid in your data</div><div class="hero-stat"><b class="num">' + fmt(D.interest_and_fees_total) + '</b>fees charged</div></div></div>';
  h += D.debts.map(debtCard).join('');
  if (D.debts.length > 1 && D.avalanche_order.length > 1) {
    h += '<div class="card stack"><div class="row between"><h3>Which to pay first</h3><button class="btn sm ghost" data-act="debt-info" data-flag="strategy">Go deeper</button></div>' +
      '<div class="grid2 collapse"><div class="kpi"><span>Saves the most interest</span><b style="font-size:.95rem">' + D.avalanche_order.map(esc).join(' → ') + '</b></div>' +
      '<div class="kpi"><span>Clears whole debts soonest</span><b style="font-size:.95rem">' + D.snowball_order.map(esc).join(' → ') + '</b></div></div></div>';
  }
  if (D.unconfigured_debt_payments.length) {
    h += '<div class="card"><h3>Payments that look like debt</h3><p class="mute small">Track one to see missed months and a payoff plan.</p><div class="list">' + D.unconfigured_debt_payments.map(function (o) {
      return '<div class="tx"><span class="wrap"><b>' + esc(titleCase(o.merchant)) + '</b><br><span class="mute small">' + plural(o.payments, 'payment') + ' · ' + fmt(o.total_paid) + ' total</span></span><button class="btn sm" data-act="track" data-merchant="' + esc(o.merchant) + '">Track</button></div>';
    }).join('') + '</div></div>';
  }
  h += '<button class="btn primary" data-act="add-debt" style="justify-self:start">' + icon('plus', 16) + ' Add a debt</button>';
  return h;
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
    snapshotNet(); closeSheet(); haptic('success'); toast('Saved ' + name); changed();
  });
}
ACT['add-debt'] = function () { debtForm(null); };
ACT['track'] = function (el) { debtForm(null, { name: titleCase(el.dataset.merchant), kind: 'Other', match: [el.dataset.merchant.toLowerCase()] }); };
ACT['edit-debt'] = function (el) { debtForm(+el.closest('[data-debt]').dataset.debt); };
ACT['remove-debt'] = function (el) { S.cfg.debts.splice(+el.dataset.i, 1); snapshotNet(); closeSheet(); toast('Removed'); changed(); };
ACT['debt-info'] = function (el) { var c = T.debt[el.dataset.flag] || T.debt.missed; openSheet(c.title, explain(c)); };
