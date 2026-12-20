CREATE TABLE driver_qr_tickets (
 order_id uuid PRIMARY KEY REFERENCES deliveries(order_id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL
);
