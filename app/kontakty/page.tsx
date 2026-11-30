export const metadata = {
  title: 'Контакти — Гостинці від Кози',
};

export default function KontaktyPage() {
  return (
    <main className="container px-4 py-8 sm:px-6 lg:px-10">
      <div className="mb-8 max-w-xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mid)]">Де нас знайти</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.02em] text-[var(--ink)]">Контакти</h1>
      </div>

      <div className="max-w-xl space-y-4">
        <a
          href="https://www.instagram.com/treats_by_goats"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-4 rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-5 shadow-sm transition hover:border-[var(--ink)]"
        >
          <span className="text-2xl" aria-hidden>📷</span>
          <div>
            <p className="text-[13px] font-black uppercase tracking-[0.1em] text-[var(--ink)]">Instagram</p>
            <p className="mt-1 text-[12px] text-[var(--mid)]">@treats_by_goats</p>
          </div>
        </a>

        <a
          href="https://t.me/Treats_by_goats_bot"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-4 rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-5 shadow-sm transition hover:border-[var(--ink)]"
        >
          <span className="text-2xl" aria-hidden>✈️</span>
          <div>
            <p className="text-[13px] font-black uppercase tracking-[0.1em] text-[var(--ink)]">Telegram-бот</p>
            <p className="mt-1 text-[12px] text-[var(--mid)]">@Treats_by_goats_bot — підписка на нагадування про сир</p>
          </div>
        </a>
      </div>
    </main>
  );
}
