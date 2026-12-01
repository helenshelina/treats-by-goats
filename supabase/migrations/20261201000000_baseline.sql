-- Baseline schema of the production database as of 2026-12-01.
--
-- Replaces the earlier incremental migrations: they did not include the
-- initial tables (catalog, clients, orders), so the schema could not be
-- rebuilt from scratch. Generated from the production catalog
-- (pg_attribute / pg_constraint / pg_indexes / pg_policies), schema only,
-- no data. See docs/decisions/0004-baseline-migration.md.

-- ─── Catalog ──────────────────────────────────────────────────────────────────

create table public.catalog (
  id          uuid primary key default gen_random_uuid(),
  name        text,
  description text,
  price       numeric,
  milk        text,
  unit        text,
  in_stock    boolean default true,
  image       text,
  type        text,
  ingredients text,
  weight      integer
);

-- ─── Clients ──────────────────────────────────────────────────────────────────

create table public.clients (
  id                    uuid primary key default gen_random_uuid(),
  first_name            text,
  last_name             text,
  phone                 text,
  email                 text,
  created_at            timestamptz default now(),
  telegram_chat_id      text,
  telegram_username     text,
  frequency_weeks       smallint,
  next_remind_at        date,
  subscribed            boolean default false,
  last_order_ref        text,
  np_counterparty_ref   text,
  np_contact_ref        text,
  nova_poshta_city      text,
  nova_poshta_warehouse text,
  city_ref              text,
  warehouse_ref         text
);

-- ─── Orders ───────────────────────────────────────────────────────────────────

create table public.orders (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz default now(),
  client_id             uuid references public.clients (id),
  order_number          text,
  status                text default 'new',
  items                 jsonb,
  total                 numeric,
  estimated_total       numeric,
  final_total           numeric,
  first_name            text,
  last_name             text,
  phone_number          text,
  viber_phone           text,
  call_me               boolean not null default false,
  delivery_type         text not null default 'np'
                          constraint orders_delivery_type_check check (delivery_type in ('np', 'address')),
  delivery_address      text,
  nova_poshta_city      text,
  nova_poshta_warehouse text,
  city_ref              text,
  warehouse_ref         text,
  ttn                   text,
  nakladna_number       text,
  set_size              text,
  comment               text,
  offer_novelties       boolean not null default false,
  bot_waiting_action    text,
  bot_weighin_state     jsonb
);

-- ─── Nakladni (invoice registry) ──────────────────────────────────────────────

create table public.nakladni (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid references public.orders (id),
  number        text not null unique,
  document_date date not null,
  client_name   text not null,
  total_amount  numeric not null,
  items         jsonb not null,
  pdf_url       text,
  created_at    timestamptz not null default now()
);

create index nakladni_document_date_idx on public.nakladni (document_date);

-- ─── Bot dialog state ─────────────────────────────────────────────────────────

create table public.bot_relay_messages (
  id                  uuid primary key default gen_random_uuid(),
  telegram_message_id bigint not null,
  client_chat_id      text not null,
  created_at          timestamptz not null default now()
);

create index bot_relay_messages_telegram_message_id_idx
  on public.bot_relay_messages (telegram_message_id);

create table public.bot_address_state (
  chat_id              text primary key,
  step                 text not null,
  city_ref             text,
  city_name            text,
  city_candidates      jsonb,
  warehouse_candidates jsonb,
  order_id             uuid references public.orders (id),
  updated_at           timestamptz not null default now()
);

create table public.bot_quickcalc_state (
  chat_id         text primary key,
  items           jsonb not null default '[]'::jsonb,
  pending_product jsonb,
  updated_at      timestamptz not null default now()
);

-- ─── Row Level Security ───────────────────────────────────────────────────────
-- RLS is on for every table. The only policy lets anyone read the catalog;
-- everything else is reachable only with the service role key (server code).

alter table public.catalog             enable row level security;
alter table public.clients             enable row level security;
alter table public.orders              enable row level security;
alter table public.nakladni            enable row level security;
alter table public.bot_relay_messages  enable row level security;
alter table public.bot_address_state   enable row level security;
alter table public.bot_quickcalc_state enable row level security;

create policy "Public can read catalog"
  on public.catalog
  for select
  using (true);
