# 🌙 غريبان — Ghariban Chat

موقع دردشة عربي مجهول: غريبان ومحادثة واحدة. دوس «ابدأ» وهتتوصل عشوائياً بشخص غريب، من غير حساب ولا اسم ولا صورة.

Anonymous one-on-one stranger chat (Arabic RTL). Press start and you're matched at random with another visitor. No account, no profile, text only. The live session lives in server memory (a restart ends it), while your own copy of every conversation is kept in your browser only.

## المميزات / Features

- مطابقة عشوائية فورية بين زائرين / Random 1:1 matchmaking
- من غير تسجيل دخول / No sign-up
- زر «التالي» للتخطي، وإبلاغ وحظر يمنع إعادة المطابقة / Skip, report & block (no rematch)
- مؤشر «بيكتب…» وعدّاد متصلين ومنتظرين / Typing indicator, online/waiting counts
- ألعاب جوه المحادثة: إكس أو، حجر ورقة مقص، لو خيّروك / In-chat games: tic-tac-toe, rock-paper-scissors, would-you-rather
- حجب تلقائي لأرقام الهواتف والروابط + حد لمعدل الإرسال / Phone/URL masking + rate limit
- قايمة محادثات محفوظة على جهازك، ورد على رسالة، وريأكشن، وعلامات تسليم وقراءة، ومؤشر بيكتب، وحالة متصل / Local chats list, replies, reactions, delivery and read marks, typing and presence
- تبادل حساب بموافقة الطرفين، وطلب صداقة بيفضل ٧ أيام / Contact exchange with consent, friend requests kept 7 days
- تأكيد ١٨+ قبل الدخول / 18+ gate
- صفر مكتبات خارجية — Node.js بس / Zero dependencies, plain Node.js

## التشغيل محلياً / Run locally

```bash
node server.js
# افتح http://localhost:3000
```

أو بـ npm:

```bash
npm start
npm test   # اختبار عميلين: مطابقة + رسايل + لعبة
```

غيّر البورت بمتغير البيئة `PORT`:

```bash
PORT=8080 node server.js
```

## النشر / Deploy

أي استضافة بتشغّل Node تنفع (Render / Railway / Fly.io / VPS):

- **Render / Railway:** اربط الريبو، أمر التشغيل `npm start`، والبورت بييجي من `PORT` تلقائياً.
- **Docker:**

```bash
docker build -t ghariban-chat .
docker run -p 3000:3000 ghariban-chat
```

> ملحوظة: المطابقة بتشتغل بين اللي فاتحين نفس الموقع في نفس الوقت، فكل ما ناس أكتر دخلت، لقيت غريب أسرع. الجلسات والرسايل في ذاكرة السيرفر بس، فإعادة التشغيل بتنهي كل المحادثات — وده مقصود للخصوصية. لو هتكبّر المشروع لعدة سيرفرات هتحتاج Redis للمطابقة المشتركة.

## الهيكل / Structure

```
server.js          # السيرفر كله: مطابقة + رسايل + ألعاب (polling API)
public/index.html  # الواجهة العربية RTL
test.js            # اختبار دخان بعميلين
Dockerfile
```

## الأمان / Safety

- للبالغين فقط (١٨+)، ونص بس — مفيش صور ولا ملفات.
- أرقام الهواتف والروابط بتتحجب قبل ما توصل للطرف التاني.
- الإبلاغ بيحظر الطرفين من مقابلة بعض تاني في نفس الجلسة.
- متشاركش معلومات شخصية مع الغرباء.

## الترخيص / License

MIT
