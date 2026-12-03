'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '../../../components/layout/AppShell';
import { PageHeader } from '../../../components/ui/PageHeader';
import { KpiCard } from '../../../components/ui/KpiCard';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Column } from '../../../components/ui/DataTable';
import { PageSkeleton } from '../../../components/ui/PageSkeleton';
import { SiteDataTable } from '../_components/SiteDataTable';
import { fetchWithCache, buildSiteQuery } from '../_lib/siteCache';
import { formatCurrency, formatIndianNumber, formatDate } from '../../../lib/formatters';
import { useLanguage } from '../../../context/LanguageContext';
import {
  Download,
  Printer,
  Building2,
  Users,
  Fuel,
  IndianRupee,
  Package,
  FileCheck2,
  Filter,
  RefreshCw,
} from 'lucide-react';

interface SiteCostSummaryItem {
  siteId: string;
  siteName: string;
  workOrderNo: string;
  department: string;
  orderValue: number;
  purchasesCost: number;
  contractorCost: number;
  rentalsCost: number;
  maintenanceCost: number;
  expensesCost: number;
  tankersCost: number;
  transfersInCost: number;
  totalCost: number;
  pctUsed: number;
}

interface ContractorBalanceItem {
  id: string;
  name: string;
  nameHindi?: string;
  type: string;
  phone?: string;
  measured: number;
  paid: number;
  balance: number;
}

interface SiteReportsData {
  siteCostSummary: SiteCostSummaryItem[];
  contractorBalanceSheet: ContractorBalanceItem[];
  vehicleDieselSummary: {
    totalVehicleRun: number;
    totalVehicleDiesel: number;
    totalVehiclePetrol: number;
    totalMachineDiesel: number;
    totalMachineHours: number;
    totalDieselAll: number;
    vehicleLogs: any[];
    machineDieselLogs: any[];
  };
  expenseCategoryBreakdown: {
    foodOwnerTotal: number;
    foodStaffTotal: number;
    rentSpaceTotal: number;
    electricityTotal: number;
    miscExpenseTotal: number;
    totalExpense: number;
    expenses: any[];
  };
  inventories: any[];
  runningBills: any[];
  totalBilled: number;
  purchases: any[];
}

export default function SiteReportsPage() {
  const { t, lang } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;
  const [data, setData] = useState<SiteReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'COST' | 'CONTRACTOR' | 'DIESEL' | 'EXPENSE' | 'INVENTORY' | 'RUNNING_BILLS'
  >('COST');

  // Filters
  const [selectedSite, setSelectedSite] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [sitesList, setSitesList] = useState<{ id: string; name: string }[]>([]);

  const fetchReportsData = useCallback(async (forceRefresh = false, overrideFilters?: { siteId?: string; start?: string; end?: string }) => {
    try {
      setLoading(true);
      setError(null);
      const cacheOpts = forceRefresh ? { ttlMs: 0 } : undefined;
      const siteVal = overrideFilters?.siteId !== undefined ? overrideFilters.siteId : selectedSite;
      const startVal = overrideFilters?.start !== undefined ? overrideFilters.start : startDate;
      const endVal = overrideFilters?.end !== undefined ? overrideFilters.end : endDate;

      const reportUrl = `/api/site-reports/data${buildSiteQuery({
        siteId: siteVal && siteVal !== 'ALL' ? siteVal : undefined,
        startDate: startVal || undefined,
        endDate: endVal || undefined,
      })}`;

      const [sitesJson, reportJson] = await Promise.all([
        fetchWithCache<any>('/api/sites?limit=200', cacheOpts, (fresh) => {
          if (fresh?.success) {
            setSitesList((fresh.data || []).map((s: any) => ({ id: s.id, name: s.name })));
          }
        }),
        fetchWithCache<any>(reportUrl, cacheOpts, (fresh) => {
          if (fresh?.success) setData(fresh.data);
        }),
      ]);

      if (sitesJson?.success) {
        setSitesList((sitesJson.data || []).map((s: any) => ({ id: s.id, name: s.name })));
      }
      if (reportJson?.success) {
        setData(reportJson.data);
        if (!sitesJson?.success && reportJson.data?.siteCostSummary) {
          setSitesList(
            reportJson.data.siteCostSummary.map((s: any) => ({ id: s.siteId, name: s.siteName }))
          );
        }
      } else {
        throw new Error(reportJson?.error || reportJson?.message || tRef.current('siteReports.loadError', 'Failed to load reports'));
      }
    } catch (err: any) {
      setError(err?.message || tRef.current('siteReports.loadError', 'Error connecting to server'));
    } finally {
      setLoading(false);
    }
  }, [selectedSite, startDate, endDate]);

  useEffect(() => {
    fetchReportsData();
  }, [selectedSite]);

  const handleApplyFilters = () => {
    fetchReportsData(true);
  };

  const handleResetFilters = () => {
    setSelectedSite('ALL');
    setStartDate('');
    setEndDate('');
    fetchReportsData(true, { siteId: 'ALL', start: '', end: '' });
  };

  const handleExportExcel = () => {
    const params = new URLSearchParams();
    if (selectedSite && selectedSite !== 'ALL') params.append('siteId', selectedSite);
    window.open(`/api/site-reports/export-excel?${params.toString()}`, '_blank');
  };

  const handlePrint = () => {
    window.print();
  };

  // Rollup KPI Totals
  const totalSanctioned = useMemo(() => {
    return (data?.siteCostSummary || []).reduce((sum, s) => sum + (s.orderValue || 0), 0);
  }, [data]);

  const totalSpentAll = useMemo(() => {
    return (data?.siteCostSummary || []).reduce((sum, s) => sum + (s.totalCost || 0), 0);
  }, [data]);

  const totalMeasuredWork = useMemo(() => {
    return (data?.contractorBalanceSheet || []).reduce((sum, c) => sum + (c.measured || 0), 0);
  }, [data]);

  const totalDieselLtr = useMemo(() => {
    return data?.vehicleDieselSummary?.totalDieselAll || 0;
  }, [data]);

  // Tab 1: Cost Summary Columns
  const costColumns: Column<SiteCostSummaryItem>[] = [
    {
      id: 'site',
      headerHi: 'प्रोजेक्ट साइट विवरण',
      headerEn: 'Site Details',
      accessor: (s) => (
        <div>
          <div className="font-medium text-text-primary">{s.siteName}</div>
          <div className="text-xs text-text-muted font-mono">{s.workOrderNo} · {s.department}</div>
        </div>
      ),
    },
    {
      id: 'orderValue',
      headerHi: 'स्वीकृत संविदा मूल्य',
      headerEn: 'Order Value',
      accessor: (s) => (
        <span className="font-medium text-text-primary tabular-nums">{formatCurrency(s.orderValue)}</span>
      ),
    },
    {
      id: 'purchases',
      headerHi: 'सामग्री खरीद खर्च',
      headerEn: 'Purchases Cost',
      accessor: (s) => <span className="text-text-secondary tabular-nums">{formatCurrency(s.purchasesCost)}</span>,
    },
    {
      id: 'contractors',
      headerHi: 'ठेकेदार भुगतान',
      headerEn: 'Contractor Cost',
      accessor: (s) => <span className="text-text-secondary tabular-nums">{formatCurrency(s.contractorCost)}</span>,
    },
    {
      id: 'rentalsAndMaint',
      headerHi: 'किराया व मरम्मत',
      headerEn: 'Rent & Maint',
      accessor: (s) => <span className="text-text-secondary tabular-nums">{formatCurrency(s.rentalsCost + s.maintenanceCost)}</span>,
    },
    {
      id: 'expenses',
      headerHi: 'दैनिक खर्च व पानी टैंकर',
      headerEn: 'Food & Site Exp',
      accessor: (s) => <span className="text-text-secondary tabular-nums">{formatCurrency(s.expensesCost + s.tankersCost)}</span>,
    },
    {
      id: 'totalCost',
      headerHi: 'कुल वास्तविक लागत',
      headerEn: 'Total Cost',
      accessor: (s) => (
        <span className="font-semibold text-danger tabular-nums">{formatCurrency(s.totalCost)}</span>
      ),
    },
    {
      id: 'pct',
      headerHi: 'बजट उपयोग %',
      headerEn: '% Used',
      accessor: (s) => (
        <Badge variant={s.pctUsed > 90 ? 'danger' : s.pctUsed >= 70 ? 'warning' : 'success'}>
          {s.pctUsed}%
        </Badge>
      ),
    },
  ];

  // Tab 2: Contractor Balance Sheet Columns
  const contractorColumns: Column<ContractorBalanceItem>[] = [
    {
      id: 'name',
      headerHi: 'ठेकेदार का नाम व संपर्क',
      headerEn: 'Contractor Name',
      accessor: (c) => (
        <div>
          <div className="font-medium text-text-primary">{c.name}</div>
          <div className="text-xs text-text-muted">{c.nameHindi ? `${c.nameHindi} · ` : ''}{c.phone || '-'}</div>
        </div>
      ),
    },
    {
      id: 'type',
      headerHi: 'ठेकेदार प्रकार',
      headerEn: 'Contractor Type',
      accessor: (c) => (
        <Badge variant={c.type === 'SUB_CONTRACTOR' ? 'brand' : 'default'}>
          {c.type === 'SUB_CONTRACTOR' ? t('siteReports.subContractor', 'Sub Contractor') : t('siteReports.mainContractor', 'Main Contractor')}
        </Badge>
      ),
    },
    {
      id: 'measured',
      headerHi: 'मापित कार्य (MB)',
      headerEn: 'Total Measured',
      accessor: (c) => (
        <span className="font-medium text-text-primary tabular-nums">{formatCurrency(c.measured)}</span>
      ),
    },
    {
      id: 'paid',
      headerHi: 'कुल किया गया भुगतान',
      headerEn: 'Total Paid',
      accessor: (c) => (
        <span className="font-medium text-success tabular-nums">{formatCurrency(c.paid)}</span>
      ),
    },
    {
      id: 'balance',
      headerHi: 'बकाया देय राशि',
      headerEn: 'Outstanding Balance',
      accessor: (c) => (
        <span
          className={`font-semibold tabular-nums text-sm ${
            c.balance > 0 ? 'text-danger' : c.balance < 0 ? 'text-success' : 'text-text-muted'
          }`}
        >
          {formatCurrency(c.balance)}
        </span>
      ),
    },
  ];

  // Tab 3: Vehicle Log Columns
  const vehicleColumns: Column<any>[] = [
    {
      id: 'date',
      headerHi: 'तारीख',
      headerEn: 'Date',
      accessor: (v) => formatDate(v.date),
    },
    {
      id: 'vehicle',
      headerHi: 'वाहन व चालक विवरण',
      headerEn: 'Vehicle Details',
      accessor: (v) => (
        <div>
          <div className="font-medium text-text-primary">{v.vehicle?.vehicleNumber || '-'}</div>
          <div className="text-xs text-text-muted">{t('siteReports.driver', 'Driver: ')}{v.driverName || '-'}</div>
        </div>
      ),
    },
    {
      id: 'reading',
      headerHi: 'रीडिंग (प्रारंभिक - अंतिम)',
      headerEn: 'Opening - Closing',
      accessor: (v) => (
        <span className="text-xs text-text-secondary tabular-nums">
          {Number(v.openingReading)} → {Number(v.closingReading)} ({v.readingType})
        </span>
      ),
    },
    {
      id: 'runTotal',
      headerHi: 'कुल रन (Km/घंटे)',
      headerEn: 'Total Run',
      accessor: (v) => (
        <span className="font-medium text-text-primary tabular-nums">
          {Number(v.runTotal)} {v.readingType}
        </span>
      ),
    },
    {
      id: 'dieselUsed',
      headerHi: 'डीजल खपत (लीटर)',
      headerEn: 'Diesel Consumed',
      accessor: (v) => (
        <span className="font-semibold text-text-primary tabular-nums">{Number(v.dieselUsed)} Ltr</span>
      ),
    },
    {
      id: 'petrolAmount',
      headerHi: 'ईंधन खर्च राशि (₹)',
      headerEn: 'Fuel Payment',
      accessor: (v) => (
        <span className="text-text-secondary tabular-nums">{formatCurrency(Number(v.petrolAmount || 0))}</span>
      ),
    },
  ];

  // Tab 4: Expense Breakdown Columns
  const expenseColumns: Column<any>[] = [
    {
      id: 'date',
      headerHi: 'तारीख',
      headerEn: 'Date',
      accessor: (e) => formatDate(e.date),
    },
    {
      id: 'site',
      headerHi: 'प्रोजेक्ट साइट',
      headerEn: 'Site Name',
      accessor: (e) => <span className="font-medium text-text-primary">{e.site?.name || '-'}</span>,
    },
    {
      id: 'category',
      headerHi: 'खर्च श्रेणी',
      headerEn: 'Category',
      accessor: (e) => <Badge variant="brand">{e.category}</Badge>,
    },
    {
      id: 'description',
      headerHi: 'खर्च विवरण',
      headerEn: 'Description',
      accessor: (e) => <span className="text-xs text-text-secondary">{e.description}</span>,
    },
    {
      id: 'amount',
      headerHi: 'राशि (₹)',
      headerEn: 'Amount',
      accessor: (e) => (
        <span className="font-semibold text-text-primary tabular-nums">{formatCurrency(Number(e.amount))}</span>
      ),
    },
  ];

  // Tab 5: Inventory Columns
  const inventoryColumns: Column<any>[] = [
    {
      id: 'item',
      headerHi: 'सामग्री नाम',
      headerEn: 'Item Name',
      accessor: (i) => <span className="font-medium text-text-primary">{i.itemName}</span>,
    },
    {
      id: 'site',
      headerHi: 'प्रोजेक्ट साइट',
      headerEn: 'Site',
      accessor: (i) => <span className="text-xs text-text-muted">{i.site?.name}</span>,
    },
    {
      id: 'qty',
      headerHi: 'वर्तमान स्टॉक मात्रा',
      headerEn: 'Current Stock',
      accessor: (i) => (
        <span className="font-semibold text-text-primary tabular-nums">
          {formatIndianNumber(Number(i.currentStock))} {i.unit}
        </span>
      ),
    },
  ];

  // Tab 6: Running Bills Columns
  const runningBillColumns: Column<any>[] = [
    {
      id: 'billNo',
      headerHi: 'आरए बिल संख्या',
      headerEn: 'Bill Number',
      accessor: (b) => <span className="font-semibold text-text-primary text-sm">{b.billNo}</span>,
    },
    {
      id: 'site',
      headerHi: 'प्रोजेक्ट साइट',
      headerEn: 'Site',
      accessor: (b) => <span className="text-xs text-text-muted">{b.site?.name}</span>,
    },
    {
      id: 'date',
      headerHi: 'बिल तारीख',
      headerEn: 'Bill Date',
      accessor: (b) => formatDate(b.date),
    },
    {
      id: 'amount',
      headerHi: 'बिल प्रस्तुत राशि (₹)',
      headerEn: 'Billed Amount',
      accessor: (b) => (
        <span className="font-semibold text-brand tabular-nums">{formatCurrency(Number(b.billedAmount))}</span>
      ),
    },
    {
      id: 'balance',
      headerHi: 'शेष संविदा मूल्य',
      headerEn: 'Remaining Order Value',
      accessor: (b) => (
        <span className="text-text-secondary tabular-nums">{formatCurrency(Number(b.billingBalance))}</span>
      ),
    },
  ];

  if (loading && !data) {
    return (
      <AppShell
        activeDivision="SITE"
        activeNav="/site/reports"
        title="Site Reports & Financial Analytics"
        titleHi="साइट रिपोर्ट केंद्र व वित्तीय विश्लेषण"
        subtitle="Comprehensive site cost rollup, contractor balance sheet, fuel analytics & financial summaries"
        subtitleHi="साइट-वार कुल लागत, ठेकेदार बैलेंस शीट, ईंधन खपत व दैनिक खर्च रिपोर्ट"
      >
        <PageSkeleton />
      </AppShell>
    );
  }

  return (
    <AppShell
      activeDivision="SITE"
      activeNav="/site/reports"
      title="Site Reports & Financial Analytics"
      titleHi="साइट रिपोर्ट केंद्र व वित्तीय विश्लेषण"
      subtitle="Comprehensive site cost rollup, contractor balance sheet, fuel analytics & financial summaries"
      subtitleHi="साइट-वार कुल लागत, ठेकेदार बैलेंस शीट, ईंधन खपत व दैनिक खर्च रिपोर्ट"
    >
      <div className="space-y-6 pb-12">
        <PageHeader
          breadcrumbs={[
            { label: t('nav.site', 'Civil Site'), href: '/site/dashboard' },
            { label: t('siteReports.title', 'Financial Reports') },
          ]}
          title={t('siteReports.title', 'Site Reports & Financial Analytics')}
          description={t('siteReports.subtitle', 'Comprehensive site cost rollup, contractor balance sheet, fuel analytics & financial summaries')}
          rules={[
            t('siteReports.rule1', 'Select project site and date range to filter cross-departmental site operations.'),
            t('siteReports.rule2', 'Audit contractor balance sheets against certified measurement book entries.'),
            t('siteReports.rule3', 'Export consolidated audit-ready reports directly to Excel or print formatted slips.'),
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fetchReportsData(true)}
                disabled={loading}
                icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
              >
                {t('common.refresh', 'Refresh')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={handlePrint}
                icon={<Printer className="w-3.5 h-3.5" />}
              >
                {t('common.print', 'Print')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleExportExcel}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                {t('common.exportExcel', 'Export Excel')}
              </Button>
            </div>
          }
        />

        {/* 4 Hero KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title={t('siteReports.totalSanctioned', 'Total Sanctioned Value')}
            value={formatCurrency(totalSanctioned)}
            icon={<Building2 className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteReports.totalSpent', 'Total Actual Outflows')}
            value={formatCurrency(totalSpentAll)}
            icon={<IndianRupee className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteReports.certifiedWork', 'Certified Contractor Works')}
            value={formatCurrency(totalMeasuredWork)}
            icon={<Users className="w-4 h-4" />}
          />
          <KpiCard
            title={t('siteReports.fuelConsumed', 'Total Fuel Consumed')}
            value={`${formatIndianNumber(totalDieselLtr)} Ltr`}
            icon={<Fuel className="w-4 h-4" />}
          />
        </div>

        {/* Filter Control Bar */}
        <Card className="p-4 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1">
                {t('siteReports.filterBySite', 'Filter by Site:')}
              </label>
              <select
                value={selectedSite}
                onChange={(e) => setSelectedSite(e.target.value)}
                className="w-full h-9 text-sm font-medium border border-border rounded-lg px-3 bg-surface text-text-primary focus:outline-hidden focus:border-brand"
              >
                <option value="ALL">{t('siteReports.allSites', 'All Construction Sites')}</option>
                {sitesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1">
                {t('siteReports.fromDate', 'From Date:')}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-9 text-sm font-medium border border-border rounded-lg px-3 bg-surface text-text-primary focus:outline-hidden focus:border-brand"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1">
                {t('siteReports.toDate', 'To Date:')}
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-9 text-sm font-medium border border-border rounded-lg px-3 bg-surface text-text-primary focus:outline-hidden focus:border-brand"
              />
            </div>

            <div className="flex items-end gap-2">
              <Button
                variant="primary"
                onClick={handleApplyFilters}
                className="flex-1"
                icon={<Filter className="w-4 h-4" />}
              >
                {t('common.apply', 'Apply')}
              </Button>
              <Button
                variant="secondary"
                onClick={handleResetFilters}
                icon={<RefreshCw className="w-4 h-4" />}
                title={t('common.reset', 'Reset Filters')}
              />
            </div>
          </div>
        </Card>

        {/* Multi-Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-2 print:hidden">
          {[
            { id: 'COST', label: t('siteReports.tabCost', '1. Site Cost Summary'), icon: <Building2 className="w-4 h-4" /> },
            { id: 'CONTRACTOR', label: t('siteReports.tabContractor', '2. Contractor Balance Sheet'), icon: <Users className="w-4 h-4" /> },
            { id: 'DIESEL', label: t('siteReports.tabDiesel', '3. Fuel & Equipment Log'), icon: <Fuel className="w-4 h-4" /> },
            { id: 'EXPENSE', label: t('siteReports.tabExpense', '4. Expense & Food Segregation'), icon: <IndianRupee className="w-4 h-4" /> },
            { id: 'INVENTORY', label: t('siteReports.tabInventory', '5. Site Store Inventory'), icon: <Package className="w-4 h-4" /> },
            { id: 'RUNNING_BILLS', label: t('siteReports.tabBills', '6. RA Bills & Realization'), icon: <FileCheck2 className="w-4 h-4" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-brand text-white font-semibold'
                  : 'bg-surface text-text-secondary hover:text-text-primary border border-border'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab 1: Site Cost Summary */}
        {activeTab === 'COST' && (
          <SiteDataTable
            titleEn="Site-Wise Expenditure Rollup"
            titleHi="साइट-वार कुल लागत सारांश"
            data={data?.siteCostSummary || []}
            columns={costColumns}
            loading={loading}
            error={error || undefined}
            onRetry={() => fetchReportsData(true)}
            searchPlaceholder={lang === 'hi' ? 'साइट नाम या वर्क ऑर्डर खोजें...' : 'Search site or work order...'}
            exportFileName="Site_Cost_Summary"
            emptyTitle={lang === 'hi' ? 'कोई लागत डेटा नहीं' : 'No site cost records'}
            emptyDescription={t('siteReports.noCostSummary', 'No site cost summary records available')}
          />
        )}

        {/* Tab 2: Contractor Balance Sheet */}
        {activeTab === 'CONTRACTOR' && (
          <SiteDataTable
            titleEn="Contractor Ledger & Balance Sheet"
            titleHi="ठेकेदार बैलेंस शीट व बकाया लेजर"
            data={data?.contractorBalanceSheet || []}
            columns={contractorColumns}
            loading={loading}
            error={error || undefined}
            onRetry={() => fetchReportsData(true)}
            searchPlaceholder={lang === 'hi' ? 'ठेकेदार नाम खोजें...' : 'Search contractor...'}
            exportFileName="Site_Contractor_Balance_Sheet"
            emptyTitle={lang === 'hi' ? 'कोई ठेकेदार डेटा नहीं' : 'No contractor records'}
            emptyDescription={t('siteReports.noContractors', 'No contractor balance records available')}
          />
        )}

        {/* Tab 3: Fuel Logs */}
        {activeTab === 'DIESEL' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card className="p-4 bg-brand-subtle">
                <span className="text-xs text-text-secondary">{t('siteReports.vehicleDiesel', 'Vehicles Diesel')}</span>
                <div className="text-xl font-bold text-brand tabular-nums mt-1">
                  {formatIndianNumber(data?.vehicleDieselSummary.totalVehicleDiesel || 0)} Ltr
                </div>
              </Card>
              <Card className="p-4 bg-brand-subtle">
                <span className="text-xs text-text-secondary">{t('siteReports.machineDiesel', 'Heavy Machine Diesel')}</span>
                <div className="text-xl font-bold text-brand tabular-nums mt-1">
                  {formatIndianNumber(data?.vehicleDieselSummary.totalMachineDiesel || 0)} Ltr
                </div>
              </Card>
            </div>
            <SiteDataTable
              titleEn="Daily Vehicle Movement & Fuel Log"
              titleHi="दैनिक वाहन रन व ईंधन लॉग"
              data={data?.vehicleDieselSummary.vehicleLogs || []}
              columns={vehicleColumns}
              loading={loading}
              error={error || undefined}
              onRetry={() => fetchReportsData(true)}
              searchPlaceholder={lang === 'hi' ? 'वाहन या साइट खोजें...' : 'Search vehicle or site...'}
              exportFileName="Site_Vehicle_Fuel_Log"
              emptyTitle={lang === 'hi' ? 'कोई वाहन लॉग नहीं' : 'No vehicle movement logs'}
              emptyDescription={t('siteReports.noVehicleLogs', 'No vehicle movement records')}
            />
          </div>
        )}

        {/* Tab 4: Expenses */}
        {activeTab === 'EXPENSE' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="p-4">
                <span className="text-xs text-text-secondary">{t('siteReports.foodMessTotal', 'Mess & Food Expenses')}</span>
                <div className="text-lg font-bold text-text-primary tabular-nums mt-1">
                  {formatCurrency(
                    (data?.expenseCategoryBreakdown.foodOwnerTotal || 0) +
                      (data?.expenseCategoryBreakdown.foodStaffTotal || 0)
                  )}
                </div>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-text-secondary">{t('siteReports.rentSpaceTotal', 'Space & Office Rent')}</span>
                <div className="text-lg font-bold text-text-primary tabular-nums mt-1">
                  {formatCurrency(data?.expenseCategoryBreakdown.rentSpaceTotal || 0)}
                </div>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-text-secondary">{t('siteReports.electricityMiscTotal', 'Electricity & Misc')}</span>
                <div className="text-lg font-bold text-text-primary tabular-nums mt-1">
                  {formatCurrency(
                    (data?.expenseCategoryBreakdown.electricityTotal || 0) +
                      (data?.expenseCategoryBreakdown.miscExpenseTotal || 0)
                  )}
                </div>
              </Card>
            </div>
            <SiteDataTable
              titleEn="Daily Site Expense Register"
              titleHi="दैनिक साइट व्यय रजिस्टर"
              data={data?.expenseCategoryBreakdown.expenses || []}
              columns={expenseColumns}
              loading={loading}
              error={error || undefined}
              onRetry={() => fetchReportsData(true)}
              searchPlaceholder={lang === 'hi' ? 'श्रेणी या साइट खोजें...' : 'Search expense category...'}
              exportFileName="Site_Expenses_Report"
              emptyTitle={lang === 'hi' ? 'कोई खर्च रिकॉर्ड नहीं' : 'No expense records'}
              emptyDescription={t('siteReports.noExpenses', 'No expense records found')}
            />
          </div>
        )}

        {/* Tab 5: Inventory */}
        {activeTab === 'INVENTORY' && (
          <SiteDataTable
            titleEn="Site Store Stock Register"
            titleHi="साइट स्टोर सामग्री स्टॉक रजिस्टर"
            data={data?.inventories || []}
            columns={inventoryColumns}
            loading={loading}
            error={error || undefined}
            onRetry={() => fetchReportsData(true)}
            searchPlaceholder={lang === 'hi' ? 'सामग्री खोजें...' : 'Search material...'}
            exportFileName="Site_Store_Inventory"
            emptyTitle={lang === 'hi' ? 'कोई स्टॉक आइटम नहीं' : 'No inventory items'}
            emptyDescription={t('siteReports.noInventory', 'No inventory items recorded at site store')}
          />
        )}

        {/* Tab 6: Running Bills */}
        {activeTab === 'RUNNING_BILLS' && (
          <SiteDataTable
            titleEn="Running Account (RA) Bills & Realization"
            titleHi="रनिंग अकाउंट (RA) बिलिंग व वसूली"
            data={data?.runningBills || []}
            columns={runningBillColumns}
            loading={loading}
            error={error || undefined}
            onRetry={() => fetchReportsData(true)}
            searchPlaceholder={lang === 'hi' ? 'बिल नंबर या साइट खोजें...' : 'Search bill number or site...'}
            exportFileName="Site_RA_Bills_Report"
            emptyTitle={lang === 'hi' ? 'कोई आरए बिल नहीं' : 'No RA bills recorded'}
            emptyDescription={t('siteReports.noRunningBills', 'No RA bills recorded')}
          />
        )}
      </div>
    </AppShell>
  );
}
