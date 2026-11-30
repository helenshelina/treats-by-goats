'use client';

import { useState } from 'react';
import { formatTtn } from '@/lib/orders';

export default function GenerateTtnButton({ orderId, existingTtn }: { orderId: string; existingTtn: string | null }) {
  const [ttn, setTtn] = useState(existingTtn);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (ttn) {
    return <p className="text-[13px] text-[var(--ink)]">📦 ТТН: <span className="font-medium">{formatTtn(ttn)}</span></p>;
  }

  async function handleGenerate() {
    setPending(true);
    setError(null);
    const res = await fetch(`/api/admin/orders/${orderId}/ttn`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ttn) {
      setTtn(data.ttn);
    } else {
      setError(data.error ?? 'Не вдалося згенерувати ТТН');
    }
    setPending(false);
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleGenerate}
        disabled={pending}
        className="w-full border border-[var(--ink)] py-3 text-[11px] font-black uppercase tracking-[0.14em] text-[var(--ink)] disabled:opacity-30"
      >
        {pending ? 'Генерую…' : '📦 Згенерувати ТТН'}
      </button>
      {error && <p className="mt-2 text-[12px] text-red-700">{error}</p>}
    </div>
  );
}
