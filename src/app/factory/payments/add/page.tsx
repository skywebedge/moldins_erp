'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '../../../../components/layout/AppShell';
import { PageHeader } from '../../../../components/layout/PageHeader';
import { FormField } from '../../../../components/ui/FormField';
import { SearchSelect } from '../../../../components/ui/SearchSelect';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { SuccessScreen } from '../../../../components/ui/SuccessScreen';
import { uploadImageFile, resolveMediaUrl } from '../../../../lib/imageUpload';
import { useLanguage } from '../../../../context/LanguageContext';
import { useFirm } from '../../../../context/FirmContext';
import {
  ArrowLeft,
  CheckCircle2,
  Banknote,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  TrendingUp,
  TrendingDown,
  Layers,
  Camera,
  X,
} from 'lucide-react';

export type PaymentCategory =
  | 'CLIENT_PAYMENT'
  | 'SUPPLIER_PAYMENT'
  | 'CONTRACTOR_WAGES'
  | 'MAINTENANCE_REPAIR'
  | 'FACTORY_RENT'
  | 'ATTENDANCE'
  | 'ELECTRICITY'
  | 'PETTY_CASH'
  | 'RENTAL';

export type PaymentMode = 'BANK' | 'CASH' | 'UPI' | 'RTGS' | 'NEFT' | 'CREDIT' | 'CHEQUE';

interface PaymentTransaction {
  id: string;
  date: string;
  partyName: string;
  type: 'INWARD_RECEIPT' | 'OUTWARD_PAYMENT' | 'ADVANCE_GIVEN' | 'ADVANCE_RECEIVED';
  category: PaymentCategory;
  amount: number;
  paymentMode: PaymentMode;
  referenceNo?: string;
  quotationRef?: string;
  orderRef?: string;
  rateExFactory?: number;
  transportCharges?: number;
  gstAmount?: number;
  remarks?: string;
  status: 'COMPLETED' | 'PENDING' | 'CLEARED';
}

export default function RecordPaymentPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const { firm } = useFirm();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState<{ partyName: string; amount: number; type: string } | null>(null);

  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [settlementDate, setSettlementDate] = useState<string>('');
  const [partyName, setPartyName] = useState<string>('');
  const [type, setType] = useState<'INWARD_RECEIPT' | 'OUTWARD_PAYMENT' | 'ADVANCE_GIVEN' | 'ADVANCE_RECEIVED'>('INWARD_RECEIPT');
  const [category, setCategory] = useState<PaymentCategory>('CLIENT_PAYMENT');
  const [amount, setAmount] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('BANK');
  const [referenceNo, setReferenceNo] = useState<string>('');
  const [quotationRef, setQuotationRef] = useState<string>('');
  const [rateExFactory, setRateExFactory] = useState<string>('');
  const [transportCharges, setTransportCharges] = useState<string>('0');
  const [gstAmount, setGstAmount] = useState<string>('0');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [parties, setParties] = useState<Array<{ id: string; name: string; type?: string }>>([]);
  const [remarks, setRemarks] = useState<string>('');

  useEffect(() => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
    fetch('/api/parties?limit=500', {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then((j) => {
        if (j?.success && Array.isArray(j.data)) setParties(j.data);
      })
      .catch(() => {});
  }, []);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadImageFile(file, 'PAYMENT_RECEIPT');
      setPhotoUrl(url);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to upload receipt photo');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleResetForm = () => {
    setDate(new Date().toISOString().split('T')[0]);
    setSettlementDate('');
    setPartyName('');
    setType('INWARD_RECEIPT');
    setCategory('CLIENT_PAYMENT');
    setAmount('');
    setPaymentMode('BANK');
    setReferenceNo('');
    setQuotationRef('');
    setRateExFactory('');
    setTransportCharges('0');
    setGstAmount('0');
    setPhotoUrl('');
    setRemarks('');
    setSuccessData(null);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount);
    if (!partyName.trim() || isNaN(amt) || amt <= 0) return;

    setSubmitting(true);
    setErrorMsg('');

    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const payload = {
        date,
        partyName: partyName.trim(),
        type,
        category,
        amount: amt,
        paymentMode,
        referenceNo: referenceNo.trim() || undefined,
        quotationRef: quotationRef.trim() || undefined,
        rateExFactory: parseFloat(rateExFactory) || undefined,
        transportCharges: parseFloat(transportCharges) || undefined,
        gstAmount: parseFloat(gstAmount) || undefined,
        photoUrl: photoUrl || undefined,
        remarks: remarks.trim() || undefined,
        status: 'COMPLETED',
        settlementDate: settlementDate || null,
      };

      const res = await fetch('/api/payments', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to save payment');
      }

      setSuccessData({
        partyName: payload.partyName,
        amount: payload.amount,
        type: payload.type,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell activeNav="/factory/payments">
      <div className="space-y-6 pb-12">
        <PageHeader
          breadcrumbs={[
            { label: 'Factory', href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'भुगतान व लेजर' : 'Payments & Ledgers', href: '/factory/payments' },
            { label: lang === 'hi' ? 'नया भुगतान दर्ज करें' : 'Record Payment' },
          ]}
          title={lang === 'hi' ? 'नया भुगतान / रसीद दर्ज करें' : 'Record New Payment / Receipt'}
          description={
            lang === 'hi'
              ? 'ग्राहक इनवॉइस रसीद, आपूर्तिकर्ता भुगतान, लेबर ठेकेदार मजदूरी व स्टाफ अग्रिम रिकॉर्ड करें'
              : 'Record client collections, raw material vendor payouts, contractor wages, and petty cash advances'
          }
          actions={
            <Link href="/factory/payments">
              <Button
                variant="secondary"
                size="sm"
                icon={<ArrowLeft className="w-4 h-4" />}
              >
                <span>{lang === 'hi' ? 'लेजर पर वापस जाएं' : 'Back to Payments'}</span>
              </Button>
            </Link>
          }
        />

        {errorMsg && (
          <div className="p-3.5 bg-danger-bg border border-danger/30 text-danger rounded-lg text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {/* Firm Details Banner */}
        <div className="p-4 bg-surface rounded-xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-brand/10 text-brand flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-text-primary">{firm.name}</div>
              <div className="text-xs text-text-secondary flex flex-wrap items-center gap-3 mt-0.5">
                <span>GST No: <strong className="font-mono text-text-primary">{firm.gstin}</strong></span>
                <span>Address: {firm.address}</span>
              </div>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-page border border-border text-text-secondary">
            Payment Voucher Form
          </span>
        </div>

        {successData ? (
          <SuccessScreen
            title="Payment Entry Recorded Successfully!"
            message={`Party: ${successData.partyName} | Amount: ₹${successData.amount.toLocaleString('en-IN')}`}
            primaryButtonText="View Payments Ledger"
            onPrimaryClick={() => router.push('/factory/payments')}
            secondaryButtonText="Record Another Payment"
            onSecondaryClick={handleResetForm}
          />
        ) : (
          <Card className="p-6">
            <form onSubmit={handleSavePayment} className="space-y-6">
              <div className="pb-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Banknote className="w-5 h-5 text-brand" />
                  <h2 className="text-base font-bold text-text-primary">
                    Payment & Transaction Details
                  </h2>
                </div>
                <span className="text-xs text-text-muted">
                  * Mandatory fields
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <FormField label="Payment Date *">
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'पिछले हिसाब की तारीख (वैकल्पिक)' : 'Adjust in Date / Month (Optional)'}>
                  <input
                    type="date"
                    value={settlementDate}
                    onChange={(e) => setSettlementDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs"
                  />
                  <p className="text-[11px] text-text-muted mt-1">
                    {lang === 'hi'
                      ? 'यदि यह पिछले माह का भुगतान है तो उस माह की अंतिम तारीख चुनें'
                      : 'Optional: pick previous month date to adjust in that period'}
                  </p>
                </FormField>

                <FormField label="Party Name *">
                  <div className="space-y-2">
                    <SearchSelect
                      placeholder={lang === 'hi' ? 'पार्टी चुनें...' : 'Select saved party...'}
                      value={parties.find((p) => p.name === partyName)?.id || ''}
                      onChange={(pid) => {
                        const found = parties.find((p) => p.id === pid);
                        if (found) setPartyName(found.name);
                      }}
                      options={parties.map((p) => ({
                        value: p.id,
                        label: p.name,
                        labelHi: p.name,
                      }))}
                    />
                    <input
                      type="text"
                      placeholder="e.g. Apex Infrastructure / Ambuja Cements"
                      value={partyName}
                      onChange={(e) => setPartyName(e.target.value)}
                      className="w-full px-3.5 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs"
                    />
                  </div>
                </FormField>

                <FormField label="Transaction Type *">
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs font-medium"
                  >
                    <option value="INWARD_RECEIPT">Receipt (Inward - Cash/Bank Received)</option>
                    <option value="OUTWARD_PAYMENT">Payment (Outward - Payout from Firm)</option>
                    <option value="ADVANCE_GIVEN">Advance Given (To Staff or Sub Contractor)</option>
                    <option value="ADVANCE_RECEIVED">Advance Received (From Customer)</option>
                  </select>
                </FormField>

                <FormField label="Category *">
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs font-medium"
                  >
                    <option value="CLIENT_PAYMENT">Client Billing Payment</option>
                    <option value="SUPPLIER_PAYMENT">Raw Material Supplier</option>
                    <option value="CONTRACTOR_WAGES">Sub Contractor Wages</option>
                    <option value="MAINTENANCE_REPAIR">Maintenance & Repair</option>
                    <option value="FACTORY_RENT">Factory Rent</option>
                    <option value="ATTENDANCE">Attendance / Staff Payroll</option>
                    <option value="ELECTRICITY">Electricity Bill</option>
                    <option value="PETTY_CASH">Petty Cash Advance</option>
                    <option value="RENTAL">Machinery / Factory Rental</option>
                  </select>
                </FormField>

                <FormField label="Payment Amount (₹) *">
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted font-bold">₹</span>
                    <input
                      type="number"
                      min="1"
                      placeholder="e.g. 50000"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full pl-8 pr-3.5 py-2.5 border border-border rounded-lg text-base font-bold bg-surface text-text-primary focus:border-brand outline-none shadow-2xs font-mono"
                    />
                  </div>
                </FormField>

                <FormField label="Payment Mode *">
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs font-medium"
                  >
                    <option value="BANK">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="RTGS">RTGS</option>
                    <option value="NEFT">NEFT</option>
                    <option value="CREDIT">Credit</option>
                    <option value="DEBIT">Debit</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </FormField>

                <FormField label={lang === 'hi' ? 'रेफरेंस / UTR / चेक नंबर' : 'Reference / UTR / Cheque #'}>
                  <input
                    type="text"
                    placeholder="e.g. UTR-9801824 / CHQ-10492"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs font-mono"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'कोटेशन / ऑर्डर संदर्भ (PO Ref)' : 'Quotation / Order PO Ref'}>
                  <input
                    type="text"
                    placeholder="e.g. QT-2026-08 / PO-881"
                    value={quotationRef}
                    onChange={(e) => setQuotationRef(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs font-mono"
                  />
                </FormField>
              </div>

              {/* Quotation / PO Link Breakdown Box */}
              <div className="p-4 bg-page/70 border border-border rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand" />
                  <span className="text-xs font-bold text-text-primary uppercase tracking-wide">
                    {lang === 'hi' ? 'कोटेशन / ऑर्डर ब्रेकअप (वैकल्पिक)' : 'Quotation / Order Pricing Breakdown (Optional)'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-text-muted text-[11px] block mb-1 font-medium">Rate (Ex-Factory ₹)</label>
                    <input
                      type="number"
                      placeholder="e.g. 40000"
                      value={rateExFactory}
                      onChange={(e) => setRateExFactory(e.target.value)}
                      className="w-full px-3 py-2 border border-border rounded-lg bg-surface text-text-primary text-xs font-mono focus:border-brand outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-text-muted text-[11px] block mb-1 font-medium">Transportation (₹)</label>
                    <input
                      type="number"
                      placeholder="e.g. 5000"
                      value={transportCharges}
                      onChange={(e) => setTransportCharges(e.target.value)}
                      className="w-full px-3 py-2 border border-border rounded-lg bg-surface text-text-primary text-xs font-mono focus:border-brand outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-text-muted text-[11px] block mb-1 font-medium">GST Amount (₹)</label>
                    <input
                      type="number"
                      placeholder="e.g. 8100"
                      value={gstAmount}
                      onChange={(e) => setGstAmount(e.target.value)}
                      className="w-full px-3 py-2 border border-border rounded-lg bg-surface text-text-primary text-xs font-mono focus:border-brand outline-none"
                    />
                  </div>
                </div>
              </div>

              <FormField label={lang === 'hi' ? 'बैंक रसीद / भुगतान फोटो अपलोड (वैकल्पिक)' : 'Upload Bank Receipt / Slip Photo (Optional)'}>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-surface hover:bg-page text-xs font-semibold text-text-primary cursor-pointer transition-colors">
                    <Camera className="w-4 h-4 text-brand" />
                    <span>
                      {uploadingPhoto
                        ? lang === 'hi' ? 'अपलोड हो रहा है...' : 'Uploading...'
                        : lang === 'hi' ? 'रसीद फोटो चुनें' : 'Choose Receipt Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      disabled={uploadingPhoto}
                      className="hidden"
                    />
                  </label>
                  {photoUrl && (
                    <div className="relative inline-block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveMediaUrl(photoUrl)}
                        alt="Receipt"
                        className="h-14 w-14 object-cover rounded border border-border"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotoUrl('')}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-danger text-white flex items-center justify-center shadow"
                        title="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </FormField>

              <FormField label={lang === 'hi' ? 'विवरण / टिप्पणी (Remarks)' : 'Remarks / Description'}>
                <textarea
                  rows={2}
                  placeholder={lang === 'hi' ? 'उदा. 5000 नग 60mm पेवर ब्लॉक डिलीवरी पेटे अग्रिम भुगतान' : 'e.g. Part payment against 5000 pcs 60mm paver delivery'}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-lg text-sm bg-surface text-text-primary focus:border-brand outline-none shadow-2xs resize-none"
                />
              </FormField>

              {/* Form Actions */}
              <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
                <Link href="/factory/payments">
                  <Button
                    type="button"
                    variant="secondary"
                  >
                    <span>{lang === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
                  </Button>
                </Link>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={submitting}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                >
                  <span>{lang === 'hi' ? 'भुगतान प्रविष्टि सहेजें' : 'Save Payment Record'}</span>
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
