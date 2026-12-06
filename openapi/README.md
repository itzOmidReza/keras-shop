# Keras Atelier OpenAPI Contract

این پوشه شامل قرارداد رسمی API بک‌اند (`openapi.json`) است که مستقیماً از FastAPI و مدل‌های Pydantic تولید می‌شود.

## بروزرسانی فایل OpenAPI پس از تغییرات بک‌اند

از ریشه پروژه دستور زیر را اجرا کنید:

```bash
PYTHONPATH=backend backend/venv/bin/python openapi/export.py
```

## تولید خودکار تایپ‌های TypeScript برای فرانت‌اند (Nuxt)

```bash
npx openapi-typescript openapi/openapi.json -o frontend/types/api.d.ts
```
