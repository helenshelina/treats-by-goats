create table if not exists public.bot_relay_messages (
  id uuid primary key default gen_random_uuid(),
  telegram_message_id bigint not null,
  client_chat_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists bot_relay_messages_telegram_message_id_idx
  on public.bot_relay_messages (telegram_message_id);
