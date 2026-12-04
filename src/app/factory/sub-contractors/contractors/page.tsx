'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Users,
  Plus,
  Trash2,
  Edit2,
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Search,
  CheckCircle2,
  Phone,
  MapPin,
  FileSpreadsheet,
  FileText,
  CreditCard,
  Camera,
  Upload,
  Eye,
  Download,
  X,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../../../../components/layout/AppShell';
import { PageHeader } from '../../../../components/layout/PageHeader';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { KpiCard } from '../../../../components/ui/KpiCard';
import { Badge } from '../../../../components/ui/Badge';
import { FormField } from '../../../../components/ui/FormField';
import { useToast } from '../../../../context/ToastContext';
import { formatIndianNumber } from '../../../../lib/formatters';

interface ContractorItem {
  id: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  pan?: string | null;
  panPhotoUrl?: string | null;
  aadharNumber?: string | null;
  aadharPhotoUrl?: string | null;
  bankPassbookPhotoUrl?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  ifscCode?: string | null;
  type: string;
}

export default function SubContractorsManagementPage() {
  const toast = useToast();

  const [contractors, setContractors] = useState<ContractorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [pan, setPan] = useState('');
  const [panPhotoUrl, setPanPhotoUrl] = useState<string | null>(null);
  const [aadharNumber, setAadharNumber] = useState('');
  const [aadharPhotoUrl, setAadharPhotoUrl] = useState<string | null>(null);
  const [bankPassbookPhotoUrl, setBankPassbookPhotoUrl] = useState<string | null>(null);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');

  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Document Photo Viewer Modal
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; title: string } | null>(null);

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState<ContractorItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const fetchContractors = async () => {
    setLoading(true);
    try {
      const headers = getAuthHeaders();
      const res = await fetch('/api/parties?type=SUB_CONTRACTOR&limit=500', {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.data)) {
        setContractors(json.data);
      } else {
        toast.error('Failed to load sub contractors', json.message || `Server error (HTTP ${res.status})`);
      }
    } catch (err: any) {
      toast.error('Connection Error', err.message || 'Could not connect to server');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContractors();
  }, []);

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
      fd.append('category', 'SUBCONTRACTOR_KYC');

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
        toast.success(`${field.toUpperCase()} photo uploaded successfully`);
      } else {
        toast.error(json?.error || json?.message || 'Failed to upload document');
      }
    } catch {
      toast.error('Error uploading file');
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleStartEdit = (con: ContractorItem) => {
    setEditingId(con.id);
    setName(con.name);
    setPhone(con.phone || '');
    setGstin(con.gstin || '');
    setAddress(con.address || '');
    setPan(con.pan || '');
    setPanPhotoUrl(con.panPhotoUrl || null);
    setAadharNumber(con.aadharNumber || '');
    setAadharPhotoUrl(con.aadharPhotoUrl || null);
    setBankPassbookPhotoUrl(con.bankPassbookPhotoUrl || null);
    setBankName(con.bankName || '');
    setAccountNumber(con.accountNumber || '');
    setIfscCode(con.ifscCode || '');
    setFormError('');
    if (nameInputRef.current) {
      nameInputRef.current.focus();
      nameInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setGstin('');
    setAddress('');
    setPan('');
    setPanPhotoUrl(null);
    setAadharNumber('');
    setAadharPhotoUrl(null);
    setBankPassbookPhotoUrl(null);
    setBankName('');
    setAccountNumber('');
    setIfscCode('');
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || cleanName.length < 2) {
      setFormError('Sub Contractor name must be at least 2 characters long.');
      return;
    }

    setSubmitting(true);
    setFormError('');

    try {
      const headers = getAuthHeaders();
      const url = editingId ? `/api/parties/${editingId}` : '/api/parties';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers,
        credentials: 'include',
        body: JSON.stringify({
          name: cleanName,
          type: 'SUB_CONTRACTOR',
          phone: phone.trim() || null,
          gstin: gstin.trim().toUpperCase() || null,
          address: address.trim() || null,
          pan: pan.trim().toUpperCase() || null,
          panPhotoUrl: panPhotoUrl || null,
          aadharNumber: aadharNumber.trim() || null,
          aadharPhotoUrl: aadharPhotoUrl || null,
          bankPassbookPhotoUrl: bankPassbookPhotoUrl || null,
        }),
      });

      const json = await res.json();
      if (json.success) {
        toast.success(
          editingId ? 'Sub Contractor Profile Updated' : 'Sub Contractor Registered',
          `"${cleanName}" details have been saved.`
        );
        handleCancelEdit();
        await fetchContractors();
      } else {
        setFormError(json.message || 'Operation failed. Please check inputs.');
        toast.error('Action Failed', json.message || 'Could not save sub contractor');
      }
    } catch (err: any) {
      setFormError(err.message || 'Network connection failed.');
      toast.error('Network Error', err.message || 'Failed to communicate with server');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/parties/${deleteTarget.id}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });

      const json = await res.json();
      if (json.success) {
        toast.success('Sub Contractor Deleted', `"${deleteTarget.name}" removed successfully.`);
        if (editingId === deleteTarget.id) {
          handleCancelEdit();
        }
        setDeleteTarget(null);
        await fetchContractors();
      } else {
        toast.error('Cannot Delete Sub Contractor', json.message || 'Record could not be deleted.');
      }
    } catch (err: any) {
      toast.error('Error', err.message || 'Server error');
    } finally {
      setDeleting(false);
    }
  };

  // Search Filter
  const filteredContractors = contractors.filter((c) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone && c.phone.includes(q)) ||
      (c.aadharNumber && c.aadharNumber.includes(q)) ||
      (c.pan && c.pan.toLowerCase().includes(q)) ||
      (c.address && c.address.toLowerCase().includes(q))
    );
  });

  return (
    <AppShell activeNav="/factory/sub-contractors">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Factory', href: '/factory/dashboard' },
            { label: 'Sub-Contractors', href: '/factory/sub-contractors' },
            { label: 'Sub Contractors Directory' },
          ]}
          title="Sub Contractors & Labour Directory"
          description="Manage sub contractor profiles, mobile numbers, Aadhar cards, PAN cards, and bank passbooks"
          actions={
            <div className="flex items-center gap-2">
              <Link href="/factory/sub-contractors">
                <Button variant="secondary" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>
                  <span>Back to Ledger</span>
                </Button>
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={fetchContractors}
                loading={loading}
                icon={<RefreshCw className="w-4 h-4" />}
              >
                <span>Refresh</span>
              </Button>
            </div>
          }
        />

        {/* TOP KPIS */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            title="Total Sub Contractors"
            value={formatIndianNumber(contractors.length)}
            subtext="Registered labour groups"
            icon={<Users className="w-4 h-4 text-brand" />}
          />
          <KpiCard
            title="Verified Mobile"
            value={formatIndianNumber(contractors.filter((c) => Boolean(c.phone)).length)}
            subtext="With mobile number"
            icon={<Phone className="w-4 h-4 text-emerald-600" />}
          />
          <KpiCard
            title="Aadhar Attached"
            value={formatIndianNumber(contractors.filter((c) => Boolean(c.aadharPhotoUrl || c.aadharNumber)).length)}
            subtext="With Aadhar KYC"
            icon={<ShieldCheck className="w-4 h-4 text-brand" />}
          />
          <KpiCard
            title="Bank Passbook"
            value={formatIndianNumber(contractors.filter((c) => Boolean(c.bankPassbookPhotoUrl)).length)}
            subtext="With bank passbook photo"
            icon={<CreditCard className="w-4 h-4 text-amber-500" />}
          />
        </div>

        {/* WORKSPACE: LEFT FORM | RIGHT TABLE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: PROFILE FORM (5 COLS) */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="p-6 border border-border shadow-xs">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      editingId
                        ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-600'
                        : 'bg-brand/10 text-brand'
                    }`}
                  >
                    {editingId ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-text-primary leading-tight">
                      {editingId ? 'Edit Sub Contractor Profile' : 'Add New Sub Contractor'}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Enter contact info and upload KYC identity cards
                    </p>
                  </div>
                </div>

                {editingId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="p-1.5 text-text-muted hover:text-text-primary rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {formError && (
                <div className="mb-4 p-3 bg-danger-bg border border-danger/30 rounded-lg flex items-start gap-2.5 text-xs text-danger">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold">Validation Alert</p>
                    <p className="mt-0.5">{formError}</p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <FormField
                  label="Sub Contractor / Party Name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Chhotelal Labour Gang"
                />

                <FormField
                  label="Mobile Number"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 98290 12345"
                  icon={<Phone className="w-4 h-4" />}
                />

                {/* Aadhar Card Field & Upload */}
                <div className="border border-border/70 rounded-lg p-3 bg-page/40 space-y-2">
                  <label className="block text-xs font-semibold text-text-primary">
                    Aadhar Card Number &amp; Photo
                  </label>
                  <input
                    type="text"
                    value={aadharNumber}
                    onChange={(e) => setAadharNumber(e.target.value)}
                    placeholder="12-digit Aadhar (e.g. 4512 8923 1290)"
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
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto({ url: aadharPhotoUrl, title: `${name} - Aadhar Card` })}
                        className="text-xs text-brand hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Photo</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* PAN Card Field & Upload */}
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
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto({ url: panPhotoUrl, title: `${name} - PAN Card` })}
                        className="text-xs text-brand hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Photo</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Bank Passbook Upload */}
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
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto({ url: bankPassbookPhotoUrl, title: `${name} - Bank Passbook` })}
                        className="text-xs text-brand hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Photo</span>
                      </button>
                    )}
                  </div>
                </div>

                <FormField
                  label="Address / Work Location"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Shed No. 2, Plant Labour Colony"
                />

                <div className="pt-2 flex items-center gap-2">
                  <Button type="submit" variant="primary" loading={submitting} className="flex-1">
                    <span>{editingId ? 'Update Sub Contractor' : 'Save Sub Contractor'}</span>
                  </Button>
                  {editingId && (
                    <Button type="button" variant="secondary" onClick={handleCancelEdit}>
                      <span>Cancel</span>
                    </Button>
                  )}
                </div>
              </form>
            </Card>
          </div>

          {/* RIGHT PANEL: CONTRACTORS LIST TABLE (7 COLS) */}
          <div className="lg:col-span-7 space-y-4">
            <Card className="p-4">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-text-muted" />
                <input
                  type="text"
                  placeholder="Search by name, mobile number, Aadhar, or address..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-surface border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>
            </Card>

            <Card className="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface border-b border-border text-text-muted">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Sub Contractor Name</th>
                      <th className="py-3 px-4 font-semibold">Mobile Number</th>
                      <th className="py-3 px-4 font-semibold">Aadhar Card</th>
                      <th className="py-3 px-4 font-semibold">PAN Card</th>
                      <th className="py-3 px-4 font-semibold text-center">Passbook</th>
                      <th className="py-3 px-4 font-semibold text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-text-muted">
                          Loading sub contractors...
                        </td>
                      </tr>
                    ) : filteredContractors.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-text-muted">
                          No sub contractors found. Add one from the form on the left.
                        </td>
                      </tr>
                    ) : (
                      filteredContractors.map((c) => (
                        <tr key={c.id} className="hover:bg-surface-hover transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-text-primary text-sm">{c.name}</div>
                            {c.address && (
                              <div className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3 text-text-muted shrink-0" />
                                <span>{c.address}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-text-primary whitespace-nowrap">
                            {c.phone || '—'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {c.aadharNumber && <div className="font-mono text-xs text-text-primary">{c.aadharNumber}</div>}
                            {c.aadharPhotoUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto({ url: c.aadharPhotoUrl!, title: `${c.name} - Aadhar Card` })}
                                className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline font-medium cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View Photo</span>
                              </button>
                            ) : (
                              !c.aadharNumber && <span className="text-text-muted">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {c.pan && <div className="font-mono text-xs font-semibold text-text-primary uppercase">{c.pan}</div>}
                            {c.panPhotoUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto({ url: c.panPhotoUrl!, title: `${c.name} - PAN Card` })}
                                className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline font-medium cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View Photo</span>
                              </button>
                            ) : (
                              !c.pan && <span className="text-text-muted">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {c.bankPassbookPhotoUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto({ url: c.bankPassbookPhotoUrl!, title: `${c.name} - Bank Passbook` })}
                                className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline font-medium cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View Passbook</span>
                              </button>
                            ) : (
                              <span className="text-text-muted text-[11px]">No photo</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(c)}
                                className="p-1 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors cursor-pointer"
                                title="Edit Profile"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                className="p-1 rounded text-text-secondary hover:text-danger hover:bg-danger-bg transition-colors cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>

        {/* KYC Document Photo Preview Modal */}
        {previewPhoto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 animate-in fade-in">
            <div className="bg-surface rounded-lg max-w-lg w-full p-4 space-y-4 shadow-2xl border border-border">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-brand" />
                  <h3 className="text-sm font-semibold text-text-primary">{previewPhoto.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={previewPhoto.url}
                    download="Document.jpg"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-brand text-white text-xs font-medium hover:opacity-90"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewPhoto(null)}
                    className="p-1 rounded text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-center bg-page p-2 rounded max-h-[65vh] overflow-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewPhoto.url}
                  alt={previewPhoto.title}
                  className="max-w-full max-h-[60vh] object-contain rounded"
                />
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirm */}
        <ConfirmDialog
          isOpen={Boolean(deleteTarget)}
          title="Delete Sub Contractor"
          message={`Are you sure you want to delete "${deleteTarget?.name}"?`}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          isDanger
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </AppShell>
  );
}
