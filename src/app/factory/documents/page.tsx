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
import { Modal } from '../../../components/ui/Modal';
import { ImageViewerModal } from '../../../components/ui/ImageViewerModal';
import { ImageUploadField } from '../../../components/ui/ImageUploadField';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { formatDate } from '../../../lib/formatters';
import { parseMediaUrls, resolveMediaUrl, uploadImageFile } from '../../../lib/imageUpload';
import {
  FolderOpen,
  Plus,
  Layers,
  Eye,
  Trash2,
  FileText,
  ExternalLink,
  CheckCircle2,
  Upload,
  Lock,
  Unlock,
  KeyRound,
} from 'lucide-react';

interface DocumentRecord {
  id: string;
  title: string;
  category: string;
  siteId?: string | null;
  siteName?: string | null;
  documentDate?: string | null;
  fileUrls: string;
  notes?: string | null;
  isLocked?: boolean;
  uploadedBy?: string | null;
  createdAt: string;
}

const DOC_CATEGORIES = [
  { value: 'COMPANY_LEGAL', labelEn: 'Company / Registration / GST', labelHi: 'कंपनी / रजिस्ट्रेशन / GST' },
  { value: 'WORK_ORDER', labelEn: 'Work Order / Agreement', labelHi: 'वर्क ऑर्डर / अनुबंध' },
  { value: 'DRAWING', labelEn: 'Drawing / Layout Plan', labelHi: 'ड्राइंग / लेआउट प्लान' },
  { value: 'BILL_INVOICE', labelEn: 'Bill / Invoice / Receipt', labelHi: 'बिल / रसीद' },
  { value: 'PERMIT_NOC', labelEn: 'Permit / License / NOC', labelHi: 'परमिट / लाइसेंस / NOC' },
  { value: 'SITE_PHOTO', labelEn: 'Site / Factory Photos', labelHi: 'साइट / फैक्ट्री फोटो' },
  { value: 'OTHER', labelEn: 'Other Document', labelHi: 'अन्य दस्तावेज़' },
];

export default function DocumentsVaultPage() {
  const { lang } = useLanguage();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'register' | 'upload'>('register');
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('COMPANY_LEGAL');
  const [documentDate, setDocumentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [fileUrls, setFileUrls] = useState('');
  const [notes, setNotes] = useState('');
  const [lockPin, setLockPin] = useState('');

  const [viewTarget, setViewTarget] = useState<DocumentRecord | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [pinModal, setPinModal] = useState<{ mode: 'lock' | 'unlock'; doc: DocumentRecord } | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinLoading, setPinLoading] = useState(false);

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

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/site-documents', {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setDocuments(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      toast.error(lang === 'hi' ? 'दस्तावेज़ लोड करने में त्रुटि' : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, [lang, toast]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingFiles(true);
    try {
      const uploaded: string[] = [];
      for (const f of files) {
        const u = await uploadImageFile(f, 'DOCUMENT');
        if (u) uploaded.push(u);
      }
      if (uploaded.length > 0) {
        const existing = parseMediaUrls(fileUrls);
        setFileUrls([...existing, ...uploaded].join(','));
        toast.success(`${uploaded.length} file(s) uploaded.`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload file');
    } finally {
      setUploadingFiles(false);
      e.target.value = '';
    }
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(lang === 'hi' ? 'कृपया दस्तावेज़ का नाम दर्ज करें' : 'Please enter document title');
      return;
    }
    if (!fileUrls.trim()) {
      toast.error(lang === 'hi' ? 'कृपया कम से कम एक फोटो या फाइल अपलोड करें' : 'Please upload at least one image or file');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/site-documents', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          title: title.trim(),
          category,
          documentDate,
          fileUrls,
          notes: notes.trim() || null,
          lockPin: lockPin.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success(lang === 'hi' ? 'दस्तावेज़ सुरक्षित हो गया' : 'Document saved safely');
        setTitle('');
        setFileUrls('');
        setNotes('');
        setLockPin('');
        setActiveTab('register');
        await fetchDocuments();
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
      return true;
    });
  }, [documents, categoryFilter]);

  const columns: Column<DocumentRecord>[] = useMemo(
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
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-text-primary text-sm">{d.title}</span>
              {d.isLocked && (
                <Badge variant="warning">
                  <Lock className="w-3 h-3 mr-1" />
                  {lang === 'hi' ? 'लॉक्ड' : 'Locked'}
                </Badge>
              )}
            </div>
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
        id: 'files',
        header: lang === 'hi' ? 'फाइलें / फोटो' : 'Files / Photos',
        accessor: (d) => {
          if (d.isLocked) {
            return (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPinInput('');
                  setPinModal({ mode: 'unlock', doc: d });
                }}
                icon={<KeyRound className="w-3.5 h-3.5 text-amber-600" />}
              >
                <span>{lang === 'hi' ? 'पिन से खोलें' : 'Unlock with PIN'}</span>
              </Button>
            );
          }
          const urls = parseMediaUrls(d.fileUrls);
          const imageUrls = urls.filter((u) => !/\.(pdf|doc|docx|xls|xlsx|csv|txt|rtf)(\?|$)/i.test(u));
          return (
            <div className="flex items-center gap-2 flex-wrap">
              {imageUrls.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setViewTarget({ ...d, fileUrls: imageUrls.join(',') })}
                  icon={<Eye className="w-3.5 h-3.5 text-brand" />}
                >
                  <span>{lang === 'hi' ? `फोटो (${imageUrls.length})` : `View (${imageUrls.length})`}</span>
                </Button>
              )}
              {urls.map((u, idx) => (
                <a
                  key={`${u}-${idx}`}
                  href={resolveMediaUrl(u)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border hover:bg-page text-xs text-text-secondary hover:text-brand"
                  title="Open file in new tab"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>{urls.length > 1 ? `File ${idx + 1}` : 'Open'}</span>
                </a>
              ))}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: lang === 'hi' ? 'कार्रवाई' : 'Actions',
        align: 'right',
        accessor: (d) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => {
                setPinInput('');
                setPinModal({ mode: d.isLocked ? 'unlock' : 'lock', doc: d });
              }}
              className="p-1.5 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors cursor-pointer"
              title={d.isLocked ? (lang === 'hi' ? 'पिन से अनलॉक करें' : 'Unlock with PIN') : (lang === 'hi' ? 'पिन लॉक लगाएँ' : 'Lock with PIN')}
            >
              {d.isLocked ? <Unlock className="w-4 h-4 text-amber-600" /> : <Lock className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDeleteId(d.id)}
              className="p-1.5 rounded text-text-secondary hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer"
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

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/documents">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Factory', href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'दस्तावेज़' : 'Documents' },
          ]}
          title={lang === 'hi' ? 'दस्तावेज़ वॉल्ट (Documents)' : 'Documents Vault'}
          description={
            lang === 'hi'
              ? 'कंपनी, साइट व काम से जुड़े सभी जरूरी दस्तावेज़ (फोटो, PDF, बिल, एग्रीमेंट) सुरक्षित रखें'
              : 'Upload and store important company, factory, and site documents (images, PDFs, bills, agreements) safely'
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
                : lang === 'hi' ? 'नया दस्तावेज़ जोड़ें' : 'Upload Document'}
            </Button>
          }
        />

        {activeTab === 'upload' ? (
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <FolderOpen className="w-5 h-5 text-brand" />
              <h2 className="text-base font-semibold text-text-primary">
                {lang === 'hi' ? 'नया दस्तावेज़ अपलोड करें' : 'Upload New Document'}
              </h2>
            </div>

            <form onSubmit={handleSaveDocument} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  label={lang === 'hi' ? 'दस्तावेज़ का नाम' : 'Document Title'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: GST सर्टिफिकेट / वर्क ऑर्डर' : 'e.g. GST Certificate / Work Order'}
                />

                <div>
                  <label className="block text-sm font-medium text-text-primary mb-1.5">
                    {lang === 'hi' ? 'श्रेणी (Category)' : 'Category'}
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

                <FormField
                  label={lang === 'hi' ? 'दस्तावेज़ दिनांक' : 'Document Date'}
                  type="date"
                  value={documentDate}
                  onChange={(e) => setDocumentDate(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  label={lang === 'hi' ? 'विवरण / टिप्पणी (वैकल्पिक)' : 'Notes / Description (Optional)'}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={lang === 'hi' ? 'दस्तावेज़ के बारे में संक्षिप्त जानकारी...' : 'Brief details about this document...'}
                />
                <FormField
                  label={lang === 'hi' ? 'प्राइवेसी पिन लॉक (वैकल्पिक, कम से कम 4 अंक)' : 'Privacy PIN Lock (Optional, min 4 digits)'}
                  type="password"
                  value={lockPin}
                  onChange={(e) => setLockPin(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे 1234 (खाली छोड़ें यदि लॉक नहीं करना)' : 'e.g. 1234 (leave blank for unlocked)'}
                />
              </div>

              <ImageUploadField
                label={lang === 'hi' ? 'फोटो अपलोड करें (एक से अधिक चुन सकते हैं)' : 'Upload Photos / Scans (Multiple Supported)'}
                value={fileUrls}
                onChange={setFileUrls}
                category="DOCUMENT"
                multiple
              />

              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-dashed border-border bg-page/50">
                <div className="text-xs text-text-secondary">
                  {lang === 'hi'
                    ? 'PDF, Word, Excel या कोई अन्य दस्तावेज़ फाइल भी जोड़ सकते हैं:'
                    : 'Or attach PDF, Word, or Excel files directly:'}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-border hover:border-brand text-xs font-semibold text-text-primary cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-brand" />
                  <span>{uploadingFiles ? 'Uploading...' : lang === 'hi' ? 'PDF / फाइल चुनें' : 'Attach PDF / File'}</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,image/*"
                    multiple
                    onChange={handleFileAttach}
                    className="hidden"
                  />
                </label>
              </div>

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
            </Card>

            <DataTable
              columns={columns}
              data={filteredDocuments}
              isLoading={loading}
              searchPlaceholder={lang === 'hi' ? 'दस्तावेज़ खोजें (नाम, नोट्स)...' : 'Search documents (title, notes)...'}
              exportFileName="Moldins_ERP_Documents"
            />
          </div>
        )}

        <ImageViewerModal
          isOpen={!!viewTarget}
          onClose={() => setViewTarget(null)}
          imageUrl={viewTarget?.fileUrls || null}
          title={viewTarget?.title || 'Document Preview'}
        />

        <Modal
          isOpen={Boolean(pinModal)}
          onClose={() => setPinModal(null)}
          title={
            pinModal?.mode === 'lock'
              ? lang === 'hi'
                ? 'दस्तावेज़ पर पिन लॉक लगाएँ'
                : 'Lock Document with PIN'
              : lang === 'hi'
              ? 'लॉक्ड दस्तावेज़ खोलें'
              : 'Unlock Protected Document'
          }
          size="sm"
        >
          <div className="space-y-4">
            <div className="text-xs text-text-secondary">
              {pinModal?.mode === 'lock'
                ? lang === 'hi'
                  ? `"${pinModal?.doc.title}" को सुरक्षित करने के लिए 4+ अंकों का पिन सेट करें:`
                  : `Set a 4+ digit PIN to protect "${pinModal?.doc.title}":`
                : lang === 'hi'
                ? `"${pinModal?.doc.title}" देखने या अनलॉक करने के लिए पिन दर्ज करें:`
                : `Enter the PIN to view or unlock "${pinModal?.doc.title}":`}
            </div>
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={lang === 'hi' ? 'पिन दर्ज करें...' : 'Enter PIN...'}
              className="w-full h-10 px-3 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-brand"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              {pinModal?.mode === 'lock' ? (
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={pinLoading}
                  onClick={async () => {
                    if (pinInput.trim().length < 4) {
                      toast.error(lang === 'hi' ? 'पिन कम से कम 4 अंकों का होना चाहिए' : 'PIN must be at least 4 characters', 'Error');
                      return;
                    }
                    setPinLoading(true);
                    try {
                      const res = await fetch(`/api/site-documents/${pinModal.doc.id}/lock`, {
                        method: 'PATCH',
                        headers: getAuthHeaders(),
                        credentials: 'include',
                        body: JSON.stringify({ pin: pinInput.trim() }),
                      });
                      const json = await res.json();
                      if (!res.ok || !json.success) throw new Error(json.error || 'Failed');
                      toast.success(lang === 'hi' ? 'दस्तावेज़ लॉक हो गया' : 'Document locked', 'Locked');
                      setPinModal(null);
                      fetchDocuments();
                    } catch (err: any) {
                      toast.error(err.message || 'Failed to lock', 'Error');
                    } finally {
                      setPinLoading(false);
                    }
                  }}
                >
                  {lang === 'hi' ? 'लॉक करें' : 'Lock Document'}
                </Button>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={pinLoading}
                    onClick={async () => {
                      if (!pinModal) return;
                      setPinLoading(true);
                      try {
                        const res = await fetch(`/api/site-documents/${pinModal.doc.id}/unlock`, {
                          method: 'POST',
                          headers: getAuthHeaders(),
                          credentials: 'include',
                          body: JSON.stringify({ pin: pinInput.trim(), permanent: true }),
                        });
                        const json = await res.json();
                        if (!res.ok || !json.success) throw new Error(json.error || 'Invalid PIN');
                        toast.success(lang === 'hi' ? 'दस्तावेज़ स्थायी रूप से अनलॉक हो गया' : 'Document unlocked permanently', 'Unlocked');
                        setPinModal(null);
                        fetchDocuments();
                      } catch (err: any) {
                        toast.error(err.message || 'Wrong PIN', 'Error');
                      } finally {
                        setPinLoading(false);
                      }
                    }}
                  >
                    {lang === 'hi' ? 'लॉक हटाएँ' : 'Remove Lock'}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={pinLoading}
                    onClick={async () => {
                      if (!pinModal) return;
                      setPinLoading(true);
                      try {
                        const res = await fetch(`/api/site-documents/${pinModal.doc.id}/unlock`, {
                          method: 'POST',
                          headers: getAuthHeaders(),
                          credentials: 'include',
                          body: JSON.stringify({ pin: pinInput.trim(), permanent: false }),
                        });
                        const json = await res.json();
                        if (!res.ok || !json.success) throw new Error(json.error || 'Invalid PIN');
                        const docWithFiles = { ...pinModal.doc, fileUrls: json.fileUrls, isLocked: false };
                        setPinModal(null);
                        setViewTarget(docWithFiles);
                      } catch (err: any) {
                        toast.error(err.message || 'Wrong PIN', 'Error');
                      } finally {
                        setPinLoading(false);
                      }
                    }}
                  >
                    {lang === 'hi' ? 'केवल देखें' : 'View Once'}
                  </Button>
                </>
              )}
            </div>
          </div>
        </Modal>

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
