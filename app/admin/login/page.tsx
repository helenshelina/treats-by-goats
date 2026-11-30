'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);

    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });

    if (res.ok) {
      router.push(searchParams.get('next') || '/admin');
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Не вдалося увійти');
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-xs">
      <h1 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Гостинці від кози — адмін</h1>
      <input
        type="password"
        inputMode="text"
        autoFocus
        placeholder="Пароль"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mt-6 w-full border border-[var(--rule)] px-3 py-3 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
      />
      {error && <p className="mt-2 text-[12px] text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={pending || !password}
        className="mt-4 w-full border border-[var(--ink)] py-3 text-[11px] font-black uppercase tracking-[0.14em] text-[var(--ink)] disabled:opacity-30"
      >
        {pending ? 'Вхід…' : 'Увійти'}
      </button>
    </form>
  );
}

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
