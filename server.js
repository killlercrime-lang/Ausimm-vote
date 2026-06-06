const express = require("express");
const nodemailer = require("nodemailer");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ─── CONFIG ──────────────────────────────────────────────────────────────────
// Fill these in with your Gmail (or any SMTP) credentials
// For Gmail: enable "App Passwords" in your Google account security settings
const EMAIL_USER = process.env.EMAIL_USER || "your-email@gmail.com";
const EMAIL_PASS = process.env.EMAIL_PASS || "your-app-password";
const EMAIL_FROM = `"AUSIMM Vote Area" <${EMAIL_USER}>`;

// ─── IN-MEMORY STORE ─────────────────────────────────────────────────────────
// For a real production app, replace with a database (SQLite, PostgreSQL, etc.)
const otpStore = {};     // { email: { otp, expiresAt } }
const voteStore = {};    // { emailHash: candidateId }
const voteCounts = { bamfo: 0, steven: 0 };

// ─── EMAIL TRANSPORTER ───────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: EMAIL_USER, pass: EMAIL_PASS }
});

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function hashEmail(email) {
  let hash = 0;
  for (const c of email.toLowerCase().trim()) {
    hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  }
  return "u_" + hash.toString(36);
}

// ─── ROUTES ──────────────────────────────────────────────────────────────────

// Send OTP to email
app.post("/api/send-otp", async (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes("@")) {
    return res.status(400).json({ error: "Please provide a valid email address." });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const now = Date.now();

  // Rate-limit: one OTP per 60 seconds
  if (otpStore[normalizedEmail] && otpStore[normalizedEmail].sentAt) {
    const elapsed = now - otpStore[normalizedEmail].sentAt;
    if (elapsed < 60000) {
      const wait = Math.ceil((60000 - elapsed) / 1000);
      return res.status(429).json({ error: `Please wait ${wait} seconds before requesting another code.` });
    }
  }

  const otp = generateOTP();
  otpStore[normalizedEmail] = {
    otp,
    expiresAt: now + 10 * 60 * 1000, // 10 minutes
    sentAt: now
  };

  const mailOptions = {
    from: EMAIL_FROM,
    to: email,
    subject: "Your AUSIMM Vote Login Code",
    html: `
      <div style="font-family: Georgia, serif; max-width: 480px; margin: auto; background: #0f172a; color: #f8fafc; padding: 40px 32px; border-radius: 12px;">
        <div style="text-align:center; border-bottom: 2px solid #c9a227; padding-bottom: 20px; margin-bottom: 28px;">
          <div style="font-size:11px; letter-spacing:6px; color:#c9a227; font-family:sans-serif; font-weight:700;">AUSIMM</div>
          <div style="font-size:26px; font-weight:700; letter-spacing:2px; margin-top:4px;">VOTE AREA</div>
        </div>
        <p style="color:#94a3b8; font-size:14px; font-family:sans-serif; margin-bottom:24px;">
          You requested a login code for the AUSIMM Vote portal. Use the code below to sign in:
        </p>
        <div style="background:#1e293b; border: 1px solid #c9a227; border-radius:10px; text-align:center; padding:24px;">
          <div style="font-size:42px; font-weight:700; letter-spacing:12px; color:#c9a227; font-family:monospace;">${otp}</div>
          <div style="color:#64748b; font-size:12px; font-family:sans-serif; margin-top:10px;">Valid for 10 minutes</div>
        </div>
        <p style="color:#475569; font-size:12px; font-family:sans-serif; margin-top:24px; text-align:center;">
          If you didn't request this, you can safely ignore this email.
        </p>
        <div style="text-align:center; margin-top:28px; border-top:1px solid #1e293b; padding-top:16px; color:#334155; font-size:11px; font-family:sans-serif; letter-spacing:2px;">
          AUSIMM · SECURE VOTING PORTAL
        </div>
      </div>
    `
  };

  try {
    await transporter.sendMail(mailOptions);
    res.json({ success: true, message: "Code sent! Check your inbox." });
  } catch (err) {
    console.error("Email error:", err);
    res.status(500).json({ error: "Failed to send email. Please try again." });
  }
});

// Verify OTP and return session token
app.post("/api/verify-otp", (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ error: "Missing email or code." });

  const normalizedEmail = email.toLowerCase().trim();
  const record = otpStore[normalizedEmail];

  if (!record) return res.status(400).json({ error: "No code was sent to this email. Please request a new one." });
  if (Date.now() > record.expiresAt) return res.status(400).json({ error: "Your code has expired. Please request a new one." });
  if (record.otp !== otp.trim()) return res.status(400).json({ error: "Incorrect code. Please try again." });

  // Clear OTP after successful use
  delete otpStore[normalizedEmail];

  const userId = hashEmail(normalizedEmail);
  const hasVoted = !!voteStore[userId];
  const userVote = hasVoted ? voteStore[userId] : null;

  res.json({ success: true, userId, hasVoted, userVote });
});

// Cast vote
app.post("/api/vote", (req, res) => {
  const { userId, candidate } = req.body;
  if (!userId || !["bamfo", "steven"].includes(candidate)) {
    return res.status(400).json({ error: "Invalid vote." });
  }
  if (voteStore[userId]) {
    return res.status(400).json({ error: "You have already voted.", alreadyVoted: true, userVote: voteStore[userId] });
  }

  voteStore[userId] = candidate;
  voteCounts[candidate]++;

  res.json({ success: true, votes: voteCounts });
});

// Get current vote totals (public)
app.get("/api/results", (req, res) => {
  const total = voteCounts.bamfo + voteCounts.steven;
  res.json({
    votes: voteCounts,
    total,
    bamfoPct: total ? Math.round((voteCounts.bamfo / total) * 100) : 50,
    stevenPct: total ? Math.round((voteCounts.steven / total) * 100) : 50
  });
});

// ─── START ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n✅ AUSIMM Vote server running at http://localhost:${PORT}\n`);
});
