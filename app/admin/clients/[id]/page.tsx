import Link from 'next/link';
import { notFound } from 'next/navigation';
import { findClientById } from '@/lib/clients';
import { getDb, ORDER_SELECT, attachOrderNumbers, formatMoney, statusLabel, type OrderRow } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export default async function AdminClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await findClientById(id);
  if (!client) notFound();

  const { data } = await getDb()
    .from('orders')
    .select(ORDER_SELECT)
    .eq('client_id', id)
    .order('created_at', { ascending: false });
  const orders = attachOrderNumbers((data ?? []) as unknown as OrderRow[]);

  const fullName = `${client.first_name ?? ''} ${client.last_name ?? ''}`.trim() || 'Без імені';
  const location = [client.nova_poshta_city, client.nova_poshta_warehouse].filter(Boolean).join(', ');

  return (
    <main className="container mx-auto max-w-xl px-4 py-6">
      <Link href="/admin/clients" className="text-[11px] uppercase tracking-[0.12em] text-[var(--mid)]">
        ← Клієнти
      </Link>

      <h1 className="mt-2 text-[15px] font-black text-[var(--ink)]">{fullName}</h1>
      <div className="mt-1 space-y-1 text-[13px] text-[var(--ink)]">
        <p>📱 {client.phone || '—'}</p>
        <p>📦 {location || 'НП не вказана'}</p>
      </div>

      <Link
        href={`/admin/orders/new?client=${client.id}`}
        className="mt-4 block w-full border border-[var(--ink)] py-3 text-center text-[11px] font-black uppercase tracking-[0.14em] text-[var(--ink)]"
      >
        + Нове замовлення для цього клієнта
      </Link>

      <h2 className="mt-6 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--mid)]">Замовлення</h2>
      <ul className="mt-2 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
        {orders.map((order) => (
          <li key={order.id}>
            <Link href={`/admin/orders/${order.id}`} className="flex items-center gap-3 py-3 text-[13px] text-[var(--ink)]">
              <span className="shrink-0 text-[var(--mid)]">#{order.order_number}</span>
              <span className="min-w-0 flex-1 basis-0 font-medium">
                {formatMoney(order.final_total ?? order.estimated_total ?? order.total)}
              </span>
              <span className="w-32 shrink-0 truncate text-right text-[11px] text-[var(--mid)]">{statusLabel(order.status)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {!orders.length && <p className="mt-3 text-[13px] text-[var(--mid)]">Замовлень ще немає.</p>}
    </main>
  );
}
