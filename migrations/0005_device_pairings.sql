-- 0005: short-lived WebRTC connection signaling only; no manuscript or image columns.
CREATE TABLE IF NOT EXISTS device_pairings (
  qq TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  owner_hash TEXT NOT NULL,
  offer TEXT NOT NULL,
  answer TEXT,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_device_pairings_expiry ON device_pairings(expires_at);
