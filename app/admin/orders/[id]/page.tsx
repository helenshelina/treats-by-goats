import Link from 'next/link';
import { notFound } from 'next/navigation';
import { findOrderById, parseOrderItems, parseWeighedItems, fullName, formatMoney, statusLabel, milkEmoji, deliveryLocationLine } from '@/lib/orders';
import GenerateTtnButton from '@/components/admin/GenerateTtnButton';

export const dynamic = 'force-dynamic';

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await findOrderById(id);
  if (!order) notFound();

  const weighed = parseWeighedItems(order.items);
  const plainItems = weighed ? null : parseOrderItems(order.items);
  const total = order.final_total ?? order.estimated_total ?? order.total;
  const canNakladna = Boolean(weighed && order.final_total && order.last_name);

  return (
    <main className="container mx-auto max-w-xl px-4 py-6">
      <Link href="/admin/orders" className="text-[11px] uppercase tracking-[0.12em] text-[var(--mid)]">
        ← Замовлення
      </Link>

      <h1 className="mt-2 text-[15px] font-black text-[var(--ink)]">#{order.order_number} {fullName(order)}</h1>
      <p className="mt-1 text-[12px] text-[var(--mid)]">{statusLabel(order.status)}</p>

      <div className="mt-4 space-y-1 text-[13px] text-[var(--ink)]">
        <p>📱 {order.viber_phone || order.phone_number || '—'}</p>
        <p>{deliveryLocationLine(order)}</p>
        {order.set_size && <p>🎁 Набір: {order.set_size} шматочки</p>}
        {order.comment && <p>💬 {order.comment}</p>}
        {order.offer_novelties && <p>🆕 Хоче, щоб запропонували новинки</p>}
      </div>

      <h2 className="mt-6 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--mid)]">Склад</h2>
      <ul className="mt-2 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
        {weighed && weighed.map((item, i) => (
          <li key={i} className="flex items-center gap-2 py-2 text-[13px] text-[var(--ink)]">
            <span className="min-w-0 flex-1 basis-0">{milkEmoji(item.milk)} {item.name}</span>
            <span className="shrink-0 text-[var(--mid)]">{item.weight_grams}г</span>
            <span className="w-16 shrink-0 text-right font-medium">{formatMoney(item.line_total)}</span>
          </li>
        ))}
        {plainItems && plainItems.map((item, i) => (
          <li key={i} className="flex items-center gap-2 py-2 text-[13px] text-[var(--ink)]">
            <span className="min-w-0 flex-1 basis-0">{milkEmoji(item.milk)} {item.name}</span>
            <span className="shrink-0 text-[var(--mid)]">× {item.quantity}</span>
          </li>
        ))}
        {!weighed && !plainItems?.length && <li className="py-2 text-[13px] text-[var(--mid)]">Без позицій</li>}
      </ul>

      <div className="mt-4 text-right text-[18px] font-black text-[var(--ink)]">{formatMoney(total)}</div>

      <div className="mt-6 space-y-3">
        <GenerateTtnButton orderId={order.id} existingTtn={order.ttn} />

        {canNakladna ? (
          <a
            href={`/api/admin/orders/${order.id}/nakladna`}
            className="block w-full border border-[var(--ink)] py-3 text-center text-[11px] font-black uppercase tracking-[0.14em] text-[var(--ink)]"
          >
            📄 Завантажити накладну{order.nakladna_number ? ` (№ ${order.nakladna_number})` : ''}
          </a>
        ) : (
          <p className="text-[11px] text-[var(--mid)]">Накладна буде доступна, коли внесена вага по позиціях і сума замовлення.</p>
        )}
      </div>
    </main>
  );
}
