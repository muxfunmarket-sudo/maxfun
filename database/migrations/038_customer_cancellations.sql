ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_reason text;

CREATE TABLE IF NOT EXISTS staff_customer_cancellations (
 order_id uuid PRIMARY KEY REFERENCES orders(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 attempts int NOT NULL DEFAULT 0,
 finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS staff_customer_cancel_due ON staff_customer_cancellations(next_attempt_at) WHERE finished_at IS NULL;
