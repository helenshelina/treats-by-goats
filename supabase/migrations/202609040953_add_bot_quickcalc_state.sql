-- Стан "швидкого розрахунку" (/порахувати) — продаж з рук без клієнта й
-- запису в orders, тому окрема таблиця, а не колонка на orders. Персистимо
-- в БД (а не в оперативці), той самий підхід, що й bot_weighin_state.
create table if not exists public.bot_quickcalc_state (
  chat_id text primary key,
  items jsonb not null default '[]'::jsonb,
  pending_product jsonb,
  updated_at timestamptz not null default now()
);

alter table public.bot_quickcalc_state enable row level security;
