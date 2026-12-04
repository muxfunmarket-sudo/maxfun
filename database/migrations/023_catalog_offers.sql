CREATE TABLE catalog_promotions (
 id uuid PRIMARY KEY,
 product_id uuid NOT NULL REFERENCES products(id),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 sale_price integer NOT NULL CHECK(sale_price BETWEEN 1 AND 100000000),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK(ends_at > starts_at),
 disabled_at timestamptz
);
CREATE UNIQUE INDEX catalog_one_enabled_promotion ON catalog_promotions(product_id) WHERE disabled_at IS NULL;

CREATE TABLE catalog_bundles (
 id uuid PRIMARY KEY,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 description text NOT NULL DEFAULT '' CHECK(length(description) <= 300),
 disabled_at timestamptz
);
CREATE TABLE catalog_bundle_items (
 bundle_id uuid NOT NULL REFERENCES catalog_bundles(id),
 product_id uuid NOT NULL REFERENCES products(id),
 position smallint NOT NULL CHECK(position BETWEEN 0 AND 7),
 PRIMARY KEY(bundle_id,product_id), UNIQUE(bundle_id,position)
);
