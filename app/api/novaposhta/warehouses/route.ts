import { NextResponse } from 'next/server';
import { novaPoshtaApiUrl } from '@/lib/external-apis';

type NovaPoshtaWarehouseResponseItem = {
  Ref?: string;
  Description?: string;
  Number?: string;
};

type NovaPoshtaResponse<T> = {
  success?: boolean;
  data?: T[];
  errors?: string[];
};

export async function GET(request: Request) {
  const apiKey = process.env.NP_API_KEY;

  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const cityRef = searchParams.get('cityRef')?.trim() ?? '';
    const q = searchParams.get('q')?.trim() ?? '';

    if (!cityRef) {
      return NextResponse.json({ error: 'cityRef is required' }, { status: 400 });
    }

    const response = await fetch(novaPoshtaApiUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        apiKey,
        modelName: 'Address',
        calledMethod: 'getWarehouses',
        methodProperties: {
          CityRef: cityRef,
          FindByString: q,
          Limit: 20,
        },
      }),
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('Failed to fetch warehouses from Nova Poshta');
    }

    const payload = (await response.json()) as NovaPoshtaResponse<NovaPoshtaWarehouseResponseItem>;

    if (!payload.success) {
      throw new Error(payload.errors?.[0] ?? 'Nova Poshta API error');
    }

    const warehouses = (payload.data ?? [])
      .filter((item): item is Required<Pick<NovaPoshtaWarehouseResponseItem, 'Ref' | 'Description' | 'Number'>> => {
        return Boolean(item.Ref && item.Description && item.Number);
      })
      .map((item) => ({
        ref: item.Ref,
        description: item.Description,
        number: item.Number,
      }));

    return NextResponse.json(warehouses);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected error' },
      { status: 500 },
    );
  }
}
