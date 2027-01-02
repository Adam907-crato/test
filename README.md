# محاسب (mohaseb)

## تعليمات للذكاء الاصطناعي
الملفات دي هي الكود الفعلي للأداة. **ما تعيدش كتابتها وما تغيرش فيها حاجة** غير المطلوب. كلمني بالمصري واديني خطوة خطوة (أنا مش مبرمج وبستخدم تابلت).

## الملفات
- `index.html` الأداة كلها في ملف واحد (React + Tailwind + Supabase من CDN، من غير build). هو الملف الوحيد اللي بيتفتح في المتصفح.
- `sw.js` ملف الأوفلاين (Service Worker).
- `supabase/schema.sql` الجداول والدوال والـ triggers وسياسات RLS والباقات. يتشغّل مرة واحدة على مشروع Supabase جديد فاضي.
- `supabase/security-fix.sql` يتشغّل مرة واحدة بعد `schema.sql` (أو على قاعدة بيانات شغالة) بيشيل صلاحيات زيادة عن اللزوم.
- `supabase/functions/` دوال السيرفر (Edge Functions): `admin-api`، `billing-api`، `account-api`، `team-api`، `support-api`، `stats-api`، `orders-webhook`، `orders-webhook-alt`.
- `SPEC.md` وصف الأداة وقواعد الحساب للمرجع. `llms.txt` نبذة للبحث.

## التشغيل (على مشروع Supabase جديد فاضي، مش المشروع الأصلي)
1. اعمل مشروع Supabase جديد، وشغّل `supabase/schema.sql` كله في SQL Editor، وبعده شغّل `supabase/security-fix.sql`.
2. انشر الدوال بنفس أسمائها. تقدر تقفل Verify JWT لكل الدوال، لأن كل الدوال بتتحقق من المستخدم بنفسها من هيدر Authorization.
3. ضيف Secret اسمه `ADMIN_EMAILS` (إيميل صاحب الأداة). و`ANTHROPIC_API_KEY` اختياري لشات الدعم الذكي.
4. في `index.html` بدّل رابط Supabase والمفتاح العام (publishable) بقيم المشروع الجديد. المفتاح السري (service_role) ما يتكتبش في `index.html` أبدًا.
5. ارفع `index.html` و `sw.js` والأيقونات (`favicon.svg`، `favicon-32.png`، `favicon-192.png`، `apple-touch-icon.png`) على أي استضافة ثابتة (GitHub Pages مثلًا) في نفس الفولدر.
6. Authentication: اضبط Site URL و Redirect URLs على رابط النسخة، واضبط SMTP وقوالب الإيميل.
7. غيّر الدومين mohaseb-eg.com في `index.html` و `llms.txt` لو النسخة على رابط تاني.
8. جرّب: تسجيل حساب، تجربة مجانية، منتج، أوردر، وحساب تاني ما يشوفش بيانات الأول.

## ربط المتجر (Webhook)
- `orders-webhook`: تبعت التوكن في الرابط `?t=<التوكن>` أو في هيدر `Authorization: Bearer <التوكن>` (أو `x-webhook-token`).
- `orders-webhook-alt`: نفس الحاجة، وبتقبل أشكال بيانات أكتر من المتاجر.
- على المشروع المنشور، اتأكد إن دالة واحدة بس من الاتنين هي المستخدمة عشان ما يحصلش تعارض.

مش موجود في الملفات: أي بيانات عملاء، أو مفاتيح سرية، أو وسائل الدفع (تتضاف من لوحة الأدمن).
