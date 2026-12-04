CREATE TABLE IF NOT EXISTS customer_order_notices (
 sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 order_id uuid NOT NULL REFERENCES orders(id),
 status text NOT NULL CHECK(status IN ('new','accepted','ready','collected','cancelled')),
 telegram_id bigint NOT NULL REFERENCES telegram_customers(id),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','attempted','sent','failed','skipped')),
 attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 hold_until timestamptz,
 finished_at timestamptz,
 PRIMARY KEY (order_id,status,telegram_id)
);
CREATE INDEX IF NOT EXISTS customer_order_notices_pending ON customer_order_notices(next_attempt_at,sequence) WHERE state='pending';

CREATE OR REPLACE FUNCTION enqueue_customer_order_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 END IF;
 INSERT INTO customer_order_notices(order_id,status,telegram_id)
 SELECT NEW.id,NEW.status,s.telegram_id
 FROM sessions s JOIN telegram_customers c ON c.id=s.telegram_id
 WHERE s.digest=NEW.customer AND NOT s.staff
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER enqueue_customer_order_notice AFTER INSERT OR UPDATE OF status ON orders
 FOR EACH ROW EXECUTE FUNCTION enqueue_customer_order_notice();
