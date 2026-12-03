'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/CartContext';
import CartDrawer from '@/components/CartDrawer';

export default function Header() {
  const { itemCount } = useCart();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const pathname = usePathname();

  // /calc і /admin — власні інструменти власниці, шапка магазину тут тільки
  // забирає екран без користі (немає кошика, немає навігації по каталогу).
  if (pathname === '/calc' || pathname?.startsWith('/admin')) return null;

  return (
    <>
      <header className="z-[100] bg-[var(--bg)]">
        <div className="mx-auto flex h-[78px] max-w-[1320px] items-center justify-between px-4 sm:px-6 lg:px-10">
          <Link href="/catalog" className="flex items-center gap-4">
            <img src="/logo.png" alt="Гостинці від Кози" className="h-10 w-10 object-contain" />
            <div className="min-w-0">
              <p className="text-[15px] font-black uppercase tracking-[0.14em] text-[var(--ink)]">Гостинці від Кози</p>
              <p className="text-[9px] font-light uppercase tracking-[0.16em] text-[var(--mid)]">продукти від щасливих кіз та корів</p>
            </div>
          </Link>

          <div className="flex items-center gap-4">
            <nav className="hidden items-center gap-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)] sm:flex">
              <Link href="/yak-zamovyty" className="transition hover:text-[var(--ink)]">Як замовити</Link>
              <Link href="/kontakty" className="transition hover:text-[var(--ink)]">Контакти</Link>
            </nav>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="flex h-10 items-center gap-2 rounded-none bg-transparent px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ink)] transition hover:bg-[var(--ink)] hover:text-[var(--white)]"
            >
              <span>🛒</span>
              <span>Кошик</span>
              <span className="text-[12px] font-black text-[var(--ink)]" data-testid="cart-count">
                {itemCount}
              </span>
            </button>
          </div>
        </div>

        <nav className="flex items-center gap-4 border-t border-[var(--rule)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)] sm:hidden">
          <Link href="/yak-zamovyty" className="transition hover:text-[var(--ink)]">Як замовити</Link>
          <Link href="/kontakty" className="transition hover:text-[var(--ink)]">Контакти</Link>
        </nav>
      </header>

      <CartDrawer open={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </>
  );
}
