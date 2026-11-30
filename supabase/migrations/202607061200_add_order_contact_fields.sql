alter table public.orders
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists viber_phone text,
  add column if not exists call_me boolean not null default false;
