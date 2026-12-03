CREATE TABLE employees (
 id uuid PRIMARY KEY, username text UNIQUE NOT NULL, password_hash text NOT NULL,
 role text NOT NULL CHECK(role IN ('owner','operator','cashier','catalog')),
 active boolean NOT NULL DEFAULT true);
ALTER TABLE sessions ADD COLUMN employee_id uuid REFERENCES employees(id);
UPDATE sessions SET expires=now() WHERE staff=true;
CREATE TABLE employee_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor uuid NOT NULL REFERENCES employees(id),
 employee_id uuid NOT NULL REFERENCES employees(id), action text NOT NULL, created timestamptz NOT NULL DEFAULT now());
ALTER TABLE orders ADD COLUMN payment_method text NOT NULL DEFAULT 'cash' CHECK(payment_method IN ('cash','click'));
CREATE TABLE payments (
 order_id uuid PRIMARY KEY REFERENCES orders(id), status text NOT NULL CHECK(status IN ('awaiting_stock','awaiting_receipt','review','rejected','verified')),
 amount bigint NOT NULL CHECK(amount>0), destination text, rejection text,
 transfer_reference text UNIQUE, receipt_key uuid, receipt_digest text);
CREATE TABLE payment_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid NOT NULL REFERENCES payments(order_id),
 actor text NOT NULL REFERENCES sessions(digest), operation text NOT NULL, request_key uuid NOT NULL, fingerprint text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), UNIQUE(order_id,request_key));
CREATE INDEX payment_review ON payments(status);

CREATE TABLE private_receipts (id uuid PRIMARY KEY,order_id uuid NOT NULL REFERENCES orders(id),digest text NOT NULL UNIQUE,created timestamptz DEFAULT now());
