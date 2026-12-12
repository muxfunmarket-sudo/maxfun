# Oken Market: bir marta bosiladigan checkout

1. Mijoz savatga mahsulot qo‘shadi. Savat ochilishi bilan server mahsulotlar borligi va joriy narxni tekshiradi. Hali narx olinmaganida buyurtma tugmasi yopiq.
2. Bitta oynada «Taxi orqali yetkazish» yoki «Do‘kondan olib ketish», aloqa va mavjud to‘lov turi ko‘rinadi. Taxi uchun GPS shart emas: manzil va mo‘ljalni yozish mumkin. Taxminiy GPS bo‘lsa manzil ham yoziladi. Narxni aniqlashga telefon, manzil yoki koordinata yuborilmaydi.
3. «Mahsulotlar jami» server hisobi. Taxi haqini mijoz haydovchiga alohida to‘laydi; bu tovarlar jamiga kirmaydi. Faol CLICK bo‘lmasa, cheklangan variantni tanlashga majbur qilmaymiz.
4. Mijoz faqat bir marta «Buyurtma berish»ni bosadi. Tasdiqlangan server javobidan keyin raqam chiqadi va savat bo‘shaydi. «Buyurtma yuborildi» sotuvchi hali olgan yoki qabul qilgan degani emas.
5. Narx o‘zgarsa, tizim o‘zi yangi narxda yubormaydi: haqiqiy yangi summa ko‘rinadi, mijoz yana ongli ravishda bosadi. Mahsulot vaqtincha yo‘q bo‘lsa, uni olib tashlash mumkin.
6. Aloqa uzilsa, savat va jo‘natilgan aniq shakl o‘zgarmaydi. Shu tab qayta yuklansa ham «Buyurtmani qayta tekshirish» o‘sha idempotency kaliti bilan o‘sha buyurtmani serverdan so‘raydi. Qurilma yoki tab boshqa bo‘lsa, buyurtmalar ro‘yxatini tekshirmasdan yangi buyurtma bermang.

Tekshiruv: `npm run build`, `python scripts/mobile-quick-order.py` (oldindan qurilgan frontend + simulyatsiya qilingan backend), `bash scripts/mobile-check.sh` (ajratilgan lokal baza va brauzer). Sinovlarda haqiqiy buyurtma, Telegram xabari yoki to‘lov ishlatilmaydi.

Tasdiqlangan Telegram identiteti yangi sessiya bilan ham ayni kalit va ayni buyurtmani qaytadan yuborsa, server oldingi javobni qaytaradi. Boshqa Telegram hisobiga javob yoki buyurtma ochilmaydi. Telefon raqami hisoblarni birlashtirmaydi. Mijoz yangi qurilmada avvalgi kalit bo‘lmasa «Buyurtmalarim»ni tekshirishi kerak.
