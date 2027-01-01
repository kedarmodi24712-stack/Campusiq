let page = 1, stream = '', done = false, savedIds = new Set();
const LIM = 24;

function heroGo(e) {
  e.preventDefault();
  document.getElementById('fSearch').value = document.getElementById('heroQ').value.trim();
  applyFilters();
  document.getElementById('results').scrollIntoView({ behavior: 'smooth' });
  return false;
}
function checked(name) { return [...document.querySelectorAll(`input[name=${name}]:checked`)].map(x => x.value); }

async function loadStats() {
  try {
    const s = await api('/api/stats');
    document.getElementById('heroStats').innerHTML =
      `<div><b data-n="${s.total}">0+</b><span>Colleges & Universities</span></div>
       <div><b data-n="${s.india}">0+</b><span>Across India (T1–T3)</span></div>
       <div><b data-n="${s.abroad}">0</b><span>USA · UK · Aus · UAE</span></div>
       <div><b data-n="${s.cities}">0+</b><span>Cities covered</span></div>
       <div><b data-n="${s.reviews + s.questions}">0+</b><span>Reviews & Questions</span></div>`;
  } catch (e) { /* ignore */ }
  countUp();
}

function buildQuery(resetPage) {
  if (resetPage) page = 1;
  const tiers = checked('tier'), regions = checked('region');
  const p = new URLSearchParams({
    search: document.getElementById('fSearch').value.trim(),
    city: document.getElementById('fCity').value.trim(),
    sort: document.getElementById('sort').value,
    page, limit: LIM
  });
  if (stream) p.set('stream', stream);
  // API takes single tier/region; prefer first checked, else blank
  if (tiers.length === 1) p.set('tier', tiers[0]);
  if (regions.length === 1) p.set('region', regions[0]);
  p._tiers = tiers; p._regions = regions;
  return p;
}

async function fetchColleges(reset) {
  const p = buildQuery(reset);
  const box = document.getElementById('results');
  if (reset) box.innerHTML = Array(6).fill('<div class="card"><div class="skl" style="height:20px;width:70%"></div><div class="skl" style="height:12px"></div><div class="skl" style="height:12px;width:55%"></div><div class="skl" style="height:34px;width:45%"></div></div>').join('');
  let all = [];
  // multi-select: fan out when multiple tiers/regions checked
  const tiers = p._tiers.length ? p._tiers : [''];
  const regions = p._regions.length ? p._regions : [''];
  const budget = Number(document.getElementById('fBudget').value) || 0;
  for (const t of tiers) for (const r of regions) {
    const q = new URLSearchParams(p);
    q.delete('tier'); q.delete('region');
    if (t) q.set('tier', t);
    if (r) q.set('region', r);
    const d = await api('/api/colleges?' + q.toString());
    all = all.concat(d.colleges);
    document.getElementById('count').textContent = `Showing ${all.length}${tiers.length * regions.length > 1 ? '+' : ` of ${d.total}`} colleges`;
  }
  if (budget) all = all.filter(c => c.fee_inr && c.fee_inr <= budget);
  const sort = document.getElementById('sort').value;
  if (sort === 'fees_low') all.sort((a, b) => (a.fee_inr || 1e12) - (b.fee_inr || 1e12));
  if (sort === 'fees_high') all.sort((a, b) => (b.fee_inr || 0) - (a.fee_inr || 0));
  if (sort === 'rating') all.sort((a, b) => b.rating - a.rating);
  if (sort === 'tier') all.sort((a, b) => a.tier - b.tier || b.rating - a.rating);
  if (sort === 'name') all.sort((a, b) => a.name.localeCompare(b.name));
  if (reset) box.innerHTML = '';
  document.getElementById('moreBtn').style.display = (tiers.length * regions.length > 1 || all.length < LIM) ? 'none' : '';
  if (reset && !all.length) box.innerHTML = '<div class="empty">No colleges match these filters. Try widening your search.</div>';
  let html = '';
  all.forEach((c, i) => { html += cardHTML(c, savedIds); if ((i + 1) % 8 === 0) html += '<div class="card ad-card"><div class="ad-slot" data-ad="infeed"></div></div>'; });
  box.insertAdjacentHTML('beforeend', html);
  [...box.children].forEach((el, i) => el.style.setProperty('--d', ((i % LIM) * 45) + 'ms'));
}

function applyFilters() { fetchColleges(true); }
function loadMore() { page++; fetchColleges(false); }
function resetFilters() {
  document.querySelectorAll('.filters input[type=checkbox]').forEach(x => x.checked = false);
  document.getElementById('fSearch').value = ''; document.getElementById('fCity').value = '';
  document.getElementById('fBudget').value = ''; setStream('');
}

function setStream(s) {
  stream = s;
  document.querySelectorAll('#streamTabs button').forEach(b => b.classList.toggle('active', b.dataset.s === s));
  fetchColleges(true);
}
document.querySelectorAll('#streamTabs button').forEach(b => b.onclick = () => setStream(b.dataset.s));

(async function init() {
  await loadMe(); renderHeader('home'); renderFooter(); loadStats();
  if (ME) { try { savedIds = new Set((await api('/api/shortlist')).colleges.map(c => c.id)); } catch (e) {} }
  // read URL params (?stream=, ?region=, ?search=, ?tier=)
  const u = new URLSearchParams(location.search);
  if (u.get('search')) document.getElementById('fSearch').value = u.get('search');
  if (u.get('region')) { const cb = document.querySelector(`input[name=region][value="${u.get('region')}"]`); if (cb) cb.checked = true; }
  if (u.get('tier')) { const cb = document.querySelector(`input[name=tier][value="${u.get('tier')}"]`); if (cb) cb.checked = true; }
  const s = u.get('stream') || '';
  document.querySelectorAll('#streamTabs button').forEach(b => b.classList.toggle('active', b.dataset.s === s));
  stream = s;
  fetchColleges(true);
  loadTicker();
})();

function countUp() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('#heroStats b[data-n]').forEach(b => {
    const target = Number(b.dataset.n) || 0;
    const suffix = b.textContent.includes('+') ? '+' : '';
    if (reduce || !target) { b.textContent = target + suffix; return; }
    const t0 = performance.now(), dur = 1200;
    (function step(t) {
      const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      b.textContent = Math.round(target * e) + suffix;
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  });
}
async function loadTicker() {
  try {
    const { colleges } = await api('/api/colleges/featured');
    const items = colleges.map(c => `<span>★ <b>${c.rating}</b> ${esc(c.name)} · ${esc(c.city)}</span>`).join('');
    document.getElementById('tickerTrack').innerHTML = items + items;
  } catch (e) { /* ignore */ }
}
