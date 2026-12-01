'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ReceiptIndianRupee,
  Save,
  IndianRupee,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { AppShell } from '../../../../../components/layout/AppShell';
import { PageHeader } from '../../../../../components/layout/PageHeader';
import { Card } from '../../../../../components/ui/Card';
import { Button } from '../../../../../components/ui/Button';
import { ImageUploadField } from '../../../../../components/ui/ImageUploadField';
import { useLanguage } from '../../../../../context/LanguageContext';
import { useToast } from '../../../../../context/ToastContext';
import { api, fetchWithCache, invalidateSiteCaches } from '../../../_lib/siteCache';
import { SiteFormSkeleton } from '../../../_components/SiteFormSkeleton';

export default function EditSiteExpensePage() {
  const params = useParams();
  const router = useRouter();
  const { lang } = useLanguage();
  const toast = useToast();
  const recordId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [formData, setFormData] = useState({
    siteId: '',
    expenseType: 'MISC',
    amount: '',
    date: '',
    description: '',
    remarks: '',
    photoUrl: '',
  });

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [siteJson, json] = await Promise.all([
          fetchWithCache<any>('/api/sites?limit=200'),
          fetchWithCache<any>(`/api/site-operations/expenses/${recordId}`),
        ]);

        if (siteJson?.success && Array.isArray(siteJson.data)) {
          setSites(siteJson.data);
        }

        if (json?.success && json.data) {
          const r = json.data;
          setFormData({
            siteId: r.siteId || '',
            expenseType: r.expenseType || 'MISC',
            amount: String(r.amount || ''),
            date: r.date ? new Date(r.date).toISOString().split('T')[0] : '',
            description: r.description || '',
            remarks: r.remarks || '',
            photoUrl: r.photoUrl || '',
          });
        } else {
          setErrorMsg(json?.error || json?.message || (lang === 'hi' ? 'साइट खर्च लोड नहीं हो सका' : 'Failed to load site expense record'));
        }
      } catch (err: any) {
        setErrorMsg(err?.message || (lang === 'hi' ? 'खर्च विवरण लोड करने में त्रुटि' : 'Error loading site expense details'));
      } finally {
        setLoading(false);
      }
    }

    if (recordId) {
      loadData();
    }
  }, [recordId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const json = await api.put(`/api/site-operations/expenses/${recordId}`, {
        siteId: formData.siteId,
        expenseType: formData.expenseType,
        amount: parseFloat(formData.amount) || 0,
        date: formData.date ? new Date(formData.date) : undefined,
        description: formData.description.trim(),
        remarks: formData.remarks.trim() || null,
        photoUrl: formData.photoUrl || null,
      });

      if (!json?.success) {
        throw new Error(json?.error || json?.message || (lang === 'hi' ? 'खर्च अपडेट करने में त्रुटि' : 'Failed to update site expense'));
      }

      invalidateSiteCaches();
      const okMsg = lang === 'hi' ? 'साइट खर्च अपडेट किया गया' : 'Site expense updated';
      setSuccessMsg(okMsg);
      toast.success(okMsg);
      router.push('/site/expenses');
    } catch (err: any) {
      const msg = err?.message || (lang === 'hi' ? 'अपडेट करने में त्रुटि' : 'An error occurred during update');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell activeDivision="SITE" activeNav="/site/expenses">
      <div className="max-w-2xl mx-auto space-y-6 pb-12">
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: lang === 'hi' ? 'साइट ऑपरेशंस' : 'Construction Sites', href: '/site/expenses' },
            { label: lang === 'hi' ? 'दैनिक साइट विविध खर्च' : 'Site Expenses', href: '/site/expenses' },
            { label: lang === 'hi' ? 'संपादित करें' : 'Edit Expense' },
          ]}
          title={lang === 'hi' ? `साइट खर्च संपादित करें: ${formData.description}` : `Edit Site Expense: ${formData.description || 'Expense'}`}
          description={
            lang === 'hi'
              ? 'खर्च मद, राशि, दिनांक, साइट और वाउचर विवरण संशोधित करें'
              : 'Modify expenditure head, billing valuation, date, site location, and notes'
          }
          actions={
            <Link href="/site/expenses">
              <Button variant="secondary" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>
                <span>{lang === 'hi' ? 'सूची पर वापस जाएं' : 'Back to Expenses'}</span>
              </Button>
            </Link>
          }
        />

        {errorMsg && (
          <div className="p-4 bg-danger-bg border border-danger/30 text-danger rounded-xl flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          </div>
        )}

        {successMsg && (
          <div className="p-4 bg-success-bg border border-success/30 text-success rounded-xl flex items-center gap-3 text-sm font-medium">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {loading ? (
          <SiteFormSkeleton rows={6} />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <Card className="p-6 sm:p-7 shadow-xs border border-border">
              <div className="border-b border-border pb-4 mb-6">
                <h2 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
                  <ReceiptIndianRupee className="w-5 h-5 text-brand" />
                  <span>{lang === 'hi' ? 'खर्च मद एवं स्थान' : 'Category & Site Location'}</span>
                </h2>
                <p className="text-xs text-text-muted mt-1">
                  {lang === 'hi'
                    ? 'प्रोजेक्ट साइट, खर्च की श्रेणी और दिनांक'
                    : 'Select site location, expense category classification, and transaction date'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                    {lang === 'hi' ? 'प्रोजेक्ट साइट *' : 'Project Site *'}
                  </label>
                  <select
                    required
                    value={formData.siteId}
                    onChange={(e) => setFormData({ ...formData, siteId: e.target.value })}
                    className="w-full text-sm bg-surface border border-border rounded-lg px-3 py-2 text-text-primary focus:border-brand focus:ring-1 focus:ring-brand outline-none"
                  >
                    <option value="">{lang === 'hi' ? 'साइट चुनें' : 'Select Construction Site'}</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                    {lang === 'hi' ? 'खर्च मद *' : 'Expense Category *'}
                  </label>
                  <select
                    value={formData.expenseType}
                    onChange={(e) => setFormData({ ...formData, expenseType: e.target.value })}
                    className="w-full text-sm bg-surface border border-border rounded-lg px-3 py-2 text-text-primary focus:border-brand focus:ring-1 focus:ring-brand outline-none"
                  >
                    <option value="FOOD_STAFF">{lang === 'hi' ? 'स्टाफ व लेबर मेस' : 'Staff & Labor Mess'}</option>
                    <option value="FOOD_OWNER">{lang === 'hi' ? 'मालिक / क्लाइंट भोजन' : 'Owner / Client Food'}</option>
                    <option value="RENT_SPACE">{lang === 'hi' ? 'यार्ड व स्पेस किराया' : 'Yard & Space Rent'}</option>
                    <option value="ELECTRICITY">{lang === 'hi' ? 'बिजली व जनरेटर' : 'Electricity & Genset'}</option>
                    <option value="MISC">{lang === 'hi' ? 'विविध खर्च' : 'Miscellaneous'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                    {lang === 'hi' ? 'खर्च तिथि *' : 'Expense Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full text-sm bg-surface border border-border rounded-lg px-3 py-2 text-text-primary focus:border-brand focus:ring-1 focus:ring-brand outline-none"
                  />
                </div>
              </div>
            </Card>

            <Card className="p-6 sm:p-7 shadow-xs border border-border">
              <div className="border-b border-border pb-4 mb-6">
                <h2 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
                  <IndianRupee className="w-5 h-5 text-brand" />
                  <span>{lang === 'hi' ? 'राशि एवं वाउचर विवरण' : 'Valuation & Description'}</span>
                </h2>
                <p className="text-xs text-text-muted mt-1">
                  {lang === 'hi'
                    ? 'खर्च की राशि और विस्तृत विवरण'
                    : 'Specify expenditure amount and detailed description for auditing'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                    {lang === 'hi' ? 'खर्च राशि (₹) *' : 'Voucher Amount (₹) *'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="e.g. 3500"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full text-sm bg-surface border border-border rounded-lg px-3 py-2 text-text-primary focus:border-brand focus:ring-1 focus:ring-brand outline-none font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                    {lang === 'hi' ? 'खर्च विवरण *' : 'Work Description *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Weekly grocery ration for site workers mess"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full text-sm bg-surface border border-border rounded-lg px-3 py-2 text-text-primary focus:border-brand focus:ring-1 focus:ring-brand outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                    {lang === 'hi' ? 'टिप्पणी / रिमार्क' : 'Remarks / Notes'}
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Enter bill receipt numbers, vendor contact, or approval notes..."
                    value={formData.remarks}
                    onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                    className="w-full text-sm bg-surface border border-border rounded-lg px-3 py-2 text-text-primary focus:border-brand focus:ring-1 focus:ring-brand outline-none resize-none"
                  />
                </div>

                <ImageUploadField
                  label={lang === 'hi' ? 'रसीद / बिल फोटो' : 'Receipt / Voucher Photo'}
                  value={formData.photoUrl}
                  onChange={(url) => setFormData({ ...formData, photoUrl: url })}
                  category="SITE_EXPENSE"
                />
              </div>
            </Card>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-4">
              <Link href="/site/expenses" className="w-full sm:w-auto">
                <Button type="button" variant="secondary" size="md" className="w-full sm:w-auto">
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
              </Link>
              <Button type="submit" variant="primary" size="md" loading={submitting} icon={<Save className="w-4 h-4" />} className="w-full sm:w-auto">
                <span>{lang === 'hi' ? 'परिवर्तन सहेजें' : 'Save Changes'}</span>
              </Button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
