-- Append-only accounting for cash owed for goods on newly delivered orders.
-- Do not infer outstanding debt for deliveries that finished before this ledger existed.
CREATE TABLE IF NOT EXISTS driver_cash_entries (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES deliveries(order_id),
 driver_id bigint NOT NULL REFERENCES delivery_drivers(telegram_id),
 kind text NOT NULL CHECK (kind IN ('due','received')),
 amount bigint NOT NULL CHECK (amount>0),
 owner_employee_id uuid REFERENCES employees(id),
 request_key uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((kind='due' AND owner_employee_id IS NULL AND request_key IS NULL)
     OR (kind='received' AND owner_employee_id IS NOT NULL AND request_key IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS driver_cash_due_once ON driver_cash_entries(order_id) WHERE kind='due';
CREATE UNIQUE INDEX IF NOT EXISTS driver_cash_receive_once ON driver_cash_entries(order_id,request_key) WHERE kind='received';
CREATE INDEX IF NOT EXISTS driver_cash_order_entries ON driver_cash_entries(order_id,kind);
CREATE INDEX IF NOT EXISTS driver_cash_driver_entries ON driver_cash_entries(driver_id,kind);
