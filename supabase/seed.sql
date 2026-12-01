-- Test data for local development and CI. Applied by `supabase db reset`.
--
-- Catalog items are the shop's public product list (shown on the website).
-- Clients and orders are FICTIONAL: never put real customer data here.
-- Fixed UUIDs so tests can reference records directly.

-- ─── Catalog ──────────────────────────────────────────────────────────────────
-- Covers: goat / cow / no milk (sets), in stock and out of stock,
-- with and without image, typed and untyped items.

insert into public.catalog (id, name, description, price, milk, unit, in_stock, image, type, weight) values
  ('00000000-0000-4000-a000-000000000001', 'Бринза по-карпатськи', 'Класична розсільна бринза з козиного молока.', 160, 'goat', 'шматочок ~200г', true,  '/cheese/brynza-koza-v3.webp',        'Солений', 200),
  ('00000000-0000-4000-a000-000000000002', 'Робіола',              'Ніжний вершковий сир з козиного молока, італійський стиль.', 160, 'goat', 'шматочок ~200г', true,  '/cheese/robiola-koza.webp',          'Свіжий',  200),
  ('00000000-0000-4000-a000-000000000003', 'Кавовий',              'Ніжний сир в меленій каві', 200, 'goat', 'шматочок ~200г', true,  '/cheese/kavovyi-koza.webp',          null,      200),
  ('00000000-0000-4000-a000-000000000004', 'М''який',              'Ніжний свіжий сир з козиного молока.', 160, 'goat', 'шматочок ~200г', false, '/cheese/myakyi-koza.webp',           'Свіжий',  200),
  ('00000000-0000-4000-a000-000000000005', 'Халумі з м''ятою',     'Пружний сир з м''ятою з коров''ячого молока.', 160, 'cow',  'шматочок ~200г', true,  '/cheese/halumi-korova.webp',         'Для гриля', 200),
  ('00000000-0000-4000-a000-000000000006', 'Альпійський',          'Витриманий твердий сир в альпійському стилі.', 160, 'cow',  'шматочок ~200г', true,  '/cheese/alpiyskyi-korova.webp',      'Твердий', 200),
  ('00000000-0000-4000-a000-000000000007', 'Молоко',               'Свіже коров''яче молоко. Розлив по 1л.', 40, 'cow', '1л', false, null, 'Молоко', 1000),
  ('00000000-0000-4000-a000-000000000008', 'Малий набір',          'Дегустаційний набір: 3-4 види сиру на пробу.', 400, null, 'набір ~500г', true, '/cheese/nabir.webp', 'Дегустаційний набір', 500),
  ('00000000-0000-4000-a000-000000000009', 'Великий набір',        'Великий дегустаційний набір.', 800, null, 'набір ~1кг', true, '/cheese/nabir.webp', 'Дегустаційний набір', 1000);

-- ─── Clients (fictional) ──────────────────────────────────────────────────────

insert into public.clients (id, first_name, last_name, phone, telegram_chat_id, telegram_username, subscribed, frequency_weeks, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref) values
  ('00000000-0000-4000-b000-000000000001', 'Тестова', 'Клієнтка', '+380500000001', '100000001', 'test_client_one', true, 2, 'Київ', 'Відділення №1', 'test-city-ref-kyiv', 'test-warehouse-ref-1'),
  ('00000000-0000-4000-b000-000000000002', 'Тест',    'Покупець', '+380500000002', null,        null,              false, null, null, null, null, null);

-- ─── Orders (fictional) ───────────────────────────────────────────────────────

insert into public.orders (id, client_id, order_number, status, first_name, last_name, phone_number, delivery_type, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref, items, total, estimated_total) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001', 'T-0001', 'new', 'Тестова', 'Клієнтка', '+380500000001', 'np', 'Київ', 'Відділення №1', 'test-city-ref-kyiv', 'test-warehouse-ref-1',
   -- same shape as orders from the website cart: { product: {...}, quantity }
   '[{"product": {"id": "00000000-0000-4000-a000-000000000001", "name": "Бринза по-карпатськи", "price": 160, "milk": "goat", "unit": "шматочок ~200г"}, "quantity": 1}]'::jsonb, 160, 160);
