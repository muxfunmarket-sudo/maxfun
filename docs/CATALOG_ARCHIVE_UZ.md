# Katalogni noldan boshlash

`015_catalog_archive.sql` migratsiyasi paytida mavjud bo‘lgan barcha katalog yozuvlari bitta arxiv avlodiga belgilanadi: `manual-catalog-20261203-v1`. Tovar, rasm, narx, buyurtma va buyurtma tarixi o‘chirilmaydi. Avvalgi buyurtmalar o‘zgarmaydi; arxivlangan tovarlar yangi savatga qo‘shilmaydi. Migratsiyadan keyin kiritilgan mahsulotlar odatdagidek katalogga chiqadi.

Migratsiya bir marta ishlaydi. Faqat kerak bo‘lsa, avvalgi katalogni ma’lumotlar bazasi administratori quyidagi tanlangan avlodni qaytarish orqali tiklay oladi. Narx va sotuv holati arxivlashda o‘zgartirilmagan, shuning uchun qaytarish eski sotuv holatini ham tiklaydi. Jonli muhitda avval ehtiyot nusxa oling va ta’sirini tekshiring.

```sql
BEGIN;
SELECT COUNT(*) FROM products WHERE archive_generation='manual-catalog-20261203-v1';
UPDATE products SET archived_at=NULL,archive_generation=NULL
WHERE archive_generation='manual-catalog-20261203-v1';
COMMIT;
```

Katalogni kundalik yuritishda miqdor kiritish talab qilinmaydi. Mahsulot sotuvga ochiq yoki yopiq bo‘lishi mumkin.

## Yangi mahsulotni telefonda qo‘shish

**Xodim → Mahsulot qo‘shish** oynasida toifa, nom va narxni kiriting. Mahsulot suratini **Rasmga olish** yoki galereyadagi **Rasm** orqali tanlang. **QR yoki shtrix-kodni skanerlash** kamerani faqat tugmani bosganingizdan keyin ishga tushiradi. Kamera ruxsati berilmasa, kod rasmini tanlash yoki uni qo‘lda yozish mumkin. Skanerlangan rasm telefonda o‘qiladi; faqat tanlangan mahsulot fotosi serverga saqlanadi.

Shtrix-kod ixtiyoriy, lekin ikki faol mahsulotga bitta kod biriktirilmaydi. Boshidagi nollar saqlanadi; harflar katta ko‘rinishga keltiriladi. Mahsulot kodi o‘rniga havola yoki maxfiy QR matni qabul qilinmaydi. Kod yo‘q bo‘lsa ham, tizim ichki mahsulot raqamini yaratadi.
