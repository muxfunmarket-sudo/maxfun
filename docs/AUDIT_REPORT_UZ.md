# MAXFUN kod auditi: Oken Market

Asos: `codex/maxfun`, `0bb2cfc`. O‘zgarishlar [PR #3](https://github.com/muxfunmarket-sudo/maxfun/pull/3/files) orqali `codex/audit-fixes` branchida. `main` yoki jonli branch o‘zgartirilmadi. Railway, haqiqiy Telegram, CLICK yoki mijoz bazasiga ulanish qilinmadi.

## Topilmalar

| ID | Qayta tekshiruv va tuzatish | O‘zgargan asosiy joy |
|---|---|---|
| A1 | Pul ushlanmagan CLICK bekori qisman yopiq edi. Endi `awaiting_stock`, `awaiting_receipt`, `rejected` bekor bo‘ladi; `review` avval tekshiriladi, `verified` bekor qilinmaydi. Bekordan keyin chek yuborish bloklanadi. | `server/index.js`, `server/payments.js`, storefront |
| A2 | Telefon va manzil umumiy xodim javobida edi. Hozir faqat tayinlangan xodim va ega; yopilganiga 24 soat bo‘lganidan so‘ng faqat ega. Mijoz va tayinlangan taxi oqimlari o‘zgarishsiz. | `server/index.js`, storefront |
| A3 | Bot va worker ishga tushishi webhook qo‘yish flagiga bog‘liq edi. Bot tayyorligi va webhook ro‘yxati alohida. Boshqa saytdagi webhook ustiga yozilmaydi. | `server/telegram*.js`, Railway qo‘llanmasi |
| A4 | Matnli manzil allaqachon ishlardi. Tasdiqlangan muammo: taxminiy yoki aniqligi noma’lum GPS manzilsiz qabul qilingan. Endi kamida 5 belgi matn yoki 100 metrgacha GPS. | `server/delivery.js`, `DeliveryFields.tsx`, Android plugin, Telegram buyurtmasi |
| A5 | Oldingi preview debug va barqaror release imzosi yo‘q edi. Endi PR imzosiz sir talab qilmaydigan debug, release esa alohida himoyalangan branch/environment, sertifikat va debuggable tekshiruvi bilan. | `.github/workflows/*android*.yml`, Gradle, `docs/APK_SIGNING_UZ.md` |
| A6 | Mobil web/Mini App chek havolasi alohida tab ochardi; serverda autentifikatsiyalangan inline javob avvaldan bor edi. Endi hamma platformada chek panel ichida ochiladi. | `Business.tsx`, mobil test |
| A7 | Sessiya/checkout cheklovlari va muddati o‘tgan sessiyalarni tozalash yetishmasdi. IP va sessiya cheklovi, login IP+username, Android link IP, 3 ta yangi buyurtma limiti. Cheklov mavjud so‘rovning idempotent qaytishini buzmaydi; bog‘langan sessiyalar o‘chirilmaydi. | `server/request-limits.js`, `index.js`, `order-core.js`, `android-link.js` |
| A8–A9 | Taxi olib ketishidan oldin ega/claimant qayta tayinlashni boshlaydi. Yangi taklif 15 daqiqa; eski QR/havola va jonli lokatsiya bekor. Xodimga ism va niqoblangan telefon, egaga tasdiqlangan aloqa/Telegram identifikatori. Taklif muddati panelda ko‘rinadi. | `delivery.js`, `driver-qr.js`, `DeliveryBusiness.tsx` |
| A10–A11 | Idle PostgreSQL xatosi jarayonni yiqitmaydi; yopish ikkala signalda ishlaydi. Savat sotuvdan olingan mahsulotlarni ID bo‘yicha belgilaydi va chiqarish imkonini beradi. | `server/db.js`, `order-core.js`, `CartAvailability.ts` |
| A12 | Ikki bot uchun 48 soatlik alohida dedup; update mazmuni log yoki bazaga yozilmaydi. Muvaffaqiyat va yakuniy rad 200, vaqtinchalik xato 503 (Telegram buyurtmani yo‘qotmasdan qayta urinishi uchun). | `server/telegram-webhook.js` |
| A13–A14 | Business tizim/yorug‘/qorong‘i mavzuni va til tanlovini oladi. Yangilanish oynasi uz/ru/en. Hujjatlar va env namuna mos; telefon konfiguratsiyada, FileProvider faqat cache, Actions SHA bilan. | `StaffPreferences.tsx`, `UpdateNotice.tsx`, `.env.example`, workflows, `docs/*_UZ.md` |

## Qo‘shimchalar

1. Olinmagan yangi buyurtmaga 5 daqiqada bog‘langan xodimlar, 10 daqiqada ega uchun ikki bosqichli eslatma. Olingan yoki bekor qilingan buyurtmada to‘xtaydi.
2. Telegramga bog‘langan mijozga buyurtma holati alohida yuboriladi; reklama roziligiga bog‘lanmaydi. Yangi statuslar navbatda tartib bilan ishlanadi.
3. Mijoz faqat o‘zining yangi, to‘lanmagan buyurtmasini bekor qiladi. Qayta yuborish bitta bekor hodisasini qoldiradi; tayinlangan xodim yoki egaga xabar navbatga qo‘yiladi.
4. `/day_report` Toshkent vaqti bilan faol egaga shaxsiy chatda mijoz ma’lumotlarisiz CSV beradi. Naqd topshirish va CLICK tasdiqlash alohida; bu bank yoki taxi kassasi bilan hisob-kitob tasdig‘i emas.
5. Taxi naqd daftari faqat egaga ko‘rinadi: yangi yetkazilgan naqd buyurtmaning **mahsulot summasi**, qisman qaytim va qoldiq. Taxi haqi va CLICK kiritilmaydi. Eski yetkazmalarga avtomatik qarz yozilmaydi.

## Ma’lumot saqlanishi va chegaralar

- Migratsiyalar **031–040**; avvalgi SQL fayllari o‘zgarmadi. Lokal test 030 gacha baza qurib, sintetik faol/arxiv katalog, buyurtma va tasdiqlangan to‘lov qo‘shadi; har yangi migratsiyani ikki marta qo‘llab eski ustunlardagi qiymat va qator sonini `orders`, `order_items`, `payments`, `products` bo‘yicha solishtiradi.
- **028/029** boshqa ochiq [PR #2](https://github.com/muxfunmarket-sudo/maxfun/pull/2) ichida taklif qilingan, ushbu branchga olinmadi. **024** kelib chiqishi branch tarixida tasdiqlanmadi; bo‘shliqga tegilmadi.
- Telegramda qabul qilingani noma’lum bo‘lgan tashqi so‘rovni takrorlash ikki nusxa keltirishi mumkin. Yangidan qo‘shilgan xabar ishchilari aniq 429 da qayta urinadi, noaniq jo‘natishni esa takrorlamaydi. Avval haydovchiga yetkazilgan shaxsiy Telegram kartasini qayta tayinlash orqaga qaytarib o‘chirmaydi; yangi so‘rov va QR oldingi haydovchiga ishlamaydi.
- Telefon bo‘yicha 3 ta ochiq buyurtma cheklovi anonim buyurtmada ham ishlaydi. Telefon boshqa odam tomonidan kiritilganini ishonchli ajratish uchun checkout’ni tasdiqlangan telefon bilan bog‘lash alohida qaror.
- Hali haqiqiy Android qurilmasida GPS ruxsati, production imzosi bilan yangilanish, haqiqiy Telegram/Mini App, Railway va bank tushumi sinovdan o‘tkazilmagan. Ingliz tili yangi boshqaruvlarda mavjud; eski ekranlarning to‘liq lokalizatsiya auditi qilinmadi.

## Egaga bog‘liq keyingi qadam

1. Ega buyurtma kontaktlarini, jumladan yopilgan buyurtmalarda, ko‘ra olishi qoldirildi. Zarur bo‘lsa, saqlash siyosatini qisqartirish mumkin.
2. Xodimga CLICK tasdiqlash ruxsati **sukut bo‘yicha yo‘q**. Faqat egasi Business panelida aniq tasdiqlab beradi va bekor qiladi; hech kimga jonli ruxsat berilmadi.
3. Kelajakdagi deploy oldidan aloqa tugmasini saqlash uchun `STORE_PHONE` ni hostingda belgilang. Release uchun egasi keystore va zaxirasini boshqaradi, GitHub Environment’ga faqat secret qiymatlarini o‘zi qo‘yadi. Oldingi debug APK bilan release imzosi mos kelmasligi mumkin.
4. PR #2 bilan kelajakdagi qo‘shilishdan oldin taksi/marketing o‘zgarishlarini solishtiring. Bu audit PR’i merge yoki deploy qilinmagan.
