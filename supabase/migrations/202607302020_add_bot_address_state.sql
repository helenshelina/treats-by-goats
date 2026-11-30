-- Persists the client's in-progress "set delivery address" flow so it
-- survives across serverless instances/deploys instead of living only
-- in a module-level Map (which can silently reset between requests).
create table if not exists public.bot_address_state (
  chat_id text primary key,
  step text not null,
  city_ref text,
  city_name text,
  city_candidates jsonb,
  warehouse_candidates jsonb,
  updated_at timestamptz not null default now()
);
