ALTER TABLE products ADD COLUMN category text NOT NULL DEFAULT 'other' CHECK (category IN ('water','soft-drinks','meat','oils','chocolate','other'));
ALTER TABLE products ADD COLUMN sample boolean NOT NULL DEFAULT false;
CREATE INDEX products_category_sku ON products(category,sku);
INSERT INTO products(id,sku,name_uz,name_ru,price,stock,category,sample)
SELECT (substr(hash,1,8)||'-'||substr(hash,9,4)||'-4'||substr(hash,14,3)||'-8'||substr(hash,18,3)||'-'||substr(hash,21,12))::uuid,'DEMO-'||code,uz,ru,price,0,category,true
FROM (VALUES
 ('water','HYD-05','Hydrolife gazsiz suv 0,5 L','Hydrolife вода негазированная 0,5 л',3000),
 ('water','HYD-10','Hydrolife gazsiz suv 1 L','Hydrolife вода негазированная 1 л',4000),
 ('water','HYD-15','Hydrolife gazsiz suv 1,5 L','Hydrolife вода негазированная 1,5 л',4500),
 ('water','HYD-50','Hydrolife gazsiz suv 5 L','Hydrolife вода негазированная 5 л',8000),
 ('water','HYD-100','Hydrolife gazsiz suv 10 L','Hydrolife вода негазированная 10 л',12000),
 ('water','HYG-05','Hydrolife gazli suv 0,5 L','Hydrolife вода газированная 0,5 л',3500),
 ('water','HYG-15','Hydrolife gazli suv 1,5 L','Hydrolife вода газированная 1,5 л',4500),
 ('water','BNA-05','Bonaqua gazsiz suv 0,5 L','Bonaqua вода негазированная 0,5 л',4000),
 ('water','BNA-15','Bonaqua gazsiz suv 1,5 L','Bonaqua вода негазированная 1,5 л',5500),
 ('water','CHR-05','Chortoq mineral suv 0,5 L','Chortoq минеральная вода 0,5 л',8500),
 ('water','CHR-15','Chortoq mineral suv 1,5 L','Chortoq минеральная вода 1,5 л',14000),
 ('soft-drinks','PEP-449','Pepsi, banka 449 ml','Pepsi в банке 449 мл',8000),
 ('soft-drinks','PEP-05','Pepsi 0,5 L','Pepsi 0,5 л',7500),
 ('soft-drinks','PEP-10','Pepsi 1 L','Pepsi 1 л',11000),
 ('soft-drinks','PEP-15','Pepsi 1,5 L','Pepsi 1,5 л',14000),
 ('soft-drinks','PEP-175','Pepsi 1,75 L','Pepsi 1,75 л',14000),
 ('soft-drinks','PEP-20','Pepsi 2 L','Pepsi 2 л',16500),
 ('soft-drinks','PEZ-15','Pepsi Zero 1,5 L','Pepsi Zero 1,5 л',12000),
 ('soft-drinks','COC-033','Coca-Cola 330 ml','Coca-Cola 330 мл',6500),
 ('soft-drinks','COC-05','Coca-Cola 0,5 L','Coca-Cola 0,5 л',7500),
 ('soft-drinks','COC-10','Coca-Cola 1 L','Coca-Cola 1 л',11000),
 ('soft-drinks','COC-15','Coca-Cola 1,5 L','Coca-Cola 1,5 л',13500),
 ('soft-drinks','COC-20','Coca-Cola 2 L','Coca-Cola 2 л',17000),
 ('soft-drinks','FAN-05','Fanta Orange 0,5 L','Fanta Orange 0,5 л',7000),
 ('soft-drinks','FAN-10','Fanta Orange 1 L','Fanta Orange 1 л',11000),
 ('soft-drinks','FAN-15','Fanta Orange 1,5 L','Fanta Orange 1,5 л',15500),
 ('soft-drinks','FAN-20','Fanta Orange 2 L','Fanta Orange 2 л',18000),
 ('soft-drinks','SPR-15','Sprite 1,5 L','Sprite 1,5 л',15500),
 ('meat','ASL-500','Asl Baraka kolbasa 500 g','Asl Baraka колбаса 500 г',50000),
 ('meat','TUK-700','To‘xtaniyoz kolbasa 700 g','To‘xtaniyoz колбаса 700 г',34000),
 ('meat','TUS-700','To‘xtaniyoz Sharq sosiska 700 g','To‘xtaniyoz Sharq сосиски 700 г',40000),
 ('meat','ROZ-200','Rozmetov Asl Farhod kolbasa 200 g','Rozmetov Asl Farhod колбаса 200 г',28000),
 ('meat','ROZ-500','Rozmetov Asl Farhod kolbasa 500 g','Rozmetov Asl Farhod колбаса 500 г',69000),
 ('oils','SUN-1','Kungaboqar yog‘i 1 L','Подсолнечное масло 1 л',30000),
 ('oils','SUN-2','Kungaboqar yog‘i 2 L','Подсолнечное масло 2 л',57000),
 ('oils','SUN-5','Kungaboqar yog‘i 5 L','Подсолнечное масло 5 л',135000),
 ('oils','CTN-1','Paxta yog‘i 1 L','Хлопковое масло 1 л',26000),
 ('chocolate','ALP-80','Alpen Gold sutli shokolad 80 g','Alpen Gold молочный шоколад 80 г',14500),
 ('chocolate','MLK-90','Milka sutli shokolad 90 g','Milka молочный шоколад 90 г',23000),
 ('chocolate','SNK-50','Snickers batonchik 50 g','Snickers батончик 50 г',11000),
 ('chocolate','TWI-50','Twix batonchik 50 g','Twix батончик 50 г',11000),
 ('chocolate','KIT-41','KitKat batonchik 41,5 g','KitKat батончик 41,5 г',11000),
 ('chocolate','DRK-90','Qora shokolad 90 g','Тёмный шоколад 90 г',18000)
) AS starter(category,code,uz,ru,price)
CROSS JOIN LATERAL (SELECT md5('maxfun-demo:'||code) AS hash) AS ids
ON CONFLICT(sku) DO NOTHING;
