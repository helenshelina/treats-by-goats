'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCart } from '@/components/CartContext';
import type { Product } from '@/types';

type ProductCardProps = {
  product: Product;
  onOpen: (product: Product) => void;
};

export default function ProductCard({ product, onOpen }: ProductCardProps) {
  const { addItem, hasItem } = useCart();
  const [showCheckoutCta, setShowCheckoutCta] = useState(false);

  const isInCart = hasItem(product.id);

  useEffect(() => {
    if (!showCheckoutCta) {
      return;
    }

    const timer = window.setTimeout(() => setShowCheckoutCta(false), 3000);
    return () => window.clearTimeout(timer);
  }, [showCheckoutCta]);

  const handleAddToCart = () => {
    if (isInCart) {
      return;
    }

    addItem(product);
    setShowCheckoutCta(true);
  };

  return (
    <article className="product-card flex flex-col" data-testid="product-card">
      <button type="button" onClick={() => onOpen(product)} className="block overflow-hidden border-b border-[var(--rule)] pb-2 text-left">
        <div className="relative flex h-64 items-center justify-center overflow-hidden bg-transparent">
          {product.image ? (
            <Image
              src={product.image}
              alt={product.name}
              fill
              sizes="(min-width: 1200px) 25vw, (min-width: 768px) 33vw, 100vw"
              className="product-image object-contain"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[40px] text-[var(--mid)]">
              🧀
            </div>
          )}
        </div>
      </button>

      <div className="product-card-content flex flex-1 flex-col">
        <div className="flex-1">
          <p className="product-badge mb-2">{product.type ?? 'Сир'}</p>
          <button type="button" onClick={() => onOpen(product)} className="block text-left">
            <h3 className="product-title mb-2 text-[27px] font-black leading-[1.05] tracking-[-0.01em] text-[var(--ink)]">{product.name}</h3>
          </button>
          <p className="product-description text-[12px] font-light leading-[1.55] text-[var(--mid)]">{product.description}</p>
        </div>

        <div className="mt-5 flex items-end justify-end gap-2">
          <div className="text-[11px] font-light text-[var(--mid)]">{product.unit}</div>
          <div className="text-[23px] font-black text-[var(--ink)]" data-testid="product-price">{product.price} грн</div>
        </div>
      </div>

      <div className="mt-4 flex items-center">
        {showCheckoutCta ? (
          <Link href="/checkout" className="outline-button flex-1 bg-[var(--ink)] text-center text-[var(--white)] hover:bg-[var(--ink)] hover:text-[var(--white)]">
            Оформити замовлення
          </Link>
        ) : isInCart ? (
          <span className="outline-button flex-1 cursor-default border-[var(--rule)] text-center text-[var(--mid)]">
            В кошику ✓
          </span>
        ) : (
          <button
            type="button"
            onClick={handleAddToCart}
            className="outline-button flex-1"
          >
            Додати в кошик
          </button>
        )}
      </div>
    </article>
  );
}
