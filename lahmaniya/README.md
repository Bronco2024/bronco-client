# لحمانيا

تطبيق موبايل (ويب) لطلب **لحمانيات** و**مرتديلا** مع توصيل لباب البيت.

هذا مشروع **منفصل تماماً** عن Petzo (`petzo.co.il`):
- حزمة `package.json` خاصة، وVite، وبناء `dist/` لحالو
- ما بيستخدم Firebase / Netlify Functions تبع Petzo
- لازم يننشر على **موقع Netlify منفصل** (مش نفس دومين Petzo)

## التشغيل المحلي

```bash
cd lahmaniya
npm install
npm run dev
```

افتح الرابط على الموبايل أو من أدوات المطوّر بوضع الهاتف.

## الميزات

- قائمة لحمانيات ومرتديلا وباقات
- اختيار الكمية والسلة
- اختيار يوم التوصيل + عنوان البيت
- تأكيد الطلب (محلياً في المتصفح — MVP بدون باكند)

## البناء

```bash
cd lahmaniya
npm run build
```

الناتج في `lahmaniya/dist/`.

## النشر (منفصل عن Petzo)

1. أنشئ **موقع جديد** في Netlify (لا تستخدم موقع Petzo).
2. اربط نفس الريبو إن لزم، وعيّن:
   - **Base directory:** `lahmaniya`
   - **Build command:** `npm run build` (من `netlify.toml`)
   - **Publish directory:** `dist`
3. اربط دومين خاص بلحمانيا (مش `petzo.co.il`).

تغييرات لحمانيا وحدها **ما بتعيد نشر** Petzo (مُعدّ في `netlify.toml` للجذر).
