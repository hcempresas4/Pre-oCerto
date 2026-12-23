import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { CategoryDefinition } from '../types/domain';
import { CategoryIcon } from './CategoryIcon';

interface CategoryPickerProps {
  categories: CategoryDefinition[];
  categoryId: string;
  subcategory: string;
  subSubcategory?: string;
  onChangeCategory: (nextCatId: string) => void;
  onChangeSubcategory: (nextSub: string) => void;
  onChangeSubSubcategory?: (nextSubSub: string) => void;
}

export const CategoryPicker: React.FC<CategoryPickerProps> = ({
  categories,
  categoryId,
  subcategory,
  subSubcategory = '',
  onChangeCategory,
  onChangeSubcategory,
  onChangeSubSubcategory,
}) => {
  const [filterText, setFilterText] = useState('');

  const filteredCategories = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (cat) =>
        cat.name.toLowerCase().includes(q) ||
        cat.shortName.toLowerCase().includes(q) ||
        cat.subcategories.some((s) => s.toLowerCase().includes(q))
    );
  }, [categories, filterText]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) || categories[0],
    [categories, categoryId]
  );

  const nestedOptions = useMemo(() => {
    if (!selectedCategory?.nestedSubcategories || !subcategory) return [];
    return selectedCategory.nestedSubcategories[subcategory] || [];
  }, [selectedCategory, subcategory]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#0B2545]">
            Procurar categoria ou subcategoria
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Ex.: arroz, cimento, portátil, pneus..."
              className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#0B2545] flex items-center gap-1.5">
            {selectedCategory && <CategoryIcon iconKey={selectedCategory.iconKey} className="h-3.5 w-3.5 text-[#1D4ED8]" />}
            Categoria *
          </label>
          <select
            value={categoryId}
            onChange={(e) => {
              onChangeCategory(e.target.value);
              onChangeSubcategory('');
              onChangeSubSubcategory?.('');
            }}
            required
            className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            {filteredCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
            {filteredCategories.length === 0 && (
              <option value={categoryId}>
                {selectedCategory?.name || 'Sem resultados na pesquisa'}
              </option>
            )}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#0B2545]">Subcategoria</label>
          <select
            value={subcategory}
            onChange={(e) => {
              onChangeSubcategory(e.target.value);
              onChangeSubSubcategory?.('');
            }}
            className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            <option value="">Selecionar subcategoria (opcional)</option>
            {(selectedCategory?.subcategories || []).map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        {onChangeSubSubcategory && (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#0B2545]">Sub-subcategoria (opcional)</label>
            {nestedOptions.length > 0 ? (
              <select
                value={subSubcategory}
                onChange={(e) => onChangeSubSubcategory(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
              >
                <option value="">Nível adicional opcional</option>
                {nestedOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={subSubcategory}
                onChange={(e) => onChangeSubSubcategory(e.target.value)}
                maxLength={80}
                placeholder="Ex.: Grão longo, Sem fio, 4G..."
                className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
