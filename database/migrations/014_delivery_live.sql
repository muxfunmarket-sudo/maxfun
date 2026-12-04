CREATE TABLE delivery_live_share (
 driver_id bigint PRIMARY KEY REFERENCES delivery_drivers(telegram_id),
 order_id uuid NOT NULL UNIQUE REFERENCES deliveries(order_id) ON DELETE CASCADE,
 offered_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 last_update bigint NOT NULL,
 message_id bigint,
 observed_at timestamptz,
 lat double precision CHECK (lat BETWEEN -90 AND 90),
 lng double precision CHECK (lng BETWEEN -180 AND 180),
 stopped boolean NOT NULL DEFAULT false,
 CHECK ((lat IS NULL) = (lng IS NULL) AND (lat IS NULL) = (observed_at IS NULL)),
 CHECK (lat IS NULL OR (message_id IS NOT NULL AND NOT stopped))
);
CREATE INDEX delivery_live_share_expiry ON delivery_live_share(expires_at);

CREATE FUNCTION clear_delivery_live_job() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME = 'deliveries' THEN
  IF NEW.status NOT IN ('picked_up','onroad') OR NEW.driver_id IS DISTINCT FROM OLD.driver_id THEN
   DELETE FROM delivery_live_share WHERE order_id=NEW.order_id;
  END IF;
 ELSIF TG_TABLE_NAME = 'orders' THEN
  IF NEW.status <> 'ready' THEN
   DELETE FROM delivery_live_share WHERE order_id=NEW.id;
  END IF;
 ELSIF NOT NEW.approved THEN
  DELETE FROM delivery_live_share WHERE driver_id=NEW.telegram_id;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER clear_live_on_delivery AFTER UPDATE OF status,driver_id ON deliveries
 FOR EACH ROW EXECUTE FUNCTION clear_delivery_live_job();
CREATE TRIGGER clear_live_on_order AFTER UPDATE OF status ON orders
 FOR EACH ROW EXECUTE FUNCTION clear_delivery_live_job();
CREATE TRIGGER clear_live_on_driver AFTER UPDATE OF approved ON delivery_drivers
 FOR EACH ROW EXECUTE FUNCTION clear_delivery_live_job();
