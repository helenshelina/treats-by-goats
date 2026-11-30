import { supabase } from '@/lib/supabase';
import CatalogClient from '@/components/CatalogClient';
import type { Product } from '@/types';

// Каталог (ціни, наявність, фото) змінюється поза деплоєм — напряму в базі.
// Без цього сторінка була б статичною і показувала б стан бази станом на
// момент останнього білда, а не поточний.
export const dynamic = 'force-dynamic';

export default async function CatalogPage() {
  const { data: products } = await supabase
    .from('catalog')
    .select('*')
    .eq('in_stock', true)
    .order('name');

  const catalogProducts = (products ?? []) as Product[];

  return (
    <main className="container px-4 pt-1 pb-6 sm:px-6 lg:px-10">
      <CatalogClient initialProducts={catalogProducts} />

      <section className="mt-16 grid border-y border-[var(--rule)] md:grid-cols-4">
        <div className="border-r border-[var(--rule)] px-6 py-10 text-center">
          <div className="mb-4 text-2xl text-[var(--ink)]">♡</div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">З любов&apos;ю</h3>
          <p className="mt-3 text-[11px] font-light leading-6 text-[var(--mid)]">Сири з турботою про кожен шматочок.</p>
        </div>
        <div className="border-r border-[var(--rule)] px-6 py-10 text-center">
          <div className="mb-4 text-2xl text-[var(--ink)]">♨</div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Природно</h3>
          <p className="mt-3 text-[11px] font-light leading-6 text-[var(--mid)]">Без зайвого, тільки натуральні інгредієнти.</p>
        </div>
        <div className="border-r border-[var(--rule)] px-6 py-10 text-center">
          <div className="mb-4 text-2xl text-[var(--ink)]">☼</div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Чесно</h3>
          <p className="mt-3 text-[11px] font-light leading-6 text-[var(--mid)]">Прозорі ціни та уважна комунікація.</p>
        </div>
        <div className="px-6 py-10 text-center">
          <div className="mb-4 text-2xl text-[var(--ink)]">✋</div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Ручна праця</h3>
          <p className="mt-3 text-[11px] font-light leading-6 text-[var(--mid)]">Кожен сир створений вручну з любов&apos;ю.</p>
        </div>
      </section>
    </main>
  );
}
