# MAXFUN: Railway’ni telefondan tayyorlash

Bu yo‘riqnoma sinov muhiti (staging) uchun. Loyiha hali haqiqiy buyurtma va to‘lovlar uchun ishga tushirilmagan.

1. Railway’da boshqa ilovalardan ajratilgan shaxsiy `MAXFUN` loyihasi uchun bo‘sh joy borligini **Plans** bo‘limidan tekshiring. Bo‘sh joy bo‘lmasa, ishlab turgan loyihalarni o‘zgartirmang yoki o‘chirmang. Pulli tarifga o‘tish shart emas; avval budjetni belgilang.
2. MAXFUN loyihasiga **PostgreSQL** xizmatini qo‘shing. Xizmat nomi `Postgres` bo‘lsa, MAXFUN veb xizmatining `DATABASE_URL` qiymati `${{Postgres.DATABASE_URL}}` bo‘ladi. Agar nomi boshqacha bo‘lsa, Railway taklif qiladigan o‘sha xizmatga reference tanlang. Baza parolini qo‘lda nusxalash yoki TCP manzilini ommaga berish kerak emas.
3. Veb xizmat manbasi sifatida `muxfunmarket-sudo/maxfun` reposini va hozircha `codex/maxfun` branchini tanlang. GitHub kirishini Railway alohida so‘rashi mumkin. Faqat kerakli repoga ruxsat bering. Xarajat tasdiqlanmaguncha staged o‘zgarishlarni **Deploy** qilmang; avtomatik PR deploy kerak emas.
4. Veb xizmatining **Variables** bo‘limiga jadvaldagi kerakli sozlamalarni kiriting. Maxfiy qiymatlarni GitHub, skrinshot va chatga qo‘ymang.

| O‘zgaruvchi | Qiymat yoki vazifa |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Railway ichidagi Postgres reference |
| `PUBLIC_BASE_URL` | Hosting xizmatining haqiqiy `https://` manzili, oxirida slashsiz |
| `OWNER_USERNAME`, `OWNER_PASSWORD` | Dastlabki veb-admin uchun alohida login va kuchli parol; faqat Railway’da saqlanadi |
| `OWNER_TELEGRAM_ID` | Bitta faol egani Telegramga birinchi marta bog‘lash uchun. Qiymatni ommaga yozmang. |
| `BOT_TOKEN` | BotFather’dagi aynan MAXFUN uchun token; hozircha bo‘sh qoldirish mumkin |
| `TELEGRAM_WEBHOOK_SECRET` | Mustaqil, tasodifiy maxfiy qiymat. Telegram webhook va ilovada bir xil bo‘ladi |
| `TELEGRAM_REGISTER_WEBHOOK` | Faqat webhookni shu ilova ro‘yxatdan o‘tkazishi kerak bo‘lsa `1`. Bo‘sh yoki `0` bo‘lsa ro‘yxat o‘zgarmaydi |
| `STAFF_BOT_TOKEN` | Alohida MAXFUN Business botining ixtiyoriy tokeni; mijoz botining tokenini qayta ishlatmang. |
| `MAXFUN_STAFF_CHAT_ID` | Buyurtma xabarlari uchun ixtiyoriy yopiq guruh ID’si. Buning o‘zi jo‘natish vakolatini bermaydi. |
| `TELEGRAM_MARKETING_ENABLED` | Ega ruxsatidan so‘ng opt-in aksiyalar boshqaruvi uchun `1`; odatda o‘chiq. Marketing buyurtma xabarlaridan alohida. |
| `RECEIPT_STORAGE` | `database`: cheklar PostgreSQL ichida yopiq saqlanadi; bo‘sh: S3 sozlangan bo‘lsa ishlatiladi. |
| `RECEIPT_BUCKET`, `RECEIPT_REGION`, `RECEIPT_ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Cheklar uchun yopiq S3-mos saqlash. Faqat ulashga ruxsat berilgach kiriting |
| `CLICK_INSTRUCTIONS` | To‘lov tartibi tasdiqlangach kiriting. Ko‘rsatma va saqlash ikkalasi ham sozlangan bo‘lishi kerak. |
| `CLICK_REQUIRE_TELEGRAM` | `1` bo‘lsa CLICK buyurtmasi uchun Telegramga bog‘langan seans majburiy; namuna shuni tavsiya qiladi. |
| `MAXFUN_APK_URL`, `MAXFUN_APK_SIGNER_SHA256` | Ixtiyoriy mijoz sinov APK’i: GitHub’dagi aynan shu preview fayli va uning sertifikatining 64 belgili SHA-256 izi. Xodim APK’i bundan mustaqil. |
| `STORE_PUBLIC_ADDRESS`, `STORE_PUBLIC_COORDINATES`, `STORE_PHONE` | Faqat do‘konning e’lon qilishga ruxsat berilgan manzili, xarita nuqtasi va telefonini kiriting. |

**Eganing Telegram hisobi:** birinchi ega `OWNER_USERNAME` va `OWNER_PASSWORD` bilan yaratiladi. `OWNER_TELEGRAM_ID` bitta faol egani Telegramga bog‘laydi, lekin mavjud bog‘lanishni almashtirmaydi. Mijoz boti webhook yo‘li: `/api/v1/telegram/webhook`; alohida xodimlar boti: `/api/v1/telegram/staff/webhook`.

**Telegram holati:** `/api/v1/telegram/status` dagi `ready: true` bot hisobi tekshirilganini bildiradi; buyurtma ogohlantirishlari ishchisi webhookni avtomatik ro‘yxatga olishga bog‘liq emas. `webhook_registered` va `staff_webhook_registered` botlarning oxirgi ishga tushirish tekshiruvida webhook manzili mos kelganini bildiradi, xabar yetib borishi yoki webhook siri to‘g‘riligini emas. Mavjud webhook boshqa manzilga ulangan bo‘lsa ilova uni almashtirmaydi. Webhook bo‘lmasa Telegram’dan keladigan buyruqlar va Android ulash tasdig‘i ishlamaydi; haqiqiy webhookni faqat ega ruxsati bilan ulang.

Deploy va xarajatga rozilik berilgach, Railway’da `/ready` yashil holatga kelganini, migratsiyalar bajarilganini va egasi kira olishini tekshiring. Shundan keyin backend HTTPS manzilini GitHub’dagi Android workflow’ning `api_origin` qiymati sifatida ishlating. PR’ning sinov yig‘ilishi ataylab ishlamaydigan manzildan foydalanadi; uni do‘kon tarqatmasin.
