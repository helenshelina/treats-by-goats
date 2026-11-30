import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get('secret');

  if (!secret || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;

  if (!token || !siteUrl || !webhookSecret) {
    return NextResponse.json(
      { error: 'TELEGRAM_BOT_TOKEN, NEXT_PUBLIC_SITE_URL and TELEGRAM_WEBHOOK_SECRET must be set' },
      { status: 500 },
    );
  }

  const webhookUrl = `${siteUrl}/api/telegram/webhook`;

  const webhookRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: webhookSecret,
    }),
  });
  const webhookResult = await webhookRes.json();

  const clientCommandsRes = await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      commands: [
        { command: 'start', description: 'Підписатись на нагадування' },
        { command: 'order', description: 'Зробити замовлення 🧀' },
        { command: 'menu', description: 'Мій профіль і налаштування' },
        { command: 'help', description: 'Що вміє бот' },
      ],
      scope: { type: 'all_private_chats' },
    }),
  });
  const clientCommandsResult = await clientCommandsRes.json();

  const ownerCommandsRes = await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      commands: [
        { command: 'orders', description: 'Активні замовлення' },
        { command: 'shipping', description: 'Готові до відправки' },
        { command: 'neworder', description: 'Створити замовлення для клієнта' },
        { command: 'catalog', description: 'Каталог: ціни, новий товар' },
        { command: 'subscribers', description: 'Підписники на нагадування' },
        { command: 'calc', description: 'Швидкий розрахунок (продаж з рук)' },
      ],
      scope: {
        type: 'chat',
        chat_id: Number(ownerChatId),
      },
    }),
  });
  const ownerCommandsResult = await ownerCommandsRes.json();

  return NextResponse.json({
    webhookUrl,
    ownerChatId,
    webhookResult,
    clientCommandsResult,
    ownerCommandsResult,
  });
}
