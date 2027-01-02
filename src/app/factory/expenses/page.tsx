'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { FormField } from '../../../components/ui/FormField';
import { SearchSelect, SelectOption } from '../../../components/ui/SearchSelect';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { KpiCard } from '../../../components/ui/KpiCard';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { ImageViewerModal } from '../../../components/ui/ImageViewerModal';
import { toast } from '../../../context/ToastContext';
import { SuccessScreen } from '../../../components/ui/SuccessScreen';
import { PhotoCapture, PhotoCaptureData } from '../../../components/ui/PhotoCapture';
import {
  BankStatementFilter,
  StatementPeriod,
  PaymentModeFilter,
} from '../../../components/ui/BankStatementFilter';
import {
  DailyStatementPdfModal,
  DailyStatementModalData,
} from '../../../components/ui/DailyStatementPdfModal';
import { formatCurrency, formatDate } from '../../../lib/formatters';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/LanguageContext';
import {
  ReceiptIndianRupee,
  Plus,
  Trash2,
  Edit,
  Layers,
  Sparkles,
  AlertCircle,
  IndianRupee,
  Wallet,
  Coffee,
  Fuel,
  Wrench,
  Truck,
  FileText,
  CheckCircle2,
  Printer,
  Calendar,
  ArrowLeft,
  ArrowRight,
  Calculator,
  BookOpen,
  TrendingUp,
  TrendingDown,
  Info,
  ShieldCheck,
  Building2,
  Download,
  Eye,
  Search,
  X,
} from 'lucide-react';

interface DailyExpense {
  id: string;
  expenseDate: string;
  expenseHead: string;
  amount: string | number;
  paidBy: string;
  paymentMode: 'CASH' | 'BANK' | string;
  receiptPhotoUrl: string | null;
  remarks: string | null;
}

interface CashInwardRecord {
  id: string;
  givenDate: string;
  personName: string;
  amount: number | string;
  remarks: string | null;
}

interface DaybookData {
  date: string;
  openingBalance: number;
  dayCashInward: CashInwardRecord[];
  dayExpenses: DailyExpense[];
  totalInwardToday: number;
  totalGrossInward: number;
  totalExpensesToday: number;
  closingBalance: number;
}

interface PersonBalance {
  person: string;
  cashGiven: number;
  expensesPaid: number;
  balanceInHand: number;
}

export default function DailyExpensePage() {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const langRef = useRef(lang);
  langRef.current = lang;

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const [expenses, setExpenses] = useState<DailyExpense[]>([]);
  const [cashInwards, setCashInwards] = useState<CashInwardRecord[]>([]);
  const [personBalances, setPersonBalances] = useState<PersonBalance[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'daybook' | 'daywise' | 'register' | 'expense' | 'cashInward'>('daybook');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Custom Date Range Filter for Daily Expenses (empty = show all dates by default)
  const [rangeFromDate, setRangeFromDate] = useState<string>('');
  const [rangeToDate, setRangeToDate] = useState<string>('');

  // Daybook State (Defaults to today)
  const [daybookDate, setDaybookDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [daybookData, setDaybookData] = useState<DaybookData | null>(null);
  const [daybookLoading, setDaybookLoading] = useState<boolean>(false);
  const [showStatementModal, setShowStatementModal] = useState<boolean>(false);

  // Form State: Expense
  const [expenseDate, setExpenseDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [settlementDate, setSettlementDate] = useState<string>('');
  const [selectedPartyId, setSelectedPartyId] = useState<string>('');
  const [partyOptions, setPartyOptions] = useState<Array<{ id: string; name: string; type?: string }>>([]);
  const [expenseHead, setExpenseHead] = useState<string>('');
  const [expenseSubHead, setExpenseSubHead] = useState<string>('');
  const [purchaseBills, setPurchaseBills] = useState<Array<{ id: string; partyName: string; billNumber?: string; billDate: string; totalAmount: number | string; paymentMode?: string }>>([]);
  const [selectedPurchaseBillId, setSelectedPurchaseBillId] = useState<string>('');
  const [inwardSourceOptions, setInwardSourceOptions] = useState<SelectOption[]>([
    { value: 'LKG (Factory Owner)', label: 'LKG (Factory Owner)', badge: 'Owner' },
  ]);
  const [headOptions, setHeadOptions] = useState<SelectOption[]>([
    { value: 'Purchase', label: 'Purchase (खरीद भुगतान)', badge: 'Purchase' },
    { value: 'Loading & Unloading', label: 'Loading & Unloading (गाड़ी भराई / खाली कराई)', badge: 'Labour' },
    { value: 'Transportation', label: 'Transportation (ट्रांसपोर्ट / ट्रैक्टर भाड़ा)', badge: 'Transport' },
    { value: 'Fuel & Diesel', label: 'Fuel & Diesel (ईंधन व डीजल)', badge: 'Fuel' },
    { value: 'Maintenance & Repair', label: 'Maintenance & Repair (मरम्मत)', badge: 'Repair' },
    { value: 'Labour & Wages', label: 'Labour & Wages (मजदूरी)', badge: 'Labour' },
    { value: 'Transport & Freight', label: 'Transport & Freight (भाड़ा)', badge: 'Transport' },
    { value: 'Electricity & Utilities', label: 'Electricity & Utilities (बिजली)', badge: 'Utility' },
    { value: 'Tea & Snacks', label: 'Tea & Snacks (चाय-नाश्ता)', badge: 'Misc' },
    { value: 'Office & Misc', label: 'Office & Misc (कार्यालय व अन्य)', badge: 'Misc' },
  ]);
  const [amount, setAmount] = useState<string>('');
  const [paidBy, setPaidBy] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'BANK' | 'UPI' | 'CREDIT' | 'DEBIT' | 'CHEQUE'>('CASH');
  const [remarks, setRemarks] = useState<string>('');
  const [photoData, setPhotoData] = useState<PhotoCaptureData | null>(null);
  const [photoUploading, setPhotoUploading] = useState<boolean>(false);

  // Form State: Cash Inward
  const [inwardDate, setInwardDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [inwardPerson, setInwardPerson] = useState<string>('');
  const [inwardSubHead, setInwardSubHead] = useState<string>('');
  const [inwardAmount, setInwardAmount] = useState<string>('');
  const [inwardRemarks, setInwardRemarks] = useState<string>('');

  // Quantity x Rate Calculator in Expense Form
  const [useQtyRateCalc, setUseQtyRateCalc] = useState<boolean>(false);
  const [calcQty, setCalcQty] = useState<string>('50');
  const [calcUnit, setCalcUnit] = useState<string>('Pcs');
  const [calcRate, setCalcRate] = useState<string>('14');

  // Diesel helper
  const [dieselVehicle, setDieselVehicle] = useState<string>('1166');
  const [dieselLocation, setDieselLocation] = useState<string>('Rawatbhata');
  const [dieselReading, setDieselReading] = useState<string>('7647.2');

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteInwardId, setDeleteInwardId] = useState<string | null>(null);
  const [imageViewTarget, setImageViewTarget] = useState<DailyExpense | null>(null);
  const [successData, setSuccessData] = useState<{ head: string; amount: string } | null>(null);

  // Bank Statement Filter States
  const [statementPeriod, setStatementPeriod] = useState<StatementPeriod>('THIS_MONTH');
  const [dateRange, setDateRange] = useState<{ fromDate?: string; toDate?: string }>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [headSearch, setHeadSearch] = useState<string>('');
  const [paymentModeFilter, setPaymentModeFilter] = useState<PaymentModeFilter>('ALL');

  // Load General Expenses & Person Balances
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');

      const res = await fetch('/api/daily-expenses?limit=200', {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await res.json();

      if (res.ok && result.success) {
        const expenseList = Array.isArray(result.data)
          ? result.data
          : (result.data?.expenses || []);
        setExpenses(expenseList);
        if (Array.isArray(result.data?.personBalances)) {
          setPersonBalances(result.data.personBalances);
        }
      } else {
        throw new Error(result.error || (langRef.current === 'hi' ? 'खर्च डेटा लोड करने में असमर्थ' : 'Unable to load expense data'));
      }

      // Also fetch person balances and cash inward records
      try {
        const [balRes, inwardRes, partyRes, staffRes, maintRes, pbRes] = await Promise.all([
          fetch('/api/daily-expenses/balances', {
            headers: getAuthHeaders(),
            credentials: 'include',
          }),
          fetch('/api/daily-expenses/cash-given', {
            headers: getAuthHeaders(),
            credentials: 'include',
          }),
          fetch('/api/parties?limit=500', {
            headers: getAuthHeaders(),
            credentials: 'include',
          }),
          fetch('/api/attendance/staff', {
            headers: getAuthHeaders(),
            credentials: 'include',
          }),
          fetch('/api/maintenance?limit=100', {
            headers: getAuthHeaders(),
            credentials: 'include',
          }),
          fetch('/api/purchase-bills?limit=200', {
            headers: getAuthHeaders(),
            credentials: 'include',
          }),
        ]);
        const [partyJson, staffJson, maintJson, pbJson] = await Promise.all([
          partyRes.json().catch(() => null),
          staffRes.json().catch(() => null),
          maintRes.json().catch(() => null),
          pbRes.json().catch(() => null),
        ]);
        if (pbJson?.success && Array.isArray(pbJson.data)) {
          setPurchaseBills(pbJson.data);
        }
        if (Array.isArray(partyJson?.data)) {
          setPartyOptions(
            partyJson.data.map((p: any) => ({
              id: p.id,
              name: p.name,
              type: p.type,
            }))
          );
        }
        setHeadOptions((prev) => {
          const seen = new Set(prev.map((o) => o.value.toLowerCase()));
          const next = [...prev];
          const pushOpt = (val: string, badge: string) => {
            const clean = val.trim();
            if (!clean || seen.has(clean.toLowerCase())) return;
            seen.add(clean.toLowerCase());
            next.push({ value: clean, label: clean, badge });
          };
          if (Array.isArray(partyJson?.data)) {
            partyJson.data.forEach((p: any) => {
              const badge = p.type === 'SUB_CONTRACTOR' ? 'Contractor' : p.type === 'SUPPLIER' ? 'Supplier' : 'Party';
              if (p.name) pushOpt(p.name, badge);
            });
          }
          if (Array.isArray(staffJson?.data)) {
            staffJson.data.forEach((s: any) => {
              if (s.name) pushOpt(s.name, 'Staff');
            });
          }
          if (Array.isArray(maintJson?.data)) {
            maintJson.data.forEach((m: any) => {
              if (m.itemMachine) pushOpt(m.itemMachine, 'Vehicle/Machine');
            });
          }
          return next;
        });
        setInwardSourceOptions((prev) => {
          const seen = new Set(prev.map((o) => o.value.toLowerCase()));
          const next = [...prev];
          if (Array.isArray(partyJson?.data)) {
            partyJson.data.forEach((p: any) => {
              const name = String(p?.name || '').trim();
              if (!name || seen.has(name.toLowerCase())) return;
              seen.add(name.toLowerCase());
              const badge = p.type === 'CLIENT' ? 'Client' : p.type === 'SUPPLIER' ? 'Supplier' : 'Party';
              next.push({ value: name, label: name, badge });
            });
          }
          return next;
        });
        const balResult = await balRes.json();
        if (balRes.ok && balResult.success && Array.isArray(balResult.data)) {
          setPersonBalances(balResult.data);
        }
        const inwardResult = await inwardRes.json();
        if (inwardRes.ok && inwardResult.success && Array.isArray(inwardResult.data)) {
          setCashInwards(inwardResult.data);
        }
      } catch (balErr) {
        console.error('Balance fetch error:', balErr);
      }
    } catch (err: any) {
      console.error('Fetch error:', err);
      setErrorMsg(err.message || (langRef.current === 'hi' ? 'खर्च डेटा लोड करने में असमर्थ' : 'Unable to load expense data'));
    } finally {
      setLoading(false);
    }
  }, []);

  // Load Daybook Statement for selected date
  const fetchDaybook = useCallback(async (dateStr: string) => {
    try {
      setDaybookLoading(true);
      const res = await fetch(`/api/daily-expenses/daybook?date=${dateStr}`, {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await res.json();
      if (res.ok && result.success) {
        setDaybookData(result.data);
      }
    } catch (err) {
      console.error('Daybook fetch error:', err);
    } finally {
      setDaybookLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (daybookDate) {
      fetchDaybook(daybookDate);
    }
  }, [daybookDate, fetchDaybook]);

  // Date Navigation handlers
  const handlePrevDay = () => {
    const d = new Date(daybookDate);
    d.setDate(d.getDate() - 1);
    setDaybookDate(d.toISOString().split('T')[0]);
  };

  const handleNextDay = () => {
    const d = new Date(daybookDate);
    d.setDate(d.getDate() + 1);
    setDaybookDate(d.toISOString().split('T')[0]);
  };

  const handleToday = () => {
    setDaybookDate(new Date().toISOString().split('T')[0]);
  };

  // Filter logic for Expenses Register
  const filteredExpenses = useMemo(() => {
    return expenses.filter((r) => {
      if (paymentModeFilter !== 'ALL') {
        if (paymentModeFilter === 'CASH' && r.paymentMode !== 'CASH') return false;
        if (paymentModeFilter === 'BANK' && r.paymentMode === 'CASH') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const headMatch = (r.expenseHead || '').toLowerCase().includes(q);
        const paidByMatch = (r.paidBy || '').toLowerCase().includes(q);
        const remarksMatch = (r.remarks || '').toLowerCase().includes(q);
        const amountMatch = String(r.amount || '').includes(q);
        const dateMatch = (r.expenseDate || '').toLowerCase().includes(q) || formatDate(r.expenseDate).toLowerCase().includes(q);
        const modeMatch = (r.paymentMode || '').toLowerCase().includes(q);
        if (!headMatch && !paidByMatch && !remarksMatch && !amountMatch && !dateMatch && !modeMatch) return false;
      }

      if (dateRange.fromDate || dateRange.toDate) {
        const rDate = r.expenseDate ? r.expenseDate.split('T')[0] : '';
        if (dateRange.fromDate && rDate < dateRange.fromDate) return false;
        if (dateRange.toDate && rDate > dateRange.toDate) return false;
      }

      return true;
    });
  }, [expenses, paymentModeFilter, searchQuery, dateRange]);

  const uniqueExpenseHeads = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => {
      const h = (e.expenseHead || '').trim();
      if (h) map.set(h, (map.get(h) || 0) + Number(e.amount || 0));
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, total]) => ({ name, total }));
  }, [expenses]);

  const headSearchResults = useMemo(() => {
    const q = headSearch.trim().toLowerCase();
    if (!q) return [];
    return expenses
      .filter((e) => {
        const head = (e.expenseHead || '').toLowerCase();
        const remarks = (e.remarks || '').toLowerCase();
        const paidBy = (e.paidBy || '').toLowerCase();
        return head.includes(q) || remarks.includes(q) || paidBy.includes(q);
      })
      .sort((a, b) => String(b.expenseDate).localeCompare(String(a.expenseDate)));
  }, [expenses, headSearch]);

  const headSearchTotals = useMemo(() => {
    let total = 0;
    let cash = 0;
    let bank = 0;
    headSearchResults.forEach((e) => {
      const amt = Number(e.amount || 0);
      total += amt;
      if (e.paymentMode === 'CASH') cash += amt;
      else bank += amt;
    });
    return { total, cash, bank };
  }, [headSearchResults]);

  // Daily Expense Grouped by Date within Custom Date Range (Item 13)
  const dailyExpenseSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        count: number;
        items: {
          id: string;
          head: string;
          amount: number;
          paidBy: string;
          paymentMode: string;
          remarks?: string | null;
          receiptPhotoUrl?: string | null;
        }[];
      }
    >();

    expenses.forEach((exp) => {
      const d = exp.expenseDate ? exp.expenseDate.split('T')[0] : '';
      if (!d) return;
      if (rangeFromDate && d < rangeFromDate) return;
      if (rangeToDate && d > rangeToDate) return;

      const current = map.get(d) || { total: 0, count: 0, items: [] };
      const amt = typeof exp.amount === 'number' ? exp.amount : parseFloat(exp.amount) || 0;
      current.total += amt;
      current.count += 1;
      current.items.push({
        id: exp.id,
        head: exp.expenseHead,
        amount: amt,
        paidBy: exp.paidBy,
        paymentMode: exp.paymentMode || 'CASH',
        remarks: exp.remarks,
        receiptPhotoUrl: exp.receiptPhotoUrl || null,
      });
      map.set(d, current);
    });

    return Array.from(map.entries())
      .map(([date, data]) => ({
        date,
        totalExpense: data.total,
        count: data.count,
        items: data.items,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, rangeFromDate, rangeToDate]);

  const rangeTotalExpense = useMemo(() => {
    return dailyExpenseSummary.reduce((sum, item) => sum + item.totalExpense, 0);
  }, [dailyExpenseSummary]);

  const mergedHeadOptions = useMemo<SelectOption[]>(() => {
    const seen = new Map<string, SelectOption>();
    headOptions.forEach((opt) => {
      const k = opt.value.trim().toLowerCase();
      if (k && !seen.has(k)) seen.set(k, opt);
    });
    expenses.forEach((e) => {
      const h = (e.expenseHead || '').trim();
      if (h) {
        const k = h.toLowerCase();
        if (!seen.has(k)) {
          seen.set(k, { value: h, label: h, labelEn: h, labelHi: h });
        }
      }
    });
    return Array.from(seen.values());
  }, [headOptions, expenses]);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();

    if (photoUploading) {
      toast.warning(lang === 'hi' ? 'कृपया फोटो अपलोड पूरा होने दें' : 'Please wait for receipt photo upload to finish');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        expenseDate: expenseDate || new Date().toISOString().split('T')[0],
        expenseHead: expenseHead.trim() || 'General Expense',
        subHead: expenseSubHead.trim() || undefined,
        purchaseBillId: selectedPurchaseBillId || undefined,
        amount: parseFloat(amount) || 0,
        paidBy: paidBy.trim() || 'Staff',
        paymentMode,
        partyId: selectedPartyId || null,
        settlementDate: settlementDate || null,
        receiptPhotoUrl: photoData?.fileUrl || null,
        remarks: remarks.trim() || undefined,
      };

      const res = await fetch('/api/daily-expenses', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result?.success) {
        throw new Error(result?.error || result?.message || (lang === 'hi' ? 'खर्च सहेजने में विफल' : 'Failed to save expense'));
      }

      const savedHead = result?.data?.expenseHead || payload.expenseHead;
      const savedAmount = result?.data?.amount ?? payload.amount;

      setHeadOptions((prev) =>
        prev.some((o) => o.value.toLowerCase() === savedHead.toLowerCase())
          ? prev
          : [{ value: savedHead, label: savedHead, badge: 'Custom' }, ...prev]
      );

      setSuccessData({
        head: savedHead,
        amount: formatCurrency(savedAmount),
      });
      fetchData();
      fetchDaybook(expenseDate);
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'hi' ? 'त्रुटि हुई' : 'An error occurred'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCashInward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inwardPerson.trim() || parseFloat(inwardAmount) <= 0) {
      setErrorMsg(lang === 'hi' ? 'कृपया स्रोत / पार्टी का नाम और मान्य राशि दर्ज करें' : 'Please enter valid source name and amount');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        givenDate: inwardDate || daybookDate,
        personName: inwardPerson.trim(),
        amount: parseFloat(inwardAmount) || 0,
        remarks: [inwardSubHead.trim() ? `[${inwardSubHead.trim()}]` : '', inwardRemarks.trim()].filter(Boolean).join(' ') || undefined,
      };

      const res = await fetch('/api/daily-expenses/cash-given', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.error || (lang === 'hi' ? 'नकद आवक सहेजने में विफल' : 'Failed to save cash inward'));
      }

      setSuccessData({
        head: `${inwardPerson} (${lang === 'hi' ? 'आमद जमा' : 'Cash Inward'})`,
        amount: formatCurrency(result.data.amount),
      });
      fetchData();
      fetchDaybook(inwardDate || daybookDate);
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'hi' ? 'त्रुटि हुई' : 'An error occurred'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setSuccessData(null);
    setExpenseHead('');
    setExpenseSubHead('');
    setSelectedPurchaseBillId('');
    setAmount('');
    setPaidBy('');
    setRemarks('');
    setPhotoData(null);
    setInwardPerson('');
    setInwardSubHead('');
    setInwardAmount('');
    setInwardRemarks('');
    setActiveTab('daybook');
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await fetch(`/api/daily-expenses/${deleteId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        setExpenses((prev) => prev.filter((ex) => ex.id !== deleteId));
        fetchData();
        fetchDaybook(daybookDate);
      } else {
        setErrorMsg(json.message || json.error || 'Failed to delete expense');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete expense');
    } finally {
      setDeleteId(null);
    }
  };

  const handleDeleteInward = async () => {
    if (!deleteInwardId) return;
    try {
      const res = await fetch(`/api/daily-expenses/cash-given/${deleteInwardId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        setCashInwards((prev) => prev.filter((item) => item.id !== deleteInwardId));
        fetchData();
        fetchDaybook(daybookDate);
      } else {
        setErrorMsg(json.message || json.error || 'Failed to delete cash inward');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete cash inward');
    } finally {
      setDeleteInwardId(null);
    }
  };

  // Accurate Period / Particular Date KPI Computations (never double-counting inward)
  const isParticularSingleDate = Boolean(rangeFromDate && rangeToDate && rangeFromDate === rangeToDate);

  const periodStats = useMemo(() => {
    const activeFrom = activeTab === 'daywise' ? rangeFromDate : dateRange.fromDate;
    const activeTo = activeTab === 'daywise' ? rangeToDate : dateRange.toDate;

    const toDayKey = (raw?: string) => (raw ? String(raw).split('T')[0] : '');

    let priorIn = 0;
    let periodIn = 0;
    cashInwards.forEach((c) => {
      const d = toDayKey(c.givenDate);
      const amt = Number(c.amount) || 0;
      if (activeFrom && d && d < activeFrom) {
        priorIn += amt;
      } else if ((!activeFrom || (d && d >= activeFrom)) && (!activeTo || (d && d <= activeTo))) {
        periodIn += amt;
      }
    });

    let priorExp = 0;
    expenses.forEach((e) => {
      const d = toDayKey(e.expenseDate);
      const amt = Number(e.amount) || 0;
      if (activeFrom && d && d < activeFrom) {
        priorExp += amt;
      }
    });

    const periodOut =
      activeTab === 'daywise'
        ? rangeTotalExpense
        : filteredExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const openBal = activeFrom ? Math.max(0, priorIn - priorExp) : 0;
    const closeBal = openBal + periodIn - periodOut;

    return {
      opening: openBal,
      inflow: periodIn,
      outflow: periodOut,
      closing: closeBal,
      voucherCount:
        activeTab === 'daywise'
          ? dailyExpenseSummary.reduce((sum, d) => sum + d.count, 0)
          : filteredExpenses.length,
    };
  }, [activeTab, rangeFromDate, rangeToDate, dateRange.fromDate, dateRange.toDate, cashInwards, expenses, rangeTotalExpense, filteredExpenses, dailyExpenseSummary]);

  const daybookFallbackStats = useMemo(() => {
    const toDayKey = (raw?: string) => (raw ? String(raw).split('T')[0] : '');
    let priorIn = 0;
    let todayIn = 0;
    cashInwards.forEach((c) => {
      const d = toDayKey(c.givenDate);
      const amt = Number(c.amount) || 0;
      if (d && d < daybookDate) priorIn += amt;
      else if (d === daybookDate) todayIn += amt;
    });
    let priorExp = 0;
    let todayExp = 0;
    expenses.forEach((e) => {
      const d = toDayKey(e.expenseDate);
      const amt = Number(e.amount) || 0;
      if (d && d < daybookDate) priorExp += amt;
      else if (d === daybookDate) todayExp += amt;
    });
    const opening = Math.max(0, priorIn - priorExp);
    const closing = opening + todayIn - todayExp;
    return { opening, inflow: todayIn, outflow: todayExp, closing };
  }, [cashInwards, expenses, daybookDate]);

  // Active metrics based on active tab (never fall back to all-time periodStats on Daybook tab)
  const isDaybookReady = Boolean(daybookData && daybookData.date === daybookDate);
  const activeOpening =
    activeTab === 'daybook'
      ? isDaybookReady
        ? daybookData!.openingBalance
        : daybookFallbackStats.opening
      : periodStats.opening;
  const activeInflow =
    activeTab === 'daybook'
      ? isDaybookReady
        ? daybookData!.totalInwardToday
        : daybookFallbackStats.inflow
      : periodStats.inflow;
  const activeOutflow =
    activeTab === 'daybook'
      ? isDaybookReady
        ? daybookData!.totalExpensesToday
        : daybookFallbackStats.outflow
      : periodStats.outflow;
  const activeClosing =
    activeTab === 'daybook'
      ? isDaybookReady
        ? daybookData!.closingBalance
        : daybookFallbackStats.closing
      : periodStats.closing;

  const columns: Column<DailyExpense>[] = useMemo(
    () => [
      {
        id: 'date',
        header: lang === 'hi' ? 'दिनांक' : 'Date',
        headerEn: 'Date',
        headerHi: 'दिनांक',
        accessorKey: 'expenseDate',
        exportValue: (r) => formatDate(r.expenseDate),
        accessor: (r) => (
          <span className="font-medium text-text-primary text-xs">
            {formatDate(r.expenseDate)}
          </span>
        ),
      },
      {
        id: 'head',
        header: lang === 'hi' ? 'खर्च का मद (Main Head)' : 'Main Head',
        headerEn: 'Main Head',
        headerHi: 'खर्च का मद (Main Head)',
        exportValue: (r) => `${r.expenseHead}${r.remarks ? ` (${r.remarks})` : ''}`,
        accessor: (r) => {
          const [mainHead] = String(r.expenseHead || '').split(/\s+-\s+/);
          return (
            <div>
              <div className="font-semibold text-text-primary text-sm flex items-center gap-1.5">
                <ReceiptIndianRupee className="w-3.5 h-3.5 text-brand" />
                {mainHead || r.expenseHead}
              </div>
              {r.remarks && <div className="text-xs text-text-muted mt-0.5">{r.remarks}</div>}
            </div>
          );
        },
      },
      {
        id: 'subHead',
        header: lang === 'hi' ? 'सब-हेड (Sub Head)' : 'Sub Head',
        headerEn: 'Sub Head',
        headerHi: 'सब-हेड (Sub Head)',
        exportValue: (r) => {
          const parts = String(r.expenseHead || '').split(/\s+-\s+/);
          return parts.length > 1 ? parts.slice(1).join(' - ') : '—';
        },
        accessor: (r) => {
          const parts = String(r.expenseHead || '').split(/\s+-\s+/);
          const sub = parts.length > 1 ? parts.slice(1).join(' - ') : '';
          return sub ? (
            <Badge variant="neutral">{sub}</Badge>
          ) : (
            <span className="text-xs text-text-muted">—</span>
          );
        },
      },
      {
        id: 'paidBy',
        header: lang === 'hi' ? 'खर्चकर्ता' : 'Paid By',
        headerEn: 'Paid By',
        headerHi: 'खर्चकर्ता',
        exportValue: (r) => r.paidBy,
        accessor: (r) => (
          <span className="text-xs font-medium text-text-secondary">
            {r.paidBy}
          </span>
        ),
      },
      {
        id: 'mode',
        header: lang === 'hi' ? 'माध्यम' : 'Payment Mode',
        headerEn: 'Payment Mode',
        headerHi: 'माध्यम',
        exportValue: (r) => r.paymentMode,
        accessor: (r) => (
          <Badge variant={r.paymentMode === 'CASH' ? 'success' : 'brand'}>
            {r.paymentMode === 'CASH'
              ? (lang === 'hi' ? 'नकद (Cash)' : 'Cash')
              : (lang === 'hi' ? 'बैंक / ऑनलाइन' : 'Bank / Online')}
          </Badge>
        ),
      },
      {
        id: 'amount',
        header: lang === 'hi' ? 'खर्च राशि' : 'Amount',
        headerEn: 'Amount',
        headerHi: 'खर्च राशि',
        accessorKey: 'amount',
        exportValue: (r) => Number(r.amount || 0),
        accessor: (r) => (
          <span className="font-bold text-rose-600 text-xs font-mono">
            {formatCurrency(r.amount)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: lang === 'hi' ? 'कार्य' : 'Actions',
        accessor: (r) => (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setImageViewTarget(r)}
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                r.receiptPhotoUrl
                  ? 'text-brand hover:bg-brand-subtle'
                  : 'text-text-muted hover:text-text-primary hover:bg-page'
              }`}
              title={r.receiptPhotoUrl ? 'View Receipt Photo' : 'View / Upload Receipt Photo'}
            >
              <Eye className="w-4 h-4" />
            </button>
            <Link
              href={`/factory/expenses/edit/${r.id}`}
              className="p-1.5 text-text-muted hover:text-brand hover:bg-brand-subtle rounded transition-colors"
              title={lang === 'hi' ? 'संशोधित करें' : 'Edit'}
            >
              <Edit className="w-4 h-4" />
            </Link>
            <button
              onClick={() => setDeleteId(r.id)}
              className="p-1.5 text-text-muted hover:text-danger hover:bg-danger-subtle rounded transition-colors"
              title={lang === 'hi' ? 'हटाएं' : 'Delete'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ),
      },
    ],
    [lang]
  );

  const statementModalData = useMemo<DailyStatementModalData | null>(() => {
    const opening = daybookData ? daybookData.openingBalance : 0;
    const inward = daybookData?.dayCashInward || [];
    const totalInflow = daybookData ? daybookData.totalInwardToday : 0;
    const grossCash = opening + totalInflow;

    const dayExps = daybookData?.dayExpenses || [];
    const totalOutflow = daybookData ? daybookData.totalExpensesToday : 0;
    const closing = grossCash - totalOutflow;

    return {
      statementNo: `EXP-STMT-${daybookDate.replace(/-/g, '')}`,
      statementDate: daybookDate,
      openingBalance: opening,
      inflowEntries: inward.map((inw) => ({
        id: inw.id,
        source: inw.personName,
        remarks: inw.remarks,
        mode: 'Cash',
        amount: Number(inw.amount) || 0,
      })),
      totalInflowToday: totalInflow,
      grossAvailableCash: grossCash,
      expenseEntries: dayExps.map((exp) => ({
        id: exp.id,
        category: exp.expenseHead,
        remarks: exp.remarks,
        paidBy: exp.paidBy,
        mode: exp.paymentMode === 'CASH' ? 'Cash' : (exp.paymentMode || 'Cash'),
        amount: Number(exp.amount) || 0,
      })),
      totalOutflowToday: totalOutflow,
      closingBalance: closing,
      divisionName: 'Factory Division (Main Plant)',
      cashierName: 'Cashier / Store Munim',
      managerName: 'Factory Manager',
    };
  }, [daybookData, daybookDate]);

  return (
    <AppShell activeNav="factory-expenses">
      <div className="space-y-6">
        <div className="print:hidden">
          <PageHeader
            breadcrumbs={[
              { label: 'Factory', href: '/factory/dashboard' },
              { label: lang === 'hi' ? 'दैनिक फैक्ट्री खर्च' : 'Daily Cashbook & Expenses' },
            ]}
            title={lang === 'hi' ? 'दैनिक फैक्ट्री खर्च एवं रोकड़ बही' : 'Daily Cashbook & Factory Expenses'}
            description={
              lang === 'hi'
                ? 'दैनिक रोकड़ रोजनामचा, पेटी कैश, डीजल, मजदूरी भुगतान और वास्तविक रोकड़ मिलान'
                : 'Daily cashbook, petty cash tracking, diesel fuel, labour payouts, and physical cash reconciliation'
            }
            rules={[
              lang === 'hi' ? 'नकद जमा व आमद दर्ज करने हेतु "Cash Inward" टैब का उपयोग करें।' : 'Record party deposits, receipts, or owner petty cash in the Cash Inward tab.',
              lang === 'hi' ? 'दैनिक फैक्ट्री खर्च (डीजल, मजदूरी, मरम्मत) दर्ज करने हेतु "Record Expense" पर जाएं।' : 'Record factory expenses (diesel, labour, parts, food) with receipts in Record Expense.',
              lang === 'hi' ? 'अंतिम शेष राशि स्वतः अगले दिन की "Opening Balance" बनकर आगे बढ़ती है।' : 'Daily closing balance automatically rolls over as opening cash balance for the next business day.',
            ]}
            actions={
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  variant={activeTab === 'daybook' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setActiveTab('daybook')}
                  icon={<BookOpen className="w-4 h-4" />}
                >
                  Daily Cashbook
                </Button>
                <Button
                  variant={activeTab === 'daywise' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setActiveTab('daywise')}
                  icon={<Calendar className="w-4 h-4 text-brand" />}
                >
                  {lang === 'hi' ? 'तारीख व रेंज सारांश' : 'Day-Wise & Particular Date'}
                </Button>
                <Button
                  variant={activeTab === 'cashInward' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => {
                    setInwardDate(daybookDate);
                    setActiveTab('cashInward');
                  }}
                  icon={<TrendingUp className="w-4 h-4 text-emerald-600" />}
                >
                  Cash Inward
                </Button>
                <Button
                  variant={activeTab === 'expense' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => {
                    setExpenseDate(daybookDate);
                    setActiveTab('expense');
                  }}
                  icon={<Plus className="w-4 h-4 text-rose-600" />}
                >
                  Record Expense
                </Button>
                <Button
                  variant={activeTab === 'register' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setActiveTab('register')}
                  icon={<Layers className="w-4 h-4" />}
                >
                  Expense Register
                </Button>
              </div>
            }
          />
        </div>

        {/* 4 Standard Theme KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 print:hidden">
          <KpiCard
            title={lang === 'hi' ? 'शुरुआती रोकड़ शेष' : 'Opening Cash Balance'}
            value={formatCurrency(activeOpening)}
            subtext={
              activeTab === 'daybook'
                ? (lang === 'hi' ? 'पूर्व दिवस से बची रोकड़' : 'B/F from prior business day')
                : (lang === 'hi' ? 'प्रारंभिक उपलब्ध राशि' : 'Carried forward petty balance')
            }
            icon={<Wallet className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={
              activeTab === 'daybook'
                ? (lang === 'hi' ? 'आज की नकद आमद' : 'Today Cash Inflow')
                : isParticularSingleDate && activeTab === 'daywise'
                ? (lang === 'hi' ? 'चयनित दिन की आमद' : 'Selected Date Inflow')
                : (lang === 'hi' ? 'कुल नकद आमद (अवधि)' : 'Period Cash Inflow')
            }
            value={formatCurrency(activeInflow)}
            subtext={
              activeTab === 'daybook'
                ? `${daybookData?.dayCashInward.length || 0} ${lang === 'hi' ? 'रसीदें प्राप्त' : 'receipts recorded'}`
                : (lang === 'hi' ? 'अवधि में प्राप्त आमद' : 'Receipts in selected period')
            }
            icon={<TrendingUp className="w-4 h-4 text-emerald-600" />}
          />
          <KpiCard
            title={
              activeTab === 'daybook'
                ? (lang === 'hi' ? 'आज का कुल खर्च' : 'Today Cash Outflow')
                : isParticularSingleDate && activeTab === 'daywise'
                ? (lang === 'hi' ? 'चयनित दिन का खर्च' : 'Selected Date Expense')
                : (lang === 'hi' ? 'कुल खर्च (अवधि)' : 'Period Cash Outflow')
            }
            value={formatCurrency(activeOutflow)}
            subtext={
              activeTab === 'daybook'
                ? `${daybookData?.dayExpenses.length || 0} ${lang === 'hi' ? 'खर्च वाउचर' : 'expense vouchers paid'}`
                : `${periodStats.voucherCount} ${lang === 'hi' ? 'वाउचर दर्ज' : 'operating vouchers'}`
            }
            icon={<TrendingDown className="w-4 h-4 text-rose-600" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'हाथ में अंतिम शेष' : 'Closing Cash in Hand'}
            value={formatCurrency(activeClosing)}
            subtext={lang === 'hi' ? 'तिजोरी में शुद्ध रोकड़' : 'Reconciled cash in drawer'}
            icon={<IndianRupee className="w-4 h-4 text-brand" />}
          />
        </div>

        {/* Success Screen */}
        {successData && (
          <SuccessScreen
            title={lang === 'hi' ? 'प्रविष्टि सफलतापूर्वक सहेजी गई!' : 'Entry Saved Successfully!'}
            message={`${lang === 'hi' ? 'विवरण' : 'Particulars'}: ${successData.head} | ${lang === 'hi' ? 'राशि' : 'Amount'}: ${successData.amount}`}
            primaryButtonText={lang === 'hi' ? 'दैनिक रोकड़ बही देखें' : 'View Daily Cashbook'}
            primaryButtonTextHi="दैनिक रोकड़ बही देखें"
            onPrimaryClick={handleResetForm}
            secondaryButtonText={lang === 'hi' ? 'अन्य एंट्री जोड़ें' : 'Add Another Entry'}
            secondaryButtonTextHi="अन्य एंट्री जोड़ें"
            onSecondaryClick={() => {
              setSuccessData(null);
            }}
          />
        )}

        {/* Global Expense Head Search Bar */}
        {!successData && (
          <div className="p-3 bg-surface rounded-xl border border-border shadow-xs space-y-3 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  list="factory-expense-heads-list"
                  value={headSearch}
                  onChange={(e) => setHeadSearch(e.target.value)}
                  placeholder={
                    lang === 'hi'
                      ? 'किसी भी खर्च मद (Head) को खोजें (जैसे Diesel, Labour, Maintenance)...'
                      : 'Search any Expense Head (e.g. Diesel, Labour, Maintenance)...'
                  }
                  className="w-full h-9 pl-9 pr-9 bg-page border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-brand transition-colors"
                />
                <datalist id="factory-expense-heads-list">
                  {uniqueExpenseHeads.map((h) => (
                    <option key={h.name} value={h.name} />
                  ))}
                </datalist>
                {headSearch && (
                  <button
                    type="button"
                    onClick={() => setHeadSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {uniqueExpenseHeads.length > 0 && (
                <select
                  value={
                    uniqueExpenseHeads.some(
                      (h) => h.name.toLowerCase() === headSearch.trim().toLowerCase()
                    )
                      ? uniqueExpenseHeads.find(
                          (h) => h.name.toLowerCase() === headSearch.trim().toLowerCase()
                        )!.name
                      : ''
                  }
                  onChange={(e) => setHeadSearch(e.target.value)}
                  className="h-9 px-3 bg-page border border-border rounded-lg text-xs font-medium text-text-primary focus:outline-none focus:border-brand sm:w-64"
                >
                  <option value="">
                    {lang === 'hi' ? '— सभी खर्च मद (Heads) —' : '— Select Expense Head —'}
                  </option>
                  {uniqueExpenseHeads.map((h) => (
                    <option key={h.name} value={h.name}>
                      {h.name} ({formatCurrency(h.total)})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Matched Head Full Ledger Results */}
            {headSearch.trim() !== '' && (
              <div className="border-t border-border pt-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-text-primary">
                      {lang === 'hi' ? 'खोज परिणाम:' : 'Head Results:'} &ldquo;{headSearch.trim()}&rdquo;
                    </span>
                    <Badge variant="neutral">{headSearchResults.length} Vouchers</Badge>
                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-xs font-bold font-mono">
                      Total: {formatCurrency(headSearchTotals.total)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-[11px] font-semibold font-mono">
                      Cash: {formatCurrency(headSearchTotals.cash)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[11px] font-semibold font-mono">
                      Bank/UPI: {formatCurrency(headSearchTotals.bank)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHeadSearch('')}
                    className="text-xs text-brand font-semibold hover:underline cursor-pointer"
                  >
                    {lang === 'hi' ? 'खोज हटाएं' : 'Clear Filter'}
                  </button>
                </div>

                {headSearchResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-text-muted border border-dashed border-border rounded-lg">
                    {lang === 'hi'
                      ? 'इस मद के लिए कोई खर्च एंट्री नहीं मिली।'
                      : 'No expense entries found for this head.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-border rounded-lg max-h-96 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-page sticky top-0 border-b border-border z-10">
                        <tr>
                          <th className="p-2.5 font-semibold text-text-muted">Date</th>
                          <th className="p-2.5 font-semibold text-text-muted">Expense Head</th>
                          <th className="p-2.5 font-semibold text-text-muted">Details / Paid By</th>
                          <th className="p-2.5 font-semibold text-text-muted">Mode</th>
                          <th className="p-2.5 font-semibold text-text-muted text-right">Amount</th>
                          <th className="p-2.5 font-semibold text-text-muted text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {headSearchResults.map((exp) => (
                          <tr key={exp.id} className="hover:bg-page/60">
                            <td className="p-2.5 font-mono text-text-muted whitespace-nowrap">
                              {formatDate(exp.expenseDate)}
                            </td>
                            <td className="p-2.5 font-semibold text-text-primary">
                              {exp.expenseHead}
                            </td>
                            <td className="p-2.5 text-text-secondary">
                              <div>{exp.remarks || '—'}</div>
                              {exp.paidBy && (
                                <div className="text-[11px] text-text-muted">By: {exp.paidBy}</div>
                              )}
                            </td>
                            <td className="p-2.5">
                              <Badge variant={exp.paymentMode === 'CASH' ? 'warning' : 'info'}>
                                {exp.paymentMode}
                              </Badge>
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold text-rose-600 whitespace-nowrap">
                              {formatCurrency(exp.amount)}
                            </td>
                            <td className="p-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {exp.receiptPhotoUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setImageViewTarget(exp)}
                                    className="p-1 text-text-muted hover:text-brand cursor-pointer"
                                    title="View Receipt"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <Link
                                  href={`/factory/expenses/edit/${exp.id}`}
                                  className="p-1 text-text-muted hover:text-brand"
                                  title="Edit"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => setDeleteId(exp.id)}
                                  className="p-1 text-text-muted hover:text-danger cursor-pointer"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 0: DAYBOOK STATEMENT SHEET VIEW */}
        {activeTab === 'daybook' && !successData && (
          <div className="space-y-4">
            {/* Daybook Date Navigation Bar */}
            <div className="p-3 bg-surface rounded-xl border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handlePrevDay}
                  icon={<ArrowLeft className="w-3.5 h-3.5" />}
                >
                  <span>{lang === 'hi' ? 'पिछला दिन' : 'Prev Day'}</span>
                </Button>
                <div className="relative">
                  <input
                    type="date"
                    value={daybookDate}
                    onChange={(e) => setDaybookDate(e.target.value)}
                    className="px-3 py-1.5 border border-border rounded-lg text-sm font-semibold bg-page text-text-primary outline-none focus:border-brand"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleNextDay}
                  icon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  <span>{lang === 'hi' ? 'अगला दिन' : 'Next Day'}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleToday}
                >
                  <span>{lang === 'hi' ? 'आज' : 'Today'}</span>
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowStatementModal(true)}
                  icon={<Printer className="w-3.5 h-3.5 text-text-muted" />}
                >
                  <span>{lang === 'hi' ? 'प्रिंट प्रपत्र' : 'Print Statement'}</span>
                </Button>
              </div>
            </div>

            {/* Visual Cash Flow Equation Summary */}
            <div className="p-4 rounded-xl border border-border bg-page flex flex-wrap items-center justify-between gap-3 text-xs print:hidden shadow-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-text-muted">
                  {lang === 'hi' ? 'रोकड़ समीकरण:' : 'Cash Equation:'}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-surface border border-border font-mono font-bold text-text-primary shadow-2xs">
                  {lang === 'hi' ? 'शुरुआती' : 'Opening'}: {formatCurrency(activeOpening)}
                </span>
                <span className="font-extrabold text-emerald-600 text-sm">+</span>
                <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-mono font-bold shadow-2xs">
                  {lang === 'hi' ? 'आमद' : 'Inflow'}: {formatCurrency(activeInflow)}
                </span>
                <span className="font-extrabold text-rose-600 text-sm">-</span>
                <span className="px-2.5 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-mono font-bold shadow-2xs">
                  {lang === 'hi' ? 'खर्च' : 'Outflow'}: {formatCurrency(activeOutflow)}
                </span>
                <span className="font-extrabold text-brand text-sm">=</span>
                <span className="px-3 py-1 rounded-md bg-brand/10 border border-brand/30 text-brand font-mono font-extrabold text-sm shadow-2xs">
                  {lang === 'hi' ? 'शुद्ध रोकड़' : 'Net Cash in Hand'}: {formatCurrency(activeClosing)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  {lang === 'hi' ? 'संतुलित एवं सत्यापित' : 'Audited & Balanced'}
                </span>
              </div>
            </div>

            {/* THE ENTERPRISE CASHBOOK STATEMENT CARD */}
            <Card className="p-6 sm:p-8 border border-border shadow-xs space-y-6 bg-surface print:p-0 print:border-none print:shadow-none print:bg-white print:text-black">
              {/* Enterprise Header */}
              <div className="pb-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:border-neutral-800">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-muted mb-1 print:text-neutral-700">
                    <Building2 className="w-4 h-4 text-brand print:text-black" />
                    <span>MOLDINS MANUFACTURING ERP • FACTORY DIVISION</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight print:text-black">
                    {lang === 'hi' ? 'दैनिक रोकड़ रोजनामचा (आमद-खर्च विवरण)' : 'Daily Cash & Expense Statement'}
                  </h2>
                  <div className="text-xs text-text-secondary mt-0.5 print:text-neutral-800">
                    {lang === 'hi' ? 'दिनांक:' : 'Statement Date:'}{' '}
                    <span className="font-semibold text-text-primary print:text-black">{formatDate(daybookDate)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 print:hidden">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowStatementModal(true)}
                    icon={<Printer className="w-3.5 h-3.5 text-text-muted" />}
                  >
                    <span>{lang === 'hi' ? 'प्रिंट प्रपत्र' : 'Print Statement'}</span>
                  </Button>
                  <div className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'संतुलित एवं सत्यापित' : 'Audited & Balanced'}</span>
                  </div>
                </div>
              </div>

              {/* 2 MAIN COLUMNS: Left = Cash Inflow (Receipts & Opening) | Right = Cash Outflow (Expenses) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:grid-cols-2 print:gap-4">
                {/* LEFT COLUMN: CASH INFLOW (RECEIPTS & OPENING) */}
                <div className="flex flex-col justify-between rounded-xl border border-border p-5 bg-page/40 space-y-4">
                  <div>
                    <div className="flex items-center justify-between pb-3 mb-4 border-b border-border">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                          <TrendingUp className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-bold text-sm text-text-primary">
                            {lang === 'hi' ? 'रोकड़ आमद व प्राप्ति (Cash Inflow)' : 'Cash Inflow (Receipts & Opening)'}
                          </h3>
                          <div className="text-[11px] text-text-muted">
                            {lang === 'hi' ? 'शुरुआती रो. बाकी, पार्टी जमा व बैंक समायोजन' : 'B/F opening balance, customer deposits & receipts'}
                          </div>
                        </div>
                      </div>
                      <Badge variant="success">
                        {(daybookData?.dayCashInward.length || 0) + 1} {lang === 'hi' ? 'प्रविष्टियां' : 'Entries'}
                      </Badge>
                    </div>

                    <div className="space-y-2.5">
                      {/* Pinned Opening Balance Row */}
                      <div className="p-3.5 rounded-lg bg-surface border border-amber-300/80 dark:border-amber-700/60 shadow-2xs flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-md bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                            ★
                          </div>
                          <div>
                            <div className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                              <span>{lang === 'hi' ? 'रो. बाकी (Opening Balance)' : 'Opening Cash Balance (B/F)'}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-medium">
                                {lang === 'hi' ? 'पिछली बाकी' : 'Prior Day Balance'}
                              </span>
                            </div>
                            <div className="text-[11px] text-text-muted mt-0.5">
                              {lang === 'hi' ? 'पूर्व दिवस से बची रोकड़ राशि' : 'Cash carried forward from prior business day'}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-sm text-text-primary font-mono">
                            {formatCurrency(daybookData?.openingBalance || 0)}
                          </div>
                          {(daybookData?.openingBalance || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('cashInward')}
                              className="text-[10px] text-brand hover:underline mt-0.5 inline-block print:hidden cursor-pointer"
                            >
                              {lang === 'hi' ? 'पुरानी एंट्री देखें / हटाएं' : 'Manage Prior Entries'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inflow Line Items */}
                      {daybookData?.dayCashInward.map((inw, idx) => (
                        <div
                          key={inw.id}
                          className="p-3 rounded-lg bg-surface border border-border shadow-2xs hover:border-emerald-300 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <span className="w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-xs text-text-primary whitespace-normal break-words">
                                {inw.personName}
                              </div>
                              {inw.remarks && (
                                <div className="text-[11px] text-text-muted whitespace-normal break-words mt-0.5">
                                  {inw.remarks}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-bold text-sm text-emerald-600 font-mono">
                              +{formatCurrency(inw.amount)}
                            </div>
                            <button
                              type="button"
                              onClick={() => setDeleteInwardId(inw.id)}
                              className="text-[10px] text-text-muted hover:text-danger hover:underline mt-0.5 inline-block print:hidden"
                            >
                              {lang === 'hi' ? 'हटाएं' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      ))}

                      {(daybookData?.dayCashInward.length || 0) === 0 && (
                        <div className="p-4 text-center text-text-muted text-xs border border-dashed border-border rounded-lg bg-surface/60">
                          <div>{lang === 'hi' ? 'आज कोई अतिरिक्त नकद आमद दर्ज नहीं है।' : 'No additional cash receipts recorded for this date.'}</div>
                          <button
                            type="button"
                            onClick={() => {
                              setInwardDate(daybookDate);
                              setActiveTab('cashInward');
                            }}
                            className="inline-flex items-center gap-1 mt-2 text-emerald-600 font-semibold hover:underline print:hidden"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{lang === 'hi' ? 'नकद आमद जोड़ें' : 'Add Cash Inward'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Left Column Subtotal Bar */}
                  <div className="pt-3 border-t border-border space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-text-secondary">
                      <span>{lang === 'hi' ? 'आज की कुल आमद (Today Receipts):' : "Today's Receipts:"}</span>
                      <span className="font-mono font-semibold text-emerald-600">
                        +{formatCurrency(daybookData?.totalInwardToday || 0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-bold text-sm pt-1.5 border-t border-border">
                      <span className="text-text-primary">
                        {lang === 'hi' ? 'कुल उपलब्ध रोकड़ (Gross Cash):' : 'Gross Available Cash:'}
                      </span>
                      <span className="text-base text-emerald-700 dark:text-emerald-400 font-mono font-extrabold">
                        {formatCurrency(daybookData?.totalGrossInward || 0)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: CASH OUTFLOW (EXPENSES) */}
                <div className="flex flex-col justify-between rounded-xl border border-border p-5 bg-page/40 space-y-4">
                  <div>
                    <div className="flex items-center justify-between pb-3 mb-4 border-b border-border">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center">
                          <TrendingDown className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-bold text-sm text-text-primary">
                            {lang === 'hi' ? 'दैनिक फैक्ट्री खर्च (Cash Outflow)' : 'Cash Outflow (Expenses)'}
                          </h3>
                          <div className="text-[11px] text-text-muted">
                            {lang === 'hi' ? 'डीजल, मजदूरी, मरम्मत व अन्य दैनिक भुगतान' : 'Diesel, labour payouts, repairs & operating costs'}
                          </div>
                        </div>
                      </div>
                      <Badge variant="danger">
                        {daybookData?.dayExpenses.length || 0} {lang === 'hi' ? 'वाउचर' : 'Vouchers'}
                      </Badge>
                    </div>

                    {daybookLoading ? (
                      <div className="p-8 text-center text-text-muted text-xs">
                        {lang === 'hi' ? 'लोड हो रहा है...' : 'Loading expense records...'}
                      </div>
                    ) : (daybookData?.dayExpenses.length || 0) === 0 ? (
                      <div className="p-8 text-center text-text-muted text-xs border border-dashed border-border rounded-lg bg-surface/60">
                        <ReceiptIndianRupee className="w-6 h-6 mx-auto mb-2 text-text-muted opacity-40" />
                        <div>{lang === 'hi' ? 'इस तिथि पर कोई खर्च वाउचर दर्ज नहीं है।' : 'No expense vouchers recorded for this date.'}</div>
                        <button
                          type="button"
                          onClick={() => {
                            setExpenseDate(daybookDate);
                            setActiveTab('expense');
                          }}
                          className="inline-flex items-center gap-1 mt-3 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors print:hidden"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'नया खर्च दर्ज करें' : 'Record Expense'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {daybookData?.dayExpenses.map((exp, idx) => (
                          <div
                            key={exp.id}
                            className="p-3 rounded-lg bg-surface border border-border shadow-2xs hover:border-rose-300 transition-colors flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <span className="w-6 h-6 rounded-md bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-xs text-text-primary whitespace-normal break-words">
                                  {exp.expenseHead}
                                </div>
                                {exp.remarks && (
                                  <div className="text-[11px] text-text-muted whitespace-normal break-words mt-0.5">
                                    {exp.remarks}
                                  </div>
                                )}
                                <div className="text-[10px] text-text-muted flex items-center gap-1.5 mt-0.5">
                                  <span>{exp.paidBy}</span>
                                  <span>•</span>
                                  <span className="font-medium">
                                    {exp.paymentMode === 'CASH'
                                      ? (lang === 'hi' ? 'नकद' : 'Cash')
                                      : (lang === 'hi' ? 'बैंक' : 'Bank')}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-bold text-sm text-rose-600 font-mono">
                                -{formatCurrency(exp.amount)}
                              </div>
                              <div className="flex items-center justify-end gap-2 mt-0.5 print:hidden">
                                <button
                                  type="button"
                                  onClick={() => setImageViewTarget(exp)}
                                  className={`text-[10px] hover:underline inline-flex items-center gap-0.5 cursor-pointer ${
                                    exp.receiptPhotoUrl ? 'text-brand font-medium' : 'text-text-muted hover:text-brand'
                                  }`}
                                  title={exp.receiptPhotoUrl ? 'View / Change Receipt Photo' : 'Attach Receipt Photo'}
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{exp.receiptPhotoUrl ? 'Photo' : '+ Photo'}</span>
                                </button>
                                <Link
                                  href={`/factory/expenses/edit/${exp.id}`}
                                  className="text-[10px] text-text-muted hover:text-brand hover:underline"
                                >
                                  Edit
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => setDeleteId(exp.id)}
                                  className="text-[10px] text-text-muted hover:text-danger hover:underline"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Column Subtotal Bar */}
                  <div className="pt-3 border-t border-border flex items-center justify-between font-bold text-sm">
                    <span className="text-text-primary">
                      {lang === 'hi' ? 'कुल खर्च (Total Outflow):' : 'Total Cash Outflow:'}
                    </span>
                    <span className="text-base text-rose-600 font-mono font-extrabold">
                      {formatCurrency(daybookData?.totalExpensesToday || 0)}
                    </span>
                  </div>
                </div>
              </div>

              {/* BOTTOM RECONCILIATION SUMMARY (ACCOUNTING EQUATION) */}
              <div className="p-5 rounded-xl bg-page border border-border shadow-xs space-y-4 print:bg-white print:border-neutral-800 print:text-black">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-text-primary flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-brand" />
                      <span>{lang === 'hi' ? 'दैनिक रोकड़ मिलान एवं हिसाब (Daily Cash Reconciliation)' : 'Daily Cashbook Reconciliation'}</span>
                    </div>
                    <p className="text-xs text-text-muted max-w-xl">
                      {lang === 'hi'
                        ? 'कुल उपलब्ध रोकड़ (शुरुआती शेष + आज की आवक) में से आज का कुल खर्च घटाने के बाद हाथ में बची वास्तविक शुद्ध रोकड़।'
                        : 'Reconciled physical closing cash in hand calculated as Gross Inflow (Opening Balance + Today Receipts) minus Today Expenses.'}
                    </p>
                  </div>

                  {/* Mathematical Reconciliation Box */}
                  <div className="p-4 bg-surface rounded-xl border border-border shadow-xs font-mono text-sm space-y-2 min-w-[280px]">
                    <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                      <span>{lang === 'hi' ? 'कुल उपलब्ध आमद' : 'Gross Available Cash'}:</span>
                      <span className="font-bold">{formatCurrency(daybookData?.totalGrossInward || 0)}</span>
                    </div>
                    <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
                      <span>{lang === 'hi' ? '- कुल दैनिक खर्च' : '- Total Daily Expenses'}:</span>
                      <span className="font-bold">- {formatCurrency(daybookData?.totalExpensesToday || 0)}</span>
                    </div>
                    <div className="border-t border-border pt-2 flex items-center justify-between font-extrabold text-base text-brand">
                      <span>{lang === 'hi' ? '= हाथ में शुद्ध रोकड़' : '= Net Closing Cash'}:</span>
                      <span>{formatCurrency(daybookData?.closingBalance || 0)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-secondary">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {lang === 'hi'
                        ? `यह शेष राशि ${formatCurrency(daybookData?.closingBalance || 0)} स्वतः अगले कार्य दिवस की शुरुआती रो. बाकी (Opening Balance) बनेगी।`
                        : `Closing balance of ${formatCurrency(daybookData?.closingBalance || 0)} will automatically carry forward as opening balance for the next business day.`}
                    </span>
                  </div>
                  <div className="font-mono text-text-muted flex items-center gap-6">
                    <span>{lang === 'hi' ? 'हस्ताक्षर मुंशी:' : 'Cashier / Store Keeper:'} ____________</span>
                    <span>{lang === 'hi' ? 'हस्ताक्षर प्रबंधक:' : 'Factory Manager:'} ____________</span>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* TAB: DAY-WISE SUMMARY WITH PARTICULAR DATE & CUSTOM RANGE */}
        {activeTab === 'daywise' && !successData && (
          <div className="space-y-4">
            <Card className="p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-brand" />
                    <span>
                      {lang === 'hi'
                        ? 'दिन-वार खर्च विवरण (खास तारीख या रेंज)'
                        : 'Daily Expense Breakdown (Particular Date or Range)'}
                    </span>
                  </h2>
                  <p className="text-xs text-text-muted mt-0.5">
                    {lang === 'hi'
                      ? 'किसी एक खास तारीख का डेटा देखने के लिए "Particular Date" चुनें, या दो तारीखों के बीच की रिपोर्ट देखें'
                      : 'Pick a Particular Date for one day, or choose From – To for a custom date range'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRangeFromDate('');
                      setRangeToDate('');
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      !rangeFromDate && !rangeToDate
                        ? 'bg-brand text-white border-brand'
                        : 'bg-page text-text-secondary border-border hover:bg-surface'
                    }`}
                  >
                    {lang === 'hi' ? 'सभी तारीखें' : 'All Dates'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const t = new Date().toISOString().split('T')[0];
                      setRangeFromDate(t);
                      setRangeToDate(t);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      isParticularSingleDate && rangeFromDate === new Date().toISOString().split('T')[0]
                        ? 'bg-brand text-white border-brand'
                        : 'bg-page text-text-secondary border-border hover:bg-surface'
                    }`}
                  >
                    {lang === 'hi' ? 'आज' : 'Today'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const y = new Date(Date.now() - 86400000).toISOString().split('T')[0];
                      setRangeFromDate(y);
                      setRangeToDate(y);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      isParticularSingleDate && rangeFromDate === new Date(Date.now() - 86400000).toISOString().split('T')[0]
                        ? 'bg-brand text-white border-brand'
                        : 'bg-page text-text-secondary border-border hover:bg-surface'
                    }`}
                  >
                    {lang === 'hi' ? 'कल' : 'Yesterday'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const past = new Date(Date.now() - 7 * 86400000);
                      setRangeFromDate(past.toISOString().split('T')[0]);
                      setRangeToDate(now.toISOString().split('T')[0]);
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold border bg-page text-text-secondary border-border hover:bg-surface transition-colors cursor-pointer"
                  >
                    {lang === 'hi' ? '7 दिन' : 'Last 7 Days'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const past = new Date(Date.now() - 30 * 86400000);
                      setRangeFromDate(past.toISOString().split('T')[0]);
                      setRangeToDate(now.toISOString().split('T')[0]);
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold border bg-page text-text-secondary border-border hover:bg-surface transition-colors cursor-pointer"
                  >
                    {lang === 'hi' ? '30 दिन' : 'Last 30 Days'}
                  </button>
                </div>
              </div>

              {/* Single Particular Date Picker + From/To Range Row */}
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-page/70 border border-border">
                <div className="flex items-center gap-2 pr-3 sm:border-r border-border">
                  <label className="text-xs font-bold text-brand whitespace-nowrap">
                    {lang === 'hi' ? 'खास तारीख (Single Date):' : 'Particular Date:'}
                  </label>
                  <input
                    type="date"
                    value={isParticularSingleDate ? rangeFromDate : ''}
                    onChange={(e) => {
                      const d = e.target.value;
                      setRangeFromDate(d);
                      setRangeToDate(d);
                    }}
                    className="h-8 px-2.5 bg-surface border border-brand/50 rounded-lg text-xs font-semibold text-text-primary outline-none focus:border-brand"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
                    {lang === 'hi' ? 'या रेंज:' : 'Or Range:'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs font-semibold text-text-muted">From:</label>
                    <input
                      type="date"
                      value={rangeFromDate}
                      onChange={(e) => setRangeFromDate(e.target.value)}
                      className="h-8 px-2.5 bg-surface border border-border rounded-lg text-xs font-semibold text-text-primary outline-none focus:border-brand"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs font-semibold text-text-muted">To:</label>
                    <input
                      type="date"
                      value={rangeToDate}
                      onChange={(e) => setRangeToDate(e.target.value)}
                      className="h-8 px-2.5 bg-surface border border-border rounded-lg text-xs font-semibold text-text-primary outline-none focus:border-brand"
                    />
                  </div>
                </div>
              </div>

              {/* Total in Selected Particular Date / Range */}
              <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                  {isParticularSingleDate
                    ? `${lang === 'hi' ? 'खास तारीख' : 'Particular Date'}: ${formatDate(rangeFromDate)} (${periodStats.voucherCount} ${lang === 'hi' ? 'एंट्री' : 'entries'})`
                    : rangeFromDate || rangeToDate
                    ? `Selected Date Range Total (${dailyExpenseSummary.length} active days • ${periodStats.voucherCount} entries)`
                    : `All Recorded Days Total (${dailyExpenseSummary.length} active days • ${periodStats.voucherCount} entries)`}
                </div>
                <div className="flex items-center gap-3">
                  {isParticularSingleDate && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setDaybookDate(rangeFromDate);
                        setActiveTab('daybook');
                      }}
                    >
                      {lang === 'hi' ? 'इस दिन की रोजनामचा खोलें' : 'Open Daybook for This Date'}
                    </Button>
                  )}
                  <div className="text-lg font-extrabold font-mono text-rose-700 dark:text-rose-300">
                    {formatCurrency(rangeTotalExpense)}
                  </div>
                </div>
              </div>

              {dailyExpenseSummary.length === 0 ? (
                <div className="py-12 text-center text-sm text-text-muted">
                  No expense entries found in this date range.
                </div>
              ) : (
                <div className="space-y-4">
                  {dailyExpenseSummary.map((day) => (
                    <div key={day.date} className="border border-border rounded-xl overflow-hidden bg-surface">
                      {/* Day Header */}
                      <div className="p-3.5 bg-page/70 border-b border-border flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="px-3 py-1 rounded-lg bg-brand/10 text-brand font-bold text-xs font-mono">
                            {formatDate(day.date)}
                          </div>
                          <span className="text-xs font-semibold text-text-primary">
                            {day.count} {day.count === 1 ? 'Expense Entry' : 'Expense Entries'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <span className="text-[11px] text-text-muted mr-2">Total Day Expense:</span>
                            <span className="text-sm font-extrabold font-mono text-rose-600">
                              {formatCurrency(day.totalExpense)}
                            </span>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setDaybookDate(day.date);
                              setActiveTab('daybook');
                            }}
                          >
                            View Daybook
                          </Button>
                        </div>
                      </div>

                      {/* Full Itemized List for that Day */}
                      <div className="divide-y divide-border/60">
                        {day.items.map((it, idx) => (
                          <div key={it.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-page/40">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="w-5 h-5 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-text-primary whitespace-normal break-words">{it.head}</div>
                                <div className="text-[11px] text-text-muted whitespace-normal break-words">
                                  {it.paidBy} • {it.paymentMode}
                                  {it.remarks ? ` — ${it.remarks}` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono font-bold text-rose-600">
                                {formatCurrency(it.amount)}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setImageViewTarget({
                                      id: it.id,
                                      expenseDate: day.date,
                                      expenseHead: it.head,
                                      amount: it.amount,
                                      paidBy: it.paidBy,
                                      paymentMode: it.paymentMode,
                                      receiptPhotoUrl: it.receiptPhotoUrl || null,
                                      remarks: it.remarks || null,
                                    })
                                  }
                                  className={`text-[11px] hover:underline inline-flex items-center gap-0.5 cursor-pointer ${
                                    it.receiptPhotoUrl ? 'text-brand font-medium' : 'text-text-muted hover:text-brand'
                                  }`}
                                  title={it.receiptPhotoUrl ? 'View / Change Receipt Photo' : 'Attach Receipt Photo'}
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{it.receiptPhotoUrl ? 'Photo' : '+ Photo'}</span>
                                </button>
                                <Link
                                  href={`/factory/expenses/edit/${it.id}`}
                                  className="text-[11px] text-brand hover:underline"
                                >
                                  Edit
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => setDeleteId(it.id)}
                                  className="text-[11px] text-danger hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* TAB 1: CREATE EXPENSE FORM */}
        {activeTab === 'expense' && !successData && (
          <Card className="p-6 space-y-6">
            <div className="pb-4 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                  <Plus className="w-5 h-5 text-rose-600" />
                  <span>{lang === 'hi' ? 'नया दैनिक फैक्ट्री खर्च वाउचर' : 'Record Daily Factory Expense Voucher'}</span>
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  {lang === 'hi'
                    ? 'डीजल खरीद, फर्में भराई, लकड़ी ईंधन, चाय-नाश्ता, मरम्मत व अन्य आकस्मिक खर्च दर्ज करें'
                    : 'Record vehicle diesel, mould filling labour, wood fuel, staff tea, maintenance spares, or petty vouchers'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab('daybook')}
              >
                {lang === 'hi' ? 'रद्द करें' : 'Back to Cashbook'}
              </Button>
            </div>

            {errorMsg && (
              <div className="p-3.5 bg-danger-subtle border border-danger/30 rounded-lg text-danger text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreateExpense} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField label={lang === 'hi' ? 'दिनांक *' : 'Expense Date *'}>
                  <input
                    type="date"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'मुख्य खर्च हेड (Main Head) *' : 'Expense Main Head *'}>
                  <SearchSelect
                    options={mergedHeadOptions}
                    value={expenseHead}
                    onChange={(val) => {
                      setExpenseHead(val);
                      if (!val.toLowerCase().includes('purchase')) {
                        setSelectedPurchaseBillId('');
      setSelectedPartyId('');
      setSettlementDate('');
                      }
                    }}
                    allowQuickAdd
                    quickAddLabel={lang === 'hi' ? 'नया मुख्य हेड जोड़ें' : 'Add Main Head'}
                    quickAddTitle={lang === 'hi' ? 'नया मुख्य खर्च हेड जोड़ें' : 'Add Expense Main Head'}
                    quickAddPlaceholder={lang === 'hi' ? 'जैसे: Purchase, Fuel & Diesel' : 'e.g. Purchase, Fuel & Diesel'}
                    onQuickAdd={(text) => {
                      const clean = String(text || '').trim();
                      if (!clean) return;
                      setHeadOptions((prev) =>
                        prev.some((o) => o.value.toLowerCase() === clean.toLowerCase())
                          ? prev
                          : [...prev, { value: clean, label: clean, badge: 'Custom' }]
                      );
                      setExpenseHead(clean);
                    }}
                    placeholder={lang === 'hi' ? 'मुख्य हेड चुनें (जैसे: Purchase, Diesel)...' : 'Select main head (e.g. Purchase, Diesel)...'}
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'सब-हेड / विवरण (Sub-Head)' : 'Sub-Head / Party / Item'}>
                  <input
                    type="text"
                    value={expenseSubHead}
                    onChange={(e) => setExpenseSubHead(e.target.value)}
                    placeholder={
                      expenseHead.toLowerCase().includes('fuel') || expenseHead.toLowerCase().includes('diesel')
                        ? lang === 'hi' ? 'जैसे: Generator Diesel, Tractor 1166' : 'e.g. Generator Diesel, Tractor'
                        : expenseHead.toLowerCase().includes('purchase')
                        ? lang === 'hi' ? 'जैसे: सप्लायर / सामग्री नाम' : 'e.g. Supplier / Material'
                        : lang === 'hi' ? 'जैसे: JCB मरम्मत, बेल्ट, मज़दूरी' : 'e.g. Spares, Labour, Tea'
                    }
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'कुल खर्च राशि (₹) *' : 'Total Amount (₹) *'}>
                  <input
                    type="number"
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm font-bold text-rose-600 bg-surface focus:outline-none focus:border-brand font-mono"
                  />
                </FormField>
              </div>

              {expenseHead.toLowerCase().includes('purchase') && (
                <div className="p-4 rounded-xl border border-brand/30 bg-brand-subtle/10 space-y-2">
                  <label className="block text-xs font-bold text-brand uppercase">
                    {lang === 'hi' ? 'खरीद बिल से लिंक करें (Purchase Bill Link — Optional)' : 'Link to Purchase Bill (Record Payment Against Bill)'}
                  </label>
                  <select
                    value={selectedPurchaseBillId}
                    onChange={(e) => {
                      const billId = e.target.value;
                      setSelectedPurchaseBillId(billId);
                      const found = purchaseBills.find((b) => b.id === billId);
                      if (found) {
                        setExpenseSubHead(found.partyName);
                        setAmount(String(Number(found.totalAmount) || ''));
                        setRemarks((prev) => prev || `Payment against Bill #${found.billNumber || '—'}`);
                      }
                    }}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  >
                    <option value="">
                      {lang === 'hi' ? '-- खरीद बिल चुनें (यदि बिल के विरुद्ध भुगतान कर रहे हैं) --' : '-- Select Purchase Bill (if paying against a bill) --'}
                    </option>
                    {purchaseBills.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.partyName} — Bill #{b.billNumber || '—'} ({formatDate(b.billDate)}) — {formatCurrency(b.totalAmount)} [{b.paymentMode || 'BANK'}]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Quantity x Rate Calculator Toggle */}
              <div className="p-4 bg-page rounded-xl border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-text-primary flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useQtyRateCalc}
                      onChange={(e) => setUseQtyRateCalc(e.target.checked)}
                      className="rounded text-brand focus:ring-brand w-4 h-4"
                    />
                    <Calculator className="w-4 h-4 text-brand" />
                    <span>
                      {lang === 'hi'
                        ? 'मात्रा × भाव कैलकुलेटर (उदा. 50 नग × ₹14 = ₹700, 200 kg × ₹5 = ₹1,000)'
                        : 'Enable Qty × Rate Calculator (e.g. 50 Pcs × ₹14 = ₹700, 200 Kg × ₹5 = ₹1,000)'}
                    </span>
                  </label>
                  {useQtyRateCalc && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-brand/10 text-brand font-mono">
                      Calculated: ₹{(parseFloat(calcQty) || 0) * (parseFloat(calcRate) || 0)}
                    </span>
                  )}
                </div>

                {useQtyRateCalc && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-border/70">
                    <div>
                      <label className="text-[11px] font-medium text-text-muted block mb-1">
                        {lang === 'hi' ? 'मात्रा (Quantity)' : 'Quantity'}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={calcQty}
                        onChange={(e) => {
                          const q = e.target.value;
                          setCalcQty(q);
                          const total = (parseFloat(q) || 0) * (parseFloat(calcRate) || 0);
                          if (total > 0) setAmount(total.toString());
                        }}
                        placeholder="50"
                        className="w-full px-3 py-1.5 border border-border rounded-lg text-xs bg-surface text-text-primary outline-none focus:border-brand"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-text-muted block mb-1">
                        {lang === 'hi' ? 'इकाई (Unit)' : 'Unit'}
                      </label>
                      <select
                        value={calcUnit}
                        onChange={(e) => setCalcUnit(e.target.value)}
                        className="w-full px-3 py-1.5 border border-border rounded-lg text-xs bg-surface text-text-primary outline-none focus:border-brand"
                      >
                        <option value="Pcs">{lang === 'hi' ? 'नग (Pcs)' : 'Pcs'}</option>
                        <option value="Kg">{lang === 'hi' ? 'किलो (Kg)' : 'Kg'}</option>
                        <option value="Ltr">{lang === 'hi' ? 'लीटर (Ltr)' : 'Ltr'}</option>
                        <option value="Bags">{lang === 'hi' ? 'थैले (Bags)' : 'Bags'}</option>
                        <option value="Quintal">{lang === 'hi' ? 'क्विंटल (Quintal)' : 'Quintal'}</option>
                        <option value="Hours">{lang === 'hi' ? 'घंटे (Hours)' : 'Hours'}</option>
                        <option value="Days">{lang === 'hi' ? 'दिन (Days)' : 'Days'}</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-text-muted block mb-1">
                        {lang === 'hi' ? 'दर / भाव (₹)' : 'Unit Rate (₹)'}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={calcRate}
                        onChange={(e) => {
                          const r = e.target.value;
                          setCalcRate(r);
                          const total = (parseFloat(calcQty) || 0) * (parseFloat(r) || 0);
                          if (total > 0) setAmount(total.toString());
                        }}
                        placeholder="14"
                        className="w-full px-3 py-1.5 border border-border rounded-lg text-xs bg-surface text-text-primary outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label={lang === 'hi' ? 'खर्च करने वाला व्यक्ति (Paid By) *' : 'Paid By (Staff / Responsible Person) *'}>
                  <input
                    type="text"
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    placeholder={lang === 'hi' ? 'जैसे: रमेश स्टोर कीपर या अमानी' : 'e.g. Ramesh Store Keeper or Supervisor'}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'भुगतान प्रकार *' : 'Payment Method *'}>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  >
                    <option value="CASH">{lang === 'hi' ? 'नकद (Cash)' : 'Cash'}</option>
                    <option value="UPI">{lang === 'hi' ? 'UPI (Google Pay / PhonePe / Paytm)' : 'UPI / Online'}</option>
                    <option value="BANK">{lang === 'hi' ? 'बैंक ट्रांसफर (Bank Transfer)' : 'Bank Transfer'}</option>
                    <option value="CREDIT">{lang === 'hi' ? 'उधार (Credit / Due)' : 'Credit / Due'}</option>
                    <option value="DEBIT">{lang === 'hi' ? 'डेबिट (Debit)' : 'Debit'}</option>
                    <option value="CHEQUE">{lang === 'hi' ? 'चेक (Cheque)' : 'Cheque'}</option>
                  </select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label={lang === 'hi' ? 'पार्टी / ठेकेदार से जोड़ें (वैकल्पिक)' : 'Link Party / Contractor (Optional)'}>
                  <SearchSelect
                    options={partyOptions.map((p) => ({
                      value: p.id,
                      label: p.name,
                      badge: p.type,
                    }))}
                    value={selectedPartyId}
                    onChange={(val) => setSelectedPartyId(val)}
                    placeholder={lang === 'hi' ? 'क्रशर / सप्लायर / ठेकेदार चुनें...' : 'Select supplier / contractor...'}
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'पिछले हिसाब की तारीख (वैकल्पिक)' : 'Adjust in Date / Month (Optional)'}>
                  <input
                    type="date"
                    value={settlementDate}
                    onChange={(e) => setSettlementDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                  <p className="text-[11px] text-text-muted mt-1">
                    {lang === 'hi'
                      ? 'पिछले माह का बकाया चुकाने पर पुरानी तारीख चुनें (ताकि उस माह के खाते में घटे)'
                      : 'Optional: pick previous month date to adjust in that period ledger'}
                  </p>
                </FormField>
              </div>

              {/* Receipt photo capture */}
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  {lang === 'hi' ? 'बिल / रसीद या पेट्रोल पंप पर्ची की फोटो' : 'Invoice / Fuel Slip / Receipt Photo'}
                </label>
                <PhotoCapture
                  category="FACTORY_EXPENSE"
                  onUploadingChange={setPhotoUploading}
                  onPhotoCaptured={(data: PhotoCaptureData) => setPhotoData(data)}
                  labelHi={lang === 'hi' ? 'रसीद फोटो खींचें' : 'Capture Receipt Photo'}
                />
              </div>

              <FormField label={lang === 'hi' ? 'खर्च विवरण (Expense Description)' : 'Expense Description'}>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: फर्में भराई 50 नग, बेल्ट रिपेयर, या डीजल गाड़ी 1166' : 'e.g. Belt repair, Mould filling 50 pcs, or Diesel 1166'}
                  className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                />
              </FormField>

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('daybook')}
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={submitting || photoUploading}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                >
                  {lang === 'hi' ? 'खर्च वाउचर सहेजें' : 'Save Expense Voucher'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* TAB 2: CASH INWARD (RECEIPTS) */}
        {activeTab === 'cashInward' && !successData && (
          <div className="space-y-6">
          <Card className="p-6 space-y-6">
            <div className="pb-4 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-emerald-600" />
                  <span>{lang === 'hi' ? 'नकद आमद / आवक दर्ज करें' : 'Record Cash Inward / Receipt'}</span>
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  {lang === 'hi'
                    ? 'पार्टी से प्राप्त रोकड़, कार्ड से डीजल समायोजन या मालिक द्वारा पेटी कैश जमा'
                    : 'Record customer party receipts, diesel card reimbursements, or cash from factory owner'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab('daybook')}
              >
                {lang === 'hi' ? 'रद्द करें' : 'Back to Cashbook'}
              </Button>
            </div>

            <form onSubmit={handleCashInward} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField label={lang === 'hi' ? 'प्राप्ति दिनांक *' : 'Receipt Date *'}>
                  <input
                    type="date"
                    value={inwardDate}
                    onChange={(e) => setInwardDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'स्रोत / पार्टी का नाम *' : 'Source / Party Name *'}>
                  <SearchSelect
                    options={inwardSourceOptions}
                    value={inwardPerson}
                    onChange={(val) => setInwardPerson(val)}
                    allowQuickAdd
                    quickAddLabel={lang === 'hi' ? 'नया स्रोत जोड़ें' : 'Add Custom Source'}
                    quickAddTitle={lang === 'hi' ? 'नया स्रोत / पार्टी जोड़ें' : 'Add Source / Party'}
                    quickAddPlaceholder={lang === 'hi' ? 'जैसे: CSR Group या LKG' : 'e.g. CSR Group or LKG'}
                    onQuickAdd={(text) => {
                      const clean = String(text || '').trim();
                      if (!clean) return;
                      setInwardSourceOptions((prev) =>
                        prev.some((o) => o.value.toLowerCase() === clean.toLowerCase())
                          ? prev
                          : [...prev, { value: clean, label: clean, badge: 'Custom' }]
                      );
                      setInwardPerson(clean);
                    }}
                    placeholder={lang === 'hi' ? 'पार्टी या मालिक चुनें...' : 'Select party, owner, or add source...'}
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'सब-हेड / श्रेणी (Sub Head)' : 'Sub Head / Purpose'}>
                  <input
                    type="text"
                    list="cash-inward-subheads"
                    value={inwardSubHead}
                    onChange={(e) => setInwardSubHead(e.target.value)}
                    placeholder={lang === 'hi' ? 'जैसे: Advance, Party Receipt, Owner Cash...' : 'e.g. Advance, Party Receipt, Diesel Card...'}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                  <datalist id="cash-inward-subheads">
                    <option value="Owner Cash" />
                    <option value="Party Receipt" />
                    <option value="Advance" />
                    <option value="Diesel Card" />
                    <option value="Other" />
                  </datalist>
                </FormField>

                <FormField label={lang === 'hi' ? 'प्राप्त नकद राशि (₹) *' : 'Received Amount (₹) *'}>
                  <input
                    type="number"
                    min="1"
                    value={inwardAmount}
                    onChange={(e) => setInwardAmount(e.target.value)}
                    placeholder="4000"
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm font-bold text-emerald-600 bg-surface focus:outline-none focus:border-brand font-mono"
                  />
                </FormField>
              </div>

              <FormField label={lang === 'hi' ? 'विवरण / उद्देश्य (Remarks)' : 'Purpose / Remarks'}>
                <input
                  type="text"
                  value={inwardRemarks}
                  onChange={(e) => setInwardRemarks(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: परेता डिलीवरी हेतु पार्टी से नकद जमा' : 'e.g. Customer advance deposit for dispatch'}
                  className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                />
              </FormField>

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('daybook')}
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={submitting}
                  icon={<TrendingUp className="w-4 h-4" />}
                >
                  {lang === 'hi' ? 'आमद सहेजें' : 'Save Cash Inward'}
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  {lang === 'hi' ? 'दर्ज की गई सभी नकद आवक एंट्री' : 'All Recorded Cash Inward Entries'}
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  {lang === 'hi'
                    ? 'यहाँ से किसी भी पुरानी या गलत रोकड़ आवक को सीधे हटा सकते हैं'
                    : 'View or delete any prior cash inward entry affecting Opening Balance'}
                </p>
              </div>
              <Badge variant="neutral">{cashInwards.length} Entries</Badge>
            </div>

            {cashInwards.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted border border-dashed border-border rounded-lg">
                {lang === 'hi' ? 'कोई नकद आवक रिकॉर्ड नहीं मिला।' : 'No cash inward records found.'}
              </div>
            ) : (
              <div className="divide-y divide-border/70 border border-border rounded-lg overflow-hidden">
                {cashInwards.map((inw) => (
                  <div
                    key={inw.id}
                    className="px-4 py-3 bg-surface hover:bg-page/50 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-text-primary">{inw.personName}</span>
                        <span className="text-[11px] font-mono text-text-muted">
                          {formatDate(inw.givenDate)}
                        </span>
                      </div>
                      {inw.remarks && (
                        <div className="text-[11px] text-text-muted whitespace-normal break-words mt-0.5">
                          {inw.remarks}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-bold text-emerald-600 text-sm">
                        +{formatCurrency(inw.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteInwardId(inw.id)}
                        className="px-2.5 py-1 rounded border border-danger/30 text-danger hover:bg-danger/10 text-[11px] font-medium cursor-pointer"
                      >
                        {lang === 'hi' ? 'हटाएं' : 'Delete'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          </div>
        )}

        {/* TAB 3: REGISTER */}
        {activeTab === 'register' && (
          <div className="space-y-4">
            <BankStatementFilter
              onFilterChange={(f) => {
                setStatementPeriod(f.period);
                setDateRange({ fromDate: f.fromDate, toDate: f.toDate });
                setSearchQuery(f.search);
                if (f.paymentMode) setPaymentModeFilter(f.paymentMode);
              }}
              totalRecordsCount={filteredExpenses.length}
              searchPlaceholder="Search all columns (date, head, paid by, amount, mode)..."
              searchPlaceholderHi="सभी कॉलम में खोजें (दिनांक, मद, खर्चकर्ता, राशि, मोड)..."
            />
            <DataTable
              columns={columns}
              data={filteredExpenses}
              searchPlaceholder={lang === 'hi' ? 'सभी कॉलम में खोजें (दिनांक, मद, खर्चकर्ता, राशि)...' : 'Search all columns (date, head, paid by, amount, mode)...'}
              exportFileName="Moldins_ERP_Daily_Expenses"
              isLoading={loading}
            />
          </div>
        )}

        {/* Confirm Delete Inward Dialog */}
        <ConfirmDialog
          isOpen={!!deleteInwardId}
          onClose={() => setDeleteInwardId(null)}
          onConfirm={handleDeleteInward}
          title={lang === 'hi' ? 'रोकड़ आवक हटाएं' : 'Delete Cash Inward'}
          message={
            lang === 'hi'
              ? 'क्या आप निश्चित रूप से इस नकद आवक रिकॉर्ड को हटाना चाहते हैं?'
              : 'Are you sure you want to delete this cash inward record?'
          }
          confirmLabel={lang === 'hi' ? 'हटाएं' : 'Delete'}
          cancelLabel={lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          isDanger
        />

        {/* Confirm Delete Expense Dialog */}
        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDelete}
          title={lang === 'hi' ? 'खर्च वाउचर हटाएं' : 'Delete Expense Voucher'}
          message={
            lang === 'hi'
              ? 'क्या आप निश्चित रूप से इस खर्च वाउचर को हटाना चाहते हैं?'
              : 'Are you sure you want to delete this expense record?'
          }
          confirmLabel={lang === 'hi' ? 'हटाएं' : 'Delete'}
          cancelLabel={lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          isDanger
        />
        {/* Universal Daily Statement PDF Modal (Matching Delivery Challan / Invoice PDF Layout) */}
        <DailyStatementPdfModal
          isOpen={showStatementModal}
          onClose={() => setShowStatementModal(false)}
          data={statementModalData}
        />

        <ImageViewerModal
          isOpen={!!imageViewTarget}
          onClose={() => setImageViewTarget(null)}
          imageUrl={imageViewTarget?.receiptPhotoUrl}
          title={imageViewTarget?.expenseHead || 'Expense Receipt'}
          canEdit
          uploadCategory="FACTORY_EXPENSE"
          onImageUpdated={async (newUrl) => {
            if (!imageViewTarget) return;
            const res = await fetch(`/api/daily-expenses/${imageViewTarget.id}`, {
              method: 'PUT',
              headers: getAuthHeaders(),
              credentials: 'include',
              body: JSON.stringify({ receiptPhotoUrl: newUrl }),
            });
            const json = await res.json();
            if (!res.ok || !json?.success) {
              throw new Error(json?.error || json?.message || 'Failed to save receipt photo.');
            }
            setExpenses((prev) =>
              prev.map((e) => (e.id === imageViewTarget.id ? { ...e, receiptPhotoUrl: newUrl } : e))
            );
            setImageViewTarget((prev) => (prev ? { ...prev, receiptPhotoUrl: newUrl } : null));
            fetchDaybook(daybookDate);
            toast.success('Receipt photo updated.');
          }}
        />
      </div>
    </AppShell>
  );
}