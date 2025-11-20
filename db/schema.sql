CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  emotion TEXT NOT NULL,
  confidence REAL NOT NULL,
  response TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS emotion_weights (
  name TEXT PRIMARY KEY,
  keywords TEXT NOT NULL,
  base_weight REAL NOT NULL
);
