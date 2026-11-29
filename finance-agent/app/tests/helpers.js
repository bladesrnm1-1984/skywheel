const path = require('path');
const { chromium } = require('playwright');

const FILE = 'file://' + path.resolve(__dirname, '..', 'dist', 'hearth.html');
const TABS = ['home', 'spending', 'bills', 'goals', 'more'];
// Every screen: [tab, sub-tab]
const SCREENS = [['home'], ['spending', 'overview'], ['spending', 'budgets'], ['spending', 'transactions'], ['spending', 'unusual'],
  ['bills', 'calendar'], ['bills', 'subs'], ['bills', 'compare'], ['goals', 'savings'], ['goals', 'debt'], ['goals', 'networth'], ['more']];

let browser;
async function getBrowser() { return browser || (browser = await chromium.launch()); }
async function closeBrowser() { if (browser) await browser.close(); browser = null; }

/* Fresh page with empty storage. Records JS errors in page.errors. */
async function open(opts = {}) {
  const b = await getBrowser();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: opts.scheme || 'light', ...(opts.ctx || {}) });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  if (opts.storage) await page.addInitScript(s => { localStorage.setItem('hearth.v1', s); }, JSON.stringify(opts.storage));
  await page.goto(FILE + (opts.hash ? '#' + opts.hash : ''));
  page.ctx = ctx;
  return page;
}

async function importCSV(page, name, text) {
  await page.evaluate(([n, t]) => window.HearthApp.importText(n, t), [name, text]);
  await page.waitForTimeout(50);
}

async function tab(page, t) { await page.click('#tab-' + t); }

async function state(page) { return page.evaluate(() => JSON.parse(localStorage.getItem('hearth.v1'))); }

/* Elements wider than the viewport, ignoring content inside horizontal scrollers. */
async function overflow(page, width = 390) {
  return page.evaluate(w => {
    const bad = [];
    if (document.documentElement.scrollWidth > w + 1) bad.push('document ' + document.documentElement.scrollWidth);
    document.querySelectorAll('main *, .sheet *').forEach(el => {
      if (el.closest('.chips') || el.closest('.strip') || el.closest('[hidden]')) return; // designed side-scrollers
      const r = el.getBoundingClientRect();
      if (r.width && r.right > w + 1) bad.push(el.tagName + '.' + el.className + ' right=' + Math.round(r.right) + ' "' + (el.textContent || '').slice(0, 30) + '"');
    });
    return bad.slice(0, 5);
  }, width);
}

async function badText(page) {
  return page.evaluate(() => {
    const t = document.body.innerText;
    return ['undefined', 'NaN', 'Invalid Date', '[object Object]', 'null'].filter(w => new RegExp('\\b' + w.replace(/[[\]]/g, '\\$&') + '\\b').test(t));
  });
}

module.exports = { FILE, TABS, SCREENS, open, importCSV, tab, state, overflow, badText, closeBrowser };
