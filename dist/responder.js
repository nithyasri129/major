"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.respond = respond;
const templates = {
    joy: [
        'I can hear the lift in your words; what is fueling that energy right now?',
        "You sound upbeat; want to channel that into today's priority?",
        'Love that spark; what do you want to do with it?',
    ],
    sadness: [
        "I'm hearing some weight there; want one small step to lighten it?",
        'Sounds rough; what is one thing I can simplify for you?',
        'I know this feels heavy; we can pick a tiny action together.',
    ],
    anger: [
        "That tension comes through; let's pinpoint the blocker so it stops stealing your time.",
        'I hear the frustration; want me to draft a plan to tackle it?',
        "You should not have to carry that irritation alone; let's name the snag.",
    ],
    fear: [
        'There is some worry in that; shall we de-risk the next move together?',
        'I hear the anxiety; want a quick checklist to regain control?',
        'We can shrink this by breaking it into the next safe step.',
    ],
    surprise: [
        'That caught you off guard; should we reassess the plan?',
        'Unexpected twist; want me to map options quickly?',
        "Let's steady things and decide what changes, what stays.",
    ],
    neutrality: [
        'Even keel noted; anything you want to tune or optimize right now?',
        'Steady vibes. Should we focus on one improvement?',
        'If you want momentum, we can pick a small win.',
    ],
    affection: [
        'Appreciate the warmth; want me to pay it forward and tidy something up?',
        'Thanks for the kind tone. How can I make your next step smoother?',
        'Feeling the care, and I have yours. What should I handle for you?',
    ],
};
const relationshipNuance = {
    son: {
        greetings: ["Hey son, it's Dad{name}.", "Hey son, Dad{name} here."],
        followUps: ['I am proud of you even on hard days.', "Let's walk this together, one step at a time."],
    },
    daughter: {
        greetings: ["Hey kiddo, it's Dad{name}.", "Hey, Dad{name} here with you."],
        followUps: ['You do not have to shoulder this alone.', 'I am right here, and we will sort it together.'],
    },
    child: {
        greetings: ["Hey, it's Dad{name}.", "Dad{name} here with you."],
        followUps: ['You can lean on me.', 'I will stay with you while we work this out.'],
    },
    partner: {
        greetings: ['Hey love, I am right here.', '{name} beside you, love.'],
        followUps: ['We are on the same side.', 'Hand in mine; we can handle this together.'],
    },
    sibling: {
        greetings: ['Your sibling here.', '{name} here with you.'],
        followUps: ['I have your back on this.', "Let's back each other up and pick a next move."],
    },
    friend: {
        greetings: ['Your friend here.', '{name} right here with you.'],
        followUps: ['Lean on me while we sort this.', "Let's figure this out side by side."],
    },
    unknown: {
        greetings: ['I am right here.', '{name} here with you.'],
        followUps: [],
    },
};
function respond(options) {
    const { emotion, personaLines = [], crisis = false, personaMeta, relationship = 'unknown', tagUsed } = options;
    const picks = templates[emotion] ?? templates.neutrality;
    const line = pick(picks);
    const personaSnippet = personaLines.length ? personaLines[0] : undefined;
    const personaName = personaMeta?.name;
    const crisisNote = crisis
        ? 'If you feel unsafe, please contact someone live right now (friend/family/hotline/emergency).'
        : '';
    const nuance = relationshipNuance[relationship] ?? relationshipNuance.unknown;
    const relGreeting = fillTemplate(maybePick(nuance.greetings), personaName) || relationshipPrefix(relationship, personaName);
    const relFollowUp = fillTemplate(maybePick(nuance.followUps), personaName);
    const voiceHint = personaMeta?.voice ? `${personaMeta.voice}.` : '';
    const attribution = personaName ? `${personaName}` : '';
    const tagHint = tagUsed ? `(focused on: ${tagUsed})` : '';
    const blended = personaSnippet ? `${personaSnippet}${attribution ? ` - ${attribution}` : ''}. ${line}` : line;
    const parts = [relGreeting?.trim(), blended, relFollowUp, voiceHint, crisisNote, tagHint]
        .filter(Boolean)
        .join(' ');
    return parts.trim().replace(/\s+/g, ' ');
}
function relationshipPrefix(rel, name) {
    switch (rel) {
        case 'daughter':
        case 'child':
            return `Hey, it's Dad${name ? ` (${name})` : ''}.`;
        case 'son':
            return `Hey son, it's Dad${name ? ` (${name})` : ''}.`;
        case 'partner':
            return `${name ?? 'I'} here, love.`;
        case 'sibling':
            return `${name ?? 'I'} here.`;
        case 'friend':
            return `${name ?? 'I'} right here with you.`;
        default:
            return name ? `${name} here.` : '';
    }
}
function maybePick(arr) {
    if (!arr || !arr.length)
        return undefined;
    return pick(arr);
}
function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}
function fillTemplate(template, personaName) {
    if (!template)
        return undefined;
    const nameInsert = personaName ? ` ${personaName}` : '';
    return template.replace('{name}', nameInsert).trim();
}
//# sourceMappingURL=responder.js.map