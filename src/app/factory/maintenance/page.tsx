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
import { BankStatementFilter } from '../../../components/ui/BankStatementFilter';
import { formatCurrency, formatDate } from '../../../lib/formatters';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/LanguageContext';
import { toast } from '../../../context/ToastContext';
import {
  Wrench,
  Plus,
  Trash2,
  Edit,
  Layers,
  Sparkles,
  AlertCircle,
  IndianRupee,
  User,
  Settings,
  CheckCircle2,
  Eye,
} from 'lucide-react';

interface FactoryMaintenance {
  id: string;
  maintenanceDate: string;
  entryType?: 'MAINTENANCE' | 'LOGBOOK' | string;
  itemMachine: string;
  technicianName: string;
  hoursRun?: string | number;
  workDone?: string | null;
  materialUsed: string | null;
  labourCost: string | number;
  materialCost: string | number;
  totalAmount: string | number;
  paymentMode: 'CASH' | 'BANK' | 'ONLINE' | 'CREDIT' | 'UPI' | 'CHEQUE';
  photoUrl: string | null;
  remarks: string | null;
}

export default function FactoryMaintenancePage() {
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

  const [records, setRecords] = useState<FactoryMaintenance[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'register' | 'create'>('register');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Form State
  const [entryType, setEntryType] = useState<'MAINTENANCE' | 'LOGBOOK'>('MAINTENANCE');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [itemMachine, setItemMachine] = useState<string>('');
  const [technicianName, setTechnicianName] = useState<string>('');
  const [hoursRun, setHoursRun] = useState<string>('0');
  const [workDone, setWorkDone] = useState<string>('');
  const [materialUsed, setMaterialUsed] = useState<string>('');
  const [labourCost, setLabourCost] = useState<string>('0');
  const [materialCost, setMaterialCost] = useState<string>('0');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'BANK' | 'ONLINE' | 'CREDIT' | 'UPI' | 'CHEQUE'>('CASH');
  const [remarks, setRemarks] = useState<string>('');
  const [photoData, setPhotoData] = useState<PhotoCaptureData | null>(null);
  const [filterEntryType, setFilterEntryType] = useState<'ALL' | 'MAINTENANCE' | 'LOGBOOK'>('ALL');

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [imageViewTarget, setImageViewTarget] = useState<FactoryMaintenance | null>(null);
  const [successData, setSuccessData] = useState<{ machine: string; total: string } | null>(null);

  // Date Range & Filter State (Item 14)
  const [dateRange, setDateRange] = useState<{ fromDate?: string; toDate?: string }>({});
  const [filterSearch, setFilterSearch] = useState<string>('');
  const [filterPaymentMode, setFilterPaymentMode] = useState<string>('ALL');
  const [vehicleMachines, setVehicleMachines] = useState<string[]>([]);
  const [customMachines, setCustomMachines] = useState<string[]>([]);


  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const [res, vehRes] = await Promise.all([
        fetch('/api/maintenance?limit=200', {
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
        setRecords(data.data || []);
      } else {
        setErrorMsg(data.message || data.error || 'Failed to load maintenance records');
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
      setErrorMsg(langRef.current === 'hi' ? 'रखरखाव डेटा लोड करने में त्रुटि' : 'Failed to load maintenance records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const calculatedTotal = useMemo(() => {
    const l = parseFloat(labourCost) || 0;
    const m = parseFloat(materialCost) || 0;
    return l + m;
  }, [labourCost, materialCost]);

  const machineOptions = useMemo<SelectOption[]>(() => {
    const seen = new Map<string, string>();
    const addName = (raw?: string | null) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    };
    vehicleMachines.forEach(addName);
    records.forEach((r) => addName(r.itemMachine));
    customMachines.forEach(addName);
    addName(itemMachine);
    [
      'Pan Mixer 500L',
      'Block Making Machine #1',
      'Block Making Machine #2',
      'Vibrator Table',
      'Forklift / Loader',
      'DG Generator',
    ].forEach(addName);
    return Array.from(seen.values()).map((name) => ({
      value: name,
      labelEn: name,
      labelHi: name,
    }));
  }, [vehicleMachines, records, customMachines, itemMachine]);

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();

    setSubmitting(true);
    setErrorMsg('');

    try {
      const apiPaymentMode =
        paymentMode === 'UPI' ? 'ONLINE' : paymentMode === 'CHEQUE' ? 'BANK' : paymentMode;

      const payload = {
        maintenanceDate: date,
        entryType,
        itemMachine: itemMachine.trim(),
        technicianName: technicianName.trim(),
        hoursRun: parseFloat(hoursRun) || 0,
        workDone: workDone.trim() || undefined,
        materialUsed: materialUsed.trim() || undefined,
        labourCost: parseFloat(labourCost) || 0,
        materialCost: parseFloat(materialCost) || 0,
        paymentMode: apiPaymentMode,
        photoUrl: photoData?.fileUrl || null,
        remarks: remarks.trim() || undefined,
      };

      const res = await fetch('/api/maintenance', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.error || (lang === 'hi' ? 'मरम्मत रिकॉर्ड सहेजने में विफल' : 'Failed to save maintenance record'));
      }

      setSuccessData({
        machine: result.data.itemMachine,
        total: formatCurrency(result.data.totalAmount),
      });
      fetchRecords();
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'hi' ? 'त्रुटि हुई' : 'An error occurred'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setSuccessData(null);
    setItemMachine('');
    setTechnicianName('');
    setMaterialUsed('');
    setLabourCost('0');
    setMaterialCost('0');
    setRemarks('');
    setPhotoData(null);
    setActiveTab('register');
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await fetch(`/api/maintenance/${deleteId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        setRecords((prev) => prev.filter((r) => r.id !== deleteId));
      } else {
        setErrorMsg(json.message || json.error || 'Failed to delete maintenance record');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete maintenance record');
    } finally {
      setDeleteId(null);
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterEntryType !== 'ALL') {
        const et = r.entryType || 'MAINTENANCE';
        if (et !== filterEntryType) return false;
      }
      if (filterPaymentMode !== 'ALL' && r.paymentMode !== filterPaymentMode) {
        if (!(filterPaymentMode === 'UPI' && r.paymentMode === 'ONLINE')) {
          return false;
        }
      }
      if (filterSearch.trim()) {
        const q = filterSearch.toLowerCase();
        const matches =
          (r.itemMachine || '').toLowerCase().includes(q) ||
          (r.technicianName || '').toLowerCase().includes(q) ||
          (r.materialUsed || '').toLowerCase().includes(q) ||
          (r.remarks || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (dateRange.fromDate || dateRange.toDate) {
        const dStr = r.maintenanceDate ? r.maintenanceDate.split('T')[0] : '';
        if (dateRange.fromDate && dStr < dateRange.fromDate) return false;
        if (dateRange.toDate && dStr > dateRange.toDate) return false;
      }
      return true;
    });
  }, [records, filterEntryType, filterPaymentMode, filterSearch, dateRange]);

  const totalJobsCount = filteredRecords.length;
  const totalSpend = filteredRecords.reduce((sum, r) => sum + Number(r.totalAmount || 0), 0);
  const totalLabourSpend = filteredRecords.reduce((sum, r) => sum + Number(r.labourCost || 0), 0);
  const totalMaterialSpend = filteredRecords.reduce((sum, r) => sum + Number(r.materialCost || 0), 0);

  const columns: Column<FactoryMaintenance>[] = useMemo(
    () => [
      {
        id: 'date',
        header: lang === 'hi' ? 'दिनांक' : 'Date',
        headerEn: 'Date',
        headerHi: 'दिनांक',
        accessorKey: 'maintenanceDate',
        exportValue: (r) => formatDate(r.maintenanceDate),
        accessor: (r) => (
          <span className="font-medium text-text-primary text-xs">
            {formatDate(r.maintenanceDate)}
          </span>
        ),
      },
      {
        id: 'machine',
        header: lang === 'hi' ? 'मशीन व तकनीशियन' : 'Equipment & Technician',
        headerEn: 'Equipment & Technician',
        headerHi: 'मशीन व तकनीशियन',
        accessorKey: 'itemMachine',
        exportValue: (r) => `${r.itemMachine}${r.technicianName ? ` (${r.technicianName})` : ''}`,
        accessor: (r) => (
          <div>
            <div className="font-medium text-text-primary text-sm flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5 text-brand" />
              {r.itemMachine}
            </div>
            <div className="text-xs text-text-muted mt-0.5">
              {lang === 'hi' ? 'मिस्त्री:' : 'Tech:'} {r.technicianName}
            </div>
          </div>
        ),
      },
      {
        id: 'parts',
        header: lang === 'hi' ? 'कार्य / पुर्जे (लॉगबुक)' : 'Work Done / Parts (Logbook)',
        headerEn: 'Work Done / Parts (Logbook)',
        headerHi: 'कार्य / पुर्जे (लॉगबुक)',
        accessorKey: 'materialUsed',
        exportValue: (r) =>
          [
            Number(r.hoursRun || 0) > 0 ? `${r.hoursRun} hrs` : '',
            r.workDone || '',
            r.materialUsed || '',
          ]
            .filter(Boolean)
            .join(' · ') || (lang === 'hi' ? 'केवल सर्विस' : 'Service Only'),
        accessor: (r) => (
          <div className="text-xs text-text-secondary space-y-0.5">
            {Number(r.hoursRun || 0) > 0 && (
              <span className="inline-block px-1.5 py-0.5 rounded bg-brand-subtle text-brand font-semibold text-[10px] mr-1.5">
                {Number(r.hoursRun)} hrs
              </span>
            )}
            {r.workDone && <div className="text-text-primary font-medium">{r.workDone}</div>}
            <div>{r.materialUsed || (!r.workDone ? (lang === 'hi' ? 'केवल सर्विस' : 'Service Only') : '')}</div>
          </div>
        ),
      },
      {
        id: 'labour',
        header: lang === 'hi' ? 'लेबर खर्च' : 'Labour Cost',
        headerEn: 'Labour Cost (₹)',
        headerHi: 'लेबर खर्च (₹)',
        accessorKey: 'labourCost',
        exportValue: (r) => Number(r.labourCost || 0),
        accessor: (r) => (
          <span className="font-mono text-xs text-text-secondary">
            {formatCurrency(r.labourCost)}
          </span>
        ),
      },
      {
        id: 'material',
        header: lang === 'hi' ? 'स्पेयर पार्ट्स खर्च' : 'Material Cost',
        headerEn: 'Material Cost (₹)',
        headerHi: 'स्पेयर पार्ट्स खर्च (₹)',
        accessorKey: 'materialCost',
        exportValue: (r) => Number(r.materialCost || 0),
        accessor: (r) => (
          <span className="font-mono text-xs text-text-secondary">
            {formatCurrency(r.materialCost)}
          </span>
        ),
      },
      {
        id: 'total',
        header: lang === 'hi' ? 'कुल मरम्मत राशि' : 'Total Cost',
        headerEn: 'Total Cost (₹)',
        headerHi: 'कुल मरम्मत राशि (₹)',
        accessorKey: 'totalAmount',
        exportValue: (r) => Number(r.totalAmount || 0),
        accessor: (r) => (
          <span className="font-medium text-text-primary text-xs">
            {formatCurrency(r.totalAmount)}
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
              title={r.photoUrl ? 'View Maintenance Photo' : 'View / Upload Maintenance Photo'}
            >
              <Eye className="w-4 h-4" />
            </button>
            <Link
              href={`/factory/maintenance/edit/${r.id}`}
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
    <AppShell activeNav="factory-maintenance">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Factory', href: '/factory/dashboard' },
            { label: lang === 'hi' ? 'रखरखाव व मरम्मत' : 'Maintenance & Repairs' },
          ]}
          title={lang === 'hi' ? 'प्लांट रखरखाव व मरम्मत रजिस्टर' : 'Maintenance & Repairs'}
          description={
            lang === 'hi'
              ? 'फैक्ट्री मशीनरी, वाइब्रेटर, मिक्सर, मोटर रिपेयरिंग, स्पेयर पार्ट्स व मिस्त्री खर्च'
              : 'Machine repairs, motor servicing, parts replacement, technician charges, and maintenance costs'
          }
          rules={[
            lang === 'hi' ? 'मशीन का नाम, मिस्त्री/तकनीशियन का नाम और बदले गए पार्ट्स लिखें।' : 'Enter machine name, technician name, and replaced parts.',
            lang === 'hi' ? 'लेबर खर्च और स्पेयर पार्ट्स खर्च डालने पर कुल खर्च स्वतः जुड़ेगा।' : 'Labour charge and spare parts cost are added automatically.',
            lang === 'hi' ? 'पुराने पुर्जे या मिस्त्री बिल की फोटो खींचकर सहेजें।' : 'Take a photo of old parts or bills for records.',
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
                ? (lang === 'hi' ? 'मरम्मत सूची देखें' : 'View Maintenance Log')
                : (lang === 'hi' ? 'नया मरम्मत रिकॉर्ड' : 'Add Repair Record')}
            </Button>
          }
        />

        {/* 4 Compact KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            title={lang === 'hi' ? 'कुल मरम्मत कार्य' : 'Total Repair Jobs'}
            value={totalJobsCount}
            subtext={lang === 'hi' ? 'दर्ज कार्य' : 'Recorded maintenance jobs'}
            icon={<Wrench className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'कुल मरम्मत खर्च' : 'Total Repair Cost'}
            value={formatCurrency(totalSpend)}
            subtext={lang === 'hi' ? 'लेबर + पार्ट्स खर्च' : 'Labour + parts cost'}
            icon={<IndianRupee className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'लेबर / मिस्त्री खर्च' : 'Labour & Mistri Cost'}
            value={formatCurrency(totalLabourSpend)}
            subtext={lang === 'hi' ? 'कारीगरों की मजदूरी' : 'Technician charges paid'}
            icon={<User className="w-4 h-4 text-text-muted" />}
          />
          <KpiCard
            title={lang === 'hi' ? 'स्पेयर पार्ट्स खर्च' : 'Spare Parts Cost'}
            value={formatCurrency(totalMaterialSpend)}
            subtext={lang === 'hi' ? 'पुर्जों की लागत' : 'Parts & materials cost'}
            icon={<Sparkles className="w-4 h-4 text-text-muted" />}
          />
        </div>

        {/* Success Screen */}
        {successData && (
          <SuccessScreen
            title={lang === 'hi' ? 'रखरखाव रिकॉर्ड सफलतापूर्वक दर्ज हुआ!' : 'Maintenance Record Saved Successfully!'}
            message={`${lang === 'hi' ? 'मशीन' : 'Machine'}: ${successData.machine} | ${lang === 'hi' ? 'कुल खर्च' : 'Total'}: ${successData.total}`}
            primaryButtonText={lang === 'hi' ? 'रखरखाव रजिस्टर देखें' : 'View Maintenance Log'}
            primaryButtonTextHi="रखरखाव रजिस्टर देखें"
            onPrimaryClick={handleResetForm}
            secondaryButtonText={lang === 'hi' ? 'अन्य मरम्मत जोड़ें' : 'Add Another Record'}
            secondaryButtonTextHi="अन्य मरम्मत जोड़ें"
            onSecondaryClick={() => {
              setSuccessData(null);
              setItemMachine('');
            }}
          />
        )}

        {/* TAB 1: CREATE FORM */}
        {activeTab === 'create' && !successData && (
          <Card className="p-5 space-y-5">
            <h2 className="text-base font-semibold text-text-primary pb-3 border-b border-border flex items-center gap-2">
              <Plus className="w-4 h-4 text-brand" />
              {lang === 'hi' ? 'प्लांट रखरखाव व मरम्मत फॉर्म' : 'Plant Maintenance & Repair Form'}
            </h2>

            {errorMsg && (
              <div className="p-3 bg-danger-subtle border border-danger/30 rounded-lg text-danger text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreateMaintenance} className="space-y-4">
              {/* Entry Type Toggle: Maintenance vs Logbook */}
              <div className="flex items-center gap-2 pb-2">
                <div className="inline-flex rounded-lg border border-border bg-page p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setEntryType('MAINTENANCE')}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                      entryType === 'MAINTENANCE'
                        ? 'bg-brand text-white'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {lang === 'hi' ? 'मरम्मत एवं रखरखाव (Maintenance)' : 'Maintenance & Repair'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryType('LOGBOOK')}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                      entryType === 'LOGBOOK'
                        ? 'bg-brand text-white'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {lang === 'hi' ? 'लॉगबुक (Logbook)' : 'Logbook'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField label={lang === 'hi' ? 'दिनांक *' : 'Date *'}>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <SearchSelect
                  labelHi="मशीन / उपकरण नाम"
                  labelEn="Equipment / Machine Name"
                  placeholder={lang === 'hi' ? 'मशीन / वाहन चुनें...' : 'Select machine or vehicle...'}
                  value={itemMachine}
                  onChange={(val) => setItemMachine(val)}
                  options={machineOptions}
                  allowQuickAdd
                  quickAddLabel={lang === 'hi' ? '+ नई मशीन जोड़ें' : '+ Add Machine'}
                  onQuickAdd={(typed) => {
                    const name = (
                      typed?.trim() ||
                      window.prompt(
                        lang === 'hi' ? 'नई मशीन / उपकरण का नाम लिखें:' : 'Enter new machine / equipment name:'
                      ) ||
                      ''
                    ).trim();
                    if (name) {
                      setCustomMachines((prev) =>
                        prev.some((m) => m.toLowerCase() === name.toLowerCase()) ? prev : [name, ...prev]
                      );
                      setItemMachine(name);
                    }
                  }}
                />

                <FormField label={lang === 'hi' ? 'मिस्त्री / तकनीशियन का नाम *' : 'Technician Name *'}>
                  <input
                    type="text"
                    value={technicianName}
                    onChange={(e) => setTechnicianName(e.target.value)}
                    placeholder={lang === 'hi' ? 'जैसे: रमेश इलेक्ट्रीशियन, ओम वेल्डिंग' : 'e.g. Ramesh Electrician'}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label={lang === 'hi' ? 'मशीन चलने के घंटे (Hours Run)' : 'Hours Run (Logbook)'}>
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={hoursRun}
                    onChange={(e) => setHoursRun(e.target.value)}
                    placeholder="e.g. 8.5"
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'किए गए कार्य का विवरण (Work Done / Logbook)' : 'Work Done / Logbook Description'}>
                  <input
                    type="text"
                    value={workDone}
                    onChange={(e) => setWorkDone(e.target.value)}
                    placeholder={lang === 'hi' ? 'जैसे: 8 घंटे प्रोडक्शन, ग्रीसिंग व ऑयल चेक' : 'e.g. 8 hrs running, greasing & oil check'}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>
              </div>

              <FormField label={lang === 'hi' ? 'बदले गए पुर्जे / प्रयुक्त सामग्री' : 'Material / Spare Parts Replaced'}>
                <input
                  type="text"
                  value={materialUsed}
                  onChange={(e) => setMaterialUsed(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: वी-बेल्ट B-64 (2 पीस), 6308 बेयरिंग (1 पीस), गियर ऑयल 5L' : 'e.g. V-Belt B-64 (2 pcs), Bearing 6308 (1 pc), Gear Oil 5L'}
                  className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                />
              </FormField>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField label={lang === 'hi' ? 'लेबर / सर्विस चार्ज (₹)' : 'Labour Cost (₹)'}>
                  <input
                    type="number"
                    min="0"
                    value={labourCost}
                    onChange={(e) => setLabourCost(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm font-medium bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'स्पेयर पार्ट्स लागत (₹)' : 'Material / Parts Cost (₹)'}>
                  <input
                    type="number"
                    min="0"
                    value={materialCost}
                    onChange={(e) => setMaterialCost(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm font-medium bg-surface text-text-primary focus:outline-none focus:border-brand"
                  />
                </FormField>

                <FormField label={lang === 'hi' ? 'भुगतान प्रकार' : 'Payment Mode'}>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-surface text-text-primary focus:outline-none focus:border-brand"
                  >
                    <option value="CASH">{lang === 'hi' ? 'नकद (Cash)' : 'Cash in Hand'}</option>
                    <option value="UPI">{lang === 'hi' ? 'UPI (Google Pay / PhonePe / Paytm)' : 'UPI / Online'}</option>
                    <option value="BANK">{lang === 'hi' ? 'बैंक ट्रांसफर (Bank Transfer / NEFT)' : 'Bank Transfer / NEFT'}</option>
                    <option value="CREDIT">{lang === 'hi' ? 'उधार / क्रेडिट (Credit / Due)' : 'Credit / Due (उधार)'}</option>
                    <option value="DEBIT">{lang === 'hi' ? 'डेबिट (Debit)' : 'Debit'}</option>
                    <option value="CHEQUE">{lang === 'hi' ? 'चेक (Cheque)' : 'Cheque'}</option>
                  </select>
                </FormField>
              </div>

              {/* LIVE AUTO SUMMARY */}
              <div className="p-3 bg-page border border-border rounded-lg">
                <div className="text-[11px] text-text-muted">{lang === 'hi' ? 'कुल मरम्मत खर्च (AUTO)' : 'Total Maintenance Amount (AUTO)'}</div>
                <div className="text-sm font-semibold text-brand mt-0.5">
                  {formatCurrency(calculatedTotal)}
                </div>
              </div>

              {/* Photo Capture */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {lang === 'hi' ? 'बदले गए पुर्जे या मिस्त्री बिल की फोटो' : 'Replaced Parts or Service Bill Photo'}
                </label>
                <PhotoCapture
                  onPhotoCaptured={(data: PhotoCaptureData) => setPhotoData(data)}
                  labelHi={lang === 'hi' ? 'बिल / पुर्जे की फोटो खींचें' : 'Capture Bill / Parts Photo'}
                />
              </div>

              <FormField label={lang === 'hi' ? 'टिप्पणी / खराबी का कारण' : 'Breakdown Reason / Remarks'}>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे: मोटर ओवरहीटिंग की वजह से बेयरिंग जाम' : 'e.g. Bearing jammed due to motor overheating'}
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
                  {lang === 'hi' ? 'मरम्मत रिकॉर्ड सहेजें' : 'Save Maintenance Record'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* TAB 2: REGISTER */}
        {activeTab === 'register' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs">
                {(['ALL', 'MAINTENANCE', 'LOGBOOK'] as const).map((tKey) => (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => setFilterEntryType(tKey)}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                      filterEntryType === tKey
                        ? 'bg-brand text-white'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {tKey === 'ALL'
                      ? lang === 'hi' ? 'सभी (All)' : 'All'
                      : tKey === 'MAINTENANCE'
                      ? lang === 'hi' ? 'मरम्मत (Maintenance)' : 'Maintenance'
                      : lang === 'hi' ? 'मशीन लॉगबुक (Logbook)' : 'Machine Logbook'}
                  </button>
                ))}
              </div>
            </div>

            <BankStatementFilter
              onFilterChange={(f) => {
                setDateRange({ fromDate: f.fromDate, toDate: f.toDate });
                setFilterSearch(f.search);
                if (f.paymentMode) setFilterPaymentMode(f.paymentMode);
              }}
              totalRecordsCount={filteredRecords.length}
              searchPlaceholder="Search machine, technician, parts, or remarks..."
            />
            <DataTable
              columns={columns}
              data={filteredRecords}
              searchPlaceholder="Search records (date, machine, technician, parts, cost, payment mode)..."
              exportFileName="Moldins_ERP_Maintenance_Log"
              isLoading={loading}
            />
          </div>
        )}



        <ImageViewerModal
          isOpen={!!imageViewTarget}
          onClose={() => setImageViewTarget(null)}
          imageUrl={imageViewTarget?.photoUrl}
          title={imageViewTarget?.itemMachine || 'Maintenance Photo'}
          canEdit
          uploadCategory="FACTORY_MAINTENANCE"
          onImageUpdated={async (newUrl) => {
            if (!imageViewTarget) return;
            const res = await fetch(`/api/maintenance/${imageViewTarget.id}`, {
              method: 'PUT',
              headers: getAuthHeaders(),
              credentials: 'include',
              body: JSON.stringify({ photoUrl: newUrl }),
            });
            const json = await res.json();
            if (!res.ok || !json?.success) {
              throw new Error(json?.error || json?.message || 'Failed to save maintenance photo.');
            }
            setRecords((prev) =>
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
          title={lang === 'hi' ? 'मरम्मत रिकॉर्ड हटाएं' : 'Delete Maintenance Record'}
          message={
            lang === 'hi'
              ? 'क्या आप निश्चित रूप से इस मरम्मत रिकॉर्ड को हटाना चाहते हैं?'
              : 'Are you sure you want to delete this maintenance record?'
          }
          confirmLabel={lang === 'hi' ? 'हटाएं' : 'Delete'}
          cancelLabel={lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          isDanger
        />
      </div>
    </AppShell>
  );
}
