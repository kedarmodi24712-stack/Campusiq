function nextUrl() { return new URLSearchParams(location.search).get('next') || '/dashboard.html'; }
async function initAuth(mode) { await loadMe(); renderHeader(''); renderFooter(); if (ME) location.href = '/dashboard.html'; }
async function doLogin() {
  try { await api('/api/login', { method: 'POST', body: JSON.stringify({ email: email.value, password: pass.value }) }); trackEvent('login'); location.href = nextUrl(); }
  catch (e) { showErr('err', e.message); }
}
async function doSignup() {
  try { await api('/api/signup', { method: 'POST', body: JSON.stringify({ name: document.getElementById('name').value, email: email.value, password: pass.value }) }); trackEvent('signup'); location.href = '/dashboard.html'; }
  catch (e) { showErr('err', e.message); }
}
document.addEventListener('keydown', e => { if (e.key === 'Enter') { if (document.getElementById('name')) doSignup(); else doLogin(); } });
