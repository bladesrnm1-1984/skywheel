/* More: import, settings, backup, privacy, research. Also the import and backup logic. */
var confirmDelete = false;
function viewMore() {
  var lvl = S.settings.level, h = '';
  h += '<div class="section-head"><h2>Your statements</h2></div><div class="drop" id="drop">' + icon('upload') +
    '<b>Import statements from your bank or card</b><span class="mute small">CSV files work best: on your bank\'s website, look for Download or Export transactions. PDF statements work too, and you\'ll check what Hearth found before it\'s added. Pick several files at once; re-importing the same months won\'t create duplicates.</span>' +
    '<div class="btns" style="justify-content:center"><button class="btn primary" data-act="import">Choose files</button>' + (S.sample ? '' : '<button class="btn" data-act="sample">Load sample data</button>') + '</div></div>';
  if (S.imports.length) h += '<div class="card"><h3>Imported</h3><div class="list">' + S.imports.map(function (f) { return '<div class="tx"><span class="wrap">' + esc(f.name) + (f.flipped ? ' <span class="pill info">signs flipped</span>' : '') + '</span><span class="mute small num">' + f.rows + ' rows</span></div>'; }).join('') + '</div><p class="mute small" style="margin-top:8px">' + S.txns.length + ' transactions on this device.</p></div>';

  h += '<div class="section-head"><h2>Settings</h2></div><div class="card stack">';
  h += '<div class="field"><span>Detail level</span><div class="seg" role="group" aria-label="Detail level">' + ['Beginner', 'Intermediate', 'Advanced'].map(function (n, i) { return '<button data-level="' + (i + 1) + '" aria-pressed="' + (lvl === i + 1) + '">' + n + '</button>'; }).join('') + '</div></div>';
  h += '<div class="field"><span>Theme</span><div class="seg" role="group" aria-label="Theme">' + [['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(function (t) { return '<button data-theme-set="' + t[0] + '" aria-pressed="' + (S.settings.theme === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div></div>';
  if (NATIVE && NATIVE.scheduleAlerts) h += '<div class="field"><span>Remind me the day before a subscription charges</span><div class="seg" role="group" aria-label="Charge reminders"><button data-alerts="1" aria-pressed="' + !!S.settings.alerts + '">On</button><button data-alerts="0" aria-pressed="' + !S.settings.alerts + '">Off</button></div></div>';
  h += '<label class="field" for="known">Subscriptions you know about (comma separated)<input id="known" value="' + esc((S.cfg.known_subscriptions || []).join(', ')) + '" placeholder="netflix, spotify"></label>';
  h += '<div class="field"><span>Your categories</span><div class="chips wrapchips">' + (S.customCats || []).map(function (c) {
    return '<span class="chip own">' + catIcon(c.name, 22) + esc(c.name) + '<button class="x" data-act="delcat" data-name="' + esc(c.name) + '" aria-label="Remove ' + esc(c.name) + '">' + icon('x', 14) + '</button></span>';
  }).join('') + '<button class="chip" data-act="newcat-free">' + icon('plus', 14) + ' New category</button></div></div>';
  h += '<label class="field l2" for="threshold">Flag first-time merchants above ($)<input id="threshold" inputmode="decimal" value="' + esc(S.cfg.large_purchase_threshold) + '"></label>';
  h += '</div>';

  h += '<div class="section-head"><h2>Backup</h2></div><div class="card stack"><p class="small">Make an encrypted backup to move Hearth to another phone or keep a copy. You choose the passphrase; without it nobody, including you, can open the backup.</p>' +
    '<label class="field" for="pass">Passphrase<input id="pass" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label>' +
    '<div class="btns"><button class="btn primary" data-act="backup">Make backup</button><button class="btn" data-act="restore">Restore from backup</button></div>' +
    '<div id="backupOut"></div></div>';

  h += '<div class="section-head"><h2>Privacy</h2></div><div class="card stack"><div class="row"><span class="ico mint">' + icon('lock') + '</span><p class="small wrap">Hearth works on your device. Your transactions, budgets, goals and settings are stored only here. Hearth has no account, no ads, no tracking, and makes no network requests.</p></div>' +
    '<button class="btn danger" data-act="delete" style="justify-self:start">' + (confirmDelete ? 'Tap again to delete everything' : 'Delete everything') + '</button></div>';

  h += '<div class="section-head"><h2>About & research</h2></div><div class="card stack">' + T.research.map(function (r) { return '<div><h3>' + esc(r.h) + '</h3><p class="small mute">' + esc(r.p) + '</p></div>'; }).join('') +
    '<div><h3>Sources</h3><ul class="src small">' + T.sources.map(function (s) { return '<li>' + (s[1] ? '<a href="' + esc(s[1]) + '" target="_blank" rel="noopener">' + esc(s[0]) + '</a>' : esc(s[0])) + '</li>'; }).join('') + '</ul></div>' +
    '<p class="mute small">Hearth ' + esc(window.HEARTH_VERSION || '') + '. General information, not financial, tax or legal advice.</p></div>';
  return h;
}

// ------------------------------------------------------------------ backup (AES-GCM, key from passphrase via PBKDF2)
function b64(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
function unb64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
function keyFrom(pass, salt) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (k) {
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 210000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  });
}
function makeBackup(pass) {
  var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return keyFrom(pass, salt).then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(S))); })
    .then(function (ct) { return 'HEARTH1:' + b64(salt) + ':' + b64(iv) + ':' + b64(ct); });
}
function readBackup(text, pass) {
  var p = String(text).trim().split(':');
  if (p[0] !== 'HEARTH1' || p.length !== 4) return Promise.reject(new Error('format'));
  return keyFrom(pass, unb64(p[1])).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p[2]) }, k, unb64(p[3])); })
    .then(function (pt) { return migrate(JSON.parse(new TextDecoder().decode(pt))); });
}
function copyText(ta) {
  try { navigator.clipboard.writeText(ta.value).then(function () { toast('Copied'); }, function () { ta.select(); toast('Selected. Copy it with your keyboard or long-press.'); }); }
  catch (e) { ta.select(); toast('Selected. Copy it with your keyboard or long-press.'); }
}
ACT['backup'] = function () {
  var pass = $('#pass').value;
  if (pass.length < 8) return toast('Use a passphrase of at least 8 characters.');
  if (!window.crypto || !crypto.subtle) return toast('This browser can\'t encrypt backups.');
  makeBackup(pass).then(function (text) {
    $('#backupOut').innerHTML = '<label class="field" for="backupText">Your encrypted backup<textarea id="backupText" readonly>' + esc(text) + '</textarea></label>' +
      '<div class="btns"><button class="btn" data-act="copy">' + icon('copy', 16) + ' Copy</button>' + (NATIVE && NATIVE.saveFile ? '<button class="btn" data-act="save-file">Save file</button>' : '') + '</div>' +
      '<p class="mute small">Paste it into a note or email to yourself. It can only be opened with your passphrase.</p>';
  });
};
ACT['restore'] = function () {
  $('#backupOut').innerHTML = '<label class="field" for="restoreText">Paste your backup<textarea id="restoreText" placeholder="HEARTH1:..."></textarea></label>' +
    '<div class="btns"><button class="btn primary" data-act="restore-go">Restore</button><button class="btn" data-act="restore-file">Choose backup file</button></div><p class="small" id="restoreErr" role="alert"></p>';
};
ACT['restore-go'] = function () {
  var pass = $('#pass').value, text = $('#restoreText') ? $('#restoreText').value : '';
  if (!text.trim()) return toast('Paste a backup first.');
  readBackup(text, pass).then(function (st) { S = st; R = null; save(); toast('Restored ' + S.txns.length + ' transactions'); go('home'); },
    function () { $('#restoreErr').textContent = 'That passphrase doesn\'t open this backup, or the backup text is incomplete.'; });
};
ACT['restore-file'] = function () { $('#backupInput').click(); };
ACT['copy'] = function () { copyText($('#backupText')); };
ACT['save-file'] = function () { try { NATIVE.saveFile('hearth-backup-' + new Date().toISOString().slice(0, 10) + '.hearth', $('#backupText').value); } catch (x) { toast('Could not save the file'); } };
ACT['delete'] = function () {
  if (!confirmDelete) { confirmDelete = true; render(); setTimeout(function () { confirmDelete = false; if (current === 'more') render(); }, 5000); return; }
  try { localStorage.removeItem(KEY); } catch (x) { /* ignore */ }
  confirmDelete = false; S = defaults(); R = null; save(); toast('Everything deleted from this device'); go('more');
};
ACT['import'] = function () { $('#fileInput').click(); };
ACT['sample'] = function () { S = sampleState(); R = null; save(); go('home'); toast('Loaded sample data'); };

// ------------------------------------------------------------------ import
function importFiles(files) {
  var list = Array.prototype.slice.call(files || []);
  if (!list.length) return;
  var isPdf = function (f) { return /\.pdf$/i.test(f.name) || f.type === 'application/pdf'; };
  var pdfs = list.filter(isPdf), csvs = list.filter(function (f) { return !isPdf(f); });
  var csvDone = csvs.length ? Promise.all(csvs.map(function (f) { return f.text().then(function (t) { return { name: f.name, text: t }; }); })).then(importTexts) : Promise.resolve();
  csvDone.then(function () { if (pdfs.length) importPdfs(pdfs); });
}
function importTexts(items) {
  var msgs = [], batches = [];
  items.forEach(function (f) {
    var acct = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Account';
    var res = C.parseCSV(f.text, acct, 'auto');
    if (!res.transactions.length) { msgs.push(f.name + ': ' + (res.warnings[0] || 'no transactions found')); return; }
    batches.push({ name: f.name, txns: res.transactions, flipped: res.flipped });
    res.warnings.forEach(function (w) { msgs.push(f.name + ': ' + w); });
  });
  if (!batches.length) { openSheet('Nothing imported', '<p>' + msgs.map(esc).join('<br>') + '</p><p class="mute small">Hearth needs a CSV with a date column, a description column, and an amount (or debit and credit) column, or a PDF statement.</p>'); return; }
  commitImport(batches, msgs);
}
/* Add imported transactions (from CSV or PDF). The first real import replaces the sample data. */
function commitImport(batches, msgs) {
  if (!batches.length) return;
  var imports = S.sample ? [] : S.imports.slice(), base = S.sample ? [] : S.txns, all = [];
  batches.forEach(function (b) { all = all.concat(b.txns); imports.push({ name: b.name, rows: b.txns.length, flipped: b.flipped, at: new Date().toISOString().slice(0, 10) }); });
  if (S.sample) { var keepSettings = S.settings; S = defaults(); S.settings = keepSettings; }
  var m = C.merge(base, all);
  S.txns = m.transactions; S.sample = false; S.imports = imports;
  haptic('success'); changed(); go('home');
  toast('Added ' + m.added + ' transactions' + (m.skipped ? ', skipped ' + m.skipped + ' already imported' : '') + '.');
  if (msgs && msgs.length) openSheet('Imported with notes', '<p>' + msgs.map(esc).join('<br>') + '</p>');
}
