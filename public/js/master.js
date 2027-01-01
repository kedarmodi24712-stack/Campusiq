/* Campus IQ Master — floating AI widget: chat + voice + English/Hinglish/Hindi */
(function () {
  if (document.getElementById('masterBtn')) return;
  const getLang = () => localStorage.getItem('masterLang') || 'en';
  const LANG_NOTE = { en: 'Language set to English. 👍', hinglish: 'Ab se main Hinglish mein jawab dunga! 👍', hindi: 'अब से मैं हिंदी में जवाब दूंगा! 👍' };
  const GREET = {
    en: 'Namaste! 🙏 I\'m <b>Campus IQ Master</b> — your AI counselor.<br><br>Ask for <b>recommendations</b>, <b>comparisons</b>, <b>fees</b> or <b>exam guidance</b>. 🎤 mic works too!',
    hinglish: 'Namaste! 🙏 Main hoon <b>Campus IQ Master</b> — tumhaara AI counselor.<br><br><b>Recommendations</b>, <b>comparisons</b>, <b>fees</b> ya <b>exam guidance</b> maango. 🎤 mic bhi chalega!',
    hindi: 'नमस्ते! 🙏 मैं हूँ <b>Campus IQ Master</b> — तुम्हारा AI काउंसलर।<br><br><b>Recommendations</b>, <b>comparisons</b>, <b>fees</b> या <b>exam guidance</b> मांगो। 🎤 mic भी चलेगा!'
  };

  const btn = document.createElement('button');
  btn.id = 'masterBtn';
  btn.innerHTML = '🎓<span>Ask Master</span>';
  btn.onclick = () => toggleMaster();
  document.body.appendChild(btn);

  const panel = document.createElement('div');
  panel.id = 'masterPanel';
  panel.innerHTML =
    '<div class="m-head"><div class="m-ava">🎓</div>' +
    '<div class="m-title"><b>Campus IQ Master</b><small>● online · AI counselor</small></div>' +
    '<select id="mLang" title="Language / भाषा"><option value="en">EN</option><option value="hinglish">HING</option><option value="hindi">हिंदी</option></select>' +
    '<button id="mClear" title="Clear chat">🗑</button>' +
    '<a href="/master.html" title="Open full page">⛶</a>' +
    '<button id="mClose" title="Close">✕</button></div>' +
    '<div class="m-body" id="mBody"></div>' +
    '<div class="m-chips" id="mChips"></div>' +
    '<form class="m-input" id="mForm"><input id="mText" placeholder="Ask or 🎤 speak…" autocomplete="off">' +
    '<button type="button" id="mMic" title="Voice input">🎤</button><button title="Send">➤</button></form>';
  document.body.appendChild(panel);

  document.getElementById('mClose').onclick = () => toggleMaster();
  document.getElementById('mForm').onsubmit = (e) => { e.preventDefault(); masterSend(); return false; };
  const langSel = document.getElementById('mLang');
  langSel.value = getLang();
  langSel.onchange = () => {
    localStorage.setItem('masterLang', langSel.value);
    addMsg('ai', LANG_NOTE[langSel.value]);
    setChips([]);
  };
  document.getElementById('mClear').onclick = () => {
    localStorage.removeItem('masterChat');
    document.getElementById('mBody').innerHTML = '';
    addMsg('ai', GREET[getLang()] || GREET.en);
    setChips(['BTech under ₹3L', 'Best BBA in Ahmedabad', 'Take the stream quiz', 'Study in USA']);
  };

  let CHIPS = [], LAST = [];
  document.getElementById('mChips').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-chip]');
    if (!b) return;
    document.getElementById('mText').value = CHIPS[Number(b.dataset.chip)] || '';
    masterSend();
  });
  document.getElementById('mBody').addEventListener('click', (e) => {
    const a = e.target.closest('a[data-mcmp]');
    if (!a) return;
    e.preventDefault();
    const c = LAST[Number(a.dataset.mcmp)];
    if (c) toggleCompare(c.id, c.name);
  });

  // ---- voice input (Web Speech API) ----
  (function setupMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const b = document.getElementById('mMic');
    if (!SR) { b.style.display = 'none'; return; }
    let rec = null;
    b.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = getLang() === 'en' ? 'en-IN' : 'hi-IN';
      rec.interimResults = false;
      b.classList.add('rec');
      b.textContent = '🔴';
      rec.onresult = (e) => {
        document.getElementById('mText').value = e.results[0][0].transcript;
        masterSend();
      };
      const done = () => { rec = null; b.classList.remove('rec'); b.textContent = '🎤'; };
      rec.onend = done; rec.onerror = done;
      try { rec.start(); } catch (err) { done(); }
    };
  })();

  window.toggleMaster = function () {
    panel.classList.toggle('open');
    btn.classList.toggle('open');
    if (panel.classList.contains('open')) setTimeout(() => document.getElementById('mText').focus(), 100);
  };

  function persist(role, html) {
    try {
      const h = JSON.parse(localStorage.getItem('masterChat') || '[]');
      h.push({ role, html });
      localStorage.setItem('masterChat', JSON.stringify(h.slice(-30)));
    } catch (e) { /* */ }
  }
  function addMsg(role, html, skipSave) {
    const body = document.getElementById('mBody');
    const d = document.createElement('div');
    d.className = 'm-msg ' + role;
    d.innerHTML = (role === 'ai' ? '<div class="m-ava sm">🎓</div>' : '') + '<div class="m-bubble">' + html + '</div>';
    body.appendChild(d);
    body.scrollTop = body.scrollHeight;
    if (!skipSave) persist(role, html);
    return d;
  }
  function setChips(arr) {
    CHIPS = arr || [];
    document.getElementById('mChips').innerHTML = CHIPS.map((c, i) => '<button data-chip="' + i + '">' + esc(c) + '</button>').join('');
  }
  function mdLite(s) {
    let h = esc(s);
    h = h.replace(/\[([^\]]+)\]\((\/[^)]+)\)/g, '<a href="$2">$1</a>');
    h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    h = h.replace(/_([^_\n]+?)_/g, '<i>$1</i>');
    return h.replace(/\n/g, '<br>');
  }
  function collegeCards(list) {
    if (!list || !list.length) return '';
    LAST = list;
    return '<div class="m-cards">' + list.map((c, i) =>
      '<div class="m-card"><a href="/college/' + c.slug + '"><b>' + esc(c.name) + '</b></a>' +
      '<small>📍 ' + esc(c.city) + ', ' + esc(c.country) + ' · ★ ' + c.rating + ' · Tier ' + c.tier + '</small>' +
      '<small class="fee">' + esc(c.fee_display || '') + '</small>' +
      '<div><a href="/college/' + c.slug + '">View →</a> · <a href="#" data-mcmp="' + i + '">⚖ Compare</a></div></div>'
    ).join('') + '</div>';
  }
  async function masterSend() {
    const inp = document.getElementById('mText');
    const q = inp.value.trim();
    if (!q) return;
    inp.value = '';
    if (!panel.classList.contains('open')) toggleMaster();
    addMsg('user', esc(q));
    setChips([]);
    const typing = addMsg('ai', '<span class="m-typing"><i></i><i></i><i></i></span>', true);
    try {
      let hist = [];
      try { hist = JSON.parse(localStorage.getItem('masterChat') || '[]').slice(-8).map(m => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.html.replace(/<[^>]+>/g, ' ').slice(0, 300) })); } catch (e) { /* */ }
      const out = await api('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message: q, history: hist, lang: getLang() }) });
      trackEvent('ai_chat', { lang: getLang() });
      const html = mdLite(out.reply) + collegeCards(out.colleges);
      typing.querySelector('.m-bubble').innerHTML = html;
      persist('ai', html);
      document.getElementById('mBody').scrollTop = 1e9;
      setChips(out.suggestions || []);
    } catch (err) {
      typing.querySelector('.m-bubble').textContent = getLang() === 'en' ? 'My brain froze for a second 🧠 — please ask again!' : 'Ek second, phir se poochho! 🧠';
    }
  }

  let restored = false;
  try {
    const saved = JSON.parse(localStorage.getItem('masterChat') || '[]');
    saved.slice(-20).forEach(m => addMsg(m.role, m.html, true));
    restored = saved.length > 0;
  } catch (e) { /* */ }
  if (!restored) {
    addMsg('ai', GREET[getLang()] || GREET.en);
    setChips(['BTech under ₹3L', 'Best BBA in Ahmedabad', 'Take the stream quiz', 'Study in USA']);
  }
})();
