import ort from 'onnxruntime-node';
import { existsSync } from 'fs';
import { join } from 'path';

export type EmotionLabel =
  | 'joy'
  | 'sadness'
  | 'anger'
  | 'fear'
  | 'surprise'
  | 'neutrality'
  | 'affection';

type EmotionScore = { label: EmotionLabel; score: number };

const keywordMap: Record<EmotionLabel, string[]> = {
  joy: ['happy', 'glad', 'excited', 'grateful', 'proud'],
  sadness: ['sad', 'down', 'blue', 'lonely', 'disappointed', 'miss', 'missing', 'missed', 'grief', 'grieving', 'lost', 'loss'],
  anger: ['angry', 'mad', 'frustrated', 'annoyed', 'enraged'],
  fear: ['afraid', 'scared', 'anxious', 'nervous', 'worried'],
  surprise: ['surprised', 'shocked', 'amazed', 'whoa', 'unexpected'],
  neutrality: ['okay', 'fine', 'neutral', 'alright', 'regular'],
  affection: ['love', 'caring', 'kind', 'warm', 'appreciate'],
};

const baseWeights: Record<EmotionLabel, number> = {
  joy: 1,
  sadness: 1.1,
  anger: 1,
  fear: 1,
  surprise: 0.3,
  neutrality: 0.6,
  affection: 1.05,
};

function tokenize(text: string) {
  return text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
}

function cosine(a: number[], b: number[]) {
  const dot = a.reduce((s, v, i) => s + v * b[i], 0);
  const na = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
  const nb = Math.sqrt(b.reduce((s, v) => s + v * v, 0));
  return dot / (na * nb + 1e-9);
}

// Model is lazy-loaded once
let model: ort.InferenceSession | null = null;
export async function loadModel() {
  if (model) return;
  const modelPath = join(__dirname, '..', 'models', 'minilm.onnx');
  if (!existsSync(modelPath)) return; // fallback to heuristic embeddings
  model = await ort.InferenceSession.create(modelPath);
}

// Placeholder embedding until tokenizer+model wiring is added
export async function embedText(text: string): Promise<number[]> {
  if (model) {
    // If you later wire a tokenizer, run model.run here.
  }
  const vec = new Array(64).fill(0);
  text
    .toLowerCase()
    .split('')
    .forEach((c, idx) => {
      vec[idx % 64] += c.charCodeAt(0) * 0.001;
    });
  return vec;
}

export async function detectEmotion(
  text: string
): Promise<{ top: EmotionScore; all: EmotionScore[] }> {
  const tokens = tokenize(text);

  const textLower = text.toLowerCase();
  const griefBoost = textLower.includes('miss') || textLower.includes('miss you') || textLower.includes('lost you');

  const fearHits = tokens.filter((t) => keywordMap.fear.includes(t)).length;
  const affectionHits = tokens.filter((t) => keywordMap.affection.includes(t)).length;
  const mixedFearAndKin = fearHits > 0 && affectionHits > 0;

  const keywordScores = (Object.keys(keywordMap) as EmotionLabel[]).map((label) => {
    const hits = tokens.filter((t) => keywordMap[label].includes(t)).length;
    let score = hits * 0.9 + baseWeights[label] * 0.3;
    if (label === 'fear' && fearHits > 0) score += 1.2 + (mixedFearAndKin ? 0.5 : 0); // explicit fear words dominate
    if (label === 'sadness' && griefBoost) score += 0.8;
    if (label === 'affection' && griefBoost) score += 0.4;
    if (label === 'affection' && fearHits > 0) score -= 1.1; // prioritize fear over affection when fear words present
    if (label === 'affection' && mixedFearAndKin && affectionHits === 0) score -= 0.4; // extra dampen when only kin words
    if (label === 'surprise' && griefBoost) score -= 0.5;
    return { label, score };
  });

  const prototypes: Record<EmotionLabel, string> = {
    joy: 'I feel joyful and light.',
    sadness: 'I feel down and heavy.',
    anger: 'I feel angry and tense.',
    fear: 'I feel anxious and worried.',
    surprise: 'I feel astonished.',
    neutrality: 'I feel steady and neutral.',
    affection: 'I feel warm and caring.',
  };

  const [inputVec, protoVecs] = await Promise.all([
    embedText(text),
    Promise.all(
      (Object.keys(prototypes) as EmotionLabel[]).map(async (label) => ({
        label,
        vec: await embedText(prototypes[label]),
      }))
    ),
  ]);

  const embedScores = protoVecs.map(({ label, vec }) => ({
    label,
    score: cosine(inputVec, vec),
  }));

  const combined = keywordScores.map((kw) => {
    const emb = embedScores.find((e) => e.label === kw.label)!.score;
    return { label: kw.label, score: kw.score * 0.7 + emb * 0.3 };
  });

  combined.sort((a, b) => b.score - a.score);
  return { top: combined[0], all: combined };
}
