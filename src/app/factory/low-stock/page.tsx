'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { PartyManageModal } from '../../../components/ui/PartyManageModal';
import { useLanguage } from '../../../context/LanguageContext';
import { formatCurrency, formatDate, formatIndianNumber } from '../../../lib/formatters';
import {
  AlertTriangle,
  ArrowDownLeft,
  Boxes,
  TrendingDown,
  RefreshCw,
  ArrowRight,
  Scale,
  Calculator,
  Truck,
  Factory,
  Layers,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  Building2,
  Search,
  ShieldCheck,
  Package,
  Download,
  Eye,
} from 'lucide-react';

interface ForecastItem {
  id: string;
  material: string;
  nameHindi: string | null;
  category: string | any;
  unit: string;
  stock: number;
  consumed: number;
  balance: number;
  balanceTonne: number | null;
  min: number;
  daysLeft: number | string;
  daysLeftNum: number;
  status: 'NORMAL' | 'LOW' | 'CRITICAL';
  statusHi: string;
  expectedUse: number;
  actualUse: number;
  diffPercent: number;
  isVarianceHigh: boolean;
  description: string;
}

interface SummaryData {
  totalMaterials: number;
  lowStockCount: number;
  criticalCount: number;
  highVarianceCount: number;
}

interface MaterialBreakdownItem {
  rawMaterialId: string;
  materialName: string;
  materialNameHindi: string | null;
  unit: string;
  currentStock: number;
  inwardQuantity: number;
  totalAvailable: number;
  consumptionPerPiece: number;
  avgPurchaseRate: number;
  piecesFromStock: number;
  piecesFromInward: number;
  piecesFromTotal: number;
  isCement: boolean;
}

interface ProductYieldItem {
  id: string;
  name: string;
  code: string | null;
  type: string;
  size: string | null;
  grade: string;
  unit: string;
  currentStock: number;
  sellingPrice: number;
  hasRecipe: boolean;
  recipeId: string | null;
  recipeName: string | null;
  targetUnit: number;
  costPerPiece: number;
  materialsBreakdown: MaterialBreakdownItem[];
  expectedPiecesInward: number;
  expectedPiecesStock: number;
  expectedPiecesTotal: number;
  cementYieldInward: number;
  cementYieldStock: number;
  benchmarkExpectedPieces: number;
  actualPiecesProduced: number;
  variance: number;
  yieldPercentage: number;
  bottleneckMaterial: string;
}

interface InwardBatchItem {
  id: string;
  entryDate: string;
  challanNo: string | null;
  supplierName: string;
  materialName: string;
  materialNameHindi: string | null;
  quantity: number;
  unit: string;
  rate: number;
  vehicleNumber: string | null;
  applicableProducts: {
    productId: string;
    productName: string;
    consumptionPerPiece: number;
    unit?: string;
    expectedPieces: number;
    companionNeeds?: {
      rawMaterialId: string;
      materialName: string;
      unit: string;
      consumptionPerPiece: number;
      requiredQty: number;
      currentStock: number;
      isShortage: boolean;
      shortageQty: number;
    }[];
  }[];
}

interface MaterialRow {
  materialId: string;
  materialName: string;
  materialNameHindi?: string | null;
  unit: string;
  currentStock: number;
  recipeQty: number;
  wastagePct: number;
  effectiveQtyPerPiece: number;
  piecesPossible: number;
  neededForTarget: number;
  shortage: number;
  status: 'OK' | 'SHORT';
  isLimiting: boolean;
}

interface CapacityData {
  productId: string;
  productName: string;
  grade: string;
  targetPieces: number;
  possiblePieces: number;
  limitingMaterial: {
    id: string;
    name: string;
    nameHindi?: string | null;
  } | null;
  hasRecipe: boolean;
  recipeName?: string | null;
  materials: MaterialRow[];
  shortageList: {
    materialName: string;
    shortageQty: number;
    unit: string;
  }[];
  summaryText: string;
  targetSummaryText: string;
}

interface YieldSummaryData {
  period: string;
  startDate: string | null;
  endDate: string | null;
  kpi: {
    totalProducts: number;
    productsWithRecipe: number;
    totalExpectedPieces: number;
    totalActualPieces: number;
    overallVariance: number;
    overallEfficiency: number;
    totalInwardEntries: number;
  };
  products: ProductYieldItem[];
  recentInwardBatches: InwardBatchItem[];
}

type TabKey = 'MATERIAL_STOCK' | 'PIECES_YIELD' | 'SIMULATOR' | 'INWARD_LOG';

const PERIOD_LABELS: Record<string, { en: string; hi: string }> = {
  today: { en: 'Today', hi: 'आज' },
  '7days': { en: 'Last 7 Days', hi: 'पिछले 7 दिन' },
  '30days': { en: 'Last 30 Days', hi: 'पिछले 30 दिन' },
  all: { en: 'Current Stock', hi: 'मौजूदा स्टॉक' },
};

function getFriendlyMatName(name: string, hindi?: string | null) {
  const isDevanagari = hindi && /[\u0900-\u097F]/.test(hindi);
  if (isDevanagari) return hindi;
  const n = (name || '').trim();
  const lower = n.toLowerCase();
  if (lower === 'a-10' || lower.includes('10mm')) return '10mm Gitti';
  if (lower === 'a20' || lower.includes('20mm')) return '20mm Gitti';
  if (lower === 's-n' || lower.includes('sand') || lower.includes('dust')) return 'Crusher Dust / Sand';
  if (lower === 'hc-jvh' || lower.includes('hardner') || lower.includes('chemical')) return 'Chemical / Hardener';
  if (lower === 'wc-53' || lower.includes('cement')) return n || 'Cement';
  if (lower === 'w-01' || lower.includes('water')) return 'Water';
  return hindi || n;
}

function getAuthHeaders(): Record<string, string> {
  const token =
    typeof window !== 'undefined'
      ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
      : null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export default function LowStockForecastPage() {
  const { lang } = useLanguage();

  const [activeTab, setActiveTab] = useState<TabKey>('MATERIAL_STOCK');

  // Tab 1: Material Stock
  const [forecastList, setForecastList] = useState<ForecastItem[]>([]);
  const [summary, setSummary] = useState<SummaryData>({
    totalMaterials: 0,
    lowStockCount: 0,
    criticalCount: 0,
    highVarianceCount: 0,
  });
  const [loadingForecast, setLoadingForecast] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ALERT_ONLY' | 'CRITICAL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Tab 2: Pieces You Can Make (client-side filtering so typing never reloads!)
  const [yieldPeriod, setYieldPeriod] = useState<string>('7days');
  const [yieldGradeFilter, setYieldGradeFilter] = useState<string>('ALL');
  const [selectedRawMaterialFilter, setSelectedRawMaterialFilter] = useState<string>('ALL');
  const [selectedSupplierFilter, setSelectedSupplierFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadingYield, setLoadingYield] = useState<boolean>(false);
  const [yieldData, setYieldData] = useState<YieldSummaryData | null>(null);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  // Tab 3: Order & Target Planner
  const [capacityMode, setCapacityMode] = useState<'CAPACITY' | 'INWARD_SIM'>('CAPACITY');
  const [capProductId, setCapProductId] = useState<string>('');
  const [capGrade, setCapGrade] = useState<string>('M30');
  const [capTargetInput, setCapTargetInput] = useState<string>('5000');
  const [capTargetPieces, setCapTargetPieces] = useState<number>(5000);
  const [capLoading, setCapLoading] = useState<boolean>(false);
  const [capData, setCapData] = useState<CapacityData | null>(null);
  const [capError, setCapError] = useState<string | null>(null);

  // Tab 3 Mode 2: Calculate from Single Material
  const [simProductId, setSimProductId] = useState<string>('');
  const [simMaterialId, setSimMaterialId] = useState<string>('');
  const [simQuantity, setSimQuantity] = useState<string>('5000');
  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<any>(null);
  const [simError, setSimError] = useState<string | null>(null);

  // Suppliers & Modal
  const [suppliers, setSuppliers] = useState<{ id: string; name: string; nameHindi?: string | null }[]>([]);
  const [showSupplierModal, setShowSupplierModal] = useState<boolean>(false);

  // Tab 4: Incoming Trucks
  const [inwardSearchQuery, setInwardSearchQuery] = useState<string>('');
  const [inwardMaterialFilter, setInwardMaterialFilter] = useState<string>('ALL');
  const [expandedInwardRowId, setExpandedInwardRowId] = useState<string | null>(null);
  const [activeCompanionProductIdx, setActiveCompanionProductIdx] = useState<Record<string, number>>({});

  // Request sequence guards (prevent stale responses or double-fetching)
  const capReqSeqRef = useRef(0);
  const simReqSeqRef = useRef(0);
  const simProductIdRef = useRef(simProductId);
  simProductIdRef.current = simProductId;
  const simMaterialIdRef = useRef(simMaterialId);
  simMaterialIdRef.current = simMaterialId;
  const capProductIdRef = useRef(capProductId);
  capProductIdRef.current = capProductId;

  // Read initial ?tab= param once on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'yield' || tabParam === 'pieces') {
        setActiveTab('PIECES_YIELD');
      } else if (tabParam === 'calc' || tabParam === 'simulator') {
        setActiveTab('SIMULATOR');
      } else if (tabParam === 'inward') {
        setActiveTab('INWARD_LOG');
      }
    }
  }, []);

  const fetchSuppliers = useCallback(async () => {
    try {
      const res = await fetch('/api/parties?type=SUPPLIER&limit=500', {
        credentials: 'include',
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setSuppliers(json.data);
        }
      }
    } catch {}
  }, []);

  const fetchForecast = useCallback(async () => {
    setLoadingForecast(true);
    try {
      const res = await fetch('/api/stock-forecast', {
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (json.success) {
        setForecastList(json.data || []);
        if (json.summary) setSummary(json.summary);
      }
    } catch {
      // Ignore silent fetch error
    } finally {
      setLoadingForecast(false);
    }
  }, []);

  // Only re-fetch when yieldPeriod changes (never on search typing or dropdown filters)
  const fetchYieldSummary = useCallback(async () => {
    setLoadingYield(true);
    try {
      const params = new URLSearchParams({ period: yieldPeriod });
      const res = await fetch(`/api/production-yield/summary?${params.toString()}`, {
        credentials: 'include',
        headers: getAuthHeaders(),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setYieldData(json);
          if (Array.isArray(json.products) && json.products.length > 0) {
            const firstWithRecipe = json.products.find((p: ProductYieldItem) => p.hasRecipe) || json.products[0];
            if (!simProductIdRef.current) {
              setSimProductId(firstWithRecipe.id);
              if (firstWithRecipe.materialsBreakdown && firstWithRecipe.materialsBreakdown.length > 0) {
                const cement =
                  firstWithRecipe.materialsBreakdown.find((m: any) => m.isCement) ||
                  firstWithRecipe.materialsBreakdown[0];
                if (!simMaterialIdRef.current) {
                  setSimMaterialId(cement.rawMaterialId);
                }
              }
            }
            if (!capProductIdRef.current) {
              setCapProductId(firstWithRecipe.id);
              setCapGrade(firstWithRecipe.grade || 'M30');
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch yield summary:', err);
    } finally {
      setLoadingYield(false);
    }
  }, [yieldPeriod]);

  useEffect(() => {
    fetchSuppliers();
    fetchForecast();
  }, [fetchSuppliers, fetchForecast]);

  useEffect(() => {
    fetchYieldSummary();
  }, [fetchYieldSummary]);

  // Debounce target piece input -> capTargetPieces
  useEffect(() => {
    const parsed = parseInt(capTargetInput, 10);
    if (isNaN(parsed) || parsed < 1) return;
    if (parsed === capTargetPieces) return;
    const timer = setTimeout(() => {
      setCapTargetPieces(parsed);
    }, 350);
    return () => clearTimeout(timer);
  }, [capTargetInput, capTargetPieces]);

  // Single clean effect for Order & Target Planner (Mode 1)
  useEffect(() => {
    if (activeTab !== 'SIMULATOR' || capacityMode !== 'CAPACITY' || !capProductId) return;

    const seq = ++capReqSeqRef.current;
    setCapLoading(true);
    setCapError(null);

    fetch(
      `/api/production-capacity/calculate?productId=${encodeURIComponent(capProductId)}&targetPieces=${capTargetPieces}&grade=${encodeURIComponent(capGrade)}`,
      { credentials: 'include', headers: getAuthHeaders() }
    )
      .then((res) => res.json())
      .then((json) => {
        if (seq !== capReqSeqRef.current) return;
        if (json.success && json.data) {
          setCapData(json.data);
        } else {
          setCapError(json.error || 'Could not calculate production plan.');
        }
      })
      .catch(() => {
        if (seq !== capReqSeqRef.current) return;
        setCapError('Unable to reach calculation service.');
      })
      .finally(() => {
        if (seq === capReqSeqRef.current) {
          setCapLoading(false);
        }
      });
  }, [activeTab, capacityMode, capProductId, capTargetPieces, capGrade]);

  // Explicit or debounced simulation for Mode 2 (only runs when user opens INWARD_SIM)
  const runSimulation = useCallback(async (pId: string, mId: string, qty: string) => {
    const numQty = Number(qty);
    if (!pId || !mId || isNaN(numQty) || numQty <= 0) return;

    const seq = ++simReqSeqRef.current;
    setSimLoading(true);
    setSimError(null);

    try {
      const res = await fetch('/api/production-yield/simulate', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          productId: pId,
          rawMaterialId: mId,
          quantity: numQty,
        }),
      });
      const json = await res.json();
      if (seq !== simReqSeqRef.current) return;

      if (json.success && json.simulation) {
        setSimResult(json.simulation);
      } else {
        setSimResult(null);
        setSimError(json.message || 'Could not calculate yield for this product/material.');
      }
    } catch {
      if (seq !== simReqSeqRef.current) return;
      setSimError('Unable to reach calculation service.');
    } finally {
      if (seq === simReqSeqRef.current) {
        setSimLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'SIMULATOR' || capacityMode !== 'INWARD_SIM') return;
    if (!simProductId || !simMaterialId || !(Number(simQuantity) > 0)) return;

    const timer = setTimeout(() => {
      runSimulation(simProductId, simMaterialId, simQuantity);
    }, 300);
    return () => clearTimeout(timer);
  }, [activeTab, capacityMode, simProductId, simMaterialId, simQuantity, runSimulation]);

  const handleCapProductChange = (prodId: string) => {
    setCapProductId(prodId);
    const prod = yieldData?.products.find((p) => p.id === prodId);
    if (prod?.grade) {
      setCapGrade(prod.grade);
    }
  };

  const handlePresetTarget = (val: number) => {
    setCapTargetInput(String(val));
    setCapTargetPieces(val);
  };

  const handleSimProductChange = (productId: string) => {
    setSimProductId(productId);
    setSimResult(null);
    setSimError(null);
    const prod = yieldData?.products.find((p) => p.id === productId);
    if (prod && prod.materialsBreakdown.length > 0) {
      const cement = prod.materialsBreakdown.find((m) => m.isCement) || prod.materialsBreakdown[0];
      setSimMaterialId(cement.rawMaterialId);
    } else {
      setSimMaterialId('');
    }
  };

  const handleOpenPlannerForProduct = (product: ProductYieldItem) => {
    setCapProductId(product.id);
    setCapGrade(product.grade || 'M30');
    setSimProductId(product.id);
    if (product.materialsBreakdown.length > 0) {
      const cement = product.materialsBreakdown.find((m) => m.isCement) || product.materialsBreakdown[0];
      setSimMaterialId(cement.rawMaterialId);
    }
    setCapacityMode('CAPACITY');
    setActiveTab('SIMULATOR');
  };

  const handleDownloadShortagePDF = (data: CapacityData, targetPcs: number) => {
    if (!data) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Material Requirement Report - ${data.productName}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #111; }
          h1 { margin: 0 0 4px; font-size: 20px; }
          .sub { color: #666; font-size: 13px; margin-bottom: 20px; }
          .summary { background: #fef2f2; border: 1px solid #f87171; border-radius: 8px; padding: 12px; margin-bottom: 20px; }
          .ok { background: #f0fdf4; border: 1px solid #4ade80; border-radius: 8px; padding: 12px; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; }
          th, td { border: 1px solid #ddd; padding: 8px 10px; text-align: left; }
          th { background: #f4f4f5; }
          .red { color: #dc2626; font-weight: bold; }
          .limiting { background: #fee2e2; }
          .footer { margin-top: 30px; font-size: 11px; color: #888; text-align: right; }
        </style>
      </head>
      <body>
        <h1>Moldins ERP — Material Requirement &amp; Purchase List</h1>
        <div class="sub">Product: <b>${data.productName}</b> (${data.grade}) | Target: <b>${targetPcs.toLocaleString('en-IN')} pcs</b> | Date: ${new Date().toLocaleDateString('en-IN')}</div>
        <div class="${data.shortageList.length > 0 ? 'summary' : 'ok'}">
          <b>Stock Check:</b> ${data.summaryText}<br/>
          <b>Order Requirement:</b> ${data.targetSummaryText}
        </div>
        <table>
          <thead>
            <tr>
              <th>Material</th>
              <th>In Stock</th>
              <th>Per Piece (w/ 3% waste)</th>
              <th>Needed for Target</th>
              <th>Need to Buy (Shortage)</th>
              <th>Can Make</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${data.materials
              .map(
                (m) => `
              <tr class="${m.isLimiting ? 'limiting' : ''}">
                <td>${m.materialName} ${m.isLimiting ? '<span class="red">(RUNS OUT FIRST)</span>' : ''}</td>
                <td>${m.currentStock.toLocaleString('en-IN')} ${m.unit}</td>
                <td>${m.effectiveQtyPerPiece} ${m.unit}</td>
                <td>${m.neededForTarget.toLocaleString('en-IN')} ${m.unit}</td>
                <td class="${m.shortage > 0 ? 'red' : ''}">${m.shortage > 0 ? m.shortage.toLocaleString('en-IN') + ' ' + m.unit : '0 (OK)'}</td>
                <td>${m.piecesPossible.toLocaleString('en-IN')} pcs</td>
                <td>${m.status === 'SHORT' ? '<span class="red">SHORT</span>' : 'OK'}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        <div class="footer">Generated by Moldins ERP</div>
      </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 400);
  };

  const selectedSimProduct = useMemo(() => {
    return yieldData?.products.find((p) => p.id === simProductId) || null;
  }, [yieldData, simProductId]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    forecastList.forEach((it) => {
      const cat = typeof it.category === 'object' && it.category ? it.category.name : it.category;
      if (cat && cat !== '—') set.add(cat);
    });
    return Array.from(set);
  }, [forecastList]);

  const filteredMaterialData = useMemo(() => {
    return forecastList.filter((it) => {
      if (statusFilter === 'ALERT_ONLY' && it.status === 'NORMAL') return false;
      if (statusFilter === 'CRITICAL' && it.status !== 'CRITICAL') return false;
      const cat = typeof it.category === 'object' && it.category ? it.category.name : it.category;
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
      return true;
    });
  }, [forecastList, statusFilter, categoryFilter]);

  const productGrades = useMemo(() => {
    const set = new Set<string>();
    yieldData?.products.forEach((p) => {
      if (p.grade) set.add(p.grade);
    });
    return Array.from(set);
  }, [yieldData]);

  const filteredYieldProducts = useMemo(() => {
    if (!yieldData?.products) return [];
    const q = searchQuery.trim().toLowerCase();

    return yieldData.products.filter((product) => {
      if (q) {
        const matchesProduct =
          product.name.toLowerCase().includes(q) ||
          (product.code && product.code.toLowerCase().includes(q)) ||
          (product.recipeName && product.recipeName.toLowerCase().includes(q)) ||
          (product.size && product.size.toLowerCase().includes(q));

        const matchesMaterial = product.materialsBreakdown.some(
          (m) =>
            m.materialName.toLowerCase().includes(q) ||
            (m.materialNameHindi && m.materialNameHindi.toLowerCase().includes(q))
        );

        const matchesSupplier = suppliers.some(
          (s) =>
            s.name.toLowerCase().includes(q) &&
            (yieldData.recentInwardBatches || []).some(
              (b) =>
                b.supplierName.toLowerCase().includes(s.name.toLowerCase()) &&
                product.materialsBreakdown.some((m) =>
                  m.materialName.toLowerCase().includes(b.materialName.toLowerCase())
                )
            )
        );

        if (!matchesProduct && !matchesMaterial && !matchesSupplier) return false;
      }

      if (yieldGradeFilter !== 'ALL' && product.grade !== yieldGradeFilter) return false;

      if (selectedRawMaterialFilter !== 'ALL') {
        const filterKey = selectedRawMaterialFilter.toLowerCase();
        const hasMaterial = product.materialsBreakdown.some((m) => {
          const mat = m.materialName.toLowerCase();
          if (filterKey === 'cement') return mat.includes('cement');
          if (filterKey === '10mm') return mat.includes('10mm') || mat.includes('10 mm');
          if (filterKey === '20mm') return mat.includes('20mm') || mat.includes('20 mm');
          if (filterKey === 'dust') return mat.includes('sand') || mat.includes('dust') || mat.includes('crusar');
          if (filterKey === 'chemical') return mat.includes('hardner') || mat.includes('chemical');
          return true;
        });
        if (!hasMaterial) return false;
      }

      if (selectedSupplierFilter !== 'ALL') {
        const supp = suppliers.find((s) => s.id === selectedSupplierFilter);
        const suppName = (supp?.name || '').toLowerCase();
        if (suppName) {
          const hasSupplier = (yieldData.recentInwardBatches || []).some(
            (b) =>
              b.supplierName.toLowerCase().includes(suppName) &&
              product.materialsBreakdown.some((m) =>
                m.materialName.toLowerCase().includes(b.materialName.toLowerCase())
              )
          );
          if (!hasSupplier) return false;
        }
      }

      return true;
    });
  }, [
    yieldData?.products,
    yieldData?.recentInwardBatches,
    searchQuery,
    yieldGradeFilter,
    selectedRawMaterialFilter,
    selectedSupplierFilter,
    suppliers,
  ]);

  const filteredInwardBatches = useMemo(() => {
    if (!yieldData?.recentInwardBatches) return [];
    const q = inwardSearchQuery.trim().toLowerCase();

    return yieldData.recentInwardBatches.filter((b) => {
      const matchesSearch =
        !q ||
        b.materialName.toLowerCase().includes(q) ||
        (b.challanNo && b.challanNo.toLowerCase().includes(q)) ||
        (b.supplierName && b.supplierName.toLowerCase().includes(q)) ||
        (b.vehicleNumber && b.vehicleNumber.toLowerCase().includes(q));

      const matLower = b.materialName.toLowerCase();
      let matchesFilter = true;
      if (inwardMaterialFilter === 'CEMENT') matchesFilter = matLower.includes('cement');
      else if (inwardMaterialFilter === 'SAND') matchesFilter = matLower.includes('sand') || matLower.includes('dust');
      else if (inwardMaterialFilter === 'AGGREGATE')
        matchesFilter = matLower.includes('agg') || matLower.includes('stone') || matLower.includes('10mm') || matLower.includes('20mm');
      else if (inwardMaterialFilter === 'CHEMICAL') matchesFilter = matLower.includes('hardener') || matLower.includes('chemical');

      return matchesSearch && matchesFilter;
    });
  }, [yieldData?.recentInwardBatches, inwardSearchQuery, inwardMaterialFilter]);

  const inwardStats = useMemo(() => {
    let cementQty = 0;
    let cementUnit = 'kg';
    let aggQty = 0;
    let aggUnit = 'kg';
    let totalValue = 0;

    filteredInwardBatches.forEach((b) => {
      const qty = Number(b.quantity) || 0;
      const rate = Number(b.rate) || 0;
      totalValue += qty * rate;

      const lower = b.materialName.toLowerCase();
      if (lower.includes('cement')) {
        cementQty += qty;
        cementUnit = b.unit || cementUnit;
      } else if (
        lower.includes('agg') ||
        lower.includes('sand') ||
        lower.includes('dust') ||
        lower.includes('10mm') ||
        lower.includes('20mm') ||
        lower.includes('stone')
      ) {
        aggQty += qty;
        aggUnit = b.unit || aggUnit;
      }
    });

    return { cementQty, cementUnit, aggQty, aggUnit, totalValue };
  }, [filteredInwardBatches]);

  const materialColumns: Column<ForecastItem>[] = useMemo(
    () => [
      {
        id: 'material',
        header: lang === 'hi' ? 'कच्चा माल' : 'Raw Material',
        accessor: (row) => {
          const cat = typeof row.category === 'object' && row.category ? row.category.name : row.category;
          return (
            <div>
              <div className="font-semibold text-text-primary text-sm truncate max-w-[220px]">
                {row.material}
              </div>
              {cat && cat !== '—' && <div className="text-xs text-text-muted mt-0.5">{cat}</div>}
            </div>
          );
        },
      },
      {
        id: 'balance',
        header: lang === 'hi' ? 'मौजूदा स्टॉक' : 'In Stock',
        align: 'right',
        accessor: (row) => {
          const isNegative = row.balance < 0;
          return (
            <div className="tabular-nums text-right">
              <span
                className={`font-semibold text-sm ${
                  isNegative ? 'text-danger' : row.status !== 'NORMAL' ? 'text-warning' : 'text-text-primary'
                }`}
              >
                {formatIndianNumber(row.balance, 2, true)}{' '}
                <span className="text-xs font-normal text-text-muted">{row.unit?.toLowerCase()}</span>
              </span>
              {isNegative && (
                <div className="text-[10px] text-danger font-semibold flex items-center justify-end gap-1 mt-0.5">
                  <AlertTriangle className="w-2.5 h-2.5" />
                  <span>Negative Stock</span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'min',
        header: lang === 'hi' ? 'न्यूनतम सीमा' : 'Min Alert Level',
        align: 'right',
        accessor: (row) => (
          <span className="text-xs text-text-secondary tabular-nums">
            {formatIndianNumber(row.min, 2, true)}{' '}
            <span className="text-text-muted">{row.unit?.toLowerCase()}</span>
          </span>
        ),
      },
      {
        id: 'consumed',
        header: lang === 'hi' ? '30 दिन की खपत' : 'Used (30 Days)',
        align: 'right',
        accessor: (row) => (
          <span className="text-xs text-text-primary tabular-nums">
            {formatIndianNumber(row.consumed, 2, true)}{' '}
            <span className="text-text-muted">{row.unit?.toLowerCase()}</span>
          </span>
        ),
      },
      {
        id: 'daysLeft',
        header: lang === 'hi' ? 'कितने दिन चलेगा' : 'Stock Will Last',
        align: 'center',
        accessor: (row) => {
          const days = Number(row.daysLeftNum);
          if (row.daysLeft === '—' || days >= 999) {
            return <Badge variant="neutral">{lang === 'hi' ? 'पर्याप्त / खपत नहीं' : 'No recent use'}</Badge>;
          }
          if (isNaN(days) || days <= 0) {
            return <Badge variant="danger">{lang === 'hi' ? 'खत्म (0 दिन)' : 'Empty (0 Days)'}</Badge>;
          }
          if (days <= 3) {
            return <Badge variant="danger">{days} Days</Badge>;
          }
          if (days <= 7) {
            return <Badge variant="warning">{days} Days</Badge>;
          }
          return <Badge variant="neutral">{days} Days</Badge>;
        },
      },
      {
        id: 'status',
        header: lang === 'hi' ? 'स्थिति' : 'Status',
        align: 'center',
        accessor: (row) => {
          if (row.status === 'CRITICAL') {
            return <Badge variant="danger">{lang === 'hi' ? 'खत्म' : 'Out of Stock'}</Badge>;
          }
          if (row.status === 'LOW') {
            return <Badge variant="warning">{lang === 'hi' ? 'कम स्टॉक' : 'Low Stock'}</Badge>;
          }
          return <Badge variant="success">{lang === 'hi' ? 'सुरक्षित' : 'Safe'}</Badge>;
        },
      },
      {
        id: 'action',
        header: lang === 'hi' ? 'कार्रवाई' : 'Action',
        align: 'right',
        accessor: (row) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (yieldData?.products && yieldData.products.length > 0) {
                  const matchingProd =
                    yieldData.products.find((p) =>
                      p.materialsBreakdown.some((m) => m.rawMaterialId === row.id)
                    ) || yieldData.products.find((p) => p.hasRecipe) || yieldData.products[0];
                  if (matchingProd) {
                    setCapProductId(matchingProd.id);
                    setCapGrade(matchingProd.grade || 'M30');
                    setSimProductId(matchingProd.id);
                    setSimMaterialId(row.id);
                  }
                }
                setCapacityMode('CAPACITY');
                setActiveTab('SIMULATOR');
              }}
              className="h-8 px-2.5 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-brand hover:border-brand/40 flex items-center gap-1.5 transition-colors"
              title="Check how many pieces you can make"
            >
              <Calculator className="w-3.5 h-3.5 text-brand" />
              <span>{lang === 'hi' ? 'टारगेट देखें' : 'Plan Target'}</span>
            </button>
            <Link href="/factory/material-entry/add">
              <Button
                variant="secondary"
                size="sm"
                className="h-8 text-xs"
                rightIcon={<ArrowRight className="w-3 h-3 shrink-0" />}
              >
                <span>{lang === 'hi' ? 'आवक जोड़ें' : 'Add Stock'}</span>
              </Button>
            </Link>
          </div>
        ),
      },
    ],
    [yieldData, lang]
  );

  const activePeriodLabel =
    lang === 'hi'
      ? PERIOD_LABELS[yieldPeriod]?.hi || yieldPeriod
      : PERIOD_LABELS[yieldPeriod]?.en || yieldPeriod;

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/low-stock">
      <div className="space-y-5 w-full pb-12">
        {/* PAGE HEADER */}
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Factory', href: '/factory/dashboard' },
            { label: 'Low Stock & Material Forecast' },
          ]}
          title={lang === 'hi' ? 'कम स्टॉक व उत्पादन प्लानर' : 'Low Stock & Material Forecast'}
          description={
            lang === 'hi'
              ? 'देखें कौन सा कच्चा माल कम है, मौजूदा माल से कितने पीस बनेंगे, और कितना माल मंगवाना है।'
              : 'See which raw materials are low, how many pieces you can make from current stock, and what to order next.'
          }
          rulesTitle="How This Screen Works"
          rulesContent={
            <div className="space-y-2 text-xs leading-relaxed text-text-secondary">
              <p>
                <strong>1. Material Stock:</strong> Shows current stock of each raw material and alerts you if it drops below the minimum level.
              </p>
              <p>
                <strong>2. Pieces You Can Make:</strong> Calculates maximum finished pieces possible from your current stock based on each product&apos;s recipe.
              </p>
              <p>
                <strong>3. Order &amp; Target Planner:</strong> Enter how many pieces you want to make — the system tells you if stock is enough or what you need to buy.
              </p>
              <p>
                <strong>4. Incoming Trucks:</strong> Shows how many pieces each recent truck delivery can make.
              </p>
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  fetchForecast();
                  fetchYieldSummary();
                }}
                loading={loadingForecast || loadingYield}
                icon={<RefreshCw className="w-3.5 h-3.5 shrink-0" />}
              >
                <span>{lang === 'hi' ? 'रिफ्रेश' : 'Refresh'}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowSupplierModal(true)}
                icon={<Building2 className="w-3.5 h-3.5 text-brand shrink-0" />}
              >
                <span>{lang === 'hi' ? 'नया सप्लायर जोड़ें' : 'Add Supplier'}</span>
              </Button>
              <Link href="/factory/material-entry/add">
                <Button
                  variant="outline"
                  size="sm"
                  icon={<ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />}
                >
                  <span>{lang === 'hi' ? 'माल आवक दर्ज करें' : 'Inward Delivery'}</span>
                </Button>
              </Link>
              <Link href="/factory/production/add">
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-brand text-white hover:bg-brand-hover"
                  icon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                >
                  <span>{lang === 'hi' ? 'दैनिक उत्पादन लिखें' : 'Log Production'}</span>
                </Button>
              </Link>
            </div>
          }
        />

        {/* FOUR SIMPLE NAVIGATION TABS */}
        <div className="bg-surface rounded-xl border border-border p-1.5 shadow-sm">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('MATERIAL_STOCK')}
              className={`flex items-center justify-center gap-2 py-3 px-3 rounded-lg font-medium text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'MATERIAL_STOCK'
                  ? 'bg-brand text-white shadow-sm font-semibold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-page'
              }`}
            >
              <Boxes className="w-4 h-4 flex-shrink-0" />
              <div className="text-left">
                <div className="font-semibold leading-tight">
                  {lang === 'hi' ? 'कच्चा माल स्टॉक' : 'Material Stock'}
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight ${activeTab === 'MATERIAL_STOCK' ? 'text-white/80' : 'text-text-muted'}`}>
                  {lang === 'hi' ? 'स्टॉक व कम माल अलर्ट' : 'Current stock & low alerts'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PIECES_YIELD')}
              className={`flex items-center justify-center gap-2 py-3 px-3 rounded-lg font-medium text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'PIECES_YIELD'
                  ? 'bg-brand text-white shadow-sm font-semibold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-page'
              }`}
            >
              <Scale className="w-4 h-4 flex-shrink-0" />
              <div className="text-left">
                <div className="font-semibold leading-tight">
                  {lang === 'hi' ? 'कितने पीस बनेंगे' : 'Pieces You Can Make'}
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight ${activeTab === 'PIECES_YIELD' ? 'text-white/80' : 'text-text-muted'}`}>
                  {lang === 'hi' ? 'मौजूदा माल से उत्पादन' : 'Output possible from stock'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('SIMULATOR')}
              className={`flex items-center justify-center gap-2 py-3 px-3 rounded-lg font-medium text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'SIMULATOR'
                  ? 'bg-brand text-white shadow-sm font-semibold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-page'
              }`}
            >
              <Calculator className="w-4 h-4 flex-shrink-0" />
              <div className="text-left">
                <div className="font-semibold leading-tight">
                  {lang === 'hi' ? 'टारगेट व ऑर्डर प्लानर' : 'Order & Target Planner'}
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight ${activeTab === 'SIMULATOR' ? 'text-white/80' : 'text-text-muted'}`}>
                  {lang === 'hi' ? 'टारगेट के लिए माल चेक करें' : 'Material needed for an order'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('INWARD_LOG')}
              className={`flex items-center justify-center gap-2 py-3 px-3 rounded-lg font-medium text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === 'INWARD_LOG'
                  ? 'bg-brand text-white shadow-sm font-semibold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-page'
              }`}
            >
              <Truck className="w-4 h-4 flex-shrink-0" />
              <div className="text-left">
                <div className="font-semibold leading-tight">
                  {lang === 'hi' ? 'गाड़ी आवक व पीस' : 'Incoming Trucks'}
                </div>
                <div className={`text-[10px] sm:text-[11px] leading-tight ${activeTab === 'INWARD_LOG' ? 'text-white/80' : 'text-text-muted'}`}>
                  {lang === 'hi' ? 'हर गाड़ी से बनने वाले पीस' : 'Pieces from truck deliveries'}
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: MATERIAL STOCK & LOW ALERTS                                        */}
        {/* ========================================================================= */}
        {activeTab === 'MATERIAL_STOCK' && (
          <div className="space-y-5">
            {/* 4 Clean KPI Cards (Integer counts, no .00) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <KpiCard
                title={lang === 'hi' ? 'कुल कच्चा माल' : 'Total Materials'}
                value={formatIndianNumber(summary.totalMaterials, 0)}
                unit={lang === 'hi' ? 'आइटम' : 'Items'}
                subtext={lang === 'hi' ? 'गोदाम में ट्रैक किए गए' : 'Tracked in warehouse'}
                icon={<Boxes className="w-4 h-4" />}
              />
              <KpiCard
                title={lang === 'hi' ? 'कम स्टॉक अलर्ट' : 'Low Stock Alert'}
                value={formatIndianNumber(summary.lowStockCount, 0)}
                unit={lang === 'hi' ? 'आइटम' : 'Items'}
                subtext={lang === 'hi' ? 'न्यूनतम सीमा से कम' : 'Below minimum level'}
                icon={<AlertTriangle className="w-4 h-4 text-warning" />}
                className={summary.lowStockCount > 0 ? 'border-warning/30 bg-warning-bg/10' : ''}
              />
              <KpiCard
                title={lang === 'hi' ? 'स्टॉक खत्म' : 'Out of Stock'}
                value={formatIndianNumber(summary.criticalCount, 0)}
                unit={lang === 'hi' ? 'आइटम' : 'Items'}
                subtext={lang === 'hi' ? 'तुरंत माल मंगवाएं' : 'Empty or negative stock'}
                icon={<AlertTriangle className="w-4 h-4 text-danger" />}
                className={summary.criticalCount > 0 ? 'border-danger/30 bg-danger-bg/10' : ''}
              />
              <KpiCard
                title={lang === 'hi' ? 'ज्यादा खपत (>15%)' : 'Extra Usage (>15%)'}
                value={formatIndianNumber(summary.highVarianceCount, 0)}
                unit={lang === 'hi' ? 'आइटम' : 'Items'}
                subtext={lang === 'hi' ? 'रेसिपी से ज्यादा खपत' : 'Used more than recipe'}
                icon={<TrendingDown className="w-4 h-4" />}
              />
            </div>

            {/* Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface p-3.5 rounded-xl border border-border">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="h-9 px-3 rounded-lg border border-border bg-page text-text-primary text-xs font-medium focus:outline-none focus:border-brand"
                >
                  <option value="ALL">{lang === 'hi' ? 'सभी सामग्री' : 'All Materials'}</option>
                  <option value="ALERT_ONLY">{lang === 'hi' ? 'कम या खत्म स्टॉक' : 'Low / Out of Stock Only'}</option>
                  <option value="CRITICAL">{lang === 'hi' ? 'केवल खत्म स्टॉक' : 'Out of Stock Only'}</option>
                </select>

                {categories.length > 0 && (
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-border bg-page text-text-primary text-xs font-medium focus:outline-none focus:border-brand"
                  >
                    <option value="ALL">{lang === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="text-xs text-text-muted flex items-center gap-1.5">
                <Info className="w-4 h-4 text-brand shrink-0" />
                <span>
                  Tip: Click <strong>&ldquo;Plan Target&rdquo;</strong> on any material to see how many pieces you can make with it.
                </span>
              </div>
            </div>

            {/* Data Table */}
            <DataTable
              data={filteredMaterialData}
              columns={materialColumns}
              loading={loadingForecast}
              searchPlaceholder={lang === 'hi' ? 'कच्चा माल खोजें...' : 'Search raw materials...'}
              exportFileName="Raw_Material_Stock"
              emptyTitle="All materials look good"
              emptyDescription="No raw materials match your current filter."
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: PIECES YOU CAN MAKE                                                */}
        {/* ========================================================================= */}
        {activeTab === 'PIECES_YIELD' && (
          <div className="space-y-5">
            {/* 4 Honest Real KPI Cards */}
            {yieldData && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                  title={lang === 'hi' ? 'रेसिपी वाले प्रोडक्ट' : 'Products With Recipe'}
                  value={`${yieldData.kpi.productsWithRecipe} / ${yieldData.kpi.totalProducts}`}
                  unit={lang === 'hi' ? 'तैयार' : 'Ready'}
                  subtext={lang === 'hi' ? 'फॉर्मूला सेट है' : 'Have mix formula set'}
                  icon={<ShieldCheck className="w-4 h-4 text-emerald-600" />}
                />
                <KpiCard
                  title={lang === 'hi' ? 'अनुमानित उत्पादन' : 'Expected Output'}
                  value={formatIndianNumber(yieldData.kpi.totalExpectedPieces, 0)}
                  unit="Pcs"
                  subtext={`From recipe (${activePeriodLabel})`}
                  icon={<Scale className="w-4 h-4 text-amber-600" />}
                />
                <KpiCard
                  title={lang === 'hi' ? 'वास्तविक उत्पादन' : 'Actual Produced'}
                  value={formatIndianNumber(yieldData.kpi.totalActualPieces, 0)}
                  unit="Pcs"
                  subtext={`Logged (${activePeriodLabel})`}
                  icon={<Factory className="w-4 h-4 text-blue-600" />}
                />
                <KpiCard
                  title={lang === 'hi' ? 'माल आवक गाड़ियां' : 'Truck Deliveries'}
                  value={formatIndianNumber(yieldData.kpi.totalInwardEntries, 0)}
                  unit={lang === 'hi' ? 'गाड़ी' : 'Loads'}
                  subtext={`Received (${activePeriodLabel})`}
                  icon={<Truck className="w-4 h-4 text-brand" />}
                />
              </div>
            )}

            {/* Simple Search & Filter Bar (Instant client-side filter, no reload!) */}
            <div className="bg-surface rounded-xl border border-border p-3.5 sm:p-4 shadow-xs space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
                <div className="relative sm:col-span-2 lg:col-span-5">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'प्रोडक्ट या कच्चा माल खोजें...'
                        : 'Search product, material, or supplier...'
                    }
                    className="w-full h-9 pl-9 pr-8 text-xs rounded-lg border border-border bg-page text-text-primary placeholder:text-text-muted focus:outline-none focus:border-brand transition-colors font-medium"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-0.5 font-bold"
                    >
                      ×
                    </button>
                  )}
                </div>

                <div className="lg:col-span-3">
                  <select
                    value={selectedRawMaterialFilter}
                    onChange={(e) => setSelectedRawMaterialFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-border bg-page text-text-primary text-xs font-medium focus:outline-none focus:border-brand cursor-pointer"
                  >
                    <option value="ALL">All Raw Materials</option>
                    <option value="CEMENT">Cement</option>
                    <option value="10MM">10mm Aggregate</option>
                    <option value="20MM">20mm Aggregate</option>
                    <option value="DUST">Crusher Dust / Sand</option>
                    <option value="CHEMICAL">Chemical / Hardener</option>
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <select
                    value={selectedSupplierFilter}
                    onChange={(e) => setSelectedSupplierFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-border bg-page text-text-primary text-xs font-medium focus:outline-none focus:border-brand cursor-pointer"
                  >
                    <option value="ALL">All Suppliers</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <select
                    value={yieldGradeFilter}
                    onChange={(e) => setYieldGradeFilter(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-border bg-page text-text-primary text-xs font-medium focus:outline-none focus:border-brand cursor-pointer"
                  >
                    <option value="ALL">All Grades</option>
                    {productGrades.map((g) => (
                      <option key={g} value={g}>
                        Grade {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-border/50">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-text-muted mr-1">
                    {lang === 'hi' ? 'अवधि:' : 'Period:'}
                  </span>
                  {(['today', '7days', '30days', 'all'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setYieldPeriod(key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        yieldPeriod === key
                          ? 'bg-brand text-white shadow-xs'
                          : 'bg-page text-text-secondary hover:text-text-primary hover:bg-border/60'
                      }`}
                    >
                      {lang === 'hi' ? PERIOD_LABELS[key].hi : PERIOD_LABELS[key].en}
                    </button>
                  ))}
                  {loadingYield && yieldData && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-brand ml-2">
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>Updating...</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  {(searchQuery || selectedRawMaterialFilter !== 'ALL' || selectedSupplierFilter !== 'ALL' || yieldGradeFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedRawMaterialFilter('ALL');
                        setSelectedSupplierFilter('ALL');
                        setYieldGradeFilter('ALL');
                      }}
                      className="text-xs text-danger hover:underline font-medium px-2 py-1"
                    >
                      Reset
                    </button>
                  )}
                  <span className="text-xs text-text-muted font-medium bg-page px-2.5 py-1 rounded-md border border-border">
                    Showing <strong>{filteredYieldProducts.length}</strong> Product{filteredYieldProducts.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            </div>

            {/* Product Yield Cards */}
            {loadingYield && !yieldData ? (
              <div className="bg-surface rounded-xl border border-border p-12 text-center text-text-muted space-y-3">
                <RefreshCw className="w-7 h-7 animate-spin mx-auto text-brand" />
                <p className="text-sm font-medium">Loading product production estimates...</p>
              </div>
            ) : !yieldData || filteredYieldProducts.length === 0 ? (
              <div className="bg-surface rounded-xl border border-border p-12 text-center text-text-muted space-y-2">
                <Boxes className="w-10 h-10 mx-auto text-text-muted opacity-40" />
                <p className="text-base font-semibold text-text-primary">No products found</p>
                <p className="text-xs">Try clearing your search or changing the filters above.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredYieldProducts.map((product) => {
                  const isExpanded = expandedProductId === product.id;
                  const cleanBottleneck = getFriendlyMatName(product.bottleneckMaterial);
                  const maxPiecesFromStock = product.expectedPiecesStock || 0;

                  return (
                    <div
                      key={product.id}
                      className="bg-surface rounded-xl border border-border shadow-xs overflow-hidden"
                    >
                      {/* Card Header */}
                      <div className="p-4 sm:p-5 border-b border-border/50 bg-page/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base sm:text-lg font-bold text-text-primary">
                              {product.name}
                            </span>
                            {product.code && (
                              <span className="text-xs px-2 py-0.5 rounded bg-surface text-text-muted font-mono border border-border">
                                {product.code}
                              </span>
                            )}
                            <Badge variant="brand" size="sm">
                              {product.type}
                            </Badge>
                            <Badge variant="neutral" size="sm">
                              {product.grade}
                            </Badge>
                            {product.size && (
                              <span className="text-xs text-text-muted">{product.size}</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {product.hasRecipe ? (
                              <span className="inline-flex items-center gap-1 text-text-secondary bg-surface px-2 py-0.5 rounded border border-border">
                                <span className="text-success font-bold">✓</span>
                                <span>Recipe:</span>
                                <strong className="text-brand">{product.recipeName || product.grade}</strong>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium bg-amber-500/10 px-2.5 py-0.5 rounded border border-amber-500/25">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>No Recipe Added</span>
                                <Link href="/factory/recipes/add" className="underline font-semibold text-brand ml-1">
                                  + Add Recipe
                                </Link>
                              </span>
                            )}

                            {product.hasRecipe && product.costPerPiece > 0 && (
                              <span className="text-text-muted">
                                Material Cost:{' '}
                                <strong className="text-text-primary font-mono">
                                  {formatCurrency(product.costPerPiece)}
                                </strong>
                                /pc
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Quick Actions */}
                        <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenPlannerForProduct(product)}
                            className="h-8 px-3 rounded-lg border border-brand/30 bg-brand-subtle/30 text-xs font-semibold text-brand hover:bg-brand hover:text-white flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                            <span>Plan Target</span>
                          </button>

                          <Link
                            href={`/factory/production/add?productId=${product.id}&grade=${product.grade}`}
                            className="h-8 px-3 rounded-lg border border-border bg-surface hover:bg-page text-xs font-semibold text-text-primary flex items-center gap-1.5 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5 text-brand" />
                            <span>Log Output</span>
                          </Link>

                          {product.hasRecipe && (
                            <button
                              type="button"
                              onClick={() => setExpandedProductId(isExpanded ? null : product.id)}
                              className="h-8 px-2.5 rounded-lg bg-page hover:bg-border/60 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1 border border-border transition-colors cursor-pointer"
                            >
                              <span>{isExpanded ? 'Hide' : 'Details'}</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Card Body */}
                      {!product.hasRecipe ? (
                        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-page/20">
                          <div className="text-xs text-text-secondary flex items-start gap-2">
                            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <span>
                              Add a recipe formula in <strong>Recipe Master</strong> to automatically calculate how many pieces of{' '}
                              <strong>{product.name}</strong> you can make from your current raw material stock.
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-xs shrink-0 text-text-muted">
                            <span>
                              Finished Stock: <strong className="text-text-primary font-mono">{formatIndianNumber(product.currentStock, 0)} pcs</strong>
                            </span>
                            <span>
                              Made ({activePeriodLabel}): <strong className="text-text-primary font-mono">{formatIndianNumber(product.actualPiecesProduced, 0)} pcs</strong>
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 sm:p-5 space-y-4">
                          {/* 3 Simple Honest Metric Boxes */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="p-3.5 rounded-xl border border-brand/30 bg-brand/5 flex flex-col justify-between">
                              <div className="text-[11px] font-bold text-brand uppercase tracking-wider flex items-center justify-between">
                                <span>Can Make From Stock</span>
                                <Scale className="w-3.5 h-3.5" />
                              </div>
                              <div className="my-1.5">
                                <span className="text-2xl font-extrabold font-mono text-text-primary">
                                  {formatIndianNumber(maxPiecesFromStock, 0)}
                                </span>
                                <span className="text-xs font-bold text-brand ml-1">Pcs Max</span>
                              </div>
                              <div className="text-[11px] text-text-secondary pt-1 border-t border-brand/15">
                                {product.bottleneckMaterial && product.bottleneckMaterial !== '—'
                                  ? `Limited by: ${cleanBottleneck}`
                                  : 'Based on current warehouse stock'}
                              </div>
                            </div>

                            <div className="p-3.5 rounded-xl border border-border bg-page/40 flex flex-col justify-between">
                              <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider flex items-center justify-between">
                                <span>Actual Made ({activePeriodLabel})</span>
                                <Factory className="w-3.5 h-3.5" />
                              </div>
                              <div className="my-1.5">
                                <span className="text-2xl font-extrabold font-mono text-text-primary">
                                  {formatIndianNumber(product.actualPiecesProduced, 0)}
                                </span>
                                <span className="text-xs font-bold text-text-muted ml-1">Pcs</span>
                              </div>
                              <div className="text-[11px] text-text-secondary pt-1 border-t border-border/50">
                                Finished Goods in Yard: <strong>{formatIndianNumber(product.currentStock, 0)} pcs</strong>
                              </div>
                            </div>

                            <div className="p-3.5 rounded-xl border border-border bg-page/40 flex flex-col justify-between">
                              <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider flex items-center justify-between">
                                <span>
                                  {product.expectedPiecesInward > 0
                                    ? `From Inward (${activePeriodLabel})`
                                    : 'Material Cost / Piece'}
                                </span>
                                <Package className="w-3.5 h-3.5" />
                              </div>
                              <div className="my-1.5">
                                {product.expectedPiecesInward > 0 ? (
                                  <>
                                    <span className="text-2xl font-extrabold font-mono text-text-primary">
                                      {formatIndianNumber(product.expectedPiecesInward, 0)}
                                    </span>
                                    <span className="text-xs font-bold text-text-muted ml-1">Pcs</span>
                                  </>
                                ) : (
                                  <span className="text-2xl font-extrabold font-mono text-text-primary">
                                    {formatCurrency(product.costPerPiece)}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-text-secondary pt-1 border-t border-border/50">
                                {product.expectedPiecesInward > 0
                                  ? `Cost/pc: ${formatCurrency(product.costPerPiece)}`
                                  : 'Estimated raw material cost per piece'}
                              </div>
                            </div>
                          </div>

                          {/* Simple Material Readiness Pills */}
                          {product.materialsBreakdown.length > 0 && (
                            <div className="pt-2 border-t border-border/60">
                              <div className="text-xs font-semibold text-text-secondary mb-2 flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-brand" />
                                <span>Stock Check by Ingredient:</span>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                                {product.materialsBreakdown.map((mat) => {
                                  const isBottleneck =
                                    product.bottleneckMaterial !== '—' &&
                                    mat.materialName.toLowerCase() === product.bottleneckMaterial.toLowerCase();
                                  const friendlyName = getFriendlyMatName(mat.materialName, mat.materialNameHindi);

                                  return (
                                    <div
                                      key={mat.rawMaterialId}
                                      className={`p-2.5 rounded-lg border text-xs ${
                                        isBottleneck
                                          ? 'border-orange-500/40 bg-orange-500/[0.06]'
                                          : 'border-border bg-page/50'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-semibold truncate text-text-primary" title={friendlyName}>
                                          {friendlyName}
                                        </span>
                                        {isBottleneck && (
                                          <span className="text-[10px] font-bold text-orange-600 shrink-0">
                                            Lowest
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center justify-between text-[11px] text-text-muted mt-1 font-medium">
                                        <span>{formatIndianNumber(mat.currentStock, 1, true)} {mat.unit}</span>
                                        <span className="font-mono font-semibold text-text-primary">
                                          {formatIndianNumber(mat.piecesFromStock, 0)} pcs
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Expanded Recipe Breakdown Table */}
                      {isExpanded && product.hasRecipe && product.materialsBreakdown.length > 0 && (
                        <div className="border-t border-border bg-page/40 p-4 sm:p-5 space-y-3">
                          <h4 className="text-xs sm:text-sm font-bold text-text-primary flex items-center gap-2">
                            <Layers className="w-4 h-4 text-brand" />
                            <span>Recipe Ingredients Breakdown</span>
                          </h4>
                          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b border-border bg-page text-text-secondary font-semibold">
                                  <th className="py-2.5 px-3">Raw Material</th>
                                  <th className="py-2.5 px-3 text-right">Needed / Pc</th>
                                  <th className="py-2.5 px-3 text-right">In Stock</th>
                                  <th className="py-2.5 px-3 text-right">Inward ({activePeriodLabel})</th>
                                  <th className="py-2.5 px-3 text-right font-bold">Can Make (From Stock)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {product.materialsBreakdown.map((mat) => {
                                  const friendlyName = getFriendlyMatName(mat.materialName, mat.materialNameHindi);
                                  return (
                                    <tr key={mat.rawMaterialId} className="hover:bg-page/50">
                                      <td className="py-2.5 px-3 font-medium text-text-primary">
                                        {friendlyName}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono text-text-secondary">
                                        {formatIndianNumber(mat.consumptionPerPiece, 3, true)} {mat.unit}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono text-text-secondary">
                                        {formatIndianNumber(mat.currentStock, 1, true)} {mat.unit}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono text-text-primary">
                                        {formatIndianNumber(mat.inwardQuantity, 1, true)} {mat.unit}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono font-bold text-brand">
                                        {formatIndianNumber(mat.piecesFromStock, 0)} Pcs
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: ORDER & TARGET PLANNER                                             */}
        {/* ========================================================================= */}
        {activeTab === 'SIMULATOR' && (
          <div className="space-y-5">
            {/* Sub-mode Toggle */}
            <div className="bg-surface rounded-xl border border-border p-2 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCapacityMode('CAPACITY')}
                  className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    capacityMode === 'CAPACITY'
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-text-secondary hover:text-text-primary hover:bg-page'
                  }`}
                >
                  <Factory className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'टारगेट ऑर्डर प्लान करें' : 'Plan a Target Order'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCapacityMode('INWARD_SIM')}
                  className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    capacityMode === 'INWARD_SIM'
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-text-secondary hover:text-text-primary hover:bg-page'
                  }`}
                >
                  <Calculator className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'एक माल से पीस निकालें' : 'Calculate From One Material'}</span>
                </button>
              </div>

              {capacityMode === 'CAPACITY' && capData && capData.hasRecipe && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadShortagePDF(capData, capTargetPieces)}
                  icon={<Download className="w-4 h-4 text-brand" />}
                  className="text-xs h-9 font-semibold self-end sm:self-center"
                >
                  <span>Download Purchase List (PDF)</span>
                </Button>
              )}
            </div>

            {/* MODE 1: PLAN A TARGET ORDER */}
            {capacityMode === 'CAPACITY' && (
              <div className="space-y-5">
                <div className="bg-surface rounded-xl border border-border p-5 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <h3 className="text-base font-bold text-text-primary">
                        {lang === 'hi'
                          ? 'ऑर्डर के लिए कच्चे माल की जांच करें'
                          : 'Check Material Needed for Your Target'}
                      </h3>
                      <p className="text-xs text-text-muted mt-0.5">
                        Pick a product and enter how many pieces you want to make. We will check your stock and show what you need to buy.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-page text-text-secondary border border-border self-start sm:self-center">
                      Includes 3% wastage
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-primary block">
                        1. Select Product *
                      </label>
                      <select
                        value={capProductId}
                        onChange={(e) => handleCapProductChange(e.target.value)}
                        className="w-full h-11 px-3 text-sm rounded-lg border border-border bg-page text-text-primary font-medium focus:outline-none focus:ring-2 focus:ring-brand/40"
                      >
                        {yieldData?.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.grade}) {p.hasRecipe ? '✓' : '— No Recipe'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-primary block">
                        2. Concrete Grade *
                      </label>
                      <select
                        value={capGrade}
                        onChange={(e) => setCapGrade(e.target.value)}
                        className="w-full h-11 px-3 text-sm rounded-lg border border-border bg-page text-text-primary font-medium focus:outline-none focus:ring-2 focus:ring-brand/40"
                      >
                        {['M35', 'M30', 'M40', 'M25', 'M20', 'M50', 'M15', 'M45'].map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-primary flex items-center justify-between">
                        <span>3. How Many Pieces? *</span>
                        {capLoading && (
                          <span className="text-[11px] text-brand font-normal flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            Calculating...
                          </span>
                        )}
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="100"
                        value={capTargetInput}
                        onChange={(e) => setCapTargetInput(e.target.value)}
                        onBlur={() => {
                          if (!capTargetInput || parseInt(capTargetInput, 10) < 1) {
                            setCapTargetInput(String(capTargetPieces));
                          }
                        }}
                        placeholder="e.g. 5000"
                        className="w-full h-11 px-3 text-sm font-bold font-mono rounded-lg border border-border bg-page text-text-primary focus:outline-none focus:ring-2 focus:ring-brand"
                      />
                    </div>
                  </div>

                  {/* Quick Presets */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-semibold text-text-muted mr-1">Quick Target:</span>
                    {[1000, 2500, 5000, 10000, 20000].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => handlePresetTarget(val)}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-semibold transition-all cursor-pointer ${
                          capTargetPieces === val
                            ? 'bg-brand text-white border-brand shadow-xs'
                            : 'bg-page text-text-secondary border-border hover:bg-surface hover:text-text-primary'
                        }`}
                      >
                        {formatIndianNumber(val, 0)} Pcs
                      </button>
                    ))}
                  </div>

                  {capError && (
                    <div className="p-3.5 rounded-lg bg-danger-bg text-danger border border-danger/30 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span className="font-medium">{capError}</span>
                    </div>
                  )}
                </div>

                {/* Result Section */}
                {capData && !capData.hasRecipe && (
                  <div className="bg-amber-500/[0.06] border border-amber-500/30 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-text-primary">
                          No Recipe Found for {capData.productName} ({capData.grade})
                        </h4>
                        <p className="text-xs text-text-secondary">
                          Please add a recipe in Recipe Master for this product or grade. Once a recipe is added, you will see exact piece capacity and shortage calculations here.
                        </p>
                      </div>
                    </div>
                    <Link href="/factory/recipes/add" className="shrink-0">
                      <Button variant="primary" size="sm" icon={<Plus className="w-3.5 h-3.5" />}>
                        <span>Add Recipe</span>
                      </Button>
                    </Link>
                  </div>
                )}

                {capData && capData.hasRecipe && (
                  <>
                    {/* 3 Simple Result Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="bg-surface rounded-xl border border-border p-4 shadow-sm">
                        <div className="flex items-center justify-between text-xs text-text-muted mb-1 font-semibold">
                          <span>Can Make Right Now</span>
                          <Scale className="w-4 h-4 text-brand" />
                        </div>
                        <div className="text-2xl sm:text-3xl font-black font-mono text-brand mt-1">
                          {formatIndianNumber(capData.possiblePieces, 0)}{' '}
                          <span className="text-xs font-bold text-text-secondary">Pcs</span>
                        </div>
                        <p className="text-xs text-text-muted mt-1">
                          From current warehouse stock
                        </p>
                      </div>

                      <div className="bg-surface rounded-xl border border-border p-4 shadow-sm">
                        <div className="flex items-center justify-between text-xs text-text-muted mb-1 font-semibold">
                          <span>Runs Out First</span>
                          <AlertTriangle className="w-4 h-4 text-orange-500" />
                        </div>
                        <div className="text-xl sm:text-2xl font-bold text-text-primary mt-1 truncate">
                          {capData.limitingMaterial?.name || 'All Sufficient'}
                        </div>
                        <p className="text-xs text-text-muted mt-1">
                          First material to finish if you start making
                        </p>
                      </div>

                      <div
                        className={`rounded-xl border p-4 shadow-sm ${
                          capData.shortageList.length > 0
                            ? 'bg-red-500/[0.04] border-red-500/30'
                            : 'bg-emerald-500/[0.04] border-emerald-500/30'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1 font-bold">
                          <span
                            className={
                              capData.shortageList.length > 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            For Target ({formatIndianNumber(capTargetPieces, 0)} Pcs)
                          </span>
                          {capData.shortageList.length > 0 ? (
                            <AlertCircle className="w-4 h-4 text-red-600" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          )}
                        </div>
                        <div
                          className={`text-xl sm:text-2xl font-bold mt-1 ${
                            capData.shortageList.length > 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {capData.shortageList.length > 0
                            ? `Need to Buy ${capData.shortageList.length} Item(s)`
                            : 'Ready to Produce'}
                        </div>
                        <p className="text-xs text-text-muted mt-1">
                          {capData.shortageList.length > 0
                            ? 'Order the short materials shown below'
                            : 'Current stock covers your full target'}
                        </p>
                      </div>
                    </div>

                    {/* Plain English Summary */}
                    <div className="p-4 rounded-xl bg-surface border border-border flex items-start gap-3 shadow-xs">
                      <Info className="w-5 h-5 text-brand shrink-0 mt-0.5" />
                      <div className="text-xs sm:text-sm space-y-1 leading-relaxed">
                        <div className="font-semibold text-text-primary">{capData.summaryText}</div>
                        <div className="text-text-secondary text-xs">{capData.targetSummaryText}</div>
                      </div>
                    </div>

                    {/* Materials Requirement Table */}
                    <div className="bg-surface rounded-xl border border-border shadow-sm overflow-hidden">
                      <div className="px-5 py-3.5 border-b border-border bg-page flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-text-primary flex items-center gap-2">
                          <Layers className="w-4 h-4 text-brand" />
                          <span>Material Stock vs What You Need</span>
                        </h3>
                        <span className="text-xs text-text-muted">
                          Recipe: <strong>{capData.recipeName || capData.grade}</strong> (incl. 3% wastage)
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead>
                            <tr className="bg-surface border-b border-border text-text-secondary font-semibold">
                              <th className="py-3 px-4">Raw Material</th>
                              <th className="py-3 px-4 text-right">In Stock</th>
                              <th className="py-3 px-4 text-right">Per Piece</th>
                              <th className="py-3 px-4 text-right">Needed for Target</th>
                              <th className="py-3 px-4 text-right">Need to Buy</th>
                              <th className="py-3 px-4 text-right">Can Make</th>
                              <th className="py-3 px-4 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {capData.materials.map((m) => (
                              <tr
                                key={m.materialId}
                                className={`hover:bg-page/50 ${m.isLimiting ? 'bg-orange-500/[0.04]' : ''}`}
                              >
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-text-primary">{m.materialName}</span>
                                    {m.isLimiting && (
                                      <Badge variant="warning" size="sm">
                                        Runs out first
                                      </Badge>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right tabular-nums text-text-primary">
                                  {formatIndianNumber(m.currentStock, 1, true)} {m.unit}
                                </td>
                                <td className="py-3 px-4 text-right tabular-nums text-text-muted">
                                  {formatIndianNumber(m.effectiveQtyPerPiece, 3, true)} {m.unit}
                                </td>
                                <td className="py-3 px-4 text-right tabular-nums text-text-primary font-semibold">
                                  {formatIndianNumber(m.neededForTarget, 1, true)} {m.unit}
                                </td>
                                <td
                                  className={`py-3 px-4 text-right tabular-nums font-bold ${
                                    m.shortage > 0 ? 'text-danger' : 'text-emerald-600'
                                  }`}
                                >
                                  {m.shortage > 0 ? `${formatIndianNumber(m.shortage, 1, true)} ${m.unit}` : '0 (OK)'}
                                </td>
                                <td className="py-3 px-4 text-right tabular-nums font-semibold text-brand">
                                  {formatIndianNumber(m.piecesPossible, 0)} Pcs
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <Badge variant={m.status === 'SHORT' ? 'danger' : 'success'} size="sm">
                                    {m.status === 'SHORT' ? 'Buy More' : 'OK'}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="p-4 bg-page/60 border-t border-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        <div className="text-xs text-text-muted">
                          Ready to produce? Start daily production entry with this target pre-filled.
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleDownloadShortagePDF(capData, capTargetPieces)}
                            icon={<Download className="w-3.5 h-3.5" />}
                            className="text-xs h-9 font-semibold"
                          >
                            <span>Purchase PDF</span>
                          </Button>
                          <Link
                            href={`/factory/production/add?productId=${capData.productId}&targetPcs=${capTargetPieces}&grade=${capData.grade}`}
                            className="inline-flex items-center justify-center font-semibold rounded-lg text-xs bg-brand text-white hover:bg-brand-hover h-9 px-4 gap-1.5 transition-all shadow-sm"
                          >
                            <Factory className="w-3.5 h-3.5" />
                            <span>Log Production ({formatIndianNumber(capTargetPieces, 0)} Pcs)</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* MODE 2: CALCULATE FROM ONE MATERIAL */}
            {capacityMode === 'INWARD_SIM' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5">
                  <div className="bg-surface rounded-xl border border-border p-5 shadow-sm space-y-4">
                    <div className="border-b border-border pb-3">
                      <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                        <Calculator className="w-5 h-5 text-brand" />
                        <span>Calculate From One Material</span>
                      </h3>
                      <p className="text-xs text-text-muted mt-0.5">
                        Example: &ldquo;If 100 bags of cement arrive, how many pieces will it make and what else is needed?&rdquo;
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-primary block">
                        1. Select Product
                      </label>
                      <select
                        value={simProductId}
                        onChange={(e) => handleSimProductChange(e.target.value)}
                        className="w-full h-11 px-3 text-sm rounded-lg border border-border bg-page text-text-primary font-medium focus:outline-none focus:ring-2 focus:ring-brand/40"
                      >
                        {yieldData?.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.grade}) {p.hasRecipe ? '✓' : '— No Recipe'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-primary block">
                        2. Select Material
                      </label>
                      <select
                        value={simMaterialId}
                        onChange={(e) => setSimMaterialId(e.target.value)}
                        className="w-full h-11 px-3 text-sm rounded-lg border border-border bg-page text-text-primary font-medium focus:outline-none focus:ring-2 focus:ring-brand/40"
                      >
                        {selectedSimProduct?.materialsBreakdown.map((m) => (
                          <option key={m.rawMaterialId} value={m.rawMaterialId}>
                            {m.materialName} ({m.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-primary flex items-center justify-between">
                        <span>3. Enter Quantity</span>
                        <span className="text-[11px] font-medium text-text-muted">
                          Unit: {simResult?.primaryMaterial?.unit || 'kg'}
                        </span>
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="1"
                        value={simQuantity}
                        onChange={(e) => setSimQuantity(e.target.value)}
                        placeholder="e.g. 5000"
                        className="w-full h-11 px-3 text-base font-bold font-mono rounded-lg border border-border bg-page text-text-primary focus:outline-none focus:ring-2 focus:ring-brand"
                      />

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {[
                          { label: '50 Bags (2,500)', val: '2500' },
                          { label: '100 Bags (5,000)', val: '5000' },
                          { label: '200 Bags (10 T)', val: '10000' },
                          { label: '400 Bags (20 T)', val: '20000' },
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() => setSimQuantity(preset.val)}
                            className={`text-xs px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                              simQuantity === preset.val
                                ? 'bg-brand text-white border-brand font-semibold'
                                : 'bg-page text-text-secondary border-border hover:bg-border/60'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      className="w-full h-11 text-sm font-bold bg-brand text-white hover:bg-brand-hover"
                      onClick={() => runSimulation(simProductId, simMaterialId, simQuantity)}
                      loading={simLoading}
                    >
                      <span>Calculate Pieces</span>
                    </Button>

                    {simError && (
                      <div className="p-3 rounded-lg bg-danger-bg text-danger border border-danger/30 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{simError}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7 space-y-5">
                  {simResult ? (
                    <div className="space-y-5">
                      <div className="bg-surface rounded-xl border-2 border-brand/30 p-5 shadow-sm">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <span className="text-xs font-bold uppercase text-brand">Estimated Output</span>
                            <h2 className="text-lg font-bold text-text-primary">
                              You can make {formatIndianNumber(simResult.expectedPieces, 0)} pieces of {simResult.product.name}
                            </h2>
                            <p className="text-xs text-text-muted">
                              Using {formatIndianNumber(simResult.primaryMaterial.inputQuantity, 0, true)}{' '}
                              {simResult.primaryMaterial.unit} of {simResult.primaryMaterial.name}
                            </p>
                          </div>

                          <div className="bg-brand/10 border border-brand/30 rounded-xl px-5 py-3 text-center shrink-0">
                            <span className="text-3xl font-black text-brand font-mono block">
                              {formatIndianNumber(simResult.expectedPieces, 0)}
                            </span>
                            <span className="text-xs font-bold text-text-primary">Pieces</span>
                          </div>
                        </div>

                        <div className="mt-4 pt-4 border-t border-border grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                          <div className="p-2 rounded-lg bg-page border border-border">
                            <div className="text-[11px] text-text-muted">Cost / Piece</div>
                            <div className="text-sm font-bold font-mono text-text-primary mt-0.5">
                              {formatCurrency(simResult.financials.costPerPiece)}
                            </div>
                          </div>
                          <div className="p-2 rounded-lg bg-page border border-border">
                            <div className="text-[11px] text-text-muted">Total Material Cost</div>
                            <div className="text-sm font-bold font-mono text-text-primary mt-0.5">
                              {formatCurrency(simResult.financials.totalBatchCost)}
                            </div>
                          </div>
                          <div className="p-2 rounded-lg bg-page border border-border">
                            <div className="text-[11px] text-text-muted">Est. Sale Value</div>
                            <div className="text-sm font-bold font-mono text-brand mt-0.5">
                              {formatCurrency(simResult.financials.estimatedRevenue)}
                            </div>
                          </div>
                          <div className="p-2 rounded-lg bg-page border border-border">
                            <div className="text-[11px] text-text-muted">Est. Margin</div>
                            <div className="text-sm font-bold font-mono text-success mt-0.5">
                              {formatCurrency(simResult.financials.grossMargin)}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="bg-surface rounded-xl border border-border p-5 shadow-sm space-y-3">
                        <h4 className="text-sm font-bold text-text-primary">
                          Other Materials Needed for {formatIndianNumber(simResult.expectedPieces, 0)} Pieces
                        </h4>
                        <div className="overflow-x-auto rounded-lg border border-border">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-border bg-page text-text-secondary font-semibold">
                                <th className="py-2.5 px-3">Material</th>
                                <th className="py-2.5 px-3 text-right">Needed</th>
                                <th className="py-2.5 px-3 text-right">In Stock</th>
                                <th className="py-2.5 px-3 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {simResult.companionMaterials.map((mat: any) => (
                                <tr key={mat.rawMaterialId} className="hover:bg-page/50">
                                  <td className="py-2.5 px-3 font-semibold text-text-primary">
                                    {mat.materialName}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-brand">
                                    {formatIndianNumber(mat.requiredTotalQty, 1, true)} {mat.unit}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono text-text-secondary">
                                    {formatIndianNumber(mat.currentStock, 1, true)} {mat.unit}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    {mat.stockShortage > 0 ? (
                                      <span className="text-danger font-semibold">
                                        Short {formatIndianNumber(mat.stockShortage, 1, true)} {mat.unit}
                                      </span>
                                    ) : (
                                      <span className="text-success font-semibold">In Stock ✓</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-surface rounded-xl border border-dashed border-border p-12 text-center text-text-muted space-y-2">
                      <Calculator className="w-10 h-10 mx-auto text-brand opacity-40" />
                      <h3 className="text-sm font-bold text-text-primary">Select Product &amp; Material</h3>
                      <p className="text-xs max-w-sm mx-auto">
                        Pick a product with a recipe and enter a material quantity on the left to see how many pieces it can make.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: INCOMING TRUCKS & EXPECTED PIECES                                  */}
        {/* ========================================================================= */}
        {activeTab === 'INWARD_LOG' && (
          <div className="space-y-5">
            {/* 4 Real Dynamic KPI Cards (No hardcoded numbers!) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <KpiCard
                title={lang === 'hi' ? 'गाड़ियां दर्ज' : 'Truck Deliveries'}
                value={formatIndianNumber(filteredInwardBatches.length, 0)}
                unit={lang === 'hi' ? 'गाड़ी' : 'Loads'}
                subtext={`In ${activePeriodLabel}`}
                icon={<Truck className="w-4 h-4 text-brand" />}
              />
              <KpiCard
                title={lang === 'hi' ? 'सीमेंट आवक' : 'Cement Received'}
                value={formatIndianNumber(inwardStats.cementQty, 1, true)}
                unit={inwardStats.cementUnit}
                subtext="From listed deliveries"
                icon={<Package className="w-4 h-4 text-blue-600" />}
              />
              <KpiCard
                title={lang === 'hi' ? 'रेत व गिट्टी आवक' : 'Sand & Aggregate'}
                value={formatIndianNumber(inwardStats.aggQty, 1, true)}
                unit={inwardStats.aggUnit}
                subtext="Dust, sand & gitti"
                icon={<Boxes className="w-4 h-4 text-amber-600" />}
              />
              <KpiCard
                title={lang === 'hi' ? 'कुल आवक बिल' : 'Total Inward Value'}
                value={formatCurrency(inwardStats.totalValue, 0)}
                subtext="Total purchase value"
                icon={<Factory className="w-4 h-4 text-emerald-600" />}
              />
            </div>

            {/* Inward Deliveries Table Card */}
            <div className="bg-surface rounded-xl border border-border p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-border pb-3">
                <div>
                  <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                    <Truck className="w-5 h-5 text-brand" />
                    <span>{lang === 'hi' ? 'गाड़ी आवक चालान व संभावित पीस' : 'Truck Deliveries & Possible Pieces'}</span>
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    Shows how many pieces each truck delivery can make if used for one product. Click <strong>Check Stock</strong> on any row to see if companion materials are available.
                  </p>
                </div>
                <Link href="/factory/material-entry" className="shrink-0">
                  <Button variant="outline" size="sm" className="gap-1.5 text-xs h-9">
                    <span>{lang === 'hi' ? 'पूरा आवक रजिस्टर' : 'Inward Register'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>

              {/* Search & Material Filter */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inwardSearchQuery}
                    onChange={(e) => setInwardSearchQuery(e.target.value)}
                    placeholder={lang === 'hi' ? 'गाड़ी नंबर, चालान या माल खोजें...' : 'Search vehicle, challan, or material...'}
                    className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-border bg-page text-text-primary placeholder:text-text-muted focus:outline-none focus:border-brand"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
                  {[
                    { id: 'ALL', label: 'All' },
                    { id: 'CEMENT', label: 'Cement' },
                    { id: 'SAND', label: 'Sand / Dust' },
                    { id: 'AGGREGATE', label: 'Aggregate' },
                    { id: 'CHEMICAL', label: 'Chemical' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInwardMaterialFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors cursor-pointer border ${
                        inwardMaterialFilter === f.id
                          ? 'bg-brand text-white border-brand font-semibold'
                          : 'bg-page text-text-secondary border-border hover:bg-surface'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {!yieldData || filteredInwardBatches.length === 0 ? (
                <div className="p-10 text-center text-text-muted space-y-2">
                  <Truck className="w-9 h-9 mx-auto opacity-40" />
                  <p className="text-sm font-semibold text-text-primary">No truck deliveries found</p>
                  <p className="text-xs">Try changing the search or time period filter.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-page text-text-secondary font-semibold">
                        <th className="py-3 px-3.5 pl-4">Date &amp; Challan</th>
                        <th className="py-3 px-3.5">Supplier &amp; Vehicle</th>
                        <th className="py-3 px-3.5">Material &amp; Qty</th>
                        <th className="py-3 px-3.5">Rate &amp; Amount</th>
                        <th className="py-3 px-3.5 text-brand font-bold">Possible Pieces (If Used For 1 Product)</th>
                        <th className="py-3 px-3.5 pr-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredInwardBatches.map((batch) => {
                        const isExpanded = expandedInwardRowId === batch.id;
                        const activeProdIdx = activeCompanionProductIdx[batch.id] || 0;
                        const currentProd = batch.applicableProducts[activeProdIdx] || batch.applicableProducts[0];

                        return (
                          <React.Fragment key={batch.id}>
                            <tr className={`hover:bg-page/50 ${isExpanded ? 'bg-page/60' : ''}`}>
                              <td className="py-3.5 px-3.5 pl-4 align-top">
                                <div className="font-semibold text-text-primary">{formatDate(batch.entryDate)}</div>
                                {batch.challanNo && (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-brand-subtle text-brand border border-brand/20 font-mono font-semibold text-[10px]">
                                    #{batch.challanNo}
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-3.5 align-top">
                                <div className="font-semibold text-text-primary flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 text-brand shrink-0" />
                                  <span>{batch.supplierName && batch.supplierName !== '—' ? batch.supplierName : 'Direct / Unspecified'}</span>
                                </div>
                                {batch.vehicleNumber && (
                                  <div className="mt-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-page text-text-primary font-mono text-[11px] border border-border">
                                      <Truck className="w-3 h-3 text-text-muted" />
                                      <span>{batch.vehicleNumber}</span>
                                    </span>
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-3.5 align-top">
                                <div className="font-bold text-text-primary">{batch.materialName}</div>
                                <div className="font-mono font-bold text-brand mt-0.5">
                                  {formatIndianNumber(batch.quantity, 1, true)} {batch.unit}
                                </div>
                              </td>

                              <td className="py-3.5 px-3.5 font-mono align-top">
                                <div className="text-text-secondary">
                                  {formatCurrency(batch.rate)}/{batch.unit}
                                </div>
                                <div className="font-bold text-text-primary mt-0.5">
                                  {formatCurrency(batch.quantity * batch.rate)}
                                </div>
                              </td>

                              <td className="py-3.5 px-3.5 align-top">
                                {batch.applicableProducts.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5 max-w-lg">
                                    {batch.applicableProducts.map((ap) => (
                                      <div
                                        key={ap.productId}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-page text-xs"
                                      >
                                        <span className="font-medium text-text-primary">{ap.productName}:</span>
                                        <strong className="font-mono text-brand">
                                          {formatIndianNumber(ap.expectedPieces, 0)} Pcs
                                        </strong>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-text-muted italic">No recipe linked to this material</span>
                                )}
                              </td>

                              <td className="py-3.5 px-3.5 pr-4 text-right align-top whitespace-nowrap">
                                {batch.applicableProducts.length > 0 && (
                                  <Button
                                    variant={isExpanded ? 'primary' : 'outline'}
                                    size="sm"
                                    onClick={() => setExpandedInwardRowId(isExpanded ? null : batch.id)}
                                    className="text-xs h-8 gap-1 font-semibold"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{isExpanded ? 'Hide' : 'Check Stock'}</span>
                                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </Button>
                                )}
                              </td>
                            </tr>

                            {isExpanded && batch.applicableProducts.length > 0 && currentProd && (
                              <tr className="bg-page/70 border-b border-border">
                                <td colSpan={6} className="p-4 sm:p-5">
                                  <div className="bg-surface rounded-xl border border-border p-4 shadow-xs space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                                      <div>
                                        <h4 className="text-xs sm:text-sm font-bold text-text-primary">
                                          Companion Materials Check for {currentProd.productName}
                                        </h4>
                                        <p className="text-xs text-text-muted mt-0.5">
                                          To make {formatIndianNumber(currentProd.expectedPieces, 0)} pcs from this {formatIndianNumber(batch.quantity, 1, true)} {batch.unit} {batch.materialName} delivery:
                                        </p>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {batch.applicableProducts.map((ap, idx) => (
                                          <button
                                            key={ap.productId}
                                            type="button"
                                            onClick={() =>
                                              setActiveCompanionProductIdx((prev) => ({
                                                ...prev,
                                                [batch.id]: idx,
                                              }))
                                            }
                                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                              activeProdIdx === idx
                                                ? 'bg-brand text-white'
                                                : 'bg-page text-text-secondary border border-border'
                                            }`}
                                          >
                                            {ap.productName}
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    <div className="overflow-x-auto rounded-lg border border-border">
                                      <table className="w-full text-left text-xs">
                                        <thead>
                                          <tr className="border-b border-border bg-page text-text-secondary font-semibold">
                                            <th className="py-2 px-3">Material</th>
                                            <th className="py-2 px-3 text-right">Needed</th>
                                            <th className="py-2 px-3 text-right">In Stock</th>
                                            <th className="py-2 px-3 text-right">Availability</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                          {currentProd.companionNeeds?.map((cn) => (
                                            <tr key={cn.rawMaterialId} className="hover:bg-page/50">
                                              <td className="py-2 px-3 font-semibold text-text-primary">
                                                {cn.materialName}
                                              </td>
                                              <td className="py-2 px-3 text-right font-mono font-bold text-brand">
                                                {formatIndianNumber(cn.requiredQty, 1, true)} {cn.unit}
                                              </td>
                                              <td className="py-2 px-3 text-right font-mono text-text-secondary">
                                                {formatIndianNumber(cn.currentStock, 1, true)} {cn.unit}
                                              </td>
                                              <td className="py-2 px-3 text-right">
                                                {cn.isShortage ? (
                                                  <span className="text-danger font-semibold">
                                                    Short: {formatIndianNumber(cn.shortageQty, 1, true)} {cn.unit}
                                                  </span>
                                                ) : (
                                                  <span className="text-success font-semibold">Available ✓</span>
                                                )}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        <PartyManageModal
          isOpen={showSupplierModal}
          onClose={() => setShowSupplierModal(false)}
          type="SUPPLIER"
          onPartyCreated={() => fetchSuppliers()}
          onPartyUpdated={() => fetchSuppliers()}
          onPartyDeleted={() => fetchSuppliers()}
        />
      </div>
    </AppShell>
  );
}
