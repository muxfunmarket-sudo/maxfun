-- A confirmed textual pickup address is enough for an operator-managed taxi.
-- Coordinates remain optional and must always be stored as a complete pair.
ALTER TABLE delivery_settings DROP CONSTRAINT delivery_settings_check1;
ALTER TABLE delivery_settings ADD CONSTRAINT delivery_settings_enabled_address
 CHECK (NOT enabled OR length(btrim(store_address)) > 0);
ALTER TABLE delivery_settings ADD COLUMN configured boolean NOT NULL DEFAULT false;
UPDATE delivery_settings SET configured=true WHERE enabled OR store_lat IS NOT NULL OR length(btrim(store_address))>0;
ALTER TABLE deliveries ALTER COLUMN store_lat DROP NOT NULL, ALTER COLUMN store_lng DROP NOT NULL;
ALTER TABLE deliveries ADD CONSTRAINT deliveries_store_coordinates_pair
 CHECK ((store_lat IS NULL) = (store_lng IS NULL));
