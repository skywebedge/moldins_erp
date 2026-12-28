'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '../../../../components/layout/AppShell';
import { PageHeader } from '../../../../components/layout/PageHeader';
import { Card } from '../../../../components/ui/Card';
import { FormField } from '../../../../components/ui/FormField';
import { ImageUploadField } from '../../../../components/ui/ImageUploadField';
import { Button } from '../../../../components/ui/Button';
import { Badge } from '../../../../components/ui/Badge';
import { useLanguage } from '../../../../context/LanguageContext';
import { formatCurrency, formatIndianNumber } from '../../../../lib/formatters';
import {
  HardHat,
  ArrowLeft,
  Check,
  Shield,
  Wrench,
  Package,
  Layers,
  Scale,
  Calculator,
  Info,
  Plus,
} from 'lucide-react';
import { ConsumableItem } from '../page';

const CONSUMABLES_STORAGE_KEY = 'moldins_store_consumables_v2';
const CUSTOM_CATEGORIES_KEY = 'moldins_store_custom_categories_v1';

const DEFAULT_CATEGORIES = [
  {
    value: 'SAFETY_PPE',
    labelEn: 'Safety & PPE (Gloves, Helmets, Boots)',
    labelHi: 'सुरक्षा किट व ग्लव्स (Safety & PPE)',
  },
  {
    value: 'STORE_TOOLS',
    labelEn: 'Tools & Equipment (Trowels, Blades)',
    labelHi: 'टूल्स व औजार (Tools & Equipment)',
  },
  {
    value: 'CONSUMABLES',
    labelEn: 'Store Consumables (Oil, Grease, Wire)',
    labelHi: 'फैक्ट्री उपभोग्य (Store Consumables)',
  },
];

const INITIAL_FALLBACK_CONSUMABLES: ConsumableItem[] = [];

export default function AddStoreItemPage() {
  const router = useRouter();
  const { lang, t } = useLanguage();

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<string>('SAFETY_PPE');
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryNotice, setCategoryNotice] = useState('');
  const [unit, setUnit] = useState('Pairs');
  const [inwardQty, setInwardQty] = useState<number | string>('');
  const [usedQty, setUsedQty] = useState<number | string>('0');
  const [minStock, setMinStock] = useState<number | string>('10');
  const [costPerUnit, setCostPerUnit] = useState<number | string>('');
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const builtInSet = new Set(DEFAULT_CATEGORIES.map((c) => c.value));
    const collected = new Set<string>();

    try {
      const saved = localStorage.getItem(CUSTOM_CATEGORIES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed.forEach((c) => {
            if (typeof c === 'string' && c.trim() && !builtInSet.has(c.trim())) {
              collected.add(c.trim());
            }
          });
        }
      }
    } catch {}

    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
        : null;
    fetch('/api/store-consumables?limit=500', {
      credentials: 'include',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          json.data.forEach((item: any) => {
            const cat = String(item.category || '').trim();
            if (cat && !builtInSet.has(cat)) {
              collected.add(cat);
            }
          });
        }
        setCustomCategories(Array.from(collected).sort((a, b) => a.localeCompare(b)));
      })
      .catch(() => {
        setCustomCategories(Array.from(collected).sort((a, b) => a.localeCompare(b)));
      });
  }, []);

  const handleAddCustomCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();

    // Check if matches built-in category
    const builtInMatch = DEFAULT_CATEGORIES.find(
      (c) =>
        c.value.toLowerCase() === lower ||
        c.labelEn.toLowerCase() === lower ||
        c.labelHi.toLowerCase() === lower
    );
    if (builtInMatch) {
      setCategory(builtInMatch.value);
      setShowNewCategoryInput(false);
      setNewCategoryName('');
      setCategoryNotice(
        lang === 'hi'
          ? 'यह श्रेणी पहले से मौजूद है — ड्रॉपडाउन से चुन ली गई।'
          : 'Category already exists — selected from dropdown.'
      );
      return;
    }

    // Check if matches existing custom category
    const existingCustom = customCategories.find((c) => c.toLowerCase() === lower);
    if (existingCustom) {
      setCategory(existingCustom);
      setShowNewCategoryInput(false);
      setNewCategoryName('');
      setCategoryNotice(
        lang === 'hi'
          ? 'यह श्रेणी पहले से मौजूद है — ड्रॉपडाउन से चुन ली गई।'
          : 'Category already exists — selected from dropdown.'
      );
      return;
    }

    const updated = [...customCategories, trimmed].sort((a, b) => a.localeCompare(b));
    setCustomCategories(updated);
    try {
      localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(updated));
    } catch {}
    setCategory(trimmed);
    setShowNewCategoryInput(false);
    setNewCategoryName('');
    setCategoryNotice(
      lang === 'hi'
        ? `नई श्रेणी "${trimmed}" जोड़ी गई और चुन ली गई।`
        : `New category "${trimmed}" added and selected.`
    );
  };

  // Computed values
  const inwardNum = parseFloat(String(inwardQty)) || 0;
  const usedNum = parseFloat(String(usedQty)) || 0;
  const minStockNum = parseFloat(String(minStock)) || 0;
  const costNum = parseFloat(String(costPerUnit)) || 0;

  const stockInHand = Math.max(0, inwardNum - usedNum);
  const totalValuation = stockInHand * costNum;
  const usagePercentage = inwardNum > 0 ? Math.min(100, Math.round((usedNum / inwardNum) * 100)) : 0;

  const stockStatus = useMemo(() => {
    if (inwardNum <= 0 && usedNum <= 0) return 'NEW';
    if (stockInHand <= 0) return 'OUT';
    if (minStockNum > 0 && stockInHand <= minStockNum) return 'LOW';
    return 'IN_STOCK';
  }, [inwardNum, usedNum, stockInHand, minStockNum]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!itemName.trim()) {
      setErrorMsg(lang === 'hi' ? 'कृपया सामान का नाम दर्ज करें' : 'Please enter item name');
      return;
    }

    if (inwardQty === '' || inwardNum < 0) {
      setErrorMsg(
        lang === 'hi'
          ? 'कृपया कुल मंगाया माल (Inward Quantity) 0 या अधिक दर्ज करें'
          : 'Please enter a valid inward quantity (0 or greater)'
      );
      return;
    }

    if (usedNum > inwardNum) {
      setErrorMsg(
        lang === 'hi'
          ? 'इस्तेमाल हुई मात्रा मंगाए गए माल से अधिक नहीं हो सकती'
          : 'Used quantity cannot be greater than total inward quantity'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const res = await fetch('/api/store-consumables', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: itemName.trim(),
          category,
          unit: unit || 'Nos',
          totalInward: inwardNum,
          totalIssued: usedNum,
          minStock: minStockNum,
          avgCostPerUnit: costNum,
          notes: notes.trim() || undefined,
          imageUrl: imageUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to save store item');
      }

      router.push('/factory/stock?tab=CONSUMABLES');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save store item');
      setIsSubmitting(false);
    }
  };

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/stock">
      <div className="space-y-6">
        {/* 1. PAGE HEADER */}
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: t('nav.factory', 'Factory'), href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'स्टॉक रजिस्टर' : 'Stock Register', href: '/factory/stock?tab=CONSUMABLES' },
            { label: lang === 'hi' ? 'नया स्टोर सामान' : 'Add Store Item' },
          ]}
          title={lang === 'hi' ? 'नया स्टोर सामान जोड़ें' : 'Add Store Item'}
          description={
            lang === 'hi'
              ? 'फैक्ट्री के उपयोग हेतु नया सामान, लेबर सेफ्टी किट, या टूल्स पंजीकृत करें'
              : 'Register a new store consumable, PPE kit, or hand tool for factory inventory'
          }
          actions={
            <Link href="/factory/stock?tab=CONSUMABLES">
              <Button
                variant="secondary"
                size="sm"
                icon={<ArrowLeft className="w-4 h-4 shrink-0" />}
              >
                <span>{lang === 'hi' ? 'रजिस्टर पर वापस' : 'Back to Stock Register'}</span>
              </Button>
            </Link>
          }
        />

        {/* 2. ERROR ALERT */}
        {errorMsg && (
          <div className="p-3.5 bg-danger/10 border border-danger/30 rounded-lg text-xs font-semibold text-danger flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="underline cursor-pointer hover:opacity-80"
            >
              {lang === 'hi' ? 'बंद करें' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* 3. MAIN FORM */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Section 1: Item Identity & Classification */}
          <Card className="p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <HardHat className="w-4 h-4 text-brand" />
                <h3 className="text-base font-semibold text-text-primary">
                  {lang === 'hi' ? '1. सामान का विवरण व श्रेणी' : '1. Store Item Details & Category'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Item Name */}
              <div>
                <FormField
                  labelHi="सामान का नाम *"
                  labelEn="Item Name *"
                >
                  <input
                    type="text"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'उदा. Cutting Wheel 4 inch या Safety Gloves'
                        : 'e.g. Cutting Wheel 4 inch or Safety Gloves'
                    }
                    className="w-full h-9 px-3 bg-surface border border-border rounded text-sm text-text-primary focus:outline-none focus:border-brand transition-colors font-medium"
                    autoFocus
                  />
                </FormField>
              </div>

              {/* Category */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-text-primary">
                    {lang === 'hi' ? 'सामान की श्रेणी (Category) *' : 'Category *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewCategoryInput((v) => !v);
                      setCategoryNotice('');
                    }}
                    className="text-[11px] font-semibold text-brand hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>
                      {showNewCategoryInput
                        ? lang === 'hi' ? 'रद्द करें' : 'Cancel'
                        : lang === 'hi' ? 'नई श्रेणी बनाएं' : 'New Category'}
                    </span>
                  </button>
                </div>

                {showNewCategoryInput ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomCategory();
                        }
                      }}
                      placeholder={lang === 'hi' ? 'नई श्रेणी का नाम लिखें (जैसे: Electrical)' : 'Enter new category name (e.g. Electrical)'}
                      className="flex-1 h-9 px-3 bg-surface border border-brand rounded text-sm text-text-primary focus:outline-none"
                      autoFocus
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleAddCustomCategory}
                    >
                      {lang === 'hi' ? 'जोड़ें' : 'Add'}
                    </Button>
                  </div>
                ) : (
                  <select
                    value={category}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCategoryNotice('');
                      if (val === '__ADD_NEW__') {
                        setShowNewCategoryInput(true);
                      } else {
                        setCategory(val);
                      }
                    }}
                    className="w-full h-9 px-3 bg-surface border border-border rounded text-sm text-text-primary focus:outline-none focus:border-brand transition-colors cursor-pointer"
                  >
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {lang === 'hi' ? c.labelHi : c.labelEn}
                      </option>
                    ))}
                    {customCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__ADD_NEW__">
                      {lang === 'hi' ? '+ नई श्रेणी जोड़ें...' : '+ Create New Category...'}
                    </option>
                  </select>
                )}

                {categoryNotice && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                    {categoryNotice}
                  </p>
                )}
              </div>

              {/* Unit */}
              <div>
                <FormField
                  labelHi="इकाई (Unit) *"
                  labelEn="Unit *"
                >
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full h-9 px-3 bg-surface border border-border rounded text-sm text-text-primary focus:outline-none focus:border-brand transition-colors cursor-pointer"
                  >
                    <option value="Pairs">
                      {lang === 'hi' ? 'Pairs (जोड़ी - ग्लव्स / जूते)' : 'Pairs (Gloves, Boots)'}
                    </option>
                    <option value="Sets">
                      {lang === 'hi' ? 'Sets (सेट - लेबर किट)' : 'Sets (Labour Kits, Uniforms)'}
                    </option>
                    <option value="Nos">
                      {lang === 'hi' ? 'Nos (नग / पीस - टूल्स / औजार)' : 'Nos (Pieces, Tools, Equipment)'}
                    </option>
                    <option value="Litre">
                      {lang === 'hi' ? 'Litre (लीटर - मोल्ड ऑयल / केमिकल)' : 'Litre (Mould Oil, Chemicals)'}
                    </option>
                    <option value="Rolls">
                      {lang === 'hi' ? 'Rolls (रोल - पैकिंग पट्टी / टेप)' : 'Rolls (Packing Straps, Tape)'}
                    </option>
                    <option value="Kg">
                      {lang === 'hi' ? 'Kg (किलो - ग्रीस / तार)' : 'Kg (Grease, Binding Wire)'}
                    </option>
                    <option value="Box">
                      {lang === 'hi' ? 'Box (बॉक्स)' : 'Box (Cartons, Fasteners)'}
                    </option>
                  </select>
                </FormField>
              </div>
            </div>
          </Card>

          {/* Section 2: Stock Quantities & Rates */}
          <Card className="p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-brand" />
                <h3 className="text-base font-semibold text-text-primary">
                  {lang === 'hi' ? '2. स्टॉक मात्रा एवं खरीद दर' : '2. Stock Quantities & Purchase Rates'}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {/* Total Inward Qty */}
              <FormField
                labelHi="कुल मंगाया माल (Inward) *"
                labelEn="Total Inward Qty *"
              >
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={inwardQty}
                  onChange={(e) => setInwardQty(e.target.value)}
                  placeholder={lang === 'hi' ? 'उदा. 200' : 'e.g. 200'}
                  className="w-full h-9 px-3 bg-surface border border-border rounded text-sm font-semibold font-mono text-text-primary focus:outline-none focus:border-brand transition-colors"
                />
              </FormField>

              {/* Already Used Qty */}
              <FormField
                labelHi="पहले से खर्च / जारी (Used)"
                labelEn="Already Used Qty"
              >
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={usedQty}
                  onChange={(e) => setUsedQty(e.target.value)}
                  placeholder="0"
                  className="w-full h-9 px-3 bg-surface border border-border rounded text-sm font-mono text-text-primary focus:outline-none focus:border-brand transition-colors"
                />
              </FormField>

              {/* Min Safety Stock */}
              <FormField
                labelHi="न्यूनतम अलर्ट सीमा (Min Alert)"
                labelEn="Min Safety Stock"
              >
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  placeholder="10"
                  className="w-full h-9 px-3 bg-surface border border-border rounded text-sm font-mono text-text-primary focus:outline-none focus:border-brand transition-colors"
                />
              </FormField>

              {/* Approx Cost / Unit */}
              <FormField
                labelHi="अनुमानित दर (₹ प्रति इकाई)"
                labelEn="Cost / Unit (₹)"
              >
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={costPerUnit}
                  onChange={(e) => setCostPerUnit(e.target.value)}
                  placeholder={lang === 'hi' ? 'उदा. 45' : 'e.g. 45'}
                  className="w-full h-9 px-3 bg-surface border border-border rounded text-sm font-mono text-text-primary focus:outline-none focus:border-brand transition-colors"
                />
              </FormField>
            </div>

            {/* Section 3: Live Calculated Summary Preview */}
            <div className="pt-2 border-t border-border/60">
              <div className="text-xs font-semibold text-text-muted mb-2 flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5 text-brand" />
                <span>
                  {lang === 'hi' ? 'स्वतः गणना सारांश (Live Stock Calculation):' : 'Live Stock Calculation Preview:'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Live Stock in Hand */}
                <div className="p-3 bg-page rounded-lg border border-border">
                  <div className="text-xs text-text-muted mb-1 flex items-center justify-between">
                    <span>{lang === 'hi' ? 'स्टोर में शेष (Stock in Hand)' : 'Stock in Hand'}</span>
                    {stockStatus === 'IN_STOCK' ? (
                      <Badge variant="success" size="sm">{lang === 'hi' ? 'उपलब्ध' : 'In Stock'}</Badge>
                    ) : stockStatus === 'LOW' ? (
                      <Badge variant="warning" size="sm">{lang === 'hi' ? 'कम स्टॉक' : 'Low Stock'}</Badge>
                    ) : stockStatus === 'OUT' ? (
                      <Badge variant="danger" size="sm">{lang === 'hi' ? 'खत्म' : 'Out of Stock'}</Badge>
                    ) : (
                      <Badge variant="neutral" size="sm">{lang === 'hi' ? 'नया' : 'New'}</Badge>
                    )}
                  </div>
                  <div className="text-lg font-bold font-mono text-text-primary">
                    {formatIndianNumber(stockInHand)} <span className="text-xs font-normal text-text-muted">{unit}</span>
                  </div>
                  <div className="text-[11px] text-text-muted mt-0.5">
                    {formatIndianNumber(inwardNum)} - {formatIndianNumber(usedNum)} = {formatIndianNumber(stockInHand)} {unit}
                  </div>
                </div>

                {/* Estimated Valuation */}
                <div className="p-3 bg-page rounded-lg border border-border">
                  <div className="text-xs text-text-muted mb-1">
                    {lang === 'hi' ? 'कुल स्टॉक मूल्यांकन' : 'Inventory Valuation'}
                  </div>
                  <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(totalValuation)}
                  </div>
                  <div className="text-[11px] text-text-muted mt-0.5">
                    @{costNum ? formatCurrency(costNum) : '₹0'}/{unit}
                  </div>
                </div>

                {/* Usage Ratio */}
                <div className="p-3 bg-page rounded-lg border border-border">
                  <div className="text-xs text-text-muted mb-1">
                    {lang === 'hi' ? 'उपयोग दर (% Used)' : 'Consumption Ratio'}
                  </div>
                  <div className="text-lg font-bold font-mono text-text-primary">
                    {usagePercentage}%
                  </div>
                  <div className="text-[11px] text-text-muted mt-0.5">
                    {formatIndianNumber(usedNum)} / {formatIndianNumber(inwardNum)} {unit}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 4: Photo / Asset Image Upload */}
            <div className="pt-2 border-t border-border/60">
              <ImageUploadField
                label={lang === 'hi' ? 'मशीनरी / सामान की फ़ोटो (Asset / Item Photo)' : 'Machinery / Store Item Photo'}
                value={imageUrl}
                onChange={setImageUrl}
                category="STORE_ASSETS"
                helperText={
                  lang === 'hi'
                    ? 'फिक्स्ड मशीनरी, मोटर, टूल या कंज्यूमेबल की फ़ोटो कैमरा या गैलरी से अपलोड करें'
                    : 'Take a photo or upload image of fixed machinery, motor, tool, or consumable'
                }
              />
            </div>
          </Card>

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <Link href="/factory/stock?tab=CONSUMABLES">
              <Button
                type="button"
                variant="secondary"
                size="md"
              >
                <span>{lang === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
              </Button>
            </Link>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={isSubmitting}
              icon={<Check className="w-4 h-4 shrink-0" />}
            >
              <span>{lang === 'hi' ? 'सामान सेव करें' : 'Save Store Item'}</span>
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
