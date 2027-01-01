async function init() {
  await loadMe(); renderHeader('cmp'); renderFooter();
  const ids = getCmp().map(x => x.id);
  const box = document.getElementById('cmpBox');
  if (!ids.length) { box.innerHTML = '<div class="empty">Nothing to compare yet.<br><br><a class="btn primary" href="/">Browse colleges →</a></div>'; return; }
  const { colleges } = await api('/api/colleges/compare?ids=' + ids.join(','));
  const bestFee = Math.min(...colleges.map(c => c.fee_inr || Infinity));
  const bestRate = Math.max(...colleges.map(c => c.rating || 0));
  const row = (label, fn, win) => `<tr><th>${label}</th>${colleges.map(c => `<td class="${win && win(c) ? 'winner' : ''}">${fn(c)}</td>`).join('')}</tr>`;
  box.innerHTML = `<div class="tscroll"><table class="cmp-table">
    ${row('College', c => `<b><a href="/college/${c.slug}">${esc(c.name)}</a></b><br><small>${esc(c.city)}, ${esc(c.country)}</small><br><button class="btn sm danger" style="margin-top:6px" onclick="rm(${c.id})">Remove</button>`)}
    ${row('Tier', c => TIER_LABEL[c.tier])}
    ${row('Streams', c => STREAM_LABEL[c.streams])}
    ${row('Rating', c => `★ ${c.rating}`, c => c.rating === bestRate)}
    ${row('Fees / year*', c => `<span class="fee">${esc(c.fee_display || '—')}</span>`, c => c.fee_inr === bestFee)}
    ${row('Entry via', c => esc(c.exams || '—'))}
    ${row('Top courses', c => c.courses.slice(0, 4).map(x => '• ' + esc(x.name)).join('<br>') || '—')}
    ${row('Highlights', c => c.highlights.slice(0, 3).map(h => '✓ ' + esc(h)).join('<br>') || '—')}
    ${row('Placements*', c => c.placements.slice(0, 2).map(p => '• ' + esc(p)).join('<br>') || '—')}
    ${row('', c => `<a class="btn sm navy" href="/college/${c.slug}">Full details →</a>`)}
  </table></div>
  <div class="disc">🟩 Green = best in this comparison. Fees & salaries are indicative estimates — verify officially.</div>`;
}
function rm(id) { toggleCompare(id, ''); init(); }
init();
