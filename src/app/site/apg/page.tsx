'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/ui/PageHeader';
import { KpiCard } from '../../../components/ui/KpiCard';
import { SiteDataTable, Column } from '../_components/SiteDataTable';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { formatCurrency, formatDate } from '../../../lib/formatters';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { api, fetchWithCache, buildSiteQuery, invalidateSiteCaches, SITE_PAGE_SIZE } from '../_lib/siteCache';
import {
  ShieldCheck,
  Plus,
  RefreshCw,
  Landmark,
  FileCheck2,
  Edit,
  Trash2,
} from 'lucide-react';

interface ApgRecord {
  id: string;
  siteId: string;
  site?: { id: string; name: string; workOrderNo: string };
  apgAmount: number | string;
  bankName: string;
  issueDate: string;
  expiryDate?: string | null;
  status: string;
}

interface Site {
  id: string;
  name: string;
  workOrderNo: string;
}

export default function ApgPage() {
  const { t, lang } = useLanguage();
  const langRef = useRef(lang);
  langRef.current = lang;
  const toast = useToast();
  const [records, setRecords] = useState<ApgRecord[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(SITE_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedSiteFilter, setSelectedSiteFilter] = useState('');
  const [summary, setSummary] = useState({ totalCount: 0, totalApgAmount: 0 });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!deleteId) return;
    const prev = [...records];
    const targetId = deleteId;
    setRecords((list) => list.filter((r) => r.id !== targetId));
    setDeleteId(null);
    try {
      const json = await api.delete(`/api/site-technical/apg/${targetId}`);
      if (!json?.success) throw new Error(json?.error || 'Failed to delete');
      invalidateSiteCaches();
      toast.success(lang === 'hi' ? 'APG रिकॉर्ड हटाया गया' : 'APG record deleted');
      loadData(true);
    } catch (err: any) {
      setRecords(prev);
      toast.error(err.message || (lang === 'hi' ? 'हटाने में त्रुटि' : 'Delete error'));
    }
  };

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const cacheOpts = forceRefresh ? { ttlMs: 0 } : undefined;
      const aUrl = `/api/site-technical/apg${buildSiteQuery({
        siteId: selectedSiteFilter,
        page,
        limit,
        search,
      })}`;
      const [sJson, aJson] = await Promise.all([
        fetchWithCache<any>('/api/sites?limit=200', cacheOpts, (fresh) => {
          if (fresh?.success) setSites(fresh.data || []);
        }),
        fetchWithCache<any>(aUrl, cacheOpts, (fresh) => {
          if (fresh?.success) {
            setRecords(fresh.data || []);
            setTotal(fresh.pagination?.total ?? fresh.total ?? 0);
            setTotalPages(fresh.pagination?.totalPages ?? 1);
            if (fresh.summary) setSummary(fresh.summary);
          }
        }),
      ]);

      if (sJson?.success) setSites(sJson.data || []);
      if (aJson?.success) {
        const list = aJson.data || [];
        setRecords(list);
        setTotal(aJson.pagination?.total ?? aJson.total ?? list.length);
        setTotalPages(aJson.pagination?.totalPages ?? 1);
        if (aJson.summary) setSummary(aJson.summary);
      } else {
        setErrorMsg(aJson?.error || (langRef.current === 'hi' ? 'APG लोड करने में विफल' : 'Failed to load APG records'));
      }
    } catch (err: any) {
      setErrorMsg(err.message || (langRef.current === 'hi' ? 'APG लोड करने में त्रुटि' : 'Error fetching APG records'));
    } finally {
      setLoading(false);
    }
  }, [selectedSiteFilter, page, limit, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeBgsCount = useMemo(() => {
    return records.filter((r) => r.status === 'ACTIVE').length;
  }, [records]);

  const releasedBgAmount = useMemo(() => {
    return records
      .filter((r) => r.status !== 'ACTIVE')
      .reduce((sum, r) => sum + (Number(r.apgAmount) || 0), 0);
  }, [records]);

  const columns: Column<ApgRecord>[] = [
    {
      id: 'site',
      headerEn: 'Site',
      headerHi: 'प्रोजेक्ट साइट',
      accessor: (row) => (
        <div>
          <span className="font-medium text-text-primary">{row.site?.name}</span>
          <div className="text-xs text-text-muted font-mono">{row.site?.workOrderNo}</div>
        </div>
      ),
    },
    {
      id: 'bank',
      headerEn: 'Issuing Bank',
      headerHi: 'जारीकर्ता बैंक',
      accessor: (row) => (
        <span className="font-medium text-text-primary flex items-center gap-1.5">
          <Landmark className="w-4 h-4 text-text-muted" />
          <span>{row.bankName}</span>
        </span>
      ),
    },
    {
      id: 'amount',
      headerEn: 'APG Amount',
      headerHi: 'गारंटी राशि (₹)',
      accessor: (row) => (
        <span className="font-semibold text-text-primary tabular-nums">
          {formatCurrency(Number(row.apgAmount))}
        </span>
      ),
    },
    {
      id: 'dates',
      headerEn: 'Issue - Expiry Dates',
      headerHi: 'जारी व समाप्ति तारीख',
      accessor: (row) => (
        <div>
          <div className="text-xs text-text-secondary">
            {t('siteApg.issue', 'Issue: ')}{formatDate(row.issueDate)}
          </div>
          {row.expiryDate && (
            <div className="text-xs text-danger font-medium mt-0.5">
              {t('siteApg.expiry', 'Expiry: ')}{formatDate(row.expiryDate)}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'status',
      headerEn: 'Status',
      headerHi: 'स्थिति',
      accessor: (row) => (
        <Badge variant={row.status === 'ACTIVE' ? 'success' : 'default'}>
          {row.status === 'ACTIVE' ? t('siteApg.activeBg', 'Active BG') : t('siteApg.released', 'Released')}
        </Badge>
      ),
    },
    {
      id: 'actions',
      headerEn: 'Actions',
      headerHi: 'कार्रवाई',
      align: 'right',
      accessor: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <Link href={`/site/apg/edit/${row.id}`}>
            <button
              className="p-1.5 text-text-muted hover:text-brand hover:bg-brand-subtle rounded transition-colors inline-flex items-center justify-center"
              title={lang === 'hi' ? 'संशोधित करें' : 'Edit'}
            >
              <Edit className="w-4 h-4" />
            </button>
          </Link>
          <button
            onClick={() => setDeleteId(row.id)}
            className="p-1.5 text-text-muted hover:text-danger hover:bg-danger-subtle rounded transition-colors"
            title={lang === 'hi' ? 'हटाएं' : 'Delete'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell
      activeDivision="SITE"
      activeNav="/site/apg"
      title="Additional Performance Guarantee (APG)"
      titleHi="अतिरिक्त कार्य निष्पादन गारंटी (APG)"
      subtitle="Bank guarantee (BG) tracking, validity dates and departmental release status"
      subtitleHi="बैंक गारंटी (BG) राशि, वैधता अवधि व विभागीय अवमुक्ति स्थिति ट्रैकिंग"
    >
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: t('nav.site', 'Civil Site'), href: '/site/dashboard' },
            { label: t('siteApg.title', 'Performance Guarantees') },
          ]}
          title={t('siteApg.title', 'Additional Performance Guarantee (APG)')}
          description={t('siteApg.subtitle', 'Bank guarantee (BG) tracking, validity dates and departmental release status')}
          rules={[
            t('siteApg.rule1', 'Track APG bank guarantees furnished to clients (NHAI, PWD).'),
            t('siteApg.rule2', 'Monitor expiry dates to ensure timely renewal or discharge before deadline.'),
            t('siteApg.rule3', 'Record departmental release letters upon milestone completion.'),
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
              <Link href="/site/apg/add">
                <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                  {t('siteApg.newApg', 'New APG Guarantee')}
                </Button>
              </Link>
            </div>
          }
        />

        {/* 4 Compact KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title={t('siteApg.totalGuarantees', 'Total APG Guarantees')}
            value={summary.totalCount || records.length}
            icon={<ShieldCheck className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteApg.totalValue', 'Total Guarantee Value')}
            value={formatCurrency(summary.totalApgAmount || records.reduce((s, r) => s + (Number(r.apgAmount) || 0), 0))}
            icon={<Landmark className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteApg.activeGuarantees', 'Active Guarantees')}
            value={activeBgsCount}
            icon={<FileCheck2 className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteApg.releasedAmount', 'Released BG Amount')}
            value={formatCurrency(releasedBgAmount)}
            icon={<ShieldCheck className="w-4 h-4" />}
          />
        </div>

        {/* Filter Row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="w-full sm:w-72">
            <select
              value={selectedSiteFilter}
              onChange={(e) => { setSelectedSiteFilter(e.target.value); setPage(1); }}
              className="w-full h-9 px-3 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-hidden focus:border-brand"
            >
              <option value="">{t('siteApg.allSites', 'All Sites')}</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.workOrderNo})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Table */}
        <SiteDataTable
          titleEn="APG Guarantees Register"
          titleHi="APG बैंक गारंटी रजिस्टर"
          columns={columns}
          data={records}
          loading={loading}
          error={errorMsg || undefined}
          onRetry={() => loadData(true)}
          searchPlaceholder={t('siteApg.searchPlaceholder', 'Search by bank or site...')}
          exportFileName="Site_APG_Guarantees"
          serverPagination={{
            page,
            limit,
            total,
            totalPages,
            onPageChange: setPage,
            onLimitChange: (next) => { setLimit(next); setPage(1); },
            onSearchChange: (q) => { setSearch(q); setPage(1); },
          }}
          emptyTitle={lang === 'hi' ? 'कोई APG रिकॉर्ड नहीं' : 'No APG guarantees recorded'}
          emptyDescription={lang === 'hi' ? 'नई APG बैंक गारंटी दर्ज करने के लिए बटन दबाएं।' : 'Record APG bank guarantees and validity dates.'}
          emptyAction={
            <Link href="/site/apg/add">
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                {t('siteApg.newApg', 'New APG Guarantee')}
              </Button>
            </Link>
          }
        />

        {/* Delete Confirmation */}
        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDelete}
          title={lang === 'hi' ? 'APG रिकॉर्ड हटाएं?' : 'Delete APG Record?'}
          message={
            lang === 'hi'
              ? 'क्या आप वाकई इस APG बैंक गारंटी रिकॉर्ड को हटाना चाहते हैं? यह क्रिया पूर्ववत नहीं की जा सकती।'
              : 'Are you sure you want to delete this APG guarantee record? This action cannot be undone.'
          }
          confirmLabel={lang === 'hi' ? 'हटाएं' : 'Delete'}
          variant="danger"
        />
      </div>
    </AppShell>
  );
}
