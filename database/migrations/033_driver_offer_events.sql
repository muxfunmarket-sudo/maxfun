-- Existing offers keep a NULL expiry and are unaffected. New offers expire in 15 minutes.
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS offer_expires_at timestamptz;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS offer_excluded_driver_id bigint REFERENCES delivery_drivers(telegram_id);
CREATE TABLE IF NOT EXISTS delivery_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES deliveries(order_id),
 actor_employee_id uuid NOT NULL REFERENCES employees(id),
 action text NOT NULL CHECK (action='driver_released'),
 previous_driver_id bigint NOT NULL REFERENCES delivery_drivers(telegram_id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS delivery_events_order_created ON delivery_events(order_id,created_at);
