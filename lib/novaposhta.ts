import { createClient } from '@supabase/supabase-js';
import { novaPoshtaApiUrl } from '@/lib/external-apis';

// Створення ТТН у Новій Пошті. Викликається напряму з lib/ttn.ts (бот і
// /admin), а не через публічний HTTP-роут: раніше /api/novaposhta/ttn був
// відкритий для всіх і створював реальні відправлення від імені ферми (#8).
// Тут свідомо немає логування тіла запиту — у ньому персональні дані клієнта.

export type CreateTtnInput = {
  firstName: string;
  lastName: string;
  phone: string;
  cityRef: string;
  warehouseRef: string;
  finalAmount: number;
  weightKg?: number | string;
};

type NovaPoshtaResponse<T> = {
  success?: boolean;
  data?: T[];
  errors?: string[];
};

function normalizePhone(raw: string): { digits: string; phoneNumber: string } {
  const digits = raw.replace(/\D/g, '');
  const phoneNumber = digits.length === 10 && digits.startsWith('0')
    ? `380${digits.slice(1)}`
    : digits;
  return { digits, phoneNumber };
}

export async function createNovaPoshtaTtn(input: CreateTtnInput): Promise<string> {
  const apiKey = process.env.NP_API_KEY;
  if (!apiKey) {
    throw new Error('NP_API_KEY не налаштовано');
  }

  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const { digits, phoneNumber } = normalizePhone(input.phone.trim());
  const cityRef = input.cityRef.trim();
  const warehouseRef = input.warehouseRef.trim();
  const finalAmount = Number(input.finalAmount);
  const defaultWeight = Number(process.env.DEFAULT_PARCEL_WEIGHT);
  const parcelWeight = input.weightKg
    ? Number(input.weightKg)
    : Number.isFinite(defaultWeight) ? defaultWeight : 1.5;

  if (!firstName || !lastName || !phoneNumber || !cityRef || !warehouseRef || !Number.isFinite(finalAmount) || finalAmount <= 0) {
    throw new Error('Недостатньо даних для створення ТТН');
  }
  if (!Number.isFinite(parcelWeight) || parcelWeight <= 0) {
    throw new Error('Некоректна вага посилки');
  }

  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  // Крок 1 — знайти або створити отримувача

  let recipientRef: string;
  let contactRecipientRef: string;

  // Шукаємо клієнта по цифрах телефону
  const { data: existingClient } = await db
    .from('clients')
    .select('id, np_counterparty_ref, np_contact_ref')
    .or(`phone.ilike.%${digits.slice(-9)},phone.ilike.%${phoneNumber}`)
    .maybeSingle();

  if (existingClient?.np_counterparty_ref && existingClient?.np_contact_ref) {
    // Використовуємо збережені ref
    recipientRef = existingClient.np_counterparty_ref;
    contactRecipientRef = existingClient.np_contact_ref;
  } else {
    // Створюємо нового отримувача в НП
    const recipientRes = await fetch(novaPoshtaApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey,
        modelName: 'Counterparty',
        calledMethod: 'save',
        methodProperties: {
          FirstName: firstName,
          LastName: lastName,
          Phone: phoneNumber,
          Email: '',
          CounterpartyType: 'PrivatePerson',
          CounterpartyProperty: 'Recipient',
        },
      }),
      cache: 'no-store',
    });

    const recipientPayload = await recipientRes.json() as {
      success: boolean;
      data: Array<{ Ref: string; ContactPerson: { data: Array<{ Ref: string }> } }>;
      errors: string[];
    };

    if (!recipientPayload.success || !recipientPayload.data?.[0]) {
      throw new Error(`Failed to create recipient: ${recipientPayload.errors?.[0]}`);
    }

    recipientRef = recipientPayload.data[0].Ref;
    contactRecipientRef = recipientPayload.data[0].ContactPerson?.data?.[0]?.Ref;

    if (!contactRecipientRef) {
      throw new Error('Failed to get contact recipient ref');
    }

    // Зберегти ref в БД якщо клієнт знайдений
    if (existingClient?.id) {
      await db.from('clients').update({
        np_counterparty_ref: recipientRef,
        np_contact_ref: contactRecipientRef,
      }).eq('id', existingClient.id);
    }
  }

  // Крок 2 — створити ТТН
  const response = await fetch(novaPoshtaApiUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey,
      modelName: 'InternetDocument',
      calledMethod: 'save',
      methodProperties: {
        PayerType: 'Sender',
        PaymentMethod: 'Cash',
        CargoType: 'Parcel',
        Weight: String(parcelWeight),
        ServiceType: 'WarehouseWarehouse',
        SeatsAmount: '1',
        // NP вимагає або VolumeGeneral, або OptionsSeat (об'єм/розміри по
        // місцях) для CargoType=Parcel — без цього API повертає
        // "OptionsSeat empty". Значення орієнтовні для невеликої посилки з сиром.
        OptionsSeat: [{
          weight: String(parcelWeight),
          volumetricWidth: '20',
          volumetricLength: '20',
          volumetricHeight: '10',
          volumetricVolume: '0.004',
        }],
        Description: 'Сирна продукція',
        Cost: String(Math.round(finalAmount)),
        CitySender: process.env.NP_SENDER_CITY_REF,
        SenderAddress: process.env.NP_SENDER_WAREHOUSE_REF,
        ContactSender: process.env.NP_SENDER_CONTACT_REF,
        SendersPhone: process.env.NP_SENDER_PHONE,
        Sender: process.env.NP_SENDER_REF,
        CityRecipient: cityRef,
        RecipientAddress: warehouseRef,
        Recipient: recipientRef,
        ContactRecipient: contactRecipientRef,
        RecipientsPhone: phoneNumber,
      },
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('Failed to generate TTN via Nova Poshta');
  }

  const payload = (await response.json()) as NovaPoshtaResponse<{ IntDocNumber?: string }>;

  if (!payload.success) {
    throw new Error(payload.errors?.[0] ?? 'Nova Poshta API error');
  }

  const ttn = payload.data?.[0]?.IntDocNumber;

  if (!ttn) {
    throw new Error('Nova Poshta did not return TTN number');
  }

  return ttn;
}
