/* Month in Review: a short full-screen story of the month. Tap right for next, left for back. */
var story = null;
function reviewSlides(rv) {
  var mn = monthOnly(rv.month), slides = [];
  slides.push({ g: 'g1', eyebrow: 'Your ' + mn + ' in review', big: fmt(rv.spending), line: 'spent in ' + mn + '.',
    foot: rv.change == null ? '' : 'That\'s ' + Math.abs(Math.round(rv.change)) + '% ' + (rv.change > 0 ? 'more' : 'less') + ' than ' + monthOnly(IN.addMonths(rv.month, -1)) + '.' });
  if (rv.topCategory) slides.push({ g: 'g2', eyebrow: 'Biggest category', big: rv.topCategory.name, line: fmt(rv.topCategory.value) + ', or ' + Math.round(rv.topCategory.share) + '% of everything you spent.',
    art: donut(rv.categories.map(function (c) { return { name: c.name, value: c.value, color: c.name === 'Everything else' ? '#cbd5e1' : catColor(c.name) }; }), Math.round(rv.topCategory.share) + '%', rv.topCategory.name, rv.topCategory.name) });
  if (rv.biggest) slides.push({ g: 'g3', eyebrow: 'Biggest purchase', big: fmt(rv.biggest.amount), line: titleCase(rv.biggest.merchant) + ' on ' + dateLabel(rv.biggest.date, true) + '.' });
  if (rv.regular) slides.push({ g: 'g4', eyebrow: 'Your regular', big: titleCase(rv.regular.merchant), line: plural(rv.regular.visits, 'visit') + ' this month.', foot: 'You spent the most on ' + rv.busiestDay + '.' });
  slides.push({ g: 'g5', eyebrow: 'Little things', big: plural(rv.noSpendDays, 'no-spend day'), line: 'Days with no shopping, eating out or other everyday spending.',
    foot: fmt(rv.subscriptions) + ' went to subscriptions' + (rv.newMerchants ? ', and you tried ' + plural(rv.newMerchants, 'new place') : '') + '.' });
  slides.push({ g: 'g6', eyebrow: rv.net >= 0 ? 'You kept' : 'You spent more than came in', big: fmt(Math.abs(rv.net)),
    line: rv.income ? (rv.net >= 0 ? Math.round(rv.savingsRate) + '% of your income stayed with you.' : 'Spending was ' + fmt(-rv.net) + ' over income.') : 'No income was found this month.',
    art: rv.income && rv.net >= 0 ? ring(Math.min(1, rv.savingsRate / 100), { size: 150, track: 'rgba(255,255,255,.22)', color: '#fff', label: Math.round(rv.savingsRate) + '%', sub: 'saved' }) : '' });
  return slides;
}
function renderStory() {
  var st = $('#story'), s = story.slides[story.i];
  st.className = 'story ' + s.g;
  st.innerHTML = '<div class="story-bars">' + story.slides.map(function (_, i) { return '<i class="' + (i < story.i ? 'done' : i === story.i ? 'now' : '') + '"></i>'; }).join('') + '</div>' +
    '<button class="icon-btn light story-close" data-act="story-close" aria-label="Close">' + icon('x', 20) + '</button>' +
    '<div class="story-body" aria-live="polite"><div class="eyebrow">' + esc(s.eyebrow) + '</div><div class="story-big">' + esc(s.big) + '</div><p>' + esc(s.line) + '</p>' + (s.art ? '<div class="story-art">' + s.art + '</div>' : '') + (s.foot ? '<p class="story-foot">' + esc(s.foot) + '</p>' : '') + '</div>' +
    '<button class="story-nav prev" data-act="story-prev" aria-label="Previous"></button><button class="story-nav next" data-act="story-next" aria-label="Next"></button>' +
    '<div class="story-hint">' + (story.i < story.slides.length - 1 ? 'Tap to continue' : '<button class="btn" data-act="story-close">Done</button>') + '</div>';
}
ACT['review'] = function (el) {
  var A = analyse(), m = el.dataset.month || A.lastMonth, rv = IN.review(A.t, m, A.subs.subscriptions);
  if (!rv) return;
  story = { slides: reviewSlides(rv), i: 0, month: m };
  $('#story').hidden = false; document.body.classList.add('no-scroll'); renderStory(); haptic('light');
  var c = $('.story-close'); c && c.focus();
};
ACT['story-next'] = function () { if (story.i < story.slides.length - 1) { story.i++; renderStory(); haptic('light'); } else ACT['story-close'](); };
ACT['story-prev'] = function () { if (story.i > 0) { story.i--; renderStory(); } };
ACT['story-close'] = function () {
  $('#story').hidden = true; $('#story').innerHTML = ''; document.body.classList.remove('no-scroll');
  if (story && S.reviewSeen !== story.month) { S.reviewSeen = story.month; story = null; changed(); } else story = null;
};
