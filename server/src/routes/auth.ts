import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { db, type SmsCodeRow, type UserRow } from '../db.js';
import { randomAvatarColor, requireAuth, signToken } from '../auth.js';
import {
  activeProviderName,
  generateCode,
  normalizePhone,
  sendVerificationCode,
} from '../sms.js';

export const authRouter = Router();

const RESEND_WINDOW_MS = 60_000; // 1 minute between codes
const HOURLY_LIMIT = 5; // max 5 codes per phone per hour
const HOURLY_WINDOW_MS = 60 * 60_000;
const CODE_TTL_MS = 10 * 60_000;
const MAX_VERIFY_ATTEMPTS = 5;

function generateUsernameFromPhone(phone: string): string {
  // Use last 6 digits + 4 random chars to make a plausible default username.
  const digits = phone.replace(/[^0-9]/g, '');
  const suffix = digits.slice(-6);
  return `user${suffix}${nanoid(4).toLowerCase()}`;
}

const credentialsSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/, 'username can contain letters, digits and underscores only'),
  password: z.string().min(6).max(128),
  displayName: z.string().min(1).max(40).optional(),
});

authRouter.post('/register', async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'invalid input' });
    return;
  }
  const username = parsed.data.username.toLowerCase();
  const displayName = parsed.data.displayName?.trim() || username;
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    res.status(409).json({ error: 'username already taken' });
    return;
  }
  const id = nanoid(12);
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const now = Date.now();
  const avatarColor = randomAvatarColor();
  db.prepare(
    `INSERT INTO users (id, username, display_name, password_hash, avatar_color, bio, created_at, last_seen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, username, displayName, passwordHash, avatarColor, '', now, now);
  const token = signToken({ uid: id, username });
  res.json({
    token,
    user: serializeUser(db.prepare<[string], UserRow>('SELECT * FROM users WHERE id = ?').get(id)!),
  });
});

authRouter.post('/login', async (req, res) => {
  const parsed = credentialsSchema.pick({ username: true, password: true }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid input' });
    return;
  }
  const username = parsed.data.username.toLowerCase();
  const row = db.prepare<[string], UserRow>('SELECT * FROM users WHERE username = ?').get(username);
  if (!row) {
    res.status(401).json({ error: 'invalid credentials' });
    return;
  }
  const ok = await bcrypt.compare(parsed.data.password, row.password_hash);
  if (!ok) {
    res.status(401).json({ error: 'invalid credentials' });
    return;
  }
  db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), row.id);
  const token = signToken({ uid: row.id, username: row.username });
  res.json({ token, user: serializeUser(row) });
});

authRouter.get('/me', requireAuth, (req, res) => {
  const row = db
    .prepare<[string], UserRow>('SELECT * FROM users WHERE id = ?')
    .get(req.user!.uid);
  if (!row) {
    res.status(404).json({ error: 'not found' });
    return;
  }
  res.json({ user: serializeUser(row) });
});

export function serializeUser(row: UserRow) {
  let links: { label: string; url: string }[] = [];
  try {
    const parsed = JSON.parse(row.links || '[]');
    if (Array.isArray(parsed)) links = parsed;
  } catch {
    links = [];
  }
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarColor: row.avatar_color,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    statusEmoji: row.status_emoji,
    statusText: row.status_text,
    accentColor: row.accent_color,
    links,
    phone: row.phone ?? null,
    phoneVerified: !!row.phone_verified,
    onboarded: !!row.onboarded,
    createdAt: row.created_at,
    lastSeen: row.last_seen,
  };
}

authRouter.get('/config', (_req, res) => {
  const provider = activeProviderName();
  res.json({
    smsProvider: provider,
    smsDev: provider === 'console',
    appName: process.env.APP_NAME || 'Aurora',
    version: process.env.APP_VERSION || '0.1.0',
  });
});

const updateSchema = z.object({
  displayName: z.string().min(1).max(40).optional(),
  bio: z.string().max(280).optional(),
  statusEmoji: z.string().max(8).optional(),
  statusText: z.string().max(60).optional(),
  accentColor: z.string().max(120).optional(),
  avatarUrl: z.string().max(300).nullable().optional(),
  links: z
    .array(
      z.object({
        label: z.string().min(1).max(40),
        url: z.string().min(1).max(200),
      }),
    )
    .max(6)
    .optional(),
  onboarded: z.boolean().optional(),
});

authRouter.patch('/me', requireAuth, (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid input' });
    return;
  }
  const fields: string[] = [];
  const values: unknown[] = [];
  const data = parsed.data;
  if (data.displayName !== undefined) {
    fields.push('display_name = ?');
    values.push(data.displayName);
  }
  if (data.bio !== undefined) {
    fields.push('bio = ?');
    values.push(data.bio);
  }
  if (data.statusEmoji !== undefined) {
    fields.push('status_emoji = ?');
    values.push(data.statusEmoji);
  }
  if (data.statusText !== undefined) {
    fields.push('status_text = ?');
    values.push(data.statusText);
  }
  if (data.accentColor !== undefined) {
    fields.push('accent_color = ?');
    values.push(data.accentColor);
  }
  if (data.avatarUrl !== undefined) {
    fields.push('avatar_url = ?');
    values.push(data.avatarUrl);
  }
  if (data.links !== undefined) {
    fields.push('links = ?');
    values.push(JSON.stringify(data.links));
  }
  if (data.onboarded !== undefined) {
    fields.push('onboarded = ?');
    values.push(data.onboarded ? 1 : 0);
  }
  if (fields.length === 0) {
    res.json({ ok: true });
    return;
  }
  values.push(req.user!.uid);
  db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  const row = db
    .prepare<[string], UserRow>('SELECT * FROM users WHERE id = ?')
    .get(req.user!.uid)!;
  res.json({ user: serializeUser(row) });
});

// ---------------------------------------------------------------------------
// SMS verification login (phone-first, Telegram-style)
// ---------------------------------------------------------------------------

const smsStartSchema = z.object({
  phone: z.string().min(6).max(24),
});

authRouter.post('/sms/start', async (req, res) => {
  const parsed = smsStartSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid phone' });
    return;
  }
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: 'invalid phone' });
    return;
  }
  const now = Date.now();
  const recent = db
    .prepare<[string, number], { created_at: number; total: number }>(
      `SELECT MAX(created_at) as created_at, COUNT(*) as total
       FROM sms_codes WHERE phone = ? AND created_at > ?`,
    )
    .get(phone, now - HOURLY_WINDOW_MS);
  if (recent && recent.total >= HOURLY_LIMIT) {
    res.status(429).json({ error: 'too many codes requested, try again later' });
    return;
  }
  if (recent?.created_at && now - recent.created_at < RESEND_WINDOW_MS) {
    res.status(429).json({
      error: 'please wait before requesting another code',
      retryAfter: Math.ceil((RESEND_WINDOW_MS - (now - recent.created_at)) / 1000),
    });
    return;
  }
  const code = generateCode();
  const codeHash = await bcrypt.hash(code, 8);
  const id = nanoid(16);
  const ip = (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || '').slice(0, 64);
  db.prepare(
    `INSERT INTO sms_codes (id, phone, code_hash, attempts, created_at, expires_at, ip)
     VALUES (?, ?, ?, 0, ?, ?, ?)`,
  ).run(id, phone, codeHash, now, now + CODE_TTL_MS, ip || null);

  const result = await sendVerificationCode(phone, code);
  if (!result.ok) {
    res.status(502).json({ error: result.error ?? 'sms provider failure' });
    return;
  }
  const expiresIn = Math.ceil(CODE_TTL_MS / 1000);
  res.json({
    ok: true,
    provider: activeProviderName(),
    phone,
    expiresIn,
    // Only the console provider returns devCode — never exposed for real providers.
    devCode: result.devCode,
  });
});

const smsVerifySchema = z.object({
  phone: z.string().min(6).max(24),
  code: z.string().regex(/^\d{4,8}$/),
  displayName: z.string().min(1).max(40).optional(),
});

authRouter.post('/sms/verify', async (req, res) => {
  const parsed = smsVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid input' });
    return;
  }
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: 'invalid phone' });
    return;
  }
  const now = Date.now();
  const row = db
    .prepare<[string, number], SmsCodeRow>(
      `SELECT * FROM sms_codes
       WHERE phone = ? AND consumed_at IS NULL AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(phone, now);
  if (!row) {
    res.status(400).json({ error: 'code expired or not requested' });
    return;
  }
  if (row.attempts >= MAX_VERIFY_ATTEMPTS) {
    db.prepare('UPDATE sms_codes SET consumed_at = ? WHERE id = ?').run(now, row.id);
    res.status(429).json({ error: 'too many attempts; request a new code' });
    return;
  }
  const ok = await bcrypt.compare(parsed.data.code, row.code_hash);
  if (!ok) {
    db.prepare('UPDATE sms_codes SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    res.status(400).json({
      error: 'incorrect code',
      attemptsLeft: Math.max(0, MAX_VERIFY_ATTEMPTS - (row.attempts + 1)),
    });
    return;
  }
  db.prepare('UPDATE sms_codes SET consumed_at = ? WHERE id = ?').run(now, row.id);

  // Look up existing user or create new one.
  let user = db
    .prepare<[string], UserRow>('SELECT * FROM users WHERE phone = ?')
    .get(phone);
  if (!user) {
    const id = nanoid(12);
    const username = generateUsernameFromPhone(phone);
    const displayName = parsed.data.displayName?.trim() || username;
    const avatarColor = randomAvatarColor();
    // We still keep password_hash NOT NULL — store an unusable hash for phone-only users.
    const placeholder = await bcrypt.hash(nanoid(32), 8);
    db.prepare(
      `INSERT INTO users
        (id, username, display_name, password_hash, avatar_color, phone, phone_verified, onboarded, created_at, last_seen)
       VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
    ).run(id, username, displayName, placeholder, avatarColor, phone, now, now);
    user = db.prepare<[string], UserRow>('SELECT * FROM users WHERE id = ?').get(id)!;
  } else {
    db.prepare('UPDATE users SET last_seen = ?, phone_verified = 1 WHERE id = ?').run(now, user.id);
  }
  const token = signToken({ uid: user.id, username: user.username });
  res.json({ token, user: serializeUser(user) });
});

/**
 * Dev-only endpoint that returns the latest unconsumed code for a phone.
 * Only enabled when SMS_PROVIDER=console, so production setups never leak codes.
 */
authRouter.get('/sms/dev-code', (req, res) => {
  if ((process.env.SMS_PROVIDER ?? 'console') !== 'console') {
    res.status(404).end();
    return;
  }
  const phone = normalizePhone(String(req.query.phone ?? ''));
  if (!phone) {
    res.status(400).json({ error: 'phone required' });
    return;
  }
  const row = db
    .prepare<[string, number], { id: string }>(
      `SELECT id FROM sms_codes
       WHERE phone = ? AND consumed_at IS NULL AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(phone, Date.now());
  if (!row) {
    res.status(404).json({ error: 'no active code' });
    return;
  }
  // We never persist the plaintext code — it was already shown in the server log
  // by the console provider. The dev endpoint just confirms there is an active
  // request; the user reads the actual code from the console.
  res.json({ ok: true, requestId: row.id });
});
