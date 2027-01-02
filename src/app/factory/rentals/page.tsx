'use client';

import Link from 'next/link';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { FormField } from '../../../components/ui/FormField';
import { SearchSelect, SelectOption } from '../../../components/ui/SearchSelect';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { ImageViewerModal } from '../../../components/ui/ImageViewerModal';
import { SuccessScreen } from '../../../components/ui/SuccessScreen';
import { PhotoCapture, PhotoCaptureData } from '../../../components/ui/PhotoCapture';
import {
  BankStatementFilter,
  StatementPeriod,
  PaymentModeFilter,
} from '../../../components/ui/BankStatementFilter';
import { formatCurrency, formatDate } from '../../../lib/formatters';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/LanguageContext';
import { toast } from '../../../context/ToastContext';
import {
  Clock,
  Plus,
  Trash2,
  Edit,
  Calendar,
  Layers,
  Sparkles,
  AlertCircle,
  IndianRupee,
  Truck,
  CheckCircle2,
  Timer,
  Info,
  Eye,
} from 'lucide-react';

interface FactoryRental {
  id: string;
  rentalDate: string;
  itemRented: string;
  ratePerDay: string | number;
  fromDate: string;
  toDate: string;
  totalDays: string | number;
  totalAmount: string | number;
  paymentMode: 'CASH' | 'BANK' | 'CREDIT' | 'ONLINE' | string;
  photoUrl: string | null;
  remarks: string | null;
}

export default function FactoryRentalPage() {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const langRef = useRef(lang);
  langRef.current = lang;

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('moldins_token') || localStorage.getItem('token')) : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const [rentals, setRentals] = useState<FactoryRental[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'register' | 'create'>('register');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Form State
  const [rentalType, setRentalType] = useState<'MACHINERY' | 'FACTORY_SPACE' | 'IN_HOUSE'>('MACHINERY');
  const [billingBasis, setBillingBasis] = useState<'HOURLY' | 'DAILY' | 'TIMING_ONLY'>('HOURLY');
  const [ratePerHour, setRatePerHour] = useState<string>('900');
  const [timeIn, setTimeIn] = useState<string>('08:00 AM');
  const [timeOut, setTimeOut] = useState<string>('06:00 PM');
  const [lunchOut, setLunchOut] = useState<string>('01:00 PM');
  const [lunchIn, setLunchIn] = useState<string>('02:00 PM');
  const [itemRented, setItemRented] = useState<string>('');
  const [ratePerDay, setRatePerDay] = useState<string>('5000');
  const [dieselAmount, setDieselAmount] = useState<string>('');
  const [dieselLitres, setDieselLitres] = useState<string>('');

  // Multiple Running Sessions for JCB/Machinery (दिन में 5-6 बार रुकने व चलने के स्लॉट्स)
  interface MachinerySession {
    id: string;
    startTime: string;
    endTime: string;
    startReading?: string;
    endReading?: string;
    durationHours: number;
    reason: string;
  }

  const [slotLogMode, setSlotLogMode] = useState<'TIME' | 'READING'>('TIME');
  const [sessions, setSessions] = useState<MachinerySession[]>([
    { id: '1', startTime: '08:00', endTime: '11:00', startReading: '', endReading: '', durationHours: 3.0, reason: 'Slot 1: Morning Operation' },
  ]);

  const [fromDate, setFromDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [toDate, setToDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK' | 'CREDIT' | 'CHEQUE'>('BANK');
  const [remarks, setRemarks] = useState<string>('');
  const [photoData, setPhotoData] = useState<PhotoCaptureData | null>(null);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [imageViewTarget, setImageViewTarget] = useState<FactoryRental | null>(null);
  const [successData, setSuccessData] = useState<{ item: string; total: string } | null>(null);

  // Sub-tab selection: 'ALL' | 'MACHINERY' | 'FACTORY_SPACE' | 'IN_HOUSE' | 'DIESEL_LOGBOOK'
  const [activeCategoryTab, setActiveCategoryTab] = useState<'ALL' | 'MACHINERY' | 'FACTORY_SPACE' | 'IN_HOUSE' | 'DIESEL_LOGBOOK'>('ALL');
  const [vehicleMachines, setVehicleMachines] = useState<string[]>([]);
  const [customMachines, setCustomMachines] = useState<string[]>([]);
  const [selectedMachineFilter, setSelectedMachineFilter] = useState<string>('');

  // Bank Statement Filter States
  const [statementPeriod, setStatementPeriod] = useState<StatementPeriod>('ALL');
  const [dateRange, setDateRange] = useState<{ fromDate?: string; toDate?: string }>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [paymentModeFilter, setPaymentModeFilter] = useState<PaymentModeFilter>('ALL');

  const filteredRentals = useMemo(() => {
    return rentals.filter((r) => {
      // Category Tab
      const isInHouse = Boolean(r.remarks?.includes('In-House'));
      const isMach =
        !isInHouse &&
        (r.remarks?.includes('Machinery') ||
          ['crane', 'hydra', 'jcb', 'machine', 'mixer', 'dumper', 'tractor', 'generator'].some(
            (k) => (r.itemRented || '').toLowerCase().includes(k)
          ));

      if (activeCategoryTab === 'IN_HOUSE' && !isInHouse) return false;
      if (activeCategoryTab === 'DIESEL_LOGBOOK') {
        const hasDieselOrMach =
          isInHouse ||
          isMach ||
          Number((r as any).dieselAmount || 0) > 0 ||
          (r.remarks || '').toLowerCase().includes('diesel');
        if (!hasDieselOrMach) return false;
      }
      if (activeCategoryTab === 'MACHINERY' && !isMach) return false;
      if (activeCategoryTab === 'FACTORY_SPACE' && (isMach || isInHouse)) return false;

      if (selectedMachineFilter) {
        if ((r.itemRented || '').trim().toLowerCase() !== selectedMachineFilter.trim().toLowerCase()) {
          return false;
        }
      }

      // Payment Mode
      if (paymentModeFilter !== 'ALL') {
        if (paymentModeFilter === 'CASH' && r.paymentMode !== 'CASH') return false;
        if (paymentModeFilter === 'BANK' && r.paymentMode !== 'BANK') return false;
        if (paymentModeFilter === 'UPI' && r.paymentMode !== 'BANK') return false;
        if (paymentModeFilter === 'CREDIT' && r.paymentMode !== 'CREDIT') return false;
      }

      // Dates
      if (dateRange.fromDate) {
        const d = (r.rentalDate || r.fromDate || '').split('T')[0];
        if (d < dateRange.fromDate) return false;
      }
      if (dateRange.toDate) {
        const d = (r.rentalDate || r.toDate || '').split('T')[0];
        if (d > dateRange.toDate) return false;
      }

      // Search across all table heads/fields
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const item = (r.itemRented || '').toLowerCase();
        const rem = (r.remarks || '').toLowerCase();
        const dateIso = (r.rentalDate || '').toLowerCase();
        const dateFormatted = formatDate(r.rentalDate).toLowerCase();
        const fromIso = (r.fromDate || '').toLowerCase();
        const toIso = (r.toDate || '').toLowerCase();
        const fromFormatted = formatDate(r.fromDate).toLowerCase();
        const toFormatted = formatDate(r.toDate).toLowerCase();
        const rate = String(r.ratePerDay || '').toLowerCase();
        const days = String(r.totalDays || '').toLowerCase();
        const daysText = `${days} days दिन घंटे hrs`.toLowerCase();
        const amount = String(r.totalAmount || '').toLowerCase();
        const dieselAmt = String((r as any).dieselAmount || '').toLowerCase();
        const maintAmt = String((r as any).maintenanceAmount || '').toLowerCase();
        const cleanQ = q.replace(/[₹,\s]+/g, ' ').trim();
        const mode = (r.paymentMode || '').toLowerCase();
        const modeText = mode === 'cash' ? 'cash नकद' : mode === 'credit' ? 'credit उधार' : 'bank upi cheque ट्रांसफर चेक';

        const match =
          item.includes(q) ||
          rem.includes(q) ||
          dateIso.includes(q) ||
          dateFormatted.includes(q) ||
          fromIso.includes(q) ||
          toIso.includes(q) ||
          fromFormatted.includes(q) ||
          toFormatted.includes(q) ||
          rate.includes(q) ||
          days.includes(q) ||
          daysText.includes(q) ||
          amount.includes(q) ||
          dieselAmt.includes(q) ||
          maintAmt.includes(q) ||
          (cleanQ && (`${item} ${rem} ${dieselAmt} ${amount}`.replace(/[₹,]+/g, '').includes(cleanQ))) ||
          mode.includes(q) ||
          modeText.includes(q);

        if (!match) return false;
      }

      return true;
    });
  }, [rentals, activeCategoryTab, paymentModeFilter, dateRange, searchQuery]);


  const fetchRentals = useCallback(async () => {
    setLoading(true);
    try {
      const [res, vehRes] = await Promise.all([
        fetch('/api/rentals?limit=200', {
          headers: getAuthHeaders(),
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch('/api/vehicles?limit=200', {
          headers: getAuthHeaders(),
          credentials: 'include',
          cache: 'no-store',
        }).catch(() => null),
      ]);
      const data = await res.json();
      if (res.ok && data.success) {
        setRentals(data.data || []);
      } else {
        setErrorMsg(data.message || data.error || 'Failed to load rental data');
      }
      if (vehRes && vehRes.ok) {
        const vehJson = await vehRes.json().catch(() => ({}));
        if (Array.isArray(vehJson?.data)) {
          setVehicleMachines(
            vehJson.data
              .map((v: any) => {
                const num = String(v?.vehicleNumber || '').trim();
                const name = String(v?.name || v?.type || '').trim();
                return num && name && num.toLowerCase() !== name.toLowerCase()
                  ? `${num} (${name})`
                  : num || name;
              })
              .filter(Boolean)
          );
        }
      }
    } catch (err: any) {
      setErrorMsg(langRef.current === 'hi' ? 'किराया डेटा लोड करने में त्रुटि' : 'Failed to load rental data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRentals();
  }, [fetchRentals]);

  // Time helper: compute duration in hours between start and end (HH:mm)
  const computeDurationHours = (start: string, end: string): number => {
    if (!start || !end) return 0;
    const [sH, sM] = start.split(':').map(Number);
    const [eH, eM] = end.split(':').map(Number);
    if (isNaN(sH) || isNaN(sM) || isNaN(eH) || isNaN(eM)) return 0;
    let diffMinutes = eH * 60 + eM - (sH * 60 + sM);
    if (diffMinutes < 0) {
      diffMinutes += 24 * 60; // Crosses midnight
    }
    return Math.round((diffMinutes / 60) * 100) / 100;
  };

  const handleSessionChange = (id: string, field: keyof MachinerySession, value: any) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const updated = { ...s, [field]: value };
        if (field === 'startTime' || field === 'endTime') {
          const autoHours = computeDurationHours(
            field === 'startTime' ? value : s.startTime,
            field === 'endTime' ? value : s.endTime
          );
          if (autoHours > 0) {
            updated.durationHours = autoHours;
          }
        }
        if (field === 'startReading' || field === 'endReading') {
          const sr = parseFloat(String(updated.startReading || ''));
          const er = parseFloat(String(updated.endReading || ''));
          if (Number.isFinite(sr) && Number.isFinite(er) && er >= sr) {
            updated.durationHours = Math.round((er - sr) * 100) / 100;
          }
        }
        return updated;
      })
    );
  };

  const handleAddSession = () => {
    const nextNum = sessions.length + 1;
    setSessions((prev) => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        startTime: '16:00',
        endTime: '17:30',
        durationHours: 1.5,
        reason: lang === 'hi' ? `राउंड ${nextNum}` : `Slot ${nextNum}`,
      },
    ]);
  };

  const handleRemoveSession = (id: string) => {
    if (sessions.length <= 1) return;
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  const totalWorkingHours = useMemo(() => {
    return Math.round(
      sessions.reduce((sum, s) => sum + (Number(s.durationHours) || 0), 0) * 100
    ) / 100;
  }, [sessions]);

  const calculatedHourlyAmount = useMemo(() => {
    const rate = parseFloat(ratePerHour) || 0;
    return Math.round(totalWorkingHours * rate * 100) / 100;
  }, [totalWorkingHours, ratePerHour]);

  const calculatedDays = useMemo(() => {
    if (!fromDate || !toDate) return 1;
    const from = new Date(fromDate);
    const to = new Date(toDate);
    const diffTime = to.getTime() - from.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, diffDays);
  }, [fromDate, toDate]);

  const calculatedAmount = useMemo(() => {
    const rate = parseFloat(ratePerDay) || 0;
    return calculatedDays * rate;
  }, [calculatedDays, ratePerDay]);

  const calculatedFinalAmount = useMemo(() => {
    if ((rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'TIMING_ONLY') {
      return 0;
    }
    if ((rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'HOURLY') {
      return calculatedHourlyAmount;
    }
    return calculatedAmount;
  }, [rentalType, billingBasis, calculatedHourlyAmount, calculatedAmount]);

  const handleCreateRental = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemRented.trim()) {
      setErrorMsg(lang === 'hi' ? 'कृपया किराए पर ली गई वस्तु का नाम दर्ज करें' : 'Please enter rented item name');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const isTimingOnly = (rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'TIMING_ONLY';
      const isHourly = (rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && (billingBasis === 'HOURLY' || isTimingOnly);
      let timingInfo = '';
      if (rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') {
        const prefix = rentalType === 'IN_HOUSE' ? 'In-House Machinery' : 'Machinery';
        if (isTimingOnly) {
          const sessionDetails = sessions
            .map((s, i) => {
              const span =
                slotLogMode === 'READING' && (s.startReading || s.endReading)
                  ? `Reading ${s.startReading || '—'} → ${s.endReading || '—'}`
                  : `Start In ${s.startTime} - Start Out ${s.endTime}`;
              return lang === 'hi'
                ? `स्लॉट ${i + 1}: ${span} (${s.durationHours} घंटे)${s.reason ? ` - ${s.reason}` : ''}`
                : `Slot ${i + 1}: ${span} (${s.durationHours} hrs)${s.reason ? ` - ${s.reason}` : ''}`;
            })
            .join(' | ');
          timingInfo = lang === 'hi'
            ? `[${prefix} टाइमिंग लॉग | कुल: ${totalWorkingHours} घंटे | ${sessionDetails}]`
            : `[${prefix} Timing Details | Total: ${totalWorkingHours} hrs | ${sessionDetails}]`;
        } else if (isHourly) {
          const sessionDetails = sessions
            .map(
              (s, i) =>
                lang === 'hi'
                  ? `स्लॉट ${i + 1}: Start In ${s.startTime} - Start Out ${s.endTime} (${s.durationHours} घंटे)${s.reason ? ` - ${s.reason}` : ''}`
                  : `Slot ${i + 1}: Start In ${s.startTime} - Start Out ${s.endTime} (${s.durationHours} hrs)${s.reason ? ` - ${s.reason}` : ''}`
            )
            .join(' | ');
          timingInfo = lang === 'hi'
            ? `[${prefix} प्रति घंटा | कुल: ${totalWorkingHours} घंटे @ ₹${ratePerHour}/hr | ${sessionDetails}]`
            : `[${prefix} Hourly | Total: ${totalWorkingHours} hrs @ ₹${ratePerHour}/hr | ${sessionDetails}]`;
        } else {
          timingInfo = `[${prefix} Daily | In: ${timeIn} - Out: ${timeOut} | Lunch: ${lunchOut} - ${lunchIn}]`;
        }
      } else {
        timingInfo = '[Factory Space]';
      }

      const combinedRemarks = [timingInfo, remarks.trim()].filter(Boolean).join(' - ');

      const apiPaymentMode =
        paymentMode === 'UPI' ? 'ONLINE' : paymentMode === 'CHEQUE' ? 'BANK' : paymentMode;

      const payload = {
        itemRented: itemRented.trim(),
        ratePerDay: isTimingOnly ? 0 : isHourly ? parseFloat(ratePerHour) || 0 : parseFloat(ratePerDay) || 0,
        fromDate,
        toDate,
        totalDays: isHourly ? totalWorkingHours : calculatedDays,
        totalAmount: calculatedFinalAmount,
        billingType: isTimingOnly ? 'IN_HOUSE_TIMING' : isHourly ? 'HOURLY' : 'DAILY',
        paymentMode: apiPaymentMode,
        dieselAmount: parseFloat(dieselAmount) || 0,
        dieselLitres: parseFloat(dieselLitres) || 0,
        photoUrl: photoData?.fileUrl || null,
        remarks: combinedRemarks,
      };

      const res = await fetch('/api/rentals', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.error || (lang === 'hi' ? 'किराया प्रविष्टि सहेजने में विफल' : 'Failed to save rental entry'));
      }

      setSuccessData({
        item: result.data.itemRented,
        total: formatCurrency(result.data.totalAmount),
      });
      fetchRentals();
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'hi' ? 'त्रुटि हुई' : 'An error occurred'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setSuccessData(null);
    setItemRented('');
    setDieselAmount('');
    setDieselLitres('');
    setRemarks('');
    setPhotoData(null);
    setActiveTab('register');
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await fetch(`/api/rentals/${deleteId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        setRentals((prev) => prev.filter((r) => r.id !== deleteId));
        toast.success(lang === 'hi' ? 'रिकॉर्ड हटाया गया' : 'Rental record deleted');
      } else {
        const msg = json.message || json.error || 'Failed to delete rental record';
        setErrorMsg(msg);
        toast.error(msg);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to delete rental record';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setDeleteId(null);
    }
  };

  const totalRentalsCount = rentals.length;
  const totalRentalAmountAll = rentals.reduce(
    (sum, r) => sum + Number(r.totalAmount || 0),
    0
  );
  const totalDieselAmountAll = rentals.reduce(
    (sum, r) => sum + ((r as any).isDieselLog ? Number((r as any).dieselAmount || 0) : 0),
    0
  );
  const totalDaysAll = rentals.reduce(
    (sum, r) => sum + Number(r.totalDays || 0),
    0
  );
  const avgDailyRate = totalDaysAll > 0 ? totalRentalAmountAll / totalDaysAll : 0;

  const columns: Column<FactoryRental>[] = useMemo(
    () => [
      {
        id: 'date',
        header: lang === 'hi' ? 'दिनांक' : 'Date',
        headerEn: 'Date',
        headerHi: 'दिनांक',
        accessorKey: 'rentalDate',
        exportValue: (r) => formatDate(r.rentalDate),
        accessor: (r) => (
          <span className="font-semibold text-text-primary text-xs font-mono">
            {formatDate(r.rentalDate)}
          </span>
        ),
      },
      {
        id: 'itemRented',
        header: lang === 'hi' ? 'किराए की वस्तु / वाहन' : 'Item Rented / Equipment',
        headerEn: 'Item Rented / Equipment',
        headerHi: 'किराए की वस्तु / वाहन',
        accessorKey: 'itemRented',
        exportValue: (r) => `${r.itemRented} (${formatDate(r.fromDate)} to ${formatDate(r.toDate)})${r.remarks ? ` [${r.remarks}]` : ''}`,
        accessor: (r) => {
          const isHourly =
            r.remarks?.includes('प्रति घंटा') ||
            r.remarks?.includes('Hourly') ||
            r.remarks?.includes('/hr');
          return (
            <div className="py-0.5 space-y-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-brand-subtle text-brand border border-brand/20 flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-text-primary text-sm tracking-tight">{r.itemRented}</span>
                  {isHourly && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-subtle text-brand font-semibold border border-brand/20">
                      ⏱️ {lang === 'hi' ? 'घंटा अनुसार' : 'Hourly'}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-text-muted pl-9">
                <Calendar className="w-3 h-3 text-text-muted shrink-0" />
                <span className="font-medium">{formatDate(r.fromDate)}</span>
                <span className="text-text-muted/60">→</span>
                <span className="font-medium">{formatDate(r.toDate)}</span>
              </div>

              {r.remarks && (() => {
                const slotParts = r.remarks
                  .split(/[;|]/)
                  .map((s) => s.trim())
                  .filter((s) => /slot\s*\d+|->|→|\(\d+(\.\d+)?\s*h/i.test(s));
                if (slotParts.length > 0) {
                  return (
                    <div className="pl-9 pt-1">
                      <table className="w-full text-[10px] border border-border rounded overflow-hidden bg-page/60">
                        <thead>
                          <tr className="bg-page text-text-muted border-b border-border">
                            <th className="px-2 py-1 text-left font-semibold">#</th>
                            <th className="px-2 py-1 text-left font-semibold">{lang === 'hi' ? 'समय / मीटर' : 'Time / Meter'}</th>
                            <th className="px-2 py-1 text-left font-semibold">{lang === 'hi' ? 'कार्य' : 'Work'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {slotParts.map((sp, idx) => {
                            const [left, work] = sp.split(/\s*[—–-]{1,2}\s*(?=[^—–-]*$)/);
                            const cleanedLeft = (left || sp).replace(/^Slot\s*\d+:\s*/i, '').trim();
                            return (
                              <tr key={idx}>
                                <td className="px-2 py-1 font-mono text-text-muted">{idx + 1}</td>
                                <td className="px-2 py-1 font-mono text-text-primary">{cleanedLeft}</td>
                                <td className="px-2 py-1 text-text-secondary">{work || '-'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                }
                return (
                  <div className="flex items-center gap-1.5 text-[11px] text-text-muted pl-9">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                    <span className="italic line-clamp-2 text-text-secondary">{r.remarks}</span>
                  </div>
                );
              })()}
            </div>
          );
        },
      },
      {
        id: 'ratePerDay',
        header: lang === 'hi' ? 'किराया दर' : 'Rate',
        headerEn: 'Rate (₹)',
        headerHi: 'किराया दर (₹)',
        accessorKey: 'ratePerDay',
        exportValue: (r) => Number(r.ratePerDay || 0),
        accessor: (r) => {
          const isDieselOnly = Boolean((r as any).isDieselLog) || (Number(r.ratePerDay || 0) === 0 && Number((r as any).dieselAmount || 0) > 0);
          if (isDieselOnly) {
            return <span className="text-xs text-text-muted">—</span>;
          }
          const isHourly =
            r.remarks?.includes('प्रति घंटा') ||
            r.remarks?.includes('Hourly') ||
            r.remarks?.includes('/hr');
          return (
            <div className="text-xs">
              <span className="font-bold text-text-primary font-mono text-xs">
                {formatCurrency(r.ratePerDay)}
              </span>
              <span className="text-[10px] text-text-muted font-sans ml-1">
                {isHourly ? (lang === 'hi' ? '/घंटा' : '/hr') : (lang === 'hi' ? '/दिन' : '/day')}
              </span>
            </div>
          );
        },
      },
      {
        id: 'totalDays',
        header: lang === 'hi' ? 'अवधि / समय' : 'Duration',
        headerEn: 'Duration',
        headerHi: 'अवधि',
        accessorKey: 'totalDays',
        exportValue: (r) => Number(r.totalDays || 0),
        accessor: (r) => {
          const isDieselOnly = Boolean((r as any).isDieselLog) || (Number(r.totalDays || 0) === 0 && Number((r as any).dieselAmount || 0) > 0);
          if (isDieselOnly) {
            return (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border bg-amber-500/10 text-amber-700 border-amber-500/20">
                {lang === 'hi' ? 'डीजल' : 'Diesel'}
              </span>
            );
          }
          const isHourly =
            r.remarks?.includes('प्रति घंटा') ||
            r.remarks?.includes('Hourly') ||
            r.remarks?.includes('/hr');
          return (
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                isHourly
                  ? 'bg-amber-500/10 text-amber-700 border-amber-500/20'
                  : 'bg-brand-subtle text-brand border-brand/20'
              }`}
            >
              <Clock className="w-3 h-3" />
              {Number(r.totalDays)}{' '}
              {isHourly
                ? lang === 'hi'
                  ? 'घंटे'
                  : 'Hrs'
                : lang === 'hi'
                ? 'दिन'
                : 'Days'}
            </span>
          );
        },
      },
      {
        id: 'totalAmount',
        header: lang === 'hi' ? 'कुल किराया राशि' : 'Rental Amount',
        headerEn: 'Rental Amount (₹)',
        headerHi: 'कुल किराया राशि (₹)',
        accessorKey: 'totalAmount',
        exportValue: (r) => {
          const isDieselOnly = Boolean((r as any).isDieselLog) || (Number(r.totalAmount || 0) === 0 && Number((r as any).dieselAmount || 0) > 0);
          return isDieselOnly ? Number((r as any).dieselAmount || 0) : Number(r.totalAmount || 0);
        },
        accessor: (r) => {
          const isDieselOnly = Boolean((r as any).isDieselLog) || (Number(r.totalAmount || 0) === 0 && Number((r as any).dieselAmount || 0) > 0);
          const amt = isDieselOnly ? Number((r as any).dieselAmount || 0) : Number(r.totalAmount || 0);
          return (
            <span className={`font-bold text-xs font-mono ${isDieselOnly ? 'text-amber-700 dark:text-amber-400' : 'text-text-primary'}`}>
              {formatCurrency(amt)}
            </span>
          );
        },
      },
      {
        id: 'dieselAmount',
        header: lang === 'hi' ? 'डीजल (₹)' : 'Diesel (₹)',
        headerEn: 'Diesel (₹)',
        headerHi: 'डीजल (₹)',
        exportValue: (r: any) => Number(r.dieselAmount || 0),
        accessor: (r: any) => (
          <span className="font-medium text-amber-700 dark:text-amber-400 text-xs font-mono tabular-nums">
            {Number(r.dieselAmount || 0) > 0 ? formatCurrency(r.dieselAmount) : '—'}
          </span>
        ),
      },
      {
        id: 'maintenanceAmount',
        header: lang === 'hi' ? 'मरम्मत (₹)' : 'Maintenance (₹)',
        headerEn: 'Maintenance (₹)',
        headerHi: 'मरम्मत (₹)',
        exportValue: (r: any) => Number(r.maintenanceAmount || 0),
        accessor: (r: any) => (
          <span className="font-medium text-rose-600 dark:text-rose-400 text-xs font-mono tabular-nums">
            {Number(r.maintenanceAmount || 0) > 0 ? formatCurrency(r.maintenanceAmount) : '—'}
          </span>
        ),
      },
      {
        id: 'paymentMode',
        header: lang === 'hi' ? 'भुगतान प्रकार' : 'Payment Mode',
        headerEn: 'Payment Mode',
        headerHi: 'भुगतान प्रकार',
        accessorKey: 'paymentMode',
        exportValue: (r) => {
          const m = r.paymentMode || 'CASH';
          if (m === 'CASH') return lang === 'hi' ? 'नकद (Cash)' : 'Cash';
          if (m === 'ONLINE' || m === 'UPI') return 'UPI / Online';
          if (m === 'BANK') return lang === 'hi' ? 'बैंक ट्रांसफर' : 'Bank Transfer';
          if (m === 'CREDIT') return lang === 'hi' ? 'उधार (Credit)' : 'Credit / Due';
          if (m === 'CHEQUE') return lang === 'hi' ? 'चेक (Cheque)' : 'Cheque';
          return m;
        },
        accessor: (r) => {
          const m = r.paymentMode || 'CASH';
          if (m === 'CASH') return <Badge variant="success">{lang === 'hi' ? 'नकद (Paid)' : 'Cash (Paid)'}</Badge>;
          if (m === 'ONLINE' || m === 'UPI') return <Badge variant="success">UPI (Paid)</Badge>;
          if (m === 'BANK') return <Badge variant="success">{lang === 'hi' ? 'बैंक (Paid)' : 'Bank (Paid)'}</Badge>;
          if (m === 'CREDIT') return <Badge variant="danger">{lang === 'hi' ? 'उधार (Credit)' : 'Credit'}</Badge>;
          if (m === 'CHEQUE') return <Badge variant="success">{lang === 'hi' ? 'चेक' : 'Cheque'}</Badge>;
          return <Badge variant="neutral">{m}</Badge>;
        },
      },
      {
        id: 'actions',
        header: lang === 'hi' ? 'कार्य' : 'Actions',
        accessor: (r) => (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setImageViewTarget(r)}
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                r.photoUrl
                  ? 'text-brand hover:bg-brand-subtle'
                  : 'text-text-muted hover:text-text-primary hover:bg-page'
              }`}
              title={r.photoUrl ? 'View Rental Photo' : 'View / Upload Rental Photo'}
            >
              <Eye className="w-4 h-4" />
            </button>
            <Link
              href={`/factory/rentals/edit/${r.id}`}
              className="p-1.5 text-text-muted hover:text-brand hover:bg-brand-subtle rounded transition-colors"
              title={lang === 'hi' ? 'संशोधित करें' : 'Edit'}
            >
              <Edit className="w-4 h-4" />
            </Link>
            <button
              onClick={() => setDeleteId(r.id)}
              className="p-1.5 text-text-muted hover:text-danger hover:bg-danger-subtle rounded transition-colors"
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
    <AppShell activeNav="factory-rentals">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Factory', href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'किराया व डीजल' : 'Rental & Diesel' },
          ]}
          title={lang === 'hi' ? 'किराया, मशीनरी व डीजल रजिस्टर' : 'Rental & Diesel Register'}
          description={
            lang === 'hi'
              ? 'किराए पर ली गई मशीनरी, हाइड्रा, जनरेटर, वाहन व डीजल खर्च रजिस्टर'
              : 'Rented machinery, cranes, generators, vehicles, and diesel expenses'
          }
          rules={[
            lang === 'hi' ? 'किराए पर ली गई मशीन या वाहन का विवरण, प्रारंभ और समाप्ति तिथि दर्ज करें।' : 'Enter equipment name, start date, and end date.',
            lang === 'hi' ? 'कुल दिन और राशि सिस्टम स्वतः गणना करता है (दिन × दैनिक दर)।' : 'Total days and amount are calculated automatically (Days x Daily Rate).',
            lang === 'hi' ? 'चालान या रसीद की फोटो संलग्न करना अनिवार्य है।' : 'Attaching invoice or equipment photo is recommended.',
          ]}
          actions={
            <Button
              variant={activeTab === 'create' ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => {
                if (activeTab === 'create') {
                  handleResetForm();
                } else {
                  setActiveTab('create');
                }
              }}
              icon={activeTab === 'create' ? <Layers className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            >
              {activeTab === 'create'
                ? (lang === 'hi' ? 'किराया सूची देखें' : 'View Rental List')
                : (lang === 'hi' ? 'नया किराया / डीजल जोड़ें' : 'Add Rental / Diesel Entry')}
            </Button>
          }
        />

        {/* 4 Compact KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            title={lang === 'hi' ? 'कुल किराया प्रविष्टियां' : 'Total Rental Items'}
            value={totalRentalsCount}
            subtext={lang === 'hi' ? 'सक्रिय व पूर्व रिकॉर्ड' : 'Recorded entries'}
            icon={<Clock className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कुल उपयोग दिन' : 'Total Rental Days'}
            value={`${totalDaysAll} ${lang === 'hi' ? 'दिन' : 'Days'}`}
            subtext={lang === 'hi' ? 'कुल समयावधि' : 'Total days rented'}
            icon={<Calendar className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कुल किराया व डीजल' : 'Total Rental & Diesel'}
            value={formatCurrency(totalRentalAmountAll + totalDieselAmountAll)}
            subtext={
              totalDieselAmountAll > 0
                ? `${lang === 'hi' ? 'किराया' : 'Rental'}: ${formatCurrency(totalRentalAmountAll)} | ${lang === 'hi' ? 'डीजल' : 'Diesel'}: ${formatCurrency(totalDieselAmountAll)}`
                : (lang === 'hi' ? 'दिन × दर' : 'Days x Rate')
            }
            icon={<IndianRupee className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'औसत दैनिक किराया' : 'Average Daily Rate'}
            value={formatCurrency(avgDailyRate)}
            subtext={lang === 'hi' ? 'प्रति दिन औसत' : 'Average daily cost'}
            icon={<Sparkles className="w-4 h-4 text-text-muted" />}
          />
        </div>

        {/* Success Screen */}
        {successData && (
          <SuccessScreen
            title={lang === 'hi' ? 'किराया प्रविष्टि सफलतापूर्वक सहेजी गई!' : 'Rental Entry Saved Successfully!'}
            message={`${lang === 'hi' ? 'वस्तु' : 'Item'}: ${successData.item} | ${lang === 'hi' ? 'कुल राशि' : 'Total'}: ${successData.total}`}
            primaryButtonText={lang === 'hi' ? 'किराया रजिस्टर देखें' : 'View Rental Register'}
            primaryButtonTextHi="किराया रजिस्टर देखें"
            onPrimaryClick={handleResetForm}
            secondaryButtonText={lang === 'hi' ? 'अन्य किराया जोड़ें' : 'Add Another Rental'}
            secondaryButtonTextHi="अन्य किराया जोड़ें"
            onSecondaryClick={() => {
              setSuccessData(null);
              setItemRented('');
            }}
          />
        )}

        {/* TAB 1: CREATE RENTAL FORM */}
        {activeTab === 'create' && !successData && (
          <Card className="p-5 space-y-5">
            <h2 className="text-base font-semibold text-text-primary pb-3 border-b border-border flex items-center gap-2">
              <Plus className="w-4 h-4 text-brand" />
              {lang === 'hi' ? 'नया किराया प्रविष्टि फॉर्म' : 'New Rental Entry Form'}
            </h2>

            {errorMsg && (
              <div className="p-3 bg-danger-subtle border border-danger/30 rounded-lg text-danger text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreateRental} className="space-y-4">
              {/* Rental Category Choice */}
              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                  {lang === 'hi' ? 'किराया प्रकार चुनें *' : 'Rental Category *'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setRentalType('MACHINERY')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      rentalType === 'MACHINERY'
                        ? 'border-brand bg-brand-subtle/30 font-bold text-brand'
                        : 'border-border bg-surface text-text-secondary hover:border-brand/40'
                    }`}
                  >
                    <div className="text-sm font-semibold">{lang === 'hi' ? 'मशीनरी व उपकरण किराया' : 'Machinery & Vehicle Rental'}</div>
                    <div className="text-xs text-text-muted mt-0.5">{lang === 'hi' ? 'क्रेन, हाइड्रा, जनरेटर, जेसीबी (Time In/Out)' : 'Hydra, Crane, Generator (Time In-Out)'}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRentalType('IN_HOUSE');
                      setBillingBasis('TIMING_ONLY');
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      rentalType === 'IN_HOUSE'
                        ? 'border-brand bg-brand-subtle/30 font-bold text-brand'
                        : 'border-border bg-surface text-text-secondary hover:border-brand/40'
                    }`}
                  >
                    <div className="text-sm font-semibold">{lang === 'hi' ? 'अपनी मशीनरी (In-House)' : 'In-House Machinery'}</div>
                    <div className="text-xs text-text-muted mt-0.5">{lang === 'hi' ? 'अपना ट्रैक्टर, जेसीबी, डीजल व मरम्मत' : 'Own JCB, Tractor, Diesel & Maintenance'}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRentalType('FACTORY_SPACE')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      rentalType === 'FACTORY_SPACE'
                        ? 'border-brand bg-brand-subtle/30 font-bold text-brand'
                        : 'border-border bg-surface text-text-secondary hover:border-brand/40'
                    }`}
                  >
                    <div className="text-sm font-semibold">{lang === 'hi' ? 'फैक्ट्री शेड व स्पेस किराया' : 'Factory Space & Shed Rental'}</div>
                    <div className="text-xs text-text-muted mt-0.5">{lang === 'hi' ? 'भूमि, परिसर, गोदाम व शेड मासिक/दैनिक किराया' : 'Factory shed, warehouse, premises rental'}</div>
                  </button>
                </div>
              </div>

              {/* Billing Basis Choice (Only for Machinery) */}
              {(rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && (
                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                    {lang === 'hi' ? 'किराया / टाइमिंग आधार (Billing / Timing Basis) *' : 'Billing / Timing Basis *'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setBillingBasis('TIMING_ONLY')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        billingBasis === 'TIMING_ONLY'
                          ? 'border-brand bg-brand-subtle/30 font-bold text-brand ring-1 ring-brand'
                          : 'border-border bg-surface text-text-secondary hover:border-brand/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-sm font-semibold">
                        <Clock className="w-4 h-4 text-brand" />
                        <span>{lang === 'hi' ? 'इन-हाउस मशीनरी / टाइमिंग विवरण' : 'In-House Machinery / Timing Details'}</span>
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">
                        {lang === 'hi' ? 'बिना किराया बिलिंग (केवल Start In / Start Out स्लॉट समय लॉग)' : 'No hourly billing (Start In / Start Out slots log only)'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingBasis('HOURLY')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        billingBasis === 'HOURLY'
                          ? 'border-brand bg-brand-subtle/30 font-bold text-brand ring-1 ring-brand'
                          : 'border-border bg-surface text-text-secondary hover:border-brand/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-sm font-semibold">
                        <Timer className="w-4 h-4 text-brand" />
                        <span>{lang === 'hi' ? 'प्रति घंटा दर (Hourly Billing)' : 'Hourly Rate Billing'}</span>
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">
                        {lang === 'hi' ? 'जेसीबी, हाइड्रा, क्रेन (Start In / Start Out स्लॉट हिसाब)' : 'JCB, Hydra, Crane (Multiple Start In/Out slots)'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingBasis('DAILY')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        billingBasis === 'DAILY'
                          ? 'border-brand bg-brand-subtle/30 font-bold text-brand ring-1 ring-brand'
                          : 'border-border bg-surface text-text-secondary hover:border-brand/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-sm font-semibold">
                        <Calendar className="w-4 h-4 text-brand" />
                        <span>{lang === 'hi' ? 'प्रति दिन दर (Daily / Shift Billing)' : 'Daily Rate Billing'}</span>
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">
                        {lang === 'hi' ? 'जनरेटर, कंप्रेसर (पूरे दिन या शिफ्ट का एकमुश्त किराया)' : 'Generator, Compressor (Fixed day or shift rent)'}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SearchSelect
                  labelHi={
                    rentalType === 'FACTORY_SPACE'
                      ? 'किराए की जगह / शेड का नाम'
                      : 'मशीन / वाहन / उपकरण चुनें'
                  }
                  labelEn={
                    rentalType === 'FACTORY_SPACE'
                      ? 'Rented Space / Shed Name'
                      : 'Equipment / Machine / Vehicle Name'
                  }
                  placeholder={
                    rentalType === 'FACTORY_SPACE'
                      ? lang === 'hi' ? 'शेड या जगह चुनें/जोड़ें...' : 'Select or add shed / space...'
                      : lang === 'hi' ? 'मशीन / ट्रैक्टर / JCB चुनें...' : 'Select machine, tractor, or JCB...'
                  }
                  value={itemRented}
                  onChange={(val) => setItemRented(val)}
                  options={(() => {
                    const seen = new Map<string, string>();
                    const addM = (raw?: string | null) => {
                      const c = String(raw || '').trim();
                      if (c && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c);
                    };
                    vehicleMachines.forEach(addM);
                    rentals.forEach((r) => addM(r.itemRented));
                    customMachines.forEach(addM);
                    addM(itemRented);
                    ['JCB 3DX', 'Tractor', 'Hydra Crane', 'DG Generator', 'Pan Mixer 500L'].forEach(addM);
                    return Array.from(seen.values()).map((name) => ({
                      value: name,
                      labelEn: name,
                      labelHi: name,
                    }));
                  })()}
                  allowQuickAdd
                  quickAddLabel={lang === 'hi' ? '+ नई मशीन / वाहन जोड़ें' : '+ Add Machine / Item'}
                  onQuickAdd={(typed) => {
                    const name = (
                      typed?.trim() ||
                      window.prompt(
                        lang === 'hi' ? 'मशीन / वाहन / जगह का नाम लिखें:' : 'Enter machine / vehicle / item name:'
                      ) ||
                      ''
                    ).trim();
                    if (name) {
                      setCustomMachines((prev) =>
                        prev.some((m) => m.toLowerCase() === name.toLowerCase()) ? prev : [name, ...prev]
                      );
                      setItemRented(name);
                    }
                  }}
                />

                {(rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'TIMING_ONLY' ? (
                  <FormField label={lang === 'hi' ? 'बिलिंग मोड (In-House)' : 'Billing Mode (In-House)'}>
                    <div className="px-3 py-2 border border-border rounded-lg text-sm font-semibold bg-page text-text-secondary">
                      {lang === 'hi' ? '₹0 — अपनी मशीनरी (केवल टाइमिंग लॉग, कोई किराया नहीं)' : '₹0 — In-House Timing Only (No Rental Billing)'}
                    </div>
                  </FormField>
                ) : (rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'HOURLY' ? (
                  <FormField
                    label={lang === 'hi' ? 'प्रति घंटा किराया दर (₹/घंटा) *' : 'Rate Per Hour (₹/Hour) *'}
                  >
                    <div className="relative">
                      <input
                        type="number"
                        min="1"
                        value={ratePerHour}
                        onChange={(e) => setRatePerHour(e.target.value)}
                        placeholder="900"
                        className="w-full px-3 py-2 border border-border rounded-lg text-sm font-medium bg-surface text-text-primary focus:outline-none focus:border-brand"
                      />
                      <span className="absolute right-3 top-2 text-xs text-text-muted font-medium">
                        {lang === 'hi' ? '₹/घंटा' : '₹/hr'}
                      </span>
                    </div>
                  </FormField>
                ) : (
                  <FormField
                    label={lang === 'hi' ? 'प्रति दिन किराया दर (₹/दिन) *' : 'Rate Per Day (₹/Day) *'}
                  >
                    <div className="relative">
                      <input
                        type="number"
                        min="1"
                        value={ratePerDay}
                        onChange={(e) => setRatePerDay(e.target.value)}
                        placeholder="5000"
                        className="w-full px-3 py-2 border border-border rounded-lg text-sm font-medium bg-surface text-text-primary focus:outline-none focus:border-brand"
                      />
                      <span className="absolute right-3 top-2 text-xs text-text-muted font-medium">
                        {lang === 'hi' ? '₹/दिन' : '₹/day'}
                      </span>
                    </div>
                  </FormField>
                )}
              </div>

              {/* Direct Diesel Entry (Optional) */}
              {(rentalType === 'IN_HOUSE' || rentalType === 'MACHINERY') && (
                <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                      {lang === 'hi' ? '⛽ डीजल एंट्री (वैकल्पिक — खर्च में अपने-आप जुड़ेगा)' : '⛽ Diesel Entry (Optional — Auto-links to Daily Expense)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField label={lang === 'hi' ? 'डीजल राशि (₹)' : 'Diesel Amount (₹)'}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={dieselAmount}
                        onChange={(e) => setDieselAmount(e.target.value)}
                        placeholder={lang === 'hi' ? 'जैसे: 2000' : 'e.g. 2000'}
                        className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                      />
                    </FormField>
                    <FormField label={lang === 'hi' ? 'डीजल मात्रा (लीटर — वैकल्पिक)' : 'Diesel Litres (Optional)'}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={dieselLitres}
                        onChange={(e) => setDieselLitres(e.target.value)}
                        placeholder={lang === 'hi' ? 'जैसे: 22.5' : 'e.g. 22.5'}
                        className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                      />
                    </FormField>
                  </div>
                </div>
              )}

              {/* Hourly / In-House Timing: Multiple Start In - Start Out Slots */}
              {(rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && (billingBasis === 'HOURLY' || billingBasis === 'TIMING_ONLY') && (
                <div className="p-4 sm:p-5 rounded-2xl border-2 border-brand/25 bg-brand-subtle/10 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/70 pb-3">
                    <div>
                      <div className="text-sm font-bold text-text-primary flex items-center gap-2">
                        <Timer className="w-4 h-4 text-brand" />
                        <span>{lang === 'hi' ? 'मशीनरी कार्य राउंड लॉग (Multiple Start - Stop Sessions)' : 'Machinery Start-Stop Sessions Log'}</span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-brand text-white">
                          {sessions.length} {lang === 'hi' ? 'राउंड' : 'Rounds'}
                        </span>
                      </div>
                      <p className="text-xs text-text-muted mt-0.5">
                        {lang === 'hi'
                          ? 'टाइम (Start In / Start Out) या मीटर रीडिंग (Start / End Reading) से घंटे अपने-आप जुड़ेंगे।'
                          : 'Log either Start In / Start Out time OR Meter Readings (Start / End Reading) — hours calculate automatically.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setSlotLogMode('TIME')}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                            slotLogMode === 'TIME' ? 'bg-brand text-white' : 'text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {lang === 'hi' ? '⏱️ समय (Time)' : '⏱️ Time'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSlotLogMode('READING')}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                            slotLogMode === 'READING' ? 'bg-brand text-white' : 'text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {lang === 'hi' ? '🔢 मीटर रीडिंग (Reading)' : '🔢 Meter Reading'}
                        </button>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleAddSession}
                        icon={<Plus className="w-4 h-4 text-brand" />}
                      >
                        <span>{lang === 'hi' ? ' अगला स्लॉट जोड़ें' : ' Add Slot'}</span>
                      </Button>
                    </div>
                  </div>

                  {/* Sessions List */}
                  <div className="space-y-3">
                    {sessions.map((slot, idx) => (
                      <div
                        key={slot.id}
                        className="p-3 bg-surface rounded-xl border border-border shadow-2xs hover:border-brand/40 transition-all flex flex-col md:flex-row md:items-center gap-3"
                      >
                        <div className="flex items-center gap-2 min-w-[90px]">
                          <span className="w-6 h-6 rounded-full bg-brand/10 text-brand font-bold text-xs flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-xs text-text-primary">
                            {lang === 'hi' ? `स्लॉट ${idx + 1}` : `Slot ${idx + 1}`}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
                          {slotLogMode === 'READING' ? (
                            <>
                              <div>
                                <label className="text-[11px] font-medium text-text-muted block mb-0.5">
                                  {lang === 'hi' ? 'स्टार्ट रीडिंग (Start Reading)' : 'Start Reading'}
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  placeholder="e.g. 7802.2"
                                  value={slot.startReading || ''}
                                  onChange={(e) => handleSessionChange(slot.id, 'startReading', e.target.value)}
                                  className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-page text-text-primary outline-none focus:border-brand"
                                />
                              </div>

                              <div>
                                <label className="text-[11px] font-medium text-text-muted block mb-0.5">
                                  {lang === 'hi' ? 'एंड रीडिंग (End Reading)' : 'End Reading'}
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  placeholder="e.g. 7807.7"
                                  value={slot.endReading || ''}
                                  onChange={(e) => handleSessionChange(slot.id, 'endReading', e.target.value)}
                                  className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-page text-text-primary outline-none focus:border-brand"
                                />
                              </div>
                            </>
                          ) : (
                            <>
                              <div>
                                <label className="text-[11px] font-medium text-text-muted block mb-0.5">
                                  {lang === 'hi' ? 'स्टार्ट इन (Start In)' : 'Start In'}
                                </label>
                                <input
                                  type="time"
                                  value={slot.startTime}
                                  onChange={(e) => handleSessionChange(slot.id, 'startTime', e.target.value)}
                                  className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-page text-text-primary outline-none focus:border-brand"
                                />
                              </div>

                              <div>
                                <label className="text-[11px] font-medium text-text-muted block mb-0.5">
                                  {lang === 'hi' ? 'स्टार्ट आउट (Start Out)' : 'Start Out'}
                                </label>
                                <input
                                  type="time"
                                  value={slot.endTime}
                                  onChange={(e) => handleSessionChange(slot.id, 'endTime', e.target.value)}
                                  className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-page text-text-primary outline-none focus:border-brand"
                                />
                              </div>
                            </>
                          )}

                          <div>
                            <label className="text-[11px] font-medium text-text-muted block mb-0.5">
                              {lang === 'hi' ? 'कार्य अवधि (घंटे)' : 'Duration (Hrs)'}
                            </label>
                            <div className="relative">
                              <input
                                type="number"
                                step="0.1"
                                min="0.1"
                                value={slot.durationHours}
                                onChange={(e) =>
                                  handleSessionChange(
                                    slot.id,
                                    'durationHours',
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-bold text-brand bg-page outline-none focus:border-brand"
                              />
                              <span className="absolute right-2 top-1.5 text-[10px] text-text-muted font-mono">hrs</span>
                            </div>
                          </div>

                          <div>
                            <label className="text-[11px] font-medium text-text-muted block mb-0.5">
                              {lang === 'hi' ? 'कार्य विवरण / नोट' : 'Work Description'}
                            </label>
                            <input
                              type="text"
                              value={slot.reason}
                              onChange={(e) => handleSessionChange(slot.id, 'reason', e.target.value)}
                              placeholder={lang === 'hi' ? 'जैसे: फार्म भराई, मिट्टी लेवलिंग' : 'e.g. Loading, levelling'}
                              className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs bg-page text-text-primary outline-none focus:border-brand"
                            />
                          </div>
                        </div>

                        {sessions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSession(slot.id)}
                            className="self-end md:self-center p-1.5 text-text-muted hover:text-danger hover:bg-danger-subtle rounded-lg transition-colors"
                            title={lang === 'hi' ? 'राउंड हटाएं' : 'Remove round'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* OWNER LIVE SUMMARY CARD */}
                  <div className="mt-4 p-4 rounded-xl bg-surface border-2 border-brand/40 shadow-xs">
                    <div className="flex items-center justify-between pb-2 mb-3 border-b border-border">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-brand" />
                        <span className="font-bold text-xs uppercase tracking-wider text-text-primary">
                          {lang === 'hi' ? 'ओनर के लिए स्पष्ट हिसाब (Owner Breakdown Summary)' : 'Owner Breakdown Summary'}
                        </span>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                        {lang === 'hi' ? 'लाइव गणना (AUTO)' : 'Live AUTO Calc'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center sm:text-left mb-3">
                      <div className="p-2.5 rounded-lg bg-page border border-border">
                        <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल राउंड' : 'Total Sessions'}</div>
                        <div className="text-base font-bold text-text-primary mt-0.5">
                          {sessions.length} {lang === 'hi' ? 'बार चली' : 'Sessions'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-page border border-border">
                        <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल काम के घंटे' : 'Total Working Hours'}</div>
                        <div className="text-base font-bold text-brand mt-0.5 font-mono">
                          {totalWorkingHours} {lang === 'hi' ? 'घंटे' : 'Hrs'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-page border border-border">
                        <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'प्रति घंटा दर' : 'Hourly Rate'}</div>
                        <div className="text-base font-bold text-text-primary mt-0.5 font-mono">₹{ratePerHour || 0}/hr</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800">
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                          {lang === 'hi' ? 'कुल देय किराया' : 'Total Bill Amount'}
                        </div>
                        <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
                          {formatCurrency(calculatedHourlyAmount)}
                        </div>
                      </div>
                    </div>

                    {/* Detailed Timeline Breakdown for Owner */}
                    <div className="p-2.5 rounded-lg bg-page border border-border/80 text-xs space-y-1.5 text-text-secondary">
                      <div className="font-semibold text-text-primary text-[11px] flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-brand" />
                        <span>{lang === 'hi' ? 'राउंड-वाइज विवरण:' : 'Round-wise Breakdown:'}</span>
                      </div>
                      {sessions.map((s, i) => (
                        <div key={s.id} className="flex items-center justify-between font-mono text-[11px] border-b border-border/40 pb-1">
                          <span>
                            • <strong>{lang === 'hi' ? `राउंड ${i + 1}` : `Slot ${i + 1}`}</strong>:{' '}
                            {slotLogMode === 'READING'
                              ? `${lang === 'hi' ? 'रीडिंग' : 'Reading'} ${s.startReading || '—'} → ${s.endReading || '—'}`
                              : `${s.startTime} ${lang === 'hi' ? 'से' : 'to'} ${s.endTime}`}
                            {s.reason ? ` (${s.reason})` : ''}
                          </span>
                          <span className="font-bold text-brand">{s.durationHours} {lang === 'hi' ? 'घंटे' : 'hrs'}</span>
                        </div>
                      ))}
                      <div className="pt-1 font-bold flex justify-between text-text-primary text-xs">
                        <span>{lang === 'hi' ? 'जोड़ (कुल घंटे × दर)' : 'Total (Hours × Rate)'}: {totalWorkingHours} hrs × ₹{ratePerHour}</span>
                        <span className="text-brand font-mono text-sm">{formatCurrency(calculatedHourlyAmount)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Machinery Daily Timings (Time In, Time Out, Lunch Out, Lunch In) */}
              {(rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'DAILY' && (
                <div className="p-4 rounded-xl border border-border bg-page/60 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand" />
                    <span>{lang === 'hi' ? 'मशीनरी दैनिक कार्य समय एवं लंच विवरण' : 'Machinery Daily Time In - Out & Lunch Log'}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-xs text-text-muted block mb-1">
                        {lang === 'hi' ? 'आने का समय (Time In)' : 'Time In'}
                      </label>
                      <input
                        type="text"
                        value={timeIn}
                        onChange={(e) => setTimeIn(e.target.value)}
                        placeholder="08:00 AM"
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-surface text-text-primary outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-text-muted block mb-1">
                        {lang === 'hi' ? 'लंच जाने का समय' : 'Lunch Out Time'}
                      </label>
                      <input
                        type="text"
                        value={lunchOut}
                        onChange={(e) => setLunchOut(e.target.value)}
                        placeholder="01:00 PM"
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-surface text-text-primary outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-text-muted block mb-1">
                        {lang === 'hi' ? 'लंच वापसी समय' : 'Lunch In Time'}
                      </label>
                      <input
                        type="text"
                        value={lunchIn}
                        onChange={(e) => setLunchIn(e.target.value)}
                        placeholder="02:00 PM"
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-surface text-text-primary outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-text-muted block mb-1">
                        {lang === 'hi' ? 'जाने का समय (Time Out)' : 'Time Out'}
                      </label>
                      <input
                        type="text"
                        value={timeOut}
                        onChange={(e) => setTimeOut(e.target.value)}
                        placeholder="06:00 PM"
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-mono bg-surface text-text-primary outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  label={lang === 'hi' ? 'प्रारंभ दिनांक (From Date) *' : 'From Date *'}
                >
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField
                  label={lang === 'hi' ? 'अंतिम दिनांक (To Date) *' : 'To Date *'}
                >
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField
                  label={lang === 'hi' ? 'भुगतान प्रकार *' : 'Payment Mode *'}
                >
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  >
                    <option value="BANK">{lang === 'hi' ? 'बैंक ट्रांसफर (Bank Transfer / NEFT)' : 'Bank Transfer'}</option>
                    <option value="UPI">{lang === 'hi' ? 'UPI (Google Pay / PhonePe)' : 'UPI'}</option>
                    <option value="CASH">{lang === 'hi' ? 'नकद (Cash)' : 'Cash'}</option>
                    <option value="CREDIT">{lang === 'hi' ? 'उधार खाता (Credit Account)' : 'Credit'}</option>
                    <option value="DEBIT">{lang === 'hi' ? 'डेबिट (Debit)' : 'Debit'}</option>
                    <option value="CHEQUE">{lang === 'hi' ? 'चेक (Cheque)' : 'Cheque'}</option>
                  </select>
                </FormField>
              </div>

              {/* Calculated Auto Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-page border border-border rounded-lg">
                <div>
                  <div className="text-[11px] text-text-muted">
                    {(rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'HOURLY'
                      ? (lang === 'hi' ? 'कुल रनिंग समय' : 'Total Running Duration')
                      : (lang === 'hi' ? 'कुल उपयोग दिन' : 'Total Rental Days')}
                  </div>
                  <div className="text-sm font-semibold text-text-primary mt-0.5">
                    {(rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'TIMING_ONLY' ? (
                  <FormField label={lang === 'hi' ? 'बिलिंग मोड (In-House)' : 'Billing Mode (In-House)'}>
                    <div className="px-3 py-2 border border-border rounded-lg text-sm font-semibold bg-page text-text-secondary">
                      {lang === 'hi' ? '₹0 — अपनी मशीनरी (केवल टाइमिंग लॉग, कोई किराया नहीं)' : '₹0 — In-House Timing Only (No Rental Billing)'}
                    </div>
                  </FormField>
                ) : (rentalType === 'MACHINERY' || rentalType === 'IN_HOUSE') && billingBasis === 'HOURLY' ? (
                      <span>
                        {totalWorkingHours} {lang === 'hi' ? 'घंटे' : 'Hours'} ({sessions.length} {lang === 'hi' ? 'राउंड' : 'rounds'})
                      </span>
                    ) : (
                      <span>
                        {calculatedDays} {lang === 'hi' ? 'दिन' : 'Days'}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल किराया राशि' : 'Total Rental Amount'}</div>
                  <div className="text-sm font-semibold text-brand mt-0.5">
                    {formatCurrency(calculatedFinalAmount)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {lang === 'hi' ? 'मशीनरी या किराया चालान / बिल की फोटो' : 'Equipment or Rental Receipt Photo'}
                </label>
                <PhotoCapture
                  onPhotoCaptured={(data: PhotoCaptureData) => setPhotoData(data)}
                  labelHi={lang === 'hi' ? 'किराया रसीद फोटो खींचें' : 'Capture Rental Receipt'}
                />
              </div>

              <FormField label={lang === 'hi' ? 'टिप्पणी / विवरण (Remarks)' : 'Remarks / Note'}>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: ड्राइवर सहित या डीजल फैक्ट्री का' : 'e.g. Includes operator or diesel excluded'}
                  className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-4 border-t border-border">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('register')}
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={submitting}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                >
                  {lang === 'hi' ? 'किराया प्रविष्टि सहेजें' : 'Save Rental Entry'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* TAB 2: REGISTER */}
        {activeTab === 'register' && (
          <div className="space-y-4">
            {/* Sub-tabs: All vs Factory Space vs Machinery */}
            <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveCategoryTab('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeCategoryTab === 'ALL'
                    ? 'bg-brand text-white shadow-xs'
                    : 'bg-surface text-text-secondary hover:bg-page border border-border'
                }`}
              >
                {lang === 'hi' ? 'सभी किराया प्रविष्टियां' : 'All Rentals'} ({rentals.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveCategoryTab('MACHINERY')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeCategoryTab === 'MACHINERY'
                    ? 'bg-brand text-white shadow-xs'
                    : 'bg-surface text-text-secondary hover:bg-page border border-border'
                }`}
              >
                {lang === 'hi' ? 'मशीनरी व उपकरण किराया' : 'Machinery & Vehicle Rental'}
              </button>
              <button
                type="button"
                onClick={() => setActiveCategoryTab('IN_HOUSE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeCategoryTab === 'IN_HOUSE'
                    ? 'bg-brand text-white shadow-xs'
                    : 'bg-surface text-text-secondary hover:bg-page border border-border'
                }`}
              >
                {lang === 'hi' ? 'अपनी मशीनरी (In-House)' : 'In-House Machinery'}
              </button>
              <button
                type="button"
                onClick={() => setActiveCategoryTab('FACTORY_SPACE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeCategoryTab === 'FACTORY_SPACE'
                    ? 'bg-brand text-white shadow-xs'
                    : 'bg-surface text-text-secondary hover:bg-page border border-border'
                }`}
              >
                {lang === 'hi' ? 'फैक्ट्री शेड व स्पेस किराया' : 'Factory Space & Shed Rental'}
              </button>
              <button
                type="button"
                onClick={() => setActiveCategoryTab('DIESEL_LOGBOOK')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                  activeCategoryTab === 'DIESEL_LOGBOOK'
                    ? 'bg-brand text-white shadow-xs'
                    : 'bg-surface text-brand hover:bg-brand-subtle/30 border border-brand/30'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'डीजल व मशीन लॉगबुक' : 'Diesel & Machinery Logbook'}</span>
              </button>
            </div>

            {/* Machine Filter Dropdown + Quick Create for In-House & Diesel */}
            {(activeCategoryTab === 'IN_HOUSE' || activeCategoryTab === 'DIESEL_LOGBOOK') && (
              <div className="p-3 bg-surface border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap flex-1">
                  <select
                    value={selectedMachineFilter}
                    onChange={(e) => setSelectedMachineFilter(e.target.value)}
                    className="h-9 px-3 bg-page border border-border rounded-lg text-xs font-medium text-text-primary focus:outline-none focus:border-brand min-w-[220px]"
                  >
                    <option value="">
                      {lang === 'hi' ? '— सभी अपनी मशीनरी / वाहन —' : '— All In-House Machinery / Vehicles —'}
                    </option>
                    {Array.from(
                      new Set([
                        ...vehicleMachines,
                        ...rentals.map((r) => (r.itemRented || '').trim()).filter(Boolean),
                      ])
                    ).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  {selectedMachineFilter && (
                    <button
                      type="button"
                      onClick={() => setSelectedMachineFilter('')}
                      className="text-xs text-brand font-semibold hover:underline cursor-pointer"
                    >
                      {lang === 'hi' ? 'फ़िल्टर हटाएं' : 'Clear'}
                    </button>
                  )}
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={() => {
                    setRentalType('IN_HOUSE');
                    setBillingBasis('TIMING_ONLY');
                    if (selectedMachineFilter) setItemRented(selectedMachineFilter);
                    setActiveTab('create');
                  }}
                >
                  <span>
                    {lang === 'hi' ? 'अपनी मशीन / डीजल एंट्री जोड़ें' : 'Add In-House / Diesel Entry'}
                  </span>
                </Button>
              </div>
            )}

            {/* Bank Statement Filter */}
            <BankStatementFilter
              defaultPeriod="ALL"
              onFilterChange={(f) => {
                setStatementPeriod(f.period);
                setDateRange({ fromDate: f.fromDate, toDate: f.toDate });
                setSearchQuery(f.search);
                if (f.paymentMode) setPaymentModeFilter(f.paymentMode);
              }}
              totalRecordsCount={filteredRentals.length}
              searchPlaceholder="Search records across all columns (date, item, rate, duration, amount, mode)..."
              searchPlaceholderHi="सभी कॉलम से रिकॉर्ड खोजें (दिनांक, वस्तु, दर, अवधि, राशि, मोड)..."
            />

            <DataTable
              columns={columns}
              data={filteredRentals}
              searchPlaceholder={
                lang === 'hi'
                  ? 'रिकॉर्ड खोजें (दिनांक, वस्तु, दर, अवधि, राशि, भुगतान प्रकार)...'
                  : 'Search records (date, item, rate, duration, amount, mode)...'
              }
              exportFileName="Moldins_ERP_Factory_Rentals"
              isLoading={loading}
            />

            {filteredRentals.length > 0 && (() => {
              const filteredRentalAmt = filteredRentals.reduce(
                (sum, r) => sum + Number(r.totalAmount || 0),
                0
              );
              const filteredDieselAmt = filteredRentals.reduce(
                (sum, r) => sum + ((r as any).isDieselLog ? Number((r as any).dieselAmount || 0) : 0),
                0
              );
              const filteredDieselAllAmt = filteredRentals.reduce(
                (sum, r) => sum + Number((r as any).dieselAmount || 0),
                0
              );
              const grandTotal = filteredRentalAmt + filteredDieselAmt;
              return (
                <div className="mt-3 p-4 rounded-xl border border-border bg-surface shadow-2xs flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs font-semibold text-text-secondary">
                    {lang === 'hi'
                      ? `फ़िल्टर किए गए कुल रिकॉर्ड: ${filteredRentals.length}`
                      : `Filtered Total (${filteredRentals.length} records)`}
                  </div>
                  <div className="flex flex-wrap items-center gap-5 text-xs">
                    {filteredRentalAmt > 0 && (
                      <div>
                        <span className="text-text-muted mr-1.5">{lang === 'hi' ? 'किराया:' : 'Rental:'}</span>
                        <strong className="font-mono text-sm text-text-primary">{formatCurrency(filteredRentalAmt)}</strong>
                      </div>
                    )}
                    {filteredDieselAllAmt > 0 && (
                      <div>
                        <span className="text-text-muted mr-1.5">{lang === 'hi' ? 'डीजल कुल:' : 'Diesel Total:'}</span>
                        <strong className="font-mono text-sm text-amber-700 dark:text-amber-400">{formatCurrency(filteredDieselAllAmt)}</strong>
                      </div>
                    )}
                    <div className="pl-3 border-l border-border">
                      <span className="text-text-muted mr-1.5">{lang === 'hi' ? 'महायोग (Total):' : 'Grand Total:'}</span>
                      <strong className="font-mono text-base font-extrabold text-brand">{formatCurrency(grandTotal)}</strong>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}



        <ImageViewerModal
          isOpen={!!imageViewTarget}
          onClose={() => setImageViewTarget(null)}
          imageUrl={imageViewTarget?.photoUrl}
          title={imageViewTarget?.itemRented || 'Rental Photo'}
          canEdit
          uploadCategory="FACTORY_RENTAL"
          onImageUpdated={async (newUrl) => {
            if (!imageViewTarget) return;
            const res = await fetch(`/api/rentals/${imageViewTarget.id}`, {
              method: 'PUT',
              headers: getAuthHeaders(),
              credentials: 'include',
              body: JSON.stringify({ photoUrl: newUrl }),
            });
            const json = await res.json();
            if (!res.ok || !json?.success) {
              throw new Error(json?.error || json?.message || 'Failed to save rental photo.');
            }
            setRentals((prev) =>
              prev.map((item) => (item.id === imageViewTarget.id ? { ...item, photoUrl: newUrl } : item))
            );
            setImageViewTarget((prev) => (prev ? { ...prev, photoUrl: newUrl } : null));
            toast.success('Photo updated.');
          }}
        />

        {/* Confirm Delete Dialog */}
        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDelete}
          title={lang === 'hi' ? 'किराया रिकॉर्ड हटाएं' : 'Delete Rental Entry'}
          message={
            lang === 'hi'
              ? 'क्या आप निश्चित रूप से इस किराया प्रविष्टि को हटाना चाहते हैं?'
              : 'Are you sure you want to delete this rental record?'
          }
          confirmLabel={lang === 'hi' ? 'हटाएं' : 'Delete'}
          cancelLabel={lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          isDanger
        />
      </div>
    </AppShell>
  );
}
