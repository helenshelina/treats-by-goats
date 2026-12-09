import { NextResponse } from 'next/server';
import { novaPoshtaApiUrl } from '@/lib/external-apis';

type NovaPoshtaCityResponseItem = {
  Ref?: string;
  Description?: string;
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
    const q = searchParams.get('q')?.trim() ?? '';

    if (q.length < 2) {
      return NextResponse.json([]);
    }

    const response = await fetch(novaPoshtaApiUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        apiKey,
        modelName: 'Address',
        calledMethod: 'getCities',
        methodProperties: {
          FindByString: q,
          Limit: 10,
        },
      }),
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('Failed to fetch cities from Nova Poshta');
    }

    const payload = (await response.json()) as NovaPoshtaResponse<NovaPoshtaCityResponseItem>;

    if (!payload.success) {
      throw new Error(payload.errors?.[0] ?? 'Nova Poshta API error');
    }

    const cities = (payload.data ?? [])
      .filter((item): item is Required<Pick<NovaPoshtaCityResponseItem, 'Ref' | 'Description'>> => {
        return Boolean(item.Ref && item.Description);
      })
      .map((item) => ({
        ref: item.Ref,
        description: item.Description,
      }));

    return NextResponse.json(cities);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected error' },
      { status: 500 },
    );
  }
}
