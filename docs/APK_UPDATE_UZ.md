# Android yangilanishlari

MAXFUN 1.0.5 (Android build 6) ilova ochilganda va unga qaytilganda yangi APKni tekshiradi. Faqat joriy builddan yuqori versiya bo‘lsa, ekranning o‘rtasida **Yangilash** va **Keyinroq** chiqadi. Yangilash yuklama havolasini tashqi brauzerda ochadi. Android o‘rnatishni o‘zi tasdiqlatadi; o‘rnatishdan so‘ng **Ochish**ni bosing. Ilova o‘zini yashirin o‘rnatmaydi va foydalanuvchi ruxsatisiz qayta ishga tushmaydi. Internetsiz va yangilanish topilmasa katalog ishlashda davom etadi.

## Chiqarish tartibi

1. Android `versionCode`ni oshiring va `versionName`ni moslang. Hozirgi `1.0.x` ketma-ketligida Android kodi `x + 1` (misol: 1.0.5 → 6); boshqa versiya sxemasiga o‘tishda bu qoidani server va ilovada birga yangilang.
2. `apk/maxfun-preview` workflow GitHub’da `maxfun-android-preview-<commit>` relizini, APK va unga tegishli `-cert.sha256` faylini tayyorlaydi. Ikkinchi fayl APKning o‘zi emas, uning imzolash sertifikati SHA-256 izi. Reliz ishlab turganini va APK ommaga to‘g‘ridan-to‘g‘ri yuklanishini tekshiring.
3. Railway’dagi `MAXFUN_APK_URL`ga aynan shu GitHub relizidagi APK havolasini, `MAXFUN_APK_SIGNER_SHA256`ga esa aynan shu relizdagi sertifikat faylining 64 belgili tarkibini birga yozing. Eski imzo izini yangi URL bilan qoldirmang. Bot va Android bir xil yuklama havolasidan foydalanadi.
4. Sinov telefonda oldingi buildni ochib tekshiring: yangi versiya oynasi, **Yangilash**, Android o‘rnatish tasdig‘i va **Ochish**. Sayt va Telegram Mini App APK yangilanishiga muhtoj emas.

## Imzo va qayta o‘rnatish

Android faqat bir xil paket ID (`uz.maxfun.market`) va mos imzoga ega yuqoriroq buildni ustidan yangilaydi. Hozirgi GitHub Actions APKsi **sinov debug** build: vaqtincha yaratilgan imzo har bir buildning avvalgisiga mos bo‘lishini kafolatlamaydi. Mos kelmasa Android o‘rnatishni rad etadi. Faqat sinov APKni qayta o‘rnatish kerak bo‘lishi mumkin; o‘chirish telefondagi seans va savatni ham o‘chiradi.

Keyingi barqaror relizlar uchun egaga tegishli, doimiy Android release keystore ishlating: keystore va parollar GitHub’ning yopiq, faqat ishonchli reliz branchiga ochiq **Environment Secrets** joyida bo‘lishi kerak. Ularni Git, Telegram, loglar, public artefaktlar yoki `MAXFUN_APK_SIGNER_SHA256`ga qo‘ymang. Har relizda bir xil kalit bilan imzolashni va zaxira nusxaning xavfsiz saqlanishini tekshiring. Debug kalitidan yangi doimiy kalitga birinchi o‘tishda avvalgi test APK uchun bir martalik qayta o‘rnatish zarur bo‘lishi mumkin. Mazkur workflow hali doimiy release kalitidan foydalanmaydi.
