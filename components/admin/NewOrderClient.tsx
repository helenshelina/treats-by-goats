'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

type CalcProduct = { id: string; name: string; price: number; weight: number | null; milk: 'cow' | 'goat' | null };
type CityOption = { ref: string; description: string };
type WarehouseOption = { ref: string; description: string; number: string };

type ClientOption = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  nova_poshta_city: string | null;
  nova_poshta_warehouse: string | null;
  city_ref: string | null;
  warehouse_ref: string | null;
};

type InitialClient = ClientOption | null;

const MILK_EMOJI: Record<string, string> = { goat: '🐐', cow: '🐄' };

function parseWeight(raw: string): number {
  const value = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function formatMoney(value: number) {
  return `${Math.round(value)} грн`;
}

export default function NewOrderClient({
  products,
  initialClient,
  clients,
}: {
  products: CalcProduct[];
  initialClient: InitialClient;
  clients: ClientOption[];
}) {
  const router = useRouter();

  const [firstName, setFirstName] = useState(initialClient?.first_name ?? '');
  const [lastName, setLastName] = useState(initialClient?.last_name ?? '');
  const [phone, setPhone] = useState(initialClient?.phone ?? '');

  const [cityQuery, setCityQuery] = useState('');
  const [cityOptions, setCityOptions] = useState<CityOption[]>([]);
  const [selectedCity, setSelectedCity] = useState<CityOption | null>(
    initialClient?.city_ref && initialClient?.nova_poshta_city
      ? { ref: initialClient.city_ref, description: initialClient.nova_poshta_city }
      : null,
  );

  const [warehouseQuery, setWarehouseQuery] = useState('');
  const [warehouseOptions, setWarehouseOptions] = useState<WarehouseOption[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState<WarehouseOption | null>(
    initialClient?.warehouse_ref && initialClient?.nova_poshta_warehouse
      ? { ref: initialClient.warehouse_ref, description: initialClient.nova_poshta_warehouse, number: '' }
      : null,
  );

  const [weights, setWeights] = useState<Record<string, string>>({});
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [matchedClientId, setMatchedClientId] = useState<string | null>(initialClient?.id ?? null);
  const [matchedName, setMatchedName] = useState<string | null>(
    initialClient ? `${initialClient.first_name ?? ''} ${initialClient.last_name ?? ''}`.trim() || 'Клієнт' : null,
  );

  // Єдине місце, де дані клієнта (з дропдауна чи з автопошуку за телефоном)
  // розкладаються по полях форми. overwrite=true (явний вибір з дропдауна) —
  // повністю заміняє всі поля даними обраного клієнта, інакше лишались би
  // дані попередньо обраного клієнта там, де вона вже щось вписала.
  // overwrite=false (автопошук під час набору телефону) — підставляє тільки
  // порожні поля, щоб не затирати те, що вона вже почала вводити вручну.
  function applyClient(client: ClientOption, overwrite: boolean) {
    setMatchedClientId(client.id);
    setMatchedName(`${client.first_name ?? ''} ${client.last_name ?? ''}`.trim() || 'Клієнт');
    const city = client.city_ref && client.nova_poshta_city
      ? { ref: client.city_ref, description: client.nova_poshta_city }
      : null;
    const warehouse = client.warehouse_ref && client.nova_poshta_warehouse
      ? { ref: client.warehouse_ref, description: client.nova_poshta_warehouse, number: '' }
      : null;

    if (overwrite) {
      setFirstName(client.first_name ?? '');
      setLastName(client.last_name ?? '');
      setPhone(client.phone ?? '');
      setSelectedCity(city);
      setSelectedWarehouse(warehouse);
    } else {
      setFirstName((prev) => prev || client.first_name || '');
      setLastName((prev) => prev || client.last_name || '');
      if (city) setSelectedCity(city);
      if (warehouse) setSelectedWarehouse(warehouse);
    }
  }

  function handlePickClient(id: string) {
    if (!id) {
      setMatchedClientId(null);
      setMatchedName(null);
      setFirstName('');
      setLastName('');
      setPhone('');
      setSelectedCity(null);
      setSelectedWarehouse(null);
      setCityQuery('');
      setWarehouseQuery('');
      return;
    }
    const client = clients.find((c) => c.id === id);
    if (client) applyClient(client, true);
  }

  // Поки вводимо телефон отримувача — шукаємо, чи такий клієнт уже є в базі,
  // і підтягуємо його дані (та адресу НП), щоб не вводити все наново.
  // Підставляємо тільки порожні поля — те, що вона вже написала, не чіпаємо.
  useEffect(() => {
    if (initialClient && phone === initialClient.phone) return;
    if (matchedClientId) return;

    let cancelled = false;
    const digits = phone.replace(/\D/g, '');

    const timer = setTimeout(async () => {
      if (digits.length < 9) return;

      try {
        const res = await fetch(`/api/admin/clients/lookup?phone=${encodeURIComponent(phone)}`);
        const data = await res.json();
        if (cancelled) return;
        const client = data.client as ClientOption | null;
        if (client) applyClient(client, false);
      } catch {
        // мовчки ігноруємо — це лише зручність, не критична дія
      }
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);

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

  async function searchCities(q: string) {
    setCityQuery(q);
    setSelectedCity(null);
    if (q.trim().length < 2) {
      setCityOptions([]);
      return;
    }
    const res = await fetch(`/api/novaposhta/cities?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    setCityOptions(Array.isArray(data) ? data : []);
  }

  async function searchWarehouses(q: string) {
    setWarehouseQuery(q);
    setSelectedWarehouse(null);
    if (!selectedCity) {
      setWarehouseOptions([]);
      return;
    }
    const res = await fetch(`/api/novaposhta/warehouses?cityRef=${selectedCity.ref}&q=${encodeURIComponent(q)}`);
    const data = await res.json();
    setWarehouseOptions(Array.isArray(data) ? data : []);
  }

  async function handleSubmit() {
    setError(null);
    if (!firstName.trim()) {
      setError('Вкажіть імʼя клієнта');
      return;
    }
    if (!hasAny) {
      setError('Додайте хоча б одну позицію з вагою');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: matchedClientId ?? undefined,
          first_name: firstName,
          last_name: lastName,
          phone,
          city_ref: selectedCity?.ref ?? null,
          city_name: selectedCity?.description ?? null,
          warehouse_ref: selectedWarehouse?.ref ?? null,
          warehouse_name: selectedWarehouse?.description ?? null,
          comment: comment.trim() || null,
          items: rows.filter((r) => r.weightGrams > 0).map((r) => ({ name: r.product.name, weight_grams: r.weightGrams, milk: r.product.milk })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Не вдалося створити замовлення');
      router.push(`/admin/orders/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося створити замовлення');
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Нове замовлення</h1>

      <h2 className="mt-6 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--mid)]">Клієнт</h2>
      <div className="mt-2 space-y-2">
        <select
          value={matchedClientId ?? ''}
          onChange={(e) => handlePickClient(e.target.value)}
          className="w-full border border-[var(--rule)] px-3 py-2 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
        >
          <option value="">— Новий клієнт —</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim() || 'Без імені'}
              {c.phone ? ` — ${c.phone}` : ''}
            </option>
          ))}
        </select>
        <input
          placeholder="Телефон (+380...)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full border border-[var(--rule)] px-3 py-2 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
        />
        <input
          placeholder="Імʼя"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          className="w-full border border-[var(--rule)] px-3 py-2 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
        />
        <input
          placeholder="Прізвище"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          className="w-full border border-[var(--rule)] px-3 py-2 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
        />
        {matchedClientId && (
          <p className="text-[11px] text-[var(--mid)]">✓ {matchedName} — дані підставлено, можна відредагувати.</p>
        )}
      </div>

      <h2 className="mt-6 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--mid)]">Нова Пошта</h2>
      <div className="mt-2 space-y-2">
        <div className="relative">
          <input
            placeholder="Місто"
            value={selectedCity ? selectedCity.description : cityQuery}
            onChange={(e) => searchCities(e.target.value)}
            className="w-full border border-[var(--rule)] px-3 py-2 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
          />
          {cityOptions.length > 0 && !selectedCity && (
            <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto border border-[var(--rule)] bg-[var(--white)]">
              {cityOptions.map((c) => (
                <li key={c.ref}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCity(c);
                      setCityOptions([]);
                    }}
                    className="block w-full px-3 py-2 text-left text-[13px] text-[var(--ink)] hover:bg-[var(--bg)]"
                  >
                    {c.description}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {selectedCity && (
          <div className="relative">
            <input
              placeholder="Відділення"
              value={selectedWarehouse ? selectedWarehouse.description : warehouseQuery}
              onChange={(e) => searchWarehouses(e.target.value)}
              onFocus={() => searchWarehouses(warehouseQuery)}
              className="w-full border border-[var(--rule)] px-3 py-2 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
            />
            {warehouseOptions.length > 0 && !selectedWarehouse && (
              <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto border border-[var(--rule)] bg-[var(--white)]">
                {warehouseOptions.map((w) => (
                  <li key={w.ref}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWarehouse(w);
                        setWarehouseOptions([]);
                      }}
                      className="block w-full px-3 py-2 text-left text-[13px] text-[var(--ink)] hover:bg-[var(--bg)]"
                    >
                      {w.description}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <h2 className="mt-6 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--mid)]">Сир</h2>
      <ul className="mt-2 divide-y divide-[var(--rule)]">
        {rows.map(({ product, lineTotal }) => (
          <li key={product.id} className="flex items-center gap-2 py-3">
            <div className="min-w-0 flex-1 basis-0 text-[13px] font-medium text-[var(--ink)]">
              {MILK_EMOJI[product.milk ?? ''] ?? ''} {product.name}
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

      <h2 className="mt-6 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--mid)]">Коментар (нотатка собі)</h2>
      <textarea
        placeholder="Наприклад: подзвонити увечері, важлива дата відправки..."
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={2}
        className="mt-2 w-full border border-[var(--rule)] px-3 py-2 text-base text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none"
      />

      <div className="mt-4 border-y border-[var(--rule)] py-4 text-center">
        <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--mid)]">Разом</div>
        <div className="text-[28px] font-black text-[var(--ink)]">{formatMoney(total)}</div>
      </div>

      {error && <p className="mt-3 text-[12px] text-red-600">{error}</p>}

      <button
        type="button"
        disabled={submitting}
        onClick={handleSubmit}
        className="mt-4 w-full border border-[var(--ink)] py-3 text-[11px] font-black uppercase tracking-[0.14em] text-[var(--ink)] disabled:opacity-40"
      >
        {submitting ? 'Створюємо…' : 'Створити замовлення'}
      </button>
    </div>
  );
}
