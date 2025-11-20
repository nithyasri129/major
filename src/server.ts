import express from 'express';
import { z } from 'zod';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { detectEmotion, loadModel } from './emotions';
import { respond } from './responder';
import {
  ensurePersonaLoaded,
  retrievePersonaLines,
  detectCrisis,
  getPersonaMeta,
  inferRelationship,
  inferPersonaTag,
} from './persona';
import path from 'path';

const db = new Database('./db/emotions.db');
const app = express();
app.use(express.json());

const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

const inputSchema = z.object({
  userId: z.string().min(1),
  text: z.string().min(1),
  sessionId: z.string().min(1),
});

const createSessionSchema = z.object({
  userId: z.string().min(1),
  label: z.string().min(1).optional(),
});

const renameSessionSchema = z.object({
  userId: z.string().min(1),
  label: z.string().min(1),
});

const deleteSessionSchema = z.object({
  userId: z.string().min(1),
});

function ensureTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      label TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

ensureTables();

function userKey(userId: string, sessionId: string) {
  return `${userId}::${sessionId}`;
}

function decodeSession(userIdWithSession: string) {
  const [user, session] = userIdWithSession.split('::');
  return { user, session };
}

app.get('/api/sessions', (req, res) => {
  const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
  if (!userId) return res.status(400).json({ error: 'userId required' });
  const rows = db
    .prepare(
      `SELECT session_id as sessionId, label, created_at as createdAt
       FROM sessions
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId);
  res.json(rows);
});

app.post('/api/session', (req, res) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { userId, label } = parsed.data;
  const sessionId = uuidv4();
  db.prepare(
    `INSERT INTO sessions (session_id, user_id, label) VALUES (@session_id, @user_id, @label)`
  ).run({ session_id: sessionId, user_id: userId, label: label ?? 'Untitled chat' });
  res.json({ sessionId, label: label ?? 'Untitled chat' });
});

app.post('/api/session/:sessionId/label', (req, res) => {
  const parsed = renameSessionSchema.safeParse({ ...req.body, sessionId: req.params.sessionId });
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { userId, label } = parsed.data;
  const sessionId = req.params.sessionId;
  db.prepare(
    `UPDATE sessions SET label = @label WHERE session_id = @session_id AND user_id = @user_id`
  ).run({ label, session_id: sessionId, user_id: userId });
  res.json({ sessionId, label });
});

app.delete('/api/session/:sessionId', (req, res) => {
  const userIdInput =
    (req.body && typeof req.body.userId === 'string' && req.body.userId) ||
    (typeof req.query.userId === 'string' ? req.query.userId : '');

  const parsed = deleteSessionSchema.safeParse({ userId: userIdInput || 'placeholder' });
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const sessionId = req.params.sessionId;
  const sessionRow = db
    .prepare(`SELECT user_id FROM sessions WHERE session_id = ?`)
    .get(sessionId) as { user_id?: string } | undefined;

  if (!sessionRow) {
    return res.status(404).json({ error: 'session not found' });
  }

  const owningUser = sessionRow.user_id ?? '';
  if (!owningUser) {
    return res.status(400).json({ error: 'session missing user' });
  }
  const owningUserKey = userKey(owningUser, sessionId);

  const delMsg = db.prepare(`DELETE FROM messages WHERE user_id = ?`);
  const delSession = db.prepare(`DELETE FROM sessions WHERE session_id = ?`);
  delMsg.run(owningUserKey);
  delSession.run(sessionId);

  res.json({ sessionId, deleted: true });
});

app.post('/api/emote', async (req, res) => {
  const parsed = inputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { userId, text, sessionId } = parsed.data;

  await ensurePersonaLoaded();
  await loadModel();
  const { top, all } = await detectEmotion(text);
  const personaTag = inferPersonaTag(text);
  const persona = await retrievePersonaLines(text, 2, personaTag);
  const crisis = detectCrisis(text);
  const relationship = inferRelationship(text, userId);
  const response = respond({
    emotion: top.label,
    personaLines: persona.lines,
    crisis,
    personaMeta: getPersonaMeta(),
    relationship,
    tagUsed: persona.tagUsed,
  });

  const user_id = userKey(userId, sessionId);

  const stmt = db.prepare(
    `INSERT INTO messages (id, user_id, text, emotion, confidence, response)
     VALUES (@id, @user_id, @text, @emotion, @confidence, @response)`
  );
  stmt.run({
    id: uuidv4(),
    user_id,
    text,
    emotion: top.label,
    confidence: top.score,
    response,
  });

  return res.json({
    emotion: top,
    scores: all,
    response,
    persona: persona.lines,
    crisis,
    relationship,
    personaTag: persona.tagUsed ?? personaTag,
    sessionId: sessionId ?? null,
  });
});

app.get('/api/history/:userId', (req, res) => {
  const sessionId =
    typeof req.query.sessionId === 'string' && req.query.sessionId.trim().length
      ? req.query.sessionId
      : undefined;
  if (!sessionId) return res.status(400).json({ error: 'sessionId required' });
  const user_id = userKey(req.params.userId, sessionId);
  const rows = db
    .prepare(
      `SELECT id, user_id, text, emotion, confidence, response, created_at
       FROM messages
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(user_id);
  res.json(rows);
});

// Health/info route
app.get('/api/health', (_req, res) => {
  res.json({
    message: 'Emotional AI agent is running. Use POST /api/emote and GET /api/history/:userId.',
  });
});

// Serve the demo page
app.get('/', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

const port = process.env.PORT || 3005;
app.listen(port, () => {
  console.log(`Emotional agent listening on ${port}`);
});
