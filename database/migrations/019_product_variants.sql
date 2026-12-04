CREATE FUNCTION catalog_name_key(value text) RETURNS text
LANGUAGE SQL IMMUTABLE STRICT PARALLEL SAFE
AS $$ SELECT lower(trim(regexp_replace(normalize(value, NFKC), '[-‐‑‒–—−[:space:]]+', ' ', 'g'))) $$;

CREATE FUNCTION catalog_option_key(value text) RETURNS text
LANGUAGE SQL IMMUTABLE STRICT PARALLEL SAFE
AS $$ SELECT regexp_replace(lower(trim(regexp_replace(normalize(value, NFKC), '[-‐‑‒–—−[:space:]]+', ' ', 'g'))), '([0-9]),([0-9])', '\1.\2', 'g') $$;

CREATE TABLE product_groups (
 id uuid PRIMARY KEY,
 name_uz text NOT NULL,
 name_ru text NOT NULL,
 shared_jpeg_base64 text CHECK(length(shared_jpeg_base64) BETWEEN 4 AND 120000)
);

ALTER TABLE products ADD COLUMN group_id uuid REFERENCES product_groups(id);
ALTER TABLE products ADD COLUMN variant_label text;
ALTER TABLE products ADD COLUMN variant_position smallint;
ALTER TABLE products ADD CONSTRAINT products_variant_shape CHECK (
 (group_id IS NULL AND variant_label IS NULL AND variant_position IS NULL)
 OR
 (group_id IS NOT NULL AND variant_label IS NOT NULL AND length(variant_label) BETWEEN 1 AND 50
  AND variant_position IS NOT NULL AND variant_position BETWEEN 0 AND 7)
);
CREATE INDEX products_group_id ON products(group_id);
CREATE UNIQUE INDEX products_group_option_name ON products(group_id, catalog_option_key(variant_label))
 WHERE group_id IS NOT NULL AND archived_at IS NULL;
CREATE UNIQUE INDEX products_group_option_position ON products(group_id, variant_position)
 WHERE group_id IS NOT NULL AND archived_at IS NULL;
CREATE INDEX products_catalog_base_uz ON products(catalog_name_key(name_uz)) WHERE group_id IS NULL AND archived_at IS NULL;
CREATE INDEX products_catalog_base_ru ON products(catalog_name_key(name_ru)) WHERE group_id IS NULL AND archived_at IS NULL;
CREATE INDEX product_groups_base_uz ON product_groups(catalog_name_key(name_uz));
CREATE INDEX product_groups_base_ru ON product_groups(catalog_name_key(name_ru));
