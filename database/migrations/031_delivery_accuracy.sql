-- GPS accuracy is optional on historical shipments and manually entered addresses.
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS accuracy_m double precision
 CHECK (accuracy_m IS NULL OR (lat IS NOT NULL AND lng IS NOT NULL AND accuracy_m BETWEEN 0 AND 1000000));
