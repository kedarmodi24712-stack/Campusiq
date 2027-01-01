# CampusIQ – Shiksha-style College Finder (Full-Stack)

For **Class 12 Science & Commerce** students. **192 colleges** pre-loaded:
- **104 in India** — Tier 1 → Tier 3, Science (BTech/BSc/MBBS) & Commerce (BCom/BBA/BMS), incl. Ahmedabad/Gujarat picks
- **88 abroad** — USA (30), UK (24), Australia (18), UAE (16)

## Run
```bash
cd campus-iq
npm install
node server.js   # http://localhost:3000
```

## Features
- 🔍 Shiksha-style search + filters (stream, tier, country, city, budget, sort)
- 🏛 College detail pages: overview, courses & fees, admissions, placements, reviews, Q&A
- ⚖️ Compare up to 4 colleges side-by-side
- ❤️ Shortlist (saved per account), ✍️ reviews, ❓ Q&A forum with answers
- 🔐 Sign up / Sign in (session auth, SQLite storage)
- 🛠 Admin panel to **create, edit & delete** colleges
- 🎓 **Campus IQ Master** — built-in AI counselor (`campus-ai.js` + `POST /api/ai/chat`):
  floating chat widget on every page + full page at `/master.html`.
  Understands recommendations, comparisons, fees, placements, cutoffs,
  exam info (JEE/NEET/CUET/BITSAT/SAT…), scores & follow-ups ("the second one").
  Optional LLM upgrade: set `OPENAI_API_KEY` (and `OPENAI_MODEL`) env vars.

## Demo logins
- Admin: `admin@campusiq.in` / `admin123`
- Student: `student@demo.in` / `demo123`

## Tech
Node.js + Express + better-sqlite3 + express-session + bcryptjs, vanilla HTML/CSS/JS frontend.
