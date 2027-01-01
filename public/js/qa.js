let QS = [];
async function init() {
  await loadMe(); renderHeader('qa'); renderFooter();
  QS = (await api('/api/questions')).questions;
  renderQs();
  const cols = (await api('/api/colleges?limit=100&sort=name')).colleges;
  document.getElementById('qCollege').innerHTML = '<option value="">— General question —</option>' +
    cols.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  const u = new URLSearchParams(location.search);
  if (u.get('ask')) {
    if (!ME) { location.href = '/login.html?next=' + encodeURIComponent('/qa.html?ask=1' + (u.get('college') ? '&college=' + u.get('college') : '')); return; }
    document.getElementById('askBox').style.display = 'block';
    if (u.get('college')) document.getElementById('qCollege').value = u.get('college');
  }
}
function renderQs() {
  const q = (document.getElementById('qSearch').value || '').toLowerCase();
  const list = QS.filter(x => !q || x.title.toLowerCase().includes(q) || (x.body || '').toLowerCase().includes(q));
  document.getElementById('qlist').innerHTML = list.map(x => `<div class="qitem">
    <h3><a href="/qa/${x.id}">${esc(x.title)}</a></h3>
    <div class="qm">Asked by <b>${esc(x.user_name)}</b> · ${String(x.created_at).slice(0, 10)} · 💬 ${x.answer_count} answers
    ${x.college_name ? ` · 🏛 <a href="/college/${x.college_slug}">${esc(x.college_name)}</a>` : ''}</div>
  </div>`).join('') || '<div class="empty">No questions found.</div>';
}
function toggleAsk() {
  if (!ME) { location.href = '/login.html?next=/qa.html%3Fask%3D1'; return; }
  const b = document.getElementById('askBox');
  b.style.display = b.style.display === 'none' ? 'block' : 'none';
}
async function postQ() {
  const title = qTitle.value.trim();
  if (!title) return showErr('qerr', 'Please write a question title.');
  try {
    await api('/api/questions', { method: 'POST', body: JSON.stringify({ title, body: qBody.value.trim(), college_id: qCollege.value || null }) });
    location.reload();
  } catch (e) { showErr('qerr', e.message); }
}
init();
