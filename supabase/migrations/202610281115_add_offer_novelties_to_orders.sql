alter table orders
  add column if not exists offer_novelties boolean not null default false;
