import Link from 'next/link';
import LogoutButton from '@/components/admin/LogoutButton';

const LINKS = [
  { href: '/admin/orders', label: '📋 Замовлення' },
  { href: '/admin/clients', label: '👥 Клієнти' },
  { href: '/calc', label: '🧮 Калькулятор' },
];

export default function AdminHomePage() {
  return (
    <main className="container mx-auto max-w-xl px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Гостинці від кози — адмін</h1>
        <LogoutButton />
      </div>

      <ul className="mt-6 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="block py-4 text-[15px] font-medium text-[var(--ink)]">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
