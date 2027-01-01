# 🚀 CampusIQ — Public Launch Guide (go live + appear on Google)

Everything from all our builds is already consolidated in this one website:
search + filters, 192 colleges (India T1–T3 + USA/UK/Australia/UAE), compare,
reviews, Q&A forum, shortlist, sign-in, admin CRUD, **Campus IQ Master AI**
(chat + 🎤 voice + English/Hinglish/हिंदी) and the **Stream Quiz**.

## Step 1 — Put the code on GitHub (10 min)
1. Create a free account at github.com → New repository `campusiq` (public).
2. On your computer:
```bash
git init && git add . && git commit -m "CampusIQ launch"
git branch -M main && git remote add origin https://github.com/YOURNAME/campusiq.git
git push -u origin main
```
> `.env` is never committed — only `.env.example`. The database `campus.db`
> auto-rebuilds (all 192 colleges reseed) on first run anywhere.

## Step 2 — Host it (pick one)

### Option A — Render.com (easiest, FREE) ⭐ recommended to start
1. Sign up at render.com → **New + → Web Service** → connect your GitHub repo.
2. Build command: `npm install` · Start command: `node server.js`.
3. Add env var `SESSION_SECRET` = any long random string.
4. Deploy → you get `https://campusiq.onrender.com` (free, HTTPS included).
5. ⚠️ Free tier sleeps after inactivity (first visitor waits ~30s) and the
   database resets on redeploys. For a serious launch add a **persistent disk**
   ($0.25/GB) mounted at `/app` so accounts/reviews survive, or upgrade later.

### Option B — VPS (Hostinger/Contabo ~₹150–400/month, always-on)
1. Buy the cheapest VPS with Ubuntu → SSH in.
2. `curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs git`
3. `git clone YOUR-REPO && cd campusiq && npm install`
4. Run forever: `npm i -g pm2 && pm2 start server.js && pm2 save && pm2 startup`
5. Point your domain (Step 3) to the server IP + enable HTTPS (Cloudflare free).

## Step 3 — Your own domain (~₹800–1,000/year)
1. Buy `campusiq.in` (or similar) from Cloudflare/Hostinger/GoDaddy.
2. Render: Dashboard → Settings → Custom Domain → add domain → copy the DNS
   records to your registrar. HTTPS is automatic.
3. VPS: add an `A` record to your server IP + put free Cloudflare in front.

## Step 4 — Appear on GOOGLE 🔍 (free)
Built-in SEO is already done: meta tags, Open Graph, JSON-LD schema,
dynamic `/sitemap.xml` (all 192 college pages) and `/robots.txt`.
Now tell Google you exist:
1. Go to **Google Search Console** → Add property → verify via DNS or HTML file.
2. **Sitemaps → Add** `https://yourdomain.com/sitemap.xml`.
3. **URL Inspection** → paste homepage → **Request indexing**. Repeat for
   `/master.html`, `/quiz.html` and 2–3 college pages.
4. Add **Google Analytics 4**: create property → copy your `G-XXXX` Measurement ID
   into `GA_MEASUREMENT_ID` at the top of `public/js/common.js` — tracking is
   already wired on every page (pageviews + signup, login, shortlist, compare,
   AI chat, quiz & contact events).
5. Keep publishing: every review/question/college you add = fresh pages Google
   loves. Share college links on WhatsApp/Instagram/YouTube for first traffic.
6. ⏳ New sites typically appear in Google within **3–14 days**; ranking for
   keywords like "BBA colleges in Ahmedabad" takes weeks–months of content.

## Step 5 — Launch checklist ✅
- [ ] Change `SESSION_SECRET` to a strong random value in production
- [ ] Change the default admin password (`admin@campusiq.in`) after first login
- [ ] Test signup → shortlist → review → admin add/edit/delete on the live URL
- [ ] Submit sitemap in Search Console + request indexing
- [ ] Share on social media + school/college WhatsApp groups

## Approx. costs (INR)
| Item | Cost |
|---|---|
| Hosting (Render free / VPS) | ₹0 – ₹400/month |
| Domain (.in) | ~₹800/year |
| Google listing + Analytics | Free |
| **Total to launch** | **~₹800 for year one** |

Questions? Ask **Campus IQ Master** on the site itself. Good luck! 🎓
