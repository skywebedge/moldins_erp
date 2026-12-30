'use client';

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { KpiCard } from '../../../components/ui/KpiCard';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Modal } from '../../../components/ui/Modal';
import { FormField } from '../../../components/ui/FormField';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { BankStatementFilter, StatementPeriod, PaymentModeFilter } from '../../../components/ui/BankStatementFilter';
import { formatCurrency, formatIndianNumber } from '../../../lib/formatters';
import { resolveMediaUrl } from '../../../lib/imageUpload';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import {
  Boxes,
  Layers,
  RefreshCw,
  AlertTriangle,
  TrendingUp,
  ExternalLink,
  Shield,
  HardHat,
  Wrench,
  Package,
  Plus,
  UserCheck,
  History,
  ArrowDownLeft,
  ArrowUpRight,
  X,
  Info,
  Check,
  Camera,
  Edit2,
  Trash2,
} from 'lucide-react';

interface ProductItem {
  id: string;
  name: string;
  nameHindi: string | null;
  type?: string;
  productType?: string;
  grade?: string;
  currentStock: number | string;
  openingStock?: number;
  inwardQty?: number;
  outwardQty?: number;
  dispatchedQty?: number;
  breakageQty?: number;
  closingStock?: number;
  minStock: number | string;
  unit: string;
  sellingPrice: number | string;
  imageUrl?: string | null;
}

interface RawMaterialItem {
  id: string;
  name: string;
  nameHindi: string | null;
  unit: string;
  currentStock: number | string;
  openingStock?: number;
  inwardQty?: number;
  outwardQty?: number;
  closingStock?: number;
  minStock: number | string;
  costPerUnit?: number | string;
  avgPurchaseRate?: number | string;
  category?: { name: string } | null;
}

export interface ConsumableItem {
  id: string;
  name: string;
  nameHindi: string | null;
  category: string;
  unit: string;
  totalInward: number;       // Kitne mangaye (Total Inward / Purchased)
  totalIssued: number;       // Kitne use ho gaye (Issued to Labour / Used)
  currentStock: number;      // Kitne padi hai (Current Stock in Hand = Inward - Issued)
  minStock: number;          // Minimum alert stock
  avgCostPerUnit: number;    // Kharid dar (₹)
  lastInwardDate?: string;
  lastIssuedDate?: string;
}

export interface ConsumableIssueLog {
  id: string;
  consumableId: string;
  itemName: string;
  issuedTo: string;          // Labour / Worker Name
  quantity: number;
  unit: string;
  date: string;
  purpose?: string;
}

const CONSUMABLES_STORAGE_KEY = 'moldins_store_consumables_v2';
const ISSUE_LOGS_STORAGE_KEY = 'moldins_store_issue_logs_v2';

const INITIAL_CONSUMABLES: ConsumableItem[] = [];

const INITIAL_ISSUE_LOGS: ConsumableIssueLog[] = [];

const QUICK_WORKERS = [
  'रमेश कुमार (Casting Yard)',
  'मुकेश हेल्पर (Moulding Section)',
  'सुनील ऑपरेटर (Batching Plant)',
  'राजेश (Curing Tank)',
  'सोनू (Mixer Operator)',
  'सुरेश (Pallet & Despatch)',
  'अशोक (Yard Worker)',
  'दिनेश (Maintenance)',
];

const QUICK_PURPOSES = [
  'Casting Yard Work',
  'Mould Spraying & Cleaning',
  'Safety PPE Compliance',
  'Curing & Stacking',
  'Pallet Packing & Dispatch',
  'Factory Maintenance',
];

function ProductThumb({ imageUrl, name, onPreview }: { imageUrl?: string | null; name: string; onPreview: (url: string) => void }) {
  const [failed, setFailed] = useState(false);
  const src = resolveMediaUrl(imageUrl);

  if (!src || failed) {
    return (
      <div className="w-8 h-8 rounded border border-border/70 flex items-center justify-center text-text-muted bg-page shrink-0">
        <Boxes className="w-3.5 h-3.5" />
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt={name}
      className="w-8 h-8 object-cover rounded border border-border cursor-pointer hover:opacity-85 shrink-0"
      onClick={() => onPreview(src)}
      onError={() => setFailed(true)}
    />
  );
}

function FactoryStockContent() {
  const { lang, t } = useLanguage();
  const { user } = useAuth();

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const [activeTab, setActiveTab] = useState<'PRODUCTS' | 'RAW_MATERIALS' | 'CONSUMABLES' | 'LOW_STOCK'>('PRODUCTS');
  const searchParams = useSearchParams();

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'CONSUMABLES') setActiveTab('CONSUMABLES');
    else if (tabParam === 'RAW_MATERIALS') setActiveTab('RAW_MATERIALS');
    else if (tabParam === 'LOW_STOCK') setActiveTab('LOW_STOCK');
    else if (tabParam === 'PRODUCTS') setActiveTab('PRODUCTS');
  }, [searchParams]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterialItem[]>([]);
  const [consumables, setConsumables] = useState<ConsumableItem[]>(INITIAL_CONSUMABLES);
  const [issueLogs, setIssueLogs] = useState<ConsumableIssueLog[]>(INITIAL_ISSUE_LOGS);
  const [consumableCategoryFilter, setConsumableCategoryFilter] = useState<string>('ALL');

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const toast = useToast();

  // Modals state
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [selectedItemForIssue, setSelectedItemForIssue] = useState<ConsumableItem | null>(null);
  const [issueWorkerName, setIssueWorkerName] = useState('');
  const [issueQty, setIssueQty] = useState<number | string>(1);
  const [issueDate, setIssueDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [issuePurpose, setIssuePurpose] = useState('');

  // Product Image Viewer State
  const [selectedProductImage, setSelectedProductImage] = useState<string | null>(null);

  // Opening Stock Inline Edit State
  const [openingEditTarget, setOpeningEditTarget] = useState<{
    type: 'PRODUCT' | 'RAW_MATERIAL';
    id: string;
    name: string;
    unit: string;
    openingStock: string;
  } | null>(null);
  const [savingOpening, setSavingOpening] = useState(false);

  const handleSaveOpeningStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openingEditTarget) return;
    const val = Math.max(0, Number(openingEditTarget.openingStock) || 0);
    setSavingOpening(true);
    try {
      const headers = getAuthHeaders();
      const endpoint =
        openingEditTarget.type === 'PRODUCT'
          ? `/api/products/${openingEditTarget.id}`
          : `/api/raw-materials/${openingEditTarget.id}`;
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({ openingStock: val }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to update opening stock');
      }
      toast.success(lang === 'hi' ? 'ओपनिंग स्टॉक अपडेट हो गया' : 'Opening stock updated');
      setOpeningEditTarget(null);
      fetchData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update opening stock');
    } finally {
      setSavingOpening(false);
    }
  };

  // Stock Delete & Consumable Edit State
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'PRODUCT' | 'RAW_MATERIAL' | 'CONSUMABLE'; id: string; name: string } | null>(null);
  const [editingConsumable, setEditingConsumable] = useState<ConsumableItem | null>(null);

  const handleConfirmDeleteStock = async () => {
    if (!deleteTarget) return;
    const { type, id } = deleteTarget;
    setDeleteTarget(null);

    if (type === 'CONSUMABLE') {
      try {
        const headers = getAuthHeaders();
        const res = await fetch(`/api/store-consumables/${id}`, { method: 'DELETE', headers, credentials: 'include' });
        const json = await res.json();
        if (res.ok && json.success) {
          setConsumables((prev) => prev.filter((c) => c.id !== id));
          toast.success(lang === 'hi' ? 'स्टोर आइटम सफलतापूर्वक हटाया गया' : 'Store item deleted successfully');
        } else {
          const msg = json.message || 'Failed to delete store item';
          setErrorMsg(msg);
          toast.error(msg);
        }
      } catch {
        const msg = 'Error deleting store item';
        setErrorMsg(msg);
        toast.error(msg);
      }
      return;
    }

    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const endpoint = type === 'PRODUCT' ? `/api/products/${id}` : `/api/raw-materials/${id}`;
      const res = await fetch(endpoint, { method: 'DELETE', headers, credentials: 'include' });
      const json = await res.json();
      if (res.ok && json.success) {
        if (type === 'PRODUCT') {
          setProducts((prev) => prev.filter((p) => p.id !== id));
        } else {
          setRawMaterials((prev) => prev.filter((m) => m.id !== id));
        }
        toast.success(`${type === 'PRODUCT' ? 'Product' : 'Raw Material'} deleted successfully`);
      } else {
        const msg = json.message || 'Failed to delete item';
        setErrorMsg(msg);
        toast.error(msg);
      }
    } catch {
      const msg = 'Error deleting item';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  const handleSaveEditedConsumable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConsumable || !editingConsumable.name.trim()) return;
    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/store-consumables/${editingConsumable.id}`, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(editingConsumable),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setConsumables((prev) => prev.map((c) => (c.id === editingConsumable.id ? json.data : c)));
        setEditingConsumable(null);
        toast.success(lang === 'hi' ? 'स्टोर आइटम अपडेट हो गया' : 'Store item updated successfully');
      } else {
        const msg = json.message || 'Failed to update store item';
        setErrorMsg(msg);
        toast.error(msg);
      }
    } catch {
      const msg = 'Error updating store item';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  const [issueRemarks, setIssueRemarks] = useState('');
  const [issueError, setIssueError] = useState('');

  const [isInwardModalOpen, setIsInwardModalOpen] = useState(false);
  const [selectedItemForInward, setSelectedItemForInward] = useState<ConsumableItem | null>(null);
  const [inwardQty, setInwardQty] = useState<number | string>('');
  const [inwardRate, setInwardRate] = useState<number | string>('');
  const [inwardSupplier, setInwardSupplier] = useState('');
  const [inwardBillNo, setInwardBillNo] = useState('');
  const [inwardDate, setInwardDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [inwardError, setInwardError] = useState('');

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyItemFilter, setHistoryItemFilter] = useState<string>('ALL');

  // Load auto-synced stock register (default: All Time live inventory) + store consumables
  const [filterPeriod, setFilterPeriod] = useState<StatementPeriod>('ALL');
  const [filterFromDate, setFilterFromDate] = useState<string | undefined>(undefined);
  const [filterToDate, setFilterToDate] = useState<string | undefined>(undefined);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterPaymentMode, setFilterPaymentMode] = useState<PaymentModeFilter>('ALL');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const headers = getAuthHeaders();

      const regParams = new URLSearchParams();
      if (filterPeriod !== 'ALL') {
        if (filterFromDate) regParams.set('fromDate', filterFromDate);
        if (filterToDate) regParams.set('toDate', filterToDate);
      }
      const regUrl = `/api/stock-forecast/register${regParams.toString() ? `?${regParams.toString()}` : ''}`;

      const [regRes, consRes] = await Promise.all([
        fetch(regUrl, { credentials: 'include', headers, cache: 'no-store' }),
        fetch('/api/store-consumables?limit=500', { credentials: 'include', headers, cache: 'no-store' }),
      ]);

      const [regData, consData] = await Promise.all([regRes.json(), consRes.json()]);

      if (regRes.ok && regData.success && regData.data) {
        setProducts(Array.isArray(regData.data.products) ? regData.data.products : []);
        setRawMaterials(Array.isArray(regData.data.rawMaterials) ? regData.data.rawMaterials : []);
      } else {
        setErrorMsg(regData.message || regData.error || 'Failed to load stock register');
      }

      if (consRes.ok && consData.success) {
        setConsumables(Array.isArray(consData.data) ? consData.data : []);
        setIssueLogs(Array.isArray(consData.issueLogs) ? consData.issueLogs : []);
      }
    } catch (err: any) {
      console.error('Error fetching stock data:', err);
      setErrorMsg(err.message || 'Failed to load stock data');
    } finally {
      setLoading(false);
    }
  }, [filterPeriod, filterFromDate, filterToDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    let list = products;
    if (activeTab === 'LOW_STOCK') {
      list = list.filter((p) => {
        const cur = parseFloat(String(p.closingStock ?? p.currentStock)) || 0;
        const min = parseFloat(String(p.minStock)) || 0;
        return min > 0 && cur <= min;
      });
    }
    if (filterSearch.trim()) {
      const q = filterSearch.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.nameHindi && p.nameHindi.toLowerCase().includes(q)) ||
          (p.type || p.productType || '').toLowerCase().includes(q) ||
          (p.grade || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [products, activeTab, filterSearch]);

  // Filtered Raw Materials
  const filteredRawMaterials = useMemo(() => {
    let list = rawMaterials;
    if (activeTab === 'LOW_STOCK') {
      list = list.filter((m) => {
        const cur = parseFloat(String(m.closingStock ?? m.currentStock)) || 0;
        const min = parseFloat(String(m.minStock)) || 0;
        return min > 0 && cur <= min;
      });
    }
    if (filterSearch.trim()) {
      const q = filterSearch.toLowerCase();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.nameHindi && m.nameHindi.toLowerCase().includes(q)) ||
          (m.category?.name && m.category.name.toLowerCase().includes(q))
      );
    }
    return list;
  }, [rawMaterials, activeTab, filterSearch]);

  // Filtered Consumables
  const filteredConsumables = useMemo(() => {
    let list = consumables;
    if (consumableCategoryFilter !== 'ALL') {
      list = list.filter((c) => c.category === consumableCategoryFilter);
    }
    if (activeTab === 'LOW_STOCK') {
      list = list.filter((c) => c.minStock > 0 && c.currentStock <= c.minStock);
    }
    if (filterSearch.trim()) {
      const q = filterSearch.toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.nameHindi && c.nameHindi.toLowerCase().includes(q)) ||
          c.category.toLowerCase().includes(q) ||
          c.unit.toLowerCase().includes(q)
      );
    }
    return list;
  }, [consumables, consumableCategoryFilter, activeTab, filterSearch]);

  // Consumable Stats
  const consumableStats = useMemo(() => {
    const totalItems = consumables.length;
    const totalInwardQty = consumables.reduce((sum, c) => sum + (c.totalInward || 0), 0);
    const totalIssuedQty = consumables.reduce((sum, c) => sum + (c.totalIssued || 0), 0);
    const totalInHandQty = consumables.reduce((sum, c) => sum + (c.currentStock || 0), 0);
    const totalValuation = consumables.reduce((sum, c) => sum + (c.currentStock || 0) * (c.avgCostPerUnit || 0), 0);
    const lowCount = consumables.filter((c) => c.minStock > 0 && c.currentStock <= c.minStock).length;
    return { totalItems, totalInwardQty, totalIssuedQty, totalInHandQty, totalValuation, lowCount };
  }, [consumables]);

  // Financial & Piece KPIs
  const productPieceTotals = useMemo(() => {
    return products.reduce(
      (acc, p) => {
        acc.opening += Number(p.openingStock ?? 0);
        acc.produced += Number(p.inwardQty ?? 0);
        acc.dispatched += Number(p.outwardQty ?? 0);
        acc.closing += Number(p.closingStock ?? p.currentStock ?? 0);
        return acc;
      },
      { opening: 0, produced: 0, dispatched: 0, closing: 0 }
    );
  }, [products]);

  const totalProductValuation = useMemo(() => {
    return products.reduce((sum, p) => {
      const stock = Math.max(0, Number(p.closingStock ?? p.currentStock ?? 0));
      const price = parseFloat(String(p.sellingPrice)) || 0;
      return sum + stock * price;
    }, 0);
  }, [products]);

  const totalRawMaterialValuation = useMemo(() => {
    return rawMaterials.reduce((sum, m) => {
      const stock = Math.max(0, Number(m.closingStock ?? m.currentStock ?? 0));
      const cost = parseFloat(String(m.avgPurchaseRate ?? m.costPerUnit ?? 0)) || 0;
      return sum + stock * cost;
    }, 0);
  }, [rawMaterials]);

  const lowStockCount = useMemo(() => {
    const lowProds = products.filter((p) => {
      const cur = Number(p.closingStock ?? p.currentStock ?? 0);
      const min = parseFloat(String(p.minStock)) || 0;
      return min > 0 && cur <= min;
    }).length;
    const lowRm = rawMaterials.filter((m) => {
      const cur = Number(m.closingStock ?? m.currentStock ?? 0);
      const min = parseFloat(String(m.minStock)) || 0;
      return min > 0 && cur <= min;
    }).length;
    const lowCons = consumables.filter((c) => c.minStock > 0 && c.currentStock <= c.minStock).length;
    return lowProds + lowRm + lowCons;
  }, [products, rawMaterials, consumables]);

  // Export Stock to Excel
  const handleExportExcel = async () => {
    try {
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();

      // Sheet 1: Finished Goods
      const wsProd = workbook.addWorksheet('Finished Goods');
      wsProd.columns = [
        { header: 'Product Name', key: 'name', width: 28 },
        { header: 'Type', key: 'productType', width: 14 },
        { header: 'Grade', key: 'grade', width: 10 },
        { header: 'Opening Stock', key: 'openingStock', width: 14 },
        { header: 'Produced (+In)', key: 'inwardQty', width: 15 },
        { header: 'Dispatched (-Out)', key: 'outwardQty', width: 16 },
        { header: 'Closing (Remaining)', key: 'closingStock', width: 18 },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Price (₹)', key: 'sellingPrice', width: 14 },
        { header: 'Closing Value (₹)', key: 'totalValue', width: 18 },
      ];
      filteredProducts.forEach((p) => {
        const closing = Number(p.closingStock ?? p.currentStock ?? 0);
        const pr = parseFloat(String(p.sellingPrice)) || 0;
        wsProd.addRow({
          name: p.name,
          productType: p.type || p.productType || 'TILE',
          grade: p.grade || '—',
          openingStock: Number(p.openingStock ?? 0),
          inwardQty: Number(p.inwardQty ?? 0),
          outwardQty: Number(p.outwardQty ?? 0),
          closingStock: closing,
          unit: p.unit,
          sellingPrice: pr,
          totalValue: closing * pr,
        });
      });
      wsProd.getRow(1).font = { bold: true };

      // Sheet 2: Raw Materials
      const wsRm = workbook.addWorksheet('Raw Materials');
      wsRm.columns = [
        { header: 'Material Name', key: 'name', width: 28 },
        { header: 'Category', key: 'category', width: 18 },
        { header: 'Opening Stock', key: 'openingStock', width: 14 },
        { header: 'Inward (+In)', key: 'inwardQty', width: 14 },
        { header: 'Used (-Out)', key: 'outwardQty', width: 14 },
        { header: 'Closing (Remaining)', key: 'closingStock', width: 18 },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Cost per Unit (₹)', key: 'costPerUnit', width: 16 },
        { header: 'Closing Value (₹)', key: 'totalValue', width: 18 },
      ];
      filteredRawMaterials.forEach((m) => {
        const closing = Number(m.closingStock ?? m.currentStock ?? 0);
        const cost = parseFloat(String(m.avgPurchaseRate ?? m.costPerUnit ?? 0)) || 0;
        wsRm.addRow({
          name: m.name,
          category: m.category?.name || 'General',
          openingStock: Number(m.openingStock ?? 0),
          inwardQty: Number(m.inwardQty ?? 0),
          outwardQty: Number(m.outwardQty ?? 0),
          closingStock: closing,
          unit: m.unit,
          costPerUnit: cost,
          totalValue: closing * cost,
        });
      });
      wsRm.getRow(1).font = { bold: true };

      // Sheet 3: Store & Labour Kits
      const wsCons = workbook.addWorksheet('Store & Labour Kits');
      wsCons.columns = [
        { header: 'Item Name', key: 'name', width: 30 },
        { header: 'Hindi Name', key: 'nameHindi', width: 25 },
        { header: 'Category', key: 'category', width: 18 },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: lang === 'hi' ? 'मंगाया (Total Inward)' : 'Total Inward', key: 'totalInward', width: 18 },
        { header: lang === 'hi' ? 'खर्च (Used / Issued)' : 'Used / Issued', key: 'totalIssued', width: 18 },
        { header: lang === 'hi' ? 'स्टॉक शेष (Stock In Hand)' : 'Stock In Hand', key: 'currentStock', width: 18 },
        { header: 'Min Stock', key: 'minStock', width: 12 },
        { header: 'Rate (₹)', key: 'avgCostPerUnit', width: 14 },
        { header: 'Total Value (₹)', key: 'totalValue', width: 18 },
        { header: 'Status', key: 'status', width: 14 },
      ];
      filteredConsumables.forEach((c) => {
        const isOut = c.currentStock <= 0;
        const isLow = !isOut && c.minStock > 0 && c.currentStock <= c.minStock;
        wsCons.addRow({
          name: c.name,
          nameHindi: c.nameHindi || '',
          category: c.category,
          unit: c.unit,
          totalInward: c.totalInward,
          totalIssued: c.totalIssued,
          currentStock: c.currentStock,
          minStock: c.minStock,
          avgCostPerUnit: c.avgCostPerUnit || 0,
          totalValue: c.currentStock * (c.avgCostPerUnit || 0),
          status: isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock',
        });
      });
      wsCons.getRow(1).font = { bold: true };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Factory_Stock_Register_${new Date().toISOString().split('T')[0]}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error generating Excel:', err);
    }
  };

  // Handlers for Issue, Inward, and New Item
  const handleConfirmIssue = async () => {
    if (!selectedItemForIssue) return;
    const qty = parseFloat(String(issueQty)) || 0;
    if (qty <= 0) {
      setIssueError(lang === 'hi' ? 'कृपया मान्य संख्या दर्ज करें' : 'Please enter a valid quantity');
      return;
    }
    if (qty > selectedItemForIssue.currentStock) {
      setIssueError(
        lang === 'hi'
          ? `स्टोर में केवल ${selectedItemForIssue.currentStock} ${selectedItemForIssue.unit} उपलब्ध है!`
          : `Only ${selectedItemForIssue.currentStock} ${selectedItemForIssue.unit} available in stock!`
      );
      return;
    }
    if (!issueWorkerName.trim()) {
      setIssueError(lang === 'hi' ? 'लेबर / कर्मचारी का नाम दर्ज करें' : 'Please enter worker / labour name');
      return;
    }

    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/store-consumables/${selectedItemForIssue.id}/issue`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          issuedTo: issueWorkerName.trim(),
          quantity: qty,
          date: issueDate || new Date().toISOString().split('T')[0],
          purpose: issuePurpose.trim() || issueRemarks.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setIssueError(json.message || 'Failed to issue store item');
        return;
      }

      setConsumables((prev) => prev.map((c) => (c.id === selectedItemForIssue.id ? json.data : c)));
      if (json.log) {
        setIssueLogs((prev) => [json.log, ...prev]);
      }

      // Also push to backend /api/item-issues register
      await fetch('/api/item-issues', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          item: `${selectedItemForIssue.name} (${qty} ${selectedItemForIssue.unit})`,
          issuedTo: issueWorkerName.trim(),
          issueDate: issueDate || new Date().toISOString().split('T')[0],
          remarks: issuePurpose.trim() || issueRemarks.trim() || undefined,
        }),
      }).catch(() => {});

      setIsIssueModalOpen(false);
      toast.success(
        lang === 'hi'
          ? `${qty} ${selectedItemForIssue.unit} '${selectedItemForIssue.nameHindi || selectedItemForIssue.name}' लेबर '${issueWorkerName}' को जारी किए गए! (शेष स्टॉक: ${selectedItemForIssue.currentStock - qty})`
          : `${qty} ${selectedItemForIssue.unit} '${selectedItemForIssue.name}' issued to '${issueWorkerName}'! (Remaining stock: ${selectedItemForIssue.currentStock - qty})`
      );
    } catch {
      setIssueError('Error issuing store item');
      toast.error('Error issuing store item');
    }
  };

  const handleConfirmInward = async () => {
    if (!selectedItemForInward) return;
    const qty = parseFloat(String(inwardQty)) || 0;
    if (qty <= 0) {
      const msg = lang === 'hi' ? 'कृपया मान्य आवक संख्या दर्ज करें' : 'Please enter valid inward quantity';
      setInwardError(msg);
      toast.error(msg);
      return;
    }
    const rate = parseFloat(String(inwardRate)) || selectedItemForInward.avgCostPerUnit || 0;

    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/store-consumables/${selectedItemForInward.id}/inward`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          quantity: qty,
          rate,
          date: inwardDate || new Date().toISOString().split('T')[0],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.message || 'Failed to record inward stock';
        setInwardError(msg);
        toast.error(msg);
        return;
      }

      setConsumables((prev) => prev.map((c) => (c.id === selectedItemForInward.id ? json.data : c)));
      setIsInwardModalOpen(false);
      toast.success(
        lang === 'hi'
          ? `+${qty} ${selectedItemForInward.unit} '${selectedItemForInward.nameHindi || selectedItemForInward.name}' की आवक दर्ज हो गई! (वर्तमान उपलब्ध स्टॉक: ${selectedItemForInward.currentStock + qty})`
          : `+${qty} ${selectedItemForInward.unit} '${selectedItemForInward.name}' inward recorded! (Current in hand: ${selectedItemForInward.currentStock + qty})`
      );
    } catch {
      setInwardError('Error recording inward stock');
      toast.error('Error recording inward stock');
    }
  };

  // Product Columns (100% Auto-Synced & Compact 7-column layout so all columns fit cleanly on screen)
  const productColumns: Column<ProductItem>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      headerHi: 'उत्पाद का नाम',
      headerEn: 'Product',
      header: lang === 'hi' ? 'उत्पाद का नाम' : 'Product',
      sortable: true,
      exportValue: (p: ProductItem) => (lang === 'hi' && p.nameHindi ? `${p.name} (${p.nameHindi})` : p.name),
      accessor: (p: ProductItem) => (
        <div className="flex items-center gap-2.5 min-w-[170px]">
          <ProductThumb
            imageUrl={p.imageUrl}
            name={p.name}
            onPreview={(url) => setSelectedProductImage(url)}
          />
          <div className="min-w-0">
            <div className="font-semibold text-text-primary text-xs sm:text-sm truncate">{p.name}</div>
            <div className="flex items-center gap-1 mt-0.5">
              <Badge variant="neutral" size="sm">{p.type || p.productType || 'TILE'}</Badge>
              {p.grade && <Badge variant="info" size="sm">{p.grade}</Badge>}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'openingStock',
      accessorKey: 'openingStock',
      headerHi: 'शुरुआती',
      headerEn: 'Opening',
      header: lang === 'hi' ? 'शुरुआती' : 'Opening',
      align: 'right',
      sortable: true,
      exportValue: (p: ProductItem) => `${formatIndianNumber(Number(p.openingStock ?? 0), 2, true)} ${p.unit}`,
      accessor: (p: ProductItem) => {
        const val = Number(p.openingStock ?? 0);
        return (
          <button
            type="button"
            onClick={() =>
              setOpeningEditTarget({
                type: 'PRODUCT',
                id: p.id,
                name: p.name,
                unit: p.unit,
                openingStock: String(val),
              })
            }
            className="inline-flex items-center gap-1 group cursor-pointer hover:underline"
            title={lang === 'hi' ? 'ओपनिंग स्टॉक बदलें' : 'Edit Opening Stock'}
          >
            <span
              className={`font-mono text-xs whitespace-nowrap ${
                val < 0 ? 'text-danger font-medium' : val > 0 ? 'text-text-primary font-medium' : 'text-text-muted'
              }`}
            >
              {formatIndianNumber(val, 2, true)}
            </span>
            <Edit2 className="w-3 h-3 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        );
      },
    },
    {
      id: 'inwardQty',
      accessorKey: 'inwardQty',
      headerHi: 'फैक्ट्री में बने (+)',
      headerEn: 'Made (+In)',
      header: lang === 'hi' ? 'फैक्ट्री में बने (+)' : 'Made (+In)',
      align: 'right',
      sortable: true,
      exportValue: (p: ProductItem) => `${formatIndianNumber(Number(p.inwardQty ?? 0), 2, true)} ${p.unit}`,
      accessor: (p: ProductItem) => (
        <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          +{formatIndianNumber(Number(p.inwardQty ?? 0), 2, true)}
        </span>
      ),
    },
    {
      id: 'outwardQty',
      accessorKey: 'outwardQty',
      headerHi: 'डिस्पैच / गए (-)',
      headerEn: 'Sent Out (-Out)',
      header: lang === 'hi' ? 'डिस्पैच / गए (-)' : 'Sent Out (-Out)',
      align: 'right',
      sortable: true,
      exportValue: (p: ProductItem) => `${formatIndianNumber(Number(p.outwardQty ?? 0), 2, true)} ${p.unit}`,
      accessor: (p: ProductItem) => {
        const out = Number(p.outwardQty ?? 0);
        const brk = Number(p.breakageQty ?? 0);
        return (
          <div className="text-right font-mono whitespace-nowrap">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              -{formatIndianNumber(out, 2, true)}
            </span>
            {brk > 0 && (
              <div className="text-[10px] text-text-muted">
                ({lang === 'hi' ? 'टूट' : 'Brk'}: {formatIndianNumber(brk, 2, true)})
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: 'closingStock',
      accessorKey: 'closingStock',
      headerHi: 'अभी बचा स्टॉक',
      headerEn: 'Stock Left',
      header: lang === 'hi' ? 'अभी बचा स्टॉक' : 'Stock Left',
      align: 'right',
      sortable: true,
      exportValue: (p: ProductItem) => `${formatIndianNumber(Number(p.closingStock ?? p.currentStock ?? 0), 2, true)} ${p.unit}`,
      accessor: (p: ProductItem) => {
        const closing = Number(p.closingStock ?? p.currentStock ?? 0);
        const min = parseFloat(String(p.minStock)) || 0;
        const isNegative = closing < 0;
        const isLow = !isNegative && min > 0 && closing <= min;
        return (
          <div className="text-right font-mono whitespace-nowrap">
            <strong
              className={
                isNegative || isLow
                  ? 'text-danger font-bold text-sm'
                  : closing > 0
                  ? 'text-emerald-700 dark:text-emerald-400 font-bold text-sm'
                  : 'text-text-muted font-bold text-sm'
              }
            >
              {formatIndianNumber(closing, 2, true)} {p.unit}
            </strong>
            <div className="flex items-center justify-end gap-1 mt-0.5">
              {isNegative ? (
                <span className="text-[10px] font-sans font-semibold text-danger bg-danger/10 px-1.5 py-0.5 rounded">
                  {lang === 'hi' ? 'उत्पादन एंट्री बाकी' : 'Prod entry pending'}
                </span>
              ) : isLow ? (
                <Badge variant="danger" size="sm">{lang === 'hi' ? 'कम स्टॉक' : 'Low Stock'}</Badge>
              ) : closing > 0 ? (
                <span className="text-[10px] font-sans text-emerald-700 dark:text-emerald-400">
                  {lang === 'hi' ? 'उपलब्ध' : 'In Stock'}
                </span>
              ) : null}
              {!isNegative && min > 0 && (
                <span className="text-[10px] text-text-muted">
                  Min: {formatIndianNumber(min, 2, true)}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      id: 'valuation',
      headerHi: 'मूल्य / दर',
      headerEn: 'Value / Rate',
      header: lang === 'hi' ? 'मूल्य / दर' : 'Value / Rate',
      align: 'right',
      sortable: true,
      exportValue: (p: ProductItem) => {
        const cur = Math.max(0, Number(p.closingStock ?? p.currentStock ?? 0));
        const pr = parseFloat(String(p.sellingPrice)) || 0;
        return formatCurrency(cur * pr);
      },
      accessor: (p: ProductItem) => {
        const cur = Math.max(0, Number(p.closingStock ?? p.currentStock ?? 0));
        const pr = parseFloat(String(p.sellingPrice)) || 0;
        return (
          <div className="text-right font-mono whitespace-nowrap">
            <div className="font-semibold text-xs text-emerald-600 dark:text-emerald-400">
              {formatCurrency(cur * pr)}
            </div>
            <div className="text-[10px] text-text-muted">
              {formatCurrency(pr)}/{p.unit}
            </div>
          </div>
        );
      },
    },
    {
      id: 'actions',
      headerEn: 'Actions',
      header: 'Actions',
      align: 'center',
      accessor: (p: ProductItem) => (
        <div className="flex items-center justify-center gap-1.5">
          <Link href={`/factory/products/edit/${p.id}`}>
            <button
              type="button"
              className="p-1.5 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
              title="Edit Product"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </Link>
          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'PRODUCT', id: p.id, name: p.name })}
            className="p-1.5 rounded text-text-secondary hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
            title="Delete Product"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  // Raw Material Columns (Auto-Synced & Compact 8-column layout)
  const rawMaterialColumns: Column<RawMaterialItem>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      headerHi: 'कच्चा माल',
      headerEn: 'Raw Material',
      header: lang === 'hi' ? 'कच्चा माल' : 'Raw Material',
      sortable: true,
      exportValue: (m: RawMaterialItem) => (lang === 'hi' && m.nameHindi ? `${m.name} (${m.nameHindi})` : m.name),
      accessor: (m: RawMaterialItem) => (
        <div className="min-w-[140px]">
          <div className="font-semibold text-text-primary text-xs sm:text-sm">{m.name}</div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <Badge variant="neutral" size="sm">{m.category?.name || 'General'}</Badge>
            {lang === 'hi' && m.nameHindi && <span className="text-[11px] text-text-muted">{m.nameHindi}</span>}
          </div>
        </div>
      ),
    },
    {
      id: 'openingStock',
      accessorKey: 'openingStock',
      headerHi: 'शुरुआती',
      headerEn: 'Opening',
      header: lang === 'hi' ? 'शुरुआती' : 'Opening',
      align: 'right',
      sortable: true,
      exportValue: (m: RawMaterialItem) => `${formatIndianNumber(Number(m.openingStock ?? 0), 2, true)} ${m.unit}`,
      accessor: (m: RawMaterialItem) => {
        const val = Number(m.openingStock ?? 0);
        return (
          <button
            type="button"
            onClick={() =>
              setOpeningEditTarget({
                type: 'RAW_MATERIAL',
                id: m.id,
                name: m.name,
                unit: m.unit,
                openingStock: String(val),
              })
            }
            className="inline-flex items-center gap-1 group cursor-pointer hover:underline"
            title={lang === 'hi' ? 'ओपनिंग स्टॉक बदलें' : 'Edit Opening Stock'}
          >
            <span
              className={`font-mono text-xs whitespace-nowrap ${
                val < 0 ? 'text-danger font-medium' : val > 0 ? 'text-text-primary font-medium' : 'text-text-muted'
              }`}
            >
              {formatIndianNumber(val, 2, true)}
            </span>
            <Edit2 className="w-3 h-3 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        );
      },
    },
    {
      id: 'inwardQty',
      accessorKey: 'inwardQty',
      headerHi: 'खरीदा / आवक (+)',
      headerEn: 'Purchased (+In)',
      header: lang === 'hi' ? 'खरीदा / आवक (+)' : 'Purchased (+In)',
      align: 'right',
      sortable: true,
      exportValue: (m: RawMaterialItem) => `${formatIndianNumber(Number(m.inwardQty ?? 0), 2, true)} ${m.unit}`,
      accessor: (m: RawMaterialItem) => (
        <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          +{formatIndianNumber(Number(m.inwardQty ?? 0), 2, true)}
        </span>
      ),
    },
    {
      id: 'outwardQty',
      accessorKey: 'outwardQty',
      headerHi: 'खपत (-)',
      headerEn: 'Used (-Out)',
      header: lang === 'hi' ? 'खपत (-)' : 'Used (-Out)',
      align: 'right',
      sortable: true,
      exportValue: (m: RawMaterialItem) => `${formatIndianNumber(Number(m.outwardQty ?? 0), 2, true)} ${m.unit}`,
      accessor: (m: RawMaterialItem) => (
        <span className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
          -{formatIndianNumber(Number(m.outwardQty ?? 0), 2, true)}
        </span>
      ),
    },
    {
      id: 'closingStock',
      accessorKey: 'closingStock',
      headerHi: 'अभी बचा स्टॉक',
      headerEn: 'Stock Left',
      header: lang === 'hi' ? 'अभी बचा स्टॉक' : 'Stock Left',
      align: 'right',
      sortable: true,
      exportValue: (m: RawMaterialItem) => `${formatIndianNumber(Number(m.closingStock ?? m.currentStock ?? 0), 2, true)} ${m.unit}`,
      accessor: (m: RawMaterialItem) => {
        const cur = Number(m.closingStock ?? m.currentStock ?? 0);
        const min = parseFloat(String(m.minStock)) || 0;
        const isNegative = cur < 0;
        const isLow = !isNegative && min > 0 && cur <= min;
        return (
          <div className="text-right font-mono whitespace-nowrap">
            <strong
              className={
                isNegative || isLow
                  ? 'text-danger font-bold text-sm'
                  : cur > 0
                  ? 'text-emerald-700 dark:text-emerald-400 font-bold text-sm'
                  : 'text-text-muted font-bold text-sm'
              }
            >
              {formatIndianNumber(cur, 2, true)} {m.unit}
            </strong>
            <div className="flex items-center justify-end gap-1 mt-0.5">
              {isNegative ? (
                <span className="text-[10px] font-sans font-semibold text-danger bg-danger/10 px-1.5 py-0.5 rounded">
                  {lang === 'hi' ? 'आवक एंट्री बाकी' : 'Inward pending'}
                </span>
              ) : isLow ? (
                <Badge variant="danger" size="sm">{lang === 'hi' ? 'कम स्टॉक' : 'Low Stock'}</Badge>
              ) : cur > 0 ? (
                <span className="text-[10px] font-sans text-emerald-700 dark:text-emerald-400">
                  {lang === 'hi' ? 'उपलब्ध' : 'In Stock'}
                </span>
              ) : null}
              {!isNegative && min > 0 && (
                <span className="text-[10px] text-text-muted">
                  Min: {formatIndianNumber(min, 2, true)}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      id: 'valuation',
      headerHi: 'मूल्य / दर',
      headerEn: 'Value / Rate',
      header: lang === 'hi' ? 'मूल्य / दर' : 'Value / Rate',
      align: 'right',
      sortable: true,
      exportValue: (m: RawMaterialItem) => {
        const cur = Math.max(0, Number(m.closingStock ?? m.currentStock ?? 0));
        const cost = parseFloat(String(m.avgPurchaseRate ?? m.costPerUnit ?? 0)) || 0;
        return formatCurrency(cur * cost);
      },
      accessor: (m: RawMaterialItem) => {
        const cur = Math.max(0, Number(m.closingStock ?? m.currentStock ?? 0));
        const cost = parseFloat(String(m.avgPurchaseRate ?? m.costPerUnit ?? 0)) || 0;
        return (
          <div className="text-right font-mono whitespace-nowrap">
            <div className="font-semibold text-xs text-emerald-600 dark:text-emerald-400">
              {formatCurrency(cur * cost)}
            </div>
            <div className="text-[10px] text-text-muted">
              {formatCurrency(cost)}/{m.unit}
            </div>
          </div>
        );
      },
    },
    {
      id: 'actions',
      headerEn: 'Actions',
      header: 'Actions',
      align: 'center',
      accessor: (m: RawMaterialItem) => (
        <div className="flex items-center justify-center gap-1.5">
          <Link href={`/factory/raw-materials/edit/${m.id}`}>
            <button
              type="button"
              className="p-1.5 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
              title="Edit Raw Material"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </Link>
          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'RAW_MATERIAL', id: m.id, name: m.name })}
            className="p-1.5 rounded text-text-secondary hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
            title="Delete Raw Material"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  // Consumables & Labour Kits Columns
  const consumableColumns: Column<ConsumableItem>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      headerHi: 'सामान / लेबर किट का नाम',
      headerEn: 'Store Item / Labour Kit',
      header: lang === 'hi' ? 'सामान / लेबर किट का नाम' : 'Store Item / Labour Kit',
      sortable: true,
      exportValue: (item: ConsumableItem) =>
        lang === 'hi' && item.nameHindi ? `${item.name} (${item.nameHindi})` : item.name,
      accessor: (item: ConsumableItem) => {
        const getCategoryBadge = () => {
          switch (item.category) {
            case 'SAFETY_PPE':
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                  <Shield className="w-3 h-3" />
                  <span>{lang === 'hi' ? 'सुरक्षा सामग्री (Safety & PPE)' : 'Safety & PPE'}</span>
                </span>
              );
            case 'STORE_TOOLS':
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                  <Wrench className="w-3 h-3" />
                  <span>{lang === 'hi' ? 'टूल्स व औजार (Tools)' : 'Tools & Equipment'}</span>
                </span>
              );
            case 'CONSUMABLES':
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                  <Package className="w-3 h-3" />
                  <span>{lang === 'hi' ? 'फैक्ट्री उपभोग्य (Consumables)' : 'Consumables'}</span>
                </span>
              );
            default:
              return (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                  <Package className="w-3 h-3" />
                  <span>{item.category}</span>
                </span>
              );
          }
        };

        return (
          <div className="space-y-1">
            <div className="font-semibold text-text-primary text-sm flex items-center gap-1.5">
              <span>{item.name}</span>
            </div>
            {lang === 'hi' && item.nameHindi && (
              <div className="text-xs font-medium text-text-muted">
                {item.nameHindi}
              </div>
            )}
            <div className="pt-0.5">{getCategoryBadge()}</div>
          </div>
        );
      },
    },
    {
      id: 'unit',
      accessorKey: 'unit',
      headerHi: 'इकाई',
      headerEn: 'Unit',
      header: lang === 'hi' ? 'इकाई' : 'Unit',
      align: 'center',
      sortable: true,
      exportValue: (item: ConsumableItem) => item.unit,
      accessor: (item: ConsumableItem) => (
        <span className="font-mono text-xs font-semibold px-2 py-1 bg-surface rounded border border-border">
          {item.unit}
        </span>
      ),
    },
    {
      id: 'totalInward',
      accessorKey: 'totalInward',
      headerHi: 'कुल मंगाया (Inward)',
      headerEn: 'Total Inward',
      header: lang === 'hi' ? 'कुल मंगाया (Inward)' : 'Total Inward',
      align: 'right',
      sortable: true,
      exportValue: (item: ConsumableItem) => `${formatIndianNumber(item.totalInward)} ${item.unit}`,
      accessor: (item: ConsumableItem) => (
        <div className="text-right">
          <div className="font-mono font-bold text-sm text-indigo-700 dark:text-indigo-400">
            {formatIndianNumber(item.totalInward)} {item.unit}
          </div>
          <div className="text-[11px] text-text-muted">
            {lang === 'hi' ? 'फैक्ट्री आवक' : 'Purchased'}
          </div>
        </div>
      ),
    },
    {
      id: 'totalIssued',
      accessorKey: 'totalIssued',
      headerHi: 'लेबर को दिया (Used)',
      headerEn: 'Labour Issued',
      header: lang === 'hi' ? 'लेबर को दिया (Used)' : 'Labour Issued',
      align: 'right',
      sortable: true,
      exportValue: (item: ConsumableItem) => `${formatIndianNumber(item.totalIssued)} ${item.unit}`,
      accessor: (item: ConsumableItem) => {
        const pct = item.totalInward > 0 ? Math.round((item.totalIssued / item.totalInward) * 100) : 0;
        return (
          <div className="text-right">
            <div className="font-mono font-bold text-sm text-amber-600 dark:text-amber-400">
              {formatIndianNumber(item.totalIssued)} {item.unit}
            </div>
            <div className="text-[11px] text-text-muted">
              {pct}% {lang === 'hi' ? 'खर्च हुआ' : 'used'}
            </div>
          </div>
        );
      },
    },
    {
      id: 'currentStock',
      accessorKey: 'currentStock',
      headerHi: 'स्टोर में पड़ा है (शेष)',
      headerEn: 'Stock In Hand',
      header: lang === 'hi' ? 'स्टोर में पड़ा है (शेष)' : 'Stock In Hand',
      align: 'right',
      sortable: true,
      exportValue: (item: ConsumableItem) => `${formatIndianNumber(item.currentStock)} ${item.unit}`,
      accessor: (item: ConsumableItem) => {
        const isOut = item.currentStock <= 0;
        const isLow = !isOut && item.minStock > 0 && item.currentStock <= item.minStock;
        return (
          <div className="text-right">
            <div
              className={`font-mono font-extrabold text-base ${
                isOut
                  ? 'text-danger'
                  : isLow
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatIndianNumber(item.currentStock)} {item.unit}
            </div>
            <div className="text-[11px] text-text-muted">
              {lang === 'hi' ? `न्यूनतम सीमा: ${item.minStock}` : `Min: ${item.minStock}`}
            </div>
          </div>
        );
      },
    },
    {
      id: 'status',
      headerHi: 'स्थिति',
      headerEn: 'Status',
      header: lang === 'hi' ? 'स्थिति' : 'Status',
      align: 'center',
      sortable: true,
      exportValue: (item: ConsumableItem) => {
        const isOut = item.currentStock <= 0;
        const isLow = !isOut && item.minStock > 0 && item.currentStock <= item.minStock;
        if (isOut) return lang === 'hi' ? 'खत्म (Out of Stock)' : 'Out of Stock';
        if (isLow) return lang === 'hi' ? 'कम स्टॉक (Low Stock)' : 'Low Stock';
        return lang === 'hi' ? 'पर्याप्त स्टॉक (In Stock)' : 'In Stock';
      },
      accessor: (item: ConsumableItem) => {
        const isOut = item.currentStock <= 0;
        const isLow = !isOut && item.minStock > 0 && item.currentStock <= item.minStock;
        if (isOut) {
          return (
            <Badge variant="danger" size="sm">
              {lang === 'hi' ? 'खत्म (Out of Stock)' : 'Out of Stock'}
            </Badge>
          );
        }
        if (isLow) {
          return (
            <Badge variant="warning" size="sm">
              {lang === 'hi' ? 'कम स्टॉक (Low Stock)' : 'Low Stock'}
            </Badge>
          );
        }
        return (
          <Badge variant="success" size="sm">
            {lang === 'hi' ? 'पर्याप्त स्टॉक (In Stock)' : 'In Stock'}
          </Badge>
        );
      },
    },
    {
      id: 'valuation',
      headerHi: 'स्टॉक मूल्य',
      headerEn: 'Value (₹)',
      header: lang === 'hi' ? 'स्टॉक मूल्य' : 'Value (₹)',
      align: 'right',
      sortable: true,
      exportValue: (item: ConsumableItem) => formatCurrency(item.currentStock * (item.avgCostPerUnit || 0)),
      accessor: (item: ConsumableItem) => (
        <div className="text-right font-mono">
          <div className="font-semibold text-text-primary text-xs">
            {formatCurrency(item.currentStock * (item.avgCostPerUnit || 0))}
          </div>
          <div className="text-[10px] text-text-muted">
            @{formatCurrency(item.avgCostPerUnit || 0)}/{item.unit}
          </div>
        </div>
      ),
    },
    {
      id: 'actions',
      header: lang === 'hi' ? 'त्वरित कार्य (Quick Actions)' : 'Quick Actions',
      align: 'center',
      accessor: (item: ConsumableItem) => (
        <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setSelectedItemForIssue(item);
              setIssueQty(1);
              setIssueWorkerName('');
              setIssuePurpose('');
              setIssueRemarks('');
              setIssueError('');
              setIsIssueModalOpen(true);
            }}
            title={lang === 'hi' ? 'लेबर को सामान जारी करें' : 'Issue to Labour'}
          >
            <UserCheck className="w-3.5 h-3.5 mr-1" />
            <span>{lang === 'hi' ? 'लेबर को दें' : 'Issue'}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedItemForInward(item);
              setInwardQty('');
              setInwardRate(item.avgCostPerUnit || '');
              setInwardSupplier('');
              setInwardBillNo('');
              setInwardError('');
              setIsInwardModalOpen(true);
            }}
            title={lang === 'hi' ? 'नया माल मंगाया (आवक जोड़ें)' : 'Add Inward Stock'}
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            <span>{lang === 'hi' ? ' आवक' : ' Inward'}</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setHistoryItemFilter(item.id);
              setIsHistoryModalOpen(true);
            }}
            title="View Issue History"
          >
            <History className="w-3.5 h-3.5" />
          </Button>

          <button
            type="button"
            onClick={() => setEditingConsumable({ ...item })}
            className="p-1.5 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
            title="Edit Store Item"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'CONSUMABLE', id: item.id, name: item.name })}
            className="p-1.5 rounded text-text-secondary hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
            title="Delete Store Item"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/stock">
      <div className="space-y-6">
        {/* Page Header */}
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: t('nav.factory', 'Factory'), href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'स्टॉक रजिस्टर' : 'Stock Register' },
          ]}
          title={lang === 'hi' ? 'स्टॉक रजिस्टर (Live Auto Stock)' : 'Factory Stock Register'}
          description={
            lang === 'hi'
              ? 'रोज़ाना उत्पादन, डिलीवरी चालान, टूट-फूट और कच्चे माल की आवक से अपने-आप अपडेट होने वाला लाइव स्टॉक'
              : 'Automatically updated live inventory from Daily Production, Delivery Challans, Breakage & Material Inward — no manual entry needed'
          }
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{lang === 'hi' ? 'ऑटो-अपडेट चालू' : 'Auto-Synced Live'}</span>
              </span>

              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
                onClick={fetchData}
              >
                <span>{lang === 'hi' ? 'ताज़ा करें' : 'Refresh'}</span>
              </Button>
            </div>
          }
        />

        {errorMsg && (
          <div className="p-3.5 bg-danger-bg border border-danger/30 text-danger rounded-lg flex items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-xs font-semibold underline cursor-pointer"
            >
              {lang === 'hi' ? 'बंद करें' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Dynamic KPI Cards Based on Active Tab */}
        {activeTab === 'CONSUMABLES' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              title={lang === 'hi' ? 'कुल स्टोर व सेफ्टी सामग्री' : 'Total Store Items'}
              value={`${consumableStats.totalItems} ${lang === 'hi' ? 'प्रकार' : 'Items'}`}
              subtext={lang === 'hi' ? 'ग्लव्स, सेफ्टी किट, टूल्स व उपभोग्य' : 'Gloves, kits, tools & consumables'}
              icon={<HardHat className="w-5 h-5 text-blue-600" />}
            />
            <KpiCard
              title={lang === 'hi' ? 'कुल मंगाया माल (Total Inward)' : 'Total Inward / Purchased'}
              value={`${formatIndianNumber(consumableStats.totalInwardQty)} Units`}
              subtext={lang === 'hi' ? 'फैक्ट्री में अब तक मंगाया गया माल' : 'Total purchased into factory'}
              icon={<ArrowDownLeft className="w-5 h-5 text-indigo-600" />}
            />
            <KpiCard
              title={lang === 'hi' ? 'लेबर को दिया / खर्च (Total Used)' : 'Total Issued to Labour'}
              value={`${formatIndianNumber(consumableStats.totalIssuedQty)} Units`}
              subtext={lang === 'hi' ? 'लेबर व काम में खर्च हुआ सामान' : 'Used by workers & plant operations'}
              icon={<ArrowUpRight className="w-5 h-5 text-amber-600" />}
            />
            <KpiCard
              title={lang === 'hi' ? 'स्टोर में पड़ा है (In Hand Stock)' : 'Current Stock In Hand'}
              value={`${formatIndianNumber(consumableStats.totalInHandQty)} Units`}
              subtext={
                lang === 'hi'
                  ? `मूल्यांकन: ${formatCurrency(consumableStats.totalValuation)} (${consumableStats.lowCount} कम स्टॉक)`
                  : `Valuation: ${formatCurrency(consumableStats.totalValuation)} (${consumableStats.lowCount} low)`
              }
              icon={<Shield className="w-5 h-5 text-emerald-600" />}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              title={lang === 'hi' ? 'तैयार माल शेष स्टॉक' : 'Finished Goods Left'}
              value={`${formatIndianNumber(productPieceTotals.closing, 2, true)} pcs`}
              subtext={
                lang === 'hi'
                  ? `${productPieceTotals.opening !== 0 ? `शुरुआती: ${formatIndianNumber(productPieceTotals.opening, 2, true)} | ` : ''}बने: +${formatIndianNumber(productPieceTotals.produced, 2, true)} | गए: -${formatIndianNumber(productPieceTotals.dispatched, 2, true)}`
                  : `${productPieceTotals.opening !== 0 ? `Open: ${formatIndianNumber(productPieceTotals.opening, 2, true)} | ` : ''}Made: +${formatIndianNumber(productPieceTotals.produced, 2, true)} | Sent Out: -${formatIndianNumber(productPieceTotals.dispatched, 2, true)}`
              }
              icon={<Boxes className="w-5 h-5 text-emerald-600" />}
            />
            <KpiCard
              title={lang === 'hi' ? 'कच्चा माल कुल मूल्य' : 'Raw Materials Value'}
              value={formatCurrency(totalRawMaterialValuation)}
              subtext={lang === 'hi' ? `${rawMaterials.length} सामग्री (आवक/खपत से ऑटो-अपडेट)` : `${rawMaterials.length} raw materials (auto-synced)`}
              icon={<Layers className="w-5 h-5 text-blue-600" />}
            />
            <KpiCard
              title={lang === 'hi' ? 'कम स्टॉक चेतावनियां' : 'Low Stock Alerts'}
              value={formatIndianNumber(lowStockCount, 0)}
              subtext={
                lowStockCount > 0
                  ? (lang === 'hi' ? 'न्यूनतम सीमा से कम आइटम' : 'Items below minimum safety stock')
                  : (lang === 'hi' ? 'सभी आइटम पर्याप्त हैं' : 'All items above safety stock')
              }
              icon={<AlertTriangle className="w-5 h-5 text-amber-600" />}
            />
            <KpiCard
              title={lang === 'hi' ? 'कुल फैक्ट्री स्टॉक मूल्य' : 'Total Stock Valuation'}
              value={formatCurrency(totalProductValuation + totalRawMaterialValuation + consumableStats.totalValuation)}
              subtext={
                lang === 'hi'
                  ? `तैयार माल: ${formatCurrency(totalProductValuation)} | स्टोर: ${formatCurrency(consumableStats.totalValuation)}`
                  : `FG: ${formatCurrency(totalProductValuation)} | Store: ${formatCurrency(consumableStats.totalValuation)}`
              }
              icon={<TrendingUp className="w-5 h-5 text-indigo-600" />}
            />
          </div>
        )}

        {/* Clear Auto-Sync Info Strip */}
        <div className="px-3.5 py-2.5 rounded-lg bg-brand/5 border border-brand/20 flex items-start sm:items-center gap-2.5 text-xs text-text-secondary">
          <Info className="w-4 h-4 text-brand shrink-0 mt-0.5 sm:mt-0" />
          <span>
            {lang === 'hi'
              ? 'यह रजिस्टर पूरी तरह ऑटोमैटिक है: Daily Production से बने पीस (+), Delivery Challan व Breakage से गए पीस (-) और Material Inward से कच्चा माल अपने-आप अपडेट होता है।'
              : '100% Automatic Stock Register: Daily Production adds (+In), Delivery Challans & Breakage deduct (-Out), and Material Inward updates Raw Materials automatically — no manual entry needed here.'}
          </span>
        </div>

        {/* Period & Search Filter Bar (Default: All Time Live Stock) */}
        <BankStatementFilter
          defaultPeriod="ALL"
          showPaymentModeFilter={false}
          onFilterChange={(filters) => {
            setFilterPeriod(filters.period);
            setFilterFromDate(filters.fromDate);
            setFilterToDate(filters.toDate);
            setFilterSearch(filters.search);
            if (filters.paymentMode) setFilterPaymentMode(filters.paymentMode);
          }}
          totalRecordsCount={
            activeTab === 'RAW_MATERIALS'
              ? filteredRawMaterials.length
              : activeTab === 'CONSUMABLES'
              ? filteredConsumables.length
              : filteredProducts.length
          }
          searchPlaceholder="Search stock item, product name, or category..."
          searchPlaceholderHi="स्टॉक आइटम, उत्पाद का नाम, ग्लव्स, किट या श्रेणी खोजें..."
        />

        {/* Sub-Tabs: Finished Goods vs Raw Materials vs Consumables vs Low Stock */}
        <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('PRODUCTS')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'PRODUCTS'
                ? 'bg-brand text-white shadow-2xs'
                : 'bg-surface text-text-secondary hover:text-text-primary border border-border'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'तैयार माल स्टॉक (Finished Goods)' : 'Finished Goods'} ({products.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('RAW_MATERIALS')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'RAW_MATERIALS'
                ? 'bg-brand text-white shadow-2xs'
                : 'bg-surface text-text-secondary hover:text-text-primary border border-border'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'कच्चा माल स्टॉक (Raw Materials)' : 'Raw Materials'} ({rawMaterials.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('CONSUMABLES')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'CONSUMABLES'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-surface text-blue-700 dark:text-blue-400 hover:text-text-primary border border-border'
            }`}
          >
            <HardHat className="w-3.5 h-3.5" />
            <span>
              {lang === 'hi' ? 'लेबर किट व स्टोर सामान (Store Consumables)' : 'Store & Consumables'} ({consumables.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('LOW_STOCK')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'LOW_STOCK'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-surface text-amber-700 dark:text-amber-400 hover:text-text-primary border border-border'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'कम स्टॉक चेतावनियां (Low Stock)' : 'Low Stock Alerts'} ({lowStockCount})</span>
          </button>
        </div>

        {/* Stock Tables */}
        {activeTab === 'CONSUMABLES' ? (
          <div className="space-y-4">
            <Card className="p-0 overflow-hidden">
              {/* Header and Action toolbar */}
              <div className="p-4 bg-page border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                    <HardHat className="w-4 h-4 text-blue-600" />
                    <span>
                      {lang === 'hi'
                        ? 'लेबर किट, ग्लव्स व स्टोर सामग्री स्टॉक रजिस्टर'
                        : 'Store Items, Safety Kits & Consumables Register'}
                    </span>
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    {lang === 'hi'
                      ? 'कितना माल मंगाया (Inward), कितना लेबर को दिया (Used) और वर्तमान में स्टोर में कितना पड़ा है (Stock in Hand)'
                      : 'Track Total Inward, Issued to Workers, and Current Stock in Hand for all store items'}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<History className="w-3.5 h-3.5 text-blue-600" />}
                    onClick={() => {
                      setHistoryItemFilter('ALL');
                      setIsHistoryModalOpen(true);
                    }}
                  >
                    <span>{lang === 'hi' ? 'लेबर निकासी इतिहास' : 'Issue History'}</span>
                  </Button>

                  <Link href="/factory/stock/add">
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      <span>{lang === 'hi' ? 'नया सामान जोड़ें' : 'Add Store Item'}</span>
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Category Filter Pills */}
              <div className="px-4 py-2.5 bg-surface border-b border-border flex items-center gap-2 overflow-x-auto">
                <span className="text-xs font-medium text-text-muted mr-1">
                  {lang === 'hi' ? 'श्रेणी फ़िल्टर:' : 'Filter Category:'}
                </span>

                <button
                  type="button"
                  onClick={() => setConsumableCategoryFilter('ALL')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors ${
                    consumableCategoryFilter === 'ALL'
                      ? 'bg-brand text-white'
                      : 'bg-page text-text-secondary hover:text-text-primary border border-border'
                  }`}
                >
                  {lang === 'hi' ? 'सभी सामान' : 'All Items'} ({consumables.length})
                </button>

                <button
                  type="button"
                  onClick={() => setConsumableCategoryFilter('SAFETY_PPE')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                    consumableCategoryFilter === 'SAFETY_PPE'
                      ? 'bg-blue-600 text-white'
                      : 'bg-page text-text-secondary hover:text-text-primary border border-border'
                  }`}
                >
                  <Shield className="w-3 h-3" />
                  <span>
                    {lang === 'hi' ? 'सुरक्षा किट व ग्लव्स' : 'Safety & PPE'} (
                    {consumables.filter((c) => c.category === 'SAFETY_PPE').length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setConsumableCategoryFilter('STORE_TOOLS')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                    consumableCategoryFilter === 'STORE_TOOLS'
                      ? 'bg-amber-600 text-white'
                      : 'bg-page text-text-secondary hover:text-text-primary border border-border'
                  }`}
                >
                  <Wrench className="w-3 h-3" />
                  <span>
                    {lang === 'hi' ? 'टूल्स व औजार' : 'Tools & Equipment'} (
                    {consumables.filter((c) => c.category === 'STORE_TOOLS').length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setConsumableCategoryFilter('CONSUMABLES')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                    consumableCategoryFilter === 'CONSUMABLES'
                      ? 'bg-slate-700 text-white'
                      : 'bg-page text-text-secondary hover:text-text-primary border border-border'
                  }`}
                >
                  <Package className="w-3 h-3" />
                  <span>
                    {lang === 'hi' ? 'फैक्ट्री उपभोग्य' : 'Consumables'} (
                    {consumables.filter((c) => c.category === 'CONSUMABLES').length})
                  </span>
                </button>

                {Array.from(
                  new Set(
                    consumables
                      .map((c) => c.category)
                      .filter((cat) => cat && !['SAFETY_PPE', 'STORE_TOOLS', 'CONSUMABLES'].includes(cat))
                  )
                ).map((customCat) => (
                  <button
                    key={customCat}
                    type="button"
                    onClick={() => setConsumableCategoryFilter(customCat)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                      consumableCategoryFilter === customCat
                        ? 'bg-emerald-600 text-white'
                        : 'bg-page text-text-secondary hover:text-text-primary border border-border'
                    }`}
                  >
                    <Package className="w-3 h-3" />
                    <span>
                      {customCat} ({consumables.filter((c) => c.category === customCat).length})
                    </span>
                  </button>
                ))}
              </div>

              {/* Data Table */}
              <DataTable
                columns={consumableColumns}
                data={filteredConsumables}
                isLoading={false}
                exportFileName="Store_Consumables_Stock"
                searchPlaceholder={lang === 'hi' ? 'ग्लव्स, किट, टूल्स या सामान खोजें...' : 'Search gloves, kits, tools...'}
                renderSummaryFooter={({ pageData, cumulativeData, filteredData, currentPage }) => {
                  const sumVal = (arr: ConsumableItem[]) =>
                    arr.reduce((s, c) => s + Number(c.currentStock || 0) * Number(c.avgCostPerUnit || 0), 0);
                  const sumQty = (arr: ConsumableItem[]) =>
                    arr.reduce((s, c) => s + Number(c.currentStock || 0), 0);
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="font-semibold text-text-secondary">
                          {lang === 'hi' ? `पेज ${currentPage} योग:` : `Page ${currentPage} Total:`}{' '}
                          <span className="text-text-primary font-mono">{formatIndianNumber(sumQty(pageData), 0)}</span> ·{' '}
                          <span className="text-emerald-600 font-bold font-mono">{formatCurrency(sumVal(pageData))}</span>
                        </span>
                        <span className="font-semibold text-text-secondary">
                          {lang === 'hi' ? `प्रोग्रेसिव (P1–${currentPage}):` : `Progressive (P1–${currentPage}):`}{' '}
                          <span className="text-brand font-bold font-mono">{formatCurrency(sumVal(cumulativeData))}</span>
                        </span>
                      </div>
                      <div className="font-semibold text-text-secondary">
                        {lang === 'hi' ? 'कुल वैल्यू (Grand Total):' : 'Grand Total Value:'}{' '}
                        <span className="text-text-primary font-mono">{formatIndianNumber(sumQty(filteredData), 0)}</span> ·{' '}
                        <span className="text-emerald-600 font-bold font-mono">{formatCurrency(sumVal(filteredData))}</span>
                      </div>
                    </div>
                  );
                }}
              />
            </Card>

            {/* Explanation / Help Card */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/50 dark:border-blue-900/30 rounded-lg text-xs text-text-secondary">
              <div className="flex items-start gap-2">
                <div className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  1
                </div>
                <div>
                  <strong className="text-text-primary block mb-0.5">
                    {lang === 'hi' ? 'कुल मंगाया (Total Inward):' : 'Total Inward:'}
                  </strong>
                  <span>
                    {lang === 'hi'
                      ? 'सप्लायर / बाजार से फैक्ट्री में कितना सामान मंगाया गया था।'
                      : 'Total stock purchased from suppliers into the factory store.'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <div className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  2
                </div>
                <div>
                  <strong className="text-text-primary block mb-0.5">
                    {lang === 'hi' ? 'इस्तेमाल हुआ / लेबर को दिया (Used):' : 'Issued to Labour:'}
                  </strong>
                  <span>
                    {lang === 'hi'
                      ? 'कार्य हेतु किस लेबर या सेक्शन को कितना सामान दिया गया।'
                      : 'Quantity given to workers for casting, moulding, or packing.'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <div className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  3
                </div>
                <div>
                  <strong className="text-text-primary block mb-0.5">
                    {lang === 'hi' ? 'स्टोर में पड़ा है (Stock in Hand):' : 'Stock in Hand:'}
                  </strong>
                  <span>
                    {lang === 'hi'
                      ? 'वर्तमान में स्टोर में कितना सामान शेष पड़ा है (= मंगाया - दिया)।'
                      : 'Live stock remaining in hand (= Total Inward - Total Issued).'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'RAW_MATERIALS' ? (
          <Card className="p-0 overflow-hidden">
            <div className="p-4 bg-page border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {lang === 'hi' ? 'कच्चा माल स्टॉक रजिस्टर (Raw Materials)' : 'Raw Material Stock Inventory'}
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  {lang === 'hi'
                    ? 'शुरुआती + आवक (+) − उत्पादन व अन्य खपत (-) = अभी बचा स्टॉक (सब ऑटोमैटिक गणना)'
                    : 'Opening + Purchased (+) − Used in Production & Usage (-) = Stock Left (auto-calculated live)'}
                </p>
              </div>
              <Link href="/factory/material-entry">
                <Button variant="secondary" size="sm" icon={<ExternalLink className="w-3.5 h-3.5" />}>
                  <span>{lang === 'hi' ? 'आवक / खपत रजिस्टर' : 'Usage Register'}</span>
                </Button>
              </Link>
            </div>
            <DataTable
              columns={rawMaterialColumns}
              data={filteredRawMaterials}
              isLoading={loading}
              exportFileName="Raw_Materials_Stock"
              searchPlaceholder={lang === 'hi' ? 'कच्चा माल खोजें...' : 'Search raw materials...'}
              renderSummaryFooter={({ pageData, cumulativeData, filteredData, currentPage }) => {
                const sumVal = (arr: RawMaterialItem[]) =>
                  arr.reduce(
                    (s, m) =>
                      s +
                      Number(m.closingStock ?? m.currentStock ?? 0) *
                        (parseFloat(String(m.avgPurchaseRate ?? m.costPerUnit ?? 0)) || 0),
                    0
                  );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="font-semibold text-text-secondary">
                        {lang === 'hi' ? `पेज ${currentPage} वैल्यू:` : `Page ${currentPage} Value:`}{' '}
                        <span className="text-emerald-600 font-bold font-mono">{formatCurrency(sumVal(pageData))}</span>
                      </span>
                      <span className="font-semibold text-text-secondary">
                        {lang === 'hi' ? `प्रोग्रेसिव (P1–${currentPage}):` : `Progressive (P1–${currentPage}):`}{' '}
                        <span className="text-brand font-bold font-mono">{formatCurrency(sumVal(cumulativeData))}</span>
                      </span>
                    </div>
                    <div className="font-semibold text-text-secondary">
                      {lang === 'hi' ? 'कुल वैल्यू (Grand Total):' : 'Grand Total Value:'}{' '}
                      <span className="text-emerald-600 font-bold font-mono">{formatCurrency(sumVal(filteredData))}</span>
                    </div>
                  </div>
                );
              }}
            />
          </Card>
        ) : activeTab === 'LOW_STOCK' ? (
          <div className="space-y-6">
            <Card className="p-0 overflow-hidden">
              <div className="p-4 bg-amber-500/10 border-b border-amber-500/20">
                <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'कम स्टॉक तैयार उत्पाद (Finished Products Below Min)' : 'Finished Products Below Safety Minimum'}</span>
                </h3>
              </div>
              <DataTable
                columns={productColumns}
                data={filteredProducts}
                isLoading={loading}
                exportFileName="Low_Stock_Products"
                searchPlaceholder={lang === 'hi' ? 'उत्पाद खोजें...' : 'Search products...'}
              />
            </Card>

            <Card className="p-0 overflow-hidden">
              <div className="p-4 bg-amber-500/10 border-b border-amber-500/20">
                <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'कम स्टॉक कच्चा माल (Raw Materials Below Min)' : 'Raw Materials Below Safety Minimum'}</span>
                </h3>
              </div>
              <DataTable
                columns={rawMaterialColumns}
                data={filteredRawMaterials}
                isLoading={loading}
                exportFileName="Low_Stock_Raw_Materials"
                searchPlaceholder={lang === 'hi' ? 'कच्चा माल खोजें...' : 'Search raw materials...'}
              />
            </Card>

            <Card className="p-0 overflow-hidden">
              <div className="p-4 bg-amber-500/10 border-b border-amber-500/20">
                <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <HardHat className="w-4 h-4" />
                  <span>
                    {lang === 'hi'
                      ? 'कम स्टॉक लेबर किट व स्टोर सामान (Store Items Below Min)'
                      : 'Store Consumables & Labour Kits Below Safety Minimum'}
                  </span>
                </h3>
              </div>
              <DataTable
                columns={consumableColumns}
                data={filteredConsumables}
                isLoading={false}
                exportFileName="Low_Stock_Consumables"
                searchPlaceholder={lang === 'hi' ? 'स्टोर सामान खोजें...' : 'Search store items...'}
              />
            </Card>
          </div>
        ) : (
          <Card className="p-0 overflow-hidden">
            <div className="p-4 bg-page border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {lang === 'hi' ? 'तैयार उत्पाद स्टॉक रजिस्टर (Finished Goods)' : 'Finished Goods Stock Register'}
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  {lang === 'hi'
                    ? 'शुरुआती + फैक्ट्री में बने (+) − डिस्पैच/टूट (-) = अभी बचा स्टॉक (सब ऑटोमैटिक गणना)'
                    : 'Opening + Made in Factory (+) − Sent Out & Breakage (-) = Stock Left (auto-calculated live)'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/factory/production">
                  <Button variant="secondary" size="sm" icon={<ExternalLink className="w-3.5 h-3.5" />}>
                    <span>{lang === 'hi' ? 'उत्पादन रजिस्टर' : 'Production Log'}</span>
                  </Button>
                </Link>
                <Link href="/factory/challan">
                  <Button variant="secondary" size="sm" icon={<ExternalLink className="w-3.5 h-3.5" />}>
                    <span>{lang === 'hi' ? 'चालान रजिस्टर' : 'Challan Log'}</span>
                  </Button>
                </Link>
              </div>
            </div>
            <DataTable
              columns={productColumns}
              data={filteredProducts}
              isLoading={loading}
              exportFileName="Finished_Goods_Stock"
              searchPlaceholder={lang === 'hi' ? 'उत्पाद खोजें...' : 'Search products...'}
              renderSummaryFooter={({ pageData, cumulativeData, filteredData, currentPage }) => {
                const sumVal = (arr: ProductItem[]) =>
                  arr.reduce(
                    (s, p) =>
                      s +
                      Number(p.closingStock ?? p.currentStock ?? 0) *
                        (parseFloat(String(p.sellingPrice)) || 0),
                    0
                  );
                const sumQty = (arr: ProductItem[]) =>
                  arr.reduce((s, p) => s + Number(p.closingStock ?? p.currentStock ?? 0), 0);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="font-semibold text-text-secondary">
                        {lang === 'hi' ? `पेज ${currentPage} योग:` : `Page ${currentPage} Total:`}{' '}
                        <span className="text-text-primary font-mono">{formatIndianNumber(sumQty(pageData), 0)} nos</span> ·{' '}
                        <span className="text-emerald-600 font-bold font-mono">{formatCurrency(sumVal(pageData))}</span>
                      </span>
                      <span className="font-semibold text-text-secondary">
                        {lang === 'hi' ? `प्रोग्रेसिव (P1–${currentPage}):` : `Progressive (P1–${currentPage}):`}{' '}
                        <span className="text-brand font-bold font-mono">{formatCurrency(sumVal(cumulativeData))}</span>
                      </span>
                    </div>
                    <div className="font-semibold text-text-secondary">
                      {lang === 'hi' ? 'कुल वैल्यू (Grand Total):' : 'Grand Total Value:'}{' '}
                      <span className="text-text-primary font-mono">{formatIndianNumber(sumQty(filteredData), 0)} nos</span> ·{' '}
                      <span className="text-emerald-600 font-bold font-mono">{formatCurrency(sumVal(filteredData))}</span>
                    </div>
                  </div>
                );
              }}
            />
          </Card>
        )}

        {/* MODAL 1: Issue Item to Labour */}
        <Modal
          isOpen={isIssueModalOpen}
          onClose={() => setIsIssueModalOpen(false)}
          title={lang === 'hi' ? 'लेबर को सामान जारी करें' : 'Issue Item to Labour'}
          description={
            selectedItemForIssue
              ? `${selectedItemForIssue.name} (${selectedItemForIssue.nameHindi || ''})`
              : ''
          }
          icon={<UserCheck className="w-5 h-5 text-blue-600" />}
          maxWidth="lg"
          footer={
            <div className="flex items-center justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setIsIssueModalOpen(false)}>
                <span>{lang === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmIssue}>
                <Check className="w-4 h-4 mr-1" />
                <span>{lang === 'hi' ? 'सामान जारी करें' : 'Confirm Issue'}</span>
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            {issueError && (
              <div className="p-3 bg-danger/10 border border-danger/30 rounded text-xs text-danger font-medium">
                {issueError}
              </div>
            )}

            {/* Current Stock Banner */}
            {selectedItemForIssue && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center justify-between">
                <div>
                  <div className="text-xs text-text-muted">
                    {lang === 'hi' ? 'वर्तमान में स्टोर में पड़ा है:' : 'Current Stock in Hand:'}
                  </div>
                  <div className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-300">
                    {selectedItemForIssue.currentStock} {selectedItemForIssue.unit}
                  </div>
                </div>
                <div className="text-right text-xs text-text-muted">
                  <div>{lang === 'hi' ? 'कुल मंगाया था:' : 'Total Inward:'} <strong>{selectedItemForIssue.totalInward}</strong></div>
                  <div>{lang === 'hi' ? 'अब तक खर्च हुआ:' : 'Already Used:'} <strong>{selectedItemForIssue.totalIssued}</strong></div>
                </div>
              </div>
            )}

            {/* Quick Worker Selection */}
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                {lang === 'hi' ? '⚡ त्वरित लेबर / ऑपरेटर चुनें:' : '⚡ Quick Select Worker:'}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_WORKERS.map((worker) => (
                  <button
                    key={worker}
                    type="button"
                    onClick={() => setIssueWorkerName(worker)}
                    className={`text-xs px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                      issueWorkerName === worker
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-page text-text-secondary hover:text-text-primary border-border'
                    }`}
                  >
                    {worker}
                  </button>
                ))}
              </div>
            </div>

            {/* Worker Name Input */}
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1">
                {lang === 'hi' ? 'प्राप्तकर्ता लेबर / कर्मचारी का नाम' : 'Worker / Labour Name'}
                <span className="text-danger ml-1">*</span>
              </label>
              <input
                type="text"
                value={issueWorkerName}
                onChange={(e) => setIssueWorkerName(e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. रमेश, मुकेश (Moulding), सोनू' : 'e.g. Ramesh, Mukesh, Sonu'}
                className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand"
              />
            </div>

            {/* Quantity and Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">
                  {lang === 'hi' ? `जारी की जाने वाली संख्या (${selectedItemForIssue?.unit || 'इकाई'})` : 'Issue Quantity'}
                  <span className="text-danger ml-1">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max={selectedItemForIssue?.currentStock || 9999}
                  value={issueQty}
                  onChange={(e) => setIssueQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">
                  {lang === 'hi' ? 'निकासी तिथि (Date)' : 'Issue Date'}
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>
            </div>

            {/* Quick Purpose Selection */}
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                {lang === 'hi' ? 'कार्य / उपयोग का प्रकार:' : 'Work / Purpose:'}
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUICK_PURPOSES.map((purp) => (
                  <button
                    key={purp}
                    type="button"
                    onClick={() => setIssuePurpose(purp)}
                    className={`text-xs px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                      issuePurpose === purp
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-page text-text-secondary hover:text-text-primary border-border'
                    }`}
                  >
                    {purp}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={issuePurpose}
                onChange={(e) => setIssuePurpose(e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. कास्टिंग यार्ड, मोल्डिंग, डिमोल्डिंग' : 'e.g. Casting yard, moulding'}
                className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>
        </Modal>

        {/* MODAL 2: Add Inward Stock (नया माल मंगाया) */}
        <Modal
          isOpen={isInwardModalOpen}
          onClose={() => setIsInwardModalOpen(false)}
          title={lang === 'hi' ? 'नया माल मंगाया (आवक दर्ज करें)' : 'Add Inward Stock (Purchased)'}
          description={
            selectedItemForInward
              ? `${selectedItemForInward.name} (${selectedItemForInward.nameHindi || ''})`
              : ''
          }
          icon={<Plus className="w-5 h-5 text-emerald-600" />}
          maxWidth="lg"
          footer={
            <div className="flex items-center justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setIsInwardModalOpen(false)}>
                <span>{lang === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmInward}>
                <Check className="w-4 h-4 mr-1" />
                <span>{lang === 'hi' ? 'आवक दर्ज करें' : 'Confirm Inward'}</span>
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            {inwardError && (
              <div className="p-3 bg-danger/10 border border-danger/30 rounded text-xs text-danger font-medium">
                {inwardError}
              </div>
            )}

            {/* Current Summary */}
            {selectedItemForInward && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg flex items-center justify-between text-xs">
                <div>
                  <span className="text-text-muted">{lang === 'hi' ? 'पहले से मंगाया माल:' : 'Previously Inward:'}</span>{' '}
                  <strong className="text-indigo-700 dark:text-indigo-300 font-mono text-sm">
                    {selectedItemForInward.totalInward} {selectedItemForInward.unit}
                  </strong>
                </div>
                <div>
                  <span className="text-text-muted">{lang === 'hi' ? 'वर्तमान स्टॉक पड़ा है:' : 'Stock in Hand:'}</span>{' '}
                  <strong className="text-emerald-700 dark:text-emerald-300 font-mono text-sm">
                    {selectedItemForInward.currentStock} {selectedItemForInward.unit}
                  </strong>
                </div>
              </div>
            )}

            {/* Inward Qty and Rate */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">
                  {lang === 'hi' ? `नया कितना मंगाया (${selectedItemForInward?.unit || 'इकाई'})` : 'Inward Quantity'}
                  <span className="text-danger ml-1">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={inwardQty}
                  onChange={(e) => setInwardQty(e.target.value)}
                  placeholder={lang === 'hi' ? 'उदा. 100' : 'e.g. 100'}
                  className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">
                  {lang === 'hi' ? `खरीद दर (₹ प्रति ${selectedItemForInward?.unit || 'इकाई'})` : 'Purchase Rate / Unit (₹)'}
                </label>
                <input
                  type="number"
                  value={inwardRate}
                  onChange={(e) => setInwardRate(e.target.value)}
                  placeholder={lang === 'hi' ? 'उदा. 25' : 'e.g. 25'}
                  className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand font-mono"
                />
              </div>
            </div>

            {/* Supplier / Shop Name and Bill No */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">
                  {lang === 'hi' ? 'दुकान / सप्लायर का नाम' : 'Supplier / Hardware Store'}
                </label>
                <input
                  type="text"
                  value={inwardSupplier}
                  onChange={(e) => setInwardSupplier(e.target.value)}
                  placeholder={lang === 'hi' ? 'उदा. कैलाश हार्डवेयर, सेफ्टी मार्ट' : 'e.g. Kailash Hardware'}
                  className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">
                  {lang === 'hi' ? 'बिल / चालान नंबर' : 'Bill / Invoice No'}
                </label>
                <input
                  type="text"
                  value={inwardBillNo}
                  onChange={(e) => setInwardBillNo(e.target.value)}
                  placeholder={lang === 'hi' ? 'उदा. INV-2026-981' : 'e.g. INV-2026-981'}
                  className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>
            </div>

            {/* Date */}
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1">
                {lang === 'hi' ? 'आवक तिथि (Date)' : 'Inward Date'}
              </label>
              <input
                type="date"
                value={inwardDate}
                onChange={(e) => setInwardDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface border border-border rounded-md focus:outline-hidden focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>
        </Modal>

        {/* MODAL 4: Issue History Modal */}
        <Modal
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
          title={lang === 'hi' ? 'लेबर सामग्री निकासी इतिहास (Issue Log)' : 'Labour Issue History Log'}
          description={
            lang === 'hi'
              ? 'किस लेबर को कब, कितना और किस कार्य के लिए सामान दिया गया था'
              : 'Detailed chronological log of items issued to workers'
          }
          icon={<History className="w-5 h-5 text-blue-600" />}
          maxWidth="2xl"
          footer={
            <Button variant="secondary" size="sm" onClick={() => setIsHistoryModalOpen(false)}>
              <span>{lang === 'hi' ? 'बंद करें' : 'Close'}</span>
            </Button>
          }
        >
          <div className="space-y-4">
            {/* Filter by Item */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-text-secondary">
                {lang === 'hi' ? 'आइटम अनुसार फ़िल्टर:' : 'Filter by item:'}
              </span>
              <select
                value={historyItemFilter}
                onChange={(e) => setHistoryItemFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 bg-surface border border-border rounded-md"
              >
                <option value="ALL">{lang === 'hi' ? 'सभी सामान (All Items)' : 'All Items'}</option>
                {consumables.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameHindi || c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* History Table */}
            <div className="border border-border rounded-lg overflow-hidden">
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-page border-b border-border text-text-secondary sticky top-0">
                    <tr>
                      <th className="py-2 px-3 text-left">{lang === 'hi' ? 'दिनांक' : 'Date'}</th>
                      <th className="py-2 px-3 text-left">{lang === 'hi' ? 'सामान' : 'Item'}</th>
                      <th className="py-2 px-3 text-left">{lang === 'hi' ? 'लेबर / कर्मचारी' : 'Labour / Worker'}</th>
                      <th className="py-2 px-3 text-right">{lang === 'hi' ? 'मात्रा' : 'Qty'}</th>
                      <th className="py-2 px-3 text-left">{lang === 'hi' ? 'कार्य / उपयोग' : 'Purpose'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {issueLogs
                      .filter((log) => historyItemFilter === 'ALL' || log.consumableId === historyItemFilter)
                      .map((log) => (
                        <tr key={log.id} className="hover:bg-surface/50">
                          <td className="py-2.5 px-3 font-mono text-text-muted whitespace-nowrap">
                            {log.date}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-text-primary">
                            {log.itemName}
                          </td>
                          <td className="py-2.5 px-3 text-text-primary">
                            <span className="font-medium text-blue-700 dark:text-blue-300">
                              {log.issuedTo}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                            {log.quantity} {log.unit}
                          </td>
                          <td className="py-2.5 px-3 text-text-muted">
                            {log.purpose || '—'}
                          </td>
                        </tr>
                      ))}

                    {issueLogs.filter((log) => historyItemFilter === 'ALL' || log.consumableId === historyItemFilter).length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-text-muted">
                          {lang === 'hi' ? 'कोई निकासी रिकॉर्ड नहीं मिला' : 'No issue records found'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Modal>
        {/* Full Image Preview Modal */}
        {selectedProductImage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 animate-in fade-in">
            <div className="bg-surface rounded-lg max-w-lg w-full p-4 space-y-4 shadow-2xl border border-border">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-brand" />
                  <h3 className="text-sm font-semibold text-text-primary">Product Photo Preview</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProductImage(null)}
                  className="p-1 rounded text-text-muted hover:text-text-primary cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center justify-center bg-page p-2 rounded max-h-[60vh] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(selectedProductImage)}
                  alt="Product Full View"
                  className="max-w-full max-h-[55vh] object-contain rounded"
                />
              </div>
            </div>
          </div>
        )}

        {/* Edit Store Consumable Modal */}
        <Modal
          isOpen={!!editingConsumable}
          onClose={() => setEditingConsumable(null)}
          title={`Edit Store Item (${editingConsumable?.name || ''})`}
          size="md"
        >
          {editingConsumable && (
            <form onSubmit={handleSaveEditedConsumable} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-text-secondary mb-1">Item Name *</label>
                <input
                  type="text"
                  value={editingConsumable.name}
                  onChange={(e) => setEditingConsumable({ ...editingConsumable, name: e.target.value })}
                  className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Category</label>
                  <select
                    value={editingConsumable.category}
                    onChange={(e) => setEditingConsumable({ ...editingConsumable, category: e.target.value as any })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                  >
                    <option value="SAFETY_PPE">Safety &amp; PPE</option>
                    <option value="STORE_TOOLS">Tools &amp; Equipment</option>
                    <option value="CONSUMABLES">Consumables</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Unit</label>
                  <input
                    type="text"
                    value={editingConsumable.unit}
                    onChange={(e) => setEditingConsumable({ ...editingConsumable, unit: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Stock In Hand</label>
                  <input
                    type="number"
                    min="0"
                    value={editingConsumable.currentStock}
                    onChange={(e) => setEditingConsumable({ ...editingConsumable, currentStock: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Min Alert Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={editingConsumable.minStock}
                    onChange={(e) => setEditingConsumable({ ...editingConsumable, minStock: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="secondary" onClick={() => setEditingConsumable(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save Changes
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Edit Opening Stock Modal */}
        <Modal
          isOpen={Boolean(openingEditTarget)}
          onClose={() => setOpeningEditTarget(null)}
          title={lang === 'hi' ? 'ओपनिंग स्टॉक अपडेट करें' : 'Edit Opening Stock'}
          size="sm"
        >
          {openingEditTarget && (
            <form onSubmit={handleSaveOpeningStock} className="space-y-4">
              <div>
                <div className="text-sm font-semibold text-text-primary">{openingEditTarget.name}</div>
                <div className="text-xs text-text-muted">Unit: {openingEditTarget.unit}</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  {lang === 'hi' ? 'शुरुआती स्टॉक (Opening Stock)' : 'Opening Stock'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={openingEditTarget.openingStock}
                  onChange={(e) =>
                    setOpeningEditTarget({ ...openingEditTarget, openingStock: e.target.value })
                  }
                  className="w-full h-9 px-3 bg-surface border border-border rounded text-sm font-mono text-text-primary focus:outline-none focus:border-brand"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="secondary" onClick={() => setOpeningEditTarget(null)}>
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
                <Button type="submit" variant="primary" loading={savingOpening}>
                  {lang === 'hi' ? 'सुरक्षित करें' : 'Save Opening'}
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Confirm Stock Item Delete */}
        <ConfirmDialog
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDeleteStock}
          title={`Delete ${deleteTarget?.type === 'PRODUCT' ? 'Product' : deleteTarget?.type === 'RAW_MATERIAL' ? 'Raw Material' : 'Store Item'}`}
          message={`Are you sure you want to delete "${deleteTarget?.name || ''}"? This action cannot be undone.`}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          isDanger
        />
      </div>
    </AppShell>
  );
}

export default function FactoryStockPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-text-muted">
          <div className="animate-spin w-6 h-6 border-2 border-brand border-t-transparent rounded-full mx-auto mb-2" />
          <p className="text-xs font-medium">Loading Stock Register...</p>
        </div>
      }
    >
      <FactoryStockContent />
    </Suspense>
  );
}