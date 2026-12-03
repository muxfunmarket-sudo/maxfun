# Yangi mahsulotlarni kiritish
MAXFUN Business sahifasiga kiring va **Yangi mahsulotlarni import qilish** bo‘limini oching. UTF-8 CSV faylida birinchi qator aynan quyidagicha bo‘lsin.

```csv
sku,name_uz,name_ru,price,stock
QA-001,Sinov non,Тестовый хлеб,2500,10
```

Bu sinov ma’lumoti. Narx butun so‘mda, qoldiq butun donada beriladi. Har bir SKU takrorlanmasin. Faylni tanlang, **CSV tekshirish** tugmasini bosing, qatorlar sonini tekshiring. **Tasdiqlash** bosilganda server barcha qatorlarni bitta tranzaksiyada saqlaydi. Mavjud SKU uchrasa import bekor qilinadi. Chegara 3 000 qator va 500 KB. Hozircha faqat yangi mahsulotlar qo‘shiladi.
