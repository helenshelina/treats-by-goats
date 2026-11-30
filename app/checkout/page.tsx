'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useCart } from '@/components/CartContext';
import NovaPoshtaSelect from '@/components/NovaPoshtaSelect';
import type { NpCity, NpWarehouse } from '@/types';

const CUSTOMER_STORAGE_KEY = 'cheese_shop_customer';

type SavedCustomer = {
  first_name: string;
  last_name: string;
  phone: string;
  viber_phone: string;
  city_name: string;
  city_ref: string;
  warehouse_description: string;
  warehouse_ref: string;
  warehouse_number: string;
};

type ClientProfile = {
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  nova_poshta_city: string | null;
  city_ref: string | null;
  nova_poshta_warehouse: string | null;
  warehouse_ref: string | null;
};

function parseWarehouseText(text: string | null) {
  if (!text) {
    return { number: '', description: '' };
  }

  const match = text.match(/^№?\s*(\S+)\s*·\s*(.+)$/);
  return match ? { number: match[1], description: match[2] } : { number: '', description: text };
}

export default function CheckoutPage() {
  const router = useRouter();
  const { cartItems, totalAmount, clearCart } = useCart();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isPhoneInViber, setIsPhoneInViber] = useState(true);
  const [viberPhone, setViberPhone] = useState('');
  const [callMe, setCallMe] = useState(false);
  const [deliveryType, setDeliveryType] = useState<'np' | 'address'>('np');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [comment, setComment] = useState('');
  const [offerNovelties, setOfferNovelties] = useState(false);
  const [cameFromBot, setCameFromBot] = useState(false);
  const [selectedCity, setSelectedCity] = useState<NpCity | null>(null);
  const [selectedWarehouse, setSelectedWarehouse] = useState<NpWarehouse | null>(null);
  const [savedCustomer, setSavedCustomer] = useState<SavedCustomer | null>(null);
  const [showAutofillBanner, setShowAutofillBanner] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimatedTotal = useMemo(() => totalAmount, [totalAmount]);

  useEffect(() => {
    const stored = window.localStorage.getItem(CUSTOMER_STORAGE_KEY);
    const tgRef = window.sessionStorage.getItem('tg_ref');
    // Reads browser-only storage, so this can't move to render (no window on the server).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (tgRef) setCameFromBot(true);

    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Partial<SavedCustomer>;

        if (parsed.first_name && parsed.last_name && parsed.phone && parsed.city_name && parsed.warehouse_description) {
          const normalizedCustomer: SavedCustomer = {
            first_name: parsed.first_name,
            last_name: parsed.last_name,
            phone: parsed.phone,
            viber_phone: parsed.viber_phone ?? '',
            city_name: parsed.city_name,
            city_ref: parsed.city_ref ?? '',
            warehouse_description: parsed.warehouse_description,
            warehouse_ref: parsed.warehouse_ref ?? '',
            warehouse_number: parsed.warehouse_number ?? '',
          };

          setSavedCustomer(normalizedCustomer);
          setFirstName(normalizedCustomer.first_name);
          setLastName(normalizedCustomer.last_name);
          setPhoneNumber(normalizedCustomer.phone);
          setViberPhone(normalizedCustomer.viber_phone);
          setIsPhoneInViber(!normalizedCustomer.viber_phone);
          setSelectedCity({
            description: normalizedCustomer.city_name,
            ref: normalizedCustomer.city_ref,
          });
          setSelectedWarehouse({
            description: normalizedCustomer.warehouse_description,
            ref: normalizedCustomer.warehouse_ref,
            number: normalizedCustomer.warehouse_number,
          });
          setShowAutofillBanner(true);
          return;
        }
      } catch {
        window.localStorage.removeItem(CUSTOMER_STORAGE_KEY);
      }
    }

    // Немає збережених даних у цьому браузері — якщо прийшли з бота,
    // підтягуємо те, що бот уже знає про клієнта (телефон, адресу).
    if (!tgRef) {
      return;
    }

    fetch(`/api/client-profile?chat_id=${encodeURIComponent(tgRef)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { client?: ClientProfile | null } | null) => {
        const client = payload?.client;

        if (!client || !client.phone) {
          return;
        }

        const warehouse = parseWarehouseText(client.nova_poshta_warehouse);

        if (client.first_name) setFirstName(client.first_name);
        if (client.last_name) setLastName(client.last_name);
        setPhoneNumber(client.phone);

        if (client.nova_poshta_city && client.city_ref && client.warehouse_ref) {
          setSelectedCity({ description: client.nova_poshta_city, ref: client.city_ref });
          setSelectedWarehouse({
            description: warehouse.description,
            ref: client.warehouse_ref,
            number: warehouse.number,
          });
        }

        setShowAutofillBanner(true);
      })
      .catch(() => {});
  }, []);


  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!firstName || !lastName || !phoneNumber) {
      setError('Заповніть імʼя, прізвище та телефон');
      return;
    }

    if (deliveryType === 'np' && (!selectedCity || !selectedWarehouse)) {
      setError('Оберіть місто та відділення Нової Пошти');
      return;
    }

    if (deliveryType === 'address' && !deliveryAddress.trim()) {
      setError('Вкажіть адресу доставки');
      return;
    }

    const cyrillicRegex = /^[а-яіїєґА-ЯІЇЄҐ\s''-]+$/;
    if (!cyrillicRegex.test(firstName)) {
      setError('Будь ласка, введіть імʼя українською мовою (кирилицею)');
      return;
    }
    if (!cyrillicRegex.test(lastName)) {
      setError('Будь ласка, введіть прізвище українською мовою (кирилицею)');
      return;
    }

    setIsSubmitting(true);
    const tgRef = window.sessionStorage.getItem('tg_ref');

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          phoneNumber,
          viber_phone: isPhoneInViber ? null : viberPhone,
          call_me: callMe,
          delivery_type: deliveryType,
          delivery_address: deliveryType === 'address' ? deliveryAddress : null,
          city: deliveryType === 'np' ? selectedCity?.description : undefined,
          warehouse: deliveryType === 'np' && selectedWarehouse ? `№ ${selectedWarehouse.number} · ${selectedWarehouse.description}` : undefined,
          city_name: deliveryType === 'np' ? selectedCity?.description : undefined,
          city_ref: deliveryType === 'np' ? selectedCity?.ref : undefined,
          warehouse_description: deliveryType === 'np' ? selectedWarehouse?.description : undefined,
          warehouse_ref: deliveryType === 'np' ? selectedWarehouse?.ref : undefined,
          warehouse_number: deliveryType === 'np' ? selectedWarehouse?.number : undefined,
          comment: comment.trim() || null,
          offer_novelties: offerNovelties,
          items: cartItems,
          total: estimatedTotal,
          tg_ref: tgRef || null,
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error ?? 'Не вдалося створити замовлення');
      }

      const customerData: SavedCustomer = {
        first_name: firstName,
        last_name: lastName,
        phone: phoneNumber,
        viber_phone: isPhoneInViber ? '' : viberPhone,
        city_name: deliveryType === 'np' ? selectedCity?.description ?? '' : '',
        city_ref: deliveryType === 'np' ? selectedCity?.ref ?? '' : '',
        warehouse_description: deliveryType === 'np' ? selectedWarehouse?.description ?? '' : '',
        warehouse_ref: deliveryType === 'np' ? selectedWarehouse?.ref ?? '' : '',
        warehouse_number: deliveryType === 'np' ? selectedWarehouse?.number ?? '' : '',
      };

      window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(customerData));

      clearCart();
      router.push(`/order/${payload.orderNumber}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Не вдалося створити замовлення');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="container px-4 py-8 sm:px-6 lg:px-10">
      <div className="mb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--mid)]">Оформлення</p>
        <h1 className="mt-2 text-3xl font-black uppercase tracking-[-0.02em] text-[var(--ink)]">Замовлення на доставку</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-6 shadow-sm">
          {showAutofillBanner ? (
            <div className="rounded-2xl border border-[#9ee1c6] bg-[#dff7ea] px-4 py-3 text-sm font-medium text-[#0f6b4f]">
              ✓ Ми підставили ваші дані — перевірте перед підтвердженням
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--ink)]">Ім&apos;я</label>
            <input
              value={firstName}
              autoComplete="given-name"
              onChange={(event) => setFirstName(event.target.value)}
              className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)]"
              placeholder="Наприклад, Олена"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--ink)]">Прізвище</label>
            <input
              value={lastName}
              autoComplete="family-name"
              onChange={(event) => setLastName(event.target.value)}
              className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)]"
              placeholder="Наприклад, Іваненко"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--ink)]">Телефон</label>
            <input
              value={phoneNumber}
              autoComplete="tel"
              onChange={(event) => setPhoneNumber(event.target.value)}
              className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)]"
              placeholder="+380..."
              required
            />
          </div>
          {!cameFromBot && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--ink)]">Цей номер телефону є у Viber?</legend>

            <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
              <input
                type="radio"
                name="viber-option"
                checked={isPhoneInViber}
                onChange={() => setIsPhoneInViber(true)}
              />
              Так
            </label>

            <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
              <input
                type="radio"
                name="viber-option"
                checked={!isPhoneInViber}
                onChange={() => setIsPhoneInViber(false)}
              />
              Ні, мій Viber:
            </label>
            {!isPhoneInViber ? (
              <input
                value={viberPhone}
                onChange={(event) => setViberPhone(event.target.value)}
                className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)]"
                placeholder="+380..."
              />
            ) : null}
          </fieldset>
          )}

          <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
            <input type="checkbox" checked={callMe} onChange={(event) => setCallMe(event.target.checked)} />
            Зателефонуйте мені для підтвердження замовлення
          </label>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--ink)]">Спосіб доставки</legend>

            <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
              <input
                type="radio"
                name="delivery-type"
                checked={deliveryType === 'np'}
                onChange={() => setDeliveryType('np')}
              />
              Нова Пошта
            </label>

            <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
              <input
                type="radio"
                name="delivery-type"
                checked={deliveryType === 'address'}
                onChange={() => setDeliveryType('address')}
              />
              Адресна доставка по Києву та області за домовленістю
            </label>
          </fieldset>

          {deliveryType === 'np' ? (
            <NovaPoshtaSelect
              initialCity={savedCustomer ? { description: savedCustomer.city_name, ref: savedCustomer.city_ref } : null}
              initialWarehouse={savedCustomer ? {
                description: savedCustomer.warehouse_description,
                ref: savedCustomer.warehouse_ref,
                number: savedCustomer.warehouse_number,
              } : null}
              onCityChange={setSelectedCity}
              onWarehouseChange={setSelectedWarehouse}
            />
          ) : (
            <div className="space-y-2">
              <p className="rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--mid)]">
                Можливість і терміни адресної доставки узгоджуються індивідуально — ми зв&apos;яжемось і домовимось про зручну дату.
              </p>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink)]">Адреса доставки</label>
              <textarea
                value={deliveryAddress}
                onChange={(event) => setDeliveryAddress(event.target.value)}
                className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)]"
                placeholder="Місто/район, вулиця, будинок, під'їзд, поверх..."
                rows={2}
                required
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-semibold text-[var(--ink)]">Коментар до замовлення</label>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)]"
              placeholder="Побажання: розмір шматочків, упаковка в подарунок, бажана дата відправки тощо"
              rows={2}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
            <input type="checkbox" checked={offerNovelties} onChange={(event) => setOfferNovelties(event.target.checked)} />
            Запропонуйте мені новинки
          </label>

          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          <button
            type="submit"
            disabled={isSubmitting || cartItems.length === 0}
            className="outline-button w-full disabled:cursor-not-allowed disabled:border-[var(--rule)] disabled:bg-[var(--rule)] disabled:text-[var(--mid)]"
          >
            {isSubmitting ? 'Створюємо замовлення…' : 'Підтвердити замовлення'}
          </button>
        </form>

        <aside className="rounded-[24px] border border-[var(--rule)] bg-[var(--white)] p-6 shadow-sm">
          <h2 className="text-xl font-black text-[var(--ink)]">Підсумок</h2>

          <ul className="mt-4 space-y-3 text-sm text-[var(--mid)]">
            {cartItems.map((item) => (
              <li key={item.product.id} className="flex items-center justify-between gap-3">
                <span>{item.product.name} × {item.quantity}</span>
                <span>{item.product.price * item.quantity} грн</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 rounded-2xl bg-[var(--bg)] p-4 text-sm text-[var(--ink)]">
            <p className="font-semibold">Орієнтовна сума: {estimatedTotal} грн</p>
            <p className="mt-2">Фінальна ціна буде уточнена після зважування, а доплату ми повідомимо окремо.</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
