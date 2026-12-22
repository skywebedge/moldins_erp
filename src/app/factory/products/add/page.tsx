'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '../../../../components/layout/AppShell';
import { PageHeader } from '../../../../components/layout/PageHeader';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { FormField } from '../../../../components/ui/FormField';
import { SearchSelect } from '../../../../components/ui/SearchSelect';
import { Modal } from '../../../../components/ui/Modal';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { useLanguage } from '../../../../context/LanguageContext';
import { useToast } from '../../../../context/ToastContext';
import { uploadImageFile, resolveMediaUrl } from '../../../../lib/imageUpload';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Boxes,
  Sparkles,
  ChevronDown,
  Scale,
  Camera,
  Factory,
  Eye,
  X,
} from 'lucide-react';

interface SavedProduct {
  id: string;
  name: string;
  code?: string | null;
  type?: string | null;
  designName?: string | null;
  colour?: string | null;
  size?: string | null;
  length?: number | string | null;
  width?: number | string | null;
  height?: number | string | null;
  thickness?: number | string | null;
  grade?: string | null;
  unit?: string | null;
  sellingPrice?: number | string | null;
  labourRate?: number | string | null;
  minStock?: number | string | null;
  weightKg?: number | string | null;
  imageUrl?: string | null;
}

export default function AddProductPage() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const toast = useToast();

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [dimensionUnit, setDimensionUnit] = useState<'mm' | 'inch'>('mm');
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);

  // Saved Products & Custom Product Types
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [productTypes, setProductTypes] = useState<
    Array<{ value: string; labelEn: string; labelHi: string }>
  >([
    { value: 'Paver', labelEn: 'Paver Block', labelHi: 'पेवर ब्लॉक (Paver)' },
    { value: 'Tile', labelEn: 'Tile', labelHi: 'टाइल (Tile)' },
    { value: 'Kerbstone', labelEn: 'Divider / Kerbstone', labelHi: 'डिवाइडर / कर्वस्टोन' },
    { value: 'Block', labelEn: 'Hollow / Solid Block', labelHi: 'हॉलो / सॉलिड ब्लॉक' },
    { value: 'Other', labelEn: 'Other Concrete Product', labelHi: 'अन्य कंक्रीट उत्पाद' },
  ]);
  const [showNewTypeInput, setShowNewTypeInput] = useState(false);
  const [editingTypeVal, setEditingTypeVal] = useState<string | null>(null);
  const [newTypeName, setNewTypeName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SavedProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    type: 'Paver',
    designName: '',
    colour: 'Grey',
    size: '',
    length: '',
    width: '',
    height: '',
    thickness: '',
    grade: 'M30',
    unit: 'nos',
    sellingPrice: '',
    labourRate: '',
    minStock: '200',
    openingStock: '0',
    weightKg: '',
    isFactoryProduct: false,
    imageUrl: '',
  });

  const [uploadingImage, setUploadingImage] = useState(false);

  const saveProductTypes = (list: Array<{ value: string; labelEn: string; labelHi: string }>) => {
    setProductTypes(list);
    try {
      localStorage.setItem('moldins_product_types_v1', JSON.stringify(list));
    } catch {}
  };

  useEffect(() => {
    const defaults = [
      { value: 'Paver', labelEn: 'Paver Block', labelHi: 'पेवर ब्लॉक (Paver)' },
      { value: 'Tile', labelEn: 'Tile', labelHi: 'टाइल (Tile)' },
      { value: 'Kerbstone', labelEn: 'Divider / Kerbstone', labelHi: 'डिवाइडर / कर्वस्टोन' },
      { value: 'Block', labelEn: 'Hollow / Solid Block', labelHi: 'हॉलो / सॉलिड ब्लॉक' },
      { value: 'Other', labelEn: 'Other Concrete Product', labelHi: 'अन्य कंक्रीट उत्पाद' },
    ];
    let baseList = defaults;
    try {
      const savedV2 = localStorage.getItem('moldins_product_types_v1');
      if (savedV2) {
        const parsed = JSON.parse(savedV2);
        if (Array.isArray(parsed) && parsed.length > 0) {
          baseList = parsed;
        }
      } else {
        const savedLegacy = localStorage.getItem('moldins_product_custom_types_v1');
        if (savedLegacy) {
          const parsed = JSON.parse(savedLegacy);
          if (Array.isArray(parsed)) {
            const existingVals = new Set(defaults.map((d) => d.value.toLowerCase()));
            const extras = parsed
              .filter((t) => typeof t === 'string' && t.trim() && !existingVals.has(t.trim().toLowerCase()))
              .map((t) => ({ value: t.trim(), labelEn: t.trim(), labelHi: t.trim() }));
            baseList = [...defaults, ...extras];
          }
        }
      }
    } catch {}

    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
        : null;
    fetch('/api/products?limit=200', {
      credentials: 'include',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const nextList = [...baseList];
        const seen = new Set(nextList.map((t) => t.value.toLowerCase()));
        if (json?.success && Array.isArray(json.data)) {
          setSavedProducts(json.data);
          json.data.forEach((p: SavedProduct) => {
            const pt = String(p.type || '').trim();
            if (pt && !seen.has(pt.toLowerCase())) {
              seen.add(pt.toLowerCase());
              nextList.push({ value: pt, labelEn: pt, labelHi: pt });
            }
          });
        }
        setProductTypes(nextList);
      })
      .catch(() => {
        setProductTypes(baseList);
      });
  }, []);

  const handleSaveCustomType = (rawName?: string) => {
    const trimmed = (rawName ?? newTypeName).trim();
    if (!trimmed) return;

    if (editingTypeVal) {
      const updated = productTypes.map((t) =>
        t.value === editingTypeVal
          ? { value: trimmed, labelEn: trimmed, labelHi: trimmed }
          : t
      );
      saveProductTypes(updated);
      if (formData.type === editingTypeVal) {
        setFormData((prev) => ({ ...prev, type: trimmed }));
      }
      setEditingTypeVal(null);
      setShowNewTypeInput(false);
      setNewTypeName('');
      toast.success(lang === 'hi' ? 'प्रकार अपडेट हो गया' : 'Product type updated');
      return;
    }

    const match = productTypes.find(
      (t) =>
        t.value.toLowerCase() === trimmed.toLowerCase() ||
        t.labelEn.toLowerCase() === trimmed.toLowerCase()
    );
    if (match) {
      setFormData((prev) => ({ ...prev, type: match.value }));
      setShowNewTypeInput(false);
      setNewTypeName('');
      toast.info(`Product type "${match.labelEn}" already exists and has been selected.`);
      return;
    }

    const updated = [...productTypes, { value: trimmed, labelEn: trimmed, labelHi: trimmed }];
    saveProductTypes(updated);
    setFormData((prev) => ({ ...prev, type: trimmed }));
    setShowNewTypeInput(false);
    setNewTypeName('');
  };

  const handleDeleteProductType = (typeVal: string) => {
    if (productTypes.length <= 1) {
      toast.error(lang === 'hi' ? 'कम से कम एक प्रकार आवश्यक है' : 'At least one product type is required.');
      return;
    }
    const updated = productTypes.filter((t) => t.value !== typeVal);
    saveProductTypes(updated);
    if (formData.type === typeVal) {
      setFormData((prev) => ({ ...prev, type: updated[0]?.value || '' }));
    }
    toast.success(lang === 'hi' ? 'उत्पाद प्रकार हटाया गया' : 'Product type deleted');
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
          : null;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/products/${deleteTarget.id}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success !== false) {
        setSavedProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        if (selectedProductId === deleteTarget.id) {
          setSelectedProductId('');
        }
        toast.success(
          lang === 'hi' ? 'उत्पाद हटाया गया' : 'Product deleted',
          deleteTarget.name
        );
      } else {
        toast.error(json?.message || json?.error || 'Failed to delete product.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete product.');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  // Handle selecting an already-created product from dropdown
  const handleSelectExistingProduct = (prodId: string) => {
    setSelectedProductId(prodId);
    const prod = savedProducts.find((p) => p.id === prodId);
    if (!prod) return;

    setFormData((prev) => ({
      ...prev,
      name: prod.name || '',
      code: prod.code || '',
      type: prod.type || 'Paver',
      designName: prod.designName || prod.name || '',
      colour: prod.colour || 'Grey',
      size: prod.size || '',
      length: prod.length != null ? String(prod.length) : '',
      width: prod.width != null ? String(prod.width) : '',
      height: prod.height != null ? String(prod.height) : '',
      thickness: prod.thickness != null ? String(prod.thickness) : '',
      grade: prod.grade || 'M30',
      unit: prod.unit || 'nos',
      sellingPrice: prod.sellingPrice != null ? String(prod.sellingPrice) : '',
      labourRate: prod.labourRate != null ? String(prod.labourRate) : '',
      minStock: prod.minStock != null ? String(prod.minStock) : '200',
      weightKg: prod.weightKg != null ? String(prod.weightKg) : '',
      isFactoryProduct: false,
      imageUrl: prod.imageUrl || prev.imageUrl,
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const uploadedUrl = await uploadImageFile(file, 'PRODUCT_IMAGE');
      setFormData((prev) => ({ ...prev, imageUrl: uploadedUrl }));
      toast.success('Product image uploaded.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload product image.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.name.trim().length < 2) {
      setErrorMsg('Please enter product name (at least 2 characters).');
      return;
    }
    if (!formData.type.trim()) {
      setErrorMsg('Please enter product type.');
      return;
    }
    if (!formData.grade.trim()) {
      setErrorMsg('Please enter concrete grade.');
      return;
    }
    if (!formData.sellingPrice || parseFloat(formData.sellingPrice) <= 0) {
      setErrorMsg('Please enter a valid selling price.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/products', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          ...formData,
          name: formData.name.trim(),
          type: formData.type.trim(),
          grade: formData.grade.trim(),
          code: formData.code.trim() || undefined,
          length: formData.length ? parseFloat(formData.length) : null,
          width: formData.width ? parseFloat(formData.width) : null,
          height: formData.height ? parseFloat(formData.height) : null,
          thickness: formData.thickness ? parseFloat(formData.thickness) : null,
          weightKg: formData.weightKg ? parseFloat(formData.weightKg) : 0,
          sellingPrice: parseFloat(formData.sellingPrice) || 0,
          labourRate: parseFloat(formData.labourRate) || 0,
          minStock: parseInt(formData.minStock, 10) || 0,
          openingStock: parseFloat(formData.openingStock) || 0,
          isFactoryProduct: formData.isFactoryProduct,
          imageUrl: formData.imageUrl || null,
        }),
      });

      const json = await res.json();
      if (res.ok && json?.success) {
        toast.success('Product saved.', formData.name.trim());
        router.push('/factory/products');
      } else {
        const errText = json?.message || json?.error || 'Failed to save product.';
        setErrorMsg(errText);
        toast.error(errText);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to connect to server');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/products">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Factory', href: '/factory/dashboard' },
            { label: 'Product Master', href: '/factory/products' },
            { label: 'Add Product' },
          ]}
          title="Add New Manufactured Product"
          description="Register a standard factory product or custom concrete item with independent weight specification"
          actions={
            <Link href="/factory/products">
              <Button variant="secondary" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>
                <span>Back to Products</span>
              </Button>
            </Link>
          }
        />

        {errorMsg && (
          <div className="p-4 bg-danger-bg border border-danger/30 text-danger rounded flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* SECTION 1: PRODUCT IDENTITY & TYPE */}
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-border pb-3">
              <div className="w-8 h-8 rounded-lg bg-brand/10 text-brand flex items-center justify-center shrink-0">
                <Boxes className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {lang === 'hi' ? '1. उत्पाद विवरण व श्रेणी' : '1. Product Identity & Type'}
                </h3>
                <p className="text-xs text-text-muted">
                  {lang === 'hi'
                    ? 'नया कस्टम उत्पाद बनाएं या पहले से बने उत्पाद को चुनकर बदलें'
                    : 'Create a new custom product or pick an existing one to reuse / edit'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SearchSelect
                labelHi="मौजूदा उत्पाद चुनें (वैकल्पिक)"
                labelEn="Reuse / Edit Existing Product (Optional)"
                placeholder={lang === 'hi' ? 'उत्पाद खोजें या + नया जोड़ें...' : 'Search existing product or + Add New...'}
                value={selectedProductId}
                onChange={(val) => handleSelectExistingProduct(val)}
                onEditOption={(id) => router.push(`/factory/products/edit/${id}`)}
                onDeleteOption={(id) => {
                  const found = savedProducts.find((p) => p.id === id);
                  if (found) setDeleteTarget(found);
                }}
                quickAddLabel={lang === 'hi' ? '+ नया उत्पाद बनाएं' : '+ Add New Product'}
                onQuickAdd={(searchText) => {
                  setSelectedProductId('');
                  setFormData((prev) => ({
                    ...prev,
                    name: searchText ? searchText.trim() : '',
                    code: '',
                    weightKg: '',
                    sellingPrice: '',
                  }));
                }}
                options={savedProducts.map((p) => ({
                  value: p.id,
                  label: `${p.name} [${p.grade || 'M30'}]`,
                  badge: Number(p.weightKg || 0) > 0 ? `${Number(p.weightKg).toFixed(2)} kg` : 'Custom',
                }))}
              />

              <div>
                {showNewTypeInput ? (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-sm font-medium text-text-primary">
                        {editingTypeVal
                          ? lang === 'hi' ? 'उत्पाद प्रकार बदलें' : 'Edit Product Type'
                          : lang === 'hi' ? 'नया उत्पाद प्रकार' : 'New Product Type'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewTypeInput(false);
                          setEditingTypeVal(null);
                          setNewTypeName('');
                        }}
                        className="text-xs font-medium text-text-muted hover:text-text-primary cursor-pointer"
                      >
                        {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newTypeName}
                        onChange={(e) => setNewTypeName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveCustomType();
                          }
                        }}
                        placeholder={lang === 'hi' ? 'जैसे: Interlock Brick' : 'e.g. Interlock Brick'}
                        className="flex-1 h-9 px-3 text-sm bg-surface text-text-primary border border-brand rounded-md focus:outline-none"
                        autoFocus
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleSaveCustomType()}
                      >
                        {editingTypeVal
                          ? lang === 'hi' ? 'सहेजें' : 'Save'
                          : lang === 'hi' ? 'जोड़ें' : 'Add'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <SearchSelect
                    labelHi="उत्पाद प्रकार / श्रेणी *"
                    labelEn="Product Type / Category *"
                    value={formData.type}
                    onChange={(val) => setFormData({ ...formData, type: val })}
                    onEditOption={(val) => {
                      const found = productTypes.find((t) => t.value === val);
                      setEditingTypeVal(val);
                      setNewTypeName(found ? found.labelEn : val);
                      setShowNewTypeInput(true);
                    }}
                    onDeleteOption={(val) => handleDeleteProductType(val)}
                    quickAddLabel={lang === 'hi' ? '+ नया प्रकार बनाएं' : '+ Add Product Type'}
                    onQuickAdd={(txt) => {
                      setEditingTypeVal(null);
                      if (txt && txt.trim()) {
                        handleSaveCustomType(txt);
                      } else {
                        setNewTypeName('');
                        setShowNewTypeInput(true);
                      }
                    }}
                    options={productTypes}
                  />
                )}
              </div>

              <FormField
                label={lang === 'hi' ? 'उत्पाद का नाम' : 'Product Name'}
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. I-Shape 60mm Paver"
              />

              <FormField
                label={lang === 'hi' ? 'उत्पाद कोड (वैकल्पिक)' : 'Product Code (Optional)'}
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="e.g. PAV-I-60"
              />
            </div>
          </Card>

          {/* SECTION 2: WEIGHT, GRADE & PRICING */}
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-border pb-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {lang === 'hi' ? '2. वजन, ग्रेड व बिक्री दर' : '2. Weight, Grade & Pricing'}
                </h3>
                <p className="text-xs text-text-muted">
                  {lang === 'hi'
                    ? 'रेसिपी व उत्पादन की गणना आपके दिए गए वजन के आधार पर होगी'
                    : 'All batch, recipe, and yield calculations use the weight you enter here'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-emerald-700 dark:text-emerald-400 mb-1.5 flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'उत्पाद वजन (kg / पीस) *' : 'Product Weight (kg per piece) *'}</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formData.weightKg}
                  onChange={(e) => setFormData({ ...formData, weightKg: e.target.value })}
                  placeholder="e.g. 3.50"
                  className="w-full h-10 px-3 text-sm font-semibold bg-emerald-500/5 border border-emerald-500/40 rounded-md text-text-primary focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  {lang === 'hi' ? 'कंक्रीट ग्रेड' : 'Concrete Grade'}
                </label>
                <select
                  value={formData.grade}
                  onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                  className="w-full h-10 px-3 text-sm bg-surface text-text-primary border border-border rounded-md focus:outline-none focus:border-brand cursor-pointer"
                >
                  <option value="M20">M20</option>
                  <option value="M25">M25</option>
                  <option value="M30">M30</option>
                  <option value="M35">M35</option>
                  <option value="M40">M40</option>
                  <option value="M50">M50</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  {lang === 'hi' ? 'बिक्री दर (₹ / पीस) *' : 'Selling Rate (₹ per piece) *'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formData.sellingPrice}
                  onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
                  placeholder="e.g. 36.00"
                  className="w-full h-10 px-3 text-sm font-semibold bg-surface text-text-primary border border-border rounded-md focus:outline-none focus:border-brand transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  {lang === 'hi' ? 'लेबर रेट (₹ / पीस)' : 'Labor Rate (₹ per piece)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.labourRate}
                  onChange={(e) => setFormData({ ...formData, labourRate: e.target.value })}
                  placeholder="e.g. 18.00"
                  className="w-full h-10 px-3 text-sm font-semibold bg-surface text-text-primary border border-border rounded-md focus:outline-none focus:border-brand transition-colors"
                />
                <p className="text-[11px] text-text-muted mt-1">
                  {lang === 'hi'
                    ? 'दैनिक उत्पादन में ऑटो-फिल होगी'
                    : 'Auto-fills in Daily Production'}
                </p>
              </div>
            </div>
          </Card>

          {/* SECTION 3: DIMENSIONS, STOCK & PHOTO */}
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-border pb-3">
              <div className="w-8 h-8 rounded-lg bg-brand/10 text-brand flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {lang === 'hi' ? '3. साइज, स्टॉक व फोटो' : '3. Dimensions, Stock & Photo'}
                </h3>
                <p className="text-xs text-text-muted">
                  {lang === 'hi'
                    ? 'आकार (mm), न्यूनतम स्टॉक चेतावनी व उत्पाद फोटो'
                    : 'Dimensions in mm, safety stock alert threshold, and optional product photo'}
                </p>
              </div>
            </div>

            {/* Dimensions & Opening Stock */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <FormField
                label="Length (mm)"
                value={formData.length}
                onChange={(e) => setFormData({ ...formData, length: e.target.value })}
                placeholder="200"
              />
              <FormField
                label="Width (mm)"
                value={formData.width}
                onChange={(e) => setFormData({ ...formData, width: e.target.value })}
                placeholder="160"
              />
              <FormField
                label="Thickness (mm)"
                value={formData.thickness}
                onChange={(e) => setFormData({ ...formData, thickness: e.target.value })}
                placeholder="60"
              />
              <FormField
                label="Safety Min Stock"
                type="number"
                value={formData.minStock}
                onChange={(e) => setFormData({ ...formData, minStock: e.target.value })}
                placeholder="200"
              />
              <FormField
                label="Opening Stock (Pieces)"
                type="number"
                value={formData.openingStock}
                onChange={(e) => setFormData({ ...formData, openingStock: e.target.value })}
                placeholder="0"
              />
            </div>

            {/* Product Photo Upload */}
            <div className="border border-dashed border-border rounded p-4 text-center space-y-2">
              <div className="flex items-center justify-center gap-2 text-text-muted">
                <Camera className="w-5 h-5" />
                <span className="text-xs font-medium">Product Photo / Image (Optional)</span>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                disabled={uploadingImage}
                className="text-xs text-text-muted file:mr-2 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-brand file:text-white cursor-pointer"
              />
              {uploadingImage && <p className="text-xs text-brand animate-pulse">Uploading image...</p>}
              {formData.imageUrl && (
                <div className="flex items-center justify-center gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="group relative rounded border border-border overflow-hidden cursor-pointer"
                    title="View Product Image"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveMediaUrl(formData.imageUrl)}
                      alt="Product Preview"
                      className="w-16 h-16 object-cover"
                    />
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border bg-surface hover:bg-page text-xs font-medium text-text-primary cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-brand" />
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, imageUrl: '' }))}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-danger/30 text-xs font-medium text-danger hover:bg-danger/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Link href="/factory/products">
                <Button variant="secondary" type="button">
                  <span>Cancel</span>
                </Button>
              </Link>
              <Button variant="primary" type="submit" loading={submitting}>
                <span>Save Product</span>
              </Button>
            </div>
          </Card>
        </form>

        <ConfirmDialog
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDeleteProduct}
          isLoading={deleting}
          title={lang === 'hi' ? 'उत्पाद हटाएं?' : 'Delete Product?'}
          message={
            deleteTarget
              ? lang === 'hi'
                ? `क्या आप वाकई "${deleteTarget.name}" को हटाना चाहते हैं?`
                : `Are you sure you want to delete "${deleteTarget.name}"?`
              : ''
          }
          confirmText={lang === 'hi' ? 'हटाएं' : 'Delete'}
          variant="danger"
        />

        <Modal
          isOpen={previewOpen && Boolean(formData.imageUrl)}
          onClose={() => setPreviewOpen(false)}
          title={formData.name || 'Product Image'}
          size="md"
        >
          <div className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolveMediaUrl(formData.imageUrl)}
              alt={formData.name || 'Product Image'}
              className="max-h-[70vh] w-auto rounded-lg border border-border object-contain"
            />
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
