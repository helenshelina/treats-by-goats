'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';

export type CalcProduct = {
  id: string;
  name: string;
  price: number;
  weight: number | null;
  milk: 'cow' | 'goat' | null;
};

const MILK_EMOJI: Record<string, string> = { goat: '🐐', cow: '🐄' };

function parseWeight(raw: string): number {
  const value = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function formatMoney(value: number) {
  return `${Math.round(value)} грн`;
}

export default function CalcClient({ products }: { products: CalcProduct[] }) {
  const [weights, setWeights] = useState<Record<string, string>>({});

  const rows = useMemo(
    () =>
      products.map((p) => {
        const pricePerKg = p.weight ? (p.price / p.weight) * 1000 : 0;
        const weightGrams = parseWeight(weights[p.id] ?? '');
        const lineTotal = (pricePerKg / 1000) * weightGrams;
        return { product: p, pricePerKg, weightGrams, lineTotal };
      }),
    [products, weights],
  );

  const total = rows.reduce((sum, r) => sum + r.lineTotal, 0);
  const hasAny = rows.some((r) => r.weightGrams > 0);

  return (
    <div>
      <h1 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Швидкий розрахунок</h1>

      <ul className="mt-4 divide-y divide-[var(--rule)]">
        {rows.map(({ product, pricePerKg, lineTotal }) => (
          <li key={product.id} className="flex items-center gap-2 py-3">
            <div className="min-w-0 flex-1 basis-0">
              <div className="text-[13px] font-medium leading-tight text-[var(--ink)]">
                {MILK_EMOJI[product.milk ?? ''] ?? ''} {product.name}
              </div>
              <div className="text-[11px] font-light text-[var(--mid)]">{formatMoney(pricePerKg / 10)}/100г</div>
            </div>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={weights[product.id] ?? ''}
              onChange={(e) => setWeights((prev) => ({ ...prev, [product.id]: e.target.value }))}
              className="w-16 shrink-0 border border-[var(--rule)] px-2 py-2 text-right text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
            />
            <span className="w-4 shrink-0 text-[11px] text-[var(--mid)]">г</span>
            <div className="w-12 shrink-0 text-right text-[13px] font-medium text-[var(--ink)]">
              {lineTotal > 0 ? Math.round(lineTotal) : ''}
            </div>
          </li>
        ))}
      </ul>

      {hasAny && (
        <div className="mt-6 border-t border-[var(--rule)] pt-4">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--mid)]">Чек — показати клієнту</div>
          <ul className="mt-2 divide-y divide-[var(--rule)]">
            {rows
              .filter((r) => r.weightGrams > 0)
              .map(({ product, weightGrams, lineTotal }) => (
                <li key={product.id} className="flex items-center gap-2 py-2 text-[13px] text-[var(--ink)]">
                  <span className="min-w-0 flex-1 basis-0">
                    {MILK_EMOJI[product.milk ?? ''] ?? ''} {product.name}
                  </span>
                  <span className="shrink-0 text-[var(--mid)]">{weightGrams}г</span>
                  <span className="w-14 shrink-0 text-right font-medium">{formatMoney(lineTotal)}</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      <div className="mt-6 border-y border-[var(--rule)] py-4 text-center">
        <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--mid)]">Разом</div>
        <div className="text-[32px] font-black text-[var(--ink)]">{formatMoney(total)}</div>
      </div>

      {hasAny && (
        <div className="mt-6 flex flex-col items-center gap-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--mid)]">Оплата за QR-кодом</div>
          <Image src="/payment-qr.jpg" alt="QR-код для оплати" width={1011} height={1021} className="w-56 max-w-full" />
        </div>
      )}

      <button
        type="button"
        disabled={!hasAny}
        onClick={() => setWeights({})}
        className="mt-6 w-full border border-[var(--ink)] py-3 text-[11px] font-black uppercase tracking-[0.14em] text-[var(--ink)] disabled:opacity-30"
      >
        Очистити
      </button>
    </div>
  );
}
