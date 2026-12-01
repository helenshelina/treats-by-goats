import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getDb, findOrderById } from '@/lib/orders';
import { requestTtnForOrder } from '@/lib/ttn';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { id } = await params;
  const order = await findOrderById(id);
  if (!order) {
    return NextResponse.json({ error: 'Замовлення не знайдено' }, { status: 404 });
  }
  if (order.ttn) {
    return NextResponse.json({ ttn: order.ttn });
  }

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const result = await requestTtnForOrder(order, baseUrl);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  await getDb().from('orders').update({ ttn: result.ttn }).eq('id', order.id);
  return NextResponse.json({ ttn: result.ttn });
}
