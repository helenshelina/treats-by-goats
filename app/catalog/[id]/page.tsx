import { supabase } from '@/lib/supabase'
import ProductDetailClient from '@/components/ProductDetailClient'
import Link from 'next/link'
import type { Product } from '@/types'

type Params = {
  params: Promise<{ id: string }>
}

export default async function ProductPage({ params }: Params) {
  const { id } = await params

  const { data: product, error } = await supabase
    .from('catalog')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error || !product) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <h1 className="text-2xl font-semibold">Товар не знайдено</h1>
        <p className="mt-4 text-stone-600">Інформація про товар відсутня.</p>
      </main>
    )
  }

  return (
    <main className="bg-[var(--bg)] px-4 py-4 sm:px-6 lg:px-10 lg:py-6">
      <div className="mx-auto max-w-4xl overflow-y-auto border border-[var(--rule)] bg-[var(--white)] shadow-none lg:max-h-[calc(100vh-120px)]">
        <div className="flex items-center justify-between border-b border-[var(--rule)] px-5 py-4 sm:px-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mid)]">Деталі продукту</p>
            <h1 className="mt-1 text-xl font-black uppercase tracking-[-0.02em] text-[var(--ink)]">{product.name}</h1>
          </div>
          <Link href="/catalog" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)] hover:text-[var(--ink)]">
            Закрити
          </Link>
        </div>

        <div className="grid items-start gap-0 md:grid-cols-[260px_1fr]">
        <div className="border-b border-[var(--rule)] md:border-b-0 md:border-r">
          {product.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.image} alt={product.name} className="h-48 w-full bg-[var(--bg)] object-contain p-3 md:h-[260px]" />
          ) : (
            <div className="flex h-48 items-center justify-center bg-[var(--bg)] text-6xl md:h-[260px]">🧀</div>
          )}
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--mid)]">{(product as Product).type ?? 'Сир'}</p>
            <p className="mt-3 text-[14px] leading-6 text-[var(--mid)]">{product.description}</p>
            <div className="mt-4 flex items-end justify-end gap-3">
              <div className="text-[11px] font-light text-[var(--mid)]">{product.unit}</div>
              <div className="text-[23px] font-black text-[var(--ink)]">{product.price} грн</div>
            </div>
          </div>

          <div className="grid gap-0 border-y border-[var(--rule)] md:grid-cols-3">
            <section className="border-b border-[var(--rule)] p-4 md:border-b-0 md:border-r">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Опис</p>
              <p className="mt-2 text-[12px] leading-6 text-[var(--mid)]">Короткий опис сиру та його смаку буде тут.</p>
            </section>
            <section className="border-b border-[var(--rule)] p-4 md:border-b-0 md:border-r">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Склад</p>
              <p className="mt-2 text-[12px] leading-6 text-[var(--mid)]">Склад і харчові деталі додамо, коли вони будуть готові.</p>
            </section>
            <section className="p-4">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Відгуки</p>
              <p className="mt-2 text-[12px] leading-6 text-[var(--mid)]">Відгуки з&apos;являться пізніше, коли ми їх підключимо.</p>
            </section>
          </div>

          <ProductDetailClient product={product} />
        </div>
      </div>
      </div>
    </main>
  )
}
