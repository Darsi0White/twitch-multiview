CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_json TEXT NOT NULL,
  access_token TEXT NOT NULL, refresh_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL, validated_at INTEGER NOT NULL, session_exp INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_exp ON sessions(session_exp);
CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL, broadcaster_id TEXT NOT NULL, login TEXT NOT NULL,
  display_name TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(user_id,broadcaster_id)
);
