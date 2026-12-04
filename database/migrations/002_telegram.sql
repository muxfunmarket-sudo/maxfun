CREATE TABLE telegram_customers (id bigint PRIMARY KEY, created timestamptz NOT NULL DEFAULT now());
ALTER TABLE sessions ADD COLUMN telegram_id bigint REFERENCES telegram_customers(id);
CREATE INDEX sessions_telegram ON sessions(telegram_id) WHERE telegram_id IS NOT NULL;
