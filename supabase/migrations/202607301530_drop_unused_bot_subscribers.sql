-- Unused leftover from an early schema plan; subscription state now lives
-- on public.clients (telegram_chat_id, subscribed, frequency_weeks, next_remind_at).
drop table if exists public.bot_subscribers;
