# مدونة أنير

مدونة شخصية عربية (RTL) مبنية بـ Node.js من غير أي مكتبة خارجية: مقالات في ملفات Markdown، صفحات بتتولد على السيرفر، بحث وتصنيفات ووسوم، وخلاصة RSS.

Arabic personal blog: zero dependencies, server-rendered, content as Markdown files.

## التشغيل محلياً

```bash
node server.js          # http://localhost:3000
npm test                # اختبارات الصفحات والبحث والتصنيفات
```

## إضافة مقال

ملف واحد في `content/posts/`:

```markdown
---
title: عنوان المقال
date: 2026-12-22
category: تطبيقات
tags: [أندرويد, بناء]
excerpt: سطرين بيظهروا في الكارت ونتايج البحث.
cover: /img/covers/welcome.svg
featured: true
---

نص المقال بـ Markdown: عناوين، اقتباسات، قوائم، أكواد، صور.
```

اسم الملف هو الرابط: `content/posts/build-apk-from-phone.md` → `/post/build-apk-from-phone`. `featured: true` بيخلي المقال يظهر في المكان الكبير فوق.

## الصفحات

| الرابط | الصفحة |
| --- | --- |
| `/` | الرئيسية: المقال المميز + كل المقالات |
| `/post/<slug>` | صفحة المقال مع السابق والتالي |
| `/category/<اسم>` | تصنيف |
| `/tag/<اسم>` | وسم |
| `/categories` | كل التصنيفات والوسوم |
| `/search?q=` | بحث في العناوين والملخصات والنصوص |
| `/about` | صفحة عنّي |
| `/feed.xml` | RSS |
| `/sitemap.xml` · `/robots.txt` | خرايط وفهارس |

## الهيكل

```
server.js        سيرفر HTTP صغير: توجيه، gzip، ملفات ثابتة
lib/markdown.js  محول Markdown (عناوين، اقتباسات، أكواد، قوائم، روابط)
lib/posts.js     قراءة المقالات، التصنيفات، الوسوم، البحث
lib/render.js    قوالب الصفحات، meta tags، JSON-LD، RSS
content/         المقالات وصفحة عنّي
public/          CSS وJS والأيقونات وأغلفة المقالات
```

## تطبيق الدردشة القديم

موقع «غريبان» (دردشة مجهولة) اللي كان شغال على نفس الرابط محفوظ بالكامل على فرع `chat-app` في نفس المستودع. الرابط ده بقى للمدونة.
