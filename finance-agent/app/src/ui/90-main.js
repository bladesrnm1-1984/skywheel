/* Main: tabs, routing, rendering, events, number animation, native bridge. */
var TABS = [['home', 'Home', 'home'], ['spending', 'Spending', 'spending'], ['bills', 'Bills', 'bills'], ['goals', 'Goals', 'goals'], ['more', 'More', 'more']];
var VIEWS = { home: viewHome, spending: viewSpending, bills: viewBills, goals: viewGoals, more: viewMore };
// Old links and the v1 tabs still land in the right place.
var ALIASES = { subs: 'bills:subs', debt: 'goals:debt', unusual: 'spending:unusual', budgets: 'spending:budgets', calendar: 'bills:calendar', networth: 'goals:networth' };
var current = 'home', lastRendered = null;

function pushNative() {
  if (!NATIVE) return;
  try {
    var A = analyse(), up = upcoming(30, 120).map(function (r) { return { date: r.next_expected, title: titleCase(r.merchant), amount: r.latest_amount }; });
    NATIVE.scheduleAlerts && NATIVE.scheduleAlerts(JSON.stringify(S.settings.alerts ? up : []));
    var p = A.plan || {};
    NATIVE.setWidget && NATIVE.setWidget(JSON.stringify({ monthly: A.subs.active_monthly_cost, review: reviewList().length,
      left: p.nextMode ? p.everyday : p.left, perDay: p.perDay, label: p.nextMode ? 'Everyday money for ' + monthOnly(p.month || '2000-01') : 'Left to spend this month',
      next: up.slice(0, 3) }));
  } catch (e) { /* bridge is optional */ }
}

function applyTheme() {
  var t = S.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
  document.body.classList.remove('lvl-1', 'lvl-2', 'lvl-3'); document.body.classList.add('lvl-' + S.settings.level);
  $('#levelBtn').innerHTML = icon('spark') + ['', 'Beginner', 'Intermediate', 'Advanced'][S.settings.level];
}

function animateNumbers(root) {
  if (REDUCED) return;
  $$('[data-count]', root).forEach(function (el) {
    var to = +el.dataset.count, cents = !!el.dataset.cents, t0 = performance.now(), dur = 700;
    if (!isFinite(to) || Math.abs(to) < 1) return;
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(to * e, cents);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  });
}

function render() {
  applyTheme();
  var badges = {};
  if (S.txns.length) {
    var A = analyse();
    badges.bills = reviewList().length + A.stillCharging.length;
    badges.spending = unusualItems().length + A.budget.items.filter(function (b) { return b.status === 'over'; }).length;
  }
  $('#tabs').innerHTML = TABS.map(function (t) {
    return '<button class="tab" role="tab" id="tab-' + t[0] + '" aria-controls="view-' + t[0] + '" aria-selected="' + (current === t[0]) + '" data-tab="' + t[0] + '">' + '<span class="tab-ico">' + icon(t[2]) + '</span>' + t[1] + (badges[t[0]] ? '<span class="badge">' + badges[t[0]] + '</span>' : '') + '</button>';
  }).join('');
  $$('.view').forEach(function (v) { v.hidden = v.dataset.view !== current; });
  var view = $('#view-' + current), key = current + ':' + (S.settings.sub[current] || '');
  try { view.innerHTML = VIEWS[current](); } catch (e) { view.innerHTML = '<div class="card"><h3>Something went wrong</h3><p class="small mute">' + esc(e.message) + '</p></div>'; if (window.console) console.error(e); }
  if (key !== lastRendered) { view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); animateNumbers(view); }
  lastRendered = key;
}

function go(target, sub) {
  target = ALIASES[target] || target;
  if (target.indexOf(':') > 0) { sub = target.split(':')[1]; target = target.split(':')[0]; }
  if (!VIEWS[target]) target = 'home';
  if (sub) S.settings.sub[target] = sub;
  if (current !== target || sub) { current = target; window.scrollTo(0, 0); }
  if (location.hash !== '#' + target) try { history.replaceState(null, '', '#' + target); } catch (e) { location.hash = target; }
  if (sub) save();
  render();
}

// ------------------------------------------------------------------ events
document.addEventListener('click', function (e) {
  if (e.target === $('#scrim')) return closeSheet();
  var el = e.target.closest('[data-act],[data-tab],[data-go],[data-sub],[data-filter],[data-level],[data-theme-set],[data-alerts],[data-tx],[data-asset],[data-calday],[data-cal],[data-month-pick],[data-cat-pick],[data-pickcat],[data-merchant-open],[data-sort],[data-seg]');
  if (!el || el.disabled) return;
  var d = el.dataset;
  if (d.act) { if (ACT[d.act]) ACT[d.act](el, e); return; }
  if (d.tab && el.classList.contains('tab')) { haptic('light'); return go(d.tab); }
  if (d.go) return go(d.go);
  if (d.sub) { var p = d.sub.split(':'); S.settings.sub[p[0]] = p[1]; haptic('light'); save(); window.scrollTo(0, 0); return render(); }
  if (d.filter) { subFilter = d.filter; return render(); }
  if (d.level) { S.settings.level = +d.level; return changed(); }
  if (d.themeSet) { S.settings.theme = d.themeSet; return changed(); }
  if (d.alerts) { S.settings.alerts = d.alerts === '1'; toast(S.settings.alerts ? 'Reminders on' : 'Reminders off'); return changed(); }
  if (d.tx) return txSheet(d.tx);
  if (d.asset) return assetForm(S.assets.filter(function (a) { return a.id === d.asset; })[0]);
  if (d.calday) return ACT.calday(el);
  if (d.cal) { calMonth = IN.addMonths(calMonth || defaultCalMonth(), +d.cal); haptic('light'); return render(); }
  if (d.monthPick) { spendMonth = d.monthPick; donutActive = null; return render(); }
  if (d.catPick || d.seg) { var c = d.catPick || d.seg; donutActive = donutActive === c ? null : c; haptic('light'); return render(); }
  if (d.pickcat) return ACT.pickcat(el);
  if (d.merchantOpen) return merchantSheet(d.merchantOpen);
  if (d.sort) { var q = d.sort.split(':'); S.settings.sort[q[0]] = q[1]; haptic('light'); save(); return render(); }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { if (!$('#story').hidden) return ACT['story-close'](); if (!$('#scrim').hidden) closeSheet(); }
  if (!$('#story').hidden && (e.key === 'ArrowRight' || e.key === ' ')) { e.preventDefault(); ACT['story-next'](); }
  if (!$('#story').hidden && e.key === 'ArrowLeft') ACT['story-prev']();
  if (e.key === 'Enter' && e.target.matches && e.target.matches('circle[data-seg], [role="button"][data-merchant-open]')) e.target.click();
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.extra) {
    extra[t.dataset.extra] = +t.value;
    var y = window.scrollY, focusId = t.id; render(); window.scrollTo(0, y); var n = document.getElementById(focusId); n && n.focus();
  }
  if (t.id === 'sens') { S.settings.sensitivity = +t.value; var y2 = window.scrollY; R = null; save(); render(); window.scrollTo(0, y2); var s2 = $('#sens'); s2 && s2.focus(); }
  if (t.id === 'txSearch') {
    txQuery = t.value; txLimit = 80; var pos = t.selectionStart; render();
    var n2 = $('#txSearch'); if (n2) { n2.focus(); try { n2.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } }
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.id === 'known') { S.cfg.known_subscriptions = t.value.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean); toast('Saved'); changed(); }
  if (t.id === 'threshold') { var v = +t.value.replace(/[$,\s]/g, ''); if (v > 0) { S.cfg.large_purchase_threshold = v; toast('Saved'); changed(); } else toast('Enter an amount above 0.'); }
  if (t.id === 'billA' || t.id === 'billB') { S.bills = { a: $('#billA').value, b: $('#billB').value }; if (S.bills.a >= S.bills.b) toast('Pick an earlier month on the left for a clearer comparison.'); changed(); }
  if (t.id === 'txCat') { txCat = t.value; txLimit = 80; render(); }
  if (t.id === 'fileInput') { importFiles(t.files); t.value = ''; }
  if (t.id === 'backupInput' && t.files[0]) { t.files[0].text().then(function (txt) { if (!$('#restoreText')) ACT.restore(); $('#restoreText').value = txt.trim(); t.value = ''; }); }
});
['dragenter', 'dragover'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); var d = $('#drop'); d && d.classList.add('over'); } }); });
document.addEventListener('dragleave', function () { var d = $('#drop'); d && d.classList.remove('over'); });
document.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); importFiles(e.dataTransfer.files); } });
window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (h && h !== current && (VIEWS[h] || ALIASES[h])) go(h); });
// Swipe left/right in the story.
(function () {
  var x0 = null;
  document.addEventListener('touchstart', function (e) { if (!$('#story').hidden) x0 = e.touches[0].clientX; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (x0 == null || $('#story').hidden) return;
    var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) { e.preventDefault(); (dx < 0 ? ACT['story-next'] : ACT['story-prev'])(); }
  });
})();
$('#levelBtn').addEventListener('click', function () { S.settings.level = S.settings.level % 3 + 1; haptic('light'); toast(['', 'Beginner: plain words, top items', 'Intermediate: more detail', 'Advanced: every number'][S.settings.level]); changed(); });

// For the native shells.
window.HearthApp = {
  importText: function (name, text) { importTexts([{ name: name, text: text }]); },
  go: go, toast: toast,
  // Android back button: close the story or a sheet, else return to Home; false lets the app close.
  back: function () {
    if (!$('#story').hidden) { ACT['story-close'](); return true; }
    if (!$('#scrim').hidden) { closeSheet(); return true; }
    if (current !== 'home') { go('home'); return true; }
    return false;
  }
};

var start = location.hash.slice(1);
current = VIEWS[start] ? start : 'home';
if (ALIASES[start]) go(start); else render();
save(); // writes migrated or first-run state back
