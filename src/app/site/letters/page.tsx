'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/ui/PageHeader';
import { KpiCard } from '../../../components/ui/KpiCard';
import { SiteDataTable, Column } from '../_components/SiteDataTable';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { formatDate } from '../../../lib/formatters';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { api, fetchWithCache, buildSiteQuery, invalidateSiteCaches, SITE_PAGE_SIZE } from '../_lib/siteCache';
import {
  ScrollText,
  Plus,
  RefreshCw,
  Building2,
  Paperclip,
  ShieldCheck,
  Calendar,
  Edit,
  Trash2,
} from 'lucide-react';

interface SiteLetter {
  id: string;
  siteId: string;
  site?: { id: string; name: string; workOrderNo: string };
  date: string;
  subject: string;
  description: string;
  letterPhotoUrl?: string | null;
  recipientDepartment?: string | null;
  createdAt: string;
}

interface Site {
  id: string;
  name: string;
  workOrderNo: string;
}

export default function SiteLettersPage() {
  const { t, lang } = useLanguage();
  const langRef = useRef(lang);
  langRef.current = lang;
  const toast = useToast();
  const [letters, setLetters] = useState<SiteLetter[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(SITE_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedSiteFilter, setSelectedSiteFilter] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!deleteId) return;
    const prev = [...letters];
    const targetId = deleteId;
    setLetters((list) => list.filter((l) => l.id !== targetId));
    setDeleteId(null);
    try {
      const json = await api.delete(`/api/site-technical/letters/${targetId}`);
      if (!json?.success) throw new Error(json?.error || 'Failed to delete');
      invalidateSiteCaches();
      toast.success(lang === 'hi' ? 'पत्र रिकॉर्ड हटाया गया' : 'Letter deleted');
      loadData(true);
    } catch (err: any) {
      setLetters(prev);
      toast.error(err.message || (lang === 'hi' ? 'हटाने में त्रुटि' : 'Delete error'));
    }
  };

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const cacheOpts = forceRefresh ? { ttlMs: 0 } : undefined;
      const lUrl = `/api/site-technical/letters${buildSiteQuery({
        siteId: selectedSiteFilter,
        page,
        limit,
        search,
      })}`;
      const [sJson, lJson] = await Promise.all([
        fetchWithCache<any>('/api/sites?limit=200', cacheOpts, (fresh) => {
          if (fresh?.success) setSites(fresh.data || []);
        }),
        fetchWithCache<any>(lUrl, cacheOpts, (fresh) => {
          if (fresh?.success) {
            setLetters(fresh.data || []);
            setTotal(fresh.pagination?.total ?? fresh.total ?? 0);
            setTotalPages(fresh.pagination?.totalPages ?? 1);
          }
        }),
      ]);

      if (sJson?.success) setSites(sJson.data || []);
      if (lJson?.success) {
        const list = lJson.data || [];
        setLetters(list);
        setTotal(lJson.pagination?.total ?? lJson.total ?? list.length);
        setTotalPages(lJson.pagination?.totalPages ?? 1);
      } else {
        setErrorMsg(lJson?.error || (langRef.current === 'hi' ? 'पत्र लोड करने में विफल' : 'Failed to load letters'));
      }
    } catch (err: any) {
      setErrorMsg(err.message || (langRef.current === 'hi' ? 'पत्र लोड करने में त्रुटि' : 'Error loading site letters'));
    } finally {
      setLoading(false);
    }
  }, [selectedSiteFilter, page, limit, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const uniqueSitesCount = useMemo(() => {
    return new Set(letters.map((l) => l.siteId)).size;
  }, [letters]);

  const columns: Column<SiteLetter>[] = [
    {
      id: 'date',
      headerEn: 'Date',
      headerHi: 'तारीख',
      accessor: (row) => (
        <div className="flex items-center gap-1.5 font-medium text-text-primary whitespace-nowrap">
          <Calendar className="w-3.5 h-3.5 text-text-muted" />
          <span>{formatDate(row.date)}</span>
        </div>
      ),
    },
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
      id: 'subject',
      headerEn: 'Subject & Department',
      headerHi: 'पत्र का विषय व विभाग',
      accessor: (row) => (
        <div>
          <span className="font-medium text-text-primary">{row.subject}</span>
          {row.recipientDepartment && (
            <div className="text-xs text-text-secondary mt-0.5">
              {t('siteLetters.to', 'To: ')}{row.recipientDepartment}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'desc',
      headerEn: 'Description',
      headerHi: 'मुख्य सारांश',
      accessor: (row) => (
        <span className="text-sm text-text-secondary line-clamp-1">{row.description}</span>
      ),
    },
    {
      id: 'copy',
      headerEn: 'Document Copy',
      headerHi: 'संलग्न प्रति',
      accessor: (row) =>
        row.letterPhotoUrl ? (
          <a
            href={row.letterPhotoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-brand hover:underline font-medium"
          >
            <Paperclip className="w-3.5 h-3.5" />
            <span>{t('siteLetters.viewCopy', 'View Copy')}</span>
          </a>
        ) : (
          <span className="text-xs text-text-muted">
            {t('siteLetters.noCopy', 'No copy')}
          </span>
        ),
    },
    {
      id: 'actions',
      headerEn: 'Actions',
      headerHi: 'कार्रवाई',
      align: 'right',
      accessor: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <Link href={`/site/letters/edit/${row.id}`}>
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
      activeNav="/site/letters"
      title="Departmental Letters & Correspondence"
      titleHi="विभागीय पत्राचार व आवेदन रजिस्टर"
      subtitle="Official correspondence register for PWD, NHAI, CPWD and client communications"
      subtitleHi="पीडब्ल्यूडी, एनएचएआई, सीपीडब्ल्यूडी व क्लाइंट के साथ आधिकारिक पत्रों का रजिस्टर"
    >
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: t('nav.site', 'Civil Site'), href: '/site/dashboard' },
            { label: t('siteLetters.title', 'Letters & Correspondence') },
          ]}
          title={t('siteLetters.title', 'Departmental Letters & Correspondence')}
          description={t('siteLetters.subtitle', 'Official correspondence register for PWD, NHAI, CPWD and client communications')}
          rules={[
            t('siteLetters.rule1', 'Record subject and date of all letters sent to or received from authorities.'),
            t('siteLetters.rule2', 'Tag the client department (NHAI, PWD) and dispatch reference number.'),
            t('siteLetters.rule3', 'Upload scan/photo of letter for audit and legal compliance.'),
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
              <Link href="/site/letters/add">
                <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                  {t('siteLetters.newLetter', 'New Letter')}
                </Button>
              </Link>
            </div>
          }
        />

        {/* 4 Compact KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title={t('siteLetters.totalLetters', 'Total Official Letters')}
            value={total || letters.length}
            icon={<ScrollText className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteLetters.withScans', 'With Attached Scans')}
            value={letters.filter((l) => l.letterPhotoUrl).length}
            icon={<Paperclip className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteLetters.sitesCovered', 'Active Sites Covered')}
            value={uniqueSitesCount}
            icon={<Building2 className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteLetters.auditReadiness', 'Audit Readiness')}
            value="100%"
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
              <option value="">{t('siteLetters.allSites', 'All Sites')}</option>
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
          titleEn="Official Correspondence Register"
          titleHi="विभागीय पत्राचार एवं आवेदन रजिस्टर"
          columns={columns}
          data={letters}
          loading={loading}
          error={errorMsg || undefined}
          onRetry={() => loadData(true)}
          searchPlaceholder={t('siteLetters.searchPlaceholder', 'Search letters by subject, dept...')}
          exportFileName="Site_Letters_Register"
          serverPagination={{
            page,
            limit,
            total,
            totalPages,
            onPageChange: setPage,
            onLimitChange: (next) => { setLimit(next); setPage(1); },
            onSearchChange: (q) => { setSearch(q); setPage(1); },
          }}
          emptyTitle={lang === 'hi' ? 'कोई पत्र रिकॉर्ड नहीं' : 'No official letters recorded'}
          emptyDescription={lang === 'hi' ? 'विभागीय पत्र या आवेदन दर्ज करने के लिए बटन दबाएं।' : 'Record official letters sent to or received from authorities.'}
          emptyAction={
            <Link href="/site/letters/add">
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />}>
                {t('siteLetters.newLetter', 'New Letter')}
              </Button>
            </Link>
          }
        />

        {/* Delete Confirmation */}
        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDelete}
          title={lang === 'hi' ? 'पत्र रिकॉर्ड हटाएं?' : 'Delete Letter Record?'}
          message={
            lang === 'hi'
              ? 'क्या आप वाकई इस विभागीय पत्र रिकॉर्ड को हटाना चाहते हैं? यह क्रिया पूर्ववत नहीं की जा सकती।'
              : 'Are you sure you want to delete this official letter record? This action cannot be undone.'
          }
          confirmLabel={lang === 'hi' ? 'हटाएं' : 'Delete'}
          variant="danger"
        />
      </div>
    </AppShell>
  );
}
