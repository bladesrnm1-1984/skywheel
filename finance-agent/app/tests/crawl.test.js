/* Every tab x level x theme x edge-case profile. Fails on JS errors, "undefined"/"NaN"/"Invalid Date",
   script injection, and anything wider than a 390px phone screen. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { TABS, open, importCSV, overflow, badText, closeBrowser } = require('./helpers');

after(closeBrowser);

function months(desc, amt, n, startY = 2026, startM = 1, day = 5) {
  const rows = [];
  for (let i = 0; i < n; i++) { const m = (startM - 1 + i) % 12 + 1, y = startY + Math.floor((startM - 1 + i) / 12); rows.push(`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')},${desc},${amt}`); }
  return rows;
}
const H = 'Date,Description,Amount';
const LONG = 'SUPERCALIFRAGILISTICEXPIALIDOCIOUS-MEGA-STREAMING-SERVICE-PREMIUM-ULTRA-FAMILY-BUNDLE';

const PROFILES = {
  sample: null,
  xss: [H, ...months('"<img src=x onerror=window.__xss=1>NETFLIX"', -15.49, 6), ...months('"<script>window.__xss=2</script> LOAN PAYMENT"', -200, 6, 2026, 1, 9), '2026-06-20,"<b>BIG</b> SHOP",-900'].join('\n'),
  single: [H, '2026-03-04,COFFEE,-4.50'].join('\n'),
  incomeOnly: [H, ...months('PAYROLL', 3000, 4)].join('\n'),
  farFuture: [H, ...months('SPOTIFY', -11.99, 8, 2099, 6), '2099-12-31,TARGET,-2000'].join('\n'),
  old1901: [H, ...months('GAS CO', -20, 5, 1901, 2), '1901-06-30,SHOP,-500'].join('\n'),
  leapDay: [H, '2028-02-29,HULU,-17.99', '2028-03-29,HULU,-17.99', '2028-04-29,HULU,-17.99', '2028-02-29,HULU,-17.99', '2028-05-01,PAYROLL,1000'].join('\n'),
  ddmm: ['Date,Description,Amount', '25/01/2026,NETFLIX,-15', '25/02/2026,NETFLIX,-15', '25/03/2026,NETFLIX,-15', '25/04/2026,NETFLIX,-15'].join('\n'),
  huge: [H, ...months('MORTGAGE LOAN PAYMENT', -987654321.12, 4), ...months(LONG, -9.99, 6), '2026-04-10,' + LONG + ',-99999'].join('\n'),
  empty: '',
};

for (const [name, csv] of Object.entries(PROFILES)) {
  test('crawl: ' + name, async () => {
    const problems = [];
    for (const scheme of ['light', 'dark']) {
      const p = await open({ scheme });
      if (csv !== null) {
        await importCSV(p, name + '.csv', csv);
        await p.keyboard.press('Escape');
      }
      if (name === 'xss') {
        // give the profile a configured debt so the debt view renders too
        await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('hearth.v1')); s.cfg.debts.push({ name: '<i>x</i>', match: ['loan'], balance: 5000, apr: 19.9, minimum_payment: 150 }); localStorage.setItem('hearth.v1', JSON.stringify(s)); });
        await p.reload();
      }
      for (const level of [1, 2, 3]) {
        await p.evaluate(l => { const s = JSON.parse(localStorage.getItem('hearth.v1')) || {}; s.settings = Object.assign(s.settings || {}, { level: l }); localStorage.setItem('hearth.v1', JSON.stringify(s)); }, level);
        for (const t of TABS) {
          await p.goto(p.url().split('#')[0] + '#' + t);
          await p.waitForTimeout(20);
          const where = `${scheme}/L${level}/${t}`;
          const bad = await badText(p);
          if (bad.length) problems.push(where + ' text: ' + bad.join(','));
          const ov = await overflow(p);
          if (ov.length) problems.push(where + ' overflow: ' + ov.join(' | '));
          // open the first "Go deeper" sheet on each tab and check it too
          const deeper = p.locator('#view-' + t + ' [data-act="details"], #view-' + t + ' [data-act="debt-info"], #view-' + t + ' [data-act="unusual-info"]').first();
          if (await deeper.count()) {
            await deeper.click();
            const sb = await badText(p); if (sb.length) problems.push(where + ' sheet text: ' + sb.join(','));
            const so = await overflow(p); if (so.length) problems.push(where + ' sheet overflow: ' + so.join(' | '));
            await p.keyboard.press('Escape');
          }
        }
      }
      if (await p.evaluate(() => window.__xss)) problems.push(scheme + ' XSS executed');
      if (p.errors.length) problems.push(scheme + ' JS errors: ' + p.errors.slice(0, 3).join(' | '));
      await p.ctx.close();
    }
    assert.deepEqual(problems.slice(0, 15), []);
  });
}
