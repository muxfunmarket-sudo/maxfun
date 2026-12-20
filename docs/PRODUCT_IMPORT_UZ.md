# Yangi mahsulotlarni kiritish

## Telefonda bittalab qo‘shish

**MAXFUN Business → Yangi mahsulot**: nomi, narxi va rasmni kiriting, so‘ng **Mahsulotni saqlash** tugmasini bosing. Tovar kodi avtomatik yaratiladi. Tovar buyurtmaga ochiladi; do‘kon har bir buyurtmani alohida tasdiqlaydi. Qoldiq soni talab qilinmaydi. JPG, PNG va WebP rasmlar hajmi avtomatik kichraytiriladi; chek fayllarini bu yerga yuklamang.

## Mavjud tovarni tahrirlash

**MAXFUN Business → Mahsulotlarni boshqarish**. Narx, toifa, rasm va **Buyurtmaga ochiq** holatini belgilang. Namuna bo‘lsa, narxni tekshirib, buyurtmaga chiqarishni alohida tasdiqlang. Tovar yo‘q bo‘lsa, boshqa mahsulotni faqat xaridor tasdiqlagandan keyin qo‘shing.

## Ko‘p mahsulotni CSV orqali qo‘shish
MAXFUN Business sahifasiga kiring va **Yangi mahsulotlarni import qilish** bo‘limini oching. UTF-8 CSV faylida birinchi qator aynan quyidagicha bo‘lsin.

```csv
sku,name_uz,name_ru,price
QA-001,Sinov non,Тестовый хлеб,2500
```

Bu sinov ma’lumoti. Narx butun so‘mda beriladi. Har bir SKU takrorlanmasin. Faylni tanlang, **CSV tekshirish** tugmasini bosing, qatorlar sonini tekshiring. **Tasdiqlash** bosilganda server barcha qatorlarni bitta tranzaksiyada saqlaydi. Mavjud SKU uchrasa import bekor qilinadi. Chegara 3 000 qator va 500 KB. Hozircha faqat yangi mahsulotlar qo‘shiladi.
