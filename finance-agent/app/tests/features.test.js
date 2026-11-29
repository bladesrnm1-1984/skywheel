const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { open, importCSV, tab, state, closeBrowser } = require('./helpers');

after(closeBrowser);

test('first run shows sample data, clearly labelled', async () => {
  const p = await open();
  assert.match(await p.textContent('.banner'), /Sample data/);
  assert.match(await p.textContent('#atStake'), /^\$[\d,]+$/);
  assert.match(await p.textContent('#view-home'), /Possible duplicate charge/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('subscriptions: cancel, keep, undo, and it persists', async () => {
  const p = await open({ hash: 'subs' });
  const reviewBefore = await p.locator('#view-subs article').count();
  assert.ok(reviewBefore >= 5, 'expected review items, got ' + reviewBefore);
  const peacock = p.locator('article[data-merchant="PEACOCK TV"]');
  await peacock.locator('[data-act="cancel"]').click();
  assert.equal(await p.locator('#view-subs article').count(), reviewBefore - 1);
  await p.click('[data-filter="cancel"]');
  assert.match(await p.textContent('#view-subs'), /Cancelling\. \$96 a year back/);
  await p.reload();
  await tab(p, 'home');
  assert.match(await p.textContent('.hero'), /cut per year/);
  await tab(p, 'subs');
  await p.click('[data-filter="cancel"]');
  await p.locator('article[data-merchant="PEACOCK TV"] [data-act="undo"]').click();
  assert.equal(await p.locator('#view-subs article').count(), 0);
  await p.click('[data-filter="review"]');
  await p.locator('article[data-merchant="CALM APP"] [data-act="keep"]').click();
  const s = await state(p);
  assert.equal(s.decisions['CALM APP'].state, 'keep');
  await p.click('[data-filter="keep"]');
  assert.match(await p.textContent('#view-subs'), /You use this/);
  await p.locator('article[data-merchant="CALM APP"] [data-act="details"]').click();
  assert.equal(await p.isVisible('#scrim'), true);
  assert.match(await p.textContent('#sheet'), /Charges \(6\)/);
  await p.keyboard.press('Escape');
  assert.equal(await p.isHidden('#scrim'), true);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('debt: slider shows savings, form validates and saves', async () => {
  const p = await open({ hash: 'debt' });
  assert.match(await p.textContent('#view-debt'), /No payment found in 1 month\(s\): Aug 2026/);
  await p.locator('#ex-0').fill('200');
  assert.match(await p.textContent('[data-extra-out="0"]'), /sooner.*saving \$[\d,]+ in interest/);
  await p.click('[data-act="add-debt"]');
  await p.fill('#dName', 'Dentist plan');
  await p.fill('#dApr', '300');
  await p.click('#debtForm button[type="submit"]');
  assert.match(await p.textContent('#dErr'), /too high/);
  await p.fill('#dApr', '0');
  await p.fill('#dBal', '$1,200');
  await p.fill('#dMin', '100');
  await p.click('#debtForm button[type="submit"]');
  const s = await state(p);
  const d = s.cfg.debts.find(x => x.name === 'Dentist plan');
  assert.equal(d.balance, 1200);
  assert.deepEqual(d.match, ['dentist plan']);
  // edit then remove
  const cards = p.locator('#view-debt article');
  await cards.last().locator('[data-act="edit-debt"]').click();
  await p.click('[data-act="remove-debt"]');
  assert.equal((await state(p)).cfg.debts.length, 3);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('bills: month comparison and picker', async () => {
  const p = await open({ hash: 'bills' });
  assert.match(await p.textContent('#view-bills'), /CITY ELECTRIC CO/);
  assert.match(await p.textContent('#view-bills'), /\+\$111\.54/);
  await p.selectOption('#billA', '2026-06');
  await p.selectOption('#billB', '2026-07');
  assert.match(await p.textContent('#view-bills'), /SPOTIFY.*New/s);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('unusual: dismiss hides an item and updates the badge', async () => {
  const p = await open({ hash: 'unusual' });
  const before = await p.locator('#view-unusual article').count();
  const badge = +(await p.textContent('#tab-unusual .badge'));
  assert.equal(badge, before);
  await p.locator('#view-unusual article').first().locator('[data-act="dismiss"]').click();
  assert.equal(await p.locator('#view-unusual article').count(), before - 1);
  await p.locator('#view-unusual article').first().locator('[data-act="unusual-info"]').click();
  assert.match(await p.textContent('#sheet'), /What to do/);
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
  await importCSV(p, 'my_checking.csv', csv);
  assert.equal((await state(p)).txns.length, 4);
  await importCSV(p, 'junk.csv', 'foo,bar\n1,2\n');
  assert.match(await p.textContent('#sheet'), /Nothing imported/);
  assert.match(await p.textContent('#sheet'), /date and a description column/);
  // credit card export with purchases as positive numbers gets flipped
  await p.keyboard.press('Escape');
  await importCSV(p, 'card.csv', 'Date,Description,Amount\n2026-01-02,SPOTIFY USA,11.99\n2026-02-02,SPOTIFY USA,11.99\n2026-03-02,SPOTIFY USA,11.99\n2026-03-03,TARGET,40\n2026-03-09,SHELL OIL,30\n');
  s = await state(p);
  assert.ok(s.txns.filter(t => t.account === 'card').every(t => t.amount < 0));
  assert.ok(s.imports.find(f => f.name === 'card.csv').flipped);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('backup: encrypt, delete everything, wrong pass fails, right pass restores', async () => {
  const p = await open({ hash: 'more', ctx: { permissions: ['clipboard-read', 'clipboard-write'] } });
  await p.fill('#pass', 'short');
  await p.click('[data-act="backup"]');
  assert.match(await p.textContent('#toast'), /at least 8/);
  await p.fill('#pass', 'correct horse battery');
  await p.click('[data-act="backup"]');
  await p.waitForSelector('#backupText');
  const text = await p.inputValue('#backupText');
  assert.match(text, /^HEARTH1:/);
  assert.ok(!text.includes('NETFLIX'), 'backup must be encrypted');
  await p.click('[data-act="delete"]');
  assert.match(await p.textContent('[data-act="delete"]'), /Tap again/);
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
  assert.equal((await state(p)).txns.length, 323);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('old saved data migrates without losing anything', async () => {
  const old = { txns: [{ date: '2026-01-03', description: 'NETFLIX.COM', amount: -15.49, category: 'Streaming & Media', account: 'Visa', merchant: 'NETFLIX' }, { bogus: true }],
    settings: { level: 'advanced' }, cfg: { known_subscriptions: ['netflix'] } };
  const p = await open({ storage: old });
  const s = await state(p);
  assert.equal(s.settings.level, 3);
  assert.equal(s.txns.length, 1);
  assert.deepEqual(s.cfg.known_subscriptions, ['netflix']);
  assert.equal(s.cfg.large_purchase_threshold, 250);
  assert.match(await p.textContent('#levelBtn'), /Advanced/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('level button cycles and changes the detail shown', async () => {
  const p = await open({ hash: 'subs' });
  assert.equal(await p.locator('.mono:visible').count(), 0);
  await p.click('#levelBtn');
  assert.match(await p.textContent('#levelBtn'), /Intermediate/);
  assert.ok(await p.locator('.mono:visible').count() > 0, 'statement text shows from Intermediate');
  await p.click('#levelBtn');
  assert.match(await p.textContent('#view-subs'), /score \d+/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test('native bridge: reminders opt-in, backup file, haptics, back button', async () => {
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
  await page.goto(require('./helpers').FILE + '#more');
  const calls = () => page.evaluate(() => window.__calls);
  const early = (await calls()).filter(c => c[0] === 'alerts').map(c => c[1]);
  assert.ok(early.length > 0 && early.every(n => n === 0), 'no reminders until switched on: ' + early);
  await page.click('[data-alerts="1"]');
  const al = (await calls()).filter(c => c[0] === 'alerts').pop();
  assert.ok(al[1] > 0, 'reminders sent once on');
  const w = (await calls()).filter(c => c[0] === 'widget').pop()[1];
  assert.ok(w.monthly > 0 && Array.isArray(w.next));
  await page.fill('#pass', 'a long passphrase');
  await page.click('[data-act="backup"]');
  await page.click('[data-act="save-file"]');
  assert.deepEqual((await calls()).filter(c => c[0] === 'saveFile')[0].slice(2), ['HEARTH1:']);
  await page.click('#tab-subs');
  assert.ok((await calls()).some(c => c[0] === 'haptic'));
  await page.locator('[data-act="details"]').first().click();
  assert.equal(await page.evaluate(() => HearthApp.back()), true);
  assert.equal(await page.isHidden('#scrim'), true);
  assert.equal(await page.evaluate(() => HearthApp.back()), true);
  assert.equal(await page.evaluate(() => location.hash), '#home');
  assert.equal(await page.evaluate(() => HearthApp.back()), false);
  } finally { await b.close(); }
});
