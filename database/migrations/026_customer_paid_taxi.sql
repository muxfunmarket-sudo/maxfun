ALTER TABLE deliveries ADD COLUMN customer_pays_taxi boolean NOT NULL DEFAULT false;
ALTER TABLE deliveries ADD CHECK (NOT customer_pays_taxi OR fee=0);
