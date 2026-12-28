'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '../../../../../components/layout/AppShell';
import { PageHeader } from '../../../../../components/layout/PageHeader';
import { Card } from '../../../../../components/ui/Card';
import { Button } from '../../../../../components/ui/Button';
import { FormField } from '../../../../../components/ui/FormField';
import { SearchSelect } from '../../../../../components/ui/SearchSelect';
import { useAuth } from '../../../../../context/AuthContext';
import { useLanguage } from '../../../../../context/LanguageContext';
import { useToast } from '../../../../../context/ToastContext';
import {
  ArrowLeft,
  Plus,
  Trash2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Layers,
  RotateCw,
  Sparkles,
  Scale,
  Boxes,
} from 'lucide-react';
import {
  CLIENT_FACTORY_PRODUCTS,
  findFactoryProduct,
  calculateBatchUnitsFromDryWeight,
} from '../../../../../lib/productWeights';
import {
  QuickAddRawMaterialModal,
  RECIPE_UNIT_OPTIONS,
  calculateRecipeMixTotals,
  MaterialCategorySimple,
} from '../../../../../components/factory/QuickAddRawMaterialModal';

interface RawMaterialSimple {
  id: string;
  name: string;
  nameHindi: string | null;
  unit: string;
}

interface ProductSimple {
  id: string;
  name: string;
  code?: string | null;
  grade?: string;
  weightKg?: string | number | null;
}

export default function EditRecipePage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const toast = useToast();
  const isOwner = user?.role === 'OWNER';

  const [rawMaterials, setRawMaterials] = useState<RawMaterialSimple[]>([]);
  const [categories, setCategories] = useState<MaterialCategorySimple[]>([]);
  const [products, setProducts] = useState<ProductSimple[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [quickAddTarget, setQuickAddTarget] = useState<{ rowIndex: number; searchText: string } | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    productId: '',
    name: '',
    grade: 'M30' as 'M10' | 'M15' | 'M20' | 'M25' | 'M30' | 'M35' | 'M40' | 'M45' | 'M50',
    targetUnit: '1',
    customWeightKg: '',
    description: '',
    items: [] as { rawMaterialId: string; quantity: string; unit: string }[],
    topLayerItems: [] as { rawMaterialId: string; quantity: string; unit: string }[],
  });

  // Fetch Materials, Products and Recipe Data
  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setErrorMsg('');

      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const [matRes, prodRes, recipeRes, catRes] = await Promise.all([
        fetch('/api/raw-materials?limit=500', { credentials: 'include', headers, cache: 'no-store' }),
        fetch('/api/products?limit=500', { credentials: 'include', headers, cache: 'no-store' }),
        fetch(`/api/recipes/${id}`, { credentials: 'include', headers, cache: 'no-store' }),
        fetch('/api/raw-materials/categories', { credentials: 'include', headers, cache: 'no-store' }),
      ]);

      const [matJson, prodJson, recipeJson, catJson] = await Promise.all([
        matRes.json(),
        prodRes.json(),
        recipeRes.json(),
        catRes.json(),
      ]);

      if (matJson.success && matJson.data) {
        setRawMaterials(matJson.data);
      }
      if (catJson.success && catJson.data) {
        setCategories(catJson.data);
      }
      const loadedProds: ProductSimple[] = prodJson.success && prodJson.data ? prodJson.data : [];
      setProducts(loadedProds);

      if (recipeJson.success && recipeJson.data) {
        const r = recipeJson.data;
        const matchedProd = loadedProds.find((p) => p.id === r.productId);
        const wt = matchedProd && Number(matchedProd.weightKg) > 0 ? String(matchedProd.weightKg) : '';
        const rawDesc = String(r.description || '');
        const topMatch = rawDesc.match(/\[TOP_LAYER:(\[.*?\])\]/);
        let parsedTop: { rawMaterialId: string; quantity: string; unit: string }[] = [];
        if (topMatch) {
          try {
            const arr = JSON.parse(topMatch[1]);
            if (Array.isArray(arr)) {
              parsedTop = arr.map((t: any) => ({
                rawMaterialId: String(t.rawMaterialId || ''),
                quantity: String(t.quantity || 0),
                unit: String(t.unit || 'kg').toLowerCase(),
              }));
            }
          } catch {}
        }
        const topQtyByMat = new Map<string, number>();
        for (const t of parsedTop) {
          topQtyByMat.set(t.rawMaterialId, (topQtyByMat.get(t.rawMaterialId) || 0) + (parseFloat(t.quantity) || 0));
        }
        const underItems = (r.items || [])
          .map((item: any) => {
            const totalQ = Number(item.quantity || 0);
            const topQ = topQtyByMat.get(item.rawMaterialId) || 0;
            const underQ = Math.max(0, totalQ - topQ);
            return {
              rawMaterialId: item.rawMaterialId,
              quantity: String(underQ),
              unit: (item.unit || 'kg').toLowerCase(),
            };
          })
          .filter((it: any) => parseFloat(it.quantity) > 0);

        setFormData({
          productId: r.productId || '',
          name: r.name || '',
          grade: r.grade || 'M30',
          targetUnit: String(r.targetUnit || 1),
          customWeightKg: wt,
          description: rawDesc.replace(/\[TOP_LAYER:.*?\]/g, '').trim(),
          items: underItems.length > 0 ? underItems : (r.items || []).map((item: any) => ({
            rawMaterialId: item.rawMaterialId,
            quantity: String(item.quantity || 0),
            unit: (item.unit || 'kg').toLowerCase(),
          })),
          topLayerItems: parsedTop,
        });
      } else {
        setErrorMsg(recipeJson.message || 'Recipe not found');
      }
    } catch (err: any) {
      console.error('Error loading recipe:', err);
      setErrorMsg(err.message || 'Failed to connect to server');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Add Item row
  const handleAddItemRow = () => {
    if (rawMaterials.length === 0) return;
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          rawMaterialId: rawMaterials[0].id,
          quantity: '1.0',
          unit: rawMaterials[0].unit.toLowerCase(),
        },
      ],
    }));
  };

  // Remove Item row
  const handleRemoveItemRow = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  // Update item field
  const handleUpdateItem = (
    index: number,
    field: 'rawMaterialId' | 'quantity' | 'unit',
    value: string
  ) => {
    setFormData((prev) => {
      const updated = [...prev.items];
      if (field === 'rawMaterialId') {
        const mat = rawMaterials.find((m) => m.id === value);
        updated[index] = {
          ...updated[index],
          rawMaterialId: value,
          unit: mat ? mat.unit.toLowerCase() : updated[index].unit,
        };
      } else {
        updated[index] = { ...updated[index], [field]: value };
      }
      return { ...prev, items: updated };
    });
  };

  // Submit Update
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isOwner) {
      setErrorMsg(
        lang === 'hi'
          ? 'केवल बिज़नेस ओनर (Owner) ही रेसिपी संशोधित कर सकते हैं।'
          : 'Only the Business Owner can modify recipes.'
      );
      return;
    }

    if (!formData.name.trim()) {
      setErrorMsg(lang === 'hi' ? 'कृपया रेसिपी का नाम दर्ज करें' : 'Please enter recipe name');
      return;
    }

    if (formData.items.length === 0) {
      setErrorMsg(
        lang === 'hi'
          ? 'रेसिपी में कम से कम 1 कच्चा माल जोड़ना अनिवार्य है।'
          : 'At least 1 raw material ingredient is required.'
      );
      return;
    }

    const matIds = formData.items.map((i) => i.rawMaterialId);
    if (new Set(matIds).size !== matIds.length) {
      setErrorMsg(
        lang === 'hi'
          ? 'एक ही कच्चा माल दोबारा नहीं जोड़ सकते। कृपया डुप्लीकेट हटाएं।'
          : 'Duplicate raw materials selected. Each material must appear only once.'
      );
      return;
    }

    try {
      setSubmitting(true);
      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const mergedMap = new Map<string, { rawMaterialId: string; quantity: number; unit: string }>();
      for (const i of formData.items) {
        const qty = parseFloat(i.quantity) || 0;
        if (!i.rawMaterialId || qty <= 0) continue;
        const prev = mergedMap.get(i.rawMaterialId);
        mergedMap.set(i.rawMaterialId, {
          rawMaterialId: i.rawMaterialId,
          quantity: (prev?.quantity || 0) + qty,
          unit: i.unit || 'kg',
        });
      }
      const validTop = formData.topLayerItems.filter((i) => i.rawMaterialId && (parseFloat(i.quantity) || 0) > 0);
      for (const t of validTop) {
        const qty = parseFloat(t.quantity) || 0;
        const prev = mergedMap.get(t.rawMaterialId);
        mergedMap.set(t.rawMaterialId, {
          rawMaterialId: t.rawMaterialId,
          quantity: (prev?.quantity || 0) + qty,
          unit: prev?.unit || t.unit || 'kg',
        });
      }
      const topTag =
        validTop.length > 0
          ? `[TOP_LAYER:${JSON.stringify(
              validTop.map((t) => ({
                rawMaterialId: t.rawMaterialId,
                quantity: parseFloat(t.quantity) || 0,
                unit: t.unit || 'kg',
              }))
            )}]`
          : '';
      const cleanDesc = formData.description.replace(/\[TOP_LAYER:.*?\]/g, '').trim();
      const finalDescription = [cleanDesc, topTag].filter(Boolean).join(' ').trim() || undefined;

      const payload = {
        name: formData.name.trim(),
        grade: formData.grade,
        productId: formData.productId || null,
        targetUnit: parseFloat(formData.targetUnit) || 1.0,
        description: finalDescription,
        items: Array.from(mergedMap.values()),
      };

      const res = await fetch(`/api/recipes/${id}`, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success) {
        toast.success(
          lang === 'hi' ? 'रेसिपी सफलतापूर्वक अपडेट हुई!' : 'Recipe updated successfully!',
          formData.name.trim()
        );
        router.push('/factory/recipes');
      } else {
        setErrorMsg(json.message || 'Failed to update recipe');
      }
    } catch (err: any) {
      console.error('Error updating recipe:', err);
      setErrorMsg(err.message || 'Server connection error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/recipes">
      <div className="space-y-6">
        {/* 1. STANDARD PAGE HEADER */}
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: t('nav.factory', 'Factory'), href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'रेसिपी मास्टर' : 'Recipe Master', href: '/factory/recipes' },
            { label: lang === 'hi' ? 'रेसिपी संशोधित करें' : 'Edit Recipe' },
          ]}
          title={lang === 'hi' ? `संशोधित करें: ${formData.name || 'कंक्रीट रेसिपी'}` : `Edit Recipe: ${formData.name || 'Concrete Mix'}`}
          description={
            lang === 'hi'
              ? 'कंक्रीट रेसिपी मिश्रण अनुपात, कच्चा माल संघटक एवं शक्ति विनिर्देश अपडेट करें'
              : 'Modify mix proportions, ingredients, and grade standards'
          }
          actions={
            <Link href="/factory/recipes">
              <Button variant="secondary" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>
                <span>{lang === 'hi' ? 'वापस रेसिपी सूची' : 'Back to Recipes'}</span>
              </Button>
            </Link>
          }
        />

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-4 bg-danger-bg border border-danger/30 rounded flex items-center justify-between gap-3 text-sm text-danger animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-danger" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-xs font-semibold underline hover:text-danger/80 cursor-pointer"
            >
              {lang === 'hi' ? 'बंद करें' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Owner Notice */}
        {!isOwner && (
          <div className="p-4 rounded border border-warning/30 bg-warning-bg text-warning text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-warning" />
            <span>
              {lang === 'hi'
                ? 'सूचना: कंक्रीट रेसिपी केवल बिजनेस ओनर (Owner) द्वारा ही संपादित की जा सकती है।'
                : 'Notice: Concrete recipes can only be created or changed by the Business Owner.'}
            </span>
          </div>
        )}

        {/* 2. MAIN FORM CARD */}
        <Card className="p-6">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-text-muted gap-2">
              <RotateCw className="w-6 h-6 animate-spin text-brand" />
              <span className="text-sm">{lang === 'hi' ? 'रेसिपी विवरण लोड हो रहा है...' : 'Loading recipe details...'}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Section 1: Recipe Identity & Grade */}
              <div className="space-y-4">
                <div className="pb-3 border-b border-border">
                  <h2 className="text-base font-semibold text-text-primary tracking-tight">
                    {lang === 'hi' ? '1. रेसिपी विवरण एवं कंक्रीट ग्रेड' : '1. Recipe Details & Concrete Grade'}
                  </h2>
                </div>

                {/* Product / Template Selector (Product Master + Factory Templates) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="w-full">
                    <label className="block text-sm font-medium text-text-primary mb-1.5">
                      {lang === 'hi' ? 'उत्पाद चुनें (कस्टम व फैक्ट्री उत्पाद)' : 'Select Product (Custom & Factory Products)'}
                    </label>
                    <select
                      value={
                        formData.productId
                          ? `prod:${formData.productId}`
                          : CLIENT_FACTORY_PRODUCTS.find((p) => p.name.toLowerCase() === (formData.name || '').trim().toLowerCase())?.id
                          ? `tmpl:${CLIENT_FACTORY_PRODUCTS.find((p) => p.name.toLowerCase() === (formData.name || '').trim().toLowerCase())?.id}`
                          : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          setFormData((prev) => ({ ...prev, productId: '' }));
                          return;
                        }
                        if (val.startsWith('prod:')) {
                          const prodId = val.slice(5);
                          const prod = products.find((p) => p.id === prodId);
                          if (prod) {
                            const wt = Number(prod.weightKg) || 0;
                            setFormData((prev) => ({
                              ...prev,
                              productId: prod.id,
                              name: prod.name,
                              grade: (prod.grade as any) || prev.grade,
                              customWeightKg: wt > 0 ? String(wt) : '',
                              description: wt > 0 ? `${prod.name} (${wt} kg/pc)` : prev.description,
                            }));
                          }
                        } else if (val.startsWith('tmpl:')) {
                          const tmplId = val.slice(5);
                          const sel = CLIENT_FACTORY_PRODUCTS.find((p) => p.id === tmplId);
                          if (sel) {
                            const matchedProd = products.find(
                              (p) => p.name.trim().toLowerCase() === sel.name.trim().toLowerCase()
                            );
                            setFormData((prev) => ({
                              ...prev,
                              productId: matchedProd?.id || '',
                              name: sel.name,
                              customWeightKg: String(sel.standardWeightKg),
                              description:
                                lang === 'hi'
                                  ? `${sel.nameHindi} (${sel.standardWeightKg} kg/pc)`
                                  : `${sel.name} (${sel.standardWeightKg} kg/pc)`,
                            }));
                          }
                        }
                      }}
                      disabled={!isOwner}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand cursor-pointer disabled:opacity-50"
                    >
                      <option value="">
                        {lang === 'hi'
                          ? '-- उत्पाद चुनें (वजन व विवरण हेतु) --'
                          : '-- Select Product (Custom or Factory) --'}
                      </option>
                      {products.length > 0 && (
                        <optgroup label={lang === 'hi' ? 'मेरे उत्पाद (Product Master)' : 'My Created Products (Product Master)'}>
                          {products.map((p) => {
                            const wt = Number(p.weightKg) || 0;
                            return (
                              <option key={`prod:${p.id}`} value={`prod:${p.id}`}>
                                {p.name} [{p.grade || 'M30'}]{wt > 0 ? ` — ${wt} kg/pc` : ' — Custom Weight'}
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <FormField
                    labelHi="प्रति पीस वजन (kg/pc) - वैकल्पिक"
                    labelEn="Weight per Piece (kg/pc) - Optional"
                    type="number"
                    min="0"
                    step="any"
                    value={formData.customWeightKg}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setFormData({ ...formData, customWeightKg: e.target.value })
                    }
                    placeholder={lang === 'hi' ? 'अपना वजन दर्ज करें (उदा. 4.5)' : 'Enter manual weight (e.g. 4.5)'}
                    disabled={!isOwner}
                  />
                </div>

                {/* Name & Grade */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    labelHi="रेसिपी का नाम"
                    labelEn="Recipe Name"
                    value={formData.name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, name: e.target.value })}
                    disabled={!isOwner}
                  />

                  <div className="w-full">
                    <label className="block text-sm font-medium text-text-primary mb-1.5">
                      {lang === 'hi' ? 'कंक्रीट ग्रेड' : 'Concrete Grade'} <span className="text-danger">*</span>
                    </label>
                    <select
                      value={formData.grade}
                      onChange={(e) => setFormData({ ...formData, grade: e.target.value as any })}
                      disabled={!isOwner}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand cursor-pointer disabled:opacity-50"
                    >
                      <option value="M10">M10 {lang === 'hi' ? '(लीन कंक्रीट / Lean Concrete)' : '(Lean Concrete)'}</option>
                      <option value="M15">M15 {lang === 'hi' ? '(पीसीसी कंक्रीट / Plain Concrete)' : '(Plain Concrete / PCC)'}</option>
                      <option value="M20">M20 {lang === 'hi' ? '(साधारण कंक्रीट / Ordinary Concrete)' : '(Ordinary Concrete)'}</option>
                      <option value="M25">M25 {lang === 'hi' ? '(मानक कंक्रीट / Standard Plain)' : '(Standard Plain Concrete)'}</option>
                      <option value="M30">M30 {lang === 'hi' ? '(मानक पेवर व टाइल)' : '(Standard Paver & Tile)'}</option>
                      <option value="M35">M35 {lang === 'hi' ? '(उच्च मजबूती पेवर)' : '(High Strength Paver)'}</option>
                      <option value="M40">M40 {lang === 'hi' ? '(हाईवे व कर्बस्टोन)' : '(Highway & Kerbstone)'}</option>
                      <option value="M45">M45 {lang === 'hi' ? '(हैवी लोड पेवर)' : '(Heavy Load Paver)'}</option>
                      <option value="M50">M50 {lang === 'hi' ? '(औद्योगिक हेवी ड्यूटी)' : '(Industrial Heavy Duty)'}</option>
                    </select>
                  </div>
                </div>

                {/* Target Unit & Notes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FormField
                      labelHi="1 मिक्सर (घानी) में कुल पीस"
                      labelEn="Total Pieces in 1 Mixer (Batch)"
                      type="number"
                      min="0.1"
                      step="any"
                      value={formData.targetUnit}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, targetUnit: e.target.value })}
                      disabled={!isOwner}
                    />
                    <p className="text-[11px] text-text-muted mt-1">
                      {lang === 'hi'
                        ? '1 मिक्सर (घानी) में कितने पीस बनते हैं? जैसे 69 पीस बनते हैं तो 69 भरें'
                        : 'How many pieces are made in 1 mixer? e.g. 69 pcs'}
                    </p>
                  </div>
                  <FormField
                    labelHi="विवरण / टिप्पणी"
                    labelEn="Description / Notes"
                    value={formData.description}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, description: e.target.value })}
                    disabled={!isOwner}
                  />
                </div>

                {/* Live Batch & Per Piece Calculator Preview - Integrated Metric Cards */}
                {(() => {
                  const targetUnit = parseFloat(formData.targetUnit) || 1;
                  const { dryWeight, waterL } = calculateRecipeMixTotals(formData.items || [], rawMaterials);

                  const manualWt = parseFloat(formData.customWeightKg);
                  const spec = findFactoryProduct(formData.name);
                  const finishedPerPc =
                    !isNaN(manualWt) && manualWt > 0
                      ? manualWt
                      : targetUnit > 1 && dryWeight > 0
                      ? Number((dryWeight / targetUnit).toFixed(2))
                      : spec
                      ? spec.standardWeightKg
                      : 3.5;

                  const totalMixWeight = dryWeight + waterL;
                  const suggestedBatchPcs =
                    totalMixWeight > 0 && finishedPerPc > 0
                      ? Math.max(1, Math.round(totalMixWeight / finishedPerPc))
                      : 1;

                  const totalFinished = finishedPerPc * targetUnit;
                  const rawPerPc = dryWeight / targetUnit;

                  return (
                    <div className="pt-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Metric 1: Weight of 1 Piece */}
                        <div className="p-3.5 rounded-lg border border-border bg-page/50 dark:bg-page/20 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                              <Scale className="w-3.5 h-3.5 text-brand" />
                              <span>{lang === 'hi' ? '1 पीस का वजन' : 'Weight of 1 Piece'}</span>
                            </span>
                            {spec && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                                {lang === 'hi' ? 'मानक वजन' : 'Standard Weight'}
                              </span>
                            )}
                          </div>
                          <div className="my-1 flex items-baseline gap-1.5">
                            <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                              {finishedPerPc.toFixed(2)}
                            </span>
                            <span className="text-xs font-semibold text-text-muted">kg/pc</span>
                          </div>
                          <p className="text-[11px] text-text-muted truncate">
                            {spec ? spec.name : (lang === 'hi' ? 'सामग्री अनुसार अनुमानित' : 'Calculated from mix')}
                          </p>
                        </div>

                        {/* Metric 2: Total Ready Weight */}
                        <div className="p-3.5 rounded-lg border border-border bg-page/50 dark:bg-page/20 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                              <Boxes className="w-3.5 h-3.5 text-brand" />
                              <span>{lang === 'hi' ? 'कुल तैयार वजन' : 'Total Ready Weight'}</span>
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-medium bg-surface border border-border text-text-secondary shrink-0">
                              {targetUnit} {lang === 'hi' ? 'पीस' : 'pcs'}
                            </span>
                          </div>
                          <div className="my-1 flex items-baseline gap-1.5">
                            <span className="text-2xl font-bold font-mono text-text-primary">
                              {totalFinished.toFixed(1)}
                            </span>
                            <span className="text-xs font-semibold text-text-muted">kg</span>
                          </div>
                          <p className="text-[11px] text-text-muted truncate">
                            {lang === 'hi' ? `1 मिक्सर (${targetUnit} नग) का कुल वजन` : `Output for 1 mixer (${targetUnit} pcs)`}
                          </p>
                        </div>

                        {/* Metric 3: Total Dry Material */}
                        <div className="p-3.5 rounded-lg border border-border bg-page/50 dark:bg-page/20 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-brand" />
                              <span>{lang === 'hi' ? 'सूखा कच्चा माल' : 'Total Dry Material'}</span>
                            </span>
                            <span className="text-[10px] font-mono text-text-muted shrink-0">
                              {rawPerPc.toFixed(2)} kg/pc
                            </span>
                          </div>
                          <div className="my-1 flex items-baseline gap-1.5">
                            <span className="text-2xl font-bold font-mono text-text-primary">
                              {dryWeight.toFixed(2)}
                            </span>
                            <span className="text-xs font-semibold text-text-muted">kg</span>
                          </div>
                          <p className="text-[11px] text-text-muted truncate">
                            {waterL > 0
                              ? (lang === 'hi' ? `+ पानी: ${waterL} लीटर` : `+ Water: ${waterL} Litre`)
                              : (lang === 'hi' ? 'कच्ची सामग्री का कुल सूखा वजन' : 'Total dry mix ingredients')}
                          </p>
                        </div>
                      </div>

                      {/* Suggested Mixer Size Action Button (only shown before actual pieces are entered) */}
                      {spec && dryWeight > 0 && targetUnit <= 1 && suggestedBatchPcs > 1 && (
                        <div className="mt-3 p-3 rounded-lg bg-brand-subtle/50 border border-brand/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2 text-xs text-text-primary">
                            <Sparkles className="w-4 h-4 text-brand shrink-0" />
                            <span>
                              {lang === 'hi'
                                ? `मसाले के वजन (${totalMixWeight.toFixed(1)} kg) अनुसार 1 मिक्सर में लगभग ${suggestedBatchPcs} पीस बन सकते हैं`
                                : `Mix weight (${totalMixWeight.toFixed(1)} kg) estimates ~${suggestedBatchPcs} pcs per mixer`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, targetUnit: String(suggestedBatchPcs) }))}
                            className="text-xs px-3 py-1.5 rounded bg-brand text-white font-medium hover:bg-brand-hover transition-colors shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{lang === 'hi' ? `मिक्सर पीस ${suggestedBatchPcs} सेट करें` : `Set ${suggestedBatchPcs} pcs for 1 mixer`}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Section 2: Ingredients & Proportions */}
              <div className="space-y-4 pt-4 border-t border-border">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-border gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
                      <Layers className="w-4 h-4 text-brand" />
                      <span>{lang === 'hi' ? '2. 1 मिक्सर (घानी) की कच्ची सामग्री (Under Layer) *' : '2. Raw Materials for 1 Mixer Batch (Under Layer) *'}</span>
                    </h2>
                  </div>

                  {isOwner && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<Plus className="w-4 h-4" />}
                      onClick={handleAddItemRow}
                    >
                      <span>{lang === 'hi' ? 'सामग्री जोड़ें' : 'Add Material'}</span>
                    </Button>
                  )}
                </div>

                {/* Ingredient Rows */}
                <div className="space-y-3">
                  {formData.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-page border border-border rounded flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                    >
                      <span className="text-xs font-mono font-semibold text-text-muted px-2 py-1 bg-surface border border-border rounded shrink-0 self-start sm:self-center">
                        #{idx + 1}
                      </span>

                      {/* Raw Material Select */}
                      <div className="flex-1">
                        <SearchSelect
                          placeholder={lang === 'hi' ? 'सामग्री चुनें...' : 'Select Material...'}
                          options={rawMaterials.map((rm) => ({
                            value: rm.id,
                            label: `${rm.name} [${rm.unit}]`,
                            labelHi: rm.nameHindi ? `${rm.nameHindi} (${rm.name})` : rm.name,
                            labelEn: rm.name,
                            badge: rm.unit,
                          }))}
                          value={item.rawMaterialId}
                          onChange={(val) => handleUpdateItem(idx, 'rawMaterialId', val)}
                          allowQuickAdd={isOwner}
                          quickAddLabel={lang === 'hi' ? ' नया कच्चा माल जोड़ें' : ' Add Raw Material'}
                          onQuickAdd={(searchText) => setQuickAddTarget({ rowIndex: idx, searchText: searchText || '' })}
                          disabled={!isOwner}
                        />
                      </div>

                      {/* Quantity */}
                      <div className="w-full sm:w-44 flex flex-col items-end">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.quantity}
                          onChange={(e) => handleUpdateItem(idx, 'quantity', e.target.value)}
                          disabled={!isOwner}
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand text-right tabular-nums disabled:opacity-50"
                        />
                        {parseFloat(formData.targetUnit) > 1 && parseFloat(item.quantity) > 0 && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                            {(parseFloat(item.quantity) / parseFloat(formData.targetUnit)).toFixed(3)} {item.unit}/pc
                          </span>
                        )}
                      </div>

                      {/* Unit */}
                      <select
                        value={(item.unit || 'kg').toLowerCase()}
                        onChange={(e) => handleUpdateItem(idx, 'unit', e.target.value)}
                        disabled={!isOwner}
                        className="w-full sm:w-24 min-h-[44px] sm:min-h-[36px] px-2.5 text-xs font-semibold text-text-primary bg-surface border border-border rounded uppercase focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:opacity-50 shrink-0"
                      >
                        {RECIPE_UNIT_OPTIONS.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                        {item.unit &&
                          !RECIPE_UNIT_OPTIONS.some((u) => u.value === item.unit.toLowerCase()) && (
                            <option value={item.unit.toLowerCase()}>{item.unit.toUpperCase()}</option>
                          )}
                      </select>

                      {/* Delete Row */}
                      {isOwner && formData.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(idx)}
                          className="p-2 text-text-muted hover:text-danger hover:bg-danger-bg rounded transition-colors cursor-pointer shrink-0 self-end sm:self-center"
                          title="Remove row"
                        >
                          <Trash2 className="w-4 h-4 stroke-[1.75]" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Section 3: Top Layer (Color / Pigment) */}
                <div className="pt-4 border-t border-border space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                        <Layers className="w-4 h-4 text-amber-600" />
                        <span>{lang === 'hi' ? '3. टॉप लेयर / कलर लेयर की कच्ची सामग्री (Top Layer - Optional)' : '3. Raw Materials for Top Layer / Color (Optional)'}</span>
                      </h3>
                    </div>
                    {isOwner && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => {
                          if (rawMaterials.length === 0) return;
                          setFormData((prev) => ({
                            ...prev,
                            topLayerItems: [
                              ...prev.topLayerItems,
                              { rawMaterialId: rawMaterials[0].id, quantity: '0', unit: (rawMaterials[0].unit || 'kg').toLowerCase() },
                            ],
                          }));
                        }}
                      >
                        <span>{lang === 'hi' ? 'टॉप लेयर सामग्री जोड़ें' : 'Add Top Layer Material'}</span>
                      </Button>
                    )}
                  </div>

                  {formData.topLayerItems.length > 0 && (
                    <div className="space-y-2.5">
                      {formData.topLayerItems.map((tItem, idx) => (
                        <div
                          key={`top-${idx}`}
                          className="p-3 bg-amber-500/5 border border-amber-500/20 rounded flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                        >
                          <span className="text-xs font-mono font-semibold text-amber-700 px-2 py-1 bg-surface border border-amber-500/30 rounded shrink-0">
                            T#{idx + 1}
                          </span>
                          <div className="flex-1">
                            <SearchSelect
                              placeholder={lang === 'hi' ? 'सामग्री / कलर चुनें...' : 'Select Material / Color...'}
                              options={rawMaterials.map((rm) => ({
                                value: rm.id,
                                label: `${rm.name} [${rm.unit}]`,
                                labelHi: rm.nameHindi ? `${rm.nameHindi} (${rm.name})` : rm.name,
                                labelEn: rm.name,
                                badge: rm.unit,
                              }))}
                              value={tItem.rawMaterialId}
                              onChange={(val) => {
                                const rm = rawMaterials.find((m) => m.id === val);
                                setFormData((prev) => {
                                  const next = [...prev.topLayerItems];
                                  next[idx] = { ...next[idx], rawMaterialId: val, unit: rm ? (rm.unit || 'kg').toLowerCase() : next[idx].unit };
                                  return { ...prev, topLayerItems: next };
                                });
                              }}
                              disabled={!isOwner}
                            />
                          </div>
                          <div className="w-full sm:w-44">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={tItem.quantity}
                              onChange={(e) => {
                                const v = e.target.value;
                                setFormData((prev) => {
                                  const next = [...prev.topLayerItems];
                                  next[idx] = { ...next[idx], quantity: v };
                                  return { ...prev, topLayerItems: next };
                                });
                              }}
                              disabled={!isOwner}
                              className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded text-right tabular-nums"
                            />
                          </div>
                          <select
                            value={(tItem.unit || 'kg').toLowerCase()}
                            onChange={(e) => {
                              const v = e.target.value;
                              setFormData((prev) => {
                                const next = [...prev.topLayerItems];
                                next[idx] = { ...next[idx], unit: v };
                                return { ...prev, topLayerItems: next };
                              });
                            }}
                            disabled={!isOwner}
                            className="w-full sm:w-24 min-h-[44px] sm:min-h-[36px] px-2.5 text-xs font-semibold text-text-primary bg-surface border border-border rounded uppercase shrink-0"
                          >
                            {RECIPE_UNIT_OPTIONS.map((u) => (
                              <option key={u.value} value={u.value}>{u.label}</option>
                            ))}
                          </select>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  topLayerItems: prev.topLayerItems.filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-2 text-text-muted hover:text-danger rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {(() => {
                    const toKg = (qty: string, unit: string) => {
                      const n = parseFloat(qty) || 0;
                      const u = (unit || 'kg').toLowerCase();
                      if (u === 'g' || u === 'gram' || u === 'grams') return n / 1000;
                      if (u === 'mt' || u === 'ton' || u === 'tons') return n * 1000;
                      return n;
                    };
                    const underKg = formData.items.reduce((s, it) => s + toKg(it.quantity, it.unit), 0);
                    const topKg = formData.topLayerItems.reduce((s, it) => s + toKg(it.quantity, it.unit), 0);
                    const totalKg = underKg + topKg;
                    const pcs = parseFloat(formData.targetUnit) || 1;
                    const avgPerPc = pcs > 0 ? totalKg / pcs : 0;
                    return (
                      <div className="p-3 rounded-lg bg-page border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span>Under Layer: <strong className="font-mono">{underKg.toFixed(2)} kg</strong></span>
                        <span>Top Layer: <strong className="font-mono text-amber-600">{topKg.toFixed(2)} kg</strong></span>
                        <span>Combined Batch: <strong className="font-mono text-brand">{totalKg.toFixed(2)} kg</strong></span>
                        <span>Avg. Weight / Piece: <strong className="font-mono text-emerald-600">{avgPerPc.toFixed(3)} kg/pc</strong></span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Form Actions Footer */}
              <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-end gap-3">
                <Link href="/factory/recipes" className="w-full sm:w-auto">
                  <Button variant="secondary" className="w-full sm:w-auto justify-center">
                    <span>{t('common.cancel', 'Cancel')}</span>
                  </Button>
                </Link>
                <Button
                  variant="primary"
                  type="submit"
                  isLoading={submitting}
                  disabled={!isOwner}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  className="w-full sm:w-auto justify-center"
                >
                  <span>{lang === 'hi' ? 'परिवर्तन सुरक्षित करें' : 'Update Recipe'}</span>
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>

      <QuickAddRawMaterialModal
        isOpen={Boolean(quickAddTarget)}
        initialName={quickAddTarget?.searchText || ''}
        categories={categories}
        onClose={() => setQuickAddTarget(null)}
        onCreated={(newMat, newCat) => {
          setRawMaterials((prev) => [...prev, newMat]);
          if (newCat) {
            setCategories((prev) => [...prev, newCat]);
          }
          if (quickAddTarget !== null) {
            const targetIdx = quickAddTarget.rowIndex;
            setFormData((prev) => {
              const updated = [...prev.items];
              if (updated[targetIdx]) {
                updated[targetIdx] = {
                  ...updated[targetIdx],
                  rawMaterialId: newMat.id,
                  unit: newMat.unit.toLowerCase(),
                };
              }
              return { ...prev, items: updated };
            });
          }
        }}
      />
    </AppShell>
  );
}
