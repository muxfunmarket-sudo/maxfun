ALTER TABLE orders ADD COLUMN claimed_by uuid REFERENCES employees(id);
ALTER TABLE orders ADD COLUMN claimed_at timestamptz;
CREATE TABLE staff_telegram_links (
 employee_id uuid PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
 telegram_id bigint NOT NULL UNIQUE CHECK (telegram_id>0),
 linked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE staff_telegram_link_codes (
 employee_id uuid PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
 telegram_id bigint NOT NULL CHECK (telegram_id>0),
 digest text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE INDEX orders_claimed_by ON orders(claimed_by) WHERE claimed_by IS NOT NULL;
CREATE TABLE staff_telegram_group (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 chat_id bigint NOT NULL CHECK (chat_id<0),
 employee_id uuid NOT NULL REFERENCES employees(id),
 linked_at timestamptz NOT NULL DEFAULT now()
);
