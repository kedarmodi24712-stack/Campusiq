/* Shared helpers: header, footer, auth state, compare tray, shortlist */
/* Google Analytics 4 — paste your Measurement ID to enable site-wide tracking. */
/* Get it free: analytics.google.com → Admin → Data Streams → Web stream → Measurement ID */
const GA_MEASUREMENT_ID = ''; // e.g. 'G-1A2B3C4D5E'
function trackEvent(name, params = {}) {
  try { if (window.gtag) gtag('event', name, params); } catch (e) { /* analytics off */ }
}
(function initGA() {
  if (!GA_MEASUREMENT_ID) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_MEASUREMENT_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', GA_MEASUREMENT_ID);
})();
/* AdSense — paste your IDs after Google approves you (see LAUNCH-GUIDE Step 6). */
/* 1) Create ad units in AdSense → 2) paste client + slot IDs below → 3) redeploy. */
const ADSENSE_CLIENT = ''; // e.g. 'ca-pub-1234567890123456'
const AD_SLOTS = { leaderboard: '', sidebar: '', infeed: '' }; // e.g. { leaderboard: '1234567890', ... }
(function initAds() {
  if (!ADSENSE_CLIENT) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADSENSE_CLIENT;
  s.crossOrigin = 'anonymous';
  document.head.appendChild(s);
})();
function hydrateAds(root) {
  if (!ADSENSE_CLIENT) return;
  (root || document).querySelectorAll('.ad-slot[data-ad]:not([data-done])').forEach(el => {
    const slot = AD_SLOTS[el.dataset.ad];
    if (!slot) return;
    el.dataset.done = '1';
    el.classList.add('live');
    const card = el.closest('.ad-card');
    if (card) card.classList.add('live');
    el.innerHTML = '<span class="ad-label">Advertisement</span><ins class="adsbygoogle" style="display:block" data-ad-client="' + ADSENSE_CLIENT + '" data-ad-slot="' + slot + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* ads blocked */ }
  });
}
new MutationObserver(() => hydrateAds()).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', () => hydrateAds());
const REGIONS = { india: 'India', usa: 'USA', uk: 'UK', australia: 'Australia', uae: 'UAE' };
const TIER_LABEL = { 1: 'Tier 1', 2: 'Tier 2', 3: 'Tier 3' };
const STREAM_LABEL = { science: 'Science', commerce: 'Commerce', both: 'Science + Commerce' };

async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
let ME = null;
async function loadMe() { try { ME = (await api('/api/me')).user; } catch (e) { ME = null; } return ME; }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function renderHeader(active = '') {
  const el = document.getElementById('site-header');
  if (!el) return;
  const userBtns = ME
    ? `<span style="font-size:13px;color:var(--mut)">Hi, <b>${esc(ME.name)}</b></span>
       ${ME.role === 'admin' ? `<a class="btn sm navy" href="/admin.html">Admin</a>` : ''}
       <a class="btn sm" href="/dashboard.html">Dashboard</a>
       <button class="btn sm" onclick="logout()">Logout</button>`
    : `<a class="btn sm" href="/login.html">Sign In</a><a class="btn sm primary" href="/signup.html">Join Free</a>`;
  el.innerHTML = `
  <div class="topbar"><div class="wrap">
    <span>🎓 After Class 12 · Science &amp; Commerce · India + USA · UK · Australia · UAE</span>
    <span><a href="/qa.html">Ask a Question</a><a href="/compare.html">Compare</a><a href="/dashboard.html">Shortlist</a></span>
  </div></div>
  <div class="header"><div class="wrap">
    <a class="logo" href="/" aria-label="CampusIQ home"><img src="/logo.svg" alt="CampusIQ Shiksha Guide"></a>
    <form class="hsearch" onsubmit="return headSearch(event)"><input id="hq" placeholder="Search colleges, cities, exams… e.g. BITS, Ahmedabad, CUET"><button>Search</button></form>
    <div class="hbtns"><button class="btn sm" id="themeBtn" title="Dark / light mode" onclick="toggleTheme()">${document.documentElement.dataset.theme === 'dark' ? '☀️' : '🌙'}</button>${userBtns}</div>
  </div></div>
  <div class="navstrip"><div class="wrap">
    <a href="/?stream=science" class="${active === 'sci' ? 'active' : ''}">🔬 Science Colleges</a>
    <a href="/?stream=commerce" class="${active === 'com' ? 'active' : ''}">💼 Commerce Colleges</a>
    <a href="/?region=india" class="${active === 'ind' ? 'active' : ''}">🇮🇳 Study in India</a>
    <a href="/?region=usa">🇺🇸 USA</a><a href="/?region=uk">🇬🇧 UK</a>
    <a href="/?region=australia">🇦🇺 Australia</a><a href="/?region=uae">🇦🇪 UAE</a>
    <a href="/compare.html" class="${active === 'cmp' ? 'active' : ''}">⚖️ Compare</a>
    <a href="/qa.html" class="${active === 'qa' ? 'active' : ''}">❓ Q&amp;A Forum</a>
    <a href="/master.html" class="${active === 'ai' ? 'active' : ''}">🎓 AI Master</a>
  </div></div>`;
}
function headSearch(e) {
  e.preventDefault();
  const q = document.getElementById('hq').value.trim();
  location.href = q ? '/?search=' + encodeURIComponent(q) : '/';
  return false;
}
async function logout() { await api('/api/logout', { method: 'POST' }); location.href = '/'; }

function renderFooter() {
  const el = document.getElementById('site-footer');
  if (!el) return;
  el.innerHTML = `
  <div class="footer"><div class="wrap">
    <div class="fgrid">
      <div><h4>CampusIQ Shiksha Guide</h4>
        <a href="/">Find colleges</a><a href="/compare.html">Compare colleges</a>
        <a href="/qa.html">Q&A forum</a><a href="/dashboard.html">My shortlist</a></div>
      <div><h4>By Stream</h4>
        <a href="/?stream=science">Science (BTech, BSc, MBBS)</a><a href="/?stream=commerce">Commerce (BCom, BBA, BMS)</a>
        <a href="/?stream=science&tier=1">Tier-1 Science</a><a href="/?stream=commerce&tier=1">Tier-1 Commerce</a><a href="/quiz.html">🧭 Find My Stream Quiz</a><a href="/master.html">🎓 AI Counselor (Master)</a></div>
      <div><h4>Study Abroad</h4>
        <a href="/?region=usa">Universities in USA</a><a href="/?region=uk">Universities in UK</a>
        <a href="/?region=australia">Universities in Australia</a><a href="/?region=uae">Universities in UAE</a></div>
      <div><h4>Account</h4>
        <a href="/login.html">Sign in</a><a href="/signup.html">Create account</a>
        <a href="/admin.html">Admin panel</a><a href="/contact.html">Contact us</a><a href="/about.html">About us</a><a href="/privacy.html">Privacy Policy</a></div>
    </div>
    <div class="copy">CampusIQ is a student guidance demo. Fees, cutoffs &amp; salaries marked * are indicative planning estimates — always verify on the official college website. Demo logins: admin@campusiq.in / admin123 · student@demo.in / demo123</div>
  </div></div>
  <div class="tray" id="tray"><div class="wrap" id="trayInner"></div></div>`;
  renderTray();
}

/* ---- compare tray (localStorage) ---- */
function getCmp() { try { return JSON.parse(localStorage.getItem('cmp') || '[]'); } catch (e) { return []; } }
function toggleCompare(id, name) {
  let c = getCmp();
  if (c.find(x => x.id === id)) c = c.filter(x => x.id !== id);
  else { if (c.length >= 4) { alert('You can compare up to 4 colleges.'); return; } c.push({ id, name }); }
  localStorage.setItem('cmp', JSON.stringify(c));
  trackEvent('compare_toggle', { college_id: id });
  renderTray();
  document.querySelectorAll(`[data-cmp="${id}"]`).forEach(b => b.classList.toggle('added', !!c.find(x => x.id === id)));
}
function renderTray() {
  const t = document.getElementById('tray'), inner = document.getElementById('trayInner');
  if (!t || !inner) return;
  const c = getCmp();
  if (!c.length) { t.classList.remove('show'); return; }
  t.classList.add('show');
  inner.innerHTML = `<b>Compare (${c.length}/4):</b>` + c.map(x =>
    `<span class="titem">${esc(x.name)}<button onclick="toggleCompare(${x.id},'')">✕</button></span>`).join('') +
    `<a class="btn primary sm" href="/compare.html">Compare Now →</a>`;
}

/* ---- shortlist ---- */
async function toggleShort(id, btn) {
  if (!ME) { location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search); return; }
  const adding = btn.dataset.saved !== '1';
  try {
    if (adding) await api('/api/shortlist/' + id, { method: 'POST' });
    else await api('/api/shortlist/' + id, { method: 'DELETE' });
    btn.dataset.saved = adding ? '1' : '0';
    btn.innerHTML = adding ? '♥ Shortlisted' : '♡ Shortlist';
    trackEvent(adding ? 'shortlist_add' : 'shortlist_remove', { college_id: id });
  } catch (e) { alert(e.message); }
}

/* ---- college card ---- */
function cardHTML(c, savedIds = new Set()) {
  const inCmp = !!getCmp().find(x => x.id === c.id);
  const saved = savedIds.has(c.id);
  const courses = (c.courses || []).slice(0, 3).map(x => x.name).join(' · ') || '—';
  return `<div class="card"><div class="strip ${c.streams}"></div>
    <span class="tier t${c.tier}">${TIER_LABEL[c.tier] || ''}</span>
    <h3><a href="/college/${c.slug}">${esc(c.name)}</a></h3>
    <div class="loc">📍 ${esc(c.city)}${c.state ? ', ' + esc(c.state) : ''} · ${esc(c.country)}</div>
    <div><span class="rating">★ ${c.rating}</span>
      <span class="badge-stream">${STREAM_LABEL[c.streams] || c.streams}</span></div>
    <div class="meta"><b>Courses:</b> <span style="font-size:12.5px">${esc(courses)}</span></div>
    <div class="meta"><b>Fees:</b> <span class="fee">${esc(c.fee_display || '—')}</span></div>
    <div class="meta" style="font-size:12.5px;color:var(--mut)"><b>Entry:</b> ${esc(c.exams || '—')}</div>
    <div class="actions">
      <a class="btn sm navy" href="/college/${c.slug}">View Details</a>
      <button class="btn sm" data-cmp="${c.id}" onclick="toggleCompare(${c.id},${JSON.stringify(c.name)})">${inCmp ? '✓ Comparing' : '⚖ Compare'}</button>
      <button class="btn sm" data-saved="${saved ? '1' : '0'}" onclick="toggleShort(${c.id},this)">${saved ? '♥ Shortlisted' : '♡ Shortlist'}</button>
    </div>
  </div>`;
}
function showErr(id, msg) { const e = document.getElementById(id); if (e) { e.textContent = msg; e.style.display = 'block'; } }
function showOk(id, msg) { const e = document.getElementById(id); if (e) { e.textContent = msg; e.style.display = 'block'; } }
/* load Campus IQ Master widget on every page */
(function () { const s = document.createElement('script'); s.src = '/js/master.js'; s.defer = true; document.head.appendChild(s);
  const c = document.createElement('link'); c.rel = 'canonical'; c.href = location.href.split('?')[0] + (location.search ? location.search : ''); document.head.appendChild(c); })();

/* theme + scroll FX + reveals + back-to-top */
function toggleTheme(){const d=document.documentElement.dataset.theme==='dark'?'':'dark';document.documentElement.dataset.theme=d;try{localStorage.setItem('theme',d)}catch(e){}const b=document.getElementById('themeBtn');if(b)b.textContent=d?'☀️':'🌙'}
window.addEventListener('scroll',()=>{const h=document.querySelector('.header');if(h)h.classList.toggle('scrolled',scrollY>10);const t=document.getElementById('toTop');if(t)t.style.display=scrollY>500?'flex':'none'},{passive:true});
(function(){const t=document.createElement('button');t.id='toTop';t.title='Back to top';t.textContent='↑';t.style.display='none';t.onclick=()=>scrollTo({top:0,behavior:'smooth'});document.body.appendChild(t)})();
const _io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('vis');_io.unobserve(e.target)}}),{threshold:.06});
function watchReveals(){document.querySelectorAll('.panel,.chead,.qitem,.form-card,.bigchat,.contact-side').forEach(el=>{if(!el.dataset.rv){el.dataset.rv='1';el.classList.add('rv');_io.observe(el)}})}
watchReveals();
new MutationObserver(()=>watchReveals()).observe(document.documentElement,{childList:true,subtree:true});
