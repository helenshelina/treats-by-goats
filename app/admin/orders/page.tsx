import Link from 'next/link';
import { getDb, ORDER_SELECT, attachOrderNumbers, fullName, formatMoney, statusLabel, type OrderRow } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export default async function AdminOrdersPage() {
  const { data } = await getDb()
    .from('orders')
    .select(ORDER_SELECT)
    .order('created_at', { ascending: false });

  const orders = attachOrderNumbers((data ?? []) as unknown as OrderRow[]);

  return (
    <main className="container mx-auto max-w-2xl px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Замовлення</h1>
        <Link
          href="/admin/orders/new"
          className="shrink-0 border border-[var(--ink)] px-3 py-2 text-[10px] font-black uppercase tracking-[0.12em] text-[var(--ink)]"
        >
          + Створити нове
        </Link>
      </div>

      <ul className="mt-4 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
        {orders.map((order) => (
          <li key={order.id}>
            <Link href={`/admin/orders/${order.id}`} className="flex items-center gap-3 py-3 text-[13px] text-[var(--ink)]">
              <span className="shrink-0 text-[var(--mid)]">#{order.order_number}</span>
              <span className="min-w-0 flex-1 basis-0 truncate font-medium">{fullName(order)}</span>
              <span className="shrink-0 font-medium">{formatMoney(order.final_total ?? order.estimated_total ?? order.total)}</span>
              <span className="w-32 shrink-0 truncate text-right text-[11px] text-[var(--mid)]">{statusLabel(order.status)}</span>
            </Link>
          </li>
        ))}
      </ul>

      {!orders.length && <p className="mt-6 text-[13px] text-[var(--mid)]">Замовлень ще немає.</p>}
    </main>
  );
}
