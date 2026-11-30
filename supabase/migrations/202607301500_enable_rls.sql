alter table public.clients enable row level security;
alter table public.orders enable row level security;
alter table public.catalog enable row level security;
alter table public.bot_subscribers enable row level security;
alter table public.bot_relay_messages enable row level security;

-- Catalog is the public product list shown on the site; safe to expose read-only.
create policy "Public can read catalog"
  on public.catalog
  for select
  using (true);

-- No policies on clients / orders / bot_subscribers / bot_relay_messages:
-- all access to these goes through server code using the service-role key,
-- which bypasses RLS. The anon/public key gets zero access to them.
