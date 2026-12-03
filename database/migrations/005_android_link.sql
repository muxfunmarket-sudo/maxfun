ALTER TABLE telegram_customers ADD COLUMN phone text CHECK (phone ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE sessions ADD COLUMN android_client boolean NOT NULL DEFAULT false;
CREATE TABLE android_links (
 code text PRIMARY KEY,
 proof_hash text NOT NULL,
 confirmation char(6) NOT NULL,
 telegram_id bigint REFERENCES telegram_customers(id),
 approved boolean NOT NULL DEFAULT false,
 expires timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);
CREATE INDEX android_links_expiry ON android_links(expires);
CREATE INDEX android_links_customer ON android_links(telegram_id, expires);
