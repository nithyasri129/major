"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadModel = loadModel;
exports.embedText = embedText;
exports.detectEmotion = detectEmotion;
const onnxruntime_node_1 = __importDefault(require("onnxruntime-node"));
const fs_1 = require("fs");
const path_1 = require("path");
const keywordMap = {
    joy: ['happy', 'glad', 'excited', 'grateful', 'proud'],
    sadness: ['sad', 'down', 'blue', 'lonely', 'disappointed', 'miss', 'missing', 'missed', 'grief', 'grieving', 'lost', 'loss'],
    anger: ['angry', 'mad', 'frustrated', 'annoyed', 'enraged'],
    fear: ['afraid', 'scared', 'anxious', 'nervous', 'worried'],
    surprise: ['surprised', 'shocked', 'amazed', 'whoa', 'unexpected'],
    neutrality: ['okay', 'fine', 'neutral', 'alright', 'regular'],
    affection: ['love', 'caring', 'kind', 'warm', 'appreciate', 'dad', 'father', 'mom', 'mother'],
};
const baseWeights = {
    joy: 1,
    sadness: 1.1,
    anger: 1,
    fear: 1,
    surprise: 0.3,
    neutrality: 0.6,
    affection: 1.05,
};
function tokenize(text) {
    return text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
}
function cosine(a, b) {
    const dot = a.reduce((s, v, i) => s + v * b[i], 0);
    const na = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
    const nb = Math.sqrt(b.reduce((s, v) => s + v * v, 0));
    return dot / (na * nb + 1e-9);
}
// Model is lazy-loaded once
let model = null;
async function loadModel() {
    if (model)
        return;
    const modelPath = (0, path_1.join)(__dirname, '..', 'models', 'minilm.onnx');
    if (!(0, fs_1.existsSync)(modelPath))
        return; // fallback to heuristic embeddings
    model = await onnxruntime_node_1.default.InferenceSession.create(modelPath);
}
// Placeholder embedding until tokenizer+model wiring is added
async function embedText(text) {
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
async function detectEmotion(text) {
    const tokens = tokenize(text);
    const textLower = text.toLowerCase();
    const griefBoost = textLower.includes('miss') || textLower.includes('miss you') || textLower.includes('lost you');
    const keywordScores = Object.keys(keywordMap).map((label) => {
        const hits = tokens.filter((t) => keywordMap[label].includes(t)).length;
        let score = hits * 0.7 + baseWeights[label] * 0.3;
        if (label === 'sadness' && griefBoost)
            score += 0.8;
        if (label === 'affection' && griefBoost)
            score += 0.4;
        if (label === 'surprise' && griefBoost)
            score -= 0.5;
        return { label, score };
    });
    const prototypes = {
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
        Promise.all(Object.keys(prototypes).map(async (label) => ({
            label,
            vec: await embedText(prototypes[label]),
        }))),
    ]);
    const embedScores = protoVecs.map(({ label, vec }) => ({
        label,
        score: cosine(inputVec, vec),
    }));
    const combined = keywordScores.map((kw) => {
        const emb = embedScores.find((e) => e.label === kw.label).score;
        return { label: kw.label, score: kw.score * 0.7 + emb * 0.3 };
    });
    combined.sort((a, b) => b.score - a.score);
    return { top: combined[0], all: combined };
}
//# sourceMappingURL=emotions.js.map