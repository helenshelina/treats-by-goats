import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function getDb() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function kyivHourNow() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kiev',
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
}

function todayKyiv() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kiev',
  }).format(new Date()); // формат YYYY-MM-DD
}

function isAuthorized(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;
  const authHeader = request.headers.get('authorization');
  return authHeader === `Bearer ${cronSecret}`;
}

async function sendTelegramMessage(chatId: string, text: string, keyboard?: object) {
  const token = process.env.TELEGRAM_BOT_TOKEN!;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...(keyboard ? { reply_markup: keyboard } : {}),
    }),
  });
}

// Бот більше не пише клієнту сам — тільки нагадує власниці, кому сьогодні
// час написати особисто, з кнопками "написала" (просуває дату), "+тиждень"
// (снюз, без просування на повний цикл) і "вимкнути" (клієнт більше не
// зʼявиться в нагадуваннях, поки сам не підпишеться знову).
//
// Запускається раз на тиждень, у середу (vercel.json), бо відправки й
// доставки зазвичай у пт-сб — середа дає запас часу, щоб написати клієнту,
// порахувати замовлення і встигнути відправити. <= today (не =) все одно
// підхоплює тих, хто став "due" ще до середи, якщо раптом щось пропустили.
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Перевіряємо що зараз 10:00 за Києвом
  if (kyivHourNow() !== '10') {
    return NextResponse.json({ ok: true, skipped: 'Not 10:00 in Europe/Kiev' });
  }

  const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;
  if (!ownerChatId) {
    return NextResponse.json({ error: 'TELEGRAM_OWNER_CHAT_ID not set' }, { status: 500 });
  }

  const db = getDb();
  const today = todayKyiv();

  // <= сьогодні, а не =, — якщо власниця вчора не натиснула жодну кнопку,
  // дата так і лишилась у минулому, і людина має нагадуватись знову,
  // а не зникнути мовчки.
  const { data: subscribers, error } = await db
    .from('clients')
    .select('id, first_name, last_name, telegram_chat_id, telegram_username, phone, frequency_weeks, next_remind_at')
    .eq('subscribed', true)
    .lte('next_remind_at', today);

  if (error) {
    console.error('Failed to load subscribers:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!subscribers?.length) {
    return NextResponse.json({ ok: true, skipped: 'No subscribers due today' });
  }

  for (const sub of subscribers) {
    const name = [sub.first_name, sub.last_name].filter(Boolean).join(' ') || 'Клієнт';
    const freq = sub.frequency_weeks ? `раз на ${sub.frequency_weeks} тижні` : 'частота не вказана';
    const tgLink = sub.telegram_username
      ? `https://t.me/${sub.telegram_username}`
      : sub.telegram_chat_id
      ? `https://t.me/user?id=${sub.telegram_chat_id}`
      : null;

    const text = [
      `⏰ Час написати клієнту: <b>${name}</b>`,
      `📱 ${sub.phone || '—'}`,
      `🔁 ${freq}`,
    ].join('\n');

    await sendTelegramMessage(ownerChatId, text, {
      inline_keyboard: [
        ...(tgLink ? [[{ text: '✈️ Написати в Telegram', url: tgLink }]] : []),
        [
          { text: '✅ Написала', callback_data: `sub_written:${sub.id}` },
          { text: '📅 +1 тиждень', callback_data: `sub_snooze:${sub.id}` },
        ],
        [{ text: '⏸ Вимкнути нагадування', callback_data: `sub_pause:${sub.id}` }],
      ],
    });
  }

  return NextResponse.json({ ok: true, notified: subscribers.length });
}
