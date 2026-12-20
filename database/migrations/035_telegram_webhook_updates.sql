-- Only namespaced update identifiers and processing state: never cache webhook payloads.
CREATE TABLE IF NOT EXISTS telegram_updates (
 bot_scope text NOT NULL CHECK (bot_scope ~ '^[0-9a-f]{64}$'),
 update_id bigint NOT NULL CHECK (update_id>=0),
 lease_token uuid,
 lease_until timestamptz,
 complete_at timestamptz,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY (bot_scope,update_id)
);
CREATE INDEX IF NOT EXISTS telegram_updates_expiry ON telegram_updates(expires_at);
