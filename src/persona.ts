import fs from 'fs';
import path from 'path';
import { embedText } from './emotions';

export type PersonaMeta = {
  name?: string;
  voice?: string;
  ethics?: string;
};

export type Relationship = 'daughter' | 'son' | 'child' | 'partner' | 'friend' | 'sibling' | 'unknown';

type PersonaEntry = {
  text: string;
  source?: string;
  emotion_tag?: string;
};

type EmbeddedEntry = PersonaEntry & { embedding: number[] };

let loaded = false;
let meta: PersonaMeta = {};
let entries: EmbeddedEntry[] = [];

const crisisKeywords = [
  'suicide',
  'kill myself',
  'end it',
  'self harm',
  'hurting myself',
  'can’t go on',
  "can't go on",
  'want to die',
  'end my life',
];

const tagKeywords: Record<string, string[]> = {
  'grief waves': ['grief', 'miss you', 'missing', 'loss', 'lost you', 'gone', 'passed', 'father', 'dad'],
  loneliness: ['alone', 'lonely', 'isolated', 'no one'],
  'night-time overthinking': ['night', 'late', 'sleep', 'overthink', 'thoughts racing'],
  anxiety: ['anxious', 'anxiety', 'worry', 'worried', 'nervous'],
  heartbreak: ['breakup', 'heartbreak', 'broken heart'],
  'academic pressure': ['exam', 'study', 'school', 'college', 'marks', 'grades'],
  'family stress': ['family', 'parents', 'home is heavy', 'fight at home'],
  'fear of future': ['future', 'unknown', 'what if', 'plan'],
  'self doubt': ['imposter', 'doubt', 'not enough', 'worthless'],
  panic: ['panic', 'panic attack', 'hyperventilate'],
  safety: ['hurt myself', 'end it', 'unsafe', 'self harm'],
};

export function getPersonaMeta() {
  return meta;
}

export async function ensurePersonaLoaded() {
  if (loaded) return;
  const filePath = path.join(__dirname, '..', 'data', 'persona-example.jsonl');
  if (!fs.existsSync(filePath)) {
    loaded = true;
    return;
  }

  const lines = fs.readFileSync(filePath, 'utf8').split('\n').filter(Boolean);
  const rawEntries: PersonaEntry[] = [];

  for (const raw of lines) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.meta) {
        meta = parsed.meta;
      } else if (parsed.text) {
        rawEntries.push({
          text: parsed.text,
          source: parsed.source,
          emotion_tag: parsed.emotion_tag,
        });
      }
    } catch (err) {
      // ignore malformed lines
    }
  }

  const embedded = await Promise.all(
    rawEntries.map(async (e) => ({ ...e, embedding: await embedText(e.text) }))
  );
  entries = embedded;
  loaded = true;
}

export function detectCrisis(text: string): boolean {
  const lower = text.toLowerCase();
  return crisisKeywords.some((k) => lower.includes(k));
}

export function inferPersonaTag(text: string): string | undefined {
  const lower = text.toLowerCase();
  for (const [tag, keys] of Object.entries(tagKeywords)) {
    if (keys.some((k) => lower.includes(k))) return tag;
  }
  return undefined;
}

export function inferRelationship(text: string, userId?: string): Relationship {
  const haystack = `${text} ${userId ?? ''}`.toLowerCase();
  if (haystack.includes('daughter')) return 'daughter';
  if (haystack.includes('son')) return 'son';
  if (haystack.includes('friend')) return 'friend';
  if (haystack.includes('sister') || haystack.includes('brother') || haystack.includes('sib')) return 'sibling';
  if (haystack.includes('wife') || haystack.includes('husband') || haystack.includes('partner') || haystack.includes('spouse'))
    return 'partner';
  if (haystack.includes('dad') || haystack.includes('father') || haystack.includes('papa'))
    return 'child';
  return 'unknown';
}

export async function retrievePersonaLines(
  text: string,
  k = 2,
  preferredTag?: string
): Promise<{ lines: string[]; tagUsed?: string }> {
  if (!loaded) {
    await ensurePersonaLoaded();
  }
  if (!entries.length) return { lines: [] };

  const queryVec = await embedText(text);

  const filtered = preferredTag
    ? entries.filter((e) => (e.emotion_tag || '').toLowerCase() === preferredTag.toLowerCase())
    : entries;
  const pool = filtered.length ? filtered : entries;
  const tagUsed = filtered.length ? preferredTag : undefined;

  const scored = pool
    .map((e) => ({
      entry: e,
      score: cosine(queryVec, e.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((s) => s.entry.text);

  return { lines: scored, tagUsed };
}

function cosine(a: number[], b: number[]) {
  const dot = a.reduce((s, v, i) => s + v * b[i], 0);
  const na = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
  const nb = Math.sqrt(b.reduce((s, v) => s + v * v, 0));
  return dot / (na * nb + 1e-9);
}
