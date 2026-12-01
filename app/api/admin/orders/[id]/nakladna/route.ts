import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getDb, findOrderById, parseWeighedItems } from '@/lib/orders';
import { generateNakladnaPdf, nextNakladnaNumber, formatMoneyUk, formatWeightKg } from '@/lib/nakladna';

// Якщо накладна для цього замовлення вже була створена (nakladna_number
// заповнено) — перевикористовуємо той самий номер і дату з реєстру
// (nakladni), а не резервуємо новий номер щоразу, коли хтось тисне
// "Завантажити" вдруге.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const { id } = await params;
  const order = await findOrderById(id);
  if (!order) {
    return NextResponse.json({ error: 'Замовлення не знайдено' }, { status: 404 });
  }
  if (!order.last_name) {
    return NextResponse.json({ error: 'Немає прізвища отримувача' }, { status: 400 });
  }

  const weighed = parseWeighedItems(order.items);
  if (!weighed) {
    return NextResponse.json({ error: 'Немає даних про вагу по позиціях' }, { status: 400 });
  }
  if (!order.final_total) {
    return NextResponse.json({ error: 'Не вказана сума замовлення' }, { status: 400 });
  }

  const db = getDb();
  let number: string;
  let documentDate: string;

  if (order.nakladna_number) {
    const { data: existing } = await db
      .from('nakladni')
      .select('number, document_date')
      .eq('order_id', order.id)
      .maybeSingle();
    number = existing?.number ?? order.nakladna_number;
    documentDate = existing?.document_date ?? new Date().toISOString().slice(0, 10);
  } else {
    const next = await nextNakladnaNumber(new Date());
    number = next.number;
    documentDate = next.documentDate;
  }

  const date = new Date(documentDate);
  const pdfBytes = await generateNakladnaPdf({
    number,
    date,
    clientFirstName: order.first_name ?? 'Клієнт',
    clientLastName: order.last_name,
    paymentDate: date,
    items: weighed.map((item) => ({
      name: item.name,
      unit: 'кг',
      quantity: formatWeightKg(item.weight_grams),
      price: item.price_per_kg !== null ? formatMoneyUk(item.price_per_kg) : '—',
      sum: formatMoneyUk(item.line_total),
    })),
    totalAmount: Number(order.final_total),
  });

  if (!order.nakladna_number) {
    const clientFullName = [order.last_name, order.first_name].filter(Boolean).join(' ');
    await db.from('nakladni').insert({
      order_id: order.id,
      number,
      document_date: documentDate,
      client_name: clientFullName,
      total_amount: order.final_total,
      items: weighed,
    });
    await db.from('orders').update({ nakladna_number: number }).eq('id', order.id);
  }

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="nakladna-${number}.pdf"`,
    },
  });
}
