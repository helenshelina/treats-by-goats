'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useCart } from '@/components/CartContext';
import ProductCard from '@/components/ProductCard';
import FiltersSidebar from '@/components/FiltersSidebar';
import type { Product } from '@/types';

type MilkFilter = 'all' | 'cow' | 'goat';
type TypeFilter = 'all' | 'soft' | 'salted' | 'grill';
type SortOption = 'featured' | 'price-asc' | 'price-desc';

type CatalogClientProps = {
  initialProducts: Product[];
};

type ProductWithCategory = Product & { category?: string };

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

const getMilkValue = (product: Product) =>
  ((product.milk ?? (product as ProductWithCategory).category ?? '') as string).toLowerCase();

const matchesProductType = (productType: string | undefined, selectedType: TypeFilter) => {
  if (selectedType === 'all') return true;

  const normalized = normalizeText(productType ?? '');

  switch (selectedType) {
    case 'soft':
      return /мя|м'я|soft|fresh|cream|слив|крем/.test(normalized);
    case 'salted':
      return /розс|сол|salt|brined|брин|сіль/.test(normalized);
    case 'grill':
      return /грил|grill|barbecue|for grill/.test(normalized);
    default:
      return true;
  }
};

export default function CatalogClient({ initialProducts }: CatalogClientProps) {
  const showFilters = false;
  const { addItem, hasItem } = useCart();

  const [query, setQuery] = useState('');
  const [onlyInStock, setOnlyInStock] = useState(true);
  const [selectedMilk, setSelectedMilk] = useState<MilkFilter>('all');
  const [selectedType, setSelectedType] = useState<TypeFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [activePreset, setActivePreset] = useState<'all' | 'cow' | 'goat' | 'soft' | 'grill'>('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showAddedToast, setShowAddedToast] = useState(false);
  const [modalCheckoutProductId, setModalCheckoutProductId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProduct) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedProduct(null);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedProduct]);

  useEffect(() => {
    if (!showAddedToast) {
      return;
    }

    const timer = window.setTimeout(() => setShowAddedToast(false), 2000);
    return () => window.clearTimeout(timer);
  }, [showAddedToast]);

  useEffect(() => {
    if (!modalCheckoutProductId) {
      return;
    }

    const timer = window.setTimeout(() => setModalCheckoutProductId(null), 3000);
    return () => window.clearTimeout(timer);
  }, [modalCheckoutProductId]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeText(query);

    const result = initialProducts.filter((product) => {
      const matchesMilk = selectedMilk === 'all' || getMilkValue(product) === selectedMilk;
      const matchesType = matchesProductType(product.type, selectedType);
      const matchesQuery =
        normalizedQuery.length === 0 ||
        [product.name, product.description, product.type ?? '', product.unit].some((value) =>
          normalizeText(value).includes(normalizedQuery),
        );
      const matchesStock = !onlyInStock || product.in_stock;

      return matchesMilk && matchesType && matchesQuery && matchesStock;
    });

    if (sortBy === 'price-asc') {
      return [...result].sort((a, b) => a.price - b.price);
    }

    if (sortBy === 'price-desc') {
      return [...result].sort((a, b) => b.price - a.price);
    }

    return result;
  }, [initialProducts, onlyInStock, query, selectedMilk, selectedType, sortBy]);

  const cowProducts = filteredProducts.filter((product) => getMilkValue(product) === 'cow');
  const goatProducts = filteredProducts.filter((product) => getMilkValue(product) === 'goat');
  // Дегустаційні набори не прив'язані до одного виду молока — не вписуються
  // ні в "від Феї", ні в "від Марти", тож показуємо їх окремо, щоб вони
  // взагалі не загубились (інакше випадають з обох фільтрів нижче).
  const tastingProducts = filteredProducts.filter((product) => getMilkValue(product) !== 'cow' && getMilkValue(product) !== 'goat');

  const handlePreset = (preset: 'all' | 'cow' | 'goat' | 'soft' | 'grill') => {
    setActivePreset(preset);

    if (preset === 'cow') {
      setSelectedMilk('cow');
      setSelectedType('all');
    } else if (preset === 'goat') {
      setSelectedMilk('goat');
      setSelectedType('all');
    } else if (preset === 'soft') {
      setSelectedMilk('all');
      setSelectedType('soft');
    } else if (preset === 'grill') {
      setSelectedMilk('all');
      setSelectedType('grill');
    } else {
      setSelectedMilk('all');
      setSelectedType('all');
    }
  };

  const handleAddFromModal = () => {
    if (!selectedProduct || hasItem(selectedProduct.id)) {
      return;
    }

    addItem(selectedProduct);
    setModalCheckoutProductId(selectedProduct.id);
    setShowAddedToast(true);
  };

  const selectedProductIngredients = selectedProduct?.ingredients;
  const isSelectedProductInCart = selectedProduct ? hasItem(selectedProduct.id) : false;
  const showModalCheckoutCta = selectedProduct ? modalCheckoutProductId === selectedProduct.id : false;

  return (
    <>
      <section className="mb-5 flex min-h-[46px] items-end border-b border-[var(--ink)] pb-1">
        <div className="ml-auto flex flex-wrap justify-end gap-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--mid)]">
          <button type="button" onClick={() => handlePreset('all')} className={`border-b border-transparent pb-2 transition ${activePreset === 'all' ? 'border-[var(--ink)] text-[var(--ink)]' : 'hover:text-[var(--ink)]'}`}>
            Всі
          </button>
          <button type="button" onClick={() => handlePreset('goat')} className={`border-b border-transparent pb-2 transition ${activePreset === 'goat' ? 'border-[var(--ink)] text-[var(--ink)]' : 'hover:text-[var(--ink)]'}`}>
            Від Феї 🐐
          </button>
          <button type="button" onClick={() => handlePreset('cow')} className={`border-b border-transparent pb-2 transition ${activePreset === 'cow' ? 'border-[var(--ink)] text-[var(--ink)]' : 'hover:text-[var(--ink)]'}`}>
            Від Марти 🐄
          </button>
          <button type="button" onClick={() => handlePreset('soft')} className={`border-b border-transparent pb-2 transition ${activePreset === 'soft' ? 'border-[var(--ink)] text-[var(--ink)]' : 'hover:text-[var(--ink)]'}`}>
            М&apos;які
          </button>
          <button type="button" onClick={() => handlePreset('grill')} className={`border-b border-transparent pb-2 transition ${activePreset === 'grill' ? 'border-[var(--ink)] text-[var(--ink)]' : 'hover:text-[var(--ink)]'}`}>
            Для гриля
          </button>
        </div>
      </section>

      <div className={showFilters ? 'main-layout grid gap-0 lg:grid-cols-[220px_1px_minmax(0,1fr)]' : 'grid grid-cols-1 gap-0'}>
        {showFilters ? (
          <>
            <aside className="sidebar hidden lg:block border-r border-[var(--rule)] pr-8 pt-4 pb-10">
              <FiltersSidebar
                query={query}
                setQuery={setQuery}
                onlyInStock={onlyInStock}
                setOnlyInStock={setOnlyInStock}
                selectedMilk={selectedMilk}
                setSelectedMilk={setSelectedMilk}
                selectedType={selectedType}
                setSelectedType={setSelectedType}
                sortBy={sortBy}
                setSortBy={setSortBy}
              />
            </aside>

            <div className="hidden lg:block" />
          </>
        ) : null}

        <div className={showFilters ? 'pt-3 pl-0 lg:pl-8' : 'pt-1 pl-0'}>
          {filteredProducts.length === 0 ? (
            <div className="rounded-none border border-[var(--rule)] bg-[var(--white)] px-6 py-10 text-center text-[12px] font-light text-[var(--mid)]">
              Нічого не знайшлося за вибраними фільтрами.
            </div>
          ) : (
            <>
              {tastingProducts.length > 0 ? (
                <section className="mb-10">
                  <div className="pt-1 mb-4">
                    <h2 className="text-[22px] font-black tracking-[-0.01em] text-[var(--ink)]">Набори 🎁</h2>
                  </div>
                  <div className="product-grid">
                    {tastingProducts.map((product) => <ProductCard key={product.id} product={product} onOpen={setSelectedProduct} />)}
                  </div>
                </section>
              ) : null}

              {goatProducts.length > 0 ? (
                <section className={tastingProducts.length > 0 ? 'mt-6' : 'mb-10'}>
                  {tastingProducts.length > 0 ? <div className="border-t border-[var(--ink)]" /> : null}
                  <div className="pt-1 mb-4">
                    <h2 className="text-[22px] font-black tracking-[-0.01em] text-[var(--ink)]">від Феї 🐐</h2>
                  </div>
                  <div className="product-grid">
                    {goatProducts.map((product) => <ProductCard key={product.id} product={product} onOpen={setSelectedProduct} />)}
                  </div>
                </section>
              ) : null}

              {cowProducts.length > 0 ? (
                <section className={goatProducts.length > 0 || tastingProducts.length > 0 ? 'mt-6' : ''}>
                  {goatProducts.length > 0 || tastingProducts.length > 0 ? <div className="border-t border-[var(--ink)]" /> : null}
                  <div className="pt-1 mb-4">
                    <h2 className="text-[22px] font-black tracking-[-0.01em] text-[var(--ink)]">від Марти 🐄</h2>
                  </div>
                  <div className="product-grid">
                    {cowProducts.map((product) => <ProductCard key={product.id} product={product} onOpen={setSelectedProduct} />)}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </div>

      {selectedProduct ? (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[var(--ink)]/30 p-4" onClick={() => setSelectedProduct(null)}>
          <div
            className="relative w-full max-w-[560px] overflow-y-auto border border-[var(--rule)] bg-[var(--white)] max-h-[90vh]"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              className="absolute right-4 top-4 text-[22px] leading-none text-[var(--mid)] hover:text-[var(--ink)]"
              aria-label="Закрити"
            >
              ×
            </button>

            <div className="p-5 sm:p-6">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--mid)]">{selectedProduct.type ?? 'Сир'}</p>
                <h2 className="mt-2 text-[28px] font-black uppercase leading-[1.05] tracking-[-0.01em] text-[var(--ink)]">{selectedProduct.name}</h2>
                <div className="mt-3 h-px w-12 bg-[var(--ink)]" />
              </div>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                <div className="sm:w-[180px] sm:flex-shrink-0">
                  {selectedProduct.image ? (
                    <Image
                      src={selectedProduct.image}
                      alt={selectedProduct.name}
                      width={180}
                      height={180}
                      className="h-[180px] w-full bg-[var(--bg)] object-contain p-2"
                    />
                  ) : (
                    <div className="flex h-[180px] w-full items-center justify-center bg-[var(--bg)] text-5xl">🧀</div>
                  )}
                </div>
                <p className="text-[14px] leading-6 text-[var(--mid)]">{selectedProduct.description}</p>
              </div>

              {selectedProductIngredients ? (
                <div className="mt-5 border-t border-[var(--rule)] pt-4">
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--ink)]">Склад</p>
                  <p className="mt-2 text-[12px] leading-6 text-[var(--mid)]">{selectedProductIngredients}</p>
                </div>
              ) : null}

              <div className="mt-5 border-t border-[var(--rule)] pt-4">
                <div className="flex items-end justify-end gap-3">
                  <div className="text-[11px] font-light text-[var(--mid)]">{selectedProduct.unit}</div>
                  <div className="text-[23px] font-black text-[var(--ink)]">{selectedProduct.price} грн</div>
                </div>
                <p className="mt-2 text-[12px] leading-6 text-[var(--mid)]">⚖️ Точна сума уточнюється після зважування перед відправкою</p>
              </div>

              <div className="mt-5 flex items-center">
                {showModalCheckoutCta ? (
                  <Link href="/checkout" className="outline-button flex-1 bg-[var(--ink)] text-center text-[var(--white)] hover:bg-[var(--ink)] hover:text-[var(--white)]">
                    Оформити замовлення
                  </Link>
                ) : isSelectedProductInCart ? (
                  <span className="outline-button flex-1 cursor-default border-[var(--rule)] text-center text-[var(--mid)]">
                    В кошику ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleAddFromModal}
                    className="outline-button flex-1"
                  >
                    ДОДАТИ В КОШИК
                  </button>
                )}
              </div>
            </div>
              </div>
        </div>
      ) : null}

      {showAddedToast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[1100] flex justify-center px-4">
          <div className="border border-[var(--ink)] bg-[var(--white)] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink)] shadow-[0_8px_30px_rgba(17,17,17,0.12)]">
            Додано до кошика ✓
          </div>
        </div>
      ) : null}
    </>
  );
}
