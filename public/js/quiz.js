/* Find My Stream quiz → verdict + matching colleges */
const QUESTIONS = [
  { q: '1/8 · Which subject do you enjoy the MOST?', opts: [
    ['Mathematics', { sci: 2, com: 1 }], ['Physics / Computers', { sci: 2 }],
    ['Biology / Chemistry', { med: 2, sci: 1 }], ['Accountancy / Business Studies', { com: 2 }],
    ['Economics', { com: 2, sci: 1 }], ['English / Arts', { com: 1, sci: 1 }]] },
  { q: '2/8 · Pick a dream project:', opts: [
    ['Build an app or robot', { sci: 2 }], ['Start a business / invest money', { com: 2 }],
    ['Solve a medical mystery', { med: 2 }], ['Launch a brand or YouTube channel', { com: 1, sci: 1 }]] },
  { q: '3/8 · Your stronger skill?', opts: [
    ['Logic & problem solving', { sci: 2 }], ['Numbers & money sense', { com: 2 }],
    ['Memory & caring for people', { med: 2 }], ['Communication & leadership', { com: 1, sci: 1 }]] },
  { q: '4/8 · Dream workplace?', opts: [
    ['Google / ISRO / tech startup', { sci: 2 }], ['Bank / stock market / my own company', { com: 2 }],
    ['Hospital / research lab', { med: 2, sci: 1 }], ['Not sure yet', { sci: 1, com: 1 }]] },
  { q: '5/8 · Entrance-exam appetite?', key: 'prep', opts: [
    ['Bring on JEE/NEET — I love competition', {}], ['One moderate exam (CUET/BITSAT/IPMAT) is fine', {}],
    ['Prefer direct merit-based admission', {}]] },
  { q: '6/8 · Yearly budget?', key: 'budget', opts: [
    ['Under ₹1L — govt / low-fee only', {}], ['Under ₹5L', {}], ['Under ₹25L', {}], ['₹25L+ / open to abroad', {}]] },
  { q: '7/8 · Study destination?', key: 'region', opts: [
    ['India', {}], ['USA', {}], ['UK', {}], ['Australia', {}], ['UAE', {}], ['Open to anywhere', {}]] },
  { q: '8/8 · Preferred city? (optional)', key: 'city', free: true, opts: [] },
];
const BUDGETS = [100000, 500000, 2500000, null];
const REGIONS = [null, null, null, null, null, null]; // resolved by index below
const REGION_VALS = ['india', 'usa', 'uk', 'australia', 'uae', null];
let qi = 0, score = { sci: 0, com: 0, med: 0 }, picks = {};

function renderQ() {
  document.getElementById('qbar').style.width = (qi / QUESTIONS.length * 100) + '%';
  const Q = QUESTIONS[qi], box = document.getElementById('qbody');
  if (Q.free) {
    box.innerHTML = `<h3>${Q.q}</h3><div class="field"><input id="qcity" placeholder="e.g. Ahmedabad, Mumbai — or leave blank"></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn" onclick="back()">← Back</button><button class="btn primary" onclick="freeNext()">See My Result 🎯</button><button class="btn" onclick="skipCity()">Skip</button></div>`;
    return;
  }
  box.innerHTML = `<h3>${Q.q}</h3>` + Q.opts.map((o, i) =>
    `<button class="btn block" style="margin:6px 0;text-align:left" onclick="answer(${i})">${esc(o[0])}</button>`).join('') +
    (qi ? `<button class="btn sm" style="margin-top:8px" onclick="back()">← Back</button>` : '');
}
function answer(i) {
  const Q = QUESTIONS[qi];
  Object.entries(Q.opts[i][1]).forEach(([k, v]) => score[k] += v);
  if (Q.key) picks[Q.key] = i;
  qi++;
  qi < QUESTIONS.length ? renderQ() : showResult();
}
function back() {
  if (!qi) return;
  qi--;
  const Q = QUESTIONS[qi];
  renderQ();
  // note: re-answering re-adds; reset scores from scratch is complex — instead rebuild by replay is overkill;
  // simple approach: subtract is unreliable after key picks; so restart scores when going back past Q4
  if (qi < 4) { score = { sci: 0, com: 0, med: 0 }; picks = {}; qi = 0; renderQ(); }
}
function freeNext() { picks.city = document.getElementById('qcity').value.trim(); showResult(); }
function skipCity() { picks.city = ''; showResult(); }

async function showResult() {
  document.getElementById('qbar').style.width = '100%';
  document.getElementById('quizBox').style.display = 'none';
  const box = document.getElementById('qresult');
  const win = score.med >= score.sci && score.med >= score.com ? 'med' : (score.sci >= score.com ? 'sci' : 'com');
  const budget = BUDGETS[picks.budget ?? 3];
  const region = REGION_VALS[picks.region ?? 5];
  const city = picks.city || '';
  const prepNote = ['You are built for Tier-1 entrance battles (JEE Adv / NEET / BITSAT).', 'Target CUET / BITSAT / NPAT / SET — strong Tier-1/2 options open up.', 'Focus on merit + private-test routes (Christ, Manipal, state counselling).'][picks.prep ?? 1];

  const VERDICT = {
    sci: { e: '🔬', t: 'Science — Engineering & Technology', d: 'Your brain loves logic, building and problem-solving. The BTech route (plus BSc Research for the curious) fits you best.', road: 'JEE Main → NITs/DTU/DA-IICT · BITSAT → BITS · JEE Advanced → IITs · Or SAT → USA/UK universities.', stream: 'science', search: '' },
    med: { e: '🩺', t: 'Science — Medical & Life Sciences', d: 'You care deeply and memorise well — the NEET / life-sciences path is calling. MBBS, Biotech, Nursing and Research all suit you.', road: 'NEET-UG → AIIMS + govt & private medical colleges. Keep BSc life-sciences as a parallel backup.', stream: 'science', search: 'MBBS' },
    com: { e: '💼', t: 'Commerce — Business & Finance', d: 'Money, markets and leadership excite you. BCom(H) + CA, BBA/BMS, or Economics will turn that into a career.', road: 'CUET → SRCC/Hindu (DU) · IPMAT → IIM 5-yr MBA · NPAT/SET → NMIMS/Christ/Symbiosis · CA Foundation alongside BCom.', stream: 'commerce', search: '' },
  };
  const V = VERDICT[win];
  trackEvent('quiz_complete', { stream: V.stream });
  box.innerHTML = `<div class="panel" style="text-align:center"><div style="font-size:52px">${V.e}</div>
    <h2 style="color:var(--navy)">You are: ${V.t}</h2><p>${V.d}</p>
    <p style="font-size:13.5px"><b>Your roadmap:</b> ${V.road}</p>
    <p style="font-size:13.5px"><b>Prep style:</b> ${prepNote}</p>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px">
      <a class="btn primary" href="/master.html?q=${encodeURIComponent(`I got ${V.t} in the stream quiz${city ? ' in ' + city : ''}${budget ? ' under ₹' + (budget / 100000) + 'L' : ''} — suggest colleges')}&lang=en">Discuss with Master 🎓</a>
      <button class="btn" onclick="location.reload()">↻ Retake Quiz</button></div></div>
    <div class="sec-head"><h2><span class="bar"></span>Colleges matched to you</h2></div>
    <div class="grid" id="qcols"><div class="empty">Finding your colleges…</div></div>`;

  try {
    const p = new URLSearchParams({ stream: V.stream, sort: 'rating', limit: 24 });
    if (V.search) p.set('search', V.search);
    if (region) p.set('region', region);
    if (city) p.set('city', city);
    let cols = (await api('/api/colleges?' + p.toString())).colleges;
    if (budget) { const f = cols.filter(c => c.fee_inr && c.fee_inr <= budget); if (f.length >= 3) cols = f; }
    cols = cols.slice(0, 6);
    let saved = new Set();
    if (ME) { try { saved = new Set((await api('/api/shortlist')).colleges.map(c => c.id)); } catch (e) { /* */ } }
    document.getElementById('qcols').innerHTML = cols.map(c => cardHTML(c, saved)).join('') || '<div class="empty">No exact matches — try the full search.</div>';
  } catch (e) { document.getElementById('qcols').innerHTML = '<div class="empty">Could not load colleges. Try again.</div>'; }
  renderTray();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
(async function () { await loadMe(); renderHeader(''); renderFooter(); renderQ(); })();
