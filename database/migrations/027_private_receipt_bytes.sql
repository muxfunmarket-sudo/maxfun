ALTER TABLE private_receipts ADD COLUMN jpeg_bytes bytea;
ALTER TABLE private_receipts ADD CHECK (jpeg_bytes IS NULL OR octet_length(jpeg_bytes) BETWEEN 1 AND 1048576);
