'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '../../../../../components/layout/AppShell';
import { PageHeader } from '../../../../../components/layout/PageHeader';
import { Card } from '../../../../../components/ui/Card';
import { Button } from '../../../../../components/ui/Button';
import { KpiCard } from '../../../../../components/ui/KpiCard';
import { Badge } from '../../../../../components/ui/Badge';
import { formatCurrency, formatDate, formatIndianNumber } from '../../../../../lib/formatters';
import { useLanguage } from '../../../../../context/LanguageContext';
import {
  ArrowLeft,
  Building2,
  Phone,
  MapPin,
  FileText,
  AlertTriangle,
  Receipt,
  Truck,
  TrendingUp,
  Layers,
  Calendar,
  CreditCard,
  CheckCircle,
  Clock,
  RefreshCw,
  Wallet,
  IndianRupee,
  Search,
  Filter,
} from 'lucide-react';

interface MaterialItem {
  id: string;
  entryDate: string;
  challanNo: string | null;
  rawMaterial?: { name: string; unit: string };
  quantity: number | string;
  rate: number | string;
  amount: number | string;
  vehicleNumber: string | null;
}

interface DeliveryChallanItem {
  id: string;
  challanNo: string;
  date: string;
  paymentMode: 'CASH' | 'CREDIT';
  totalAmount: number | string;
  items?: Array<{
    product?: { name: string };
    quantity: number | string;
    rate: number | string;
    amount: number | string;
  }>;
}

interface SubContractorLedgerItem {
  id: string;
  date: string;
  itemWork: string;
  quantity: number | string;
  rate: number | string;
  workAmount: number | string;
  paidAmount: number | string;
  balanceAmount: number | string;
  paymentMode: 'CASH' | 'BANK';
}

interface UnifiedEntry {
  id: string;
  date: string;
  month: string;
  type: string;
  refNo: string;
  description: string;
  amountBilled: number;
  amountPaid: number;
  balanceDue: number;
}

interface MonthWiseEntry {
  month: string;
  amountBilled: number;
  amountPaid: number;
  balanceDue: number;
  count: number;
}

interface PartyDetail {
  id: string;
  name: string;
  nameHindi?: string | null;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  type: 'CLIENT' | 'SUPPLIER' | 'SUB_CONTRACTOR';
  currentBalance: number;
  paidOut?: number;
  inwardAmount: number;
  outwardAmount: number;
  contractorWorkTotal?: number;
  contractorPaidTotal?: number;
  netPnL: number;
  materialEntries?: MaterialItem[];
  deliveryChallans?: DeliveryChallanItem[];
  subContractorLedgers?: SubContractorLedgerItem[];
  unifiedEntries?: UnifiedEntry[];
  monthWiseEntries?: MonthWiseEntry[];
}

export default function ViewPartySummaryPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;
  const { lang, t } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [party, setParty] = useState<PartyDetail | null>(null);
  const reqSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);

  // Custom Date Range State
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activeLedgerTab, setActiveLedgerTab] = useState<'DATE_WISE' | 'MONTH_WISE' | 'RAW_ITEMS'>('DATE_WISE');

  const getAuthHeaders = useCallback(() => {
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
        : null;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const fetchParty = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    try {
      if (!hasLoadedRef.current) setLoading(true);
      const headers = getAuthHeaders();
      const queryParams = new URLSearchParams();
      if (fromDate) queryParams.append('fromDate', fromDate);
      if (toDate) queryParams.append('toDate', toDate);

      const res = await fetch(`/api/party-summary/${id}?${queryParams.toString()}`, {
        credentials: 'include',
        headers,
      });
      if (seq !== reqSeqRef.current) return;
      if (res.ok) {
        const json = await res.json();
        setParty(json.data);
        hasLoadedRef.current = true;
      } else {
        setErrorMsg('Party not found');
      }
    } catch (err: any) {
      if (seq !== reqSeqRef.current) return;
      setErrorMsg(err.message || 'Error fetching party ledger');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [id, fromDate, toDate, getAuthHeaders]);

  useEffect(() => {
    fetchParty();
  }, [fetchParty]);

  // Preset Filters
  const handleSetPreset = (preset: 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_FY' | 'CLEAR') => {
    const now = new Date();
    if (preset === 'THIS_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
      setFromDate(start);
      setToDate(end);
    } else if (preset === 'LAST_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
      const end = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
      setFromDate(start);
      setToDate(end);
    } else if (preset === 'THIS_FY') {
      const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setFromDate(`${fyStartYear}-04-01`);
      setToDate(`${fyStartYear + 1}-03-31`);
    } else {
      setFromDate('');
      setToDate('');
    }
  };

  const calculatedPaidOut = useMemo(() => {
    if (!party) return 0;
    if (party.paidOut !== undefined) return party.paidOut;
    if (party.type === 'SUB_CONTRACTOR') return party.contractorPaidTotal || 0;
    if (party.type === 'CLIENT') {
      return (party.deliveryChallans || [])
        .filter((c) => c.paymentMode === 'CASH')
        .reduce((sum, c) => sum + Number(c.totalAmount || 0), 0);
    }
    return party.inwardAmount || 0;
  }, [party]);

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/party-summary">
      <div className="space-y-6">
        {/* Page Header */}
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Factory', href: '/factory/dashboard' },
            { label: 'Party Summary', href: '/factory/party-summary' },
            { label: party ? party.name : 'Party Ledger' },
          ]}
          title={party ? `${party.name} — Party Ledger` : 'Party Ledger'}
          description="Detailed transaction statements, custom date range filtering, date-wise & month-wise ledger balances"
          actions={
            <div className="flex items-center gap-2">
              <Link href="/factory/party-summary">
                <Button variant="secondary" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>
                  <span>Back to Party List</span>
                </Button>
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={fetchParty}
                loading={loading}
                icon={<RefreshCw className="w-4 h-4" />}
              >
                <span>Refresh</span>
              </Button>
            </div>
          }
        />

        {errorMsg && (
          <div className="p-4 bg-danger-bg border border-danger/30 text-danger rounded flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-24 text-center text-text-muted">
            <div className="animate-spin w-6 h-6 border-2 border-brand border-t-transparent rounded-full mx-auto mb-2" />
            <p className="text-xs font-medium">Loading party ledger details...</p>
          </div>
        ) : party ? (
          <div className="space-y-6">
            {/* 1. TOP HEADER PROFILE CARD WITH PAID OUT & CURRENT BALANCE PROMINENTLY DISPLAYED */}
            <Card className="p-6">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                {/* Party Details (Left) */}
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-xl bg-brand-subtle text-brand border border-brand/20 flex items-center justify-center shrink-0">
                    <Building2 className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="neutral" size="sm">
                        {party.type === 'CLIENT'
                          ? 'Client'
                          : party.type === 'SUPPLIER'
                          ? 'Supplier'
                          : 'Sub Contractor'}
                      </Badge>
                      {party.gstin && party.gstin !== 'Unregistered' && (
                        <span className="font-mono text-xs text-text-muted">GST: {party.gstin}</span>
                      )}
                    </div>
                    <h1 className="text-2xl font-bold text-text-primary tracking-tight">
                      {party.name}
                    </h1>
                    {party.phone && (
                      <p className="text-xs text-text-muted flex items-center gap-1.5 mt-1 font-mono">
                        <Phone className="w-3.5 h-3.5" />
                        <span>{party.phone}</span>
                        {party.address && <span>· {party.address}</span>}
                      </p>
                    )}
                  </div>
                </div>

                {/* Top Metrics: Paid Out & Current Balance right near party name */}
                <div className="flex flex-wrap items-center gap-4 sm:gap-6 bg-page p-4 rounded-xl border border-border">
                  {/* Paid Out */}
                  <div className="space-y-0.5 text-left sm:text-right">
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1 sm:justify-end">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Paid Out</span>
                    </div>
                    <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                      ₹ {formatIndianNumber(calculatedPaidOut)}
                    </div>
                    <div className="text-[11px] text-text-muted">Total settled / paid amount</div>
                  </div>

                  <div className="h-10 w-px bg-border hidden sm:block" />

                  {/* Current Balance */}
                  <div className="space-y-0.5 text-left sm:text-right">
                    <div className="text-xs font-bold text-text-muted uppercase tracking-wider flex items-center gap-1 sm:justify-end">
                      <Wallet className="w-3.5 h-3.5" />
                      <span>Current Balance</span>
                    </div>
                    <div
                      className={`text-2xl font-black font-mono ${
                        party.currentBalance > 0
                          ? 'text-danger'
                          : party.currentBalance < 0
                          ? 'text-emerald-600'
                          : 'text-text-primary'
                      }`}
                    >
                      ₹ {formatIndianNumber(Math.abs(party.currentBalance))}
                      <span className="text-xs font-normal ml-1">
                        {party.currentBalance > 0 ? '(Due)' : party.currentBalance < 0 ? '(Advance)' : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {party.currentBalance > 0 ? 'Amount still due' : 'Fully settled'}
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* 2. CUSTOM DATE RANGE FILTER WITH CALENDAR DATE PICKER */}
            <Card className="p-4 space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-brand" />
                  <span className="text-xs font-bold text-text-primary uppercase tracking-wider">
                    Custom Date Range Filter
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-text-muted">From Date:</span>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-surface border border-border rounded text-text-primary focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-text-muted">To Date:</span>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-surface border border-border rounded text-text-primary focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  </div>

                  {/* Preset quick buttons */}
                  <div className="flex items-center gap-1 border-l border-border pl-2">
                    <button
                      type="button"
                      onClick={() => handleSetPreset('THIS_MONTH')}
                      className="px-2 py-1 text-[11px] font-medium rounded bg-surface border border-border hover:bg-surface-hover"
                    >
                      This Month
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetPreset('LAST_MONTH')}
                      className="px-2 py-1 text-[11px] font-medium rounded bg-surface border border-border hover:bg-surface-hover"
                    >
                      Last Month
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetPreset('THIS_FY')}
                      className="px-2 py-1 text-[11px] font-medium rounded bg-surface border border-border hover:bg-surface-hover"
                    >
                      This FY
                    </button>
                    {(fromDate || toDate) && (
                      <button
                        type="button"
                        onClick={() => handleSetPreset('CLEAR')}
                        className="px-2 py-1 text-[11px] font-medium rounded text-danger hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            {/* 3. LEDGER VIEW TABS: DATE-WISE & MONTH-WISE */}
            <div className="flex rounded-md p-1 bg-surface border border-border w-fit">
              <button
                type="button"
                onClick={() => setActiveLedgerTab('DATE_WISE')}
                className={`px-4 py-1.5 text-xs font-bold rounded transition-colors ${
                  activeLedgerTab === 'DATE_WISE'
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Date-wise Ledger
              </button>
              <button
                type="button"
                onClick={() => setActiveLedgerTab('MONTH_WISE')}
                className={`px-4 py-1.5 text-xs font-bold rounded transition-colors ${
                  activeLedgerTab === 'MONTH_WISE'
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Month-wise Ledger
              </button>
              <button
                type="button"
                onClick={() => setActiveLedgerTab('RAW_ITEMS')}
                className={`px-4 py-1.5 text-xs font-bold rounded transition-colors ${
                  activeLedgerTab === 'RAW_ITEMS'
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Challans &amp; Entries Details
              </button>
            </div>

            {/* TAB 1: DATE-WISE LEDGER TABLE */}
            {activeLedgerTab === 'DATE_WISE' && (
              <Card className="p-0 overflow-hidden">
                <div className="p-4 bg-surface border-b border-border flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-text-primary">
                      Date-wise Ledger Entries
                    </h3>
                    <p className="text-xs text-text-muted">
                      Shows each bill/work entry, amount paid (kitna de diya), and amount still due (kitna dena hai)
                    </p>
                  </div>
                  <span className="text-xs font-medium text-text-muted">
                    {party.unifiedEntries?.length || 0} date records
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface border-b border-border text-text-muted">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Date</th>
                        <th className="py-2.5 px-3 font-semibold">Entry Type</th>
                        <th className="py-2.5 px-3 font-semibold">Reference / Challan</th>
                        <th className="py-2.5 px-3 font-semibold">Description</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Billed / Work (₹)</th>
                        <th className="py-2.5 px-3 font-semibold text-right text-emerald-600 dark:text-emerald-400">
                          Amount Paid (₹)
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-right text-danger">
                          Amount Still Due (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {(!party.unifiedEntries || party.unifiedEntries.length === 0) ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-text-muted">
                            No ledger entries found for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        party.unifiedEntries.map((item) => (
                          <tr key={item.id} className="hover:bg-surface-hover transition-colors">
                            <td className="py-2.5 px-3 font-mono text-text-secondary whitespace-nowrap">
                              {formatDate(item.date)}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-text-primary whitespace-nowrap">
                              <Badge variant="neutral" size="sm">
                                {item.type}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-text-primary whitespace-nowrap">
                              {item.refNo}
                            </td>
                            <td className="py-2.5 px-3 text-text-secondary max-w-xs truncate">
                              {item.description}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-medium text-text-primary whitespace-nowrap">
                              ₹ {formatIndianNumber(item.amountBilled)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                              ₹ {formatIndianNumber(item.amountPaid)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-danger whitespace-nowrap">
                              ₹ {formatIndianNumber(Math.max(0, item.balanceDue))}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {/* TAB 2: MONTH-WISE LEDGER TABLE */}
            {activeLedgerTab === 'MONTH_WISE' && (
              <Card className="p-0 overflow-hidden">
                <div className="p-4 bg-surface border-b border-border flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-text-primary">
                      Month-wise Ledger Summary
                    </h3>
                    <p className="text-xs text-text-muted">
                      Aggregated monthly overview of billed work, amount paid, and net balance due
                    </p>
                  </div>
                  <span className="text-xs font-medium text-text-muted">
                    {party.monthWiseEntries?.length || 0} active months
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface border-b border-border text-text-muted">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Month</th>
                        <th className="py-2.5 px-4 font-semibold text-center">Transactions</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Total Billed / Work (₹)</th>
                        <th className="py-2.5 px-4 font-semibold text-right text-emerald-600 dark:text-emerald-400">
                          Total Paid Out (₹)
                        </th>
                        <th className="py-2.5 px-4 font-semibold text-right text-danger">
                          Net Amount Still Due (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {(!party.monthWiseEntries || party.monthWiseEntries.length === 0) ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-text-muted">
                            No monthly data available for the selected range.
                          </td>
                        </tr>
                      ) : (
                        party.monthWiseEntries.map((m) => (
                          <tr key={m.month} className="hover:bg-surface-hover transition-colors">
                            <td className="py-3 px-4 font-bold text-text-primary whitespace-nowrap">
                              {new Date(`${m.month}-01`).toLocaleString('en-IN', {
                                month: 'long',
                                year: 'numeric',
                              })}
                            </td>
                            <td className="py-3 px-4 text-center font-mono text-text-muted">
                              {m.count} entries
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-medium text-text-primary whitespace-nowrap">
                              ₹ {formatIndianNumber(m.amountBilled)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                              ₹ {formatIndianNumber(m.amountPaid)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black text-danger whitespace-nowrap">
                              ₹ {formatIndianNumber(Math.max(0, m.balanceDue))}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {/* TAB 3: RAW DETAILS BREAKDOWN */}
            {activeLedgerTab === 'RAW_ITEMS' && (
              <div className="space-y-6">
                {party.materialEntries && party.materialEntries.length > 0 && (
                  <Card className="p-4 space-y-3">
                    <h3 className="text-sm font-bold text-text-primary">Material Inward Receipts</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-border text-text-muted">
                          <tr>
                            <th className="py-2 px-2">Date</th>
                            <th className="py-2 px-2">Challan</th>
                            <th className="py-2 px-2">Material</th>
                            <th className="py-2 px-2 text-right">Quantity</th>
                            <th className="py-2 px-2 text-right">Rate</th>
                            <th className="py-2 px-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {party.materialEntries.map((m) => (
                            <tr key={m.id}>
                              <td className="py-2 px-2 font-mono">{formatDate(m.entryDate)}</td>
                              <td className="py-2 px-2 font-mono font-semibold">{m.challanNo || '—'}</td>
                              <td className="py-2 px-2">{m.rawMaterial?.name}</td>
                              <td className="py-2 px-2 text-right">{m.quantity} {m.rawMaterial?.unit}</td>
                              <td className="py-2 px-2 text-right font-mono">₹{m.rate}</td>
                              <td className="py-2 px-2 text-right font-bold font-mono">₹{m.amount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}

                {party.deliveryChallans && party.deliveryChallans.length > 0 && (
                  <Card className="p-4 space-y-3">
                    <h3 className="text-sm font-bold text-text-primary">Delivery Challans Dispatched</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-border text-text-muted">
                          <tr>
                            <th className="py-2 px-2">Date</th>
                            <th className="py-2 px-2">Challan No</th>
                            <th className="py-2 px-2">Payment Mode</th>
                            <th className="py-2 px-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {party.deliveryChallans.map((c) => (
                            <tr key={c.id}>
                              <td className="py-2 px-2 font-mono">{formatDate(c.date)}</td>
                              <td className="py-2 px-2 font-mono font-semibold">{c.challanNo}</td>
                              <td className="py-2 px-2"><Badge variant="info" size="sm">{c.paymentMode}</Badge></td>
                              <td className="py-2 px-2 text-right font-bold font-mono">₹{c.totalAmount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
