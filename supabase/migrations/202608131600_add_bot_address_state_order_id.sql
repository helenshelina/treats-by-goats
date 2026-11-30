-- Дозволяє тому ж адресному флоу (bot_address_state) збирати адресу для
-- конкретного замовлення (власниця заповнює бракуючі дані під час генерації
-- ТТН), а не тільки для профілю клієнта.
alter table public.bot_address_state add column if not exists order_id uuid references public.orders(id);
