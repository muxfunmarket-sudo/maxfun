CREATE INDEX orders_customer_created ON orders(customer,created DESC);
CREATE INDEX orders_work_queue ON orders ((status IN ('new','accepted','ready')) DESC,created DESC);
CREATE INDEX order_events_order_id ON order_events(order_id,id);
