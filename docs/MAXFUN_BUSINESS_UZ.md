# MAXFUN Business: telefondan ishlash

1. Ega MAXFUN botini shaxsiy Telegram chatida ochadi va `/start` bosadi. **MAXFUN Business paneli** ilovasiz ishlaydi. Android uchun MAXFUN Business alohida APK va mijoz ilovasi bilan birga o‘rnatiladi.
2. Xodim shu botda `/id` yozadi va ko‘rsatilgan Telegram ID’ni faqat egaga yuboradi. Ega botning shaxsiy chatida `/staff_add TELEGRAM_ID` deb yozadi yoki panelda **Boshqaruv → Xodimlar** bo‘limidan ruxsat beradi. Xodim qayta `/start` bosadi. Egasi botda `/staff_remove TELEGRAM_ID` yoki paneldagi **Kirishni yopish** orqali ruxsatni bekor qiladi.
3. Telegram Mini App login va parol so‘ramaydi. Alohida APK birinchi kirishda Telegram’da telefon va qurilmadagi kodni tasdiqlatadi; faqat oldindan ruxsat berilgan Telegram akkauntiga ish panelini ochadi. Web orqali faqat ega uchun zaxira login-parol bor.
4. **Buyurtmalar** bo‘limida faol buyurtmalar yuqorida. Yangi buyurtma botning shaxsiy chatida ham keladi; `/staff_orders` faol ro‘yxatni ochadi. Birinchi olgan xodim tayyorlaydi. Boshqa xodimlar bir vaqtda egallay olmaydi. Xodim CLICK pul tushganini tasdiqlay olmaydi; buni egasi bajaradi. Ishchi mahsulotlar tayyorligini tasdiqlashi mumkin.
5. **Mahsulot qo‘shish**: nom, narx va toifa. **Rasmga olish** yoki galereyadan **Rasm** tanlash mumkin. **QR yoki shtrix-kodni skanerlash** mahsulot kodini to‘ldiradi; kodni qo‘lda ham yozish mumkin. Bir xil faol kodni ikkinchi mahsulotga saqlamaydi. Kamerada xato chiqsa, kod rasmini tanlang yoki qo‘lda yozing. Skaner kodni taniydi, nom va narxni o‘zi taxmin qilmaydi. Yangi mahsulot bir katalog orqali do‘kon, Mini App, APK va botda ko‘rinadi.
6. Alohida APK fayli faqat ruxsatli akkauntning botdagi shaxsiy chatiga yuboriladi. Faylni biror yo‘l bilan olgan odam ham ruxsatsiz kira olmaydi. Doimiy imzo kaliti sozlanmaganda Android yangilash o‘rniga oldingi **MAXFUN Business** sinov ilovasini o‘chirib, qayta o‘rnatishni so‘rashi mumkin. Mijoz APK’sini o‘chirish kerak emas.

`OWNER_TELEGRAM_ID` Railway servisida birinchi bog‘lash uchun. U mavjud egani boshqa akkauntga jimgina almashtirmaydi. Xodimlarga umumiy parol berilmaydi. Yopiq guruhga buyurtma ham kerak bo‘lsa, [Telegram yetkazish qo‘llanmasi](TELEGRAM_DELIVERY_UZ.md) bo‘yicha ulash mumkin.

## Bir mahsulot, bir nechta hajm yoki tur

Masalan, **Coca-Cola** nomini bir marta yozing. Toifani tanlab, **Mahsulotning bir necha xili bormi?**ni belgilang. Har bir qatorga hajm (0.5 L, 1 L, 1.5 L, 2 L), narx va kerak bo‘lsa shtrix-kodni kiriting. **Har bir variantga alohida rasm qo‘yaman**ni belgilang yoki hammasi uchun bitta rasm ishlating. Bitta tovar uchun 2–8 variantni birga saqlash mumkin.

Mijoz katalogda bitta kartochkani ko‘radi, keyin hajm yoki turini tanlaydi. Buyurtmada variant nomi va aynan uning narxi saqlanadi. Bir xil nom, takrorlangan variant va ishlatilgan shtrix-koddan yangi takroriy yozuv yaratib bo‘lmaydi. Eski mijoz APK avvalgi ro‘yxat ko‘rinishida, yangisi bitta kartochka bilan ishlaydi.

### Keyingi smenada yangi hajm kelsa

**Mahsulot qo‘shish → Mavjud mahsulotga variant qo‘shish** bo‘limini oching. Mahsulotni nomi yoki mavjud shtrix-kodi bilan toping. Agar u avval bitta hajmda kiritilgan bo‘lsa, hozirgi hajmini ham yozing (masalan, 0.5 L). Hozirgi narx, kod va rasm saqlanadi. Yangi hajm va narxni yozing. Shtrix-kodni skanerlash yoki qo‘lda kiritish, kamerada alohida rasm olish yoki galereyadan tanlash ixtiyoriy. Alohida rasm kiritilmasa, mahsulotning umumiy rasmi mavjud bo‘lsa, o‘sha rasm ishlatiladi.

**Variantni saqlash**ni bosing. Yangi hajm o‘sha kartochkada chiqadi; avvalgi variantlar va buyurtmalar o‘zgarmaydi. Bir kartochkada ko‘pi bilan 8 ta variant.

### Smena almashganda buyurtmani topshirish

**Buyurtmalar** bo‘limida, olingan faol buyurtmada **Xodimga topshirish**ni bosing. Keyingi faol xodimni tanlang va **Topshirishni tasdiqlash**ni bosing. Buni hozirgi tayyorlovchi yoki do‘kon egasi qiladi. Ro‘yxatda Telegram orqali tayinlangan faol xodimlar turadi.

Keyingi xodim shu buyurtmani Business ro‘yxatida yoki xodimlar botidagi **Faol buyurtmalar** ro‘yxatida ko‘radi. Mijozning manzili va telefoni avvalgi xodimga ro‘yxat yangilanganda ko‘rinmaydi. Buyurtma o‘sha bosqichdan davom etadi: xaridor javobi, CLICK tekshiruvi yoki taxi tayinlovi qaytadan boshlanmaydi. Topshirish CLICK to‘lovini tekshirish huquqini bermaydi.
