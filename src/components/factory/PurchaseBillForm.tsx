'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '../layout/AppShell';
import { PageHeader } from '../layout/PageHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { SearchSelect } from '../ui/SearchSelect';
import { PartyManageModal } from '../ui/PartyManageModal';
import { ImageUploadField } from '../ui/ImageUploadField';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatCurrency } from '../../lib/formatters';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  RotateCw,
} from 'lucide-react';

interface BillLineItem {
  rawMaterialId?: string;
  name: string;
  qty: string;
  unit: string;
  rate: string;
  amount: string;
}

interface RawMaterialOption {
  id: string;
  name: string;
  unit: string;
  avgPurchaseRate?: number | string;
}

interface PurchaseBillFormProps {
  billId?: string;
}

const DEFAULT_ITEM: BillLineItem = { name: '', qty: '1', unit: 'nos', rate: '0', amount: '0' };

export function PurchaseBillForm({ billId }: PurchaseBillFormProps) {
  const isEdit = Boolean(billId);
  const router = useRouter();
  const { lang } = useLanguage();
  const langRef = useRef(lang);
  langRef.current = lang;
  const toast = useToast();

  const [loading, setLoading] = useState<boolean>(isEdit);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [partyName, setPartyName] = useState('');
  const [parties, setParties] = useState<Array<{ id: string; name: string; type?: string }>>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterialOption[]>([]);
  const [showPartyModal, setShowPartyModal] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/api/parties?limit=500').catch(() => null),
      api.get('/api/raw-materials?limit=500').catch(() => null),
    ]).then(([partyJson, rmJson]: any[]) => {
      if (partyJson?.success && Array.isArray(partyJson.data)) {
        setParties(partyJson.data);
      }
      if (rmJson?.success && Array.isArray(rmJson.data)) {
        setRawMaterials(rmJson.data);
      }
    });
  }, []);
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [totalAmount, setTotalAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('BANK');
  const [remarks, setRemarks] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [items, setItems] = useState<BillLineItem[]>([{ ...DEFAULT_ITEM }]);

  const loadBill = useCallback(async () => {
    if (!billId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const json = await api.get(`/api/purchase-bills/${billId}`);
      if (json?.success && json?.data) {
        const b = json.data;
        setPartyName(b.partyName || '');
        setBillNumber(b.billNumber || '');
        setBillDate(b.billDate ? String(b.billDate).split('T')[0] : new Date().toISOString().split('T')[0]);
        setTotalAmount(b.totalAmount !== undefined && b.totalAmount !== null ? String(b.totalAmount) : '');
        setPaymentMode(b.paymentMode || 'BANK');
        setPhotoUrl(b.photoUrl || '');
        setRemarks(b.remarks || '');
        if (Array.isArray(b.items) && b.items.length > 0) {
          setItems(
            b.items.map((it: any) => ({
              rawMaterialId: it.rawMaterialId || '',
              name: it.name || '',
              qty: String(it.qty ?? 1),
              unit: it.unit || 'nos',
              rate: String(it.rate ?? 0),
              amount: String(it.amount ?? 0),
            }))
          );
        }
      } else {
        setErrorMsg(json?.message || (langRef.current === 'hi' ? 'खरीद बिल नहीं मिला' : 'Purchase bill not found'));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || (langRef.current === 'hi' ? 'बिल लोड नहीं हो सका' : 'Failed to load purchase bill'));
    } finally {
      setLoading(false);
    }
  }, [billId]);

  useEffect(() => {
    loadBill();
  }, [loadBill]);

  const handleItemChange = (index: number, field: keyof BillLineItem, val: string) => {
    setItems((prev) => {
      const next = [...prev];
      const updated = { ...next[index], [field]: val };
      if (field === 'qty' || field === 'rate') {
        const q = parseFloat(field === 'qty' ? val : updated.qty) || 0;
        const r = parseFloat(field === 'rate' ? val : updated.rate) || 0;
        updated.amount = String(Math.round((q * r + Number.EPSILON) * 100) / 100);
      }
      next[index] = updated;

      const itemsSum = next.reduce((acc, row) => acc + (parseFloat(row.amount) || 0), 0);
      if (itemsSum > 0) {
        setTotalAmount(String(Math.round((itemsSum + Number.EPSILON) * 100) / 100));
      }
      return next;
    });
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, { ...DEFAULT_ITEM }]);
  };

  const removeItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      const itemsSum = next.reduce((acc, row) => acc + (parseFloat(row.amount) || 0), 0);
      if (itemsSum > 0) {
        setTotalAmount(String(Math.round((itemsSum + Number.EPSILON) * 100) / 100));
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!partyName.trim()) {
      setErrorMsg(lang === 'hi' ? 'कृपया पार्टी / सप्लायर का नाम दर्ज करें' : 'Please enter Party or Vendor name');
      return;
    }

    const amt = parseFloat(totalAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg(lang === 'hi' ? 'कृपया सही बिल राशि दर्ज करें' : 'Please enter a valid total bill amount');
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
        items: items
          .filter((it) => it.name.trim())
          .map((it) => ({
            ...(it.rawMaterialId ? { rawMaterialId: it.rawMaterialId } : {}),
            name: it.name.trim(),
            qty: parseFloat(it.qty) || 1,
            unit: it.unit.trim() || 'nos',
            rate: parseFloat(it.rate) || 0,
            amount: parseFloat(it.amount) || 0,
          })),
      };

      const json = isEdit
        ? await api.put(`/api/purchase-bills/${billId}`, payload)
        : await api.post('/api/purchase-bills', payload);

      if (json?.success) {
        toast.success(
          isEdit
            ? lang === 'hi'
              ? 'खरीद बिल अपडेट हो गया'
              : 'Purchase bill updated successfully'
            : lang === 'hi'
            ? 'खरीद बिल सुरक्षित हो गया'
            : 'Purchase bill recorded successfully'
        );
        router.push('/factory/purchase-bills');
      } else {
        setErrorMsg(json?.message || 'Failed to save purchase bill');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save purchase bill');
    } finally {
      setSubmitting(false);
    }
  };

  const pageTitle = isEdit
    ? lang === 'hi'
      ? 'खरीद बिल संपादित करें (Edit Purchase Bill)'
      : 'Edit Purchase Bill'
    : lang === 'hi'
    ? 'नया खरीद बिल दर्ज करें (Record Purchase Bill)'
    : 'Record New Purchase Bill';

  const pageDesc = isEdit
    ? lang === 'hi'
      ? 'सप्लायर बिल विवरण, खरीदे गए सामान, भुगतान और बिल फोटो अपडेट करें'
      : 'Update vendor details, purchased items, payment mode, and attached bill photo'
    : lang === 'hi'
    ? 'सप्लायर या सामग्री खरीद का बिल, आइटम सूची, भुगतान माध्यम और बिल फोटो दर्ज करें'
    : 'Record material or vendor purchase bill with line items, payment mode, and bill photo';

  return (
    <AppShell activeDivision="FACTORY" activeNav="/factory/purchase-bills">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: lang === 'hi' ? 'फैक्ट्री' : 'Factory', href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'खरीद बिल' : 'Purchase Bills', href: '/factory/purchase-bills' },
            { label: isEdit ? (lang === 'hi' ? 'संपादित करें' : 'Edit') : lang === 'hi' ? 'नया बिल' : 'New Bill' },
          ]}
          title={pageTitle}
          description={pageDesc}
          actions={
            <Link href="/factory/purchase-bills">
              <Button variant="secondary" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>
                <span>{lang === 'hi' ? 'वापस सूची' : 'Back to Register'}</span>
              </Button>
            </Link>
          }
        />

        {errorMsg && (
          <div className="p-4 bg-danger-bg border border-danger/30 rounded-lg flex items-center justify-between gap-3 text-sm text-danger">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-xs font-semibold underline cursor-pointer"
            >
              {lang === 'hi' ? 'बंद करें' : 'Dismiss'}
            </button>
          </div>
        )}

        <Card className="p-6">
          {loading ? (
            <div className="py-12 text-center text-text-muted">
              <RotateCw className="w-6 h-6 animate-spin mx-auto mb-2 text-brand" />
              <p className="text-sm">{lang === 'hi' ? 'बिल विवरण लोड हो रहा है...' : 'Loading purchase bill...'}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Section 1: Party, Bill No, Date & Payment */}
              <div className="space-y-4">
                <div className="pb-2 border-b border-border">
                  <h2 className="text-base font-semibold text-text-primary tracking-tight">
                    {lang === 'hi' ? '1. सप्लायर व बिल विवरण' : '1. Party & Bill Details'}
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <SearchSelect
                      labelHi="पार्टी / सप्लायर चुनें *"
                      labelEn="Select Party / Vendor *"
                      placeholder={lang === 'hi' ? 'सप्लायर चुनें...' : 'Select supplier / vendor...'}
                      value={parties.find((p) => p.name === partyName)?.id || ''}
                      onChange={(pid) => {
                        const found = parties.find((p) => p.id === pid);
                        if (found) setPartyName(found.name);
                      }}
                      allowQuickAdd
                      quickAddLabel={lang === 'hi' ? '+ नई पार्टी जोड़ें' : '+ Add New Party'}
                      onQuickAdd={() => setShowPartyModal(true)}
                      options={parties.map((p) => ({
                        value: p.id,
                        label: p.name,
                        labelHi: p.name,
                      }))}
                    />
                    <input
                      type="text"
                      value={partyName}
                      onChange={(e) => setPartyName(e.target.value)}
                      placeholder={lang === 'hi' ? 'या यहाँ सप्लायर का नाम लिखें...' : 'Or type vendor name manually...'}
                      className="w-full h-9 px-3 bg-surface border border-border rounded text-sm text-text-primary focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>

                  <FormField
                    labelHi="बिल / इनवॉइस नंबर"
                    labelEn="Bill / Invoice Number"
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    placeholder="e.g. GST-2026-9812"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    labelHi="बिल दिनांक"
                    labelEn="Bill Date"
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                  />

                  <FormField
                    labelHi="कुल बिल राशि (₹)"
                    labelEn="Total Amount (₹)"
                    type="number"
                    min="0"
                    step="0.01"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    placeholder="0.00"
                  />

                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-1.5">
                      {lang === 'hi' ? 'भुगतान का माध्यम' : 'Mode of Payment'}
                    </label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand cursor-pointer"
                    >
                      <option value="BANK">Bank</option>
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="RTGS">RTGS</option>
                      <option value="NEFT">NEFT</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="CREDIT">Credit</option>
                      <option value="DEBIT">Debit</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Purchased Items Breakdown */}
              <div className="space-y-3 pt-4 border-t border-border">
                <div className="flex items-center justify-between pb-2 border-b border-border">
                  <div>
                    <h2 className="text-base font-semibold text-text-primary tracking-tight">
                      {lang === 'hi' ? '2. खरीदे गए सामान का विवरण' : '2. Purchased Items Details'}
                    </h2>
                    <p className="text-xs text-text-muted mt-0.5">
                      {lang === 'hi'
                        ? 'आइटम जोड़ने पर कुल राशि अपने-आप जुड़ जाएगी (या आप ऊपर सीधे कुल राशि लिख सकते हैं)'
                        : 'Adding item quantities and rates auto-calculates the bill total'}
                    </p>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={addItemRow} icon={<Plus className="w-3.5 h-3.5" />}>
                    <span>{lang === 'hi' ? 'आइटम जोड़ें' : 'Add Item'}</span>
                  </Button>
                </div>

                <div className="border border-border rounded-lg overflow-x-auto bg-page/40">
                  <table className="w-full text-xs">
                    <thead className="bg-surface border-b border-border text-text-muted">
                      <tr>
                        <th className="py-2 px-3 text-left font-semibold min-w-[200px]">
                          {lang === 'hi' ? 'सामान का नाम' : 'Item Name'}
                        </th>
                        <th className="py-2 px-2 text-right font-semibold w-24">
                          {lang === 'hi' ? 'मात्रा (Qty)' : 'Qty'}
                        </th>
                        <th className="py-2 px-2 text-left font-semibold w-24">
                          {lang === 'hi' ? 'इकाई (Unit)' : 'Unit'}
                        </th>
                        <th className="py-2 px-2 text-right font-semibold w-28">
                          {lang === 'hi' ? 'दर (₹)' : 'Rate (₹)'}
                        </th>
                        <th className="py-2 px-3 text-right font-semibold w-32">
                          {lang === 'hi' ? 'राशि (₹)' : 'Amount (₹)'}
                        </th>
                        <th className="py-2 px-2 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-2 space-y-1">
                            <select
                              value={it.rawMaterialId || ''}
                              onChange={(e) => {
                                const rmId = e.target.value;
                                if (!rmId) {
                                  handleItemChange(idx, 'rawMaterialId', '');
                                  return;
                                }
                                const rm = rawMaterials.find((r) => r.id === rmId);
                                if (rm) {
                                  setItems((prev) => {
                                    const next = [...prev];
                                    const cur = { ...next[idx] };
                                    cur.rawMaterialId = rm.id;
                                    cur.name = rm.name;
                                    cur.unit = rm.unit || cur.unit;
                                    const curRate = parseFloat(cur.rate) || 0;
                                    const rmRate = Number(rm.avgPurchaseRate || 0);
                                    if (curRate === 0 && rmRate > 0) {
                                      cur.rate = String(rmRate);
                                      const q = parseFloat(cur.qty) || 1;
                                      cur.amount = String(Math.round((q * rmRate + Number.EPSILON) * 100) / 100);
                                    }
                                    next[idx] = cur;
                                    const itemsSum = next.reduce((acc, row) => acc + (parseFloat(row.amount) || 0), 0);
                                    if (itemsSum > 0) {
                                      setTotalAmount(String(Math.round((itemsSum + Number.EPSILON) * 100) / 100));
                                    }
                                    return next;
                                  });
                                }
                              }}
                              className="w-full px-2 py-1.5 text-xs bg-surface border border-border rounded text-text-primary focus:outline-none focus:border-brand"
                            >
                              <option value="">
                                {lang === 'hi' ? '-- कस्टम / अन्य आइटम (नीचे लिखें) --' : '-- Custom / Non-Stock Item (Type below) --'}
                              </option>
                              {rawMaterials.map((rm) => (
                                <option key={rm.id} value={rm.id}>
                                  {rm.name} ({rm.unit})
                                </option>
                              ))}
                            </select>
                            {!it.rawMaterialId && (
                              <input
                                type="text"
                                placeholder={lang === 'hi' ? 'आइटम का नाम लिखें (जैसे Spare, Belt)...' : 'Type item name (e.g. Spare, Belt)...'}
                                value={it.name}
                                onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs bg-surface border border-border rounded text-text-primary focus:outline-none focus:border-brand"
                              />
                            )}
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={it.qty}
                              onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs text-right font-mono bg-surface border border-border rounded text-text-primary focus:outline-none focus:border-brand"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={it.unit}
                              onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs bg-surface border border-border rounded text-text-primary focus:outline-none focus:border-brand"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={it.rate}
                              onChange={(e) => handleItemChange(idx, 'rate', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs text-right font-mono bg-surface border border-border rounded text-text-primary focus:outline-none focus:border-brand"
                            />
                          </td>
                          <td className="p-2 text-right font-mono font-semibold text-text-primary whitespace-nowrap">
                            {formatCurrency(parseFloat(it.amount) || 0)}
                          </td>
                          <td className="p-2 text-center">
                            {items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeItemRow(idx)}
                                className="p-1 text-danger hover:bg-danger/10 rounded cursor-pointer"
                                title="Remove item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 3: Bill Photo & Notes */}
              <div className="space-y-4 pt-4 border-t border-border">
                <div className="pb-2 border-b border-border">
                  <h2 className="text-base font-semibold text-text-primary tracking-tight">
                    {lang === 'hi' ? '3. बिल फोटो व टिप्पणी' : '3. Bill Photo & Remarks'}
                  </h2>
                </div>

                <ImageUploadField
                  label={lang === 'hi' ? 'बिल फोटो (एक या अधिक)' : 'Bill Photos (Multiple Supported)'}
                  value={photoUrl}
                  onChange={(url) => setPhotoUrl(url)}
                  category="PURCHASE_BILL"
                  multiple
                />

                <FormField
                  labelHi="टिप्पणी / नोट्स (वैकल्पिक)"
                  labelEn="Remarks / Notes (Optional)"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Paid via RTGS transaction reference #128912"
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-5 border-t border-border flex flex-col sm:flex-row items-center justify-end gap-3">
                <Link href="/factory/purchase-bills" className="w-full sm:w-auto">
                  <Button type="button" variant="secondary" className="w-full sm:w-auto justify-center">
                    <span>{lang === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
                  </Button>
                </Link>
                <Button
                  type="submit"
                  variant="primary"
                  loading={submitting}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  className="w-full sm:w-auto justify-center"
                >
                  <span>
                    {isEdit
                      ? lang === 'hi'
                        ? 'खरीद बिल अपडेट करें'
                        : 'Update Purchase Bill'
                      : lang === 'hi'
                      ? 'खरीद बिल सेव करें'
                      : 'Save Purchase Bill'}
                  </span>
                </Button>
              </div>
            </form>
          )}
        </Card>

        <PartyManageModal
          isOpen={showPartyModal}
          onClose={() => setShowPartyModal(false)}
          type="SUPPLIER"
          onPartyCreated={(p) => {
            setParties((prev) => [...prev, p]);
            setPartyName(p.name || '');
          }}
        />
      </div>
    </AppShell>
  );
}
