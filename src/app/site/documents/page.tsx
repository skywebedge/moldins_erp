'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { FormField } from '../../../components/ui/FormField';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { ImageViewerModal } from '../../../components/ui/ImageViewerModal';
import { ImageUploadField } from '../../../components/ui/ImageUploadField';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { formatDate } from '../../../lib/formatters';
import { parseMediaUrls, resolveMediaUrl } from '../../../lib/imageUpload';
import {
  FolderOpen,
  Plus,
  Layers,
  Eye,
  Trash2,
  FileText,
  ExternalLink,
  CheckCircle2,
  Building2,
} from 'lucide-react';

interface SiteOption {
  id: string;
  name: string;
}

interface SiteDocument {
  id: string;
  title: string;
  category: string;
  siteId?: string | null;
  siteName?: string | null;
  documentDate?: string | null;
  fileUrls: string;
  notes?: string | null;
  uploadedBy?: string | null;
  createdAt: string;
}

const DOC_CATEGORIES = [
  { value: 'WORK_ORDER', labelEn: 'Work Order / Agreement', labelHi: 'वर्क ऑर्डर / अनुबंध' },
  { value: 'DRAWING', labelEn: 'Drawing / Layout Plan', labelHi: 'ड्राइंग / लेआउट प्लान' },
  { value: 'BILL_INVOICE', labelEn: 'Bill / Invoice / Receipt', labelHi: 'बिल / रसीद' },
  { value: 'PERMIT_NOC', labelEn: 'Permit / NOC / Approval', labelHi: 'परमिट / NOC / स्वीकृति' },
  { value: 'SITE_PHOTO', labelEn: 'Site Inspection Photos', labelHi: 'साइट निरीक्षण फोटो' },
  { value: 'OTHER', labelEn: 'Other Document', labelHi: 'अन्य दस्तावेज़' },
];

export default function SiteDocumentsPage() {
  const { lang } = useLanguage();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'register' | 'upload'>('register');
  const [documents, setDocuments] = useState<SiteDocument[]>([]);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [siteFilter, setSiteFilter] = useState<string>('ALL');

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('WORK_ORDER');
  const [siteId, setSiteId] = useState('');
  const [documentDate, setDocumentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [fileUrls, setFileUrls] = useState('');
  const [notes, setNotes] = useState('');

  // Viewer & Delete state
  const [viewTarget, setViewTarget] = useState<SiteDocument | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const getAuthHeaders = () => {
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
        : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = getAuthHeaders();
      const [docsRes, sitesRes] = await Promise.all([
        fetch('/api/site-documents', { headers, credentials: 'include', cache: 'no-store' }),
        fetch('/api/sites?limit=200', { headers, credentials: 'include', cache: 'no-store' }),
      ]);
      const docsJson = await docsRes.json().catch(() => null);
      if (docsRes.ok && docsJson?.success) {
        setDocuments(Array.isArray(docsJson.data) ? docsJson.data : []);
      }
      const sitesJson = await sitesRes.json().catch(() => null);
      if (sitesRes.ok && sitesJson?.success) {
        setSites(Array.isArray(sitesJson.data) ? sitesJson.data : []);
      }
    } catch {
      toast.error(lang === 'hi' ? 'दस्तावेज़ लोड करने में त्रुटि' : 'Failed to load site documents');
    } finally {
      setLoading(false);
    }
  }, [lang, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(lang === 'hi' ? 'कृपया दस्तावेज़ का नाम दर्ज करें' : 'Please enter document title');
      return;
    }
    if (!fileUrls.trim()) {
      toast.error(lang === 'hi' ? 'कृपया कम से कम एक फोटो या फाइल अपलोड करें' : 'Please upload at least one image or document');
      return;
    }

    setSubmitting(true);
    try {
      const selectedSite = sites.find((s) => s.id === siteId);
      const res = await fetch('/api/site-documents', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          title: title.trim(),
          category,
          siteId: siteId || null,
          siteName: selectedSite?.name || null,
          documentDate,
          fileUrls,
          notes: notes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success(lang === 'hi' ? 'दस्तावेज़ सुरक्षित हो गया' : 'Document saved safely');
        setTitle('');
        setFileUrls('');
        setNotes('');
        setActiveTab('register');
        await fetchData();
      } else {
        toast.error(json?.error || 'Failed to save document');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save document');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await fetch(`/api/site-documents/${deleteId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== deleteId));
        toast.success(lang === 'hi' ? 'दस्तावेज़ हटाया गया' : 'Document deleted');
      } else {
        toast.error('Failed to delete document');
      }
    } catch {
      toast.error('Failed to delete document');
    } finally {
      setDeleteId(null);
    }
  };

  const filteredDocuments = useMemo(() => {
    return documents.filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (siteFilter !== 'ALL' && d.siteId !== siteFilter) return false;
      return true;
    });
  }, [documents, categoryFilter, siteFilter]);

  const columns: Column<SiteDocument>[] = useMemo(
    () => [
      {
        id: 'documentDate',
        header: lang === 'hi' ? 'दिनांक' : 'Date',
        accessor: (d) => (
          <span className="text-xs text-text-secondary tabular-nums">
            {d.documentDate ? formatDate(d.documentDate) : formatDate(d.createdAt)}
          </span>
        ),
        sortable: true,
      },
      {
        id: 'title',
        header: lang === 'hi' ? 'दस्तावेज़ का नाम' : 'Document Title',
        accessor: (d) => (
          <div>
            <div className="font-semibold text-text-primary text-sm">{d.title}</div>
            {d.notes && <div className="text-[11px] text-text-muted mt-0.5">{d.notes}</div>}
          </div>
        ),
        sortable: true,
      },
      {
        id: 'category',
        header: lang === 'hi' ? 'श्रेणी' : 'Category',
        accessor: (d) => {
          const cat = DOC_CATEGORIES.find((c) => c.value === d.category);
          return (
            <Badge variant="info">
              {cat ? (lang === 'hi' ? cat.labelHi : cat.labelEn) : d.category}
            </Badge>
          );
        },
      },
      {
        id: 'siteName',
        header: lang === 'hi' ? 'साइट' : 'Site',
        accessor: (d) => (
          <div className="flex items-center gap-1.5 text-xs text-text-secondary">
            {d.siteName ? (
              <>
                <Building2 className="w-3.5 h-3.5 text-brand shrink-0" />
                <span>{d.siteName}</span>
              </>
            ) : (
              <span className="text-text-muted">{lang === 'hi' ? 'सामान्य' : 'General'}</span>
            )}
          </div>
        ),
      },
      {
        id: 'files',
        header: lang === 'hi' ? 'फाइलें / फोटो' : 'Files / Photos',
        accessor: (d) => {
          const urls = parseMediaUrls(d.fileUrls);
          return (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setViewTarget(d)}
                icon={<Eye className="w-3.5 h-3.5 text-brand" />}
              >
                <span>
                  {lang === 'hi'
                    ? `देखें (${urls.length})`
                    : `View (${urls.length})`}
                </span>
              </Button>
              {urls[0] && (
                <a
                  href={resolveMediaUrl(urls[0])}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded border border-border hover:bg-page text-text-secondary hover:text-brand"
                  title={lang === 'hi' ? 'नए टैब में खोलें' : 'Open in new tab'}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: lang === 'hi' ? 'कार्रवाई' : 'Actions',
        align: 'right',
        accessor: (d) => (
          <button
            type="button"
            onClick={() => setDeleteId(d.id)}
            className="p-1.5 rounded text-text-secondary hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer"
            title={lang === 'hi' ? 'हटाएं' : 'Delete'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ),
      },
    ],
    [lang]
  );

  return (
    <AppShell activeDivision="SITE" activeNav="/site/documents">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Site', href: '/site/dashboard' },
            { label: lang === 'hi' ? 'साइट दस्तावेज़' : 'Site Documentation' },
          ]}
          title={lang === 'hi' ? 'साइट दस्तावेज़ वॉल्ट (Documentation)' : 'Site Documentation Vault'}
          description={
            lang === 'hi'
              ? 'साइट के वर्क ऑर्डर, ड्राइंग, परमिट, बिल व फोटो सुरक्षित अपलोड करें ताकि कभी गुम न हों'
              : 'Upload and store site work orders, drawings, permits, bills, and photos permanently for quick retrieval'
          }
          actions={
            <Button
              variant={activeTab === 'upload' ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setActiveTab(activeTab === 'upload' ? 'register' : 'upload')}
              icon={activeTab === 'upload' ? <Layers className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            >
              {activeTab === 'upload'
                ? lang === 'hi' ? 'दस्तावेज़ सूची देखें' : 'View Documents'
                : lang === 'hi' ? 'दस्तावेज़ अपलोड करें' : 'Upload Document'}
            </Button>
          }
        />

        {activeTab === 'upload' ? (
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <FolderOpen className="w-5 h-5 text-brand" />
              <h2 className="text-base font-semibold text-text-primary">
                {lang === 'hi' ? 'नया साइट दस्तावेज़ अपलोड करें' : 'Upload New Site Document'}
              </h2>
            </div>

            <form onSubmit={handleSaveDocument} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  label={lang === 'hi' ? 'दस्तावेज़ का नाम' : 'Document Title'}
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: NH-48 वर्क ऑर्डर कॉपी' : 'e.g. NH-48 Work Order Copy'}
                />

                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1.5">
                    {lang === 'hi' ? 'श्रेणी (Category)' : 'Document Category'}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-9 px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:border-brand cursor-pointer"
                  >
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {lang === 'hi' ? c.labelHi : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1.5">
                    {lang === 'hi' ? 'साइट चुनें (वैकल्पिक)' : 'Select Site (Optional)'}
                  </label>
                  <select
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    className="w-full h-9 px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:border-brand cursor-pointer"
                  >
                    <option value="">{lang === 'hi' ? '-- सामान्य / सभी साइट --' : '-- General / All Sites --'}</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <FormField
                  label={lang === 'hi' ? 'दस्तावेज़ दिनांक' : 'Document Date'}
                  type="date"
                  value={documentDate}
                  onChange={(e) => setDocumentDate(e.target.value)}
                />
              </div>

              <FormField
                label={lang === 'hi' ? 'विवरण / टिप्पणी (वैकल्पिक)' : 'Notes / Description (Optional)'}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={lang === 'hi' ? 'दस्तावेज़ के बारे में संक्षिप्त जानकारी...' : 'Brief details about this document...'}
              />

              <ImageUploadField
                label={lang === 'hi' ? 'दस्तावेज़ फोटो अपलोड करें (एक से अधिक चुन सकते हैं) *' : 'Upload Document Photos / Pages (Multiple Supported) *'}
                value={fileUrls}
                onChange={setFileUrls}
                category="SITE_DOCUMENT"
                multiple
              />

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="secondary" onClick={() => setActiveTab('register')}>
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={submitting}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                >
                  {lang === 'hi' ? 'दस्तावेज़ सहेजें' : 'Save Document'}
                </Button>
              </div>
            </form>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card className="p-4 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-text-muted" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-9 px-3 text-xs font-medium bg-surface text-text-primary border border-border rounded-lg focus:outline-none focus:border-brand cursor-pointer"
                >
                  <option value="ALL">{lang === 'hi' ? 'सभी श्रेणियाँ' : 'All Categories'}</option>
                  {DOC_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {lang === 'hi' ? c.labelHi : c.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-text-muted" />
                <select
                  value={siteFilter}
                  onChange={(e) => setSiteFilter(e.target.value)}
                  className="h-9 px-3 text-xs font-medium bg-surface text-text-primary border border-border rounded-lg focus:outline-none focus:border-brand cursor-pointer"
                >
                  <option value="ALL">{lang === 'hi' ? 'सभी साइट्स' : 'All Sites'}</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </Card>

            <DataTable
              columns={columns}
              data={filteredDocuments}
              isLoading={loading}
              searchPlaceholder={lang === 'hi' ? 'दस्तावेज़ खोजें (नाम, साइट, नोट्स)...' : 'Search documents (title, site, notes)...'}
              exportFileName="Moldins_ERP_Site_Documents"
            />
          </div>
        )}

        <ImageViewerModal
          isOpen={!!viewTarget}
          onClose={() => setViewTarget(null)}
          imageUrl={viewTarget?.fileUrls || null}
          title={viewTarget?.title || 'Document Preview'}
        />

        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDelete}
          title={lang === 'hi' ? 'दस्तावेज़ हटाएं?' : 'Delete Document?'}
          message={lang === 'hi' ? 'क्या आप वाकई इस दस्तावेज़ को हटाना चाहते हैं?' : 'Are you sure you want to delete this document?'}
          confirmText={lang === 'hi' ? 'हटाएं' : 'Delete'}
          variant="danger"
        />
      </div>
    </AppShell>
  );
}
