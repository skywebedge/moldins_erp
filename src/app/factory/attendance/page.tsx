'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/layout/PageHeader';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import {
  BankStatementFilter,
  StatementPeriod,
  PaymentModeFilter,
} from '../../../components/ui/BankStatementFilter';
import { formatCurrency, formatDate } from '../../../lib/formatters';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/LanguageContext';
import {
  Users,
  Plus,
  Edit,
  Trash2,
  AlertCircle,
  RefreshCw,
  Layers,
  Sparkles,
  Calendar,
  IndianRupee,
  UserCheck,
  UserX,
  Clock,
  UserPlus,
  CheckCircle2,
} from 'lucide-react';

interface Staff {
  id: string;
  name: string;
  phone: string | null;
  role: string;
  salaryType?: string;
  dailyRate: string | number;
  monthlySalary?: string | number;
}

interface AttendanceRecord {
  id: string;
  staffId: string;
  staff: Staff;
  date: string;
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY';
  inTime: string | null;
  outTime: string | null;
  dailyRate: string | number;
  payableAmount: string | number;
  paidAmount: string | number;
  expensePaidAmount?: number;
  paymentMode: 'CASH' | 'BANK' | 'UPI' | 'CREDIT';
}

function parseOutTimeMeta(rawOutTime: string | null | undefined) {
  const raw = String(rawOutTime || '').trim();
  if (!raw) return { outTime: '06:00 PM', lunch: '', overtime: '' };
  const parts = raw.split('|').map((p) => p.trim());
  const outTime = parts[0] || '06:00 PM';
  let lunch = '';
  let overtime = '';
  for (const part of parts.slice(1)) {
    if (part.startsWith('L:')) lunch = part.slice(2).trim();
    else if (part.startsWith('OT:')) overtime = part.slice(3).trim();
  }
  return { outTime, lunch, overtime };
}

function packOutTimeMeta(outTime: string, lunchOut: string, lunchIn: string, overtimeHours: string) {
  const base = (outTime || '').trim() || '-';
  if (base === '-') return '-';
  const extras: string[] = [];
  if (lunchOut && lunchOut !== '-' && lunchIn && lunchIn !== '-') {
    extras.push(`L:${lunchOut.trim()}-${lunchIn.trim()}`);
  }
  const otNum = parseFloat(overtimeHours || '0');
  if (otNum > 0) {
    extras.push(`OT:${otNum}h`);
  }
  return extras.length > 0 ? `${base} | ${extras.join(' | ')}` : base;
}

function parseTimeMinutes(str: string): number | null {
  const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ampm = m[3]?.toUpperCase();
  if (ampm === 'PM' && hh < 12) hh += 12;
  if (ampm === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

function computeWorkedHours(
  inTime: string,
  outTime: string,
  lunchOut?: string,
  lunchIn?: string,
  otHours?: string
): number | null {
  const start = parseTimeMinutes(inTime);
  const end = parseTimeMinutes(outTime);
  if (start === null || end === null || end <= start) return null;
  let mins = end - start;
  const lStart = lunchOut ? parseTimeMinutes(lunchOut) : null;
  const lEnd = lunchIn ? parseTimeMinutes(lunchIn) : null;
  if (lStart !== null && lEnd !== null && lEnd > lStart) {
    mins = Math.max(0, mins - (lEnd - lStart));
  }
  const ot = parseFloat(String(otHours || '0').replace(/[^0-9.]/g, '')) || 0;
  return Math.round(((mins / 60) + ot) * 10) / 10;
}

export default function AttendancePage() {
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

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'register' | 'staff' | 'mark'>('register');
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Daily Roster State for Bulk Attendance
  const [rosterEntries, setRosterEntries] = useState<
    Array<{
      staffId: string;
      name: string;
      role: string;
      status: 'PRESENT' | 'HALF_DAY' | 'ABSENT';
      dailyRate: string;
      inTime: string;
      outTime: string;
      lunchOut: string;
      lunchIn: string;
      overtimeHours: string;
      paidAmount: string;
      paymentMode: 'CASH' | 'BANK' | 'UPI' | 'CREDIT' | 'DEBIT';
    }>
  >([]);

  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Bank Statement Filter States
  const [statementPeriod, setStatementPeriod] = useState<StatementPeriod>('ALL');
  const [dateRange, setDateRange] = useState<{ fromDate?: string; toDate?: string }>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [paymentModeFilter, setPaymentModeFilter] = useState<PaymentModeFilter>('ALL');

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (paymentModeFilter !== 'ALL') {
        if (paymentModeFilter === 'CASH' && r.paymentMode !== 'CASH') return false;
        if (paymentModeFilter === 'BANK' && r.paymentMode !== 'BANK') return false;
        if (paymentModeFilter === 'UPI' && r.paymentMode !== 'BANK') return false;
      }
      if (dateRange.fromDate) {
        const d = (r.date || '').split('T')[0];
        if (d < dateRange.fromDate) return false;
      }
      if (dateRange.toDate) {
        const d = (r.date || '').split('T')[0];
        if (d > dateRange.toDate) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const sName = (r.staff?.name || '').toLowerCase();
        const role = (r.staff?.role || '').toLowerCase();
        const dateIso = (r.date || '').toLowerCase();
        const dateFormatted = formatDate(r.date).toLowerCase();
        const statusRaw = (r.status || '').toLowerCase();
        const statusText = (
          r.status === 'PRESENT'
            ? 'present full day उपस्थित पूरा दिन p'
            : r.status === 'HALF_DAY'
            ? 'half day हाफ डे आधा दिन h'
            : 'absent अनुपस्थित a'
        ).toLowerCase();
        const rate = String(r.dailyRate || '').toLowerCase();
        const payable = String(r.payableAmount || '').toLowerCase();
        const paid = String(r.paidAmount || '').toLowerCase();
        const timings = `${r.inTime || '09:00 AM'} - ${r.outTime || '06:00 PM'}`.toLowerCase();
        const mode = (r.paymentMode || '').toLowerCase();
        const modeText = mode === 'cash' ? 'cash नकद' : 'bank बैंक';

        const match =
          sName.includes(q) ||
          role.includes(q) ||
          dateIso.includes(q) ||
          dateFormatted.includes(q) ||
          statusRaw.includes(q) ||
          statusText.includes(q) ||
          rate.includes(q) ||
          payable.includes(q) ||
          paid.includes(q) ||
          timings.includes(q) ||
          mode.includes(q) ||
          modeText.includes(q);

        if (!match) return false;
      }
      return true;
    });
  }, [records, paymentModeFilter, dateRange, searchQuery]);


  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = getAuthHeaders();
      const [attRes, staffRes] = await Promise.all([
        fetch('/api/attendance?limit=200', { headers, credentials: 'include', cache: 'no-store' }),
        fetch('/api/attendance/staff?limit=500', { headers, credentials: 'include', cache: 'no-store' }),
      ]);

      const [attData, sData] = await Promise.all([attRes.json(), staffRes.json()]);

      if (attData.success) setRecords(attData.data || []);
      if (sData.success) {
        const staff = sData.data || [];
        setStaffList(staff);

        setRosterEntries(
          staff.map((s: Staff) => {
            const dr = Number(s.dailyRate || 0);
            const ms = Number(s.monthlySalary || 0);
            const resolvedRate =
              dr > 0 ? String(dr) : s.salaryType === 'MONTHLY' && ms > 0 ? String(Math.round(ms / 30)) : '0';
            return {
              staffId: s.id,
              name: s.name,
              role: s.role,
              status: 'PRESENT',
              dailyRate: resolvedRate,
              inTime: '08:30 AM',
              outTime: '06:00 PM',
              lunchOut: '01:00 PM',
              lunchIn: '02:00 PM',
              overtimeHours: '0',
              paidAmount: '0',
              paymentMode: 'CASH',
            };
          })
        );
      }
    } catch (err: any) {
      setErrorMsg(langRef.current === 'hi' ? 'हाजिरी डेटा लोड करने में असमर्थ' : 'Failed to load attendance data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const updateStaffStatus = (
    staffId: string,
    newStatus: 'PRESENT' | 'HALF_DAY' | 'ABSENT'
  ) => {
    setRosterEntries((prev) =>
      prev.map((entry) => {
        if (entry.staffId === staffId) {
          const outTime =
            newStatus === 'HALF_DAY'
              ? '01:30 PM'
              : newStatus === 'ABSENT'
              ? '-'
              : '06:00 PM';
          const inTime = newStatus === 'ABSENT' ? '-' : '08:30 AM';
          const lunchOut = newStatus === 'PRESENT' ? '01:00 PM' : '-';
          const lunchIn = newStatus === 'PRESENT' ? '02:00 PM' : '-';
          const overtimeHours = newStatus === 'ABSENT' ? '0' : entry.overtimeHours;
          return { ...entry, status: newStatus, inTime, outTime, lunchOut, lunchIn, overtimeHours };
        }
        return entry;
      })
    );
  };

  const updateStaffField = (staffId: string, field: string, val: string) => {
    setRosterEntries((prev) =>
      prev.map((entry) => (entry.staffId === staffId ? { ...entry, [field]: val } : entry))
    );
  };

  const totalPayableRoster = useMemo(() => {
    return rosterEntries.reduce((sum, item) => {
      const rate = parseFloat(item.dailyRate) || 0;
      let multiplier = 0;
      if (item.status === 'PRESENT') multiplier = 1.0;
      else if (item.status === 'HALF_DAY') multiplier = 0.5;
      return sum + multiplier * rate;
    }, 0);
  }, [rosterEntries]);

  const presentCountRoster = useMemo(() => {
    return rosterEntries.filter((e) => e.status === 'PRESENT').length;
  }, [rosterEntries]);

  const halfDayCountRoster = useMemo(() => {
    return rosterEntries.filter((e) => e.status === 'HALF_DAY').length;
  }, [rosterEntries]);

  const absentCountRoster = useMemo(() => {
    return rosterEntries.filter((e) => e.status === 'ABSENT').length;
  }, [rosterEntries]);

  const totalPaidRoster = useMemo(() => {
    return rosterEntries.reduce((sum, it) => sum + (parseFloat(it.paidAmount) || 0), 0);
  }, [rosterEntries]);

  const handleSaveBulkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        date: selectedDate,
        entries: rosterEntries.map((entry) => ({
          staffId: entry.staffId,
          status: entry.status,
          inTime: entry.inTime,
          outTime: packOutTimeMeta(entry.outTime, entry.lunchOut, entry.lunchIn, entry.overtimeHours),
          dailyRate: parseFloat(entry.dailyRate) || 0,
          paidAmount: parseFloat(entry.paidAmount) || 0,
          paymentMode: entry.paymentMode,
        })),
      };

      const res = await fetch('/api/attendance/bulk', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.error || (lang === 'hi' ? 'हाजिरी सहेजने में विफल' : 'Failed to save attendance'));
      }

      setSuccessMsg(
        lang === 'hi'
          ? `${formatDate(selectedDate)} की हाजिरी सफलतापूर्वक दर्ज की गई!`
          : `Attendance for ${formatDate(selectedDate)} recorded successfully!`
      );
      fetchData();
      setActiveTab('register');
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'hi' ? 'त्रुटि हुई' : 'An error occurred'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const targetId = deleteId;
    const prevRecords = [...records];

    // Instant optimistic removal
    setRecords((prev) => prev.filter((r) => r.id !== targetId));
    setDeleteId(null);

    toast.success('Attendance record deleted successfully', 'Deleted');

    try {
      const res = await fetch(`/api/attendance/${targetId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) {
        setRecords(prevRecords);
        toast.error('Failed to delete attendance record', 'Error');
      }
    } catch (err: any) {
      setRecords(prevRecords);
      toast.error('Server error deleting attendance', 'Error');
    }
  };

  const totalStaffCount = staffList.length;
  const todayRecords = records.filter(
    (r) => r.date.split('T')[0] === new Date().toISOString().split('T')[0]
  );
  const presentToday = todayRecords.filter((r) => r.status === 'PRESENT').length;
  const totalPayableToday = todayRecords.reduce(
    (sum, r) => sum + Number(r.payableAmount || 0),
    0
  );
  const totalPaidToday = todayRecords.reduce(
    (sum, r) => sum + Number(r.paidAmount || 0),
    0
  );

  const columns: Column<AttendanceRecord>[] = useMemo(
    () => [
      {
        id: 'date',
        header: lang === 'hi' ? 'दिनांक' : 'Date',
        headerEn: 'Date',
        headerHi: 'दिनांक',
        accessorKey: 'date',
        exportValue: (r) => formatDate(r.date),
        accessor: (r) => (
          <span className="font-medium text-text-primary text-xs">
            {formatDate(r.date)}
          </span>
        ),
      },
      {
        id: 'staff',
        header: lang === 'hi' ? 'कर्मचारी नाम व पद' : 'Staff Name & Role',
        headerEn: 'Staff Name & Role',
        headerHi: 'कर्मचारी नाम व पद',
        exportValue: (r) => `${r.staff?.name || ''}${r.staff?.role ? ` (${r.staff.role})` : ''}`,
        accessor: (r) => (
          <div>
            <div className="font-medium text-text-primary text-sm">{r.staff?.name}</div>
            <div className="text-xs text-text-muted">{r.staff?.role}</div>
          </div>
        ),
      },
      {
        id: 'status',
        header: lang === 'hi' ? 'उपस्थिति स्थिति' : 'Attendance Status',
        headerEn: 'Attendance Status',
        headerHi: 'उपस्थिति स्थिति',
        accessorKey: 'status',
        exportValue: (r) => {
          if (r.status === 'PRESENT') return lang === 'hi' ? 'उपस्थित (पूरा दिन)' : 'Present (Full Day)';
          if (r.status === 'HALF_DAY') return lang === 'hi' ? 'आधा दिन (हाफ डे)' : 'Half Day';
          return lang === 'hi' ? 'अनुपस्थित' : 'Absent';
        },
        accessor: (r) => {
          if (r.status === 'PRESENT') {
            return (
              <Badge variant="success">
                <UserCheck className="w-3 h-3 mr-1" />
                {lang === 'hi' ? 'उपस्थित (पूरा दिन)' : 'Present (Full Day)'}
              </Badge>
            );
          }
          if (r.status === 'HALF_DAY') {
            return (
              <Badge variant="warning">
                <Clock className="w-3 h-3 mr-1" />
                {lang === 'hi' ? 'आधा दिन (हाफ डे)' : 'Half Day'}
              </Badge>
            );
          }
          return (
            <Badge variant="danger">
              <UserX className="w-3 h-3 mr-1" />
              {lang === 'hi' ? 'अनुपस्थित' : 'Absent'}
            </Badge>
          );
        },
      },
      {
        id: 'dailyRate',
        header: lang === 'hi' ? 'दैनिक दर' : 'Daily Rate',
        headerEn: 'Daily Rate (₹)',
        headerHi: 'दैनिक दर (₹)',
        accessorKey: 'dailyRate',
        exportValue: (r) => Number(r.dailyRate || 0),
        accessor: (r) => (
          <span className="font-mono text-xs text-text-secondary">
            {formatCurrency(r.dailyRate)}
          </span>
        ),
      },
      {
        id: 'payableAmount',
        header: lang === 'hi' ? 'देय मजदूरी' : 'Payable Amount',
        headerEn: 'Payable Amount (₹)',
        headerHi: 'देय मजदूरी (₹)',
        accessorKey: 'payableAmount',
        exportValue: (r) => Number(r.payableAmount || 0),
        accessor: (r) => (
          <span className="font-medium text-text-primary text-xs">
            {formatCurrency(r.payableAmount)}
          </span>
        ),
      },
      {
        id: 'paidAmount',
        header: lang === 'hi' ? 'भुगतान राशि' : 'Paid Amount',
        headerEn: 'Paid Amount (₹)',
        headerHi: 'भुगतान राशि (₹)',
        accessorKey: 'paidAmount',
        exportValue: (r) => Number(r.paidAmount || 0),
        accessor: (r) => (
          <div>
            <span className="font-medium text-success text-xs">
              {formatCurrency(r.paidAmount)}
            </span>
            {Number(r.expensePaidAmount || 0) > 0 && (
              <div className="text-[10px] text-text-muted">
                +{formatCurrency(r.expensePaidAmount || 0)} {lang === 'hi' ? 'खर्च शीट' : 'Expense'}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'timings',
        header: lang === 'hi' ? 'कार्य समय / लंच / OT' : 'Timings, Lunch & OT',
        headerEn: 'Timings, Lunch & OT',
        headerHi: 'कार्य समय / लंच / OT',
        exportValue: (r) => {
          const meta = parseOutTimeMeta(r.outTime);
          return `${r.inTime || '08:30 AM'} - ${meta.outTime}${meta.lunch ? ` | Lunch: ${meta.lunch}` : ''}${meta.overtime ? ` | OT: ${meta.overtime}` : ''}`;
        },
        accessor: (r) => {
          const meta = parseOutTimeMeta(r.outTime);
          const [lOut, lIn] = meta.lunch ? meta.lunch.split('-').map((s) => s.trim()) : ['', ''];
          const hrs = r.status === 'ABSENT' ? 0 : computeWorkedHours(r.inTime || '08:30 AM', meta.outTime, lOut, lIn, meta.overtime);
          return (
            <div className="text-xs space-y-0.5">
              <div className="font-mono text-text-primary text-[11px]">
                {r.inTime || '08:30 AM'} – {meta.outTime}
              </div>
              {meta.lunch && (
                <div className="text-[10px] text-text-muted font-mono">
                  {lang === 'hi' ? 'लंच:' : 'Lunch:'} {meta.lunch}
                </div>
              )}
              <div className="flex items-center gap-1 flex-wrap">
                {hrs !== null && hrs > 0 && (
                  <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold text-[10px]">
                    {hrs} hrs
                  </span>
                )}
                {meta.overtime && (
                  <span className="inline-block px-1.5 py-0.5 rounded bg-brand-subtle text-brand font-semibold text-[10px]">
                    OT: {meta.overtime}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'paymentMode',
        header: lang === 'hi' ? 'भुगतान मोड' : 'Payment Mode',
        headerEn: 'Payment Mode',
        headerHi: 'भुगतान मोड',
        accessorKey: 'paymentMode',
        exportValue: (r) => r.paymentMode || 'CASH',
        accessor: (r) => {
          const m = String(r.paymentMode || 'CASH').toUpperCase();
          return (
            <Badge variant={m === 'CREDIT' ? 'danger' : 'success'}>
              {m === 'CREDIT' ? (lang === 'hi' ? 'उधार (Credit)' : 'Credit') : m}
            </Badge>
          );
        },
      },
      {
        id: 'actions',
        header: lang === 'hi' ? 'कार्य' : 'Actions',
        accessor: (r) => (
          <div className="flex items-center justify-end gap-1">
            <Link href={`/factory/attendance/edit/${r.id}`}>
              <Button
                variant="ghost"
                size="sm"
                title={lang === 'hi' ? 'संशोधित करें' : 'Edit'}
              >
                <Edit className="w-4 h-4 text-text-secondary hover:text-brand" />
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteId(r.id)}
              title={lang === 'hi' ? 'हटाएं' : 'Delete'}
            >
              <Trash2 className="w-4 h-4 text-danger" />
            </Button>
          </div>
        ),
      },
    ],
    [lang]
  );

  const staffColumns: Column<Staff>[] = useMemo(
    () => [
      {
        id: 'name',
        header: lang === 'hi' ? 'कर्मचारी नाम' : 'Staff Name',
        accessor: (s) => (
          <div className="font-medium text-text-primary">{s.name}</div>
        ),
        sortable: true,
      },
      {
        id: 'role',
        header: lang === 'hi' ? 'पद / भूमिका' : 'Role',
        accessor: (s) => <Badge variant="neutral">{s.role || 'Staff'}</Badge>,
        sortable: true,
      },
      {
        id: 'phone',
        header: lang === 'hi' ? 'मोबाइल नंबर' : 'Phone',
        accessor: (s) => (
          <span className="text-xs text-text-secondary tabular-nums">
            {s.phone || '—'}
          </span>
        ),
      },
      {
        id: 'salaryType',
        header: lang === 'hi' ? 'वेतन प्रकार' : 'Salary Type',
        accessor: (s) => (
          <Badge variant={s.salaryType === 'MONTHLY' ? 'info' : 'neutral'}>
            {s.salaryType === 'MONTHLY'
              ? lang === 'hi' ? 'मासिक' : 'Monthly'
              : lang === 'hi' ? 'दैनिक' : 'Daily'}
          </Badge>
        ),
      },
      {
        id: 'rate',
        header: lang === 'hi' ? 'दर / वेतन' : 'Rate / Salary',
        align: 'right',
        accessor: (s) => {
          const val =
            s.salaryType === 'MONTHLY'
              ? Number(s.monthlySalary || 0)
              : Number(s.dailyRate || 0);
          return (
            <span className="font-semibold text-text-primary tabular-nums">
              {val > 0 ? formatCurrency(val) : '—'}
            </span>
          );
        },
      },
      {
        id: 'status',
        header: lang === 'hi' ? 'स्थिति' : 'Status',
        accessor: () => (
          <Badge variant="success">{lang === 'hi' ? 'सक्रिय' : 'Active'}</Badge>
        ),
      },
    ],
    [lang]
  );

  return (
    <AppShell activeNav="factory-attendance">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Factory', href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'हाजिरी व पेरोल' : 'Attendance & Wages' },
          ]}
          title={lang === 'hi' ? 'स्टाफ व लेबर हाजिरी' : 'Staff Attendance & Wages'}
          description={
            lang === 'hi'
              ? 'दैनिक उपस्थिति, कार्य के घंटे, दैनिक वेतन दर व भुगतान रजिस्टर'
              : 'Daily worker attendance, daily wages, and labour payments'
          }
          rules={[
            lang === 'hi' ? 'प्रत्येक कर्मचारी के लिए P (उपस्थित), H (हाफ डे) या A (अनुपस्थित) चुनें।' : 'Mark P (Present), H (Half Day), or A (Absent) for each staff member.',
            lang === 'hi' ? 'हाफ डे उपस्थिति पर 50% दैनिक दर स्वतः देय गणना की जाती है।' : 'Half-day attendance calculates 50% of the daily rate automatically.',
            lang === 'hi' ? 'नकद या बैंक भुगतान तुरंत दैनिक रजिस्टर में दर्ज करें।' : 'Record cash or bank payments directly in the register.',
          ]}
          actions={
            <div className="flex items-center gap-2">
              <Link href="/factory/attendance/add">
                <Button variant="secondary" size="sm" icon={<UserPlus className="w-4 h-4 text-brand" />}>
                  {lang === 'hi' ? 'नया कर्मचारी' : 'Add Staff'}
                </Button>
              </Link>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setActiveTab(activeTab === 'register' ? 'mark' : 'register')}
                icon={activeTab === 'mark' ? <Layers className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              >
                {activeTab === 'mark'
                  ? (lang === 'hi' ? 'रजिस्टर देखें' : 'View Register')
                  : (lang === 'hi' ? 'आज की हाजिरी लगाएं' : "Mark Today's Attendance")}
              </Button>
            </div>
          }
        />

        {/* Success Alert */}
        {successMsg && (
          <div className="p-3 bg-success-subtle border border-success/30 rounded-lg flex items-center justify-between text-success text-sm">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>{successMsg}</span>
            </div>
            <button
              onClick={() => setSuccessMsg(null)}
              className="text-xs font-semibold underline"
            >
              {lang === 'hi' ? 'बंद करें' : 'Close'}
            </button>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 bg-danger-subtle border border-danger/30 rounded-lg flex items-center justify-between text-danger text-sm">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4" />
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={() => setErrorMsg('')}
              className="text-xs font-semibold underline"
            >
              {lang === 'hi' ? 'बंद करें' : 'Close'}
            </button>
          </div>
        )}

        {/* 4 Compact KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            title={lang === 'hi' ? 'कुल कर्मचारी' : 'Total Staff'}
            value={totalStaffCount}
            subtext={lang === 'hi' ? 'सक्रिय लेबर व स्टाफ' : 'All active workers'}
            icon={<Users className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'आज उपस्थित' : 'Present Today'}
            value={presentToday}
            subtext={lang === 'hi' ? 'पूर्ण कार्य दिवस' : 'Workers present today'}
            icon={<UserCheck className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'आज की देय मजदूरी' : 'Wages Due Today'}
            value={formatCurrency(totalPayableToday)}
            subtext={lang === 'hi' ? 'उपस्थिति × दर' : 'Present × daily rate'}
            icon={<Sparkles className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'आज नकद/बैंक भुगतान' : 'Paid Today'}
            value={formatCurrency(totalPaidToday)}
            subtext={lang === 'hi' ? 'वितरित राशि' : 'Cash or bank paid today'}
            icon={<IndianRupee className="w-4 h-4 text-text-muted" />}
          />
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'register'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>
              {lang === 'hi'
                ? `हाजिरी रजिस्टर (${filteredRecords.length})`
                : `Attendance Register (${filteredRecords.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'staff'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              {lang === 'hi'
                ? `स्टाफ सूची (${staffList.length})`
                : `Staff Roster (${staffList.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mark')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'mark'
                ? 'bg-brand text-white shadow-xs'
                : 'bg-surface text-text-secondary hover:bg-page border border-border'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'आज की हाजिरी लगाएं' : "Mark Today's Attendance"}</span>
          </button>
        </div>

        {/* TAB 1: MARK DAILY ATTENDANCE (BULK ROSTER) */}
        {activeTab === 'mark' && (
          <Card className="p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-brand" />
                  {lang === 'hi' ? 'दैनिक हाजिरी रोस्टर' : 'Daily Attendance Roster'}
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  {lang === 'hi'
                    ? 'सभी कर्मचारियों की हाजिरी (P / H / A) और मजदूरी एक साथ दर्ज करें'
                    : 'Mark attendance (P / H / A) and daily wages for all staff in one click'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-text-secondary">
                  {lang === 'hi' ? 'दिनांक:' : 'Date:'}
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-border text-xs font-medium bg-surface text-text-primary focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <form onSubmit={handleSaveBulkAttendance} className="space-y-5">
              <div className="p-3 rounded-lg bg-brand-subtle/20 border border-brand/30 text-xs text-text-secondary">
                {lang === 'hi'
                  ? '💡 टिप: प्रत्येक कर्मचारी के लिए [P] Present / [H] Half Day / [A] Absent चुनें। दैनिक दर (Rate) वैकल्पिक है — मासिक स्टाफ के लिए ₹0 रख सकते हैं या दैनिक दर भर सकते हैं। अंत में नीचे "हाजिरी सहेजें (Save Attendance)" दबाएँ।'
                  : '💡 Tip: Choose [P] Present / [H] Half Day / [A] Absent for each staff member. Daily Rate is optional (leave ₹0 for monthly salaried staff, or enter rate to save as their default). Click "Save Attendance" below to update.'}
              </div>
              <div className="overflow-x-auto border border-border rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-page text-text-secondary uppercase font-semibold text-[11px] tracking-wide border-b border-border">
                      <th className="p-3">{lang === 'hi' ? 'कर्मचारी नाम' : 'Staff Name'}</th>
                      <th className="p-3 text-center">{lang === 'hi' ? 'उपस्थिति' : 'Status'}</th>
                      <th className="p-3 text-center">{lang === 'hi' ? 'इन / आउट टाइम' : 'In / Out Time'}</th>
                      <th className="p-3 text-center">{lang === 'hi' ? 'लंच (आउट - इन)' : 'Lunch (Out - In)'}</th>
                      <th className="p-3 text-center">{lang === 'hi' ? 'OT (घंटे)' : 'OT (Hrs)'}</th>
                      <th className="p-3 text-right">{lang === 'hi' ? 'दैनिक दर (₹)' : 'Daily Rate (₹)'}</th>
                      <th className="p-3 text-right">{lang === 'hi' ? 'देय राशि (₹)' : 'Payable (₹)'}</th>
                      <th className="p-3 text-right">{lang === 'hi' ? 'आज भुगतान (₹)' : 'Paid (₹)'}</th>
                      <th className="p-3 text-center">{lang === 'hi' ? 'मोड' : 'Mode'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rosterEntries.map((row) => {
                      const rate = parseFloat(row.dailyRate) || 0;
                      const payable =
                        row.status === 'PRESENT'
                          ? rate
                          : row.status === 'HALF_DAY'
                          ? rate * 0.5
                          : 0;

                      return (
                        <tr key={row.staffId} className="hover:bg-page/50">
                          <td className="p-3">
                            <div className="font-medium text-text-primary text-sm">{row.name}</div>
                            <div className="text-text-muted text-xs">{row.role}</div>
                          </td>

                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateStaffStatus(row.staffId, 'PRESENT')}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                                  row.status === 'PRESENT'
                                    ? 'bg-success text-white'
                                    : 'bg-page text-text-secondary hover:bg-border'
                                }`}
                              >
                                [P] {lang === 'hi' ? 'उपस्थित' : 'Present'}
                              </button>
                              <button
                                type="button"
                                onClick={() => updateStaffStatus(row.staffId, 'HALF_DAY')}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                                  row.status === 'HALF_DAY'
                                    ? 'bg-warning text-white'
                                    : 'bg-page text-text-secondary hover:bg-border'
                                }`}
                              >
                                [H] {lang === 'hi' ? 'हाफ डे' : 'Half Day'}
                              </button>
                              <button
                                type="button"
                                onClick={() => updateStaffStatus(row.staffId, 'ABSENT')}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                                  row.status === 'ABSENT'
                                    ? 'bg-danger text-white'
                                    : 'bg-page text-text-secondary hover:bg-border'
                                }`}
                              >
                                [A] {lang === 'hi' ? 'अनुपस्थित' : 'Absent'}
                              </button>
                            </div>
                          </td>

                          <td className="p-2 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <input
                                type="text"
                                value={row.inTime}
                                onChange={(e) => updateStaffField(row.staffId, 'inTime', e.target.value)}
                                placeholder="08:30 AM"
                                className="w-20 px-1.5 py-1 text-center font-mono border border-border rounded text-[11px] bg-surface text-text-primary focus:outline-none focus:border-brand"
                              />
                              <span className="text-text-muted">-</span>
                              <input
                                type="text"
                                value={row.outTime}
                                onChange={(e) => updateStaffField(row.staffId, 'outTime', e.target.value)}
                                placeholder="06:00 PM"
                                className="w-20 px-1.5 py-1 text-center font-mono border border-border rounded text-[11px] bg-surface text-text-primary focus:outline-none focus:border-brand"
                              />
                            </div>
                          </td>

                          <td className="p-2 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <input
                                type="text"
                                value={row.lunchOut}
                                onChange={(e) => updateStaffField(row.staffId, 'lunchOut', e.target.value)}
                                placeholder="01:00 PM"
                                className="w-20 px-1.5 py-1 text-center font-mono border border-border rounded text-[11px] bg-surface text-text-primary focus:outline-none focus:border-brand"
                              />
                              <span className="text-text-muted">-</span>
                              <input
                                type="text"
                                value={row.lunchIn}
                                onChange={(e) => updateStaffField(row.staffId, 'lunchIn', e.target.value)}
                                placeholder="02:00 PM"
                                className="w-20 px-1.5 py-1 text-center font-mono border border-border rounded text-[11px] bg-surface text-text-primary focus:outline-none focus:border-brand"
                              />
                            </div>
                          </td>

                          <td className="p-2 text-center">
                            <div className="flex flex-col items-center gap-0.5">
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={row.overtimeHours}
                                onChange={(e) => updateStaffField(row.staffId, 'overtimeHours', e.target.value)}
                                placeholder="0"
                                className="w-14 px-1.5 py-1 text-center font-mono border border-border rounded text-[11px] bg-surface text-text-primary focus:outline-none focus:border-brand"
                              />
                              {(() => {
                                const hrs = row.status === 'ABSENT'
                                  ? 0
                                  : computeWorkedHours(row.inTime, row.outTime, row.lunchOut, row.lunchIn, row.overtimeHours);
                                return hrs !== null ? (
                                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    {hrs}h work
                                  </span>
                                ) : null;
                              })()}
                            </div>
                          </td>

                          <td className="p-3 text-right">
                            <input
                              type="number"
                              value={row.dailyRate}
                              onChange={(e) =>
                                updateStaffField(row.staffId, 'dailyRate', e.target.value)
                              }
                              className="w-24 px-2 py-1 text-right font-mono border border-border rounded-md text-xs bg-surface text-text-primary focus:outline-none focus:border-brand"
                            />
                          </td>

                          <td className="p-3 text-right font-medium text-text-primary text-xs">
                            {formatCurrency(payable)}
                          </td>

                          <td className="p-3 text-right">
                            <input
                              type="number"
                              value={row.paidAmount}
                              onChange={(e) =>
                                updateStaffField(row.staffId, 'paidAmount', e.target.value)
                              }
                              placeholder="0"
                              className="w-24 px-2 py-1 text-right font-mono border border-border rounded-md text-xs bg-surface text-text-primary focus:outline-none focus:border-brand"
                            />
                          </td>

                          <td className="p-2 text-center">
                            <select
                              value={row.paymentMode}
                              onChange={(e) =>
                                updateStaffField(row.staffId, 'paymentMode', e.target.value)
                              }
                              className="px-2 py-1 border border-border rounded-md text-xs bg-surface text-text-primary focus:outline-none focus:border-brand"
                            >
                              <option value="CASH">{lang === 'hi' ? 'नकद (Cash)' : 'Cash'}</option>
                              <option value="BANK">{lang === 'hi' ? 'बैंक (Bank)' : 'Bank'}</option>
                              <option value="UPI">UPI</option>
                              <option value="CREDIT">{lang === 'hi' ? 'उधार (Credit)' : 'Credit'}</option>
                              <option value="DEBIT">{lang === 'hi' ? 'डेबिट (Debit)' : 'Debit'}</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Roster Live Summary */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 bg-page border border-border rounded-lg">
                  <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'उपस्थिति विवरण' : 'Attendance Count'}</div>
                  <div className="text-sm font-semibold text-text-primary mt-1">
                    {presentCountRoster} P · {halfDayCountRoster} H · {absentCountRoster} A
                  </div>
                </div>
                <div className="p-3 bg-page border border-border rounded-lg">
                  <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल देय राशि' : 'Total Payable'}</div>
                  <div className="text-sm font-semibold text-brand mt-1">
                    {formatCurrency(totalPayableRoster)}
                  </div>
                </div>
                <div className="p-3 bg-page border border-border rounded-lg">
                  <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल भुगतान राशि' : 'Total Paid'}</div>
                  <div className="text-sm font-semibold text-success mt-1">
                    {formatCurrency(totalPaidRoster)}
                  </div>
                </div>
                <div className="p-3 bg-page border border-border rounded-lg">
                  <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'बाकी भुगतान' : 'Balance Payable'}</div>
                  <div className="text-sm font-semibold text-text-primary mt-1">
                    {formatCurrency(Math.max(0, totalPayableRoster - totalPaidRoster))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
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
                  {lang === 'hi' ? 'हाजिरी सहेजें' : 'Save Attendance'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* TAB 2: STAFF ROSTER */}
        {activeTab === 'staff' && (
          <div className="space-y-4">
            <DataTable
              columns={staffColumns}
              data={staffList}
              searchPlaceholder={
                lang === 'hi'
                  ? 'स्टाफ खोजें (नाम, पद, मोबाइल)...'
                  : 'Search staff (name, role, phone)...'
              }
              exportFileName="Moldins_ERP_Factory_Staff_Roster"
              isLoading={loading}
            />
          </div>
        )}

        {/* TAB 3: REGISTER */}
        {activeTab === 'register' && (
          <div className="space-y-4">
            <BankStatementFilter
              defaultPeriod="ALL"
              onFilterChange={(f) => {
                setStatementPeriod(f.period);
                setDateRange({ fromDate: f.fromDate, toDate: f.toDate });
                setSearchQuery(f.search);
                if (f.paymentMode) setPaymentModeFilter(f.paymentMode);
              }}
              totalRecordsCount={filteredRecords.length}
              searchPlaceholder="Search records across all columns (date, staff, role, status, amount)..."
              searchPlaceholderHi="सभी कॉलम से रिकॉर्ड खोजें (दिनांक, नाम, पद, स्थिति, राशि)..."
            />
            <DataTable
              columns={columns}
              data={filteredRecords}
              searchPlaceholder={
                lang === 'hi'
                  ? 'रिकॉर्ड खोजें (दिनांक, नाम, पद, स्थिति, राशि, समय)...'
                  : 'Search records (date, staff, role, status, amount, timings)...'
              }
              exportFileName="Moldins_ERP_Staff_Attendance"
              isLoading={loading}
              renderSummaryFooter={({ pageData, cumulativeData, filteredData, currentPage }) => {
                const sumPayable = (arr: AttendanceRecord[]) =>
                  arr.reduce((s, r) => s + Number(r.payableAmount || 0), 0);
                const sumPaid = (arr: AttendanceRecord[]) =>
                  arr.reduce((s, r) => s + Number(r.paidAmount || 0), 0);
                const pagePayable = sumPayable(pageData);
                const pagePaid = sumPaid(pageData);
                const cumPayable = sumPayable(cumulativeData);
                const cumPaid = sumPaid(cumulativeData);
                const grandPayable = sumPayable(filteredData);
                const grandPaid = sumPaid(filteredData);
                const grandBalance = grandPayable - grandPaid;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="font-semibold text-text-secondary">
                        {lang === 'hi' ? `पेज ${currentPage} योग:` : `Page ${currentPage} Total:`}{' '}
                        <span className="text-text-primary font-mono">{formatCurrency(pagePayable)}</span>{' '}
                        <span className="text-success font-mono">(Paid: {formatCurrency(pagePaid)})</span>
                      </span>
                      <span className="font-semibold text-text-secondary">
                        {lang === 'hi' ? `प्रोग्रेसिव योग (P1–${currentPage}):` : `Progressive (P1–${currentPage}):`}{' '}
                        <span className="text-brand font-mono">{formatCurrency(cumPayable)}</span>{' '}
                        <span className="text-success font-mono">(Paid: {formatCurrency(cumPaid)})</span>
                      </span>
                    </div>
                    <div className="font-semibold text-text-secondary flex flex-wrap items-center gap-2">
                      <span>{lang === 'hi' ? 'ग्रैंड टोटल:' : 'Filtered Grand Total:'}</span>
                      <span className="text-text-primary font-bold font-mono">{formatCurrency(grandPayable)}</span>
                      <span className="text-success font-mono">· Paid: {formatCurrency(grandPaid)}</span>
                      <span className={`font-bold font-mono ${grandBalance > 0 ? 'text-danger' : 'text-emerald-600'}`}>
                        · {lang === 'hi' ? 'बाकी:' : 'Balance:'} {formatCurrency(grandBalance)}
                      </span>
                    </div>
                  </div>
                );
              }}
            />
          </div>
        )}

        {/* Confirm Delete Dialog */}
        <ConfirmDialog
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDelete}
          title={lang === 'hi' ? 'हाजिरी रिकॉर्ड हटाएं' : 'Delete Attendance Record'}
          message={
            lang === 'hi'
              ? 'क्या आप निश्चित रूप से इस हाजिरी रिकॉर्ड को हटाना चाहते हैं?'
              : 'Are you sure you want to delete this attendance record?'
          }
          confirmLabel={lang === 'hi' ? 'हटाएं' : 'Delete'}
          cancelLabel={lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          isDanger
        />


      </div>
    </AppShell>
  );
}
