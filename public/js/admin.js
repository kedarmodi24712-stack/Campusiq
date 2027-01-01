let ALL = [];
async function init() {
  await loadMe(); renderHeader(''); renderFooter();
  if (!ME || ME.role !== 'admin') {
    document.querySelector('.section').innerHTML = '<div class="empty">⛔ Admin only.<br><br><a class="btn navy" href="/login.html?next=/admin.html">Sign in as admin</a><br><br><small>Demo: admin@campusiq.in / admin123</small></div>';
    return;
  }
  await refresh();
  loadMsgs();
  const edit = new URLSearchParams(location.search).get('edit');
  if (edit) openModal(Number(edit));
}
async function refresh() {
  const d = await api('/api/colleges?limit=100&sort=name');
  // paginate through all
  ALL = d.colleges;
  let p = 2;
  while (ALL.length < d.total) {
    const nx = await api(`/api/colleges?limit=100&sort=name&page=${p}`);
    ALL = ALL.concat(nx.colleges); p++;
  }
  adminSearch();
}
function adminSearch() {
  const q = (document.getElementById('aq').value || '').toLowerCase();
  const rows = ALL.filter(c => !q || c.name.toLowerCase().includes(q) || (c.city || '').toLowerCase().includes(q));
  document.getElementById('adminBox').innerHTML = `<p style="margin-bottom:10px;color:var(--mut);font-size:13.5px">${rows.length} of ${ALL.length} colleges</p>
  <div class="tscroll"><table class="admin-table"><tr><th>ID</th><th>Name</th><th>City · Country</th><th>Tier</th><th>Stream</th><th>Fees</th><th>★</th><th>Actions</th></tr>
  ${rows.map(c => `<tr><td>${c.id}</td><td><a href="/college/${c.slug}">${esc(c.name)}</a></td>
    <td>${esc(c.city)} · ${esc(c.country)}</td><td>T${c.tier}</td><td>${c.streams}</td>
    <td>${esc(c.fee_display)}</td><td>${c.rating}</td>
    <td style="white-space:nowrap"><button class="btn sm" onclick="openModal(${c.id})">Edit</button>
    <button class="btn sm danger" onclick="delCollege(${c.id},${JSON.stringify(c.name)})">Delete</button></td></tr>`).join('')}
  </table></div>`;
}
function openModal(id) {
  document.getElementById('merr').style.display = 'none';
  const m = id ? ALL.find(x => x.id === id) : null;
  document.getElementById('mTitle').textContent = m ? 'Edit College #' + m.id : 'Add College';
  mId.value = m ? m.id : '';
  mName.value = m ? m.name : ''; mWeb.value = m ? m.website : '';
  mCity.value = m ? m.city : ''; mState.value = m ? m.state : '';
  mCountry.value = m ? m.country : 'India'; mRegion.value = m ? m.region : 'india';
  mTier.value = m ? m.tier : 2; mStreams.value = m ? m.streams : 'science';
  mFeeD.value = m ? m.fee_display : ''; mFee.value = m ? m.fee_inr : 0;
  mRating.value = m ? m.rating : 4.0; mExams.value = m ? m.exams : '';
  mCourses.value = m ? m.courses.map(x => `${x.name} · ${x.duration} · ${x.exam}`).join('\n') : '';
  mAbout.value = m ? m.about : '';
  mHigh.value = m ? m.highlights.join('\n') : '';
  mPlace.value = m ? m.placements.join('\n') : '';
  mFeat.checked = m ? !!m.featured : false;
  document.getElementById('modal').classList.add('show');
}
function closeModal() { document.getElementById('modal').classList.remove('show'); }
async function saveCollege() {
  const courses = mCourses.value.split('\n').map(s => s.trim()).filter(Boolean).map(line => {
    const [name, duration, exam] = line.split('·').map(s => (s || '').trim());
    return { name: name || line, duration: duration || '', exam: exam || '' };
  });
  const payload = {
    name: mName.value.trim(), website: mWeb.value.trim(), city: mCity.value.trim(), state: mState.value.trim(),
    country: mCountry.value.trim(), region: mRegion.value, tier: Number(mTier.value), streams: mStreams.value,
    fee_display: mFeeD.value.trim(), fee_inr: Number(mFee.value) || 0, rating: Number(mRating.value) || 4.0,
    exams: mExams.value.trim(), courses, about: mAbout.value.trim(),
    highlights: mHigh.value.split('\n').map(s => s.trim()).filter(Boolean),
    placements: mPlace.value.split('\n').map(s => s.trim()).filter(Boolean),
    featured: mFeat.checked
  };
  if (!payload.name) return showErr('merr', 'Name is required.');
  try {
    if (mId.value) await api('/api/colleges/' + mId.value, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/api/colleges', { method: 'POST', body: JSON.stringify(payload) });
    closeModal(); refresh();
  } catch (e) { showErr('merr', e.message); }
}
async function delCollege(id, name) {
  if (!confirm(`Delete "${name}"?\n\nIts reviews, shortlists & Q&A links will also be removed.`)) return;
  await api('/api/colleges/' + id, { method: 'DELETE' });
  refresh();
}
document.getElementById('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
init();

async function loadMsgs() {
  try {
    const { messages } = await api('/api/contact');
    document.getElementById('msgBox').innerHTML = messages.length ? messages.map(m =>
      `<div class="review"><div class="rh"><div class="avatar">${esc((m.name || '?')[0])}</div><div><div class="rt">${esc(m.name)} <span class="rm">&lt;${esc(m.email)}&gt;</span></div><div class="rm">${String(m.created_at).slice(0, 16)}</div></div><button class="btn sm danger" style="margin-left:auto" onclick="delMsg(${m.id})">Delete</button></div><div style="font-size:14px">${esc(m.message)}</div></div>`).join('')
      : '<div class="empty">No messages yet.</div>';
  } catch (e) { document.getElementById('msgBox').innerHTML = '<div class="empty">Could not load messages.</div>'; }
}
async function delMsg(id) { if (!confirm('Delete this message?')) return; await api('/api/contact/' + id, { method: 'DELETE' }); loadMsgs(); }
