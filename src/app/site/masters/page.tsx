'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { SiteDataTable, Column } from '../_components/SiteDataTable';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { formatCurrency, formatDate, formatIndianNumber } from '../../../lib/formatters';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { api, fetchWithCache, buildSiteQuery, invalidateSiteCaches, SITE_PAGE_SIZE } from '../_lib/siteCache';
import {
  Building2,
  Plus,
  RefreshCw,
  Trash2,
  Edit,
  Eye,
  MapPin,
  TrendingDown,
  TrendingUp,
  Shield,
  AlertTriangle,
} from 'lucide-react';

interface SiteMilestone {
  id: string;
  siteId: string;
  milestoneNumber: number;
  name: string;
  date: string;
  percentage: number | string;
  amount: number | string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  remarks?: string;
}

interface SiteItem {
  id: string;
  name: string;
  nameHindi?: string;
  workOrderNo: string;
  department: string;
  orderValue: number | string;
  tenderRateBelowAbove: number | string;
  deductionPct: number | string;
  deductionAmount: number | string;
  netOrderValue: number | string;
  startDate: string;
  completionDate: string;
  status: 'ACTIVE' | 'COMPLETED' | 'ON_HOLD';
  location?: string;
  milestones: SiteMilestone[];
  _count?: {
    purchases: number;
    inventories: number;
    measurements: number;
  };
}

export default function SiteMastersPage() {
  const { lang, t } = useLanguage();
  const langRef = useRef(lang);
  langRef.current = lang;
  const toast = useToast();
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(SITE_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summaryTotals, setSummaryTotals] = useState({
    totalSites: 0,
    totalOrderValue: 0,
    totalDeductions: 0,
    totalNetValue: 0,
  });

  const fetchSites = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true);
      setError(null);
      const url = `/api/sites${buildSiteQuery({ page, limit, search })}`;
      const json = await fetchWithCache<any>(
        url,
        forceRefresh ? { ttlMs: 0 } : undefined,
        (fresh) => {
          if (fresh && (fresh.success || Array.isArray(fresh.data))) {
            setSites(fresh.data || []);
            setTotal(fresh.pagination?.total ?? fresh.total ?? (fresh.data?.length || 0));
            setTotalPages(fresh.pagination?.totalPages ?? 1);
            if (fresh.summary) setSummaryTotals(fresh.summary);
          }
        }
      );
      if (json && (json.success || Array.isArray(json.data))) {
        const list = json.data || [];
        setSites(list);
        setTotal(json.pagination?.total ?? json.total ?? list.length);
        setTotalPages(json.pagination?.totalPages ?? 1);
        if (json.summary) {
          setSummaryTotals(json.summary);
        } else {
          setSummaryTotals({
            totalSites: list.length,
            totalOrderValue: list.reduce((s: number, st: SiteItem) => s + Number(st.orderValue), 0),
            totalDeductions: list.reduce((s: number, st: SiteItem) => s + Number(st.deductionAmount), 0),
            totalNetValue: list.reduce((s: number, st: SiteItem) => s + Number(st.netOrderValue), 0),
          });
        }
      } else {
        throw new Error(json?.error || json?.message || (langRef.current === 'hi' ? 'साइट लोड करने में विफल' : 'Failed to load sites'));
      }
    } catch (err: any) {
      setError(err.message || (langRef.current === 'hi' ? 'सर्वर से कनेक्ट करने में त्रुटि' : 'Error connecting to server'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, search]);

  useEffect(() => {
    fetchSites();
  }, [fetchSites]);

  const handleDeleteSite = async (targetId: string) => {
    const siteObj = sites.find((s) => s.id === targetId);
    const prevSites = [...sites];

    setSites((prev) => prev.filter((s) => s.id !== targetId));
    setDeleteConfirmId(null);

    toast.success(
      lang === 'hi'
        ? `साइट '${siteObj?.name || ''}' हटा दी गई`
        : `Site '${siteObj?.name || ''}' deleted`,
      'Deleted'
    );

    try {
      const res = await api.delete(`/api/sites/${targetId}`);
      if (!res || !res.success) {
        setSites(prevSites);
        toast.error(lang === 'hi' ? 'साइट हटाने में विफल' : 'Failed to delete site', 'Error');
      } else {
        invalidateSiteCaches();
      }
    } catch (err: any) {
      setSites(prevSites);
      toast.error(err.message || (lang === 'hi' ? 'सर्वर त्रुटि' : 'Server error'), 'Error');
    }
  };

  const columns: Column<SiteItem>[] = useMemo(
    () => [
      {
        id: 'name',
        header: lang === 'hi' ? 'साइट व वर्क ऑर्डर' : 'Site & Work Order',
        accessor: (s) => (
          <div>
            <div className="font-medium text-text-primary text-sm">
              {lang === 'hi' && s.nameHindi ? s.nameHindi : s.name}
            </div>
            <div className="text-xs text-text-muted flex items-center gap-1.5 mt-0.5">
              <span className="font-mono px-1 rounded bg-page border border-border text-[11px] text-text-secondary">
                {s.workOrderNo}
              </span>
              <span>· {s.department}</span>
            </div>
            {s.location && (
              <div className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 text-text-muted" />
                {s.location}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'orderValue',
        header: lang === 'hi' ? 'अनुबंध मूल्य' : 'Contract Value',
        accessor: (s) => (
          <div className="text-right">
            <span className="font-medium text-text-primary text-xs">
              {formatCurrency(s.orderValue)}
            </span>
            <div className="text-[11px] text-text-muted">
              {lang === 'hi' ? 'टेंडर: ' : 'Tender: '}
              <span
                className={`font-semibold ${
                  Number(s.tenderRateBelowAbove) < 0 ? 'text-success' : 'text-danger'
                }`}
              >
                {Number(s.tenderRateBelowAbove) > 0 ? '+' : ''}
                {s.tenderRateBelowAbove}%
              </span>
            </div>
          </div>
        ),
      },
      {
        id: 'deduction',
        header: lang === 'hi' ? 'कटौतियां (SD/TDS)' : 'Deductions (SD/TDS)',
        accessor: (s) => (
          <div className="text-right">
            <span className="font-medium text-danger text-xs">
              -{formatCurrency(s.deductionAmount)}
            </span>
            <div className="text-[11px] text-text-muted">
              {lang === 'hi' ? 'जमानत राशि' : 'Retention'} ({s.deductionPct}%)
            </div>
          </div>
        ),
      },
      {
        id: 'netValue',
        header: lang === 'hi' ? 'शुद्ध अनुबंध मूल्य' : 'Net Contract Value',
        accessor: (s) => (
          <div className="text-right">
            <span className="font-semibold text-text-primary text-xs">
              {formatCurrency(s.netOrderValue)}
            </span>
            <div className="text-[11px] text-text-muted">
              {lang === 'hi' ? 'देय राशि' : 'Post deduction'}
            </div>
          </div>
        ),
      },
      {
        id: 'timeline',
        header: lang === 'hi' ? 'कार्य अवधि' : 'Timeline',
        accessor: (s) => (
          <div className="text-xs space-y-0.5">
            <div className="text-text-secondary">
              {lang === 'hi' ? 'आरंभ: ' : 'Start: '}
              <span className="font-medium text-text-primary">{formatDate(s.startDate)}</span>
            </div>
            <div className="text-text-secondary">
              {lang === 'hi' ? 'समाप्ति: ' : 'End: '}
              <span className="font-medium text-text-primary">{formatDate(s.completionDate)}</span>
            </div>
          </div>
        ),
      },
      {
        id: 'milestones',
        header: lang === 'hi' ? 'माइलस्टोन्स (I-VI)' : 'Milestones (I-VI)',
        accessor: (s) => {
          const completed = (s.milestones || []).filter((m) => m.status === 'COMPLETED').length;
          const total = (s.milestones || []).length || 6;
          const pct = Math.round((completed / total) * 100);
          return (
            <div className="w-28">
              <div className="flex justify-between text-[11px] font-medium text-text-secondary mb-1">
                <span>{completed}/{total}</span>
                <span>{pct}%</span>
              </div>
              <div className="w-full bg-border rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-brand h-1.5 rounded-full"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        id: 'action',
        header: lang === 'hi' ? 'कार्रवाई' : 'Actions',
        accessor: (s) => (
          <div className="flex items-center gap-1 justify-end">
            <Link href={`/site/masters/edit/${s.id}`}>
              <Button
                variant="ghost"
                size="sm"
                title={lang === 'hi' ? 'संपादित करें' : 'Edit'}
              >
                <Edit className="w-4 h-4 text-brand" />
              </Button>
            </Link>
            <Link href={`/site/masters/milestones/${s.id}`}>
              <Button variant="secondary" size="sm" icon={<Eye className="w-3.5 h-3.5 text-brand" />}>
                {lang === 'hi' ? 'माइलस्टोन्स' : 'Milestones'}
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteConfirmId(s.id)}
              title={lang === 'hi' ? 'हटाएं' : 'Delete'}
            >
              <Trash2 className="w-4 h-4 text-danger" />
            </Button>
          </div>
        ),
      },
    ],
    [lang]
  );

  return (
    <AppShell activeNav="/site/masters">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Site', href: '/site/dashboard' },
            { label: lang === 'hi' ? 'साइट मास्टर व वर्क ऑर्डर' : 'Site Masters' },
          ]}
          title={lang === 'hi' ? 'साइट मास्टर व वर्क ऑर्डर' : 'Site Master & Work Orders'}
          description={
            lang === 'hi'
              ? 'वर्क ऑर्डर, अनुबंध मूल्य, टेंडर दर छूट, कटौतियां व माइलस्टोन अनुसूची (I-VI) प्रबंधन'
              : 'Work orders, contract values, tender rates, deductions, and Milestone Schedule (I-VI) management'
          }
          rules={[
            lang === 'hi' ? 'नया वर्क ऑर्डर जोड़ने हेतु "नयी साइट जोड़ें" पर क्लिक करें।' : 'Click Add Construction Site to register a new awarded work order.',
            lang === 'hi' ? 'विभाग, टेंडर दर छूट और सुरक्षा कटौती (SD/TDS) प्रतिशत भरें।' : 'Specify department, tender premium/rebate, and retention deductions.',
            lang === 'hi' ? 'माइलस्टोन अनुसूची के तहत 6 चरणों की प्रगति ट्रैक करें।' : 'Track progress through 6 standard execution milestone gates (I-VI).',
          ]}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fetchSites(true)}
                isLoading={loading}
                icon={<RefreshCw className="w-4 h-4" />}
              >
                {lang === 'hi' ? 'रिफ्रेश' : 'Refresh'}
              </Button>
              <Link href="/site/masters/add">
                <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                  {lang === 'hi' ? 'नयी साइट जोड़ें' : 'Add Construction Site'}
                </Button>
              </Link>
            </div>
          }
        />

        {error && (
          <div className="p-3 bg-danger-subtle border border-danger/30 rounded-lg text-danger text-sm flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <p className="font-medium">{error}</p>
          </div>
        )}

        {/* 4 Compact KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <KpiCard
            title={lang === 'hi' ? 'सक्रिय साइट्स' : 'Active Sites'}
            value={`${formatIndianNumber(summaryTotals.totalSites)} ${lang === 'hi' ? 'साइट्स' : 'Sites'}`}
            subtext={lang === 'hi' ? 'सक्रिय सिविल कार्य' : 'Active civil works'}
            icon={<Building2 className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कुल अनुबंध मूल्य' : 'Total Contract Value'}
            value={formatCurrency(summaryTotals.totalOrderValue)}
            subtext={lang === 'hi' ? 'स्वीकृत अनुबंध मूल्य' : 'Aggregated contract value'}
            icon={<TrendingUp className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'सुरक्षा कटौती' : 'Security Deductions'}
            value={formatCurrency(summaryTotals.totalDeductions)}
            subtext={lang === 'hi' ? 'जमानत राशि (SD/TDS)' : 'Retention & deposits'}
            icon={<TrendingDown className="w-4 h-4 text-warning" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'शुद्ध अनुबंध मूल्य' : 'Net Contract Value'}
            value={formatCurrency(summaryTotals.totalNetValue)}
            subtext={lang === 'hi' ? 'कटौती उपरांत देय' : 'Payable post deductions'}
            icon={<Shield className="w-4 h-4 text-brand" />}
          />
        </div>

        {/* Site Master Table */}
        <SiteDataTable
          data={sites}
          columns={columns}
          loading={loading}
          error={error || undefined}
          onRetry={() => fetchSites(true)}
          searchPlaceholder={lang === 'hi' ? 'साइट, वर्क ऑर्डर या विभाग खोजें...' : 'Search site, work order or dept...'}
          exportFileName="Construction_Sites_Master_Register"
          serverPagination={{
            page,
            limit,
            total,
            totalPages,
            onPageChange: setPage,
            onLimitChange: (next) => { setLimit(next); setPage(1); },
            onSearchChange: (q) => { setSearch(q); setPage(1); },
          }}
          emptyTitle={lang === 'hi' ? 'कोई साइट नहीं मिली' : 'No sites found'}
          emptyDescription={lang === 'hi' ? 'नई कंस्ट्रक्शन साइट जोड़ने के लिए बटन दबाएं।' : 'Add a construction site to get started.'}
          emptyAction={
            <Link href="/site/masters/add">
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                {lang === 'hi' ? 'नई साइट जोड़ें' : 'Add Site'}
              </Button>
            </Link>
          }
        />

        {/* Delete Confirmation */}
        <ConfirmDialog
          isOpen={!!deleteConfirmId}
          title={lang === 'hi' ? 'साइट हटाएं' : 'Delete Site'}
          message={
            lang === 'hi'
              ? 'क्या आप वाकई इस कंस्ट्रक्शन साइट को हटाना चाहते हैं? संबंधित माइलस्टोन्स और खरीद रिकॉर्ड भी हटा दिए जाएंगे।'
              : 'Are you sure you want to delete this construction site? Associated milestones and purchase records will also be removed.'
          }
          confirmLabel={lang === 'hi' ? 'हाँ, हटाएं' : 'Delete'}
          cancelLabel={lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          isDanger
          onConfirm={() => deleteConfirmId && handleDeleteSite(deleteConfirmId)}
          onClose={() => setDeleteConfirmId(null)}
        />
      </div>
    </AppShell>
  );
}
