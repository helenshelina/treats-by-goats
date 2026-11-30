'use client';

import type { Dispatch, SetStateAction } from 'react';

type MilkFilter = 'all' | 'cow' | 'goat';
type TypeFilter = 'all' | 'soft' | 'salted' | 'grill';
type SortOption = 'featured' | 'price-asc' | 'price-desc';

type FiltersSidebarProps = {
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
  onlyInStock: boolean;
  setOnlyInStock: Dispatch<SetStateAction<boolean>>;
  selectedMilk: MilkFilter;
  setSelectedMilk: Dispatch<SetStateAction<MilkFilter>>;
  selectedType: TypeFilter;
  setSelectedType: Dispatch<SetStateAction<TypeFilter>>;
  sortBy: SortOption;
  setSortBy: Dispatch<SetStateAction<SortOption>>;
};

export default function FiltersSidebar({
  query,
  setQuery,
  onlyInStock,
  setOnlyInStock,
  selectedMilk,
  setSelectedMilk,
  selectedType,
  setSelectedType,
  sortBy,
  setSortBy,
}: FiltersSidebarProps) {
  return (
    <aside className="hidden lg:block">
      <div className="space-y-9" style={{ width: '220px' }}>
        <div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.22em] text-[var(--ink)]">Пошук</h3>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Пошук товарів"
            className="mt-3 w-full rounded-none border border-[var(--rule)] bg-transparent px-3 py-2 text-[12px] text-[var(--ink)] outline-none transition focus:border-[var(--ink)]"
          />
        </div>

        <div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.22em] text-[var(--ink)]">Молоко</h3>
          <div className="mt-3 space-y-2 text-[12px] text-[var(--mid)]">
            <label className="flex items-center gap-2">
              <input type="radio" name="milk" checked={selectedMilk === 'all'} onChange={() => setSelectedMilk('all')} />
              <span>Всі</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="milk" checked={selectedMilk === 'cow'} onChange={() => setSelectedMilk('cow')} />
              <span>Коров&apos;яче</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="milk" checked={selectedMilk === 'goat'} onChange={() => setSelectedMilk('goat')} />
              <span>Козяче</span>
            </label>
          </div>
        </div>

        <div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.22em] text-[var(--ink)]">Категорія</h3>
          <div className="mt-3 space-y-2 text-[12px] text-[var(--mid)]">
            <label className="flex items-center gap-2">
              <input type="radio" name="type" checked={selectedType === 'all'} onChange={() => setSelectedType('all')} />
              <span>Всі</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="type" checked={selectedType === 'soft'} onChange={() => setSelectedType('soft')} />
              <span>М&apos;які</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="type" checked={selectedType === 'salted'} onChange={() => setSelectedType('salted')} />
              <span>Розсільні</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="type" checked={selectedType === 'grill'} onChange={() => setSelectedType('grill')} />
              <span>Для гриля</span>
            </label>
          </div>
        </div>

        <div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.22em] text-[var(--ink)]">Наявність</h3>
          <div className="mt-3 space-y-2 text-[12px] text-[var(--mid)]">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={onlyInStock} onChange={(event) => setOnlyInStock(event.target.checked)} />
              <span className="text-[12px] font-medium text-[var(--ink)]">В наявності</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" />
              <span className="text-[12px] font-medium text-[var(--ink)]">Мало залишилось</span>
            </label>
          </div>
        </div>

        <div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.22em] text-[var(--ink)]">Ціна</h3>
          <div className="mt-4 px-1">
            <input type="range" min={0} max={500} defaultValue={180} className="w-full accent-[var(--ink)]" readOnly />
            <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--mid)]">
              <span>0 грн</span>
              <span>500 грн</span>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-[9px] font-black uppercase tracking-[0.22em] text-[var(--ink)]">Сортувати</h3>
          <div className="mt-3 space-y-2 text-[12px] text-[var(--mid)]">
            <label className="flex items-center gap-2">
              <input type="radio" name="sort" checked={sortBy === 'featured'} onChange={() => setSortBy('featured')} />
              <span>За популярністю</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="sort" checked={sortBy === 'price-asc'} onChange={() => setSortBy('price-asc')} />
              <span>Ціна: зростання</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="sort" checked={sortBy === 'price-desc'} onChange={() => setSortBy('price-desc')} />
              <span>Ціна: спадання</span>
            </label>
          </div>
        </div>
      </div>
    </aside>
  );
}
