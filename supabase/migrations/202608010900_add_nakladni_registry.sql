-- Реєстр видаткових накладних — джерело для експорту в Excel для бухгалтерії
-- та основа для звітів по продажах.
create table if not exists public.nakladni (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id),
  number text not null unique,
  document_date date not null,
  client_name text not null,
  total_amount numeric not null,
  items jsonb not null,
  pdf_url text,
  created_at timestamptz not null default now()
);

create index if not exists nakladni_document_date_idx on public.nakladni (document_date);

alter table public.nakladni enable row level security;
