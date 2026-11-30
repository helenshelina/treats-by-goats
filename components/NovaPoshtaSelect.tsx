'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NpCity, NpWarehouse } from '@/types';

type NovaPoshtaSelectProps = {
  initialCity?: NpCity | null;
  initialWarehouse?: NpWarehouse | null;
  onCityChange: (city: NpCity | null) => void;
  onWarehouseChange: (warehouse: NpWarehouse | null) => void;
};

export default function NovaPoshtaSelect({
  initialCity = null,
  initialWarehouse = null,
  onCityChange,
  onWarehouseChange,
}: NovaPoshtaSelectProps) {
  const [cityQuery, setCityQuery] = useState(initialCity?.description ?? '');
  const [cityOptions, setCityOptions] = useState<NpCity[]>([]);
  const [selectedCity, setSelectedCity] = useState<NpCity | null>(initialCity);

  const [warehouseQuery, setWarehouseQuery] = useState(
    initialWarehouse ? `№ ${initialWarehouse.number} · ${initialWarehouse.description}` : '',
  );
  const [warehouseOptions, setWarehouseOptions] = useState<NpWarehouse[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState<NpWarehouse | null>(initialWarehouse);

  const [isLoadingCities, setIsLoadingCities] = useState(false);
  const [isLoadingWarehouses, setIsLoadingWarehouses] = useState(false);

  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [warehouseDropdownOpen, setWarehouseDropdownOpen] = useState(false);

  const [cityError, setCityError] = useState<string | null>(null);
  const [warehouseError, setWarehouseError] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocumentMouseDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setCityDropdownOpen(false);
        setWarehouseDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', onDocumentMouseDown);
    return () => {
      document.removeEventListener('mousedown', onDocumentMouseDown);
    };
  }, []);

  const [prevInitialCity, setPrevInitialCity] = useState(initialCity);
  if (initialCity !== prevInitialCity) {
    setPrevInitialCity(initialCity);
    setSelectedCity(initialCity);
    setCityQuery(initialCity?.description ?? '');
  }

  const [prevInitialWarehouse, setPrevInitialWarehouse] = useState(initialWarehouse);
  if (initialWarehouse !== prevInitialWarehouse) {
    setPrevInitialWarehouse(initialWarehouse);
    setSelectedWarehouse(initialWarehouse);
    setWarehouseQuery(initialWarehouse ? `№ ${initialWarehouse.number} · ${initialWarehouse.description}` : '');
  }

  const loadWarehouses = useCallback(async (cityRef: string) => {
    setWarehouseError(null);
    setIsLoadingWarehouses(true);

    try {
      const response = await fetch(`/api/novaposhta/warehouses?cityRef=${encodeURIComponent(cityRef)}`);
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error ?? 'Не вдалося завантажити відділення');
      }

      setWarehouseOptions(payload as NpWarehouse[]);
    } catch {
      setWarehouseError('Помилка завантаження, спробуйте ще раз');
      setWarehouseOptions([]);
    } finally {
      setIsLoadingWarehouses(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCity && cityQuery === selectedCity.description) {
      return;
    }

    const query = cityQuery.trim();

    if (query.length < 2) {
      // Guard clause inside a debounced-fetch effect (needs the effect's cleanup
      // to cancel in-flight requests) — not a simple prop-sync, so left as-is.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCityOptions([]);
      setIsLoadingCities(false);
      setCityError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCityError(null);
      setIsLoadingCities(true);

      try {
        const response = await fetch(`/api/novaposhta/cities?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.error ?? 'Не вдалося завантажити міста');
        }

        setCityOptions(payload as NpCity[]);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }

        setCityError('Помилка завантаження, спробуйте ще раз');
        setCityOptions([]);
      } finally {
        setIsLoadingCities(false);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cityQuery, selectedCity]);

  const filteredWarehouses = useMemo(() => {
    const query = warehouseQuery.trim().toLowerCase();

    if (!query) {
      return warehouseOptions;
    }

    return warehouseOptions.filter((warehouse) => {
      return `${warehouse.number} ${warehouse.description}`.toLowerCase().includes(query);
    });
  }, [warehouseOptions, warehouseQuery]);

  function handleCityInputChange(value: string) {
    setCityQuery(value);
    setCityDropdownOpen(true);

    if (selectedCity) {
      setSelectedCity(null);
      onCityChange(null);
    }

    if (selectedWarehouse) {
      setSelectedWarehouse(null);
      onWarehouseChange(null);
    }

    setWarehouseQuery('');
    setWarehouseOptions([]);
    setWarehouseError(null);
  }

  async function handleCitySelect(city: NpCity) {
    setSelectedCity(city);
    setCityQuery(city.description);
    setCityDropdownOpen(false);
    onCityChange(city);

    if (selectedWarehouse) {
      setSelectedWarehouse(null);
      onWarehouseChange(null);
    }

    setWarehouseQuery('');
    setWarehouseOptions([]);
    await loadWarehouses(city.ref);
  }

  function handleWarehouseInputChange(value: string) {
    setWarehouseQuery(value);
    setWarehouseDropdownOpen(true);

    if (selectedWarehouse) {
      setSelectedWarehouse(null);
      onWarehouseChange(null);
    }
  }

  function handleWarehouseSelect(warehouse: NpWarehouse) {
    setSelectedWarehouse(warehouse);
    setWarehouseQuery(`№ ${warehouse.number} · ${warehouse.description}`);
    setWarehouseDropdownOpen(false);
    onWarehouseChange(warehouse);
  }

  return (
    <div ref={rootRef} className="space-y-4">
      <div className="relative">
        <label className="mb-1 block text-sm font-semibold text-[var(--ink)]">Місто</label>
        <input
          value={cityQuery}
          onChange={(event) => handleCityInputChange(event.target.value)}
          onFocus={() => setCityDropdownOpen(true)}
          className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)]"
          placeholder="Введіть місто"
        />

        {cityDropdownOpen ? (
          <div className="absolute left-0 right-0 z-50 mt-1 max-h-64 overflow-auto rounded-2xl border border-[var(--rule)] bg-white shadow-lg">
            {isLoadingCities ? <p className="px-3 py-2 text-sm text-[var(--mid)]">Завантаження...</p> : null}

            {!isLoadingCities && cityOptions.length === 0 ? (
              <p className="px-3 py-2 text-sm text-[var(--mid)]">Нічого не знайдено</p>
            ) : null}

            {!isLoadingCities
              ? cityOptions.map((city) => (
                  <button
                    key={city.ref}
                    type="button"
                    onClick={() => void handleCitySelect(city)}
                    className="block w-full border-b border-[var(--rule)] px-3 py-2 text-left text-sm text-[var(--ink)] last:border-b-0 hover:bg-[var(--bg)]"
                  >
                    {city.description}
                  </button>
                ))
              : null}
          </div>
        ) : null}

        {cityError ? <p className="mt-1 text-sm text-red-600">{cityError}</p> : null}
      </div>

      <div className="relative">
        <label className="mb-1 block text-sm font-semibold text-[var(--ink)]">Відділення Нової Пошти</label>
        <input
          value={warehouseQuery}
          onChange={(event) => handleWarehouseInputChange(event.target.value)}
          onFocus={() => {
            setWarehouseDropdownOpen(true);
            if (selectedCity?.ref && !selectedWarehouse && warehouseOptions.length === 0 && !isLoadingWarehouses) {
              void loadWarehouses(selectedCity.ref);
            }
          }}
          disabled={!selectedCity}
          className="w-full rounded-2xl border border-[var(--rule)] bg-[var(--bg)] px-3 py-2 outline-none focus:border-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50"
          placeholder="Оберіть відділення"
        />

        {warehouseDropdownOpen && selectedCity ? (
          <div className="absolute left-0 right-0 z-50 mt-1 max-h-64 overflow-auto rounded-2xl border border-[var(--rule)] bg-white shadow-lg">
            {isLoadingWarehouses ? <p className="px-3 py-2 text-sm text-[var(--mid)]">Завантаження...</p> : null}

            {!isLoadingWarehouses && filteredWarehouses.length === 0 ? (
              <p className="px-3 py-2 text-sm text-[var(--mid)]">Нічого не знайдено</p>
            ) : null}

            {!isLoadingWarehouses
              ? filteredWarehouses.map((warehouse) => (
                  <button
                    key={warehouse.ref}
                    type="button"
                    onClick={() => handleWarehouseSelect(warehouse)}
                    className="block w-full border-b border-[var(--rule)] px-3 py-2 text-left text-sm text-[var(--ink)] last:border-b-0 hover:bg-[var(--bg)]"
                  >
                    {`№ ${warehouse.number} · ${warehouse.description}`}
                  </button>
                ))
              : null}
          </div>
        ) : null}

        {warehouseError ? <p className="mt-1 text-sm text-red-600">{warehouseError}</p> : null}
      </div>
    </div>
  );
}
