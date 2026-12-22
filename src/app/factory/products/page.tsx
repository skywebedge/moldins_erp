'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Modal } from '../../../components/ui/Modal';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { api } from '../../../lib/api';
import { formatCurrency, formatIndianNumber } from '../../../lib/formatters';
import { findFactoryProduct, getProductPieceWeight } from '../../../lib/productWeights';
import { uploadImageFile, resolveMediaUrl } from '../../../lib/imageUpload';
import {
  Boxes,
  Plus,
  Edit,
  Trash2,
  Sparkles,
  Layers,
  Building2,
  RefreshCw,
  Scale,
  Eye,
  Camera,
} from 'lucide-react';

interface ProductItem {
  id: string;
  name: string;
  code: string | null;
  type: string;
  designName: string | null;
  colour: string | null;
  size: string | null;
  length: string | number | null;
  width: string | number | null;
  height: string | number | null;
  thickness: string | number | null;
  grade: string;
  unit: string;
  sellingPrice: string | number;
  labourRate?: string | number;
  minStock: string | number;
  currentStock: string | number;
  weightKg?: string | number | null;
  isFactoryProduct?: boolean;
  imageUrl?: string | null;
}

export default function ProductsPage() {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const toast = useToast();
  const isOwnerOrManager = user?.role === 'OWNER' || user?.role === 'FACTORY_MANAGER';

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Filters
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');

  // Delete Confirm
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState<boolean>(false);
  const [productToDelete, setProductToDelete] = useState<ProductItem | null>(null);

  // Weight Change Modal State
  const [weightChangeTarget, setWeightChangeTarget] = useState<ProductItem | null>(null);
  const [newWeightInput, setNewWeightInput] = useState<string>('');
  const [savingWeight, setSavingWeight] = useState<boolean>(false);

  // Image Viewer / Quick Upload Modal State
  const [imageViewTarget, setImageViewTarget] = useState<ProductItem | null>(null);
  const [uploadingModalImage, setUploadingModalImage] = useState<boolean>(false);

  const handleModalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !imageViewTarget) return;

    setUploadingModalImage(true);
    try {
      const uploadedUrl = await uploadImageFile(file, 'PRODUCT_IMAGE');
      const res = await api.put(`/api/products/${imageViewTarget.id}`, { imageUrl: uploadedUrl });
      if (res && res.success) {
        setProducts((prev) =>
          prev.map((p) => (p.id === imageViewTarget.id ? { ...p, imageUrl: uploadedUrl } : p))
        );
        setImageViewTarget((prev) => (prev ? { ...prev, imageUrl: uploadedUrl } : null));
        toast.success('Product image updated.');
      } else {
        toast.error(res?.message || 'Failed to save product image.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload product image.');
    } finally {
      setUploadingModalImage(false);
      e.target.value = '';
    }
  };

  const handleOpenWeightModal = (product: ProductItem) => {
    setWeightChangeTarget(product);
    const existingWt = product.weightKg ? Number(product.weightKg) : (findFactoryProduct(product.name)?.standardWeightKg || getProductPieceWeight(product.name));
    setNewWeightInput(String(existingWt.toFixed(2)));
  };

  const handleSaveWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weightChangeTarget) return;
    const wt = parseFloat(newWeightInput);
    if (isNaN(wt) || wt <= 0) {
      toast.warning('Please enter a valid positive weight in kg');
      return;
    }
    setSavingWeight(true);
    try {
      const res = await api.patch(`/api/products/${weightChangeTarget.id}/weight`, { weightKg: wt });
      if (res && res.success) {
        setProducts((prev) =>
          prev.map((p) => (p.id === weightChangeTarget.id ? { ...p, weightKg: wt } : p))
        );
        toast.success(`Weight updated to ${wt.toFixed(2)} kg`, weightChangeTarget.name);
        setWeightChangeTarget(null);
      } else {
        toast.error(res?.message || 'Failed to update weight');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error updating product weight');
    } finally {
      setSavingWeight(false);
    }
  };

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const json = await api.get('/api/products?limit=500');
      if (json && (json.success || Array.isArray(json.data))) {
        setProducts(json.data || []);
      } else {
        setErrorMsg(json?.message || 'Failed to load products');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error connecting to server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchType = typeFilter === 'ALL' || p.type?.toUpperCase() === typeFilter.toUpperCase();
      const matchGrade = gradeFilter === 'ALL' || p.grade?.toUpperCase() === gradeFilter.toUpperCase();
      return matchType && matchGrade;
    });
  }, [products, typeFilter, gradeFilter]);

  const availableTypes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.type) set.add(p.type);
    });
    return Array.from(set);
  }, [products]);

  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.grade) set.add(p.grade);
    });
    return Array.from(set);
  }, [products]);

  const kpiStats = useMemo(() => {
    const total = products.length;
    const tiles = products.filter((p) => p.type?.toUpperCase().includes('TILE') || p.type?.toUpperCase().includes('PAVER')).length;
    const blocks = products.filter((p) => p.type?.toUpperCase().includes('BLOCK')).length;
    const kerbstones = products.filter((p) => p.type?.toUpperCase().includes('KERB')).length;
    return { total, tiles, blocks, kerbstones };
  }, [products]);

  const handleDeleteConfirm = async () => {
    if (!productToDelete) return;
    const target = productToDelete;
    const prevProducts = [...products];

    // Optimistic UI: remove immediately
    setProducts((prev) => prev.filter((p) => p.id !== target.id));
    setDeleteConfirmOpen(false);
    setProductToDelete(null);

    try {
      const res = await api.delete(`/api/products/${target.id}`);
      if (res && res.success) {
        toast.success(`Product '${target.name}' deleted.`, 'Deleted');
      } else {
        setProducts(prevProducts);
        toast.error(res?.message || 'Failed to delete product.', 'Error');
      }
    } catch (err: any) {
      setProducts(prevProducts);
      toast.error(err.message || 'Failed to delete product.', 'Error');
    }
  };

  const columns: Column<ProductItem>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Product & Code',
        accessor: (row) => (
          <div className="flex items-center gap-2.5">
            {row.imageUrl && (
              <button
                type="button"
                onClick={() => setImageViewTarget(row)}
                className="w-8 h-8 rounded border border-border overflow-hidden bg-page shrink-0 cursor-pointer hover:ring-2 hover:ring-brand/40 transition-all"
                title="View Product Image"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(row.imageUrl)}
                  alt={row.name}
                  className="w-full h-full object-cover"
                />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-text-primary text-sm truncate max-w-[220px]">
                  {row.name}
                </span>
                {row.isFactoryProduct && (
                  <Badge variant="success" size="sm">
                    Factory Product
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 text-xs text-text-muted">
                {row.code && (
                  <span className="font-mono bg-page px-1 rounded border border-border text-[11px]">
                    {row.code}
                  </span>
                )}
                {row.designName && <span>· {row.designName}</span>}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'type',
        header: 'Type',
        accessor: (row) => {
          const t = row.type || '—';
          return <Badge variant="neutral">{t}</Badge>;
        },
      },
      {
        id: 'size',
        header: 'Dimensions',
        accessor: (row) => (
          <div>
            <div className="font-medium text-text-primary text-xs">
              {row.size || '—'}
            </div>
            {(row.length || row.width || row.thickness) && (
              <div className="text-[11px] text-text-muted font-mono">
                {row.length}×{row.width} {row.thickness ? `×${row.thickness}` : ''}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'grade',
        header: 'Grade',
        accessor: (row) => <Badge variant="info">{row.grade}</Badge>,
      },
      {
        id: 'colour',
        header: 'Colour',
        accessor: (row) => (
          <span className="text-xs text-text-secondary">
            {row.colour || 'Grey'}
          </span>
        ),
      },
      {
        id: 'pieceWeight',
        header: 'Weight per Piece',
        align: 'right',
        accessor: (row) => {
          const spec = findFactoryProduct(row.name);
          const wt = row.weightKg ? Number(row.weightKg) : (spec ? spec.standardWeightKg : getProductPieceWeight(row.name));
          return (
            <div className="flex flex-col items-end gap-0.5">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono text-sm">
                {wt.toFixed(2)} kg
              </span>
              <button
                type="button"
                onClick={() => handleOpenWeightModal(row)}
                className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline font-medium cursor-pointer"
                title="Change weight independently"
              >
                <Scale className="w-3 h-3" />
                <span>Weight Change</span>
              </button>
            </div>
          );
        },
      },
      {
        id: 'sellingPrice',
        header: lang === 'hi' ? 'दर (प्रति नग)' : 'Rate per Piece',
        align: 'right',
        accessor: (row) => (
          <div>
            <span className="font-semibold text-text-primary text-sm tabular-nums">
              {formatCurrency(row.sellingPrice)}
            </span>
            {Number(row.labourRate || 0) > 0 && (
              <div className="text-[11px] text-text-muted tabular-nums">
                {lang === 'hi' ? 'लेबर:' : 'Labor:'} {formatCurrency(row.labourRate || 0)}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'currentStock',
        header: lang === 'hi' ? 'वर्तमान स्टॉक' : 'Current Stock',
        align: 'right',
        accessor: (row) => {
          const cur = Number(row.currentStock || 0);
          const min = Number(row.minStock || 0);
          const isLow = cur < min;
          return (
            <div>
              <div
                className={`font-semibold text-sm tabular-nums ${
                  isLow ? 'text-danger' : 'text-text-primary'
                }`}
              >
                {formatIndianNumber(cur)}{' '}
                <span className="text-xs font-normal text-text-muted">{row.unit}</span>
              </div>
              {isLow && (
                <div className="text-[10px] text-danger font-medium">
                  {lang === 'hi' ? `कम (<${min})` : `Low (<${min})`}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        accessor: (row) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => setImageViewTarget(row)}
              className={`p-1 rounded transition-colors inline-flex items-center justify-center cursor-pointer ${
                row.imageUrl
                  ? 'text-brand hover:bg-brand-subtle'
                  : 'text-text-muted hover:text-text-primary hover:bg-page'
              }`}
              title={row.imageUrl ? 'View Product Image' : 'View / Upload Product Image'}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
            </button>
            {isOwnerOrManager && (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenWeightModal(row)}
                  className="p-1 rounded text-text-secondary hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors inline-flex items-center justify-center cursor-pointer"
                  title="Weight Change (Update weight independently)"
                >
                  <Scale className="w-3.5 h-3.5 shrink-0" />
                </button>
                <Link href={`/factory/products/edit/${row.id}`}>
                  <button
                    type="button"
                    className="p-1 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors inline-flex items-center justify-center"
                    title={t('common.edit', 'Edit')}
                  >
                    <Edit className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setProductToDelete(row);
                    setDeleteConfirmOpen(true);
                  }}
                  className="p-1 rounded text-text-secondary hover:text-danger hover:bg-danger-bg transition-colors inline-flex items-center justify-center"
                  title={t('common.delete', 'Delete')}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                </button>
              </>
            )}
          </div>
        ),
      },
    ],
    [lang, t, isOwnerOrManager]
  );

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/products">
      <div className="space-y-6">
        {/* 1. PAGE HEADER */}
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: t('nav.factory', 'Factory'), href: '/factory/dashboard' },
            { label: t('nav.factoryItems.products', 'Product Master') },
          ]}
          title={lang === 'hi' ? 'उत्पाद मास्टर' : 'Product Master'}
          description={
            lang === 'hi'
              ? 'पेवर टाइल, कंक्रीट ब्लॉक, कर्बस्टोन, मानक आकार एवं लाइव इन्वेंटरी'
              : 'All manufactured products (pavers, tiles, kerbstones) with stock and rates'
          }
          rulesTitle={lang === 'hi' ? 'उत्पाद नियम एवं विनिर्देश' : 'Product Rules & Guide'}
          rulesContent={
            <div className="space-y-2 text-xs leading-relaxed text-text-secondary">
              <p>
                <strong>{lang === 'hi' ? 'मानक टाइल आकार: ' : 'Standard Tile Sizes: '}</strong>
                {lang === 'hi'
                  ? 'प्राथमिक टाइल मानक 10" x 10" एवं 12" x 12" (1 फीट) हैं। संदर्भ दर ₹ 36/नग।'
                  : 'Primary standards are 10" x 10" and 12" x 12" (1 ft). Standard reference rate ₹ 36/pc.'}
              </p>
              <p>
                <strong>{lang === 'hi' ? 'न्यूनतम स्टॉक सीमा: ' : 'Minimum Stock Alert: '}</strong>
                {lang === 'hi'
                  ? 'जब स्टॉक न्यूनतम सीमा से नीचे जाता है, तो सिस्टम चेतावनी प्रदर्शित करता है।'
                  : 'When stock drops below the minimum limit, the system shows a low stock warning.'}
              </p>
            </div>
          }
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={fetchProducts}
                loading={loading}
                icon={<RefreshCw className="w-3.5 h-3.5 shrink-0" />}
              >
                <span>{t('common.refresh', 'Refresh')}</span>
              </Button>
              {isOwnerOrManager && (
                <Link href="/factory/products/add">
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                  >
                    <span>{lang === 'hi' ? 'नया उत्पाद' : 'Add Product'}</span>
                  </Button>
                </Link>
              )}
            </div>
          }
        />

        {/* 2. KPI ROW (4 compact tiles, height <= 88px, 1px border, 0 shadow, 24px number) */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            title={lang === 'hi' ? 'कुल उत्पाद' : 'Total Products'}
            value={formatIndianNumber(kpiStats.total)}
            unit={t('common.nos', 'Nos')}
            subtext={lang === 'hi' ? 'सक्रिय कैटलॉग उत्पाद' : 'Total products'}
            icon={<Boxes className="w-4 h-4" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'पेवर टाइल्स' : 'Paver Tiles'}
            value={formatIndianNumber(kpiStats.tiles)}
            unit={t('common.nos', 'Nos')}
            subtext={lang === 'hi' ? '10"x10" व 12"x12" मानक' : '10"x10" & 12"x12" standard'}
            icon={<Sparkles className="w-4 h-4" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'ठोस ब्लॉक्स' : 'Solid Blocks'}
            value={formatIndianNumber(kpiStats.blocks)}
            unit={t('common.nos', 'Nos')}
            subtext={lang === 'hi' ? 'M30 / M40 कंक्रीट' : 'M30 / M40 concrete'}
            icon={<Layers className="w-4 h-4" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कर्बस्टोन' : 'Kerbstones'}
            value={formatIndianNumber(kpiStats.kerbstones)}
            unit={t('common.nos', 'Nos')}
            subtext={lang === 'hi' ? 'रोड व फुटपाथ बैरियर' : 'Dividers & kerbstones'}
            icon={<Building2 className="w-4 h-4" />}
          />
        </div>

        {/* 3. FILTER ROW */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 px-3 rounded-md border border-border bg-surface text-text-primary text-xs font-medium focus:outline-none focus:border-brand"
          >
            <option value="ALL">{lang === 'hi' ? 'सभी प्रकार (All Types)' : 'All Types'}</option>
            {availableTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="h-9 px-3 rounded-md border border-border bg-surface text-text-primary text-xs font-medium focus:outline-none focus:border-brand"
          >
            <option value="ALL">{lang === 'hi' ? 'सभी ग्रेड (All Grades)' : 'All Grades'}</option>
            {availableGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {/* 4. DATA TABLE (The hero of the page) */}
        <DataTable
          data={filteredProducts}
          columns={columns}
          loading={loading}
          error={errorMsg}
          onRetry={fetchProducts}
          searchPlaceholder={t('common.searchPlaceholder', 'Search records...')}
          exportFileName="Products_Master"
          emptyTitle={lang === 'hi' ? 'कोई उत्पाद नहीं मिला' : 'No products found'}
          emptyDescription={
            lang === 'hi'
              ? 'वर्तमान फिल्टर से मेल खाता कोई उत्पाद उपलब्ध नहीं है।'
              : 'There are no products matching the active filter criteria.'
          }
          emptyAction={
            isOwnerOrManager ? (
              <Link href="/factory/products/add">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                >
                  <span>{lang === 'hi' ? 'नया उत्पाद जोड़ें' : 'Add First Product'}</span>
                </Button>
              </Link>
            ) : undefined
          }
        />
      </div>

      {/* Weight Change Independent Dialog */}
      <Modal
        isOpen={Boolean(weightChangeTarget)}
        onClose={() => setWeightChangeTarget(null)}
        title="Update Product Weight (Weight Change)"
        size="md"
      >
        <form onSubmit={handleSaveWeight} className="space-y-4">
          <div className="bg-emerald-500/10 p-3 rounded border border-emerald-500/20">
            <div className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">Selected Product</div>
            <div className="text-sm font-bold text-text-primary mt-0.5">{weightChangeTarget?.name}</div>
            {weightChangeTarget?.code && (
              <div className="text-xs font-mono text-text-muted mt-0.5">Code: {weightChangeTarget.code}</div>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-text-primary mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-emerald-600" />
              <span>Weight (kg per piece)</span>
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={newWeightInput}
              onChange={(e) => setNewWeightInput(e.target.value)}
              placeholder="e.g. 4.50"
              className="w-full min-h-[44px] px-3 text-lg font-bold font-mono bg-surface border border-border rounded focus:outline-none focus:ring-2 focus:ring-brand text-text-primary"
              autoFocus
            />
            <p className="text-xs text-text-muted mt-1">
              Changes this product&apos;s standard weight independently across production calculations and challans.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setWeightChangeTarget(null)}
            >
              <span>Cancel</span>
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={savingWeight}
              icon={<Scale className="w-4 h-4" />}
            >
              <span>Save Weight</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Product Image View / Upload Modal */}
      <Modal
        isOpen={!!imageViewTarget}
        onClose={() => setImageViewTarget(null)}
        title={imageViewTarget ? `${imageViewTarget.name}${imageViewTarget.code ? ` (${imageViewTarget.code})` : ''}` : 'Product Image'}
        size="md"
      >
        <div className="flex flex-col items-center gap-4">
          {imageViewTarget?.imageUrl ? (
            <div className="w-full flex justify-center bg-page rounded-lg border border-border p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveMediaUrl(imageViewTarget.imageUrl)}
                alt={imageViewTarget.name}
                className="max-h-[65vh] w-auto rounded object-contain"
              />
            </div>
          ) : (
            <div className="w-full py-12 flex flex-col items-center justify-center text-text-muted border border-dashed border-border rounded-lg bg-page/50 gap-2">
              <Camera className="w-8 h-8 opacity-60" />
              <p className="text-xs">No image uploaded for this product yet.</p>
            </div>
          )}

          <div className="w-full flex items-center justify-between gap-2 pt-2 border-t border-border">
            {isOwnerOrManager ? (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-brand text-white text-xs font-semibold cursor-pointer hover:opacity-95">
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {uploadingModalImage
                    ? 'Uploading...'
                    : imageViewTarget?.imageUrl
                    ? 'Change Image'
                    : 'Upload Image'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleModalImageUpload}
                  disabled={uploadingModalImage}
                  className="hidden"
                />
              </label>
            ) : (
              <div />
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setImageViewTarget(null)}
            >
              <span>Close</span>
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        title={lang === 'hi' ? 'उत्पाद हटाएं?' : 'Delete Product?'}
        message={
          lang === 'hi'
            ? `क्या आप "${productToDelete?.name}" को हटाना चाहते हैं?`
            : `Are you sure you want to delete "${productToDelete?.name}"?`
        }
        confirmLabel={t('common.delete', 'Delete')}
        cancelLabel={t('common.cancel', 'Cancel')}
        isDanger
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          setDeleteConfirmOpen(false);
          setProductToDelete(null);
        }}
      />
    </AppShell>
  );
}
