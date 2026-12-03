ALTER TABLE deliveries ADD COLUMN handover_pin text CHECK(handover_pin ~ '^[0-9]{6}$'),
 ADD COLUMN pin_failures integer NOT NULL DEFAULT 0, ADD COLUMN pin_retry_at timestamptz;
UPDATE deliveries SET handover_pin=lpad(((('x'||substr(md5(gen_random_uuid()::text),1,7))::bit(28)::integer)%1000000)::text,6,'0')
 WHERE status IN ('assigned','picked_up','onroad');
CREATE TABLE delivery_cash_entries (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES deliveries(order_id), driver_id bigint NOT NULL REFERENCES delivery_drivers(telegram_id),
 kind text NOT NULL CHECK(kind IN ('collection','settlement')), amount bigint NOT NULL CHECK(amount>0),
 employee_id uuid REFERENCES employees(id), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((kind='settlement')=(employee_id IS NOT NULL)));
CREATE UNIQUE INDEX delivery_cash_once ON delivery_cash_entries(order_id) WHERE kind='collection';
CREATE INDEX delivery_cash_history ON delivery_cash_entries(driver_id,created_at);
CREATE TABLE delivery_reassignments (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,order_id uuid NOT NULL REFERENCES deliveries(order_id),
 previous_driver bigint NOT NULL REFERENCES delivery_drivers(telegram_id),employee_id uuid NOT NULL REFERENCES employees(id),
 created_at timestamptz NOT NULL DEFAULT now());
