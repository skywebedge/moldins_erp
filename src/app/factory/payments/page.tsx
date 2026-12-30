'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { KpiCard } from '../../../components/ui/KpiCard';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { BankStatementFilter, StatementPeriod, PaymentModeFilter } from '../../../components/ui/BankStatementFilter';
import { InvoicePdfModal, InvoiceModalData } from '../../../components/ui/InvoicePdfModal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Modal } from '../../../components/ui/Modal';
import { formatCurrency, formatDate, formatIndianNumber } from '../../../lib/formatters';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/LanguageContext';
import { useFirm } from '../../../context/FirmContext';
import {
  Banknote,
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  Plus,
  Download,
  Printer,
  RefreshCw,
  AlertTriangle,
  ReceiptIndianRupee,
  CheckCircle2,
  Users,
  Building2,
  FileText,
  Wrench,
  Zap,
  CalendarDays,
  Home,
  Edit2,
  Trash2,
  BookOpen,
  Truck,
} from 'lucide-react';

export type PaymentCategory =
  | 'CLIENT_PAYMENT'
  | 'SUPPLIER_PAYMENT'
  | 'CONTRACTOR_WAGES'
  | 'LOADING_UNLOADING'
  | 'MAINTENANCE_REPAIR'
  | 'FACTORY_RENT'
  | 'ATTENDANCE'
  | 'ELECTRICITY'
  | 'PETTY_CASH'
  | 'RENTAL';

export type PaymentMode = 'BANK' | 'CASH' | 'UPI' | 'RTGS' | 'NEFT' | 'CREDIT' | 'CHEQUE';

interface PaymentTransaction {
  id: string;
  date: string;
  partyName: string;
  type: 'INWARD_RECEIPT' | 'OUTWARD_PAYMENT' | 'ADVANCE_GIVEN' | 'ADVANCE_RECEIVED';
  category: PaymentCategory;
  amount: number;
  paymentMode: PaymentMode;
  referenceNo?: string;
  quotationRef?: string;
  orderRef?: string;
  rateExFactory?: number;
  transportCharges?: number;
  gstAmount?: number;
  remarks?: string;
  status: 'COMPLETED' | 'PENDING' | 'CLEARED';
  sourceModule?:
    | 'FACTORY_RENTAL'
    | 'MAINTENANCE'
    | 'ATTENDANCE'
    | 'ELECTRICITY'
    | 'PURCHASE_BILL'
    | 'SUB_CONTRACTOR'
    | 'DELIVERY_CHALLAN';
}

interface LedgerRow {
  id: string;
  date: string;
  particulars: string;
  subText?: string;
  rateQty?: string;
  refNo?: string;
  source: string;
  debit: number;
  credit: number;
  balance: number;
  drCr: 'Dr' | 'Cr';
}

interface LedgerAccount {
  key: string;
  partyId?: string;
  partyName: string;
  nameHindi?: string | null;
  partyType: string;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  drCr: 'Dr' | 'Cr';
  lastDate: string;
  entries: LedgerRow[];
}

export default function FactoryPaymentsPage() {
  const { lang, t } = useLanguage();
  const { user } = useAuth();
  const { firm } = useFirm();

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const [activeTab, setActiveTab] = useState<
    | 'LEDGERS'
    | 'ALL'
    | 'MAINTENANCE_REPAIR'
    | 'FACTORY_RENT'
    | 'ATTENDANCE'
    | 'ELECTRICITY'
    | 'CLIENTS'
    | 'SUPPLIERS'
    | 'CONTRACTORS'
    | 'LOADING_UNLOADING'
    | 'ADVANCES'
  >('LEDGERS');
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [moduleTransactions, setModuleTransactions] = useState<PaymentTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [ledgers, setLedgers] = useState<LedgerAccount[]>([]);
  const [ledgersLoading, setLedgersLoading] = useState(true);
  const [selectedLedgerKey, setSelectedLedgerKey] = useState<string>('');
  const [selectedLuPartyKey, setSelectedLuPartyKey] = useState<string>('');

  // Invoice / Receipt PDF Modal
  const [pdfData, setPdfData] = useState<InvoiceModalData | null>(null);
  const [showPdf, setShowPdf] = useState(false);

  // Delete Confirmation State
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteLedgerRow, setDeleteLedgerRow] = useState<LedgerRow | null>(null);

  const getLedgerDeleteEndpoint = (row: LedgerRow): string | null => {
    if (row.id.startsWith('tx-')) return `/api/payments/${row.id.slice(3)}`;
    if (row.id.startsWith('exp-')) return `/api/daily-expenses/${row.id.slice(4)}`;
    if (row.id.startsWith('cg-')) return `/api/daily-expenses/cash-given/${row.id.slice(3)}`;
    if (row.id.startsWith('sub-work-')) return `/api/sub-contractors/${row.id.slice(9)}`;
    if (row.id.startsWith('sub-paid-')) return `/api/sub-contractors/${row.id.slice(9)}`;
    return null;
  };

  // Edit Payment Modal State
  const [editingTx, setEditingTx] = useState<PaymentTransaction | null>(null);

  const handleDeletePayment = async () => {
    if (!deleteId) return;
    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/payments/${deleteId}`, { method: 'DELETE', credentials: 'include', headers });
      const json = await res.json();
      if (res.ok && json.success) {
        setTransactions((prev) => prev.filter((tx) => tx.id !== deleteId));
        fetchLedgers();
      } else {
        setErrorMsg(json.message || 'Failed to delete payment');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete payment');
    } finally {
      setDeleteId(null);
    }
  };

  const handleDeleteLedgerRow = async () => {
    if (!deleteLedgerRow) return;
    const endpoint = getLedgerDeleteEndpoint(deleteLedgerRow);
    if (!endpoint) {
      setDeleteLedgerRow(null);
      return;
    }
    try {
      const headers = getAuthHeaders();
      const res = await fetch(endpoint, { method: 'DELETE', credentials: 'include', headers });
      const json = await res.json();
      if (res.ok && json.success) {
        await Promise.all([fetchTransactions(), fetchLedgers()]);
      } else {
        setErrorMsg(json.message || json.error || 'Failed to delete ledger entry');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete ledger entry');
    } finally {
      setDeleteLedgerRow(null);
    }
  };

  const handleSaveEditedTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || !editingTx.partyName.trim() || !editingTx.amount || editingTx.amount <= 0) return;
    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/payments/${editingTx.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify(editingTx),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTransactions((prev) => prev.map((tx) => (tx.id === editingTx.id ? json.data : tx)));
        setEditingTx(null);
      } else {
        setErrorMsg(json.message || 'Failed to update payment');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update payment');
    }
  };

  // Bank Statement Filter
  const [filterPeriod, setFilterPeriod] = useState<StatementPeriod>('ALL');
  const [filterFromDate, setFilterFromDate] = useState<string | undefined>();
  const [filterToDate, setFilterToDate] = useState<string | undefined>();
  const [filterSearch, setFilterSearch] = useState('');
  const [filterPaymentMode, setFilterPaymentMode] = useState<PaymentModeFilter>('ALL');
  const [partiesDue, setPartiesDue] = useState<number>(0);

  // Fetch Live Parties Due Balance
  const fetchPartiesDue = useCallback(async () => {
    try {
      const headers = getAuthHeaders();
      const res = await fetch('/api/parties?limit=500', { credentials: 'include', headers, cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          const totalDue = json.data.reduce(
            (sum: number, p: any) => sum + Math.max(0, Number(p.currentBalance || 0)),
            0
          );
          setPartiesDue(totalDue);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchPartiesDue();
  }, [fetchPartiesDue]);

  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');

      const headers = getAuthHeaders();
      const safeJson = async (p: Promise<Response | null>) => {
        try {
          const r = await p;
          if (!r || !r.ok) return null;
          return await r.json();
        } catch {
          return null;
        }
      };

      const [
        res,
        rentalsJson,
        maintenanceJson,
        attendanceJson,
        electricityJson,
        purchaseBillsJson,
        contractorsJson,
        challansJson,
      ] = await Promise.all([
        fetch('/api/payments?limit=200', { credentials: 'include', headers, cache: 'no-store' }),
        safeJson(fetch('/api/rentals?limit=200', { credentials: 'include', headers, cache: 'no-store' })),
        safeJson(fetch('/api/maintenance?limit=200', { credentials: 'include', headers, cache: 'no-store' })),
        safeJson(fetch('/api/attendance?limit=200', { credentials: 'include', headers, cache: 'no-store' })),
        safeJson(fetch('/api/breakage-electricity/electricity?limit=200', { credentials: 'include', headers, cache: 'no-store' })),
        safeJson(fetch('/api/purchase-bills?limit=200', { credentials: 'include', headers, cache: 'no-store' })),
        safeJson(fetch('/api/sub-contractors?limit=200', { credentials: 'include', headers, cache: 'no-store' })),
        safeJson(fetch('/api/challans?limit=200', { credentials: 'include', headers, cache: 'no-store' })),
      ]);

      const json = await res.json();
      if (res.ok && json.success) {
        setTransactions(Array.isArray(json.data) ? json.data : []);
      } else {
        setErrorMsg(json.message || 'Error loading payment records');
      }

      const normMode = (m?: string | null): PaymentMode => {
        const up = String(m || 'CASH').toUpperCase();
        if (up === 'ONLINE') return 'BANK';
        if (['BANK', 'CASH', 'UPI', 'RTGS', 'NEFT', 'CREDIT', 'CHEQUE'].includes(up)) {
          return up as PaymentMode;
        }
        return 'CASH';
      };

      const synced: PaymentTransaction[] = [];

      // 1. Factory Rentals -> FACTORY_RENT
      if (rentalsJson?.success && Array.isArray(rentalsJson.data)) {
        for (const r of rentalsJson.data) {
          const amt = Number(r.totalAmount || 0);
          if (amt <= 0) continue;
          synced.push({
            id: `rental-${r.id}`,
            date: String(r.rentalDate || r.fromDate || '').split('T')[0],
            partyName: r.itemRented || 'Factory Rental',
            type: 'OUTWARD_PAYMENT',
            category: 'FACTORY_RENT',
            amount: amt,
            paymentMode: normMode(r.paymentMode),
            referenceNo:
              r.fromDate && r.toDate
                ? `${String(r.fromDate).split('T')[0]} → ${String(r.toDate).split('T')[0]}`
                : undefined,
            remarks: r.remarks || `${r.totalDays || 1} days @ ₹${r.ratePerDay || 0}/day`,
            status: 'COMPLETED',
            sourceModule: 'FACTORY_RENTAL',
          });
        }
      }

      // 2. Maintenance & Repair -> MAINTENANCE_REPAIR
      if (maintenanceJson?.success && Array.isArray(maintenanceJson.data)) {
        for (const m of maintenanceJson.data) {
          const amt = Number(m.totalAmount || 0);
          if (amt <= 0) continue;
          synced.push({
            id: `maint-${m.id}`,
            date: String(m.maintenanceDate || '').split('T')[0],
            partyName: m.technicianName || m.itemMachine || 'Maintenance & Repair',
            type: 'OUTWARD_PAYMENT',
            category: 'MAINTENANCE_REPAIR',
            amount: amt,
            paymentMode: normMode(m.paymentMode),
            referenceNo: m.itemMachine || undefined,
            remarks: m.workDone || m.remarks || m.materialUsed || undefined,
            status: 'COMPLETED',
            sourceModule: 'MAINTENANCE',
          });
        }
      }

      // 3. Attendance -> ATTENDANCE (paidAmount > 0)
      if (attendanceJson?.success && Array.isArray(attendanceJson.data)) {
        for (const a of attendanceJson.data) {
          const amt = Number(a.paidAmount || 0);
          if (amt <= 0) continue;
          synced.push({
            id: `att-${a.id}`,
            date: String(a.date || '').split('T')[0],
            partyName: a.staff?.name || 'Staff Attendance',
            type: 'OUTWARD_PAYMENT',
            category: 'ATTENDANCE',
            amount: amt,
            paymentMode: normMode(a.paymentMode),
            referenceNo: a.staff?.role || a.status || undefined,
            remarks: `Attendance (${a.status || 'PRESENT'})`,
            status: 'COMPLETED',
            sourceModule: 'ATTENDANCE',
          });
        }
      }

      // 4. Electricity -> ELECTRICITY (billExpense > 0)
      if (electricityJson?.success && Array.isArray(electricityJson.data)) {
        for (const el of electricityJson.data) {
          const amt = Number(el.billExpense || 0);
          if (amt <= 0) continue;
          synced.push({
            id: `elec-${el.id}`,
            date: String(el.readingDate || '').split('T')[0],
            partyName: el.meterNumber ? `Electricity Meter (${el.meterNumber})` : 'Electricity Bill',
            type: 'OUTWARD_PAYMENT',
            category: 'ELECTRICITY',
            amount: amt,
            paymentMode: 'BANK',
            referenceNo: el.meterNumber || undefined,
            remarks: `Units: ${Number(el.unitsConsumed || 0)}`,
            status: 'COMPLETED',
            sourceModule: 'ELECTRICITY',
          });
        }
      }

      // 5. Purchase Bills -> SUPPLIERS (non-credit bills with totalAmount > 0)
      if (purchaseBillsJson?.success && Array.isArray(purchaseBillsJson.data)) {
        for (const pb of purchaseBillsJson.data) {
          const amt = Number(pb.totalAmount || 0);
          if (amt <= 0 || String(pb.paymentMode || '').toUpperCase() === 'CREDIT') continue;
          synced.push({
            id: `pb-${pb.id}`,
            date: String(pb.billDate || '').split('T')[0],
            partyName: pb.partyName || 'Supplier Purchase',
            type: 'OUTWARD_PAYMENT',
            category: 'SUPPLIER_PAYMENT',
            amount: amt,
            paymentMode: normMode(pb.paymentMode),
            referenceNo: pb.billNumber || undefined,
            remarks: pb.remarks || 'Purchase Bill',
            status: 'COMPLETED',
            sourceModule: 'PURCHASE_BILL',
          });
        }
      }

      // 6. Sub-Contractor Wages & Loading/Unloading -> CONTRACTORS / LOADING_UNLOADING
      const seenChallanLegs = new Set<string>();
      if (contractorsJson?.success && Array.isArray(contractorsJson.data)) {
        for (const sc of contractorsJson.data) {
          const txt = `${sc.itemWork || ''} ${sc.remarks || ''}`.toLowerCase();
          const hasExplicitLoadUnload = /loading|unloading|bharaai|bhari|khali|लोडिंग|अनलोडिंग|भराई|खाली/.test(txt);
          const isMaalBanai = /maal\s*banai|production|paver\s*making|माल\s*बनाई/.test(txt);
          const isLoadUnload =
            typeof sc.id === 'string' && sc.id.startsWith('dc_')
              ? true
              : sc.workCategory === 'LOADING_UNLOADING' && (!isMaalBanai || hasExplicitLoadUnload);
          const paidAmt = Number(sc.paidAmount || 0);
          const workAmt = Number(sc.workAmount || 0);
          const amt = isLoadUnload ? (paidAmt > 0 ? paidAmt : workAmt) : paidAmt;
          if (amt <= 0) continue;
          if (typeof sc.id === 'string' && sc.id.startsWith('dc_')) {
            seenChallanLegs.add(sc.id);
          }
          synced.push({
            id: `sc-${sc.id}`,
            date: String(sc.date || '').split('T')[0],
            partyName: sc.subContractor?.name || (isLoadUnload ? 'Loading / Unloading' : 'Sub-Contractor'),
            type: 'OUTWARD_PAYMENT',
            category: isLoadUnload ? 'LOADING_UNLOADING' : 'CONTRACTOR_WAGES',
            amount: amt,
            paymentMode: paidAmt > 0 ? normMode(sc.paymentMode) : 'CREDIT',
            referenceNo: sc.itemWork || undefined,
            remarks: sc.remarks || sc.itemWork || undefined,
            status: paidAmt > 0 ? 'COMPLETED' : 'PENDING',
            sourceModule: 'SUB_CONTRACTOR',
          });
        }
      }

      // 7. Delivery Challan Loading & Unloading (not already linked to a Sub-Contractor)
      if (challansJson?.success && Array.isArray(challansJson.data)) {
        for (const dc of challansJson.data) {
          const legs = [
            { key: `dc_${dc.id}_loading`, label: 'Loading Charges', amt: Number(dc.loadingCharges || 0) },
            { key: `dc_${dc.id}_unloading`, label: 'Unloading Charges', amt: Number(dc.unloadingCharges || 0) },
          ];
          for (const leg of legs) {
            if (leg.amt <= 0 || seenChallanLegs.has(leg.key)) continue;
            synced.push({
              id: `dc-lu-${leg.key}`,
              date: String(dc.date || '').split('T')[0],
              partyName: dc.siteSupervisorName || dc.party?.name || leg.label,
              type: 'OUTWARD_PAYMENT',
              category: 'LOADING_UNLOADING',
              amount: leg.amt,
              paymentMode: 'CREDIT',
              referenceNo: dc.challanNo || undefined,
              remarks: `${leg.label} — ${dc.challanNo || 'Delivery Challan'}`,
              status: 'PENDING',
              sourceModule: 'DELIVERY_CHALLAN',
            });
          }
        }
      }

      setModuleTransactions(synced);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error loading payment records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const fetchLedgers = useCallback(async () => {
    try {
      setLedgersLoading(true);
      const headers = getAuthHeaders();
      const params = new URLSearchParams();
      if (filterFromDate) params.set('fromDate', filterFromDate);
      if (filterToDate) params.set('toDate', filterToDate);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/payments/ledgers${qs}`, { credentials: 'include', headers, cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.data)) {
        setLedgers(json.data);
        setSelectedLedgerKey((prev) =>
          prev && json.data.some((a: LedgerAccount) => a.key === prev)
            ? prev
            : json.data[0]?.key || ''
        );
      } else if (!res.ok) {
        setErrorMsg(json?.message || json?.error || 'Failed to load party ledgers');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load party ledgers');
    } finally {
      setLedgersLoading(false);
    }
  }, [filterFromDate, filterToDate]);

  useEffect(() => {
    fetchLedgers();
  }, [fetchLedgers]);

  const effectiveLedgers = useMemo(() => {
    if (ledgers.length > 0) return ledgers;
    const combined = [...transactions, ...moduleTransactions];
    if (combined.length === 0) return [];

    const map = new Map<string, LedgerAccount>();
    for (const tx of combined) {
      const name = String(tx.partyName || 'General Account').trim() || 'General Account';
      const key = `tx:${name.toLowerCase()}`;
      let acc = map.get(key);
      if (!acc) {
        acc = {
          key,
          partyName: name,
          partyType: tx.category || 'ACCOUNT',
          totalDebit: 0,
          totalCredit: 0,
          closingBalance: 0,
          drCr: 'Dr',
          lastDate: tx.date || '',
          entries: [],
        };
        map.set(key, acc);
      }
      const isReceipt = tx.type === 'INWARD_RECEIPT' || tx.type === 'ADVANCE_RECEIVED';
      const debit = isReceipt ? 0 : Number(tx.amount || 0);
      const credit = isReceipt ? Number(tx.amount || 0) : 0;
      acc.totalDebit += debit;
      acc.totalCredit += credit;
      acc.entries.push({
        id: tx.id,
        date: tx.date,
        particulars: tx.remarks || tx.category.replace(/_/g, ' '),
        subText: `${tx.paymentMode}${tx.referenceNo ? ` • Ref: ${tx.referenceNo}` : ''}`,
        refNo: tx.referenceNo,
        source: (tx.sourceModule as any) || 'PAYMENT',
        debit,
        credit,
        balance: 0,
        drCr: 'Dr',
      });
    }

    return Array.from(map.values()).map((acc) => {
      acc.entries.sort((a, b) => a.date.localeCompare(b.date));
      let running = 0;
      acc.entries = acc.entries.map((e) => {
        running += e.debit - e.credit;
        return { ...e, balance: Math.abs(running), drCr: running >= 0 ? 'Dr' : 'Cr' };
      });
      const last = acc.entries[acc.entries.length - 1];
      return {
        ...acc,
        closingBalance: last ? last.balance : 0,
        drCr: last ? last.drCr : 'Dr',
        lastDate: last ? last.date : acc.lastDate,
      };
    });
  }, [ledgers, transactions, moduleTransactions]);

  const filteredLedgers = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    if (!q) return effectiveLedgers;
    return effectiveLedgers.filter(
      (a) =>
        a.partyName.toLowerCase().includes(q) ||
        (a.nameHindi && a.nameHindi.toLowerCase().includes(q)) ||
        (a.phone && a.phone.toLowerCase().includes(q)) ||
        (a.gstin && a.gstin.toLowerCase().includes(q)) ||
        a.entries.some((e) => e.particulars.toLowerCase().includes(q) || (e.refNo && e.refNo.toLowerCase().includes(q)))
    );
  }, [effectiveLedgers, filterSearch]);

  const activeLedger = useMemo(
    () =>
      filteredLedgers.find((a) => a.key === selectedLedgerKey) ||
      filteredLedgers[0] ||
      null,
    [filteredLedgers, selectedLedgerKey]
  );

  // Filtered transactions based on Bank Statement Filter & Tabs
  const filteredTransactions = useMemo(() => {
    const sourceList = [...transactions, ...moduleTransactions].sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    return sourceList.filter((t) => {
      // Tab filter
      if (activeTab === 'MAINTENANCE_REPAIR' && t.category !== 'MAINTENANCE_REPAIR') return false;
      if (activeTab === 'FACTORY_RENT' && t.category !== 'FACTORY_RENT' && t.category !== 'RENTAL') return false;
      if (activeTab === 'ATTENDANCE' && t.category !== 'ATTENDANCE') return false;
      if (activeTab === 'ELECTRICITY' && t.category !== 'ELECTRICITY') return false;
      if (activeTab === 'CLIENTS' && t.category !== 'CLIENT_PAYMENT') return false;
      if (activeTab === 'SUPPLIERS' && t.category !== 'SUPPLIER_PAYMENT') return false;
      if (activeTab === 'CONTRACTORS' && t.category !== 'CONTRACTOR_WAGES') return false;
      if (activeTab === 'LOADING_UNLOADING' && t.category !== 'LOADING_UNLOADING') return false;
      if (activeTab === 'ADVANCES' && !['ADVANCE_GIVEN', 'ADVANCE_RECEIVED'].includes(t.type)) return false;

      // Search filter
      if (filterSearch) {
        const q = filterSearch.toLowerCase();
        const matches =
          t.partyName.toLowerCase().includes(q) ||
          (t.referenceNo && t.referenceNo.toLowerCase().includes(q)) ||
          (t.remarks && t.remarks.toLowerCase().includes(q)) ||
          (t.quotationRef && t.quotationRef.toLowerCase().includes(q));
        if (!matches) return false;
      }

      // Payment Mode filter
      if (filterPaymentMode !== 'ALL' && t.paymentMode !== filterPaymentMode) {
        return false;
      }

      // Date range filter
      if (filterFromDate && t.date < filterFromDate) return false;
      if (filterToDate && t.date > filterToDate) return false;

      return true;
    });
  }, [transactions, moduleTransactions, activeTab, filterSearch, filterPaymentMode, filterFromDate, filterToDate]);

  // Party-grouped Loading & Unloading Ledgers (so each party appears once, with all its entries inside)
  const loadingUnloadingLedgers = useMemo(() => {
    if (activeTab !== 'LOADING_UNLOADING') return [];
    const map = new Map<
      string,
      {
        key: string;
        partyName: string;
        totalLoading: number;
        totalUnloading: number;
        totalAmount: number;
        paidAmount: number;
        pendingAmount: number;
        entries: PaymentTransaction[];
      }
    >();

    for (const tx of filteredTransactions) {
      const display = (tx.partyName || 'Unknown').trim();
      const key =
        display
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
          .replace(/([a-z])\1+/g, '$1')
          .replace(/oo/g, 'u')
          .replace(/ee/g, 'i') || display.toLowerCase().replace(/\s+/g, ' ');
      if (!map.has(key)) {
        map.set(key, {
          key,
          partyName: display,
          totalLoading: 0,
          totalUnloading: 0,
          totalAmount: 0,
          paidAmount: 0,
          pendingAmount: 0,
          entries: [],
        });
      }
      const grp = map.get(key)!;
      const amt = Number(tx.amount || 0);
      const label = `${tx.remarks || ''} ${tx.referenceNo || ''}`.toLowerCase();
      if (label.includes('unloading') || label.includes('khali') || label.includes('खाली')) {
        grp.totalUnloading += amt;
      } else if (label.includes('loading') || label.includes('bharaai') || label.includes('bhari') || label.includes('भराई')) {
        grp.totalLoading += amt;
      }
      grp.totalAmount += amt;
      if (tx.paymentMode === 'CREDIT' || tx.status === 'PENDING') {
        grp.pendingAmount += amt;
      } else {
        grp.paidAmount += amt;
      }
      grp.entries.push(tx);
    }

    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [activeTab, filteredTransactions]);

  const activeLuLedger = useMemo(() => {
    if (loadingUnloadingLedgers.length === 0) return null;
    return loadingUnloadingLedgers.find((l) => l.key === selectedLuPartyKey) || loadingUnloadingLedgers[0];
  }, [loadingUnloadingLedgers, selectedLuPartyKey]);

  // Open Printable Payment Receipt PDF / Voucher with Firm Details
  const handleOpenReceiptPdf = (item: PaymentTransaction) => {
    setPdfData({
      title: item.type === 'INWARD_RECEIPT' || item.type === 'ADVANCE_RECEIVED' ? 'OFFICIAL PAYMENT RECEIPT' : 'PAYMENT VOUCHER',
      docNumber: item.id,
      date: item.date,
      paymentMode: item.paymentMode,
      partyName: item.partyName,
      billFrom: {
        name: firm.name,
        gstin: firm.gstin,
        address: firm.address,
        phone: firm.phone,
        email: firm.email,
      },
      billTo: {
        name: item.partyName,
      },
      items: [
        {
          name: item.remarks || `${item.category.replace(/_/g, ' ')} Settlement`,
          quantity: 1,
          unit: 'Entry',
          rate: item.amount,
          amount: item.amount,
        },
      ],
      subtotal: item.rateExFactory || item.amount,
      transportCharges: item.transportCharges || 0,
      gstAmount: item.gstAmount || 0,
      grandTotal: item.amount,
      notes: `Payment recorded via ${item.paymentMode}. Ref: ${item.referenceNo || 'Direct Settlement'}. Firm: ${firm.name}.`,
    });
    setShowPdf(true);
  };

  // Monthly Wise KPIs calculation
  const totalReceived = transactions
    .filter((t) => t.type === 'INWARD_RECEIPT' || t.type === 'ADVANCE_RECEIVED')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalPaid = transactions
    .filter((t) => t.type === 'OUTWARD_PAYMENT' || t.type === 'ADVANCE_GIVEN')
    .reduce((sum, t) => sum + t.amount, 0);

  const netBalanceLeft = totalReceived - totalPaid;

  const totalAdvances = transactions
    .filter((t) => t.type === 'ADVANCE_GIVEN' || t.type === 'ADVANCE_RECEIVED')
    .reduce((sum, t) => sum + t.amount, 0);

  // Columns definition
  const columns: Column<PaymentTransaction>[] = useMemo(
    () => [
      {
        id: 'date',
        header: lang === 'hi' ? 'तारीख' : 'Date',
        exportValue: (t) => formatDate(t.date),
        accessor: (t) => <span className="font-medium text-text-primary text-xs">{formatDate(t.date)}</span>,
      },
      {
        id: 'party',
        header: lang === 'hi' ? 'पार्टी का नाम' : 'Party Name',
        exportValue: (t) => t.partyName,
        accessor: (t) => (
          <div>
            <div className="font-semibold text-text-primary text-sm flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand" />
              {t.partyName}
            </div>
            {t.remarks && <div className="text-[11px] text-text-muted mt-0.5">{t.remarks}</div>}
          </div>
        ),
      },
      {
        id: 'type',
        header: lang === 'hi' ? 'प्रकार' : 'Type',
        exportValue: (t) => {
          const isReceipt = t.type === 'INWARD_RECEIPT' || t.type === 'ADVANCE_RECEIVED';
          return isReceipt ? 'Received (Inward)' : 'Paid Out (Outward)';
        },
        accessor: (t) => {
          const isReceipt = t.type === 'INWARD_RECEIPT' || t.type === 'ADVANCE_RECEIVED';
          return (
            <Badge variant={isReceipt ? 'success' : 'warning'}>
              {isReceipt ? (lang === 'hi' ? 'जमा (Inward)' : 'Received') : (lang === 'hi' ? 'भुगतान (Outward)' : 'Paid Out')}
            </Badge>
          );
        },
      },
      {
        id: 'mode',
        header: lang === 'hi' ? 'माध्यम' : 'Payment Mode',
        exportValue: (t) => `${t.paymentMode}${t.referenceNo ? ` - ${t.referenceNo}` : ''}`,
        accessor: (t) => (
          <div>
            <Badge variant="neutral">{t.paymentMode}</Badge>
            {t.referenceNo && <div className="text-[10px] text-text-muted font-mono mt-0.5">{t.referenceNo}</div>}
          </div>
        ),
      },
      {
        id: 'details',
        header: lang === 'hi' ? 'रेट व टैक्स विवरण' : 'Pricing & GST Split',
        exportValue: (t) =>
          t.rateExFactory
            ? `Ex-Factory: ₹${t.rateExFactory} + Trans: ₹${t.transportCharges || 0} + GST: ₹${t.gstAmount || 0}`
            : t.category.replace(/_/g, ' '),
        accessor: (t) => (
          <div className="text-xs text-text-muted">
            {t.rateExFactory ? (
              <div>
                <span>Ex-Factory: {formatCurrency(t.rateExFactory)}</span>
                {t.transportCharges ? <span> + Trans: {formatCurrency(t.transportCharges)}</span> : null}
              </div>
            ) : (
              <span>{t.category.replace(/_/g, ' ')}</span>
            )}
          </div>
        ),
      },
      {
        id: 'amount',
        header: lang === 'hi' ? 'राशि' : 'Amount (₹)',
        exportValue: (t) => {
          const isReceipt = t.type === 'INWARD_RECEIPT' || t.type === 'ADVANCE_RECEIVED';
          return `${isReceipt ? '+' : '-'}${t.amount}`;
        },
        accessor: (t) => {
          const isReceipt = t.type === 'INWARD_RECEIPT' || t.type === 'ADVANCE_RECEIVED';
          const hasSplit = Boolean(t.rateExFactory || t.transportCharges || t.gstAmount);
          return (
            <div className="text-right tabular-nums space-y-0.5">
              <div className={`font-bold text-xs font-mono ${isReceipt ? 'text-success' : 'text-danger'}`}>
                {isReceipt ? '+' : '-'}{formatCurrency(t.amount)}
              </div>
              {hasSplit && (
                <div className="text-[11px] text-text-muted leading-snug space-y-0.5 border-t border-border/60 pt-0.5">
                  <div>Base: {formatCurrency(t.rateExFactory || 0)}</div>
                  <div>Logistics: {formatCurrency(t.transportCharges || 0)}</div>
                  <div>GST: {formatCurrency(t.gstAmount || 0)}</div>
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        accessor: (t) => (
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleOpenReceiptPdf(t)}
              icon={<FileText className="w-3.5 h-3.5 text-brand" />}
            >
              <span>Receipt</span>
            </Button>
            {!t.sourceModule && (
              <>
                <button
                  type="button"
                  onClick={() => setEditingTx({ ...t })}
                  className="p-1.5 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
                  title="Edit Payment"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteId(t.id)}
                  className="p-1.5 rounded text-text-secondary hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
                  title="Delete Payment"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        ),
      },
    ],
    [lang]
  );

  return (
    <AppShell activeNav="/factory/payments">
      <div className="space-y-6 pb-12">
        <PageHeader
          breadcrumbs={[
            { label: 'Factory', href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'भुगतान व लेजर' : 'Payments & Ledgers' },
          ]}
          title={lang === 'hi' ? 'फैक्ट्री भुगतान व संपूर्ण रोकड़ लेजर' : 'Factory Payments & Cashflow Ledgers'}
          description={
            lang === 'hi'
              ? 'माहवार कुल भुगतान, शेष बाकी राशि, अग्रिम भुगतान, पार्टी लेन-देन व बैंक स्टेटमेंट फ़िल्टर'
              : 'Monthly payments, net balance left, advance disbursements, quotation links, and payment receipts'
          }
          rules={[
            lang === 'hi' ? 'ग्राहक, आपूर्तिकर्ता, ठेकेदार या पेटी कैश के भुगतान व प्राप्तियां दर्ज करें।' : 'Log client receipts, supplier payments, contractor wages, and staff advances.',
            lang === 'hi' ? 'कोटेशन/ऑर्डर लिंक करें: एक्स-फैक्ट्री रेट + ट्रांसपोर्ट भाड़ा + GST% के साथ कुल राशि स्वतः बनेगी।' : 'Ex-factory rate, transport charges, and GST are calculated clearly.',
            lang === 'hi' ? 'बैंक स्टेटमेंट फ़िल्टर से मनचाही अवधि चुनें और एक्सेल शीट या रसीद PDF डाउनलोड करें।' : 'Use statement period filters and download Excel or printable payment receipts.',
          ]}
          actions={
            <div className="flex items-center gap-2">
              <Link href="/factory/payments/add">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="w-4 h-4" />}
                >
                  <span>{lang === 'hi' ? 'नया भुगतान / रसीद जोड़ें' : 'Record Payment'}</span>
                </Button>
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  fetchTransactions();
                  fetchLedgers();
                }}
                isLoading={loading || ledgersLoading}
                icon={<RefreshCw className="w-4 h-4" />}
                title={lang === 'hi' ? 'रिफ्रेश' : 'Refresh'}
              />
            </div>
          }
        />

        {/* Firm Profile Banner (Gupta Ji Construction) */}
        <div className="p-4 bg-surface rounded-xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-brand/10 text-brand flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-text-primary">{firm.name}</div>
              <div className="text-xs text-text-secondary flex flex-wrap items-center gap-3 mt-0.5">
                <span>GST No: <strong className="font-mono text-text-primary">{firm.gstin}</strong></span>
                <span>Address: {firm.address}</span>
                {firm.phone && <span>Phone: {firm.phone}</span>}
              </div>
            </div>
          </div>
          <Link href="/settings">
            <Button variant="secondary" size="sm" icon={<Building2 className="w-3.5 h-3.5" />}>
              Edit Firm Details
            </Button>
          </Link>
        </div>

        {errorMsg && (
          <div className="p-3 bg-danger-subtle border border-danger/30 rounded-lg text-danger text-sm flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <p className="font-medium">{errorMsg}</p>
          </div>
        )}

        {/* 4 Compact Monthly-Wise KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            title="Total Payment (Monthlywise)"
            value={formatCurrency(totalReceived)}
            subtext={`Monthly payments & receipts (${transactions.length} entries)`}
            icon={<TrendingUp className="w-4 h-4 text-success" />}
          />
          <KpiCard
            title="Balance Left (Monthlywise)"
            value={formatCurrency(netBalanceLeft)}
            subtext="Net monthly cashflow balance left"
            icon={<Wallet className="w-4 h-4 text-brand" />}
          />
          <KpiCard
            title="Updated Due Balance"
            value={formatCurrency(partiesDue)}
            subtext="Live active due balance across parties"
            icon={<AlertTriangle className="w-4 h-4 text-warning" />}
          />
          <KpiCard
            title="Advance Payment"
            value={formatCurrency(totalAdvances)}
            subtext="Staff & party advance balances"
            icon={<Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
          />
        </div>

        {/* Bank Statement Filter Bar */}
        <BankStatementFilter
          defaultPeriod="ALL"
          onFilterChange={(filters) => {
            setFilterPeriod(filters.period);
            setFilterFromDate(filters.fromDate);
            setFilterToDate(filters.toDate);
            setFilterSearch(filters.search);
            if (filters.paymentMode) setFilterPaymentMode(filters.paymentMode);
          }}
          totalRecordsCount={filteredTransactions.length}
          searchPlaceholder="Search party, reference no, or quotation..."
        />

        {/* Sub-Tabs for Category Segregation */}
        <div className="flex overflow-x-auto gap-2 border-b border-border pb-2 print:hidden">
          <button
            onClick={() => setActiveTab('LEDGERS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'LEDGERS'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? `खाता / Ledgers (${effectiveLedgers.length})` : `Ledgers / Khata (${effectiveLedgers.length})`}</span>
          </button>

          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'ALL'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>All Transactions</span>
          </button>

          <button
            onClick={() => setActiveTab('MAINTENANCE_REPAIR')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'MAINTENANCE_REPAIR'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Maintenance & Repair</span>
          </button>

          <button
            onClick={() => setActiveTab('FACTORY_RENT')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'FACTORY_RENT'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Factory Rent</span>
          </button>

          <button
            onClick={() => setActiveTab('ATTENDANCE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'ATTENDANCE'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Attendance</span>
          </button>

          <button
            onClick={() => setActiveTab('ELECTRICITY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'ELECTRICITY'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Electricity</span>
          </button>

          <button
            onClick={() => setActiveTab('CLIENTS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'CLIENTS'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Client Receipts</span>
          </button>

          <button
            onClick={() => setActiveTab('SUPPLIERS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'SUPPLIERS'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <ReceiptIndianRupee className="w-3.5 h-3.5" />
            <span>Supplier Payments</span>
          </button>

          <button
            onClick={() => setActiveTab('CONTRACTORS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'CONTRACTORS'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Sub Contractor Wages</span>
          </button>

          <button
            onClick={() => setActiveTab('LOADING_UNLOADING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'LOADING_UNLOADING'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'लोडिंग / अनलोडिंग' : 'Loading & Unloading'}</span>
          </button>

          <button
            onClick={() => setActiveTab('ADVANCES')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'ADVANCES'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Advance Ledger</span>
          </button>
        </div>

        {activeTab === 'LOADING_UNLOADING' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Sidebar: Party-wise Loading & Unloading Ledgers */}
            <Card className="lg:col-span-4 p-0 overflow-hidden print:hidden">
              <div className="px-4 py-3 border-b border-border bg-page/60 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    {lang === 'hi' ? 'लोडिंग / अनलोडिंग खाते' : 'Loading & Unloading Ledgers'}
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    {loadingUnloadingLedgers.length}{' '}
                    {lang === 'hi' ? 'पार्टियां' : 'parties'} · {filteredTransactions.length} entries
                  </p>
                </div>
              </div>
              <div className="max-h-[640px] overflow-y-auto divide-y divide-border">
                {loading && loadingUnloadingLedgers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-text-muted">Loading...</div>
                ) : loadingUnloadingLedgers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-text-muted">
                    {lang === 'hi' ? 'कोई लोडिंग/अनलोडिंग रिकॉर्ड नहीं मिला' : 'No loading/unloading records found'}
                  </div>
                ) : (
                  loadingUnloadingLedgers.map((acc) => {
                    const isSelected = activeLuLedger?.key === acc.key;
                    return (
                      <button
                        key={acc.key}
                        type="button"
                        onClick={() => setSelectedLuPartyKey(acc.key)}
                        className={`w-full text-left px-4 py-3 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected ? 'bg-brand/10 border-l-4 border-l-brand' : 'hover:bg-page/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-text-primary truncate">
                            {acc.partyName}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-text-muted">
                            <span>{acc.entries.length} entries</span>
                            {acc.totalLoading > 0 && <span>· L: {formatCurrency(acc.totalLoading)}</span>}
                            {acc.totalUnloading > 0 && <span>· U: {formatCurrency(acc.totalUnloading)}</span>}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold font-mono text-danger">
                            {formatCurrency(acc.totalAmount)}
                          </div>
                          <div className="text-[10px] font-semibold text-text-muted">
                            {acc.pendingAmount > 0 ? `Pending: ${formatCurrency(acc.pendingAmount)}` : 'Paid'}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Right Panel: Selected Party Loading & Unloading Ledger */}
            <Card className="lg:col-span-8 p-5 space-y-4">
              {!activeLuLedger ? (
                <div className="p-10 text-center text-sm text-text-muted">
                  {lang === 'hi'
                    ? 'बाईं ओर से किसी पार्टी को चुनें।'
                    : 'Select a party on the left to view their Loading & Unloading ledger.'}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-brand">
                        {lang === 'hi' ? 'लोडिंग / अनलोडिंग खाता' : 'LOADING & UNLOADING LEDGER'}
                      </div>
                      <h2 className="text-lg font-bold text-text-primary">{activeLuLedger.partyName}</h2>
                      <div className="text-xs text-text-muted mt-0.5">
                        {activeLuLedger.entries.length} entries
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-lg bg-page border border-border">
                      <div className="text-[11px] text-text-muted">
                        {lang === 'hi' ? 'कुल लोडिंग (Loading)' : 'Total Loading'}
                      </div>
                      <div className="text-base font-bold font-mono text-text-primary mt-0.5">
                        {formatCurrency(activeLuLedger.totalLoading)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-page border border-border">
                      <div className="text-[11px] text-text-muted">
                        {lang === 'hi' ? 'कुल अनलोडिंग (Unloading)' : 'Total Unloading'}
                      </div>
                      <div className="text-base font-bold font-mono text-text-primary mt-0.5">
                        {formatCurrency(activeLuLedger.totalUnloading)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-page border border-border">
                      <div className="text-[11px] text-text-muted">
                        {lang === 'hi' ? 'कुल राशि (Total)' : 'Total Amount'}
                      </div>
                      <div className="text-base font-bold font-mono text-danger mt-0.5">
                        {formatCurrency(activeLuLedger.totalAmount)}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-border rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-page border-b border-border text-text-secondary">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">{lang === 'hi' ? 'तारीख' : 'Date'}</th>
                          <th className="text-left px-3 py-2 font-semibold">{lang === 'hi' ? 'विवरण' : 'Particulars'}</th>
                          <th className="text-left px-3 py-2 font-semibold">{lang === 'hi' ? 'माध्यम' : 'Mode'}</th>
                          <th className="text-right px-3 py-2 font-semibold">{lang === 'hi' ? 'राशि (₹)' : 'Amount (₹)'}</th>
                          <th className="text-center px-3 py-2 font-semibold">{lang === 'hi' ? 'रसीद' : 'Receipt'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {activeLuLedger.entries.map((entry) => (
                          <tr key={entry.id} className="hover:bg-page/50">
                            <td className="px-3 py-2 whitespace-nowrap font-mono">{formatDate(entry.date)}</td>
                            <td className="px-3 py-2">
                              <div className="font-medium text-text-primary">
                                {entry.remarks || entry.referenceNo || 'Loading / Unloading'}
                              </div>
                              {entry.referenceNo && entry.remarks !== entry.referenceNo && (
                                <div className="text-[10px] text-text-muted">{entry.referenceNo}</div>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <Badge variant="neutral">{entry.paymentMode}</Badge>
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-danger whitespace-nowrap">
                              {formatCurrency(entry.amount)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                onClick={() => handleOpenReceiptPdf(entry)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-page hover:bg-brand-subtle border border-border text-[11px] font-medium text-text-primary cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                Receipt
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          </div>
        ) : activeTab === 'LEDGERS' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Sidebar: All Party / Account Ledgers */}
            <Card className="lg:col-span-4 p-0 overflow-hidden print:hidden">
              <div className="px-4 py-3 border-b border-border bg-page/60 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    {lang === 'hi' ? 'सभी खाते (All Ledgers)' : 'All Accounts / Ledgers'}
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    {filteredLedgers.length} {lang === 'hi' ? 'खाते सक्रिय' : 'accounts with entries'}
                  </p>
                </div>
              </div>
              <div className="max-h-[640px] overflow-y-auto divide-y divide-border">
                {ledgersLoading && filteredLedgers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-text-muted">Loading ledgers...</div>
                ) : filteredLedgers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-text-muted">
                    {lang === 'hi' ? 'कोई खाता रिकॉर्ड नहीं मिला' : 'No ledger accounts found'}
                  </div>
                ) : (
                  filteredLedgers.map((acc) => {
                    const isSelected = activeLedger?.key === acc.key;
                    return (
                      <button
                        key={acc.key}
                        type="button"
                        onClick={() => setSelectedLedgerKey(acc.key)}
                        className={`w-full text-left px-4 py-3 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected ? 'bg-brand/10 border-l-4 border-l-brand' : 'hover:bg-page/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-text-primary truncate">
                            {acc.partyName}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-text-muted">
                            <span className="px-1.5 py-0.5 rounded bg-page border border-border text-[10px] font-medium">
                              {acc.partyType.replace(/_/g, ' ')}
                            </span>
                            <span>{acc.entries.length} entries</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-bold font-mono ${
                              acc.drCr === 'Cr' ? 'text-danger' : 'text-success'
                            }`}
                          >
                            {formatCurrency(acc.closingBalance)}
                          </div>
                          <div className={`text-[10px] font-bold uppercase ${acc.drCr === 'Cr' ? 'text-danger' : 'text-success'}`}>
                            {lang === 'hi'
                              ? acc.drCr === 'Cr'
                                ? 'Cr (देय / उधार)'
                                : 'Dr (लेना है)'
                              : acc.drCr === 'Cr'
                              ? 'Cr (Payable)'
                              : 'Dr (Receivable)'}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Right Pane: Khata Register Table */}
            <Card className="lg:col-span-8 p-0 overflow-hidden">
              {!activeLedger ? (
                <div className="p-10 text-center text-sm text-text-muted">
                  {lang === 'hi' ? 'देखने के लिए बाईं ओर से कोई खाता चुनें' : 'Select an account to view its ledger'}
                </div>
              ) : (
                <div>
                  {/* Khata Register Header */}
                  <div className="p-4 sm:p-5 border-b border-border bg-page/50">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-brand">
                          {lang === 'hi' ? 'खाता बही' : 'LEDGER'}
                        </div>
                        <h2 className="text-lg font-bold text-text-primary mt-0.5">
                          {activeLedger.partyName}
                          {activeLedger.nameHindi ? ` (${activeLedger.nameHindi})` : ''}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary mt-1">
                          {activeLedger.phone && <span>Phone: <strong className="text-text-primary">{activeLedger.phone}</strong></span>}
                          {activeLedger.address && <span>Address: {activeLedger.address}</span>}
                          {activeLedger.gstin && <span>GSTIN: <strong className="font-mono text-text-primary">{activeLedger.gstin}</strong></span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 print:hidden">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => window.print()}
                          icon={<Printer className="w-3.5 h-3.5" />}
                        >
                          <span>{lang === 'hi' ? 'प्रिंट खाता' : 'Print Khata'}</span>
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 mt-4">
                      <div className="p-2.5 rounded-lg bg-surface border border-border">
                        <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल नाम (Debit)' : 'Total Debit (नाम)'}</div>
                        <div className="text-sm font-bold font-mono text-danger mt-0.5">{formatCurrency(activeLedger.totalDebit)}</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-surface border border-border">
                        <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल जमा (Credit)' : 'Total Credit (जमा)'}</div>
                        <div className="text-sm font-bold font-mono text-success mt-0.5">{formatCurrency(activeLedger.totalCredit)}</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-surface border border-border">
                        <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'शेष बाकी (Balance)' : 'Closing Balance (शेष)'}</div>
                        <div className={`text-sm font-bold font-mono mt-0.5 ${activeLedger.drCr === 'Cr' ? 'text-danger' : 'text-success'}`}>
                          {formatCurrency(activeLedger.closingBalance)} {activeLedger.drCr}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Khata Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-page border-b border-border text-text-secondary">
                          <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">{lang === 'hi' ? 'तिथि (Date)' : 'Date / तिथि'}</th>
                          <th className="py-2.5 px-3 text-left font-bold">{lang === 'hi' ? 'विवरण (Particulars)' : 'Particulars / विवरण'}</th>
                          <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">{lang === 'hi' ? 'रेट / मात्रा' : 'Rate / Qty'}</th>
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap text-danger">{lang === 'hi' ? 'नाम Debit (₹)' : 'Debit नाम (₹)'}</th>
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap text-success">{lang === 'hi' ? 'जमा Credit (₹)' : 'Credit जमा (₹)'}</th>
                          <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">Dr/Cr</th>
                          <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">{lang === 'hi' ? 'शेष Balance (₹)' : 'Balance शेष (₹)'}</th>
                          <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap print:hidden">{lang === 'hi' ? 'हटाएं' : 'Action'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {activeLedger.entries.map((row) => {
                          const canDelete = !!getLedgerDeleteEndpoint(row);
                          return (
                          <tr key={row.id} className="hover:bg-page/50">
                            <td className="py-2 px-3 whitespace-nowrap font-medium text-text-primary">
                              {formatDate(row.date)}
                            </td>
                            <td className="py-2 px-3 text-text-primary">
                              <div className="font-medium">{row.particulars}</div>
                              {row.subText && <div className="text-[11px] text-text-muted">{row.subText}</div>}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap text-text-secondary font-mono text-[11px]">
                              {row.rateQty || '—'}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap font-mono font-semibold text-danger">
                              {row.debit > 0 ? formatCurrency(row.debit) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap font-mono font-semibold text-success">
                              {row.credit > 0 ? formatCurrency(row.credit) : '—'}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap font-bold">
                              <span className={row.drCr === 'Cr' ? 'text-danger' : 'text-success'}>
                                {row.drCr}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap font-mono font-bold text-text-primary">
                              {formatCurrency(row.balance)}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap print:hidden">
                              {canDelete ? (
                                <button
                                  type="button"
                                  onClick={() => setDeleteLedgerRow(row)}
                                  title={lang === 'hi' ? 'एंट्री हटाएं' : 'Delete entry'}
                                  className="p-1.5 rounded text-danger hover:bg-danger/10 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <span className="text-text-muted">—</span>
                              )}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-page border-t-2 border-border font-bold">
                          <td colSpan={3} className="py-2.5 px-3 text-right text-text-secondary">
                            {lang === 'hi' ? 'कुल योग (Total):' : 'Total:'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-danger">
                            {formatCurrency(activeLedger.totalDebit)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-success">
                            {formatCurrency(activeLedger.totalCredit)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={activeLedger.drCr === 'Cr' ? 'text-danger' : 'text-success'}>
                              {activeLedger.drCr}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-text-primary">
                            {formatCurrency(activeLedger.closingBalance)}
                          </td>
                          <td className="print:hidden" />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </Card>
          </div>
        ) : (
          <DataTable
            data={filteredTransactions}
            columns={columns}
            searchPlaceholder={lang === 'hi' ? 'सभी कॉलम में खोजें (तारीख, पार्टी, माध्यम, राशि, रेफरेंस)...' : 'Search all columns (date, party, type, mode, amount, ref)...'}
            exportFileName="Moldins_ERP_Payments_Statement"
            isLoading={loading}
          />
        )}

        {/* Printable Receipt / Voucher PDF Modal */}
        <InvoicePdfModal
          isOpen={showPdf}
          onClose={() => setShowPdf(false)}
          data={pdfData}
        />

        {/* Edit Payment Modal */}
        <Modal
          isOpen={!!editingTx}
          onClose={() => setEditingTx(null)}
          title={`Edit Payment Entry (${editingTx?.id || ''})`}
          size="md"
        >
          {editingTx && (
            <form onSubmit={handleSaveEditedTx} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Date *</label>
                  <input
                    type="date"
                    value={editingTx.date}
                    onChange={(e) => setEditingTx({ ...editingTx, date: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Party Name *</label>
                  <input
                    type="text"
                    value={editingTx.partyName}
                    onChange={(e) => setEditingTx({ ...editingTx, partyName: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Transaction Type</label>
                  <select
                    value={editingTx.type}
                    onChange={(e) => setEditingTx({ ...editingTx, type: e.target.value as any })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                  >
                    <option value="INWARD_RECEIPT">Receipt (Inward)</option>
                    <option value="OUTWARD_PAYMENT">Payment (Outward)</option>
                    <option value="ADVANCE_GIVEN">Advance Given</option>
                    <option value="ADVANCE_RECEIVED">Advance Received</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Category</label>
                  <select
                    value={editingTx.category}
                    onChange={(e) => setEditingTx({ ...editingTx, category: e.target.value as any })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                  >
                    <option value="CLIENT_PAYMENT">Client Payment</option>
                    <option value="SUPPLIER_PAYMENT">Supplier Payment</option>
                    <option value="CONTRACTOR_WAGES">Sub Contractor Wages</option>
                    <option value="LOADING_UNLOADING">Loading & Unloading</option>
                    <option value="MAINTENANCE_REPAIR">Maintenance & Repair</option>
                    <option value="FACTORY_RENT">Factory Rent</option>
                    <option value="ATTENDANCE">Attendance</option>
                    <option value="ELECTRICITY">Electricity</option>
                    <option value="PETTY_CASH">Petty Cash</option>
                    <option value="RENTAL">Rental</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={editingTx.amount}
                    onChange={(e) => setEditingTx({ ...editingTx, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-text-secondary mb-1">Mode of Payment</label>
                  <select
                    value={editingTx.paymentMode}
                    onChange={(e) => setEditingTx({ ...editingTx, paymentMode: e.target.value as any })}
                    className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                  >
                    <option value="BANK">Bank</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="RTGS">RTGS</option>
                    <option value="NEFT">NEFT</option>
                    <option value="CREDIT">Credit</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-text-secondary mb-1">Reference / UTR No</label>
                <input
                  type="text"
                  value={editingTx.referenceNo || ''}
                  onChange={(e) => setEditingTx({ ...editingTx, referenceNo: e.target.value })}
                  className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-text-secondary mb-1">Remarks</label>
                <input
                  type="text"
                  value={editingTx.remarks || ''}
                  onChange={(e) => setEditingTx({ ...editingTx, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-border rounded bg-surface text-text-primary"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="secondary" onClick={() => setEditingTx(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save Changes
                </Button>
              </div>
            </form>
          )}
        </Modal>

        {/* Delete Confirmation Dialog */}
        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDeletePayment}
          title="Delete Payment Entry"
          message="Are you sure you want to delete this payment entry? This action cannot be undone."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          isDanger
        />

        {/* Ledger Row Delete Confirmation Dialog */}
        <ConfirmDialog
          isOpen={!!deleteLedgerRow}
          onClose={() => setDeleteLedgerRow(null)}
          onConfirm={handleDeleteLedgerRow}
          title={lang === 'hi' ? 'खाता एंट्री हटाएं' : 'Delete Ledger Entry'}
          message={
            deleteLedgerRow
              ? `Are you sure you want to delete "${deleteLedgerRow.particulars}"? This will remove it from its source record and update the ledger balance.`
              : ''
          }
          confirmLabel="Delete"
          cancelLabel="Cancel"
          isDanger
        />
      </div>
    </AppShell>
  );
}
