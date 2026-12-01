/* PDF statement import: pdf.js reads the text on the device, HearthPDF finds the rows, you review them. */
var pdfReady = null, pdfReview = null;

function loadPdfjs() {
  if (pdfReady) return pdfReady;
  pdfReady = new Promise(function (resolve, reject) {
    if (!window.HEARTH_PDFJS) return reject(new Error('The PDF reader is missing from this build.'));
    // Run pdf.js as inline modules on demand (no download, no separate worker thread).
    [HEARTH_PDFJS.worker, HEARTH_PDFJS.lib].forEach(function (code) {
      var s = document.createElement('script'); s.type = 'module'; s.textContent = code; document.head.appendChild(s);
    });
    var t0 = Date.now();
    (function wait() {
      if (window.pdfjsLib && window.pdfjsWorker) return resolve(window.pdfjsLib);
      if (Date.now() - t0 > 20000) { pdfReady = null; return reject(new Error('The PDF reader didn\'t start.')); }
      setTimeout(wait, 25);
    })();
  });
  return pdfReady;
}

function pdfPages(bytes, password) {
  var task = null;
  return loadPdfjs().then(function (lib) {
    task = lib.getDocument({ data: bytes.slice(), password: password || undefined, isEvalSupported: false, disableFontFace: true,
      useSystemFonts: false, stopAtErrors: false, verbosity: 0 });
    return task.promise;
  }).then(function (doc) {
    var jobs = [];
    for (var i = 1; i <= doc.numPages; i++) jobs.push(doc.getPage(i).then(function (pg) {
      return pg.getTextContent().then(function (tc) {
        return { items: tc.items.filter(function (it) { return typeof it.str === 'string'; }).map(function (it) {
          return { str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.transform[3]) || it.height || 8 };
        }) };
      });
    }));
    return Promise.all(jobs).then(function (pages) { try { task.destroy(); } catch (e) { /* already closed */ } return pages; });
  });
}

/* Read one PDF; asks for the password if it's locked. Resolves to { name, res } or { name, error }. */
function readPdf(name, bytes, password) {
  return pdfPages(bytes, password).then(function (pages) {
    return { name: name, res: HearthPDF.parseStatement(pages) };
  }, function (err) {
    if (err && err.name === 'PasswordException') {
      return askPdfPassword(name, !!password).then(function (pw) {
        return pw == null ? { name: name, error: 'Skipped: the file is password-protected.' } : readPdf(name, bytes, pw);
      });
    }
    return { name: name, error: 'Hearth couldn\'t read this PDF (' + (err && err.message || 'unknown error') + ').' };
  });
}

function askPdfPassword(name, wrong) {
  return new Promise(function (resolve) {
    openSheet('Password needed', '<form id="pwForm" class="stack" novalidate><p>' + esc(name) + ' is locked. Banks often use part of your account number, date of birth or ZIP code; the statement email usually says which.</p>' +
      (wrong ? '<p class="delta-up small" role="alert">That password didn\'t open it. Try again.</p>' : '') +
      '<label class="field" for="pdfPw">Statement password<input id="pdfPw" type="password" autocomplete="off"></label>' +
      '<p class="mute small">The password is only used on this device to open the file. Hearth doesn\'t keep it.</p>' +
      '<div class="btns"><button class="btn primary" type="submit">Open</button><button class="btn ghost" type="button" id="pwSkip">Skip this file</button></div></form>');
    var done = false, finish = function (v) { if (!done) { done = true; resolve(v); } };
    $('#pwForm').addEventListener('submit', function (e) { e.preventDefault(); var v = $('#pdfPw').value; if (v) finish(v); });
    $('#pwSkip').addEventListener('click', function () { finish(null); });
  });
}

function importPdfs(files) {
  var list = Array.prototype.slice.call(files);
  openSheet('Reading ' + plural(list.length, 'statement'), '<div class="empty"><div class="spinner" aria-hidden="true"></div><p>Reading your PDF on this device…</p></div>');
  var out = [];
  return list.reduce(function (p, f) {
    return p.then(function () {
      return f.arrayBuffer().then(function (buf) { return readPdf(f.name, new Uint8Array(buf)); }).then(function (r) { out.push(r); });
    });
  }, Promise.resolve()).then(function () { showPdfReview(out); });
}

function pdfAccount(name) { return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Statement'; }

function showPdfReview(results) {
  pdfReview = results.map(function (r) {
    if (r.res) r.res.rows.forEach(function (row) { row.keep = true; });
    return r;
  });
  renderPdfReview();
}
function renderPdfReview() {
  var total = 0, h = '';
  pdfReview.forEach(function (r, fi) {
    h += '<div class="card stack pdf-file"><div class="row between wrapit"><div class="wrap"><h3>' + esc(r.name) + '</h3>';
    if (r.error) { h += '<p class="delta-up small">' + esc(r.error) + '</p></div></div></div>'; return; }
    var res = r.res;
    if (res.scanned) { h += '<p class="small">This PDF has no readable text. It\'s probably a scan or a photo of a statement. Download the CSV, or the e-statement PDF, from your bank\'s website instead.</p></div></div></div>'; return; }
    var kept = res.rows.filter(function (x) { return x.keep; });
    var out = kept.filter(function (x) { return x.amount < 0; }).reduce(function (a, x) { return a - x.amount; }, 0), inn = kept.filter(function (x) { return x.amount > 0; }).reduce(function (a, x) { return a + x.amount; }, 0);
    total += kept.length;
    h += '<span class="mute small">' + (res.kind === 'card' ? 'Card statement' : 'Bank statement') + (res.period ? ' · ' + dateLabel(res.period[0], true) + ' – ' + dateLabel(res.period[1]) : '') + '</span></div>' +
      '<button class="btn sm ghost" data-act="pdf-flipall" data-f="' + fi + '">Flip in/out</button></div>';
    if (!res.rows.length) { h += '<p class="small">No transactions found. If this is a statement, try the CSV download from your bank instead.</p></div>'; return; }
    h += '<p class="small num">' + plural(kept.length, 'transaction') + ' · <span class="delta-up">' + fmt(out, true) + ' out</span> · <span class="delta-down">' + fmt(inn, true) + ' in</span></p>';
    res.warnings.forEach(function (w) { h += '<p class="warn-t small">' + esc(w) + '</p>'; });
    h += '<div class="list pdf-rows">' + res.rows.map(function (x, i) {
      return '<div class="pdf-row' + (x.keep ? '' : ' off') + '"><input type="checkbox" id="pk-' + fi + '-' + i + '" data-pdfkeep="' + fi + ':' + i + '"' + (x.keep ? ' checked' : '') + ' aria-label="Import this row">' +
        '<label class="wrap" for="pk-' + fi + '-' + i + '"><b>' + esc(x.description) + '</b><span class="mute small">' + esc(dateLabel(x.date)) + '</span></label>' +
        '<button class="inout ' + (x.amount < 0 ? 'out' : 'in') + '" data-pdfflip="' + fi + ':' + i + '" aria-label="Switch between money in and money out">' + (x.amount < 0 ? '−' : '+') + fmt(Math.abs(x.amount), true) + '<small>' + (x.amount < 0 ? 'out' : 'in') + '</small></button></div>';
    }).join('') + '</div></div>';
  });
  var intro = '<p class="mute small">Check these before importing. Untick anything that isn\'t a transaction, and tap an amount to switch it between money in and money out.</p>';
  var foot = '<div class="btns sticky-foot"><button class="btn ember" data-act="pdf-import"' + (total ? '' : ' disabled') + '>Import ' + plural(total, 'transaction') + '</button><button class="btn ghost" data-act="close">Cancel</button></div>';
  var sh = $('#sheet'), scroll = sh.scrollTop, open = !$('#scrim').hidden && $('#sheetTitle') && $('#sheetTitle').textContent === 'Review your statement';
  openSheet('Review your statement', intro + h + foot);
  if (open) sh.scrollTop = scroll;
}
ACT['pdf-flipall'] = function (el) { var r = pdfReview[+el.dataset.f]; r.res.rows.forEach(function (x) { x.amount = -x.amount; }); renderPdfReview(); };
ACT['pdf-import'] = function () {
  var batches = [];
  pdfReview.forEach(function (r) {
    if (!r.res || !r.res.rows.length) return;
    var acct = pdfAccount(r.name), card = r.res.kind === 'card';
    var txns = r.res.rows.filter(function (x) { return x.keep; }).map(function (x) {
      var cat = E.categorize(x.description, '');
      // a payment to a credit card is money moved from your bank account, not income
      if (card && x.amount > 0 && /payment|autopay|thank you/i.test(x.description)) cat = 'Transfers';
      return { date: x.date, description: x.description, amount: E.r2(x.amount), category: cat, account: acct, merchant: E.normalizeMerchant(x.description) };
    });
    if (txns.length) batches.push({ name: r.name, txns: txns, flipped: false });
  });
  pdfReview = null; closeSheet();
  commitImport(batches, []);
};
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-pdfflip]');
  if (!b || !pdfReview) return;
  var p = b.dataset.pdfflip.split(':'), x = pdfReview[+p[0]].res.rows[+p[1]];
  x.amount = -x.amount; haptic('light'); renderPdfReview();
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (!t.dataset || !t.dataset.pdfkeep || !pdfReview) return;
  var p = t.dataset.pdfkeep.split(':'); pdfReview[+p[0]].res.rows[+p[1]].keep = t.checked; renderPdfReview();
  var again = document.getElementById(t.id); again && again.focus();
});

// For tests and native shells: read or import a PDF given as base64.
function b64bytes(b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
window.HearthPDFApp = {
  parse: function (b64, password) { return pdfPages(b64bytes(b64), password).then(function (pages) { return HearthPDF.parseStatement(pages); }); },
  importBase64: function (name, b64) { openSheet('Reading statement', '<div class="empty"><p>Reading your PDF on this device…</p></div>'); return readPdf(name, b64bytes(b64)).then(function (r) { showPdfReview([r]); }); }
};
