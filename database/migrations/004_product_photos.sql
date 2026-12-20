CREATE TABLE product_photos (
 product_id uuid PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
 jpeg_base64 text NOT NULL CHECK (length(jpeg_base64) BETWEEN 4 AND 120000)
);
