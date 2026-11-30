import { supabase } from '@/lib/supabase';
import { findClientById, listClients } from '@/lib/clients';
import NewOrderClient from '@/components/admin/NewOrderClient';

export const dynamic = 'force-dynamic';

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client: clientId } = await searchParams;

  const { data: products } = await supabase
    .from('catalog')
    .select('id, name, price, weight, milk')
    .eq('in_stock', true)
    .order('milk', { ascending: false })
    .order('name', { ascending: true });

  const [initialClient, clients] = await Promise.all([
    clientId ? findClientById(clientId) : Promise.resolve(null),
    listClients(),
  ]);

  return (
    <main className="container mx-auto max-w-xl px-4 py-6">
      <NewOrderClient products={products ?? []} initialClient={initialClient} clients={clients} />
    </main>
  );
}
