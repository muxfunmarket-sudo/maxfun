ALTER TABLE products ADD COLUMN available boolean NOT NULL DEFAULT true;
UPDATE products SET available=false WHERE sample;
ALTER TABLE products DROP CONSTRAINT products_category_check;
ALTER TABLE products ADD CONSTRAINT products_category_check CHECK (category IN ('water','soft-drinks','meat','oils','chocolate','other','juices','dairy','bakery','pantry','snacks','tea','household','fresh'));
ALTER TABLE orders ADD COLUMN inventory_reserved boolean NOT NULL DEFAULT true;
