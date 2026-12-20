# MAXFUN: Telegram buyurtma, sotuvchilar guruhi va taxi

## Xaridor: APK kerak emas

1. MAXFUN botida `/start` va **Bot ichida buyurtma** yoki `/shop`ni oching. Toifadan tanlang yoki mahsulot nomini qidiring.
2. Savatni yig‘ing, o‘z telefon raqamingizni Telegram tugmasi orqali tasdiqlang.
3. Do‘kondan olib ketish yoki, faol bo‘lsa, yetkazishni tanlang. Yetkazishda yozma manzil yoki oddiy GPS nuqtasini yuboring.
4. Yakuniy narxni ko‘rib tasdiqlang. Buyurtma savat tariqasida emas, shu tasdiqdan keyin MAXFUN bazasiga tushadi. Chat yo‘li hozir naqd to‘lov uchun.
5. `/orders` → **Holat va haydovchi xaritasi** sizning buyurtmalaringizni alohida APK’siz Mini App’da ochadi.

## Egasi va sotuvchilar: bir martalik sozlash

1. **MAXFUN Business → Telegram xodimlar guruhi**. Har bir operator o‘z Biznes hisobiga kiradi, botga shaxsiy chatda `/id` yozadi va o‘sha ID uchun shaxsiy havola yaratadi. Havolani shu Telegram hisobida ochib **Start** bosadi. Havola besh daqiqa amal qiladi, boshqa odamga yubormang.
2. Oddiy, yopiq Telegram guruhiga MAXFUN botini administrator qilib qo‘shing. Egasi o‘z hisobini bog‘laganidan keyin o‘sha guruhda `/staff_here` yozadi. Ommaviy yoki mavzular bo‘yicha forum guruhini ishlatmang.
3. Yangi buyurtmaning raqami va qisqa mahsulot ro‘yxati guruhga chiqadi. Xaridor telefoni, uy manzili va GPS guruhga chiqmaydi. Bog‘langan faol operatorlardan birinchisi **Buyurtmani olish**ni bossa, buyurtma unga biriktiriladi; keyingi xodim takroran ola olmaydi. Tayyorlash holatini Biznes panelidan yangilaydi.
4. Guruhga xabar yetib bormasa ham buyurtma MAXFUN panelida qoladi. Guruh yopiq tursin, kerak bo‘lmagan a’zolarni olib tashlang.

## Alohida MAXFUN Business boti

1. Telegram’dagi [@BotFather](https://t.me/BotFather) orqali `/newbot` bilan alohida bot yarating.
2. MAXFUN’ning amaldagi Railway xizmatida **Variables → New Variable** tugmasini bosing. Nomini `STAFF_BOT_TOKEN` yozing, yangi tokenni faqat o‘sha yerga kiriting, GitHub yoki chatga joylamang. Mijoz boti tokeni o‘zgarmaydi.
3. Egasi xodimni `/staff_add TELEGRAM_ID` orqali tasdiqlaydi. Xodim yangi botni ochib **Start** bosadi. **Yangi va faol buyurtmalar** bo‘limidan bo‘sh buyurtmani oladi; **Mahsulotlar va boshqaruv** tugmasi Biznes panelini ochadi. **Xodimlar APK’sini olish** faqat faol xodimga fayl yuboradi.
4. Guruh xabarlari avvalgidek mijoz botidan keladi. Yangi xodimlar botini guruhga qo‘shish shart emas. Agar guruh ID’si Railway’da `MAXFUN_STAFF_CHAT_ID` sifatida berilgan bo‘lsa, `/staff_here` shart emas. Mijoz boti yopiq, oddiy guruhda administrator bo‘lishi kerak.
5. Jonli xizmatdagi `/api/v1/telegram/status` sahifasida `staff_group: "ready"` guruh tekshiruvdan o‘tganini, `staff_bot` yangi botning nomini bildiradi. Bu hali haqiqiy buyurtma yuborilganini bildirmaydi.

## Taxi: QR va ixtiyoriy jonli joylashuv

1. Haydovchi `/phone` orqali o‘z raqamini tasdiqlaydi va `/driver` orqali ariza yuboradi. Egasi **Yetkazish va haydovchilar** bo‘limida tasdiqlaydi. Do‘kon joylashuvi va yetkazish haqi ham shu yerda saqlanadi.
2. Operator buyurtmani **Tayyor** qilib, haydovchilarga taklif chiqaradi. Xuddi shu kartada vaqtinchalik QR ham chiqarish mumkin. QR’da telefon yoki uy koordinatasi yo‘q; u Telegram’ga olib kiradi.
3. Tasdiqlangan haydovchi QR’ni kamera orqali skanerlab, botdan taklifni ochadi va **Qabul qilish**ni bosadi. Shundan keyin do‘kon va mijoz manzili, xarita va aloqa ma’lumoti faqat unga ochiladi. QR qayta chiqarilsa avvalgisi bekor qilinadi; odatda uch daqiqa ishlaydi.
4. Do‘kondan olgach yoki yo‘lga chiqqach, haydovchi botda **Jonli joylashuvni ulashish**ni bosib 📎 → **Joylashuv** → **Jonli joylashuv**ni tanlaydi. Oddiy statik nuqta jonli kuzatuv sifatida ishlatilmaydi.
5. Faqat shu buyurtmaning xaridori yangi nuqta va vaqtini ko‘radi. Haydovchi xohlaganda to‘xtatadi; yetkazish yakunlanganda yoki muddat tugaganda nuqta yashiriladi. MAXFUN joylashuvni ko‘pi bilan 30 daqiqa ko‘rsatadi va yo‘l tarixini saqlamaydi.

Haqiqiy sotuvchilar guruhi va haydovchining jonli joylashuvi sinov muhitidan tashqari alohida tekshiriladi. Hozir guruh sozlanmasa, unga xabar yuborilmaydi.
