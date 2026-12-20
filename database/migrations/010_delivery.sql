CREATE TABLE delivery_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 enabled boolean NOT NULL DEFAULT false,
 store_lat double precision CHECK (store_lat BETWEEN -90 AND 90),
 store_lng double precision CHECK (store_lng BETWEEN -180 AND 180),
 store_address text NOT NULL DEFAULT '',
 fee integer NOT NULL DEFAULT 0 CHECK (fee BETWEEN 0 AND 10000000),
 CHECK ((store_lat IS NULL) = (store_lng IS NULL)),
 CHECK (NOT enabled OR (store_lat IS NOT NULL AND store_lng IS NOT NULL AND length(btrim(store_address))>0))
);
INSERT INTO delivery_settings(singleton) VALUES (true);
CREATE TABLE delivery_drivers (
 telegram_id bigint PRIMARY KEY REFERENCES telegram_customers(id),
 name text NOT NULL,
 approved boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE deliveries (
 order_id uuid PRIMARY KEY REFERENCES orders(id),
 status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','offered','assigned','picked_up','onroad','delivered','cancelled')),
 address text,
 lat double precision CHECK (lat BETWEEN -90 AND 90),
 lng double precision CHECK (lng BETWEEN -180 AND 180),
 fee integer NOT NULL CHECK (fee BETWEEN 0 AND 10000000),
 store_lat double precision NOT NULL CHECK (store_lat BETWEEN -90 AND 90),
 store_lng double precision NOT NULL CHECK (store_lng BETWEEN -180 AND 180),
 store_address text NOT NULL,
 driver_id bigint REFERENCES delivery_drivers(telegram_id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((lat IS NULL) = (lng IS NULL)),
 CHECK (lat IS NOT NULL OR coalesce(length(btrim(address)),0)>0),
 CHECK ((driver_id IS NOT NULL) = (status IN ('assigned','picked_up','onroad','delivered')))
);
CREATE INDEX deliveries_feed ON deliveries(status,updated_at);
CREATE INDEX deliveries_driver ON deliveries(driver_id,status);
ALTER TABLE orders ADD COLUMN delivery_fee integer NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0);
