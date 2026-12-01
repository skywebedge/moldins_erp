'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  UserPlus,
  Phone,
  Briefcase,
  IndianRupee,
  User,
  CheckCircle2,
  AlertTriangle,
  Camera,
  Eye,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../../../../components/layout/AppShell';
import { PageHeader } from '../../../../components/layout/PageHeader';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { FormField } from '../../../../components/ui/FormField';

export default function AddStaffPage() {
  const router = useRouter();

  const getAuthHeaders = (): Record<string, string> => {
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
        : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const [name, setName] = useState('');
  const [role, setRole] = useState('Worker');
  const [phone, setPhone] = useState('');
  const [dailyRate, setDailyRate] = useState('450');

  // KYC Fields
  const [aadharNumber, setAadharNumber] = useState('');
  const [aadharPhotoUrl, setAadharPhotoUrl] = useState<string | null>(null);
  const [pan, setPan] = useState('');
  const [panPhotoUrl, setPanPhotoUrl] = useState<string | null>(null);
  const [bankPassbookPhotoUrl, setBankPassbookPhotoUrl] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleFileUpload = async (
    field: 'aadhar' | 'pan' | 'passbook',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingDoc(field);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'LABOUR_KYC');

      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: fd,
      });

      const json = await res.json();
      const uploadedUrl = json?.url || json?.data?.fileUrl || json?.files?.[0]?.url;
      if (res.ok && json?.success && uploadedUrl) {
        if (field === 'aadhar') setAadharPhotoUrl(uploadedUrl);
        else if (field === 'pan') setPanPhotoUrl(uploadedUrl);
        else if (field === 'passbook') setBankPassbookPhotoUrl(uploadedUrl);
      }
    } catch (err) {
      console.error('Error uploading KYC document:', err);
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/attendance/staff', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          name: name.trim(),
          role: role.trim(),
          phone: phone.trim() || null,
          aadharNumber: aadharNumber.trim() || null,
          aadharPhotoUrl: aadharPhotoUrl || null,
          pan: pan.trim().toUpperCase() || null,
          panPhotoUrl: panPhotoUrl || null,
          bankPassbookPhotoUrl: bankPassbookPhotoUrl || null,
          salaryType: 'DAILY',
          dailyRate: parseFloat(dailyRate) || 450,
          monthlySalary: 0,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to add labour / staff member');
      }

      setSuccessMsg('New labour member added successfully with KYC documents!');
      setTimeout(() => {
        router.push('/factory/attendance');
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell activeDivision="FACTORY" activeNav="attendance">
      <div className="space-y-6 pb-12">
        {/* Page Header */}
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Factory', href: '/factory/dashboard' },
            { label: 'HR & Attendance', href: '/factory/attendance' },
            { label: 'Add Labour / Staff' },
          ]}
          title="Add New Labour / Staff Member"
          description="Register worker profile, daily wage rate, mobile number, and identity cards (Aadhar, PAN, Passbook)"
          actions={
            <Link href="/factory/attendance">
              <Button variant="secondary" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>
                <span>Back to Attendance</span>
              </Button>
            </Link>
          }
        />

        {/* Alerts */}
        {errorMsg && (
          <div className="p-3 bg-danger-bg border border-danger/30 text-danger rounded-lg flex items-center gap-2 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-lg flex items-center gap-2 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Profile Card */}
        <Card className="p-6 max-w-2xl mx-auto space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="Worker / Labour Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Pappu Lal Meena"
                icon={<User className="w-4 h-4" />}
              />

              <FormField
                label="Mobile Number"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 98290 12345"
                icon={<Phone className="w-4 h-4" />}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  Designation / Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand"
                >
                  <option value="Worker">Worker / Labour</option>
                  <option value="Plant Operator">Plant Operator</option>
                  <option value="Mixer In-charge">Mixer In-charge</option>
                  <option value="Moulding Helper">Moulding Helper</option>
                  <option value="Weighbridge Operator">Weighbridge Operator</option>
                  <option value="Curing & Stacking">Curing &amp; Stacking</option>
                  <option value="Driver">Driver</option>
                  <option value="Electrician / Mechanic">Electrician / Mechanic</option>
                  <option value="Supervisor">Supervisor</option>
                </select>
              </div>

              <FormField
                label="Daily Wage Rate (₹ / Day)"
                required
                type="number"
                value={dailyRate}
                onChange={(e) => setDailyRate(e.target.value)}
                placeholder="450"
                icon={<IndianRupee className="w-4 h-4" />}
              />
            </div>

            {/* KYC Identity Documents */}
            <div className="border-t border-border pt-4 space-y-3">
              <h4 className="text-xs font-semibold text-text-primary uppercase tracking-wider">
                Identity &amp; Bank Documents (KYC)
              </h4>

              {/* Aadhar */}
              <div className="border border-border/70 rounded-lg p-3 bg-page/40 space-y-2">
                <label className="block text-xs font-semibold text-text-primary">
                  Aadhar Card Number &amp; Photo
                </label>
                <input
                  type="text"
                  value={aadharNumber}
                  onChange={(e) => setAadharNumber(e.target.value)}
                  placeholder="12-digit Aadhar Number"
                  className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded font-mono"
                />
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-surface border border-border hover:bg-surface-hover cursor-pointer text-text-primary">
                    <Camera className="w-3.5 h-3.5 text-brand" />
                    <span>{aadharPhotoUrl ? 'Replace Aadhar Photo' : 'Upload Aadhar Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload('aadhar', e)}
                    />
                  </label>
                  {uploadingDoc === 'aadhar' && <span className="text-[11px] text-brand animate-pulse">Uploading...</span>}
                  {aadharPhotoUrl && (
                    <a
                      href={aadharPhotoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-brand hover:underline flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Attached</span>
                    </a>
                  )}
                </div>
              </div>

              {/* PAN */}
              <div className="border border-border/70 rounded-lg p-3 bg-page/40 space-y-2">
                <label className="block text-xs font-semibold text-text-primary">
                  PAN Card Number &amp; Photo
                </label>
                <input
                  type="text"
                  value={pan}
                  onChange={(e) => setPan(e.target.value.toUpperCase())}
                  placeholder="PAN (e.g. ABCDE1234F)"
                  maxLength={10}
                  className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded font-mono uppercase"
                />
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-surface border border-border hover:bg-surface-hover cursor-pointer text-text-primary">
                    <Camera className="w-3.5 h-3.5 text-brand" />
                    <span>{panPhotoUrl ? 'Replace PAN Photo' : 'Upload PAN Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload('pan', e)}
                    />
                  </label>
                  {uploadingDoc === 'pan' && <span className="text-[11px] text-brand animate-pulse">Uploading...</span>}
                  {panPhotoUrl && (
                    <a
                      href={panPhotoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-brand hover:underline flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Attached</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Passbook */}
              <div className="border border-border/70 rounded-lg p-3 bg-page/40 space-y-2">
                <label className="block text-xs font-semibold text-text-primary">
                  Bank Passbook / Cheque Photo
                </label>
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-surface border border-border hover:bg-surface-hover cursor-pointer text-text-primary">
                    <Camera className="w-3.5 h-3.5 text-brand" />
                    <span>{bankPassbookPhotoUrl ? 'Replace Passbook Photo' : 'Upload Passbook Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload('passbook', e)}
                    />
                  </label>
                  {uploadingDoc === 'passbook' && <span className="text-[11px] text-brand animate-pulse">Uploading...</span>}
                  {bankPassbookPhotoUrl && (
                    <a
                      href={bankPassbookPhotoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-brand hover:underline flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Attached</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Link href="/factory/attendance">
                <Button variant="secondary" type="button">
                  <span>Cancel</span>
                </Button>
              </Link>
              <Button variant="primary" type="submit" loading={saving} icon={<UserPlus className="w-4 h-4" />}>
                <span>Save Labour Profile</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
