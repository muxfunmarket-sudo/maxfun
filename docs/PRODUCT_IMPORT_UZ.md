# Yangi mahsulotlarni kiritish

## Telefonda bittalab qo‘shish

**MAXFUN Business → Yangi mahsulot**: nomi, narxi va rasmni kiriting, so‘ng **Mahsulotni saqlash** tugmasini bosing. Tovar kodi avtomatik yaratiladi. Tovar darhol xarid qilinishi kerak bo‘lsa, **Qoldiq (ixtiyoriy)** bo‘limida donasini yozing. Qoldiq ko‘rsatilmasa, mahsulot katalogda ko‘rinadi, lekin sotuvga chiqmaydi. JPG, PNG va WebP rasmlar hajmi avtomatik kichraytiriladi; chek fayllarini bu yerga yuklamang.

## Mavjud tovarning qoldig‘i
**MAXFUN Business → Mahsulotlarni boshqarish**. Tovarni nomi bilan qidiring, qoldiq va narxni yozing va saqlang. Namuna mahsulotda sotuvga chiqarishni alohida tasdiqlang. Qoldiq 0 bo‘lsa, savatga qo‘shish tugmasi yopiq bo‘ladi. Qoldiq siz tahrirlayotganingizda buyurtma sabab o‘zgargan bo‘lsa, ro‘yxatni yangilang.

## Ko‘p mahsulotni CSV orqali qo‘shish
MAXFUN Business sahifasiga kiring va **Yangi mahsulotlarni import qilish** bo‘limini oching. UTF-8 CSV faylida birinchi qator aynan quyidagicha bo‘lsin.

```csv
sku,name_uz,name_ru,price,stock
QA-001,Sinov non,Тестовый хлеб,2500,10
```

Bu sinov ma’lumoti. Narx butun so‘mda, qoldiq butun donada beriladi. Har bir SKU takrorlanmasin. Faylni tanlang, **CSV tekshirish** tugmasini bosing, qatorlar sonini tekshiring. **Tasdiqlash** bosilganda server barcha qatorlarni bitta tranzaksiyada saqlaydi. Mavjud SKU uchrasa import bekor qilinadi. Chegara 3 000 qator va 500 KB. Hozircha faqat yangi mahsulotlar qo‘shiladi.
