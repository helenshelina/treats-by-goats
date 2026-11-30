# Marta Shop — Copilot Instructions

## Проєкт
Інтернет-магазин артизанських сирів невеликої сироварні в Україні. Продукція з козиного та коров'ячого молока власного господарства.

## Стек
- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS v4
- **База даних:** Supabase (PostgreSQL)
- **Хостинг:** Vercel
- **Оплата:** ручна (без еквайрингу)
- **Доставка:** Нова Пошта (API інтеграція)
- **Сповіщення:** Telegram Bot API

## Структура бази даних (Supabase)

### catalog
- id (uuid, pk)
- name (text)
- description (text)
- price (numeric) — орієнтовна ціна за шматочок/одиницю
- category (text) — 'cow' або 'goat'
- unit (text) — 'шматочок ~250г', '1л', '0.5кг' тощо
- in_stock (boolean)
- image (text) — url фото

### orders
- id (uuid, pk)
- created_at (timestamptz)
- client_id (uuid, fk → clients)
- items (jsonb) — масив товарів з кількістю
- total (numeric) — орієнтовна сума при замовленні
- estimated_total (numeric) — розрахункова сума
- final_total (numeric) — фактична після зважування
- extra_payment (numeric) — доплата (final_total - total)
- status (text) — 'new', 'confirmed', 'packed', 'shipped', 'delivered'
- nova_poshta_city (text)
- nova_poshta_warehouse (text)
- ttn (text) — номер ТТН Нової Пошти
- phone_number (text)
- receiver_name (text)

### clients
- id (uuid, pk)
- name (text)
- phone (text)
- email (text)
- created_at (timestamptz)

### bot_subscribers
- chat_id (text, pk)
- name (text)
- subscribed_at (timestamptz)

## Структура сайту

### Клієнтська частина
- `/` — головна (редірект на /catalog або лендінг)
- `/catalog` — каталог з двома секціями:
  - "Гостинець від Марти" (category = 'cow')
  - "Гостинець від Феї і компанії" (category = 'goat')
- `/cart` — кошик
- `/checkout` — оформлення замовлення
- `/order/[id]` — підтвердження замовлення

### Адмін панель (пізніше)
- `/admin` — список замовлень
- `/admin/orders/[id]` — деталі замовлення, зважування, генерація ТТН

## Ключові бізнес-правила

1. **Ціноутворення:** Ціна на сайті орієнтовна (шматочки різного розміру). Фінальна ціна уточнюється після зважування. Клієнт може доплатити різницю.

2. **Дві категорії товарів:**
   - Коров'яче (`cow`) — бренд "Гостинець від Марти"
   - Козине (`goat`) — бренд "Гостинець від Феї і компанії"

3. **Відправка:** середа і субота через Нову Пошту

4. **Кошик:** зберігається в localStorage, не потребує авторизації

5. **Замовлення:** клієнт заповнює ім'я, телефон, місто і відділення НП — без реєстрації

6. **Telegram сповіщення:** при новому замовленні власниця отримує повідомлення в Telegram з кнопками підтвердження

## Telegram Bot
- Бот: @marta_syrovarnya_bot
- При новому замовленні — inline кнопки: ✅ Підтвердити / ❌ Скасувати
- Клієнти можуть підписатися на оновлення через бота

## Нова Пошта API
- Автодоповнення міста і відділення при оформленні замовлення
- Генерація ТТН після підтвердження замовлення (в адмінці)

## Стиль коду
- TypeScript скрізь, без `any`
- Async/await, без .then()
- Компоненти в `components/`, типи в `types/`, утиліти в `lib/`
- Tailwind v4 для стилів — без tailwind.config.ts (не потрібен у v4)
- Server Components де можливо, Client Components тільки де потрібна інтерактивність ('use client')
- Supabase клієнт імпортувати з `@/lib/supabase`

## Змінні середовища
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY
- TELEGRAM_BOT_TOKEN (додати пізніше)
- NOVA_POSHTA_API_KEY (додати пізніше)
