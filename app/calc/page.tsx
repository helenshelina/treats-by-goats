import { supabase } from '@/lib/supabase';
import CalcClient, { type CalcProduct } from '@/components/CalcClient';

// Ціни/наявність міняються в базі поза деплоєм — без цього сторінка була б
// статичною і на живому продажу показувала б ціни станом на момент білда.
export const dynamic = 'force-dynamic';

export default async function CalcPage() {
  const { data: products } = await supabase
    .from('catalog')
    .select('id, name, price, weight, milk')
    .eq('in_stock', true)
    // 'goat' > 'cow' alphabetically, so descending puts 🐐 first.
    .order('milk', { ascending: false })
    .order('name', { ascending: true });

  const calcProducts = (products ?? []) as CalcProduct[];

  return (
    <main className="container mx-auto max-w-xl overflow-x-hidden px-4 py-6">
      <CalcClient products={calcProducts} />
    </main>
  );
}
