alter table orders
  add column if not exists comment text,
  add column if not exists delivery_type text not null default 'np' check (delivery_type in ('np', 'address')),
  add column if not exists delivery_address text;
