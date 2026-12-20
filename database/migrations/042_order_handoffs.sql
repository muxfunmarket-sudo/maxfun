CREATE TABLE IF NOT EXISTS order_handoffs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES orders(id),
 from_employee uuid NOT NULL REFERENCES employees(id),
 to_employee uuid NOT NULL REFERENCES employees(id),
 actor uuid NOT NULL REFERENCES employees(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (from_employee <> to_employee)
);
CREATE INDEX IF NOT EXISTS order_handoffs_order_idx ON order_handoffs(order_id,id);
