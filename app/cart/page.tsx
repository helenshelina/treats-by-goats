'use client';

import Link from 'next/link';
import { useCart } from '@/components/CartContext';

export default function CartPage() {
  const { cartItems, totalAmount, updateQuantity, removeItem } = useCart();

  return (
    <main className="container px-4 py-8 sm:px-6 lg:px-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mid)]">Кошик</p>
          <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.02em] text-[var(--ink)]">Ваше замовлення</h1>
        </div>
        <Link href="/catalog" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)] hover:text-[var(--ink)]">
          Продовжити вибір
        </Link>
      </div>

      {cartItems.length === 0 ? (
        <div className="rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-8 text-center text-[var(--mid)] shadow-sm">
          Кошик поки порожній.
        </div>
      ) : (
        <div className="space-y-4">
          {cartItems.map((item) => (
            <div key={item.product.id} className="rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-black text-[var(--ink)]">{item.product.name}</p>
                  <p className="text-sm text-[var(--mid)]">{item.product.unit}</p>
                </div>
                <button type="button" onClick={() => removeItem(item.product.id)} className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)] hover:text-[var(--ink)]">
                  Видалити
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--rule)] bg-[var(--bg)]"
                  >
                    −
                  </button>
                  <span className="min-w-8 text-center font-medium">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--rule)] bg-[var(--bg)]"
                  >
                    +
                  </button>
                </div>
                <p className="font-black text-[var(--ink)]">{item.product.price * item.quantity} грн</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-6 shadow-sm">
        <div className="flex items-center justify-between text-lg font-black text-[var(--ink)]">
          <span>Разом</span>
          <span>{totalAmount} грн</span>
        </div>
        <Link
          href="/checkout"
          className="outline-button mt-4 flex w-full items-center justify-center"
        >
          Оформити замовлення
        </Link>
      </div>
    </main>
  );
}
