CREATE TABLE order_substitutions (
 id uuid PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES orders(id),
 original_product_id uuid NOT NULL REFERENCES products(id),
 original_name text NOT NULL,
 original_price integer NOT NULL CHECK(original_price>0),
 replacement_product_id uuid NOT NULL REFERENCES products(id),
 replacement_name text NOT NULL,
 replacement_price integer NOT NULL CHECK(replacement_price>0),
 quantity integer NOT NULL CHECK(quantity>0),
 old_total bigint NOT NULL CHECK(old_total>=0),
 new_total bigint NOT NULL CHECK(new_total>=0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','superseded')),
 proposed_by text NOT NULL REFERENCES sessions(digest),
 decided_by text REFERENCES sessions(digest),
 created timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz,
 CHECK(original_product_id<>replacement_product_id)
);
CREATE UNIQUE INDEX order_substitutions_one_pending ON order_substitutions(order_id) WHERE status='pending';
CREATE INDEX order_substitutions_history ON order_substitutions(order_id,created DESC);
