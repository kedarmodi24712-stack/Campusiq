/* Campus IQ Master — built-in AI counselor engine.
   Understands natural language, queries the SQLite college DB, and replies
   with guidance + structured college cards. Optionally upgrades to a real LLM
   if OPENAI_API_KEY is set (falls back to local engine on any failure). */
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

const STOP = new Set(('university,universities,college,colleges,institute,institutes,school,schools,of,the,a,an,for,with,and,centre,center,campus,new,old,saint,st,shri,sri,faculty,department,technology,tech,science,sciences,commerce,business,management,studies,study,national,international,delhi,mumbai,chennai,btech,bba,bcom,bms,bca,mtech,mba,bdes,bsc,mbbs,bpharm,pgdm,honours,hons'.split(',')));

let CACHE = { at: 0, colleges: [], cities: [] };
function getIndex(db) {
  if (Date.now() - CACHE.at < 60000 && CACHE.colleges.length) return CACHE;
  const colleges = db.prepare('SELECT id,name,slug,city,state,country,region,tier,streams,fee_inr,fee_display,rating,exams,about FROM colleges').all();
  colleges.forEach(c => {
    const n = norm(c.name);
    const aliases = new Set([n, norm(c.name.replace(/\(.*?\)/g, ''))]);
    const paren = c.name.match(/\(([^)]+)\)/);
    if (paren) aliases.add(norm(paren[1]));
    // acronyms students actually use: IIT, PDEU, DTU, LSE, SUNY...
    (c.name.match(/[A-Z]{2,}/g) || []).forEach(a => { const k = norm(a); if (k.length >= 2) aliases.add(k); });
    // first word is usually the brand: iisc, christ, ashoka, nirma, bits...
    const fw = n.split(' ')[0];
    if (fw.length >= 4 && !STOP.has(fw)) aliases.add(fw);
    // distinctive tokens (len>=5, not stopwords)
    c._tokens = n.split(' ').filter(t => t.length >= 5 && !STOP.has(t));
    c._aliases = [...aliases].filter(a => a.length >= 3);
  });
  const cities = db.prepare('SELECT DISTINCT city FROM colleges').all().map(r => r.city).filter(Boolean).sort((a, b) => b.length - a.length);
  CACHE = { at: Date.now(), colleges, cities };
  return CACHE;
}

function mentionScore(text, c) {
  const t = ' ' + norm(text) + ' ';
  let score = 0;
  for (const a of c._aliases) {
    if (a.length >= 4 && t.includes(' ' + a + ' ')) score += 100 + a.length;
    else if (a.length >= 6 && t.includes(a)) score += 60 + a.length;
    else if (a.length >= 2 && t.includes(' ' + a + ' ')) score += 50 + a.length;
  }
  for (const tok of c._tokens) {
    if (t.includes(' ' + tok + ' ')) score += 30 + tok.length;
  }
  return score;
}
function findMentions(text, colleges, min = 30) {
  return colleges.map(c => ({ c, s: mentionScore(text, c) }))
    .filter(x => x.s >= min).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.c);
}

/* ---------- entity extraction ---------- */
const EXAM_KB = {
  'jee main': 'JEE Main — NTA test for NITs, IIITs, DTU/NSUT & JEE Advanced qualification. ~300 marks, 2 sessions (Jan + Apr). 95+ percentile opens top NITs.',
  'jee advanced': 'JEE Advanced — only for JEE Main qualifiers (~top 2.5L). The single gateway to all IITs. Extremely conceptual; needs 2-yr prep.',
  'neet': 'NEET-UG — the only gateway to MBBS/BDS/Ayurveda seats in India (AIIMS included). 720 marks, NCERT Biology is the bible.',
  'cuet': 'CUET-UG — NTA test for DU (SRCC, Hindu, Hansraj…), BHU, Allahabad & 250+ universities. Domain subjects + English + GT.',
  'bitsat': 'BITSAT — online test for BITS Pilani/Goa/Hyderabad. Speed-based (~130 Qs); 280+ is a safe CSE-ish score at Goa/Hyd.',
  'sat': 'SAT — US undergrad aptitude test (1600 scale). Optional at many US universities, but 1500+ boosts merit scholarships. Required again at MIT & a few.',
  'ielts': 'IELTS/TOEFL — English tests for USA/UK/Australia/UAE. IELTS 6.5–7.5 bands works for most UG admits.',
  'ipmat': 'IPMAT — IIM Indore/Rohtak test for 5-yr Integrated BBA+MBA right after Class 12. Quant + Verbal.',
  'ca foundation': 'CA Foundation — ICAI entry test for the Chartered Accountancy route (4 attempts/yr after Class 12). Pairs well with BCom.',
  'gmat': 'GMAT is for MBA/PG, not UG. After Class 12, focus on SAT (USA), UCAS (UK) or CUET/IPMAT (India) instead.',
};
function detectExam(text) {
  const t = norm(text);
  if (/jee\s*adv/.test(t)) return 'jee advanced';
  if (/jee|iit\s*jee|mains?\b/.test(t) && /jee|main|iit/.test(t)) return 'jee main';
  if (/neet/.test(t)) return 'neet';
  if (/cuet/.test(t)) return 'cuet';
  if (/bitsat/.test(t)) return 'bitsat';
  if (/\bsat\b/.test(t)) return 'sat';
  if (/ielts|toefl|pte/.test(t)) return 'ielts';
  if (/ipmat/.test(t)) return 'ipmat';
  if (/ca\s*foundation|\bca\b.*(after|route|course)/.test(t)) return 'ca foundation';
  return null;
}
function detectStream(text) {
  const t = ' ' + norm(text) + ' ';
  if (/\bpcm\b|\bpcb\b/.test(t)) return 'science';
  const sci = ['btech', 'b tech', ' be ', 'engineering', 'bsc', 'b sc', ' mbbs', 'medical', 'neet', 'jee', 'computer science', ' cse ', 'data science', 'physics', 'chemistry', 'biology', 'science'];
  const com = ['bcom', 'b com', ' bba', ' bms', 'commerce', 'business', 'finance', 'economics', ' eco ', 'management', 'accounting', ' ca ', 'chartered', 'marketing'];
  const has = (arr) => arr.some(k => t.includes(k.replace(/\s/g, ' ')));
  const s = has(sci), c = has(com);
  if (s && c) return 'either';
  if (s) return 'science';
  if (c) return 'commerce';
  return null;
}
function detectRegion(text) {
  const t = norm(text);
  if (/\b(usa|america|united states|new york|california|texas|boston)\b/.test(t)) return 'usa';
  if (/\b(uk|britain|england|london|scotland)\b/.test(t)) return 'uk';
  if (/\b(australia|sydney|melbourne)\b/.test(t)) return 'australia';
  if (/\b(uae|dubai|abu dhabi|sharjah)\b/.test(t)) return 'uae';
  if (/\b(abroad|foreign|outside india|international)\b/.test(t)) return 'abroad';
  if (/\bindia\b/.test(t)) return 'india';
  return null;
}
function detectCity(text, cities) {
  const t = ' ' + norm(text) + ' ';
  for (const city of cities) {
    const c = norm(city);
    if (c.length >= 3 && t.includes(' ' + c + ' ')) return city;
  }
  return null;
}
function detectTier(text) {
  const t = norm(text);
  const m = t.match(/tier\s*[- ]?\s*([123])/);
  if (m) return Number(m[1]);
  if (/\b(elite|premier|iit level|dream|iv league)\b/.test(t)) return 1;
  if (/\b(budget|cheap|affordable|low fee|emerging)\b/.test(t)) return 3;
  return null;
}
function detectBudget(text) {
  const t = norm(text);
  const m = t.match(/(?:under|below|within|less than|budget|max|upto|up to|around)\s*(?:rs\.?|rs|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(lakh|lac|l\b|k\b|thousand|crore|cr)?/);
  if (!m) return null;
  let v = parseFloat(m[1]);
  const u = m[2] || '';
  if (u.startsWith('l')) v *= 100000;
  else if (u.startsWith('k') || u === 'thousand') v *= 1000;
  else if (u.startsWith('c')) v *= 10000000;
  else if (v < 1000) v *= 100000; // "under 5" => 5 lakh
  return Math.round(v);
}
function detectCount(text) {
  const m = norm(text).match(/\b(top|first|best|show|list|suggest|give|10|8|7|6|5|4|3)\b\s*(\d{1,2})?/);
  if (!m) return 6;
  const n = m[2] ? Number(m[2]) : (/\d/.test(m[1]) ? Number(m[1]) : 6);
  return Math.min(Math.max(n || 6, 3), 8);
}
function detectScore(text) {
  const t = norm(text);
  const p = t.match(/(\d{2}(?:\.\d+)?)\s*percentile/);
  if (p) return { type: 'percentile', value: parseFloat(p[1]), exam: /neet/.test(t) ? 'NEET' : /cuet/.test(t) ? 'CUET' : /bitsat/.test(t) ? 'BITSAT' : 'JEE Main' };
  const b = t.match(/(\d{2}(?:\.\d+)?)\s*%/);
  if (b && parseFloat(b[1]) <= 100) return { type: 'boards', value: parseFloat(b[1]) };
  const s = t.match(/\bsat\b[^\d]*(\d{3,4})/) || (/(\d{3,4})\s*sat/.test(t) && t.match(/(\d{3,4})\s*sat/));
  if (s) return { type: 'sat', value: Number(s[1]) };
  return null;
}

/* ---------- DB query ---------- */
function queryColleges(db, f, limit = 6) {
  const where = [], params = [];
  if (f.stream === 'science') where.push(`(streams='science' OR streams='both')`);
  if (f.stream === 'commerce') where.push(`(streams='commerce' OR streams='both')`);
  if (f.tier) { where.push('tier=?'); params.push(f.tier); }
  if (f.region && f.region !== 'abroad') { where.push('region=?'); params.push(f.region); }
  if (f.region === 'abroad') where.push(`region != 'india'`);
  if (f.city) { where.push('city=?'); params.push(f.city); }
  if (f.budget) { where.push('fee_inr>0 AND fee_inr<=?'); params.push(f.budget); }
  if (f.exam) { where.push('exams LIKE ?'); params.push('%' + f.exam + '%'); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) c FROM colleges ${w}`).get(...params).c;
  const rows = db.prepare(`SELECT id,name,slug,city,state,country,region,tier,streams,fee_display,fee_inr,rating,exams FROM colleges ${w} ORDER BY tier ASC, rating DESC LIMIT ?`).all(...params, limit);
  return { total, rows };
}
const lite = (c) => ({ id: c.id, name: c.name, slug: c.slug, city: c.city, country: c.country, fee_display: c.fee_display, rating: c.rating, tier: c.tier });
const inr = (n) => n >= 10000000 ? `₹${(n / 10000000).toFixed(1)} Cr` : n >= 100000 ? `₹${(n / 100000).toFixed(n % 100000 ? 1 : 0)}L` : `₹${Number(n).toLocaleString('en-IN')}`;

/* ---------- reply builders ---------- */
function recommendReply(db, f, count, scoreCtx = '') {
  let { total, rows } = queryColleges(db, f, count);
  if (!rows.length && f.budget) { // relax budget
    const relaxed = { ...f }; delete relaxed.budget;
    const r2 = queryColleges(db, relaxed, count);
    if (r2.rows.length) return { reply: `I couldn't find matches under **${inr(f.budget)}/yr** with those filters — budgets that tight usually mean government colleges (via ACPC/JAC/CUET). Here are the closest top picks if you stretch a bit:`, colleges: r2.rows.map(lite), suggestions: ['Show Tier 3 budget colleges', 'Government colleges only', 'Compare top 2'] };
  }
  if (!rows.length) return { reply: `Hmm, no colleges match that exact combo. Try widening the budget or tier — or ask me like: **"top BBA colleges in Ahmedabad under 2 lakh"**.`, colleges: [], suggestions: ['Top BTech colleges in India', 'Best BCom colleges', 'Study in USA under ₹40L'] };
  const bits = [];
  if (f.stream && f.stream !== 'either') bits.push(f.stream === 'science' ? 'Science' : 'Commerce');
  if (f.tier) bits.push('Tier ' + f.tier);
  if (f.region) bits.push(f.region === 'abroad' ? 'Abroad' : ({ india: 'India', usa: 'USA', uk: 'UK', australia: 'Australia', uae: 'UAE' }[f.region]));
  if (f.city) bits.push(f.city);
  if (f.budget) bits.push('under ' + inr(f.budget) + '/yr');
  if (f.exam) bits.push('via ' + f.exam);
  const title = bits.length ? bits.join(' · ') : 'top matches for you';
  let text = `${scoreCtx}Here are my **${title}**${bits.length ? ' picks' : ''} (${total} match${total > 1 ? 'es' : ''}):\n`;
  rows.forEach((c, i) => {
    text += `\n**${i + 1}. ${c.name}** — ${c.city}, ${c.country} · ★ ${c.rating} · ${c.fee_display || 'fees on request'} · _${c.exams ? c.exams.split(',')[0] : 'merit'}_`;
  });
  text += `\n\nTap any card below for full details, or ask me to **compare** two of them.`;
  const sug = [];
  if (rows.length >= 2) sug.push(`Compare ${shortName(rows[0].name)} vs ${shortName(rows[1].name)}`);
  if (!f.tier) sug.push('Show only Tier 1');
  if (!f.budget) sug.push('Filter under ₹2L/year');
  sug.push(f.region && f.region !== 'india' ? 'What about UK instead?' : 'Show study abroad options');
  return { reply: text, colleges: rows.map(lite), suggestions: sug.slice(0, 4) };
}
function shortName(n) { return n.replace(/\(.*?\)/g, '').split(/[-–:|]/)[0].trim().split(' ').slice(0, 3).join(' '); }

function detailReply(db, c) {
  const full = db.prepare('SELECT * FROM colleges WHERE id=?').get(c.id);
  let courses = [];
  try { courses = JSON.parse(full.courses || '[]'); } catch (e) { /* */ }
  const rc = db.prepare('SELECT COUNT(*) c FROM reviews WHERE college_id=?').get(c.id).c;
  let text = `**${full.name}** 📍 ${full.city}, ${full.country} · ${['', 'Tier 1', 'Tier 2', 'Tier 3'][full.tier]} · ★ ${full.rating}\n`;
  text += `\n${full.about || ''}`;
  if (courses.length) text += `\n\n**Popular courses:**\n` + courses.slice(0, 4).map(x => `- ${x.name} (${x.duration || '—'}) — via ${x.exam || 'merit'}`).join('\n');
  text += `\n\n**Approx. fees:** ${full.fee_display || '—'} · **Entry:** ${full.exams || '—'} · **Reviews:** ${rc} on CampusIQ`;
  text += `\n\nWant placements, a comparison, or admission steps? Just ask.`;
  return { reply: text, colleges: [lite(full)], suggestions: [`Placements of ${shortName(full.name)}`, `Compare ${shortName(full.name)} with similar`, 'Show similar colleges'] };
}

function compareReply(db, a, b) {
  const pick = (c) => db.prepare('SELECT * FROM colleges WHERE id=?').get(c.id);
  const A = pick(a), B = pick(b);
  const wFee = (A.fee_inr || Infinity) <= (B.fee_inr || Infinity) ? A : B;
  const wRate = (A.rating || 0) >= (B.rating || 0) ? A : B;
  let text = `**${A.name}** ⚖️ **${B.name}**\n`;
  text += `\n- 📍 **Location:** ${A.city}, ${A.country} vs ${B.city}, ${B.country}`;
  text += `\n- 🏆 **Tier/Rating:** T${A.tier} · ★${A.rating} vs T${B.tier} · ★${B.rating} → **${wRate.name}** rates higher`;
  text += `\n- 💰 **Fees:** ${A.fee_display || '—'} vs ${B.fee_display || '—'} → **${wFee.name}** is lighter on budget`;
  text += `\n- 🎯 **Entry:** ${A.exams || '—'} vs ${B.exams || '—'}`;
  text += `\n\n**Master's take:** if budget matters most, lean **${wFee.name}**; for brand + outcomes, lean **${wRate.name}**. Open the full side-by-side table for courses & placements.`;
  return { reply: text, colleges: [lite(A), lite(B)], suggestions: ['Open full comparison table', `Placements of ${shortName(A.name)}`, 'Show similar colleges'] };
}

/* ---------- main ---------- */
async function tryLLM(message, ctxColleges, history) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  try {
    const ctx = ctxColleges.map(c => `- ${c.name} (${c.city}, ${c.country}, Tier ${c.tier}, ${c.streams}, ${c.fee_display}, ★${c.rating}, entry: ${c.exams})`).join('\n');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        max_tokens: 500,
        messages: [
          { role: 'system', content: 'You are Campus IQ Master, a friendly Indian college counselor for Class 12 Science & Commerce students. Be concise (under 180 words), use **bold** and short bullets. Recommend ONLY from this verified list when naming colleges:\n' + ctx + '\nFees/figures are indicative estimates. Never invent cutoffs; give safe bands.' },
          ...history.slice(-6).map(h => ({ role: h.role, content: h.content })),
          { role: 'user', content: message }
        ]
      })
    });
    clearTimeout(t);
    if (!r.ok) return null;
    const j = await r.json();
    return j.choices?.[0]?.message?.content || null;
  } catch (e) { return null; }
}

async function chatRaw(db, message, sess, history = []) {
  const { colleges, cities } = getIndex(db);
  const text = String(message || '').slice(0, 500);
  const t = norm(text);
  sess.master = sess.master || {};
  const ctx = sess.master;

  // trivial
  if (!t) return { reply: 'Ask me anything — e.g. **"best BTech colleges under 3 lakh"** or **"compare SRCC vs Christ"**.', colleges: [], suggestions: ['Top BTech colleges', 'Best BBA in Ahmedabad', 'Study in USA'] };
  if (/^(hi+|hello+|hey+|namaste|namaskar|good\s*(morning|afternoon|evening)|yo)\b/.test(t) && t.length < 30)
    return { reply: `Namaste! 🙏 I'm **Campus IQ Master**, your AI counselor for life after Class 12.\n\nI can:\n- 🎯 Recommend Science & Commerce colleges (Tier 1→3, India + USA/UK/Australia/UAE)\n- ⚖️ Compare any two colleges\n- 💰 Explain fees, exams (JEE, NEET, CUET, SAT…) & admissions\n\nTell me your **stream + city + budget** — e.g. *"BBA in Ahmedabad under 2 lakh"*.`, colleges: [], suggestions: ['BTech under ₹3L/year', 'Best BCom colleges in India', 'Study abroad options', 'What exams after 12th?'] };
  if (/thank|shukriya|dhanyavad/.test(t)) return { reply: 'Anytime! 🎓 All the best for your applications — come back when you want to compare shortlists.', colleges: [], suggestions: ['Compare my shortlist', 'Top Tier-1 colleges'] };
  if (/who are you|your name|about yourself/.test(t)) return { reply: `I'm **Campus IQ Master** 🎓 — the AI counselor inside CampusIQ, trained on 190+ verified Science & Commerce colleges across India, USA, UK, Australia & UAE. Ask me anything about colleges, fees, exams or admissions!`, colleges: [], suggestions: ['What can you do?', 'Top colleges in Ahmedabad'] };
  if (/(what can you do|help|how to use)/.test(t)) return { reply: `Try me like this:\n- *"best BTech colleges in Ahmedabad under 2 lakh"*\n- *"compare Nirma vs PDEU"*\n- *"fees of BITS Pilani"*\n- *"92 percentile in JEE Main — what can I get?"*\n- *"study BBA in Dubai"*\n- *"what is CUET?"*`, colleges: [], suggestions: ['Best BTech in Gujarat', 'Compare SRCC vs Christ', 'Study in UK'] };
  if (/\b(bye|see you|good ?night)\b/.test(t)) return { reply: 'Goodbye & good luck! 🍀 Your shortlist is saved in your dashboard whenever you return.', colleges: [], suggestions: [] };

  // ordinal / follow-up resolution
  const ords = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, '1st': 0, '2nd': 1, '3rd': 2, '4th': 3, '5th': 4 };
  let follow = null;
  for (const [k, i] of Object.entries(ords)) { if (new RegExp(`\\b${k}\\b`).test(t) && ctx.last && ctx.last[i]) follow = ctx.last[i]; }
  if (!follow && /\b(that|this|it)\b/.test(t) && ctx.last && ctx.last.length === 1) follow = ctx.last[0];

  // explicit exam info
  const examQ = /(what is|tell me about|explain|pattern|syllabus|vs|versus|difference|date|eligibility)/.test(t) || t.split(' ').length <= 3;
  const exam = detectExam(text);
  if (exam && examQ && !/percentile|%|score|marks|rank/.test(t) && !/(college|admission|cutoff).*(jee|neet|cuet)/.test(t)) {
    if (/(jee|bitsat).*(vs|or|better)|cuet.*(vs|or)|sat.*(vs|or)/.test(t)) {
      return { reply: `Quick showdown 🥊\n\n- **JEE Main vs BITSAT:** JEE is deeper (NITs + IIT gateway); BITSAT is speed-based with no negative-marking fear factor. Give both — syllabi overlap ~90%.\n- **CUET vs Boards:** CUET (for DU/SRCC) tests NCERT + aptitude; boards % alone won't get you into DU anymore.\n- **SAT vs JEE:** different worlds — SAT (USA) is aptitude + English; JEE is PCM depth. Pick by destination, not difficulty.`, colleges: [], suggestions: ['Top NITs for CSE', 'Colleges via CUET', 'Study in USA'] };
    }
    return { reply: `📝 **${exam.toUpperCase()}**\n\n${EXAM_KB[exam]}\n\nWant colleges that accept it? Just say the word.`, colleges: [], suggestions: [`Colleges via ${exam.toUpperCase()}`, 'Top Tier-1 colleges', 'What after 12th science?'] };
  }

  // stream quiz redirect
  if (/(stream.*quiz|find my stream|which stream suits|confused.*(stream|science.*commerce)|science.*commerce.*(choose|confused|better))/.test(t)) {
    return { reply: `Confused between Science and Commerce? 🤔 Take my **2-minute Stream Quiz** — 8 quick questions, and I'll reveal your stream + exact colleges:\n\n👉 [Take the Stream Quiz](/quiz.html)`, colleges: [], suggestions: ['What after 12th science?', 'Best BTech colleges', 'Best BBA colleges'] };
  }

  // stream guidance
  if (/(science|commerce)\s*(vs|or|better)|which stream|what (after|next).*12th|after 12th/.test(t) && !detectCity(text, cities)) {
    return { reply: `**After Class 12 — your two highways** 🛣️\n\n**🔬 Science (PCM):** BTech (JEE/BITSAT) → IITs, NITs, BITS, DTU…; BSc Research (IISc/IISER); Defence (NDA).\n**🔬 Science (PCB):** MBBS/BDS (NEET) → AIIMS + govt medical; Biotech, Nursing, Psychology.\n**💼 Commerce:** BCom(H) (CUET → SRCC/Hindu) + CA; BBA/BMS (Christ/NMIMS/SSCBS) → MBA; Economics (LSR/Ashoka/LSE).\n**🌍 Abroad:** SAT + IELTS → USA/UK/Australia/UAE for both streams.\n\nTell me **your stream + subjects** and I'll shortlist exact colleges.`, colleges: [], suggestions: ['I have PCM — suggest BTech', 'I have commerce with maths', 'PCB options after 12th'] };
  }

  // mentions
  let mentions = findMentions(text, colleges);
  if (follow && !mentions.length) mentions = [db.prepare('SELECT * FROM colleges WHERE id=?').get(follow)].filter(Boolean).map(c => ({ ...c }));

  // compare intent
  const cmpSignal = /(\svs\.?\s|\sv\/s\s|versus|compare|comparison|which (is|one) (better|best|good)|or\b.{0,20}\?)/.test(t);
  if (mentions.length >= 2 && (cmpSignal || t.includes(' or '))) {
    // prefer different college families (Nirma vs PDEU, not Nirma vs Nirma)
    let pair = [mentions[0], mentions[1]];
    if (mentions.length >= 3) {
      const groups = new Map();
      mentions.forEach(m => { const k = norm(m.name).split(' ')[0]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
      const tops = [...groups.values()].map(g => g[0]);
      if (tops.length >= 2) pair = [tops[0], tops[1]];
    }
    const out = compareReply(db, pair[0], pair[1]);
    ctx.last = out.colleges.map(c => c.id);
    return out;
  }
  if (mentions.length === 1 && cmpSignal && ctx.last && ctx.last.length) {
    const otherId = ctx.last.find(id => id !== mentions[0].id);
    if (otherId) {
      const other = colleges.find(c => c.id === otherId);
      const out = compareReply(db, mentions[0], other || colleges[0]);
      ctx.last = out.colleges.map(c => c.id);
      return out;
    }
  }
  // single-college detail / fees / placements
  const browseWords = /(top|best|list|show|all|colleges in|under|cheaper|alternatives|similar|options|colleges|universities|\bin\s+[a-z\s]+$)/.test(t);
  const specificWords = /(fee|cost|much|expense|price|placement|package|salary|lpa|recruit|outcome|cut ?off|admission|get in|eligib|entrance)/.test(t);
  const single = mentions.length === 1 ? mentions[0] : (mentions.length > 1 && specificWords && !browseWords && !cmpSignal ? mentions[0] : null);
  if (single && (!browseWords || specificWords)) {
    const full = db.prepare('SELECT * FROM colleges WHERE id=?').get(mentions[0].id);
    ctx.last = [full.id];
    if (/(fee|cost|much|expense|price)/.test(t)) {
      return { reply: `💰 **${full.name}** — approx. **${full.fee_display || 'fees on request'}** (tuition, indicative*).\n\nEntry via **${full.exams || 'merit'}**. ${full.region !== 'india' ? 'Add ~₹8–15L/yr living costs abroad + visa proof of funds.' : 'Hostel/mess extra at most campuses.'}\n\nWant cheaper alternatives or a comparison?`, colleges: [lite(full)], suggestions: [`Compare ${shortName(full.name)}`, 'Cheaper alternatives', `Placements of ${shortName(full.name)}`] };
    }
    if (/(placement|package|salary|lpa|recruit|outcome)/.test(t)) {
      const lines = (full.placements || '').split('\n').filter(Boolean);
      return { reply: `📈 **Placements @ ${full.name}**\n\n` + (lines.map(l => `- ${l}`).join('\n') || '- Placement data being updated.') + `\n\n_Remember: compare medians, not highest-package headlines._`, colleges: [lite(full)], suggestions: [`Fees of ${shortName(full.name)}`, `Compare ${shortName(full.name)}`, 'Show similar colleges'] };
    }
    if (/(cut ?off|admission|get in|eligib|how to (join|apply|get)|entrance|enter)/.test(t)) {
      return { reply: `🎯 **Getting into ${full.name}**\n\n- **Route:** ${full.exams || 'Class-12 merit'}\n- **Tip:** ${full.tier === 1 ? 'Tier-1 = aim for top percentiles (JEE Adv/CUET 99+ / SAT 1500+). Start prep in Class 11.' : full.region === 'india' ? 'Apply via state counselling (ACPC/JAC/TNEA) + keep 2 backups ready.' : 'Apply 8–10 months early: boards + English test + SOP + funds proof.'}\n- Ask in the Q&A forum for exact cutoffs.`, colleges: [lite(full)], suggestions: [`Fees of ${shortName(full.name)}`, 'Ask in Q&A forum', 'Show similar colleges'] };
    }
    return detailReply(db, full);
  }
  if (mentions.length >= 2 && !cmpSignal && !browseWords && !specificWords) {
    // "tell me about X and Y" -> detail first, cards for all
    const out = detailReply(db, db.prepare('SELECT * FROM colleges WHERE id=?').get(mentions[0].id));
    out.colleges = mentions.map(m => lite(db.prepare('SELECT * FROM colleges WHERE id=?').get(m.id)));
    out.reply += `\n\nI also found **${mentions.slice(1).map(m => m.name).join('**, **')}** — ask me to compare them!`;
    out.suggestions = [`Compare ${shortName(mentions[0].name)} vs ${shortName(mentions[1].name)}`, 'Compare all', 'Show similar colleges'];
    ctx.last = out.colleges.map(c => c.id);
    return out;
  }

  // score-based guidance
  const score = detectScore(text);
  let scoreCtx = '';
  const f = {};
  if (score) {
    if (score.type === 'percentile' && score.exam === 'JEE Main') {
      if (score.value >= 97) { f.tier = 1; scoreCtx = `With **${score.value} percentile in JEE Main** — excellent! Top NITs + IIITs are in range. 🎉\n`; }
      else if (score.value >= 90) { f.tier = 2; scoreCtx = `With **${score.value} percentile in JEE Main** — solid! Strong Tier-2 options (NITs, DTU/NSUT via JAC, DA-IICT). 👍\n`; }
      else if (score.value >= 80) { f.tier = 3; scoreCtx = `With **${score.value} percentile in JEE Main** — good private/state options open up. Target T3 + state counselling. 💪\n`; }
      else { f.tier = 3; scoreCtx = `With **${score.value} percentile** — don't lose heart. Great private universities + state quota seats (ACPC etc.) are very much in play. 🌱\n`; }
      f.stream = f.stream || 'science';
      f.region = f.region || 'india';
    } else if (score.type === 'percentile') {
      f.region = f.region || 'india';
      if (score.exam === 'NEET') f.stream = 'science';
      scoreCtx = `With **${score.value} percentile in ${score.exam}** — well done! Here are strong options to target. \n`;
    } else if (score.type === 'boards') {
      scoreCtx = `With **${score.value}% in boards** — ${score.value >= 95 ? 'elite merit + CUET routes (SRCC!) are realistic. 🌟' : score.value >= 85 ? 'strong options via CUET, NPAT, SET & state counselling. 👍' : 'focus on entrance-based routes (BITSAT, VITEEE, MET, private tests) where boards matter less. 💪'}\n`;
    } else if (score.type === 'sat') {
      scoreCtx = `With **SAT ${score.value}** — ${score.value >= 1500 ? 'top-30 US universities + big scholarships possible! 🇺🇸' : score.value >= 1350 ? 'strong US public universities with merit aid. 👍' : 'consider test-optional universities + retake for scholarships.'}\n`;
      f.region = f.region || 'usa';
    }
  }

  // filters → recommend
  f.stream = f.stream || detectStream(text);
  if (f.stream === 'either') delete f.stream;
  if (!f.stream && ctx.stream && /(similar|more|other|cheaper|alternative|show|list)/.test(t)) f.stream = ctx.stream;
  f.region = f.region || detectRegion(text);
  const city = detectCity(text, cities);
  if (city) f.city = city;
  f.tier = f.tier || detectTier(text);
  // tier words like "top" shouldn't force tier when asking abroad generally... keep as is
  if (/^(top|best)\b/.test(t) && !f.tier) f.tier = null;
  const budget = detectBudget(text);
  if (budget) f.budget = budget;
  // exam → filter colleges that accept it + stream hint
  const EXAM_LIKE = { 'jee main': 'JEE', 'jee advanced': 'JEE Advanced', 'neet': 'NEET', 'cuet': 'CUET', 'bitsat': 'BITSAT', 'sat': 'SAT', 'ielts': 'IELTS', 'ipmat': 'IPMAT' };
  if (exam && EXAM_LIKE[exam] && /(college|universit|suggest|recommend|list|show|via|accept|through|option|which|get|admission|apply)/.test(t)) {
    f.exam = EXAM_LIKE[exam];
    if (!f.region && ['jee main', 'jee advanced', 'neet', 'cuet', 'bitsat', 'ipmat'].includes(exam)) f.region = 'india';
  }
  if (exam && !f.stream && ['jee main', 'jee advanced', 'neet', 'bitsat'].includes(exam)) f.stream = 'science';
  // "government colleges" → budget low
  if (/govt|government/.test(t) && !f.budget) f.budget = 100000;

  const hasFilter = f.stream || f.region || f.city || f.tier || f.budget || score || /(best|top|suggest|recommend|list|show|college|university|study|want|looking|need|option|btech|bba|bcom|mbbs|bsc|cheaper|similar|alternative)/.test(t);
  if (hasFilter) {
    const out = recommendReply(db, f, detectCount(text), scoreCtx);
    ctx.last = out.colleges.map(c => c.id);
    ctx.stream = f.stream || ctx.stream;
    return out;
  }

  // LLM upgrade attempt, else fallback
  const llmCtx = queryColleges(db, { stream: ctx.stream || null }, 8).rows;
  const llm = await tryLLM(text, llmCtx, history);
  if (llm) return { reply: llm, colleges: llmCtx.slice(0, 3).map(lite), suggestions: ['Top Tier-1 colleges', 'Compare two colleges', 'Study abroad options'] };
  return { reply: `I want to get this exactly right! 🎯 Try asking with a **stream + place + budget**, for example:\n- *"best BTech colleges in Gujarat under 2 lakh"*\n- *"BBA in Mumbai"*\n- *"study computer science in USA"*\n- *"compare Christ vs NMIMS"*`, colleges: [], suggestions: ['Top BTech colleges', 'Best BBA colleges', 'Study in USA', 'What is CUET?'] };
}

/* ---------- Hinglish + Hindi support ---------- */
const LANG = {
hinglish: {
full: [
["Namaste! 🙏 I'm **Campus IQ Master**", "Namaste! 🙏 Main hoon **Campus IQ Master**, Class 12 ke baad tumhaara AI counselor.\n\nMain ye kar sakta hoon:\n- 🎯 Science & Commerce colleges recommend (Tier 1 se 3, India + USA/UK/Australia/UAE)\n- ⚖️ Kisi bhi do colleges ka comparison\n- 💰 Fees, exams (JEE, NEET, CUET, SAT…) aur admissions samjhana\n\nApna **stream + sheher + budget** batao — jaise *'Ahmedabad mein BBA under 2 lakh'*."],
["Anytime! 🎓", "Koi baat nahi! 🎓 Applications ke liye all the best — shortlist compare karni ho to wapas aana."],
["I'm **Campus IQ Master**", "Main hoon **Campus IQ Master** 🎓 — CampusIQ ka AI counselor, 190+ verified Science & Commerce colleges ki jaankaari ke saath (India, USA, UK, Australia, UAE). Colleges, fees, exams ya admissions — kuch bhi poochho!"],
["Try me like this:", "Mujhe aise try karo:\n- *'Gujarat mein best BTech colleges under 2 lakh'*\n- *'Nirma vs PDEU compare karo'*\n- *'BITS Pilani ki fees'*\n- *'JEE Main mein 92 percentile — kya milega?'*\n- *'Dubai mein BBA'*\n- *'CUET kya hai?'*"],
["Goodbye & good luck!", "Alright, bye aur good luck! 🍀 Tumhaari shortlist dashboard mein saved hai — jab chaho wapas aao."],
["I want to get this exactly right!", "Main bilkul sahi jawab dena chahta hoon! 🎯 **Stream + jagah + budget** ke saath poochho, jaise:\n- *'Gujarat mein best BTech colleges under 2 lakh'*\n- *'Mumbai mein BBA'*\n- *'USA mein computer science'*\n- *'Christ vs NMIMS compare karo'*"],
["**After Class 12 — your two highways**", "**Class 12 ke baad — tumhaare do highways** 🛣️\n\n**🔬 Science (PCM):** BTech (JEE/BITSAT) → IITs, NITs, BITS, DTU…; BSc Research (IISc/IISER); Defence (NDA).\n**🔬 Science (PCB):** MBBS/BDS (NEET) → AIIMS + govt medical; Biotech, Nursing, Psychology.\n**💼 Commerce:** BCom(H) (CUET → SRCC/Hindu) + CA; BBA/BMS (Christ/NMIMS/SSCBS) → MBA; Economics (LSR/Ashoka/LSE).\n**🌍 Videsh:** SAT + IELTS → dono streams ke liye USA/UK/Australia/UAE.\n\nApna **stream + subjects** batao, main exact colleges shortlist kar dunga."]
],
phrases: [
["Tap any card below for full details, or ask me to **compare** two of them.", "Neeche kisi card par tap karo full details ke liye, ya kaho **compare** karne ko."],
["with those filters — budgets that tight usually mean government colleges (via ACPC/JAC/CUET). Here are the closest top picks if you stretch a bit:", "— itne tight budget mein aam taur par government colleges (ACPC/JAC/CUET se) milte hain. Budget thoda badhaoge to ye sabse nazdeeki top picks hain:"],
["I couldn't find matches under", "Us budget mein exact match nahi mila"],
["Hmm, no colleges match that exact combo. Try widening the budget or tier — or ask me like:", "Hmm, is exact combo mein koi college nahi mila. Budget ya tier thoda wide karo — ya aise poochho:"],
["Tier-1 = aim for top percentiles (JEE Adv/CUET 99+ / SAT 1500+). Start prep in Class 11.", "Tier-1 ke liye top percentile lao (JEE Adv/CUET 99+ / SAT 1500+). Class 11 se prep shuru karo."],
["Apply via state counselling (ACPC/JAC/TNEA) + keep 2 backups ready.", "State counselling (ACPC/JAC/TNEA) se apply karo + 2 backup options rakho."],
["Apply 8–10 months early: boards + English test + SOP + funds proof.", "8–10 mahine pehle apply karo: boards + English test + SOP + funds proof."],
["Add ~₹8–15L/yr living costs abroad + visa proof of funds.", "Videsh mein rehne ka ~₹8–15L/saal kharcha + visa funds proof alag se."],
["Hostel/mess extra at most campuses.", "Zyaadaatar campuses mein hostel/mess alag se lagta hai."],
["_Remember: compare medians, not highest-package headlines._", "_Yaad rakho: median package dekho, highest-package headlines nahi._"],
["— focus on entrance-based routes (BITSAT, VITEEE, MET, private tests) where boards matter less. 💪", "— entrance-based routes (BITSAT, VITEEE, MET, private tests) par focus karo jahan boards kam matter karte hain. 💪"],
["— don't lose heart. Great private universities + state quota seats (ACPC etc.) are very much in play. 🌱", "— himmat mat haaro. Achhe private universities + state quota seats (ACPC etc.) bilkul possible hain. 🌱"],
["— good private/state options open up. Target T3 + state counselling. 💪", "— achhe private/state options khulenge. T3 + state counselling target karo. 💪"],
["— solid! Strong Tier-2 options (NITs, DTU/NSUT via JAC, DA-IICT). 👍", "— badhiya! Strong Tier-2 options (NITs, DTU/NSUT via JAC, DA-IICT). 👍"],
["— excellent! Top NITs + IIITs are in range. 🎉", "— zabardast! Top NITs + IIITs mil sakte hain. 🎉"],
["— elite merit + CUET routes (SRCC!) are realistic. 🌟", "— elite merit + CUET routes (SRCC!) realistic hain. 🌟"],
["— strong options via CUET, NPAT, SET & state counselling. 👍", "— CUET, NPAT, SET aur state counselling se strong options hain. 👍"],
["— top-30 US universities + big scholarships possible! 🇺🇸", "— top-30 US universities + badi scholarships possible! 🇺🇸"],
["— strong US public universities with merit aid. 👍", "— merit aid ke saath strong US public universities. 👍"],
["— consider test-optional universities + retake for scholarships.", "— test-optional universities dekho + scholarships ke liye retake karo."],
["well done! Here are strong options to target. 👍", "shabaash! Target karne layak strong options ye rahe. 👍"],
["Want colleges that accept it? Just say the word.", "Is exam se milne wale colleges dekhne hain? Bas bolo."],
["Want placements, a comparison, or admission steps? Just ask.", "Placements, comparison ya admission steps chahiye? Bas poochho."],
["Want cheaper alternatives or a comparison?", "Saste options chahiye ya comparison?"],
["Tell me **your stream + subjects** and I'll shortlist exact colleges.", "Mujhe apna **stream + subjects** batao, main exact colleges shortlist kar dunga."],
["**After Class 12 — your two highways** 🛣️", "**Class 12 ke baad — tumhaare do highways** 🛣️"],
["**Master's take:** if budget matters most, lean", "**Master ki raay:** agar budget sabse important hai to"],
["; for brand + outcomes, lean", "; brand + outcomes ke liye"],
[". Open the full side-by-side table for courses & placements.", " behtar rahega. Courses aur placements ke liye full side-by-side table kholo."],
["Ask in the Q&A forum for exact cutoffs.", "Exact cutoff ke liye Q&A forum mein poochho."],
["Placement data being updated.", "Placement data jald aa raha hai."],
["— ask me to compare them!", "— kaho to compare kar dun!"],
["(tuition, indicative*).", "(tuition, anumaanit*)."],
["is lighter on budget", "budget mein halka hai"],
["I also found", "Mujhe ye bhi mile"],
["rates higher", "ki rating zyada hai"],
["Here are my", "Ye rahe mere"],
[" matches)", " results)"],
[" match)", " result)"]
],
sug: [
["Show only Tier 1", "Sirf Tier 1 dikhao"],
["What about UK instead?", "UK mein kya hai?"],
["Show study abroad options", "Videsh ke options dikhao"],
["Show similar colleges", "Aise aur colleges dikhao"],
["Cheaper alternatives", "Saste options"],
["What exams after 12th?", "12th ke baad kaunse exams?"],
["What after 12th science?", "12th science ke baad kya?"],
["PCB options after 12th", "PCB ke baad options"],
["What can you do?", "Tum kya kar sakte ho?"],
["Ask in Q&A forum", "Q&A forum mein poochho"],
["Open full comparison table", "Full comparison table kholo"],
["What is CUET?", "CUET kya hai?"],
["Filter under", "Budget"],
["/year", "/saal"]
]
},
hindi: {
full: [
["Namaste! 🙏 I'm **Campus IQ Master**", "नमस्ते! 🙏 मैं हूँ **Campus IQ Master**, 12वीं के बाद तुम्हारा AI काउंसलर।\n\nमैं ये कर सकता हूँ:\n- 🎯 साइंस और कॉमर्स कॉलेज सुझाना (Tier 1 से 3, India + USA/UK/Australia/UAE)\n- ⚖️ किन्हीं दो कॉलेजों की तुलना\n- 💰 फीस, एग्जाम (JEE, NEET, CUET, SAT…) और एडमिशन समझाना\n\nअपना **स्ट्रीम + शहर + बजट** बताओ — जैसे *'अहमदाबाद में BBA under 2 लाख'*।"],
["Anytime! 🎓", "कोई बात नहीं! 🎓 एडमिशन के लिए शुभकामनाएं — शॉर्टलिस्ट compare करनी हो तो वापस आओ।"],
["I'm **Campus IQ Master**", "मैं हूँ **Campus IQ Master** 🎓 — CampusIQ का AI काउंसलर, 190+ verified साइंस व कॉमर्स कॉलेजों की जानकारी के साथ (India, USA, UK, Australia, UAE)। कॉलेज, फीस, एग्जाम या एडमिशन — कुछ भी पूछो!"],
["Try me like this:", "मुझे ऐसे आज़माओ:\n- *'गुजरात में best BTech कॉलेज under 2 लाख'*\n- *'Nirma vs PDEU compare करो'*\n- *'BITS Pilani की फीस'*\n- *'JEE Main में 92 percentile — क्या मिलेगा?'*\n- *'दुबई में BBA'*\n- *'CUET क्या है?'*"],
["Goodbye & good luck!", "ठीक है, bye और good luck! 🍀 तुम्हारी शॉर्टलिस्ट dashboard में saved है — जब चाहो वापस आओ।"],
["I want to get this exactly right!", "मैं बिल्कुल सही जवाब देना चाहता हूँ! 🎯 **स्ट्रीम + जगह + बजट** के साथ पूछो, जैसे:\n- *'गुजरात में best BTech कॉलेज under 2 लाख'*\n- *'मुंबई में BBA'*\n- *'USA में computer science'*\n- *'Christ vs NMIMS compare करो'*"],
["**After Class 12 — your two highways**", "**12वीं के बाद — तुम्हारे दो रास्ते** 🛣️\n\n**🔬 साइंस (PCM):** BTech (JEE/BITSAT) → IITs, NITs, BITS, DTU। BSc Research (IISc/IISER); Defence (NDA)।\n**🔬 साइंस (PCB):** MBBS/BDS (NEET) → AIIMS + सरकारी मेडिकल; Biotech, Nursing, Psychology।\n**💼 कॉमर्स:** BCom(H) (CUET → SRCC/Hindu) + CA; BBA/BMS (Christ/NMIMS/SSCBS) → MBA; Economics (LSR/Ashoka/LSE)।\n**🌍 विदेश:** SAT + IELTS → दोनों स्ट्रीम के लिए USA/UK/Australia/UAE।\n\nअपना **स्ट्रीम + विषय** बताओ, मैं exact कॉलेज शॉर्टलिस्ट कर दूंगा।"]
],
phrases: [
["Tap any card below for full details, or ask me to **compare** two of them.", "पूरी जानकारी के लिए नीचे किसी कार्ड पर टैप करें, या तुलना करने को कहें।"],
["with those filters — budgets that tight usually mean government colleges (via ACPC/JAC/CUET). Here are the closest top picks if you stretch a bit:", "— इतने कम बजट में आमतौर पर सरकारी कॉलेज (ACPC/JAC/CUET से) मिलते हैं। बजट थोड़ा बढ़ाओगे तो ये सबसे नज़दीकी टॉप विकल्प हैं:"],
["I couldn't find matches under", "उस बजट में सटीक विकल्प नहीं मिला"],
["Hmm, no colleges match that exact combo. Try widening the budget or tier — or ask me like:", "Hmm, इस exact combo में कोई कॉलेज नहीं मिला। बजट या tier थोड़ा बढ़ाओ — या ऐसे पूछो:"],
["Tier-1 = aim for top percentiles (JEE Adv/CUET 99+ / SAT 1500+). Start prep in Class 11.", "Tier-1 के लिए टॉप percentile लाएं (JEE Adv/CUET 99+ / SAT 1500+)। Class 11 से तैयारी शुरू करें।"],
["Apply via state counselling (ACPC/JAC/TNEA) + keep 2 backups ready.", "State counselling (ACPC/JAC/TNEA) से apply करें + 2 backup विकल्प रखें।"],
["Apply 8–10 months early: boards + English test + SOP + funds proof.", "8–10 महीने पहले apply करें: boards + English test + SOP + funds proof।"],
["Add ~₹8–15L/yr living costs abroad + visa proof of funds.", "विदेश में रहने का ~₹8–15L/साल खर्च + वीज़ा funds proof अलग से।"],
["Hostel/mess extra at most campuses.", "अधिकांश कैंपस में हॉस्टल/मेस अलग से लगता है।"],
["_Remember: compare medians, not highest-package headlines._", "_याद रखें: मीडियन पैकेज देखें, हाईएस्ट-पैकेज हेडलाइन नहीं।_"],
["— focus on entrance-based routes (BITSAT, VITEEE, MET, private tests) where boards matter less. 💪", "— entrance-based routes (BITSAT, VITEEE, MET, private tests) पर focus करो जहाँ boards कम matter करते हैं। 💪"],
["— don't lose heart. Great private universities + state quota seats (ACPC etc.) are very much in play. 🌱", "— हिम्मत मत हारो। अच्छे private universities + state quota seats (ACPC etc.) बिल्कुल possible हैं। 🌱"],
["— good private/state options open up. Target T3 + state counselling. 💪", "— अच्छे private/state options खुलेंगे। T3 + state counselling target करो। 💪"],
["— solid! Strong Tier-2 options (NITs, DTU/NSUT via JAC, DA-IICT). 👍", "— बढ़िया! Strong Tier-2 options (NITs, DTU/NSUT via JAC, DA-IICT)। 👍"],
["— excellent! Top NITs + IIITs are in range. 🎉", "— ज़बरदस्त! Top NITs + IIITs मिल सकते हैं। 🎉"],
["— elite merit + CUET routes (SRCC!) are realistic. 🌟", "— elite merit + CUET routes (SRCC!) realistic हैं। 🌟"],
["— strong options via CUET, NPAT, SET & state counselling. 👍", "— CUET, NPAT, SET और state counselling से strong options हैं। 👍"],
["— top-30 US universities + big scholarships possible! 🇺🇸", "— top-30 US universities + बड़ी scholarships possible! 🇺🇸"],
["— strong US public universities with merit aid. 👍", "— merit aid के साथ strong US public universities। 👍"],
["— consider test-optional universities + retake for scholarships.", "— test-optional universities देखो + scholarships के लिए retake करो।"],
["well done! Here are strong options to target. 👍", "शाबाश! Target करने लायक strong options ये रहे। 👍"],
["Want colleges that accept it? Just say the word.", "इस exam से मिलने वाले कॉलेज देखने हैं? बस बोलो।"],
["Want placements, a comparison, or admission steps? Just ask.", "प्लेसमेंट, तुलना या एडमिशन steps चाहिए? बस पूछें।"],
["Want cheaper alternatives or a comparison?", "सस्ते विकल्प चाहिए या तुलना?"],
["Tell me **your stream + subjects** and I'll shortlist exact colleges.", "मुझे अपना **stream + subjects** बताओ, मैं exact कॉलेज shortlist कर दूंगा।"],
["**After Class 12 — your two highways** 🛣️", "**12वीं के बाद — तुम्हारे दो रास्ते** 🛣️"],
["**Master's take:** if budget matters most, lean", "**मास्टर की राय:** अगर बजट सबसे ज़रूरी है तो"],
["; for brand + outcomes, lean", "; ब्रांड + परिणामों के लिए"],
[". Open the full side-by-side table for courses & placements.", " बेहतर रहेगा। Courses और placements के लिए full comparison table खोलें।"],
["Ask in the Q&A forum for exact cutoffs.", "Exact cutoff के लिए Q&A फोरम में पूछें।"],
["Placement data being updated.", "प्लेसमेंट डेटा जल्द आ रहा है।"],
["— ask me to compare them!", "— कहो तो compare कर दूं!"],
["(tuition, indicative*).", "(tuition, अनुमानित*)।"],
["is lighter on budget", "बजट में हल्का है"],
["I also found", "मुझे ये भी मिले"],
["rates higher", "की रेटिंग ज़्यादा है"],
["Here are my", "ये रहे मेरे"],
[" matches)", " परिणाम)"],
[" match)", " परिणाम)"]
],
sug: [
["Show only Tier 1", "सिर्फ Tier 1 दिखाएं"],
["What about UK instead?", "UK में क्या है?"],
["Show study abroad options", "विदेश के विकल्प दिखाएं"],
["Show similar colleges", "ऐसे और कॉलेज दिखाएं"],
["Cheaper alternatives", "सस्ते विकल्प"],
["What exams after 12th?", "12वीं के बाद कौन से एग्जाम?"],
["What after 12th science?", "12वीं साइंस के बाद क्या?"],
["PCB options after 12th", "PCB के बाद विकल्प"],
["What can you do?", "तुम क्या कर सकते हो?"],
["Ask in Q&A forum", "Q&A फोरम में पूछें"],
["Open full comparison table", "Full comparison table खोलें"],
["What is CUET?", "CUET क्या है?"],
["Filter under", "बजट"],
["/year", "/साल"]
]
}
};
function localize(out, lang) {
  if (!lang || lang === 'en' || !LANG[lang]) return out;
  const D = LANG[lang];
  let r = out.reply;
  for (const pair of D.full) { if (r.startsWith(pair[0])) { r = pair[1]; break; } }
  const prs = [...D.phrases].sort((a, b) => b[0].length - a[0].length);
  for (const pair of prs) { r = r.split(pair[0]).join(pair[1]); }
  out.reply = r;
  if (out.suggestions) out.suggestions = out.suggestions.map(su => {
    if (/compare/i.test(su)) return su;
    let x = su;
    for (const pair of prs) { if (pair[0].length > 3) x = x.split(pair[0]).join(pair[1]); }
    for (const pair of (D.sug || [])) x = x.split(pair[0]).join(pair[1]);
    return x;
  });
  return out;
}

async function chat(db, message, sess, history = [], lang = 'en') {
  const out = await chatRaw(db, message, sess, history);
  return localize(out, (lang === 'hinglish' || lang === 'hindi') ? lang : 'en');
}

module.exports = { chat };
