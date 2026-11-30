import Link from 'next/link';

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <main className="container px-4 py-8 sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <div className="rounded-[24px] border border-[#9ee1c6] bg-[#dff7ea] p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#0f6b4f]">Замовлення створено</p>
          <h1 className="mt-2 text-4xl font-black tracking-[-0.02em] text-[var(--ink)]">Дякуємо за замовлення!</h1>
          <p className="mt-3 text-[22px] text-[var(--mid)]">
            Ми отримали ваше замовлення №{id}. Найближча відправка — у середу або суботу Новою Поштою.
          </p>
        </div>

        <div className="rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-6 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--ink)]">Що далі</p>
          <ul className="mt-4 space-y-3 text-base text-[var(--mid)]">
            <li>• Ми зв&apos;яжемося з вами для уточнення фінальної ваги та суми.</li>
            <li>• Після підтвердження замовлення ви отримаєте інформацію про відправку.</li>
            <li>• Якщо потрібно, надішлемо деталі у Telegram або телефоном.</li>
          </ul>
        </div>

        <div className="rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-6 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--ink)]">Ще не в нашому боті?</p>
          <p className="mt-3 text-base text-[var(--mid)]">
            У Telegram-боті можна стежити за статусом замовлення, отримувати нагадування й писати нам напряму.
          </p>
          <a
            href="https://t.me/treats_by_goats_bot"
            target="_blank"
            rel="noopener noreferrer"
            className="outline-button mt-4 inline-flex items-center justify-center px-4 py-3 text-center"
          >
            ✈️ Відкрити бота в Telegram
          </a>
        </div>

        <Link href="/catalog" className="outline-button inline-flex items-center justify-center px-4 py-3 text-center">
          Повернутися до каталогу
        </Link>
      </div>
    </main>
  );
}
