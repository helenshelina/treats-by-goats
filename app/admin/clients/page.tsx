import Link from 'next/link';
import { listClients } from '@/lib/clients';

export const dynamic = 'force-dynamic';

export default async function AdminClientsPage() {
  const clients = await listClients();

  return (
    <main className="container mx-auto max-w-xl px-4 py-6">
      <h1 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Клієнти</h1>

      <ul className="mt-4 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
        {clients.map((client) => (
          <li key={client.id}>
            <Link href={`/admin/clients/${client.id}`} className="flex items-center gap-3 py-3 text-[13px] text-[var(--ink)]">
              <span className="min-w-0 flex-1 basis-0 truncate font-medium">
                {`${client.first_name ?? ''} ${client.last_name ?? ''}`.trim() || 'Без імені'}
              </span>
              <span className="shrink-0 text-[var(--mid)]">{client.phone ?? '—'}</span>
            </Link>
          </li>
        ))}
      </ul>

      {!clients.length && <p className="mt-6 text-[13px] text-[var(--mid)]">Клієнтів ще немає.</p>}
    </main>
  );
}
