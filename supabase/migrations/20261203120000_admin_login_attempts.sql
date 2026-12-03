-- Failed admin login attempts, used to rate-limit /api/admin/login per IP.
-- Only server code (service role) reads and writes it; RLS is on with no policies.

create table public.admin_login_attempts (
  id           bigint generated always as identity primary key,
  ip           text not null,
  attempted_at timestamptz not null default now()
);

create index admin_login_attempts_ip_attempted_at_idx
  on public.admin_login_attempts (ip, attempted_at);

alter table public.admin_login_attempts enable row level security;
