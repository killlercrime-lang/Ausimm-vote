# AUSIMM Vote Area

Official voting portal with email OTP login.

---

## Quick Setup (5 minutes)

### 1. Install dependencies
```
npm install
```

### 2. Set up your email credentials

**Option A — Gmail (easiest):**
1. Go to your Google Account → Security → 2-Step Verification → App Passwords
2. Create a new App Password for "Mail"
3. Copy the 16-character password

**Option B — Any SMTP provider** (SendGrid, Mailgun, etc.) — edit the transporter in `server.js`

### 3. Set environment variables

Create a `.env` file or set them in your terminal:

```
EMAIL_USER=your-gmail@gmail.com
EMAIL_PASS=your-16-char-app-password
PORT=3000
```

Or set inline when running:
```
EMAIL_USER=you@gmail.com EMAIL_PASS=xxxx node server.js
```

### 4. Run locally
```
node server.js
```
Visit: http://localhost:3000

---

## Deploy Online (Free — Render.com)

1. Push this folder to a GitHub repository
2. Go to https://render.com → New → Web Service
3. Connect your GitHub repo
4. Set Build Command: `npm install`
5. Set Start Command: `node server.js`
6. Add Environment Variables:
   - `EMAIL_USER` = your Gmail
   - `EMAIL_PASS` = your app password
7. Click Deploy

Your site will be live at: `https://your-app-name.onrender.com`

---

## How It Works

| Step | What happens |
|------|-------------|
| User enters email | Server sends a 6-digit OTP via Gmail |
| User enters OTP | Server verifies it (10-min expiry) |
| User selects candidate | BAMFO or STEVEN — one click |
| User confirms | Vote is permanently recorded |
| Results | Live bar chart visible to everyone |

**One vote per email address.** The email is hashed to a user ID — no raw emails stored against votes.

---

## For Production Use

To persist votes across server restarts, replace the in-memory stores in `server.js` with a database:
- **SQLite** (simple, file-based): use the `better-sqlite3` package
- **PostgreSQL** (scalable): use the `pg` package + add connection string env var

The vote logic is clearly marked in `server.js` with `// ─── IN-MEMORY STORE ───` comments.
