'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '../../../../components/layout/AppShell';
import { PageHeader } from '../../../../components/layout/PageHeader';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { FormField } from '../../../../components/ui/FormField';
import { Modal } from '../../../../components/ui/Modal';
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

  // Saved Products Selection Mode (user-created products only)
  const [productSource, setProductSource] = useState<'CUSTOM' | 'EXISTING'>('CUSTOM');
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');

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
    minStock: '200',
    openingStock: '0',
    weightKg: '',
    isFactoryProduct: false,
    imageUrl: '',
  });

  const [uploadingImage, setUploadingImage] = useState(false);

  useEffect(() => {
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
        if (json?.success && Array.isArray(json.data)) {
          setSavedProducts(json.data);
        }
      })
      .catch(() => {});
  }, []);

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

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* SECTION 1: FACTORY PRODUCT SELECTOR */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Factory className="w-5 h-5 text-brand" />
                <div>
                  <h2 className="text-base font-semibold text-text-primary">
                    Product Type Selection
                  </h2>
                  <p className="text-xs text-text-muted">
                    Choose from standard factory products or configure a custom manufactured item
                  </p>
                </div>
              </div>

              {/* Mode Toggle Tabs */}
              <div className="flex rounded-md p-1 bg-surface border border-border">
                <button
                  type="button"
                  onClick={() => {
                    setProductSource('CUSTOM');
                    setSelectedProductId('');
                    setFormData((prev) => ({ ...prev, isFactoryProduct: false }));
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    productSource === 'CUSTOM'
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  {lang === 'hi' ? 'नया उत्पाद बनाएं' : 'Create New Product'}
                </button>
                <button
                  type="button"
                  onClick={() => setProductSource('EXISTING')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    productSource === 'EXISTING'
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  {lang === 'hi'
                    ? `बनाए गए उत्पाद (${savedProducts.length})`
                    : `My Created Products (${savedProducts.length})`}
                </button>
              </div>
            </div>

            {productSource === 'EXISTING' ? (
              <div className="space-y-3 bg-brand-subtle/30 p-4 rounded-lg border border-brand/20">
                <label className="block text-sm font-semibold text-text-primary">
                  {lang === 'hi'
                    ? 'अपने बनाए गए उत्पादों में से चुनें (एडिट या नया वेरिएंट बनाने हेतु):'
                    : 'Select from Your Created Products (to reuse or customize weight/details):'}
                </label>
                {savedProducts.length > 0 ? (
                  <>
                    <select
                      value={selectedProductId}
                      onChange={(e) => handleSelectExistingProduct(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand font-medium cursor-pointer"
                    >
                      <option value="">
                        {lang === 'hi'
                          ? '-- अपना बनाया गया उत्पाद चुनें --'
                          : '-- Select from My Created Products --'}
                      </option>
                      {savedProducts.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.name} [{prod.grade || 'M30'}] —{' '}
                          {Number(prod.weightKg || 0) > 0
                            ? `${Number(prod.weightKg).toFixed(2)} kg`
                            : 'Custom Weight'}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-brand font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {lang === 'hi'
                        ? 'चुनने के बाद आप वजन, नाम या कीमत अपनी मर्जी से बदल सकते हैं।'
                        : 'Selected product details load below — you can freely edit weight, name, or price.'}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-text-muted">
                    {lang === 'hi'
                      ? 'अभी कोई उत्पाद नहीं बना है। पहले "नया उत्पाद बनाएं" से उत्पाद जोड़ें, फिर वह यहाँ ड्रॉपडाउन में दिखेगा।'
                      : 'No products created yet. Add your first product using "Create New Product" and it will appear here in the dropdown.'}
                  </p>
                )}
              </div>
            ) : null}
          </Card>

          {/* SECTION 2: PRODUCT SPECIFICATIONS & INDEPENDENT WEIGHT */}
          <Card className="p-6 space-y-4">
            <h3 className="text-sm font-semibold text-text-primary border-b border-border pb-2">
              Product Master Specifications
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                label="Product Name"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. I-Shape 60mm Paver"
              />

              <FormField
                label="Product Code"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="e.g. PAV-I-60"
              />

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  Product Type / Category
                </label>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand"
                >
                  <option value="Paver">Paver Block</option>
                  <option value="Tile">Tile</option>
                  <option value="Kerbstone">Divider / Kerbstone</option>
                  <option value="Block">Hollow / Solid Block</option>
                  <option value="Other">Other Concrete Product</option>
                </select>
              </div>
            </div>

            {/* Independent Weight Field */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-emerald-500/10 p-4 rounded border border-emerald-500/20">
              <div className="sm:col-span-1">
                <label className="block text-sm font-bold text-emerald-800 dark:text-emerald-300 mb-1 flex items-center gap-1.5">
                  <Scale className="w-4 h-4" />
                  Product Weight (kg per piece) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formData.weightKg}
                  onChange={(e) => setFormData({ ...formData, weightKg: e.target.value })}
                  placeholder="e.g. 3.50"
                  className="w-full min-h-[40px] px-3 text-base font-bold font-mono bg-surface border border-emerald-500/40 rounded text-emerald-700 dark:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <span className="text-[11px] text-text-muted mt-0.5 block">
                  Used independently for batches, yield, and weighing
                </span>
              </div>

              <div className="sm:col-span-1">
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  Concrete Grade
                </label>
                <select
                  value={formData.grade}
                  onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                  className="w-full min-h-[40px] px-3 text-sm bg-surface text-text-primary border border-border rounded"
                >
                  <option value="M20">M20</option>
                  <option value="M25">M25</option>
                  <option value="M30">M30</option>
                  <option value="M35">M35</option>
                  <option value="M40">M40</option>
                  <option value="M50">M50</option>
                </select>
              </div>

              <div className="sm:col-span-1">
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  Selling Rate (₹ per piece) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formData.sellingPrice}
                  onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
                  placeholder="e.g. 36.00"
                  className="w-full min-h-[40px] px-3 text-sm font-mono bg-surface border border-border rounded"
                />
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
