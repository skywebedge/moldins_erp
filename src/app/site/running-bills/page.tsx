'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/ui/PageHeader';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Column } from '../../../components/ui/DataTable';
import { SiteDataTable } from '../_components/SiteDataTable';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { formatCurrency, formatDate, formatIndianNumber } from '../../../lib/formatters';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { api, fetchWithCache, buildSiteQuery, invalidateSiteCaches, SITE_PAGE_SIZE } from '../_lib/siteCache';
import {
  ReceiptIndianRupee,
  Plus,
  RefreshCw,
  IndianRupee,
  CheckCircle2,
  Calendar,
  Clock,
  Edit,
  Trash2,
} from 'lucide-react';

interface RunningBill {
  id: string;
  siteId: string;
  site?: { id: string; name: string; workOrderNo: string; orderValue: number | string };
  billNo: string;
  date: string;
  billedQty: number | string;
  billedAmount: number | string;
  billingBalance: number | string;
  quantityBalance: number | string;
  paymentReceived: number | string;
  status: string;
}

interface Site {
  id: string;
  name: string;
  workOrderNo: string;
  orderValue: number | string;
}

export default function RunningBillsPage() {
  const { t, lang } = useLanguage();
  const toast = useToast();
  const [bills, setBills] = useState<RunningBill[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(SITE_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedSiteFilter, setSelectedSiteFilter] = useState('');
  const [summary, setSummary] = useState({
    totalCount: 0,
    totalBilledAmount: 0,
    totalReceived: 0,
    pendingReceivable: 0,
  });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const cacheOpts = forceRefresh ? { ttlMs: 0 } : undefined;
      const bUrl = `/api/site-technical/running-bills${buildSiteQuery({
        siteId: selectedSiteFilter,
        page,
        limit,
        search,
      })}`;
      const [sJson, bJson] = await Promise.all([
        fetchWithCache<any>('/api/sites?limit=200', cacheOpts, (fresh) => {
          if (fresh?.success) setSites(fresh.data || []);
        }),
        fetchWithCache<any>(bUrl, cacheOpts, (fresh) => {
          if (fresh?.success) {
            setBills(fresh.data || []);
            setTotal(fresh.pagination?.total ?? fresh.total ?? (fresh.data?.length || 0));
            setTotalPages(fresh.pagination?.totalPages ?? 1);
            if (fresh.summary) setSummary(fresh.summary);
          }
        }),
      ]);

      if (sJson?.success) setSites(sJson.data || []);
      if (bJson?.success) {
        setBills(bJson.data || []);
        setTotal(bJson.pagination?.total ?? bJson.total ?? (bJson.data?.length || 0));
        setTotalPages(bJson.pagination?.totalPages ?? 1);
        if (bJson.summary) setSummary(bJson.summary);
      } else {
        setErrorMsg(bJson?.error || 'Failed to load running bills');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error fetching running bills');
    } finally {
      setLoading(false);
    }
  }, [selectedSiteFilter, page, limit, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDelete = async () => {
    if (!deleteId) return;
    const prev = [...bills];
    const targetId = deleteId;
    setBills((list) => list.filter((b) => b.id !== targetId));
    setDeleteId(null);
    try {
      const json = await api.delete(`/api/site-technical/running-bills/${targetId}`);
      if (!json?.success) throw new Error(json?.error || 'Failed to delete');
      invalidateSiteCaches();
      toast.success(lang === 'hi' ? 'आरए बिल हटाया गया' : 'Running bill deleted');
      loadData(true);
    } catch (err: any) {
      setBills(prev);
      toast.error(err?.message || (lang === 'hi' ? 'हटाने में त्रुटि' : 'Delete error'));
    }
  };

  const columns: Column<RunningBill>[] = [
    {
      id: 'billNo',
      headerEn: 'Bill No & Date',
      headerHi: 'बिल संख्या व तारीख',
      accessor: (row) => (
        <div>
          <span className="font-semibold text-text-primary text-sm">{row.billNo}</span>
          <div className="text-xs text-text-muted flex items-center gap-1 mt-0.5">
            <Calendar className="w-3 h-3 text-text-muted" />
            <span>{formatDate(row.date)}</span>
          </div>
        </div>
      ),
    },
    {
      id: 'billedQty',
      headerEn: 'Billed Quantity',
      headerHi: 'मापित बिल मात्रा',
      accessor: (row) => (
        <div>
          <span className="font-medium text-text-primary tabular-nums">
            {formatIndianNumber(Number(row.billedQty))} {lang === 'hi' ? 'इकाई' : 'units'}
          </span>
          <div className="text-xs text-text-secondary mt-0.5">
            {t('siteRunningBills.remainingQty', 'Remaining BOQ Qty: ')}
            <span className="tabular-nums">{formatIndianNumber(Number(row.quantityBalance))}</span>
          </div>
        </div>
      ),
    },
    {
      id: 'billedAmount',
      headerEn: 'Billed & Received',
      headerHi: 'बिल राशि व प्राप्त भुगतान',
      accessor: (row) => (
        <div>
          <span className="font-semibold text-text-primary tabular-nums">
            {formatCurrency(Number(row.billedAmount))}
          </span>
          <div className="text-xs text-success font-medium mt-0.5">
            {t('siteRunningBills.received', 'Received: ')}
            <span className="tabular-nums">{formatCurrency(Number(row.paymentReceived))}</span>
          </div>
        </div>
      ),
    },
    {
      id: 'balance',
      headerEn: 'Remaining Balance',
      headerHi: 'शेष संविदा मूल्य',
      accessor: (row) => (
        <div>
          <span className="font-medium text-text-primary tabular-nums">
            {formatCurrency(Number(row.billingBalance))}
          </span>
          <div className="text-xs text-text-muted">
            {t('siteRunningBills.remainingFromOrder', 'Remaining from order')}
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      headerEn: 'Status',
      headerHi: 'स्थिति',
      accessor: (row) => {
        const variant = row.status === 'PAID' ? 'success' : row.status === 'PASSED' ? 'brand' : 'default';
        const label = row.status === 'PAID' ? t('siteRunningBills.paid', 'Paid') : row.status === 'PASSED' ? t('siteRunningBills.passed', 'Passed') : t('siteRunningBills.submitted', 'Submitted');
        return <Badge variant={variant}>{label}</Badge>;
      },
    },
    {
      id: 'actions',
      headerEn: 'Actions',
      headerHi: 'कार्य',
      align: 'right',
      accessor: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Link href={`/site/running-bills/edit/${row.id}`}>
            <button
              type="button"
              className="p-1 rounded text-text-secondary hover:text-brand hover:bg-page transition-colors cursor-pointer inline-flex items-center justify-center"
              title={t('common.edit', 'Edit')}
            >
              <Edit className="w-3.5 h-3.5" />
            </button>
          </Link>
          <button
            type="button"
            onClick={() => setDeleteId(row.id)}
            className="p-1 rounded text-text-secondary hover:text-danger hover:bg-danger-bg transition-colors cursor-pointer"
            title={t('common.delete', 'Delete')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell
      activeDivision="SITE"
      activeNav="/site/running-bills"
      title="Running Account Bills (RA Bills)"
      titleHi="रनिंग अकाउंट बिल (RA बिल) व वसूली"
      subtitle="Client billing, quantity measurements, statutory deductions and payment receipts"
      subtitleHi="क्लाइंट बिलिंग, मापित कार्य मात्रा, वैधानिक कटौती और भुगतान रसीदें"
    >
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: t('nav.site', 'Civil Site'), href: '/site/dashboard' },
            { label: t('siteRunningBills.title', 'RA Bills') },
          ]}
          title={t('siteRunningBills.title', 'Running Account Bills (RA Bills)')}
          description={t('siteRunningBills.subtitle', 'Client billing, quantity measurements, statutory deductions and payment receipts')}
          rules={[
            t('siteRunningBills.rule1', 'Select project site and record progressive RA bills submitted to the department.'),
            t('siteRunningBills.rule2', 'Track billed quantities against BOQ and cumulative billed amounts against work order value.'),
            t('siteRunningBills.rule3', 'Update received amounts and passing status upon client treasury disbursement.'),
          ]}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => loadData(true)}
                disabled={loading}
                icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
              >
                {t('common.refresh', 'Refresh')}
              </Button>
              <Link href="/site/running-bills/add">
                <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                  {t('siteRunningBills.newRaBill', 'New RA Bill')}
                </Button>
              </Link>
            </div>
          }
        />

        {/* 4 Compact KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title={t('siteRunningBills.totalBills', 'Total RA Bills')}
            value={summary.totalCount || bills.length}
            icon={<ReceiptIndianRupee className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteRunningBills.totalBilled', 'Total Billed Amount')}
            value={formatCurrency(summary.totalBilledAmount || bills.reduce((s, b) => s + (Number(b.billedAmount) || 0), 0))}
            icon={<IndianRupee className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteRunningBills.totalReceived', 'Payment Received')}
            value={formatCurrency(summary.totalReceived || bills.reduce((s, b) => s + (Number(b.paymentReceived) || 0), 0))}
            icon={<CheckCircle2 className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteRunningBills.pendingReceivables', 'Pending Receivables')}
            value={formatCurrency(summary.pendingReceivable || Math.max(0, (summary.totalBilledAmount || 0) - (summary.totalReceived || 0)))}
            icon={<Clock className="w-4 h-4" />}
          />
        </div>

        {/* Site Filter Row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="w-full sm:w-96">
            <select
              value={selectedSiteFilter}
              onChange={(e) => { setSelectedSiteFilter(e.target.value); setPage(1); }}
              className="w-full h-9 px-3 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-hidden focus:border-brand"
            >
              <option value="">{t('siteRunningBills.allSites', 'All Sites')}</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.workOrderNo}) - {t('siteRunningBills.order', 'Order: ')}
                  {formatCurrency(Number(s.orderValue))}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Table */}
        <SiteDataTable
          titleEn="RA Bills Register"
          titleHi="आरए बिल एवं भुगतान रजिस्टर"
          columns={columns}
          data={bills}
          loading={loading}
          error={errorMsg || undefined}
          onRetry={() => loadData(true)}
          searchPlaceholder={t('siteRunningBills.searchPlaceholder', 'Search bill number or site...')}
          exportFileName="Site_Running_Bills"
          serverPagination={{
            page,
            limit,
            total,
            totalPages,
            onPageChange: setPage,
            onLimitChange: (next) => { setLimit(next); setPage(1); },
            onSearchChange: (q) => { setSearch(q); setPage(1); },
          }}
          emptyTitle={lang === 'hi' ? 'कोई आरए बिल नहीं मिला' : 'No RA bills recorded'}
          emptyDescription={
            search || selectedSiteFilter
              ? (lang === 'hi' ? 'फ़िल्टर से मेल खाता कोई बिल नहीं।' : 'No running bills matching filter.')
              : (lang === 'hi' ? 'साइट के आरए बिल और भुगतान यहाँ दर्ज करें।' : 'Record site RA bills and payments here.')
          }
          emptyAction={
            <Link href="/site/running-bills/add">
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                {t('siteRunningBills.newRaBill', 'New RA Bill')}
              </Button>
            </Link>
          }
        />

        {/* Delete Confirmation Dialog */}
        <ConfirmDialog
          isOpen={Boolean(deleteId)}
          title={lang === 'hi' ? 'आरए बिल हटाएं?' : 'Delete Running Bill?'}
          message={
            lang === 'hi'
              ? 'क्या आप इस आरए बिल को हटाना चाहते हैं?'
              : 'Are you sure you want to delete this running bill?'
          }
          confirmLabel={t('common.delete', 'Delete')}
          cancelLabel={t('common.cancel', 'Cancel')}
          isDanger
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      </div>
    </AppShell>
  );
}
