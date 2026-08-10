-- Guestbook-only D1 schema

-- Guestbook configuration and ownership metadata.
CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  url TEXT NOT NULL,
  owner_hash TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  metadata TEXT
);

-- Resolves a guestbook URL to its service identifier.
CREATE TABLE IF NOT EXISTS url_mappings (
  type TEXT NOT NULL,
  url TEXT NOT NULL,
  service_id TEXT NOT NULL,
  PRIMARY KEY (type, url)
);

-- Stores the hashed admin token for a guestbook.
CREATE TABLE IF NOT EXISTS owner_tokens (
  service_id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL
);

-- Guestbook messages.
CREATE TABLE IF NOT EXISTS bbs_messages (
  id TEXT PRIMARY KEY,
  service_id TEXT NOT NULL,
  author TEXT NOT NULL,
  message TEXT NOT NULL,
  selects TEXT,
  user_hash TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bbs_messages_service
  ON bbs_messages(service_id, created_at DESC);
