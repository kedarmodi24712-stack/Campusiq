const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const path = require('path');
const helmet = require('helmet');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- DB ----------
const db = new Database(path.join(__dirname, 'campus.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT DEFAULT 'student',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS colleges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  city TEXT, state TEXT, country TEXT DEFAULT 'India', region TEXT DEFAULT 'india',
  tier INTEGER DEFAULT 2,
  streams TEXT DEFAULT 'science',
  courses TEXT DEFAULT '[]',
  fee_inr INTEGER DEFAULT 0,
  fee_display TEXT DEFAULT '',
  rating REAL DEFAULT 4.0,
  exams TEXT DEFAULT '',
  about TEXT DEFAULT '',
  highlights TEXT DEFAULT '',
  placements TEXT DEFAULT '',
  website TEXT DEFAULT '',
  featured INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT, rating INTEGER DEFAULT 4,
  title TEXT, body TEXT, pros TEXT DEFAULT '', cons TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  college_id INTEGER REFERENCES colleges(id) ON DELETE SET NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT, title TEXT NOT NULL, body TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT, body TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS shortlist (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  created_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, college_id)
);
CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, email TEXT, message TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
`);

// ---------- SEED ----------
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
function seed() {
  const count = db.prepare('SELECT COUNT(*) c FROM colleges').get().c;
  if (count > 0) { console.log(`DB already has ${count} colleges, skipping seed.`); return; }
  const india = require('./data-india');
  const world = require('./data-world');
  const all = [...india, ...world];
  const ins = db.prepare(`INSERT INTO colleges
    (name, slug, city, state, country, region, tier, streams, courses, fee_inr, fee_display, rating, exams, about, highlights, placements, website, featured)
    VALUES (@name,@slug,@city,@state,@country,@region,@tier,@streams,@courses,@fee_inr,@fee_display,@rating,@exams,@about,@highlights,@placements,@website,@featured)`);
  const used = new Set();
  const txn = db.transaction((rows) => {
    rows.forEach((r, i) => {
      const [name, city, state, country, region, tier, streams, coursesStr, feeInr, feeDisplay, rating, exams, about, highlights, placements, website] = r;
      let slug = slugify(name);
      if (used.has(slug)) slug = slug + '-' + (i + 1);
      used.add(slug);
      const courses = (coursesStr || '').split(' || ').filter(Boolean).map(c => {
        const [cname, dur, exam] = c.split(' · ');
        return { name: (cname || '').trim(), duration: (dur || '').trim(), exam: (exam || '').trim() };
      });
      ins.run({ name, slug, city, state, country, region, tier, streams, courses: JSON.stringify(courses),
        fee_inr: feeInr || 0, fee_display: feeDisplay || '', rating: rating || 4.0, exams: exams || '',
        about: about || '', highlights: (highlights || '').split(' || ').join('\n'),
        placements: (placements || '').split(' || ').join('\n'), website: website || '',
        featured: (tier === 1 ? 1 : 0) });
    });
  });
  txn(all);
  console.log(`Seeded ${all.length} colleges.`);

  // Seed users: 1 admin + 1 demo student
  const uins = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)');
  uins.run('Campus Admin', 'admin@campusiq.in', bcrypt.hashSync('admin123', 10), 'admin');
  uins.run('Demo Student', 'student@demo.in', bcrypt.hashSync('demo123', 10), 'student');

  // Seed a few reviews + Q&A so pages don't look empty
  const col = (frag) => db.prepare('SELECT id FROM colleges WHERE name LIKE ?').get(`%${frag}%`);
  const demo = db.prepare('SELECT id FROM users WHERE email=?').get('student@demo.in').id;
  const R = db.prepare('INSERT INTO reviews (college_id, user_id, user_name, rating, title, body, pros, cons) VALUES (?,?,?,?,?,?,?,?)');
  const seedReviews = [
    ['IIT Delhi', 5, 'Worth every drop of JEE sweat', 'CSE here is on another level — peers, profs and placements all world-class. Hostels are old but the campus energy makes up for it.', 'Peers, placements, research', 'Old hostels, tough grading'],
    ['BITS Pilani', 5, 'Zero attendance, full learning', 'Practice School got me an internship in second year itself. Fees are high but the flexibility and brand pay back.', 'Flexibility, Practice School', 'High fees, desert heat'],
    ['Shri Ram College', 5, 'Best commerce launchpad in India', 'SRCC societies + Big-4/consulting placements are unmatched at this fee. CUET cutoff is brutal though — aim 99%ile.', 'Placements, societies, fees', 'Cutoff pressure'],
    ['Christ University', 4, 'Great BBA, strict rules', 'BBA placements with Big-4 are solid and the campus is beautiful. Attendance rules are very strict, so be ready.', 'Placements, campus', 'Strict discipline'],
    ['St. Xavier', 4, 'Mumbai dream at aided fees', 'Fort campus, great crowd and finance placements. BMS entrance needs prep beyond boards.', 'Crowd, location, fees', 'Small campus'],
    ['Ahmedabad University', 4, 'Best interdisciplinary option in Gujarat', 'BxMx curriculum lets you mix CS with business. New-age campus and good Ahmedabad placements.', 'Curriculum, faculty', 'Fees on higher side'],
    ['LD College', 4, 'Unbeatable ROI in Gujarat', '₹8K a year and solid placements — the smartest budget pick in Ahmedabad. Campus infra is basic but improving.', 'Fees, ROI, peers', 'Basic infra'],
    ['MIT – Massachusetts', 5, 'Need-blind aid made it possible', 'Got in with 98% boards + 1550 SAT. Aid covers almost everything. UROP research from first year is unreal.', 'Aid, research, peers', 'Intense workload'],
    ['LSE', 5, 'Finance heaven', 'BSc Economics places straight into London banking. London living costs are the real boss fight — budget carefully.', 'Placements, brand', 'London costs'],
    ['BITS Pilani Dubai', 4, 'BITS tag without BITSAT', 'Direct admission on boards, same curriculum as Pilani. GCC placements are decent and growing.', 'No BITSAT, curriculum', 'Smaller campus'],
  ];
  seedReviews.forEach(([frag, rating, title, body, pros, cons]) => {
    const c = col(frag);
    if (c) R.run(c.id, demo, 'Demo Student', rating, title, body, pros, cons);
  });
  const Q = db.prepare('INSERT INTO questions (college_id, user_id, user_name, title, body) VALUES (?,?,?,?,?)');
  const A = db.prepare('INSERT INTO answers (question_id, user_id, user_name, body) VALUES (?,?,?,?)');
  const q1 = Q.run(null, demo, 'Demo Student', 'JEE Main 92 percentile — BITS or lower NIT?', 'I have 92 percentile in JEE Main and 95% in boards. Should I target BITS Goa/Hyderabad via BITSAT or take a lower NIT CSE?').lastInsertRowid;
  A.run(q1, 1, 'Campus Admin', 'If you can score 280+ in BITSAT, BITS Goa/Hyderabad CSE is usually the better pick for placements and flexibility. A lower NIT gives you the NIT tag + lower fees. Compare total cost vs median packages on the college pages before deciding.');
  const srcc = col('Shri Ram College');
  const q2 = Q.run(srcc ? srcc.id : null, demo, 'Demo Student', 'What CUET score is safe for SRCC B.Com (H)?', 'General category. How much should I target in CUET-UG for SRCC B.Com Hons?').lastInsertRowid;
  A.run(q2, 1, 'Campus Admin', 'For General category, SRCC B.Com (H) typically closes near the very top — think 99+ percentile / 780+ out of 800 in recent rounds. Keep Hansraj, Hindu and Christ as backups.');
  const q3 = Q.run(null, demo, 'Demo Student', 'Is SAT still needed for US universities in 2027?', 'Many universities went test-optional. Should I still give the SAT for Fall 2027 intake?').lastInsertRowid;
  A.run(q3, 1, 'Campus Admin', 'A strong SAT (1500+) still boosts merit scholarships at most US universities even where optional. MIT and a few others require it again. If you can score well, take it — it only helps.');
  console.log('Seeded demo users, reviews and Q&A.');
}
seed();
seedExtra();

// Merge extra datasets (abroad expansion etc.) without duplicates
function seedExtra() {
  const files = ['./data-world2'];
  const ins = db.prepare(`INSERT INTO colleges
    (name, slug, city, state, country, region, tier, streams, courses, fee_inr, fee_display, rating, exams, about, highlights, placements, website, featured)
    VALUES (@name,@slug,@city,@state,@country,@region,@tier,@streams,@courses,@fee_inr,@fee_display,@rating,@exams,@about,@highlights,@placements,@website,@featured)`);
  let added = 0;
  files.forEach(f => {
    let rows = [];
    try { rows = require(f); } catch (e) { return; }
    rows.forEach((r) => {
      const [name, city, state, country, region, tier, streams, coursesStr, feeInr, feeDisplay, rating, exams, about, highlights, placements, website] = r;
      if (db.prepare('SELECT id FROM colleges WHERE name=?').get(name)) return;
      let slug = slugify(name);
      if (db.prepare('SELECT id FROM colleges WHERE slug=?').get(slug)) slug = slug + '-' + Math.floor(Math.random() * 100000);
      const courses = (coursesStr || '').split(' || ').filter(Boolean).map(c => {
        const parts = c.split(' · ');
        return { name: (parts[0] || '').trim(), duration: (parts[1] || '').trim(), exam: (parts[2] || '').trim() };
      });
      ins.run({ name, slug, city, state, country, region, tier, streams, courses: JSON.stringify(courses),
        fee_inr: feeInr || 0, fee_display: feeDisplay || '', rating: rating || 4.0, exams: exams || '',
        about: about || '', highlights: (highlights || '').split(' || ').join('\n'),
        placements: (placements || '').split(' || ').join('\n'), website: website || '',
        featured: (tier === 1 ? 1 : 0) });
      added++;
    });
  });
  if (added) console.log(`Merged ${added} extra colleges.`);
}

// ---------- APP ----------
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(compression());
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 30 });
const contactLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
app.use(express.json({ limit: '1mb' }));
app.use('/api/login', authLimiter);
app.use('/api/signup', authLimiter);
app.use('/api/ai/chat', aiLimiter);
app.use('/api/contact', contactLimiter);
app.use(session({
  secret: process.env.SESSION_SECRET || 'campus-iq-secret-change-me',
  resave: false, saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 7, httpOnly: true }
}));
app.use(express.static(path.join(__dirname, 'public')));

const me = (req) => req.session.user || null;
const needLogin = (req, res, next) => { if (!me(req)) return res.status(401).json({ error: 'Please sign in first.' }); next(); };
const needAdmin = (req, res, next) => { if (!me(req) || me(req).role !== 'admin') return res.status(403).json({ error: 'Admin only.' }); next(); };
function pubCollege(row) {
  if (!row) return null;
  let courses = [];
  try { courses = JSON.parse(row.courses || '[]'); } catch (e) { courses = []; }
  return { ...row, courses, highlights: (row.highlights || '').split('\n').filter(Boolean), placements: (row.placements || '').split('\n').filter(Boolean) };
}

// ---------- AUTH ----------
app.post('/api/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  const clean = String(email).trim().toLowerCase();
  if (db.prepare('SELECT id FROM users WHERE email=?').get(clean)) return res.status(400).json({ error: 'This email is already registered. Please sign in.' });
  const r = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)')
    .run(String(name).trim(), clean, bcrypt.hashSync(password, 10));
  const user = { id: r.lastInsertRowid, name: String(name).trim(), email: clean, role: 'student' };
  req.session.user = user;
  res.json({ user });
});
app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').trim().toLowerCase());
  if (!u || !bcrypt.compareSync(password || '', u.password_hash)) return res.status(400).json({ error: 'Invalid email or password.' });
  const user = { id: u.id, name: u.name, email: u.email, role: u.role };
  req.session.user = user;
  res.json({ user });
});
app.post('/api/logout', (req, res) => { req.session.destroy(() => res.json({ ok: true })); });
app.get('/api/me', (req, res) => res.json({ user: me(req) }));

// ---------- COLLEGES ----------
app.get('/api/colleges', (req, res) => {
  const { search = '', stream = '', tier = '', region = '', country = '', city = '', sort = 'rating', page = 1, limit = 24 } = req.query;
  const where = [], params = [];
  if (search) { where.push('(name LIKE ? OR city LIKE ? OR exams LIKE ? OR courses LIKE ?)'); params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`); }
  if (stream === 'science') where.push(`(streams='science' OR streams='both')`);
  if (stream === 'commerce') where.push(`(streams='commerce' OR streams='both')`);
  if (tier) { where.push('tier=?'); params.push(Number(tier)); }
  if (region) { where.push('region=?'); params.push(region); }
  if (country) { where.push('country=?'); params.push(country); }
  if (city) { where.push('city LIKE ?'); params.push(`%${city}%`); }
  const sorts = { rating: 'rating DESC, tier ASC', fees_low: 'fee_inr ASC', fees_high: 'fee_inr DESC', name: 'name ASC', tier: 'tier ASC, rating DESC' };
  const order = sorts[sort] || sorts.rating;
  const lim = Math.min(Number(limit) || 24, 100);
  const off = (Math.max(Number(page) || 1, 1) - 1) * lim;
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) c FROM colleges ${w}`).get(...params).c;
  const rows = db.prepare(`SELECT * FROM colleges ${w} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, lim, off);
  res.json({ total, page: Number(page) || 1, limit: lim, colleges: rows.map(pubCollege) });
});
app.get('/api/colleges/featured', (req, res) => {
  const rows = db.prepare('SELECT * FROM colleges ORDER BY featured DESC, rating DESC LIMIT 8').all();
  res.json({ colleges: rows.map(pubCollege) });
});
app.get('/api/colleges/compare', (req, res) => {
  const ids = String(req.query.ids || '').split(',').map(Number).filter(Boolean).slice(0, 4);
  if (!ids.length) return res.json({ colleges: [] });
  const rows = db.prepare(`SELECT * FROM colleges WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  res.json({ colleges: rows.map(pubCollege) });
});
app.get('/api/colleges/:slug', (req, res) => {
  const row = db.prepare('SELECT * FROM colleges WHERE slug=? OR id=?').get(req.params.slug, Number(req.params.slug) || -1);
  if (!row) return res.status(404).json({ error: 'College not found.' });
  const rc = db.prepare('SELECT COUNT(*) c, AVG(rating) a FROM reviews WHERE college_id=?').get(row.id);
  const c = pubCollege(row);
  c.review_count = rc.c; c.avg_rating = rc.a ? Math.round(rc.a * 10) / 10 : c.rating;
  res.json({ college: c });
});
app.post('/api/colleges', needAdmin, (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'College name is required.' });
  let slug = slugify(b.name);
  if (db.prepare('SELECT id FROM colleges WHERE slug=?').get(slug)) slug += '-' + Date.now() % 100000;
  try {
    const r = db.prepare(`INSERT INTO colleges (name,slug,city,state,country,region,tier,streams,courses,fee_inr,fee_display,rating,exams,about,highlights,placements,website,featured)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      b.name, slug, b.city || '', b.state || '', b.country || 'India', b.region || 'india',
      Number(b.tier) || 2, b.streams || 'science', JSON.stringify(b.courses || []),
      Number(b.fee_inr) || 0, b.fee_display || '', Number(b.rating) || 4.0, b.exams || '',
      b.about || '', (b.highlights || []).join('\n'), (b.placements || []).join('\n'), b.website || '', b.featured ? 1 : 0);
    res.json({ ok: true, id: r.lastInsertRowid, slug });
  } catch (e) { res.status(400).json({ error: 'Could not save: ' + e.message }); }
});
app.put('/api/colleges/:id', needAdmin, (req, res) => {
  const b = req.body || {};
  const cur = db.prepare('SELECT * FROM colleges WHERE id=?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'College not found.' });
  db.prepare(`UPDATE colleges SET name=?, city=?, state=?, country=?, region=?, tier=?, streams=?, courses=?, fee_inr=?, fee_display=?, rating=?, exams=?, about=?, highlights=?, placements=?, website=?, featured=?, updated_at=datetime('now') WHERE id=?`)
    .run(b.name || cur.name, b.city ?? cur.city, b.state ?? cur.state, b.country || cur.country, b.region || cur.region,
      Number(b.tier) || cur.tier, b.streams || cur.streams, JSON.stringify(b.courses ?? JSON.parse(cur.courses || '[]')),
      b.fee_inr ?? cur.fee_inr, b.fee_display ?? cur.fee_display, b.rating ?? cur.rating, b.exams ?? cur.exams,
      b.about ?? cur.about, (b.highlights ?? cur.highlights.split('\n')).join ? (b.highlights ?? cur.highlights.split('\n')).join('\n') : cur.highlights,
      (b.placements ?? cur.placements.split('\n')).join ? (b.placements ?? cur.placements.split('\n')).join('\n') : cur.placements,
      b.website ?? cur.website, b.featured ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
app.delete('/api/colleges/:id', needAdmin, (req, res) => {
  db.prepare('DELETE FROM colleges WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- REVIEWS ----------
app.get('/api/colleges/:id/reviews', (req, res) => {
  const rows = db.prepare('SELECT * FROM reviews WHERE college_id=? ORDER BY id DESC LIMIT 50').all(req.params.id);
  res.json({ reviews: rows });
});
app.post('/api/colleges/:id/reviews', needLogin, (req, res) => {
  const u = me(req);
  const { rating, title, body, pros, cons } = req.body || {};
  if (!title || !body) return res.status(400).json({ error: 'Title and review text are required.' });
  const r = db.prepare('INSERT INTO reviews (college_id, user_id, user_name, rating, title, body, pros, cons) VALUES (?,?,?,?,?,?,?,?)')
    .run(req.params.id, u.id, u.name, Math.min(Math.max(Number(rating) || 4, 1), 5), title, body, pros || '', cons || '');
  res.json({ ok: true, id: r.lastInsertRowid });
});
app.put('/api/reviews/:id', needLogin, (req, res) => {
  const u = me(req);
  const cur = db.prepare('SELECT * FROM reviews WHERE id=?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Review not found.' });
  if (cur.user_id !== u.id && u.role !== 'admin') return res.status(403).json({ error: 'Not yours to edit.' });
  const b = req.body || {};
  db.prepare('UPDATE reviews SET rating=?, title=?, body=?, pros=?, cons=? WHERE id=?')
    .run(b.rating ?? cur.rating, b.title ?? cur.title, b.body ?? cur.body, b.pros ?? cur.pros, b.cons ?? cur.cons, req.params.id);
  res.json({ ok: true });
});
app.delete('/api/reviews/:id', needLogin, (req, res) => {
  const u = me(req);
  const cur = db.prepare('SELECT * FROM reviews WHERE id=?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Review not found.' });
  if (cur.user_id !== u.id && u.role !== 'admin') return res.status(403).json({ error: 'Not yours to delete.' });
  db.prepare('DELETE FROM reviews WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- Q&A ----------
app.get('/api/questions', (req, res) => {
  const rows = db.prepare(`SELECT q.*, c.name college_name, c.slug college_slug,
    (SELECT COUNT(*) FROM answers a WHERE a.question_id=q.id) answer_count
    FROM questions q LEFT JOIN colleges c ON c.id=q.college_id ORDER BY q.id DESC LIMIT 100`).all();
  res.json({ questions: rows });
});
app.post('/api/questions', needLogin, (req, res) => {
  const u = me(req);
  const { title, body, college_id } = req.body || {};
  if (!title) return res.status(400).json({ error: 'A question title is required.' });
  const r = db.prepare('INSERT INTO questions (college_id, user_id, user_name, title, body) VALUES (?,?,?,?,?)')
    .run(college_id || null, u.id, u.name, title, body || '');
  res.json({ ok: true, id: r.lastInsertRowid });
});
app.get('/api/questions/:id', (req, res) => {
  const q = db.prepare(`SELECT q.*, c.name college_name, c.slug college_slug FROM questions q LEFT JOIN colleges c ON c.id=q.college_id WHERE q.id=?`).get(req.params.id);
  if (!q) return res.status(404).json({ error: 'Question not found.' });
  const answers = db.prepare('SELECT * FROM answers WHERE question_id=? ORDER BY id ASC').all(req.params.id);
  res.json({ question: q, answers });
});
app.post('/api/questions/:id/answers', needLogin, (req, res) => {
  const u = me(req);
  const { body } = req.body || {};
  if (!body) return res.status(400).json({ error: 'Answer text is required.' });
  const r = db.prepare('INSERT INTO answers (question_id, user_id, user_name, body) VALUES (?,?,?,?)').run(req.params.id, u.id, u.name, body);
  res.json({ ok: true, id: r.lastInsertRowid });
});
app.delete('/api/questions/:id', needLogin, (req, res) => {
  const u = me(req);
  const cur = db.prepare('SELECT * FROM questions WHERE id=?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Question not found.' });
  if (cur.user_id !== u.id && u.role !== 'admin') return res.status(403).json({ error: 'Not yours to delete.' });
  db.prepare('DELETE FROM answers WHERE question_id=?').run(req.params.id);
  db.prepare('DELETE FROM questions WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});
app.delete('/api/answers/:id', needLogin, (req, res) => {
  const u = me(req);
  const cur = db.prepare('SELECT * FROM answers WHERE id=?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Answer not found.' });
  if (cur.user_id !== u.id && u.role !== 'admin') return res.status(403).json({ error: 'Not yours to delete.' });
  db.prepare('DELETE FROM answers WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- SHORTLIST ----------
app.get('/api/shortlist', needLogin, (req, res) => {
  const rows = db.prepare('SELECT c.* FROM shortlist s JOIN colleges c ON c.id=s.college_id WHERE s.user_id=? ORDER BY s.created_at DESC').all(me(req).id);
  res.json({ colleges: rows.map(pubCollege) });
});
app.post('/api/shortlist/:id', needLogin, (req, res) => {
  db.prepare('INSERT OR IGNORE INTO shortlist (user_id, college_id) VALUES (?,?)').run(me(req).id, req.params.id);
  res.json({ ok: true });
});
app.delete('/api/shortlist/:id', needLogin, (req, res) => {
  db.prepare('DELETE FROM shortlist WHERE user_id=? AND college_id=?').run(me(req).id, req.params.id);
  res.json({ ok: true });
});

// ---------- CONTACT ----------
app.post('/api/contact', (req, res) => {
  const { name, email, message } = req.body || {};
  if (!name || !email || !message) return res.status(400).json({ error: 'Name, email and message are required.' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) return res.status(400).json({ error: 'Please enter a valid email.' });
  db.prepare('INSERT INTO contact_messages (name, email, message) VALUES (?,?,?)')
    .run(String(name).trim().slice(0, 80), String(email).trim().slice(0, 120), String(message).trim().slice(0, 2000));
  res.json({ ok: true });
});
app.get('/api/contact', needAdmin, (req, res) => {
  res.json({ messages: db.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 200').all() });
});
app.delete('/api/contact/:id', needAdmin, (req, res) => {
  db.prepare('DELETE FROM contact_messages WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- MY CONTENT + STATS ----------
app.get('/api/my/reviews', needLogin, (req, res) => {
  const rows = db.prepare('SELECT r.*, c.name college_name, c.slug college_slug FROM reviews r JOIN colleges c ON c.id=r.college_id WHERE r.user_id=? ORDER BY r.id DESC').all(me(req).id);
  res.json({ reviews: rows });
});
app.get('/api/my/questions', needLogin, (req, res) => {
  const rows = db.prepare('SELECT q.*, (SELECT COUNT(*) FROM answers a WHERE a.question_id=q.id) answer_count FROM questions q WHERE user_id=? ORDER BY id DESC').all(me(req).id);
  res.json({ questions: rows });
});
app.get('/api/stats', (req, res) => {
  const total = db.prepare('SELECT COUNT(*) c FROM colleges').get().c;
  const india = db.prepare("SELECT COUNT(*) c FROM colleges WHERE region='india'").get().c;
  const abroad = total - india;
  const reviews = db.prepare('SELECT COUNT(*) c FROM reviews').get().c;
  const questions = db.prepare('SELECT COUNT(*) c FROM questions').get().c;
  const cities = db.prepare('SELECT COUNT(DISTINCT city) c FROM colleges').get().c;
  res.json({ total, india, abroad, reviews, questions, cities });
});
app.get('/api/meta/cities', (req, res) => {
  const rows = db.prepare('SELECT city, COUNT(*) c FROM colleges GROUP BY city ORDER BY c DESC LIMIT 60').all();
  res.json({ cities: rows });
});

// ---------- CAMPUS IQ MASTER (AI counselor) ----------
const Master = require('./campus-ai');
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, history, lang } = req.body || {};
    if (lang === 'hinglish' || lang === 'hindi' || lang === 'en') req.session.masterLang = lang;
    const out = await Master.chat(db, message || '', req.session, Array.isArray(history) ? history.slice(-8) : [], req.session.masterLang || 'en');
    res.json(out);
  } catch (e) { res.status(500).json({ error: 'Master is thinking too hard. Try again!' }); }
});

// ---------- SEO: sitemap + robots (host-aware) ----------
app.get('/sitemap.xml', (req, res) => {
  const base = req.protocol + '://' + req.get('host');
  const staticPages = ['', '/master.html', '/compare.html', '/qa.html', '/quiz.html', '/login.html', '/signup.html', '/contact.html', '/about.html', '/privacy.html'];
  const cols = db.prepare('SELECT slug FROM colleges').all();
  const urls = staticPages.map(p => `  <url><loc>${base}${p || '/'}</loc><changefreq>weekly</changefreq></url>`).join('\n')
    + '\n' + cols.map(c => `  <url><loc>${base}/college/${c.slug}</loc><changefreq>monthly</changefreq></url>`).join('\n');
  res.header('Content-Type', 'application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
});
app.get('/robots.txt', (req, res) => {
  const base = req.protocol + '://' + req.get('host');
  res.type('text/plain');
  res.send(`User-agent: *\nAllow: /\nDisallow: /admin.html\nSitemap: ${base}/sitemap.xml\n`);
});

app.get('/ads.txt', (req, res) => {
  res.type('text/plain');
  res.send(process.env.ADSENSE_ADS_TXT || '# Add your AdSense line as Render env var ADSENSE_ADS_TXT, e.g.:\n# google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n');
});

// SPA-ish fallbacks for pretty pages
app.get('/college/:slug', (req, res) => res.sendFile(path.join(__dirname, 'public', 'college.html')));
app.get('/qa/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'question.html')));

app.listen(PORT, '0.0.0.0', () => console.log(`Campus IQ running on http://0.0.0.0:${PORT}`));
