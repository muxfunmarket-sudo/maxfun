# MAXFUN: do‘konni ishga tushirishdan oldin

MAXFUN sayti, Telegram Mini App va ikkita Android ilovasi bir xil backenddan foydalanadi. Hozirgi Railway muhiti pilot uchun. APK’lar sinov imzosi bilan yig‘iladi; doimiy Android imzosi va haqiqiy telefondagi sinov umumiy tarqatishdan oldin kerak.

## Telefon orqali tekshirish
1. [MAXFUN Business](https://maxfun-web-staging.up.railway.app/business) panelini botdagi **MAXFUN Business paneli** orqali oching. Telefoningizda **Mahsulot qo‘shish** orqali do‘kondagi birinchi haqiqiy mahsulotni rasm, toifa va narx bilan kiriting. Variantli mahsulotda hajm va narxlarni alohida tekshiring. Hech qanday namuna avtomatik sotuvga chiqarilmaydi.
2. Xodim ruxsatini faqat siz bering. Shaxsiy bot chatida xodim o‘ziga tegishli Telegram ID’ni `/id` orqali oladi. Siz `/staff_add TELEGRAM_ID` bilan ruxsat berasiz. Kerak bo‘lsa **Kirishni yopish** orqali uning amaldagi seanslarini bekor qiling.
3. Avval sinov uchun **Do‘kondan olish → Naqd** buyurtmasini bering. Buyurtma kassada ko‘rinsin, bitta xodim qabul qilsin, xaridor holatini o‘z telefonidan ko‘rsin. Botdagi yangi buyurtma xabarlari PostgreSQL navbatiga yoziladi va vaqtinchalik xatoda qayta yuboriladi. Yetkazish uzilib qolgan paytda asosiy manba **Biznes → Buyurtmalar**.
4. Yetkazishni yoqishdan oldin do‘konning haqiqiy manzili, geolokatsiyasi va narxini kiriting; bitta tasdiqlangan haydovchi bilan xaridor manzili, QR, Telegram Live Location va naqd topshirishni sinang. Tayyor mahsulot tashilishi va mijoz roziligisiz almashtirilmasligi shu tekshiruvga kiradi.
5. CLICK ishlatilsa, faqat haqiqiy tushumni ko‘rgan vakolatli kishi tasdiqlaydi. Bu rasmiy avtomatik CLICK integratsiyasi emas. Xususiy chek ombori, tasdiqlangan rekvizitlar va amaldagi tartib sinovdan o‘tmaguncha yoqmang.
6. To‘lov, qaytarish, maxfiylik va aloqa ma’lumotlarini to‘ldiring. Mijozlar ma’lumotini ommaviy GitHub repoga joylamang. PostgreSQL zaxirasini alohida joyga oling va ma’lumotni tiklashni sinov bazasida tekshiring. Doimiy do‘kon savdosi boshlanishidan oldin bu bandlarni bajaring.

## Sinov chegarasi
Sayt mobile Chromium’da, navbat va buyurtmalar ajratilgan bazada sinovdan o‘tadi. Telegram yuborilishi bo‘yicha sinovlar soxta qabul qiluvchilardan foydalanadi. Uzilish aynan Telegram qabul qilgan va javob qaytgan oraliqda bo‘lsa, bir xil buyurtma xabari takrorlanishi mumkin; buyurtmaning o‘zi qayta ochilmaydi. Jonli mijoz kartasi, to‘lovi yoki haydovchi bilan yo‘lda sinov bu avtomatlashtirilgan tekshiruvga kirmaydi.

### Chiqarilgan kodni qaytarish kerak bo‘lsa

- Oddiy dastur xatosida baza nusxasini qayta ulamang. Nusxa olingandan keyin yozilgan buyurtma, to‘lov va katalog o‘zgarishlari u nusxada bo‘lmaydi. Tiklash faqat ma’lumotlar buzilgan favqulodda holat uchun.
- 043 migratsiyasi ishlagan bazada eski kod xaridor javobini kutayotgan CLICK buyurtmasi uchun rekvizitni ocha olmaydi. Eski ekran bu holatni tushuntirmasligi mumkin. Ishni davom ettirish uchun xaridor roziligi, chek ko‘rigi va bildirishnoma navbatini tushunadigan tuzatilgan versiyani chiqaring.
- Jonli ishga tushirishdan avval avvalgi ishlaydigan versiyani va zaxira vaqtini yozib qo‘ying. Joriy bazani saqlagan holda eski va tuzatilgan kod bilan qaytish ssenariysini sintetik bazada tekshiring. `/ready` bazaga ulanishni tasdiqlaydi, lekin Telegram xabari yoki CLICK ish jarayonini to‘liq tekshirmaydi.

### 030 dan 031 ga o‘tish uchun mahalliy zaxira

- Ishlayotgan dasturda 030 qo‘llangan va 031 hali qo‘llanmagan bo‘lsa, server PostgreSQL ichida bir martalik nusxa oladi. Shu qisqa vaqtda o‘qish mumkin, yozish navbat kutadi. Barcha `public` jadvallari qatorlari va takrorlari solishtiriladi. Nusxa alohida tranzaksiyada saqlanadi. Saqlangan nusxani qayta o‘qish muvaffaqiyatsiz bo‘lsa, migratsiya boshlanmaydi. Jurnalda `pilot_backup_verified`, vaqt va jadval soni chiqadi.
- `maxfun_before_031._manifest` nusxa vaqti va qatorlar sonini, `_sequences` raqamlagichlarni qayd etadi. Baza egasigina ushbu sxemadan foydalanishi kerak. Unda maxfiy ma’lumotlar bor. Fayllarni umumiy havolaga yoki GitHub’ga chiqarmang. Bu zaxira o‘sha diskda turadi. Disk buzilishi yoki butun bazaning o‘chishidan himoya qilish uchun alohida himoyalangan zaxira zarur.
- Tiklash sinovi uchun ajratilgan bazada `a93034e4cc980abb6fb8ea965325549182968154` versiyasining 030 gacha bo‘lgan migratsiyalari orqali asl tuzilmani yarating. Botlarni ulamang. Nusxadan zarur jadvallarni ustun nomlari bilan, tashqi kalitlar tartibida, asl identifikatorlarni saqlab ko‘chiring. Migratsiyalar yaratgan dastlabki qatorlarni takrorlamang. Raqamlagichlarni tekshiring. Manifest, buyurtmalar tarkibi va to‘lovlarni solishtiring. Jonli bazaga nusxani avtomatik qaytarmang.
