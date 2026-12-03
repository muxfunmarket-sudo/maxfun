CREATE TABLE telegram_shop_drafts (
 telegram_id bigint PRIMARY KEY REFERENCES telegram_customers(id) ON DELETE CASCADE,
 request_key uuid NOT NULL,
 actor text NOT NULL CHECK (actor ~ '^[0-9a-f]{64}$'),
 revision text NOT NULL,
 phase text NOT NULL DEFAULT 'cart' CHECK (phase IN ('cart','search','phone','address','review','done')),
 items jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(items)='array' AND jsonb_array_length(items)<=20),
 shipping jsonb,
 quote jsonb,
 placed_order uuid REFERENCES orders(id),
 last_update bigint,
 updated_at timestamptz NOT NULL DEFAULT now()
);
