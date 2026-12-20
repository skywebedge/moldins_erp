'use client';

import React, { useState, useEffect } from 'react';
import { X, Plus } from 'lucide-react';
import { Button } from '../ui/Button';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

export const RECIPE_UNIT_OPTIONS = [
  { value: 'kg', label: 'KG' },
  { value: 'gram', label: 'GRAM' },
  { value: 'litre', label: 'LITRE' },
  { value: 'cft', label: 'CFT' },
  { value: 'tonne', label: 'TONNE' },
  { value: 'nos', label: 'NOS' },
] as const;

export function calculateRecipeMixTotals(
  items: { rawMaterialId: string; quantity: string; unit: string }[],
  rawMaterials: { id: string; name: string }[]
) {
  let dryWeight = 0;
  let waterL = 0;

  items.forEach((item) => {
    const mat = rawMaterials.find((m) => m.id === item.rawMaterialId);
    const name = (mat?.name || '').toLowerCase();
    const unit = (item.unit || '').toLowerCase();
    const isWater =
      name.includes('water') ||
      name.includes('pani') ||
      unit === 'litre' ||
      unit === 'liter' ||
      unit === 'l';
    const q = parseFloat(item.quantity) || 0;

    if (isWater) {
      waterL += q;
    } else if (unit === 'gram' || unit === 'g') {
      dryWeight += q / 1000;
    } else if (unit === 'tonne' || unit === 'ton') {
      dryWeight += q * 1000;
    } else if (unit === 'kg') {
      dryWeight += q;
    }
  });

  return { dryWeight, waterL };
}

export interface MaterialCategorySimple {
  id: string;
  name: string;
  nameHindi?: string | null;
}

interface QuickAddRawMaterialModalProps {
  isOpen: boolean;
  initialName?: string;
  categories: MaterialCategorySimple[];
  onClose: () => void;
  onCreated: (
    material: { id: string; name: string; nameHindi: string | null; unit: string },
    newCategory?: MaterialCategorySimple
  ) => void;
}

export const QuickAddRawMaterialModal: React.FC<QuickAddRawMaterialModalProps> = ({
  isOpen,
  initialName = '',
  categories,
  onClose,
  onCreated,
}) => {
  const { lang } = useLanguage();
  const toast = useToast();

  const [name, setName] = useState(initialName);
  const [unit, setUnit] = useState('KG');
  const [categoryId, setCategoryId] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setName(initialName);
    const lower = initialName.toLowerCase();
    if (lower.includes('water') || lower.includes('liquid') || lower.includes('oil')) {
      setUnit('LITRE');
    } else if (lower.includes('hardener') || lower.includes('chemical') || lower.includes('color') || lower.includes('pigment')) {
      setUnit('KG');
    } else {
      setUnit('KG');
    }
    const chemCat = categories.find(
      (c) => c.name.toLowerCase().includes('chem') || c.name.toLowerCase().includes('addit')
    );
    if ((lower.includes('hardener') || lower.includes('chem')) && chemCat) {
      setCategoryId(chemCat.id);
    } else if (categories.length > 0) {
      setCategoryId(categories[0].id);
    } else {
      setCategoryId('');
    }
    setErr('');
  }, [isOpen, initialName, categories]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setErr(lang === 'hi' ? 'सामग्री का नाम कम से कम 2 अक्षर का होना चाहिए' : 'Material name must be at least 2 characters');
      return;
    }

    try {
      setSaving(true);
      setErr('');
      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      let resolvedCatId = categoryId;
      let createdCat: MaterialCategorySimple | undefined;

      if (!resolvedCatId) {
        const catRes = await fetch('/api/raw-materials/categories', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ name: 'General' }),
        });
        const catJson = await catRes.json();
        if (catJson.success && catJson.data?.id) {
          resolvedCatId = catJson.data.id;
          createdCat = catJson.data;
        } else {
          throw new Error(catJson.message || 'Failed to create default category');
        }
      }

      const res = await fetch('/api/raw-materials', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: cleanName,
          categoryId: resolvedCatId,
          unit,
          minStock: 0,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.message || 'Failed to create raw material');
      }

      toast.success(
        lang === 'hi' ? 'नया कच्चा माल जुड़ गया!' : 'Raw material added!',
        `${json.data.name} [${json.data.unit}]`
      );
      onCreated(json.data, createdCat);
      onClose();
    } catch (error: any) {
      setErr(error.message || 'Error saving raw material');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-surface border border-border rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-page">
          <h3 className="text-sm font-semibold text-text-primary">
            {lang === 'hi' ? 'नया कच्चा माल जोड़ें (Raw Material Master)' : 'Add New Raw Material'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {err && (
            <div className="p-2.5 text-xs bg-danger-bg text-danger border border-danger/20 rounded">
              {err}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-text-primary mb-1">
              {lang === 'hi' ? 'सामग्री का नाम *' : 'Material Name *'}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lang === 'hi' ? 'जैसे: Hardener, Cement, Sand' : 'e.g. Hardener, Cement, Fly Ash'}
              className="w-full h-9 px-3 text-sm bg-page text-text-primary border border-border rounded focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-primary mb-1">
                {lang === 'hi' ? 'डिफ़ॉल्ट यूनिट *' : 'Default Unit *'}
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full h-9 px-2.5 text-sm bg-page text-text-primary border border-border rounded focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
              >
                <option value="KG">KG</option>
                <option value="GRAM">GRAM</option>
                <option value="LITRE">LITRE</option>
                <option value="CFT">CFT</option>
                <option value="TONNE">TONNE</option>
                <option value="NOS">NOS</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-text-primary mb-1">
                {lang === 'hi' ? 'श्रेणी (Category)' : 'Category'}
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-9 px-2.5 text-sm bg-page text-text-primary border border-border rounded focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
              >
                {categories.length === 0 ? (
                  <option value="">General (Auto)</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={saving}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              {lang === 'hi' ? 'जोड़ें और चुनें' : 'Add & Select'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
