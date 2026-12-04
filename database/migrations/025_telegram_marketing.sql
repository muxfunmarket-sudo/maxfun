CREATE TABLE telegram_offer_preferences (
 telegram_id bigint PRIMARY KEY REFERENCES telegram_customers(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 consent_id uuid NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telegram_offer_enabled ON telegram_offer_preferences(telegram_id) WHERE enabled;

CREATE TABLE telegram_offer_campaigns (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES employees(id),
 owner_telegram_id bigint NOT NULL,
 offer_type text NOT NULL CHECK (offer_type IN ('promotion','bundle')),
 offer_id uuid NOT NULL,
 promotional_text text NOT NULL,
 public_url text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 confirmed_at timestamptz
);
CREATE TABLE telegram_offer_deliveries (
 campaign_id uuid NOT NULL REFERENCES telegram_offer_campaigns(id) ON DELETE CASCADE,
 telegram_id bigint NOT NULL REFERENCES telegram_customers(id) ON DELETE CASCADE,
 consent_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','attempted','sent','failed','skipped')),
 attempted_at timestamptz,
 finished_at timestamptz,
 PRIMARY KEY(campaign_id,telegram_id)
);
CREATE INDEX telegram_offer_pending_idx ON telegram_offer_deliveries(campaign_id,telegram_id) WHERE state='pending';
