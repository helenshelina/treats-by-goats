-- final_total and ttn already exist in the schema
-- only city_ref and warehouse_ref are new
alter table public.orders
  add column if not exists city_ref text,
  add column if not exists warehouse_ref text;
