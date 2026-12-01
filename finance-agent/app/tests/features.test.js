const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { open, importCSV, tab, state, closeBrowser, FILE } = require('./helpers');

after(closeBrowser);
const sub = (p, t, s) => p.click(`[data-sub="${t}:${s}"]`);

test('first run: sample data, safe to spend, insight, review card', async () => {
  const p = await open();
  assert.match(await p.textContent('.banner'), /Sample data/);
  assert.match(await p.textContent('.hero-home'), /Everyday money for November/);
  assert.match(await p.textContent('.hero-home'), /\$2,759/);
  assert.match(await p.textContent('.insight'), /Today's insight/);
  assert.match(await p.textContent('.review-card'), /Your October in review/);
  assert.match(await p.textContent('#view-home'), /Possible duplicate charge/);
  assert.ok(await p.locator('.up-card').count() >= 5, 'coming-up strip');
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('month in review: story steps through and is remembered', async () => {
  const p = await open();
  await p.click('.review-card');
  assert.equal(await p.isVisible('#story'), true);
  assert.match(await p.textContent('.story-body'), /\$7,945/);
  for (let i = 0; i < 5; i++) await p.click('[data-act="story-next"]');
  assert.match(await p.textContent('.story-body'), /You kept/);
  await p.click('.story-hint [data-act="story-close"]');
  assert.equal(await p.isHidden('#story'), true);
  assert.equal((await state(p)).reviewSeen, '2026-10');
  assert.equal(await p.locator('#view-home .review-card').count(), 0);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('spending overview: donut, month picker, cash flow', async () => {
  const p = await open({ hash: 'spending' });
  assert.match(await p.textContent('.donut'), /\$7,945/);
  await p.click('[data-cat-pick="Shopping"]');
  assert.match(await p.textContent('.donut'), /\$2,050/);
  await p.click('[data-month-pick="2026-09"]');
  assert.match(await p.textContent('#view-spending'), /Cash flow · September/);
  assert.ok(await p.locator('.sankey .band').count() >= 5);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('budgets: suggest, statuses, edit', async () => {
  const p = await open({ hash: 'budgets' });
  await p.click('[data-act="budget-suggest"]');
  const s = await state(p);
  assert.equal(s.budgets.Dining, 310);
  assert.ok(!('Housing' in s.budgets) && !('Insurance' in s.budgets), 'fixed bills get no budget');
  assert.match(await p.textContent('#view-spending'), /Shopping[\s\S]*Over/);
  await p.click('[data-act="budget-edit"]');
  await p.fill('#budgetForm input[data-cat="Dining"]', '500');
  await p.fill('#budgetForm input[data-cat="Fitness"]', '');
  await p.click('#budgetForm button[type="submit"]');
  const s2 = await state(p);
  assert.equal(s2.budgets.Dining, 500);
  assert.ok(!('Fitness' in s2.budgets));
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('transactions: search, recategorize with a rule, undo', async () => {
  const p = await open({ hash: 'spending' });
  await sub(p, 'spending', 'transactions');
  await p.fill('#txSearch', 'netflix');
  assert.equal(await p.locator('.tx-row').count(), 6);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'txSearch', 'typing keeps focus');
  await p.locator('.tx-row').first().click();
  await p.click('[data-pickcat="Shopping"]');
  let s = await state(p);
  assert.equal(s.rules.NETFLIX, 'Shopping');
  assert.match(await p.textContent('#view-spending'), /always Shopping/);
  await p.locator('.tx-row').first().click();
  await p.click('[data-act="tx-reset"]');
  s = await state(p);
  assert.ok(!s.rules.NETFLIX);
  // one-off change
  await p.locator('.tx-row').first().click();
  await p.uncheck('#ruleAll');
  await p.click('[data-pickcat="Gaming"]');
  s = await state(p);
  assert.equal(Object.values(s.overrides).filter(c => c === 'Gaming').length, 1);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('subscriptions: cancel, keep, undo, and it persists', async () => {
  const p = await open({ hash: 'subs' });
  const reviewBefore = await p.locator('#view-bills article').count();
  assert.ok(reviewBefore >= 5, 'expected review items, got ' + reviewBefore);
  await p.locator('article[data-merchant="PEACOCK TV"] [data-act="cancel"]').click();
  assert.equal(await p.locator('#view-bills article').count(), reviewBefore - 1);
  await p.click('[data-filter="cancel"]');
  assert.match(await p.textContent('#view-bills'), /Cancelling\. \$96 a year back/);
  await p.reload();
  assert.match(await p.textContent('.hero-subs'), /cutting \$96\/yr/);
  await p.click('[data-filter="cancel"]');
  await p.locator('article[data-merchant="PEACOCK TV"] [data-act="undo"]').click();
  assert.equal(await p.locator('#view-bills article').count(), 0);
  await p.click('[data-filter="review"]');
  await p.locator('article[data-merchant="CALM APP"] [data-act="keep"]').click();
  assert.equal((await state(p)).decisions['CALM APP'].state, 'keep');
  await p.click('[data-filter="keep"]');
  await p.locator('article[data-merchant="CALM APP"] [data-act="details"]').click();
  assert.match(await p.textContent('#sheet'), /Charges \(6\)/);
  await p.keyboard.press('Escape');
  assert.equal(await p.isHidden('#scrim'), true);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('bill calendar: month navigation and day details', async () => {
  const p = await open({ hash: 'bills' });
  assert.match(await p.textContent('.hero-bills'), /November 2026/);
  await p.click('[data-calday="2026-11-01"]');
  assert.match(await p.textContent('#sheet'), /Oak Ridge Apartments[\s\S]*\$1,850/);
  await p.keyboard.press('Escape');
  await p.click('[data-cal="-1"]');
  assert.match(await p.textContent('.hero-bills'), /October 2026/);
  assert.match(await p.textContent('#view-bills'), /paid/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('bills: month comparison and picker', async () => {
  const p = await open({ hash: 'bills' });
  await sub(p, 'bills', 'compare');
  assert.match(await p.textContent('#view-bills'), /City Electric Co/);
  assert.match(await p.textContent('#view-bills'), /\+\$111\.54/);
  await p.selectOption('#billA', '2026-06');
  await p.selectOption('#billB', '2026-07');
  assert.match(await p.textContent('#view-bills'), /Spotify[\s\S]*New/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('unusual: dismiss hides an item and updates the count', async () => {
  const p = await open({ hash: 'unusual' });
  const before = await p.locator('#view-spending article').count();
  assert.equal(+(await p.textContent('[data-sub="spending:unusual"] .dot-badge')), before);
  await p.locator('#view-spending article').first().locator('[data-act="dismiss"]').click();
  assert.equal(await p.locator('#view-spending article').count(), before - 1);
  await p.locator('#view-spending article').first().locator('[data-act="unusual-info"]').click();
  assert.match(await p.textContent('#sheet'), /What to do/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('debt: slider shows savings, form validates and saves', async () => {
  const p = await open({ hash: 'debt' });
  assert.match(await p.textContent('#view-goals'), /No payment found in 1 month\(s\): Aug 2026/);
  await p.locator('#ex-0').fill('200');
  assert.match(await p.textContent('[data-extra-out="0"]'), /sooner.*saving \$[\d,]+ in interest/);
  await p.click('[data-act="add-debt"]');
  await p.fill('#dName', 'Dentist plan');
  await p.fill('#dApr', '300');
  await p.click('#debtForm button[type="submit"]');
  assert.match(await p.textContent('#dErr'), /too high/);
  await p.fill('#dApr', '0'); await p.fill('#dBal', '$1,200'); await p.fill('#dMin', '100');
  await p.click('#debtForm button[type="submit"]');
  const d = (await state(p)).cfg.debts.find(x => x.name === 'Dentist plan');
  assert.equal(d.balance, 1200);
  await p.locator('#view-goals article').last().locator('[data-act="edit-debt"]').click();
  await p.click('[data-act="remove-debt"]');
  assert.equal((await state(p)).cfg.debts.length, 3);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('savings goals: validate, create, add money to completion', async () => {
  const p = await open({ hash: 'goals' });
  await p.click('[data-act="goal-new"]');
  await p.click('#goalForm button[type="submit"]');
  assert.match(await p.textContent('#gErr'), /name/);
  await p.fill('#gName', 'New laptop'); await p.fill('#gTarget', '1000'); await p.fill('#gSaved', '900');
  await p.click('#goalForm button[type="submit"]');
  const g = (await state(p)).goals.find(x => x.name === 'New laptop');
  assert.ok(g && g.saved === 900);
  await p.locator(`[data-goal="${g.id}"] [data-act="goal-add"]`).click();
  await p.click('[data-quick="100"]');
  await p.click('#addForm button[type="submit"]');
  assert.match(await p.textContent('#toast'), /You reached New laptop/);
  assert.match(await p.textContent(`[data-goal="${g.id}"]`), /Goal reached/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('net worth: add an asset and a liability', async () => {
  const p = await open({ hash: 'networth' });
  const before = (await p.textContent('.hero-net .big')).trim();
  await p.click('[data-act="asset-new"]');
  await p.fill('#aName', 'Brokerage'); await p.selectOption('#aKind', 'Investments'); await p.fill('#aValue', '10000');
  await p.click('#assetForm button[type="submit"]');
  await p.click('[data-act="asset-new"]');
  await p.fill('#aName', 'Family loan'); await p.selectOption('#aKind', { index: 6 }); await p.fill('#aValue', '2500');
  await p.click('#assetForm button[type="submit"]');
  const s = await state(p);
  assert.ok(s.assets.find(a => a.name === 'Family loan').liability);
  await p.waitForTimeout(800); // count-up animation
  assert.notEqual((await p.textContent('.hero-net .big')).trim(), before);
  assert.ok(Object.keys(s.netHistory).length >= 1);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('import: replaces sample, handles debit/credit, skips re-imports, explains bad files', async () => {
  const p = await open();
  const csv = 'Posted Date,Payee,Debit,Credit\n01/05/2026,NETFLIX.COM,15.49,\n02/05/2026,NETFLIX.COM,15.49,\n03/05/2026,NETFLIX.COM,15.49,\n01/06/2026,ACME PAYROLL,,2000.00\n';
  await importCSV(p, 'my_checking.csv', csv);
  let s = await state(p);
  assert.equal(s.sample, false);
  assert.equal(s.txns.length, 4);
  assert.equal(s.txns[0].account, 'my checking');
  assert.equal(s.cfg.debts.length, 0, 'sample debts must not leak into real data');
  assert.equal(s.goals.length, 0, 'sample goals must not leak into real data');
  await importCSV(p, 'my_checking.csv', csv);
  assert.equal((await state(p)).txns.length, 4);
  await importCSV(p, 'junk.csv', 'foo,bar\n1,2\n');
  assert.match(await p.textContent('#sheet'), /Nothing imported/);
  await p.keyboard.press('Escape');
  await importCSV(p, 'card.csv', 'Date,Description,Amount\n2026-01-02,SPOTIFY USA,11.99\n2026-02-02,SPOTIFY USA,11.99\n2026-03-02,SPOTIFY USA,11.99\n2026-03-03,TARGET,40\n2026-03-09,SHELL OIL,30\n');
  s = await state(p);
  assert.ok(s.txns.filter(t => t.account === 'card').every(t => t.amount < 0));
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('backup: encrypt, delete everything, wrong pass fails, right pass restores', async () => {
  const p = await open({ hash: 'more' });
  await p.fill('#pass', 'short');
  await p.click('[data-act="backup"]');
  assert.match(await p.textContent('#toast'), /at least 8/);
  await p.fill('#pass', 'correct horse battery');
  await p.click('[data-act="backup"]');
  await p.waitForSelector('#backupText');
  const text = await p.inputValue('#backupText');
  const before = (await state(p)).txns.length;
  assert.match(text, /^HEARTH1:/);
  assert.ok(!text.includes('NETFLIX'), 'backup must be encrypted');
  await p.click('[data-act="delete"]');
  await p.click('[data-act="delete"]');
  assert.equal((await state(p)).txns.length, 0);
  await p.fill('#pass', 'wrong passphrase');
  await p.click('[data-act="restore"]');
  await p.fill('#restoreText', text);
  await p.click('[data-act="restore-go"]');
  await p.waitForFunction(() => document.querySelector('#restoreErr').textContent.length > 0);
  await p.fill('#pass', 'correct horse battery');
  await p.click('[data-act="restore-go"]');
  await p.waitForFunction(() => location.hash === '#home');
  const s = await state(p);
  assert.equal(s.txns.length, before);
  assert.equal(s.goals.length, 2);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('version 1 saved data migrates without losing anything', async () => {
  const old = { v: 1, txns: [{ date: '2026-01-03', description: 'NETFLIX.COM', amount: -15.49, category: 'Streaming & Media', account: 'Visa', merchant: 'NETFLIX' }, { bogus: true }],
    settings: { level: 'advanced' }, cfg: { known_subscriptions: ['netflix'] }, decisions: { NETFLIX: { state: 'keep', at: '2026-01-03' } } };
  const p = await open({ storage: old, hash: 'unusual' });
  const s = await state(p);
  assert.equal(s.v, 2);
  assert.equal(s.settings.level, 3);
  assert.equal(s.txns.length, 1);
  assert.deepEqual(s.cfg.known_subscriptions, ['netflix']);
  assert.equal(s.decisions.NETFLIX.state, 'keep');
  assert.deepEqual([s.goals, s.assets, s.rules, s.budgets], [[], [], {}, {}]);
  assert.match(await p.textContent('#levelBtn'), /Advanced/);
  assert.equal(await p.evaluate(() => location.hash), '#spending', 'old #unusual link lands on Spending');
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('level button cycles and changes the detail shown', async () => {
  const p = await open({ hash: 'subs' });
  assert.equal(await p.locator('#view-bills .mono:visible').count(), 0);
  await p.click('#levelBtn');
  assert.match(await p.textContent('#levelBtn'), /Intermediate/);
  assert.ok(await p.locator('#view-bills .mono:visible').count() > 0);
  await p.click('#levelBtn');
  assert.match(await p.textContent('#view-bills'), /score \d+/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('native bridge: reminders opt-in, widget data, backup file, haptics, back button', async () => {
  const b = await require('playwright').chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__calls = [];
      window.HearthNative = { platform: 'test',
        haptic: k => __calls.push(['haptic', k]), saveFile: (n, t) => __calls.push(['saveFile', n, t.slice(0, 8)]),
        scheduleAlerts: j => __calls.push(['alerts', JSON.parse(j).length]), setWidget: j => __calls.push(['widget', JSON.parse(j)]) };
    });
    await page.goto(FILE + '#more');
    const calls = () => page.evaluate(() => window.__calls);
    const early = (await calls()).filter(c => c[0] === 'alerts').map(c => c[1]);
    assert.ok(early.length > 0 && early.every(n => n === 0), 'no reminders until switched on');
    await page.click('[data-alerts="1"]');
    assert.ok((await calls()).filter(c => c[0] === 'alerts').pop()[1] > 0);
    const w = (await calls()).filter(c => c[0] === 'widget').pop()[1];
    assert.ok(w.monthly > 0 && Array.isArray(w.next) && w.left > 0 && /November/.test(w.label));
    await page.fill('#pass', 'a long passphrase');
    await page.click('[data-act="backup"]');
    await page.click('[data-act="save-file"]');
    assert.deepEqual((await calls()).filter(c => c[0] === 'saveFile')[0].slice(2), ['HEARTH1:']);
    await page.click('#tab-home');
    assert.ok((await calls()).some(c => c[0] === 'haptic'));
    await page.click('.review-card');
    assert.equal(await page.evaluate(() => HearthApp.back()), true);
    assert.equal(await page.isHidden('#story'), true);
    await page.click('#tab-bills');
    await page.click('[data-calday]');
    assert.equal(await page.evaluate(() => HearthApp.back()), true);
    assert.equal(await page.isHidden('#scrim'), true);
    assert.equal(await page.evaluate(() => HearthApp.back()), true);
    assert.equal(await page.evaluate(() => location.hash), '#home');
    assert.equal(await page.evaluate(() => HearthApp.back()), false);
  } finally { await b.close(); }
});

test('large text on a small Android screen: nothing on any tab overlaps', async () => {
  const b = await require('playwright').chromium.launch();
  try {
    const page = await (await b.newContext({ viewport: { width: 360, height: 780 } })).newPage();
    const bad = [];
    for (const t of ['home', 'spending', 'bills', 'goals', 'more']) {
      await page.goto(FILE + '#' + t); await page.reload(); await page.waitForTimeout(150); // fresh page: scaling must not compound
      // scale every element's text 130% like Android's font-size setting
      await page.evaluate(() => { const els = [...document.querySelectorAll('body, body *')]; const fs = els.map(e => parseFloat(getComputedStyle(e).fontSize)); els.forEach((e, i) => { if (fs[i]) e.style.fontSize = fs[i] * 1.3 + 'px'; }); });
      const hits = await page.evaluate(() => {
        const els = [...document.querySelectorAll('main *')].filter(e => !e.closest('[hidden]') && !e.closest('svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
        // one box per line of text, so a phrase that wraps isn't mistaken for a big rectangle
        const bx = els.flatMap(e => [...e.getClientRects()].map(r => ({ e, r }))).filter(x => x.r.width && x.r.height), out = [];
        for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
          const a = bx[i], c = bx[j]; if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
          const ix = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left), iy = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top);
          if (ix > 2 && iy > 2) out.push(a.e.textContent.trim().slice(0, 20) + ' x ' + c.e.textContent.trim().slice(0, 20));
        }
        return out;
      });
      hits.forEach(h => bad.push(t + ': ' + h));
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      if (wide > 361) bad.push(t + ': page is ' + wide + 'px wide');
    }
    assert.deepEqual(bad, []);
  } finally { await b.close(); }
});

test('money moved to Coinbase is investing: not spending, not a bill, shown in cash flow', async () => {
  const p = await open({ hash: 'spending' });
  const s = await state(p);
  assert.ok(s.txns.some(t => t.merchant.startsWith('COINBASE') && t.category === 'Savings & Investing'));
  assert.doesNotMatch(await p.textContent('.cat-list'), /Savings & Investing/);
  assert.match(await p.textContent('.sankey'), /Invested/);
  await p.goto(FILE + '#bills'); await p.reload();
  assert.doesNotMatch(await p.textContent('#view-bills'), /Coinbase/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('bills: change a bill\'s category from the calendar, then mark one as not a bill', async () => {
  const p = await open({ hash: 'bills' });
  await p.click('.tx-row[data-merchant-open="HULU"]');
  assert.match(await p.textContent('#sheet'), /Category for every Hulu charge/);
  await p.click('[data-pickcat="Shopping"]');
  assert.equal((await state(p)).rules.HULU, 'Shopping');
  assert.match(await p.textContent('.tx-row[data-merchant-open="HULU"]'), /Shopping/);
  await p.click('.tx-row[data-merchant-open="PLANET FITNESS"]');
  await p.click('[data-act="notbill"]');
  assert.equal((await state(p)).notBills['PLANET FITNESS'], true);
  assert.equal(await p.locator('.tx-row[data-merchant-open="PLANET FITNESS"]').count(), 0);
  await p.click('[data-sub="bills:subs"]');
  await p.click('[data-filter="active"]');
  assert.equal(await p.locator('article[data-merchant="PLANET FITNESS"]').count(), 0);
  assert.match(await p.textContent('#view-bills'), /Not bills[\s\S]*Planet Fitness/);
  await p.click('[data-act="notbill"][data-merchant="PLANET FITNESS"]');
  assert.equal(await p.locator('article[data-merchant="PLANET FITNESS"]').count(), 1);
  // category chip on a subscription card opens the same sheet
  await p.click('article[data-merchant="NETFLIX"] .cat-chip');
  assert.match(await p.textContent('#sheet'), /Category for every Netflix charge/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('your own categories: create from a bill, use it, delete it', async () => {
  const p = await open({ hash: 'bills' });
  await p.click('.tx-row[data-merchant-open="SPOTIFY USA"]');
  await p.click('[data-act="newcat"]');
  await p.click('#catForm button[type="submit"]');
  assert.match(await p.textContent('#cErr'), /name/);
  await p.fill('#cName', 'groceries');
  await p.click('#catForm button[type="submit"]');
  assert.match(await p.textContent('#cErr'), /already have/);
  await p.fill('#cName', 'Music');
  await p.click('[data-swatch="#ec4899"]');
  await p.click('#catForm button[type="submit"]');
  let s = await state(p);
  assert.deepEqual(s.customCats, [{ name: 'Music', color: '#ec4899' }]);
  assert.equal(s.rules['SPOTIFY USA'], 'Music');
  await p.goto(FILE + '#more'); await p.reload();
  await p.click('[data-act="delcat"][data-name="Music"]');
  s = await state(p);
  assert.deepEqual(s.customCats, []);
  assert.ok(!s.rules['SPOTIFY USA']);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('sorting: bills, subscriptions and activity', async () => {
  const p = await open({ hash: 'bills' });
  await p.click('[data-sort="bills:amount"]');
  assert.equal(await p.getAttribute('#view-bills .tx-row >> nth=0', 'data-merchant-open'), 'OAK RIDGE APARTMENTS');
  await p.click('[data-sort="bills:category"]');
  assert.ok(await p.locator('#view-bills .group-head').count() >= 4);
  await p.click('[data-sub="bills:subs"]');
  await p.click('[data-filter="active"]');
  await p.click('[data-sort="subs:name"]');
  const names = await p.$$eval('#view-bills article[data-merchant]', a => a.map(x => x.dataset.merchant));
  assert.deepEqual(names, names.slice().sort());
  await p.click('[data-sort="subs:amount"]');
  assert.equal(await p.getAttribute('#view-bills article[data-merchant] >> nth=0', 'data-merchant'), 'PLANET FITNESS');
  assert.equal((await state(p)).settings.sort.subs, 'amount');
  await p.goto(FILE + '#spending'); await p.reload();
  await p.click('[data-sub="spending:transactions"]');
  await p.click('[data-sort="tx:big"]');
  // several rows can tie for largest, so compare amounts
  const firstAmt = Math.abs(+(await p.getAttribute('.tx-row >> nth=0', 'data-tx')).split('|')[2]);
  const maxAmt = await p.evaluate(() => Math.max(...JSON.parse(localStorage.getItem('hearth.v1')).txns.map(t => Math.abs(t.amount))));
  assert.equal(firstAmt, maxAmt);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

// ---------------------------------------------------------------- PDF statements
const fs = require('fs'), path = require('path');
const FIX = path.join(__dirname, 'fixtures'), TRUTH = JSON.parse(fs.readFileSync(path.join(FIX, 'truth.json')));

test('PDF statements: every fixture is read exactly (dates, descriptions, money in/out)', async () => {
  const p = await open();
  for (const [f, t] of Object.entries(TRUTH)) {
    const b64 = fs.readFileSync(path.join(FIX, f)).toString('base64');
    const res = await p.evaluate(([b, pw]) => HearthPDFApp.parse(b, pw), [b64, t.password || null]);
    if (t.scanned) { assert.equal(res.scanned, true, f); continue; }
    assert.equal(res.kind, t.kind, f + ' kind');
    assert.deepEqual(res.rows.map(r => [r.date, r.description, r.amount]), t.rows.map(r => [r.date, r.description, r.amount]), f);
  }
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('PDF import: pick a file, review, untick, flip, import', async () => {
  const p = await open({ hash: 'more' });
  await p.setInputFiles('#fileInput', path.join(FIX, 'card.pdf'));
  await p.waitForSelector('.pdf-row');
  assert.match(await p.textContent('#sheet'), /Card statement/);
  assert.equal(await p.locator('.pdf-row').count(), 8);
  await p.uncheck('[data-pdfkeep="0:7"]');                 // drop the interest row
  await p.click('[data-pdfflip="0:2"]');                    // flip Spotify to money in...
  await p.click('[data-pdfflip="0:2"]');                    // ...and back
  assert.match(await p.textContent('[data-act="pdf-import"]'), /Import 7 transactions/);
  await p.click('[data-act="pdf-import"]');
  const s = await state(p);
  assert.equal(s.sample, false);
  assert.equal(s.txns.length, 7);
  const pay = s.txns.find(t => t.description === 'PAYMENT THANK YOU');
  assert.equal(pay.amount, 500); assert.equal(pay.category, 'Transfers', 'card payment is money moved, not income');
  assert.equal(s.txns.find(t => t.description === 'SHELL OIL 5744').category, 'Gas & Fuel');
  assert.ok(s.imports.some(i => i.name === 'card.pdf'));
  // importing the same statement again adds nothing
  await p.setInputFiles('#fileInput', path.join(FIX, 'card.pdf'));
  await p.waitForSelector('[data-act="pdf-import"]');
  await p.click('[data-act="pdf-import"]');
  assert.equal((await state(p)).txns.length, 8, 'only the row unticked last time is new');
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('PDF import: locked file asks for the password; scanned file explains', async () => {
  const p = await open({ hash: 'more' });
  await p.setInputFiles('#fileInput', [path.join(FIX, 'locked.pdf'), path.join(FIX, 'scanned.pdf')]);
  await p.waitForSelector('#pdfPw');
  await p.fill('#pdfPw', 'wrong');
  await p.click('#pwForm button[type="submit"]');
  await p.waitForSelector('#pwForm [role="alert"]');
  await p.fill('#pdfPw', 'hearth123');
  await p.click('#pwForm button[type="submit"]');
  await p.waitForSelector('.pdf-row');
  assert.equal(await p.locator('.pdf-row').count(), 6);
  assert.match(await p.textContent('#sheet'), /no readable text/);
  await p.click('[data-act="pdf-import"]');
  assert.equal((await state(p)).txns.length, 6);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('PDF import: skipping a locked file imports nothing from it', async () => {
  const p = await open({ hash: 'more' });
  await p.setInputFiles('#fileInput', path.join(FIX, 'locked.pdf'));
  await p.waitForSelector('#pwSkip');
  await p.click('#pwSkip');
  await p.waitForSelector('.pdf-file');
  assert.match(await p.textContent('#sheet'), /Skipped: the file is password-protected/);
  assert.equal(await p.isDisabled('[data-act="pdf-import"]'), true);
  assert.equal((await state(p)).sample, true, 'sample data untouched');
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});
