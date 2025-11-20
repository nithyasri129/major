// Simple seeder for emotion weights and schema setup
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'db', 'emotions.db');
const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');

if (!fs.existsSync(schemaPath)) {
  console.error('Missing db/schema.sql; cannot seed.');
  process.exit(1);
}

const schema = fs.readFileSync(schemaPath, 'utf8');
const db = new Database(dbPath);
db.exec(schema);

const seeds = [
  ['joy', 'happy,glad,excited,grateful,proud', 1.0],
  ['sadness', 'sad,down,blue,lonely,disappointed', 1.0],
  ['anger', 'angry,mad,frustrated,annoyed,enraged', 1.0],
  ['fear', 'afraid,scared,anxious,nervous,worried', 1.0],
  ['surprise', 'surprised,shocked,amazed,whoa,unexpected', 0.8],
  ['neutrality', 'okay,fine,neutral,alright,regular', 0.6],
  ['affection', 'love,caring,kind,warm,appreciate', 1.0],
];

const stmt = db.prepare(`
  INSERT OR REPLACE INTO emotion_weights (name, keywords, base_weight)
  VALUES (@name, @keywords, @weight)
`);

db.transaction(() => {
  seeds.forEach(([name, keywords, weight]) => stmt.run({ name, keywords, weight }));
})();

console.log('Seeded emotion_weights and ensured schema at', dbPath);
db.close();
