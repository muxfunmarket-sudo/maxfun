-- Snapshot the existing catalog once. Historical IDs and order references stay intact.
-- ALTER TABLE takes a lock through the migration transaction, so new items after it commits remain active.
ALTER TABLE products ADD COLUMN archived_at timestamptz;
ALTER TABLE products ADD COLUMN archive_generation text;
ALTER TABLE products ADD CONSTRAINT products_archive_pair_check CHECK ((archived_at IS NULL) = (archive_generation IS NULL));
UPDATE products SET archived_at=CURRENT_TIMESTAMP,archive_generation='manual-catalog-20261203-v1' WHERE archived_at IS NULL;
CREATE INDEX products_active_category_sku ON products(category,sku) WHERE archived_at IS NULL;
