CREATE TABLE IF NOT EXISTS staff_order_reminders (
 order_id uuid NOT NULL REFERENCES orders(id),
 stage smallint NOT NULL CHECK(stage IN (5,10)),
 due_at timestamptz NOT NULL,
 expanded_at timestamptz,
 PRIMARY KEY (order_id,stage)
);
CREATE INDEX IF NOT EXISTS staff_order_reminders_pending ON staff_order_reminders(due_at) WHERE expanded_at IS NULL;

CREATE TABLE IF NOT EXISTS staff_order_reminder_deliveries (
 order_id uuid NOT NULL,
 stage smallint NOT NULL,
 telegram_id bigint NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','attempted','sent','failed','skipped')),
 attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 PRIMARY KEY (order_id,stage,telegram_id),
 FOREIGN KEY (order_id,stage) REFERENCES staff_order_reminders(order_id,stage)
);
CREATE INDEX IF NOT EXISTS staff_order_reminder_deliveries_pending ON staff_order_reminder_deliveries(next_attempt_at) WHERE state='pending';

-- Avoid old notifications after deployment: only new inserts produce reminder events.
CREATE OR REPLACE FUNCTION enqueue_staff_order_reminders() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='new' THEN
  INSERT INTO staff_order_reminders(order_id,stage,due_at) VALUES
   (NEW.id,5,now()+interval '5 minutes'),(NEW.id,10,now()+interval '10 minutes') ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER enqueue_staff_order_reminders AFTER INSERT ON orders
 FOR EACH ROW EXECUTE FUNCTION enqueue_staff_order_reminders();
