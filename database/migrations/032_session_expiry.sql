CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires);
CREATE INDEX IF NOT EXISTS orders_open_phone_idx ON orders(phone) WHERE status='new';
CREATE INDEX IF NOT EXISTS order_events_actor_idx ON order_events(actor) WHERE actor IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_events_actor_idx ON payment_events(actor);
CREATE INDEX IF NOT EXISTS substitutions_proposed_by_idx ON order_substitutions(proposed_by);
CREATE INDEX IF NOT EXISTS substitutions_decided_by_idx ON order_substitutions(decided_by) WHERE decided_by IS NOT NULL;
