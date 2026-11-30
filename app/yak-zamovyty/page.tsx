import Link from 'next/link';

export const metadata = {
  title: 'Як замовити — Гостинці від Кози',
};

export default function YakZamovytyPage() {
  return (
    <main className="container px-4 py-8 sm:px-6 lg:px-10">
      <div className="mb-8 max-w-2xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mid)]">Процес замовлення</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.02em] text-[var(--ink)]">Як замовити</h1>
      </div>

      <div className="max-w-2xl space-y-8 text-[14px] leading-6 text-[var(--ink)]">
        <section>
          <h2 className="text-[13px] font-black uppercase tracking-[0.1em] text-[var(--ink)]">1. Вибираєте сир</h2>
          <p className="mt-2 text-[var(--mid)]">
            У <Link href="/catalog" className="underline underline-offset-2 hover:text-[var(--ink)]">каталозі</Link> ціни вказані за шматочок ~200г — це середня вага.
            Якщо шматочок вийде трохи більшим чи меншим, ціна порахується пропорційно до його реальної ваги.
            Не знаєте, що саме хочеться? Є <Link href="/catalog" className="underline underline-offset-2 hover:text-[var(--ink)]">дегустаційні набори</Link> — ми самі зберемо кілька видів сиру на пробу, собі чи в подарунок.
          </p>
        </section>

        <section>
          <h2 className="text-[13px] font-black uppercase tracking-[0.1em] text-[var(--ink)]">2. Оформлюєте замовлення</h2>
          <p className="mt-2 text-[var(--mid)]">
            Додаєте товари в кошик, лишаєте імʼя, телефон і спосіб доставки. У коментарі можна написати будь-яке побажання —
            розмір шматочків, пакування в подарунок, бажану дату відправки, чи цікавить щось лімітоване/експериментальне, чого зараз немає в каталозі.
          </p>
        </section>

        <section>
          <h2 className="text-[13px] font-black uppercase tracking-[0.1em] text-[var(--ink)]">3. Збираємо та рахуємо фінальну суму</h2>
          <p className="mt-2 text-[var(--mid)]">
            Замовлення приходить нам одразу. Ми збираємо його, зважуємо (шматочки відрізняються за вагою — тому
            й ціна в каталозі орієнтовна) і рахуємо фінальну суму. Після цього зв&apos;язуємось із вами в месенджері за номером телефону, який ви лишили.
          </p>
        </section>

        <section>
          <h2 className="text-[13px] font-black uppercase tracking-[0.1em] text-[var(--ink)]">4. Оплата</h2>
          <p className="mt-2 text-[var(--mid)]">
            Якщо все влаштовує — надсилаємо реквізити, ви оплачуєте, і тільки після цього відправляємо замовлення.
          </p>
        </section>

        <section>
          <h2 className="text-[13px] font-black uppercase tracking-[0.1em] text-[var(--ink)]">5. Доставка</h2>
          <p className="mt-2 text-[var(--mid)]">
            <strong className="text-[var(--ink)]">Нова Пошта</strong> — відправляємо в термоізоляційному пакуванні, щоб сир доїхав до вас в найкращому вигляді та якості.
          </p>
          <p className="mt-2 text-[var(--mid)]">
            <strong className="text-[var(--ink)]">Адресна доставка по Києву та області</strong> — можливість і дата доставки узгоджуються індивідуально,
            домовляємось про деталі після оформлення замовлення.
          </p>
        </section>
      </div>
    </main>
  );
}
