CREATE TABLE staff_order_alerts (
 order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 7),
 lease_token uuid,
 lease_until timestamptz,
 finished_at timestamptz,
 CONSTRAINT staff_order_alert_lease_pair CHECK ((lease_token IS NULL) = (lease_until IS NULL))
);
CREATE INDEX staff_order_alert_ready ON staff_order_alerts (next_attempt_at, created_at)
 WHERE finished_at IS NULL;
CREATE TABLE staff_order_alert_receipts (
 order_id uuid NOT NULL REFERENCES staff_order_alerts(order_id) ON DELETE CASCADE,
 chat_id bigint NOT NULL,
 PRIMARY KEY(order_id,chat_id)
);

-- Enqueue only newly committed orders. The old order history never generates notifications.
CREATE FUNCTION enqueue_new_staff_order_alert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='new' THEN
  INSERT INTO staff_order_alerts(order_id) VALUES (NEW.id);
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER enqueue_new_staff_order_alert AFTER INSERT ON orders
 FOR EACH ROW EXECUTE FUNCTION enqueue_new_staff_order_alert();
