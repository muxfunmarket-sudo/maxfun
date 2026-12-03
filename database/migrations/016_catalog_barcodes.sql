ALTER TABLE products ADD COLUMN barcode text CHECK (barcode ~ '^[A-Z0-9][A-Z0-9._-]{0,95}$');
CREATE UNIQUE INDEX products_active_barcode ON products(barcode) WHERE archived_at IS NULL AND barcode IS NOT NULL;
