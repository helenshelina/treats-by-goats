import { NextResponse } from 'next/server';

type CreateTtnBody = {
  first_name?: string;
  last_name?: string;
  phone_number?: string;
  city_ref?: string;
  warehouse_ref?: string;
  final_amount?: number;
  weight?: number | string;
  client_phone?: string;
};

type NovaPoshtaResponseItem = {
  IntDocNumber?: string;
};

type NovaPoshtaResponse<T> = {
  success?: boolean;
  data?: T[];
  errors?: string[];
};

export async function POST(request: Request) {
  const apiKey = process.env.NP_API_KEY;

  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }

  try {
    const body = (await request.json()) as CreateTtnBody;
    console.log('TTN request body:', JSON.stringify(body));
    console.log('Env vars:', {
      hasApiKey: !!process.env.NP_API_KEY,
      hasSenderRef: !!process.env.NP_SENDER_REF,
      hasSenderContactRef: !!process.env.NP_SENDER_CONTACT_REF,
      hasSenderCityRef: !!process.env.NP_SENDER_CITY_REF,
      hasSenderWarehouseRef: !!process.env.NP_SENDER_WAREHOUSE_REF,
      hasSenderPhone: !!process.env.NP_SENDER_PHONE,
    });

    const firstName = (body.first_name ?? '').trim();
    const lastName = (body.last_name ?? '').trim();
    const rawPhone = (body.phone_number ?? '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    const phoneNumber = digits.length === 10 && digits.startsWith('0')
      ? `380${digits.slice(1)}`
      : digits.length === 12 && digits.startsWith('380')
      ? digits
      : digits;
    const cityRef = (body.city_ref ?? '').trim();
    const warehouseRef = (body.warehouse_ref ?? '').trim();
    const finalAmount = Number(body.final_amount ?? 0);
    const parcelWeight = body.weight 
      ? Number(body.weight) 
      : Number.isFinite(Number(process.env.DEFAULT_PARCEL_WEIGHT)) 
        ? Number(process.env.DEFAULT_PARCEL_WEIGHT) 
        : 1.5;
    console.log('Validation fields:', { firstName, lastName, phoneNumber, cityRef, warehouseRef, finalAmount, parcelWeight });

    if (!firstName || !lastName || !phoneNumber || !cityRef || !warehouseRef || !Number.isFinite(finalAmount) || finalAmount <= 0) {
      return NextResponse.json({ error: 'Invalid payload for TTN generation' }, { status: 400 });
    }

    if (!Number.isFinite(parcelWeight) || parcelWeight <= 0) {
      return NextResponse.json({ error: 'DEFAULT_PARCEL_WEIGHT is invalid' }, { status: 500 });
    }

        // Крок 1 — знайти або створити отримувача
    const { createClient } = await import('@supabase/supabase-js');
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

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
      const recipientRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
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
    const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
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

    const payload = (await response.json()) as NovaPoshtaResponse<NovaPoshtaResponseItem>;
    console.log('NP response:', JSON.stringify(payload));


    if (!payload.success) {
      console.error('NP API errors:', JSON.stringify(payload.errors));
      throw new Error(payload.errors?.[0] ?? 'Nova Poshta API error');
    }

    const ttn = payload.data?.[0]?.IntDocNumber;

    if (!ttn) {
      throw new Error('Nova Poshta did not return TTN number');
    }

    return NextResponse.json({ ttn });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected error' },
      { status: 500 },
    );
  }
}
