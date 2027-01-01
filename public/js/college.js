const slug = location.pathname.split('/').pop();
let COLLEGE = null, REVIEWS = [];

document.querySelectorAll('#ctabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#ctabs button').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  renderPanel(b.dataset.t);
});

async function init() {
  await loadMe(); renderHeader(''); renderFooter();
  try {
    COLLEGE = (await api('/api/colleges/' + encodeURIComponent(slug))).college;
  } catch (e) { document.getElementById('chead').innerHTML = '<div class="empty">College not found. <a href="/">Go home</a></div>'; return; }
  document.title = COLLEGE.name + ' – CampusIQ';
  let saved = false;
  if (ME) { try { saved = (await api('/api/shortlist')).colleges.some(c => c.id === COLLEGE.id); } catch (e) {} }
  document.getElementById('chead').innerHTML = `
  <div class="chead">
    <div><span class="tier t${COLLEGE.tier}">${TIER_LABEL[COLLEGE.tier]}</span>
    <span class="badge-stream">${STREAM_LABEL[COLLEGE.streams]}</span>
    <span class="pill">${esc(REGIONS[COLLEGE.region] || COLLEGE.region)}</span></div>
    <h1 style="margin-top:8px">${esc(COLLEGE.name)}</h1>
    <div class="loc">📍 ${esc(COLLEGE.city)}${COLLEGE.state ? ', ' + esc(COLLEGE.state) : ''}, ${esc(COLLEGE.country)}</div>
    <div class="row">
      <div class="stat"><b>★ ${COLLEGE.avg_rating || COLLEGE.rating}</b><span>CampusIQ rating</span></div>
      <div class="stat f"><b>${esc(COLLEGE.fee_display || '—')}</b><span>Approx. fees / year*</span></div>
      <div class="stat"><b>${esc((COLLEGE.exams || '—').split(',')[0])}</b><span>Main entrance</span></div>
      <div class="stat"><b>${COLLEGE.review_count ?? 0}</b><span>Student reviews</span></div>
    </div>
    <div class="ctas">
      <button class="btn navy" onclick="toggleCompare(${COLLEGE.id},${JSON.stringify(COLLEGE.name)})">⚖ Add to Compare</button>
      <button class="btn primary" data-saved="${saved ? '1' : '0'}" onclick="toggleShort(${COLLEGE.id},this)">${saved ? '♥ Shortlisted' : '♡ Shortlist'}</button>
      ${COLLEGE.website ? `<a class="btn" target="_blank" rel="noopener" href="${esc(COLLEGE.website)}">Official Website ↗</a>` : ''}
      ${ME && ME.role === 'admin' ? `<a class="btn" href="/admin.html?edit=${COLLEGE.id}">✏ Edit (Admin)</a>` : ''}
    </div>
  </div>`;
  renderPanel('overview');
}

function renderPanel(t) {
  const c = COLLEGE, box = document.getElementById('cpanels');
  if (t === 'overview') box.innerHTML = `<div class="panel"><h3>About ${esc(c.name)}</h3>
    <p>${esc(c.about || 'Details coming soon.')}</p>
    <h3 style="margin-top:14px">Why students pick it</h3>
    <ul class="tick">${c.highlights.map(h => `<li>${esc(h)}</li>`).join('') || '<li>—</li>'}</ul></div>`;
  if (t === 'courses') box.innerHTML = `<div class="panel"><h3>Courses, Duration & Entry Route</h3>
    <table class="ftable"><tr><th>Course</th><th>Duration</th><th>Entry via</th></tr>
    ${c.courses.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.duration)}</td><td>${esc(x.exam)}</td></tr>`).join('') || '<tr><td colspan=3>—</td></tr>'}</table>
    <p style="margin-top:10px;font-size:13.5px">Approx. annual fees: <b class="fee">${esc(c.fee_display || '—')}</b></p></div>`;
  if (t === 'admissions') box.innerHTML = `<div class="panel"><h3>How to get in</h3>
    <p><b>Entrance / merit route:</b> ${esc(c.exams || '—'}</p>
    <ul class="tick" style="margin-top:8px">
      <li>Class 12 students apply in the admission window (typically Mar–Jul for India; Aug–Jan for abroad Fall intake).</li>
      <li>Keep boards + entrance prep parallel — most Tier-1 routes need both.</li>
      <li>Ask a question below if you want cutoff or document guidance.</li></ul>
    <div style="margin-top:12px"><a class="btn primary sm" href="/qa.html?ask=1&college=${c.id}">Ask about admission →</a></div></div>`;
  if (t === 'placements') box.innerHTML = `<div class="panel"><h3>Placements & Outcomes</h3>
    <ul class="tick">${c.placements.map(p => `<li>${esc(p)}</li>`).join('') || '<li>—</li>'}</ul>
    <p style="margin-top:10px;font-size:12.5px;color:var(--mut)">Historical, cohort-specific figures. A highest package is never a promise — compare medians, not headlines.</p></div>`;
  if (t === 'reviews') loadReviews(box);
  if (t === 'qa') loadQA(box);
}

async function loadReviews(box) {
  REVIEWS = (await api(`/api/colleges/${COLLEGE.id}/reviews`)).reviews;
  const mine = (r) => ME && (ME.id === r.user_id || ME.role === 'admin');
  box.innerHTML = `<div class="panel"><h3>Student Reviews (${REVIEWS.length})</h3>
  ${ME ? `<div class="field"><label>Write a review</label>
      <div class="frow"><input id="rvTitle" placeholder="Review headline">
      <select id="rvRating"><option value="5">★★★★★ 5</option><option value="4" selected>★★★★ 4</option><option value="3">★★★ 3</option><option value="2">★★ 2</option><option value="1">★ 1</option></select></div>
      <div style="height:8px"></div><textarea id="rvBody" placeholder="How are academics, campus life, placements?"></textarea>
      <div style="height:8px"></div><div class="frow"><input id="rvPros" placeholder="Pros (optional)"><input id="rvCons" placeholder="Cons (optional)"></div>
      <div style="height:8px"></div><button class="btn primary" onclick="postReview()">Post Review</button></div><hr style="margin:16px 0;border:0;border-top:1px solid var(--line)">`
    : `<p><a href="/login.html?next=${encodeURIComponent(location.pathname)}">Sign in</a> to write a review.</p><br>`}
  ${REVIEWS.map(r => `<div class="review" id="rev-${r.id}">
    <div class="rh"><div class="avatar">${esc((r.user_name || 'S')[0])}</div>
      <div><div class="rt">${esc(r.title)}</div><div class="rm">${esc(r.user_name)} · ${String(r.created_at).slice(0, 10)}</div></div>
      <span class="rating" style="margin-left:auto">★ ${r.rating}</span></div>
    <div style="font-size:14px">${esc(r.body)}</div>
    ${(r.pros || r.cons) ? `<div class="proscons"><div><b style="color:var(--green)">+ Pros:</b> ${esc(r.pros || '—')}</div><div><b style="color:#b91c1c">− Cons:</b> ${esc(r.cons || '—')}</div></div>` : ''}
    ${mine(r) ? `<div style="margin-top:8px"><button class="btn sm" onclick="editReview(${r.id})">Edit</button> <button class="btn sm danger" onclick="delReview(${r.id})">Delete</button></div>` : ''}
  </div>`).join('') || '<div class="empty">No reviews yet — be the first!</div>'}</div>`;
}
async function postReview() {
  const payload = { title: rvTitle.value.trim(), body: rvBody.value.trim(), rating: Number(rvRating.value), pros: rvPros.value.trim(), cons: rvCons.value.trim() };
  if (!payload.title || !payload.body) return alert('Please add a headline and review text.');
  await api(`/api/colleges/${COLLEGE.id}/reviews`, { method: 'POST', body: JSON.stringify(payload) });
  renderPanel('reviews');
}
async function delReview(id) {
  if (!confirm('Delete this review?')) return;
  await api('/api/reviews/' + id, { method: 'DELETE' });
  renderPanel('reviews');
}
async function editReview(id) {
  const r = REVIEWS.find(x => x.id === id);
  const title = prompt('Headline:', r.title); if (title === null) return;
  const body = prompt('Review:', r.body); if (body === null) return;
  const rating = prompt('Rating (1-5):', r.rating); if (rating === null) return;
  await api('/api/reviews/' + id, { method: 'PUT', body: JSON.stringify({ title, body, rating: Number(rating) }) });
  renderPanel('reviews');
}

async function loadQA(box) {
  const all = (await api('/api/questions')).questions.filter(q => q.college_id === COLLEGE.id);
  box.innerHTML = `<div class="panel"><h3>Questions about ${esc(COLLEGE.name)} (${all.length})</h3>
  <div style="margin-bottom:12px"><a class="btn primary sm" href="/qa.html?ask=1&college=${COLLEGE.id}">+ Ask a Question</a></div>
  ${all.map(q => `<div class="qitem"><h3><a href="/qa/${q.id}">${esc(q.title)}</a></h3>
    <div class="qm">Asked by ${esc(q.user_name)} · ${String(q.created_at).slice(0, 10)} · 💬 ${q.answer_count} answers</div></div>`).join('') || '<div class="empty">No questions yet — ask the first one!</div>'}</div>`;
}
init();
