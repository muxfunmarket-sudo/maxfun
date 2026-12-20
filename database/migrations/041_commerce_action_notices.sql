CREATE TABLE IF NOT EXISTS commerce_action_notices (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES orders(id),
 kind text NOT NULL CHECK (kind IN ('replacement','click_ready','receipt_review')),
 event_id uuid NOT NULL,
 telegram_id bigint NOT NULL CHECK (telegram_id>0),
 employee_id uuid,
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','attempted','sent','failed','skipped')),
 attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 finished_at timestamptz,
 UNIQUE (order_id,kind,event_id,telegram_id),
 CHECK ((kind='receipt_review')=(employee_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS commerce_action_notices_pending
 ON commerce_action_notices(next_attempt_at,id) WHERE state='pending';

CREATE OR REPLACE FUNCTION enqueue_replacement_action_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='pending' THEN
  INSERT INTO commerce_action_notices(order_id,kind,event_id,telegram_id)
  SELECT NEW.order_id,'replacement',NEW.id,c.id FROM orders o
  JOIN sessions s ON s.digest=o.customer AND NOT s.staff
  JOIN telegram_customers c ON c.id=s.telegram_id WHERE o.id=NEW.order_id
  ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER enqueue_replacement_action_notice AFTER INSERT ON order_substitutions
 FOR EACH ROW EXECUTE FUNCTION enqueue_replacement_action_notice();

CREATE OR REPLACE FUNCTION enqueue_payment_action_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.operation='confirm-stock' THEN
  INSERT INTO commerce_action_notices(order_id,kind,event_id,telegram_id)
  SELECT NEW.order_id,'click_ready',NEW.request_key,c.id FROM orders o
  JOIN sessions s ON s.digest=o.customer AND NOT s.staff
  JOIN telegram_customers c ON c.id=s.telegram_id
  JOIN payments p ON p.order_id=o.id AND p.status='awaiting_receipt'
  WHERE o.id=NEW.order_id AND o.payment_method='click'
  ON CONFLICT DO NOTHING;
  IF FOUND THEN
   -- The same stock-confirmation transaction queued a generic accepted message.
   -- Replace it with the more useful payment-ready message before either can send.
   UPDATE customer_order_notices SET state='skipped',finished_at=now()
   WHERE order_id=NEW.order_id AND status='accepted' AND state='pending'
   AND telegram_id IN (SELECT n.telegram_id FROM commerce_action_notices n
    WHERE n.order_id=NEW.order_id AND n.kind='click_ready' AND n.event_id=NEW.request_key);
  END IF;
 ELSIF NEW.operation='receipt' THEN
  INSERT INTO commerce_action_notices(order_id,kind,event_id,telegram_id,employee_id)
  SELECT NEW.order_id,'receipt_review',p.receipt_key,l.telegram_id,e.id
  FROM payments p CROSS JOIN staff_telegram_links l JOIN employees e ON e.id=l.employee_id
  WHERE p.order_id=NEW.order_id AND p.status='review' AND p.receipt_key IS NOT NULL
  AND e.active AND (e.role IN ('owner','cashier') OR (e.role='employee' AND e.can_verify_payments))
  ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER enqueue_payment_action_notice AFTER INSERT ON payment_events
 FOR EACH ROW EXECUTE FUNCTION enqueue_payment_action_notice();
