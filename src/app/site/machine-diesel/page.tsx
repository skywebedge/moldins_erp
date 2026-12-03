'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { SiteDataTable, Column } from '../_components/SiteDataTable';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { formatDate, formatIndianNumber } from '../../../lib/formatters';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { api, fetchWithCache, buildSiteQuery, invalidateSiteCaches, SITE_PAGE_SIZE } from '../_lib/siteCache';
import {
  Fuel,
  Plus,
  Gauge,
  RefreshCw,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Edit,
  Trash2,
} from 'lucide-react';

interface MachineDieselLog {
  id: string;
  machineName: string;
  date: string;
  dieselOpening: number | string;
  dieselAdded: number | string;
  dieselClosing: number | string;
  dieselUsed: number | string;
  operatingHours?: number | string | null;
}

export default function MachineDieselPage() {
  const { lang, t } = useLanguage();
  const langRef = useRef(lang);
  langRef.current = lang;
  const toast = useToast();
  const [logs, setLogs] = useState<MachineDieselLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(SITE_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    totalCount: 0,
    totalDieselUsed: 0,
    totalDieselAdded: 0,
    totalOperatingHours: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!deleteId) return;
    const prev = [...logs];
    const targetId = deleteId;
    setLogs((list) => list.filter((l) => l.id !== targetId));
    setDeleteId(null);
    try {
      const json = await api.delete(`/api/site-operations/machine-diesel/${targetId}`);
      if (!json?.success) throw new Error(json?.error || 'Failed to delete');
      invalidateSiteCaches();
      toast.success(lang === 'hi' ? 'डीजल लॉग हटाया गया' : 'Diesel log deleted');
      loadData(true);
    } catch (err: any) {
      setLogs(prev);
      toast.error(err.message || (lang === 'hi' ? 'हटाने में त्रुटि' : 'Delete error'));
    }
  };

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const url = `/api/site-operations/machine-diesel${buildSiteQuery({
        page,
        limit,
        search,
      })}`;
      const json = await fetchWithCache<any>(
        url,
        forceRefresh ? { ttlMs: 0 } : undefined,
        (fresh) => {
          if (fresh?.success) {
            setLogs(fresh.data || []);
            setTotal(fresh.pagination?.total ?? fresh.total ?? 0);
            setTotalPages(fresh.pagination?.totalPages ?? 1);
            if (fresh.summary) setSummary(fresh.summary);
          }
        }
      );
      if (json?.success) {
        const list = json.data || [];
        setLogs(list);
        setTotal(json.pagination?.total ?? json.total ?? list.length);
        setTotalPages(json.pagination?.totalPages ?? 1);
        if (json.summary) setSummary(json.summary);
      } else {
        setErrorMsg(json?.error || (langRef.current === 'hi' ? 'डीजल लॉग लोड करने में विफल' : 'Failed to load logs'));
      }
    } catch (err: any) {
      setErrorMsg(err.message || (langRef.current === 'hi' ? 'डीजल लॉग लोड करने में त्रुटि' : 'Error loading machine diesel logs'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const columns: Column<MachineDieselLog>[] = useMemo(
    () => [
      {
        id: 'date',
        header: lang === 'hi' ? 'तारीख' : 'Date',
        accessor: (row) => formatDate(row.date),
        sortable: true,
      },
      {
        id: 'machine',
        header: lang === 'hi' ? 'मशीन का नाम' : 'Machine',
        accessor: (row) => <span className="font-medium text-text-primary">{row.machineName}</span>,
        sortable: true,
      },
      {
        id: 'hours',
        header: lang === 'hi' ? 'कार्य घंटे' : 'Operating Hours',
        align: 'right',
        accessor: (row) => (
          <span className="tabular-nums font-medium text-text-primary">
            {row.operatingHours ? `${formatIndianNumber(Number(row.operatingHours))} ${lang === 'hi' ? 'घंटे' : 'hrs'}` : '-'}
          </span>
        ),
      },
      {
        id: 'balance',
        header: lang === 'hi' ? 'डीजल शेष (आरंभ + आवक → क्लोजिंग)' : 'Diesel Balance (Opening + Added → Closing)',
        align: 'right',
        accessor: (row) => (
          <div className="tabular-nums text-text-secondary text-right">
            {formatIndianNumber(Number(row.dieselOpening))} + {formatIndianNumber(Number(row.dieselAdded))} → {formatIndianNumber(Number(row.dieselClosing))} L
          </div>
        ),
      },
      {
        id: 'used',
        header: lang === 'hi' ? 'खपत डीजल' : 'Diesel Used',
        align: 'right',
        accessor: (row) => (
          <span className="font-semibold text-text-primary tabular-nums">
            {formatIndianNumber(Number(row.dieselUsed))} L
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('common.actions', 'Actions'),
        align: 'right',
        accessor: (row) => (
          <div className="flex items-center justify-end gap-1">
            <Link href={`/site/machine-diesel/edit/${row.id}`}>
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
    ],
    [lang]
  );

  return (
    <AppShell activeNav="/site/machine-diesel">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Site', href: '/site/dashboard' },
            { label: lang === 'hi' ? 'मशीन डीजल लॉग' : 'Machine Diesel' },
          ]}
          title={lang === 'hi' ? 'मशीन अनुसार डीजल लॉग रजिस्टर' : 'Machine-wise Diesel Log'}
          description={
            lang === 'hi'
              ? 'मशीनवार दैनिक डीजल आवक, क्लोजिंग शेष व ईंधन खपत रजिस्टर'
              : 'Daily machine diesel intake, closing balances and fuel efficiency ledger'
          }
          rules={[
            lang === 'hi' ? 'मशीनवार डीजल खपत दर्ज करने के लिए "मशीन डीजल लॉग" बटन दबाएं।' : 'Click Add Machine Diesel Log to register daily machinery intake and usage.',
            lang === 'hi' ? 'मशीन का नाम, तारीख व कार्य के घंटे भरें।' : 'Specify machine identity, date, and operating hours.',
            lang === 'hi' ? 'ओपनिंग डीजल, आवक और क्लोजिंग डीजल भरते ही खपत स्वतः निकलेगी।' : 'Diesel consumed = Opening + Added - Closing (calculated automatically).',
          ]}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => loadData(true)}
                isLoading={loading}
                icon={<RefreshCw className="w-4 h-4" />}
              >
                {lang === 'hi' ? 'रिफ्रेश' : 'Refresh'}
              </Button>
              <Link href="/site/machine-diesel/add">
                <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                  {lang === 'hi' ? 'मशीन डीजल लॉग' : 'Add Machine Diesel Log'}
                </Button>
              </Link>
            </div>
          }
        />

        {errorMsg && (
          <div className="p-3 bg-danger-subtle border border-danger/30 rounded-lg text-danger text-sm flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <p className="font-medium">{errorMsg}</p>
          </div>
        )}

        {/* 4 Compact KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <KpiCard
            title={lang === 'hi' ? 'कुल डीजल खपत' : 'Total Diesel Used'}
            value={`${formatIndianNumber(summary.totalDieselUsed)} L`}
            subtext={lang === 'hi' ? 'स्वतः परिकलित' : 'Calculated usage'}
            icon={<Fuel className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कुल डीजल आवक' : 'Total Diesel Added'}
            value={`${formatIndianNumber(summary.totalDieselAdded)} L`}
            subtext={lang === 'hi' ? 'फ्लीट टैंक रीफिल' : 'Refueled amount'}
            icon={<Gauge className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कुल कार्य घंटे' : 'Total Operating Hours'}
            value={`${formatIndianNumber(summary.totalOperatingHours)} ${lang === 'hi' ? 'घंटे' : 'Hrs'}`}
            subtext={lang === 'hi' ? 'मशीनरी रन समय' : 'Engine run time'}
            icon={<Clock className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कुल लॉग प्रविष्टियां' : 'Total Log Entries'}
            value={`${summary.totalCount || total}`}
            subtext={lang === 'hi' ? 'दर्ज रिकॉर्ड्स' : 'Recorded entries'}
            icon={<CheckCircle2 className="w-4 h-4 text-text-muted" />}
          />
        </div>

        {/* Table */}
        <SiteDataTable
          columns={columns}
          data={logs}
          loading={loading}
          error={errorMsg || undefined}
          onRetry={() => loadData(true)}
          searchPlaceholder={lang === 'hi' ? 'मशीन का नाम खोजें...' : 'Search machine name...'}
          exportFileName="Machine_Diesel_Report"
          serverPagination={{
            page,
            limit,
            total,
            totalPages,
            onPageChange: setPage,
            onLimitChange: (next) => { setLimit(next); setPage(1); },
            onSearchChange: (q) => { setSearch(q); setPage(1); },
          }}
          emptyTitle={lang === 'hi' ? 'कोई डीजल लॉग नहीं' : 'No machine diesel logs'}
          emptyDescription={lang === 'hi' ? 'मशीन डीजल खपत दर्ज करने के लिए बटन दबाएं।' : 'Add a machine diesel entry to track fuel usage.'}
          emptyAction={
            <Link href="/site/machine-diesel/add">
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                {lang === 'hi' ? 'डीजल लॉग जोड़ें' : 'Add Diesel Log'}
              </Button>
            </Link>
          }
        />

        {/* Delete Confirmation Dialog */}
        <ConfirmDialog
          isOpen={Boolean(deleteId)}
          title={lang === 'hi' ? 'लॉग हटाएं?' : 'Delete Log?'}
          message={
            lang === 'hi'
              ? 'क्या आप इस मशीन डीजल लॉग को हटाना चाहते हैं?'
              : 'Are you sure you want to delete this diesel log?'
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
