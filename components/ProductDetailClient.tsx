'use client';

import { useCart } from '@/components/CartContext';
import type { Product } from '@/types';

export default function ProductDetailClient({ product }: { product: Product }) {
  const { addItem } = useCart();

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => addItem(product)}
        className="outline-button w-full sm:w-auto"
      >
        Додати в кошик
      </button>
    </div>
  );
}
