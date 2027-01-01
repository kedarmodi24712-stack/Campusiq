let view = (location.hash || '#shortlist').slice(1);
document.querySelectorAll('.side a[data-v]').forEach(a => a.onclick = () => {
  view = a.dataset.v;
  document.querySelectorAll('.side a').forEach(x => x.classList.remove('active'));
  a.classList.add('active'); render();
});
async function init() {
  await loadMe(); renderHeader('');
  if (!ME) { location.href = '/login.html?next=/dashboard.html'; return; }
  renderFooter();
  document.getElementById('who').textContent = ME.name + ' · ' + ME.email;
  if (ME.role === 'admin') document.getElementById('adminLink').style.display = 'block';
  document.querySelectorAll('.side a').forEach(x => x.classList.toggle('active', x.dataset.v === view));
  render();
}
async function render() {
  const box = document.getElementById('dbox');
  if (view === 'shortlist') {
    const { colleges } = await api('/api/shortlist');
    const ids = new Set(colleges.map(c => c.id));
    box.innerHTML = `<div class="sec-head"><h2>♥ My Shortlist (${colleges.length})</h2><a class="btn sm primary" href="/">+ Add colleges</a></div>
    ${colleges.length ? `<div class="grid">` + colleges.map(c => cardHTML(c, ids)).join('') + `</div>` : '<div class="empty">No shortlisted colleges yet.<br><br><a class="btn primary" href="/">Find colleges →</a></div>'}`;
  }
  if (view === 'reviews') {
    const { reviews } = await api('/api/my/reviews');
    box.innerHTML = `<div class="sec-head"><h2>✍ My Reviews (${reviews.length})</h2></div>` +
      (reviews.map(r => `<div class="review"><div class="rh"><span class="rating">★ ${r.rating}</span>
        <div><div class="rt">${esc(r.title)}</div><div class="rm">on <a href="/college/${r.college_slug}">${esc(r.college_name)}</a> · ${String(r.created_at).slice(0, 10)}</div></div></div>
        <div style="font-size:14px">${esc(r.body)}</div>
        <div style="margin-top:8px"><a class="btn sm" href="/college/${r.college_slug}">Open college</a>
        <button class="btn sm danger" onclick="delMyReview(${r.id})">Delete</button></div></div>`).join('') || '<div class="empty">You have not written any reviews yet.</div>');
  }
  if (view === 'questions') {
    const { questions } = await api('/api/my/questions');
    box.innerHTML = `<div class="sec-head"><h2>❓ My Questions (${questions.length})</h2><a class="btn sm primary" href="/qa.html?ask=1">+ Ask</a></div>` +
      (questions.map(q => `<div class="qitem"><h3><a href="/qa/${q.id}">${esc(q.title)}</a></h3>
        <div class="qm">${String(q.created_at).slice(0, 10)} · 💬 ${q.answer_count} answers
        <button class="btn sm danger" style="margin-left:8px" onclick="delMyQ(${q.id})">Delete</button></div></div>`).join('') || '<div class="empty">You have not asked anything yet.</div>');
  }
  renderTray();
}
async function delMyReview(id) { if (!confirm('Delete this review?')) return; await api('/api/reviews/' + id, { method: 'DELETE' }); render(); }
async function delMyQ(id) { if (!confirm('Delete this question and its answers?')) return; await api('/api/questions/' + id, { method: 'DELETE' }); render(); }
init();
