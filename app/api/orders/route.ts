import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import type { CartItem } from '@/types';
import { verifyTgRef } from '@/lib/tg-ref';
import { priceCart } from '@/lib/pricing';
import { deliveryLocationLine, type DeliveryType } from '@/lib/orders';
import { telegramApiUrl } from '@/lib/external-apis';

const ORDER_NUMBER_MAX_PER_MONTH = 999;

function getDb() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('380')) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith('80')) return `+3${digits}`;
  if (digits.length === 10 && digits.startsWith('0')) return `+38${digits}`;
  if (digits.length === 9) return `+380${digits}`;
  return `+${digits}`;
}


function normalizePhoneForViber(phone: string) {
  return phone.replace(/\D/g, '');
}

function getItemName(item: CartItem) {
  return item.product?.name?.trim() || 'Товар';
}

function buildItemsList(items: CartItem[]) {
  return items.map((item) => `• ${getItemName(item)} × ${item.quantity}`).join('\n');
}

async function notifyOwnerAboutNewOrder(params: {
  orderId: string;
  orderNumber: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  viberPhone: string | null;
  deliveryType: DeliveryType;
  deliveryAddress: string | null;
  cityName: string;
  warehouseText: string;
  comment: string | null;
  offerNovelties: boolean;
  total: number;
  items: CartItem[];
  telegramUsername?: string | null;
}) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;

  if (!botToken || !ownerChatId) {
    return;
  }

  const viberPhoneSource = params.viberPhone || params.phoneNumber;
  const viberDigits = normalizePhoneForViber(viberPhoneSource);
  const fullName = `${params.firstName} ${params.lastName}`.trim();
  const text = [
    `🧀 Нове замовлення #${params.orderNumber}`,
    '',
    `👤 ${fullName}`,
    `📱 Viber: ${viberPhoneSource}`,
    params.telegramUsername ? `✈️ Telegram: @${params.telegramUsername}` : null,
    '',
    '🧀 Склад:',
    buildItemsList(params.items),
    '',
    deliveryLocationLine({
      delivery_type: params.deliveryType,
      delivery_address: params.deliveryAddress,
      nova_poshta_city: params.cityName || null,
      nova_poshta_warehouse: params.warehouseText || null,
    }),
    `💰 Орієнтовно: ${Math.round(params.total)} грн`,
    params.comment ? `💬 Коментар: ${params.comment}` : null,
    params.offerNovelties ? '🆕 Хоче, щоб запропонували новинки' : null,
  ].filter(Boolean).join('\n');


  const inlineKeyboard = [
    ...(viberDigits ? [[{ text: `📱 Viber: ${viberPhoneSource}`, callback_data: `copy_phone:${params.orderId}` }]] : []),
    [
      { text: '✅ Написала', callback_data: `contacted:${params.orderId}` },
      { text: '❌ Скасувати', callback_data: `cancel:${params.orderId}` },
    ],
  ];

  const response = await fetch(telegramApiUrl(botToken, 'sendMessage'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: ownerChatId,
      text,
      reply_markup: {
        inline_keyboard: inlineKeyboard,
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    console.error('Failed to notify Telegram owner about order', body);
  }
}

function formatOrderNumber(month: number, sequence: number) {
  const monthPart = String(month).padStart(2, '0');
  const sequencePart = String(sequence).padStart(2, '0');
  return `${monthPart}${sequencePart}`;
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const body = await request.json();
    const {
      first_name,
      last_name,
      receiverName,
      phoneNumber,
      viber_phone,
      call_me,
      delivery_type,
      delivery_address,
      city,
      warehouse,
      city_name,
      city_ref,
      warehouse_description,
      warehouse_ref,
      warehouse_number,
      comment,
      offer_novelties,
      items,
      tg_ref,
    } = body as {
      first_name?: string;
      last_name?: string;
      receiverName?: string;
      phoneNumber: string;
      viber_phone?: string | null;
      call_me?: boolean;
      delivery_type?: DeliveryType;
      delivery_address?: string | null;
      city?: string;
      warehouse?: string;
      city_name?: string;
      city_ref?: string;
      warehouse_description?: string;
      warehouse_ref?: string;
      warehouse_number?: string;
      comment?: string | null;
      offer_novelties?: boolean;
      items: unknown[];
      total?: number;
      tg_ref?: string | null;
    };

    const normalizedFirstName = (first_name ?? '').trim();
    const normalizedLastName = (last_name ?? '').trim();
    const legacyReceiverName = (receiverName ?? '').trim();

    const fullName = normalizedFirstName && normalizedLastName
      ? `${normalizedFirstName} ${normalizedLastName}`
      : legacyReceiverName;

    const viberPhone = (viber_phone ?? '').trim() || null;
    const callMe = Boolean(call_me);
    const deliveryType: DeliveryType = delivery_type === 'address' ? 'address' : 'np';
    const deliveryAddress = (delivery_address ?? '').trim() || null;
    const normalizedComment = (comment ?? '').trim() || null;
    const offerNovelties = Boolean(offer_novelties);

    const cityName = city_name ?? city ?? '';
    const cityRef = city_ref ?? '';
    const warehouseDescription = warehouse_description ?? warehouse ?? '';
    const warehouseRef = warehouse_ref ?? '';
    const warehouseNumber = warehouse_number ?? '';
    const warehouseText = warehouseNumber
      ? `№ ${warehouseNumber} · ${warehouseDescription}`
      : warehouseDescription;

    const hasStructuredNovaPoshtaFields = Boolean(cityName && warehouseDescription && cityRef && warehouseRef);
    const hasLegacyNovaPoshtaFields = Boolean(city && warehouse);

    if (
      !fullName ||
      !phoneNumber ||
      (deliveryType === 'np' && !hasStructuredNovaPoshtaFields && !hasLegacyNovaPoshtaFields) ||
      (deliveryType === 'address' && !deliveryAddress) ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return NextResponse.json({ error: 'Недостатньо даних для замовлення' }, { status: 400 });
    }

    const productIds = items
      .map((item) => (item as { product?: { id?: unknown } })?.product?.id)
      .filter((id): id is string => typeof id === 'string');
    const { data: catalogRows, error: catalogError } = await db
      .from('catalog')
      .select('id, name, description, price, milk, unit, in_stock, image, type')
      .in('id', productIds.length ? productIds : ['00000000-0000-0000-0000-000000000000']);
    if (catalogError) {
      throw catalogError;
    }

    const cart = priceCart(items, catalogRows ?? []);
    if (!cart.ok) {
      return NextResponse.json({ error: cart.error }, { status: 400 });
    }

    const normalizedPhone = normalizePhone(phoneNumber);

    const { data: existingClient, error: clientLookupError } = await db
      .from('clients')
      .select('id, telegram_chat_id, telegram_username')
      .eq('phone', normalizedPhone)
      .maybeSingle();

    if (clientLookupError) {
      throw clientLookupError;
    }

    let clientId: string;

    
    // Та ж адреса, що йде в замовлення, — щоб наступного разу (з бота чи
    // адмінки) не питати її знову, як і для замовлень, створених там.
    // Адресна доставка — разова домовленість, у профіль клієнта не пишемо.
    const clientNpFields = deliveryType === 'np' ? {
      ...(cityName ? { nova_poshta_city: cityName } : {}),
      ...(warehouseText ? { nova_poshta_warehouse: warehouseText } : {}),
      ...(cityRef ? { city_ref: cityRef } : {}),
      ...(warehouseRef ? { warehouse_ref: warehouseRef } : {}),
    } : {};

    if (existingClient?.id) {
      clientId = existingClient.id;
      // Оновлюємо дані клієнта
      await db.from('clients').update({
        ...(normalizedFirstName ? { first_name: normalizedFirstName } : {}),
        ...(normalizedLastName ? { last_name: normalizedLastName } : {}),
        ...clientNpFields,
      }).eq('id', clientId);
    } else {
      const { data: newClient, error: clientCreateError } = await db
        .from('clients')
        .insert({
          first_name: normalizedFirstName || legacyReceiverName || 'Клієнт',
          last_name: normalizedLastName || null,
          phone: normalizedPhone,
          ...clientNpFields,
        })
        .select('id')
        .single();

      if (clientCreateError) {
        throw clientCreateError;
      }

      clientId = newClient.id;
    }

    const { data: order, error: orderCreateError } = await db
      .from('orders')
      .insert({
        client_id: clientId,
        items: cart.items,
        total: cart.total,
        estimated_total: cart.total,
        status: 'new',
        nova_poshta_city: deliveryType === 'np' ? cityName : null,
        nova_poshta_warehouse: deliveryType === 'np' ? warehouseText : null,
        delivery_type: deliveryType,
        delivery_address: deliveryType === 'address' ? deliveryAddress : null,
        comment: normalizedComment,
        offer_novelties: offerNovelties,
        phone_number: normalizedPhone,
        first_name: normalizedFirstName || null,
        last_name: normalizedLastName || null,
        viber_phone: viberPhone,
        call_me: callMe,
        city_ref: deliveryType === 'np' ? cityRef : null,
        warehouse_ref: deliveryType === 'np' ? warehouseRef : null,
      })
      .select('id, created_at')
      .single();

    if (orderCreateError) {
      throw orderCreateError;
    }

    const createdAt = new Date(order.created_at);
    const monthStart = new Date(createdAt.getFullYear(), createdAt.getMonth(), 1).toISOString();
    const nextMonthStart = new Date(createdAt.getFullYear(), createdAt.getMonth() + 1, 1).toISOString();

    const { count: ordersBeforeCount, error: ordersBeforeCountError } = await db
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', monthStart)
      .lt('created_at', nextMonthStart)
      .lt('created_at', order.created_at);

    if (ordersBeforeCountError) {
      throw ordersBeforeCountError;
    }

    const { count: sameTimestampUpToCurrentCount, error: sameTimestampCountError } = await db
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('created_at', order.created_at)
      .lte('id', order.id);

    if (sameTimestampCountError) {
      throw sameTimestampCountError;
    }

    const sequenceInMonth = (ordersBeforeCount ?? 0) + (sameTimestampUpToCurrentCount ?? 0);

    if (sequenceInMonth > ORDER_NUMBER_MAX_PER_MONTH) {
      return NextResponse.json(
        { error: 'Перевищено ліміт простих номерів замовлень за місяць (999)' },
        { status: 409 },
      );
    }

    const orderNumber = formatOrderNumber(createdAt.getMonth() + 1, sequenceInMonth);

    try {
      await notifyOwnerAboutNewOrder({
        orderId: order.id,
        orderNumber,
        firstName: normalizedFirstName,
        lastName: normalizedLastName,
        phoneNumber: normalizedPhone,
        viberPhone,
        deliveryType,
        deliveryAddress,
        cityName,
        warehouseText,
        comment: normalizedComment,
        offerNovelties,
        total: cart.total,
        items: cart.items,
        telegramUsername: existingClient?.telegram_username ?? null,
      });
    } catch (notificationError) {
      console.error('Failed to send new order notification', notificationError);
    }

    await db.from('orders').update({ order_number: orderNumber }).eq('id', order.id);

    const tgChatId = verifyTgRef(tg_ref);
    if (tgChatId) {
      const { data: subClient } = await db
        .from('clients')
        .select('frequency_weeks')
        .eq('telegram_chat_id', tgChatId)
        .maybeSingle();

      if (subClient?.frequency_weeks) {
        const nextRemind = new Date();
        nextRemind.setDate(nextRemind.getDate() + subClient.frequency_weeks * 7);
        await db.from('clients').update({
          last_order_ref: 'bot',
          next_remind_at: nextRemind.toISOString().split('T')[0],
        }).eq('telegram_chat_id', tgChatId);
      } else {
        await db.from('clients').update({
          last_order_ref: 'bot',
        }).eq('telegram_chat_id', tgChatId);
      }
    }


    return NextResponse.json({ orderId: order.id, orderNumber });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected error' },
      { status: 500 },
    );
  }
}
