CREATE TABLE products (
 id uuid PRIMARY KEY, sku text UNIQUE NOT NULL, name_uz text NOT NULL, name_ru text NOT NULL,
 price integer NOT NULL CHECK(price BETWEEN 1 AND 100000000), stock integer NOT NULL CHECK(stock>=0)
);
CREATE INDEX products_name ON products(lower(name_uz));
CREATE TABLE sessions (digest text PRIMARY KEY, staff boolean NOT NULL DEFAULT false, expires timestamptz NOT NULL);
CREATE TABLE orders (
 id uuid PRIMARY KEY, customer text NOT NULL REFERENCES sessions(digest), request_key uuid NOT NULL, fingerprint text NOT NULL,
 name text NOT NULL, phone text NOT NULL, total bigint NOT NULL CHECK(total>=0),
 status text NOT NULL CHECK(status IN ('new','accepted','ready','collected','cancelled')),
 created timestamptz NOT NULL DEFAULT now(), UNIQUE(customer,request_key)
);
CREATE INDEX orders_status ON orders(status,created DESC);
CREATE TABLE order_items (order_id uuid REFERENCES orders(id), product_id uuid REFERENCES products(id), name text NOT NULL,
 quantity integer NOT NULL CHECK(quantity>0), price integer NOT NULL CHECK(price>0), PRIMARY KEY(order_id,product_id));
CREATE TABLE order_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid REFERENCES orders(id), actor text REFERENCES sessions(digest), status text NOT NULL, created timestamptz NOT NULL DEFAULT now());
