'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useCart } from '@/components/CartContext';

type CartDrawerProps = {
  open: boolean;
  onClose: () => void;
};

export default function CartDrawer({ open, onClose }: CartDrawerProps) {
  const { cartItems, itemCount, totalAmount, updateQuantity, removeItem } = useCart();

  // Без цього на мобільному фонова сторінка лишається прокручуваною під
  // фіксованим кошиком — на деяких мобільних браузерах це зсуває його вміст
  // так, що кнопка "Закрити" виїжджає за межі екрана.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 bg-[var(--ink)]/30 backdrop-blur-[1px]" onClick={onClose}>
      <aside
        className="ml-auto flex h-full w-full max-w-md flex-col bg-[var(--white)] p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mid)]">Кошик</p>
            <h2 className="mt-1 text-xl font-black text-[var(--ink)]">Ваше замовлення</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 items-center gap-1 rounded-full border border-[var(--rule)] bg-[var(--bg)] px-4 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)]"
          >
            <span aria-hidden>✕</span>
            <span>Закрити</span>
          </button>
        </div>

        <div className="mt-6 flex-1 overflow-y-auto">
          {cartItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--rule)] bg-[var(--bg)] p-6 text-center text-sm text-[var(--mid)]">
              <p>Кошик поки порожній. Додайте сирочок і ми підготуємо замовлення.</p>
              <Link
                href="/catalog"
                onClick={onClose}
                className="outline-button mt-4 inline-flex items-center justify-center"
              >
                До каталогу
              </Link>
            </div>
          ) : (
            <ul className="space-y-4">
              {cartItems.map((item) => (
                <li key={item.product.id} className="rounded-2xl border border-[var(--rule)] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-black text-[var(--ink)]">{item.product.name}</p>
                      <p className="text-sm text-[var(--mid)]">{item.product.unit}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.product.id)}
                      className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)]"
                    >
                      Видалити
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--rule)] bg-[var(--bg)] text-lg"
                      >
                        −
                      </button>
                      <span className="min-w-8 text-center font-medium">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--rule)] bg-[var(--bg)] text-lg"
                      >
                        +
                      </button>
                    </div>
                    <p className="font-black text-[var(--ink)]">{item.product.price * item.quantity} грн</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-6 border-t border-[var(--rule)] pt-4">
          <div className="flex items-center justify-between text-sm text-[var(--mid)]">
            <span>Товарів: {itemCount}</span>
            <span className="text-lg font-black text-[var(--ink)]" data-testid="cart-total">{totalAmount} грн</span>
          </div>

          <Link
            href="/checkout"
            onClick={onClose}
            className="outline-button mt-4 flex w-full items-center justify-center"
          >
            Оформити замовлення
          </Link>
        </div>
      </aside>
    </div>
  );
}
