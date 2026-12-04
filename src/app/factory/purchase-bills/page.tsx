'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { Modal } from '../../../components/ui/Modal';
import { Badge } from '../../../components/ui/Badge';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../context/ToastContext';
import { formatCurrency, formatDate, formatIndianNumber } from '../../../lib/formatters';
import {
  ReceiptIndianRupee,
  Plus,
  Search,
  Calendar,
  Camera,
  Upload,
  Download,
  Eye,
  Edit2,
  Trash2,
  FileText,
  Building2,
  CheckCircle2,
  RefreshCw,
  X,
  CreditCard,
} from 'lucide-react';

interface PurchaseBillItem {
  id: string;
  partyId?: string | null;
  partyName: string;
  billNumber?: string | null;
  billDate: string;
  totalAmount: number | string;
  items?: Array<{ name: string; qty: number; unit?: string; rate: number; amount: number }>;
  paymentMode?: string;
  photoUrl?: string | null;
  remarks?: string | null;
}

export default function PurchaseBillsPage() {
  const toast = useToast();

  const [bills, setBills] = useState<PurchaseBillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Search & Custom Date Range Filter
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const reqSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Add / Edit Bill Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [partyName, setPartyName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [totalAmount, setTotalAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('BANK');
  const [remarks, setRemarks] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Line items state
  const [items, setItems] = useState<Array<{ name: string; qty: string; unit: string; rate: string; amount: string }>>([
    { name: '', qty: '1', unit: 'nos', rate: '0', amount: '0' },
  ]);

  // Photo Viewer Modal State
  const [viewPhotoUrl, setViewPhotoUrl] = useState<string | null>(null);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const fetchBills = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    try {
      if (!hasLoadedRef.current) setLoading(true);
      setErrorMsg('');
      const params = new URLSearchParams();
      params.append('limit', '200');
      if (debouncedSearch) params.append('search', debouncedSearch);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const res = await fetch(`/api/purchase-bills?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });

      if (!res.ok) throw new Error('Failed to load purchase bills');
      const json = await res.json();
      if (seq !== reqSeqRef.current) return;
      if (json.success) {
        setBills(json.data || []);
        hasLoadedRef.current = true;
      }
    } catch (err: any) {
      if (seq !== reqSeqRef.current) return;
      setErrorMsg(err.message || 'Error connecting to server');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedSearch, startDate, endDate]);

  useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  // Handle Photo Upload
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', 'PURCHASE_BILL');

      const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: formData,
      });

      const json = await res.json();
      const uploadedUrl = json?.url || json?.data?.fileUrl || json?.files?.[0]?.url;
      if (res.ok && json?.success && uploadedUrl) {
        setPhotoUrl(uploadedUrl);
        toast.success('Bill photo uploaded successfully');
      } else {
        toast.error(json?.error || json?.message || 'Failed to upload photo');
      }
    } catch (err: any) {
      toast.error('Error uploading bill photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Line item helpers
  const handleItemChange = (index: number, field: string, val: string) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      if (field === 'qty' || field === 'rate') {
        const q = parseFloat(field === 'qty' ? val : copy[index].qty) || 0;
        const r = parseFloat(field === 'rate' ? val : copy[index].rate) || 0;
        copy[index].amount = String(q * r);
      }
      return copy;
    });
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, { name: '', qty: '1', unit: 'nos', rate: '0', amount: '0' }]);
  };

  const removeItemRow = (index: number) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Recalculate total amount from items if items exist
  useEffect(() => {
    const sum = items.reduce((total, it) => total + (parseFloat(it.amount) || 0), 0);
    if (sum > 0) {
      setTotalAmount(String(sum));
    }
  }, [items]);

  const resetForm = () => {
    setEditingBillId(null);
    setPartyName('');
    setBillNumber('');
    setBillDate(new Date().toISOString().split('T')[0]);
    setTotalAmount('');
    setPaymentMode('BANK');
    setPhotoUrl(null);
    setRemarks('');
    setItems([{ name: '', qty: '1', unit: 'nos', rate: '0', amount: '0' }]);
  };

  const handleOpenEdit = (bill: PurchaseBillItem) => {
    setEditingBillId(bill.id);
    setPartyName(bill.partyName || '');
    setBillNumber(bill.billNumber || '');
    setBillDate(bill.billDate ? String(bill.billDate).split('T')[0] : new Date().toISOString().split('T')[0]);
    setTotalAmount(String(bill.totalAmount || ''));
    setPaymentMode(bill.paymentMode || 'BANK');
    setPhotoUrl(bill.photoUrl || null);
    setRemarks(bill.remarks || '');
    if (Array.isArray(bill.items) && bill.items.length > 0) {
      setItems(
        bill.items.map((it) => ({
          name: it.name || '',
          qty: String(it.qty ?? 1),
          unit: it.unit || 'nos',
          rate: String(it.rate ?? 0),
          amount: String(it.amount ?? 0),
        }))
      );
    } else {
      setItems([{ name: '', qty: '1', unit: 'nos', rate: '0', amount: '0' }]);
    }
    setIsAddOpen(true);
  };

  const handleDeleteBill = async () => {
    if (!deleteId) return;
    const targetId = deleteId;
    setDeleteId(null);
    try {
      const res = await fetch(`/api/purchase-bills/${targetId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setBills((prev) => prev.filter((b) => b.id !== targetId));
        toast.success('Purchase bill deleted successfully');
      } else {
        toast.error(json.message || 'Failed to delete purchase bill');
      }
    } catch {
      toast.error('Error deleting purchase bill');
    }
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim()) {
      toast.warning('Please enter Party or Vendor name');
      return;
    }
    const amt = parseFloat(totalAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.warning('Please enter a valid bill amount');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        partyName: partyName.trim(),
        billNumber: billNumber.trim() || null,
        billDate,
        totalAmount: amt,
        paymentMode,
        photoUrl: photoUrl || null,
        remarks: remarks.trim() || null,
        items: items.filter((it) => it.name.trim()).map((it) => ({
          name: it.name.trim(),
          qty: parseFloat(it.qty) || 1,
          unit: it.unit || 'nos',
          rate: parseFloat(it.rate) || 0,
          amount: parseFloat(it.amount) || 0,
        })),
      };

      const url = editingBillId ? `/api/purchase-bills/${editingBillId}` : '/api/purchase-bills';
      const method = editingBillId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(editingBillId ? 'Purchase bill updated successfully' : 'Purchase bill recorded successfully');
        setIsAddOpen(false);
        resetForm();
        fetchBills();
      } else {
        toast.error(json.message || 'Failed to save purchase bill');
      }
    } catch (err: any) {
      toast.error('Error saving purchase bill');
    } finally {
      setSubmitting(false);
    }
  };

  // Total summary
  const summaryTotals = useMemo(() => {
    const totalCount = bills.length;
    const totalVal = bills.reduce((sum, b) => sum + (parseFloat(String(b.totalAmount)) || 0), 0);
    const withPhoto = bills.filter((b) => b.photoUrl).length;
    return { totalCount, totalVal, withPhoto };
  }, [bills]);

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/purchase-bills">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Factory', href: '/factory/dashboard' },
            { label: 'Purchase Bills' },
          ]}
          title="Purchase Bills Register"
          description="Record material & vendor purchase bills with line items, payments, and bill photo attachments"
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={fetchBills}
                loading={loading}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                <span>Refresh</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  resetForm();
                  setIsAddOpen(true);
                }}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                <span>Record Purchase Bill</span>
              </Button>
            </div>
          }
        />

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-text-muted font-medium">Total Purchase Bills</div>
              <div className="text-2xl font-bold text-text-primary mt-1">
                {formatIndianNumber(summaryTotals.totalCount)}
              </div>
            </div>
            <ReceiptIndianRupee className="w-8 h-8 text-brand opacity-80" />
          </Card>

          <Card className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-text-muted font-medium">Total Purchases Value</div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                ₹ {formatIndianNumber(summaryTotals.totalVal)}
              </div>
            </div>
            <CreditCard className="w-8 h-8 text-emerald-500 opacity-80" />
          </Card>

          <Card className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-text-muted font-medium">Bills with Attached Photo</div>
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                {summaryTotals.withPhoto} / {summaryTotals.totalCount}
              </div>
            </div>
            <Camera className="w-8 h-8 text-blue-500 opacity-80" />
          </Card>
        </div>

        {/* Filter Bar */}
        <Card className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-3 text-text-muted" />
              <input
                type="text"
                placeholder="Search by party name, bill number, remarks..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-surface border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-text-muted">From:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-surface border border-border rounded text-text-primary"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-text-muted">To:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-surface border border-border rounded text-text-primary"
                />
              </div>

              {(startDate || endDate || search) && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setStartDate('');
                    setEndDate('');
                  }}
                >
                  <span>Clear</span>
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Bills Table */}
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-surface border-b border-border text-text-muted">
                <tr>
                  <th className="py-3 px-4 font-semibold">Bill Date</th>
                  <th className="py-3 px-4 font-semibold">Bill No</th>
                  <th className="py-3 px-4 font-semibold">Party / Vendor Name</th>
                  <th className="py-3 px-4 font-semibold">Items</th>
                  <th className="py-3 px-4 font-semibold">Payment Mode</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Amount</th>
                  <th className="py-3 px-4 font-semibold text-center">Bill Photo</th>
                  <th className="py-3 px-4 font-semibold text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-text-muted">
                      Loading purchase bills...
                    </td>
                  </tr>
                ) : bills.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-text-muted">
                      No purchase bills found. Click &quot;Record Purchase Bill&quot; to add one.
                    </td>
                  </tr>
                ) : (
                  bills.map((bill) => (
                    <tr key={bill.id} className="hover:bg-surface-hover transition-colors">
                      <td className="py-3 px-4 font-mono text-text-secondary whitespace-nowrap">
                        {formatDate(bill.billDate)}
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-text-primary whitespace-nowrap">
                        {bill.billNumber || '—'}
                      </td>
                      <td className="py-3 px-4 font-medium text-text-primary">
                        {bill.partyName}
                      </td>
                      <td className="py-3 px-4 text-text-muted">
                        {Array.isArray(bill.items) && bill.items.length > 0 ? (
                          <span>
                            {bill.items[0].name}{' '}
                            {bill.items.length > 1 && (
                              <Badge variant="neutral" size="sm">
                                +{bill.items.length - 1} more
                              </Badge>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="info" size="sm">
                          {bill.paymentMode || 'BANK'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right font-bold font-mono text-text-primary whitespace-nowrap">
                        ₹ {formatIndianNumber(parseFloat(String(bill.totalAmount)) || 0)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {bill.photoUrl ? (
                          <div className="flex items-center justify-center gap-1.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={bill.photoUrl}
                              alt="Bill Thumbnail"
                              className="w-8 h-8 rounded object-cover border border-border cursor-pointer hover:opacity-80"
                              onClick={() => setViewPhotoUrl(bill.photoUrl || null)}
                            />
                            <button
                              type="button"
                              onClick={() => setViewPhotoUrl(bill.photoUrl || null)}
                              className="text-brand hover:underline flex items-center gap-1 text-[11px]"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-text-muted">No photo</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {bill.photoUrl && (
                            <a
                              href={bill.photoUrl}
                              download={`PurchaseBill_${bill.billNumber || bill.id}.jpg`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface border border-border hover:bg-surface-hover text-[11px] text-text-primary"
                              title="Download Bill Photo"
                            >
                              <Download className="w-3 h-3" />
                              <span>Download</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(bill)}
                            className="p-1.5 rounded text-text-secondary hover:text-brand hover:bg-brand-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="Edit Purchase Bill"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteId(bill.id)}
                            className="p-1.5 rounded text-text-secondary hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="Delete Purchase Bill"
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

        {/* Photo Preview Modal with Download Button */}
        {viewPhotoUrl && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 animate-in fade-in">
            <div className="bg-surface rounded-lg max-w-2xl w-full p-4 space-y-4 shadow-2xl border border-border">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-brand" />
                  <h3 className="text-sm font-semibold text-text-primary">Purchase Bill Photo</h3>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={viewPhotoUrl}
                    download="Purchase_Bill.jpg"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-brand text-white text-xs font-medium hover:opacity-90"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Photo</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setViewPhotoUrl(null)}
                    className="p-1 rounded text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="max-h-[70vh] overflow-auto flex items-center justify-center bg-page p-2 rounded">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={viewPhotoUrl}
                  alt="Full Purchase Bill"
                  className="max-w-full max-h-[65vh] object-contain rounded"
                />
              </div>
            </div>
          </div>
        )}

        {/* Modal: Record / Edit Purchase Bill */}
        <Modal
          isOpen={isAddOpen}
          onClose={() => {
            setIsAddOpen(false);
            resetForm();
          }}
          title={editingBillId ? 'Edit Purchase Bill' : 'Record New Purchase Bill'}
          size="lg"
        >
          <form onSubmit={handleSaveBill} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="Party / Vendor Name"
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="e.g. Birla A1 Cement Corp / Local Supplier"
              />

              <FormField
                label="Bill / Invoice Number"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="e.g. GST-2026-9812"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                label="Bill Date"
                type="date"
                required
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
              />

              <FormField
                label="Total Amount (₹)"
                required
                type="number"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="0.00"
              />

              <div>
                <label className="block text-sm font-medium text-text-primary mb-1.5">
                  Mode of Payment
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand"
                >
                  <option value="BANK">Bank</option>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="RTGS">RTGS</option>
                  <option value="NEFT">NEFT</option>
                </select>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="border border-border rounded p-3 space-y-2 bg-page/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-primary">Purchased Items Details</span>
                <Button type="button" variant="secondary" size="sm" onClick={addItemRow}>
                  <span>+ Add Item</span>
                </Button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {items.map((it, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Item name (e.g. Cement 50kg, Grit 10mm)"
                      value={it.name}
                      onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                      className="flex-[2] px-2.5 py-1.5 text-xs bg-surface border border-border rounded"
                    />
                    <input
                      type="number"
                      placeholder="Qty"
                      value={it.qty}
                      onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                      className="w-16 px-2 py-1.5 text-xs bg-surface border border-border rounded"
                    />
                    <input
                      type="text"
                      placeholder="Unit"
                      value={it.unit}
                      onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                      className="w-16 px-2 py-1.5 text-xs bg-surface border border-border rounded"
                    />
                    <input
                      type="number"
                      placeholder="Rate"
                      value={it.rate}
                      onChange={(e) => handleItemChange(idx, 'rate', e.target.value)}
                      className="w-20 px-2 py-1.5 text-xs bg-surface border border-border rounded"
                    />
                    <span className="w-20 text-xs font-mono font-medium text-right text-text-primary">
                      ₹{it.amount}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="text-danger hover:opacity-80 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Photo of Bill Upload */}
            <div className="border border-dashed border-border rounded p-4 text-center space-y-2">
              <div className="flex items-center justify-center gap-2 text-text-muted">
                <Camera className="w-5 h-5" />
                <span className="text-xs font-medium">Upload or Capture Bill Photo</span>
              </div>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoUpload}
                disabled={uploadingPhoto}
                className="text-xs text-text-muted file:mr-2 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-brand file:text-white cursor-pointer"
              />
              {uploadingPhoto && <p className="text-xs text-brand animate-pulse">Uploading photo...</p>}
              {photoUrl && (
                <div className="flex items-center justify-center gap-2 mt-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoUrl} alt="Bill Preview" className="w-16 h-16 object-cover rounded border border-border" />
                  <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Photo attached
                  </span>
                </div>
              )}
            </div>

            <FormField
              label="Remarks / Notes (Optional)"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Paid via RTGS transaction reference #128912"
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setIsAddOpen(false);
                  resetForm();
                }}
              >
                <span>Cancel</span>
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                <span>{editingBillId ? 'Update Purchase Bill' : 'Save Purchase Bill'}</span>
              </Button>
            </div>
          </form>
        </Modal>

        {/* Confirm Delete Purchase Bill Dialog */}
        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDeleteBill}
          title="Delete Purchase Bill"
          message="Are you sure you want to delete this purchase bill? This action cannot be undone."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          isDanger
        />
      </div>
    </AppShell>
  );
}
