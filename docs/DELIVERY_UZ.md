# MAXFUN yetkazish va taxi

Bu oqim [eski Oltiariq Express botining](https://github.com/cyberaimuhammadali/dokon-bot) GPS yoki matnli manzil, do‘kon kartasi va xarita tugmalari g‘oyalarini MAXFUN’ning PostgreSQL buyurtmalariga moslaydi. Eski Supabase ulanishi, tokenlar, maxfiy ID‘lar va haqiqiy deb tasdiqlanmagan do‘kon koordinatalari olinmagan. Guruhga barcha mijoz ma’lumotlarini tarqatish o‘rniga, aniq manzil va telefon faqat buyurtmaga tayinlangan haydovchiga beriladi. Takliflar ruxsat olgan haydovchilarga shaxsiy Telegram chatda yuboriladi.

## Egasi bir marta sozlaydi

1. **MAXFUN Business → Yetkazish va haydovchilar** bo‘limiga kiring.
2. Do‘konda turganda **Do‘kon GPS nuqtasini olish**ni bosing yoki koordinatalarni qo‘lda kiriting. Nuqtani xaritada tekshiring va manzil yoki mo‘ljalni yozing.
3. Yetkazish haqini butun so‘mda kiriting. Bu bosqichda narx egasi belgilaydigan yagona tarif. Masofa yoki vaqtni eski botdagi taxminiy formuladan avtomatik hisoblamaymiz.
4. **Yetkazish buyurtmalarini ochish → Yetkazishni saqlash**. Shu paytgacha mijozda faqat do‘kondan olib ketish mavjud.
5. Haydovchi MAXFUN botiga `/driver` yuboradi va tugma orqali o‘z telefon raqamini tasdiqlaydi. Ariza kelgach uni shu bo‘limdan tasdiqlang.

## Buyurtma va taxi

1. Mijoz sayt, Mini App yoki APK savatida **Yetkazish**ni tanlaydi. GPS tugmasi yoki yozma manzil/mo‘ljaldan foydalanadi. Narx buyurtma berishdan oldin ko‘rinadi. Bu bosqichda yetkazish to‘lovi naqd.
2. Operator **Buyurtmalar** bo‘limida buyurtma, telefon, yozma manzil yoki GPS nuqtasini ko‘radi. **Qabul qilindi → Tayyor**ni bosadi va **Haydovchilarga taklif qilish**ni tanlaydi.
3. Tasdiqlangan haydovchilarda Telegram ichida taklif paydo bo‘ladi. Xabar yetib bormasa, `/driver` ichidagi takliflar ro‘yxati yangilanadi. Bir buyurtmani faqat bitta haydovchi ola oladi.
4. Faqat o‘sha haydovchi do‘konning olib ketish nuqtasi, mijozning telefon/manzili va xarita tugmalarini oladi. GPS yuborilmagan bo‘lsa, mo‘ljal va yozma manzil yordam beradi.
5. Haydovchi botda olib ketganini, yo‘lga chiqqanini va yetkazganini belgilaydi. Holat MAXFUN’da ham ko‘rinadi. Yetkazildi alohida pul hisob-kitobi tugadi degani emas.

## Hozircha mavjud emas

Taxi bilan pul topshirish daftari, qayta tayinlash, mijoz PIN-kodi, yo‘nalish bo‘yicha bir nechta buyurtmani guruhlash va jonli harakat xaritasi ushbu bosqichga kirmaydi. Yetkazishda CLICK to‘lovidan foydalanilmaydi.
