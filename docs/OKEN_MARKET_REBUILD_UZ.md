# Oken Market: tez buyurtma va taxi bilan jo‘natish

Oken Market xaridni tayyorlaydi, mahalliy taxi olib boradi. Taxi haqi mahsulotlar jamidan tashqari, uni xaridor haydovchiga to‘laydi. Bu kur’yer marketplace emas. Ilova soddalashtiriladi, haqiqiy katalog va buyurtma tarixi saqlanadi.

## Muammoning dalili

Jonli eski versiyada cheklangan log namunasida 3 ta POST /api/v1/orders 200 javobli, mijoz webhook namunasi 33/33 200 va guruh holati bot_not_admin. Bu buyurtmalar xodimga yetib borganini isbotlamaydi. Sintetik regressiya shaxsiy xabar noto‘g‘ri yo‘naltirilganini ko‘rsatdi: alohida xodim botiga Start bosgan odamga ham mijoz botidan yozilgan. Yangi navbatda xodim boti birinchi, aniq Telegram rad javobida mijoz boti zaxira. Guruh yo‘li alohida. Eski buyurtmalar ommaviy qayta yuborilmaydi. Bildirishnoma yetmasa ham Buyurtmalar paneli asosiy manba.

## Ekranlar va qabul mezonlari

| Ekran | Bitta asosiy yo‘l | Nima olib tashlandi yoki keyinga qoldi |
|---|---|---|
| Bot start | Buyurtma berish, Buyurtmalarim, Yordam; bot ichida buyurtma zaxirasi. | APK, do‘kon xaritasi, telefon tasdiqlash va haydovchilar Yordam ichida. |
| Bosh sahifa | Qidiruv, rangli kategoriyalar, narx va Savatga. To‘rtta yirik pastki tugma. | Soxta katalog, reklama qalqishi, majburiy APK. |
| Savat | Taxi/yoki olib ketish, manzil/GPS, telefon, haqiqiy to‘lovlar, server jamisi va Buyurtma berish. | Qo‘shimcha majburiy review. Taxi haqi jamiga qo‘shilmaydi. |
| Buyurtmalarim | Raqam va do‘kon tasdig‘i kutilayotgani. Keyingi holat faqat yozilgan o‘zgarishdan. | Soxta live GPS, vaqt, tasdiqlangan to‘lov. |
| Xodim | Yangi buyurtma → Qabul qilish → Tayyor → Taxi yoki olib ketish. Kim olayotgani serverda atomik belgilanadi. | Har bosqichda bir necha bir xil muhim tugma. |
| Taxi | Qabul qilish → bitta kerakli xarita havolasi → topshirildi. Mahsulot puli va yo‘l haqi alohida. | APK shart emas. Tayinlashdan oldin uy manzili yo‘q; guruhga manzil chiqmaydi. |
| Profil | Til, mavzu, mos Telegram’da ixtiyoriy Bosh ekranga qo‘shish. | Ruxsatlarni majburlash, reklamaga yashirin obuna. |

320 px da gorizontal ekran surilmasin, muhim tugmalar kamida 48 px, matn o‘qilsin. Telefon va manzil kiritilgandan keyin bitta yuborish bosishi, server tasdiqlamaguncha savat saqlansin. Narx o‘zgarsa yana ongli tasdiq; ayni buyurtma/kalit qayta yuborilsa ikki buyurtma chiqmasin. To‘rt ekran uchun yorqin to‘q sariq faqat muhim harakatda, qolgan sirtlar oq/qorong‘i, belgilar rangli.

Referenslar: [Max Way](https://maxway.uz/en) manzil/yetkazish va savat; [Korzinka Go](https://www.korzinka.uz/go/uz) katalogdan yetkazish; [Uzum Tezkor](https://uzumtezkor.uz/uz/orders) va [Yandex Eats](https://yandex.uz/legal/termsofuse_eda/uz/) buyurtma holat ko‘rinishi. Ularning kodi, rasmi, narxi yoki ETA ko‘chirilmadi. [Telegram Mini Apps](https://core.telegram.org/bots/webapps): ixtiyoriy LocationManager, bosh ekran yorlig‘i. Reklama roziligi tranzaksion xabar uchun shart emas.

## Telegram chatida to‘lov va xodim bildirishnomalari

- Xaridor chatda buyurtma yakunida naqd yoki CLICKni tanlaydi. CLICK faqat do‘konda sozlangan bo‘lsa chiqadi. CLICK tanlanganda savat yo‘qolmaydi: buyurtma chatda yaratiladi, xaridor «Buyurtmalarim» Mini App’ida o‘sha buyurtmani ko‘radi. Rekvizit va yakuniy summa faqat xodim mahsulotni tekshirgach chiqadi. Chek yuklanishi to‘lov tasdiqlangani degani emas. Agar mahsulot topilmasa, xodim o‘rinbosar taklif qiladi. Xaridor eski va yangi summani ko‘rib rozi bo‘lsagina jami o‘zgaradi. Xaridor javobi kelguncha rekvizit ochilmaydi; rekvizit ochilgach buyurtma summasi shu jarayon orqali o‘zgartirilmaydi.
- Ega xodimni `/staff_add ID` bilan tayinlaydi va buyruq javobidagi xodim boti havolasini ulashadi. Xodim Start bosib «Yangi va faol buyurtmalar»ni ochadi. Bo‘sh ro‘yxat kirish ishlayotganini bildiradi, bildirishnoma yetib borishini emas.
- Yangi buyurtma xabari, 5 va 10 daqiqalik eslatma va bekor qilish xabari shaxsiy chatda avval xodim botiga yo‘naltiriladi. Telegram yuborishni aniq rad etsa, mijoz boti zaxira yo‘l bo‘ladi. Telegram kutishni so‘rasa yoki yuborish natijasi noaniq bo‘lsa, darhol ikkinchi botdan yuborilmaydi. Guruh alohida qoladi.

Xaridorga o‘rinbosar taklifi va CLICK to‘lovi uchun summa tasdiqlanganda shaxsiy Telegram xabari boradi. Chek yuborilsa, tizim faqat shu paytda to‘lov tekshirishga vakolatli va botga bog‘langan faol xodimlarga (yoki egaga) Biznes paneli havolasini yuboradi. Telegram xabarida chek rasmi, telefon, manzil, summa yoki rekvizit bo‘lmaydi. Xabar kechiksa, bekor qilingan buyurtma, hal qilingan taklif, yuborilgan yoki qayta yuborilgan eski chek bo‘yicha eskirgan xabar bostiriladi. Telegram xabar kelmasa ham «Buyurtmalarim» va «CLICK cheklari» ishlaydi. 041 migratsiyasi bor buyurtma, to‘lov va katalog yozuvlarini o‘zgartirmaydi, eski xabarlarni qayta navbatga olmaydi.

## Pilot va keyingi ish

- P0: GitHub CI o‘tgach, server-only xabar tuzatishini xususiyatlar relizidan alohida qo‘llang. Xodim Main yoki dedicated botdan aynan qaysi xabar qolganini tekshirsin. Guruh ruxsati alohida. Tizim panelidagi oldingi buyurtmalarni ko‘rish mumkin.
- Birinchi jonli tekshiruv: faqat ega rozi bo‘lganda, bitta «SINOV» buyurtmasi va bitta xodim telefoniga xabar. Pul olinmaydi, taxi chaqirilmaydi. Haqiqiy taxi topshiruvini alohida kelishish kerak; faqat tayinlangan haydovchi maxfiy manzilni oladi. Ruxsatsiz jonli buyurtma, to‘lov yoki reklama yo‘q.
- Mini App asosiy. APK faqat qo‘shimcha: bir xil paket ID + doimiy imzo + yuqoriroq versionCode. Android o‘rnatuvchisi tasdiqlanadi. Eski debug imzosi mos kelmasa yangi relizga o‘tishda bir martalik qayta o‘rnatish. Qurilmada A ustiga B sinovidan oldin release tarqatilmaydi. [Rasmiy Android talablari](https://developer.android.com/google/play/app-updates).
- Keyin: real chegirma, ixtiyoriy opt-in, xavfsiz takror buyurtma. Murakkab bonus, batching, dinamik va'da, ommaviy reklamani yuklamang. Server commit xatolari, takror yuborish, xabar kechikishi va birinchi xodim olguncha vaqtni o‘lchang. Analitikaga telefon, ism, manzil yoki chek kiritmang.
